# Implementierungsplan: Statistik im Alma-Ibérica-Shop

Stand: 04.12.2026 · Grundlage: Tag 49 „Webanalyse im Shop“ (Folien 29 bis 34), Aufgabe Tag 50.
Werkzeug: **Eigenbau** mit der eigenen Supabase-Datenbank (Entscheidung per Bewertungsmatrix, Tag 49, Folie 17).
Alle Daten im Shop sind erfunden. Keine Rechtsberatung.

Der Plan lebt: Jede Änderung an Shop oder Messung wird zuerst hier eingetragen, dann in `datenmodell.md`, dann in SQL und Code, und danach getestet.

---

## 1. Ziele und Fragen

**Ziel:** Mehr Demo-Bestellungen im Shop.

Fragen, die die Statistik beantworten soll:

1. Wie viele Besuche (Sitzungen) hat der Shop, und wie viele Seiten werden aufgerufen?
2. Welche Produkte werden oft angesehen, aber selten in den Warenkorb gelegt oder bestellt?
3. Wo steigen Besucher aus: vor dem Warenkorb, im Warenkorb oder an der Kasse?
4. Wie viel Umsatz bringen die Demo-Bestellungen?
5. (Bonus) Wird die Wunschliste genutzt? Finden Besucher über die Suche etwas?

## 2. Kennzahlen

Alle Quoten werden **je Sitzung** gerechnet und nennen ihre Grundlage („Anteil wovon?“).

| Kennzahl | Formel | Beantwortet Frage |
|---|---|---|
| Sitzungen | Anzahl verschiedener Sitzungsnummern | 1 |
| Seitenaufrufe | Anzahl `page_view` | 1 |
| Produktansichten | Anzahl `view_item` | 2 |
| **Warenkorb-Quote** | Sitzungen mit `add_to_cart` ÷ alle Sitzungen | 3 |
| **Bestellquote** | Sitzungen mit `purchase` ÷ alle Sitzungen | 3 |
| **Abbruch im Warenkorb** | Sitzungen mit `add_to_cart`, aber ohne `purchase` ÷ Sitzungen mit `add_to_cart` | 3 |
| Demo-Bestellungen | Anzahl Zeilen in `orders` (nicht storniert), **nicht** aus den Ereignissen | 4 |
| Demo-Umsatz | Summe `total_cents` aus `orders` (nicht storniert), **nicht** aus den Ereignissen | 4 |
| je Produkt | Ansichten und in den Warenkorb gelegt (Stück) aus `events`, bestellt (Stück) aus `order_items` | 2 |
| (Bonus) Kasse geöffnet | Sitzungen mit `begin_checkout` | 3 |
| (Bonus) Wunschliste | Anzahl `add_to_wishlist` | 5 |
| (Bonus) Suchen | Anzahl `search`, davon ohne Treffer | 5 |
| (Bonus) Chat-Fragen | Summe `chat_usage.calls` im Zeitraum: **alle** Fragen an Galo, auch ohne Haken, gezählt ohne Inhalt; **nicht** aus `events` | 5 |
| (Bonus) Chat-Kosten | Summe der Kosten aus `chat_token_usage` im Zeitraum (Token mal Preis in US-Dollar, Funktion `chat_cost_usd`); **nicht** aus `events`; Schätzung, maßgeblich ist die Anthropic Console | 5 |

Die beiden Chat-Karten stehen im Tab „Statistik“ im Abschnitt „Weitere Zahlen“ neben „Suchen“ und folgen dem gewählten Zeitraum (7 oder 30 Tage). Der Chat erzeugt keine Statistik-Ereignisse und braucht keine Einwilligung im Banner; seine Zahlen kommen aus den Chat-Tabellen (`implementierungsplan-chatbot.md`). Einzelheiten zu Gesprächen und Kosten je Frage stehen im Tab „Chat“.

**Trichter:** Sitzungen → In den Warenkorb gelegt → Warenkorb angesehen → Kasse geöffnet → Demo-Bestellung.

**Warum Umsatz und Bestellungen aus `orders` kommen:** Das Ereignis `purchase` kann jeder mit der Funktion `track_event` senden und damit fälschen (z. B. 100.000 € Umsatz). Echte Bestellungen stehen nur in `orders`, die nur `place_order` füllt. Die Ereignisse dienen nur für den Trichter und die Quoten je Sitzung.

Zum Vergleich: Im Schnitt werden etwa 70 % der Warenkörbe nicht bestellt (Baymard Institute).

## 3. Messplan

Namen wie die empfohlenen Ereignisse von Google Analytics für Onlineverkäufe. So bleibt ein späterer Wechsel des Werkzeugs möglich.
Jedes Ereignis bekommt automatisch: Zeitpunkt (mit Zeitzone), Sitzungsnummer und Pfad der Seite.

| Ereignis | Auslöser (wann gezählt wird) | Details | Frage |
|---|---|---|---|
| `page_view` | jede Seite, nach dem Laden (und einmal direkt nach „Annehmen“) | nur der Pfad, z. B. `/product.html` | 1 |
| `view_item` | Produktseite ist geladen und das Produkt ist bekannt | `product_id`, Preis in Cent | 2 |
| `add_to_cart` | Artikel liegt wirklich im Warenkorb (`cart.add`) oder Menge wurde erhöht | `product_id`, Menge, Wert in Cent | 2, 3 |
| `remove_from_cart` | Artikel entfernt (`cart.remove`) oder Menge verringert | `product_id`, Menge, Wert in Cent | 3 |
| `view_cart` | Seite `cart.html` geladen oder Seitenwarenkorb geöffnet | keine (nur Pfad) | 3 |
| `purchase` | Demo-Bestellung von der Datenbank bestätigt (`place_order` erfolgreich) | **keine** (kein Betrag, keine Artikel) | 3 |
| `begin_checkout` (Bonus) | Seite `checkout.html` geladen, Warenkorb nicht leer | keine (nur Pfad) | 3 |
| `add_to_wishlist` (Bonus) | Produkt auf die Wunschliste gelegt | `product_id` | 5 |
| `search` (Bonus) | Suche abgeschickt | nur `has_results` (ja/nein), **nie der Suchbegriff** | 5 |

Bewusst **nicht** gezählt:
- Geschenkkörbe (`x-…`): keine echten Produkte, die Bestellung lehnt sie ab.
- Leeren des Warenkorbs nach der Bestellung: Das ist kein „Entfernen“.
- Bestellnummer, Betrag und Artikel beim `purchase`: Zeitpunkt, Betrag und Artikel würden das Ereignis eindeutig einer Bestellung mit Name und E-Mail zuordnen, und über die Sitzungsnummer hinge der ganze Klickverlauf daran. Deshalb trägt `purchase` nur den Pfad; Summe und Artikel stehen nur in `orders` und `order_items`.
- Betrag und Menge auch bei `view_cart` und `begin_checkout`: Der Warenkorbwert wäre fast die Bestellsumme.

**Erlaubte Pfade:** Die Datenbank nimmt nur die echten Seiten des Shops an (`/`, `/index.html`, `/shop.html`, `/product.html`, `/cart.html`, `/checkout.html` usw., auf GitHub Pages mit dem Präfix `/alma-iberica-shop`). Freier Text im Pfad wird verworfen.

**Nie in Ereignissen:** Name, E-Mail-Adresse, IP-Adresse, Konto-ID, Bestellnummer, Eingaben (auch kein Suchbegriff), Abfrageteil der Adresse (`?…`).

## 4. Einwilligung

- Rechtsgrundlage: § 25 Abs. 1 TDDDG (Speichern auf dem Gerät nur mit Einwilligung), Art. 6 Abs. 1 lit. a DSGVO.
- **Banner beim ersten Besuch:** Frage „Darf Alma Ibérica mitzählen und Chat-Fragen speichern?“ (seit 15.12.2026, Version 5). Darunter steht kurz, was gezählt wird (ohne Namen und Adresse) und dass Chat-Fragen 30 Tage als Text gespeichert werden (nie Aufnahmen), wie man die Entscheidung ändert, mit Link zur Datenschutzerklärung. Alles Weitere (A/B-Tests, Speicherort Supabase Frankfurt, wer die Daten sieht, 30 Tage) steht in der Datenschutzerklärung, Abschnitt „Statistik“ (zweite Ebene).
- Zwei Buttons **„Ablehnen“** und **„Annehmen“**, gleich groß und gleich gestaltet, auf der ersten Ebene. Nichts ist vorausgewählt, und es gibt kein Schließen-X.
- **Vorher nichts:** Bis zur Entscheidung wird nichts gesendet und keine Sitzungsnummer gespeichert.
- **Widerruf:** „Datenschutz-Einstellungen“ im Fuß jeder Seite öffnet denselben Banner. Danach wird sofort nichts mehr gezählt, und die Sitzungsnummer wird gelöscht.
- Gespeichert wird nur die Entscheidung (`ai_consent` = `{stat: true/false, v: 5}`), ohne Kennung. Das ist unbedingt erforderlich, damit der Banner nicht bei jedem Aufruf neu erscheint.
- **Datenschutzseite:** Der Abschnitt „Statistik“ beschreibt genau diese Technik. Der Rest der Seite bleibt `[PLATZHALTER]`.

## 5. Datenfluss

| | Browser | → | Datenbank | → | Auswertung |
|---|---|---|---|---|---|
| **Mit Ja** | `track.js` sendet das Ereignis | → | Funktion `track_event` prüft und schreibt in Tabelle `events` (Supabase, Region Frankfurt) | → | Funktion `admin_stats` rechnet; Tab „Statistik“ nur für den Admin |
| **Mit Nein** | nichts | → | nichts | → | nichts im Dashboard |

- **Wo:** Supabase-Datenbank in Frankfurt. Supabase ist Auftragsverarbeiter (Art. 28 DSGVO).
- **Wie lange:** 30 Tage. Ein täglicher Aufräum-Job der Datenbank (`pg_cron`, 03:15 Uhr) löscht ältere Zeilen. Das Dashboard liest ohnehin höchstens 30 Tage.
- **Was:** Ereignisname, Zeitpunkt, zufällige Sitzungsnummer, Pfad (nur echte Shop-Seiten), bei Produkt-Ereignissen Produkt, Menge und Wert in Cent, bei der Suche Treffer ja/nein.
- **Schutz vor Missbrauch:** Eintragen kann jeder, deshalb prüft `track_event` jeden Wert und nimmt höchstens 60 Ereignisse je Sitzung und 300 je Minute insgesamt an. Ist die Tabelle größer als 50 MB, nimmt sie nichts mehr an (der Shop läuft weiter). Nur aktive Produkte werden gezählt. Fehler beim Senden ignoriert `track.js`.
- **IP-Adresse:** Supabase verarbeitet sie technisch für die Sicherheit (z. B. Begrenzung von Anmeldungen). In die Tabelle `events` kommt sie nicht.

Im Browser:

| Schlüssel | Inhalt | Wann |
|---|---|---|
| `ai_cart` (localStorage) | Warenkorb | sobald etwas hineingelegt wird (unbedingt erforderlich) |
| `ai_consent` (localStorage) | Entscheidung im Banner, ohne Kennung | nach Klick auf Ablehnen oder Annehmen |
| `ai_sid` | zufällige Sitzungsnummer + Zeit der letzten Aktivität, im **sessionStorage** (nur dieser Tab, weg beim Schließen) | **nur nach „Annehmen“**; beim Widerruf gelöscht |
| `ai_staff` (localStorage) | Merker „Verwaltung, nicht zählen“ | nur bei angemeldeten Admins/Mitarbeitern; beim Abmelden gelöscht |

**Sitzung:** Sie beginnt mit dem ersten Ereignis nach dem Ja und endet nach 30 Minuten ohne Aktivität oder mit dem Schließen des Tabs. Danach gibt es eine neue zufällige Nummer. Die Nummer bleibt bewusst nicht über mehrere Besuche gleich (sessionStorage statt localStorage), sonst ließe sich ein Verlauf über Tage verfolgen.

**Bekannte Restgenauigkeit:** Der Zeitpunkt eines `purchase`-Ereignisses ist sekundengenau und liegt nah an `orders.created_at`. Ein Admin, der beides sieht, könnte Ereignis und Bestellung vermuten. Das ist beim Eigenbau mit nur einem Admin hinzunehmen; es steht in der Datenschutzseite.

## 6. Rollen und Rechte

So wenig Zugriff wie nötig (Art. 25 Abs. 2 DSGVO).

| Rolle | Darf |
|---|---|
| Besucher (ohne Login) | entscheidet über die Einwilligung; trägt Ereignisse nur über die Funktion `track_event` ein; kann nichts lesen oder löschen |
| Kunde | wie Besucher; sieht keine Statistik |
| Mitarbeiter | sieht keine Statistik; wird nicht gezählt |
| Admin | liest die Statistik (Tab „Statistik“), darf alle Ereignisse löschen (Testdaten); wird nicht gezählt |

Technik in der Datenbank:
- Kein Tabellenrecht `insert` für Besucher. Eintragen geht nur über die Funktion `track_event` (wie bei `place_order`).
- `select` und `delete` nur für angemeldete Nutzer, dazu Row Level Security: nur `is_admin()`.
- `admin_stats` prüft selbst, ob der Aufrufer Admin ist.
- Der Reiter „Statistik“ trägt `data-need="admin"`. Das blendet nur aus, geschützt wird in der Datenbank.

## 7. Umsetzung (Reihenfolge, nach jedem Schritt testen und committen)

1. Dieser Plan (`implementierungsplan.md`).
2. Datenmodell: `datenmodell.md` und `docs/datenmodell/datenmodell.html` um die Tabelle `events` ergänzen.
3. SQL in `supabase/schema.sql`: Tabelle, `track_event`, `admin_stats`, Rechte, RLS, Aufräum-Job. Wie ein Angreifer prüfen, dann im SQL Editor ausführen.
4. Bootstrap selbst hosten (`assets/vendor/bootstrap/`), jsDelivr aus der CSP entfernen.
5. Neuer Banner mit „Ablehnen“ und „Annehmen“, Widerruf über „Datenschutz-Einstellungen“.
6. `assets/js/track.js` und die Auslöser in `alma.js`. Admin und Mitarbeiter werden nicht gezählt.
7. Tab „Statistik“: Kennzahlen, Trichter, Tabelle je Produkt, Testdaten löschen.
8. Datenschutzseite (Abschnitt Statistik), `CLAUDE.md`, `docs/DOKUMENTATION.md`.
9. Bonus-Ereignisse `begin_checkout`, `add_to_wishlist`, `search`.

**Einstellungen:**

| Stellschraube | Wert |
|---|---|
| Ereignisse | 6 Pflicht + 3 Bonus (Messplan oben) |
| Speicherdauer | 30 Tage |
| Sitzung | endet nach 30 Minuten ohne Aktivität |
| Zeit, Geld | `timestamptz` (mit Zeitzone), Euro in Cent |
| Eigene Zugriffe | Admin und Mitarbeiter werden nicht gezählt; Testdaten vor dem Start löschen |
| Personendaten | nur der Pfad, keine Eingaben, keine Konto-ID, keine Bestellnummer |

**Bekannte Lücken:** Wer ablehnt, Werbeblocker nutzt, den Speicher löscht oder mehrere Geräte nutzt, fehlt oder zählt doppelt. Die Zahlen zeigen Trends und Verhältnisse, keine exakte Anzahl von Menschen.

## 8. Tests vor dem Livegang

| # | Test | Erwartung |
|---|---|---|
| 1 | Erster Besuch (Speicher leer) | Banner ist da; keine Anfrage an `track_event`; kein `ai_sid`; in `events` kein neuer Eintrag (Table Editor) |
| 2 | Ablehnen | Shop funktioniert (Warenkorb, Bestellung); es wird nichts gesendet |
| 3 | Annehmen | Jedes Ereignis einmal auslösen; jedes steht genau einmal in `events`, ohne Personendaten |
| 4 | Widerruf | „Datenschutz-Einstellungen“ im Fuß erreichbar; danach nichts mehr gesendet, `ai_sid` gelöscht |
| 5 | Nachzählen | Kennzahlen im Dashboard von Hand aus `events` nachrechnen |
| 6 | Rechte | Ohne Login und als Kunde: kein Reiter „Statistik“, `admin_stats` und Lesen von `events` scheitern, auch über die Adresse; als Admin: alles sichtbar, Admin wird nicht gezählt |
| 7 | Online | Testdaten löschen, veröffentlichen, alles noch einmal (auch bei 320 px); Webbkoll: nur eigene Seite und Supabase |

Zusätzlich: keine CSP-Fehler in der Konsole, `python build.py` ohne `WARN`.

## 9. A/B-Tests (Plan, noch nicht umgesetzt)

**A/B-Test?** Zwei Fassungen einer Stelle im Shop laufen gleichzeitig: **A** (Original, „Kontrolle“) und **B** (eine einzige Änderung). 
Jede Sitzung bekommt zufällig eine Fassung. Danach wird verglichen, in welcher Fassung mehr Besucher das Ziel erreichen. 
Aufbauend auf Abschnitt 1 bis 8; es gibt keinen zweiten Messweg.

### 9.1 Regeln für jeden Test

1. **Eine Hypothese, eine Änderung.** Format: „Wenn wir X ändern, steigt Kennzahl Y, weil Z.“ Kein Test ohne Hypothese und ohne vorab festgelegte **Hauptkennzahl** aus Abschnitt 2.
2. **Vorab festlegen** (vor dem Start in der Testkarte, 9.5 eintragen): Hypothese, Variante B, Hauptkennzahl, Laufzeit/Stichprobe, Abbruchregel. Nicht während des Tests die Kennzahl wechseln oder früh „gewinnen“ ausrufen.
3. **Ein Test zur Zeit** pro Seitenbereich, sonst vermischen sich die Wirkungen.
4. **Zufall je Sitzung**, 50 % A / 50 % B. Wer Teil der Verwaltung ist (`ai_staff`), wird nicht zugeteilt und nicht gezählt.
5. **Barrierefreiheit gilt für beide Varianten** (WCAG 2.2 AA, Tap-Ziele ≥ 44 px, Kontrast, ein H1). Eine Variante, die schlechter bedienbar ist, wird nicht getestet.
6. **A ist der Rückfall.** Das statische HTML ist immer Variante A. Ohne JavaScript, ohne Einwilligung oder bei Fehler sieht jeder A. B wird erst nach der Zuteilung per JavaScript eingeblendet (kein Flackern: Änderung per CSS-Klasse auf `<body>` vor dem ersten Zeichnen, nur nach „Annehmen“).

### 9.2 Einwilligung und Datenschutz (Pflicht)

- **Erst fragen, dann zuteilen:** Vor „Annehmen“ sieht jeder A, es wird nichts gespeichert und nichts gesendet. Wer ablehnt, sieht dauerhaft A und taucht in keinem Test auf.
- Die Zuteilung steht nur im **sessionStorage** (`ai_ab`, z. B. `{"t1":"B"}`), nur nach „Annehmen“, weg beim Schließen des Tabs und beim Widerruf. Keine Kennung über mehrere Besuche.
- Die Variante hängt als **ein Feld `variant`** (`A`/`B`) und die Testnummer (`test_id`) am Ereignis. Keine weiteren Daten; die „Nie in Ereignissen“-Liste (Abschnitt 3) gilt unverändert.
- Der Banner-Text nennt Tests mit („…und testen, welche Fassung einer Seite besser funktioniert“) → `v` in `ai_consent` auf 3 erhöhen, alle werden neu gefragt. Datenschutzseite, Abschnitt Statistik, anpassen.
- Aufbewahrung wie bisher 30 Tage.

### 9.3 Technik (Änderungen, Reihenfolge wie in Abschnitt 7)

| Schritt | Was |
|---|---|
| Datenmodell | `events` um `test_id` (Text, kurz, Positivliste) und `variant` (`A`/`B`, Check-Constraint) ergänzen, beide nullable (`datenmodell.md` 4.15, dann HTML-Ansicht) |
| SQL | `track_event` nimmt die beiden Felder an und prüft sie gegen die Positivliste aktiver Tests; `admin_stats` bekommt eine Auswertung je Test und Variante |
| Zuteilung | in `track.js` (nur nach Einwilligung): `Math.random()` bzw. `crypto.getRandomValues`, Ergebnis in `ai_ab`; Funktion `track.variant('t1')` liefert `A` oder `B` |
| Anzeige | `alma.js` setzt `body.ab-t1-b`; die Variante B ist reines CSS/HTML-Umschalten, keine eigene Seite |
| Ereignisse | `page_view` u. a. tragen `test_id`/`variant`, solange ein Test läuft; die Kennzahlen aus Abschnitt 2 werden je Variante gerechnet |
| Dashboard | Tab „Statistik“: Tabelle je Test (Sitzungen, Quote, Unterschied, Hinweis „noch zu wenig Daten“) |

**Umsatz und Bestellungen** je Variante kommen weiterhin aus `orders` (nicht fälschbar): Dafür müsste die Bestellung die Variante tragen, was eine Zuordnung zu einer Person erleichtert. Deshalb im ersten Schritt **nur Quoten je Sitzung aus `events`** (Warenkorb-Quote, Kasse geöffnet, Bestellquote über `purchase`); kein Umsatz je Variante.

### 9.4 Wie viele Besucher braucht ein Test?

Faustformel je Variante: **n ≈ 16 · p · (1 − p) ÷ Δ²** (p = heutige Quote, Δ = kleinster Unterschied, den wir bemerken wollen).

| Kennzahl | heute (Annahme) | Ziel | Sitzungen je Variante |
|---|---|---|---|
| Warenkorb-Quote | 10 % | 12 % | ca. 3.900 |
| Bestellquote | 3 % | 4 % | ca. 5.400 |

Der Demo-Shop hat kaum Besucher. Ehrlich festhalten: **Mit wenigen Sitzungen ist kein Ergebnis belastbar.** Dann dient der Test als Übung im Ablauf (Hypothese, Zuteilung, Messung, Auswertung), und im Dashboard steht „noch zu wenig Daten“, nicht „B gewinnt“. Ein Ergebnis zählt erst, wenn die geplante Stichprobe erreicht ist (mindestens volle 7 Tage wegen Wochentagen) und der Unterschied größer ist als der Zufall (Konfidenzintervall der Differenz schließt 0 nicht ein).

### 9.5 Testkarte und erste Testvorschläge

Vorlage je Test: **ID · Hypothese · Variante A · Variante B · Hauptkennzahl · Schutzkennzahl · Stichprobe · Start/Ende · Entscheidung**. *Schutzkennzahl:* darf nicht schlechter werden (z. B. Retouren-/Abbruchquote, Bedienbarkeit).

| ID | Hypothese | A (heute) | B | Hauptkennzahl |
|---|---|---|---|---|
| `t1` | Wenn wir unter dem Preis „versandkostenfrei ab 69 €“ statt „zzgl. Versand“ zeigen, steigt die Warenkorb-Quote von [heute] auf mindestens [heute + 4 Prozentpunkte], weil unerwartete Zusatzkosten ein häufiger Abbruchgrund sind. | „inkl. MwSt., zzgl. Versand“ | „inkl. MwSt., zzgl. Versand · Standardversand frei ab 69 €“; auf Karten Icon + „frei ab 69 €“ in der Preiszeile, nicht bei Kühlware (Werte aus `BRAND`) | Warenkorb-Quote |
| `t4` | Wenn der Warenkorb zeigt, wie viel bis zum kostenlosen Versand fehlt, legen mehr Besucher noch etwas dazu und bestellen häufiger, weil die Schwelle sichtbar ist. | Hinweis nur im Text | Fortschrittsbalken + „Noch X,XX € bis zum kostenlosen Versand“ (mit Textalternative, `aria-live`) | Bestellquote |
| `t2` | Wenn der Button „In den Warenkorb“ auf der Produktkarte mit dem Preis-pro-kg-Hinweis näher beim Preis steht, legen mehr Besucher Artikel hinein, weil der Preis im Blick bleibt. | heutige Karte | Button direkt unter dem Preis | Warenkorb-Quote |
| `t3` | Wenn der Banner „Kostenloser Versand ab …“ unter dem Header steht, öffnen mehr Besucher die Kasse. | kein Banner | schlanker Hinweis-Banner (schließbar, 44 px) | Kasse geöffnet |

Empfehlung: mit `t1` beginnen (kleine Änderung, ein Textwechsel, klare Hauptkennzahl, nutzt vorhandene Werte `data-free-ship` und `data-ship-cost`). Der frühere Entwurf „Fortschrittsbalken im Warenkorb“ heißt jetzt `t4`.

**Begriffe im Dashboard (Tabelle A/B-Test):** Hauptkennzahl Warenkorb-Quote heißt dort „Mit Warenkorb“, Leitplanke Bestellquote heißt „Mit Bestellung“, Abbruch im Warenkorb heißt „Warenkorb verlassen“, Sitzungen heißen „Besuche“, „Beste Variante“ heißt „Liegt vorn“ (Zwischenstand, kein Ergebnis). Nur Beschriftung, die Rechnung bleibt gleich.

**Testkarte `t1` (Tag 51):**

| Feld | Eintrag |
|---|---|
| Zielgruppe | alle, die im Banner „Annehmen“ klicken, alle Geräte; Verwaltung nicht |
| Hauptkennzahl | Warenkorb-Quote je Sitzung = Sitzungen mit `add_to_cart` ÷ Sitzungen mit `page_view` je Variante |
| Leitplanken | Bestellquote (`purchase`): sinkt sie deutlich, wird B nicht übernommen; Abbruch im Warenkorb; Fehler und Ladezeit |
| Beobachtung | `view_item`, `view_cart`, `begin_checkout` |
| Ereignisse | `page_view`, `add_to_cart`, `purchase` (Pflicht), dazu `view_item`, `view_cart`, `begin_checkout`; alle mit `test_id` und `variant`; kein neues Ereignis |
| Stichprobe | auf +4 Prozentpunkte ausgelegt: bei 24 % → 28 % ca. 1.818 Sitzungen je Variante (5 %, 80 %); [heute] aus dem Dashboard eintragen |
| Laufzeit | volle Wochen, mindestens 1, besser 2, höchstens 4 (Speicherdauer 30 Tage); Datum vor dem Start eintragen |
| Start / Ende | Start 07.12.2026 (letzte Löschung der Statistikdaten 13:55, danach nie wieder gelöscht). Geplantes Ende 21.12.2026 (2 Wochen, höchstens 4 Wochen wegen 30 Tagen Speicherdauer); früher auswerten nur bei Fehlern. Ausgangslage am 07.12.2026: [heute] Warenkorb-Quote noch nicht belastbar (wenige Sitzungen), eingetragen wird der Wert am Ende |
| Prüfungen | Folie 18: beide Varianten ansehen, einmal Testdaten löschen, täglich 50/50 (Abweichung > 1,5·√N von N/2 = Fehler suchen), Vollständigkeit, Leitplanken, nicht eingreifen |
| Entscheidung | B nur bei erreichter Stichprobe, Konfidenzintervall der Differenz ohne 0 und ohne verletzte Leitplanke |
| Bekannter Mangel | Variante nur im `sessionStorage`: Wiederkehrer kann neu zugeteilt werden (Einheit ist die Sitzung) |

### 9.6 Auswerten und entscheiden

1. Test endet erst bei erreichter Stichprobe oder geplantem Datum, nicht früher.
2. Ergebnis mit Zahlen festhalten (Sitzungen, Quote A/B, Unterschied, Unsicherheit) in der Testkarte.
3. Entscheidung: B übernehmen (Änderung in `src/` und `build.py`, Testcode entfernen), A behalten oder weiter testen.
4. Nach dem Test: Testcode, `ai_ab` und Positivlisteneintrag entfernen, damit keine Altlasten bleiben.

### 9.7 Tests vor dem ersten A/B-Test

| # | Test | Erwartung |
|---|---|---|
| 1 | Erster Besuch, noch keine Entscheidung | Variante A; kein `ai_ab`; keine Anfrage an `track_event` |
| 2 | Ablehnen | Immer A, auch nach Neuladen; nichts gesendet |
| 3 | Annehmen | Zuteilung A oder B im sessionStorage; jedes Ereignis trägt `test_id` und `variant`; Verteilung über viele Sitzungen ca. 50/50 |
| 4 | Neuladen und andere Seite im selben Tab | Variante bleibt gleich; kein Flackern |
| 5 | Widerruf | `ai_ab` und `ai_sid` gelöscht; wieder A; nichts mehr gesendet |
| 6 | Admin | wird nicht zugeteilt, nicht gezählt |
| 7 | Barrierefreiheit, 320 px, Tastatur | beide Varianten bestehen wie die übrigen Seiten |
| 8 | Fälschung | `track_event` mit unbekannter `test_id` oder `variant = 'C'` wird verworfen |
| 9 | Nachzählen | Quoten je Variante von Hand aus `events` nachrechnen |

## Änderungen am Plan

| Datum | Änderung |
|---|---|
| 04.12.2026 | Plan angelegt (6 Pflicht-Ereignisse + 3 Bonus-Ereignisse) |
| 04.12.2026 | Nach Angreifer-Prüfung des SQL: Größenbremse (50 MB) und Limit 300/Minute; Umsatz, Bestellungen und „bestellt“ je Produkt aus `orders`/`order_items`; `purchase`, `view_cart`, `begin_checkout` ohne Betrag und Artikel; Sitzungsnummer im sessionStorage; Pfade nur aus Positivliste; nur aktive Produkte |
| 05.12.2026 | Abschnitt 9 „A/B-Tests“ ergänzt (nur Plan, noch keine Umsetzung in Datenmodell, SQL und Code) |
| 07.12.2026 | Tag 51: Test `t1` „Versand beim Preis“ (Warenkorb-Quote, Leitplanke Bestellquote) mit Testkarte ergänzt; früherer `t1` (Fortschrittsbalken) heißt `t4`; noch keine Umsetzung in Datenmodell, SQL und Code |
| 04.12.2026 | Bootstrap 5.3.3 und Bootstrap Icons 1.11.3 selbst gehostet (`assets/vendor/`), jsDelivr aus der CSP entfernt: Der Shop lädt nur noch von der eigenen Seite und von Supabase |
