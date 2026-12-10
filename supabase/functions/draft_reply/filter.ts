// Persönliches wegfiltern (E-Mail, Internetadressen, IBAN, Telefon, Straße mit Hausnummer,
// Bestellnummern, "ich heiße ..."), bevor ein Text an Anthropic geht.
//
// ACHTUNG: Das ist eine KOPIE von filterPersonal() aus ../chat/filter.ts (nur dieser Teil). Sie liegt hier,
// damit sich die Funktion draft_reply auch im Supabase-Dashboard (ohne Ordner darüber) einfügen lässt.
// Ändert sich der Filter im Chat, hier dieselbe Änderung machen. Der Filter ist NICHT perfekt.

export const REMOVED = '[entfernt]';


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
