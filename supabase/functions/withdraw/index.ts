// Edge Function withdraw: Widerrufsfunktion (§ 356a BGB, datenmodell.md 4.21)
// Der Browser schickt { name, email, order_id, scope, items_note, website }:
//   scope = 'ganz' (ganze Bestellung) oder 'teil' (nur die in items_note genannten Artikel).
// Ablauf:
//   1. Eingaben prüfen, Herkunft und Bremse prüfen (wie send_contact).
//   2. Bestellung lesen: Bestellnummer UND E-Mail-Adresse müssen zusammenpassen, sonst "nicht_gefunden".
//   3. Widerruf in der Tabelle withdrawals speichern. Das ist der Beleg über den Eingang und kommt ZUERST:
//      Scheitert danach eine E-Mail, ist der Widerruf trotzdem erfasst. Scheitert das Speichern, melden wir
//      einen Fehler (sonst wüsste die Person nicht, dass nichts angekommen ist).
//   4. Eingangsbestätigung mit Datum und Uhrzeit an die E-Mail-Adresse der Bestellung (dauerhafter Datenträger)
//      und eine Nachricht an den Shop senden (Resend), das Ergebnis in mail_sent / shop_notified nachtragen.
// Die Funktion entscheidet NICHT, ob der Widerruf berechtigt oder rechtzeitig ist (ein vor Fristablauf
// abgesendeter Widerruf gilt als rechtzeitig); das prüft der Shop von Hand. Ein Grund wird nicht abgefragt.
//
// Secrets (Supabase: Edge Functions > Secrets, NIE in den Code; dieselben wie send_contact):
//   RESEND_API_KEY, CONTACT_TO (Postfach des Shops), CONTACT_FROM (Absender), ALLOWED_ORIGINS
//   (onboarding@resend.dev darf nur an die E-Mail des Resend-Kontos senden; für die Bestätigung an Kunden
//    eine eigene Domain bei Resend bestätigen.)
// Datenbank (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) stellt Supabase selbst bereit; Rechte: schema.sql Abschnitt 5.
//
// Deploy: Funktionsname exakt "withdraw" (die Seite ruft /functions/v1/withdraw), "Verify JWT" AUS
// (--no-verify-jwt), weil der Publishable Key kein JWT ist. Schutz: Bestellnummer + E-Mail müssen passen,
// Honeypot, Herkunftsprüfung (CORS), Bremse je Absender, höchstens 10 Widerrufe je Bestellung.

import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
);

const KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const TO = Deno.env.get('CONTACT_TO') ?? '';
const FROM = Deno.env.get('CONTACT_FROM') ?? 'Alma Ibérica <onboarding@resend.dev>';
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const SHOP = 'Alma Ibérica';

const MAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
const LIMIT = 5;                 // höchstens 5 Widerrufe ...
const WINDOW_MS = 10 * 60_000;   // ... je 10 Minuten und Absender (gilt je Funktions-Instanz)
const MAX_PER_ORDER = 10;
const hits = new Map<string, number[]>();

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
    headers: { ...cors(req), 'Content-Type': 'application/json' },
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, ' ').trim();   // verhindert eingeschleuste Kopfzeilen

function tooMany(who: string): boolean {
  const now = Date.now();
  const list = (hits.get(who) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= LIMIT) { hits.set(who, list); return true; }
  list.push(now); hits.set(who, list);
  if (hits.size > 2000) { for (const [k, v] of hits) { if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k); } }
  return false;
}

async function sendMail(to: string, subject: string, text: string, html: string, replyTo?: string): Promise<boolean> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], ...(replyTo ? { reply_to: replyTo } : {}), subject: subject.slice(0, 150), text, html }),
    });
    if (!res.ok) console.error(`Resend ${res.status} ${(await res.text()).slice(0, 200)}`);   // nie den Inhalt loggen
    return res.ok;
  } catch (e) {
    console.error('Resend Fehler', (e as Error).name);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'methode' });
  if (!KEY || !TO) return reply(req, 500, { error: 'konfiguration' });

  const origin = req.headers.get('origin') ?? '';
  if (ALLOWED.length && !ALLOWED.includes(origin)) return reply(req, 403, { error: 'herkunft' });

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return reply(req, 400, { error: 'eingabe' }); }

  // Honeypot: so tun, als wäre alles gut, aber nichts speichern oder senden
  if (String(input.website ?? '').trim() !== '') return reply(req, 200, { ok: true });

  const name = oneLine(String(input.name ?? ''));
  const email = oneLine(String(input.email ?? ''));
  const orderId = Number(input.order_id);
  const scope = input.scope === 'teil' ? 'teil' : input.scope === 'ganz' ? 'ganz' : '';
  const note = String(input.items_note ?? '').replace(/\r\n/g, '\n').trim();
  if (!name || name.length > 100 || !MAIL.test(email) || email.length > 200
      || !Number.isInteger(orderId) || orderId < 1 || orderId > 2_000_000_000
      || !scope || (scope === 'teil' && (!note || note.length > 500))) {
    return reply(req, 400, { error: 'eingabe' });
  }

  const who = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unbekannt';
  if (tooMany(who)) return reply(req, 429, { error: 'zu_viele' });

  // 2. Bestellung muss zu Nummer UND E-Mail passen (ohne Hinweis, welcher Teil nicht stimmt)
  const { data: order, error: oe } = await db.from('orders').select('id,email').eq('id', orderId).maybeSingle();
  if (oe) { console.error('orders lesen', oe.code); return reply(req, 500, { error: 'datenbank' }); }
  if (!order || String(order.email).trim().toLowerCase() !== email.toLowerCase()) {
    return reply(req, 404, { error: 'nicht_gefunden' });
  }
  const { count, error: ce } = await db.from('withdrawals').select('id', { count: 'exact', head: true }).eq('order_id', orderId);
  if (ce) { console.error('withdrawals zählen', ce.code); return reply(req, 500, { error: 'datenbank' }); }
  if ((count ?? 0) >= MAX_PER_ORDER) return reply(req, 429, { error: 'zu_viele' });

  // 3. Widerruf speichern: der Beleg. Zeitpunkt = created_at der Datenbank.
  const { data: row, error: ie } = await db.from('withdrawals')
    .insert({ order_id: orderId, name, email, scope, items_note: scope === 'teil' ? note : null })
    .select('id,created_at').single();
  if (ie || !row) { console.error('withdrawals eintragen', ie?.code); return reply(req, 500, { error: 'datenbank' }); }

  // 4. E-Mails. Die Bestätigung geht an die Adresse der BESTELLUNG (hier gleich der geprüften Eingabe).
  const nr = String(orderId).padStart(5, '0');
  const at = new Date(row.created_at).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'medium' });
  const umfang = scope === 'ganz' ? 'gesamte Bestellung' : `nur folgende Artikel: ${note}`;

  const customerText =
    `Guten Tag ${name},\n\n` +
    `wir bestätigen den Eingang Ihres Widerrufs.\n\n` +
    `Eingang: ${at} Uhr\nBestellung: Nr. ${nr}\nUmfang: ${umfang}\nName: ${name}\n\n` +
    `Diese E-Mail bestätigt nur den Eingang Ihrer Erklärung. Wir melden uns mit den weiteren Schritten ` +
    `(Rücksendung und Erstattung).\n\n${SHOP}`;
  const customerHtml =
    `<p>Guten Tag ${esc(name)},</p><p>wir bestätigen den Eingang Ihres Widerrufs.</p>` +
    `<ul><li>Eingang: ${esc(at)} Uhr</li><li>Bestellung: Nr. ${nr}</li><li>Umfang: ${esc(umfang)}</li><li>Name: ${esc(name)}</li></ul>` +
    `<p>Diese E-Mail bestätigt nur den Eingang Ihrer Erklärung. Wir melden uns mit den weiteren Schritten (Rücksendung und Erstattung).</p><p>${SHOP}</p>`;
  const shopText = `Widerruf eingegangen (${at} Uhr)\n\nBestellung: Nr. ${nr}\nUmfang: ${umfang}\nName: ${name}\nE-Mail: ${email}\n\nDatensatz Nr. ${row.id} in der Tabelle withdrawals. Berechtigung und Frist prüfen, Status danach auf "bearbeitet" setzen.`;
  const shopHtml =
    `<p><strong>Widerruf eingegangen</strong> (${esc(at)} Uhr)</p><ul><li>Bestellung: Nr. ${nr}</li><li>Umfang: ${esc(umfang)}</li>` +
    `<li>Name: ${esc(name)}</li><li>E-Mail: ${esc(email)}</li></ul><p>Datensatz Nr. ${row.id} in der Tabelle withdrawals. Berechtigung und Frist prüfen, Status danach auf „bearbeitet“ setzen.</p>`;

  const mailSent = await sendMail(email, `Eingangsbestätigung Ihres Widerrufs, Bestellung Nr. ${nr}`, customerText, customerHtml);
  const shopNotified = await sendMail(TO, `Widerruf: Bestellung Nr. ${nr} (${scope === 'ganz' ? 'ganz' : 'teilweise'})`, shopText, shopHtml, email);

  const { error: ue } = await db.from('withdrawals').update({ mail_sent: mailSent, shop_notified: shopNotified }).eq('id', row.id);
  if (ue) console.error('withdrawals update', ue.code);

  return reply(req, 200, { ok: true, id: row.id, at: row.created_at, mail_sent: mailSent });
});
