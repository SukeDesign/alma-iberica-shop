/* =========================================================================
   ALMA IBÉRICA ONLINE SHOP – alma.js (Vanilla JS, kein jQuery)
   Module: Warenkorb, Toast, Sticky-Header, Mega-Menü, Suche, Filter, Quick-View,
   Mengen-Stepper, Meine Lieblinge, Galerie, Checkout, Cookie-Consent.
   KONFIG: Versandwerte kommen aus <body data-free-ship / data-ship-cost / data-cool-cost>.
   MIGRATION: Das Objekt "cart" ist die Schnittstelle zum echten Shopsystem
   (Shopware Store-API / Shopify Cart-API / WooCommerce Store-API).
   ========================================================================= */
(function () {
  'use strict';
  var IMG_V = '?v=2'; // Cache-Buster: bei neuen Bildern hochzählen
  // Bilder: Dateien aus assets/img; hochgeladene Bilder (Verwaltung) liegen im Speicher der Datenbank.
  // window.AI_UPLOADS füllt db.js: { kurzname: { url, small, alt } }
  function imgSrc(name, small) { var u = (window.AI_UPLOADS || {})[name]; return u ? (small ? u.small : u.url) : 'assets/img/' + name + (small ? '-s' : '') + '.webp' + IMG_V; }
  function imgAlt(name, fallback) { var u = (window.AI_UPLOADS || {})[name]; return u && u.alt ? u.alt : fallback; }
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var body = document.body;
  var CFG = { free: parseFloat(body.dataset.freeShip) || 69, ship: parseFloat(body.dataset.shipCost) || 5.9, cool: parseFloat(body.dataset.coolCost) || 4.9, letter: parseFloat(body.dataset.letterCost) || 1.9 };
  var PRODUCTS = window.AI_PRODUCTS || [];
  var CATS = window.AI_CATS || {};
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Hilfen ---------- */
  function eur(n) { return n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); }
  function store(key, val) {            // localStorage kann fehlen/werfen -> try/catch
    try { if (val === undefined) { return JSON.parse(localStorage.getItem(key)); } localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignorieren */ }
    return null;
  }
  // Statistik: meldet ein Ereignis an track.js (das sendet nur nach „Annehmen“, siehe implementierungsplan.md)
  function track(detail) { try { document.dispatchEvent(new CustomEvent('ai:track', { detail: detail })); } catch (e) { /* ignorieren */ } }
  function realId(id) { return String(id).indexOf('x-') !== 0; }   // selbst zusammengestellte Körbe (x-…) sind keine echten Produkte
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (text !== undefined) { e.textContent = text; } return e; }
  function icon(cls) { var i = el('i', 'bi ' + cls); i.setAttribute('aria-hidden', 'true'); return i; }
  function byId(id) { return PRODUCTS.filter(function (p) { return p.id === id; })[0]; }

  /* ---------- Toast (aria-live Region #toastRegion) ---------- */
  /* Ansage für Screenreader: Region leeren, kurz warten, neuen Text setzen –
     so wird auch eine identische Meldung (z. B. 2× derselbe Artikel) erneut angesagt. */
  var announceTimer;
  function announce(msg) {
    var r = $('#srAnnouncer'); if (!r) { return; }
    r.textContent = ''; clearTimeout(announceTimer);
    announceTimer = setTimeout(function () { r.textContent = msg; }, 100);
  }
  function toast(msg, ic) {
    announce(msg);
    var reg = $('#toastRegion'); if (!reg) { return; }
    var t = el('div', 'toast align-items-center border-0 bg-white shadow');
    var wrap = el('div', 'd-flex'); var b = el('div', 'toast-body text-dark');
    var i = icon((ic || 'bi-check-circle-fill') + ' text-success me-2'); b.appendChild(i); b.appendChild(document.createTextNode(msg));
    var close = el('button', 'btn-close me-2 m-auto'); close.type = 'button'; close.setAttribute('data-bs-dismiss', 'toast'); close.setAttribute('aria-label', 'Meldung schließen');
    wrap.appendChild(b); wrap.appendChild(close); t.appendChild(wrap); reg.appendChild(t);
    if (window.bootstrap) { var bt = new bootstrap.Toast(t, { delay: 4000 }); t.addEventListener('hidden.bs.toast', function () { t.remove(); }); bt.show(); }
    else { setTimeout(function () { t.remove(); }, 4000); }
  }
  // Andere Skripte (account.js) melden einen Erfolg über dieses Ereignis: document.dispatchEvent(new CustomEvent('ai:toast', { detail: { msg: '…' } }))
  document.addEventListener('ai:toast', function (e) { if (e.detail && e.detail.msg) { toast(String(e.detail.msg)); } });

  /* ---------- Warenkorb ---------- */
  // Warenkorb-Schlüssel: Gutscheine mit freiem Betrag sind je eine eigene Position (key), alles andere zählt über die Produkt-ID
  function kid(x) { return x.key || x.id; }
  var cart = {
    items: store('ai_cart') || [],
    mode: store('ai_mode') || 'versand',
    save: function () { store('ai_cart', this.items); store('ai_mode', this.mode); },
    add: function (item, qty) {
      var f = this.items.filter(function (x) { return kid(x) === kid(item); })[0];
      if (f) { f.qty = Math.min(99, f.qty + qty); } else { item.qty = qty; this.items.push(item); }
      this.save(); render();
      if (realId(item.id)) { track({ name: 'add_to_cart', product_id: item.id, quantity: qty, value_cents: Math.round(item.price * qty * 100) }); }
    },
    setQty: function (id, q) {
      var old = 0, price = 0;
      this.items.forEach(function (x) { if (kid(x) === id) { old = x.qty; price = x.price; x.qty = Math.max(1, Math.min(99, q)); q = x.qty; } });
      this.save(); render();
      var d = q - old;   // mehr = in den Warenkorb gelegt, weniger = entfernt (nur die Differenz)
      if (d && old && realId(id)) { track({ name: d > 0 ? 'add_to_cart' : 'remove_from_cart', product_id: id, quantity: Math.abs(d), value_cents: Math.round(price * Math.abs(d) * 100) }); }
    },
    remove: function (id) {
      var gone = this.items.filter(function (x) { return kid(x) === id; })[0];
      this.items = this.items.filter(function (x) { return kid(x) !== id; }); this.save(); render();
      if (gone && realId(gone.id)) { track({ name: 'remove_from_cart', product_id: id, quantity: gone.qty, value_cents: Math.round(gone.price * gone.qty * 100) }); }
    },
    clear: function () { this.items = []; this.save(); render(); },
    count: function () { return this.items.reduce(function (s, x) { return s + x.qty; }, 0); },
    subtotal: function () { return this.items.reduce(function (s, x) { return s + x.qty * x.price; }, 0); },
    hasCool: function () { return this.items.some(function (x) { return x.cool; }); },
    hasPhysical: function () { return this.items.some(function (x) { return !x.voucher; }); },   // Gutscheine kommen per E-Mail
    // Versandkosten getrennt: std = Standardversand bzw. Brief, cool = Kühlversand-Aufschlag
    shippingParts: function () {
      var z = { std: 0, cool: 0 };
      if (!this.items.length) { return z; }
      if (!this.hasPhysical()) { z.std = this.mode === 'versand' ? CFG.letter : 0; return z; }   // nur Gutscheine: E-Mail kostenlos, Brief = Porto
      if (this.mode === 'abholung') { return z; }
      z.std = this.subtotal() >= CFG.free ? 0 : CFG.ship; z.cool = this.hasCool() ? CFG.cool : 0;
      return z;
    },
    shipping: function () { var z = this.shippingParts(); return z.std + z.cool; }
  };

  /* Verfügbarer Bestand, wenn die Menge im Warenkorb größer ist (sonst null).
     Die Datenbank prüft beim Bestellen noch einmal; das hier zeigt es nur früher und konkret. */
  function availableLeft(it) {
    var p = byId(it.id);
    return (p && typeof p.stock === 'number' && p.stock > 0 && it.qty > p.stock) ? p.stock : null;
  }
  function stockText(it, left) {
    return it.name + ': Sie haben ' + it.qty + ' im Warenkorb, verfügbar ' + (left === 1 ? 'ist nur 1 Stück' : 'sind nur ' + left + ' Stück') + '.';
  }

  function lineEl(it, compact) {
    var row = el('div', 'cart-line');
    var img = document.createElement('img'); img.src = imgSrc(it.img, true); img.alt = ''; img.width = 54; img.height = 72; img.loading = 'lazy';
    var mid = el('div'); mid.appendChild(el('div', 'fw-semibold text-dark', it.name));
    if (it.base) { mid.appendChild(el('div', 'small', 'Grundpreis: ' + it.base)); }
    if (it.cool) { var c = el('div', 'small'); c.appendChild(icon('bi-snow2')); c.appendChild(document.createTextNode(' kühlpflichtig')); mid.appendChild(c); }
    if (it.voucher) { var v = el('div', 'small'); v.appendChild(icon('bi-envelope')); v.appendChild(document.createTextNode(' als PDF per E-Mail, kein Versand')); mid.appendChild(v); }
    if (it.to) {   // Gutschein mit freiem Betrag: Für/Von/Nachricht (nur textContent, kommt vom Besucher)
      mid.appendChild(el('div', 'small', 'Für: ' + it.to + ' · Von: ' + it.from));
      if (it.message) { mid.appendChild(el('div', 'small fst-italic', '„' + it.message + '“')); }
    }
    var left = availableLeft(it);
    if (left !== null) {
      var w = el('div', 'small fw-semibold text-danger'); w.appendChild(icon('bi-exclamation-triangle-fill'));
      w.appendChild(document.createTextNode(' Nur noch ' + left + ' verfügbar, bitte Menge verringern.')); mid.appendChild(w);
    }
    var single = !!it.to;   // personalisierter Gutschein: immer genau einer, nur entfernen
    if (compact) { mid.appendChild(el('div', 'small', it.qty + ' × ' + eur(it.price))); }
    else {
      var q = el('div', 'd-flex flex-wrap align-items-center gap-2 mt-2'); var s = el('div', 'qty');
      var m = el('button'); m.type = 'button'; m.setAttribute('aria-label', 'Menge verringern: ' + it.name); m.appendChild(icon('bi-dash'));
      var inp = el('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.value = it.qty; inp.setAttribute('aria-label', 'Menge: ' + it.name);
      var p = el('button'); p.type = 'button'; p.setAttribute('aria-label', 'Menge erhöhen: ' + it.name); p.appendChild(icon('bi-plus'));
      m.addEventListener('click', function () { if (it.qty > 1) { cart.setQty(kid(it), it.qty - 1); } });
      p.addEventListener('click', function () { cart.setQty(kid(it), it.qty + 1); });
      inp.addEventListener('change', function () { cart.setQty(kid(it), parseInt(inp.value, 10) || 1); });
      s.appendChild(m); s.appendChild(inp); s.appendChild(p);
      var rm = el('button', 'btn btn-link p-0'); rm.type = 'button'; rm.setAttribute('aria-label', it.name + ' entfernen');
      rm.appendChild(icon('bi-trash')); rm.appendChild(document.createTextNode(' Entfernen'));
      rm.addEventListener('click', function () { cart.remove(kid(it)); toast(it.name + ' entfernt', 'bi-info-circle-fill'); });
      if (!single) { q.appendChild(s); }
      q.appendChild(rm); mid.appendChild(q);
    }
    row.appendChild(img); row.appendChild(mid); row.appendChild(el('div', 'fw-bold price text-end', eur(it.price * it.qty))); return row;
  }

  function render() {
    // Lieferart passend zum Inhalt: nur Gutscheine = E-Mail oder Brief; sonst Versand oder Abholung (Gutschein reist im Paket)
    var physical = cart.hasPhysical() || !cart.items.length;
    if (!physical && cart.mode === 'abholung') { cart.mode = 'email'; }
    if (physical && cart.mode === 'email') { cart.mode = 'versand'; }
    var n = cart.count(), sub = cart.subtotal(), ship = cart.shipping();
    $$('[data-cart-badge]').forEach(function (b) { b.textContent = n; b.hidden = n === 0; });
    $$('[data-cart-btn]').forEach(function (b) { b.setAttribute('aria-label', 'Warenkorb öffnen, ' + n + ' Artikel'); });
    $$('[data-cart-lines]').forEach(function (box) {
      box.textContent = '';
      if (!cart.items.length) {
        var e = el('div', 'text-start py-4'); e.appendChild(el('p', 'mb-3', 'Ihr Warenkorb ist noch leer.'));
        var a = el('a', 'btn btn-primary', 'Zum Shop'); a.href = 'shop.html'; e.appendChild(a); box.appendChild(e);
      } else { cart.items.forEach(function (it) { box.appendChild(lineEl(it, box.hasAttribute('data-compact'))); }); }
    });
    $$('[data-cart-subtotal]').forEach(function (x) { x.textContent = eur(sub); });
    // Standardversand und Kühlversand getrennt zeigen, sobald Kühlware im Korb liegt
    var sp = cart.shippingParts(), coolRow = sp.cool > 0;
    $$('[data-cart-shipping]').forEach(function (x) { x.textContent = !cart.items.length ? '–' : (sp.std === 0 ? 'kostenlos' : eur(sp.std)); });
    $$('[data-ship-label]').forEach(function (x) { x.textContent = coolRow ? 'Standardversand' : 'Versand'; });
    $$('[data-cool-row]').forEach(function (x) { x.hidden = !coolRow; });
    $$('[data-cart-cool]').forEach(function (x) { x.textContent = eur(sp.cool); });
    $$('[data-cool-info]').forEach(function (x) { x.hidden = !coolRow; });
    $$('[data-cart-total]').forEach(function (x) { x.textContent = eur(sub + ship); });
    $$('[data-cart-footer]').forEach(function (x) { x.hidden = !cart.items.length; });
    $$('[data-checkout-cta]').forEach(function (x) { x.classList.toggle('disabled', !cart.items.length); x.setAttribute('aria-disabled', String(!cart.items.length)); });
    var rest = Math.max(0, CFG.free - sub);
    $$('[data-free-ship-text]').forEach(function (x) {
      x.textContent = !physical ? (cart.mode === 'email' ? 'Der Gutschein kommt kostenlos per E-Mail.' : 'Gutschein per Post: nur die Brief-Kosten fallen an (Porto, Karte, Druck, Umschlag).') : cart.mode === 'abholung' ? 'Bei Abholung fallen keine Versandkosten an.' : (cart.hasCool() ? (rest > 0 ? 'Noch ' + eur(rest) + ' bis zum kostenlosen Standardversand · Kühlversand ' + eur(CFG.cool) : 'Standardversand kostenlos · Kühlversand ' + eur(CFG.cool)) : (rest > 0 ? 'Noch ' + eur(rest) + ' bis zum kostenlosen Versand' : 'Sie erhalten kostenlosen Versand!'));
    });
    $$('[data-free-ship-bar]').forEach(function (x) { x.value = Math.min(100, Math.round(sub / CFG.free * 100)); });
    $$('[data-delivery]').forEach(function (r) { r.checked = (r.value === cart.mode); });
    var noAddr = cart.mode === 'abholung' || cart.mode === 'email';
    $$('[data-address]').forEach(function (a) { a.hidden = noAddr; var i = $('input', a); if (i) { i.required = !noAddr; } });
    $$('[data-mode="email"]').forEach(function (x) { x.hidden = physical; });
    $$('[data-mode="abholung"]').forEach(function (x) { x.hidden = !physical; });
    $$('[data-ship-title], [data-ship-desc]').forEach(function (x) {
      if (x.dataset.tPhys === undefined) { x.dataset.tPhys = x.textContent; }
      var t = physical ? x.dataset.tPhys : x.dataset.tVoucher;
      // Lieferzeit passend zum Inhalt: Kühlware reist im Kühlversand in 1–2 Werktagen (FAQ, Versandseite)
      if (physical && cart.mode === 'versand' && x.hasAttribute('data-ship-desc') && cart.hasCool()) {
        t = '1–2 Werktage im Kühlversand, die ganze Bestellung reist zusammen';   // alles in einem Paket: auch die übrige Ware wird schneller
      }
      x.textContent = t;
    });
  }
  function bump() {
    if (reduceMotion) { return; }
    $$('[data-cart-badge]').forEach(function (b) { b.classList.remove('is-bump'); void b.offsetWidth; b.classList.add('is-bump'); });
  }
  function itemFrom(p) { return { id: p.id, name: p.name, price: p.price, img: p.img, cool: !!p.cool, base: p.base }; }
  function addToCart(btn, item, qty) {
    btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true');
    setTimeout(function () {
      btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy');
      cart.add(item, qty); bump(); toast(qty + ' × ' + item.name + ' im Warenkorb');
    }, reduceMotion ? 0 : 350);
  }

  /* ---------- Kontaktformular (contact.html): sendet an die Edge Function send_contact (E-Mail-Versand dort, Empfänger nur in den Supabase-Secrets) ---------- */
  var contactForm = document.getElementById('contactForm');
  if (contactForm) {
    var CMSG = { name: 'Bitte geben Sie Ihren Namen ein.', email: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.', message: 'Bitte schreiben Sie uns eine Nachricht.' };
    var CERR = {
      zu_viele: 'Sie haben in kurzer Zeit schon mehrere Nachrichten gesendet. Bitte warten Sie ein paar Minuten.',
      eingabe: 'Ihre Angaben konnten nicht verarbeitet werden. Bitte prüfen Sie Name, E-Mail und Nachricht (höchstens 3000 Zeichen).'
    };
    var cOk = document.getElementById('contact-ok'), cFail = document.getElementById('contact-fail'), cBtn = contactForm.querySelector('[type="submit"]'), cSending = false;
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (cSending) { return; }
      cOk.hidden = true; cFail.hidden = true;
      var first = null;
      $$('input[required], textarea[required]', contactForm).forEach(function (f) {
        var bad = !f.checkValidity() || !f.value.trim();
        var err = document.getElementById(f.id + '-err');
        f.classList.toggle('is-invalid-ai', bad); f.setAttribute('aria-invalid', String(bad));
        if (err) { err.hidden = !bad; err.textContent = bad ? CMSG[f.name] : ''; }
        if (bad && !first) { first = f; }
      });
      if (first) { first.focus(); announce(CMSG[first.name]); return; }
      var C = window.AI_SUPABASE, fail = function (m) { cSending = false; cBtn.classList.remove('is-loading'); cBtn.removeAttribute('aria-busy'); cFail.textContent = m; cFail.hidden = false; cFail.focus(); };
      if (!C || !C.url) { fail('Die Nachricht konnte nicht gesendet werden (keine Verbindung). Bitte laden Sie die Seite neu.'); return; }
      var v = function (n) { return contactForm.elements[n].value.trim(); };
      cSending = true; cBtn.classList.add('is-loading'); cBtn.setAttribute('aria-busy', 'true');
      fetch(C.url + '/functions/v1/send_contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: C.key },
        body: JSON.stringify({ name: v('name'), email: v('email'), message: v('message'), website: v('website') })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j || {} }; }, function () { return { ok: false, j: {} }; }); })
        .then(function (x) {
          if (!x.ok) { fail(CERR[x.j.error] || 'Die Nachricht konnte gerade nicht gesendet werden. Bitte versuchen Sie es später erneut oder schreiben Sie uns direkt per E-Mail.'); return; }
          cSending = false; cBtn.classList.remove('is-loading'); cBtn.removeAttribute('aria-busy');
          contactForm.reset(); $$('.is-invalid-ai', contactForm).forEach(function (f) { f.classList.remove('is-invalid-ai'); f.removeAttribute('aria-invalid'); });
          cOk.hidden = false; cOk.focus();
        }, function () { fail('Keine Verbindung. Bitte versuchen Sie es später erneut oder schreiben Sie uns direkt per E-Mail.'); });
    });
  }

  /* ---------- Widerruf (withdrawal.html, § 356a BGB): Schritt 1 "Vertrag widerrufen" (Angaben), Schritt 2 "Widerruf bestätigen".
     Erst der zweite Knopf sendet an die Edge Function withdraw (speichert, bestätigt per E-Mail mit Datum und Uhrzeit).
     Kein Widerrufsgrund, kein Login nötig (Gastbestellungen). Texte aus Eingaben nur per textContent. ---------- */
  var wdForm = document.getElementById('withdrawForm');
  if (wdForm) {
    var WMSG = { name: 'Bitte geben Sie Ihren Namen ein.', order: 'Bitte geben Sie Ihre Bestellnummer ein (nur Ziffern, zum Beispiel 00012).', email: 'Bitte geben Sie die E-Mail-Adresse Ihrer Bestellung ein.', items: 'Bitte nennen Sie die Artikel, die Sie widerrufen möchten.' };
    var WFALL = ' Sie können Ihren Widerruf auch jederzeit per E-Mail an uns senden (Adresse siehe Kontaktseite).';
    var WERR = {
      zu_viele: 'Sie haben in kurzer Zeit schon mehrere Widerrufe gesendet. Bitte warten Sie ein paar Minuten.' + WFALL,
      eingabe: 'Ihre Angaben konnten nicht verarbeitet werden. Bitte prüfen Sie Name, Bestellnummer und E-Mail.',
      nicht_gefunden: 'Zu dieser Bestellnummer und E-Mail-Adresse haben wir keine Bestellung gefunden. Bitte prüfen Sie Ihre Angaben (die E-Mail-Adresse der Bestellung).' + WFALL,
      datenbank: 'Ihr Widerruf konnte gerade nicht gespeichert werden. Es wurde nichts gesendet.' + WFALL
    };
    var wStep1 = wdForm.querySelector('[data-wd-step="1"]'), wStep2 = wdForm.querySelector('[data-wd-step="2"]');
    var wReview = document.getElementById('wd-review'), wOk = document.getElementById('wd-ok'), wFail = document.getElementById('wd-fail');
    var wItemsWrap = document.getElementById('wd-items-wrap'), wItems = document.getElementById('wd-items');
    var wConfirm = document.getElementById('wd-confirm'), wSending = false;
    var wScope = function () { var r = wdForm.querySelector('input[name="scope"]:checked'); return r && r.value === 'teil' ? 'teil' : 'ganz'; };
    var wDigits = function () { return wdForm.elements.order.value.replace(/\D/g, ''); };
    var wShow = function (n) {
      wStep1.hidden = n !== 1; wStep2.hidden = n !== 2;
      var h = n === 2 ? document.getElementById('wd-review-h') : document.getElementById('wd-h');
      if (h) { h.focus(); }
    };
    $$('input[name="scope"]', wdForm).forEach(function (r) { r.addEventListener('change', function () {
      var teil = wScope() === 'teil'; wItemsWrap.hidden = !teil; wItems.required = teil;
    }); });
    wdForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!wStep2.hidden) { return; }
      wOk.hidden = true; wFail.hidden = true;
      var first = null;
      var check = function (f, key, bad) {
        var err = document.getElementById(f.id + '-err');
        f.classList.toggle('is-invalid-ai', bad); f.setAttribute('aria-invalid', String(bad));
        if (err) { err.hidden = !bad; err.textContent = bad ? WMSG[key] : ''; }
        if (bad && !first) { first = { f: f, key: key }; }
      };
      var el = wdForm.elements;
      check(el.name, 'name', !el.name.value.trim());
      check(el.order, 'order', !/^\d{1,10}$/.test(wDigits()) || parseInt(wDigits(), 10) < 1);
      check(el.email, 'email', !el.email.checkValidity() || !el.email.value.trim());
      check(wItems, 'items', wScope() === 'teil' && !wItems.value.trim());
      if (first) { first.f.focus(); announce(WMSG[first.key]); return; }
      wReview.textContent = '';
      var row = function (k, v) {
        var dt = document.createElement('dt'); dt.className = 'col-sm-4'; dt.textContent = k;
        var dd = document.createElement('dd'); dd.className = 'col-sm-8'; dd.textContent = v;
        wReview.appendChild(dt); wReview.appendChild(dd);
      };
      row('Name', el.name.value.trim());
      row('Bestellnummer', wDigits().padStart(5, '0'));
      row('E-Mail-Adresse', el.email.value.trim());
      row('Umfang', wScope() === 'ganz' ? 'Gesamte Bestellung' : 'Nur diese Artikel: ' + wItems.value.trim());
      wShow(2);
    });
    document.getElementById('wd-back').addEventListener('click', function () { wFail.hidden = true; wShow(1); });
    wConfirm.addEventListener('click', function () {
      if (wSending) { return; }
      wFail.hidden = true;
      var C = window.AI_SUPABASE, el = wdForm.elements;
      var fail = function (m) { wSending = false; wConfirm.classList.remove('is-loading'); wConfirm.removeAttribute('aria-busy'); wFail.textContent = m; wFail.hidden = false; wFail.focus(); };
      if (!C || !C.url) { fail('Keine Verbindung. Bitte laden Sie die Seite neu.' + WFALL); return; }
      wSending = true; wConfirm.classList.add('is-loading'); wConfirm.setAttribute('aria-busy', 'true');
      fetch(C.url + '/functions/v1/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: C.key },
        body: JSON.stringify({ name: el.name.value.trim(), email: el.email.value.trim(), order_id: parseInt(wDigits(), 10), scope: wScope(), items_note: wScope() === 'teil' ? wItems.value.trim() : '', website: el.website.value.trim() })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j || {} }; }, function () { return { ok: false, j: {} }; }); })
        .then(function (x) {
          if (!x.ok) { fail(WERR[x.j.error] || 'Ihr Widerruf konnte gerade nicht gesendet werden. Es wurde nichts gespeichert.' + WFALL); return; }
          wSending = false; wConfirm.classList.remove('is-loading'); wConfirm.removeAttribute('aria-busy');
          var when = '';
          try { when = new Date(x.j.at).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'medium' }) + ' Uhr'; } catch (e2) { when = ''; }
          wOk.textContent = 'Ihr Widerruf ist bei uns eingegangen' + (when ? ' (' + when + ')' : '') + '. ' +
            (x.j.mail_sent === false ? 'Die Bestätigung per E-Mail konnten wir gerade nicht senden. Bitte notieren Sie sich diese Angaben; wir melden uns bei Ihnen.' : 'Die Bestätigung mit Datum und Uhrzeit haben wir Ihnen per E-Mail gesendet.');
          wdForm.reset(); wItemsWrap.hidden = true; wItems.required = false;
          $$('.is-invalid-ai', wdForm).forEach(function (f) { f.classList.remove('is-invalid-ai'); f.removeAttribute('aria-invalid'); });
          wStep1.hidden = false; wStep2.hidden = true;
          wOk.hidden = false; wOk.focus();
        }, function () { fail('Keine Verbindung. Bitte versuchen Sie es später erneut.' + WFALL); });
    });
  }

  /* ---------- Statistik: Warenkorb angesehen (Seite cart.html oder Seitenwarenkorb, nur mit Inhalt) ---------- */
  if (document.body.dataset.page === 'cart' && cart.items.length) { track({ name: 'view_cart' }); }
  if (document.body.dataset.page === 'checkout' && cart.items.length) { track({ name: 'begin_checkout' }); }
  var cartOff = document.getElementById('cartOffcanvas');
  if (cartOff) { cartOff.addEventListener('shown.bs.offcanvas', function () { if (cart.items.length) { track({ name: 'view_cart' }); } }); }

  /* ---------- Delegierte Klicks ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target;
    var add = t.closest('[data-add]');
    if (add) {
      var p = byId(add.dataset.add); if (!p) { return; }
      var scope = add.closest('[data-pdp]') || document.body;
      var qin = add.closest('[data-pdp]') ? $('[data-qty-input]', scope) : null;
      addToCart(add, itemFrom(p), qin ? Math.max(1, parseInt(qin.value, 10) || 1) : 1); return;
    }
    var gift = t.closest('[data-add-gift]');
    if (gift) {
      // Mit data-product-id ist es ein echtes Produkt der Datenbank (Geschenkkorb, Gutschein); ohne bleibt es x-… (nicht bestellbar)
      addToCart(gift, { id: gift.dataset.productId || ('x-' + gift.dataset.addGift), name: gift.dataset.addGift, price: parseFloat(gift.dataset.price), img: gift.dataset.img || 'geschenkkorb', cool: false, voucher: !!gift.dataset.voucher }, 1); return;
    }
    var wish = t.closest('[data-wish]'); if (wish) { toggleWish(wish.dataset.wish); return; }
    var quick = t.closest('[data-quick]'); if (quick) { openQuick(quick.dataset.quick); return; }
    var minus = t.closest('[data-qty-minus]'), plus = t.closest('[data-qty-plus]');
    if (minus || plus) {
      var inp = $('[data-qty-input]', (minus || plus).parentNode); var v = parseInt(inp.value, 10) || 1;
      inp.value = Math.max(1, Math.min(99, v + (plus ? 1 : -1)));
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('[data-qty-input]')) { t.value = Math.max(1, Math.min(99, parseInt(t.value, 10) || 1)); }
    if (t.matches('[data-delivery]')) { cart.mode = t.value; cart.save(); render(); }
  });

  /* ---------- Meine Lieblinge ---------- */
  // Je Konto getrennt (nur im Browser): Gäste 'ai_wish', angemeldete 'ai_wish_<Konto-ID>'.
  // Die Konto-ID steht in der Supabase-Sitzung (ai_auth, siehe account.js).
  function wishKey() {
    try { var s = JSON.parse(localStorage.getItem('ai_auth') || 'null'); var id = s && s.user && s.user.id; if (id && /^[0-9a-f-]{36}$/i.test(id)) { return 'ai_wish_' + id; } } catch (e) { /* ohne Speicher: Gastliste */ }
    return 'ai_wish';
  }
  var WISH_KEY = wishKey();
  // Angemeldet? Dann Konto-Icon im Header als blauer Kreis mit weißem Icon (CSS .is-signed-in).
  // An- und Abmelden laden die Seite neu (account.js), daher reicht die Prüfung beim Laden.
  if (WISH_KEY !== 'ai_wish') {
    $$('[data-account-link]').forEach(function (a) {
      a.classList.add('is-signed-in');
      a.setAttribute('aria-label', 'Mein Konto (angemeldet)');
      var ic = $('.bi', a); if (ic) { ic.classList.replace('bi-person', 'bi-person-check'); }
    });
  }
  var wishes = store(WISH_KEY) || [];
  function syncWish() {
    $$('[data-wish]').forEach(function (b) {
      var on = wishes.indexOf(b.dataset.wish) > -1; b.setAttribute('aria-pressed', String(on));
      var p = byId(b.dataset.wish); var nm = p ? p.name + ' ' : '';
      b.setAttribute('aria-label', nm + (on ? (nm ? 'aus Meine Lieblinge entfernen' : 'Aus Meine Lieblinge entfernen') : (nm ? 'zu Meine Lieblinge hinzufügen' : 'Zu Meine Lieblinge hinzufügen')));
      var ic = $('.bi', b); if (ic) { ic.classList.toggle('bi-heart-fill', on); ic.classList.toggle('bi-heart', !on); }
    });
    $$('[data-wish-badge]').forEach(function (x) { x.textContent = wishes.length; x.hidden = !wishes.length; });
    $$('[data-wish-link]').forEach(function (x) { x.setAttribute('aria-label', 'Meine Lieblinge, ' + wishes.length + ' Artikel'); });
  }
  function toggleWish(id) {
    var i = wishes.indexOf(id); var p = byId(id); var nm = p ? p.name : 'Artikel';
    if (i > -1) { wishes.splice(i, 1); toast(nm + ' aus Meine Lieblinge entfernt', 'bi-info-circle-fill'); } else { wishes.push(id); toast(nm + ' zu Meine Lieblinge hinzugefügt', 'bi-heart-fill'); if (p) { track({ name: 'add_to_wishlist', product_id: id }); } }
    store(WISH_KEY, wishes); syncWish();
  }
  function cardsFromTemplate(ids) {
    var tpl = $('#card-tpl'); if (!tpl) { return []; }
    return $$('.p-card', tpl.content).filter(function (c) { return ids.indexOf(c.dataset.id) > -1; }).map(function (c) { var col = el('div', 'col'); col.appendChild(document.importNode(c, true)); return col; });
  }
  var wl = $('[data-wishlist]');
  // fehlende Karten ergänzen (beim Laden und nachdem db.js neue Produkte aus der Datenbank angelegt hat)
  function renderWishlist() {
    var have = $$('.p-card', wl).map(function (c) { return c.dataset.id; });
    var wcards = cardsFromTemplate(wishes.filter(function (id) { return have.indexOf(id) < 0; }));
    if (wcards.length) { var em = $('[data-wishlist-empty]'); if (em) { em.remove(); } wcards.forEach(function (c) { wl.appendChild(c); }); }
  }
  if (wl) { renderWishlist(); }
  document.addEventListener('ai:products-updated', function () { if (wl) { renderWishlist(); } syncWish(); });

  /* ---------- Quick-View ---------- */
  var qvProduct = null;
  function openQuick(id) {
    var p = byId(id); var m = $('#quickView'); if (!p || !m || !window.bootstrap) { return; }
    qvProduct = p;
    $('[data-qv-title]', m).textContent = p.name; $('[data-qv-brand]', m).textContent = p.brand; $('[data-qv-price]', m).textContent = eur(p.price);
    $('[data-qv-base]', m).textContent = 'Grundpreis: ' + p.base + ' · inkl. MwSt., zzgl. Versand'; $('[data-qv-desc]', m).textContent = p.desc;
    var im = $('[data-qv-img]', m); im.src = imgSrc(p.img); im.alt = imgAlt(p.img, p.name); $('[data-qv-ai]', m).hidden = !p.ai;
    $('[data-qty-input]', m).value = 1; $('[data-qv-link]', m).href = p.url || 'product.html?id=' + p.id;
    $('[data-qv-add]', m).disabled = p.stock === 0;
    bootstrap.Modal.getOrCreateInstance(m).show();
  }
  var qvAdd = $('[data-qv-add]');
  if (qvAdd) { qvAdd.addEventListener('click', function () {
    var m = $('#quickView'); var q = parseInt($('[data-qty-input]', m).value, 10) || 1;
    cart.add(itemFrom(qvProduct), q); bump(); toast(q + ' × ' + qvProduct.name + ' im Warenkorb'); bootstrap.Modal.getInstance(m).hide();
  }); }

  /* ---------- Sticky-Header ---------- */
  var hdr = $('#site-header');
  if (hdr) { var onScroll = function () { hdr.classList.toggle('is-stuck', window.scrollY > 8); }; window.addEventListener('scroll', onScroll, { passive: true }); onScroll(); }

  /* ---------- Mega-Menü (Esc schließt, Pfeiltasten wechseln) ---------- */
  var megaBtns = $$('[data-mega]');
  function closeMega(focusBtn) {
    megaBtns.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); var p = document.getElementById(b.dataset.mega); if (p) { p.hidden = true; } });
    if (focusBtn) { focusBtn.focus(); }
  }
  megaBtns.forEach(function (b, idx) {
    b.addEventListener('click', function () {
      var open = b.getAttribute('aria-expanded') === 'true'; closeMega();
      if (!open) { b.setAttribute('aria-expanded', 'true'); document.getElementById(b.dataset.mega).hidden = false; }
    });
    b.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); megaBtns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + megaBtns.length) % megaBtns.length].focus(); }
      if (e.key === 'ArrowDown' && b.getAttribute('aria-expanded') === 'true') { e.preventDefault(); var l = $('a', document.getElementById(b.dataset.mega)); if (l) { l.focus(); } }
    });
  });
  $$('.mega-panel').forEach(function (p) {
    p.addEventListener('keydown', function (e) {
      var links = $$('a', p), i = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
      if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); links[i - 1].focus(); }
    });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var o = megaBtns.filter(function (b) { return b.getAttribute('aria-expanded') === 'true'; })[0]; if (o) { closeMega(o); } } });
  document.addEventListener('click', function (e) { if (!e.target.closest('.mega-wrap')) { closeMega(); } });

  /* ---------- Suche mit Autocomplete (ARIA-Combobox) ---------- */
  $$('[data-search]').forEach(function (form, fi) {
    var input = $('input', form), box = $('.suggest', form), active = -1;
    function close() { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
    function opts() { return $$('a', box); }
    function setActive(i) { var o = opts(); o.forEach(function (a) { a.setAttribute('aria-selected', 'false'); }); if (o[i]) { o[i].setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', o[i].id); } active = i; }
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase(); box.textContent = '';
      if (q.length < 2) { close(); return; }
      var prods = PRODUCTS.filter(function (p) { return (p.name + ' ' + p.brand).toLowerCase().indexOf(q) > -1; }).slice(0, 4);
      var cats = Object.keys(CATS).filter(function (k) { return CATS[k].toLowerCase().indexOf(q) > -1; }).slice(0, 3);
      var n = 0;
      function opt(href, label, img) {
        var a = el('a'); a.href = href; a.id = 'sg' + fi + '-' + (n++); a.setAttribute('role', 'option'); a.setAttribute('aria-selected', 'false');
        if (img) { var im = document.createElement('img'); im.src = imgSrc(img, true); im.alt = ''; im.width = 36; im.height = 48; a.appendChild(im); }
        a.appendChild(el('span', '', label)); box.appendChild(a);
      }
      if (prods.length) { box.appendChild(el('h2', '', 'Produkte')); prods.forEach(function (p) { opt(p.url || 'product.html?id=' + p.id, p.name, p.img); }); }
      if (cats.length) { box.appendChild(el('h2', '', 'Kategorien')); cats.forEach(function (k) { opt('shop.html?kat=' + k, CATS[k]); }); }
      if (!prods.length && !cats.length) { box.appendChild(el('h2', '', 'Keine Vorschläge')); opt('search.html?q=' + encodeURIComponent(q), 'Alle Ergebnisse für „' + input.value.trim() + '“ anzeigen'); }
      box.hidden = false; input.setAttribute('aria-expanded', 'true'); active = -1;
    });
    input.addEventListener('keydown', function (e) {
      var o = opts();
      if (e.key === 'ArrowDown' && o.length) { e.preventDefault(); setActive((active + 1) % o.length); }
      else if (e.key === 'ArrowUp' && o.length) { e.preventDefault(); setActive((active - 1 + o.length) % o.length); }
      else if (e.key === 'Enter' && active > -1) { e.preventDefault(); location.href = o[active].href; }
      else if (e.key === 'Escape') { close(); }
    });
    document.addEventListener('click', function (e) { if (!form.contains(e.target)) { close(); } });
  });

  /* ---------- Suchergebnisse ---------- */
  var sr = $('[data-search-results]');
  if (sr) {
    var sq = (new URLSearchParams(location.search).get('q') || '').trim(); var ql = sq.toLowerCase();
    $('[data-search-term]').textContent = sq ? '„' + sq + '“' : '';
    // neu aufbauen: beim Laden und nachdem db.js die Produkte aktualisiert hat (auch neue aus der Datenbank)
    var searchSent = false;
    var renderSearch = function () {
    sr.textContent = '';
    $('[data-noresult]').hidden = true; $('[data-didyoumean]').hidden = true;
    var hits = sq ? PRODUCTS.filter(function (p) { return (p.name + ' ' + p.brand + ' ' + (CATS[p.cat] || '')).toLowerCase().indexOf(ql) > -1; }).map(function (p) { return p.id; }) : [];
    cardsFromTemplate(hits).forEach(function (c) { sr.appendChild(c); });
    $('[data-search-status]').textContent = !sq ? 'Bitte geben Sie einen Suchbegriff ein.' : hits.length + ' Treffer gefunden.';
    if (sq && !searchSent) { searchSent = true; track({ name: 'search', has_results: hits.length > 0 }); }   // Statistik: nur Treffer ja/nein, nie der Suchbegriff
    if (!hits.length) {
      $('[data-noresult]').hidden = false;
      var words = []; PRODUCTS.forEach(function (p) { p.name.split(/[\s,]+/).forEach(function (w) { if (w.length > 3) { words.push(w); } }); });
      var lev = function (a, b) {
        var d = [], i, j; for (i = 0; i <= a.length; i++) { d[i] = [i]; } for (j = 1; j <= b.length; j++) { d[0][j] = j; }
        for (i = 1; i <= a.length; i++) { for (j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); } }
        return d[a.length][b.length];
      };
      var best = null, bd = 99; if (sq) { words.forEach(function (w) { var d = lev(ql, w.toLowerCase()); if (d < bd) { bd = d; best = w; } }); }
      if (best && bd <= 2) { $('[data-didyoumean]').hidden = false; var dl = $('[data-didyoumean-link]'); dl.textContent = best; dl.href = 'search.html?q=' + encodeURIComponent(best); }
    }
    };
    renderSearch();
    document.addEventListener('ai:products-updated', renderSearch);
  }

  /* ---------- Shop: Filter, Sortierung, Mehr laden, Pills ---------- */
  var grid = $('[data-grid]');
  if (grid) {
    var form = $('[data-filter-form]'), BATCH = 8, shown = BATCH;
    var cols = $$('.col', grid).map(function (c) { return { col: c, card: $('.p-card', c) }; });
    var sortSel = $('[data-sort]'), priceIn = $('#price-max');
    var state = function () {
      var s = { kat: [], marke: [], region: [], allergen: [], flags: [], preis: parseFloat(priceIn.value) };
      $$('input[type=checkbox]:checked', form).forEach(function (c) { if (s[c.name]) { s[c.name].push(c.value); } else { s.flags.push(c.name); } });
      return s;
    };
    var pass = function (c, s) {
      var d = c.dataset;
      if (s.kat.length && s.kat.indexOf(d.cat) < 0) { return false; }
      if (s.marke.length && s.marke.indexOf(d.brand) < 0) { return false; }
      if (s.region.length && s.region.indexOf(d.region) < 0) { return false; }
      if (parseFloat(d.price) > s.preis) { return false; }
      if (s.flags.indexOf('lager') > -1 && d.stock === '0') { return false; }
      if (s.flags.indexOf('kuehl') > -1 && d.cool !== '1') { return false; }
      if (s.flags.indexOf('bio') > -1 && d.bio !== '1') { return false; }
      if (s.flags.indexOf('trad') > -1 && d.trad !== '1') { return false; }
      for (var i = 0; i < s.allergen.length; i++) { if (d.allergens.indexOf(s.allergen[i]) > -1) { return false; } }
      return true;
    };
    var sorted = function (list) {
      var v = sortSel.value, a = list.slice(); var n = function (x, k) { return parseFloat(x.card.dataset[k]); };
      if (v === 'price-asc') { a.sort(function (x, y) { return n(x, 'price') - n(y, 'price'); }); }
      if (v === 'price-desc') { a.sort(function (x, y) { return n(y, 'price') - n(x, 'price'); }); }
      if (v === 'rating') { a.sort(function (x, y) { return n(y, 'rating') - n(x, 'rating'); }); }
      if (v === 'name') { a.sort(function (x, y) { return x.card.dataset.name.localeCompare(y.card.dataset.name, 'de'); }); }
      return a;
    };
    var pills = function () {
      var box = $('[data-pills]'); box.textContent = '';
      var add = function (label, input) {
        var p = el('span', 'filter-pill', label); var b = el('button'); b.type = 'button'; b.setAttribute('aria-label', 'Filter entfernen: ' + label); b.appendChild(icon('bi-x-lg'));
        b.addEventListener('click', function () { if (input.type === 'range') { input.value = input.max; } else { input.checked = false; } apply(true); });
        p.appendChild(b); box.appendChild(p);
      };
      $$('input[type=checkbox]:checked', form).forEach(function (c) { add($('label[for="' + c.id + '"]', form).textContent, c); });
      if (parseFloat(priceIn.value) < parseFloat(priceIn.max)) { add('bis ' + priceIn.value + ' €', priceIn); }
    };
    var apply = function (reset) {
      if (reset) { shown = BATCH; }
      var s = state(); $('#price-out').textContent = priceIn.value + ' €';
      var list = sorted(cols.filter(function (x) { return pass(x.card, s); }));
      cols.forEach(function (x) { x.col.hidden = true; });
      list.forEach(function (x, i) { grid.appendChild(x.col); x.col.hidden = i >= shown; });
      $('[data-result-count]').textContent = list.length; $('[data-empty]').hidden = list.length > 0;
      $('[data-load-more]').hidden = list.length <= shown; pills(); counts();
    };
    /* Zähler an den Filter-Buttons: „Kategorie (2)“ + Tönung, wenn in der Gruppe etwas gewählt ist */
    var counts = function () {
      $$('.dropdown', form).forEach(function (dd) {
        var n = $$('input[type=checkbox]:checked', dd).length;
        var r = $('input[type=range]', dd); if (r && parseFloat(r.value) < parseFloat(r.max)) { n += 1; }
        var btn = $('.filter-btn', dd), out = $('[data-filter-n]', dd);
        btn.classList.toggle('has-value', n > 0); out.textContent = n > 0 ? n : '';
        if (n > 0) { out.setAttribute('aria-label', n + ' aktiv'); } else { out.removeAttribute('aria-label'); }
      });
    };
    /* Text des Ein-/Ausblenden-Buttons passend umschalten */
    var bar = $('#filterBar'), barLabel = $('[data-filter-toggle-label]');
    if (bar && barLabel) {
      bar.addEventListener('shown.bs.collapse', function () { barLabel.textContent = 'Filter ausblenden'; });
      bar.addEventListener('hidden.bs.collapse', function () { barLabel.textContent = 'Filter einblenden'; });
    }
    form.addEventListener('change', function () { apply(true); });
    form.addEventListener('input', function (e) { if (e.target === priceIn) { apply(true); } });
    form.addEventListener('reset', function () { setTimeout(function () { apply(true); }, 0); });
    sortSel.addEventListener('change', function () { apply(true); });
    $('[data-load-more]').addEventListener('click', function (e) {
      var btn = e.currentTarget, sk = $('[data-skeleton]'); sk.hidden = false; btn.disabled = true;
      setTimeout(function () { sk.hidden = true; btn.disabled = false; shown += BATCH; apply(false); toast('Weitere Produkte geladen', 'bi-box-seam'); }, reduceMotion ? 0 : 600);
    });
    var up = new URLSearchParams(location.search);
    ['kat', 'region'].forEach(function (k) {
      var v = up.get(k); if (!v) { return; }
      var names = [];   // im Link sind mehrere Werte mit Komma möglich, z. B. kat=wein,spirituosen
      v.split(',').forEach(function (one) {
        var c = $('input[name=' + k + '][value="' + one + '"]', form);
        if (c) { c.checked = true; names.push(CATS[one] || c.nextElementSibling.textContent); }
      });
      if (names.length) { $('[data-shop-title]').textContent = names.join(' & '); }
    });
    if (up.get('kuehl')) { $('#v-cool').checked = true; }
    apply(true);
    // db.js hat Werte (Region, Preis, Bestand …) geändert oder Karten entfernt: Liste neu einlesen und neu filtern
    document.addEventListener('ai:products-updated', function () {
      cols = $$('.col', grid).map(function (c) { return { col: c, card: $('.p-card', c) }; }).filter(function (x) { return x.card; });
      apply(true);
    });
  }
  // Bestand aus der Datenbank da: Mengenhinweise im Warenkorb aktualisieren
  document.addEventListener('ai:products-updated', function () { render(); });

  /* ---------- Produktseite: Galerie, ?id=, Lieferdatum, Zuletzt angesehen ---------- */
  var pdp = $('[data-pdp]');
  // Jedes Produkt hat eine eigene, vorab erzeugte Seite (produkt-….html, data-static). Alte Adressen product.html?id=… werden dorthin umgeleitet;
  // product.html selbst bleibt nur für Produkte, die ausschließlich in der Datenbank stehen.
  if (pdp && !pdp.hasAttribute('data-static')) {
    var oldId = new URLSearchParams(location.search).get('id') || 'bacalhau-graudo', oldP = byId(oldId);
    if (oldP && oldP.url) { location.replace(oldP.url); pdp = null; }
  }
  if (pdp) {
    var isStatic = pdp.hasAttribute('data-static');
    var pid = isStatic ? pdp.dataset.pid : (new URLSearchParams(location.search).get('id') || 'bacalhau-graudo'); var pp = byId(pid) || byId('bacalhau-graudo');
    if (!isStatic && pp.id !== 'bacalhau-graudo') {  // Produkt nur in der Datenbank: Kernfelder austauschen (vorab erzeugte Seiten haben sie schon im HTML)
      var set = function (sel, v) { var x = $(sel); if (x) { x.textContent = v; } };
      set('[data-pdp-name]', pp.name); set('[data-pdp-brand]', pp.brand); set('[data-pdp-price]', eur(pp.price)); set('[data-pdp-price-sticky]', eur(pp.price));
      set('[data-pdp-base]', pp.base); set('[data-pdp-desc]', pp.desc); document.title = pp.name + ' | Alma Ibérica Online Shop';
      var pim = $('[data-pdp-img]'); pim.src = imgSrc(pp.img); pim.alt = imgAlt(pp.img, pp.name); $('[data-ai-badge]').hidden = !pp.ai;
      $$('[data-add]', document).forEach(function (b) { if (b.hasAttribute('data-pdp-add')) { b.dataset.add = pp.id; b.disabled = pp.stock === 0; } });
      $$('[data-pdp] [data-wish], .sticky-buy [data-wish]').forEach(function (b) { b.dataset.wish = pp.id; });
      var th = $('[data-thumb="bacalhau"]'); th.dataset.thumb = pp.img; $('img', th).src = imgSrc(pp.img, true);
      var stk = $('[data-pdp-stock]'); stk.textContent = pp.stock === 0 ? 'Derzeit nicht verfügbar' : (pp.stock <= 5 ? 'Nur noch ' + pp.stock + '× verfügbar' : 'Auf Lager');
    }
    var gm = $('[data-gallery-main]'), gi = $('img', gm);
    gm.tabIndex = 0; gm.setAttribute('role', 'button'); gm.setAttribute('aria-label', 'Bild vergrößern');
    var zoom = function () { var z = gm.classList.toggle('is-zoomed'); gm.setAttribute('aria-label', z ? 'Vergrößerung beenden' : 'Bild vergrößern'); };
    gm.addEventListener('click', zoom);
    gm.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom(); } });
    gm.addEventListener('mousemove', function (e) { var r = gm.getBoundingClientRect(); gm.style.setProperty('--zoom-x', ((e.clientX - r.left) / r.width * 100) + '%'); gm.style.setProperty('--zoom-y', ((e.clientY - r.top) / r.height * 100) + '%'); });
    $$('[data-thumb]').forEach(function (t) { t.addEventListener('click', function () {
      gi.src = imgSrc(t.dataset.thumb); $$('[data-thumb]').forEach(function (o) { o.setAttribute('aria-current', 'false'); }); t.setAttribute('aria-current', 'true'); gm.classList.remove('is-zoomed'); }); });
    var addWork = function (n) { var d = new Date(); while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6 !== 0) { n--; } } return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }); };
    var coolPdp = pp && pp.id === pid && !!pp.cool;   // Kühlware reist im Kühlversand: 1–2 statt 2–4 Werktage
    $('[data-delivery-date]').textContent = coolPdp ? addWork(1) + ' – ' + addWork(2) : addWork(2) + ' – ' + addWork(4);
    // Statistik: Produktseite angesehen (Preis nur, wenn das Produkt schon bekannt ist)
    track({ name: 'view_item', product_id: pid, value_cents: pp.id === pid ? Math.round(pp.price * 100) : undefined });
    // pid statt pp.id: Ein neues Produkt (nur in der Datenbank) kennt products.js noch nicht
    var rec = (store('ai_recent') || []).filter(function (x) { return x !== pid; });
    var rbox = $('[data-recent]');
    var renderRecent = function () {
      var have = $$('.p-card', rbox).map(function (c) { return c.dataset.id; });
      var rcards = cardsFromTemplate(rec.slice(0, 4).filter(function (id) { return have.indexOf(id) < 0; }));
      if (rcards.length) { var em = $('[data-recent-empty]'); if (em) { em.remove(); } rcards.forEach(function (c) { rbox.appendChild(c); }); }
    };
    renderRecent();
    document.addEventListener('ai:products-updated', renderRecent);
    store('ai_recent', [pid].concat(rec).slice(0, 8));
  }

  /* ---------- Checkout (3 Schritte, Validierung, Fehlerübersicht) ---------- */
  var co = $('[data-checkout]');
  if (co) {
    var step = 1, steps = $$('[data-step]', co), stepper = $$('[data-stepper] li'), summary = $('[data-error-summary]'), elist = $('[data-error-list]');
    var MSG = { vorname: 'Bitte geben Sie Ihren Vornamen ein.', nachname: 'Bitte geben Sie Ihren Nachnamen ein.', email: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.', strasse: 'Bitte geben Sie die Straße ein.', hausnr: 'Bitte geben Sie die Hausnummer ein.', plz: 'Bitte geben Sie eine fünfstellige PLZ ein.', ort: 'Bitte geben Sie Ihren Ort ein.', agb: 'Bitte bestätigen Sie AGB, Datenschutz und Widerruf.' };
    var show = function (n) {
      step = n; steps.forEach(function (s) { s.hidden = Number(s.dataset.step) !== n; });
      stepper.forEach(function (li, i) { li.removeAttribute('aria-current'); li.classList.toggle('is-done', i < n - 1); if (i === n - 1) { li.setAttribute('aria-current', 'step'); } });
      $('[data-step-heading]').focus(); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      if (n === 3) { review(); }
    };
    var validate = function (scope) {
      var errs = []; summary.hidden = true; elist.textContent = '';
      $$('input[required]', scope).forEach(function (i) {
        var err = document.getElementById(i.id + '-err');
        var bad = i.type === 'checkbox' ? !i.checked : (!i.checkValidity() || !i.value.trim());
        if (i.closest('[hidden]')) { bad = false; }
        i.classList.toggle('is-invalid-ai', bad); i.setAttribute('aria-invalid', String(bad));
        if (err) { err.hidden = !bad; err.textContent = bad ? MSG[i.name] : ''; }
        if (bad) { errs.push(i); }
      });
      if (errs.length) {
        errs.forEach(function (i) { var li = el('li'); var a = el('a', '', MSG[i.name]); a.href = '#' + i.id; a.addEventListener('click', function (ev) { ev.preventDefault(); i.focus(); }); li.appendChild(a); elist.appendChild(li); });
        summary.hidden = false; summary.focus();
      }
      return !errs.length;
    };
    // Straße und Hausnummer stehen im Formular getrennt, die Datenbank speichert sie als eine Zeile (street)
    var streetLine = function (f) { return (String(f.get('strasse') || '').trim() + ' ' + String(f.get('hausnr') || '').trim()).trim(); };
    var review = function () {
      var dl = $('[data-review]'); dl.textContent = ''; var f = new FormData(co);
      var mode = f.get('lieferart'), rows = [['Lieferart', mode === 'abholung' ? 'Click & Collect am [Standort auswählen]' : mode === 'email' ? 'Gutschein per E-Mail (PDF zum Selbstausdrucken)' : !cart.hasPhysical() ? 'Gutschein per Post (Brief)' : 'Versand'], ['Name', f.get('vorname') + ' ' + f.get('nachname')], ['E-Mail', f.get('email')]];
      if (mode !== 'abholung' && mode !== 'email') { rows.push(['Adresse', streetLine(f) + ', ' + f.get('plz') + ' ' + f.get('ort')]); }
      rows.push(['Zahlung', 'Online bei Stripe (Karte, Google Pay oder PayPal)']);
      rows.forEach(function (r) { dl.appendChild(el('dt', 'col-sm-3', r[0])); dl.appendChild(el('dd', 'col-sm-9', r[1])); });
    };
    $$('[data-next]', co).forEach(function (b) { b.addEventListener('click', function () { if (validate(steps[step - 1])) { show(step + 1); } }); });
    $$('[data-prev]', co).forEach(function (b) { b.addEventListener('click', function () { summary.hidden = true; show(step - 1); }); });
    /* Bestellung speichern: Datenbank-Funktion place_order (supabase/schema.sql, 4c).
       Der Browser schickt nur Produkt-ID, Menge und Kontaktdaten. Preise, Rabatt, Versand
       und Summe berechnet die Datenbank selbst. Auch Gäste dürfen bestellen; wer angemeldet
       ist (Sitzung 'ai_auth' aus account.js), bekommt automatisch seinen Rabatt. */
    var ORDER_ERR = {
      leer: 'Ihr Warenkorb ist leer.',
      menge: 'Eine Menge ist nicht erlaubt (1 bis 99 je Produkt, höchstens 30 Positionen).',
      eingabe: 'Bitte prüfen Sie Ihre Angaben (Name, E-Mail-Adresse, Adresse).',
      adresse: 'Bitte geben Sie eine vollständige Adresse mit fünfstelliger PLZ ein.',
      zustimmung: 'Bitte bestätigen Sie AGB, Datenschutz und Widerruf.',
      nicht_verfuegbar: 'Ein Produkt in Ihrem Warenkorb ist nicht mehr verfügbar. Bitte entfernen Sie es aus dem Warenkorb.',
      bestand: 'Von einem Produkt ist nicht mehr genug auf Lager. Bitte verringern Sie die Menge im Warenkorb.',
      preis_geaendert: 'Die Preise haben sich geändert. Bitte laden Sie die Seite neu und prüfen Sie Ihren Warenkorb.',
      zu_viele_bestellungen: 'Im Moment sind sehr viele Bestellungen eingegangen. Bitte versuchen Sie es in einigen Minuten erneut.'
    };
    var orderClient = null, sending = false;
    var getOrderClient = function () {
      var C = window.AI_SUPABASE;
      if (!C || !window.supabase || !window.supabase.createClient) { return null; }
      if (!orderClient) { orderClient = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ai_auth' } }); }
      return orderClient;
    };
    var orderError = function (msg) {
      var box = $('[data-order-error]', co); if (!box) { toast(msg, 'bi-exclamation-circle-fill'); return; }
      box.textContent = msg; box.hidden = false; box.focus();
    };
    var showDone = function (data) {
      co.hidden = true; var ok = $('[data-success]'), info = $('[data-order-info]', ok);
      if (info && data) { info.textContent = 'Vielen Dank! Ihre Bestellung Nr. ' + String(data.order_id).padStart(5, '0') + ' (Summe ' + eur(data.total_cents / 100) + ') wurde gespeichert. Das ist ein Prototyp: Es wurde keine Zahlung ausgelöst und nichts versendet.'; }
      ok.hidden = false; ok.tabIndex = -1; ok.focus(); cart.clear();
    };
    /* Bezahlung (datenmodell.md 4.10b): Nach place_order ruft der Shop die Edge Function create_checkout
       mit Bestellnummer und pay_token auf und leitet zur Bezahlseite von Stripe weiter. Preise kommen dort
       aus der Datenbank, nie aus dem Browser. sessionStorage 'ai_pay' merkt sich die offene Bestellung nur
       für "Zahlung erneut versuchen" (Bestellnummer + geheimer pay_token, kein Name, keine Adresse). */
    var PAY_KEY = 'ai_pay';
    var payGet = function () { try { return JSON.parse(sessionStorage.getItem(PAY_KEY) || 'null'); } catch (e) { return null; } };
    var paySet = function (v) { try { if (v) { sessionStorage.setItem(PAY_KEY, JSON.stringify(v)); } else { sessionStorage.removeItem(PAY_KEY); } } catch (e) { /* Speicher gesperrt */ } };
    var PAY_ERR = {
      bereits_bezahlt: 'Diese Bestellung ist schon bezahlt.',
      nicht_offen: 'Diese Bestellung wartet nicht mehr auf Zahlung (zum Beispiel weil die Zeit abgelaufen ist). Bitte bestellen Sie noch einmal.',
      nicht_gefunden: 'Diese Bestellung wurde nicht gefunden. Bitte bestellen Sie noch einmal.',
      zahlungsdienst: 'Der Zahlungsdienst ist gerade nicht erreichbar. Ihre Bestellung bleibt etwa 30 Minuten reserviert, Sie können es gleich noch einmal versuchen.'
    };
    var startPayment = function (id, token, fail) {
      var C = window.AI_SUPABASE;
      if (!C || !C.url) { fail('Die Bezahlung ist gerade nicht möglich (keine Verbindung). Bitte laden Sie die Seite neu.'); return; }
      fetch(C.url + '/functions/v1/create_checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: C.key },
        body: JSON.stringify({ order_id: id, pay_token: token })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j || {} }; }, function () { return { ok: false, j: {} }; }); })
        .then(function (x) {
          // nur die echte Stripe-Bezahlseite akzeptieren
          if (x.ok && /^https:\/\/checkout\.stripe\.com\//.test(String(x.j.url))) { window.location.assign(x.j.url); return; }
          fail(PAY_ERR[x.j.error] || 'Die Bezahlung konnte nicht gestartet werden. Bitte versuchen Sie es später erneut.');
        }, function () { fail('Keine Verbindung zum Zahlungsdienst. Bitte versuchen Sie es später erneut.'); });
    };
    // Zurück-Taste von Stripe: Seite aus dem Zwischenspeicher neu laden, damit nichts "hängt"
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) { window.location.reload(); } });
    (function () {
      var back = new URLSearchParams(window.location.search).get('zahlung'), retry = $('[data-pay-retry]');
      if (back === 'ok' && cart.items.length) {
        paySet(null); cart.clear(); track({ name: 'purchase' });   // ohne Betrag und Artikel (datenmodell.md 4.15)
        co.hidden = true; var ok = $('[data-success]'), info = $('[data-order-info]', ok);
        if (info) { info.textContent = 'Vielen Dank! Ihre Zahlung wurde bei Stripe abgeschlossen, Ihre Bestellung wird bestätigt. Das ist ein Demo-Shop im Testmodus: Es wurde kein echtes Geld abgebucht und nichts versendet.'; }
        ok.hidden = false; ok.tabIndex = -1; ok.focus();
      } else if (back === 'abbruch' && retry) {
        var p = payGet(); if (!p) { return; }
        co.hidden = true; retry.hidden = false; retry.focus();
        var rb = $('[data-pay-retry-btn]', retry), msg = $('[data-pay-retry-msg]', retry);
        rb.addEventListener('click', function () {
          rb.classList.add('is-loading'); rb.setAttribute('aria-busy', 'true');
          startPayment(p.id, p.token, function (m) { rb.classList.remove('is-loading'); rb.removeAttribute('aria-busy'); msg.textContent = m; retry.focus(); });
        });
      }
    })();
    co.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending) { return; }
      if (!cart.items.length) { toast('Ihr Warenkorb ist leer.', 'bi-exclamation-circle-fill'); return; }
      if (!validate(steps[2])) { return; }
      var f = new FormData(co), box = $('[data-order-error]', co); if (box) { box.hidden = true; }
      if (f.get('website')) { showDone(null); return; }           // Honeypot: nur Bots füllen das Feld aus
      var gifts = cart.items.filter(function (x) { return String(x.id).indexOf('x-') === 0; });
      if (gifts.length) { orderError('Diese Artikel können noch nicht online bestellt werden: ' + gifts.map(function (x) { return x.name; }).join(', ') + '. Bitte entfernen Sie sie aus dem Warenkorb.'); return; }
      var tooMany = cart.items.filter(function (x) { return availableLeft(x) !== null; });
      if (tooMany.length) { orderError('Von diesem Produkt ist nicht genug auf Lager. Bitte verringern Sie die Menge im Warenkorb. ' + tooMany.map(function (x) { return stockText(x, availableLeft(x)); }).join(' ')); return; }
      var client = getOrderClient();
      if (!client) { orderError('Die Bestellung ist gerade nicht möglich (keine Verbindung zur Datenbank). Bitte laden Sie die Seite neu.'); return; }
      cart.items.forEach(function (x) { var p = x.to ? null : byId(x.id); if (p) { x.price = p.price; x.cool = !!p.cool; } });   // aktuelle Preise aus der Datenbank
      cart.save(); render();
      var btn = $('button[type=submit]', co), mode = f.get('lieferart'), pickup = mode === 'abholung' || mode === 'email';
      var done = function () { sending = false; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy'); };
      sending = true; btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true');
      client.auth.getSession().then(function (s) {
        // Erwartete Summe nur für Gäste: Angemeldete bekommen ggf. Rabatt, den der Warenkorb nicht kennt.
        var guest = !(s && s.data && s.data.session);
        return client.rpc('place_order', {
          p_delivery_mode: mode === 'email' ? 'email' : mode === 'abholung' ? 'abholung' : 'versand',
          p_email: String(f.get('email') || '').trim(),
          p_first_name: String(f.get('vorname') || '').trim(),
          p_last_name: String(f.get('nachname') || '').trim(),
          p_street: pickup ? '' : streetLine(f),
          p_postal_code: pickup ? '' : String(f.get('plz') || '').trim(),
          p_city: pickup ? '' : String(f.get('ort') || '').trim(),
          p_terms: !!f.get('agb'),
          p_items: cart.items.map(function (x) {
            // Gutschein mit freiem Betrag: Betrag und Texte gehen mit, die Datenbank prüft Bereich und Länge
            return x.to ? { product_id: x.id, quantity: 1, amount_cents: x.amountCents, voucher_to: x.to, voucher_from: x.from, voucher_message: x.message || '' }
                        : { product_id: x.id, quantity: x.qty };
          }),
          p_expected_total_cents: guest ? Math.round((cart.subtotal() + cart.shipping()) * 100) : null
        });
      }).then(function (r) {
        if (r.error) { done(); orderError(ORDER_ERR[String(r.error.message || '').trim()] || 'Die Bestellung konnte nicht gespeichert werden. Bitte versuchen Sie es später erneut.'); return; }
        if (!r.data || !r.data.pay_token) { done(); orderError('Die Bestellung konnte nicht gespeichert werden. Bitte versuchen Sie es später erneut.'); return; }
        // Bestellung ist gespeichert (Status "offen"): jetzt bezahlen. Der Warenkorb bleibt, bis die Zahlung da ist.
        paySet({ id: r.data.order_id, token: r.data.pay_token });
        startPayment(r.data.order_id, r.data.pay_token, function (m) { done(); orderError(m + ' Ihre Bestellung Nr. ' + String(r.data.order_id).padStart(5, '0') + ' ist reserviert.'); });
      }, function () { done(); orderError('Keine Verbindung zur Datenbank. Bitte versuchen Sie es später erneut.'); });
    });
  }

  /* ---------- Wertgutschein (gutschein.html): Betrag frei, Vorderseite/Innenseite, Für/Von/Nachricht ----------
     Mindestbetrag und Höchstbetrag müssen zu place_order (schema.sql) passen: 15 bis 500 €, ganze Euro. */
  var vForm = $('[data-voucher-form]');
  if (vForm) {
    var V_MIN = 15, V_MAX = 500;
    var vAmount = $('[data-v-amount]'), vTo = $('[data-v-to]'), vFrom = $('[data-v-from]'), vMsg = $('[data-v-msg]');
    var vPrev = { to: $('[data-pv-to]'), from: $('[data-pv-from]'), amount: $('[data-pv-amount]'), msg: $('[data-pv-msg]') };
    var vDef = { to: vPrev.to.textContent, from: vPrev.from.textContent, msg: vPrev.msg.textContent };
    var vErrBox = $('[data-v-error]', vForm);
    var showPage = function (name) {
      $$('[data-v-tab]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.vTab === name)); });
      $$('[data-v-page]').forEach(function (p) { p.hidden = p.dataset.vPage !== name; });
    };
    $$('[data-v-tab]').forEach(function (b) { b.addEventListener('click', function () { showPage(b.dataset.vTab); }); });
    var amountOf = function () {   // ganze Euro als Zahl, sonst null
      var t = vAmount.value.replace(/\s|€/g, '');
      return /^[0-9]{1,4}$/.test(t) ? parseInt(t, 10) : null;
    };
    var preview = function () {
      var a = amountOf();
      vPrev.amount.textContent = (a !== null && a >= V_MIN && a <= V_MAX) ? eur(a).replace(',00', '') : '– €';
      vPrev.to.textContent = vTo.value.trim() || vDef.to;
      vPrev.from.textContent = vFrom.value.trim() || vDef.from;
      vPrev.msg.textContent = vMsg.value.trim() || vDef.msg;
      $('[data-v-count]').textContent = vMsg.value.length;
    };
    var fieldErr = function (input, msg) {
      var box = document.getElementById(input.id + '-err');
      input.classList.toggle('is-invalid-ai', !!msg); input.setAttribute('aria-invalid', String(!!msg));
      if (box) { box.hidden = !msg; box.textContent = msg || ''; }
    };
    [vAmount, vTo, vFrom, vMsg].forEach(function (i) {
      i.addEventListener('input', preview);
      i.addEventListener('focus', function () { showPage('inner'); });   // beim Tippen die Innenseite zeigen
    });
    $$('[data-v-preset]').forEach(function (b) { b.addEventListener('click', function () { vAmount.value = b.dataset.vPreset; fieldErr(vAmount, ''); preview(); showPage('inner'); }); });
    vForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var a = amountOf(), to = vTo.value.trim(), from = vFrom.value.trim(), msg = vMsg.value.trim(), bad = [];
      var aMsg = a === null ? 'Bitte geben Sie den Betrag in ganzen Euro ein, zum Beispiel 50.' : a < V_MIN ? 'Der Mindestbetrag ist ' + V_MIN + ' €.' : a > V_MAX ? 'Der Höchstbetrag ist ' + V_MAX + ' €.' : '';
      fieldErr(vAmount, aMsg); if (aMsg) { bad.push([vAmount, aMsg]); }
      fieldErr(vTo, to ? '' : 'Bitte tragen Sie den Namen der beschenkten Person ein.'); if (!to) { bad.push([vTo, 'Name der beschenkten Person fehlt.']); }
      fieldErr(vFrom, from ? '' : 'Bitte tragen Sie Ihren Namen ein.'); if (!from) { bad.push([vFrom, 'Ihr Name fehlt.']); }
      vErrBox.textContent = '';
      if (bad.length) {
        vErrBox.appendChild(el('p', 'mb-1 fw-semibold', 'Bitte prüfen Sie Ihre Angaben:'));
        var ul = el('ul', 'mb-0');
        bad.forEach(function (b) { var li = el('li'); var l = el('a', '', b[1]); l.href = '#' + b[0].id; l.addEventListener('click', function (ev) { ev.preventDefault(); b[0].focus(); }); li.appendChild(l); ul.appendChild(li); });
        vErrBox.appendChild(ul); vErrBox.hidden = false; vErrBox.focus(); return;
      }
      vErrBox.hidden = true;
      var key = 'gutschein-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
      var btn = $('button[type=submit]', vForm);
      addToCart(btn, { id: 'wertgutschein', key: key, name: 'Wertgutschein ' + eur(a).replace(',00', ''), price: a, amountCents: a * 100, img: 'gutschein', cool: false, voucher: true, to: to, from: from, message: msg }, 1);
    });
    preview();
  }

  /* ---------- Geschenke: Anlass-Filter ---------- */
  $$('[data-occ]').forEach(function (b) { b.addEventListener('click', function () {
    $$('[data-occ]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
    $$('[data-occasion]').forEach(function (c) { c.hidden = !(b.dataset.occ === 'alle' || c.dataset.occasion.split(' ').indexOf(b.dataset.occ) > -1); });
  }); });

  /* ---------- Kühlversand erklären (Popover: Klick, Tippen oder Enter; Esc und Klick daneben schließen) ---------- */
  var coolTips = [];
  if (window.bootstrap && window.bootstrap.Popover) {
    var coolText = 'Kühlpflichtige Ware (z. B. Käse, Schinken) reist gekühlt und schneller. Liegt ein solcher Artikel im Warenkorb, reist die gesamte Bestellung zusammen im Kühlversand und kommt in 1–2 Werktagen. Der Aufschlag von ' + eur(CFG.cool) + ' fällt einmal je Bestellung an, nicht je Artikel.';
    $$('[data-cool-info]').forEach(function (b) {
      coolTips.push(new window.bootstrap.Popover(b, { title: 'Was ist Kühlversand?', content: coolText, trigger: 'click', placement: 'top', container: 'body' }));
    });
    var closeTips = function () { coolTips.forEach(function (t) { t.hide(); }); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeTips(); } });
    document.addEventListener('click', function (e) { if (!e.target.closest('[data-cool-info], .popover')) { closeTips(); } });
  }

  /* ---------- Einwilligung zur Statistik ----------
     ai_consent = { stat: true/false, v: 5 } (nur die Entscheidung, ohne Kennung; unbedingt erforderlich,
     damit der Banner nicht bei jedem Aufruf neu kommt). Version 5 = aktueller Bannertext (mit A/B-Tests und Chat-Speicherung); ältere Werte
     fragen noch einmal. Jede Änderung meldet ai:consent-changed (track.js hört darauf). */
  var bar = $('#cookieBar');
  if (bar) {
    var current = function () { var c = store('ai_consent'); return (c && c.v === 5) ? c : null; };
    var statusEl = $('#cookieStatus');
    var showStatus = function () {
      var c = current();
      statusEl.textContent = c ? (c.stat ? 'Aktuell: Sie haben Statistik und Chat-Speicherung angenommen.' : 'Aktuell: Sie haben Statistik und Chat-Speicherung abgelehnt.') : '';
    };
    var consent = function (stat) {
      store('ai_consent', { stat: !!stat, v: 5 });
      if (!stat) { try { sessionStorage.removeItem('ai_sid'); sessionStorage.removeItem('ai_ab'); } catch (e) { /* ignorieren */ } }
      bar.hidden = true;
      document.dispatchEvent(new CustomEvent('ai:consent-changed', { detail: { stat: !!stat } }));
      toast(stat ? 'Danke, Statistik und Chat-Speicherung sind an.' : 'Alles klar, es wird nichts gezählt oder gespeichert.');
    };
    if (!current()) { bar.hidden = false; }
    $$('[data-cookie]').forEach(function (b) { b.addEventListener('click', function () { consent(b.dataset.cookie === 'accept'); }); });
    $$('[data-cookie-settings]').forEach(function (b) { b.addEventListener('click', function () {
      showStatus(); bar.hidden = false; bar.focus();
    }); });
  }

  /* ---------- Datenschutzseite: Link #statistik öffnet den eingeklappten Abschnitt ---------- */
  var statBody = document.getElementById('statistik-body');
  if (statBody && location.hash === '#statistik' && window.bootstrap) {
    window.bootstrap.Collapse.getOrCreateInstance(statBody, { toggle: false }).show();
  }

  /* ---------- Buttons mit .fx-swing (Hero „Zum Shop“, Testkarten-Button in der Kasse): swing nach Lesezeit und bei Hover/Fokus ---------- */
  if (!reduceMotion) {
    $$('.fx-swing').forEach(function (swingBtn) {
      var swing = function () { swingBtn.classList.remove('is-swinging'); void swingBtn.offsetWidth; swingBtn.classList.add('is-swinging'); };
      swingBtn.addEventListener('animationend', function () { swingBtn.classList.remove('is-swinging'); });
      swingBtn.addEventListener('mouseenter', swing);
      swingBtn.addEventListener('focus', swing);
      setTimeout(swing, 3500);
      /* Optional wiederholen: data-swing-every (ms) und data-swing-times (Anzahl); danach Ruhe (WCAG 2.2.2) */
      var every = parseInt(swingBtn.getAttribute('data-swing-every'), 10);
      var times = parseInt(swingBtn.getAttribute('data-swing-times'), 10) || 5;
      if (every > 0) {
        var n = 0;
        var timer = setInterval(function () {
          if (++n >= times) { clearInterval(timer); }
          if (!document.hidden) { swing(); }
        }, every);
      }
    });
  }

  /* ---------- Hero-Slider: Fade, Autostart, einmal durchlaufen; Punkte + Pause (WCAG 2.2.2) ---------- */
  var heroBox = $('#hero-slider'), heroBtn = $('.hero-anim .drone-toggle');
  if (heroBox && heroBtn) {
    var slides = $$('.hero-slide', heroBox), cur = 0, timer = null, playing = false, DELAY = 4500;
    var dotWrap = document.createElement('div'); dotWrap.className = 'hero-dots';
    var dots = slides.map(function (s, i) {
      var d = document.createElement('button'); d.type = 'button'; d.className = 'hero-dot';
      d.setAttribute('aria-label', 'Bild ' + (i + 1) + ' von ' + slides.length);
      d.addEventListener('click', function () { show(i); if (playing) { schedule(); } });
      dotWrap.appendChild(d); return d;
    });
    heroBox.insertBefore(dotWrap, heroBtn);
    var setHeroBtn = function (on) {
      heroBtn.setAttribute('aria-label', on ? 'Animation anhalten' : 'Animation fortsetzen');
      heroBtn.firstElementChild.className = 'bi ' + (on ? 'bi-pause-fill' : 'bi-play-fill');
    };
    /* Folien 2 bis 9 laden erst nach dem Seitenstart (Ladezeit): Die Bilder tragen data-src/data-srcset
       (ohne JavaScript sind sie ohnehin unsichtbar). Die jeweils nächste Folie wird früh genug geholt,
       die gewählte sofort. */
    var loadSlide = function (k) {
      var im = slides[k] && slides[k].querySelector('img[data-srcset]');
      if (!im) { return; }
      im.srcset = im.getAttribute('data-srcset'); im.src = im.getAttribute('data-src');
      im.removeAttribute('data-srcset'); im.removeAttribute('data-src');
    };
    var pageReady = false;
    var onReady = function () { setTimeout(function () { pageReady = true; loadSlide(cur + 1); }, 1500); };
    if (document.readyState === 'complete') { onReady(); } else { window.addEventListener('load', onReady); }
    var show = function (i) {
      cur = i;
      loadSlide(i); if (pageReady) { loadSlide(i + 1); }
      slides.forEach(function (s, k) { s.classList.toggle('is-active', k === i); s.setAttribute('aria-hidden', String(k !== i)); });
      dots.forEach(function (d, k) { if (k === i) { d.setAttribute('aria-current', 'true'); } else { d.removeAttribute('aria-current'); } });
    };
    var stop = function () { clearTimeout(timer); timer = null; playing = false; setHeroBtn(false); };
    var schedule = function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (cur < slides.length - 1) { show(cur + 1); schedule(); } else { stop(); }   // am Ende anhalten: kein Loop
      }, DELAY);
    };
    var start = function () { playing = true; setHeroBtn(true); schedule(); };
    show(0);
    if (reduceMotion) { setHeroBtn(false); } else { start(); }
    heroBtn.addEventListener('click', function () {
      if (playing) { stop(); }
      else { if (cur === slides.length - 1) { show(0); } start(); }
    });
  }

  /* ---------- Kopieren per Klick (z. B. Testkarte) ---------- */
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var txt = b.getAttribute('data-copy');
      function ok() { toast('Kopiert: ' + txt, 'bi-clipboard-check'); }
      function fallback() {
        var t = document.createElement('textarea'); t.value = txt; t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); ok(); } catch (e) { toast('Kopieren nicht möglich, bitte von Hand markieren.', 'bi-exclamation-circle-fill'); }
        document.body.removeChild(t);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(ok, fallback); } else { fallback(); }
    });
  });

  /* ---------- Sprachumschalter (Prototyp: nur Auswahl, noch keine Übersetzungen) ---------- */
  var langBtns = $$('.lang-btn');
  langBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      langBtns.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      if (b.dataset.lang !== 'de') { toast('Prototyp: Sprachversion „' + b.textContent + '“ ist noch nicht verfügbar.', 'bi-translate'); }
    });
  });

  /* ---------- Karussell: Pfeile (Desktop) und Punkte (kleine Geräte) ---------- */
  $$('.ai-carousel').forEach(function (car) {
    var wrap = document.createElement('div'); wrap.className = 'ai-carousel-wrap';
    car.parentNode.insertBefore(wrap, car); wrap.appendChild(car);
    function mk(cls, icon, label) {
      var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label);
      b.innerHTML = '<i class="bi ' + icon + '" aria-hidden="true"></i>'; return b;
    }
    var prev = mk('ai-car-btn ai-car-prev', 'bi-chevron-left', 'Zurück'), next = mk('ai-car-btn ai-car-next', 'bi-chevron-right', 'Weiter');
    var dots = document.createElement('div'); dots.className = 'ai-car-dots';
    wrap.insertBefore(prev, car); wrap.appendChild(next); wrap.appendChild(dots);
    function pages() { return Math.max(1, Math.ceil((car.scrollWidth - 2) / car.clientWidth)); }
    function current() { var max = car.scrollWidth - car.clientWidth; return max <= 0 ? 0 : Math.round(car.scrollLeft / max * (pages() - 1)); }
    function buildDots() {
      dots.innerHTML = '';
      for (var i = 0; i < pages(); i++) {
        (function (n) {
          var d = document.createElement('button'); d.type = 'button'; d.className = 'ai-car-dot'; d.setAttribute('aria-label', 'Seite ' + (n + 1) + ' von ' + pages());
          d.addEventListener('click', function () { var max = car.scrollWidth - car.clientWidth; car.scrollTo({ left: pages() > 1 ? max * n / (pages() - 1) : 0 }); });
          dots.appendChild(d);
        })(i);
      }
      update();
    }
    function update() {
      var max = car.scrollWidth - car.clientWidth;
      prev.disabled = car.scrollLeft <= 2; next.disabled = car.scrollLeft >= max - 2;
      var c = current();
      Array.prototype.forEach.call(dots.children, function (d, i) { if (i === c) { d.setAttribute('aria-current', 'true'); } else { d.removeAttribute('aria-current'); } });
    }
    prev.addEventListener('click', function () { car.scrollBy({ left: -car.clientWidth * 0.9 }); });
    next.addEventListener('click', function () { car.scrollBy({ left: car.clientWidth * 0.9 }); });
    car.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', buildDots);
    window.addEventListener('load', buildDots);
    buildDots();
  });

  /* ---------- Sonstiges ---------- */
  $$('[data-year]').forEach(function (y) { y.textContent = new Date().getFullYear(); });
  $$('form').forEach(function (f) {
    var own = f.hasAttribute('data-checkout') || f.hasAttribute('data-search') || f.hasAttribute('data-filter-form') || f.id === 'withdrawForm';
    if (!own) { f.addEventListener('submit', function (e) { e.preventDefault(); toast('Prototyp: Formular wurde nicht gesendet.', 'bi-info-circle-fill'); }); }
  });
  render(); syncWish();

  /* ---------- „Nach oben“-Button im Footer: sanft scrollen (ohne Animation bei reduzierter Bewegung) ---------- */
  $$('[data-to-top]').forEach(function (b) {
    b.addEventListener('click', function () {
      /* Eigene, kurze Animation (max. 0,25 s): funktioniert auch, wenn Windows „Animationen“ abgeschaltet hat
         und das native smooth-Scrolling deshalb sofort springt. Nur einmal, nur nach Klick. */
      var startY = window.pageYOffset, t0 = null, dur = Math.min(250, 120 + startY / 50);
      function step(t) {
        if (t0 === null) { t0 = t; }
        /* Ease-out: schnellster Start direkt nach dem Klick, sanftes Abbremsen am Ende */
        var p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
        window.scrollTo(0, Math.round(startY * (1 - e)));
        if (p < 1) { requestAnimationFrame(step); }
      }
      if (startY > 0) {
        if (reduceMotion) { window.scrollTo(0, 0); } else { requestAnimationFrame(step); }
      }
    });
  });

  /* ---------- Datenschutzseite: Karten erscheinen sanft beim Scrollen (nur ohne reduzierte Bewegung) ---------- */
  if (document.body.dataset.page === 'privacy' && !reduceMotion && 'IntersectionObserver' in window) {
    var dpObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); dpObs.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    $$('main section.buy-box').forEach(function (c, i) {
      c.classList.add('dp-reveal');
      c.style.setProperty('--dp-delay', (i % 2 ? 0.2 : 0) + 's');   /* rechte Karte einer Zeile etwas später */
      dpObs.observe(c);
    });
  }

  /* ---------- Anker-Sprünge: Ziel nicht unter dem festen Header verstecken ---------- */
  function fixAnchorOffset() {
    var h = $('.site-header');
    if (h) { document.documentElement.style.scrollPaddingTop = (h.offsetHeight + 16) + 'px'; }
  }
  fixAnchorOffset();
  window.addEventListener('resize', fixAnchorOffset);
  if (location.hash.length > 1) {
    var anchorEl = null;
    try { anchorEl = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { anchorEl = null; }
    if (anchorEl) { anchorEl.scrollIntoView(); }
  }
})();
