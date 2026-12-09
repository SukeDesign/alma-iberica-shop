// Edge Function chat: Chatbot "Galo" im Shop (implementierungsplan-chatbot.md, datenmodell.md 4.16/4.17)
//
// Der Browser schickt { question, history, log, conv_id, website }. Die Funktion
//   1. prüft Herkunft, Eingabe, Honigtopf und bremst je Absender und je Tag,
//   2. lädt das Wissen (aktive Produkte, Kategorien, Regionen + wissen.ts),
//   3. entfernt Persönliches aus Frage und Verlauf (filter.ts) und fragt dann Claude (Anthropic) mit einem
//      Schlüssel, der NUR hier als Secret liegt,
//   4. putzt die Antwort (Marker raus, Produkt-IDs gegen die Datenbank prüfen, reiner Text),
//   5. speichert die Frage NUR, wenn der Besucher den Haken gesetzt hat (log = true), und erst
//      nach dem Wegfiltern von Persönlichem (filter.ts).
// Antwort: { answer, lang, products: [{ id, name, price_cents, url }] }   Fehler: { error: 'kurzer_code' }
//
// Secrets (Supabase: Edge Functions > Secrets, NIE in den Code, nie ins Repository, nie in den Chat):
//   ANTHROPIC_API_KEY  Schlüssel für die Claude API (NEU, von Hand setzen)
//   ALLOWED_ORIGINS    kommagetrennt, z. B. http://localhost:8123,https://sukedesign.github.io (schon vorhanden)
//   CHAT_MODEL         optional, Standard claude-haiku-5-5
//   CHAT_DAILY_LIMIT   optional, Fragen je Tag insgesamt, Standard 300
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
//
// Deploy: "Verify JWT" ausschalten (--no-verify-jwt), weil der Publishable Key kein JWT ist.
// Schutz statt JWT: Herkunft, Honigtopf, Längengrenzen, Bremse je Absender, Tagesbremse in der Datenbank.
// Dateien dieser Funktion: index.ts, wissen.ts (Wissen und Regeln), filter.ts (Filter und Marker).

import { createClient } from 'npm:@supabase/supabase-js@2';
import { GALO_WISSEN, REGELN, SHOP_WISSEN } from './wissen.ts';
import { filterPersonal, parseMarkers, type Parsed } from './filter.ts';

const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const MODEL = Deno.env.get('CHAT_MODEL') || 'claude-haiku-5-5';
const DAILY = (() => {
  const n = Number(Deno.env.get('CHAT_DAILY_LIMIT'));
  return Number.isInteger(n) && n >= 1 ? n : 300;
})();
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
);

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
const REFUSAL_TEXT = 'Da habe ich kein Plan. Frag mich gern etwas zu Produkten, Versand oder zu mir.';
const CLAUDE_TIMEOUT_MS = 20_000;
const CACHE_MS = 5 * 60_000;  // Wissen 5 Minuten im Speicher (spart Datenbankabfragen)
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
interface Knowledge { at: number; text: string; products: Map<string, { name: string; price_cents: number }> }
let cache: Knowledge | null = null;

const eur = (c: number) => (c / 100).toFixed(2).replace('.', ',') + ' €';
const oneLine = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);

function availability(p: ProductRow): string {
  if (p.is_voucher) return 'Gutschein';
  if (p.is_bundle) return 'Geschenkkorb (Verfügbarkeit steht auf der Seite)';
  if ((p.stock ?? 0) <= 0) return 'ausverkauft';
  return (p.stock ?? 0) <= 5 ? 'nur noch wenige' : 'auf Lager';
}

async function loadKnowledge(): Promise<Knowledge | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  const [p, c, r] = await Promise.all([
    db.from('products')
      .select('id,name,brand,is_bundle,is_voucher,category_id,region_id,price_cents,amount,unit,stock,cool,allergens,bio,trad,badges,description')
      .eq('active', true).order('name'),
    db.from('categories').select('id,name').order('sort_order'),
    db.from('regions').select('id,name,country'),
  ]);
  if (p.error || c.error || r.error) {
    console.error('Wissen laden', p.error?.code, c.error?.code, r.error?.code);
    return cache;   // lieber der alte Stand als gar nichts (null, wenn es noch keinen gibt)
  }
  const cats = new Map((c.data ?? []).map((x: { id: string; name: string }) => [x.id, x.name]));
  const regs = new Map((r.data ?? []).map((x: { id: string; name: string; country: string }) => [x.id, `${x.name} (${x.country})`]));
  const products = new Map<string, { name: string; price_cents: number }>();
  const lines = ((p.data ?? []) as ProductRow[]).map((x) => {
    products.set(x.id, { name: x.name, price_cents: x.price_cents });
    const size = x.is_voucher || x.is_bundle || !x.amount ? '' : x.unit === 'l' ? `${x.amount} ml` : `${x.amount} g`;
    const price = x.is_voucher ? 'Betrag frei wählbar (15 bis 500 €)' : eur(x.price_cents);
    const flags = [x.cool ? 'kühlpflichtig' : '', x.bio ? 'Bio' : '', x.trad ? 'traditionell' : '', ...(x.badges ?? [])].filter(Boolean).join(', ');
    return `- ${x.id} | ${x.name} | ${x.brand} | ${cats.get(x.category_id) ?? ''} | ${x.region_id ? regs.get(x.region_id) ?? '' : ''} | ${price} | ${size} | ${availability(x)} | ${flags} | Allergene: ${x.allergens} | ${oneLine(x.description ?? '', 220)}`;
  });
  const text = `${GALO_WISSEN}\n\n${SHOP_WISSEN}\n\nKATEGORIEN: ${[...cats.values()].join(', ')}\n\nPRODUKTLISTE (aktuell, nur aktive Produkte)\nFormat: ID | Name | Marke | Kategorie | Herkunft | Preis | Menge | Verfügbarkeit | Eigenschaften | Allergene | Kurzbeschreibung\n${lines.join('\n')}`;
  cache = { at: Date.now(), text, products };
  return cache;
}

// ---- Claude fragen. Geloggt wird nur der Status, nie der Schlüssel und nie Besuchertext. ----
async function askClaude(knowledge: string, messages: Msg[]): Promise<{ text: string; stop: string } | null> {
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
          { type: 'text', text: knowledge, cache_control: { type: 'ephemeral' } },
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
    return { text: text.trim(), stop };
  } catch (e) {
    console.error('Anthropic Fehler', (e as Error).name);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'methode' });
  if (!ANTHROPIC_KEY || !ALLOWED.length) return reply(req, 500, { error: 'konfiguration' });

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

  const result = await askClaude(knowledge.text, toMessages(safeHistory, qf.text));
  if (!result) return reply(req, 502, { error: 'ki' });

  let parsed: Parsed;
  if (result.stop === 'refusal') {
    // Das Modell hat aus Sicherheitsgründen abgelehnt (bei Haiku 5.5 ohne Ersatzmodell): freundlich antworten
    parsed = { text: REFUSAL_TEXT, productIds: [], unknown: true, topic: 'andere', lang: 'de' };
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
        });
        if (error) console.error('chat_messages', error.code);
      }
    } catch (e) {
      console.error('chat_messages Fehler', (e as Error).name);
    }
  }

  return reply(req, 200, { answer, lang: parsed.lang, products });
});
