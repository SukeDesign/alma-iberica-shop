/* =========================================================================
   ALMA IBÉRICA – db.js: Produktdaten aus der Datenbank (Supabase)
   =========================================================================
   Läuft NACH alma.js. Holt Name, Marke, Preis, Bestand, Kurztext und die Filterwerte
   (Kategorie, Region, Allergene, Bio, Traditionell, Kühlware) aus der
   Tabelle products (nur aktive Produkte) und überschreibt damit die festen
   Werte aus dem HTML und aus products.js. Die Kategorie-Liste (Filter im Shop,
   Suche) kommt aus der Tabelle categories, die Regionen-Liste aus regions.

   Das HTML bleibt der Rückfall: Die Seite funktioniert auch ohne JavaScript
   und für Suchmaschinen. Kaufen ist aber erst mit den echten Werten möglich:
   - solange geladen wird und wenn die Datenbank nicht antwortet, ist
     "In den Warenkorb" gesperrt (bei Fehler zusätzlich ein Hinweis).
   - nicht aktive Produkte verschwinden aus Shop, Suche und Produktseite.

   WICHTIG: Spalten immer namentlich abfragen, nie select('*'): Der Besucher
   darf reorder_level nicht lesen (grant in supabase/schema.sql), "select *"
   würde mit 42501 abgelehnt.
   ========================================================================= */
(function () {
  'use strict';
  var CFG = window.AI_SUPABASE;
  var ROOT = document.body.dataset.root || '';   // '' im Stammordner (Deutsch), '../' in en/, pt/, es/
  var LANG = window.AI_LANG || 'de', LOC = window.AI_LOCALE || 'de-DE';
  var tx = window.AI_t || function (k) { return k; };   // Texte der Seitensprache (assets/js/i18n-<sprache>.js, erzeugt von build.py)
  var PRODUCTS = window.AI_PRODUCTS || [];
  var COLS = 'id,name,brand,price_cents,amount,unit,stock,cool,description,allergens,region_id,category_id,bio,trad,rating,rating_count,badges,img';
  var IMG_V = '?v=2';   // wie in alma.js
  // KI-Kennzeichnung je Bild (aus build.py, Liste window.AI_IMAGES)
  var AI_IMG = {}; (window.AI_IMAGES || []).forEach(function (x) { AI_IMG[x.img] = x.ai; });
  // Hochgeladene Bilder (Verwaltung, Reiter „Bilder“): Datei im öffentlichen Speicher, Alt-Text und Bildnachweis in der Tabelle images.
  // window.AI_UPLOADS = { kurzname: { url, small, alt } } liest auch alma.js (Warenkorb, Suche, Schnellansicht).
  var UPLOADS = window.AI_UPLOADS = window.AI_UPLOADS || {};
  function imgSrc(name, small) { var u = UPLOADS[name]; return u ? (small ? u.small : u.url) : ROOT + 'assets/img/' + name + (small ? '-s' : '') + '.webp' + IMG_V; }
  function imgAlt(name, fallback) { var u = UPLOADS[name]; return u && u.alt ? u.alt : fallback; }
  function storageUrl(path) { return CFG.url.replace(/\/$/, '') + '/storage/v1/object/public/product-images/' + path; }
  // Seite „Bildnachweis“ (credits.html): Nachweis der hochgeladenen Bilder unter die feste Liste hängen (nur textContent)
  function creditCell(label, text, href) {
    var td = document.createElement('td'); td.setAttribute('data-label', label);
    if (href && /^https:\/\//.test(href)) {
      var a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text;
      var v = document.createElement('span'); v.className = 'visually-hidden'; v.textContent = ' ' + tx('js.new_tab'); a.appendChild(v); td.appendChild(a);
    } else { td.textContent = text; }
    return td;
  }
  function applyCredits(rows) {
    var tb = $('[data-credits-db]'); if (!tb) { return; }
    rows.forEach(function (r) {
      var tr = document.createElement('tr'), th = document.createElement('th');
      th.scope = 'row'; th.textContent = r.alt; tr.appendChild(th);
      var origin = r.credit_open ? tx('js.credits.open_origin') : (r.origin_note || '–');
      if (r.ai_generated) { origin += ' ' + tx('js.credits.ai_note'); }
      tr.appendChild(creditCell(tx('credits.col.herkunft'), origin));
      tr.appendChild(creditCell(tx('credits.col.urheber'), r.author || tx('js.credits.open')));
      tr.appendChild(creditCell(tx('credits.col.lizenz'), r.license || tx('js.credits.open'), r.source_url));
      tb.appendChild(tr);
    });
  }
  function applyImages(rows) {
    applyCredits(rows);
    rows.forEach(function (r) {
      var key = String(r.path).replace(/\.webp$/, '');
      UPLOADS[key] = { url: storageUrl(r.path), small: storageUrl(r.path_small || r.path), alt: r.alt || '' };
      AI_IMG[key] = !!r.ai_generated;
    });
    // products.js kennt die KI-Kennzeichnung nur für Dateien aus dem Projekt
    PRODUCTS.forEach(function (p) { if (UPLOADS[p.img]) { p.ai = !!AI_IMG[p.img]; } });
  }
  var TIMEOUT_MS = 5000;
  var state = 'loading';   // loading | ok | error

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function eur(n) { return n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); }

  /* ---------- Kaufen sperren, solange die Datenbank nicht geantwortet hat ---------- */
  var BUY = '[data-add], [data-add-gift]';
  function lockButtons() {
    $$(BUY).forEach(function (b) {
      if (b.disabled) { return; }
      b.disabled = true; b.setAttribute('data-db-locked', '');
      var t = b.querySelector('.btn-label'); if (t && !b.hasAttribute('data-db-label')) { b.setAttribute('data-db-label', t.textContent); }
    });
  }
  function unlockButtons() {
    $$('[data-db-locked]').forEach(function (b) { b.disabled = false; b.removeAttribute('data-db-locked'); });
  }
  // Sperre auch für später erzeugte Knöpfe (Schnellansicht, Karten aus Vorlagen)
  document.addEventListener('click', function (e) {
    if (state !== 'ok' && e.target.closest && e.target.closest(BUY)) {
      e.stopPropagation(); e.preventDefault();
    }
  }, true);
  lockButtons();

  /* ---------- Hinweis bei Ausfall ---------- */
  function showError() {
    state = 'error';
    var main = $('main'); if (!main || $('[data-db-error]')) { return; }
    var box = document.createElement('div');
    box.className = 'alert alert-warning mb-0 rounded-0 text-center';
    box.setAttribute('role', 'alert'); box.setAttribute('data-db-error', '');
    box.textContent = tx('js.db.error');
    main.insertBefore(box, main.firstChild);
    lockButtons();
  }

  /* ---------- Hilfen für Karten ---------- */
  function stockNode(stock) {
    var s = document.createElement('span'), i = document.createElement('i');
    i.setAttribute('aria-hidden', 'true');
    if (stock === 0) { s.className = 'stock stock-out'; i.className = 'bi bi-x-circle'; s.appendChild(i); s.appendChild(document.createTextNode(' ' + tx('stock.out'))); }
    else if (stock !== null && stock <= 5) { s.className = 'stock stock-low'; i.className = 'bi bi-exclamation-circle'; s.appendChild(i); s.appendChild(document.createTextNode(' ' + tx('stock.low', { n: stock }))); }
    else { s.className = 'stock stock-ok'; i.className = 'bi bi-check-circle'; s.appendChild(i); s.appendChild(document.createTextNode(' ' + tx('stock.ok'))); }
    return s;
  }
  function setText(root, sel, text) { var x = $(sel, root); if (x) { x.textContent = text; } }

  function addButton(p) {
    var b = document.createElement('button'), i = document.createElement('i');
    b.type = 'button'; b.className = 'btn p-add'; i.setAttribute('aria-hidden', 'true');
    if (p.stock === 0) { b.disabled = true; b.title = tx('card.unavailable'); b.setAttribute('aria-label', tx('card.unavailable')); i.className = 'bi bi-cart-x-fill'; }
    else { b.setAttribute('data-add', p.id); b.title = tx('card.add'); b.setAttribute('aria-label', tx('card.add_named', { name: p.name })); i.className = 'bi bi-cart-fill'; }
    b.appendChild(i); return b;
  }

  function updateCard(card, p) {
    card.dataset.price = p.price; card.dataset.stock = p.stock === null ? '' : p.stock;
    card.dataset.cool = p.cool ? '1' : '0'; if (p.region) { card.dataset.region = p.region; } if (p.cat) { card.dataset.cat = p.cat; }
    card.dataset.bio = p.bio ? '1' : '0'; card.dataset.trad = p.trad ? '1' : '0'; card.dataset.allergens = p.allergens.toLowerCase(); card.dataset.name = p.name; card.dataset.brand = p.brand;
    setText(card, '.p-brand', p.brand);
    var a = $('.p-title a', card); if (a) { a.textContent = p.name; }
    setText(card, '.p-price', eur(p.price));
    setText(card, '.p-base', p.base + ' · ' + tx('card.vat'));
    var img = $('.p-media img', card);
    if (img) {
      img.alt = imgAlt(p.img, p.name);
      if (p.img) {
        img.src = imgSrc(p.img);
        // Badge „KI-generiert“ passend zum gewählten Bild
        var badge = $('.p-media .ai-badge', card);
        if (AI_IMG[p.img] && !badge) { badge = document.createElement('span'); badge.className = 'ai-badge'; badge.textContent = tx('badge.ai'); img.parentNode.after(badge); }
        else if (!AI_IMG[p.img] && badge) { badge.remove(); }
      }
    }
    var st = $('.p-body > div:last-child', card);
    if (st && $('.stock', st)) { st.textContent = ''; st.appendChild(stockNode(p.stock)); }
    var wrap = $('.p-add-wrap', card); if (wrap) { wrap.textContent = ''; wrap.appendChild(addButton(p)); }
  }

  /* ---------- Neue Produkte: nur in der Datenbank, noch nicht in build.py ----------
     Für sie gibt es keine fertige Karte im HTML. Wir kopieren eine vorhandene Karte als
     Vorlage und füllen sie mit den Datenbankwerten. Ohne Bild (img leer) wird ein neues
     Produkt nicht gezeigt, damit keine kaputten Bilder im Shop erscheinen. */
  var BADGES = { bestseller: ['badge-bestseller', tx('badge.bestseller')], 'new': ['badge-new', tx('badge.new')], cool: ['badge-cool', tx('badge.cool')], 'import': ['badge-import', tx('badge.import')] };
  function fillBadges(box, p) {
    if (!box) { return; }
    box.textContent = '';
    p.badges.concat(p.cool ? ['cool'] : []).forEach(function (b) {
      var x = BADGES[b]; if (!x) { return; }
      var s = document.createElement('span'); s.className = 'badge ' + x[0]; s.textContent = x[1]; box.appendChild(s);
    });
  }
  function starsNode(r) {
    var s = document.createElement('span'), v = r == null ? 0 : Number(r);
    var full = Math.floor(v), half = v - full >= 0.5 ? 1 : 0;
    s.className = 'stars'; s.setAttribute('role', 'img');
    s.setAttribute('aria-label', r == null ? tx('rating.none') : tx('rating.aria', { v: String(v).replace('.', ',') }));
    for (var i = 0; i < 5; i++) {
      var ic = document.createElement('i'); ic.setAttribute('aria-hidden', 'true');
      ic.className = 'bi ' + (i < full ? 'bi-star-fill' : (i === full && half ? 'bi-star-half' : 'bi-star'));
      s.appendChild(ic);
    }
    return s;
  }
  function makeCard(proto, p) {
    var c = proto.cloneNode(true);
    c.removeAttribute('hidden'); c.dataset.id = p.id; c.dataset.rating = p.rating == null ? '0' : String(p.rating);
    $$('a[href^="product.html"]', c).forEach(function (a) { a.href = 'product.html?id=' + encodeURIComponent(p.id); });
    var w = $('[data-wish]', c);
    if (w) { w.dataset.wish = p.id; w.setAttribute('aria-pressed', 'false'); w.setAttribute('aria-label', tx('wish.add_named', { name: p.name })); var wi = $('i', w); if (wi) { wi.className = 'bi bi-heart'; } }
    fillBadges($('.p-badges', c), p);
    var st = $('.stars', c); if (st) { st.parentNode.replaceChild(starsNode(p.rating), st); }
    setText(c, '.rating-count', '(' + p.ratingCount + ')');
    var st2 = $('.p-body > div:last-child', c); if (st2) { st2.textContent = ''; st2.appendChild(stockNode(p.stock)); }
    updateCard(c, p);   // Name, Marke, Preis, Bestand, Bild, Filterwerte, Kaufknopf
    return c;
  }
  function addNewProducts(byId, known) {
    var fresh = Object.keys(byId).filter(function (id) { return !known[id] && byId[id].img; }).map(function (id) { return byId[id]; });
    if (!fresh.length) { return; }
    var tpl = $('#card-tpl'), grid = $('[data-grid]');
    var proto = (tpl && tpl.content && $('.p-card', tpl.content)) || $('.p-card');
    fresh.forEach(function (p) {
      // Datenquelle für Suche, Schnellansicht, Warenkorb (alma.js)
      PRODUCTS.push({ id: p.id, name: p.name, brand: p.brand, cat: p.cat, region: p.region, price: p.price, base: p.base, img: p.img, desc: p.desc, cool: p.cool, stock: p.stock, ai: !!AI_IMG[p.img] });
      if (!proto) { return; }
      if (tpl && tpl.content) { tpl.content.appendChild(makeCard(proto, p)); }
      if (grid) { var col = document.createElement('div'); col.className = 'col'; col.appendChild(makeCard(proto, p)); grid.appendChild(col); }
    });
  }

  /* Produktseite eines neuen Produkts: Das HTML zeigt Bacalhau als Rückfall. Felder, die
     es nur in build.py gibt (Zutaten, Nährwerte, Hersteller-Anschrift), werden neutral ersetzt. */
  function fillNewPdp(pdp, d) {
    $$('[data-pdp] [data-wish], .sticky-buy [data-wish]').forEach(function (b) { b.dataset.wish = d.id; });
    fillBadges($('[data-pdp-badges]', pdp), d);
    var st = $('.stars', pdp);
    if (st) { st.parentNode.replaceChild(starsNode(d.rating), st); var cnt = $('[data-pdp-badges] ~ h1 + p > span:last-child', pdp); if (cnt) { cnt.textContent = tx('rating.count', { n: d.ratingCount }); } }
    var cat = (window.AI_CATS || {})[d.cat];
    var ing = $('#p-ingredients p'); if (ing) { ing.textContent = ''; var b = document.createElement('strong'); b.textContent = tx('pdp.ingredients_label'); ing.appendChild(b); ing.appendChild(document.createTextNode(' ' + tx('pdp.no_ingredients'))); }
    var nut = $('#p-nutrition'); if (nut) { nut.closest('.accordion-item').hidden = true; }
    var org = $('#p-origin .accordion-body');
    if (org) {
      org.textContent = tx('js.pdp.origin_loading', { brand: d.brand });
      if (d.region) {
        client.from('regions').select('name,country').eq('id', d.region).maybeSingle().then(function (r) {
          var place = r.data ? r.data.name + ', ' + r.data.country : tx('js.pdp.no_place');
          org.textContent = tx('js.pdp.origin', { place: place, brand: d.brand });
        });
      }
    }
  }

  /* ---------- Kategorien aus der Datenbank (Filterliste im Shop, Suche) ----------
     Das HTML (aus build.py) ist der Rückfall. Antwortet die Datenbank mit Kategorien, ersetzen sie
     die feste Liste: neue Kategorien erscheinen, umbenannte tragen den neuen Namen, gelöschte
     verschwinden. window.AI_CATS wird an Ort und Stelle geändert, weil alma.js dasselbe Objekt hält. */
  // Auf Seiten in anderen Sprachen gelten die Namen aus i18n/<sprache>.json (cat.<id>, region.<id>); nur Neues aus der Datenbank bleibt, wie es dort steht.
  function catName(r) { var k = 'cat.' + r.id, t = tx(k); return LANG !== 'de' && t !== k ? t : r.name; }
  function regName(r) { var k = 'region.' + r.id, t = tx(k); return LANG !== 'de' && t !== k ? t : r.name; }
  function applyCategories(rows) {
    var CATS = window.AI_CATS; if (!CATS) { return; }
    Object.keys(CATS).forEach(function (k) { delete CATS[k]; });
    rows.forEach(function (r) { CATS[r.id] = catName(r); });

    var first = $('[data-filter-form] input[name="kat"]');
    var menu = first && first.closest('.filter-menu'); if (!menu) { return; }
    var checked = {}; $$('input[name="kat"]:checked', menu).forEach(function (c) { checked[c.value] = true; });
    var fromUrl = (new URLSearchParams(location.search).get('kat') || '').split(',').filter(Boolean);   // mehrere mit Komma möglich
    fromUrl.forEach(function (k) { checked[k] = true; });
    menu.textContent = '';
    rows.forEach(function (r) {
      var box = document.createElement('div'), inp = document.createElement('input'), lab = document.createElement('label');
      box.className = 'filter-option';
      inp.className = 'form-check-input'; inp.type = 'checkbox'; inp.id = 'cat-' + r.id; inp.name = 'kat'; inp.value = r.id;
      inp.checked = !!checked[r.id];
      lab.htmlFor = inp.id; lab.textContent = catName(r);   // Text aus der Datenbank nur per textContent
      box.appendChild(inp); box.appendChild(lab); menu.appendChild(box);
    });
    var names = fromUrl.filter(function (k) { return CATS[k]; }).map(function (k) { return CATS[k]; });
    var title = $('[data-shop-title]'); if (title && names.length) { title.textContent = names.join(' & '); }
  }

  /* ---------- Regionen aus der Datenbank (Filterliste im Shop) ----------
     Wie bei den Kategorien: Das HTML ist der Rückfall. Die Liste wird nach Land gruppiert
     (Portugal, Spanien) und innerhalb des Landes alphabetisch sortiert. */
  function applyRegions(rows) {
    var first = $('[data-filter-form] input[name="region"]');
    var menu = first && first.closest('.filter-menu'); if (!menu) { return; }
    var checked = {}; $$('input[name="region"]:checked', menu).forEach(function (c) { checked[c.value] = true; });
    var fromUrl = new URLSearchParams(location.search).get('region'); if (fromUrl) { checked[fromUrl] = true; }
    menu.textContent = '';
    ['Portugal', 'Spanien'].forEach(function (country) {
      var list = rows.filter(function (r) { return r.country === country; })
        .sort(function (a, b) { return regName(a).localeCompare(regName(b), LOC); });
      if (!list.length) { return; }
      var col = document.createElement('div'), head = document.createElement('p');
      col.className = 'filter-col'; head.className = 'filter-group'; head.textContent = country === 'Portugal' ? tx('nav.portugal') : tx('nav.spain'); col.appendChild(head);
      list.forEach(function (r) {
        var box = document.createElement('div'), inp = document.createElement('input'), lab = document.createElement('label');
        box.className = 'filter-option';
        inp.className = 'form-check-input'; inp.type = 'checkbox'; inp.id = 'r-' + r.id; inp.name = 'region'; inp.value = r.id;
        inp.checked = !!checked[r.id];
        lab.htmlFor = inp.id; lab.textContent = regName(r);   // Text aus der Datenbank nur per textContent
        box.appendChild(inp); box.appendChild(lab); col.appendChild(box);
      });
      menu.appendChild(col);
    });
    var title = $('[data-shop-title]');
    if (title && fromUrl) { var hit = rows.filter(function (r) { return r.id === fromUrl; })[0]; if (hit) { title.textContent = regName(hit); } }
  }

  /* ---------- Daten anwenden ---------- */
  function apply(rows, cats, regs, imgs) {
    if (imgs) { applyImages(imgs); }
    if (cats) { applyCategories(cats); }
    if (regs) { applyRegions(regs); }
    var byId = {};
    rows.forEach(function (r) {
      var price = r.price_cents / 100;
      byId[r.id] = {
        id: r.id, name: r.name, brand: r.brand, price: price, stock: r.stock, cool: !!r.cool, desc: r.description || '', allergens: r.allergens || '', region: r.region_id || '', cat: r.category_id || '', bio: !!r.bio, trad: !!r.trad, img: r.img || '', rating: r.rating, ratingCount: r.rating_count || 0, badges: r.badges || [], weight: r.amount ? (r.unit === 'l' ? (r.amount >= 1000 ? r.amount / 1000 + ' l' : r.amount + ' ml') : (r.amount >= 1000 ? r.amount / 1000 + ' kg' : r.amount + ' g')) : '',
        base: eur(price / r.amount * 1000) + ' / ' + r.unit
      };
    });

    // Produkte, die build.py kennt (haben fertige Karten im HTML)
    var known = {}; PRODUCTS.forEach(function (p) { known[p.id] = true; });
    // Andere Sprachen: Name und Beschreibung der bekannten Produkte kommen aus products-<sprache>.js (Übersetzung), nicht aus der Datenbank (Deutsch)
    if (LANG !== 'de') { PRODUCTS.forEach(function (p) { if (byId[p.id]) { byId[p.id].name = p.name; byId[p.id].desc = p.desc; } }); }

    // 1) products.js: gleiche Objekte in place ändern (alma.js hält dieselbe Liste)
    for (var i = PRODUCTS.length - 1; i >= 0; i--) {
      var db = byId[PRODUCTS[i].id];
      if (!db) { PRODUCTS.splice(i, 1); continue; }           // nicht aktiv / nicht in der Datenbank
      PRODUCTS[i].name = db.name; PRODUCTS[i].brand = db.brand; PRODUCTS[i].price = db.price;
      if (db.region) { PRODUCTS[i].region = db.region; } if (db.cat) { PRODUCTS[i].cat = db.cat; } PRODUCTS[i].base = db.base; PRODUCTS[i].stock = db.stock; PRODUCTS[i].cool = db.cool;
      if (db.desc) { PRODUCTS[i].desc = db.desc; }
      if (db.img) { PRODUCTS[i].img = db.img; PRODUCTS[i].ai = !!AI_IMG[db.img]; }
    }

    // 2) Karten im Dokument und in der Vorlage #card-tpl
    var roots = [document]; var tpl = $('#card-tpl'); if (tpl && tpl.content) { roots.push(tpl.content); }
    roots.forEach(function (root) {
      $$('.p-card[data-id]', root).forEach(function (card) {
        var db = byId[card.dataset.id];
        if (db) { updateCard(card, db); return; }
        var col = card.closest('.col, li'); (col && col !== root && col.children.length === 1 ? col : card).remove();
      });
    });

    // 2b) neue Produkte (nur in der Datenbank): Karten erzeugen
    addNewProducts(byId, known);

    // 3) Produktseite
    var pdp = $('[data-pdp]');
    if (pdp) {
      var pid = pdp.hasAttribute('data-static') ? pdp.dataset.pid : (new URLSearchParams(location.search).get('id') || 'bacalhau-graudo');   // vorab erzeugte Seite: Nummer steht im HTML
      var d = byId[pid];
      if (d && !known[pid] && !d.img) { d = null; }   // neues Produkt ohne Bild: noch nicht zeigen
      if (!d) {
        setText(pdp, '[data-pdp-stock]', tx('js.pdp.gone'));
        $$('[data-pdp-add]').forEach(function (b) { b.disabled = true; b.removeAttribute('data-db-locked'); });
      } else {
        setText(pdp, '[data-pdp-name]', d.name); setText(pdp, '[data-pdp-brand]', d.brand);
        setText(pdp, '[data-pdp-price]', eur(d.price)); setText(document, '[data-pdp-price-sticky]', eur(d.price));
        setText(pdp, '[data-pdp-base]', d.base);
        if (d.desc) { setText(pdp, '[data-pdp-desc]', d.desc); }
        if (d.allergens && LANG === 'de') { setText(pdp, '[data-pdp-allergens]', d.allergens); }   // andere Sprachen: übersetzte Angabe aus dem HTML behalten
        if (d.weight) { setText(pdp, '[data-pdp-weight]', d.weight.replace('.', ',')); }
        if (d.img) {
          var pim = $('[data-pdp-img]'); if (pim) { pim.src = imgSrc(d.img); pim.alt = imgAlt(d.img, d.name); }
          var aib = $('[data-ai-badge]'); if (aib) { aib.hidden = !AI_IMG[d.img]; }
          var th = $('[data-thumb]'); if (th) { th.dataset.thumb = d.img; var ti = $('img', th); if (ti) { ti.src = imgSrc(d.img, true); } }
        }
        document.title = tx('js.pdp.title', { name: d.name });
        var st = $('[data-pdp-stock]', pdp); if (st) { st.textContent = ''; st.appendChild(stockNode(d.stock)); }
        $$('[data-pdp-add]').forEach(function (b) { b.dataset.add = d.id; if (d.stock === 0) { b.disabled = true; b.removeAttribute('data-db-locked'); } });
        if (!known[pid]) { fillNewPdp(pdp, d); }
      }
    }

    state = 'ok';
    unlockButtons();
    // Karten ohne Bestand bleiben gesperrt (addButton hat sie bereits deaktiviert)
    document.dispatchEvent(new CustomEvent('ai:products-updated'));
  }

  /* ---------- Laden ---------- */
  if (!CFG || !window.supabase || !window.supabase.createClient) { showError(); return; }
  var client = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: false } });
  function load(cols) { return client.from('products').select(cols).eq('active', true); }
  // Rückfall: Spalte img noch nicht angelegt (schema.sql noch nicht neu ausgeführt) → ohne Bild abfragen
  var query = load(COLS).then(function (res) {
    return res.error && res.error.code === '42703' ? load(COLS.replace(',img', '')) : res;
  });
  var timeout = new Promise(function (_, rej) { setTimeout(function () { rej(new Error('Zeitüberschreitung')); }, TIMEOUT_MS); });
  // Kategorien: eigene Abfrage. Fehler oder leere Antwort → null, dann bleibt die Liste aus dem HTML.
  var catQuery = client.from('categories').select('id,name,sort_order').order('sort_order', { ascending: true }).order('name', { ascending: true })
    .then(function (r) { return r.error || !r.data || !r.data.length ? null : r.data; }, function () { return null; });
  var regQuery = client.from('regions').select('id,name,country')
    .then(function (r) { return r.error || !r.data || !r.data.length ? null : r.data; }, function () { return null; });
  // Hochgeladene Bilder: Fehler oder leer → null (dann gibt es nur die Bilder aus dem Projekt)
  var imgQuery = client.from('images').select('path,path_small,alt,author,license,source_url,origin_note,ai_generated,credit_open').order('created_at')
    .then(function (r) { return r.error || !r.data || !r.data.length ? null : r.data; }, function () { return null; });
  function orNull(p) { return Promise.race([p, new Promise(function (ok) { setTimeout(function () { ok(null); }, TIMEOUT_MS); })]); }
  Promise.race([query, timeout]).then(function (res) {
    if (res.error || !res.data || !res.data.length) { throw (res.error || new Error('keine Daten')); }
    return Promise.all([orNull(catQuery), orNull(regQuery), orNull(imgQuery)]).then(function (x) { apply(res.data, x[0], x[1], x[2]); });
  }).catch(function () { showError(); });
})();
