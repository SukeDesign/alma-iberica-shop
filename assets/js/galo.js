/* =========================================================================
   Chatbot Galo – Widget (nur index.html, shop.html und die Produktseiten, siehe build.py GALO_PAGES)
   Plan: implementierungsplan-chatbot.md · Funktion: supabase/functions/chat · Daten: datenmodell.md 4.16/4.17

   Regeln:
   - Der Schlüssel zu Claude (Anthropic) liegt NIE hier, sondern nur als Secret der Edge Function.
     Der Browser nutzt nur den öffentlichen Publishable Key (window.AI_SUPABASE, supabase-config.js).
   - Antworten kommen NUR per textContent in die Seite, nie als HTML (innerHTML wird hier nicht benutzt).
   - Vor der ersten Frage steht der Hinweis (Text geht an Anthropic, USA) mit dem Haken „Fragen ohne Namen 30 Tage
     speichern“. Der Haken ist aus, bis der Besucher ihn setzt. Ohne Haken schickt der Browser log = false
     und keine Chat-Nummer; die Funktion speichert dann nichts.
   - Browser-Speicher: localStorage ai_chat = {log, v} (nur die Entscheidung); sessionStorage ai_chat_log
     (Verlauf, nur dieser Tab) und ai_chat_cid (zufällige Chat-Nummer, nur bei Haken).
   - Barrierefreiheit: echte Buttons, Esc schließt, Fokus kehrt zum Knopf zurück, Verlauf als role="log";
     angesagt wird der vollständige Text sofort (das Tippen ist für Bildschirmleser versteckt).
   - Kundenstatus (Plan Abschnitt 13): Fragen wie „Was fehlt mir bis Premium?“ (nur wenn angemeldet; es gibt bewusst
     keinen Knopf) holen den EIGENEN Stand direkt aus der Datenbank (Funktion my_status_progress, Anmeldung des Kunden)
     und zeigen ihn selbst an. Das läuft am Chat vorbei: nichts geht an die Funktion chat oder an Claude, nichts kommt
     in den Verlauf (ai_chat_log) oder nach chat_messages, und das Anmelde-Token geht nie an chat (request() unten).
   - Spracheingabe (Abschnitt „Spracheingabe“ unten, Doku: docs/SPRACHEINGABE.md): Mikrofonknopf, der die Browser-Funktion
     SpeechRecognition nutzt. Der Browser macht die Erkennung (je nach Browser bei Google, Microsoft oder Apple, teils nur auf
     dem Gerät); wir bekommen NIE ein Audio, nur den erkannten Text. Vor der ersten Aufnahme in einem Tab steht ein Hinweis
     (sessionStorage ai_chat_voice = '1' nach „Verstanden, los“). Der Text geht danach über ask() wie jede getippte Frage:
     nichts an request(), an der Funktion chat oder an chat_messages ist anders. Ohne Browser-Unterstützung oder ohne https/localhost
     bleibt der Knopf unsichtbar.
   ========================================================================= */
(function () {
  'use strict';

  var root = document.getElementById('galoChat');
  if (!root) { return; }
  var $ = function (id) { return document.getElementById(id); };
  var bubble = $('galoBubble'), toggle = $('galoToggle'), closeBtn = $('galoClose'), privBtn = $('galoPrivacyBtn'),
      intro = $('galoIntro'), save = $('galoSave'), introOk = $('galoIntroOk'), clearBtn = $('galoClear'),
      logEl = $('galoLog'), form = $('galoForm'), input = $('galoQ'), svg = $('galo-svg');
  if (!bubble || !toggle || !closeBtn || !privBtn || !intro || !save || !introOk || !clearBtn || !logEl || !form || !input || !svg) { return; }
  // Spracheingabe (optional: fehlt eines davon, bleibt nur die Sprachfunktion aus, der Chat läuft normal)
  var mic = $('galoMic'), voiceState = $('galoVoiceState'), voiceBox = $('galoVoice'), voiceOkBtn = $('galoVoiceOk'), voiceCancel = $('galoVoiceCancel');

  var PREF_KEY = 'ai_chat', LOG_KEY = 'ai_chat_log', CID_KEY = 'ai_chat_cid', PREF_V = 2;   // PREF_V erhöhen, wenn sich der Hinweistext ändert
  var MAX_HISTORY = 8, MAX_STORED = 40, TIMEOUT_MS = 30000, LIVELY_MS = 5000;
  var VIEW_CLOSED = '30 138 300 300', VIEW_OPEN = '0 148 420 700';   // zu: nur der Kopf, auf: ganzer Hahn
  var LANGS = ['de', 'en', 'pt', 'es'];
  var ID_RE = /^[a-z0-9-]{1,100}$/;
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var GREETING = 'Cocoricó! Ich bin der Galo de Barcelos, der KI-Bot hier im Shop. Frag mich etwas zu Produkten, Versand oder zu mir.';
  var TEXT = {
    fehler: 'Ups, meine Leitung zur Küche ist gekappt. Versuch es gleich noch mal?',
    zu_viele: 'Puh, das waren ganz schön viele Fragen auf einmal. Gönn mir ein paar Minuten Pause, dann krähe ich weiter.',
    tageslimit: 'Ich habe heute schon so viel gekräht, dass ich heiser bin. Komm morgen wieder vorbei oder schreib uns über das Kontaktformular.',
    eingabe: 'Das konnte ich nicht lesen. Bitte stell deine Frage etwas kürzer (höchstens 500 Zeichen).'
  };

  /* ---------- Browser-Speicher (immer in try/catch: kann gesperrt sein) ---------- */
  function store(kind) { try { return kind === 'local' ? window.localStorage : window.sessionStorage; } catch (e) { return null; } }
  function sGet(kind, key) { var s = store(kind); try { return s ? s.getItem(key) : null; } catch (e) { return null; } }
  function sSet(kind, key, val) { var s = store(kind); try { if (s) { s.setItem(key, val); } } catch (e) { /* voll oder gesperrt: egal */ } }
  function sDel(kind, key) { var s = store(kind); try { if (s) { s.removeItem(key); } } catch (e) { /* egal */ } }
  function readJSON(kind, key) { var raw = sGet(kind, key); if (!raw) { return null; } try { return JSON.parse(raw); } catch (e) { return null; } }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---------- Entscheidung zum Haken ---------- */
  var pref = (function () {
    var p = readJSON('local', PREF_KEY);
    return p && p.v === PREF_V && typeof p.log === 'boolean' ? { log: p.log, v: PREF_V } : null;
  })();
  function writePref(log) {
    pref = { log: !!log, v: PREF_V };
    sSet('local', PREF_KEY, JSON.stringify(pref));
    if (!pref.log) { sDel('session', CID_KEY); }
  }

  /* ---------- Chat-Nummer (nur bei Haken): zufällig, sagt nichts über die Person ---------- */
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
    if (!pref || !pref.log) { return ''; }
    var id = sGet('session', CID_KEY);
    if (!id || !UUID_RE.test(id)) { id = newUuid(); if (id) { sSet('session', CID_KEY, id); } }
    return id;
  }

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
    var label = it.id.indexOf('wertgutschein') === 0 ? 'Betrag frei wählbar' : price.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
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
    var sr = document.createElement('span'); sr.className = 'visually-hidden'; sr.textContent = 'Galo schreibt …';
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
    ul.setAttribute('aria-label', 'Empfohlene Produkte');
    ul.setAttribute('lang', 'de');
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
    ul.setAttribute('lang', 'de');
    a.href = href;
    n.textContent = label;
    a.appendChild(n); li.appendChild(a); ul.appendChild(li);
    d.appendChild(ul);
    scrollDown();
  }
  /* Link zur Kontaktseite: die Adresse ist fest (nichts aus der Antwort); Claude liefert nur das Ja/Nein */
  function appendContact(d) { appendLink(d, 'Zum Kontaktformular', 'contact.html', 'Kontakt'); }
  /* Link zu Mein Konto: ebenfalls fest im Code (Claude liefert nur das Ja/Nein über den Marker [[konto]]) */
  function appendAccount(d) { appendLink(d, 'Zu Mein Konto', 'account.html', 'Konto'); }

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
    var d = addMsg('bot', GREETING, 'de');
    typeOut(d._vis, GREETING, function () { /* nichts */ });
  }

  /* ---------- Anfrage an die Edge Function chat ---------- */
  function request(question) {
    var C = window.AI_SUPABASE;
    if (!C || !C.url || !window.fetch) { return Promise.reject(new Error('config')); }
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) { ctrl.abort(); } }, TIMEOUT_MS);
    var body = { question: question, history: historyForApi(), log: !!(pref && pref.log), website: '' };
    var cid = convId();
    if (cid) { body.conv_id = cid; }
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
  function finish() { busy = false; form.removeAttribute('aria-busy'); if (isOpen()) { focusInput(); } }

  function showAnswer(q, j) {
    var lang = LANGS.indexOf(j.lang) >= 0 ? j.lang : '';
    var items = (Array.isArray(j.products) ? j.products : []).filter(validProduct).slice(0, 3).map(cleanItem);
    var contact = j.contact === true, account = j.account === true;
    var text = j.answer.trim();
    transcript.push({ who: 'user', text: q, lang: '', failed: false, items: [] }, { who: 'bot', text: text, lang: lang, failed: false, items: items, contact: contact, account: account });
    saveTranscript();
    var d = addMsg('bot', text, lang);
    typeOut(d._vis, text, function () { appendProducts(d, items); if (contact) { appendContact(d); } if (account) { appendAccount(d); } finish(); });
  }

  function showError(q, code) {
    var text = TEXT[code] || TEXT.fehler;
    transcript.push({ who: 'user', text: q, lang: '', failed: true, items: [] }, { who: 'err', text: text, lang: 'de', failed: false, items: [] });
    saveTranscript();
    var d = addMsg('err', text, 'de');
    d._vis.textContent = text;
    finish();
  }

  /* ---------- Kundenstatus: eigener Stand aus der Datenbank, OHNE Claude (Plan Abschnitt 13) ----------
     Nichts davon kommt in transcript (also weder in ai_chat_log noch als Verlauf an die Funktion chat). */
  var STATUS_NAME = { neu: 'Neukunde', standard: 'Standard', premium: 'Premium', vip: 'VIP' };
  var STATUS_TEXT = {
    fehler: 'Deinen Stand konnte ich gerade nicht abrufen. Melde dich bitte noch mal an oder schau direkt in „Mein Konto“.',
    keiner: 'Für dieses Zugangskonto gibt es keinen Kundenstatus. Er gilt nur für Kundenkonten.'
  };
  // „Status“ nur am Wortanfang (damit „Bestellstatus“ nicht passt) und ein persönliches Wort („mir“, „mein“, „ich“)
  var STATUS_Q_A = /kundenstatus|\b(status|premium|vip|rabatt|stufe)/i;
  var STATUS_Q_B = /\b(mir|mich|mein|meine|meinen|meinem|meiner|meines|ich)\b/i;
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
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  /* Text aus den Zahlen der Datenbank (festes Gerüst, nichts davon kommt von Claude) */
  function statusText(r) {
    var pct = num(r.discount_percent), n = num(r.orders_counted) || 0, cents = num(r.revenue_cents) || 0;
    var lines = [];
    lines.push('Dein Status: ' + STATUS_NAME[r.status_now] + '. ' + (pct ? 'Dein Rabatt: ' + pct + ' %.' : 'Du hast aktuell keinen Rabatt.'));
    lines.push('Gezählt (bezahlt, nicht storniert): ' + plural(n, 'Bestellung', 'Bestellungen') + ', Warenwert ' + eur(cents) + '.');
    var next = STATUS_NAME[r.status_next], mo = num(r.orders_missing), mc = num(r.revenue_missing_cents);
    if (!r.status_next) {
      lines.push('VIP ist die höchste Stufe, höher geht es nicht.');
    } else if (next && (mo === 0 || mc === 0)) {
      lines.push('Für ' + next + ' reicht dein Stand schon. Dein Status wird bei deiner nächsten Bestellung angepasst.');
    } else if (next && mo !== null && mc === null) {
      lines.push('Bis ' + next + (mo === 1 ? ' fehlt' : ' fehlen') + ' dir noch ' + plural(mo, 'Bestellung', 'Bestellungen') + '.');
    } else if (next && mo !== null && mc !== null) {
      lines.push('Bis ' + next + (mo === 1 ? ' fehlt' : ' fehlen') + ' dir noch ' + plural(mo, 'Bestellung', 'Bestellungen') + ' oder ' + eur(mc) + ' Warenwert (eins von beiden reicht).');
    }
    if (r.status_next) { lines.push('Ein höherer Status bringt nicht automatisch Rabatt: Die Rabattstufe legt der Shop fest.'); }
    lines.push('Diese Angaben kommen direkt aus deinem Konto und gehen nicht an Claude.');
    return lines.join('\n');
  }

  function removeTyping(t) { if (t && t.parentNode) { t.parentNode.removeChild(t); } }

  function showStatusMsg(who, text, linkLabel, linkAria) {
    var d = addMsg(who, text, 'de');
    typeOut(d._vis, text, function () { if (linkLabel) { appendLink(d, linkLabel, 'account.html', linkAria); } finish(); });
  }

  function showStatusResult(x) {
    var rows = x && x.ok && Array.isArray(x.j) ? x.j : null;
    if (!rows) { showStatusMsg('err', STATUS_TEXT.fehler, 'Zu Mein Konto', 'Konto'); return; }
    if (!rows.length) { showStatusMsg('bot', STATUS_TEXT.keiner); return; }
    var r = rows[0];
    if (!r || !STATUS_NAME[r.status_now]) { showStatusMsg('err', STATUS_TEXT.fehler, 'Zu Mein Konto', 'Konto'); return; }
    showStatusMsg('bot', statusText(r), 'Zu Mein Konto', 'Konto');
  }

  /* Ablauf: die Frage steht schon im Verlauf der Seite, das Tippen läuft; auth = Anmeldung des Kunden */
  function runStatus(typing, auth) {
    loadStatus(auth).then(function (x) { removeTyping(typing); showStatusResult(x); });
  }

  function ask() {
    var q = input.value.replace(/\s+/g, ' ').trim();
    if (!q || busy) { return; }
    busy = true; form.setAttribute('aria-busy', 'true');
    input.value = '';
    addMsg('user', q);
    var typing = addTyping();
    // Frage zum eigenen Stand und angemeldet: die Seite antwortet selbst, die Frage geht NICHT an Claude.
    // Nicht angemeldet (oder nicht erkannt): wie jede Frage an Galo, der die allgemeinen Regeln kennt.
    (looksLikeStatusQuestion(q) ? getAuth() : Promise.resolve(null)).then(function (auth) {
      if (auth) { runStatus(typing, auth); return; }
      request(q).then(function (x) { return x; }, function () { return null; }).then(function (x) {
        removeTyping(typing);
        if (x && x.ok && typeof x.j.answer === 'string' && x.j.answer.trim()) { showAnswer(q, x.j); }
        else { showError(q, x && x.j ? x.j.error : ''); }
      });
    });
  }

  /* ---------- Hinweis + Haken ---------- */
  function showIntro(settings) {
    intro.hidden = false; logEl.hidden = true; form.hidden = true;
    privBtn.setAttribute('aria-expanded', 'true');
    save.checked = !!(pref && pref.log);
    introOk.textContent = settings ? 'Übernehmen' : 'Los geht’s';
    clearBtn.hidden = !settings;
  }
  function hideIntro() {
    intro.hidden = true; logEl.hidden = false; form.hidden = false;
    privBtn.setAttribute('aria-expanded', 'false');
  }
  intro.addEventListener('submit', function (e) {
    e.preventDefault();
    writePref(save.checked);
    hideIntro(); ensureGreeting(); focusInput();
  });
  clearBtn.addEventListener('click', function () {
    transcript = []; sDel('session', LOG_KEY);
    while (logEl.firstChild) { logEl.removeChild(logEl.firstChild); }
    hideIntro(); ensureGreeting(); focusInput();
  });
  privBtn.addEventListener('click', function () {
    if (voiceBox && !voiceBox.hidden) { hideVoiceNotice(); }   // Sprach-Hinweis zuerst schließen (sonst bleiben Verlauf und Eingabe versteckt)
    if (!pref) { save.focus(); return; }                 // erste Entscheidung steht noch aus: Hinweis bleibt offen
    if (intro.hidden) { showIntro(true); save.focus(); }
    else { hideIntro(); focusInput(); }
  });

  /* ---------- Spracheingabe (Doku: docs/SPRACHEINGABE.md) ----------
     Zustände: ruhig → (Hinweis, nur beim ersten Mal in diesem Tab) → hört zu → Text im Feld → ask() → ruhig.
     Abbruch (Esc, Chat schließen, Tab verborgen) verwirft den Text, es wird nichts gesendet. */
  var VOICE_KEY = 'ai_chat_voice', VOICE_MS = 15000, VOICE_LANG = 'de-DE';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var voiceOk = !!(SR && window.isSecureContext && mic && voiceState && voiceBox && voiceOkBtn && voiceCancel);
  var rec = null, listening = false, voiceTimer = null, flashTimer = null, voiceText = '', voiceDiscard = false, voiceError = false, localOk = false;
  var VOICE_TEXT = {
    zuhoeren: 'Ich höre zu …',
    warte: 'Einen Moment, ich antworte noch.',
    nichts: 'Ich habe nichts gehört. Versuch es noch mal oder tippe deine Frage.',
    erlaubnis: 'Bitte erlaube das Mikrofon im Browser oder tippe deine Frage.',
    netz: 'Die Spracherkennung ist gerade nicht erreichbar. Bitte tippe deine Frage.',
    sprache: 'Deutsch wird hier gerade nicht erkannt. Bitte tippe deine Frage.',
    mikro: 'Ich finde kein Mikrofon. Bitte tippe deine Frage.',
    fehler: 'Das hat nicht geklappt. Versuch es noch mal oder tippe deine Frage.'
  };

  function setVoiceState(text) { voiceState.textContent = text || ''; voiceState.hidden = !text; }
  function flashVoice(text) {   // kurze Meldung, verschwindet von selbst
    setVoiceState(text);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { if (!listening) { setVoiceState(''); } }, 4000);
  }
  function setListening(on) {
    listening = on;
    mic.setAttribute('aria-pressed', on ? 'true' : 'false');
    mic.setAttribute('aria-label', on ? 'Aufnahme beenden und senden' : 'Frage einsprechen');
    root.classList.toggle('is-listening', on);
  }
  function showVoiceNotice() {
    voiceBox.hidden = false; logEl.hidden = true; form.hidden = true; setVoiceState('');
    voiceOkBtn.focus();
  }
  function hideVoiceNotice() { voiceBox.hidden = true; logEl.hidden = false; form.hidden = false; }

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
    r.lang = VOICE_LANG; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    // Nur auf dem Gerät erkennen, wenn das deutsche Sprachpaket schon installiert ist (wir laden nie eines nach)
    if (localOk) { try { r.processLocally = true; } catch (e) { /* ältere Browser */ } }
    voiceText = ''; voiceDiscard = false; voiceError = false;
    input.value = '';
    r.onresult = function (ev) {
      var t = '', i;
      for (i = 0; i < ev.results.length; i++) { t += ev.results[i][0].transcript + ' '; }
      voiceText = t.replace(/\s+/g, ' ').trim().slice(0, 500);
      input.value = voiceText;   // Zwischenstand live im Feld (kein Senden, bis die Erkennung endet)
    };
    r.onerror = function (ev) {
      var code = ev && ev.error;
      if (code === 'aborted') { return; }
      voiceError = true;
      if (code === 'not-allowed' || code === 'service-not-allowed') { setVoiceState(VOICE_TEXT.erlaubnis); }
      else if (code === 'no-speech') { setVoiceState(VOICE_TEXT.nichts); }
      else if (code === 'network') { setVoiceState(VOICE_TEXT.netz); }
      else if (code === 'language-not-supported') { localOk = false; setVoiceState(VOICE_TEXT.sprache); }
      else if (code === 'audio-capture') { setVoiceState(VOICE_TEXT.mikro); }
      else { setVoiceState(VOICE_TEXT.fehler); }
    };
    r.onend = function () {
      clearTimeout(voiceTimer);
      var text = voiceText, ok = !voiceDiscard && !voiceError && text;
      rec = null; setListening(false);
      if (!voiceError) { setVoiceState(''); }
      if (voiceDiscard) { input.value = ''; return; }
      if (!ok) { if (!voiceError) { input.value = ''; flashVoice(VOICE_TEXT.nichts); } return; }
      if (busy) { flashVoice(VOICE_TEXT.warte); return; }   // der Text bleibt im Feld, der Kunde sendet selbst
      input.value = text;
      ask();   // ab hier wie jede getippte Frage (Filter, Antwort, Verlauf)
    };
    rec = r;
    try { r.start(); } catch (e) { rec = null; flashVoice(VOICE_TEXT.fehler); return; }
    setListening(true);
    setVoiceState(VOICE_TEXT.zuhoeren);
    clearTimeout(voiceTimer);
    voiceTimer = setTimeout(function () { stopVoice(false); }, VOICE_MS);   // Sicherheitsnetz: nie länger als 15 s offen
  }

  if (voiceOk) {
    mic.hidden = false;
    try {   // nur anfragen, ob das Sprachpaket schon da ist; lädt nichts herunter
      if (typeof SR.available === 'function') {
        SR.available({ langs: [VOICE_LANG], processLocally: true }).then(function (s) { localOk = (s === 'available'); }, function () { /* egal */ });
      }
    } catch (e) { /* ältere Browser */ }
    mic.addEventListener('click', function () {
      if (listening) { stopVoice(false); return; }
      if (sGet('session', VOICE_KEY) === '1') { startVoice(); } else { showVoiceNotice(); }
    });
    voiceBox.addEventListener('submit', function (e) {
      e.preventDefault();
      sSet('session', VOICE_KEY, '1');   // nur dieser Tab, weg beim Schließen
      hideVoiceNotice(); mic.focus(); startVoice();
    });
    voiceCancel.addEventListener('click', function () { hideVoiceNotice(); mic.focus(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { stopVoice(true); } });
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
    toggle.setAttribute('aria-label', open ? 'Chat mit Galo schließen' : 'Chat mit Galo öffnen');
    svg.setAttribute('viewBox', open ? VIEW_OPEN : VIEW_CLOSED);
    lively();
  }
  function openChat() {
    setOpen(true);
    if (!pref) { showIntro(false); save.focus(); }
    else { hideIntro(); ensureGreeting(); focusInput(); }
  }
  function closeChat() {
    stopVoice(true);   // Aufnahme beenden, Text verwerfen
    if (voiceBox && !voiceBox.hidden) { hideVoiceNotice(); }
    if (voiceState) { setVoiceState(''); }
    setOpen(false); toggle.focus();
  }

  toggle.addEventListener('click', function () { if (isOpen()) { closeChat(); } else { openChat(); } });
  closeBtn.addEventListener('click', closeChat);
  root.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.key === 'Esc') && isOpen()) {
      e.preventDefault();
      if (listening) { stopVoice(true); } else { closeChat(); }   // beim Zuhören bricht Esc nur die Aufnahme ab
    }
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); ask(); });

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
