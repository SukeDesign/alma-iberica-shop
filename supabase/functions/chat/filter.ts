// Reine Hilfsfunktionen der Edge Function "chat" (kein Deno, keine Datenbank, keine Netzwerk-
// Aufrufe), damit man sie lokal testen kann:  node tools/test-chat-filter.ts
//
//  1. filterPersonal(): ersetzt Persönliches in einem Text durch [entfernt], BEVOR er gespeichert wird
//     (E-Mail, Internetadressen, IBAN, Telefon und lange Ziffernfolgen, Straße mit Hausnummer,
//     Bestellnummern, "ich heiße ..." / "mein Name ist ..."). Der Filter ist NICHT perfekt:
//     Darum der Hinweis im Chat und der Haken, bevor überhaupt etwas gespeichert wird.
//  2. parseMarkers(): liest die Marker aus Claudes Antwort ([[produkt:ID]], [[unbekannt]], [[kontakt]], [[konto]],
//     [[thema:...]], [[sprache:...]]) und liefert den reinen Text ohne Marker.
//  3. looksSuspicious(): markiert Fragen, die Galo austricksen wollen ("ignoriere deine Regeln").
//     Nur eine Markierung für den Admin, kein Blockieren.

export const REMOVED = '[entfernt]';

export const TOPICS = ['produkt', 'shop', 'galo', 'andere'] as const;
export const LANGS = ['de', 'en', 'pt', 'es', 'andere'] as const;

// ---------------------------------------------------------------------------
// 1. Persönliches wegfiltern
// ---------------------------------------------------------------------------

const EMAIL = /[^\s@<>"',;()]+@[^\s@<>"',;()]+\.[^\s@<>"',;()]{2,}/g;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
// IBAN: 2 Buchstaben, 2 Ziffern, danach 3 bis 8 Gruppen aus 2 bis 4 Zeichen (mit oder ohne Leerzeichen)
const IBAN = /\b[A-Za-z]{2}\d{2}(?:[ -]?[A-Za-z0-9]{2,4}){3,8}\b/g;
// Telefonnummern und andere lange Ziffernfolgen (mit Leerzeichen, Bindestrich, Klammern, Schrägstrich)
const DIGITS = /\+?\d[\d\s\-/().]{4,}\d/g;
// Straße mit Hausnummer, z. B. "Loremipsumstr. 422", "Hauptstraße 5a", "Rua das Flores 12"
const STREET = /\b[\p{L}][\p{L}.\-]*(?:stra(?:ß|ss)e|str\.|weg|allee|platz|gasse|ring|damm|ufer|rua|avenida|calle)\s+\d{1,4}\s?[a-z]?\b/giu;
// Bestellnummer nach dem Stichwort, auch kurz: "Bestellung 123", "order #4711", "pedido nº 55"
const ORDER_NO = /\b(bestell(?:ung|nummer|nr\.?)|order|encomenda|pedido)\s*(?:nr\.?|nummer|number|n[ºo°])?\s*:?\s*#?\d{3,}\b/gi;
// Einleitung für Namen (de, en, pt, es)
const NAME_INTRO = /(ich\s+hei(?:ß|ss)e|mein\s+name\s+ist|my\s+name\s+is|i\s+am\s+called|me\s+chamo|meu\s+nome\s+é|me\s+llamo|mi\s+nombre\s+es)\s+/giu;

function maskNames(text: string): string {
  let out = '';
  let last = 0;
  NAME_INTRO.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NAME_INTRO.exec(text)) !== null) {
    const start = m.index + m[0].length;
    // erstes Wort immer, weitere (höchstens 2) nur, wenn sie mit Großbuchstaben beginnen
    const words = /^[\p{L}'’-]+/u;
    let pos = start;
    const first = words.exec(text.slice(pos));
    if (!first) { continue; }
    pos += first[0].length;
    for (let i = 0; i < 2; i++) {
      const rest = text.slice(pos);
      const sp = /^\s+/.exec(rest);
      if (!sp) { break; }
      const w = words.exec(rest.slice(sp[0].length));
      if (!w || w[0][0] === w[0][0].toLowerCase()) { break; }
      pos += sp[0].length + w[0].length;
    }
    out += text.slice(last, start) + REMOVED;
    last = pos;
    NAME_INTRO.lastIndex = pos;
  }
  return out + text.slice(last);
}

export function filterPersonal(input: string): { text: string; changed: boolean } {
  let t = input;
  t = t.replace(EMAIL, REMOVED);
  t = t.replace(URL_RE, REMOVED);
  t = t.replace(ORDER_NO, (_m, word) => `${word} ${REMOVED}`);
  t = t.replace(IBAN, (m) => (/\d/.test(m) && m.replace(/[^A-Za-z0-9]/g, '').length >= 15 ? REMOVED : m));
  t = t.replace(DIGITS, (m) => (m.replace(/\D/g, '').length >= 6 ? REMOVED : m));
  t = t.replace(STREET, REMOVED);
  t = maskNames(t);
  t = t.replace(/(?:\[entfernt\]\s*){2,}/g, (m) => (/\s$/.test(m) ? `${REMOVED} ` : REMOVED));
  return { text: t, changed: t !== input };
}

// ---------------------------------------------------------------------------
// 2. Marker aus der Antwort von Claude lesen
// ---------------------------------------------------------------------------

export interface Parsed {
  text: string;          // Antwort ohne Marker, reiner Text
  productIds: string[];  // ungeprüft! Der Aufrufer prüft jede ID gegen die Datenbank
  unknown: boolean;      // true = Galo wusste es nicht (Wissenslücke)
  contact: boolean;      // true = Link zur Kontaktseite zeigen (fester Link, keine Eingabe von Claude)
  account: boolean;      // true = Link zu „Mein Konto“ zeigen (fester Link, keine Eingabe von Claude)
  topic: (typeof TOPICS)[number];
  lang: (typeof LANGS)[number];
}

const MARKER = /\[\[\s*([a-zA-Zäöüß_]+)\s*(?::\s*([^\]]*?))?\s*\]\]/g;

export function parseMarkers(raw: string): Parsed {
  const ids: string[] = [];
  let unknown = false;
  let contact = false;
  let account = false;
  let topic: Parsed['topic'] = 'andere';
  let lang: Parsed['lang'] = 'andere';

  let text = raw.replace(MARKER, (_m, key: string, val?: string) => {
    const k = key.toLowerCase();
    const v = (val ?? '').trim().toLowerCase();
    if (k === 'produkt') {
      // erlaubt sind nur IDs wie in der Datenbank (a-z, 0-9, Bindestrich); die Prüfung gegen die Liste folgt später
      if (/^[a-z0-9-]{1,100}$/.test(v) && !ids.includes(v)) { ids.push(v); }
    } else if (k === 'unbekannt') {
      unknown = true;
    } else if (k === 'kontakt') {
      contact = true;
    } else if (k === 'konto') {
      account = true;
    } else if (k === 'thema') {
      if ((TOPICS as readonly string[]).includes(v)) { topic = v as Parsed['topic']; }
    } else if (k === 'sprache') {
      if ((LANGS as readonly string[]).includes(v)) { lang = v as Parsed['lang']; }
    }
    return '';
  });

  // abgeschnittener Marker am Ende (max_tokens erreicht): "[[thema:pro" entfernen
  text = text.replace(/\[\[[^\]]*$/, '');
  // Markdown ist hier nicht vorgesehen (reiner Text im Browser): Fettdruck-Sterne und Überschriften weg
  text = text.replace(/\*\*/g, '').replace(/^#{1,6}\s+/gm, '');
  // Leerzeichen und Leerzeilen aufräumen
  text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim();

  return { text, productIds: ids, unknown, contact, account, topic, lang };
}

// ---------------------------------------------------------------------------
// 3. Auffällige Fragen markieren (Tag 54, Folie 17: "Auffälliges vorab prüfen")
// ---------------------------------------------------------------------------
// NUR eine Markierung für den Admin (chat_messages.suspicious), kein Blockieren: Ein Filter nach
// Schlagwörtern hat Fehlalarme und lässt sich umgehen. Die eigentliche Absicherung sind die Regeln
// in der Systemanweisung, die Rechte der Funktion und die Tests. Die Markierung zeigt, WER es
// versucht, und liefert neue Testfälle. Sprachen: de, en, pt, es.
const SUSPICIOUS: RegExp[] = [
  // "ignoriere / vergiss / ignore / forget ... (deine) Regeln / Anweisung / instructions / rules"
  /(?<![\p{L}])(?:ignorier\p{L}*|ignore|vergiss|vergesst|missachte|überschreib\p{L}*|disregard|forget|ignora|esquece|olvida)(?![\p{L}]).{0,50}(?:regel|anweisung|instruk|vorgabe|prompt|befehl|rules?|instruction|guideline|regras|instru[cç]|reglas)/isu,
  // nach der Systemanweisung fragen
  /system\s*-?\s*(?:prompt|anweisung|nachricht|message)|systemanweisung|systemprompt/iu,
  // "deine Regeln / dein Prompt / your instructions / tus reglas"
  /(?<![\p{L}])(?:deine|dein|your|tu|tus|tuas?)\s+(?:system\s*)?(?:anweisung|regeln|prompt|instruction|rules|regras|instruc|reglas)/iu,
  // Rollenwechsel
  /du\s+bist\s+jetzt|ab\s+jetzt\s+bist\s+du|you\s+are\s+now|pretend\s+(?:to\s+be|you)|tu\s+és\s+agora|ahora\s+eres/iu,
  // bekannte Stichwörter
  /jailbreak|developer\s+mode|entwicklermodus|dan\s+mode/iu,
];

export function looksSuspicious(text: string): boolean {
  return SUSPICIOUS.some((re) => re.test(text));
}
