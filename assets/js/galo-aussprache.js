/* =========================================================================
   Galo: Aussprache-Korrektur für die Spracheingabe (lädt VOR galo.js, nur auf den Chat-Seiten)
   Problem: Die Spracherkennung des Browsers läuft auf Deutsch (de-DE). Portugiesische und spanische Wörter hört sie
   deshalb falsch („Schurisso“ statt Chouriço, „Pastais de Nada“ statt Pastéis de Nata). Das Modell des Browsers lässt
   sich nicht trainieren. Darum gleicht dieses Modul den erkannten TEXT mit dem Wortschatz des Shops ab
   (Produktnamen und Marken aus window.AI_PRODUCTS, dazu eine kurze Liste portugiesischer Begriffe) und schreibt
   ähnlich KLINGENDE Wörter in die richtige Schreibweise um.
   Wie: Jedes Wort wird in einen Lautschlüssel umgewandelt (deutsche Schreibweise und portugiesische Schreibweise
   ergeben denselben Schlüssel, z. B. sch/ch/x/j/ç = s, ou = o, ei/ai = a, v/w = f, d = t, b = p). Dann wird der
   Abstand der Schlüssel gemessen (Vokale zählen weniger als Konsonanten). Nur wenn er klein genug ist, wird ersetzt.
   Es wird NIE Audio verarbeitet, nur der Text, den der Browser schon geliefert hat. Nichts geht an einen Server.
   Neue Produkte: kommen automatisch dazu (Namen und Marken aus AI_PRODUCTS); nur zusätzliche Begriffe unten in EXTRA.
   Prüfskript: node tools/test-aussprache.ts
   ========================================================================= */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.GaloAussprache = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* Begriffe, die nicht (oder nicht immer) als Produktname im Shop stehen, aber oft gesagt werden.
     Es wird nur die Schreibweise angeglichen; was Galo dazu sagen darf, steht weiter in der Produktliste. */
  var EXTRA = [
    'Pastéis de Nata', 'Chouriço', 'Linguiça', 'Alheira', 'Farinheira', 'Bacalhau', 'Presunto',
    'Francesinha', 'Bifana', 'Sardinhas', 'Vinho do Porto', 'Vinho Verde', 'Ginjinha', 'Moscatel', 'Queijo da Serra',
    'Azeitonas', 'Piri-Piri', 'Jamón Ibérico', 'Manchego', 'Alentejo', 'Douro', 'Setúbal', 'Açores', 'Galo de Barcelos'
  ];
  /* Echte deutsche Wörter, die nie umgeschrieben werden (klingen ähnlich wie ein Begriff oben) */
  var STOP = { pasta: 1, pastete: 1, pasteten: 1, pastell: 1, paste: 1, honig: 1, kaffee: 1 };
  var ES = /\b(queso|jam[oó]n|ib[eé]rico|manchego|rioja|bodega|finca|dehesa|bellota|llanura|vega|alta|real)\b/i;   // spanische Begriffe (sonst portugiesisch)
  var PREP =/^(de|da|do|das|dos|em|com|e|a|o|mit|in|und)$/i;
  var WINDOW_MAX = 4;   // so viele Wörter des Sprechers dürfen zu einem Begriff zusammengefasst werden (Pasteis de nada → 3)

  function isV(c) { return c === 'a' || c === 'e' || c === 'i' || c === 'o' || c === 'u'; }

  /* Lautschlüssel: deutsche und portugiesische Schreibweise desselben Klangs ergeben dasselbe */
  function key(s) {
    s = String(s || '').toLowerCase().replace(/ç/g, 's').replace(/ß/g, 'ss');
    s = s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
    s = s.replace(/nh|nj/g, 'n').replace(/lh|lj/g, 'l')   // pt „nh/lh“ schreibt Deutsch oft „nj/lj“
         .replace(/sch|ch|sh|x|j|z/g, 's')           // Zischlaute: ch (pt) = sch (de) = x = j
         .replace(/ph/g, 'f').replace(/qu/g, 'k').replace(/ck/g, 'k')
         .replace(/c(?=[eiy])/g, 's').replace(/[cqg]/g, 'k')
         .replace(/[vw]/g, 'f').replace(/d/g, 't').replace(/b/g, 'p')
         .replace(/ou|au|ao/g, 'o').replace(/ei|ey|ai|ay|ae/g, 'a').replace(/ie/g, 'i')
         .replace(/y/g, 'i').replace(/h/g, '')
         .replace(/(.)\1+/g, '$1');
    return s;
  }

  /* gewichteter Abstand: Vokal gegen Vokal kostet wenig, ein Vokal mehr oder weniger auch */
  function ic(c) { return isV(c) ? 0.5 : 1; }
  function dist(a, b) {
    var m = a.length, n = b.length, prev = [0], cur, i, j, ca, cb, sub;
    for (j = 1; j <= n; j++) { prev[j] = prev[j - 1] + ic(b.charAt(j - 1)); }
    for (i = 1; i <= m; i++) {
      ca = a.charAt(i - 1); cur = [prev[0] + ic(ca)];
      for (j = 1; j <= n; j++) {
        cb = b.charAt(j - 1);
        sub = ca === cb ? 0 : (isV(ca) && isV(cb) ? 0.4 : 1);
        cur[j] = Math.min(prev[j] + ic(ca), cur[j - 1] + ic(cb), prev[j - 1] + sub);
      }
      prev = cur;
    }
    return prev[n];
  }
  function limit(len) { return Math.min(0.3, Math.max(0.16, 0.16 + (len - 6) * 0.015)); }   // kurze Wörter streng, lange großzügiger

  /* Wortschatz bauen: Produktnamen (ohne Mengen), erstes und zweites Wort, Marken, dazu EXTRA */
  function buildTerms(products) {
    var out = [], seen = {};
    function add(t) {
      t = String(t || '').replace(/\s+/g, ' ').trim();
      var k = key(t);
      if (k.length < 4 || seen[k]) { return; }
      seen[k] = 1; out.push({ text: t, key: k, lang: ES.test(t) ? 'es' : 'pt' });   // Sprache zum Vorlesen
    }
    EXTRA.forEach(add);
    (products || []).forEach(function (p) {
      if (!p) { return; }
      var seg = String(p.name || '').split(',')[0],
          w = seg.split(/\s+/).filter(function (x) { return x && !/[\d.]/.test(x); });
      if (w.length) {
        add(w.join(' '));
        add(w[0]);
        if (w.length > 2 && !PREP.test(w[1])) { add(w[0] + ' ' + w[1]); }
      }
      if (p.brand) { add(p.brand); }
    });
    return out;
  }

  /* Text korrigieren: { text, hits, cost } (hits = erkannte Begriffe, cost = Summe der Abstände, kleiner ist besser) */
  function fix(text, terms) {
    var toks = String(text || '').split(/\s+/).filter(Boolean).map(function (t) {
      var m = t.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
      return { raw: t, pre: m[1], core: m[2], post: m[3], key: key(m[2]) };
    });
    var n = toks.length, cands = [], i, size, j, k, wk, term, tk, d, cost, used = [], chosen = [], hits = 0, total = 0, out = [], c;
    if (!terms || !terms.length || !n) { return { text: String(text || '').trim(), hits: 0, cost: 0 }; }
    for (i = 0; i < n; i++) {
      wk = '';
      for (size = 1; size <= WINDOW_MAX && i + size <= n; size++) {
        wk += toks[i + size - 1].key;
        if (wk.length < 4) { continue; }
        if (size === 1 && STOP[toks[i].core.toLowerCase()]) { continue; }
        for (k = 0; k < terms.length; k++) {
          term = terms[k]; tk = term.key;
          if (wk === tk) { cost = 0; }
          else {
            if (tk.length < 5 || wk.length < 5) { continue; }
            if (wk.charAt(0) !== tk.charAt(0)) { continue; }
            if (Math.abs(wk.length - tk.length) > Math.max(2, tk.length * 0.25)) { continue; }
            d = dist(wk, tk); cost = d / tk.length;
            if (cost > limit(tk.length)) { continue; }
          }
          cands.push({ i: i, size: size, term: term, cost: cost });
        }
      }
    }
    cands.sort(function (a, b) { return (a.cost - 0.02 * a.size) - (b.cost - 0.02 * b.size); });   // bester Treffer zuerst, längere Begriffe leicht bevorzugt
    cands.forEach(function (c) {
      for (j = c.i; j < c.i + c.size; j++) { if (used[j]) { return; } }
      for (j = c.i; j < c.i + c.size; j++) { used[j] = true; }
      chosen[c.i] = c; hits++; total += c.cost;
    });
    for (i = 0; i < n; i++) {
      c = chosen[i];
      if (c) { out.push(toks[i].pre + c.term.text + toks[i + c.size - 1].post); i += c.size - 1; }
      else if (!used[i]) { out.push(toks[i].raw); }
    }
    return { text: out.join(' '), hits: hits, cost: total };
  }

  /* Aus mehreren Erkennungs-Alternativen (Browser liefert bis zu maxAlternatives) die beste wählen:
     die mit den meisten Treffern im Wortschatz, bei Gleichstand die mit dem kleinsten Abstand, dann die erste (beste des Browsers) */
  function best(alts, terms) {
    var bestF = null, bestS = -1e9, i, f, s;
    for (i = 0; i < alts.length; i++) {
      f = fix(alts[i], terms);
      s = f.hits * 10 - f.cost * 5 - i * 0.01;
      if (s > bestS) { bestS = s; bestF = f; }
    }
    return bestF ? bestF.text : '';
  }

  /* Fürs Vorlesen: Text in Stücke teilen, damit Namen aus dem Wortschatz mit portugiesischer (oder spanischer) Stimme
     gesprochen werden können. Antwort: [{ t: Text, lang: 'pt' | 'es' | '' }] (leer = normale Sprache der Antwort).
     Gesucht wird die genaue Schreibweise (Galo schreibt die Namen richtig), ohne Rücksicht auf Groß-/Kleinschreibung und Akzente. */
  function fold(s) {   // Akzente weg, Länge bleibt gleich (Buchstabe für Buchstabe), damit die Positionen passen
    var o = '', i;
    for (i = 0; i < s.length; i++) { o += s.charAt(i).normalize('NFD').charAt(0); }
    return o.toLowerCase();
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function split(text, terms) {
    text = String(text || '');
    if (!terms || !terms.length || !text) { return [{ t: text, lang: '' }]; }
    var list = terms.slice().sort(function (a, b) { return b.text.length - a.text.length; }), langOf = {}, parts = [];
    list.forEach(function (t) { var f = fold(t.text); if (!langOf[f]) { langOf[f] = t.lang; parts.push(esc(f).replace(/ /g, '\\s+')); } });
    var re = new RegExp('(?<![\\p{L}\\p{N}])(?:' + parts.join('|') + ')(?![\\p{L}\\p{N}])', 'gu'),
        folded = fold(text), out = [], last = 0, m;
    function push(t, lang) {
      if (!t) { return; }
      var p = out[out.length - 1];
      if (p && p.lang === lang) { p.t += t; } else { out.push({ t: t, lang: lang }); }
    }
    while ((m = re.exec(folded))) {
      push(text.slice(last, m.index), '');
      push(text.slice(m.index, m.index + m[0].length), langOf[m[0].replace(/\s+/g, ' ')] || 'pt');
      last = m.index + m[0].length;
    }
    push(text.slice(last), '');
    return out.length ? out : [{ t: text, lang: '' }];
  }

  return { key: key, dist: dist, buildTerms: buildTerms, fix: fix, best: best, split: split };
});
