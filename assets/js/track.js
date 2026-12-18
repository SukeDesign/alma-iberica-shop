/* =========================================================================
   Statistik (Eigenbau): sendet Ereignisse an die Datenbank, aber NUR nach „Annehmen“.
   Plan: implementierungsplan.md · Tabelle: events (datenmodell.md 4.15) · Funktion: track_event

   Regeln (nicht aufweichen):
   - Vor dem Ja wird nichts gesendet und nichts gespeichert (auch keine Sitzungsnummer).
   - Nie Name, E-Mail, IP-Adresse, Konto-ID, Bestellnummer, Eingaben oder Suchbegriffe senden.
     Von der Adresse nur der Pfad (location.pathname, ohne ? und #).
   - Verwaltung (Admin, Mitarbeiter) wird nicht gezählt: Merker "ai_staff" aus account.js.
   - A/B-Test: Zuteilung nur nach dem Ja, nur im sessionStorage (ai_ab); jedes Ereignis trägt test_id und variant.
   - Fehler beim Senden werden ignoriert: Der Shop läuft immer weiter.
   - Läuft VOR alma.js (Reihenfolge in footer.html), damit schon die ersten Ereignisse ankommen.
   Ereignisse kommen von alma.js über document.dispatchEvent(new CustomEvent('ai:track', { detail })).
   ========================================================================= */
(function () {
  'use strict';

  var SESSION_MS = 30 * 60 * 1000;   // Sitzung endet nach 30 Minuten ohne Aktivität
  var NAMES = ['page_view', 'view_item', 'add_to_cart', 'remove_from_cart', 'view_cart',
               'purchase', 'begin_checkout', 'add_to_wishlist', 'search'];
  var client = null;
  // Laufender A/B-Test (Plan: implementierungsplan.md 9.5). Muss zur Positivliste in track_event
  // (supabase/schema.sql) passen. Test beenden: hier und dort entfernen, Klasse und Texte aus dem HTML nehmen.
  var TEST = 't1';

  function agreed() {
    try { var c = JSON.parse(localStorage.getItem('ai_consent')); return !!(c && c.v === 5 && c.stat === true); } catch (e) { return false; }
  }
  function isStaff() {
    try { return !!localStorage.getItem('ai_staff'); } catch (e) { return false; }
  }

  // zufällige Sitzungsnummer, nur im sessionStorage (dieser Tab), erst nach dem Ja angelegt
  function uuid() {
    if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); }
    var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function sessionId() {
    var now = Date.now(), s = null;
    try { s = JSON.parse(sessionStorage.getItem('ai_sid')); } catch (e) { s = null; }
    if (!s || !s.id || !s.last || now - s.last > SESSION_MS) { s = { id: uuid() }; }
    s.last = now;
    try { sessionStorage.setItem('ai_sid', JSON.stringify(s)); } catch (e) { /* ignorieren */ }
    return s.id;
  }
  function forget() {
    try { sessionStorage.removeItem('ai_sid'); sessionStorage.removeItem('ai_ab'); } catch (e) { /* ignorieren */ }
    applyVariant();
  }

  /* ---------- A/B-Test: Zuteilung 50/50 (nur nach „Annehmen“, nie für die Verwaltung) ----------
     Die Zuteilung steht nur im sessionStorage (ai_ab, z. B. {"t1":"B"}), also nur in diesem Tab und
     ohne Kennung über mehrere Besuche. Ohne Ja, bei Ablehnen und Widerruf sieht jeder A (statisches HTML). */
  function coin() {
    var b = new Uint8Array(1);
    if (window.crypto && crypto.getRandomValues) { crypto.getRandomValues(b); } else { b[0] = Math.floor(Math.random() * 256); }
    return b[0] & 1;
  }
  function variant() {
    if (!agreed() || isStaff()) { return null; }
    var ab = null;
    try { ab = JSON.parse(sessionStorage.getItem('ai_ab')); } catch (e) { ab = null; }
    if (!ab || typeof ab !== 'object') { ab = {}; }
    if (ab[TEST] !== 'A' && ab[TEST] !== 'B') {
      ab[TEST] = coin() ? 'B' : 'A';
      try { sessionStorage.setItem('ai_ab', JSON.stringify(ab)); } catch (e) { /* ignorieren */ }
    }
    return ab[TEST];
  }
  // B ist reines CSS: Klasse auf <body> blendet die Elemente mit .ab-b-only ein (kein Neuladen nötig)
  function applyVariant() {
    var v = null;
    try { v = agreed() && !isStaff() ? variant() : null; } catch (e) { v = null; }
    if (document.body) { document.body.classList.toggle('ab-' + TEST + '-b', v === 'B'); }
  }
  window.aiTrack = { variant: function (id) { return id === TEST ? variant() : null; } };

  function getClient() {
    var C = window.AI_SUPABASE;
    if (!C || !window.supabase || !window.supabase.createClient) { return null; }
    if (!client) {
      client = window.supabase.createClient(C.url, C.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'ai_track' } });
    }
    return client;
  }

  function send(d) {
    try {
      if (!d || NAMES.indexOf(d.name) < 0) { return; }
      if (!agreed() || isStaff()) { return; }
      var c = getClient(); if (!c) { return; }
      var num = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v) : null; };
      // Menge und Betrag nur, wo der Messplan sie vorsieht (nie bei purchase, view_cart, begin_checkout)
      var withProduct = ['view_item', 'add_to_cart', 'remove_from_cart', 'add_to_wishlist'].indexOf(d.name) >= 0;
      var withMoney = ['view_item', 'add_to_cart', 'remove_from_cart'].indexOf(d.name) >= 0;
      var withQty = ['add_to_cart', 'remove_from_cart'].indexOf(d.name) >= 0;
      var v = variant();   // A oder B; jedes Ereignis trägt Test und Variante (sonst lässt sich nichts trennen)
      var p = c.rpc('track_event', {
        p_test: v ? TEST : null,
        p_variant: v,
        p_session: sessionId(),
        p_name: d.name,
        p_path: location.pathname.replace(/\/(en|pt|es)\/([^\/]*)$/, '/$2').replace(/\/produkt-[a-z0-9-]+\.html$/, '/product.html'),   // Sprachordner en/ pt/ es/ zählt nicht mit (gleiche Seite wie Deutsch);   // nur der Pfad, nie Abfrage (?) oder Anker (#); jede Produktseite zählt als product.html (Positivliste der Datenbank)
        p_product: withProduct && typeof d.product_id === 'string' ? d.product_id : null,
        p_quantity: withQty ? num(d.quantity) : null,
        p_value_cents: withMoney ? num(d.value_cents) : null,
        p_has_results: d.name === 'search' && typeof d.has_results === 'boolean' ? d.has_results : null
      });
      if (p && p.then) { p.then(function () { /* Antwort egal */ }, function () { /* Fehler ignorieren */ }); }
    } catch (e) { /* die Statistik darf den Shop nie stören */ }
  }

  document.addEventListener('ai:track', function (e) { send(e.detail); });

  // Entscheidung im Banner: bei Ja die aktuelle Seite einmal nachzählen, bei Nein alles vergessen
  document.addEventListener('ai:consent-changed', function (e) {
    if (e.detail && e.detail.stat) { applyVariant(); send({ name: 'page_view' }); } else { forget(); }
  });

  // Variante anzeigen (wenn schon eingewilligt wurde), danach Seitenaufruf zählen
  applyVariant();
  send({ name: 'page_view' });
})();
