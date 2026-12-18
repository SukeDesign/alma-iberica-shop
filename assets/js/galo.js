/* =========================================================================
   Chatbot Galo – Widget (nur index.html, shop.html und die Produktseiten, siehe build.py GALO_PAGES)
   Plan: implementierungsplan-chatbot.md · Funktion: supabase/functions/chat · Daten: datenmodell.md 4.16/4.17

   Sprachversionen (Schritt 3): Das Widget gibt es auch in pt/, en/ und es/. Alle Texte stehen in i18n/<sprache>.json
   (Schlüssel galo.*, im Browser über tx(); das Widget-HTML über {{t:…}}/{{ta:…}} in src/partials/galo.html). Der Browser
   schickt die Sprache der Seite als `lang` an die Funktion chat; sie antwortet in der Sprache der Frage, sonst in der der Seite.
   Die Spracheingabe erkennt in der Sprache der Seite; der Abgleich portugiesischer Wörter (galo-aussprache.js) läuft nur auf Deutsch.

   Regeln:
   - Der Schlüssel zu Claude (Anthropic) liegt NIE hier, sondern nur als Secret der Edge Function.
     Der Browser nutzt nur den öffentlichen Publishable Key (window.AI_SUPABASE, supabase-config.js).
   - Antworten kommen NUR per textContent in die Seite, nie als HTML (innerHTML wird hier nicht benutzt).
   - Seit 15.12.2026 (Wunsch der Nutzerin) gibt es im Chat KEINEN Datenschutz-Hinweis und keinen eigenen Haken mehr.
     Gespeichert wird nur nach „Annehmen“ im Datenschutz-Banner (ai_consent.stat, Abschnitt „Einwilligung“ unten): dann
     schickt der Browser log = true, eine zufällige Chat-Nummer und consent_v. Sonst log = false und keine Nummer: Die Funktion
     speichert nichts. Widerruf im Banner löscht die gespeicherten Fragen dieses Chats (deleteStored). Die Information steht
     im Banner und auf der Datenschutzseite (privacy.html#chatbot).
   - Browser-Speicher: sessionStorage ai_chat_log (Verlauf, nur dieser Tab), ai_chat_cid (Chat-Nummer, nur nach Annehmen).
   - Barrierefreiheit: echte Buttons, Esc schließt, Fokus kehrt zum Knopf zurück, Verlauf als role="log";
     angesagt wird der vollständige Text sofort (das Tippen ist für Bildschirmleser versteckt).
   - Kundenstatus (Plan Abschnitt 13): Fragen wie „Was fehlt mir bis Premium?“ (nur wenn angemeldet; es gibt bewusst
     keinen Knopf) holen den EIGENEN Stand direkt aus der Datenbank (Funktion my_status_progress, Anmeldung des Kunden)
     und zeigen ihn selbst an. Das läuft am Chat vorbei: nichts geht an die Funktion chat oder an Claude, nichts kommt
     in den Verlauf (ai_chat_log) oder nach chat_messages, und das Anmelde-Token geht nie an chat (request() unten).
   - Audio-Version (Abschnitt „Audio-Version“ unten, Doku: docs/SPRACHEINGABE.md): Keine Umschalter. Ein Klick auf das
     Mikrofon = zuhören (SpeechRecognition), antworten und die Antwort mit einer hohen Jungenstimme vorlesen
     (speechSynthesis, BOY). Getippte Fragen bekommen nur Text. Die Web Speech API arbeitet im Browser (je nach Browser bei
     Google, Microsoft oder Apple, teils nur auf dem Gerät); wir bekommen und speichern NIE ein Audio, nie ein Blob, nie eine
     Audio-Adresse, nur Text. Die Spracheingabe geht über ask('voice') wie jede Frage (modality 'voice' geht mit).
     Ohne Browser-Unterstützung (oder ohne https/localhost) zeigt ein Klick aufs Mikrofon einen klaren Hinweis, Tippen bleibt.
   ========================================================================= */
(function () {
  'use strict';

  var root = document.getElementById('galoChat');
  if (!root) { return; }
  var $ = function (id) { return document.getElementById(id); };
  var bubble = $('galoBubble'), toggle = $('galoToggle'), closeBtn = $('galoClose'),
      logEl = $('galoLog'), form = $('galoForm'), input = $('galoQ'), svg = $('galo-svg');
  if (!bubble || !toggle || !closeBtn || !logEl || !form || !input || !svg) { return; }
  // Spracheingabe (optional: fehlt eines davon, bleibt nur die Sprachfunktion aus, der Chat läuft normal)
  var mic = $('galoMic'), voiceState = $('galoVoiceState');

  var LOG_KEY = 'ai_chat_log';
  var MAX_HISTORY = 8, MAX_STORED = 40, TIMEOUT_MS = 30000, LIVELY_MS = 5000;
  var VIEW_CLOSED = '30 138 300 300', VIEW_OPEN = '0 148 420 700';   // zu: nur der Kopf, auf: ganzer Hahn
  var LANGS = ['de', 'en', 'pt', 'es'];
  var ID_RE = /^[a-z0-9-]{1,100}$/;
  /* Sprache der Seite (Sprachversionen, Schritt 3): <body data-lang>. Alle Texte kommen über tx() aus i18n/<sprache>.json
     (Wörterbuch assets/js/i18n-<sprache>.js, wird vor diesem Skript geladen). Die Funktion chat bekommt die Sprache als `lang`
     und antwortet in der Sprache der Frage, sonst in dieser. Fehlt tx (Wörterbuch nicht geladen), steht der Schlüssel da. */
  var LANG = (document.body.getAttribute('data-lang') || 'de'); if (LANGS.indexOf(LANG) < 0) { LANG = 'de'; }
  var tx = window.AI_t || function (k) { return k; };
  var GREETING = tx('galo.greeting');
  var TEXT = {
    fehler: tx('galo.err.fehler'),
    zu_viele: tx('galo.err.zu_viele'),
    tageslimit: tx('galo.err.tageslimit'),
    eingabe: tx('galo.err.eingabe')
  };

  /* ---------- Browser-Speicher (immer in try/catch: kann gesperrt sein) ---------- */
  function store(kind) { try { return kind === 'local' ? window.localStorage : window.sessionStorage; } catch (e) { return null; } }
  function sGet(kind, key) { var s = store(kind); try { return s ? s.getItem(key) : null; } catch (e) { return null; } }
  function sSet(kind, key, val) { var s = store(kind); try { if (s) { s.setItem(key, val); } } catch (e) { /* voll oder gesperrt: egal */ } }
  function sDel(kind, key) { var s = store(kind); try { if (s) { s.removeItem(key); } } catch (e) { /* egal */ } }
  function readJSON(kind, key) { var raw = sGet(kind, key); if (!raw) { return null; } try { return JSON.parse(raw); } catch (e) { return null; } }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---------- Einwilligung (Datenschutz-Banner) und Chat-Nummer ----------
     Chat-Fragen werden NUR gespeichert, wenn der Besucher im Banner „Annehmen“ gewählt hat (ai_consent = {stat: true, v: 5},
     geschrieben von alma.js). Ohne Annehmen oder nach Ablehnen schickt der Browser log = false und keine Chat-Nummer: nichts
     wird gespeichert. Die Chat-Nummer ist zufällig, steht nur im sessionStorage dieses Tabs und sagt nichts über die Person.
     Wird die Einwilligung widerrufen („Datenschutz-Einstellungen“ → Ablehnen), löscht deleteStored() die gespeicherten
     Fragen dieses Chats. */
  var CID_KEY = 'ai_chat_cid', CONSENT_V = 5;   // CONSENT_V = Fassung des Banners (alma.js und track.js müssen dieselbe Zahl haben)
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function chatConsent() {
    var c = readJSON('local', 'ai_consent');
    return !!(c && c.v === CONSENT_V && c.stat === true);
  }
  function newUuid() {
    var c = window.crypto;
    if (c && c.randomUUID) { return c.randomUUID(); }
    if (!(c && c.getRandomValues)) { return ''; }   // lieber keine Nummer als eine schwache Zufallszahl
    var b = new Uint8Array(16); c.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function convId() {
    if (!chatConsent()) { return ''; }
    var id = sGet('session', CID_KEY);
    if (!id || !UUID_RE.test(id)) { id = newUuid(); if (id) { sSet('session', CID_KEY, id); } }
    return id;
  }
  /* Gespeicherte Fragen dieses Chats löschen: Datenbankfunktion chat_delete_conversation mit der Chat-Nummer des Tabs.
     Sie löscht nur Zeilen mit dieser Nummer und gibt nur die Anzahl zurück. Ohne Chat-Nummer ist nichts zu löschen. */
  function deleteStored() {
    var cid = sGet('session', CID_KEY), C = window.AI_SUPABASE;
    if (!cid || !UUID_RE.test(cid)) { return Promise.resolve(true); }
    if (!C || !C.url || !C.key || !window.fetch) { return Promise.resolve(false); }
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) { ctrl.abort(); } }, 15000);
    return fetch(C.url + '/rest/v1/rpc/chat_delete_conversation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', apikey: C.key },
      body: JSON.stringify({ p_conv_id: cid }),
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { clearTimeout(timer); return r.ok; }, function () { clearTimeout(timer); return false; });
  }
  document.addEventListener('ai:consent-changed', function (e) {
    if (e && e.detail && e.detail.stat) { return; }                        // angenommen: ab jetzt wird gespeichert
    deleteStored().then(function () { sDel('session', CID_KEY); });        // abgelehnt oder widerrufen: Gespeichertes dieses Chats löschen
  });

  /* ---------- Verlauf (nur dieser Tab) ---------- */
  var transcript = (function () {
    var t = readJSON('session', LOG_KEY);
    if (!Array.isArray(t)) { return []; }
    return t.filter(function (e) { return e && (e.who === 'user' || e.who === 'bot' || e.who === 'err') && typeof e.text === 'string'; })
      .slice(-MAX_STORED)
      .map(function (e) {
        return { who: e.who, text: e.text.slice(0, 1500), lang: LANGS.indexOf(e.lang) >= 0 ? e.lang : '', failed: !!e.failed,
                 items: Array.isArray(e.items) ? e.items.filter(validProduct).slice(0, 3).map(cleanItem) : [],
                 contact: e.who === 'bot' && e.contact === true,
                 account: e.who === 'bot' && e.account === true };
      });
  })();
  function saveTranscript() { transcript = transcript.slice(-MAX_STORED); sSet('session', LOG_KEY, JSON.stringify(transcript)); }
  function historyForApi() {
    var h = [];
    transcript.forEach(function (e) {
      if (e.failed || e.who === 'err') { return; }   // fehlgeschlagene Fragen und Fehlermeldungen nicht mitschicken
      h.push({ role: e.who === 'user' ? 'user' : 'assistant', content: e.text });
    });
    return h.slice(-MAX_HISTORY);
  }

  /* ---------- Produkte: Name und Preis aus dem Shop (AI_PRODUCTS), sonst aus der Antwort ---------- */
  function validProduct(p) { return !!p && typeof p.id === 'string' && ID_RE.test(p.id); }
  function cleanItem(p) { return { id: p.id, name: String(p.name || '').slice(0, 200), price_cents: Number(p.price_cents) || 0 }; }
  function productInfo(it) {
    var list = window.AI_PRODUCTS, local = null, i;
    if (Array.isArray(list)) {
      for (i = 0; i < list.length; i++) { if (list[i].id === it.id) { local = list[i]; break; } }
      if (!local) { return null; }   // gibt es auf dieser Seite (noch) nicht: keinen toten Link zeigen
    }
    var name = local ? local.name : it.name;
    var price = local && typeof local.price === 'number' ? local.price : it.price_cents / 100;
    if (!name) { return null; }
    // Der Wertgutschein hat einen frei wählbaren Betrag: keinen Festpreis nennen
    var label = it.id.indexOf('wertgutschein') === 0 ? tx('galo.voucher_free') : price.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });   // Preise bleiben in allen Sprachen „12,90 €“
    // Adresse nur aus dem eigenen Produktverzeichnis (products.js), nie aus der Antwort; sonst Rückfall auf die Lade-Seite
    return { id: it.id, name: String(name), label: label, url: local && typeof local.url === 'string' && /^produkt-[a-z0-9-]+\.html$/.test(local.url) ? local.url : 'product.html?id=' + encodeURIComponent(it.id) };
  }

  /* ---------- Nachrichten (nur textContent) ---------- */
  function scrollDown() { logEl.scrollTop = logEl.scrollHeight; }

  function addMsg(who, text, lang) {
    var d = document.createElement('div');
    d.className = 'galo-msg galo-' + who;
    if (who === 'user') {
      d.textContent = text;
    } else {
      if (lang) { d.setAttribute('lang', lang); }
      // sichtbar (getippt, für Bildschirmleser versteckt) + vollständiger Text sofort für Bildschirmleser
      var vis = document.createElement('span'); vis.setAttribute('aria-hidden', 'true');
      var sr = document.createElement('span'); sr.className = 'visually-hidden'; sr.textContent = text;
      d.appendChild(vis); d.appendChild(sr);
      d._vis = vis;
    }
    logEl.appendChild(d);
    scrollDown();
    return d;
  }

  function addTyping() {
    var d = document.createElement('div');
    d.className = 'galo-msg galo-bot galo-typing';
    for (var i = 0; i < 3; i++) { var s = document.createElement('span'); s.className = 'galo-dot'; s.setAttribute('aria-hidden', 'true'); d.appendChild(s); }
    var sr = document.createElement('span'); sr.className = 'visually-hidden'; sr.textContent = tx('galo.typing');
    d.appendChild(sr);
    logEl.appendChild(d);
    scrollDown();
    return d;
  }

  /* Auf der Produktseite ist das gezeigte Produkt schon da: keinen Link darauf (gleiche Regel wie alma.js: ?id=, sonst Bacalhau) */
  function currentPid() {
    if (document.body.getAttribute('data-page') !== 'product') { return ''; }
    var pdpEl = document.querySelector('[data-pdp]');
    var pid = pdpEl && pdpEl.hasAttribute('data-static') ? pdpEl.getAttribute('data-pid') : (new URLSearchParams(location.search).get('id') || 'bacalhau-graudo'), list = window.AI_PRODUCTS, i;
    if (Array.isArray(list)) {
      for (i = 0; i < list.length; i++) { if (list[i].id === pid) { return pid; } }
      return 'bacalhau-graudo';
    }
    return pid;
  }

  function appendProducts(d, items) {
    var infos = [], here = currentPid();
    items.forEach(function (it) { var p = productInfo(it); if (p && p.id !== here) { infos.push(p); } });
    if (!infos.length) { return; }
    var ul = document.createElement('ul');
    ul.className = 'galo-products';
    ul.setAttribute('aria-label', tx('galo.products_aria'));
    ul.setAttribute('lang', LANG);   // Namen kommen aus dem Wörterbuch der Seite (products-<sprache>.js)
    infos.forEach(function (p) {
      var li = document.createElement('li'), a = document.createElement('a'), n = document.createElement('span'), pr = document.createElement('span');
      a.href = p.url;
      n.textContent = p.name;
      pr.className = 'galo-price'; pr.textContent = p.label;
      a.appendChild(n); a.appendChild(pr); li.appendChild(a); ul.appendChild(li);
    });
    d.appendChild(ul);
    scrollDown();
  }

  /* Fester Link unter einer Nachricht: Text und Adresse stehen hier im Code (nichts aus einer Antwort) */
  function appendLink(d, label, href, ariaLabel) {
    var ul = document.createElement('ul'), li = document.createElement('li'), a = document.createElement('a'), n = document.createElement('span');
    ul.className = 'galo-products';
    ul.setAttribute('aria-label', ariaLabel);
    ul.setAttribute('lang', LANG);
    a.href = href;   // fester Seitenname, relativ: in en/, pt/, es/ liegt contact.html im selben Sprachordner
    n.textContent = label;
    a.appendChild(n); li.appendChild(a); ul.appendChild(li);
    d.appendChild(ul);
    scrollDown();
  }
  /* Link zur Kontaktseite: die Adresse ist fest (nichts aus der Antwort); Claude liefert nur das Ja/Nein */
  function appendContact(d) { appendLink(d, tx('galo.link.contact'), 'contact.html', tx('galo.link.contact_aria')); }
  /* Link zu Mein Konto: ebenfalls fest im Code (Claude liefert nur das Ja/Nein über den Marker [[konto]]) */
  function appendAccount(d) { appendLink(d, tx('galo.link.account'), 'account.html', tx('galo.link.account_aria')); }

  /* Tippmaschine + klapperender Schnabel (nur kurz, vom Besucher ausgelöst; bei reduzierter Bewegung sofort fertig) */
  function typeOut(vis, text, done) {
    if (reduced() || text.length < 3) { vis.textContent = text; scrollDown(); done(); return; }
    root.classList.add('is-talking');
    var i = 0, step = Math.max(1, Math.round(text.length / 80));
    var tick = setInterval(function () {
      i = Math.min(text.length, i + step);
      vis.textContent = text.slice(0, i);
      scrollDown();
      if (i >= text.length) { clearInterval(tick); root.classList.remove('is-talking'); done(); }
    }, 18);
  }

  function renderTranscript() {
    transcript.forEach(function (e) {
      var d = addMsg(e.who, e.text, e.lang);
      if (d._vis) { d._vis.textContent = e.text; }
      if (e.who === 'bot' && e.items.length) { appendProducts(d, e.items); }
      if (e.who === 'bot' && e.contact) { appendContact(d); }
      if (e.who === 'bot' && e.account) { appendAccount(d); }
    });
  }

  function ensureGreeting() {
    if (logEl.childNodes.length) { return; }
    var d = addMsg('bot', GREETING, LANG);
    typeOut(d._vis, GREETING, function () { /* nichts */ });
  }

  /* ---------- Anfrage an die Edge Function chat ---------- */
  function request(question, modality) {
    var C = window.AI_SUPABASE;
    if (!C || !C.url || !window.fetch) { return Promise.reject(new Error('config')); }
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) { ctrl.abort(); } }, TIMEOUT_MS);
    // log: nur nach „Annehmen“ im Banner (chatConsent), sonst false = die Funktion speichert nichts und es gibt keine Chat-Nummer.
    // modality: nur „gesprochen oder getippt“ (der Text ist schon da, nie ein Audio). consent_v: Fassung des Banners.
    var consent = chatConsent(), cid = convId();
    // lang: Sprache der Seite (de, en, pt, es). Die Funktion antwortet in der Sprache der Frage, sonst in dieser.
    var body = { question: question, history: historyForApi(), log: consent && !!cid, website: '', modality: modality === 'voice' ? 'voice' : 'text', lang: LANG };
    if (body.log) { body.conv_id = cid; body.consent_v = CONSENT_V; }
    return fetch(C.url + '/functions/v1/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: C.key },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j || {} }; }, function () { return { ok: false, j: {} }; });
    }).then(function (x) { clearTimeout(timer); return x; }, function (e) { clearTimeout(timer); throw e; });
  }

  var busy = false;
  function isOpen() { return root.classList.contains('is-open'); }
  function canFocusInput() { return !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); }   // am Handy keine Tastatur ungefragt öffnen
  function focusInput() { if (canFocusInput()) { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } } }
  function finish() { busy = false; form.removeAttribute('aria-busy'); afterAnswer(); if (isOpen()) { focusInput(); } }

  function showAnswer(q, j, mod) {
    var lang = LANGS.indexOf(j.lang) >= 0 ? j.lang : '';
    var items = (Array.isArray(j.products) ? j.products : []).filter(validProduct).slice(0, 3).map(cleanItem);
    var contact = j.contact === true, account = j.account === true;
    var text = j.answer.trim();
    transcript.push({ who: 'user', text: q, lang: '', failed: false, items: [] }, { who: 'bot', text: text, lang: lang, failed: false, items: items, contact: contact, account: account });
    saveTranscript();
    var d = addMsg('bot', text, lang);
    if (mod === 'voice') { speakAnswer(text, lang); }   // nur wenn die Frage gesprochen kam; der Browser liest vor, es entsteht keine Datei
    typeOut(d._vis, text, function () { appendProducts(d, items); if (contact) { appendContact(d); } if (account) { appendAccount(d); } finish(); });
  }

  function showError(q, code) {
    var text = TEXT[code] || TEXT.fehler;
    transcript.push({ who: 'user', text: q, lang: '', failed: true, items: [] }, { who: 'err', text: text, lang: LANG, failed: false, items: [] });
    saveTranscript();
    var d = addMsg('err', text, LANG);
    d._vis.textContent = text;
    finish();
  }

  /* ---------- Kundenstatus: eigener Stand aus der Datenbank, OHNE Claude (Plan Abschnitt 13) ----------
     Nichts davon kommt in transcript (also weder in ai_chat_log noch als Verlauf an die Funktion chat). */
  var STATUS_NAME = { neu: tx('galo.status.name.neu'), standard: tx('galo.status.name.standard'), premium: tx('galo.status.name.premium'), vip: tx('galo.status.name.vip') };
  var STATUS_TEXT = {
    fehler: tx('galo.status.fehler'),
    keiner: tx('galo.status.keiner')
  };
  // „Status“ nur am Wortanfang (damit „Bestellstatus“ nicht passt) und ein persönliches Wort („mir“, „mein“, „ich“).
  // Die Wörter aller vier Sprachen stehen in beiden Mustern (die Frage kann in jeder Sprache kommen, nicht nur in der der Seite).
  var STATUS_Q_A = /kundenstatus|\b(status|premium|vip|rabatt|stufe|discount|tier|level|desconto|descuento|estado|estatuto|n[ií]vel|nivel)/i;
  var STATUS_Q_B = /\b(mir|mich|mein|meine|meinen|meinem|meiner|meines|ich|my|mine|me|i|meu|minha|meus|minhas|eu|mim|mi|mis|yo)\b/i;
  function looksLikeStatusQuestion(q) { return STATUS_Q_A.test(q) && STATUS_Q_B.test(q); }

  /* Anmeldung des Kunden lesen: gleiche Sitzung wie „Mein Konto“ (Schlüssel ai_auth, account.js). Lesen und bei Bedarf
     erneuern, mehr nicht. Ohne Anmeldung: null. Das Token geht nur an die Datenbank, nie an die Funktion chat. */
  var authClient = null;
  function getAuth() {
    var C = window.AI_SUPABASE;
    if (!C || !C.url || !C.key || !window.supabase || !window.supabase.createClient) { return Promise.resolve(null); }
    try {
      if (!authClient) {
        authClient = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'ai_auth' } });
      }
      return authClient.auth.getSession().then(function (x) {
        var s = x && x.data && x.data.session;
        return s && typeof s.access_token === 'string' && s.access_token ? { token: s.access_token } : null;
      }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  function loadStatus(auth) {
    var C = window.AI_SUPABASE;
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) { ctrl.abort(); } }, 15000);
    return fetch(C.url + '/rest/v1/rpc/my_status_progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', apikey: C.key, Authorization: 'Bearer ' + auth.token },
      body: '{}',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: false, j: null }; });
    }).then(function (x) { clearTimeout(timer); return x; }, function () { clearTimeout(timer); return { ok: false, j: null }; });
  }

  function num(v) { return v === null || v === undefined || v === '' ? null : (isFinite(Number(v)) ? Number(v) : null); }
  function eur(cents) { return (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); }
  function orders(n) { return n === 1 ? tx('galo.status.order_one', { n: n }) : tx('galo.status.order_many', { n: n }); }   // „1 Bestellung“ / „3 Bestellungen“

  /* Text aus den Zahlen der Datenbank (festes Gerüst, nichts davon kommt von Claude; Wörter aus dem Wörterbuch der Seite) */
  function statusText(r) {
    var pct = num(r.discount_percent), n = num(r.orders_counted) || 0, cents = num(r.revenue_cents) || 0;
    var lines = [];
    lines.push(pct ? tx('galo.status.now_discount', { name: STATUS_NAME[r.status_now], pct: pct }) : tx('galo.status.now_none', { name: STATUS_NAME[r.status_now] }));
    lines.push(tx('galo.status.counted', { orders: orders(n), value: eur(cents) }));
    var next = STATUS_NAME[r.status_next], mo = num(r.orders_missing), mc = num(r.revenue_missing_cents);
    if (!r.status_next) {
      lines.push(tx('galo.status.top'));
    } else if (next && (mo === 0 || mc === 0)) {
      lines.push(tx('galo.status.enough', { next: next }));
    } else if (next && mo !== null && mc === null) {
      lines.push(mo === 1 ? tx('galo.status.miss_orders_one', { next: next, orders: orders(mo) }) : tx('galo.status.miss_orders_many', { next: next, orders: orders(mo) }));
    } else if (next && mo !== null && mc !== null) {
      lines.push(mo === 1 ? tx('galo.status.miss_both_one', { next: next, orders: orders(mo), value: eur(mc) }) : tx('galo.status.miss_both_many', { next: next, orders: orders(mo), value: eur(mc) }));
    }
    if (r.status_next) { lines.push(tx('galo.status.hint')); }
    lines.push(tx('galo.status.source'));
    return lines.join('\n');
  }

  function removeTyping(t) { if (t && t.parentNode) { t.parentNode.removeChild(t); } }

  function showStatusMsg(who, text, linkLabel, linkAria) {
    var d = addMsg(who, text, LANG);
    typeOut(d._vis, text, function () { if (linkLabel) { appendLink(d, linkLabel, 'account.html', linkAria); } finish(); });
  }

  function showStatusResult(x) {
    var rows = x && x.ok && Array.isArray(x.j) ? x.j : null, lbl = tx('galo.link.account'), aria = tx('galo.link.account_aria');
    if (!rows) { showStatusMsg('err', STATUS_TEXT.fehler, lbl, aria); return; }
    if (!rows.length) { showStatusMsg('bot', STATUS_TEXT.keiner); return; }
    var r = rows[0];
    if (!r || !STATUS_NAME[r.status_now]) { showStatusMsg('err', STATUS_TEXT.fehler, lbl, aria); return; }
    showStatusMsg('bot', statusText(r), lbl, aria);
  }

  /* Ablauf: die Frage steht schon im Verlauf der Seite, das Tippen läuft; auth = Anmeldung des Kunden */
  function runStatus(typing, auth) {
    loadStatus(auth).then(function (x) { removeTyping(typing); showStatusResult(x); });
  }

  /* mod: 'voice', wenn der Text per Spracheingabe kam (die Erkennung macht der Browser), sonst Tastatur */
  function ask(mod) {
    var q = input.value.replace(/\s+/g, ' ').trim();
    if (!q || busy) { return; }
    mod = mod === 'voice' ? 'voice' : 'text';
    busy = true; form.setAttribute('aria-busy', 'true');
    stopSpeaking();            // eine laufende Vorlesung der vorigen Antwort stoppt bei jeder neuen Frage
    if (mod === 'voice') { setVstate('verarbeitet'); }
    input.value = '';
    addMsg('user', q);
    var typing = addTyping();
    // Frage zum eigenen Stand und angemeldet: die Seite antwortet selbst, die Frage geht NICHT an Claude.
    // Nicht angemeldet (oder nicht erkannt): wie jede Frage an Galo, der die allgemeinen Regeln kennt.
    (looksLikeStatusQuestion(q) ? getAuth() : Promise.resolve(null)).then(function (auth) {
      if (auth) { runStatus(typing, auth); return; }
      request(q, mod).then(function (x) { return x; }, function () { return null; }).then(function (x) {
        removeTyping(typing);
        if (x && x.ok && typeof x.j.answer === 'string' && x.j.answer.trim()) { showAnswer(q, x.j, mod); }
        else { showError(q, x && x.j ? x.j.error : ''); }
      });
    });
  }

  /* ---------- Audio-Version: Mikrofon (Spracheingabe) + Vorlesen mit Jungenstimme (Doku: docs/SPRACHEINGABE.md) ----------
     Ein Klick auf das Mikrofon schaltet Galo in die Audio-Version: zuhören → antworten → die Antwort wird vorgelesen
     (hohe, freche Jungenstimme). Getippte Fragen bekommen nur Text. Zustände vstate:
       bereit → hoert → verarbeitet → spricht → bereit.
     Es entsteht NIE eine Audiodatei und nichts davon geht an uns: Erkennung (SpeechRecognition) und Vorlesen
     (speechSynthesis) macht der Browser (Web Speech API); die Seite sieht nur Text. Es gibt kein Blob, keine Adresse
     und keinen Speicher für Audio. Abbruch (Esc, Chat schließen, Tab verborgen) verwirft den Text; nichts wird gesendet. */
  var TTS_LANG = { de: 'de-DE', en: 'en-GB', pt: 'pt-PT', es: 'es-ES' };   // Sprache des Vorlesens (nach der Sprache der Antwort)
  var VOICE_MS = 15000, VOICE_LANG = TTS_LANG[LANG];                        // Spracherkennung: Sprache der Seite
  var BOY = { pitch: 1.9, rate: 1.3 };   // „freches Kind, ein Junge“: sehr hoch und schnell (Tonhöhe max. 2; manche Online-Stimmen ignorieren das)
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var uiOk = !!(mic && voiceState);                                     // Bedienelemente da?
  var voiceOk = !!(uiOk && SR && window.isSecureContext);               // Spracheingabe möglich?
  var synth = null; try { synth = window.speechSynthesis || null; } catch (e) { synth = null; }
  var canSpeak = !!(synth && window.SpeechSynthesisUtterance);          // Vorlesen möglich?
  var rec = null, listening = false, voiceTimer = null, flashTimer = null, voiceText = '', voiceDiscard = false, voiceError = false, voiceErrText = '', localOk = false;
  var vstate = 'bereit', speaking = false, speakToken = 0, unlocked = false;
  var VOICE_TEXT = {
    s_hoert: tx('galo.v.s_hoert'),
    s_verarbeitet: tx('galo.v.s_verarbeitet'),
    s_spricht: tx('galo.v.s_spricht'),
    warte: tx('galo.v.warte'),
    nichts: tx('galo.v.nichts'),
    erlaubnis: tx('galo.v.erlaubnis'),
    netz: tx('galo.v.netz'),
    sprache: tx('galo.v.sprache'),
    mikro: tx('galo.v.mikro'),
    fehler: tx('galo.v.fehler'),
    nicht_unterstuetzt: tx('galo.v.nicht_unterstuetzt'),
    kein_vorlesen: tx('galo.v.kein_vorlesen'),
    tts_fehler: tx('galo.v.tts_fehler')
  };
  var MIC_LABEL = { bereit: tx('galo.mic.bereit'), hoert: tx('galo.mic.hoert'), verarbeitet: tx('galo.mic.verarbeitet'), spricht: tx('galo.mic.spricht') };

  /* --- Anzeige: Statuszeile, Mikrofonknopf, Klassen --- */
  function setVoiceState(text) { if (!voiceState) { return; } voiceState.textContent = text || ''; voiceState.hidden = !text; }
  function stateText() { return vstate === 'bereit' ? '' : (VOICE_TEXT['s_' + vstate] || ''); }   // im Ruhezustand keine Zeile
  function renderVoice() {
    if (!uiOk) { return; }
    setVoiceState(stateText());
    mic.setAttribute('aria-pressed', vstate === 'hoert' ? 'true' : 'false');
    mic.setAttribute('aria-label', MIC_LABEL[vstate] || MIC_LABEL.bereit);
    mic.setAttribute('data-state', vstate);
    root.classList.toggle('is-listening', vstate === 'hoert');
    root.setAttribute('data-vstate', vstate);
  }
  function setVstate(s) { vstate = s; renderVoice(); }
  function flashVoice(text, ms) {   // kurze Meldung, danach kehrt die Statuszeile zum Zustand zurück
    setVoiceState(text);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(renderVoice, ms || 5000);
  }
  /* nach jeder Antwort oder Fehlermeldung: zurück auf „bereit“, es sei denn, Galo spricht noch */
  function afterAnswer() { if (!speaking && !listening) { setVstate('bereit'); } else { renderVoice(); } }

  /* --- Sprachausgabe (speechSynthesis) mit Jungenstimme --- */
  var MALE = /\b(stefan|conrad|florian|killian|jonas|hans|markus|martin|thomas|yannick|daniel|david|mark|george|diego|jorge|antonio|ricardo|duarte|pablo|male|männlich|masculino|hombre)\b/i;
  var FEMALE = /\b(female|weiblich|anna|katja|hedda|marlene|vicki|petra|helena|maria|laura|sabina|zira|hazel|susan|google|femenino|mujer)\b/i;
  function pickVoice(lang) {   // bevorzugt Stimmen auf dem Gerät und eher männliche Namen (mit hoher Tonhöhe klingt das nach Junge)
    var vs; try { vs = synth.getVoices() || []; } catch (e) { return null; }
    var want = lang.toLowerCase(), pre = want.slice(0, 2), best = null, score = -99, i, v, vl, s;
    for (i = 0; i < vs.length; i++) {
      v = vs[i]; vl = String(v.lang || '').toLowerCase().replace('_', '-');
      if (vl.indexOf(pre) !== 0) { continue; }
      s = (v.localService ? 4 : 0) + (MALE.test(v.name || '') ? 8 : 0) - (FEMALE.test(v.name || '') ? 8 : 0) + (vl === want ? 1 : 0);
      if (s > score) { best = v; score = s; }
    }
    return best;
  }
  function chunkText(t) {   // in Sätze teilen: Chrome bricht lange Äußerungen nach ca. 15 s ab
    var s = String(t).replace(/\s+/g, ' ').trim(), m = s.match(/[^.!?…]+[.!?…]*\s*/g) || [s], out = [], cur = '';
    m.forEach(function (p) { if (cur && (cur + p).length > 180) { out.push(cur.trim()); cur = p; } else { cur += p; } });
    if (cur.trim()) { out.push(cur.trim()); }
    return out;
  }
  function unlockSpeech() {   // iOS/Safari: das erste Sprechen muss aus einem Klick kommen; eine stumme Äußerung schaltet frei
    if (!canSpeak || unlocked) { return; }
    unlocked = true;
    try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch (e) { /* egal */ }
  }
  function stopSpeaking() {
    var was = speaking;
    speakToken++; speaking = false;
    if (synth && (was || synth.speaking || synth.pending)) { try { synth.cancel(); } catch (e) { /* egal */ } }
    if (was) { setVstate(busy ? 'verarbeitet' : 'bereit'); }
  }
  /* Eine einzige Stimme für die ganze Antwort (Wunsch der Nutzerin, 15.12.2026): Die Stücke bleiben alle in der Sprache der
     Antwort, portugiesische/spanische Namen werden nicht mehr mit einer anderen (meist weiblichen) Stimme gelesen. */
  function speechParts(text, tl) {
    return chunkText(text).map(function (c) { return { t: c, l: tl }; });
  }
  function speakAnswer(text, lang) {   // wird nur für Antworten auf gesprochene Fragen aufgerufen
    if (!text) { return; }
    if (!canSpeak) { flashVoice(VOICE_TEXT.kein_vorlesen, 7000); return; }
    var tl = TTS_LANG[lang] || TTS_LANG[LANG], parts = speechParts(text, tl), i = 0, started = false, token = ++speakToken;
    try { synth.cancel(); } catch (e) { /* egal */ }
    speaking = true; setVstate('spricht');
    function done(failed) {
      if (token !== speakToken) { return; }
      speaking = false;
      setVstate('bereit');
      if (failed) { flashVoice(VOICE_TEXT.tts_fehler, 7000); }
    }
    function next() {
      if (token !== speakToken) { return; }
      if (i >= parts.length) { done(false); return; }
      try {
        var part = parts[i++], u = new SpeechSynthesisUtterance(part.t), v = pickVoice(part.l);
        u.lang = part.l; if (v) { u.voice = v; }
        u.pitch = BOY.pitch; u.rate = BOY.rate;   // freches Kind, Junge
        u.onstart = function () { started = true; };
        u.onend = next;
        u.onerror = function (ev) { var c = ev && ev.error; if (c === 'interrupted' || c === 'canceled') { return; } done(true); };
        synth.speak(u);
      } catch (e) { done(true); }
    }
    setTimeout(function () { if (token === speakToken && !started) { stopSpeaking(); flashVoice(VOICE_TEXT.tts_fehler, 7000); } }, 6000);   // Sicherheitsnetz: nie ewig „spricht“
    next();
  }

  /* --- Spracheingabe (SpeechRecognition) --- */
  /* Beenden: discard = true verwirft den Text (Esc, Schließen, Tab verborgen), false = senden, was erkannt wurde */
  function stopVoice(discard) {
    if (!rec) { return; }
    voiceDiscard = !!discard;
    try { if (discard) { rec.abort(); } else { rec.stop(); } } catch (e) { /* schon beendet */ }
  }

  function startVoice() {
    if (!voiceOk || listening) { return; }
    if (busy) { flashVoice(VOICE_TEXT.warte); return; }
    var r;
    try { r = new SR(); } catch (e) { flashVoice(VOICE_TEXT.fehler); return; }
    r.lang = VOICE_LANG; r.interimResults = true; r.continuous = false;
    // Portugiesische Wörter (Chouriço, Pastéis de Nata) hört die deutsche Erkennung falsch: mehrere Alternativen holen
    // und mit dem Shop-Wortschatz abgleichen (galo-aussprache.js, nur Text, kein Audio)
    // Der Abgleich arbeitet mit deutschen Lautregeln: nur auf den deutschen Seiten (die anderen Sprachen erkennen
    // „Chouriço“ & Co. mit ihrer eigenen Erkennung meist richtig).
    var AU = LANG === 'de' ? window.GaloAussprache : null, terms = null;
    if (AU) { try { terms = AU.buildTerms(window.AI_PRODUCTS || []); } catch (e) { terms = null; } }
    r.maxAlternatives = terms ? 4 : 1;
    // Nur auf dem Gerät erkennen, wenn das deutsche Sprachpaket schon installiert ist (wir laden nie eines nach)
    if (localOk) { try { r.processLocally = true; } catch (e) { /* ältere Browser */ } }
    voiceText = ''; voiceDiscard = false; voiceError = false; voiceErrText = '';
    input.value = '';
    function pickAlt(res) {   // beste Alternative: die mit den meisten Treffern im Shop-Wortschatz, sonst die erste des Browsers
      var alts = [], k;
      for (k = 0; k < res.length; k++) { alts.push(res[k].transcript || ''); }
      if (terms) { try { return AU.best(alts, terms); } catch (e) { /* Korrektur kaputt: Originaltext nehmen */ } }
      return alts[0] || '';
    }
    r.onresult = function (ev) {
      var t = '', i;
      for (i = 0; i < ev.results.length; i++) { t += pickAlt(ev.results[i]) + ' '; }
      voiceText = t.replace(/\s+/g, ' ').trim().slice(0, 500);
      input.value = voiceText;   // erkannter Text live im Feld (kein Senden, bis die Erkennung endet)
    };
    r.onerror = function (ev) {
      var code = ev && ev.error;
      if (code === 'aborted') { return; }
      voiceError = true;
      if (code === 'not-allowed' || code === 'service-not-allowed') { voiceErrText = VOICE_TEXT.erlaubnis; }
      else if (code === 'no-speech') { voiceErrText = VOICE_TEXT.nichts; }
      else if (code === 'network') { voiceErrText = VOICE_TEXT.netz; }
      else if (code === 'language-not-supported') { localOk = false; voiceErrText = VOICE_TEXT.sprache; }
      else if (code === 'audio-capture') { voiceErrText = VOICE_TEXT.mikro; }
      else { voiceErrText = VOICE_TEXT.fehler; }
    };
    r.onend = function () {
      clearTimeout(voiceTimer);
      var text = voiceText, err = voiceErrText;
      rec = null; listening = false;
      if (voiceDiscard) { input.value = ''; afterAnswer(); return; }
      if (voiceError || !text) {
        input.value = ''; setVstate('bereit');
        flashVoice(err || VOICE_TEXT.nichts, 6000);
        return;
      }
      if (busy) { setVstate('bereit'); flashVoice(VOICE_TEXT.warte); return; }   // der Text bleibt im Feld, der Kunde sendet selbst
      input.value = text;
      ask('voice');   // ab hier wie jede getippte Frage (Filter, Antwort, Verlauf); modality = 'voice', die Antwort wird vorgelesen
    };
    rec = r;
    try { r.start(); } catch (e) { rec = null; flashVoice(VOICE_TEXT.fehler); return; }
    listening = true;
    setVstate('hoert');
    clearTimeout(voiceTimer);
    voiceTimer = setTimeout(function () { stopVoice(false); }, VOICE_MS);   // Sicherheitsnetz: nie länger als 15 s offen
  }

  if (uiOk) {
    mic.hidden = false;   // immer sichtbar; ohne Browser-Unterstützung zeigt ein Klick einen klaren Hinweis (Tippen bleibt)
    try {   // nur anfragen, ob das Sprachpaket schon da ist; lädt nichts herunter
      if (voiceOk && typeof SR.available === 'function') {
        SR.available({ langs: [VOICE_LANG], processLocally: true }).then(function (s) { localOk = (s === 'available'); }, function () { /* egal */ });
      }
    } catch (e) { /* ältere Browser */ }
    mic.addEventListener('click', function () {
      if (!voiceOk) { flashVoice(VOICE_TEXT.nicht_unterstuetzt, 9000); return; }
      if (listening) { stopVoice(false); return; }          // beenden und senden
      if (speaking) { stopSpeaking(); return; }             // Vorlesen stoppen
      if (busy) { flashVoice(VOICE_TEXT.warte); return; }
      unlockSpeech(); startVoice();                         // der Klick auf das Mikrofon ist die Handlung
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { stopVoice(true); stopSpeaking(); } });
    renderVoice();
  }

  /* ---------- Öffnen und Schließen ---------- */
  var livelyTimer = null;
  function lively() {   // Hahn bewegt sich nur kurz (WCAG 2.2.2), bei reduzierter Bewegung gar nicht
    if (reduced()) { return; }
    root.classList.add('is-lively');
    clearTimeout(livelyTimer);
    livelyTimer = setTimeout(function () { root.classList.remove('is-lively'); }, LIVELY_MS);
  }
  function setOpen(open) {
    root.classList.toggle('is-open', open);
    bubble.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? tx('galo.toggle_close') : tx('galo.toggle_open'));
    svg.setAttribute('viewBox', open ? VIEW_OPEN : VIEW_CLOSED);
    lively();
  }
  function openChat() {
    setOpen(true);
    ensureGreeting(); focusInput();
    renderVoice();
  }
  function closeChat() {
    stopVoice(true);   // Aufnahme beenden, Text verwerfen
    stopSpeaking();    // Vorlesen beenden
    setOpen(false); toggle.focus();
  }

  toggle.addEventListener('click', function () { if (isOpen()) { closeChat(); } else { openChat(); } });
  closeBtn.addEventListener('click', closeChat);
  root.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.key === 'Esc') && isOpen()) {
      e.preventDefault();
      if (listening) { stopVoice(true); }                        // beim Zuhören bricht Esc nur die Aufnahme ab
      else if (speaking) { stopSpeaking(); }                     // beim Vorlesen stoppt Esc nur das Vorlesen
      else { closeChat(); }
    }
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); ask('text'); });   // getippt: Antwort nur als Text

  /* ---------- Bemalung des Hahns (aus dem Prototyp galo-chatbot.html) ---------- */
  function decorate() {
    var NS = 'http://www.w3.org/2000/svg';
    function el(tag, attrs) { var n = document.createElementNS(NS, tag); for (var k in attrs) { n.setAttribute(k, attrs[k]); } return n; }
    function dot(parent, x, y, r, fill, op) { parent.appendChild(el('circle', { cx: x, cy: y, r: r, fill: fill, opacity: op === undefined ? 1 : op })); }
    function ring(parent, cx, cy, rx, ry, rot, count, r, colors, phase) {
      var rad = rot * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      for (var i = 0; i < count; i++) {
        var a = (i / count) * Math.PI * 2 + (phase || 0), px = rx * Math.cos(a), py = ry * Math.sin(a);
        dot(parent, cx + px * cos - py * sin, cy + px * sin + py * cos, r, Array.isArray(colors) ? colors[i % colors.length] : colors);
      }
    }
    function alongPath(parent, d, count, r, colors, offset) {
      var p = el('path', { d: d }); svg.appendChild(p);
      var len = p.getTotalLength();
      for (var i = 0; i < count; i++) {
        var pt = p.getPointAtLength(Math.min(((i + (offset || 0)) / count) * len, len - 0.01));
        dot(parent, pt.x, pt.y, r, Array.isArray(colors) ? colors[i % colors.length] : colors);
      }
      svg.removeChild(p);
    }
    var HEART_D = 'M -0.9 -0.25 A 0.5 0.5 0 0 1 0 -0.25 A 0.5 0.5 0 0 1 0.9 -0.25 Q 0.9 0.35 0 1 Q -0.9 0.35 -0.9 -0.25 Z';
    function heart(parent, cx, cy, s, rot, fill, stroke, sw) {
      parent.appendChild(el('path', { d: HEART_D, transform: 'translate(' + cx + ',' + cy + ') rotate(' + (rot || 0) + ') scale(' + s + ')',
        fill: fill, stroke: stroke || 'none', 'stroke-width': stroke ? (sw || 4) / s : 0, 'stroke-linejoin': 'round' }));
    }
    function sprig(parent, x, y, rot, color, len) {
      var g = el('g', { transform: 'translate(' + x + ',' + y + ') rotate(' + (rot || 0) + ')' });
      var c = color || '#4e9a3c';
      g.appendChild(el('path', { d: 'M0 0 C 2 ' + (-len * 0.55) + ' 1 ' + (-len * 0.85) + ' -2 ' + (-len), stroke: c, 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }));
      g.appendChild(el('path', { d: 'M0 ' + (-len * 0.4) + ' C -7 ' + (-len * 0.5) + ' -10 ' + (-len * 0.68) + ' -10 ' + (-len * 0.8), stroke: c, 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round' }));
      g.appendChild(el('path', { d: 'M0 ' + (-len * 0.62) + ' C 7 ' + (-len * 0.72) + ' 10 ' + (-len * 0.86) + ' 9 ' + (-len * 0.98), stroke: c, 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round' }));
      parent.appendChild(g);
    }

    var tail = $('galo-tail-deco'), T = { x: 326, y: 252, rot: -38 };
    ring(tail, T.x, T.y, 58, 88, T.rot, 32, 3.0, '#fffdf7', 0);
    ring(tail, T.x, T.y, 47, 72, T.rot, 26, 2.9, '#cf2b28', 0.06);
    ring(tail, T.x, T.y, 37, 57, T.rot, 22, 2.5, '#f5c518', 0.14);
    ring(tail, T.x, T.y, 29, 45, T.rot, 18, 2.2, '#fffdf7', 0.2);
    heart(tail, T.x + 2, T.y + 4, 30, -12, '#cf2b28', '#fffdf7', 5);
    sprig(tail, T.x - 28, T.y + 22, -25, '#4e9a3c', 24);
    sprig(tail, T.x + 24, T.y - 20, 155, '#4e9a3c', 22);

    var bd = $('galo-body-deco');
    var wingD = 'M120 296 C104 348 112 400 140 434 C170 470 216 486 262 476 C300 468 322 442 326 412 C330 380 314 352 286 336 C250 316 210 300 172 290 C150 286 132 288 120 296 Z';
    alongPath(bd, wingD, 32, 2.9, '#fffdf7', 0);
    alongPath(bd, 'M140 318 C128 358 134 396 156 422 C182 452 220 464 258 456 C288 450 306 430 310 406', 24, 2.5, '#f5c518', 0.4);
    ring(bd, 238, 398, 50, 44, 8, 20, 2.4, '#cf2b28', 0.2);
    heart(bd, 238, 398, 34, 6, '#cf2b28', '#fffdf7', 5);
    heart(bd, 168, 332, 17, 4, '#cf2b28', '#fffdf7', 3.5);
    ring(bd, 168, 332, 28, 25, 4, 13, 2.0, '#fffdf7', 0);
    alongPath(bd, 'M104 236 C112 292 124 340 146 382 C166 420 196 444 236 452', 18, 2.7, '#fffdf7', 0.35);
    alongPath(bd, 'M130 246 C142 296 158 340 184 376', 12, 2.1, '#f5c518', 0.2);
    sprig(bd, 296, 430, -32, '#4e9a3c', 28);
    sprig(bd, 196, 452, 18, '#4e9a3c', 24);
    sprig(bd, 126, 380, -6, '#4e9a3c', 20);
  }
  try { decorate(); } catch (e) { /* ohne Bemalung ist Galo nur schlichter, der Chat funktioniert trotzdem */ }

  /* ---------- Start ---------- */
  renderTranscript();
  setOpen(false);
})();
