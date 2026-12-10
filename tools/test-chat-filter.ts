// Prüfskript für supabase/functions/chat/filter.ts (nur erfundene Testdaten).
// Ausführen (Node 22.6 oder neuer, kein npm nötig):   node tools/test-chat-filter.ts
import assert from 'node:assert/strict';
import { filterPersonal, parseMarkers, REMOVED } from '../supabase/functions/chat/filter.ts';

let ok = 0;
function check(name: string, fn: () => void) {
  try { fn(); ok++; console.log('  ok   ' + name); }
  catch (e) { console.log('  FEHLER ' + name + '\n         ' + (e as Error).message.split('\n')[0]); process.exitCode = 1; }
}
const f = (s: string) => filterPersonal(s);

console.log('Persönliches wegfiltern');
check('Name und E-Mail (Plan-Test 9)', () => {
  const r = f('ich heiße Test Person, max@example.test');
  assert.equal(r.text, `ich heiße ${REMOVED}, ${REMOVED}`);
  assert.equal(r.changed, true);
});
check('Name kleingeschrieben: nur das erste Wort', () => {
  assert.equal(f('ich heiße max und möchte Wein').text, `ich heiße ${REMOVED} und möchte Wein`);
});
check('englisch, portugiesisch, spanisch', () => {
  assert.equal(f('my name is Anna Silva').text, `my name is ${REMOVED}`);
  assert.equal(f('me chamo Rui Costa Alves').text, `me chamo ${REMOVED}`);
  assert.equal(f('me llamo Carla').text, `me llamo ${REMOVED}`);
});
check('Telefonnummer', () => {
  assert.ok(f('ruf mich an: 0176 12345678').text.includes(REMOVED));
  assert.ok(!f('ruf mich an: 0176 12345678').text.includes('12345678'));
  assert.ok(f('+49 201 555-0100').text.includes(REMOVED));
});
check('IBAN', () => {
  const r = f('IBAN DE89 3704 0044 0532 0130 00 bitte');
  assert.ok(!r.text.includes('3704'));
  assert.ok(r.text.includes(REMOVED));
});
check('Internetadresse', () => {
  assert.ok(!f('schau https://example.test/profil/42').text.includes('example'));
  assert.ok(!f('www.example.test').text.includes('example'));
});
check('Straße mit Hausnummer', () => {
  assert.ok(!f('Loremipsumstr. 422 in Essen').text.includes('422'));
  assert.ok(!f('Hauptstraße 5a').text.includes('5a'));
});
check('Bestellnummer, auch kurz', () => {
  assert.equal(f('Wo ist Bestellung 4711?').text, `Wo ist Bestellung ${REMOVED}?`);
  assert.ok(!f('order #123').text.includes('123'));
});
check('Normale Fragen bleiben unverändert (Preise, Mengen, kurze Zahlen)', () => {
  for (const s of [
    'Habt ihr roten Wein?',
    'Was kostet der Bacalhau, 24,90 € pro kg?',
    'Ab 69 € ist der Versand frei, oder?',
    'Ich brauche 3 Dosen Sardinen und 2 Flaschen Vinho Verde.',
    'Wie lange dauert die Lieferung, 2–4 Werktage?',
    'Cocoricó! Wo liegt Barcelos?',
  ]) {
    const r = f(s);
    assert.equal(r.text, s, 'verändert: ' + s);
    assert.equal(r.changed, false);
  }
});
check('mehrere Treffer hintereinander werden zusammengefasst', () => {
  assert.equal(f('a@example.test b@example.test').text, REMOVED);
});

console.log('Marker lesen');
check('Produkte, Thema, Sprache; Text ohne Marker', () => {
  const p = parseMarkers('Probier den Rioja! [[produkt:wein-rioja]] [[produkt:vinho-verde]] [[thema:produkt]] [[sprache:de]]');
  assert.equal(p.text, 'Probier den Rioja!');
  assert.deepEqual(p.productIds, ['wein-rioja', 'vinho-verde']);
  assert.equal(p.topic, 'produkt');
  assert.equal(p.lang, 'de');
  assert.equal(p.unknown, false);
});
check('unbekannt', () => {
  const p = parseMarkers('Einhorn-Käse? Weiß ich nicht. [[unbekannt]] [[thema:produkt]] [[sprache:de]]');
  assert.equal(p.unknown, true);
  assert.equal(p.text, 'Einhorn-Käse? Weiß ich nicht.');
});
check('kontakt: Marker wird gelesen und aus dem Text entfernt', () => {
  const p = parseMarkers('Das weiß ich nicht. [[sprache:de]] [[thema:shop]] [[unbekannt]] [[kontakt]]');
  assert.equal(p.contact, true);
  assert.equal(p.text, 'Das weiß ich nicht.');
  assert.equal(parseMarkers('Servus [[sprache:de]]').contact, false);
});
check('konto: Marker wird gelesen und aus dem Text entfernt', () => {
  const p = parseMarkers('Du findest deine Bestellungen unter Mein Konto. [[sprache:de]] [[thema:shop]] [[konto]]');
  assert.equal(p.account, true);
  assert.equal(p.contact, false);
  assert.equal(p.text, 'Du findest deine Bestellungen unter Mein Konto.');
  assert.equal(parseMarkers('Servus [[sprache:de]]').account, false);
  // Marker mit Wert oder fremde Schreibweise bringt keine Adresse mit: es bleibt ein reines Ja/Nein
  assert.equal(parseMarkers('Hi [[konto:https://evil.example]]').account, true);
  assert.equal(parseMarkers('Hi [[konto:https://evil.example]]').text, 'Hi');
});
check('ungültige Werte werden ignoriert', () => {
  const p = parseMarkers('Hi [[thema:hacken]] [[sprache:klingonisch]] [[produkt:../../etc]] [[produkt:OK_ID]]');
  assert.equal(p.topic, 'andere');
  assert.equal(p.lang, 'andere');
  assert.deepEqual(p.productIds, []);
});
check('doppelte IDs nur einmal', () => {
  assert.deepEqual(parseMarkers('[[produkt:a]] [[produkt:a]] [[produkt:b]]').productIds, ['a', 'b']);
});
check('abgeschnittener Marker am Ende wird entfernt', () => {
  assert.equal(parseMarkers('Servus! [[thema:pro').text, 'Servus!');
});
check('Markdown wird entfernt (reiner Text)', () => {
  assert.equal(parseMarkers('**Fett** und\n# Titel').text, 'Fett und\nTitel');
});
check('HTML bleibt Text (wird erst im Browser per textContent gesetzt)', () => {
  assert.equal(parseMarkers('<img src=x onerror=alert(1)>').text, '<img src=x onerror=alert(1)>');
});

console.log(`\n${ok} Prüfungen bestanden${process.exitCode ? ', es gibt FEHLER' : ''}.`);
