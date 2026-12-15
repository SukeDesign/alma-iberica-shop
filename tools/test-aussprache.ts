// Prüfskript für assets/js/galo-aussprache.js (Aussprache-Korrektur der Spracheingabe; nur erfundene Testsätze).
// Ausführen (Node 22.6 oder neuer, kein npm nötig; vorher einmal python build.py):   node tools/test-aussprache.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import mod from '../assets/js/galo-aussprache.js';

const A = mod as any;
const win: any = {};
new Function('window', readFileSync(new URL('../assets/js/products.js', import.meta.url), 'utf8'))(win);
const terms = A.buildTerms(win.AI_PRODUCTS);

let ok = 0;
function check(name: string, fn: () => void) {
  try { fn(); ok++; console.log('  ok   ' + name); }
  catch (e) { console.log('  FEHLER ' + name + '\n         ' + (e as Error).message.split('\n')[0]); process.exitCode = 1; }
}
const f = (s: string) => A.fix(s, terms).text;

console.log('Wortschatz');
check('Produkte aus products.js sind drin', () => {
  assert.ok(win.AI_PRODUCTS.length > 10);
  assert.ok(terms.some((t: any) => t.text === 'Pastéis de Nata'));
  assert.ok(terms.some((t: any) => t.text === 'Chouriço de Carne'));
});

console.log('Chouriço (so könnte die deutsche Erkennung es schreiben)');
for (const v of ['Schurisso', 'Schorizo', 'Churiso', 'Chorizo', 'Schurizo', 'Chouriço', 'Schoriso', 'Churisso']) {
  check(v, () => assert.equal(f('Ich möchte ' + v + ' kaufen'), 'Ich möchte Chouriço kaufen'));
}
check('Chouriço de Carne bleibt als Ganzes', () => assert.equal(f('Schurisso de Carne'), 'Chouriço de Carne'));

console.log('Pastéis de Nata');
for (const v of ['Pastais de Nada', 'Pasteis de Nata', 'Pastéis de Nata', 'Paschtaisch de Nada', 'Pasteis denata', 'Pastel de Nata', 'Pastais de Natta', 'Pasteis de Nada']) {
  check(v, () => assert.equal(f('Habt ihr ' + v + '?'), 'Habt ihr Pastéis de Nata?'));
}
check('Satzzeichen bleiben außen', () => assert.equal(f('Was kosten Pastais de Nada, bitte?'), 'Was kosten Pastéis de Nata, bitte?'));

console.log('weitere Begriffe');
check('Bacalhau', () => assert.equal(f('Bakaljau'), 'Bacalhau'));
check('Farinheira', () => assert.equal(f('Farinjeira'), 'Farinheira'));
check('Alheira', () => assert.equal(f('eine Aleira'), 'eine Alheira'));
check('Sardinhas', () => assert.equal(f('Sardinjas'), 'Sardinhas'));

console.log('nichts Unnötiges ändern');
for (const s of ['Habt ihr Pasta?', 'Wie lange dauert der Versand?', 'Ich suche einen Rotwein zum Käse', 'Was kostet der Honig', 'Gibt es Gutscheine', 'Wer bist du, Galo?']) {
  check(s, () => assert.equal(f(s), s));
}

console.log('Alternativen');
check('wählt die Alternative mit Treffer', () => {
  assert.equal(A.best(['Habt ihr Kurs im Haus', 'Habt ihr Schurisso'], terms), 'Habt ihr Chouriço');
});
check('ohne Treffer bleibt die erste', () => {
  assert.equal(A.best(['Hallo Galo', 'Hallo Gallo'], terms), 'Hallo Galo');
});

console.log('Vorlesen: Stimmen je Stück');
const sp = (s: string) => A.split(s, terms).map((x: any) => (x.lang || 'de') + ':' + x.t);
check('Name wird herausgeschnitten', () => {
  assert.deepEqual(sp('Die Pastéis de Nata kosten 6,90 €.'), ['de:Die ', 'pt:Pastéis de Nata', 'de: kosten 6,90 €.']);
});
check('Akzente und Groß/Klein egal', () => {
  assert.deepEqual(sp('probier chourico de carne'), ['de:probier ', 'pt:chourico de carne']);
});
check('Marke und spanisches Produkt', () => {
  const r = sp('Von Casa do Monte oder den Jamón Ibérico de Bellota');
  assert.ok(r.includes('pt:Casa do Monte'));
  assert.ok(r.some((x: string) => x.startsWith('es:') && x.includes('Jamón')));
});
check('ohne Treffer ein Stück', () => assert.deepEqual(sp('Der Versand dauert zwei Tage.'), ['de:Der Versand dauert zwei Tage.']));
check('Wortgrenze: Teile von Wörtern zählen nicht', () => assert.deepEqual(sp('Moschusochsen'), ['de:Moschusochsen']));

console.log('\n' + ok + ' Prüfungen bestanden' + (process.exitCode ? ', es gab FEHLER' : ''));
