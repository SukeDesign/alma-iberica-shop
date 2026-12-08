/* =========================================================================
   ALMA IBÉRICA – checkout-prefill.js: Kasse mit den Daten des angemeldeten
   Kunden vorbelegen (Name, E-Mail, Straße, PLZ, Ort).
   =========================================================================
   Läuft nur auf checkout.html. Liest die bestehende Anmeldung (gleicher
   Speicherschlüssel 'ai_auth' wie account.js) und das EIGENE Profil
   (RLS erlaubt nur die eigene Zeile). Es werden nur leere Felder gefüllt,
   nichts überschrieben, was schon getippt wurde. Ohne Anmeldung passiert
   nichts (Gastbestellung bleibt wie bisher). Werte nur per .value setzen.
   ========================================================================= */
(function () {
  'use strict';
  if (document.body.getAttribute('data-page') !== 'checkout') { return; }
  var CFG = window.AI_SUPABASE;
  if (!CFG || !window.supabase || !window.supabase.createClient) { return; }

  var client = window.supabase.createClient(CFG.url, CFG.key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ai_auth' }
  });

  function fill(id, value) {
    var el = document.getElementById(id);
    if (el && value && !el.value) { el.value = value; }
  }

  client.auth.getSession().then(function (res) {
    var session = res && res.data && res.data.session;
    if (!session) { return; }
    var u = session.user;
    // Schon angemeldet: „Bereits Kunde? Anmelden“ ist überflüssig, Gast-Hinweis passt nicht mehr
    var hint = document.getElementById('login-hint');
    if (hint) { hint.hidden = true; }
    var guest = document.getElementById('guest-note');
    if (guest) {
      guest.textContent = 'Sie sind angemeldet – die Bestellung erscheint in Ihrem Konto.';
      guest.classList.add('mb-4');
    }
    fill('email', u.email || '');
    return client.from('profiles')
      .select('first_name,last_name,street,postal_code,city,role')
      .eq('id', u.id).maybeSingle().then(function (r) {
        if (r.error || !r.data) { return; }
        var p = r.data;
        fill('first-name', p.first_name);
        fill('last-name', p.last_name);
        // Im Konto steht „Straße Nr.“ in einem Feld: letzte Zahlengruppe als Hausnummer abtrennen
        var m = String(p.street || '').match(/^(.+?)\s+(\d[\w\s\-–\/]*)$/);
        fill('street', m ? m[1] : p.street);
        fill('house-no', m ? m[2].trim() : '');
        fill('zip', p.postal_code);
        fill('city', p.city);
        // Hinweis unter der Überschrift: Daten stammen aus dem Konto
        var note = document.getElementById('req-note');
        if (note && !document.getElementById('prefill-note')) {
          var s = document.createElement('span');
          s.id = 'prefill-note';
          s.textContent = ' Ihre Kontodaten wurden eingetragen – bitte prüfen Sie diese.';
          note.appendChild(s);
        }
      });
  }).catch(function () { /* Kasse funktioniert auch ohne Vorbelegung */ });
})();
