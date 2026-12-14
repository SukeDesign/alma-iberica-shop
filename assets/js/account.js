/* =========================================================================
   ALMA IBÉRICA – account.js: Registrieren, Anmelden, Mein Konto, Verwaltung
   =========================================================================
   Läuft nur auf account.html, NACH supabase.js, supabase-config.js und alma.js.
   Das Passwort geht direkt an Supabase Auth (wird dort als Hash gespeichert),
   nie in eine eigene Tabelle. Der Publishable Key ist öffentlich; geschützt
   wird über grant + RLS in supabase/schema.sql.

   Rollen: kunde, mitarbeiter, admin. Mitarbeiter haben einzelne Rechte
   (produkte inkl. Bilder, bestand, bestellungen), der Admin hat alle und
   verwaltet zusätzlich Kunden, Mitarbeiter, Kategorien, Regionen, Rabatte
   und liest das Änderungsprotokoll.

   WICHTIG: Die Reiter der Verwaltung werden nur ein- oder ausgeblendet. Der
   eigentliche Schutz ist die Datenbank: Ohne Recht gibt es auch bei direktem
   Aufruf keine fremden Daten (RLS) und kein Ergebnis der Funktionen (42501).

   Alle Texte aus der Datenbank werden nur per textContent eingesetzt (kein
   innerHTML), damit fremde Eingaben keinen Code einschleusen können.
   Spalten immer namentlich abfragen (kein select('*')).
   ========================================================================= */
(function () {
  'use strict';
  if (document.body.getAttribute('data-page') !== 'account') { return; }
  var CFG = window.AI_SUPABASE;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  var statusBox = $('#acc-status');

  // In der Verwaltung (lange Tabellen) ist die Meldung ganz oben oft nicht zu sehen. Darum:
  // Fehler und Hinweise als Dialog mitten im sichtbaren Bereich, Erfolg als Hinweis unten rechts.
  function adminVisible() { var a = document.getElementById('acc-admin'); return !!a && !a.hidden; }
  function alertBox(text, title) {
    var el = document.getElementById('msg-modal');
    if (!el || !window.bootstrap || !window.bootstrap.Modal) { return false; }
    document.getElementById('msg-modal-title').textContent = title || 'Das hat nicht geklappt';
    document.getElementById('msg-modal-text').textContent = text;
    var back = document.activeElement;   // nach dem Schließen dorthin zurück, wo man war
    el.addEventListener('hidden.bs.modal', function once() {
      el.removeEventListener('hidden.bs.modal', once);
      if (back && document.body.contains(back) && back.focus) { back.focus(); }
    });
    window.bootstrap.Modal.getOrCreateInstance(el).show();
    return true;
  }

  // Sicherheitsabfrage als Dialog (statt window.confirm): Der Fokus liegt zuerst auf "Abbrechen"; onOk läuft erst nach "ok"
  function confirmBox(title, text, okText, onOk) {
    var el = document.getElementById('confirm-modal');
    if (!el || !window.bootstrap || !window.bootstrap.Modal) { if (window.confirm(text)) { onOk(); } return; }
    var okBtn = document.getElementById('confirm-modal-ok'), cancel = document.getElementById('confirm-modal-cancel');
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-text').textContent = text;
    document.getElementById('confirm-modal-ok-text').textContent = okText;
    var back = document.activeElement, modal = window.bootstrap.Modal.getOrCreateInstance(el);
    function ok() { modal.hide(); onOk(); }
    okBtn.addEventListener('click', ok);
    el.addEventListener('shown.bs.modal', function () { cancel.focus(); }, { once: true });
    el.addEventListener('hidden.bs.modal', function () {
      okBtn.removeEventListener('click', ok);
      if (back && document.body.contains(back) && back.focus) { back.focus(); }
    }, { once: true });
    modal.show();
  }

  function say(text, kind) {
    statusBox.textContent = '';
    if (!text) { return; }
    if (adminVisible()) {
      if ((kind === 'danger' || kind === 'warning') && alertBox(text, kind === 'warning' ? 'Hinweis' : '')) { return; }
      if (kind === 'success') { document.dispatchEvent(new CustomEvent('ai:toast', { detail: { msg: text } })); return; }
    }
    var d = document.createElement('div');
    d.className = 'alert alert-' + (kind || 'info') + ' mb-0';
    d.textContent = text;
    statusBox.appendChild(d);
  }

  if (!CFG || !window.supabase || !window.supabase.createClient) {
    say('Anmelden ist gerade nicht möglich (Verbindung zur Datenbank fehlt). Bitte lade die Seite neu.', 'warning');
    return;
  }
  var client = window.supabase.createClient(CFG.url, CFG.key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ai_auth' }
  });

  /* ---------- kleine Hilfen ---------- */
  function h(tag, props, kids) {
    var e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (k === 'text') { e.textContent = v; } else if (k === 'class') { e.className = v; }
      else if (v === true) { e.setAttribute(k, ''); } else if (v !== false && v != null) { e.setAttribute(k, v); }
    });
    (kids || []).forEach(function (c) { if (c != null) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); } });
    return e;
  }
  function eur(cents) { return (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); }
  function onr(id) { return String(id).padStart(5, '0'); } // Bestellnummer mit führenden Nullen (sortiert auch als Text richtig)
  function date(s) { return new Date(s).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); }
  function day(s) { return new Date(s).toLocaleDateString('de-DE'); }
  function clear(n) { n.textContent = ''; }
  function select(label, options, value) {
    var s = h('select', { class: 'form-select', 'aria-label': label });
    options.forEach(function (o) {
      var op = h('option', { value: o[0], text: o[1] });
      if (String(o[0]) === String(value)) { op.selected = true; }
      s.appendChild(op);
    });
    return s;
  }
  function table(caption, heads, rows, cls) {
    var t = h('table', { class: 'table table-stack align-middle' + (cls ? ' ' + cls : '') });
    t.appendChild(h('caption', { class: 'visually-hidden', text: caption }));
    var tr = h('tr'); heads.forEach(function (x) { tr.appendChild(h('th', { scope: 'col', text: x })); });
    t.appendChild(h('thead', {}, [tr]));
    var tb = h('tbody');
    rows.forEach(function (cells) {
      var r = h('tr');
      cells.forEach(function (c, i) { r.appendChild(h('td', { 'data-label': heads[i] }, [c])); });
      tb.appendChild(r);
    });
    t.appendChild(tb);
    return h('div', { class: 'table-responsive' }, [t]);
  }
  function busy(btn, on) { btn.disabled = on; }
  function btn(text, cls) { return h('button', { class: 'btn ' + (cls || 'btn-outline-dark'), type: 'button', text: text }); }
  // "nicht zutreffend" sichtbar als Strich, für Screenreader als Text
  function na() { return h('span', {}, [h('span', { 'aria-hidden': 'true', text: '–' }), h('span', { class: 'visually-hidden', text: 'nicht zutreffend' })]); }
  function checkbox(label, checked, id) {
    var c = h('input', { class: 'form-check-input', type: 'checkbox', id: id || null, 'aria-label': id ? null : label });
    c.checked = !!checked;
    return c;
  }
  function personName(p) { return p ? ((p.first_name + ' ' + p.last_name).trim() || '(ohne Name)') : '(gelöschtes Konto)'; }

  // Verständliche deutsche Fehlermeldungen statt der englischen Rohtexte
  function nice(err) {
    var m = (err && (err.message || '')) + '', c = err && err.code;
    if (/invalid login credentials/i.test(m)) { return 'E-Mail oder Passwort stimmt nicht.'; }
    if (/email not confirmed/i.test(m)) { return 'Bitte bestätige zuerst deine E-Mail-Adresse (Link in der Bestätigungs-Mail).'; }
    if (/already registered/i.test(m)) { return 'Mit dieser E-Mail gibt es schon ein Konto. Bitte melde dich an.'; }
    if (/rate limit|too many/i.test(m) || err && err.status === 429) { return 'Zu viele Versuche. Bitte warte einen Moment und versuche es dann erneut.'; }
    if (/password/i.test(m) && /(short|least|weak|characters)/i.test(m)) { return 'Das Passwort ist zu schwach oder zu kurz (mindestens 8 Zeichen).'; }
    if (/valid email|invalid.*email|email.*invalid/i.test(m)) { return 'Diese E-Mail-Adresse wird nicht akzeptiert.'; }
    if (/bereits_storniert/.test(m)) { return 'Diese Bestellung ist schon storniert und kann nicht wieder geöffnet werden.'; }
    if (/nicht_stornierbar/.test(m)) { return 'Nur eingegangene Bestellungen können storniert werden.'; }
    if (/storno_nur_ueber_funktion/.test(m)) { return 'Stornieren geht nur mit der Storno-Funktion (Bestand wird zurückgebucht).'; }
    if (/eigene_rolle/.test(m)) { return 'Die eigene Rolle kann man nicht ändern (Schutz davor, sich selbst auszusperren).'; }
    if (/admin_nur_sql/.test(m)) { return 'Admins können nur im SQL Editor geändert werden.'; }
    if (/bestand_negativ/.test(m)) { return 'So viel ist nicht auf Lager: Der Bestand darf nicht unter 0 fallen.'; }
    if (/^menge$/.test(m)) { return 'Bitte eine ganze Zahl ungleich 0 eingeben (höchstens 100000).'; }
    if (/offene_bestellung/.test(m)) { return 'Dein Konto kann gerade nicht gelöscht werden: Du hast noch eine offene Bestellung (noch nicht versendet). Bitte warte, bis sie versendet ist, oder schreibe uns über das Kontaktformular.'; }
    if (/nur_kundenkonto/.test(m)) { return 'Verwaltungskonten löscht der Admin, nicht du selbst.'; }
    if (/nicht_gefunden|Kein Kundenkonto/.test(m)) { return 'Der Datensatz wurde nicht gefunden. Bitte lade die Seite neu.'; }
    if (/wissen_zu_lang/.test(m)) { return 'Galos Wissen ist zu lang: Alle aktiven Bausteine zusammen dürfen höchstens 30.000 Zeichen haben. Bitte kürze oder deaktiviere einen Baustein.'; }
    if (/wissen_geheimnis/.test(m)) { return 'Dieser Text sieht aus wie ein Schlüssel oder ein Passwort. So etwas gehört nie in Galos Wissen und wird nicht gespeichert.'; }
    if (/bild_in_benutzung/.test(m)) { return 'Das Bild wird noch von einem Produkt benutzt. Wähle zuerst bei dem Produkt ein anderes Bild.'; }
    if (/row-level security|unauthorized|not authorized/i.test(m)) { return 'Dafür fehlt die Berechtigung.'; }
    if (c === '23505') { return 'Diesen Eintrag gibt es schon (Kurzname, Name oder Prozentsatz muss eindeutig sein).'; }
    if (c === '23503') { return 'Das geht nicht: Der Eintrag wird noch verwendet oder verweist auf etwas, das es nicht gibt.'; }
    if (c === '23514' || c === '22P02') { return 'Eine Eingabe ist ungültig. Bitte prüfe die Felder.'; }
    if (c === '42501') { return 'Dafür fehlt die Berechtigung.'; }
    if (/network|fetch/i.test(m)) { return 'Keine Verbindung zur Datenbank. Bitte später erneut versuchen.'; }
    return 'Das hat nicht geklappt. Bitte versuche es erneut.';
  }
  // Ergebnis von update/insert(...).select(): ok nur, wenn wirklich eine Zeile betroffen war
  function done(x, okText, after) {
    var ok = !x.error && x.data && (x.data.length === undefined || x.data.length);
    say(ok ? okText : nice(x.error || { code: '42501' }), ok ? 'success' : 'danger');
    if (ok && after) { after(); }
    return ok;
  }

  /* ---------- Besucher: Anmelden und Registrieren ---------- */
  $('#form-login').addEventListener('submit', function (e) {
    e.preventDefault();
    var b = $('button[type=submit]', e.target); busy(b, true); say('Anmeldung läuft …');
    client.auth.signInWithPassword({ email: $('#l-mail').value.trim(), password: $('#l-pw').value }).then(function (r) {
      busy(b, false);
      if (r.error) { say(nice(r.error), 'danger'); return; }
      $('#l-pw').value = ''; say('');
    });
  });

  $('#form-register').addEventListener('submit', function (e) {
    e.preventDefault();
    var b = $('button[type=submit]', e.target); busy(b, true); say('Konto wird erstellt …');
    client.auth.signUp({
      email: $('#r-mail').value.trim(), password: $('#r-pw').value,
      options: { data: { first_name: $('#r-first').value.trim(), last_name: $('#r-last').value.trim() } }
    }).then(function (r) {
      busy(b, false);
      if (r.error) { say(nice(r.error), 'danger'); return; }
      $('#r-pw').value = '';
      if (!r.data.session) {
        say('Fast geschafft: Wir haben eine Bestätigungs-Mail geschickt. Bitte klicke auf den Link darin und melde dich dann an.', 'success');
      } else { say(''); }   // direkt angemeldet: Ansicht wechselt von selbst
    });
  });

  $('#btn-logout').addEventListener('click', function () {
    client.auth.signOut().then(function () { say('Du bist abgemeldet.', 'success'); });
  });

  /* ---------- Passwort ändern (Mein Konto) ---------- */
  // Zur Sicherheit wird das aktuelle Passwort erneut geprüft, erst dann setzt Supabase Auth das neue.
  $('#form-password').addEventListener('submit', function (e) {
    e.preventDefault();
    var oldPw = $('#pw-old').value, newPw = $('#pw-new').value, again = $('#pw-new2').value;
    var mail = $('#user-mail').textContent;
    if (newPw.length < 8) { say('Das neue Passwort muss mindestens 8 Zeichen haben.', 'danger'); return; }
    if (newPw !== again) { say('Die beiden neuen Passwörter sind nicht gleich.', 'danger'); return; }
    if (newPw === oldPw) { say('Das neue Passwort muss sich vom aktuellen unterscheiden.', 'danger'); return; }
    var b = $('button[type=submit]', e.target); busy(b, true); say('Passwort wird geändert …');
    client.auth.signInWithPassword({ email: mail, password: oldPw }).then(function (r) {
      if (r.error) { busy(b, false); say(/invalid login/i.test(r.error.message || '') ? 'Das aktuelle Passwort stimmt nicht.' : nice(r.error), 'danger'); return; }
      return client.auth.updateUser({ password: newPw }).then(function (u) {
        busy(b, false);
        if (u.error) {
          say(/different from the old/i.test(u.error.message || '') ? 'Das neue Passwort muss sich vom aktuellen unterscheiden.' : nice(u.error), 'danger');
          return;
        }
        e.target.reset();
        say('Dein Passwort wurde geändert. Bitte verwende ab jetzt das neue Passwort.', 'success');
      });
    });
  });

  /* ---------- Ansicht wechseln ---------- */
  var guest = $('#acc-guest'), user = $('#acc-user'), admin = $('#acc-admin');
  var current = null;   // Nutzer-ID der geladenen Ansicht
  var me = { role: null, perms: [] };   // Rolle und Rechte der angemeldeten Person (nur für die Anzeige)

  function can(need) { return me.role === 'admin' || (need !== 'admin' && me.perms.indexOf(need) >= 0); }

  // Merker für die Statistik (track.js): Verwaltung wird nicht gezählt
  function markStaff(on) { try { if (on) { localStorage.setItem('ai_staff', '1'); } else { localStorage.removeItem('ai_staff'); } } catch (e) { /* ignorieren */ } }

  function showGuest() {
    markStaff(false);
    current = null; me = { role: null, perms: [] };
    guest.hidden = false; user.hidden = true; admin.hidden = true;
    $('#wishlist').hidden = false;
    $$('#acc-admin .tab-pane').forEach(clear);
  }

  function showUser(session) {
    if (current === session.user.id) { return; }
    current = session.user.id;
    guest.hidden = true; user.hidden = false; admin.hidden = true;
    $('#user-mail').textContent = session.user.email || ''; $('#pw-user').value = session.user.email || '';
    client.from('profiles')
      .select('id,first_name,last_name,street,postal_code,city,role,customer_status,discount_id,created_at')
      .eq('id', session.user.id).maybeSingle().then(function (r) {
        if (r.error || !r.data) { say('Dein Profil konnte nicht geladen werden.', 'danger'); return; }
        var p = r.data, staff = p.role === 'admin' || p.role === 'mitarbeiter';
        markStaff(staff);
        // Verwaltungskonten bestellen nicht selbst: "Meine Bestellungen" ausblenden; Meine Lieblinge bleibt für alle sichtbar
        $('#ord-title').closest('section').hidden = staff;
        $('#btn-delete-account').hidden = staff;   // Verwaltungskonten löscht der Admin (siehe delete_my_account)
        $('#wishlist').hidden = false;
        if (!staff) { renderProfile(p, []); loadOrders(); return; }
        // eigene Rechte lesen (der Admin hat ohnehin alle)
        var q = p.role === 'admin' ? Promise.resolve({ data: [] })
          : client.from('staff_permissions').select('permission').eq('profile_id', p.id);
        q.then(function (x) {
          me = { role: p.role, perms: (x.data || []).map(function (s) { return s.permission; }) };
          renderProfile(p, me.perms);
          admin.hidden = false;
          setupTabs();
          loadAdmin();
        });
      });
  }

  var STATUS = { neu: 'Neukunde', standard: 'Standard', premium: 'Premium', vip: 'VIP' };
  var SINCE = { kunde: 'Kunde', mitarbeiter: 'Mitarbeiter', admin: 'Admin' };
  var PERMS = [['produkte', 'Produkte'], ['bestand', 'Bestand'], ['bestellungen', 'Bestellungen']];
  var PERM_NAME = {}; PERMS.forEach(function (x) { PERM_NAME[x[0]] = x[1]; });

  function renderProfile(p, perms) {
    $('#user-greeting').textContent = 'Hallo' + (p.first_name ? ', ' + p.first_name : '') + '!';
    $('#p-first').value = p.first_name; $('#p-last').value = p.last_name;
    // Die Datenbank speichert „Straße Nr.“ in einer Spalte (street): letzte Zahlengruppe als Hausnummer abtrennen
    var sm = String(p.street || '').match(/^(.+?)\s+(\d[\w\s\-–\/]*)$/);
    $('#p-street').value = sm ? sm[1] : p.street; $('#p-house-no').value = sm ? sm[2].trim() : '';
    $('#p-zip').value = p.postal_code; $('#p-city').value = p.city;
    // Kopfzeile: E-Mail bleibt stehen, alles andere wird neu angehängt (Text nur per textContent)
    var meta = $('#user-meta');
    Array.prototype.slice.call(meta.children).forEach(function (li) { if (li.id !== 'user-mail') { meta.removeChild(li); } });
    function item(t) { var li = h('li', { text: t }); meta.appendChild(li); return li; }
    item(SINCE[p.role] + ' seit ' + day(p.created_at));
    // Admin und Mitarbeiter sind keine Kunden: kein Kundenstatus, kein Rabatt
    if (p.role === 'mitarbeiter') {
      item('Rechte: ' + (perms.length ? perms.map(function (x) { return PERM_NAME[x] || x; }).join(', ') : 'noch keine'));
    }
    if (p.role === 'admin' || p.role === 'mitarbeiter') { return; }
    item('Status: ' + (STATUS[p.customer_status] || p.customer_status));
    var disc = item(p.discount_id ? 'Rabatt wird geladen …' : 'Kein Rabatt');
    if (p.discount_id) {
      client.from('discounts').select('name,percent').eq('id', p.discount_id).maybeSingle().then(function (r) {
        disc.textContent = r.data ? 'Rabatt: ' + r.data.name + ' (' + r.data.percent + ' %)' : 'Kein Rabatt';
      });
    }
  }

  $('#form-profile').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!e.target.reportValidity()) { return; }
    var b = $('button[type=submit]', e.target); busy(b, true);
    // nur diese fünf Spalten darf man selbst ändern (Rolle, Status, Rabatt nie)
    client.from('profiles').update({
      first_name: $('#p-first').value.trim(), last_name: $('#p-last').value.trim(),
      street: ($('#p-street').value.trim() + ' ' + $('#p-house-no').value.trim()).trim(), postal_code: $('#p-zip').value.trim(), city: $('#p-city').value.trim()
    }).eq('id', current).select('id').then(function (r) {
      busy(b, false);
      if (r.error || !r.data || !r.data.length) { say(nice(r.error || {}), 'danger'); return; }
      say('Deine Daten sind gespeichert.', 'success');
      $('#user-greeting').textContent = 'Hallo' + ($('#p-first').value.trim() ? ', ' + $('#p-first').value.trim() : '') + '!';
    });
  });

  /* ---------- Konto löschen (Art. 17 DSGVO; Funktion delete_my_account, datenmodell.md 4.7) ----------
     Löscht Anmeldung und Profil. Bestellungen bleiben zur Aufbewahrung (ohne Verbindung zum Konto).
     Das ist kein Widerruf (der steht im Fuß, withdrawal.html). Den Knopf zeigt renderProfile nur Kunden. */
  $('#btn-delete-account').addEventListener('click', function () {
    var b = this;
    confirmBox('Konto endgültig löschen?',
      'Dein Konto mit Anmeldung, Name, Adresse, Kundenstatus und Rabatt wird gelöscht. Das kann nicht rückgängig gemacht werden. ' +
      'Deine bisherigen Bestellungen bleiben aus steuerlichen Gründen gespeichert, gehören dann aber zu keinem Konto mehr. ' +
      'Möchtest du eine Bestellung widerrufen, ist das etwas anderes: Das geht über „Vertrag widerrufen“ im Fuß der Seite.',
      'Ja, Konto löschen', function () {
        busy(b, true); say('Konto wird gelöscht …');
        client.rpc('delete_my_account').then(function (r) {
          busy(b, false);
          if (r.error) { say(nice(r.error), 'danger'); return; }
          // Die Anmeldung gibt es nicht mehr: nur noch die lokale Sitzung im Browser entfernen
          client.auth.signOut({ scope: 'local' }).then(function () {
            window.scrollTo(0, 0);
            say('Dein Konto wurde gelöscht. Du bist abgemeldet.', 'success');
          });
        });
      });
  });

  var ORDER_STATUS = { eingegangen: 'Eingegangen', versendet: 'Versendet', storniert: 'Storniert' };
  var DELIVERY = { versand: 'Versand', abholung: 'Abholung', email: 'E-Mail (Gutschein)' };

  /* Bestelldetails: Modal mit Positionen (Rechte regelt order_items_read: eigene Bestellung oder Recht "bestellungen") */
  var ORDER_COLS = 'id,customer_id,status,delivery_mode,email,first_name,last_name,street,postal_code,city,subtotal_cents,discount_percent,discount_cents,shipping_cents,total_cents,created_at';

  function productName(map, id) {
    if (map[id]) { return map[id]; }
    var p = (window.AI_PRODUCTS || []).filter(function (x) { return x.id === id; })[0];
    return p ? p.name : id;
  }

  // wds (nur Verwaltung): Widerrufe zu dieser Bestellung aus staff_withdrawal_list; onChange lädt die Liste neu
  function showOrder(o, opener, withCustomer, wds, onChange) {
    var modalEl = $('#order-modal'), body = $('#order-modal-body');
    $('#order-modal-title').textContent = 'Bestellung #' + onr(o.id);
    clear(body);
    body.appendChild(h('p', { text: 'Wird geladen …' }));
    var modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
    // Fokus nach dem Schließen zurück auf den Button, der das Modal geöffnet hat
    modalEl.addEventListener('hidden.bs.modal', function () { if (opener && opener.focus) { opener.focus(); } }, { once: true });
    modal.show();

    Promise.all([
      client.from('order_items').select('product_id,quantity,unit_price_cents,voucher_to,voucher_from,voucher_message').eq('order_id', o.id).order('id'),
      client.from('products').select('id,name')
    ]).then(function (res) {
      clear(body);
      if (res[0].error) { body.appendChild(h('p', { class: 'text-danger', text: nice(res[0].error) })); return; }
      var names = {};
      (res[1].data || []).forEach(function (p) { names[p.id] = p.name; });

      var dl = h('dl', { class: 'row mb-3' });
      function row(k, v) { dl.appendChild(h('dt', { class: 'col-sm-4', text: k })); dl.appendChild(h('dd', { class: 'col-sm-8', text: v })); }
      row('Datum', date(o.created_at));
      row('Status', ORDER_STATUS[o.status] || o.status);
      row('Lieferart', DELIVERY[o.delivery_mode] || o.delivery_mode);
      if (withCustomer) {
        row('Kunde', o.first_name + ' ' + o.last_name);
        row('E-Mail', o.email);
        if (o.delivery_mode === 'versand') { row('Adresse', o.street + ', ' + o.postal_code + ' ' + o.city); }
      }
      body.appendChild(dl);

      // Widerruf(e) zu dieser Bestellung (nur Verwaltung). Der Bestellstatus ändert sich dadurch nicht.
      (wds || []).forEach(function (w) {
        var wbox = h('section', { class: 'border rounded p-3 mb-3', 'aria-label': 'Widerruf vom ' + date(w.created_at) });
        wbox.appendChild(h('h3', { class: 'h6', text: 'Widerruf ' + (w.status === 'bearbeitet' ? '(bearbeitet)' : '(eingegangen)') }));
        var wd = h('dl', { class: 'row mb-2' });
        function wrow(k, v) { wd.appendChild(h('dt', { class: 'col-sm-4', text: k })); wd.appendChild(h('dd', { class: 'col-sm-8 mb-1', text: v })); }
        wrow('Eingang', date(w.created_at) + ' Uhr');
        wrow('Name', w.name);
        wrow('Umfang', w.scope === 'ganz' ? 'Gesamte Bestellung' : 'Nur: ' + (w.items_note || ''));
        wrow('Bestätigung per E-Mail', w.mail_sent ? 'gesendet' : 'nicht gesendet');
        wbox.appendChild(wd);
        wbox.appendChild(h('p', { class: 'small mb-2', text: 'Prüfen Sie Berechtigung und Frist. Der Status der Bestellung bleibt unverändert; storniert wird erst, wenn die Ware zurück ist.' }));
        if (w.status !== 'bearbeitet') {
          var wb = btn('Als bearbeitet markieren');
          wb.addEventListener('click', function () {
            busy(wb, true);
            client.rpc('staff_withdrawal_done', { p_id: w.id }).then(function (x) {
              busy(wb, false);
              if (x.error) { say(nice(x.error), 'danger'); return; }
              say('Widerruf zu Bestellung #' + onr(o.id) + ' ist als bearbeitet markiert.', 'success');
              window.bootstrap.Modal.getOrCreateInstance(modalEl).hide();
              if (onChange) { onChange(); }
            });
          });
          wbox.appendChild(wb);
        }
        body.appendChild(wbox);
      });

      var items = res[0].data || [];
      if (!items.length) { body.appendChild(h('p', { text: 'Zu dieser Bestellung sind keine Positionen gespeichert.' })); }
      else {
        body.appendChild(table('Bestellte Artikel', ['Artikel', 'Menge', 'Einzelpreis', 'Summe'], items.map(function (i) {
          return [productName(names, i.product_id), String(i.quantity), eur(i.unit_price_cents), eur(i.unit_price_cents * i.quantity)];
        })));
        // Wertgutscheine mit freiem Betrag: Für, Von und Nachricht (damit der Gutschein erstellt werden kann)
        items.filter(function (i) { return i.voucher_to; }).forEach(function (i, n) {
          var box = h('section', { class: 'border rounded p-3 mb-3' });
          box.appendChild(h('h3', { class: 'h6', text: 'Gutschein ' + (n + 1) + ': ' + eur(i.unit_price_cents) }));
          var vd = h('dl', { class: 'row mb-0' });
          function vrow(k, v) { vd.appendChild(h('dt', { class: 'col-sm-4', text: k })); vd.appendChild(h('dd', { class: 'col-sm-8 mb-1', text: v })); }
          vrow('Für', i.voucher_to); vrow('Von', i.voucher_from); vrow('Nachricht', i.voucher_message || '(keine)');
          box.appendChild(vd); body.appendChild(box);
        });
      }

      var sums = h('dl', { class: 'row mb-0' });
      function srow(k, v, strong) {
        sums.appendChild(h('dt', { class: 'col-6 text-end' + (strong ? ' fw-bold' : ' fw-normal'), text: k }));
        sums.appendChild(h('dd', { class: 'col-6' + (strong ? ' fw-bold' : ''), text: v }));
      }
      srow('Warenwert', eur(o.subtotal_cents));
      if (o.discount_cents > 0) { srow('Rabatt (' + o.discount_percent + ' %)', '−' + eur(o.discount_cents)); }
      srow('Versand', o.shipping_cents ? eur(o.shipping_cents) : 'kostenlos');
      srow('Gesamtsumme', eur(o.total_cents), true);
      body.appendChild(sums);
    });
  }

  function loadOrders() {
    var box = $('#user-orders'); clear(box);
    client.from('orders').select(ORDER_COLS).eq('customer_id', current)
      .order('created_at', { ascending: false }).then(function (r) {
        if (r.error) { box.appendChild(h('p', { text: 'Bestellungen konnten nicht geladen werden.' })); return; }
        if (!r.data.length) { box.appendChild(h('p', { text: 'Du hast noch keine Bestellung aufgegeben.' })); return; }
        box.appendChild(table('Meine Bestellungen', ['Nr.', 'Datum', 'Lieferart', 'Summe', 'Status', 'Details'], r.data.map(function (o) {
          var d = btn('Details');
          d.setAttribute('aria-label', 'Details zu Bestellung ' + o.id + ' anzeigen');
          d.addEventListener('click', function () { showOrder(o, d, false); });
          return ['#' + onr(o.id), date(o.created_at), DELIVERY[o.delivery_mode] || o.delivery_mode, eur(o.total_cents), ORDER_STATUS[o.status] || o.status, d];
        })));
      });
  }

  /* ---------- Verwaltung (Admin und Mitarbeiter) ---------- */
  function failBox(pane, err) {
    clear(pane); pane.appendChild(h('p', { class: 'text-danger', text: err && err.code === '42501' ? 'Dafür fehlt die Berechtigung.' : 'Konnte nicht geladen werden.' }));
  }

  /* Verwaltung und Analysen: Die zwei Karten oben sind ein Umschalter (aktiv = grau), darunter steht die Reiterleiste des aktiven
     Bereichs; der Inhalt der Reiter liegt gemeinsam darunter. Bootstrap schaltet nur innerhalb einer Leiste um, darum schalten
     wir den aktiven Reiter des anderen Bereichs hier selbst aus und merken ihn (lastTab). */
  var lastTab = {};
  function tabOff(b) {
    b.classList.remove('active'); b.setAttribute('aria-selected', 'false');
    var pane = $(b.getAttribute('data-bs-target')); if (pane) { pane.classList.remove('active', 'show'); }
  }
  function groupTabs(name) { return $$('#nav-' + name + ' .nav-link').filter(function (b) { return !b.closest('li').hidden; }); }

  function showGroup(name) {
    var other = name === 'adm' ? 'ana' : 'adm';
    $$('#nav-' + other + ' .nav-link.active').forEach(function (b) { lastTab[other] = b.id; tabOff(b); });
    $$('.acc-switch-btn').forEach(function (b) {
      var on = b.getAttribute('data-group') === name;
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.closest('.acc-switch').classList.toggle('is-active', on);
    });
    $('#nav-adm').hidden = name !== 'adm'; $('#nav-ana').hidden = name !== 'ana';
    var target = lastTab[name] && $('#' + lastTab[name]) || groupTabs(name)[0];
    if (target && window.bootstrap && window.bootstrap.Tab) { window.bootstrap.Tab.getOrCreateInstance(target).show(); }
  }
  admin.addEventListener('click', function (e) {
    var b = e.target.closest('.acc-switch-btn'); if (b) { showGroup(b.getAttribute('data-group')); }
  });

  // Reiter nach Rolle/Recht ein- und ausblenden, den ersten sichtbaren öffnen
  function setupTabs() {
    lastTab = {};
    $$('#acc-admin .nav-link').forEach(tabOff);
    $$('#acc-admin .nav-item[data-need]').forEach(function (li) { li.hidden = !can(li.getAttribute('data-need')); });
    $('#acc-analysis').hidden = !can('admin');   // Karte „Analysen“ nur für den Admin
    var start = groupTabs('adm').length ? 'adm' : (groupTabs('ana').length ? 'ana' : null);
    if (!start) {
      clear($('#acc-admin .tab-content'));
      $('#acc-admin .tab-content').appendChild(h('p', { text: 'Dir wurden noch keine Rechte gegeben. Bitte wende dich an einen Admin.' }));
      return;
    }
    showGroup(start);
  }

  var LOADERS = {
    admin: function () { adminCustomers(); adminStaff(); masterData(CATS); masterData(REGS); masterData(DISCS); adminLog(); },
    bestellungen: function () { adminOrders(); },
    produkte: function () { adminProducts(); adminImages(); },
    bestand: function () { adminStock(); }
  };
  function loadAdmin() { Object.keys(LOADERS).forEach(function (k) { if (can(k)) { LOADERS[k](); } }); }

  /* Kunden: Status und Rabatt (nur Admin, nur Kundenkonten) */
  function adminCustomers() {
    var pane = $('#pane-cust');
    Promise.all([
      client.from('profiles').select('id,first_name,last_name,role,customer_status,discount_id,created_at').order('created_at', { ascending: false }),
      client.from('discounts').select('id,name,percent').order('percent')
    ]).then(function (res) {
      if (res[0].error) { return failBox(pane, res[0].error); }
      var discounts = [['', 'kein Rabatt']].concat((res[1].data || []).map(function (d) { return [d.id, d.name + ' (' + d.percent + ' %)']; }));
      var stati = Object.keys(STATUS).map(function (k) { return [k, STATUS[k]]; });
      // nur Kundenkonten; Admins und Mitarbeiter stehen im Reiter „Mitarbeiter“
      var custs = res[0].data.filter(function (p) { return p.role === 'kunde'; });
      clear(pane);
      pane.appendChild(h('p', { text: 'Die E-Mail-Adresse liegt nur im Login-System und wird hier bewusst nicht angezeigt. Admins und Mitarbeiter stehen im Reiter „Mitarbeiter“.' }));
      if (!custs.length) { return; }
      pane.appendChild(table('Kunden', ['Name', 'Seit', 'Status', 'Rabatt', 'Aktion'], custs.map(function (p) {
        var name = personName(p);
        var st = select('Kundenstatus von ' + name, stati, p.customer_status);
        var di = select('Rabatt von ' + name, discounts, p.discount_id == null ? '' : p.discount_id);
        var b = btn('Speichern');
        b.addEventListener('click', function () {
          busy(b, true);
          client.rpc('admin_set_customer', { p_profile_id: p.id, p_status: st.value, p_discount_id: di.value === '' ? null : Number(di.value) }).then(function (r) {
            busy(b, false);
            say(r.error ? nice(r.error) : 'Gespeichert: ' + name + ' → ' + STATUS[st.value] + '.', r.error ? 'danger' : 'success');
            if (!r.error) { adminLog(); }
          });
        });
        return [name, day(p.created_at), st, di, b];
      })));
    });
  }

  /* Mitarbeiter: Rolle kunde/mitarbeiter und Rechte (nur Admin, über admin_set_staff) */
  function adminStaff() {
    var pane = $('#pane-staff');
    Promise.all([
      client.from('profiles').select('id,first_name,last_name,role,created_at').order('created_at', { ascending: false }),
      client.from('staff_permissions').select('profile_id,permission')
    ]).then(function (res) {
      if (res[0].error) { return failBox(pane, res[0].error); }
      if (res[1].error) { return failBox(pane, res[1].error); }
      var permsOf = {};
      res[1].data.forEach(function (s) { (permsOf[s.profile_id] = permsOf[s.profile_id] || []).push(s.permission); });
      // Tabelle nur mit Admins und Mitarbeitern; Kunden stehen im Reiter „Kunden“
      var staff = res[0].data.filter(function (p) { return p.role === 'admin' || p.role === 'mitarbeiter'; });
      var custs = res[0].data.filter(function (p) { return p.role === 'kunde'; });
      clear(pane);
      pane.appendChild(h('p', { text: 'Zurück auf „Kunde“ entzieht alle Rechte. Admins werden nur im SQL Editor ernannt; die eigene Rolle lässt sich nicht ändern.' }));

      // Kundenkonto zum Mitarbeiter ernennen (startet ohne Rechte)
      if (custs.length) {
        var pick = select('Kundenkonto zum Mitarbeiter ernennen', [['', 'Kundenkonto wählen …']].concat(custs.map(function (p) { return [p.id, personName(p)]; })), '');
        pick.id = 'staff-pick';
        var add = btn('Zum Mitarbeiter ernennen');
        add.addEventListener('click', function () {
          if (!pick.value) { say('Bitte zuerst ein Kundenkonto wählen.', 'warning'); pick.focus(); return; }
          var who = pick.options[pick.selectedIndex].textContent;
          busy(add, true);
          client.rpc('admin_set_staff', { p_profile_id: pick.value, p_role: 'mitarbeiter', p_permissions: [] }).then(function (r) {
            busy(add, false);
            if (r.error) { say(nice(r.error), 'danger'); return; }
            say(who + ' ist jetzt Mitarbeiter (noch ohne Rechte). Rechte bitte in der Tabelle anhaken und speichern.', 'success');
            adminCustomers(); adminStaff(); adminLog();
          });
        });
        pane.appendChild(h('div', { class: 'd-flex flex-wrap align-items-end gap-2 mb-4' }, [
          h('div', {}, [h('label', { class: 'form-label', for: 'staff-pick', text: 'Kundenkonto zum Mitarbeiter ernennen' }), pick]),
          add
        ]));
      }

      var roles = [['kunde', 'Kunde'], ['mitarbeiter', 'Mitarbeiter']];
      pane.appendChild(table('Mitarbeiter und Rechte', ['Name', 'Seit', 'Rolle', 'Rechte', 'Aktion'], staff.map(function (p) {
        var name = personName(p);
        if (p.role === 'admin') {
          return [name + (p.id === current ? ' (du)' : ''), day(p.created_at), 'Administrator', 'alle Rechte', na()];
        }
        var rs = select('Rolle von ' + name, roles, p.role);
        var have = permsOf[p.id] || [];
        var fs = h('fieldset', { class: 'd-flex flex-wrap gap-3' }, [h('legend', { class: 'visually-hidden', text: 'Rechte von ' + name })]);
        var boxes = PERMS.map(function (x) {
          var id = 'perm-' + p.id + '-' + x[0];
          var c = checkbox(x[1], have.indexOf(x[0]) >= 0, id);
          c.value = x[0];
          fs.appendChild(h('div', { class: 'form-check mb-0' }, [c, h('label', { class: 'form-check-label', for: id, text: x[1] })]));
          return c;
        });
        function sync() { boxes.forEach(function (c) { c.disabled = rs.value !== 'mitarbeiter'; }); }
        rs.addEventListener('change', sync); sync();
        var b = btn('Speichern');
        b.addEventListener('click', function () {
          var perms = rs.value === 'mitarbeiter' ? boxes.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) : [];
          busy(b, true);
          client.rpc('admin_set_staff', { p_profile_id: p.id, p_role: rs.value, p_permissions: perms }).then(function (r) {
            busy(b, false);
            if (r.error) { say(nice(r.error), 'danger'); return; }
            say(rs.value === 'kunde' ? name + ' ist jetzt Kunde, alle Rechte sind entzogen.'
              : name + ' ist Mitarbeiter mit den Rechten: ' + (perms.length ? perms.map(function (x) { return PERM_NAME[x]; }).join(', ') : 'keine') + '.', 'success');
            adminCustomers(); adminStaff(); adminLog();
          });
        });
        return [name, day(p.created_at), rs, fs, b];
      })));
    });
  }

  /* Bestellungen: Status ändern, Storno über die Funktion (Recht "bestellungen") */
  function adminOrders() {
    var pane = $('#pane-ord');
    // Widerrufe gleich mitladen (Fehler, z. B. Funktion noch nicht eingespielt, blockieren die Liste nicht)
    Promise.all([
      client.from('orders').select(ORDER_COLS).order('created_at', { ascending: false }).limit(100),
      client.rpc('staff_withdrawal_list')
    ]).then(function (res) {
        var r = res[0], wmap = {};
        if (!res[1].error && Array.isArray(res[1].data)) {
          res[1].data.forEach(function (w) { (wmap[w.order_id] = wmap[w.order_id] || []).push(w); });
        }
        if (r.error) { return failBox(pane, r.error); }
        clear(pane);
        if (!r.data.length) { pane.appendChild(h('p', { text: 'Noch keine Bestellungen.' })); return; }
        var stati = Object.keys(ORDER_STATUS).map(function (k) { return [k, ORDER_STATUS[k]]; });
        var ordersTbl = table('Bestellungen', ['Nr.', 'Datum', 'Kunde', 'Lieferart', 'Summe', 'Details', 'Status', 'Aktion'], r.data.map(function (o) {
          var st = select('Status der Bestellung ' + o.id, stati, o.status);
          var d = btn('Details');
          d.setAttribute('aria-label', 'Details zu Bestellung ' + o.id + ' anzeigen');
          d.addEventListener('click', function () { showOrder(o, d, true, wmap[o.id], adminOrders); });
          var b = btn('Speichern');
          b.addEventListener('click', function () {
            busy(b, true);
            // Storno nur über die Funktion: Sie bucht den Bestand zurück (der Status-Trigger erlaubt es sonst nicht).
            var req = (st.value === 'storniert' && o.status !== 'storniert')
              ? client.rpc('admin_cancel_order', { p_order_id: o.id }).then(function (x) { return { error: x.error, data: x.error ? null : [1] }; })
              : client.from('orders').update({ status: st.value }).eq('id', o.id).select('id');
            req.then(function (x) {
              busy(b, false);
              done(x, 'Bestellung #' + onr(o.id) + ' ist jetzt „' + ORDER_STATUS[st.value] + '“.' + (st.value === 'storniert' ? ' Der Bestand wurde zurückgebucht.' : ''), function () {
                o.status = st.value;
                var row = b.closest('tr'); if (row) { row.classList.toggle('order-cancelled', o.status === 'storniert'); }
                if (can('bestand')) { adminStock(); }
                if (can('admin')) { adminLog(); }
              });
            });
          });
          var name = o.first_name + ' ' + o.last_name; // nur der Name, keine E-Mail-Adresse in der Tabelle
          // Marke bei Widerruf: offen = "Widerruf eingegangen", sonst "Widerruf bearbeitet"
          var ws = wmap[o.id] || [], nameCell = name;
          if (ws.length) {
            var open = ws.some(function (w) { return w.status !== 'bearbeitet'; });
            nameCell = h('span', {}, [name, h('br'), h('span', { class: 'badge ' + (open ? 'badge-tint' : 'text-bg-light border'), text: open ? 'Widerruf eingegangen' : 'Widerruf bearbeitet' })]);
          }
          return ['#' + onr(o.id), date(o.created_at), nameCell, DELIVERY[o.delivery_mode], eur(o.total_cents), d, st, b];
        }));
        // Stornierte Bestellungen: hellgrauer Hintergrund, grauer Text (siehe CSS)
        ordersTbl.querySelectorAll('tbody tr').forEach(function (tr, i) {
          if (r.data[i].status === 'storniert') { tr.classList.add('order-cancelled'); }
        });
        pane.appendChild(ordersTbl);
      });
  }

  /* Produkte: anlegen und bearbeiten (Recht "produkte"). Den Bestand ändert nur der Reiter "Bestand". */
  var PROD_COLS = 'id,name,brand,is_bundle,active,stock,price_cents,category_id,region_id,amount,unit,cool,bio,trad,allergens,description,img';

  function adminProducts() {
    var pane = $('#pane-prod');
    Promise.all([
      client.from('products').select(PROD_COLS).order('name'),
      client.from('categories').select('id,name').order('sort_order'),
      client.from('regions').select('id,name,country').order('name'),
      client.from('images').select('id,path,path_small,alt,ai_generated,credit_open').order('created_at')
    ]).then(function (res) {
      if (res[0].error) { return failBox(pane, res[0].error); }
      clear(pane);
      var cats = (res[1].data || []).map(function (c) { return [c.id, c.name]; });
      var regs = [['', '— keine (z. B. bei Sets) —']].concat((res[2].data || []).map(function (g) { return [g.id, g.name + ' (' + g.country + ')']; }));
      var form = productForm(cats, regs, res[3].data || []);
      pane.appendChild(form.el);
      pane.appendChild(h('p', { class: 'mt-4', text: 'Inaktive Produkte verschwinden aus Shop und Suche. Neue Produkte starten mit leerem Bestand und erscheinen sofort im Shop, sobald sie aktiv sind und ein Bild haben.' }));
      pane.appendChild(table('Produkte', ['Produkt', 'Preis', 'Aktiv', 'Bestand', 'Aktion'], res[0].data.map(function (p) {
        var act = checkbox(p.name + ' aktiv', p.active);
        var save = btn('Speichern');
        save.addEventListener('click', function () {
          busy(save, true);
          client.from('products').update({ active: act.checked }).eq('id', p.id).select('id').then(function (x) {
            busy(save, false);
            done(x, p.name + (act.checked ? ' ist aktiv.' : ' ist inaktiv.'), function () { p.active = act.checked; });
          });
        });
        var edit = btn('Bearbeiten', 'btn-primary');
        edit.setAttribute('aria-label', p.name + ' bearbeiten');
        edit.addEventListener('click', function () { form.fill(p); });
        return [h('span', {}, [p.name, h('br'), h('small', { class: 'text-muted', text: p.id })]), eur(p.price_cents),
          h('div', { class: 'form-check' }, [act]), p.is_bundle ? na() : String(p.stock),
          h('div', { class: 'd-flex flex-wrap gap-2' }, [save, edit])];
      })));
    });
  }

  // Formular für neues bzw. zu bearbeitendes Produkt (typisierte Felder, Preis in € → Cent)
  function productForm(cats, regs, ups) {
    var editing = null;
    var upBy = {}; ups.forEach(function (u) { upBy[slugOf(u.path)] = u; });
    function inp(id, label, attrs, hint) {
      var a = Object.assign({ class: 'form-control', id: id }, attrs);
      delete a.tag; delete a.col;   // nur für den Aufbau, keine HTML-Attribute
      var e = h(attrs.tag || 'input', a);
      return { input: e, wrap: h('div', { class: attrs.col || 'col-sm-6' }, [h('label', { class: 'form-label', for: id, text: label }), e, hint ? h('div', { class: 'form-text', id: id + '-hint', text: hint }) : null]) };
    }
    function sel(id, label, options, col) {
      var s = select(label, options, ''); s.id = id; s.removeAttribute('aria-label');
      return { input: s, wrap: h('div', { class: col || 'col-sm-6' }, [h('label', { class: 'form-label', for: id, text: label }), s]) };
    }
    function chk(id, label) {
      var c = checkbox(label, false, id);
      return { input: c, wrap: h('div', { class: 'col-auto' }, [h('div', { class: 'form-check' }, [c, h('label', { class: 'form-check-label', for: id, text: label })])]) };
    }
    var f = {
      id: inp('pf-id', 'Kurzname (Artikelnummer, auch URL)', { required: true, pattern: '[a-z0-9\\-]{2,100}', maxlength: '100', 'aria-describedby': 'pf-id-hint' }, 'nur a–z, 0–9 und Bindestrich, z. B. queijo-serra; später nicht mehr änderbar'),
      name: inp('pf-name', 'Name', { required: true, maxlength: '200', col: 'col-sm-12' }),
      brand: inp('pf-brand', 'Marke', { required: true, maxlength: '100' }),
      price: inp('pf-price', 'Preis in €', { required: true, type: 'number', min: '0', max: '100000', step: '0.01', inputmode: 'decimal' }),
      cat: sel('pf-cat', 'Kategorie', cats),
      reg: sel('pf-reg', 'Region', regs),
      amount: inp('pf-amount', 'Menge in g bzw. ml (für den Grundpreis)', { type: 'number', min: '1', max: '1000000', step: '1', col: 'col-sm-8' }),
      unit: sel('pf-unit', 'Einheit', [['kg', 'kg (Gramm)'], ['l', 'l (Milliliter)']], 'col-sm-4'),
      allergens: inp('pf-allergens', 'Allergene', { maxlength: '500', value: 'keine', col: 'col-sm-12' }),
      desc: inp('pf-desc', 'Beschreibung', { tag: 'textarea', rows: '3', maxlength: '4000', col: 'col-sm-12' }),
      // Bild wählen: Dateien aus assets/img (Liste erzeugt build.py) und hochgeladene Bilder (Reiter „Bilder“)
      img: sel('pf-img', 'Bild', [['', '— kein Bild gewählt —']].concat((window.AI_IMAGES || []).map(function (x) {
        return [x.img, x.img + (x.ai ? ' (KI-generiert)' : '') + (x.offen ? ' – Bildnachweis fehlt noch' : '')];
      }), ups.map(function (u) {
        return [slugOf(u.path), slugOf(u.path) + ' (hochgeladen)' + (u.ai_generated ? ' (KI-generiert)' : '') + (u.credit_open ? ' – Bildnachweis fehlt noch' : '')];
      }))),
      bundle: chk('pf-bundle', 'Geschenkkorb (Set)'),
      active: chk('pf-active', 'Aktiv (im Shop sichtbar)'),
      cool: chk('pf-cool', 'Kühlpflichtig'),
      bio: chk('pf-bio', 'Bio'),
      trad: chk('pf-trad', 'Traditionell')
    };
    // Kopf als Auf-/Zuklapp-Knopf (+ dreht sich offen zu ×); Formular startet zugeklappt
    // Vorschau des gewählten Bildes (kleine Variante 180×240)
    var preview = h('img', { class: 'pf-preview', width: '90', height: '120', alt: '' });
    f.img.wrap.className = 'col-sm-6';
    f.img.wrap.appendChild(h('div', { class: 'form-text', id: 'pf-img-hint', text: 'Ohne Bild erscheint ein neues Produkt nicht im Shop. Neue Bilder lädst du im Reiter „Bilder“ hoch (mit Alt-Text und Bildnachweis), danach stehen sie hier in der Liste.' }));
    f.img.input.setAttribute('aria-describedby', 'pf-img-hint');
    var previewWrap = h('div', { class: 'col-sm-6 d-flex align-items-end' }, [preview]);
    function showPreview() {
      var v = f.img.input.value;
      previewWrap.hidden = !v;
      if (!v) { return; }
      var u = upBy[v];
      if (u) { preview.src = storageUrl(u.path_small || u.path); preview.alt = u.alt; }
      else { preview.src = 'assets/img/' + v + '-s.webp?v=2'; preview.alt = 'Vorschau: ' + v; }
    }
    f.img.input.addEventListener('change', showPreview);
    var title = h('span', { id: 'pf-title', text: 'Neues Produkt' });
    var toggle = h('button', { class: 'pf-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'pf-body' },
      [title, h('i', { class: 'bi bi-plus-lg', 'aria-hidden': 'true' })]);
    var submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Anlegen' });
    var cancel = btn('Abbrechen'); cancel.hidden = true;
    var body = h('div', { id: 'pf-body', class: 'mt-3' }, [
      h('div', { class: 'row g-3' }, ['id', 'name', 'brand', 'price', 'cat', 'reg', 'amount', 'unit', 'allergens', 'desc', 'img'].map(function (k) { return f[k].wrap; }).concat([previewWrap])),
      h('div', { class: 'row g-3 mt-1' }, ['bundle', 'active', 'cool', 'bio', 'trad'].map(function (k) { return f[k].wrap; })),
      h('div', { class: 'd-flex gap-2 mt-3' }, [submit, cancel])]);
    body.hidden = true;
    var el = h('form', { class: 'buy-box buy-box-grey', 'aria-labelledby': 'pf-title' }, [h('h3', { class: 'h5 mb-0' }, [toggle]), body]);
    function open(yes) { body.hidden = !yes; toggle.setAttribute('aria-expanded', String(yes)); }
    toggle.addEventListener('click', function () { open(body.hidden); });
    // Einzelprodukte brauchen Menge und Einheit, Sets nicht
    function syncBundle() { f.amount.input.required = !f.bundle.input.checked; }
    f.bundle.input.addEventListener('change', syncBundle);

    function reset() {
      editing = null; el.reset(); f.allergens.input.value = 'keine'; f.active.input.checked = true;
      f.id.input.readOnly = false; f.bundle.input.disabled = false;
      title.textContent = 'Neues Produkt'; submit.textContent = 'Anlegen'; cancel.hidden = true; syncBundle(); showPreview();
    }
    cancel.addEventListener('click', function () { reset(); open(false); toggle.focus(); });

    el.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!el.reportValidity()) { return; }
      var rec = {
        name: f.name.input.value.trim(), brand: f.brand.input.value.trim(),
        price_cents: Math.round(Number(f.price.input.value) * 100),
        category_id: f.cat.input.value, region_id: f.reg.input.value || null,
        amount: f.amount.input.value ? Number(f.amount.input.value) : null,
        unit: f.amount.input.value ? f.unit.input.value : null,
        allergens: f.allergens.input.value.trim() || 'keine', description: f.desc.input.value.trim(),
        img: f.img.input.value || null,
        active: f.active.input.checked, cool: f.cool.input.checked, bio: f.bio.input.checked, trad: f.trad.input.checked
      };
      busy(submit, true);
      var req;
      if (editing) {
        req = client.from('products').update(rec).eq('id', editing).select('id');
      } else {
        rec.id = f.id.input.value.trim(); rec.is_bundle = f.bundle.input.checked;
        req = client.from('products').insert(rec).select('id');
      }
      req.then(function (x) {
        busy(submit, false);
        done(x, editing ? rec.name + ' gespeichert.' : rec.name + ' angelegt (Bestand 0; Wareneingang im Reiter „Bestand“).', function () {
          adminProducts(); adminImages();
          if (can('bestand')) { adminStock(); }
        });
      });
    });

    function fill(p) {
      editing = p.id;
      f.id.input.value = p.id; f.id.input.readOnly = true;
      f.name.input.value = p.name; f.brand.input.value = p.brand;
      f.price.input.value = (p.price_cents / 100).toFixed(2);
      f.cat.input.value = p.category_id; f.reg.input.value = p.region_id || '';
      f.amount.input.value = p.amount == null ? '' : p.amount; f.unit.input.value = p.unit || 'kg';
      f.allergens.input.value = p.allergens; f.desc.input.value = p.description;
      f.img.input.value = p.img || ''; showPreview();
      f.bundle.input.checked = p.is_bundle; f.bundle.input.disabled = true;
      f.active.input.checked = p.active; f.cool.input.checked = p.cool; f.bio.input.checked = p.bio; f.trad.input.checked = p.trad;
      title.textContent = 'Produkt bearbeiten: ' + p.name; submit.textContent = 'Änderungen speichern'; cancel.hidden = false;
      syncBundle(); open(true);
      el.scrollIntoView({ block: 'start' }); f.name.input.focus();
    }
    reset();
    return { el: el, fill: fill };
  }

  /* Bestand: Liste mit Meldebestand, Wareneingang (+) und Korrektur (−) (Recht "bestand") */
  function adminStock() {
    var pane = $('#pane-low');
    client.rpc('staff_stock').then(function (r) {
      if (r.error) { return failBox(pane, r.error); }
      clear(pane);
      // Niedrigster Bestand zuerst, bei gleichem Bestand alphabetisch
      var rows = r.data.slice().sort(function (a, b) { return a.stock - b.stock || String(a.name).localeCompare(b.name, 'de'); });
      // Stufen: niedrig (≤ Meldebestand), Überbestand (> HIGH_STOCK Stück), sonst ausreichend
      var HIGH_STOCK = 50;
      var level = function (p) {
        if (p.stock <= p.reorder_level) { return 'niedrig'; }
        return p.stock > HIGH_STOCK ? 'Überbestand' : 'ausreichend';
      };
      var low = rows.filter(function (p) { return level(p) === 'niedrig'; }).length;
      var high = rows.filter(function (p) { return level(p) === 'Überbestand'; }).length;
      var parts = [];
      if (low) { parts.push(low + (low === 1 ? ' Produkt ist' : ' Produkte sind') + ' niedrig (Meldebestand erreicht)'); }
      if (high) { parts.push(high + (high === 1 ? ' Produkt hat' : ' Produkte haben') + ' Überbestand (' + (high === 1 ? 'steht' : 'stehen') + ' ganz unten)'); }
      pane.appendChild(h('p', { text: parts.length ? parts.join(' und ') + '.' : 'Nichts nachzubestellen.' }));
      pane.appendChild(table('Bestand', ['Produkt', 'Bestand', 'Meldebestand', 'Hinweis', 'Änderung', 'Aktion'], rows.map(function (p) {
        var lv = level(p);
        var n =h('input', { class: 'form-control', type: 'number', step: '1', min: '-100000', max: '100000', inputmode: 'numeric', 'aria-label': 'Änderung Bestand ' + p.name });
        var b = btn('Buchen');
        b.addEventListener('click', function () {
          var v = Number(n.value);
          if (!n.value || !Number.isInteger(v) || v === 0) { say('Bitte eine ganze Zahl ungleich 0 eingeben.', 'danger'); n.focus(); return; }
          busy(b, true);
          client.rpc('staff_adjust_stock', { p_product_id: p.id, p_change: v }).then(function (x) {
            busy(b, false);
            if (x.error) { say(nice(x.error), 'danger'); return; }
            say(p.name + ': ' + (v > 0 ? v + ' eingebucht' : -v + ' ausgebucht') + ', neuer Bestand ' + x.data + '.', 'success');
            adminStock();
            if (can('produkte')) { adminProducts(); }
          });
        });
        return [h('span', {}, [p.name, p.active ? null : h('small', { class: 'text-muted', text: ' (inaktiv)' })]), String(p.stock), String(p.reorder_level),
          lv === 'ausreichend' ? lv : h('strong', { text: lv === 'niedrig' ? 'niedrig (nachbestellen)' : 'Überbestand' }), n, b];
      })));
    });
  }

  /* Bilder: hochladen, Alt-Text und Bildnachweis pflegen (Recht "produkte"; datenmodell.md 4.5)
     Die Datei verkleinert der Browser (Format 3:4, WebP, 600×800 und 180×240) und legt sie im öffentlichen
     Speicher "product-images" ab. Alt-Text und Bildnachweis stehen in der Tabelle images; db.js zeigt das Bild
     im Shop, die Seite „Bildnachweis“ (credits.html) listet den Nachweis. Dateiname = Kurzname + ".webp",
     products.img = Kurzname. Texte aus der Datenbank nur per textContent. */
  var BUCKET = 'product-images';
  var IMG_COLS = 'id,path,path_small,alt,author,license,source_url,origin_note,ai_generated,credit_open,created_at';
  var LICENSES = ['Pexels-Lizenz (kostenlos nutzbar, auch kommerziell)', 'KI-generiert, keine Rechte Dritter bekannt', 'Eigenes Werk, keine Rechte Dritter',
    'CC BY 4.0', 'CC BY-SA 4.0', 'CC0 (gemeinfrei)'];
  var MAIN_W = 600, SMALL_W = 180, MIN_W = 300, MAX_FILE = 15 * 1024 * 1024;

  function storageUrl(path) { return CFG.url.replace(/\/$/, '') + '/storage/v1/object/public/' + BUCKET + '/' + path; }
  function slugOf(path) { return String(path).replace(/\.webp$/, ''); }
  function slugify(name) {
    return String(name).replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }
  function staticName(slug) { return (window.AI_IMAGES || []).some(function (x) { return x.img === slug; }); }

  // Bild einlesen (über eine data:-Adresse, die Content-Security-Policy erlaubt kein blob:) und mittig auf 3:4 zuschneiden
  function readImage(file) {
    return new Promise(function (ok, no) {
      var fr = new FileReader();
      fr.onerror = function () { no(new Error('lesen')); };
      fr.onload = function () {
        var im = new Image();
        im.onload = function () { ok(im); };
        im.onerror = function () { no(new Error('format')); };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function cover(img, w) {
    var h = Math.round(w * 4 / 3), c = document.createElement('canvas'); c.width = w; c.height = h;
    var iw = img.naturalWidth, ih = img.naturalHeight, sw = iw, sh = ih;
    if (iw / ih > 3 / 4) { sw = ih * 3 / 4; } else { sh = iw * 4 / 3; }
    var ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, w, h);
    return { canvas: c, cropW: sw };
  }
  function webp(canvas, q) {
    return new Promise(function (ok, no) {
      canvas.toBlob(function (b) { if (b && b.type === 'image/webp') { ok(b); } else { no(new Error('webp')); } }, 'image/webp', q);
    });
  }

  function imageForm(onSaved) {
    var editing = null, pending = null, slugTouched = false;
    function fld(id, label, attrs, hint, col) {
      var a = Object.assign({ class: 'form-control', id: id }, attrs); delete a.tag;
      var e = h(attrs.tag || 'input', a);
      if (hint) { e.setAttribute('aria-describedby', id + '-hint'); }
      return { input: e, wrap: h('div', { class: col || 'col-sm-6' }, [h('label', { class: 'form-label', for: id, text: label }), e, hint ? h('div', { class: 'form-text', id: id + '-hint', text: hint }) : null]) };
    }
    function chk(id, label, hint) {
      var c = checkbox(label, false, id);
      if (hint) { c.setAttribute('aria-describedby', id + '-hint'); }
      return { input: c, wrap: h('div', { class: 'col-12' }, [h('div', { class: 'form-check' }, [c, h('label', { class: 'form-check-label', for: id, text: label }),
        h('div', { class: 'form-text', id: id + '-hint', text: hint })])]) };
    }
    var f = {
      file: fld('im-file', 'Bilddatei', { type: 'file', accept: 'image/jpeg,image/png,image/webp' }, 'JPG, PNG oder WebP, bis 15 MB, mindestens 300 Pixel breit. Das Bild wird mittig auf das Format 3:4 zugeschnitten (wie alle Produktbilder) und verkleinert.', 'col-sm-12'),
      slug: fld('im-slug', 'Kurzname (Dateiname)', { required: true, pattern: '[a-z0-9\\-]{2,60}', maxlength: '60' }, 'nur a–z, 0–9 und Bindestrich, z. B. honig-orange; später nicht mehr änderbar. Er erscheint nicht im Shop.'),
      alt: fld('im-alt', 'Alt-Text', { tag: 'textarea', rows: '2', required: true, maxlength: '300' }, 'Beschreibe, was man sieht, für Menschen, die das Bild nicht sehen (Screenreader) und als Ersatz, wenn es nicht lädt. Kurz und ohne „Bild von“, z. B. „Glas Orangenhonig mit Holzlöffel“. Dieser Text steht auch als „Motiv“ auf der Seite Bildnachweis.', 'col-sm-12'),
      author: fld('im-author', 'Urheber/in', { maxlength: '300' }, 'Wer hat das Bild gemacht? Bei eigenen Aufnahmen dein Name oder „Alma Ibérica (Eigenleistung)“.'),
      license: fld('im-license', 'Lizenz', { maxlength: '300', list: 'im-license-list' }, 'Mit Version, z. B. „CC BY 4.0“. Nicht geeignet für einen Shop sind Lizenzen mit „NC“ oder „ND“.'),
      url: fld('im-url', 'Link zur Quelle oder Lizenz', { type: 'url', maxlength: '300', pattern: 'https://.*', inputmode: 'url' }, 'Beginnt mit https://. Pflicht bei CC BY (Namensnennung mit Link).'),
      origin: fld('im-origin', 'Herkunft', { tag: 'textarea', rows: '2', maxlength: '1000' }, 'Wie ist das Bild entstanden oder woher stammt es? z. B. „Pexels (pexels.com)“, „selbst fotografiert“, „mit KI erzeugt“.'),
      ai: chk('im-ai', 'KI-generiert', 'Im Shop erscheint dann das Kennzeichen „KI-generiert“. Keine KI-Bilder von echten Personen, Marken oder Logos.'),
      open: chk('im-open', 'Herkunft noch offen', 'Nur wenn der Bildnachweis später ergänzt wird. Das Bild erscheint dann mit „[noch offen]“ auf der Seite Bildnachweis. Vorher klären, ob du es überhaupt verwenden darfst.')
    };
    var dl = h('datalist', { id: 'im-license-list' }, LICENSES.map(function (l) { return h('option', { value: l }); }));
    var preview = h('img', { class: 'pf-preview', width: '90', height: '120', alt: '' });
    var previewWrap = h('div', { class: 'col-sm-12', hidden: true }, [h('p', { class: 'form-label mb-1', text: 'So sieht das Bild im Shop aus' }), preview]);

    var title = h('span', { id: 'im-title', text: 'Neues Bild hochladen' });
    var toggle = h('button', { class: 'pf-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'im-body' }, [title, h('i', { class: 'bi bi-plus-lg', 'aria-hidden': 'true' })]);
    var submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Hochladen' });
    var cancel = btn('Abbrechen'); cancel.hidden = true;
    var body = h('div', { id: 'im-body', class: 'mt-3' }, [
      h('div', { class: 'row g-3' }, [f.file.wrap, previewWrap, f.slug.wrap, f.alt.wrap]),
      h('fieldset', { class: 'mt-3' }, [h('legend', { class: 'h6', text: 'Bildnachweis' }),
        h('p', { class: 'form-text mt-0', text: 'Pflicht für jedes Bild (siehe Seite „Bildnachweis“ im Fuß des Shops).' }),
        h('div', { class: 'row g-3' }, [f.author.wrap, f.license.wrap, f.url.wrap, f.origin.wrap, f.ai.wrap, f.open.wrap])]),
      h('div', { class: 'd-flex gap-2 mt-3' }, [submit, cancel])]);
    body.hidden = true;
    var el = h('form', { class: 'buy-box buy-box-grey', 'aria-labelledby': 'im-title' }, [h('h3', { class: 'h5 mb-0' }, [toggle]), body, dl]);
    function open(yes) { body.hidden = !yes; toggle.setAttribute('aria-expanded', String(yes)); }
    toggle.addEventListener('click', function () { open(body.hidden); });

    // Pflichtfelder des Bildnachweises entfallen nur bei „Herkunft noch offen“
    function syncOpen() { var req = !f.open.input.checked; f.author.input.required = req; f.license.input.required = req; }
    f.open.input.addEventListener('change', syncOpen);
    f.ai.input.addEventListener('change', function () {
      if (f.ai.input.checked && !f.license.input.value.trim()) { f.license.input.value = LICENSES[1]; }
      if (f.ai.input.checked && !f.origin.input.value.trim()) { f.origin.input.value = 'Mit KI erzeugt'; }
    });
    f.slug.input.addEventListener('input', function () { slugTouched = true; });
    f.alt.input.addEventListener('input', function () { if (pending) { preview.alt = f.alt.input.value; } });

    f.file.input.addEventListener('change', function () {
      pending = null; previewWrap.hidden = true;
      var file = f.file.input.files[0]; if (!file) { return; }
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { say('Bitte wähle eine Bilddatei im Format JPG, PNG oder WebP.', 'danger'); f.file.input.value = ''; return; }
      if (file.size > MAX_FILE) { say('Die Datei ist zu groß (höchstens 15 MB).', 'danger'); f.file.input.value = ''; return; }
      if (!slugTouched || !f.slug.input.value) { f.slug.input.value = slugify(file.name); slugTouched = false; }
      readImage(file).then(function (img) {
        var probe = cover(img, MAIN_W);
        if (probe.cropW < MIN_W) { throw new Error('klein'); }
        var w = Math.min(MAIN_W, Math.floor(probe.cropW / 3) * 3);   // nicht größer machen, als das Bild hergibt
        var big = cover(img, w).canvas, small = cover(img, SMALL_W).canvas;
        return Promise.all([webp(big, 0.85), webp(small, 0.85)]).then(function (b) {
          pending = { main: b[0], small: b[1] };
          preview.src = small.toDataURL('image/webp', 0.85); preview.alt = f.alt.input.value; previewWrap.hidden = false;
        });
      }).catch(function (e) {
        f.file.input.value = '';
        say(e.message === 'klein' ? 'Das Bild ist zu klein: Nach dem Zuschnitt auf 3:4 muss es mindestens 300 Pixel breit sein.'
          : e.message === 'webp' ? 'Dieser Browser kann kein WebP erzeugen. Bitte nimm einen aktuellen Browser (Chrome, Edge, Firefox, Safari 17).'
          : 'Die Datei konnte nicht als Bild gelesen werden.', 'danger');
      });
    });

    function reset() {
      editing = null; pending = null; slugTouched = false; el.reset(); previewWrap.hidden = true;
      f.file.wrap.hidden = false; f.file.input.required = true; f.slug.input.readOnly = false;
      title.textContent = 'Neues Bild hochladen'; submit.textContent = 'Hochladen'; cancel.hidden = true; syncOpen();
    }
    cancel.addEventListener('click', function () { reset(); open(false); toggle.focus(); });

    function record() {
      return {
        alt: f.alt.input.value.trim(), author: f.author.input.value.trim() || null, license: f.license.input.value.trim() || null,
        source_url: f.url.input.value.trim() || null, origin_note: f.origin.input.value.trim() || null,
        ai_generated: f.ai.input.checked, credit_open: f.open.input.checked
      };
    }
    // Regeln aus CLAUDE.md („Bilder: Herkunft und Lizenz“), vor dem Hochladen geprüft
    function licenseProblem(rec) {
      var lic = rec.license || '';
      if (/\bCC\b/i.test(lic) && /\b(NC|ND)\b/i.test(lic)) { return 'Lizenzen mit „NC“ oder „ND“ sind für einen Shop nicht geeignet. Bitte ein anderes Bild verwenden.'; }
      if (/\bCC\s*BY/i.test(lic) && (!rec.author || !rec.source_url)) { return 'Bei CC BY gehören Urheber/in und ein Link zur Quelle oder Lizenz dazu (Namensnennung).'; }
      return '';
    }

    el.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!el.reportValidity()) { return; }
      var rec = record(), problem = licenseProblem(rec);
      if (problem) { say(problem, 'danger'); return; }
      busy(submit, true);
      if (editing) {
        client.from('images').update(rec).eq('id', editing.id).select('id').then(function (x) {
          busy(submit, false);
          done(x, 'Bild „' + slugOf(editing.path) + '“ gespeichert.', function () { onSaved(); reset(); open(false); });
        });
        return;
      }
      var slug = f.slug.input.value.trim();
      if (!pending) { busy(submit, false); say('Bitte wähle zuerst eine Bilddatei.', 'danger'); f.file.input.focus(); return; }
      if (staticName(slug)) { busy(submit, false); say('Diesen Kurzname gibt es schon bei den Bildern im Projekt. Bitte wähle einen anderen.', 'danger'); f.slug.input.focus(); return; }
      say('Bild wird hochgeladen …');
      var store = client.storage.from(BUCKET), main = slug + '.webp', small = slug + '-s.webp';
      function fail(err) {
        busy(submit, false);
        var m = (err && err.message) || '';
        say(err && (String(err.statusCode) === '409' || /already exists|duplicate/i.test(m)) ? 'Diesen Kurzname gibt es schon. Bitte wähle einen anderen.' : nice(err), 'danger');
      }
      store.upload(main, pending.main, { contentType: 'image/webp', cacheControl: '31536000', upsert: false }).then(function (r1) {
        if (r1.error) { return fail(r1.error); }
        store.upload(small, pending.small, { contentType: 'image/webp', cacheControl: '31536000', upsert: false }).then(function (r2) {
          if (r2.error) { store.remove([main]); return fail(r2.error); }
          rec.path = main; rec.path_small = small;
          client.from('images').insert(rec).select('id').then(function (x) {
            busy(submit, false);
            if (x.error || !x.data || !x.data.length) { store.remove([main, small]); say(nice(x.error || { code: '42501' }), 'danger'); return; }
            say('Bild „' + slug + '“ ist hochgeladen. Du kannst es jetzt bei einem Produkt auswählen.', 'success');
            onSaved(); reset(); open(false);
          });
        });
      });
    });

    function fill(im) {
      editing = im; pending = null;
      f.file.wrap.hidden = true; f.file.input.required = false; f.slug.input.value = slugOf(im.path); f.slug.input.readOnly = true;
      f.alt.input.value = im.alt; f.author.input.value = im.author || ''; f.license.input.value = im.license || '';
      f.url.input.value = im.source_url || ''; f.origin.input.value = im.origin_note || '';
      f.ai.input.checked = im.ai_generated; f.open.input.checked = im.credit_open; syncOpen();
      preview.src = storageUrl(im.path_small || im.path); preview.alt = im.alt; previewWrap.hidden = false;
      title.textContent = 'Bild bearbeiten: ' + slugOf(im.path); submit.textContent = 'Änderungen speichern'; cancel.hidden = false;
      open(true); el.scrollIntoView({ block: 'start' }); f.alt.input.focus();
    }
    reset();
    return { el: el, fill: fill };
  }

  function adminImages() {
    var pane = $('#pane-img');
    Promise.all([
      client.from('images').select(IMG_COLS).order('created_at', { ascending: false }),
      client.from('products').select('id,name,img').not('img', 'is', null)
    ]).then(function (res) {
      if (res[0].error) { return failBox(pane, res[0].error); }
      clear(pane);
      var usedBy = {};
      (res[1].data || []).forEach(function (p) { (usedBy[p.img] = usedBy[p.img] || []).push(p.name); });
      var form = imageForm(function () { adminImages(); if (can('produkte')) { adminProducts(); } if (can('admin')) { adminLog(); } });
      pane.appendChild(form.el);
      pane.appendChild(h('p', { class: 'mt-4', text: 'Hier stehen die Bilder, die du hochgeladen hast, mit Alt-Text und Bildnachweis. Wähle sie im Reiter „Produkte“ bei einem Produkt aus. Der Bildnachweis erscheint automatisch auf der Seite „Bildnachweis“. Die Bilder, die schon im Projekt liegen, stehen dort fest und werden hier nicht angezeigt.' }));
      if (!res[0].data.length) { pane.appendChild(h('p', { text: 'Noch keine Bilder hochgeladen.' })); return; }
      pane.appendChild(table('Hochgeladene Bilder', ['Bild', 'Alt-Text', 'Bildnachweis', 'Aktion'], res[0].data.map(function (im) {
        var slug = slugOf(im.path), used = usedBy[slug] || [];
        var thumb = h('img', { class: 'pf-preview', width: '45', height: '60', alt: im.alt, loading: 'lazy' });
        thumb.src = storageUrl(im.path_small || im.path);
        var edit = btn('Bearbeiten', 'btn-primary'); edit.setAttribute('aria-label', 'Alt-Text und Bildnachweis von ' + slug + ' bearbeiten');
        edit.addEventListener('click', function () { form.fill(im); });
        var actions = [edit];
        if (!used.length) {
          var del = btn('Löschen', 'btn-dark'); del.setAttribute('aria-label', slug + ' löschen');
          del.addEventListener('click', function () {
            confirmBox('Bild löschen?', 'Das Bild „' + slug + '“ wird mit Alt-Text und Bildnachweis endgültig gelöscht. Das kann nicht rückgängig gemacht werden.', 'Ja, Bild löschen', function () {
              busy(del, true);
              client.from('images').delete().eq('id', im.id).select('id').then(function (x) {
                if (x.error || !x.data || !x.data.length) { busy(del, false); say(nice(x.error || { code: '42501' }), 'danger'); return; }
                client.storage.from(BUCKET).remove([im.path, im.path_small].filter(Boolean)).then(function () {
                  say('Bild „' + slug + '“ ist gelöscht.', 'success');
                  adminImages(); if (can('produkte')) { adminProducts(); } if (can('admin')) { adminLog(); }
                });
              });
            });
          });
          actions.push(del);
        }
        return [thumb,
          h('span', {}, [im.alt, h('br'), h('small', { class: 'text-muted', text: slug + (used.length ? ' · benutzt bei: ' + used.join(', ') : '') })]),
          h('span', {}, [im.author || '[offen]', im.ai_generated ? ' (KI-generiert)' : '', h('br'), h('small', { text: (im.license || '') + (im.credit_open ? ' · Nachweis offen' : '') })]),
          h('div', { class: 'd-flex flex-wrap flex-lg-nowrap gap-2' }, actions)];
      })));
    });
  }

  /* Stammdaten (nur Admin): Kategorien, Regionen, Rabattstufen – ein gemeinsamer Baustein */
  var CATS = {
    pane: '#pane-cat', table: 'categories', key: 'id', order: 'sort_order', caption: 'Kategorien', newTitle: 'Neue Kategorie',
    note: 'Kategorien ordnen die Produkte. Der Kurzname ist fest; neue Kategorien erscheinen erst nach einem neuen Build als Filter im Shop.',
    fields: [
      { key: 'id', label: 'Kurzname', fixed: true, required: true, pattern: '[a-z0-9\\-]{2,50}', maxlength: '50', hint: 'a–z, 0–9, Bindestrich' },
      { key: 'name', label: 'Anzeigename', required: true, maxlength: '100' },
      { key: 'sort_order', label: 'Reihenfolge', type: 'number', min: '0', max: '10000', value: '100', col: 'col-sm-2' }
    ]
  };
  var REGS = {
    pane: '#pane-reg', table: 'regions', key: 'id', order: 'name', caption: 'Regionen', newTitle: 'Neue Region',
    note: 'Herkunftsregionen; das Land eines Produkts ergibt sich aus seiner Region.',
    fields: [
      { key: 'id', label: 'Kurzname', fixed: true, required: true, pattern: '[a-z0-9\\-]{2,50}', maxlength: '50', hint: 'a–z, 0–9, Bindestrich' },
      { key: 'name', label: 'Anzeigename', required: true, maxlength: '100' },
      { key: 'country', label: 'Land', type: 'select', options: [['Portugal', 'Portugal'], ['Spanien', 'Spanien']], col: 'col-sm-2' }
    ]
  };
  var DISCS = {
    pane: '#pane-disc', table: 'discounts', key: 'id', order: 'percent', caption: 'Rabattstufen', newTitle: 'Neue Rabattstufe',
    note: 'Rabattstufen werden im Reiter „Kunden“ zugewiesen. Ändert sich eine Stufe, gilt das für künftige Bestellungen; alte Bestellungen behalten ihren Rabatt.',
    after: function () { adminCustomers(); },
    fields: [
      { key: 'name', label: 'Name', required: true, maxlength: '100', hint: 'z. B. Rabatt 20 %' },
      { key: 'percent', label: 'Prozent', type: 'number', required: true, min: '1', max: '100', col: 'col-sm-2' }
    ]
  };

  function field(f, id, value, label) {
    var e;
    if (f.type === 'select') {
      e = select(label, f.options, value);
      if (id) { e.id = id; e.removeAttribute('aria-label'); }
    } else {
      e = h('input', { class: 'form-control', id: id, type: f.type || 'text', required: f.required, pattern: f.pattern, min: f.min, max: f.max,
        step: f.type === 'number' ? '1' : null, maxlength: f.maxlength, 'aria-label': id ? null : label, 'aria-describedby': id && f.hint ? id + '-hint' : null });
      e.value = value == null ? '' : value;
    }
    return e;
  }
  function collect(fields, inputs) {
    var o = {};
    fields.forEach(function (f) {
      if (!inputs[f.key]) { return; }
      var v = inputs[f.key].value.trim();
      o[f.key] = f.type === 'number' ? Number(v) : v;
    });
    return o;
  }

  function masterData(cfg) {
    var pane = $(cfg.pane);
    var cols = [cfg.key].concat(cfg.fields.map(function (f) { return f.key; })).filter(function (k, i, a) { return a.indexOf(k) === i; });
    client.from(cfg.table).select(cols.join(',')).order(cfg.order).then(function (r) {
      if (r.error) { return failBox(pane, r.error); }
      clear(pane);
      pane.appendChild(h('p', { text: cfg.note }));
      // Formular "Neu"
      // oben ausrichten: ein Hinweis unter einem Feld verschiebt sonst die Nachbarfelder
      var ins = {}, row = h('div', { class: 'row g-3 align-items-start' });
      cfg.fields.forEach(function (f) {
        var id = cfg.table + '-new-' + f.key;
        ins[f.key] = field(f, id, f.value, f.label);
        row.appendChild(h('div', { class: f.col || 'col-sm-4' }, [h('label', { class: 'form-label', for: id, text: f.label }), ins[f.key],
          f.hint ? h('div', { class: 'form-text', id: id + '-hint', text: f.hint }) : null]));
      });
      var add = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Anlegen' });
      // unsichtbarer Platzhalter in Label-Höhe, damit der Button auf Höhe der Felder sitzt
      row.appendChild(h('div', { class: 'col-sm-auto' }, [
        h('span', { class: 'form-label d-none d-sm-block', 'aria-hidden': 'true', text: ' ' }), add]));
      var titleId = cfg.table + '-new-title';
      var form = h('form', { class: 'buy-box buy-box-grey mb-4', 'aria-labelledby': titleId }, [h('h3', { class: 'h5', id: titleId, text: cfg.newTitle }), row]);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!form.reportValidity()) { return; }
        var rec = collect(cfg.fields, ins);
        busy(add, true);
        client.from(cfg.table).insert(rec).select(cfg.key).then(function (x) {
          busy(add, false);
          done(x, '„' + rec.name + '“ angelegt.', function () { masterData(cfg); adminLog(); if (cfg.after) { cfg.after(); } });
        });
      });
      pane.appendChild(form);
      // Liste mit Bearbeiten in der Zeile
      if (!r.data.length) { pane.appendChild(h('p', { text: 'Noch keine Einträge.' })); return; }
      pane.appendChild(table(cfg.caption, cfg.fields.map(function (f) { return f.label; }).concat(['Aktion']), r.data.map(function (d) {
        var edit = {};
        var cells = cfg.fields.map(function (f) {
          if (f.fixed) { return h('code', { text: String(d[f.key]) }); }
          edit[f.key] = field(f, null, d[f.key], f.label + ' von ' + (d.name || d[cfg.key]));
          return edit[f.key];
        });
        var b = btn('Speichern');
        b.addEventListener('click', function () {
          var bad = Object.keys(edit).filter(function (k) { return !edit[k].checkValidity(); })[0];
          if (bad) { edit[bad].reportValidity(); return; }
          var patch = collect(cfg.fields, edit);
          busy(b, true);
          client.from(cfg.table).update(patch).eq(cfg.key, d[cfg.key]).select(cfg.key).then(function (x) {
            busy(b, false);
            done(x, '„' + patch.name + '“ gespeichert.', function () { adminLog(); if (cfg.after) { cfg.after(); } });
          });
        });
        return cells.concat([b]);
      })));
    });
  }

  /* Änderungsprotokoll (nur Admin): die letzten 100 Einträge */
  var TABLE_NAME = { products: 'Produkt', categories: 'Kategorie', regions: 'Region', discounts: 'Rabattstufe', reviews: 'Bewertung', images: 'Bild',
    staff_permissions: 'Mitarbeiterrecht', profiles: 'Konto', orders: 'Bestellung', events: 'Statistikdaten', chat_knowledge: 'Galo-Wissen' };
  var ACTION = { insert: 'angelegt', update: 'geändert', delete: 'gelöscht' };

  function short(v) {
    var s = v == null ? 'leer' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
    return s.length > 60 ? s.slice(0, 57) + '…' : s;
  }
  function describe(e, names) {
    if (e.action !== 'update') {
      if (e.table_name === 'events') { return 'Alle Statistikdaten gelöscht (' + Number(e.changes.anzahl || 0).toLocaleString('de-DE') + ' Ereignisse)'; }
      if (e.table_name === 'staff_permissions') { return 'Recht ' + (PERM_NAME[e.changes.permission] || e.changes.permission); }
      var label = e.changes.name || e.changes.title || e.changes.alt;   // Galo-Wissen hat einen Titel, ein Bild den Alt-Text
      return label ? '„' + short(label) + '“' : '';
    }
    return Object.keys(e.changes).map(function (k) {
      var c = e.changes[k];
      return k + ': ' + short(c.alt) + ' → ' + short(c.neu);
    }).join('; ');
  }
  function record(e, names) {
    if (e.table_name === 'staff_permissions' || e.table_name === 'profiles') {
      var id = e.record_id.split(':')[0];
      return names[id] || 'Konto ' + id.slice(0, 8);
    }
    return (e.table_name === 'orders' ? '#' : '') + e.record_id;
  }

  function adminLog() {
    if (!can('admin')) { return; }
    var pane = $('#pane-log');
    Promise.all([
      client.from('audit_log').select('id,at,actor_id,action,table_name,record_id,changes').order('at', { ascending: false }).limit(100),
      client.from('profiles').select('id,first_name,last_name'),
      client.from('audit_log').select('at').eq('table_name', 'events').eq('action', 'delete').order('at', { ascending: false })
    ]).then(function (res) {
      if (res[0].error) { return failBox(pane, res[0].error); }
      var wipes = res[2].data || [];
      var names = {};
      (res[1].data || []).forEach(function (p) { names[p.id] = personName(p); });
      clear(pane);
      // Hinweis links, Karte rechts daneben: nur das letzte Löschen der Statistikdaten, mit Datum (ohne Uhrzeit)
      var wipeCard = h('div', { class: 'buy-box buy-box-grey' }, [
        h('p', { class: 'mb-0', text: wipes.length
          ? 'Letztes Mal Statistikdaten gelöscht am ' + new Date(wipes[0].at).toLocaleDateString('de-DE', { dateStyle: 'short' })
          : 'Statistikdaten wurden noch nie gelöscht.' })]);
      pane.appendChild(h('div', { class: 'row g-3 align-items-start mb-4' }, [
        h('div', { class: 'col-md' }, [h('p', { class: 'mb-0', text: 'Die letzten 100 Änderungen von Admins und Mitarbeitern.' })]),
        h('div', { class: 'col-md-7 col-lg-6' }, [wipeCard])
      ]));
      if (!res[0].data.length) { pane.appendChild(h('p', { text: 'Noch keine Einträge.' })); return; }
      pane.appendChild(table('Änderungsprotokoll', ['Zeit', 'Wer', 'Was', 'Datensatz', 'Änderung'], res[0].data.map(function (e) {
        return [date(e.at), e.actor_id ? (names[e.actor_id] || 'Konto ' + e.actor_id.slice(0, 8)) : '(gelöschtes Konto)',
          (TABLE_NAME[e.table_name] || e.table_name) + ' ' + (ACTION[e.action] || e.action),
          record(e, names), describe(e, names)];
      }), 'table-log'));
    });
  }

  /* Statistik (nur Admin): Die Datenbank rechnet (Funktion admin_stats), hier wird nur angezeigt.
     Daten aus der Datenbank immer per textContent (Hilfe h()). Plan: implementierungsplan.md */
  var statsDays = 30, abOpen = false;   // abOpen: A/B-Test-Karte bleibt beim Neuladen der Zahlen offen
  function pct(v) { return v == null ? na() : h('span', { text: Number(v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %' }); }
  function num(v) { return Number(v || 0).toLocaleString('de-DE'); }
  var STAT_ICON = {
    'Sitzungen': 'bi-people', 'Seitenaufrufe': 'bi-eye', 'Produktansichten': 'bi-box-seam',
    'Warenkorb-Quote': 'bi-cart-plus', 'Bestellquote': 'bi-bag-check', 'Abbruch im Warenkorb': 'bi-cart-x',
    'Bestellungen': 'bi-basket2', 'Umsatz': 'bi-currency-euro stat-ico-circle', 'Meine Lieblinge': 'bi-heart', 'Suchen': 'bi-search',
    'Chat-Fragen': 'bi-chat-dots', 'Chat-Kosten': 'bi-currency-dollar stat-ico-circle',
    'Zwischenstand': 'bi-trophy', 'Aufteilung': 'bi-pie-chart', 'Datenmenge': 'bi-hourglass',
    'Gespräche': 'bi-chat-left-text', 'Galo wusste es nicht': 'bi-question-circle', 'Auffällige Fragen': 'bi-exclamation-triangle',
    'Kosten heute': 'bi-calendar-day', 'Ø Kosten je Frage': 'bi-calculator', 'Fehler und Ablehnungen': 'bi-x-octagon'
  };
  function statCard(label, value, note) {
    return h('div', { class: 'col' }, [h('div', { class: 'stat-card' }, [
      h('div', { class: 'stat-lbl' }, [
        h('i', { class: 'bi ' + (STAT_ICON[label] || 'bi-bar-chart') + ' stat-ico', 'aria-hidden': 'true' }),
        document.createTextNode(label)
      ]),
      h('div', { class: 'stat-val' }, [typeof value === 'string' ? document.createTextNode(value) : value]),
      h('div', { class: 'stat-sub', text: note })
    ])]);
  }
  function adminStats() {
    if (!can('admin')) { return; }
    var pane = $('#pane-stats');
    client.rpc('admin_stats', { p_days: statsDays }).then(function (r) {
      if (r.error) { return failBox(pane, r.error); }
      var d = r.data || {}, n = d.sessions || 0;
      clear(pane);

      // Kopf: Zeitraum, Löschen (neu laden: beim Öffnen des Reiters und beim Ändern des Zeitraums)
      var sel = select('Zeitraum', [[7, 'Letzte 7 Tage'], [30, 'Letzte 30 Tage']], statsDays);
      sel.addEventListener('change', function () { statsDays = parseInt(sel.value, 10) || 30; adminStats(); });
      var wipe = btn('Alle Statistikdaten löschen', 'btn-outline-dark');
      wipe.insertBefore(h('i', { class: 'bi bi-trash3 me-2', 'aria-hidden': 'true' }), wipe.firstChild);
      wipe.addEventListener('click', function () {
        confirmBox('Bist du dir wirklich, wirklich sicher?',
          'Alle Statistikdaten werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden. Bestellungen bleiben unberührt. Das Löschen steht danach im Protokoll.',
          'Ja, endgültig löschen', function () {
            busy(wipe, true);
            client.rpc('admin_clear_events').then(function (x) {
              busy(wipe, false);
              if (x.error) { return failBox(pane, x.error); }
              adminStats();
            });
          });
      });
      pane.appendChild(h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-4' }, [
        h('div', { class: 'stat-select' }, [sel]), wipe,
        h('a', { class: 'btn btn-black ms-lg-auto', href: 'docs/datenmodell/datenmodell.html', target: '_blank', rel: 'noopener' }, [
          h('i', { class: 'bi bi-diagram-3 me-2', 'aria-hidden': 'true' }),
          document.createTextNode('Datenmodell ansehen'),
          h('span', { class: 'visually-hidden', text: ' (öffnet in neuem Tab)' })
        ])
      ]));
      pane.appendChild(h('p', { class: 'small', text: 'Gezählt wird nur nach „Annehmen“ im Banner, ohne Namen und Adressen, höchstens 30 Tage lang. Die Zahlen zeigen Trends und Verhältnisse, keine exakte Zahl von Menschen: Wer ablehnt, einen Blocker nutzt oder den Speicher löscht, fehlt oder zählt doppelt. ' + num(d.events_total) + ' Ereignisse im Zeitraum.' }));

      // Kennzahlen
      pane.appendChild(h('h3', { class: 'h5 mt-5 mb-3', text: 'Kennzahlen' }));
      pane.appendChild(h('div', { class: 'row row-cols-2 row-cols-lg-4 g-3' }, [
        statCard('Sitzungen', num(d.sessions), 'Besuche mit Einwilligung; nach 30 Minuten Pause beginnt eine neue'),
        statCard('Seitenaufrufe', num(d.page_views), 'alle aufgerufenen Seiten'),
        statCard('Produktansichten', num(d.item_views), 'Aufrufe von Produktdetails-Seiten'),
        statCard('Warenkorb-Quote', pct(d.cart_rate), 'Besuche mit „In den Warenkorb“ (' + num(d.sessions_cart) + ' von ' + num(n) + ')'),
        statCard('Bestellquote', pct(d.purchase_rate), 'Besuche mit Bestellung (' + num(d.sessions_purchase) + ' von ' + num(n) + ')'),
        statCard('Abbruch im Warenkorb', pct(d.abandon_rate), 'Sitzungen mit Warenkorb, aber ohne Bestellung (' + num(d.sessions_abandoned) + ' von ' + num(d.sessions_cart) + ')'),
        statCard('Bestellungen', num(d.orders), 'alle Bestellungen (ohne Storno), auch von Besuchern ohne Einwilligung – darum eventuell mehr als Sitzungen'),
        statCard('Umsatz', eur(d.revenue_cents || 0), 'Summe der Bestellungen (ohne Storno), inkl. Versand')
      ]));

      // A/B-Test (einklappbar, zu Beginn zu): Tabelle + drei Karten je Test statt langer Texte.
      // Entscheidung erst bei erreichter Stichprobe; nur Quoten je Sitzung.
      var ab = d.ab || [];
      var abBox = h('section', { class: 'buy-box mt-5', 'aria-labelledby': 'stat-ab-title' });
      var abBody = h('div', { class: 'collapse acc-body' + (abOpen ? ' show' : ''), id: 'stat-ab' });
      abBody.addEventListener('show.bs.collapse', function () { abOpen = true; });
      abBody.addEventListener('hide.bs.collapse', function () { abOpen = false; });
      abBox.appendChild(h('h3', { class: 'acc-h acc-head', id: 'stat-ab-title' }, [
        h('button', { class: 'acc-toggle', type: 'button', 'data-bs-toggle': 'collapse', 'data-bs-target': '#stat-ab', 'aria-expanded': abOpen ? 'true' : 'false', 'aria-controls': 'stat-ab' }, [
          document.createTextNode('A/B-Test'), h('i', { class: 'bi bi-chevron-down acc-chev', 'aria-hidden': 'true' })
        ])
      ]));
      abBox.appendChild(abBody);
      pane.appendChild(abBox);
      if (!ab.length) { abBody.appendChild(h('p', { class: 'mb-0', text: 'Noch keine Ereignisse mit Variante im Zeitraum.' })); }
      else {
        var AB_TARGET = 1818;   // Sitzungen je Variante: Testkarte t1 (24 % → 28 %, 5 %, 80 %); mit eigenen Werten anpassen
        var tests = {};
        ab.forEach(function (r) { (tests[r.test_id] = tests[r.test_id] || {})[r.variant] = r; });
        var pt = function (v) { return v == null ? '–' : Number(v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'; };
        // Beste Variante je Test: erst wenn beide Varianten mindestens AB_MIN Sitzungen haben.
        // Entscheidung nach Hauptkennzahl Warenkorb-Quote (höher = besser), bei Gleichstand nach Bestellquote.
        var AB_MIN = 3, winner = {};
        Object.keys(tests).forEach(function (id) {
          var a = tests[id].A, b = tests[id].B;
          if (!a || !b || a.sessions < AB_MIN || b.sessions < AB_MIN) { winner[id] = null; return; }
          var d1 = Number(a.cart_rate || 0) - Number(b.cart_rate || 0);
          if (d1 === 0) { d1 = Number(a.purchase_rate || 0) - Number(b.purchase_rate || 0); }
          winner[id] = d1 > 0 ? 'A' : d1 < 0 ? 'B' : 'gleich';
        });
        var ico = function (name, text) { return h('span', { class: 'text-nowrap' }, [name ? h('i', { class: 'bi bi-' + name + ' me-1', 'aria-hidden': 'true' }) : document.createTextNode(''), document.createTextNode(text)]); };
        var heads = [['flask', 'Test'], ['signpost-split', 'Variante'], ['people', 'Besuche'], ['cart-plus', 'Mit Warenkorb'], ['bag-check', 'Mit Bestellung'], ['cart-x', 'Warenkorb verlassen']];
        var abTable = table('A/B-Test je Variante', heads.map(function (x) { return x[1]; }),
          ab.map(function (r) {
            var win = winner[r.test_id] === r.variant;
            var vcell = h('span', { class: 'text-nowrap' }, [document.createTextNode(r.variant)]);
            if (win) {
              vcell.appendChild(h('span', { class: 'badge text-bg-success ms-2' }, [
                h('i', { class: 'bi bi-trophy-fill me-1', 'aria-hidden': 'true' }), document.createTextNode('Liegt vorn')]));
            }
            return [String(r.test_id).toUpperCase(), vcell, num(r.sessions), pt(r.cart_rate) + ' (' + num(r.sessions_cart) + ')', pt(r.purchase_rate) + ' (' + num(r.sessions_purchase) + ')', pt(r.abandon_rate)];
          }));
        // Kopfzeile mit Icons (Text bleibt sichtbar, Icon nur Schmuck)
        abTable.querySelectorAll('thead th').forEach(function (th, i) {
          th.textContent = ''; th.appendChild(ico(heads[i][0], heads[i][1]));
        });
        // Gewinnerzeile hervorheben (zusätzlich zum Text-Badge, nie nur Farbe)
        abTable.querySelectorAll('tbody tr').forEach(function (tr, i) {
          if (winner[ab[i].test_id] === ab[i].variant) { tr.classList.add('table-success'); }
        });
        abBody.appendChild(abTable);
        abBody.appendChild(h('p', { class: 'small mt-2 mb-0', text: 'A = heutige Seite, B = neue Seite. Zahl in Klammern = Besuche. Mehr „Mit Warenkorb“ ist besser, weniger „Warenkorb verlassen“ ist besser; „Mit Bestellung“ darf mit B nicht sinken.' }));
        // Je Test drei Karten: Zwischenstand, Aufteilung, Datenmenge
        Object.keys(tests).forEach(function (id) {
          var a = (tests[id].A || {}).sessions || 0, b = (tests[id].B || {}).sessions || 0, total = a + b, w = winner[id];
          var off = total > 0 && Math.abs(a - total / 2) > 1.5 * Math.sqrt(total);
          var enough = a >= AB_TARGET && b >= AB_TARGET;
          var done = Math.round(Math.min(1, Math.min(a, b) / AB_TARGET) * 100);
          var cStand = statCard('Zwischenstand',
            w === null ? 'Noch offen' : w === 'gleich' ? 'Gleichstand' : 'Variante ' + w + ' vorn',
            w === null ? 'Beide Varianten brauchen mindestens ' + AB_MIN + ' Besuche. Ziel: ' + num(AB_TARGET) + ' Besuche je Variante.'
              : enough ? 'Stichprobe erreicht; ausgewertet wird erst am Ende der Laufzeit.'
              : 'Noch kein Ergebnis, die geplante Besucherzahl fehlt. Ziel: ' + num(AB_TARGET) + ' Besuche je Variante.');
          var cSplit = statCard('Aufteilung', num(a) + ' : ' + num(b),
            off ? 'Warnung: weicht deutlich von 50 : 50 ab. Fehler suchen, nicht auswerten.' : 'Besuche in A und B, unauffällig.');
          if (off) { cSplit.firstChild.classList.add('border-danger'); }
          var cData = statCard('Datenmenge', done + ' %', '');
          var bar = h('span', { class: 'funnel-fill', 'aria-hidden': 'true' }); bar.style.width = done + '%';
          var track = h('span', { class: 'funnel-track my-2', 'aria-hidden': 'true' }, [bar]);
          var dv = cData.querySelector('.stat-val'); dv.parentNode.insertBefore(track, dv.nextSibling);
          if (Object.keys(tests).length > 1) { abBody.appendChild(h('p', { class: 'fw-semibold mt-4 mb-0', text: 'Test ' + id.toUpperCase() })); }
          abBody.appendChild(h('div', { class: 'row row-cols-1 row-cols-md-3 g-3 mt-1' }, [cStand, cSplit, cData]));
        });
      }

      // Trichter
      var fcol = h('div', { class: 'col-lg-6' });
      var fcard = h('div', { class: 'buy-box buy-box-grey mt-5' });
      fcol.appendChild(fcard);
      fcard.appendChild(h('h3', { class: 'h5 mb-2', text: 'Trichter vom Besuch bis zur Bestellung' }));
      fcard.appendChild(h('p', { class: 'small', text: 'Anzahl der Sitzungen, die den Schritt erreicht haben, und ihr Anteil an allen Sitzungen.' }));
      var steps = [['Sitzungen', n], ['In den Warenkorb gelegt', d.sessions_cart], ['Warenkorb angesehen', d.sessions_viewcart],
                   ['Kasse geöffnet', d.sessions_checkout], ['Bestellung abgeschickt', d.sessions_purchase]];
      var ul = h('ul', { class: 'funnel list-unstyled' });
      steps.forEach(function (st) {
        var share = n > 0 ? Math.round((st[1] || 0) / n * 1000) / 10 : 0;
        var bar = h('span', { class: 'funnel-fill', 'aria-hidden': 'true' }); bar.style.width = share + '%';
        ul.appendChild(h('li', { class: 'funnel-row' }, [
          h('span', { class: 'funnel-lbl', text: st[0] }),
          h('span', { class: 'funnel-track', 'aria-hidden': 'true' }, [bar]),
          h('span', { class: 'funnel-num', text: num(st[1]) + (n > 0 ? ' (' + share.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %)' : '') })
        ]));
      });
      fcard.appendChild(ul);
      var scol = h('div', { class: 'col-lg-6' });
      scol.appendChild(h('h3', { class: 'h5 mt-5 mb-2', text: 'Weitere Zahlen' }));
      scol.appendChild(h('div', { class: 'row row-cols-2 g-3' }, [
        statCard('Meine Lieblinge', num(d.wishlist_adds), 'Produkte zu Meine Lieblinge hinzugefügt'),
        statCard('Suchen', num(d.searches), 'davon ohne Treffer: ' + num(d.searches_empty) + ' (Suchbegriffe werden nie gespeichert)'),
        // Chat: aus chat_usage und chat_token_usage (nicht aus den Ereignissen), alle Fragen, auch ohne Haken
        statCard('Chat-Fragen', num(d.chat_questions), 'Fragen an Galo im Zeitraum, auch ohne Haken (gezählt ohne Inhalt)')
      ]));
      pane.appendChild(h('div', { class: 'row g-4' }, [fcol, scol]));

      // Je Produkt
      pane.appendChild(h('h3', { class: 'h5 mt-5 mb-2', text: 'Zahlen je Produkt' }));
      var prods = d.products || [];
      if (!prods.length) { pane.appendChild(h('p', { text: 'Noch keine Produkt-Ereignisse im Zeitraum.' })); }
      else {
        pane.appendChild(table('Zahlen je Produkt', ['Produkt', 'Ansichten', 'In den Warenkorb (Stück)', 'Bestellt (Stück)', 'Meine Lieblinge'],
          prods.map(function (p) { return [p.name, num(p.views), num(p.added), num(p.ordered), num(p.wished)]; })));
      }
    });
  }
  /* Chat (nur Admin): Gespräche nach Sitzung, mit Kosten bei jeder Frage. Die Datenbank rechnet (Funktion
     admin_chat), hier wird nur angezeigt. Fragen stammen von BESUCHERN: nur per textContent einsetzen,
     nie als HTML. Plan: implementierungsplan-chatbot.md */
  var chatDays = 30, chatFilter = 'alle', chatSort = 'neu', chatData = null;
  var TOPIC_NAME = { produkt: 'Produkt', shop: 'Shop', galo: 'Galo', andere: 'Anderes' };

  // US-Dollar (Anthropic rechnet in Dollar ab); unter 1 $ mit bis zu 4 Nachkommastellen, sonst auf den Cent
  function usdText(v) {
    if (v == null) { return null; }
    var n = Number(v);
    return n.toLocaleString('de-DE', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 });
  }
  function usd(v) { var t = usdText(v); return t == null ? na() : h('span', { text: t }); }
  function bi(name) { return h('i', { class: 'bi bi-' + name + ' me-1', 'aria-hidden': 'true' }); }
  // Marke: immer mit Text (nie nur Farbe), das Symbol ist Schmuck
  function badge(text, cls, ic) { return h('span', { class: 'badge ' + cls + ' me-1 mb-1' }, [ic ? bi(ic) : null, text]); }
  function cut(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  // Kostenzeile je Frage: Kosten · Token ein (davon Cache) · Token aus · Modell
  function costLine(m) {
    if (m.input_tokens == null && m.output_tokens == null) { return 'Kosten: – (ohne Token-Zahlen gespeichert)'; }
    var cache = m.cache_read_tokens || 0, write = m.cache_write_tokens || 0;
    var total = (m.input_tokens || 0) + write + cache;
    var c = usdText(m.cost_usd);
    return 'Kosten: ' + (c || 'Preis unbekannt') + ' · ' + num(total) + ' Token ein' +
      (cache ? ' (davon ' + num(cache) + ' aus dem Cache)' : '') +
      (write ? ' (' + num(write) + ' neu in den Cache geschrieben)' : '') +
      ' · ' + num(m.output_tokens || 0) + ' aus' + (m.model ? ' · ' + m.model : '') + durText(m.duration_ms);
  }
  // Antwortzeit je Frage (leer bei alten Zeilen)
  function durText(ms) { return ms == null ? '' : ' · Antwortzeit: ' + (Number(ms) / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s'; }

  function chatMessage(m) {
    var marks = h('div', { class: 'mb-2' }, [
      badge('Thema: ' + (TOPIC_NAME[m.topic] || m.topic), 'text-bg-light border'),
      badge('Sprache: ' + (m.lang === 'andere' ? 'andere' : String(m.lang).toUpperCase()), 'text-bg-light border')
    ]);
    if (!m.answered) { marks.appendChild(badge('Galo wusste es nicht', 'text-bg-warning', 'question-circle')); }
    if (m.suspicious) { marks.appendChild(badge('Auffällig', 'text-bg-danger', 'exclamation-triangle')); }
    if (m.pii_removed) { marks.appendChild(badge('Persönliches entfernt', 'text-bg-light border', 'shield-check')); }
    var more = btn('Wissen dazu anlegen', m.answered ? 'btn-outline-dark' : 'btn-azulejo');
    more.addEventListener('click', function () {
      knowledgeDraft = { question: m.question, answered: m.answered };
      adminKnowledge(function (ta) { goWissen(); ta.focus({ preventScroll: true }); });
    });
    return h('div', { class: 'chat-msg' }, [
      marks,
      h('div', { class: 'chat-q' }, [h('div', { class: 'chat-lbl', text: 'Besucher fragt · ' + date(m.at) }), h('p', { class: 'chat-text', text: m.question })]),
      h('div', { class: 'chat-a' }, [h('div', { class: 'chat-lbl', text: 'Galo antwortet' }), h('p', { class: 'chat-text', text: m.answer })]),
      h('p', { class: 'chat-cost small mb-2', text: costLine(m) }),
      more
    ]);
  }

  function convMatches(c) {
    if (chatFilter === 'alle') { return true; }
    return c.messages.some(function (m) {
      if (chatFilter === 'unbeantwortet') { return !m.answered; }
      if (chatFilter === 'auffaellig') { return !!m.suspicious; }
      return m.topic === chatFilter;
    });
  }

  function drawConvs(box) {
    clear(box);
    var list = (chatData.conversations || []).filter(convMatches);
    if (chatSort === 'teuer') {
      list = list.slice().sort(function (a, b) { return Number(b.cost_usd || 0) - Number(a.cost_usd || 0); });
    }
    if (!list.length) {
      box.appendChild(h('p', { text: chatFilter === 'alle'
        ? 'Noch keine gespeicherten Gespräche im Zeitraum. Stelle im Shop-Chat ein paar Fragen mit gesetztem Haken „anonym speichern“.'
        : 'Keine Gespräche mit diesem Filter.' }));
      return;
    }
    box.appendChild(h('p', { class: 'small', text: list.length + (list.length === 1 ? ' Gespräch' : ' Gespräche') +
      ' (höchstens die letzten 200). Ein Gespräch ist eine Sitzung im Chat-Fenster; aufklappen zeigt alle Fragen und Antworten.' }));
    list.forEach(function (c, i) {
      var cid = 'chat-conv-' + i;
      var costTxt = usdText(c.cost_usd);
      var marks = h('span', { class: 'chat-conv-marks' });
      if (c.unanswered) { marks.appendChild(badge('Galo wusste es nicht (' + c.unanswered + ')', 'text-bg-warning', 'question-circle')); }
      if (c.messages.some(function (m) { return m.suspicious; })) { marks.appendChild(badge('Auffällig', 'text-bg-danger', 'exclamation-triangle')); }
      var head = h('h4', { class: 'h6 mb-0' }, [h('button', {
        class: 'chat-conv-btn', type: 'button', 'data-bs-toggle': 'collapse', 'data-bs-target': '#' + cid,
        'aria-expanded': 'false', 'aria-controls': cid
      }, [
        h('span', { class: 'chat-conv-title' }, [bi('chevron-right chat-chev'), document.createTextNode(cut((c.messages[0] || {}).question, 90))]),
        h('span', { class: 'chat-conv-meta small', text: date(c.first_at) + ' · ' + c.n + (c.n === 1 ? ' Frage' : ' Fragen') + ' · ' + (costTxt || 'Kosten –') }),
        marks
      ])]);
      box.appendChild(h('div', { class: 'chat-conv' }, [
        head,
        h('div', { id: cid, class: 'collapse' }, [h('div', { class: 'chat-conv-body' }, c.messages.map(chatMessage))])
      ]));
    });
  }

  function adminChat() {
    if (!can('admin')) { return; }
    var pane = chatParts().main;
    client.rpc('admin_chat', { p_days: chatDays }).then(function (r) {
      if (r.error) { return setupFail(pane, r.error, 'die Funktion admin_chat'); }
      chatData = r.data || {};
      var d = chatData, t = d.totals || {}, al = d.alarm || {};
      clear(pane);

      // Kopf: Zeitraum (neu laden: beim Öffnen des Reiters und beim Ändern des Zeitraums)
      var sel = select('Zeitraum', [[7, 'Letzte 7 Tage'], [30, 'Letzte 30 Tage']], chatDays);
      sel.addEventListener('change', function () { chatDays = parseInt(sel.value, 10) || 30; adminChat(); });
      var jump = btn('Zur Tabelle „Galo-Wissen“ springen', 'btn-azulejo');
      jump.addEventListener('click', goWissen);
      pane.appendChild(h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' }, [h('div', { class: 'stat-select' }, [sel]), jump]));
      pane.appendChild(h('p', { class: 'small', text: 'Hier stehen nur Fragen von Besuchern, die im Chat den Haken „anonym speichern“ gesetzt haben, höchstens 30 Tage lang. Namen, E-Mail-Adressen und Ähnliches werden vor dem Speichern automatisch entfernt; der Filter ist aber nicht perfekt, bitte nichts davon weitergeben. Die Kosten sind eine Schätzung (Token mal Preis, in US-Dollar); maßgeblich ist die Anthropic Console.' }));

      // Alarm bei ungewöhnlichem Kostenanstieg (Text, nie nur Farbe)
      if (al.active) {
        pane.appendChild(h('div', { class: 'alert alert-warning', role: 'alert' }, [bi('exclamation-triangle'),
          h('strong', { text: 'Achtung: ' }),
          document.createTextNode('Die Chat-Kosten heute (' + usdText(al.today_cost) + ') liegen deutlich über dem Schnitt der Vortage (' + usdText(al.avg_cost) +
            '). Sieh dir unten die Gespräche und die Anfragen an, und prüfe die Tageskosten in der Anthropic Console.')]));
      }

      // Kennzahlen
      var share = t.stored > 0 ? Math.round(1000 * (t.unanswered || 0) / t.stored) / 10 : null;
      var perAsk = t.api_calls > 0 && t.cost_usd != null ? Number(t.cost_usd) / t.api_calls : null;
      pane.appendChild(h('h3', { class: 'h5 mt-4 mb-3', text: 'Kennzahlen' }));
      pane.appendChild(h('div', { class: 'row row-cols-2 row-cols-lg-4 g-3' }, [
        statCard('Chat-Fragen', num(t.questions), 'alle Fragen im Zeitraum, auch ohne Haken (gezählt ohne Inhalt)'),
        statCard('Gespräche', num(t.conversations), 'mit Haken gespeichert: ' + num(t.stored) + (t.stored === 1 ? ' Frage' : ' Fragen')),
        statCard('Galo wusste es nicht', num(t.unanswered), share == null ? 'noch keine gespeicherten Fragen' : 'Anteil an den gespeicherten Fragen: ' + share.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'),
        statCard('Auffällige Fragen', num(t.suspicious), 'sehen nach einem Austricksversuch aus (nur markiert, nicht geblockt)'),
        statCard('Chat-Kosten', t.cost_usd == null ? na() : usdText(t.cost_usd), t.cost_usd == null
          ? 'Noch keine Token gezählt: Kosten gibt es erst für Fragen nach dem Update der Funktion „chat“'
          : 'alle Fragen, auch ohne Haken' + (t.cost_partial ? '; ohne Aufrufe mit unbekanntem Preis' : '') +
            '. Heute: ' + (al.today_cost == null ? '–' : usdText(al.today_cost)) + (al.avg_cost == null ? '' : ' (Schnitt der Vortage: ' + usdText(al.avg_cost) + ')')),
        statCard('Ø Antwortzeit', t.avg_ms == null ? na() : (Number(t.avg_ms) / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s',
          t.avg_ms == null ? 'noch keine gespeicherten Fragen mit Zeitmessung (nur Fragen nach dem Update der Funktion „chat“)' : 'Schnitt der mit Haken gespeicherten Fragen (' + num(t.timed) + ')'),
        statCard('Ø Kosten je Frage', perAsk == null ? na() : usdText(perAsk), 'Kosten geteilt durch die Anfragen an Claude (' + num(t.api_calls) + ')'),
        statCard('Fehler und Ablehnungen', num((t.errors || 0) + (t.refusals || 0)), num(t.errors) + ' Fehler, ' + num(t.refusals) + ' abgelehnt (Claude hat nicht geantwortet)')
      ]));

      // Gespräche mit Filter und Sortierung
      pane.appendChild(h('h3', { class: 'h5 mt-5 mb-2', text: 'Gespräche' }));
      var fsel = select('Filter', [['alle', 'Alle Fragen'], ['unbeantwortet', 'Galo wusste es nicht'], ['auffaellig', 'Auffällige Fragen'],
        ['produkt', 'Thema Produkt'], ['shop', 'Thema Shop'], ['galo', 'Thema Galo']], chatFilter);
      var ssel = select('Sortierung', [['neu', 'Neueste zuerst'], ['teuer', 'Teuerste zuerst']], chatSort);
      var box = h('div', { class: 'mt-3' });
      fsel.addEventListener('change', function () { chatFilter = fsel.value; drawConvs(box); });
      ssel.addEventListener('change', function () { chatSort = ssel.value; drawConvs(box); });
      pane.appendChild(h('div', { class: 'd-flex flex-wrap gap-2 align-items-center' }, [h('div', { class: 'stat-select' }, [fsel]), h('div', { class: 'stat-select' }, [ssel])]));
      pane.appendChild(box);
      drawConvs(box);

      // Kosten je Tag
      pane.appendChild(h('h3', { class: 'h5 mt-5 mb-2', text: 'Kosten je Tag' }));
      var days = d.daily || [];
      if (!days.length) { pane.appendChild(h('p', { text: 'Noch keine Zahlen im Zeitraum.' })); }
      else {
        pane.appendChild(table('Chat-Kosten je Tag', ['Tag', 'Fragen', 'Anfragen an Claude', 'Eingabe-Token', 'davon aus dem Cache', 'Ausgabe-Token', 'Fehler', 'Abgelehnt', 'Kosten'],
          days.map(function (x) {
            var inTotal = Number(x.input_tokens || 0) + Number(x.cache_write_tokens || 0) + Number(x.cache_read_tokens || 0);
            return [day(x.day), num(x.questions), num(x.api_calls), num(inTotal), num(x.cache_read_tokens), num(x.output_tokens), num(x.errors), num(x.refusals), usd(x.cost_usd)];
          })));
        pane.appendChild(h('p', { class: 'small', text: 'Fragen = alle Fragen des Tages, auch ohne Haken. Anfragen an Claude = abgerechnete Aufrufe, auch Fehler und Ablehnungen. Greift der Cache, steht bei „davon aus dem Cache“ eine große Zahl: Das macht die Eingabe viel billiger.' }));
      }
    });
  }

  // Der Reiter „Chat“ hat zwei Teile: oben Gespräche und Kosten, darunter die Tabelle „Galo-Wissen“.
  // showGuest() leert die Panels, darum werden die Teile bei Bedarf neu angelegt.
  function chatParts() {
    var pane = $('#pane-chat');
    var main = $('#chat-main', pane), wissen = $('#chat-wissen', pane);
    if (!main || !wissen) {
      clear(pane);
      main = h('div', { id: 'chat-main' });
      wissen = h('section', { id: 'chat-wissen', class: 'mt-5', 'aria-labelledby': 'kw-h', tabindex: '-1' });
      pane.appendChild(main); pane.appendChild(wissen);
    }
    return { main: main, wissen: wissen };
  }

  // Ladefehler verständlich anzeigen: Meistens fehlt nur das Einspielen von schema.sql und seed.sql
  function setupFail(box, err, what) {
    var code = err && err.code, msg = err && err.message ? String(err.message) : '';
    var missing = code === 'PGRST202' || code === 'PGRST205' || code === '42883' || code === '42P01';
    clear(box);
    box.appendChild(h('div', { class: 'alert alert-warning', role: 'alert' }, [
      h('strong', { text: 'Konnte nicht geladen werden. ' }),
      document.createTextNode(missing
        ? 'Die Datenbank kennt ' + what + ' noch nicht. Bitte im Supabase SQL Editor zuerst schema.sql und danach seed.sql ausführen und diese Seite neu laden (Strg + F5).'
        : code === '42501' ? 'Dafür fehlt die Berechtigung (nur Admins).' : 'Bitte lade die Seite neu. Hilft das nicht, stimmt etwas in der Datenbank nicht.'),
      h('div', { class: 'small mt-2', text: 'Technische Meldung: ' + (code || '–') + (msg ? ' · ' + msg.slice(0, 200) : '') })
    ]));
  }

  /* Galo-Wissen (nur Admin): Tabelle im Reiter „Chat“, unter den Gesprächen. Galos Wissen als Bausteine in der
     Tabelle chat_knowledge. Geschützt durch die Datenbank (Regel is_admin, Größen- und Schlüsselprüfung); jede
     Änderung steht im Reiter „Protokoll“. Galo kennt eine Änderung nach höchstens 1 Minute. Die festen Regeln
     bleiben im Code. */
  var AREA_NAME = { galo: 'Über Galo', shop: 'Über den Shop', stil: 'Ton und Länge' };
  var knowledgeDraft = null;   // Frage, von der aus „Wissen dazu anlegen“ gedrückt wurde
  var showKnowledgeRows = false;   // vorhandene Zeilen sichtbar? Standard: nein, nur „Neue Zeile“

  function adminKnowledge(after) {
    if (!can('admin')) { return; }
    var box = chatParts().wissen;
    client.from('chat_knowledge').select('id,area,title,content,active,sort_order').order('area').order('sort_order').then(function (r) {
      if (r.error) { return setupFail(box, r.error, 'die Tabelle chat_knowledge'); }
      clear(box);
      var rows = r.data || [];

      box.appendChild(h('h3', { class: 'h4 mb-2', id: 'kw-h', text: 'Galo-Wissen (Tabelle)' }));
      box.appendChild(h('p', { text: 'Hier pflegst du, was Galo weiß. Jede Zeile ist ein kurzer Fakt. Galo kennt eine Änderung nach höchstens 1 Minute; sie steht im Reiter „Protokoll“.' }));
      // Die Regeln stehen als Dialog (#kw-rules-modal in account.html); Bootstrap öffnet ihn und setzt den Fokus danach zurück
      var bar = h('div', { class: 'd-flex flex-wrap gap-2 mb-3' }, [
        h('button', { type: 'button', class: 'btn btn-outline-dark', 'data-bs-toggle': 'modal', 'data-bs-target': '#kw-rules-modal' }, [
          h('i', { class: 'bi bi-info-circle me-2', 'aria-hidden': 'true' }),
          document.createTextNode('Regeln ansehen')
        ])
      ]);
      box.appendChild(bar);

      // Auslöser: die Frage, bei der Galo es nicht wusste
      var titleStart = '';
      if (knowledgeDraft) {
        titleStart = cut(knowledgeDraft.question, 80);
        var dismiss = btn('Hinweis ausblenden');
        dismiss.addEventListener('click', function () { knowledgeDraft = null; adminKnowledge(); });
        box.appendChild(h('div', { class: 'alert alert-info', role: 'note' }, [
          h('strong', { text: 'Auslöser: ' }),
          document.createTextNode('Die Frage lautete „' + cut(knowledgeDraft.question, 200) + '“' + (knowledgeDraft.answered ? '' : ' (Galo wusste es nicht)') +
            '. Trage in der letzten Zeile ein, was Galo darauf wissen soll, nur wenn es belegt ist. '), dismiss
        ]));
      }

      // Vorhandene Zeilen sind standardmäßig ausgeblendet (sie bleiben in der Datenbank, Galo kennt sie weiter);
      // sichtbar ist nur die Zeile „Neue Zeile“. Der Knopf zeigt sie bei Bedarf an (zum Bearbeiten oder Löschen).
      if (rows.length) {
        var toggle = h('button', { class: 'btn btn-outline-dark', type: 'button', 'aria-expanded': showKnowledgeRows ? 'true' : 'false',
          text: showKnowledgeRows ? 'Vorhandene Zeilen ausblenden' : 'Vorhandene Zeilen anzeigen (' + rows.length + ')' });
        toggle.addEventListener('click', function () { showKnowledgeRows = !showKnowledgeRows; adminKnowledge(); });
        bar.appendChild(toggle);
      }

      // eine Tabellenzeile je vorhandenem Baustein
      var cells = rows.map(function (k, i) {
        var p = 'kw-' + k.id, nr = ' (Zeile ' + (i + 1) + ')';
        var title = h('input', { class: 'form-control', id: p + '-t', type: 'text', maxlength: '80', required: true, 'aria-label': 'Titel' + nr });
        title.value = k.title;
        var content = h('textarea', { class: 'form-control', id: p + '-c', rows: '4', maxlength: '1000', required: true, 'aria-label': 'Text' + nr, 'aria-describedby': p + '-n' });
        content.value = k.content;
        var count = h('div', { class: 'form-text', id: p + '-n' });
        var upd = function () { count.textContent = content.value.length + ' von 1000 Zeichen'; };
        content.addEventListener('input', upd); upd();
        var act = checkbox('Aktiv' + nr, k.active); // ohne sichtbares Wort: die Spaltenüberschrift sagt „Aktiv“, Screenreader lesen das aria-label
        var sort = h('input', { class: 'form-control', id: p + '-s', type: 'number', min: '0', max: '10000', step: '1', 'aria-label': 'Reihenfolge' + nr });
        sort.value = String(k.sort_order);
        var save = btn('Speichern', 'btn-primary');
        var del = btn('Löschen');
        save.addEventListener('click', function () {
          if (!title.checkValidity()) { title.reportValidity(); return; }
          if (!content.checkValidity()) { content.reportValidity(); return; }
          var patch = { title: title.value.trim(), content: content.value.trim(), active: act.checked, sort_order: Number(sort.value) || 0 };
          busy(save, true);
          client.from('chat_knowledge').update(patch).eq('id', k.id).select('id').then(function (x) {
            busy(save, false);
            done(x, 'Zeile „' + patch.title + '“ gespeichert. Galo kennt die Änderung nach höchstens 1 Minute.', function () { adminKnowledge(); adminLog(); });
          });
        });
        del.addEventListener('click', function () {
          if (!window.confirm('Zeile „' + k.title + '“ wirklich löschen? Sie steht danach nur noch im Protokoll.')) { return; }
          busy(del, true);
          client.from('chat_knowledge').delete().eq('id', k.id).select('id').then(function (x) {
            busy(del, false);
            done(x, 'Zeile „' + k.title + '“ gelöscht.', function () { adminKnowledge(); adminLog(); });
          });
        });
        return [
          h('div', {}, [h('span', { text: AREA_NAME[k.area] || k.area }),
            k.active ? null : h('div', { class: 'small fw-semibold', text: 'Aus: Galo kennt diese Zeile nicht' })]),
          title,
          h('div', {}, [content, count]),
          sort,
          act,
          h('div', { class: 'd-flex flex-wrap gap-2' }, [save, del])
        ];
      });

      if (!showKnowledgeRows) { cells = []; }

      // letzte Zeile: neuer Baustein
      var nArea = select('Bereich der neuen Zeile', [['shop', AREA_NAME.shop], ['galo', AREA_NAME.galo], ['stil', AREA_NAME.stil]], 'shop');
      var nTitle = h('input', { class: 'form-control', id: 'kw-new-t', type: 'text', maxlength: '80', required: true, 'aria-label': 'Titel der neuen Zeile' });
      nTitle.value = titleStart;
      var nContent = h('textarea', { class: 'form-control', id: 'kw-new-c', rows: '4', maxlength: '1000', required: true, 'aria-label': 'Text der neuen Zeile', 'aria-describedby': 'kw-new-n' });
      var nCount = h('div', { class: 'form-text', id: 'kw-new-n', text: '0 von 1000 Zeichen' });
      nContent.addEventListener('input', function () { nCount.textContent = nContent.value.length + ' von 1000 Zeichen'; });
      var nSort = h('input', { class: 'form-control', id: 'kw-new-s', type: 'number', min: '0', max: '10000', step: '1', 'aria-label': 'Reihenfolge der neuen Zeile' });
      nSort.value = '100';
      var nAdd = btn('Anlegen', 'btn-primary');
      nAdd.addEventListener('click', function () {
        if (!nTitle.checkValidity()) { nTitle.reportValidity(); return; }
        if (!nContent.checkValidity()) { nContent.reportValidity(); return; }
        var rec = { area: nArea.value, title: nTitle.value.trim(), content: nContent.value.trim(), sort_order: Number(nSort.value) || 100, active: true };
        busy(nAdd, true);
        client.from('chat_knowledge').insert(rec).select('id').then(function (x) {
          busy(nAdd, false);
          done(x, 'Zeile „' + rec.title + '“ angelegt. Galo kennt sie nach höchstens 1 Minute.', function () { knowledgeDraft = null; adminKnowledge(); adminLog(); });
        });
      });
      cells.push([
        h('div', {}, [h('span', { class: 'visually-hidden', text: 'Neue Zeile' }), nArea]),
        nTitle,
        h('div', {}, [nContent, nCount]),
        nSort,
        h('span', { text: 'Ja' }),
        nAdd
      ]);

      var tw = table('Galos Wissen: eine Zeile je Baustein, die letzte Zeile legt einen neuen an',
        ['Bereich', 'Titel (nur für dich)', 'Text (was Galo weiß)', 'Reihenfolge', 'Aktiv', 'Aktion'], cells);
      tw.querySelector('table').classList.add('kw-table');
      var trs = tw.querySelectorAll('tbody tr');
      if (showKnowledgeRows) { rows.forEach(function (k, i) { if (!k.active) { trs[i].classList.add('kw-off'); } }); }
      trs[trs.length - 1].classList.add('kw-new');
      box.appendChild(tw);
      if (!rows.length) {
        box.appendChild(h('p', { text: 'Noch keine Zeile. Ohne Zeilen nutzt Galo die eingebauten Standardtexte (wissen.ts). Lege Zeilen an oder führe seed.sql im SQL Editor aus.' }));
      }
      if (typeof after === 'function') { after(nContent); }
    });
  }

  // zur Tabelle „Galo-Wissen“ springen (ohne Wischeffekt, wenn Bewegung reduziert werden soll)
  function goWissen() {
    var s = $('#chat-wissen');
    if (!s) { return; }
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    s.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    s.focus({ preventScroll: true });
  }

  /* Anfragen (nur Admin): Kontaktanfragen aus dem Formular (Funktion admin_contact_list) und je Anfrage ein Knopf
     „Antwort vorschlagen“. Der Knopf schickt NUR die Nummer der Anfrage und die Anmeldung an die Edge Function
     draft_reply; die liest die Anfrage selbst aus der Datenbank und prüft, ob du Admin bist. Der Entwurf kommt in
     ein Textfeld, das du änderst. Es wird nichts gesendet und nichts gespeichert. Texte der Besucher und von
     Claude nur per textContent bzw. value einsetzen, nie als HTML. Plan: implementierungsplan-chatbot.md */
  var DRAFT_ERR = {
    nicht_admin: 'Dafür sind nur Admins berechtigt. Bitte melde dich mit einem Admin-Konto an.',
    herkunft: 'Diese Seite darf die Funktion nicht aufrufen (ALLOWED_ORIGINS in Supabase prüfen).',
    zu_viele: 'Zu viele Entwürfe in kurzer Zeit. Bitte warte ein paar Minuten.',
    nicht_gefunden: 'Die Anfrage gibt es nicht mehr (nach 90 Tagen wird sie gelöscht). Bitte die Liste aktualisieren.',
    konfiguration: 'Die Funktion ist nicht fertig eingerichtet (Secret ANTHROPIC_API_KEY oder ALLOWED_ORIGINS fehlt).',
    ki: 'Claude hat gerade nicht geantwortet. Bitte versuche es gleich noch einmal.',
    datenbank: 'Die Anfrage konnte nicht gelesen werden. Wurde schema.sql ausgeführt?'
  };

  function askDraft(id) {
    return client.auth.getSession().then(function (x) {
      var s = x.data && x.data.session;
      if (!s || !s.access_token) { throw new Error('nicht_admin'); }
      return fetch(CFG.url + '/functions/v1/draft_reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': CFG.key, 'Authorization': 'Bearer ' + s.access_token },
        body: JSON.stringify({ id: id })
      });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (b) {
        if (!res.ok || !b.draft) { throw new Error(b && b.error ? b.error : 'ki'); }
        return b.draft;
      });
    });
  }

  function contactCard(m, i) {
    var live = h('p', { class: 'small mb-0', role: 'status' });         // Ansage für Bildschirmleser
    var out = h('div', { class: 'mt-3' });
    var ask = btn('Antwort vorschlagen', 'btn-azulejo');
    ask.insertBefore(bi('stars'), ask.firstChild);
    var marks = h('div', { class: 'mb-2' });
    if (!m.mail_sent) { marks.appendChild(badge('E-Mail an den Shop fehlgeschlagen', 'text-bg-warning', 'exclamation-triangle')); }

    ask.addEventListener('click', function () {
      busy(ask, true);
      ask.setAttribute('aria-busy', 'true');
      clear(out);
      live.textContent = 'Claude schreibt den Entwurf …';
      askDraft(m.id).then(function (text) {
        var tid = 'draft-' + i;
        var area = h('textarea', { class: 'form-control', id: tid, rows: '10', maxlength: '3000' });
        area.value = text;
        var copy = btn('Entwurf kopieren', 'btn-outline-dark');
        copy.insertBefore(bi('clipboard'), copy.firstChild);
        copy.addEventListener('click', function () {
          var done = function () { say('Entwurf kopiert. Füge ihn in dein E-Mail-Programm ein.', 'success'); };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(area.value).then(done, function () { area.select(); say('Kopieren ging nicht automatisch. Der Text ist markiert: bitte Strg + C drücken.', 'warning'); });
          } else { area.select(); say('Der Text ist markiert: bitte Strg + C drücken.', 'warning'); }
        });
        var drop = btn('Entwurf verwerfen', 'btn-outline-dark');
        drop.addEventListener('click', function () { clear(out); live.textContent = 'Entwurf verworfen.'; ask.focus(); });
        out.appendChild(h('div', { class: 'buy-box buy-box-grey' }, [
          h('label', { class: 'form-label fw-semibold', for: tid, text: 'Antwortentwurf von Claude (bitte prüfen und ändern)' }),
          area,
          h('p', { class: 'small mt-2', text: 'Gesendet wird nichts. Prüfe jeden Satz, ersetze alle [bitte ergänzen …] und schreibe die Antwort selbst an die Adresse oben. Claude kennt weder deine Bestellungen noch deine Regeln: Zusagen und Zahlen kommen von dir.' }),
          h('div', { class: 'd-flex flex-wrap gap-2' }, [copy, drop])
        ]));
        live.textContent = 'Entwurf fertig. Das Textfeld steht unter der Anfrage.';
        area.focus({ preventScroll: false });
      }).catch(function (e) {
        var msg = DRAFT_ERR[e && e.message] || 'Der Entwurf konnte nicht erstellt werden. Bitte lade die Seite neu und versuche es noch einmal.';
        live.textContent = '';
        out.appendChild(h('div', { class: 'alert alert-warning mb-0', role: 'alert', text: msg }));
      }).then(function () { busy(ask, false); ask.removeAttribute('aria-busy'); });
    });

    return h('div', { class: 'chat-conv contact-card mb-3' }, [h('div', { class: 'chat-conv-body' }, [
      marks,
      h('div', { class: 'chat-q' }, [
        h('div', { class: 'chat-lbl', text: 'Anfrage von ' + m.name + ' · ' + date(m.created_at) }),
        h('p', { class: 'chat-text small mb-1', text: m.email }),
        h('p', { class: 'chat-text', text: m.message })
      ]),
      h('p', { class: 'mb-2' }, [ask]), live, out
    ])]);
  }

  function adminContact() {
    if (!can('admin')) { return; }
    var pane = $('#pane-contact');
    client.rpc('admin_contact_list').then(function (r) {
      if (r.error) { return setupFail(pane, r.error, 'die Funktion admin_contact_list'); }
      clear(pane);
      // Kurzer Hinweis über die volle Breite; Details stehen im Datenmodell (4.20) und in der Datenschutzseite
      pane.appendChild(h('p', { class: 'small mb-0 mw-100', text: 'Neueste zuerst, höchstens 200 aus den letzten 90 Tagen, danach werden sie gelöscht. Namen und E-Mail-Adressen echter Personen: nicht weitergeben. „Antwort vorschlagen“ schickt nur den Nachrichtentext an Anthropic (USA), ohne Name und E-Mail. Den Namen trägst du selbst ein. Gesendet wird nichts.' }));
      var list = r.data || [];
      if (!list.length) { pane.appendChild(h('p', { text: 'Noch keine Anfragen. Schicke über die Seite „Kontakt“ eine Testanfrage mit erfundenen Daten (z. B. max@example.test).' })); return; }
      pane.appendChild(h('h3', { class: 'h5 mt-4 mb-3', text: list.length + (list.length === 1 ? ' Anfrage' : ' Anfragen') }));
      list.forEach(function (m, i) { pane.appendChild(contactCard(m, i)); });
    });
  }

  var statsTab = $('#tab-stats');
  if (statsTab) { statsTab.addEventListener('shown.bs.tab', adminStats); }
  var chatTab = $('#tab-chat');
  if (chatTab) { chatTab.addEventListener('shown.bs.tab', function () { chatParts(); adminChat(); adminKnowledge(); }); }
  var contactTab = $('#tab-contact');
  if (contactTab) { contactTab.addEventListener('shown.bs.tab', adminContact); }

  /* ---------- Start und Anmelde-Wechsel ---------- */
  // Meine Lieblinge ist je Konto getrennt (alma.js, wishKey): bei Wechsel der Anmeldung einmal neu laden
  function uidOf(session) { return session && session.user ? session.user.id : null; }
  var wishUid = (function () { try { var s = JSON.parse(localStorage.getItem('ai_auth') || 'null'); return s && s.user ? s.user.id : null; } catch (e) { return null; } })();
  function render(session) {
    if (uidOf(session) !== wishUid) { location.reload(); return; }
    if (session && session.user) { showUser(session); } else { showGuest(); }
  }
  client.auth.onAuthStateChange(function (event, session) {
    // Datenbankaufrufe nicht direkt im Callback (Supabase-Hinweis), daher setTimeout
    setTimeout(function () { render(session); }, 0);
  });
  client.auth.getSession().then(function (r) { render(r.data && r.data.session); });
})();
