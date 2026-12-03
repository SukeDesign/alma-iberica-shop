/* =========================================================================
   ALMA IBÉRICA – account.js: Registrieren, Anmelden, Mein Konto, Verwaltung
   =========================================================================
   Läuft nur auf account.html, NACH supabase.js, supabase-config.js und alma.js.
   Das Passwort geht direkt an Supabase Auth (wird dort als Hash gespeichert),
   nie in eine eigene Tabelle. Der Publishable Key ist öffentlich; geschützt
   wird über grant + RLS in supabase/schema.sql.

   WICHTIG: Der Verwaltungsbereich wird nur ausgeblendet, wenn man kein Admin
   ist. Der eigentliche Schutz ist die Datenbank: Ein Kunde bekommt auch bei
   direktem Aufruf keine fremden Daten (RLS) und kein Ergebnis der Admin-
   Funktionen (Fehler 42501).

   Alle Texte aus der Datenbank werden nur per textContent eingesetzt (kein
   innerHTML), damit fremde Eingaben keinen Code einschleusen können.
   Spalten immer namentlich abfragen (kein select('*')).
   ========================================================================= */
(function () {
  'use strict';
  if (document.body.getAttribute('data-page') !== 'account') { return; }
  var CFG = window.AI_SUPABASE;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var statusBox = $('#acc-status');
  function say(text, kind) {
    statusBox.textContent = '';
    if (!text) { return; }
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
  function date(s) { return new Date(s).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); }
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
  function table(caption, heads, rows) {
    var t = h('table', { class: 'table table-stack align-middle' });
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
    if (c === '42501') { return 'Dafür fehlt die Berechtigung.'; }
    if (/network|fetch/i.test(m)) { return 'Keine Verbindung zur Datenbank. Bitte später erneut versuchen.'; }
    return 'Das hat nicht geklappt. Bitte versuche es erneut.';
  }

  /* ---------- Besucher: Anmelden und Registrieren ---------- */
  $('#form-login').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('button[type=submit]', e.target); busy(btn, true); say('Anmeldung läuft …');
    client.auth.signInWithPassword({ email: $('#l-mail').value.trim(), password: $('#l-pw').value }).then(function (r) {
      busy(btn, false);
      if (r.error) { say(nice(r.error), 'danger'); return; }
      $('#l-pw').value = ''; say('');
    });
  });

  $('#form-register').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('button[type=submit]', e.target); busy(btn, true); say('Konto wird erstellt …');
    client.auth.signUp({
      email: $('#r-mail').value.trim(), password: $('#r-pw').value,
      options: { data: { first_name: $('#r-first').value.trim(), last_name: $('#r-last').value.trim() } }
    }).then(function (r) {
      busy(btn, false);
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

  /* ---------- Ansicht wechseln ---------- */
  var guest = $('#acc-guest'), user = $('#acc-user'), admin = $('#acc-admin');
  var current = null;   // Nutzer-ID der geladenen Ansicht

  function showGuest() {
    current = null; guest.hidden = false; user.hidden = true; admin.hidden = true;
    $('#wishlist').hidden = false;
    ['#pane-cust', '#pane-ord', '#pane-prod', '#pane-low'].forEach(function (s) { clear($(s)); });
  }

  function showUser(session) {
    if (current === session.user.id) { return; }
    current = session.user.id;
    guest.hidden = true; user.hidden = false; admin.hidden = true;
    $('#user-mail').textContent = session.user.email || '';
    client.from('profiles')
      .select('id,first_name,last_name,street,postal_code,city,role,customer_status,discount_id,created_at')
      .eq('id', session.user.id).maybeSingle().then(function (r) {
        if (r.error || !r.data) { say('Dein Profil konnte nicht geladen werden.', 'danger'); return; }
        renderProfile(r.data);
        // Admin bestellt nicht selbst: "Meine Bestellungen" und Wunschliste ausblenden
        var isAdmin = r.data.role === 'admin';
        $('#ord-title').closest('section').hidden = isAdmin;
        $('#wishlist').hidden = isAdmin;
        if (isAdmin) { admin.hidden = false; loadAdmin(); } else { loadOrders(); }
      });
  }

  var STATUS = { neu: 'Neukunde', standard: 'Standard', premium: 'Premium', vip: 'VIP' };
  var ROLE = { kunde: 'Kunde', admin: 'Administrator' };

  function renderProfile(p) {
    $('#user-greeting').textContent = 'Hallo' + (p.first_name ? ', ' + p.first_name : '') + '!';
    $('#p-first').value = p.first_name; $('#p-last').value = p.last_name;
    $('#p-street').value = p.street; $('#p-zip').value = p.postal_code; $('#p-city').value = p.city;
    var dl = $('#user-facts'); clear(dl);
    function row(k, v) { dl.appendChild(h('dt', { text: k })); dl.appendChild(h('dd', { text: v })); }
    row('Rolle', ROLE[p.role] || p.role);
    // Admin ist kein Kunde: kein Kundenstatus, kein Rabatt
    if (p.role === 'admin') {
      row('Konto seit', new Date(p.created_at).toLocaleDateString('de-DE'));
      dl.appendChild(h('dd', { class: 'mt-2 small', text: 'Verwaltungskonto – Kundenstatus und Rabatt gelten nur für Kundenkonten.' }));
      return;
    }
    row('Kundenstatus', STATUS[p.customer_status] || p.customer_status);
    var dd = h('dd', { text: p.discount_id ? 'wird geladen …' : 'kein Rabatt' }); dl.appendChild(h('dt', { text: 'Rabatt' })); dl.appendChild(dd);
    row('Kunde seit', new Date(p.created_at).toLocaleDateString('de-DE'));
    if (p.discount_id) {
      client.from('discounts').select('name,percent').eq('id', p.discount_id).maybeSingle().then(function (r) {
        dd.textContent = r.data ? r.data.name + ' (' + r.data.percent + ' %)' : 'kein Rabatt';
      });
    }
  }

  $('#form-profile').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!e.target.reportValidity()) { return; }
    var btn = $('button[type=submit]', e.target); busy(btn, true);
    // nur diese fünf Spalten darf der Kunde ändern (Rolle, Status, Rabatt nie)
    client.from('profiles').update({
      first_name: $('#p-first').value.trim(), last_name: $('#p-last').value.trim(),
      street: $('#p-street').value.trim(), postal_code: $('#p-zip').value.trim(), city: $('#p-city').value.trim()
    }).eq('id', current).select('id').then(function (r) {
      busy(btn, false);
      if (r.error || !r.data || !r.data.length) { say(nice(r.error || {}), 'danger'); return; }
      say('Deine Daten sind gespeichert.', 'success');
      $('#user-greeting').textContent = 'Hallo' + ($('#p-first').value.trim() ? ', ' + $('#p-first').value.trim() : '') + '!';
    });
  });

  var ORDER_STATUS = { eingegangen: 'Eingegangen', versendet: 'Versendet', storniert: 'Storniert' };
  var DELIVERY = { versand: 'Versand', abholung: 'Abholung' };

  function loadOrders() {
    var box = $('#user-orders'); clear(box);
    client.from('orders').select('id,status,delivery_mode,total_cents,created_at').eq('customer_id', current)
      .order('created_at', { ascending: false }).then(function (r) {
        if (r.error) { box.appendChild(h('p', { text: 'Bestellungen konnten nicht geladen werden.' })); return; }
        if (!r.data.length) { box.appendChild(h('p', { text: 'Du hast noch keine Bestellung aufgegeben.' })); return; }
        box.appendChild(table('Meine Bestellungen', ['Nr.', 'Datum', 'Lieferart', 'Summe', 'Status'], r.data.map(function (o) {
          return ['#' + o.id, date(o.created_at), DELIVERY[o.delivery_mode] || o.delivery_mode, eur(o.total_cents), ORDER_STATUS[o.status] || o.status];
        })));
      });
  }

  /* ---------- Verwaltung (nur Admin) ---------- */
  function failBox(pane, err) {
    clear(pane); pane.appendChild(h('p', { class: 'text-danger', text: err && err.code === '42501' ? 'Dafür fehlt die Berechtigung.' : 'Konnte nicht geladen werden.' }));
  }

  function loadAdmin() { adminCustomers(); adminOrders(); adminProducts(); adminLowStock(); }

  function adminCustomers() {
    var pane = $('#pane-cust');
    Promise.all([
      client.from('profiles').select('id,first_name,last_name,role,customer_status,discount_id,created_at').order('created_at', { ascending: false }),
      client.from('discounts').select('id,name,percent').order('percent')
    ]).then(function (res) {
      if (res[0].error) { return failBox(pane, res[0].error); }
      var discounts = [['', 'kein Rabatt']].concat((res[1].data || []).map(function (d) { return [d.id, d.name + ' (' + d.percent + ' %)']; }));
      var stati = Object.keys(STATUS).map(function (k) { return [k, STATUS[k]]; });
      clear(pane);
      pane.appendChild(h('p', { text: res[0].data.length + ' Konten. Die E-Mail-Adresse liegt nur im Login-System und wird hier bewusst nicht angezeigt.' }));
      pane.appendChild(table('Kunden', ['Name', 'Rolle', 'Seit', 'Status', 'Rabatt', 'Aktion'], res[0].data.map(function (p) {
        var name = ((p.first_name + ' ' + p.last_name).trim() || '(ohne Name)');
        if (p.role === 'admin') {
          // für Admins gibt es keinen Kundenstatus und keinen Rabatt
          var na = function () { return h('span', {}, [h('span', { 'aria-hidden': 'true', text: '–' }), h('span', { class: 'visually-hidden', text: 'nicht zutreffend' })]); };
          return [name, ROLE[p.role] || p.role, new Date(p.created_at).toLocaleDateString('de-DE'), na(), na(), na()];
        }
        var st = select('Kundenstatus von ' + name, stati, p.customer_status);
        var di = select('Rabatt von ' + name, discounts, p.discount_id == null ? '' : p.discount_id);
        var b = h('button', { class: 'btn btn-outline-dark', type: 'button', text: 'Speichern' });
        b.addEventListener('click', function () {
          busy(b, true);
          client.rpc('admin_set_customer', { p_profile_id: p.id, p_status: st.value, p_discount_id: di.value === '' ? null : Number(di.value) }).then(function (r) {
            busy(b, false);
            say(r.error ? nice(r.error) : 'Gespeichert: ' + name + ' → ' + STATUS[st.value] + '.', r.error ? 'danger' : 'success');
          });
        });
        return [name, ROLE[p.role] || p.role, new Date(p.created_at).toLocaleDateString('de-DE'), st, di, b];
      })));
    });
  }

  function adminOrders() {
    var pane = $('#pane-ord');
    client.from('orders').select('id,status,delivery_mode,email,first_name,last_name,total_cents,created_at')
      .order('created_at', { ascending: false }).limit(100).then(function (r) {
        if (r.error) { return failBox(pane, r.error); }
        clear(pane);
        if (!r.data.length) { pane.appendChild(h('p', { text: 'Noch keine Bestellungen.' })); return; }
        var stati = Object.keys(ORDER_STATUS).map(function (k) { return [k, ORDER_STATUS[k]]; });
        pane.appendChild(table('Bestellungen', ['Nr.', 'Datum', 'Kunde', 'Lieferart', 'Summe', 'Status', 'Aktion'], r.data.map(function (o) {
          var st = select('Status der Bestellung ' + o.id, stati, o.status);
          var b = h('button', { class: 'btn btn-outline-dark', type: 'button', text: 'Speichern' });
          b.addEventListener('click', function () {
            busy(b, true);
            // Storno nur über die Funktion: Sie bucht den Bestand zurück (der Status-Trigger erlaubt es sonst nicht).
            var req = (st.value === 'storniert' && o.status !== 'storniert')
              ? client.rpc('admin_cancel_order', { p_order_id: o.id }).then(function (x) { return { error: x.error, data: x.error ? null : [1] }; })
              : client.from('orders').update({ status: st.value }).eq('id', o.id).select('id');
            req.then(function (x) {
              busy(b, false);
              var ok = !x.error && x.data && x.data.length;
              if (ok) { o.status = st.value; }
              say(ok ? 'Bestellung #' + o.id + ' ist jetzt „' + ORDER_STATUS[st.value] + '“.' + (st.value === 'storniert' ? ' Der Bestand wurde zurückgebucht.' : '') : nice(x.error || {}), ok ? 'success' : 'danger');
            });
          });
          return ['#' + o.id, date(o.created_at), o.first_name + ' ' + o.last_name + ' (' + o.email + ')', DELIVERY[o.delivery_mode], eur(o.total_cents), st, b];
        })));
      });
  }

  function adminProducts() {
    var pane = $('#pane-prod');
    client.from('products').select('id,name,is_bundle,active,stock,price_cents').order('name').then(function (r) {
      if (r.error) { return failBox(pane, r.error); }
      clear(pane);
      pane.appendChild(h('p', { text: 'Bestand und Sichtbarkeit pflegen. Inaktive Produkte verschwinden aus Shop und Suche. Sets haben keinen eigenen Bestand.' }));
      pane.appendChild(table('Produkte', ['Produkt', 'Preis', 'Aktiv', 'Bestand', 'Aktion'], r.data.map(function (p) {
        var act = h('input', { class: 'form-check-input', type: 'checkbox', 'aria-label': p.name + ' aktiv' }); act.checked = p.active;
        var stock = p.is_bundle ? h('span', { text: '—' }) : h('input', { class: 'form-control', type: 'number', min: '0', max: '100000', step: '1', value: p.stock, 'aria-label': 'Bestand ' + p.name });
        var b = h('button', { class: 'btn btn-outline-dark', type: 'button', text: 'Speichern' });
        b.addEventListener('click', function () {
          var patch = { active: act.checked };
          if (!p.is_bundle) {
            var n = Number(stock.value);
            if (!Number.isInteger(n) || n < 0) { say('Bestand muss eine ganze Zahl ab 0 sein.', 'danger'); return; }
            patch.stock = n;
          }
          busy(b, true);
          client.from('products').update(patch).eq('id', p.id).select('id').then(function (x) {
            busy(b, false);
            var ok = !x.error && x.data && x.data.length;
            say(ok ? p.name + ' gespeichert.' : nice(x.error || {}), ok ? 'success' : 'danger');
            if (ok) { adminLowStock(); }
          });
        });
        return [h('span', {}, [p.name, h('br'), h('small', { class: 'text-muted', text: p.id })]), eur(p.price_cents), h('div', { class: 'form-check' }, [act]), stock, b];
      })));
    });
  }

  function adminLowStock() {
    var pane = $('#pane-low');
    client.rpc('admin_low_stock').then(function (r) {
      if (r.error) { return failBox(pane, r.error); }
      clear(pane);
      if (!r.data.length) { pane.appendChild(h('p', { text: 'Nichts nachzubestellen: Alle Bestände liegen über dem Meldebestand.' })); return; }
      pane.appendChild(h('p', { text: 'Diese Produkte haben den Meldebestand erreicht oder unterschritten:' }));
      pane.appendChild(table('Nachbestell-Liste', ['Produkt', 'Bestand', 'Meldebestand'], r.data.map(function (p) {
        return [p.name, String(p.stock), String(p.reorder_level)];
      })));
    });
  }

  /* ---------- Start und Anmelde-Wechsel ---------- */
  // Wunschliste ist je Konto getrennt (alma.js, wishKey): bei Wechsel der Anmeldung einmal neu laden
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
