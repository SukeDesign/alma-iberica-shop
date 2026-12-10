// Edge Function send_contact: Kontaktformular -> E-Mail an den Shop
// Der Browser schickt { name, email, message, website }. "website" ist ein unsichtbares Feld
// (Honeypot): Menschen lassen es leer, Spam-Roboter füllen es aus -> dann wird nichts gesendet.
// Die E-Mail geht über den Dienst Resend (https://resend.com). Der Empfänger steht NUR hier
// in den Secrets, nicht in der Webseite (kein Sammeln der Adresse durch Roboter).
// Zusätzlich wird jede Anfrage in der Tabelle contact_messages gespeichert (datenmodell.md 4.20),
// auch wenn der E-Mail-Versand scheitert (Spalte mail_sent). Klappt das Speichern nicht, geht die
// E-Mail trotzdem raus: Die Anfrage darf nicht verloren gehen.
//
// Secrets (Supabase: Edge Functions > Secrets, NIE in den Code, nie ins Repository):
//   RESEND_API_KEY    re_...   (API-Schlüssel von Resend)
//   CONTACT_TO        Empfänger der Nachrichten (Postfach des Shops)
//   CONTACT_FROM      Absender, z. B. Alma Ibérica Kontaktformular <onboarding@resend.dev>
//                     (onboarding@resend.dev darf nur an die E-Mail des Resend-Kontos senden;
//                      für beliebige Empfänger eine eigene Domain bei Resend bestätigen)
//   ALLOWED_ORIGINS   kommagetrennt, z. B. http://localhost:8123,https://sukedesign.github.io
// Die Datenbank-Verbindung (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) stellt Supabase selbst bereit;
// die Funktion darf nur in contact_messages eintragen (grant insert, schema.sql Abschnitt 5).
//
// Deploy: "Verify JWT" ausschalten (--no-verify-jwt), weil der Publishable Key kein JWT ist.
// Schutz: Pflichtfelder + Längengrenzen, Honeypot, Herkunftsprüfung (CORS) und eine Bremse je Absender.

import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
);

const KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const TO = Deno.env.get('CONTACT_TO') ?? '';
const FROM = Deno.env.get('CONTACT_FROM') ?? 'Alma Ibérica Kontaktformular <onboarding@resend.dev>';
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

const MAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
const LIMIT = 5;                 // höchstens 5 Nachrichten ...
const WINDOW_MS = 10 * 60_000;   // ... je 10 Minuten und Absender (gilt je Funktions-Instanz)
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'methode' });
  if (!KEY || !TO) return reply(req, 500, { error: 'konfiguration' });

  const origin = req.headers.get('origin') ?? '';
  if (ALLOWED.length && !ALLOWED.includes(origin)) return reply(req, 403, { error: 'herkunft' });

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return reply(req, 400, { error: 'eingabe' }); }

  // Honeypot: so tun, als wäre alles gut, aber nichts senden
  if (String(input.website ?? '').trim() !== '') return reply(req, 200, { ok: true });

  const name = oneLine(String(input.name ?? ''));
  const email = oneLine(String(input.email ?? ''));
  const message = String(input.message ?? '').replace(/\r\n/g, '\n').trim();
  if (!name || name.length > 100 || !MAIL.test(email) || email.length > 200 || !message || message.length > 3000) {
    return reply(req, 400, { error: 'eingabe' });
  }

  const who = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unbekannt';
  if (tooMany(who)) return reply(req, 429, { error: 'zu_viele' });

  // 1. E-Mail senden (das Ergebnis kommt in die Spalte mail_sent)
  let mailSent = false;
  let mailError = '';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [TO],
        reply_to: email,   // "Antworten" geht direkt an die Person
        subject: `Kontaktformular: Nachricht von ${name}`.slice(0, 150),
        text: `${message}\n\n--\n${name}\n${email}`,
        html: `<p>${esc(message).replace(/\n/g, '<br>')}</p><hr><p>${esc(name)}<br>${esc(email)}</p>`,
      }),
    });
    mailSent = res.ok;
    if (!res.ok) mailError = `Resend ${res.status} ${(await res.text()).slice(0, 300)}`;
  } catch (e) {
    mailError = `Resend Fehler ${(e as Error).name}`;
  }
  if (mailError) console.error(mailError);

  // 2. In der Datenbank speichern, auch wenn die E-Mail nicht ankam. Ein Fehler hier
  //    (nur Code loggen, nie den Inhalt) stoppt die Antwort nicht.
  try {
    const { error } = await db.from('contact_messages').insert({
      name, email, message, mail_sent: mailSent,
    });
    if (error) console.error('contact_messages', error.code);
  } catch (e) {
    console.error('contact_messages Fehler', (e as Error).name);
  }

  if (!mailSent) return reply(req, 502, { error: 'versand' });
  return reply(req, 200, { ok: true });
});
