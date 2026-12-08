# CLAUDE.md – Alma Ibérica Online Shop

Statischer Prototyp eines Online-Shops für iberische Feinkost (Portugal/Spanien). Sprache der Inhalte: Deutsch (de-DE). Stack: HTML5, Bootstrap 5.3.3 (selbst gehostet), Vanilla JS, Python-Generator – **kein npm, kein Backend**. Alle Produktdaten sind erfundene Demo-Daten.

## Wichtigste Regel: HTML-Dateien im Stammordner sind ERZEUGT

`index.html`, `shop.html`, `product.html`, `cart.html`, `checkout.html`, `search.html`, `gifts.html`, `gutschein.html`, `account.html`, `terms.html`, `privacy.html`, `imprint.html`, `withdrawal.html`, `shipping.html`, `faq.html`, `contact.html`, `accessibility.html`, `credits.html` (Bildnachweis) werden von `build.py` überschrieben. **Änderungen nie dort machen**, sondern in `src/` bzw. `build.py`, danach neu bauen.

Ebenso erzeugt: `assets/js/products.js` (nicht von Hand ändern).

## Befehle

```bash
python build.py                       # alle Seiten + products.js neu erzeugen (Windows: python, nicht python3)
python -m http.server 8123            # lokaler Server (auch in .claude/launch.json als "alma-shop" konfiguriert)
python tools/make_images.py           # Platzhalterbilder erzeugen (braucht Pillow)
```
Die Seiten laufen auch per Doppelklick auf `index.html` (Bootstrap liegt lokal; Internet nur für die Datenbank). Es gibt keine Tests und keinen Linter. Nach dem Bauen auf die Meldung `WARN ungelöste Platzhalter` achten.

## Struktur

```
build.py                 Generator: BRAND-Konfig, PRODUCTS, Kategorien, Seiten-Meta, Statik-Seiten, FAQ
src/partials/            head.html, header.html, footer.html (auf jeder Seite)
src/pages/               Inhalt je Seite: index, shop, product, cart, checkout, search, geschenke, account
assets/css/alma.css      eigenes Theme (Tokens in :root, ca. 370 Zeilen)
assets/js/alma.js        gesamte Logik in einer IIFE (ca. 750 Zeilen)
assets/js/products.js    GENERIERT: window.AI_PRODUCTS / AI_CATS (Rückfall, solange die Datenbank nicht geantwortet hat)
assets/js/db.js          holt Name, Marke, Preis, Bestand, Kurztext und die Filterwerte (Kategorie, Region, Allergene, Bio, Traditionell, Kühlware) aus Supabase (Tabelle products, nur aktive) und überschreibt HTML/products.js
assets/js/account.js     Registrieren, Anmelden, Mein Konto, Verwaltung inkl. Tab „Statistik“ (nur account.html; Supabase Auth, eigener Client mit persistSession)
assets/js/track.js       Statistik: sendet Ereignisse nur nach „Annehmen“ an die Funktion track_event (lädt VOR alma.js); Plan: implementierungsplan.md
assets/js/supabase-config.js  Project URL + Publishable Key (öffentlich); NIE den Secret Key
assets/js/vendor/        supabase-js 2.119.0 (MIT, fest eingebunden, kein CDN) + Lizenz
assets/vendor/           Bootstrap 5.3.3 und Bootstrap Icons 1.11.3 (MIT, unverändert von jsDelivr geladen, SRI geprüft, mit Lizenz); kein CDN mehr
assets/img/              *.webp (Produkt: name.webp + name-s.webp 180×240), flags/*.svg, hero.mp4/.webm
assets/fonts/amatic/     lokal gehostete Schrift Amatic
tools/make_images.py     Platzhalterbilder (überschreibt nie echte Fotos)
docs/DOKUMENTATION.md    Design-Rationale, Komponenten, Checklisten, Handover
implementierungsplan.md  Plan der Statistik (Ziele, Kennzahlen, Messplan, Einwilligung, Datenfluss, Rollen, Tests); lebt mit dem Shop
datenmodell.md           Datenmodell der geplanten Datenbank (Tabellen, ER-Diagramm, Rollen, Beispieldaten)
docs/datenmodell/        HTML-Ansicht des Datenmodells (Diagramm, Tabellen, Legende); online: https://sukedesign.github.io/alma-iberica-shop/docs/datenmodell/datenmodell.html
```

## Wie der Build funktioniert (`build.py`)

- Pro Seite: `head + header + body + footer` werden zusammengesetzt. Der Body kommt aus `src/pages/<name>.html`; die 8 Rechts-/Info-Seiten (`STATIC`) und FAQ/Kontakt/Versand werden direkt in `static_body()` erzeugt – dort Texte/Platzhalter ändern, nicht in einer Datei.
- Platzhalter `{{...}}`: Variablen aus `BRAND` plus `title`, `description`, `canonical`, `body_class`, `extra_head`, `page`, `ld_org`, `ld_page`.
- Produktplatzhalter in Seiten: `{{cards:bestseller}}`, `{{cards:all}}`, `{{cards:related}}`, `{{cards:id1,id2}}`, `{{colcards:...}}` (mit Bootstrap-Spalte) und `{{shopcards}}` (alle, ab `BATCH`=8 versteckt für „Mehr laden“).
- Neue Seite: `meta(...)` in `build.py` eintragen + `src/pages/<name>.html` anlegen (oder in `STATIC` aufnehmen).
- Neues Produkt: Eintrag in `PRODUCTS` (Felder: id, name, brand, cat, region, price, amount, unit, rating, count, stock, badges, cool, img, bio, trad, desc, allergens, origin); Kategorie/Region ggf. in `CATS`/`REGIONS`; Bilder `assets/img/<img>.webp` und `<img>-s.webp`. Grundpreis wird aus `price/amount*1000` berechnet.
- Strukturierte Daten (JSON-LD) in `ld_for()`; Product-Schema gilt nur für das erste Produkt (Bacalhau) auf `product.html`.
- Rebranding: `BRAND` in `build.py`, `:root` in `alma.css`, Logo in `header.html` + `favicon.svg`.

## Frontend-Logik (`assets/js/alma.js`)

- Seitenspezifisches Verhalten über `<body data-page="...">`; Versandwerte über `data-free-ship`, `data-ship-cost`, `data-cool-cost` (kommen aus `BRAND`).
- Objekt `cart` ist die vorgesehene Schnittstelle zu einem echten Shopsystem. Datenquelle für Suche/Quick-View/Warenkorb ist `window.AI_PRODUCTS`.
- Browser-Speicher (localStorage, immer in try/catch): `ai_cart`, `ai_wish`, `ai_recent`, `ai_consent` (= `{stat, v: 4}`, nur die Entscheidung), `ai_mode`, `ai_staff` (Merker „Verwaltung, nicht zählen“, setzt `account.js`). sessionStorage: `ai_sid` (Sitzungsnummer der Statistik, nur nach „Annehmen“), `ai_ab` (A/B-Zuteilung, z. B. `{"t1":"B"}`, nur nach „Annehmen“).
- Produktkarten tragen `data-*`-Attribute (cat, region, price, stock, cool, bio, trad, allergens, rating), nach denen der Shop filtert.
- Bezahlung ist nur simuliert; kein Server-Code.
- **Datenbank-Anbindung (`db.js`, läuft nach `alma.js`):** Das HTML bleibt der Rückfall (Seite funktioniert auch ohne JavaScript und für Suchmaschinen), die Datenbank überschreibt Name, Marke, Preis, Bestand und Kurztext. Bis die Daten da sind und bei Ausfall ist „In den Warenkorb“ gesperrt (bei Ausfall zusätzlich Hinweis nach höchstens 5 s). Nicht aktive Produkte verschwinden aus Shop, Suche und Produktseite. Preise, Bestand und Filterwerte im HTML/`build.py` deshalb gleich halten wie in der Datenbank. Nach dem Update liest der Shop die Karten neu ein und filtert neu (Ereignis `ai:products-updated`). Noch fest im HTML: Herkunft/Zutaten/Nährwerte der Produktseite, Bewertung, Badges. **Bild:** Spalte `products.img` (Dateiname ohne Endung) überschreibt das Bild aus `build.py`; die Auswahlliste in der Verwaltung ist `window.AI_IMAGES` in `products.js` (alle Paare `name.webp` + `name-s.webp` in `assets/img`). Neue Bilder also erst ins Projekt (mit `IMAGE_CREDITS`), `python build.py`, dann in der Verwaltung wählen. Fehlt die Spalte `img` in Supabase (Fehler 42703), fragt `db.js` ohne sie ab.
- **Neue Produkte nur aus der Datenbank** (in der Verwaltung angelegt, nicht in `PRODUCTS`): `db.js` (`addNewProducts`) kopiert eine vorhandene Karte als Vorlage, füllt sie mit den Datenbankwerten (inkl. `rating`, `rating_count`, `badges`) und hängt sie an Shop-Raster, `#card-tpl` und `window.AI_PRODUCTS` an; `alma.js` baut Suche, Wunschliste und „Zuletzt angesehen“ beim Ereignis `ai:products-updated` nach. Voraussetzung: aktiv **und** Bild gewählt (sonst nicht sichtbar). Auf der Produktseite (`fillNewPdp`) werden Zutaten durch einen `[Platzhalter]` ersetzt, Nährwerte ausgeblendet, Herkunft aus `regions` geladen. Diese Produkte stehen nicht im statischen HTML (keine Suchmaschinen, kein JSON-LD); für den Dauerbetrieb trotzdem in `PRODUCTS` (`build.py`) nachtragen.
- **Spalten von `products` immer namentlich abfragen, nie `select('*')`:** Besucher dürfen `reorder_level` nicht lesen (spaltenweises `grant` in `supabase/schema.sql`), `select *` endet mit 42501.
- **Wertgutschein mit freiem Betrag (`gutschein.html`, Produkt `wertgutschein`):** Betrag 15 bis 500 €, ganze Euro (Grenzen in `alma.js` `V_MIN/V_MAX` **und** in `place_order`, `supabase/schema.sql`, gleich halten). Zwei Seiten: Vorderseite (Bild `gutschein.webp`) und Innenseite (Vorschau von Für, Von, Betrag, Nachricht ≤ 200 Zeichen). Jeder Gutschein ist eine eigene Warenkorb-Position mit `key` (Hilfsfunktion `kid()`), Menge fest 1; `place_order` bekommt je Position `amount_cents`, `voucher_to`, `voucher_from`, `voucher_message` (Spalten in `order_items`). Einzige Ausnahme von „Preis nie aus dem Browser“, darum prüft die Funktion den Bereich. Der Teaser in `gifts.html` verlinkt auf die Seite; `wertgutschein-25` ist inaktiv. **Nach Änderungen `schema.sql` und `seed.sql` im SQL Editor ausführen**, sonst schlägt die Bestellung eines Gutscheins fehl.
- **Content-Security-Policy** steht als Meta-Tag in `src/partials/head.html` (nur eigene Dateien, die Supabase-URL in `connect-src`; kein jsDelivr mehr). Neue externe Adressen dort erlauben. Ändert sich die Supabase-URL: `head.html` **und** `assets/js/supabase-config.js` anpassen, dann `python build.py`.

- **Konto und Verwaltung (`account.js`):** Registrierung/Login über Supabase Auth; der Trigger `handle_new_user` legt das Profil an (Rolle immer `kunde`). Rollen: `kunde`, `mitarbeiter`, `admin`. Admin wird man nur per SQL im SQL Editor: `update public.profiles set role = 'admin' where id = (select id from auth.users where email = '…');`. Mitarbeiter ernennt der Admin in der Verwaltung (Funktion `admin_set_staff`) und gibt Rechte aus `staff_permissions`: `produkte`, `bestand`, `bestellungen`, `bewertungen`. Nur Admin: Kunden, Mitarbeiter, Kategorien, Regionen, Rabatte, Protokoll (`audit_log`, schreiben nur Trigger). Reiter in `src/pages/account.html` tragen `data-need` (Recht oder `admin`) und werden nur ausgeblendet; der echte Schutz ist `has_permission()`/RLS/grant im Schema. `stock` hat kein Schreibrecht: Bestand nur über `staff_adjust_stock` (bzw. `place_order`/`admin_cancel_order`), neue Produkte starten mit 0. Daten aus der Datenbank nur per `textContent` einsetzen. **Kundenstatus automatisch:** `place_order` ruft `refresh_customer_status` auf (standard ab 2. Bestellung; premium ab 10 Bestellungen oder 100 € Umsatz; vip ab 100 Bestellungen oder 1.000 €; ohne Stornos, Umsatz = Warenwert nach Rabatt ohne Versand; nur aufwärts; Gäste nie). Regel in `datenmodell.md` 4.7, Schwellen als Konstanten in `schema.sql`. Testzugänge stehen in `testkonten.local.txt` (in `.gitignore`).

## Konventionen

- **Arbeitsweise (Wunsch der Nutzerin):**
  - **Prüfen:** Änderungen nicht im eingebauten Browser von Claude testen. Nach dem Bauen (`python build.py`, Meldungen lesen) einfach „FERTIG“ melden, die Nutzerin prüft im Standardbrowser. Nur wenn sie ausdrücklich darum bittet, im eingebauten Browser testen.
  - **Git:** Die Nutzerin will keine Befehle im Terminal tippen. Commit, Push und Merge nicht vorher im Text erfragen („Darf ich…?“), sondern direkt als Werkzeugaufruf (PowerShell) auslösen: Die Nutzerin gibt ihn in der Freigabe-Abfrage mit Enter frei. Commit-Nachricht auf Deutsch. Vorher kurz prüfen, dass keine Geheimnisse (Schlüssel, Passwörter, `testkonten.local.txt`, `.env`) im Commit stehen. Nie `--force` oder andere zerstörerische Git-Befehle ohne ausdrückliche Anweisung.

- **Barrierefreiheit (WCAG 2.2 AA / BFSG) ist Kernanforderung**: Tap-Ziele ≥ 44 px, Fokusring 3 px, Icons mit `aria-hidden` + sichtbarem Text, Lagerstatus nie nur über Farbe, `aria-live` für Warenkorb/Toasts, ein H1 pro Seite. Laranja `#FF4F37` nicht für Text verwenden (Kontrast); Badges nutzen `--c-laranja-badge`.
- Keine Fremd-Fonts-CDNs (DSGVO); Bootstrap und Bootstrap Icons liegen selbst gehostet in `assets/vendor/` (Update: neue Version laden, SRI-Prüfsumme der CDN-Fassung vergleichen, Dateien ersetzen).
- Rechtstexte sind `[PLATZHALTER]`; keine echten Firmen-/Personendaten eintragen, nur erfundene Testdaten.
- Sprachumschalter (DE/PT/EN/ES) im Header ist nur vorbereitet, Inhalte sind nur Deutsch.
- Keine Geheimnisse (API-Schlüssel, Passwörter) im Code; bei späterer Backend-Anbindung `.env` + `.gitignore` nutzen.
- **Statistik (Eigenbau, Tag 50):** Plan in `implementierungsplan.md`, Tabelle `events` (`datenmodell.md` 4.15), Funktionen `track_event` (eintragen, jeder) und `admin_stats` (auswerten, nur Admin) in `supabase/schema.sql`, Tab „Statistik“ in `account.html`/`account.js`. Regeln:
  - **Erst fragen, dann zählen:** Vor „Annehmen“ im Banner wird nichts gesendet und nichts gespeichert (auch kein `ai_sid`). „Ablehnen“ und „Annehmen“ bleiben gleich groß und gleich gestaltet (`btn btn-primary`), nichts vorausgewählt, kein Schließen-X; „Datenschutz-Einstellungen“ im Fuß öffnet denselben Banner. Ändert sich der Banner-Text, `v` in `ai_consent` erhöhen (alle werden neu gefragt).
  - **Ereignisse** haben Standardnamen wie bei Google Analytics (`page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `purchase`; Bonus `begin_checkout`, `add_to_wishlist`, `search`). `alma.js` meldet sie mit `track({...})` (CustomEvent `ai:track`), nur `track.js` sendet. **Neues Ereignis:** erst `implementierungsplan.md`, dann `datenmodell.md`, dann `schema.sql` (Positivliste in Tabelle und `track_event`), dann Code.
  - **Nie in Ereignissen:** Name, E-Mail, IP-Adresse, Konto-ID, Bestellnummer, Eingaben, Suchbegriffe; vom Link nur `location.pathname`. `purchase`, `view_cart` und `begin_checkout` tragen keinen Betrag und keine Artikel (sonst einer Bestellung zuordenbar). Bestellungen und Umsatz im Dashboard kommen aus `orders`/`order_items`, nicht aus `events` (Ereignisse kann jeder fälschen).
  - **Eintragen nur über `track_event`** (kein Tabellenrecht `insert`), Pfad nur aus der Positivliste der Shop-Seiten (bei neuer Seite `events_path_check` und Funktion anpassen), Speicherbremse 50 MB, 300 Ereignisse/Minute, Löschen nach 30 Tagen (`pg_cron`, dazu löscht `admin_stats` mit). Lesen nur Admin (RLS). „Alle Statistikdaten löschen“ läuft nur über `admin_clear_events()` (kein direktes `delete` auf `events`): sie löscht und schreibt eine Zeile ins `audit_log` (`table_name 'events'`, `changes.anzahl`); der Tab „Protokoll“ zeigt, wie oft und wann gelöscht wurde.
  - **A/B-Tests** (Plan und Testkarten: `implementierungsplan.md` Abschnitt 9): Das statische HTML ist immer Variante A. Nur nach „Annehmen“ würfelt `track.js` 50/50 (`ai_ab` im sessionStorage), setzt `body.ab-<test>-b`; Elemente mit `.ab-b-only` erscheinen nur in B (reines CSS, `alma.css`). Jedes Ereignis trägt `test_id` und `variant`; `track_event` nimmt nur Tests aus seiner Positivliste an (derzeit `t1`, muss zu `TEST` in `track.js` passen) und verwirft sonst das ganze Ereignis. Laufender Test `t1` „Versand beim Preis“: B zeigt zusätzlich „Standardversand frei ab 69 €“ (Produktseite als Satzende; Produktkarten als Lieferwagen-Icon in der Preiszeile, nicht bei Kühlware, weil dort der Kühlaufschlag bleibt); „zzgl. Versand“ bleibt in beiden stehen (Preisangabe). Der Warenkorbtext nennt bei Kühlware den Kühlversand getrennt (gilt für A und B). Hauptkennzahl Warenkorb-Quote, Leitplanke Bestellquote. **Ein Test zur Zeit, Laufzeit höchstens 4 Wochen** (Speicherdauer 30 Tage), A und B während des Tests nicht ändern, vor dem Start einmal die Statistik löschen, danach nicht mehr. Kein Umsatz je Variante. Nach dem Test: Nummer in `track_event` und `TEST` entfernen, Klasse/Texte aus HTML und CSS nehmen, `ai_ab` nicht mehr schreiben. Neuer Test: erst Testkarte im Plan, dann Positivliste.
  - **Verwaltung wird nicht gezählt** (`ai_staff`). Testdaten vor dem Livegang im Tab „Statistik“ löschen. Die Datenschutzseite (`build.py`, Abschnitt `#statistik`) muss zur Technik passen.
- **Bezahlung (Stripe Checkout, nur Testmodus):** Plan in `datenmodell.md` 4.10b. Ablauf: `place_order` (Status `offen`, liefert `pay_token`) → Edge Function `create_checkout` (`supabase/functions/`, liest Preise aus der Datenbank, legt die Stripe-Sitzung an) → Weiterleitung zu Stripe → Edge Function `stripe_webhook` ruft `payment_mark_paid` / `payment_release` (nur `service_role`). Unbezahlte Bestellungen gibt `payment_expire_stale` (pg_cron alle 10 Minuten) nach 45 Minuten frei. Regeln:
  - **Secrets nur in Supabase** (Edge Functions > Secrets): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITE_URL`, `ALLOWED_ORIGINS`. Nie in Code, Repository oder Chat. Beide Funktionen laufen mit „Verify JWT“ **aus** (Schutz: `pay_token` bzw. Webhook-Signatur). Funktionsnamen exakt `create_checkout` und `stripe_webhook` (die Kasse ruft `/functions/v1/create_checkout`).
  - Kartendaten sehen Shop und Datenbank nie. Zahlarten stellt man im Stripe-Dashboard ein (aktiv: Karten, Google Pay, PayPal); die Datenbank erlaubt nur `card`, `paypal`, `sepa_debit`.
  - `service_role` braucht ausdrückliche Tabellenrechte (`schema.sql`, Abschnitt 5), sonst „permission denied for table orders“. `pay_token` und `checkout_session_id` sind für Kunden nicht lesbar; `orders` immer mit Spaltenliste abfragen (`ORDER_COLS`).
  - sessionStorage `ai_pay` = offene Bestellung `{id, token}` nur für „Zahlung erneut versuchen“; nach Zahlung gelöscht.
  - Testen: `python -m http.server 8123` (`SITE_URL` zeigt darauf), Testkarte 4242 4242 4242 4242. Vor dem Livegang: Testkarten-Hinweis in `src/pages/checkout.html` entfernen, Live-Schlüssel, Datenschutz und AV-Vertrag mit Stripe prüfen.
- **Kontaktformular (`contact.html`, Edge Function `send_contact`):** Der Browser schickt `{name, email, message, website}` an `/functions/v1/send_contact`; die Funktion (`supabase/functions/send_contact/`) prüft Pflichtfelder/Längen, Honeypot (`website`, unsichtbar), Herkunft (`ALLOWED_ORIGINS`) und bremst auf 5 Nachrichten je 10 Minuten und Absender, dann sendet sie über Resend eine E-Mail (Reply-To = Besucher). **Secrets nur in Supabase** (Edge Functions > Secrets): `RESEND_API_KEY`, `CONTACT_TO` (Empfänger, steht nirgends im Code oder in der Webseite), `CONTACT_FROM`, `ALLOWED_ORIGINS`. „Verify JWT“ **aus**. Nichts wird in der Datenbank gespeichert. Der Test-Absender `onboarding@resend.dev` sendet nur an die E-Mail des Resend-Kontos; für andere Empfänger eigene Domain bei Resend bestätigen. Datenschutzseite (`#kontaktformular-daten`) nennt Resend, Platzhalter für AV-Vertrag prüfen.
- **Datenmodell:** Änderungen am Datenmodell erst in `datenmodell.md`, dann in Datenbank und Code umsetzen. Danach die HTML-Ansicht `docs/datenmodell/datenmodell.html` angleichen (sie ist von Hand/Skript erzeugt, nicht von `build.py`). Geld in Cent, Zeit mit Zeitzone, keine Passwörter in Tabellen.
- Das Projekt ist ein Git-Repository (Branch `main`, GitHub: sukedesign/alma-iberica-shop) – Arbeitsstände regelmäßig committen; Commit und Push löse ich als Werkzeugaufruf aus, die Nutzerin gibt sie mit Enter frei (siehe „Arbeitsweise“), nach Prüfung auf Geheimnisse.
- **Datenbank (Supabase):** `supabase/schema.sql` und `supabase/seed.sql` entstehen aus `datenmodell.md` und laufen im SQL Editor (beide Dateien dürfen mehrfach laufen). Der Publishable Key (`sb_publishable_…`) darf in die Website (`assets/js/supabase-config.js`), der Secret Key (`sb_secret_…`) und das Datenbank-Passwort nie in Code, Repository, Browser oder Chat. Es gibt keine `.env` für die Website; ein Secret Key gehört gar nicht ins Projekt.

## Bilder: Herkunft und Lizenz

- **Jedes Bild in `assets/img` braucht einen Eintrag in `IMAGE_CREDITS` (`build.py`)** – Motiv, Herkunft, Urheber, Lizenz, Link. Daraus entsteht die Seite `credits.html` („Bildnachweis“, im Fuß jeder Seite verlinkt). `python build.py` warnt bei `Bilder ohne Eintrag` und bei offenen Einträgen.
- Neue Bilder nur mit **geklärter Lizenz**: eigene Aufnahme, selbst erzeugt, Pexels/Unsplash/Pixabay (Lizenz-Seite prüfen) oder Creative Commons. Nicht verwenden: Bilder aus Google-Suche, fremden Shops oder Social Media; „Quelle unbekannt“ gilt als nicht verwendbar.
- **CC BY (und BY-SA) verlangt Namensnennung im Shop**: Urheber, Titel, Lizenz (mit Version) und Link zur Quelle/Lizenz im Eintrag angeben – der Build warnt, wenn Urheber oder Link fehlen. Bei BY-SA zusätzlich die Lizenzfolgen für Bearbeitungen beachten; Lizenzen mit „NC“ oder „ND“ sind für einen Shop nicht geeignet.
- **KI-generierte Bilder** in `AI_IMGS` (`build.py`) eintragen (zeigt das Badge „KI-generiert“) und im Nachweis das Werkzeug nennen. Keine KI-Bilder von echten Personen, Marken oder Logos.
- **Pexels-Regeln (Slider-Bilder und künftige Pexels-Downloads):** Nutzung auf der Website ist frei, aber nicht erlaubt sind: erkennbare Personen in schlechtem Licht zeigen; eine Empfehlung durch abgebildete Personen oder Marken andeuten; unveränderte Kopien verkaufen; Weitergabe auf anderen Stock- oder Wallpaper-Plattformen; Nutzung als Teil einer Marke (Logo, Favicon, Siegel). Folgen: Bilder mit gut lesbaren Fremdmarken (z. B. Burmester-Port, Espinheira-Ginja; ein solches Slider-Bild wurde bereits entfernt) ersetzen oder so zuschneiden, dass Etiketten nicht erkennbar sind; keine Pexels-Bilder als Produkt, Druck oder Poster; wird das Theme verkauft oder als Paket verteilt, Pexels-Bilder durch Platzhalter ersetzen.
- Beim Bearbeiten (zuschneiden, `-s`-Variante, WebP) den Nachweis des Originals übernehmen; Größenvarianten (`name.webp`, `name-s.webp`) teilen sich einen Eintrag.
- Herkunft nie raten oder erfinden: Ist sie unklar, Eintrag mit `offen=True` und Platzhalter in `[ ]` anlegen und nachfragen. Ungenutzte Bilder nicht liegen lassen, sondern löschen.
- Immer sinnvollen Alt-Text vergeben; reine Dekoration mit `alt=""`. Keine echten Personen auf Bildern (Datenschutz/Recht am eigenen Bild).

## Bekannte Grenzen

Warenkorb/Wunschliste nur im Browser, Filter „Marke“ kennt 4 Beispielmarken, Geschenk-Konfigurator nur Teaser, Produktbilder für Rioja, Portwein, Jamón, Manchego, Sardinen, Kaffee, Ginja (nutzt `portwein`) sowie Hero/Teaser sind Platzhalter. Details: `docs/DOKUMENTATION.md`.
