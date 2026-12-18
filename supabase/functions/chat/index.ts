// Edge Function chat: Chatbot "Galo" im Shop (implementierungsplan-chatbot.md, datenmodell.md 4.16/4.17)
//
// Der Browser schickt { question, history, log, conv_id, website, modality, consent_v, lang }. lang = Sprache der Seite
// (de, en, pt, es; sonst de): gilt als Standardsprache der Antwort, wenn die Frage keine klare Sprache hat. modality ('text' oder
// 'voice') sagt nur, ob der Text gesprochen kam; Audio kommt NIE hier an (Spracherkennung und Vorlesen macht der
// Browser). Alle Antworten tragen Cache-Control: no-store (reply). Die Funktion
//   1. prüft Herkunft, Eingabe, Honigtopf und bremst je Absender und je Tag,
//   2. lädt das Wissen: aktive Produkte bei JEDER Frage frisch (Preis und Bestand wie im Shop), dazu
//      Kategorien, Regionen und die Wissensbausteine aus chat_knowledge (60 Sekunden im Speicher;
//      Rückfall: die Standardtexte in wissen.ts),
//   3. entfernt Persönliches aus Frage und Verlauf (filter.ts) und fragt dann Claude (Anthropic) mit einem
//      Schlüssel, der NUR hier als Secret liegt,
//   4. zählt IMMER Tokens und Ausgang je Tag (chat_usage_add, ohne Inhalt) für die Kosten,
//   5. putzt die Antwort (Marker raus, Produkt-IDs gegen die Datenbank prüfen, reiner Text),
//   6. speichert die Frage NUR, wenn der Besucher den Haken gesetzt hat (log = true), und erst
//      nach dem Wegfiltern von Persönlichem (filter.ts), mit Modell, Tokens und Auffällig-Marke.
// Antwort: { answer, lang, products: [{ id, name, price_cents, url }], contact: true|false, account: true|false }   Fehler: { error: 'kurzer_code' }
//
// Zwei Schlüssel, zwei Rechte (Tag 54, Folie 7, "Least Privilege"):
//   * LESEN von Produkten, Kategorien und Regionen mit dem PUBLISHABLE KEY (wie ein Besucher: die Regeln der
//     Datenbank zeigen nur aktive Produkte, nie reorder_level, Bestellungen oder Profile).
//   * SECRET KEY (service_role) nur für Galos Wissensbausteine lesen und Tokens und Fragen schreiben.
//
// Secrets (Supabase: Edge Functions > Secrets, NIE in den Code, nie ins Repository, nie in den Chat):
//   ANTHROPIC_API_KEY  Schlüssel für die Claude API (NEU, von Hand setzen)
//   ALLOWED_ORIGINS    kommagetrennt, z. B. http://localhost:8123,https://sukedesign.github.io (schon vorhanden)
//   CHAT_MODEL         optional, Standard claude-haiku-5-5
//   CHAT_DAILY_LIMIT   optional, Fragen je Tag insgesamt, Standard 300
//   PUBLISHABLE_KEY    optional: der öffentliche Publishable Key (sb_publishable_…, derselbe wie in
//                      assets/js/supabase-config.js). Fehlt er, nimmt die Funktion SUPABASE_ANON_KEY
//                      (stellt Supabase bereit); gibt es auch den nicht, liest sie zur Not mit dem Secret Key.
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
//
// Deploy: "Verify JWT" ausschalten (--no-verify-jwt), weil der Publishable Key kein JWT ist.
// Schutz statt JWT: Herkunft, Honigtopf, Längengrenzen, Bremse je Absender, Tagesbremse in der Datenbank.
// Dateien dieser Funktion: index.ts, wissen.ts (Wissen und Regeln), filter.ts (Filter und Marker).

import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildWissen, REGELN, type WissenRow } from './wissen.ts';
import { filterPersonal, looksSuspicious, parseMarkers, type Parsed } from './filter.ts';

const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const MODEL = Deno.env.get('CHAT_MODEL') || 'claude-haiku-5-5';
const DAILY = (() => {
  const n = Number(Deno.env.get('CHAT_DAILY_LIMIT'));
  return Number.isInteger(n) && n >= 1 ? n : 300;
})();
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

// Secret Key (service_role): nur Wissensbausteine lesen, Tokens und Fragen schreiben.
const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
);

// Publishable Key (wie ein Besucher): Produkte, Kategorien, Regionen lesen. Die Regeln der Datenbank (RLS)
// zeigen damit nur aktive Produkte. Fehlt der Schlüssel, liest die Funktion zur Not mit dem Secret Key
// (und warnt im Protokoll), damit der Chat nicht ausfällt.
const READ_KEY = Deno.env.get('PUBLISHABLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';
if (!READ_KEY) console.error('Kein Publishable Key (PUBLISHABLE_KEY oder SUPABASE_ANON_KEY): lese mit dem Secret Key');
const dbRead = READ_KEY
  ? createClient(Deno.env.get('SUPABASE_URL') ?? '', READ_KEY, { auth: { persistSession: false } })
  : db;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Q_MAX = 500;            // Frage: 1 bis 500 Zeichen
const HIST_ITEMS = 8;         // Verlauf: letzte 8 Nachrichten
const HIST_CHARS = 1500;      // je Verlaufs-Nachricht (längere werden gekürzt)
const ANSWER_MAX = 1200;      // Antwort an den Browser (Datenbank erlaubt 1500)
// Haiku 5.5 denkt standardmäßig kurz nach (adaptive thinking). Dieses Nachdenken zählt zu max_tokens:
// Mit 400 blieb für den Text fast nichts übrig, die Antwort brach mitten im Satz ab und die Marker fehlten.
// Darum großzügiges Limit + effort "low" (wenig Nachdenken). Länge der Antwort steuert die Anweisung (ca. 60 Wörter).
const MAX_TOKENS = 1500;
const EFFORT = 'low';
// Seitensprache (Schritt 3 der Sprachversionen): der Browser schickt `lang` der Seite (de, en, pt, es), alles andere gilt als de.
type PageLang = 'de' | 'en' | 'pt' | 'es';
const PAGE_LANGS: readonly string[] = ['de', 'en', 'pt', 'es'];
const REFUSAL_TEXTS: Record<PageLang, string> = {
  de: 'Da habe ich kein Plan. Frag mich gern etwas zu Produkten, Versand oder zu mir.',
  en: "I have no clue about that one. Ask me about our products, shipping or about me instead.",
  pt: 'Aí fico sem saber. Pergunta-me antes sobre os produtos, o envio ou sobre mim.',
  es: 'Ahí me quedo sin respuesta. Pregúntame mejor por los productos, el envío o por mí.',
};
const CLAUDE_TIMEOUT_MS = 20_000;
// Wissensbausteine, Kategorien und Regionen 60 Sekunden im Speicher (Änderungen in der Tabelle "Galo-Wissen"
// im Reiter "Chat" wirken also nach höchstens 1 Minute). Die PRODUKTLISTE (Preis, Bestand) wird bei jeder Frage frisch gelesen.
const CACHE_MS = 60_000;
const IP_LIMIT = 15;          // höchstens 15 Fragen ...
const IP_WINDOW_MS = 10 * 60_000;   // ... je 10 Minuten und Absender (gilt je Funktions-Instanz)
const hits = new Map<string, number[]>();

type Msg = { role: 'user' | 'assistant'; content: string };

function cors(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0] ?? '',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function reply(req: Request, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// Jede Anfrage an Claude zählen, auch Fehler und Ablehnungen und auch ohne Haken (nur Zahlen, kein Text):
// Daraus rechnet die Verwaltung die echten Chat-Kosten. Ein Fehler hier bricht die Antwort NICHT ab.
async function countUsage(outcome: 'ok' | 'refusal' | 'error', u: Usage | null): Promise<void> {
  try {
    const { error } = await db.rpc('chat_usage_add', {
      p_model: u?.model ?? MODEL,
      p_outcome: outcome,
      p_in: u?.input ?? 0,
      p_out: u?.output ?? 0,
      p_cw: u?.cacheWrite ?? 0,
      p_cr: u?.cacheRead ?? 0,
    });
    if (error) console.error('chat_usage_add', error.code);
  } catch (e) {
    console.error('chat_usage_add Fehler', (e as Error).name);
  }
}

function tooMany(who: string): boolean {
  const now = Date.now();
  const list = (hits.get(who) ?? []).filter((t) => now - t < IP_WINDOW_MS);
  if (list.length >= IP_LIMIT) { hits.set(who, list); return true; }
  list.push(now); hits.set(who, list);
  if (hits.size > 2000) { for (const [k, v] of hits) { if (!v.some((t) => now - t < IP_WINDOW_MS)) hits.delete(k); } }
  return false;
}

// ---- Verlauf aus dem Browser prüfen (nur Form; Inhalt ist Besucher-Text und bleibt "Daten") ----
function cleanHistory(h: unknown): Msg[] | null {
  if (h === undefined || h === null) return [];
  if (!Array.isArray(h) || h.length > 50) return null;
  const out: Msg[] = [];
  for (const m of h.slice(-HIST_ITEMS)) {
    if (!m || typeof m !== 'object') return null;
    const { role, content } = m as Record<string, unknown>;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    const c = content.trim().slice(0, HIST_CHARS);
    if (c) out.push({ role, content: c });
  }
  return out;
}

// Anthropic verlangt: erste Nachricht von "user". Gleiche Rollen hintereinander werden verbunden.
function toMessages(history: Msg[], question: string): Msg[] {
  const all: Msg[] = [...history];
  // Steht die aktuelle Frage schon am Ende des Verlaufs, nicht doppelt senden
  if (all.length && all[all.length - 1].role === 'user' && all[all.length - 1].content === question) all.pop();
  all.push({ role: 'user', content: question });
  const out: Msg[] = [];
  for (const m of all) {
    if (!out.length && m.role !== 'user') continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += '\n' + m.content;
    else out.push({ ...m });
  }
  return out;
}

// ---- Wissen aus der Datenbank (nur aktive Produkte, Spalten namentlich, nie select *) ----
interface ProductRow {
  id: string; name: string; brand: string; is_bundle: boolean; is_voucher: boolean;
  category_id: string; region_id: string | null; price_cents: number;
  amount: number | null; unit: string | null; stock: number | null; cool: boolean;
  allergens: string; bio: boolean; trad: boolean; badges: string[]; description: string;
}
interface Catalog { cats: Map<string, string>; regs: Map<string, string> }
interface ProductList { text: string; products: Map<string, { name: string; price_cents: number }> }
interface Knowledge { wissen: string; list: string; products: ProductList['products'] }
let wissenCache: { at: number; text: string } | null = null;
let catalogCache: ({ at: number } & Catalog) | null = null;
let lastList: ProductList | null = null;   // letzter guter Stand der Produktliste (nur bei einem Datenbankfehler genutzt)

const eur = (c: number) => (c / 100).toFixed(2).replace('.', ',') + ' €';
const oneLine = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
// Texte aus der Datenbank stehen in <produktliste>: spitze Klammern raus, damit niemand mit einem
// Text wie "</produktliste>" aus dem Datenbereich ausbrechen kann (Tag 54, Folie 15).
const safe = (s: string) => s.replace(/[<>]/g, '');

// Verfügbarkeit genau wie im Shop (alma.js, db.js): bis 5 Stück die genaue Zahl, darüber "auf Lager".
// Mehr verrät der Shop nicht, also auch Galo nicht (Tag 54, Folie 10: nur, was auf der Website steht).
function availability(p: ProductRow): string {
  if (p.is_voucher) return 'Gutschein';
  if (p.is_bundle) return 'Geschenkkorb (Verfügbarkeit steht auf der Seite)';
  const stock = p.stock ?? 0;
  if (stock <= 0) return 'ausverkauft';
  return stock <= 5 ? `nur noch ${stock} verfügbar` : 'auf Lager';
}

// Wissensbausteine aus der Tabelle chat_knowledge (in der Verwaltung: Tabelle "Galo-Wissen" im Reiter "Chat"; nur mit dem Secret Key lesbar).
// 60 Sekunden im Speicher. Nie ein Grund, die Frage abzulehnen: Bei einem Fehler gilt der letzte Stand,
// sonst der Rückfall (Standardtexte aus wissen.ts).
async function loadWissen(): Promise<string> {
  if (wissenCache && Date.now() - wissenCache.at < CACHE_MS) return wissenCache.text;
  const { data, error } = await db.from('chat_knowledge')
    .select('area,content,sort_order,active').order('area').order('sort_order');
  if (error) {
    console.error('chat_knowledge', error.code);
    return wissenCache?.text ?? buildWissen(null);
  }
  const text = buildWissen((data ?? []) as WissenRow[]);
  wissenCache = { at: Date.now(), text };
  return text;
}

// Kategorien und Regionen (Publishable Key), 60 Sekunden im Speicher
async function loadCatalog(): Promise<Catalog | null> {
  if (catalogCache && Date.now() - catalogCache.at < CACHE_MS) return catalogCache;
  const [c, r] = await Promise.all([
    dbRead.from('categories').select('id,name').order('sort_order'),
    dbRead.from('regions').select('id,name,country'),
  ]);
  if (c.error || r.error) {
    console.error('Kategorien/Regionen laden', c.error?.code, r.error?.code);
    return catalogCache;   // lieber der alte Stand als gar nichts (null, wenn es noch keinen gibt)
  }
  catalogCache = {
    at: Date.now(),
    cats: new Map((c.data ?? []).map((x: { id: string; name: string }) => [x.id, x.name])),
    regs: new Map((r.data ?? []).map((x: { id: string; name: string; country: string }) => [x.id, `${x.name} (${x.country})`])),
  };
  return catalogCache;
}

// Produktliste: bei JEDER Frage frisch (Preis, Bestand, aktiv: "Preis ändern, erneut fragen, sofort der neue Preis").
// Publishable Key, Spalten namentlich, nie select *. Steht in <produktliste>: Daten, keine Anweisungen.
async function loadProducts(cat: Catalog): Promise<ProductList | null> {
  const p = await dbRead.from('products')
    .select('id,name,brand,is_bundle,is_voucher,category_id,region_id,price_cents,amount,unit,stock,cool,allergens,bio,trad,badges,description')
    .eq('active', true).order('name');
  if (p.error) {
    console.error('Produkte laden', p.error.code);
    return lastList;   // lieber der letzte Stand als gar nichts (null, wenn es noch keinen gibt)
  }
  const products = new Map<string, { name: string; price_cents: number }>();
  const lines = ((p.data ?? []) as ProductRow[]).map((x) => {
    products.set(x.id, { name: x.name, price_cents: x.price_cents });
    const size = x.is_voucher || x.is_bundle || !x.amount ? '' : x.unit === 'l' ? `${x.amount} ml` : `${x.amount} g`;
    const price = x.is_voucher ? 'Betrag frei wählbar (15 bis 500 €)' : eur(x.price_cents);
    const flags = [x.cool ? 'kühlpflichtig' : '', x.bio ? 'Bio' : '', x.trad ? 'traditionell' : '', ...(x.badges ?? [])].filter(Boolean).join(', ');
    return `- ${x.id} | ${safe(x.name)} | ${safe(x.brand)} | ${safe(cat.cats.get(x.category_id) ?? '')} | ${x.region_id ? safe(cat.regs.get(x.region_id) ?? '') : ''} | ${price} | ${size} | ${availability(x)} | ${flags} | Allergene: ${safe(x.allergens)} | ${oneLine(safe(x.description ?? ''), 220)}`;
  });
  const text = `<produktliste>\nKATEGORIEN: ${[...cat.cats.values()].map(safe).join(', ')}\n\nPRODUKTLISTE (aktuell, nur aktive Produkte)\nFormat: ID | Name | Marke | Kategorie | Herkunft | Preis | Menge | Verfügbarkeit | Eigenschaften | Allergene | Kurzbeschreibung\n${lines.join('\n')}\n</produktliste>`;
  lastList = { text, products };
  return lastList;
}

async function loadKnowledge(): Promise<Knowledge | null> {
  const [wissen, catalog] = await Promise.all([loadWissen(), loadCatalog()]);
  if (!catalog) return null;
  const list = await loadProducts(catalog);
  if (!list) return null;
  return { wissen, list: list.text, products: list.products };
}

// Verbrauch einer Anfrage aus dem Feld "usage" der Antwort (nicht geschätzt). output enthält das Nachdenken
// des Modells und ist der abgerechnete Wert; die Gesamteingabe ist input + cacheWrite + cacheRead.
interface Usage { model: string; input: number; output: number; cacheWrite: number; cacheRead: number }
const tokens = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);

// ---- Claude fragen. Geloggt wird nur der Status, nie der Schlüssel und nie Besuchertext. ----
// Systemanweisung in drei Blöcken: feste Regeln, Wissen (selten geändert: bleibt im Anthropic-Cache) und die
// Produktliste (ändert sich bei jedem Verkauf: bewusst OHNE Cache, damit ein neuer Bestand den Cache nicht entwertet).
async function askClaude(k: Knowledge, messages: Msg[], pageLang: PageLang): Promise<{ text: string; stop: string; usage: Usage } | null> {
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        output_config: { effort: EFFORT },
        system: [
          { type: 'text', text: REGELN },
          // großer, selten wechselnder Block: Prompt Caching (wirkt erst ab einer Mindestlänge, schadet sonst nicht)
          { type: 'text', text: k.wissen, cache_control: { type: 'ephemeral' } },
          // live: Preis, Bestand, aktiv (kein Cache)
          { type: 'text', text: k.list },
          // Sprache der Shop-Seite (nur eines von vier festen Werten, nie Text vom Besucher), kurz und ohne Cache
          { type: 'text', text: `<seitensprache>${pageLang}</seitensprache>` },
        ],
        messages,
      }),
      signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS),
    });
    if (!res.ok) { console.error('Anthropic Status', res.status); return null; }
    const data = await res.json();
    // Nur den Grund des Endes loggen (nie Text): "max_tokens" = abgeschnitten, "refusal" = abgelehnt
    const stop = typeof data?.stop_reason === 'string' ? data.stop_reason : '';
    if (stop && stop !== 'end_turn') console.error('Anthropic stop_reason', stop);
    // Nachdenk-Blöcke (type "thinking") werden ignoriert, nur der Text zählt
    const text = ((data?.content ?? []) as { type: string; text?: string }[])
      .filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
    const u = (data?.usage ?? {}) as Record<string, unknown>;
    const usage: Usage = {
      model: typeof data?.model === 'string' && data.model ? data.model.slice(0, 100) : MODEL,
      input: tokens(u.input_tokens),
      output: tokens(u.output_tokens),
      cacheWrite: tokens(u.cache_creation_input_tokens),
      cacheRead: tokens(u.cache_read_input_tokens),
    };
    return { text: text.trim(), stop, usage };
  } catch (e) {
    console.error('Anthropic Fehler', (e as Error).name);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'methode' });
  if (!ANTHROPIC_KEY || !ALLOWED.length) return reply(req, 500, { error: 'konfiguration' });
  const startedAt = Date.now();   // Antwortzeit: ab hier bis kurz vor dem Speichern

  const origin = req.headers.get('origin') ?? '';
  if (!ALLOWED.includes(origin)) return reply(req, 403, { error: 'herkunft' });

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return reply(req, 400, { error: 'eingabe' }); }
  if (!input || typeof input !== 'object') return reply(req, 400, { error: 'eingabe' });

  // Honigtopf: Menschen lassen das Feld leer. Roboter bekommen "alles gut", aber es passiert nichts.
  if (String(input.website ?? '').trim() !== '') return reply(req, 200, { answer: '', lang: 'andere', products: [] });

  const question = typeof input.question === 'string' ? input.question.replace(/\r\n/g, '\n').trim() : '';
  if (!question || question.length > Q_MAX) return reply(req, 400, { error: 'eingabe' });
  const history = cleanHistory(input.history);
  if (!history) return reply(req, 400, { error: 'eingabe' });
  const convId = typeof input.conv_id === 'string' && UUID.test(input.conv_id) ? input.conv_id : '';
  const wantsLog = input.log === true && convId !== '';   // ohne gültige Chat-Nummer wird nichts gespeichert
  // Spracheingabe (15.12.2026): nur die Angabe, ob der Text gesprochen oder getippt kam. Es kommt nie ein Audio an,
  // nur Text. Alles außer 'voice' gilt als 'text'. consent_v: Fassung des Hinweistextes (1 bis 99), sonst leer.
  const modality = input.modality === 'voice' ? 'voice' : 'text';
  const consentV = Number.isInteger(input.consent_v) && (input.consent_v as number) >= 1 && (input.consent_v as number) <= 99
    ? (input.consent_v as number) : null;
  // Nur eine Markierung für den Admin ("ignoriere deine Regeln"), kein Blockieren (filter.ts, looksSuspicious)
  const suspicious = looksSuspicious(question);
  // Sprache der Seite, auf der der Chat läuft: nur die vier festen Werte, sonst Deutsch
  const pageLang: PageLang = typeof input.lang === 'string' && PAGE_LANGS.includes(input.lang) ? (input.lang as PageLang) : 'de';

  // Datenminimierung: Persönliches (E-Mail, Telefon, IBAN, Internetadressen, Straße mit Hausnummer,
  // Bestellnummer, "ich heiße ...") wird schon VOR dem Senden an Anthropic entfernt, in der Frage und in den
  // Nachrichten des Besuchers im Verlauf. Derselbe Filter läuft vor dem Speichern. Er ist nicht perfekt.
  // Antworten von Galo im Verlauf bleiben unverändert (sie enthalten z. B. die Kontaktdaten des Shops).
  const qf = filterPersonal(question);
  const safeHistory: Msg[] = history.map((m) => (m.role === 'user' ? { ...m, content: filterPersonal(m.content).text } : m));

  // Bremse je Absender (vor der Tagesbremse, damit ein Einzelner nicht das Tagesbudget verbraucht)
  const who = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unbekannt';
  if (tooMany(who)) return reply(req, 429, { error: 'zu_viele' });

  // Tagesbremse in der Datenbank (zählt alle Fragen, auch ohne Haken)
  const { data: allowed, error: budgetError } = await db.rpc('chat_budget_take', { p_max: DAILY });
  if (budgetError) { console.error('chat_budget_take', budgetError.code); return reply(req, 500, { error: 'datenbank' }); }
  if (allowed !== true) return reply(req, 429, { error: 'tageslimit' });

  const knowledge = await loadKnowledge();
  if (!knowledge) return reply(req, 500, { error: 'datenbank' });

  const result = await askClaude(knowledge, toMessages(safeHistory, qf.text), pageLang);
  if (!result) {
    await countUsage('error', null);   // API-Fehler oder Zeitlimit: zählt als Anfrage, ohne Tokens
    return reply(req, 502, { error: 'ki' });
  }
  // Jede Antwort zählen (Tokens, Ausgang), unabhängig vom Haken. Eine leere Antwort kostet trotzdem Tokens.
  await countUsage(result.stop === 'refusal' ? 'refusal' : result.text ? 'ok' : 'error', result.usage);

  let parsed: Parsed;
  if (result.stop === 'refusal') {
    // Das Modell hat aus Sicherheitsgründen abgelehnt (bei Haiku 5.5 ohne Ersatzmodell): freundlich antworten
    parsed = { text: REFUSAL_TEXTS[pageLang], productIds: [], unknown: true, contact: false, account: false, topic: 'andere', lang: pageLang };
  } else {
    if (!result.text) return reply(req, 502, { error: 'ki' });
    parsed = parseMarkers(result.text);
  }
  const answer = parsed.text.slice(0, ANSWER_MAX).trim();
  if (!answer) return reply(req, 502, { error: 'ki' });

  // Nur echte, aktive Produkte, höchstens 3; Name und Preis kommen aus der Datenbank, nicht aus Claude
  const products = parsed.productIds
    .filter((id) => knowledge.products.has(id))
    .slice(0, 3)
    .map((id) => {
      const p = knowledge.products.get(id)!;
      return { id, name: p.name, price_cents: p.price_cents, url: `product.html?id=${id}` };
    });

  // Speichern NUR mit Haken, anonym und gefiltert. Ein Fehler hier bricht die Antwort NICHT ab.
  if (wantsLog) {
    try {
      const a = filterPersonal(answer);
      const qText = qf.text.slice(0, 500).trim();
      const aText = a.text.slice(0, 1500).trim();
      if (qText && aText) {
        const { error } = await db.from('chat_messages').insert({
          conv_id: convId,
          lang: parsed.lang,
          question: qText,
          answer: aText,
          answered: !parsed.unknown,
          topic: parsed.topic,
          pii_removed: qf.changed,   // zählt nur die Frage (Antworten enthalten z. B. die Shop-Telefonnummer)
          suspicious,
          model: result.usage.model,
          input_tokens: result.usage.input,
          output_tokens: result.usage.output,
          cache_write_tokens: result.usage.cacheWrite,
          cache_read_tokens: result.usage.cacheRead,
          duration_ms: Math.min(600000, Date.now() - startedAt),
          modality,
          consent_v: consentV,
        });
        if (error) console.error('chat_messages', error.code);
      }
    } catch (e) {
      console.error('chat_messages Fehler', (e as Error).name);
    }
  }

  // Kontakt- und Kontolink: nur ein Ja/Nein von Claude, die Adressen (contact.html, account.html) stehen fest in der Seite
  return reply(req, 200, { answer, lang: parsed.lang, products, contact: parsed.contact, account: parsed.account });
});
