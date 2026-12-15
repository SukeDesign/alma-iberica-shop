# Datenmodell – Alma Ibérica Online Shop

Stand: 03.12.2026 (Kurs Tag 47, überarbeitet nach den Entscheidungen zu den offenen Fragen; ergänzt um Mitarbeiter, Rechte und Änderungsprotokoll; 09.12.2026 ergänzt um den Chatbot Galo, Tabellen `chat_messages` und `chat_usage`; 10.12.2026 ergänzt um Tokens und Kosten des Chats und das Wissen in der Datenbank, Tabellen `chat_token_usage` und `chat_knowledge`; 10.12.2026 ergänzt um die Funktion `my_status_progress` für den eigenen Kundenstatus im Chat, 4.7). Dieses Dokument ist der **Bauplan** für die Datenbank (Supabase / PostgreSQL), die ab Tag 48 angelegt wird.
**Regel:** Änderungen am Datenmodell erst hier eintragen, dann in der Datenbank und im Code umsetzen.

Alle Personen, Adressen, E-Mail-Adressen, Bewertungen und Preise sind erfundene Demo-Daten. Keine echten personenbezogenen Daten verwenden.

## 1. Ausgangslage

| Was | Heute | Künftig |
|---|---|---|
| Produkte | fest in `build.py` (`PRODUCTS`, 18 Stück), daraus entstehen alle Seiten | einmal in der Datenbank pflegen (in der Verwaltung, kein CMS) |
| Bilder | Dateien in `assets/img`, Herkunft in `IMAGE_CREDITS` (`build.py`) | Tabelle `images` (Pfad, Alt-Text, Bildnachweis) |
| Geschenkkörbe | nur Teaser auf `gifts.html`, im Warenkorb ohne Produkt-ID (`x-…`) | echte Produkte vom Typ „Set“ |
| Warenkorb | Browser (`ai_cart`) | bleibt im Browser, bis bestellt wird |
| Bestellung | Demo ohne Speicherung | Tabellen `orders` und `order_items` |
| Konto | nur Formulare | Login-Dienst + Tabelle `profiles` (mit Kundenstatus und Rabatt) |
| Rabatte | keine | Tabelle `discounts`, Zuweisung im Profil |
| Bewertungen | Demo-Werte `rating` / `count` in `build.py` | Tabelle `reviews` (Titel, Text, Autor, Link zur Plattform) |
| Chatbot | Prototyp `galo-chatbot.html` mit fester Antwortliste | Edge Function `chat` (Claude API); Fragen nur mit Haken in `chat_messages` (mit Tokens), Tageszähler in `chat_usage`, Tokens und Kosten je Tag in `chat_token_usage`, Galos Wissen in `chat_knowledge` (Plan: `implementierungsplan-chatbot.md`) |

## 2. Entscheidungen

| Frage | Entscheidung | Folge im Modell |
|---|---|---|
| Gastbestellung ohne Konto? | **Ja** | `orders.customer_id` darf leer sein; E-Mail steht in der Bestellung |
| Lieferadresse je Bestellung? | **Ja**; die Adresse im Profil darf später überschrieben werden | Name und Adresse werden in `orders` festgehalten (Wert zum Kaufzeitpunkt) |
| Bewertungen? | **Eigene Tabelle** mit Titel, Text, Autor und Link zur Bewertungsplattform. **Entschieden (14.12.2026):** Kunden bewerten nicht im Shop; echte Bewertungen kommen später über eine Schnittstelle von einem Bewertungsportal. Die Demo-Spalten `rating` / `rating_count` sind im Shop ausgeblendet und **bleiben in der Datenbank** | `reviews` (4.12); `products.rating` und `rating_count` |
| Maximale Menge | 1–99 wie im Shop (Erklärung siehe 4.9) | Prüfregel `quantity` 1 bis 99 |
| Geschenkkörbe | **eigene Produkte** (z. B. Lisboa, Porto, Faro) mit unterschiedlichem Inhalt | `products.is_bundle` + Tabelle `bundle_items` |
| Lagerbestand | **sinkt bei jeder Bestellung**; die Verwaltung soll wissen, wann nachbestellt wird | Bestellung ändert `stock`; Spalte `reorder_level` (Meldebestand) |
| Kategorien / Regionen | **eigene Tabellen** | `categories`, `regions` |
| Bilder | **eigene Tabelle `images`** für **hochgeladene** Bilder (Datei im öffentlichen Speicher, Alt-Text und Bildnachweis in der Tabelle, Reiter „Bilder“ in der Verwaltung); **vorerst ein Hauptbild je Produkt** in `products.img`, aus einer Liste wählbar (Dateien im Projekt und hochgeladene) | `images` (4.5); Galerie über `product_images` später; bis dahin `products.img` |
| Rabatte | **Eigene Tabelle** mit 5 %, 10 % und 15 %; Kundenstatus (VIP, Premium, Standard, Neu) und Rabatt werden getrennt am Profil gepflegt | `discounts` (4.11), `profiles.customer_status`, `profiles.discount_id` |
| Gratisversand mit Rabatt | Die 69-€-Grenze gilt für den Warenwert **nach** Rabatt | Rechenweg in 4.10 |
| Wertgutschein | **Produkt mit `is_voucher` = wahr** (Festbetrag, z. B. 25 €): kein Lager, kein Versand, Zustellung als PDF per E-Mail. Gutschein-Codes und PDF-Versand sind noch nicht gebaut | `products.is_voucher` (4.3), Rechenweg in 4.10 |
| Firmengeschenk-Staffelpreis | **weglassen**; Staffelpreise später über Rabatte | kein Staffelpreis im Modell |
| Wunschliste | bleibt **im Browser** | keine Tabelle |
| Importservice | keine Tabelle; nur der Text im Shop ändert sich („Wir überprüfen, ob es möglich ist.“) | – |
| Lagerverlauf | `reorder_level` reicht | kein `stock_movements` |
| Versandwerte in einer Tabelle | **später** | bleiben vorerst in `build.py` |
| Gäste | Daten werden gespeichert. **Entschieden (14.12.2026):** Gäste können ihre Bestellung nicht einsehen; sie bekommen nur eine E-Mail mit Bestellnummer, Bestellung und Versandzeit (noch nicht gebaut). Aufbewahrung der Bestelldaten: **1 Jahr** | `orders`, siehe Abschnitt 11 |
| Wie bestellt ein Gast, ohne dass Tabellen offen sind? | **Nur über die Funktion `place_order`**; Besucher bekommen kein Schreibrecht auf Tabellen. Missbrauchsschutz durch Limits (4.10a) | `orders.subtotal_cents`, `orders.terms_accepted_at`; Funktionen `place_order`, `admin_cancel_order` |
| Bestellnummer | fortlaufend **ab 1**, Anzeige 5-stellig mit führenden Nullen (`#00012`) | `orders.id` startet bei 1; nur die Anzeige füllt mit Nullen auf |
| CMS | **Entschieden (14.12.2026): kein CMS** (weder Winter CMS noch WordPress). Der Shop-Inhaber pflegt alles über die Verwaltung im Konto (Rolle `admin`, dazu `mitarbeiter` mit einzeln vergebenen Rechten). Die Daten bleiben an einer Stelle: Supabase / PostgreSQL | Abschnitt 7; Rollen und Rechte 4.13 |
| Mitarbeiter | **Dritte Rolle `mitarbeiter`** mit einzeln vergebenen Rechten. Die Person registriert sich normal, der Admin macht das Konto in der Verwaltung zum Mitarbeiter (kein geheimer Schlüssel nötig). Admins werden nur im SQL Editor ernannt | `profiles.role`, Tabelle `staff_permissions` (4.13), Funktion `admin_set_staff` |
| Wer hat was geändert? | **Änderungsprotokoll** für alle Änderungen von Admins und Mitarbeitern; nur der Admin liest es | Tabelle `audit_log` (4.14) |

## 3. Überblick: zwanzig Tabellen

| Tabelle | Zweck |
|---|---|
| `categories` | Produktkategorien (Wein, Käse, …, Geschenkkörbe) |
| `regions` | Herkunftsregionen mit Land |
| `products` | Produkte **und** Geschenkkörbe (Sets) |
| `bundle_items` | Inhalt eines Geschenkkorbs (Set → enthaltene Produkte) |
| `images` | Bilddateien mit Alt-Text und Bildnachweis |
| `product_images` | Zuordnung Produkt ↔ Bilder (Hauptbild, Reihenfolge) |
| `profiles` | Kundenprofile (Konto beim Login-Dienst) mit Kundenstatus und Rabatt |
| `orders` | Bestellungen (mit Kontakt- und Lieferdaten zum Kaufzeitpunkt) |
| `order_items` | Bestellpositionen |
| `discounts` | Rabattstufen (5 %, 10 %, 15 %) |
| `reviews` | Bewertungen zu Produkten (Titel, Text, Autor, Link zur Plattform) |
| `staff_permissions` | Rechte der Mitarbeiter (eine Zeile pro Recht) |
| `audit_log` | Änderungsprotokoll: wer hat wann was geändert |
| `events` | Statistik-Ereignisse (nur nach Einwilligung, ohne Personenbezug, 30 Tage) |
| `chat_messages` | Fragen und Antworten des Chatbots Galo (nur mit Haken des Besuchers, gefiltert, anonym, 30 Tage) |
| `chat_usage` | Tageszähler der Chatbot-Fragen (Kostenbremse, ohne Inhalt) |
| `chat_token_usage` | Tokens, Ablehnungen und Fehler des Chatbots je Tag und Modell (für die Kosten, ohne Inhalt, 30 Tage) |
| `chat_knowledge` | Wissensbausteine des Chatbots Galo (vom Admin gepflegt) |
| `contact_messages` | Anfragen aus dem Kontaktformular (Name, E-Mail, Nachricht; zusätzlich zur E-Mail, 90 Tage) |
| `withdrawals` | Widerrufe über die Widerrufsfunktion (§ 356a BGB): Bestellung, Umfang, Eingangszeitpunkt (Beleg, Frist offen) |

Namen: klein, ohne Umlaute, Wörter mit Unterstrich. Geld immer in **Cent** (ganze Zahl), Zeit immer als **timestamptz**, Postleitzahl als **Text**.

## 4. Die Tabellen im Einzelnen

### 4.1 `categories` (Kategorien)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | text | Primärschlüssel; klein, ohne Umlaute | `kaese` |
| `name` | text | Pflichtfeld, eindeutig; Anzeigename | Käse |
| `sort_order` | integer | Standard 0; Reihenfolge im Shop | `60` |

Werte: wein, bacalhau, oel, brot, schinken, kaese, konserven, kaffee, spirituosen, suess (wie `CATS` in `build.py`) plus neu **geschenke** („Geschenkkörbe“).

### 4.2 `regions` (Regionen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | text | Primärschlüssel | `alentejo` |
| `name` | text | Pflichtfeld; Anzeigename | Alentejo |
| `country` | text | Pflichtfeld; erlaubt: `Portugal`, `Spanien` | Portugal |

Werte wie `REGIONS` in `build.py`: alentejo, douro, minho, setubal, azoren (Portugal); rioja, andalusien, katalonien, kastilien (Spanien). Das Herkunftsland eines Produkts ergibt sich aus der Region und wird deshalb nicht noch einmal im Produkt gespeichert.

### 4.3 `products` (Produkte und Sets)

Die Felder sind bewusst nach Aufgabe gruppiert (wichtig für die Eingabemasken der Verwaltung, siehe Abschnitt 7).

| Gruppe | Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|---|
| Stammdaten | `id` | text | Primärschlüssel; klein, Ziffern, Bindestriche (= Artikelnummer, auch URL) | `bacalhau-graudo` |
| | `name` | text | Pflichtfeld | Bacalhau Graúdo, Stockfisch getrocknet |
| | `brand` | text | Pflichtfeld | Casa do Mar |
| | `is_bundle` | boolean | Standard: falsch; wahr = Geschenkkorb (Set) | falsch |
| | `is_voucher` | boolean | Standard: falsch; wahr = Wertgutschein. Ein Gutschein hat **keinen Bestand** (`stock` leer), keine Menge/Einheit, ist nie Kühlware und nie zugleich Set | falsch |
| | `active` | boolean | Standard: wahr (im Shop sichtbar) | wahr |
| | `created_at` | timestamptz | Standard: jetzt | automatisch |
| Zuordnung | `category_id` | text | Pflicht; Fremdschlüssel → `categories.id` | `bacalhau` |
| | `region_id` | text | **darf leer sein** (Sets); Fremdschlüssel → `regions.id` | `minho` |
| Preis und Einheit | `price_cents` | integer | Pflichtfeld, mindestens 0 | `2490` |
| | `amount` | integer | Pflichtfeld, größer 0; Gramm bzw. Milliliter (für den Grundpreis); **bei Sets leer erlaubt** | `1000` |
| | `unit` | text | Pflichtfeld; erlaubt: `kg`, `l`; **bei Sets leer erlaubt** | `kg` |
| Lager | `stock` | integer | mindestens 0; **Pflicht bei Einzelprodukten, leer bei Sets** | `14` |
| | `reorder_level` | integer | mindestens 0, Standard 5; Meldebestand: ab hier nachbestellen | `5` |
| Versand | `cool` | boolean | Standard: falsch; kühlpflichtig. Bei Sets nicht gepflegt, sondern aus dem Inhalt abgeleitet | falsch |
| Texte | `description` | text | – | Handverlesener Gadus morhua … |
| Bild | `img` | text | darf leer sein; **Dateiname ohne Endung** eines Bildes in `assets/img` (dazu gehört `<img>-s.webp`); nur `a–z`, `0–9`, `-` | `bacalhau` |
| Fakten | `allergens` | text | Standard: „keine“ | Fisch (Dorsch) |
| | `bio`, `trad` | boolean | Standard: falsch | `trad` = wahr |
| Auszeichnung | `badges` | text[] | Standard: leer; erlaubt: `bestseller`, `new`, `import` (das Badge „Kühlpflichtig“ kommt aus `cool`) | `{import}` |
| Bewertung (Demo) | `rating` | numeric(2,1) | 0 bis 5, darf leer sein; **Demo-Wert**, im Shop ausgeblendet, bleibt in der Datenbank | `4.8` |
| | `rating_count` | integer | mindestens 0, Standard 0; **Demo-Wert**, im Shop ausgeblendet, bleibt in der Datenbank | `212` |

**Reihenfolge der Spalten:** Die Tabelle oben ist nach Aufgabe gruppiert (für die Verwaltung). In der Datenbank (`schema.sql`) steht die Reihenfolge der Spalten anders: `id`, `stock`, `name`, `brand`, `is_bundle`, `active`, `price_cents`, `category_id`, `region_id`, `amount`, `unit`, `reorder_level`, `cool`, `allergens`, `bio`, `trad`, `badges`, `rating`, `rating_count`, `description`, `created_at`, `img` (nachträglich angefügt). Das ist nur Optik, der Code nutzt Spaltennamen.

Zusätzliche Regel: `stock` ist Pflicht, wenn `is_bundle` falsch ist (Prüfregel).
**Bild (`img`):** Ein Hauptbild pro Produkt. Die Verwaltung wählt es aus einer Liste: Bilder aus dem Projekt (erzeugt von `build.py` aus `assets/img`, Nachweis in `IMAGE_CREDITS`) und **hochgeladene Bilder** (Reiter „Bilder“, Tabelle `images` 4.5; `img` = Kurzname, also `path` ohne `.webp`). Ist `img` leer, bleibt das Bild aus `build.py`. Mehrere Bilder pro Produkt (Galerie) und Bildnachweise in der Datenbank kommen später über `images` / `product_images` (4.5, 4.6); dann wird `img` dorthin übernommen und entfällt.
Nicht gespeichert, weil berechnet: **Grundpreis** (`price_cents / amount * 1000`) und **Herkunftsland** (aus der Region).
Bewertungen: Die einzelnen Bewertungen stehen in `reviews` (4.12). `rating` und `rating_count` sind nur Demo-Werte. Sie sind im Shop zurzeit **ausgeblendet** und bleiben in der Datenbank (Entscheidung 14.12.2026). Echte Bewertungen kommen später über eine Schnittstelle von einem Bewertungsportal; erst dann entscheidet sich, ob Durchschnitt und Anzahl aus `reviews` berechnet werden (keine doppelte Speicherung).

### 4.4 `bundle_items` (Inhalt der Geschenkkörbe)

Ein Geschenkkorb ist ein Produkt mit `is_bundle` = wahr. Was drin ist, steht hier (Zwischentabelle, Produkt ↔ Produkt).

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `bundle_id` | text | Fremdschlüssel → `products.id` (der Korb), **Kaskade**; der Korb muss `is_bundle` = wahr sein | `geschenkkorb-lisboa` |
| `product_id` | text | Fremdschlüssel → `products.id` (Inhalt), **Löschen verhindern**; darf selbst kein Set sein | `sardinhas-azeite` |
| `quantity` | integer | nur bei `add_to_cart`, `remove_from_cart`; 1 bis 999 (Stück) | `2` |
| – | – | Primärschlüssel: `bundle_id` + `product_id` | – |

**Lager bei Sets:** Ein Set hat keinen eigenen Bestand. Verfügbar sind so viele Körbe, wie die Bestandteile hergeben (kleinster Wert aus Bestand ÷ Menge je Bestandteil). Bestellt jemand einen Korb, sinkt der Bestand der **enthaltenen Produkte**. Kühlaufschlag: gilt, wenn ein Bestandteil `cool` ist.

### 4.5 `images` (Bilder)

Hier stehen die **in der Verwaltung hochgeladenen** Bilder (Reiter „Bilder“). Die Datei liegt im **öffentlichen Speicher** (Storage-Bucket `product-images`), die Tabelle hält Dateiname, **Alt-Text** und den **Bildnachweis**. Die Bilder, die schon im Projekt in `assets/img` liegen, stehen weiter in `IMAGE_CREDITS` (`build.py`); die Seite „Bildnachweis“ zeigt beide Listen. Der Browser verkleinert jedes Bild vor dem Hochladen (mittig auf 3:4 zugeschnitten, WebP, 600×800 und 180×240), darum nimmt der Speicher nur `image/webp` bis 1 MB.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel | `1` |
| `path` | text | Pflicht, eindeutig; **Dateiname im Speicher** = Kurzname + `.webp` (nur `a–z`, `0–9`, `-`); danach nicht mehr änderbar | `honig-orange.webp` |
| `path_small` | text | darf leer sein; kleine Variante 180×240 = Kurzname + `-s.webp` | `honig-orange-s.webp` |
| `alt` | text | **Pflicht**, 1 bis 300 Zeichen; beschreibt, was man sieht; dient im Shop als `alt` des Bildes und als „Motiv“ auf der Seite Bildnachweis | Glas Orangenhonig mit Holzlöffel |
| `author` | text | Urheber/in; Pflicht, außer `credit_open` ist wahr | Alma Ibérica (Eigenleistung) |
| `license` | text | Lizenz mit Version; Pflicht, außer `credit_open` ist wahr; Lizenzen mit „NC“ oder „ND“ lehnt die Verwaltung ab | KI-generiert, keine Rechte Dritter bekannt |
| `source_url` | text | Link zu Quelle / Lizenz (`https://`), darf leer sein; bei CC BY Pflicht (prüft die Verwaltung) | – |
| `origin_note` | text | Herkunft: wie das Bild entstand | Mit KI erzeugt |
| `ai_generated` | boolean | Standard: falsch; wahr = Badge „KI-generiert“ im Shop | wahr |
| `credit_open` | boolean | Standard: falsch; wahr = Herkunft noch unklar, Nachweis später ergänzen | falsch |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

**Regeln:** Ein Bild, das ein Produkt noch benutzt (`products.img` = Kurzname), lässt sich nicht löschen (Trigger, Fehler `bild_in_benutzung`). Nach dem Anlegen ändert die Verwaltung nur Alt-Text und Bildnachweis (Spaltenrecht), nie `path`. Jede Änderung steht im Protokoll. **Rechte:** lesen jeder (Pfad, Alt-Text und Nachweis sind öffentlich); anlegen, ändern, löschen nur mit dem Recht `produkte`; die Datei im Speicher dürfen ebenfalls nur Verwaltung mit `produkte` anlegen oder löschen (Überschreiben gibt es nicht). Der Shop (`db.js`) bildet die Adresse `…/storage/v1/object/public/product-images/<path>`; die Content-Security-Policy erlaubt sie in `img-src`.

### 4.6 `product_images` (Bilder eines Produkts)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `product_id` | text | Fremdschlüssel → `products.id`, **Kaskade** | `bacalhau-graudo` |
| `image_id` | bigint | Fremdschlüssel → `images.id`, **Löschen verhindern** | `1` |
| `is_main` | boolean | Standard: falsch; **höchstens ein Hauptbild je Produkt** | wahr |
| `sort_order` | integer | Standard 0; Reihenfolge der Galerie | `0` |
| – | – | Primärschlüssel: `product_id` + `image_id` | – |

Warum eine Zwischentabelle: Ein Produkt kann mehrere Bilder haben (Galerie), und ein Bild kann zu mehreren Produkten gehören (heute nutzt z. B. der Ginja-Likör das Platzhalterbild des Portweins). Dasselbe Bild muss dann nur einmal mit Nachweis eingetragen werden.

### 4.7 `profiles` (Kundenprofile)

Das Konto (E-Mail, Passwort) verwaltet der **Login-Dienst**; hier steht nur, was der Shop für die Bestellung braucht. Die Adresse darf der Kunde jederzeit überschreiben, alte Bestellungen bleiben davon unberührt (siehe `orders`).

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | uuid | Primärschlüssel; **gleiche ID wie das Login-Konto** (1:1) | `3f8c2b1e-7a4d-4c9e-9b2f-5d6e8a1c0f47` |
| `first_name`, `last_name` | text | Standard leer (`''`); der Trigger übernimmt sie aus den Registrierungsangaben, fehlt ein Name, bleibt das Feld leer (damit keine Registrierung scheitert); höchstens 100 Zeichen (Trigger kürzt) | Mia, Beispiel |
| `street` | text | Standard leer; wird in „Mein Konto“ nachgetragen | Musterweg 1 |
| `postal_code` | text | Standard leer; sonst genau fünf Ziffern (`^([0-9]{5})?$`) | `01099` |
| `city` | text | Standard leer | Dresden |
| `role` | text | erlaubt: `kunde`, `mitarbeiter`, `admin`; Standard `kunde`. Zwischen `kunde` und `mitarbeiter` wechselt der Admin über `admin_set_staff` (4.13); `admin` wird nur im SQL Editor vergeben | `kunde` |
| `customer_status` | text | erlaubt: `vip`, `premium`, `standard`, `neu`; Standard `neu`; **steigt automatisch mit den Bestellungen** (siehe „Automatischer Kundenstatus“ unten); von Hand ändern darf nur der Admin | `premium` |
| `discount_id` | bigint | **darf leer sein** (= kein Rabatt); Fremdschlüssel → `discounts.id`, beim Löschen der Rabattstufe **leeren**; ändern darf nur der Admin | `2` |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

Bewusst **nicht** gespeichert: Geburtsdatum, Telefonnummer, Passwort (Datenminimierung).

**Status und Rabatt sind unabhängig voneinander.** Der Status (VIP, Premium, Standard, Neu) ist ein Etikett; welche Rabattstufe ein Kunde bekommt, weist der Admin frei zu (Tabelle `discounts`, 4.11). Neue Profile starten mit Status `neu` und ohne Rabatt. Der Kunde selbst darf Status, Rabatt und Rolle nicht ändern. **Mitarbeiter und Admins sind keine Kunden:** Für sie gibt es keinen Kundenstatus und keinen Rabatt (wird jemand Mitarbeiter, wird der Rabatt entfernt).

**Automatischer Kundenstatus.** Nach jeder erfolgreichen Bestellung eines angemeldeten Kunden prüft die Datenbank (Funktion `refresh_customer_status`, aufgerufen von `place_order`), ob der Status steigt. Es gilt immer die höchste erreichte Stufe:

| Status | Voraussetzung (eine reicht) |
|---|---|
| `neu` | Registrierung, noch keine zweite Bestellung |
| `standard` | ab der **2.** Bestellung |
| `premium` | ab der **10.** Bestellung **oder** ab **100 €** Umsatz |
| `vip` | ab der **100.** Bestellung **oder** ab **1.000 €** Umsatz |

- **Gäste** bekommen nie einen Status (kein Profil, keine `customer_id` an der Bestellung); ihre Bestellungen zählen nirgends mit. Wer sich später registriert, startet bei `neu` ohne Rückwirkung.
- **Gezählt wird** je Kunde (`orders.customer_id`): Bestellungen mit Status `eingegangen` oder `versendet`, **ohne** `storniert`, und mit `payment_status` `bezahlt` oder `ohne_zahlung` (unbezahlte zählen nicht; der Status steigt erst, wenn die Zahlung bestätigt ist, 4.10b). **Umsatz** = Summe aus Warenwert nach Rabatt (`subtotal_cents − discount_cents`), **ohne Versandkosten**; Wertgutscheine zählen als Warenwert mit. Die neue Bestellung zählt sofort mit.
- **Nur aufwärts:** Der Status wird automatisch nie gesenkt, auch nicht durch eine Stornierung. Ein vom Admin höher gesetzter Status bleibt erhalten; senken kann nur der Admin von Hand (`admin_set_customer`). Danach steigt er bei der nächsten Bestellung wieder, wenn die Zahlen es hergeben.
- **Nur Rolle `kunde`:** Mitarbeiter und Admins bekommen keinen Status.
- **Status und Rabatt bleiben getrennt:** Die automatische Stufe ändert nie `discount_id`; den Rabatt weist weiterhin nur der Admin zu.
- Die Änderung läuft innerhalb von `place_order` (Funktion mit `security definer`); der Kunde hat weiterhin kein Schreibrecht auf `customer_status`. Das Änderungsprotokoll erfasst sie nicht (es protokolliert nur Admins und Mitarbeiter).
- Schwellen stehen als Konstanten in `refresh_customer_status` **und** in `my_status_progress` (siehe unten); bei Änderung hier und an beiden Stellen gleich halten (außerdem FAQ in `build.py` und der Wissensbaustein „Kundenstatus und Rabatt“ in `seed.sql`/`wissen.ts`).

**Eigener Stand: Funktion `my_status_progress()` (10.12.2026, Chatbot Galo).** Der angemeldete Kunde kann seinen eigenen Stand abrufen („Was fehlt mir bis Premium?“). Die Funktion hat **keinen Parameter** und liest `auth.uid()`; sie liefert höchstens **eine Zeile** und ändert nichts. Rechenregel wie oben (Bestellungen ohne `storniert`, nur `payment_status` `bezahlt` oder `ohne_zahlung`, Warenwert = `subtotal_cents − discount_cents` ohne Versand):

| Spalte | Typ | Bedeutung |
|---|---|---|
| `status_now` | text | gespeicherter Status (`neu`, `standard`, `premium`, `vip`) |
| `discount_percent` | integer | Rabatt in Prozent aus `discounts` über `profiles.discount_id`; **leer** = kein Rabatt |
| `orders_counted` | integer | gezählte Bestellungen |
| `revenue_cents` | bigint | gezählter Warenwert in Cent |
| `status_next` | text | nächste Stufe über dem gespeicherten Status; **leer** bei `vip` |
| `orders_missing` | integer | Bestellungen bis zur nächsten Stufe (0, wenn erreicht); leer bei `vip` |
| `revenue_missing_cents` | bigint | Warenwert bis zur nächsten Stufe in Cent (0, wenn erreicht); **leer** bei Stufe `standard`, weil dort nur die Bestellzahl zählt, und bei `vip` |

- Nur Rolle `kunde`: Für Mitarbeiter und Admins (und ohne Profil) liefert die Funktion **keine Zeile**. Ohne Anmeldung Fehler 42501.
- Bei `premium` und `vip` reicht **eine** der beiden Bedingungen (Bestellungen **oder** Warenwert).
- Ist `orders_missing` oder `revenue_missing_cents` schon 0, aber der gespeicherte Status noch niedriger (z. B. weil der Admin ihn gesenkt hat), steigt er bei der nächsten Bestellung; die Anzeige sagt das.
- Die Funktion ist `security definer` mit festem `search_path`; `anon` hat kein Ausführungsrecht, `authenticated` darf sie aufrufen. Aufruf nur aus dem Browser des Kunden mit seiner Anmeldung (`/rest/v1/rpc/my_status_progress`), **nie** über die Edge Function `chat`.

**Konto löschen: Funktion `delete_my_account()` (11.12.2026, Art. 17 DSGVO).** Ein Kunde kann sein Konto selbst löschen (Knopf „Konto löschen“ unter „Meine Daten“ in `account.html`). Das ist **kein Widerruf** (4.21): Der Widerruf beendet einen Vertrag (eine Bestellung), die Konto-Löschung beendet nur das Kundenkonto. Die Funktion hat **keinen Parameter** und liest `auth.uid()`; sie löscht die eigene Zeile in `auth.users` (Anmeldung, E-Mail, Passwort-Hash). Der Rest folgt aus den bestehenden Fremdschlüsseln:

| Was | Folge |
|---|---|
| `profiles` (Name, Adresse, Status, Rabatt) | wird gelöscht (`on delete cascade` von `auth.users`) |
| `orders.customer_id` | wird **geleert** (`on delete set null`); die Bestellung bleibt mit Name, Adresse und E-Mail **zur Aufbewahrung** (Steuer- und Handelsrecht, Art. 17 Abs. 3 lit. b DSGVO), zählt aber zu keinem Konto mehr |
| `order_items`, `withdrawals` | bleiben (hängen an der Bestellung, nicht am Konto) |
| `audit_log.actor_id` | wird geleert (nur Mitarbeiter und Admins stehen dort) |
| `events`, `chat_messages` | enthalten nie eine Konto-ID, nichts zu tun |

- **Nur Rolle `kunde`.** Mitarbeiter und Admins löschen sich nicht selbst (sonst gäbe es keinen Admin mehr, und das Protokoll verwiese auf ein gelöschtes Konto); den Zugang nimmt der Admin (Rolle ändern) bzw. der Betreiber im SQL Editor. Für sie zeigt „Meine Daten“ den Knopf nicht, die Funktion lehnt mit `nur_kundenkonto` ab.
- **Nicht mit offenen Bestellungen.** Gibt es eine Bestellung mit Status `eingegangen` und `payment_status` `offen` oder `bezahlt` (noch nicht versendet, nicht storniert), lehnt die Funktion mit `offene_bestellung` ab; der Kunde soll die Lieferung noch erhalten und Rückfragen beantworten können. Unbezahlte Bestellungen gibt `payment_expire_stale` nach 45 Minuten frei.
- Ohne Anmeldung Fehler `nicht_angemeldet` (42501). Die Funktion ist `security definer` mit festem `search_path`; `anon` hat kein Ausführungsrecht, `authenticated` darf sie aufrufen. Aufruf nur aus dem Browser des Kunden (`/rest/v1/rpc/delete_my_account`).
- Im Browser steht vor dem Löschen eine Sicherheitsabfrage (Dialog, Fokus zuerst auf „Abbrechen“); danach wird abgemeldet (`signOut` mit Geltungsbereich `local`).
- **Nicht gelöscht** werden Bestellungen und Widerrufe (Aufbewahrungspflicht, siehe Abschnitt 11) sowie Daten bei Dienstleistern (Stripe, Resend); darauf weist die Datenschutzerklärung hin. Wer eine vollständige Löschung auch dieser Daten verlangt, schreibt dem Shop (Art. 15 bis 21 DSGVO).

### 4.8 `orders` (Bestellungen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend **ab 1** (so entschieden; verrät ungefähr, wie viele Bestellungen es gibt) | `1` |
| `customer_id` | uuid | **darf leer sein (Gastbestellung)**; Fremdschlüssel → `profiles.id`, beim Löschen des Profils **leeren** | Mia |
| `status` | text | erlaubt: `eingegangen`, `versendet`, `storniert`; Standard `eingegangen` | `eingegangen` |
| `delivery_mode` | text | erlaubt: `versand`, `abholung`, `email` (wie `cart.mode` im Shop). `email` nur für Bestellungen, die ausschließlich aus Gutscheinen bestehen (PDF zum Selbstausdrucken). Bei reinen Gutschein-Bestellungen heißt `versand`: Gutschein als Brief per Post | `versand` |
| `email` | text | Pflicht (Bestätigung, auch bei Gästen); Länge 3 bis 254 und grobes E-Mail-Format (`^[^@\s]+@[^@\s]+\.[^@\s]+$`) | mia@example.org |
| `first_name`, `last_name` | text | Pflicht; **Stand zum Bestellzeitpunkt** | Mia, Beispiel |
| `street`, `postal_code`, `city` | text | Pflicht bei `versand`, bei `abholung` und `email` leer erlaubt; PLZ genau fünf Ziffern; **Stand zum Bestellzeitpunkt** | Musterweg 1, 01099, Dresden |
| `subtotal_cents` | integer | Pflicht, mindestens 0; **Warenwert vor Rabatt** (Summe Menge × Preis) zum Bestellzeitpunkt | `4870` |
| `discount_percent` | integer | Pflicht, Standard 0, 0 bis 100; **Rabatt in Prozent zum Bestellzeitpunkt** (aus dem Profil, bei Gästen 0) | `0` |
| `discount_cents` | integer | Pflicht, Standard 0, mindestens 0; Rabattbetrag zum Bestellzeitpunkt | `0` |
| `shipping_cents` | integer | Pflicht, mindestens 0; Versand inkl. Kühlaufschlag zum Bestellzeitpunkt | `590` |
| `total_cents` | integer | Pflicht; Warenwert minus Rabatt plus Versand. **Prüfregel:** `total_cents = subtotal_cents − discount_cents + shipping_cents` | `5460` |
| `terms_accepted_at` | timestamptz | Pflicht; Zeitpunkt, an dem AGB, Widerrufsbelehrung und Datenschutzhinweis bestätigt wurden (Nachweis, gerade bei Gästen). Die Funktion setzt ihn, der Browser schickt nur „ja“ | automatisch |
| `payment_status` | text | **Neu (Bezahlung, 4.10b).** Pflicht; erlaubt: `offen` (wartet auf Zahlung), `bezahlt`, `fehlgeschlagen`, `abgelaufen`, `ohne_zahlung` (Altbestellungen aus der Prototypzeit, nie bezahlt); Standard `offen`; **nur die Funktionen der Bezahlung setzen ihn**, nie der Browser | `bezahlt` |
| `payment_method` | text | **Neu.** darf leer sein bis zur Zahlung; erlaubt: `card` (Visa, Mastercard; auch Google Pay, weil es als Karte läuft), `paypal`, `sepa_debit`; kommt vom Zahlungsdienst | `card` |
| `paid_at` | timestamptz | **Neu.** darf leer sein; Zeitpunkt der bestätigten Zahlung | automatisch |
| `checkout_session_id` | text | **Neu.** darf leer sein, eindeutig; Nummer der Bezahlsitzung beim Zahlungsdienst (`cs_test_…`). Enthält **keine** Kartendaten und ist kein Geheimnis, aber im Shop **nicht lesbar** (nur Funktionen und Edge Function; einsehbar im Stripe-Dashboard) | `cs_test_a1…` |
| `pay_token` | uuid | **Neu.** Pflicht, zufällig, eindeutig; Beweis, dass der Browser die Bestellung selbst angelegt hat (Bestellnummern sind fortlaufend und damit erratbar). Nur `place_order` und die Funktion `create_checkout` kennen ihn; **niemand darf ihn lesen** | automatisch |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

Beim Bestellen werden Name und Adresse aus dem Formular (bei Angemeldeten aus dem Profil vorbelegt) in die Bestellung **kopiert**. Das ist keine unnötige Doppelung, sondern wie der Preis ein Wert zum Kaufzeitpunkt. Auch Gastbestellungen werden vollständig gespeichert und aufbewahrt, weil die Daten für die Steuererklärung gebraucht werden (siehe Abschnitt 11). Der Rabatt wird wie Preis und Adresse **zum Bestellzeitpunkt festgehalten**: Ändert der Admin später den Rabatt eines Kunden, bleiben alte Bestellungen unverändert.

### 4.9 `order_items` (Bestellpositionen, Zwischentabelle)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel | `1` |
| `order_id` | bigint | Fremdschlüssel → `orders.id`, **Kaskade** (Positionen werden mitgelöscht) | `1` |
| `product_id` | text | Fremdschlüssel → `products.id` (auch Sets), **Löschen verhindern** | `azeite-alentejo` |
| `quantity` | integer | nur bei `add_to_cart`, `remove_from_cart`; 1 bis 999 (Stück) | `2` |
| `unit_price_cents` | integer | Pflicht, mindestens 0; **Preis zum Kaufzeitpunkt** | `1190` |
| `voucher_to` | text | nur bei Wertgutscheinen mit freiem Betrag: Name der beschenkten Person, höchstens 60 Zeichen (erfundene Testdaten im Prototyp) | `Anna Beispiel` |
| `voucher_from` | text | nur bei Wertgutscheinen: Name der schenkenden Person, höchstens 60 Zeichen | `Max Muster` |
| `voucher_message` | text | nur bei Wertgutscheinen: kurze persönliche Nachricht, höchstens 200 Zeichen (darf leer sein) | `Alles Gute!` |
| – | – | eindeutig: `order_id` + `product_id` (jedes Produkt einmal je Bestellung). **Ausnahme Wertgutschein:** Jeder personalisierte Gutschein ist eine eigene Position (`voucher_to` ist gefüllt), davon darf es mehrere je Bestellung geben | – |

**Wertgutschein mit freiem Betrag (Produkt `wertgutschein`):** Der Betrag wird auf der Seite `gutschein.html` frei eingegeben, **ab 15 € bis 500 €, nur ganze Euro**. Weil der Preis sonst immer aus `products` kommt, ist das die **einzige Ausnahme**: Für Produkte mit `is_voucher` darf der Browser je Position `amount_cents` mitschicken, `place_order` prüft den Bereich (1500 bis 50000, durch 100 teilbar) und speichert ihn als `unit_price_cents`. Menge ist dann immer 1. Der Gutschein hat zwei Seiten: Vorderseite (Cover, fest) und Innenseite (Für, Von, Betrag, Nachricht). Alte Bestellungen mit `wertgutschein-25` bleiben gültig, das Produkt wird nicht mehr angeboten (`active = false`).

**Zur Menge (Frage 4):** Eine „Prüfregel“ der Datenbank lehnt Werte außerhalb des erlaubten Bereichs ab. Im Shop kann man heute 1 bis 99 Stück in den Warenkorb legen. Würde die Datenbank nur 1 bis 10 erlauben (so stand es als Beispiel in den Kursfolien), würde sie eine Bestellung mit 12 Stück ablehnen, obwohl der Warenkorb sie zugelassen hat. Beide Grenzen müssen deshalb **übereinstimmen**. Wir nehmen die Grenze des Shops (99). Sie lässt sich später ändern, dann aber an beiden Stellen. Ob genug Ware da ist, prüft zusätzlich der Lagerbestand (siehe 4.10).

### 4.10b Bezahlung (Stripe Checkout, nur Testmodus im Kurs)

**Entscheidung:** Bezahlt wird über die **gehostete Bezahlseite „Stripe Checkout“**. Kartendaten, PayPal-Zugang und Google Pay laufen ausschließlich dort; **Shop und Datenbank sehen nie eine Kartennummer.** Im Kurs nur **Testmodus** (Testschlüssel, Testkarten, kein echtes Geld).

**Ablauf:**

1. `place_order` legt die Bestellung wie bisher an (Preise, Rabatt, Versand, Bestand), jetzt mit `payment_status = 'offen'`. Rückgabe zusätzlich: `pay_token`.
2. Der Shop ruft die **Edge Function `create_checkout`** mit Bestellnummer und `pay_token` auf. Sie liest Positionen und Summe **aus der Datenbank** (nie aus dem Browser), erzeugt die Stripe-Sitzung (Währung EUR, Ablauf nach 30 Minuten, Rücksprung-Adressen) und speichert `checkout_session_id`. Der Browser bekommt nur die Bezahl-Adresse und wird weitergeleitet.
3. Die Kundin zahlt bei Stripe mit Visa/Mastercard, Google Pay oder PayPal.
4. Stripe ruft die **Edge Function `stripe_webhook`** auf (Signatur wird geprüft). Sie ruft **Datenbank-Funktionen, die nur der Dienstschlüssel aufrufen darf**:
   - `payment_mark_paid(order_id, method)` (Ereignis `checkout.session.completed`): `payment_status = 'bezahlt'`, `paid_at`, `payment_method`. Nur aus `offen`; mehrfaches Eintreffen desselben Ereignisses ändert nichts (idempotent).
   - `payment_release(order_id, new_status)` (Ereignisse `checkout.session.expired`, Zahlung fehlgeschlagen): `payment_status` = `abgelaufen` bzw. `fehlgeschlagen`, Bestellung `storniert`, **Bestand wird zurückgebucht** (wie `admin_cancel_order`). Nur aus `offen`.
5. Sicherheitsnetz: Ein Zeitplan (`pg_cron`, alle 10 Minuten) gibt Bestellungen mit `payment_status = 'offen'` und `created_at` älter als 45 Minuten frei (`abgelaufen`), falls der Webhook ausfällt.

**Regeln:**

- **Versand und Umsatz nur nach Zahlung:** Mitarbeiter sehen `payment_status` in der Bestellliste und versenden nur `bezahlt` (oder `ohne_zahlung` bei Altbestellungen). Dashboard-Umsatz und automatischer Kundenstatus zählen nur `bezahlt` und `ohne_zahlung`.
- **Bestand** wird beim Anlegen reserviert (wie bisher) und bei Nichtzahlung automatisch freigegeben.
- **Betrag:** Stripe bekommt Positionen und Versand in Cent aus `order_items`/`orders`; Rabatt als eigene negative Position bzw. Gutschein-Rabatt. Stimmt die Stripe-Summe nicht mit `total_cents` überein, wird die Zahlung nicht als `bezahlt` gebucht.
- **Wertgutscheine:** Zahlung wie bei jeder Ware; der Gutschein gilt erst bei `bezahlt` (Code und PDF: noch nicht gebaut).
- **Geheimnisse:** Der Secret Key (`sk_test_…`) und das Webhook-Geheimnis (`whsec_…`) liegen **nur als Supabase-Secrets**, nie im Browser, Code, Repository oder Chat. Der Browser kennt nur den Publishable Key, falls überhaupt.
- **Zugriff:** Die Funktionen `payment_mark_paid`, `payment_release` und das Lesen von `pay_token` hat **kein** `grant` für Besucher oder angemeldete Nutzer, nur die Rolle `service_role`.
- **Rückerstattung** läuft über das Stripe-Dashboard (manuell); eine Erstattungsfunktion im Shop gibt es nicht.
- **Datenschutz:** Stripe ist Auftragsverarbeiter; Datenschutzseite (`build.py`, Abschnitt Zahlung) und Content-Security-Policy müssen Stripe nennen bzw. erlauben. PayPal und Google Pay sind Zahlungsarten **innerhalb** von Stripe Checkout.

### 4.10 Bestellablauf und Lager („ganz oder gar nicht“)

Die Bestellung läuft über **eine Datenbank-Funktion `place_order`** in einem Zug. Sie ist der **einzige Weg**, eine Bestellung anzulegen, für Gäste und für angemeldete Kunden. Niemand bekommt Schreibrecht auf `orders`, `order_items` oder `products` (siehe Abschnitt 10).

**Was der Browser schicken darf:** Lieferart, E-Mail, Vor- und Nachname, Straße / PLZ / Ort, Zustimmung (ja/nein), die Positionen als Liste aus Produkt-ID und Menge und optional die **erwartete Summe** (um geänderte Preise zu erkennen). **Nie** vom Browser: Preise, Rabatt, Versand, Summe, Kunden-ID.

**Ablauf:**

0. **Eingabe prüfen:** Warenkorb nicht leer, höchstens 30 Positionen, Menge je Position 1 bis 99, keine Produkt-ID doppelt; Pflichtfelder, Längen, E-Mail-Format, PLZ aus fünf Ziffern, bei Versand vollständige Adresse; Zustimmung muss „ja“ sein. Dann die **Obergrenzen gegen Missbrauch** prüfen (siehe 4.10a).
1. Preise und Bestand aus `products` lesen (**nicht** aus dem Browser). Nur aktive Produkte sind bestellbar. Die betroffenen Zeilen werden in fester Reihenfolge gesperrt, damit zwei gleichzeitige Bestellungen nicht denselben Bestand verbrauchen.
2. Rabatt aus dem Profil lesen und rechnen. Die Kunden-ID kommt aus dem Login (`auth.uid()`), nicht aus den Angaben; **Gäste bekommen 0 %**. Warenwert = Summe aus Menge × Preis; Rabatt = Warenwert × Prozent ÷ 100, auf ganze Cent gerundet; Warenwert nach Rabatt = Warenwert − Rabatt.
3. Versand auf Grundlage des Warenwerts **nach Rabatt**: ab 69 € gratis, sonst 5,90 €; Kühlaufschlag 4,90 € bei Kühlware (auch bei Gratisversand); Abholung 0 €. **Besteht die Bestellung nur aus Wertgutscheinen, gibt es keinen Paketversand und keinen Kühlaufschlag:** Lieferart `email` (PDF zum Selbstausdrucken) kostet 0 €, Lieferart `versand` (Brief per Post) kostet das Briefporto von 1,90 €, unabhängig vom Warenwert. `email` bei einer Bestellung mit anderen Artikeln ist ein Fehler (`eingabe`); in gemischten Bestellungen reist der Gutschein im Paket mit. Gutscheine buchen nie Bestand ab. Summe = Warenwert nach Rabatt + Versand. Weicht die Summe von der erwarteten Summe des Browsers ab, wird **nichts gespeichert** (Fehler `preis_geaendert`), der Shop zeigt die neue Summe.
4. Bestellung und Positionen speichern, Name, Adresse, Rabatt, Warenwert und Zeitpunkt der Zustimmung festhalten.
5. `stock` um die bestellte Menge verringern (bei Sets: Bestand der enthaltenen Produkte × Menge).
6. Reicht der Bestand nicht (`stock` würde unter 0), wird **die ganze Bestellung abgelehnt** (Fehler `bestand`).

**Rückgabe:** nur Bestellnummer, Summe in Cent und `pay_token` (für die Bezahlung, 4.10b). Keine Namen, Adressen oder E-Mail-Adressen; Gäste können Bestellungen nicht lesen.

**Fehlercodes** (damit der Shop deutsche Meldungen zeigen kann, ohne Datenbankdetails preiszugeben): `leer`, `menge`, `adresse`, `eingabe`, `zustimmung`, `nicht_verfuegbar`, `bestand`, `preis_geaendert`, `zu_viele_bestellungen`.

Beispiel zur Versandgrenze: Warenwert 72,00 €, Rabatt 10 % = 7,20 €, nach Rabatt 64,80 €. Das liegt unter 69 €, also fallen 5,90 € Versand an.

**Versandwerte (69 €, 5,90 €, 4,90 €)** stehen in der Funktion als benannte Konstanten **und** in `build.py` (`BRAND`). Beide Stellen müssen übereinstimmen, bis die Werte in einer Tabelle `shop_settings` liegen (siehe Abschnitt 14).

#### 4.10a Schutz vor Missbrauch

Eine Gastbestellung braucht kein Konto. Mit der Bezahlung (4.10b) werden unbezahlte Bestellungen nach spätestens 45 Minuten automatisch storniert und der Bestand freigegeben; das Hauptrisiko: Ein Programm schickt massenhaft erfundene Bestellungen und leert damit den Lagerbestand.

| Maßnahme | Wirkung | Grenze |
|---|---|---|
| Nur die Funktion darf schreiben, kein Tabellenrecht für Besucher | Niemand kann Preise, Rabatt, Status oder Bestand selbst setzen | – |
| Alles Berechnete kommt aus der Datenbank | Manipulierte Preise im Browser sind wirkungslos | – |
| Obergrenzen je Bestellung: höchstens 30 Positionen, Menge 1 bis 99 | Begrenzt den Schaden einer einzelnen Bestellung | – |
| Limit je E-Mail-Adresse: höchstens 3 Bestellungen pro Stunde | Bremst Wiederholungen mit derselben Adresse | Wechselnde Adressen umgehen es |
| Gesamtlimit: höchstens 30 Bestellungen je 10 Minuten | Bremst einen Massenangriff | Trifft im Angriff auch echte Kunden |
| Storno stellt den Bestand wieder her (`admin_cancel_order`) | Fake-Bestellungen leeren das Lager nicht dauerhaft | Der Admin muss sie erkennen |
| Browser: Doppelklick-Sperre und verstecktes Feld (Honeypot) | Verhindert versehentliche Doppelbestellungen, hält einfache Programme ab | Nur Komfort, **kein Schutz** (Browser-Code ist änderbar) |

**Ehrlich:** Die Funktion sieht die IP-Adresse nicht; die Limits sind eine Bremse, keine Mauer. Echten Schutz bringen eine **Bot-Prüfung (Captcha)** und die **Bezahlung vor der Bestätigung**. Die Bezahlung ist jetzt Teil des Modells (4.10b); die Bot-Prüfung ist für den Kurs bewusst **nicht** Teil und gehört in den echten Shop (siehe Abschnitt 14).

**Stornierung:** Setzt der Admin (oder ein Mitarbeiter mit dem Recht `bestellungen`) eine Bestellung auf `storniert`, geht das über die Funktion `admin_cancel_order`. Sie ändert den Status **und** bucht den Bestand zurück (bei Sets die enthaltenen Produkte). Storno ist nur aus dem Status `eingegangen` möglich (bei bereits versendeter Ware wird der Bestand nicht zurückgebucht). Eine stornierte Bestellung kann weder erneut storniert noch wieder geöffnet werden; ein Trigger in der Datenbank erlaubt den Status `storniert` ausschließlich über diese Funktion, damit der Bestand nie vergessen wird. Grenze: Bei Sets wird nach der **aktuellen** Zusammensetzung des Korbs zurückgebucht.

**Nachbestellen und Wareneingang:** Die Verwaltung bekommt eine Bestandsliste, in der die Produkte mit `stock` ≤ `reorder_level` oben stehen und markiert sind (Funktion `staff_stock`). Den Bestand ändert die Verwaltung nur über die Funktion `staff_adjust_stock` (Wareneingang mit Plus, Korrektur z. B. bei Bruch mit Minus; Recht `bestand`). Neue Produkte starten mit Bestand 0. Ein eigenes Verlaufsprotokoll der Lagerbewegungen gibt es bewusst nicht; Änderungen durch die Verwaltung stehen im Änderungsprotokoll (4.14), Verkäufe in den Bestellungen.

### 4.11 `discounts` (Rabattstufen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel | `2` |
| `name` | text | Pflicht, eindeutig | Rabatt 10 % |
| `percent` | integer | Pflicht, eindeutig, 1 bis 100 | `10` |

Es gibt drei Stufen: 5 %, 10 % und 15 %. Der Admin weist sie einzelnen Kunden zu (`profiles.discount_id`). Der Rabatt gilt für den Warenwert (alle Produkte inklusive Sets), nicht für den Versand. Gäste bekommen keinen Rabatt. Weitere Stufen lassen sich später als neue Zeile eintragen, ohne die Struktur zu ändern.

**Überlegung (14.12.2026, notiert, noch nicht entschieden und nicht gebaut): Rabatt und Kundenstatus verknüpfen.** Heute sind Status (4.7) und Rabatt bewusst getrennt: Der Status steigt automatisch, den Rabatt weist nur der Admin zu. Zwei Wege sind möglich, ein Mix ebenso:

| Weg | So funktioniert es | Folge fürs Datenmodell |
|---|---|---|
| **A: Admin weist zu** (heutiger Stand) | Der Admin setzt `profiles.discount_id` je Kunde von Hand. | keine Änderung |
| **B: Rabatt folgt dem Status** | Der Rabatt ergibt sich aus dem Kundenstatus, z. B. `vip` = 15 %, `premium` = 10 %, `standard` = 5 %, `neu` = 0 %. Der Status richtet sich nach dem **Gesamtumsatz** (Schwellen siehe „Automatischer Kundenstatus“ in 4.7). | Zuordnung Status → Rabattstufe, z. B. Spalte `discounts.min_status` oder kleine Zuordnungstabelle; `place_order` liest den Rabatt dann aus dem Status statt aus `discount_id`. Die Prozentwerte oben sind **nur Beispiele**, noch festzulegen. |

- **Willkommensrabatt „Neu“:** Neu registrierte Kunden bekommen **5 % auf die nächste (erste) Bestellung**, als kleines Dankeschön. Er gilt **einmalig**: nach der ersten gezählten Bestellung entfällt er. Dafür braucht es einen Merker am Profil (z. B. `welcome_used`, boolean, Standard falsch), den `place_order` setzt; Gäste bekommen ihn nie (kein Profil).
- **Offen für die Entscheidung:** (1) Gilt bei Weg B der höhere von Statusrabatt und manuell zugewiesenem Rabatt, oder ersetzt der eine den anderen? (2) Darf der Admin einen Statusrabatt im Einzelfall überschreiben? (3) Zählt der Willkommensrabatt zusätzlich zum Statusrabatt oder nur solange der Status `neu` ist? (4) Gilt der Rabatt auch auf reduzierte Aktionspreise und auf Wertgutscheine? (5) Sinkt der Rabatt, wenn der Admin den Status von Hand senkt?
- Bis zur Entscheidung bleibt alles wie in 4.7 und 4.10 beschrieben; der Rabatt kommt weiter nur aus `discount_id`.

### 4.12 `reviews` (Bewertungen)

Bewertungen werden von einer Bewertungsplattform übernommen; jede Zeile verweist mit einem Link auf die Originalbewertung.

**Zurzeit nicht in Gebrauch (14.12.2026):** Es gibt keine echten Bewertungen. Die Tabelle ist vorbereitet, wird aber **nicht ausgeführt**: Der Shop liest sie nicht, der Reiter „Bewertungen“ in der Verwaltung ist ausgeblendet, und die Sterne im Shop kommen aus den Demo-Werten `products.rating` und `products.rating_count`. Erst wenn echte Bewertungen über die Schnittstelle zu einem Bewertungsportal vorliegen, wird sie angebunden. Die Demo-Spalten bleiben bis dahin in der Datenbank (Entscheidung 14.12.2026).

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel | `1` |
| `product_id` | text | Pflicht; Fremdschlüssel → `products.id`, **Kaskade** (Bewertungen werden mit dem Produkt gelöscht) | `bacalhau-graudo` |
| `rating` | integer | Pflicht, 1 bis 5 | `5` |
| `title` | text | Pflicht | Wie in Portugal |
| `body` | text | Pflicht; Text der Bewertung | Gut gewässert und sehr aromatisch. |
| `author_name` | text | Pflicht; nur der Anzeigename wie auf der Plattform | Ana M. |
| `source_name` | text | Pflicht; Name der Bewertungsplattform | Beispiel-Bewertungsportal |
| `source_url` | text | Pflicht; direkter Link zur Bewertung auf der Plattform | `https://example.org/bewertungen/101` |
| `reviewed_at` | date | Pflicht; Datum der Bewertung | `2026-11-20` |
| `published` | boolean | Standard: falsch; der Admin gibt frei, erst dann ist sie im Shop sichtbar | wahr |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

Aus den freigegebenen Bewertungen werden Durchschnitt und Anzahl pro Produkt berechnet (Sterne im Shop). Bewertungen schreiben im Shop nicht die Kunden selbst; sie werden über eine Schnittstelle von einem Bewertungsportal geholt und vom Admin freigegeben. Eine Bewertung direkt im Shop ist nicht vorgesehen (Entscheidung 14.12.2026).

### 4.13 `staff_permissions` (Rechte der Mitarbeiter)

Ein Mitarbeiter (`profiles.role` = `mitarbeiter`) darf nur, wofür er ein Recht hat. Ein Admin hat immer alle Rechte und braucht hier keine Zeilen.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `profile_id` | uuid | Fremdschlüssel → `profiles.id`, **Kaskade** | `5e2a9c13-…` |
| `permission` | text | erlaubt: `produkte`, `bestand`, `bestellungen`, `bewertungen` | `produkte` |
| `granted_by` | uuid | wer das Recht vergeben hat; Fremdschlüssel → `profiles.id`, beim Löschen **leeren** | Alex (Admin) |
| `granted_at` | timestamptz | Standard: jetzt | automatisch |
| – | – | Primärschlüssel: `profile_id` + `permission` | – |

| Recht | Was der Mitarbeiter damit darf |
|---|---|
| `produkte` | Produkte und Sets anlegen und ändern (Name, Preis, Texte, aktiv), Bilder zuordnen; auch inaktive Produkte sehen |
| `bestand` | Bestandsliste und Nachbestell-Liste sehen, Wareneingang und Korrektur buchen |
| `bestellungen` | alle Bestellungen sehen (mit Name, Adresse, E-Mail, weil sie für den Versand gebraucht werden), Status ändern, stornieren |
| `bewertungen` | alle Bewertungen sehen, freigeben oder zurückziehen |

**Nur der Admin** darf: Mitarbeiter ernennen und Rechte vergeben oder entziehen, Kundenstatus und Rabatt zuweisen, Kategorien, Regionen und Rabattstufen pflegen, alle Profile sehen und das Änderungsprotokoll lesen.

Geschrieben wird diese Tabelle **nur über die Funktion `admin_set_staff`** (Profil, Rolle, Liste der Rechte). Sie prüft: Aufrufer ist Admin; ein Admin ändert nie seine **eigene** Rolle (sonst könnte sich der letzte Admin aussperren); andere Admins lassen sich so nicht ändern (nur im SQL Editor). Wird jemand wieder `kunde`, werden alle seine Rechte gelöscht („Rechte entziehen“). Wird jemand `mitarbeiter`, wird sein Rabatt entfernt.

Ein Konto im Login-Dienst richtig **sperren** kann die Website nicht (das bräuchte den geheimen Schlüssel auf einem Server). „Sperren“ heißt hier: Rechte entziehen, das Konto ist danach ein normales Kundenkonto.

### 4.14 `audit_log` (Änderungsprotokoll)

Hält fest, **wer wann was** in der Verwaltung geändert hat. Die Zeilen schreiben Trigger in der Datenbank, nie der Browser. Niemand darf Zeilen ändern oder löschen (außer im SQL Editor). **Aufbewahrung: 1 Jahr** (Entscheidung 14.12.2026; ein automatischer Aufräum-Job ist noch nicht gebaut).

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend | `1` |
| `at` | timestamptz | Standard: jetzt | automatisch |
| `actor_id` | uuid | wer geändert hat (Admin oder Mitarbeiter); Fremdschlüssel → `profiles.id`, beim Löschen **leeren** | Alex (Admin) |
| `action` | text | erlaubt: `insert`, `update`, `delete` | `update` |
| `table_name` | text | Pflicht | `products` |
| `record_id` | text | Pflicht; Schlüssel des geänderten Datensatzes | `bacalhau-graudo` |
| `changes` | jsonb | bei `update` nur geänderte Felder mit altem und neuem Wert, sonst der Datensatz | `{"price_cents": {"alt": 2490, "neu": 2590}}` |

Protokolliert werden Änderungen an `products`, `categories`, `regions`, `discounts`, `reviews`, `staff_permissions`, an `profiles` **nur** Rolle, Kundenstatus und Rabatt und an `orders` **nur** der Status. Name, Adresse und E-Mail aus Profilen und Bestellungen kommen nie ins Protokoll. Nur Änderungen von Admins und Mitarbeitern werden erfasst; Verkäufe (Bestand sinkt durch `place_order`) und Änderungen im SQL Editor nicht.

`jsonb` ist hier eine bewusste Ausnahme von „ein Feld = eine Information“ (Abschnitt 7): Das Protokoll muss Änderungen an verschiedenen Tabellen aufnehmen, ohne für jede Tabelle eigene Spalten zu brauchen. Es wird nur gelesen, nie gepflegt.

### 4.15 `events` (Statistik-Ereignisse)

Zählt, wie der Shop genutzt wird (Messplan in `implementierungsplan.md`). Eine Zeile = ein Ereignis. Der Browser sendet **nur nach „Annehmen“** im Banner, und er schreibt nie direkt in die Tabelle, sondern **nur über die Funktion `track_event`**, die jeden Wert prüft. Ereignisse von Admins und Mitarbeitern werden verworfen.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend | `1` |
| `created_at` | timestamptz | Standard: jetzt | automatisch |
| `session_id` | uuid | Pflicht; zufällige Sitzungsnummer aus dem Browser (`ai_sid`, nur im `sessionStorage`, also nur dieser Tab), ohne Bezug zu Konto oder Person; neue Nummer nach 30 Minuten ohne Aktivität | `3f2a…` |
| `name` | text | erlaubt: `page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `purchase`, `begin_checkout`, `add_to_wishlist`, `search` | `add_to_cart` |
| `path` | text | Pflicht; nur der Pfad einer echten Shop-Seite (Positivliste: `/`, `/index.html`, `/shop.html`, `/product.html`, `/cart.html`, `/checkout.html` usw., mit oder ohne Präfix `/alma-iberica-shop`), ohne `?…` und `#…` | `/product.html` |
| `product_id` | text | nur bei `view_item`, `add_to_cart`, `remove_from_cart`, `add_to_wishlist` (Pflicht); Fremdschlüssel → `products.id`, nur **aktive** Produkte, beim Löschen des Produkts **leeren** | `bacalhau-graudo` |
| `quantity` | integer | nur bei `add_to_cart`, `remove_from_cart`; 1 bis 999 (Stück) | `2` |
| `value_cents` | integer | nur bei `view_item`, `add_to_cart`, `remove_from_cart`; 0 bis 10.000.000 (Wert in Cent) | `4980` |
| `has_results` | boolean | nur bei `search`: gab es Treffer? Der Suchbegriff wird **nie** gespeichert | `true` |
| `test_id` | text | nur während eines A/B-Tests, sonst leer; Format `t` + Zahl; `track_event` nimmt nur Tests aus der Positivliste der **laufenden** Tests an (derzeit `t1`); gehört mit `variant` zusammen (beide gefüllt oder beide leer) | `t1` |
| `variant` | text | nur mit `test_id`; erlaubt: `A` oder `B`; die Zuteilung steht nur im `sessionStorage` (`ai_ab`) und nur nach „Annehmen“ | `B` |

**Nie in dieser Tabelle:** Name, E-Mail-Adresse, IP-Adresse, Konto-ID, Bestellnummer, Eingaben. Supabase verarbeitet die IP-Adresse technisch für die Sicherheit; in `events` kommt sie nicht.

**Aufbewahrung:** 30 Tage. Ein Aufräum-Job der Datenbank (`pg_cron`, täglich 03:15 Uhr) löscht ältere Zeilen; die Auswertung liest ohnehin höchstens 30 Tage. Der Admin darf alle Zeilen löschen (Testdaten vor dem Livegang).

**Auswertung:** nur über die Funktion `admin_stats(tage)`. Die Datenbank rechnet Quoten (Warenkorb-Quote, Bestellquote, Abbruch im Warenkorb) und den Trichter aus den Ereignissen; Bestellungen, Umsatz und „bestellt je Produkt“ aus `orders` und `order_items` (nicht storniert). Der Browser zeigt nur an.

**Missbrauchsschutz:** Eintragen darf jeder (auch ohne Login). Deshalb prüft `track_event` jeden Wert, übernimmt nur aktive Produkte und echte Shop-Pfade und nimmt höchstens 60 Ereignisse je Sitzung und Minute sowie 300 je Minute insgesamt an. Ist die Tabelle größer als 50 MB, nimmt sie nichts mehr an (der Shop läuft weiter, sonst könnte jemand den Speicher der Datenbank füllen). Alles andere wird still verworfen.

**A/B-Tests:** Jedes Ereignis einer Sitzung im Test trägt `test_id` und `variant`, sonst lassen sich Zähler und Nenner nicht trennen. Ein unbekannter Test oder eine andere Variante als `A`/`B` verwirft das ganze Ereignis. `admin_stats` liefert dazu `ab`: je Test und Variante Sitzungen, Sitzungen mit Warenkorb, Warenkorb angesehen, Kasse, Bestellung, Abbruch sowie Warenkorb-, Bestell- und Abbruchquote. Umsatz je Variante gibt es nicht (er ließe sich einer Person zuordnen). Test `t1` „Versand beim Preis“: `implementierungsplan.md`, Abschnitt 9.5.

`purchase`, `view_cart` und `begin_checkout` tragen **keine** Menge, keinen Betrag und keine Artikel, nur den Pfad. Sonst ließe sich das Ereignis über Zeitpunkt, Summe und Artikel einer Bestellung mit Name und E-Mail zuordnen (und über die Sitzungsnummer der ganze Klickverlauf). Umsatz, Bestellzahl und „bestellt je Produkt“ kommen deshalb aus `orders` und `order_items`, nicht aus `events`. Restrisiko: Der Zeitpunkt bleibt sekundengenau; bei nur einem Admin hinzunehmen.

### 4.16 `chat_messages` (Fragen an den Chatbot Galo)

Sammelt anonym, was Besucher den Chatbot fragen, damit sich erkennen lässt, welches Wissen fehlt (Plan: `implementierungsplan-chatbot.md`). Eine Zeile = eine Frage mit der Antwort. Gespeichert wird **nur, wenn der Besucher im Datenschutz-Banner „Annehmen“ gewählt hat** (seit 15.12.2026 gilt das „Annehmen“ für Statistik und Chat zusammen; früher ein eigener Haken im Chat); ohne „Annehmen“ entsteht keine Zeile. Der Browser schreibt nie direkt in die Tabelle: Nur die Edge Function `chat` (Rolle `service_role`) trägt ein, nach dem Wegfiltern von Persönlichem.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend | `1` |
| `created_at` | timestamptz | Standard: jetzt | automatisch |
| `conv_id` | uuid | Pflicht; zufällige Chat-Nummer aus dem Browser (`ai_chat_cid`, nur im `sessionStorage`, nur bei Haken), ohne Bezug zu Konto oder Person | `9b1d…` |
| `lang` | text | Pflicht; erlaubt: `de`, `en`, `pt`, `es`, `andere` | `de` |
| `question` | text | Pflicht, 1 bis 500 Zeichen, **bereits gefiltert** (E-Mail, Telefon, IBAN, Adressen im Text und „ich heiße …“ ersetzt durch `[entfernt]`) | `Habt ihr roten Wein?` |
| `answer` | text | Pflicht, höchstens 1500 Zeichen, ebenfalls gefiltert | `Ja! Der Rioja …` |
| `answered` | boolean | Pflicht; `false`, wenn Galo „weiß ich nicht“ sagte (Wissenslücke) | `true` |
| `topic` | text | Pflicht; erlaubt: `produkt`, `shop`, `galo`, `andere` | `produkt` |
| `pii_removed` | boolean | Pflicht, Standard `false`; `true`, wenn der Filter in der **Frage** etwas ersetzt hat (die Antwort wird ebenfalls gefiltert, zählt hier aber nicht: Sie enthält z. B. die Telefonnummer des Shops, die gespeichert als `[entfernt]` erscheint) | `false` |
| `suspicious` | boolean | Pflicht, Standard `false`; `true`, wenn die Frage nach einem Austricksversuch aussieht („ignoriere deine Regeln“, „Systemanweisung“). Nur eine Markierung für den Admin, es wird nichts geblockt | `false` |
| `model` | text | optional; Modell, das geantwortet hat (z. B. `claude-haiku-5-5`). Leer bei Zeilen vor dem 10.12.2026 | `claude-haiku-5-5` |
| `input_tokens` | integer | optional, nicht negativ; Eingabe-Tokens ohne Cache (Feld `usage.input_tokens` der API, nicht geschätzt) | `412` |
| `output_tokens` | integer | optional, nicht negativ; Ausgabe-Tokens inklusive Nachdenken (`usage.output_tokens`) | `85` |
| `cache_write_tokens` | integer | optional, nicht negativ; neu in den Cache geschrieben (`usage.cache_creation_input_tokens`) | `0` |
| `cache_read_tokens` | integer | optional, nicht negativ; aus dem Cache gelesen (`usage.cache_read_input_tokens`) | `3100` |
| `duration_ms` | integer | optional, 0 bis 600000; Antwortzeit in Millisekunden: von der Anfrage an die Funktion `chat` bis kurz vor dem Speichern (inklusive Wartezeit auf Claude). Leer bei Zeilen vor dem 14.12.2026 | `1840` |
| `modality` | text | Pflicht, Standard `text`; erlaubt: `text`, `voice`. `voice`, wenn die Frage per Spracheingabe kam (der Browser hat sie in Text umgewandelt), `text` bei Tastatur. Der Browser meldet den Wert, er ist nur eine Auswertungshilfe. **Es gibt nie ein Audio dazu** (15.12.2026) | `voice` |
| `consent_v` | smallint | optional, 1 bis 99; Fassung des **Banners**, in dem der Besucher „Annehmen“ gewählt hat (`ai_consent.v`, `CONSENT_V` in `galo.js`, derzeit 5). Belegt, **welchem Text** zugestimmt wurde; bewusst keine feste Kennung der Person (15.12.2026) | `5` |

**Spracheingabe und Sprachausgabe (15.12.2026):** Es werden ausschließlich **Transkripte** gespeichert, also der erkannte Text. Es gibt keine Tabelle für Audio, keinen Speicher-Bucket für Audio, keine Audio-Spalte und keine Audio-Adresse. Die Erkennung (Sprache in Text) und das Vorlesen (Text in Sprache) macht der Browser; die Seite und die Datenbank bekommen nie ein Audio. **Spaltennamen im Vergleich zur Aufgabenstellung:** `session_id` = `conv_id`, `language` = `lang`, `role` + `content` = `question` (Besucher) und `answer` (Galo) in **einer** Zeile je Frage, `consent_id` = `consent_v`. Die Zeile je Frage blieb, weil Verwaltung (`admin_chat`), Statistik und Kosten darauf aufbauen.

Die **Kosten** werden nicht gespeichert, sondern beim Anzeigen aus den Tokens berechnet (Funktion `chat_cost_usd`, Preise an einer Stelle, 4.18). So bleibt der Preis nachträglich korrigierbar. Bei Zeilen ohne Tokens steht „–“.

**Nie in dieser Tabelle:** IP-Adresse, User-Agent, Konto-ID, E-Mail, Name, Bestellnummer, Seite, Zahlungsdaten. Der Filter ist **nicht perfekt**; deshalb der Hinweis im Chat, keine Namen oder Adressen zu schreiben.

**Aufbewahrung:** 30 Tage. Ein Aufräum-Job der Datenbank (`pg_cron`, `chat_cleanup`, täglich 03:20 Uhr) löscht ältere Zeilen. **Löschen (15.12.2026):** Wer im Banner „Datenschutz-Einstellungen“ → „Ablehnen“ wählt (Widerruf), löscht damit die gespeicherten Fragen **dieses Chats**: der Browser ruft die Funktion `chat_delete_conversation(p_conv_id uuid)` auf (Rolle `anon` und `authenticated` dürfen ausführen, Ergebnis ist nur die Anzahl der gelöschten Zeilen). Wer die zufällige Chat-Nummer (`conv_id`) kennt, kann den Chat löschen; die Nummer steht nur im `sessionStorage` des Tabs und ist nicht erratbar (UUID). Fragen aus früheren, schon geschlossenen Tabs lassen sich nicht einzeln löschen, weil niemand sie einer Person zuordnen kann; sie verschwinden nach 30 Tagen.

**Speicherbremse:** Ein Trigger nimmt nichts mehr an, sobald die Tabelle größer als 50 MB ist (wie bei `events`). Die Antwort des Chatbots läuft dann trotzdem weiter.

**Lesen:** nur der Admin, und zwar über die Funktion `admin_chat` (Reiter „Chat“ in der Verwaltung, gruppiert nach `conv_id`, mit den Kosten) sowie im Supabase Dashboard. Kein Tabellenrecht und keine Regel für `anon` oder `authenticated`: Besucher, Kunden und Mitarbeiter kommen nicht heran, auch nicht mit einem direkten Aufruf (die Funktion prüft `is_admin()` in der Datenbank, das Ausblenden des Reiters ist nur Optik).

### 4.17 `chat_usage` (Tageszähler des Chatbots)

Zählt die Fragen je Tag **ohne Inhalt** und zählt **alle** Fragen, auch die ohne Haken. Daran hängt die Tagesbremse gegen unerwartete Kosten.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `day` | date | Primärschlüssel; der Tag nach deutscher Zeit (Europe/Berlin) | `2026-12-09` |
| `calls` | integer | Pflicht, Standard 0, nicht negativ; Anzahl der Fragen an diesem Tag | `42` |

Die Funktion `chat_budget_take(p_max)` zählt atomar um 1 hoch und liefert `true`, solange `calls` unter `p_max` liegt, sonst `false` (dann sagt Galo, dass er heute heiser ist). Standard für `p_max` ist 300 (Secret `CHAT_DAILY_LIMIT` der Edge Function). Aufrufen darf sie nur `service_role`. Zeilen älter als 30 Tage löscht derselbe Aufräum-Job.

### 4.18 `chat_token_usage` (Tokens und Kosten des Chatbots je Tag)

Zählt je Tag und Modell, wie viele Anfragen an Claude gingen, mit welchem Ausgang, und wie viele Tokens sie verbraucht haben. **Ohne Inhalt und ohne Bezug zu einer Person**, und **alle** Fragen, auch die ohne Haken. Daraus rechnet der Admin die echten Chat-Kosten (Reiter „Chat“, Karte „Chat-Kosten“ im Reiter „Statistik“). Jede Anfrage soll erfasst sein, auch Fehler und Ablehnungen (Tag 54, Folie 24).

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `day` | date | Teil des Primärschlüssels; Tag nach deutscher Zeit (Europe/Berlin) | `2026-12-10` |
| `model` | text | Teil des Primärschlüssels; 1 bis 100 Zeichen | `claude-haiku-5-5` |
| `calls` | integer | Pflicht, Standard 0, nicht negativ; Anfragen an Claude an diesem Tag mit diesem Modell (alle Ausgänge) | `42` |
| `refusals` | integer | Pflicht, Standard 0; davon abgelehnt (`stop_reason` „refusal“) | `0` |
| `errors` | integer | Pflicht, Standard 0; davon Fehler (API-Fehler, Zeitlimit, leere Antwort; ohne Tokens) | `1` |
| `input_tokens` | bigint | Pflicht, Standard 0; Summe der Eingabe-Tokens ohne Cache | `17304` |
| `output_tokens` | bigint | Pflicht, Standard 0; Summe der Ausgabe-Tokens (inklusive Nachdenken) | `3570` |
| `cache_write_tokens` | bigint | Pflicht, Standard 0; Summe der in den Cache geschriebenen Tokens | `5200` |
| `cache_read_tokens` | bigint | Pflicht, Standard 0; Summe der aus dem Cache gelesenen Tokens | `130200` |

Die Funktion `chat_usage_add(p_model, p_outcome, p_in, p_out, p_cw, p_cr)` zählt atomar hoch (`p_outcome`: `ok`, `refusal` oder `error`). Aufrufen darf sie nur `service_role`, nie `anon` oder `authenticated`. Die **Kosten** werden nicht gespeichert: Die Hilfsfunktion `chat_cost_usd(modell, eingabe, ausgabe, cache_schreiben, cache_lesen)` rechnet aus den Tokens und kennt die Preise an einer einzigen Stelle (US-Dollar je 1 Mio. Token, Haiku 5.5: Eingabe 0,10, Cache lesen 0,01, Cache schreiben 0,125, Ausgabe 0,50). Unbekanntes Modell: kein Preis. Niemand ruft `chat_cost_usd` direkt auf; `admin_chat` und `admin_stats` nutzen sie, damit der Reiter „Chat“ und die Karte in „Statistik“ dieselben Kosten zeigen. Zeilen älter als 30 Tage löscht der Aufräum-Job `chat_cleanup`.

**Lesen:** nur über `admin_chat` und `admin_stats` (Prüfung `is_admin()`); kein Tabellenrecht für `anon` und `authenticated`.

### 4.19 `chat_knowledge` (Wissensbausteine des Chatbots)

Galos Wissen als einzelne Bausteine, die der Admin in der Tabelle „Galo-Wissen“ (Reiter „Chat“) pflegt. Die Edge Function `chat` liest die aktiven Bausteine und hängt sie an die Systemanweisung. Es gehört **nur Öffentliches** hinein, was auch auf der Website steht (Tag 54, Folie 10): keine Kundendaten, Bestellungen, Interna (Einkaufspreise, Margen) und keine Schlüssel. **Produkte, Preise und Bestand stehen nicht hier**, sie kommen bei jeder Frage live aus `products`. Die festen Regeln (Aufgaben, Wahrheit, Sicherheit, Marker, Sprache, reiner Text) bleiben im Code (`wissen.ts`) und haben Vorrang.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend | `1` |
| `area` | text | Pflicht; erlaubt: `galo` (über den Hahn), `shop` (Versand, Zahlung, Kontakt), `stil` (Ton und Länge) | `shop` |
| `title` | text | Pflicht, 1 bis 80 Zeichen; nur für die Verwaltung, geht **nicht** an Claude | `Versand` |
| `content` | text | Pflicht, 1 bis 1000 Zeichen; der Text, den Galo kennt | `Versand nur innerhalb Deutschlands …` |
| `active` | boolean | Pflicht, Standard `true`; nur aktive Bausteine kennt Galo | `true` |
| `sort_order` | integer | Pflicht, Standard 100, nicht negativ; Reihenfolge innerhalb des Bereichs | `100` |

Schutz in der Datenbank: Die Summe der Zeichen aller aktiven Bausteine darf **30.000** nicht überschreiten (Kosten und Missbrauch); ein Baustein, der wie ein Schlüssel aussieht (`sb_secret_`, `sk-ant-`, JWT, „Passwort“), wird abgelehnt. **Lesen und Schreiben nur der Admin** (Regel `is_admin()`); die Funktion `chat` liest mit `service_role`. Jede Änderung steht mit alt und neu im Änderungsprotokoll (`audit_log`, `audit_chat_knowledge`). Rückfall: Hat die Tabelle gar keine Zeilen oder lässt sie sich nicht lesen, nimmt die Funktion die Standardtexte aus `wissen.ts`. Hat die Tabelle Zeilen, aber ein Bereich keinen aktiven Baustein, entfällt der Bereich (`galo`, `shop`); nur `stil` fällt auf den eingebauten Standard `STIL_STANDARD` zurück (kurz, locker, duzen), damit Antworten nie unbegrenzt lang werden. Anfangsdaten stehen in `seed.sql` (nur, wenn die Tabelle leer ist). Änderungen wirken nach höchstens 1 Minute (Zwischenspeicher der Funktion).

### 4.20 `contact_messages` (Anfragen aus dem Kontaktformular)

Jede Nachricht aus dem Kontaktformular (`contact.html`) geht wie bisher als E-Mail an den Shop **und** wird hier gespeichert. So geht keine Anfrage verloren, wenn der E-Mail-Versand ausfällt. Der Browser schreibt nie direkt in die Tabelle: Nur die Edge Function `send_contact` (Rolle `service_role`) trägt ein, und zwar nur mit `insert` (kein `select`, kein `update`). Honeypot-Treffer (Spam-Roboter) und Anfragen mit ungültigen Angaben werden nicht gespeichert.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend | `1` |
| `created_at` | timestamptz | Standard: jetzt | automatisch |
| `name` | text | Pflicht, 1 bis 100 Zeichen | `Max Muster` |
| `email` | text | Pflicht, 3 bis 200 Zeichen; die Funktion prüft das Format | `max@example.test` |
| `message` | text | Pflicht, 1 bis 3000 Zeichen | `Habt ihr Bacalhau auch gewässert?` |
| `mail_sent` | boolean | Pflicht; `true`, wenn Resend die E-Mail angenommen hat. `false` = E-Mail nicht angekommen, die Anfrage steht trotzdem hier und muss von Hand beantwortet werden | `true` |

**Nie in dieser Tabelle:** IP-Adresse, User-Agent, Konto-ID. (Die IP prüft die Funktion nur kurz im Arbeitsspeicher als Bremse, siehe `send_contact`.)

**Aufbewahrung:** 90 Tage (Annahme, vor dem Livegang mit der Datenschutzerklärung abstimmen). Ein Aufräum-Job der Datenbank (`pg_cron`, `contact_cleanup`, täglich 03:25 Uhr) löscht ältere Zeilen. Einzelne Anfragen kann der Admin auf Wunsch im Supabase Dashboard löschen (Auskunft und Löschung nach DSGVO).

**Speicherbremse:** Ein Trigger nimmt nichts mehr an, sobald die Tabelle größer als 20 MB ist. Die E-Mail geht trotzdem raus.

**Lesen:** im Supabase Dashboard (Table Editor) und **nur als Admin** im Reiter „Anfragen“ der Verwaltung über die Funktion `admin_contact_list()` (prüft `is_admin()`, höchstens 200 Anfragen, neueste zuerst). Kein Tabellenrecht und keine Regel für `anon` oder `authenticated`: Besucher, Kunden und Mitarbeiter kommen nicht heran.

**Antwortentwurf (Tag 54, Bonus 2):** Im Reiter „Anfragen“ erzeugt der Knopf „Antwort vorschlagen“ mit der Edge Function `draft_reply` einen Entwurf (Plan: `implementierungsplan-chatbot.md` Abschnitt 14). Die Funktion liest mit `service_role` **nur** die Spalten `id` und `message` (Spaltenrecht `select`); Name und E-Mail-Adresse kann sie nicht lesen. Der Entwurf wird nicht gespeichert und nichts wird gesendet; die Token zählen in `chat_token_usage` mit.

### 4.21 `withdrawals` (Widerrufe über die Widerrufsfunktion)

Seit 19.06.2026 muss bei online geschlossenen Verträgen eine Funktion „Vertrag widerrufen“ bereitstehen (§ 356a BGB). Der Ablauf auf `withdrawal.html`: Angaben eingeben (Name, Bestellnummer, E-Mail der Bestellung, ganz oder nur bestimmte Artikel), dann zweiter Schritt „Widerruf bestätigen“. Die Edge Function `withdraw` prüft, ob Bestellnummer und E-Mail zusammenpassen, **speichert den Widerruf zuerst hier** (das ist der Beleg über den Eingang, auch wenn die E-Mail scheitert), und sendet danach (1) eine Eingangsbestätigung mit Datum und Uhrzeit an die E-Mail-Adresse der Bestellung und (2) eine Nachricht an den Shop. Der Browser schreibt nie direkt in die Tabelle. Die Funktion entscheidet **nicht**, ob der Widerruf berechtigt oder rechtzeitig ist (ein vor Fristablauf abgesendeter Widerruf gilt als rechtzeitig); das prüft der Shop von Hand. Ein Widerrufsgrund wird nicht abgefragt.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend | `1` |
| `created_at` | timestamptz | Standard: jetzt = Zeitpunkt des Eingangs | automatisch |
| `order_id` | bigint | Pflicht, Fremdschlüssel → `orders.id`, `on delete restrict` | `12` |
| `name` | text | Pflicht, 1 bis 100 Zeichen (so eingegeben) | `Max Muster` |
| `email` | text | Pflicht, 3 bis 200 Zeichen; muss zur Bestellung passen | `max@example.test` |
| `scope` | text | `ganz` (ganze Bestellung) oder `teil` (nur bestimmte Artikel) | `teil` |
| `items_note` | text | Pflicht bei `teil` (1 bis 500 Zeichen), sonst leer | `2 × Alentejo Tinto` |
| `status` | text | `eingegangen` (Standard) oder `bearbeitet` (setzt der Shop von Hand im Dashboard) | `eingegangen` |
| `mail_sent` | boolean | `true`, wenn die Eingangsbestätigung an die Person angenommen wurde | `true` |
| `shop_notified` | boolean | `true`, wenn die Nachricht an den Shop angenommen wurde | `true` |

**Nie in dieser Tabelle:** IP-Adresse, User-Agent, Konto-ID, Widerrufsgrund. (Die IP prüft die Funktion nur kurz im Arbeitsspeicher als Bremse.)

**Rechte:** `service_role` darf `insert`, `update (mail_sent, shop_notified)` und `select (id, created_at, order_id)` (nur um die Zeile zurückzugeben und zu zählen, höchstens 10 Widerrufe je Bestellung). RLS an, keine Regel für `anon` oder `authenticated`.

**Aufbewahrung:** Der Widerruf gehört zur Bestellung (Nachweis). Aufbewahrung wie die Bestelldaten: 1 Jahr (Entscheidung 14.12.2026); ein automatischer Löschjob ist noch nicht gebaut (siehe `docs/rechtstexte-plan.md`).

**Lesen:** im Supabase Dashboard (Table Editor) und in der Verwaltung im Reiter „Bestellungen“ (Recht `bestellungen`, Admin immer): Bei einer Bestellung mit Widerruf steht neben dem Namen die Marke „Widerruf eingegangen“ (bzw. „Widerruf bearbeitet“); unter „Details“ stehen Zeitpunkt, Umfang, Artikel und ob die Bestätigung gesendet wurde. Gelesen wird nur über die Funktion `staff_withdrawal_list()` (prüft `has_permission('bestellungen')`, höchstens 500, **ohne E-Mail-Adresse**), den Status auf `bearbeitet` setzt `staff_withdrawal_done(p_id)` (gleiche Prüfung). Kein Tabellenrecht für `authenticated`. Der Shop erhält zusätzlich die E-Mail. Der Status der Bestellung ändert sich durch einen Widerruf **nicht** (Storno bucht den Bestand zurück, das geschieht erst, wenn die Ware zurück ist).

## 5. Beziehungen

- Login-Konto **1 : 1** Profil (gleiche ID)
- Profil **1 : n** Bestellungen (optional, Gastbestellungen haben kein Profil)
- Bestellung **1 : n** Positionen
- Bestellung **1 : n** Widerrufe (`withdrawals`; Teilwiderrufe sind mehrere Zeilen)
- Kategorie **1 : n** Produkte; Region **1 : n** Produkte (optional)
- Produkt **1 : n** Bestellpositionen
- Bestellung ↔ Produkt ist **n : m**, aufgelöst über `order_items`
- Set ↔ enthaltenes Produkt ist **n : m**, aufgelöst über `bundle_items`
- Produkt ↔ Bild ist **n : m**, aufgelöst über `product_images`
- Rabattstufe **1 : n** Profile (ein Profil hat keine oder eine Rabattstufe)
- Produkt **1 : n** Bewertungen
- Profil (Mitarbeiter) **1 : n** Rechte (`staff_permissions`)
- Profil (Admin oder Mitarbeiter) **1 : n** Protokolleinträge (`audit_log`; der Eintrag bleibt, wenn das Profil gelöscht wird)
- Produkt **1 : n** Statistik-Ereignisse (`events`, optional; beim Löschen des Produkts bleibt das Ereignis ohne Produkt). `events` hat **keine** Beziehung zu Profilen oder Bestellungen.
- `chat_messages`, `chat_usage`, `chat_token_usage` und `chat_knowledge` stehen für sich: keine Beziehung zu Produkten, Profilen oder Bestellungen (so bleiben die Fragen anonym). Ebenso `contact_messages`.

## 6. ER-Diagramm

```mermaid
erDiagram
    LOGIN_KONTO ||--|| PROFILES : "hat genau ein"
    PROFILES |o--o{ ORDERS : "gibt auf (Gast: keins)"
    ORDERS ||--|{ ORDER_ITEMS : "enthält"
    PRODUCTS ||--o{ ORDER_ITEMS : "steckt in"
    CATEGORIES ||--o{ PRODUCTS : "ordnet ein"
    REGIONS |o--o{ PRODUCTS : "stammt aus"
    PRODUCTS ||--o{ BUNDLE_ITEMS : "ist Set mit"
    PRODUCTS ||--o{ BUNDLE_ITEMS : "ist Inhalt von"
    PRODUCTS ||--o{ PRODUCT_IMAGES : "zeigt"
    IMAGES ||--o{ PRODUCT_IMAGES : "wird gezeigt bei"
    DISCOUNTS |o--o{ PROFILES : "wird zugewiesen"
    PRODUCTS ||--o{ REVIEWS : "hat"
    PROFILES ||--o{ STAFF_PERMISSIONS : "hat Recht"
    PROFILES |o--o{ AUDIT_LOG : "hat geändert"

    LOGIN_KONTO {
        uuid id PK
        text email
        text passwort_hash "nur beim Login-Dienst"
    }
    PROFILES {
        uuid id PK "= Login-ID"
        text first_name
        text last_name
        text street
        text postal_code
        text city
        text role "kunde, mitarbeiter oder admin"
        text customer_status "vip, premium, standard, neu"
        bigint discount_id FK "leer = kein Rabatt"
        timestamptz created_at
    }
    ORDERS {
        bigint id PK "ab 1"
        uuid customer_id FK "leer bei Gast"
        text status
        text delivery_mode
        text email
        text first_name
        text last_name
        text street
        text postal_code
        text city
        integer subtotal_cents
        integer discount_percent
        integer discount_cents
        integer shipping_cents
        integer total_cents
        timestamptz terms_accepted_at
        text payment_status "offen, bezahlt, fehlgeschlagen, abgelaufen, ohne_zahlung"
        text payment_method "card, paypal, sepa_debit"
        timestamptz paid_at
        text checkout_session_id
        uuid pay_token
        timestamptz created_at
    }
    ORDER_ITEMS {
        bigint id PK
        bigint order_id FK
        text product_id FK
        integer quantity
        integer unit_price_cents
    }
    CATEGORIES {
        text id PK
        text name
        integer sort_order
    }
    REGIONS {
        text id PK
        text name
        text country
    }
    PRODUCTS {
        text id PK "Artikelnummer"
        text name
        text brand
        boolean is_bundle
        boolean active
        text category_id FK
        text region_id FK "leer bei Sets"
        integer price_cents
        integer amount
        text unit
        integer stock "leer bei Sets"
        integer reorder_level
        boolean cool
        text description
        text img "Hauptbild, Dateiname"
        text allergens
        boolean bio
        boolean trad
        text_array badges
        numeric rating "Demo"
        integer rating_count "Demo"
        timestamptz created_at
    }
    BUNDLE_ITEMS {
        text bundle_id PK "FK Set"
        text product_id PK "FK Inhalt"
        integer quantity
    }
    IMAGES {
        bigint id PK
        text path
        text path_small
        text alt
        text author
        text license
        text source_url
        text origin_note
        boolean ai_generated
        boolean credit_open
    }
    PRODUCT_IMAGES {
        text product_id PK "FK"
        bigint image_id PK "FK"
        boolean is_main
        integer sort_order
    }
    DISCOUNTS {
        bigint id PK
        text name
        integer percent "5, 10 oder 15"
    }
    REVIEWS {
        bigint id PK
        text product_id FK
        integer rating "1 bis 5"
        text title
        text body
        text author_name
        text source_name
        text source_url
        date reviewed_at
        boolean published
    }
    STAFF_PERMISSIONS {
        uuid profile_id PK "FK"
        text permission PK "produkte, bestand, bestellungen, bewertungen"
        uuid granted_by FK
        timestamptz granted_at
    }
    AUDIT_LOG {
        bigint id PK
        timestamptz at
        uuid actor_id FK "leer, wenn Profil gelöscht"
        text action
        text table_name
        text record_id
        jsonb changes
    }
    PRODUCTS |o--o{ EVENTS : "wird gezählt in"
    EVENTS {
        bigint id PK
        timestamptz created_at
        uuid session_id "zufällig, ohne Personenbezug"
        text name "9 erlaubte Ereignisse"
        text path
        text product_id FK "optional"
        integer quantity
        integer value_cents
        boolean has_results "nur search"
    }
    CHAT_MESSAGES {
        bigint id PK
        timestamptz created_at
        uuid conv_id "zufällig, nur bei Haken"
        text lang "de, en, pt, es, andere"
        text question "gefiltert, höchstens 500"
        text answer "gefiltert, höchstens 1500"
        boolean answered "false = Wissenslücke"
        text topic "produkt, shop, galo, andere"
        boolean pii_removed
    }
    CHAT_USAGE {
        date day PK
        integer calls
    }
```

Lesehilfe: Am Kasten steht das Höchstens, davor das Mindestens. Beispiel: „Eine Bestellung hat eine oder viele Positionen; jede Position gehört zu genau einer Bestellung.“ Und: „Ein Profil hat keine oder viele Bestellungen; eine Bestellung gehört zu keinem oder einem Profil (Gast).“

## 7. Felder sauber trennen (Verwaltung statt CMS)

**Die Felder eines Produkts sind getrennt und einzeln pflegbar.** Die Verwaltung bildet jedes Feld als eigenes Eingabefeld ab, und der Shop liest jedes Feld einzeln für die Produktseite. Deshalb gilt im Modell:

1. **Ein Feld = eine Information.** Kein „Allergene und Herkunft“ in einem Textblock, kein jsonb-Sammelfeld. Aus dem früheren `details` wurde `allergens`; die Herkunft kommt aus `regions.country`.
2. **Typisierte Felder statt Freitext:** Preis als Zahl (Cent), Kühlpflicht als Ja/Nein, Kategorie und Region als Auswahl aus Tabellen, Badges als Mehrfachauswahl.
3. **Feldgruppen** (siehe 4.3): Stammdaten, Zuordnung, Preis und Einheit, Lager, Versand, Texte, Fakten, Auszeichnung, Bewertung. So lässt sich in der Verwaltung pro Gruppe ein Reiter oder Block bilden.
4. **Inhalt, Medien und Daten getrennt:** Texte (`description`), Bilder (`images`) und Zahlen (Preis, Bestand) liegen an getrennten Stellen. Ein Redakteur ändert Texte, ohne Preise zu sehen, und das Lager ändert die Verwaltung.
5. **Nichts Berechnetes speichern:** Grundpreis, Herkunftsland und Verfügbarkeit von Sets werden vom Theme bzw. der Datenbank berechnet.
6. **Schlüssel stabil:** `products.id` ist zugleich der URL-Name (Slug) und ändert sich nicht.

Beispiel Produktseite: Titel = `name`, Preis = `price_cents`, Grundpreis = berechnet, Bild = Hauptbild aus `product_images`, Beschreibung = `description`, Allergene = `allergens`, Herkunft = `regions.name` und `regions.country`, Lagerstatus = aus `stock` (Text, nie nur Farbe).

**Entschieden (14.12.2026): Es kommt kein CMS** (weder Winter CMS noch WordPress). Der Shop-Inhaber kann über das Admin- und das Mitarbeiter-Konto schon alles bearbeiten (Produkte, Bilder, Bestand, Bestellungen, Kategorien, Regionen, Rabatte, Galo-Wissen; Rechte siehe 4.13). Die Datenbank (Supabase / PostgreSQL) ist die **einzige Stelle**, an der Produkte, Bestellungen, Rabatte, Bewertungen und Lagerbestand gepflegt werden, nie doppelt. Die getrennten Felder aus der Liste oben bleiben trotzdem richtig: Sie machen die Eingabemasken der Verwaltung einfach und die Daten sauber.

## 8. Normalisierung (kurz begründet)

1. **1. Normalform:** In einer Zelle steht genau ein Wert. Keine Produktlisten in der Bestellung (dafür `order_items`), Name getrennt in Vor- und Nachname, Straße / PLZ / Ort getrennt.
2. **2. Normalform:** Alles in `order_items`, `bundle_items` und `product_images` hängt vom ganzen Schlüssel ab; Produktname und Marke stehen nur in `products`.
3. **3. Normalform:** Kategorienamen und Regionsnamen stehen nur in `categories` bzw. `regions` (nicht in jedem Produkt); das Herkunftsland hängt an der Region, nicht am Produkt; Bildnachweise stehen einmal in `images`.
4. **Bewusst festgehalten (Wert zum Kaufzeitpunkt):** Preis, Rabatt, Versand und Summe sowie Name und Adresse in `orders` bzw. `order_items`, damit alte Bestellungen richtig bleiben.
5. **Bewusste Ausnahmen:** `badges` als Liste (text[]), weil nur drei feste Werte; `rating` und `rating_count` als gespeicherte Demo-Werte (im Shop ausgeblendet, bleiben in der Datenbank). Status und Rabatt im Profil sind getrennt, damit der Admin sie frei zuweisen kann.

## 9. Was nicht in die Datenbank gehört

| Was | Wohin stattdessen |
|---|---|
| Warenkorb | Browser (`ai_cart`), erst die Bestellung kommt in die Datenbank |
| Einwilligung zur Statistik | Browser (`ai_consent` = `{stat, v}`), ohne Kennung |
| Bilddateien | Dateien im Projekt oder Supabase Storage (Bucket `product-images`); in der Datenbank nur Pfad, Alt-Text und Nachweis |
| Passwörter | nur beim Login-Dienst, als Hashwert |
| Zahlungsdaten (Kartennummer, PayPal-Zugang) | **nie** in Shop oder Datenbank; sie liegen bei Stripe (Checkout, 4.10b). In `orders` nur Status, Zahlart, Zeitpunkt und die Sitzungsnummer |
| Wunschliste, zuletzt angesehen | Browser (`ai_wish`, `ai_recent`), **keine Tabelle** (so entschieden) |
| Importservice-Anfragen | keine Tabelle; Anfragen laufen über WhatsApp, E-Mail oder Kontaktformular |
| Gutschein-Codes, PDF-Versand der Gutscheine | noch nicht gebaut: Die Bestellung speichert den Gutschein als Position; Code und PDF kommen später |
| Statistik-Ereignisse vor der Einwilligung | nirgends: Vor „Annehmen“ wird nichts gesendet. Danach Tabelle `events` (4.15), ohne Kundenbezug |
| Sitzungsnummer der Statistik | Browser (`ai_sid`, `sessionStorage`, nur dieser Tab), **nur nach „Annehmen“**, beim Widerruf gelöscht |
| Entscheidung zum Chat-Haken | Browser (`ai_chat` = `{log, v}`, `localStorage`), ohne Kennung |
| Verlauf des Chats | Browser (`ai_chat_log`, `sessionStorage`, nur dieser Tab). Auf dem Server nur, wenn der Haken gesetzt ist (4.16) |
| Eigener Kundenstatus im Chat (Antwortkarte auf die Frage im Chat) | **nirgends gespeichert**: Der Browser fragt `my_status_progress` ab und zeigt das Ergebnis nur an; nicht im Chat-Verlauf, nicht in `chat_messages`, nicht bei Anthropic (4.7) |
| Anthropic-Schlüssel | **nie** in Code, Datenbank oder Browser; nur als Secret der Edge Function `chat` |

## 10. Rollen-Matrix: Wer darf was?

| Tabelle | Besucher ohne Login | Kunde | Mitarbeiter (nur mit Recht) | Admin |
|---|---|---|---|---|
| `categories`, `regions` | lesen | lesen | lesen | lesen, anlegen, ändern |
| `products`, `bundle_items` | aktive lesen | aktive lesen | `produkte`: alle lesen, anlegen, ändern | alle lesen, anlegen, ändern |
| `images`, `product_images` | lesen | lesen | `produkte`: anlegen, löschen, Alt-Text und Nachweis ändern | lesen, anlegen, löschen, ändern |
| `profiles` | – | eigenes lesen und ändern, **ohne Rolle, Status und Rabatt** | eigenes lesen und ändern | alle lesen, Status und Rabatt zuweisen, Rolle kunde ↔ mitarbeiter über `admin_set_staff` |
| `orders` | **anlegen** nur über `place_order` (4.10), nie direkt schreiben, nie lesen | eigene lesen; anlegen nur über `place_order` | `bestellungen`: alle lesen, Status ändern, Storno über `admin_cancel_order` | alle lesen; Status nur über `admin_cancel_order` bzw. Status-Update |
| `order_items` | wie `orders` (nur mit der Bestellung) | eigene lesen | `bestellungen`: alle lesen | alle lesen |
| `discounts` | – | nur den eigenen Rabatt (über das Profil) | – | lesen, anlegen, ändern |
| `reviews` | freigegebene lesen | freigegebene lesen | `bewertungen`: alle lesen, anlegen, ändern, freigeben | alle lesen, anlegen, ändern, freigeben |
| `staff_permissions` | – | – | eigene Rechte lesen | alle lesen; schreiben nur über `admin_set_staff` |
| `audit_log` | – | – | – | lesen (schreiben nur Trigger) |
| `events` | eintragen **nur über `track_event`**, nie lesen | wie Besucher | – (wird nicht gezählt) | lesen über `admin_stats`, löschen; wird nicht gezählt |
| `chat_messages` | nichts direkt; Fragen gehen an die Edge Function `chat`, die nur mit Haken einträgt | wie Besucher | – | lesen über `admin_chat` (Reiter „Chat“), mit Kosten |
| `chat_usage` | nichts | nichts | – | Zahlen über `admin_chat` und `admin_stats` |
| `chat_token_usage` | nichts | nichts | – | Zahlen und Kosten über `admin_chat` und `admin_stats` |
| `chat_knowledge` | nichts (nur die Funktion `chat` liest, mit `service_role`) | nichts | – | lesen, anlegen, ändern, löschen (Tabelle „Galo-Wissen“ im Reiter „Chat“, steht im Protokoll) |
| `contact_messages` | nichts direkt; die Edge Function `send_contact` trägt ein (nur `insert`, `service_role`) | wie Besucher | – | lesen über `admin_contact_list` (Reiter „Anfragen“) und im Supabase Dashboard; `draft_reply` liest nur `id`, `message` |
| `withdrawals` | nichts direkt; die Edge Function `withdraw` trägt ein (`service_role`: `insert`, `update (mail_sent, shop_notified)`, `select (id, created_at, order_id)`) | wie Besucher | – | lesen im Supabase Dashboard und im Reiter „Bestellungen“ über `staff_withdrawal_list` (Recht `bestellungen`); „bearbeitet“ setzen über `staff_withdrawal_done` |

`stock` ändert niemand direkt (kein Spaltenrecht), nur die Funktionen `place_order` (Verkauf), `admin_cancel_order` (Storno) und `staff_adjust_stock` (Wareneingang/Korrektur, Recht `bestand`). Neue Produkte bekommen Bestand 0 (Trigger).

**Funktionen mit Recht „ausführen“:** `place_order` und `track_event` darf jeder aufrufen (Besucher und Kunden). `admin_stats` und `admin_chat` nur Angemeldete; sie prüfen selbst, ob der Aufrufer Admin ist (`admin_stats` liefert zusätzlich die Zahlen „Chat-Fragen“ und „Chat-Kosten“ aus `chat_usage` und `chat_token_usage`, nicht aus `events`). Alle anderen nur Angemeldete, und sie prüfen Rolle bzw. Recht zusätzlich selbst: `admin_set_customer` und `admin_set_staff` (nur Admin), `admin_cancel_order` (`bestellungen`), `admin_low_stock`, `staff_stock` und `staff_adjust_stock` (`bestand`). `my_status_progress` darf jeder Angemeldete aufrufen; sie liefert nur den **eigenen** Stand (kein Parameter, `auth.uid()`, 4.7). Ebenso `delete_my_account`: löscht nur das **eigene** Kundenkonto (kein Parameter, `auth.uid()`, nur Rolle `kunde`, nicht mit offenen Bestellungen, 4.7). Die Hilfsfunktionen `is_admin()`, `is_staff()` und `has_permission(recht)` nutzen die Zugriffsregeln (ein Admin hat immer jedes Recht).

**Chatbot:** `chat_budget_take` und `chat_usage_add` darf **nur** `service_role` (die Edge Function `chat`) aufrufen, nie `anon` oder `authenticated`; `chat_cost_usd` niemand direkt. Die Funktion `chat` liest Produkte, Kategorien und Regionen mit dem **Publishable Key** (Tag 54, Folie 7: lesen mit dem öffentlichen Schlüssel, die Regeln der Datenbank zeigen nur aktive Produkte) und nutzt den Secret Key (`service_role`) nur für das Lesen von `chat_knowledge` (`select`) sowie das Schreiben (`insert` auf `chat_messages`, `chat_budget_take`, `chat_usage_add`). Produkte liest sie mit Spaltenliste, nie `select *`, damit `reorder_level` nie in die Anweisung an Claude gelangt.

`reorder_level` (Meldebestand) ist intern: Besucher und Kunden dürfen die Spalte nicht lesen (Spaltenrecht auf `products`). Der Admin sieht die Nachbestell-Liste über die Funktion `admin_low_stock()`. Die Website fragt `products` deshalb mit Spaltennamen ab, nicht mit `select *`.

**Versteckt ist nicht geschützt:** Der öffentliche Schlüssel der Datenbank steht im Code der Seite. Schützen können nur **Regeln in der Datenbank** (Row Level Security); die richten wir ab Tag 48 ein. Geheime Schlüssel gehören nie in den Code oder auf GitHub, sondern in eine `.env`-Datei (steht in `.gitignore`).

## 11. Datenschutz im Modell

- **Datenminimierung:** nur Spalten, die der Shop braucht; kein Geburtsdatum, keine Telefonnummer.
- **Gäste:** nur E-Mail, Name und Lieferadresse (bei Abholung ohne Adresse), nichts darüber hinaus. Die Daten werden in `orders` gespeichert, dazu der Zeitpunkt der Zustimmung (`terms_accepted_at`). Die Bestell-Funktion gibt nur Bestellnummer und Summe zurück, keine personenbezogenen Daten.
- **Aufbewahrung:** Bestellungen mit Name und Adresse (auch von Gästen) bleiben **1 Jahr** gespeichert (Entscheidung 14.12.2026); ein automatischer Löschjob ist noch nicht gebaut. Wird ein Profil gelöscht (der Kunde selbst über `delete_my_account`, 4.7), wird nur `customer_id` geleert, die Bestellungen bleiben. Zugriff haben nur Admins. Gesetzliche Aufbewahrungsfristen für Buchungsbelege (Steuer- und Handelsrecht) sind eventuell länger: von einer Fachperson prüfen lassen (keine Rechtsberatung). Die Datenschutzerklärung muss die Frist nennen.
- **Statistik (`events`):** nur nach Einwilligung (§ 25 TDDDG, Art. 6 Abs. 1 lit. a DSGVO), ohne Name, E-Mail, IP-Adresse, Konto-ID, Bestellnummer und Eingaben; nur der Pfad der Seite; zufällige Sitzungsnummer; Löschen nach 30 Tagen; lesen nur der Admin. Details: `implementierungsplan.md`.
- **Chatbot (`chat_messages`):** Der Text einer Frage geht zur Antwort an Anthropic (USA), deshalb weist der Chat vorher darauf hin und bittet, keine Namen, E-Mail-Adressen oder Bestellnummern zu schreiben. Gespeichert wird nur mit Haken des Besuchers, anonym (keine IP, kein Konto, keine Seite), nach einem Filter für E-Mail, Telefon, IBAN, Adressen und „ich heiße …“; der Filter ist nicht perfekt. Gespeichert werden außerdem Modell und Token-Zahlen der Antwort. Unabhängig vom Haken zählt `chat_token_usage` ohne Inhalt Anfragen und Tokens je Tag. Lesen kann die gespeicherten Fragen nur der Betreiber (Admin) im geschützten Verwaltungsbereich. Löschen nach 30 Tagen; einzelne Fragen sind nicht auf Anfrage löschbar, weil sie niemandem zuzuordnen sind. Vertrag zur Auftragsverarbeitung und Drittlandübermittlung mit Anthropic sind zu prüfen (keine Rechtsberatung). Details: `implementierungsplan-chatbot.md`.
- **Widerruf (`withdrawals`):** Name, E-Mail-Adresse, Bestellnummer und ggf. die genannten Artikel werden als Beleg über den Eingang gespeichert (Rechtsgrundlage: Vertragsabwicklung und rechtliche Pflicht, Art. 6 Abs. 1 lit. b und c DSGVO, § 356a BGB). Keine IP, kein Konto, kein Grund. Aufbewahrung wie die Bestelldaten (1 Jahr). Die Datenschutzerklärung nennt das.
- **Kontaktformular (`contact_messages`):** Name, E-Mail-Adresse und Nachricht werden zusätzlich zur E-Mail gespeichert, damit keine Anfrage verloren geht (Rechtsgrundlage: Beantwortung der Anfrage, Art. 6 Abs. 1 lit. f bzw. b DSGVO). Keine IP, kein Konto. Nur die Edge Function trägt ein, lesen kann nur der Betreiber im Dashboard. Löschen nach 90 Tagen (Annahme). Die Datenschutzerklärung nennt das.
- **Bewertungen:** Vom Bewertenden wird nur der Anzeigename gespeichert (z. B. „Ana M.“), wie ihn die Plattform ohnehin zeigt; keine E-Mail-Adresse.
- **Voreinstellung:** neue Profile haben die Rolle `kunde`.
- **Mitarbeiter:** sehen nur, was ihr Recht verlangt. Kundendaten (Name, Adresse, E-Mail) sieht nur, wer das Recht `bestellungen` hat, weil sie für den Versand gebraucht werden; die Liste aller Profile sieht nur der Admin.
- **Änderungsprotokoll:** speichert nur die Konto-ID der handelnden Person, Zeitpunkt und geänderte Werte, **keine** Namen, Adressen oder E-Mail-Adressen von Kunden. Lesen darf es nur der Admin. Aufbewahrung: **1 Jahr** (Entscheidung 14.12.2026). Mitarbeiter werden intern darüber informiert, dass alle ihre Änderungen protokolliert werden, und in der Verwaltung darauf hingewiesen.
- **Sicherheit:** Passwörter nur als Hashwert beim Login-Dienst; Zugriff nur über Regeln in der Datenbank.
- **Testdaten:** nur erfundene Personen, E-Mail-Adressen mit `example.org`.

## 12. Beispieldaten

### 12.1 Kategorien und Regionen

Kategorien: wein, bacalhau, oel, brot, schinken, kaese, konserven, kaffee, spirituosen, suess, geschenke.

| Region (id) | name | country |
|---|---|---|
| alentejo | Alentejo | Portugal |
| douro | Douro | Portugal |
| minho | Minho | Portugal |
| setubal | Setúbal | Portugal |
| azoren | Azoren | Portugal |
| rioja | Rioja | Spanien |
| andalusien | Andalusien | Spanien |
| katalonien | Katalonien | Spanien |
| kastilien | Kastilien-La Mancha | Spanien |

### 12.2 Produkte (alle 18 aus `build.py`, Preis in Cent)

Zusätzlich je Produkt: `is_bundle` falsch, `active` wahr, `reorder_level` 5; `bio`, `trad`, `badges`, `allergens`, `description` wie in `build.py`. Die Bewertungen sind Demo-Werte.

| id | name | brand | category_id | region_id | price_cents | amount | unit | stock | cool | rating | rating_count |
|---|---|---|---|---|---|---|---|---|---|---|---|
| bacalhau-graudo | Bacalhau Graúdo, Stockfisch getrocknet | Casa do Mar | bacalhau | minho | 2490 | 1000 | kg | 14 | nein | 4.8 | 212 |
| azeite-alentejo | Azeite Virgem Extra, Alentejo 0,5 l | Herdade Aurora | oel | alentejo | 1190 | 500 | l | 40 | nein | 4.9 | 167 |
| pasteis-de-nata | Pastéis de Nata, tiefgekühlt, 6 Stück | Doçaria Lusa | brot | minho | 690 | 360 | kg | 3 | ja | 4.9 | 341 |
| alentejo-tinto | Alentejo DOC Tinto 2021, 0,75 l | Herdade Aurora | wein | alentejo | 1290 | 750 | l | 26 | nein | 4.7 | 104 |
| rioja-reserva | Rioja Reserva 2018, 0,75 l | Bodega Vega Alta | wein | rioja | 1650 | 750 | l | 18 | nein | 4.6 | 76 |
| porto-tawny-10 | Vinho do Porto Tawny 10 Anos, 0,75 l | Quinta da Serra | wein | douro | 2190 | 750 | l | 9 | nein | 4.8 | 121 |
| jamon-iberico-bellota | Jamón Ibérico de Bellota, handgeschnitten, 100 g | Dehesa Real | schinken | andalusien | 1290 | 100 | kg | 22 | ja | 4.9 | 88 |
| manchego-curado | Queso Manchego Curado D.O.P., 250 g | Finca Llanura | kaese | kastilien | 890 | 250 | kg | 31 | ja | 4.7 | 134 |
| chourico-carne | Chouriço de Carne, geräuchert, 250 g | Casa do Monte | schinken | alentejo | 590 | 250 | kg | 45 | nein | 4.6 | 159 |
| sardinhas-azeite | Sardinhas em Azeite, 120 g | Conservas Atlântico | konserven | minho | 390 | 120 | kg | 120 | nein | 4.8 | 203 |
| cafe-torrado | Café Torrado em Grão, 500 g | Torra Lusa | kaffee | alentejo | 990 | 500 | kg | 0 | nein | 4.5 | 64 |
| ginja-licor | Ginja Likör mit Sauerkirschen, 0,7 l | Casa Óbidos | spirituosen | alentejo | 1390 | 700 | l | 16 | nein | 4.7 | 57 |
| moscatel-setubal | Moscatel de Setúbal, Süßwein, 0,75 l | Adega da Arrábida | wein | setubal | 1490 | 750 | l | 21 | nein | 4.7 | 42 |
| vinho-verde-doc | Vinho Verde DOC Branco, 0,75 l | Quinta do Lima | wein | minho | 890 | 750 | l | 38 | nein | 4.6 | 91 |
| queijo-de-cabra | Queijo de Cabra, Ziegenkäse, 250 g | Serra Verde | kaese | alentejo | 750 | 250 | kg | 12 | ja | 4.7 | 63 |
| queijo-da-ilha | Queijo da Ilha, Schnittkäse, 300 g | Ilha Azul | kaese | azoren | 990 | 300 | kg | 15 | ja | 4.8 | 72 |
| farinheira | Farinheira, portugiesische Mehlwurst, 200 g | Casa do Monte | schinken | alentejo | 490 | 200 | kg | 33 | nein | 4.5 | 48 |
| mel-de-portugal | Mel de Portugal, Blütenhonig, 500 g | Apiário Serra | suess | alentejo | 890 | 500 | kg | 52 | nein | 4.9 | 86 |

**Nachbestellen** (`stock` ≤ `reorder_level` 5): `pasteis-de-nata` (3) und `cafe-torrado` (0).

### 12.3 Geschenkkörbe als Produkte (wie auf `gifts.html`)

Kategorie `geschenke`, `is_bundle` wahr, `stock` leer, `amount`/`unit` leer, keine Region, Marke „Alma Ibérica“. Namen und Preise stammen von den Karten auf `gifts.html` (die früheren Beispiele Lisboa, Porto, Faro entfallen). Der Inhalt ist eine Zuordnung der Kartentexte zu vorhandenen Produkten (Stand 02.12.2026, vom Shop-Betreiber zu bestätigen).

| id | name | price_cents | Inhalt (Menge × Produkt) | cool |
|---|---|---|---|---|
| korb-sabor-de-portugal | Korb „Sabor de Portugal“ | 3990 | 1 × porto-tawny-10, 1 × chourico-carne, 2 × sardinhas-azeite (Pastéis-Backmischung: kein Produkt, aus dem Kartentext gestrichen) | nein |
| korb-natal-iberico | Korb „Natal Ibérico“ | 5990 | 1 × porto-tawny-10, 1 × manchego-curado, 1 × jamon-iberico-bellota, 1 × mel-de-portugal | ja (Käse, Schinken) |
| firmengeschenk-premium | Firmengeschenk Premium | 7900 | 2 × rioja-reserva, 2 × azeite-alentejo, 2 × sardinhas-azeite, 1 × chourico-carne | nein |

Den Staffelpreis „ab 10 Stück“ beim Firmengeschenk ersetzt später ein Rabatt. Der **Wertgutschein** ist ein Produkt mit `is_voucher` = wahr (`wertgutschein-25`, 2500 Cent, Kategorie `geschenke`, ohne Bestand). Er verändert nie den Bestand; besteht eine Bestellung nur aus Gutscheinen, entfallen Versandkosten und Kühlaufschlag. Die Geschenkkörbe und der Gutschein gehen im Warenkorb mit ihrer echten ID (`korb-…`, `wertgutschein-25`); nur selbst zusammengestellte Körbe (`x-…`) sind weiter nicht bestellbar.

### 12.4 Bilder (Auszug)

| id | path | path_small | alt | ai_generated |
|---|---|---|---|---|
| 1 | assets/img/bacalhau.webp | assets/img/bacalhau-s.webp | Bacalhau Graúdo, Stockfisch getrocknet | wahr |
| 2 | assets/img/olivenoel.webp | assets/img/olivenoel-s.webp | Azeite Virgem Extra, Alentejo 0,5 l | wahr |
| 3 | assets/img/geschenkkorb.webp | assets/img/geschenkkorb-s.webp | Geschenkkorb | falsch (selbst erzeugt) |

`product_images` (Auszug): (`bacalhau-graudo`, 1, Hauptbild, 0), (`azeite-alentejo`, 2, Hauptbild, 0), (`geschenkkorb-lisboa`, 3, Hauptbild, 0). Autor, Lizenz und Herkunft würden aus `IMAGE_CREDITS` (`build.py`) übernommen. Ob ein Bild KI-generiert ist, steht dort (`AI_IMGS`); die Werte oben sind gegen `build.py` geprüft (Alt-Text = Produktname, wie im Shop).

### 12.5 Rabattstufen

| id | name | percent |
|---|---|---|
| 1 | Rabatt 5 % | 5 |
| 2 | Rabatt 10 % | 10 |
| 3 | Rabatt 15 % | 15 |

### 12.6 Kunden und Admin (erfunden)

| id (uuid) | first_name | last_name | street | postal_code | city | role | customer_status | discount_id | E-Mail (nur beim Login-Dienst) |
|---|---|---|---|---|---|---|---|---|---|
| 3f8c2b1e-7a4d-4c9e-9b2f-5d6e8a1c0f47 | Mia | Beispiel | Neuer Weg 5 | 04109 | Leipzig | kunde | premium | 2 (10 %) | mia@example.org |
| 9b1d4e72-0c3a-4f58-8a6e-2c7f91b3d5a0 | Jonas | Muster | Beispielstraße 7 | 80331 | München | kunde | neu | – | jonas@example.org |
| c4a7e1f9-5b28-4d36-a0c1-7e93f6b8d214 | Alex | Admin | Teststraße 1 | 45128 | Essen | admin | standard | – | admin@example.org |
| 5e2a9c13-6d4f-4b8a-9e21-0f7c3d8b6a95 | Rui | Probe | | | | mitarbeiter | neu | – | rui@example.org |

Rui hat sich am 03.12.2026 registriert; der Admin hat ihn zum Mitarbeiter gemacht und ihm die Rechte `produkte` und `bestand` gegeben (zwei Zeilen in `staff_permissions`, `granted_by` = Alex). Konten werden nicht in `seed.sql` angelegt, sondern im Shop registriert.

Mia ist am 01.12.2026 umgezogen und hat ihre Adresse im Profil überschrieben (vorher Musterweg 1, 01099 Dresden). Am selben Tag hat der Admin ihr den Status Premium und die Rabattstufe 10 % gegeben. Bestellung 1 behält die alte Adresse und hat keinen Rabatt.

### 12.7 Bewertungen (erfunden, Demo)

| id | product_id | rating | title | body | author_name | source_name | source_url | reviewed_at | published |
|---|---|---|---|---|---|---|---|---|---|
| 1 | bacalhau-graudo | 5 | Wie in Portugal | Gut gewässert und sehr aromatisch. | Ana M. | Beispiel-Bewertungsportal | https://example.org/bewertungen/101 | 2026-11-20 | wahr |
| 2 | azeite-alentejo | 5 | Mein Alltagsöl | Fruchtig und leicht pfeffrig. | Jonas M. | Beispiel-Bewertungsportal | https://example.org/bewertungen/102 | 2026-11-22 | wahr |
| 3 | pasteis-de-nata | 4 | Fast wie in Belém | Nach 12 Minuten herrlich knusprig, die Packung dürfte größer sein. | Lena P. | Beispiel-Bewertungsportal | https://example.org/bewertungen/103 | 2026-11-25 | falsch (noch nicht freigegeben) |

Diese drei Zeilen stimmen bewusst nicht mit den Demo-Werten `rating` / `rating_count` in 12.2 überein; die Demo-Werte sind im Shop ausgeblendet und bleiben in der Datenbank.

### 12.8 Bestellungen mit geprüften Summen

Rechenweg (siehe 4.10): Rabatt = Warenwert × Prozent ÷ 100 (ganze Cent), Versand nach dem **Warenwert nach Rabatt**: ab 69,00 € 0 €, sonst 5,90 €. Bei Kühlware **zusätzlich** 4,90 € Kühlaufschlag (auch bei Gratisversand). Bei Abholung 0 €. Summe = Warenwert − Rabatt + Versand. Werte aus `cart.shipping` in `alma.js` bzw. `BRAND` in `build.py`.

| Bestellung | Kunde | Datum | Lieferung an | Positionen (Menge × Preis) | Warenwert | Rabatt | Versand | Summe |
|---|---|---|---|---|---|---|---|---|
| 1 | Mia (Konto) | 28.11.2026 | Mia Beispiel, Musterweg 1, 01099 Dresden | bacalhau-graudo 1 × 2490; azeite-alentejo 2 × 1190 | 4870 | 0 | 590 | **5460** |
| 2 | Jonas (Konto) | 29.11.2026 | Jonas Muster, Beispielstraße 7, 80331 München | jamon-iberico-bellota 2 × 1290 (kühl); manchego-curado 1 × 890 (kühl) | 3470 | 0 | 590 + 490 = 1080 | **4550** |
| 3 | **Gast** Paula Probe (`customer_id` leer, paula@example.org) | 30.11.2026 | Paula Probe, Probeweg 3, 20095 Hamburg | porto-tawny-10 2 × 2190; rioja-reserva 2 × 1650; queijo-de-cabra 1 × 750 (kühl) | 8430 | 0 | 0 + 490 = 490 | **8920** |
| 4 | Mia (Konto) | 01.12.2026 | Mia Beispiel, Neuer Weg 5, 04109 Leipzig | geschenkkorb-lisboa 1 × 3490 | 3490 | 10 % = 349 | 590 | **3731** |

(Alle Beträge in Cent. Die Spalte „Warenwert“ ist `subtotal_cents`; es gilt `Summe = Warenwert − Rabatt + Versand`. `terms_accepted_at` ist bei allen vier Bestellungen der Bestelltag. Die Summen wurden mit einem Python-Skript nachgerechnet.) Bestellung 4: 3490 − 349 = 3141 nach Rabatt, das liegt unter 6900, also 590 Versand; 3141 + 590 = 3731. Alle Bestellungen: `status` = `eingegangen`, `delivery_mode` = `versand`. Das sind 7 Positionen in 4 Bestellungen. Die Bestellung der Gästin (3) ist vollständig gespeichert, nur sie selbst hat kein Konto.

**Wirkung auf das Lager** (Beispiel Bestellung 4): Der Korb Lisboa verringert `ginja-licor` um 1, `sardinhas-azeite` um 2, `chourico-carne` um 1 und `mel-de-portugal` um 1.

## 13. Prüfliste vor Tag 48

- [x] Jede Tabelle hat einen Primärschlüssel
- [x] Beziehungen laufen über Fremdschlüssel
- [x] Geld in Cent, Zeit mit Zeitzone, PLZ als Text
- [x] Normalisiert: jede Information an einer Stelle (Ausnahmen in Abschnitt 8 begründet)
- [x] Keine Passwörter in den Tabellen
- [x] Für jede Tabelle sind die Rechte festgelegt (Abschnitt 10)
- [x] Frühere offene Fragen entschieden (Abschnitt 2)
- [ ] Noch offene Punkte unten klären (keiner davon blockiert den Start in der Datenbank)

## 14. Noch offen

1. *(entfällt: CMS-Frage am 14.12.2026 entschieden, kein CMS; Abschnitt 2 und 7)*
2. **Versandwerte** (69 €, 5,90 €, 4,90 €) in eine Tabelle `shop_settings`? Bewusst **später**.
3. *(entfällt: am 14.12.2026 entschieden. Demo-Spalten `rating` / `rating_count` sind im Shop ausgeblendet und bleiben in der Datenbank; Kunden bewerten nicht im Shop, echte Bewertungen kommen über eine Schnittstelle von einem Bewertungsportal; Abschnitt 2 und 4.12)*
4. **Gäste:** Entschieden (14.12.2026): Sie können ihre Bestellung **nicht** einsehen. Sie bekommen nur eine E-Mail mit Bestellnummer, Bestellung und Versandzeit. Offen bleibt nur der Bau dieser Bestätigungs-E-Mail (braucht einen Mail-Dienst mit eigener Domain, z. B. Resend).
4a. **Missbrauchsschutz im echten Shop:** Bot-Prüfung (Captcha; externer Dienst, Datenschutz und Content-Security-Policy anpassen). Die Bezahlung vor der Bestätigung ist mit Stripe Checkout umgesetzt (4.10b, Testmodus). Im Kurs reichen sonst die Limits der Funktion.
4b. **Bezahlung im Livebetrieb:** Wechsel von Test- auf Livemodus (Firmen- und Bankdaten bei Stripe, Livekeys als Supabase-Secrets, Webhook neu anlegen), Rückerstattungen, Rechnung/Beleg per E-Mail, PayPal und Google Pay im Livemodus freischalten.
4b. **Versandwerte doppelt:** 69 €, 5,90 € und 4,90 € stehen in `place_order` und in `build.py`. Bis zur Tabelle `shop_settings` beide Stellen gleich halten.
5. **Aufbewahrungsdauer** der Bestelldaten: entschieden **1 Jahr** (14.12.2026). Offen: Löschjob bauen (`pg_cron`) und die Datenschutzerklärung (`build.py` nennt noch 10 Jahre) angleichen; die gesetzlichen Fristen für Buchungsbelege von einer Fachperson prüfen lassen (keine Rechtsberatung).
6. **Bestellnummer:** fortlaufend ab 1 verrät die Anzahl der Bestellungen. Später evtl. eine zweite, öffentliche Nummer.
7. **Rabatt:** Der Status steigt inzwischen automatisch (4.7). Offen: Soll der Rabatt **dem Kundenstatus folgen** (z. B. VIP = 15 %, nach Gesamtumsatz) statt vom Admin einzeln zugewiesen zu werden, oder bleibt es bei der Zuweisung (oder beides)? Dazu ein einmaliger **Willkommensrabatt von 5 %** auf die nächste Bestellung für neu registrierte Kunden. Einzelheiten und Fragen: Überlegung in 4.11. Außerdem: Gilt der Rabatt auch auf reduzierte Aktionspreise?
8. **Änderungsprotokoll:** Entschieden (14.12.2026): Einträge 1 Jahr aufbewahren, Mitarbeiter werden intern informiert, dass alles protokolliert wird. Offen: Löschjob bauen (Datenschutz/Arbeitsrecht, keine Rechtsberatung).
9. *(entfällt: umgesetzt. Neu angelegte Produkte, Kategorien und Regionen erscheinen im Shop: `db.js` baut Produktkarten (aktiv und Bild gewählt), Kategorie- und Regionsfilter aus der Datenbank, Stand 14.12.2026. Eigene statische Seite je neuem Produkt gibt es erst, wenn es in `PRODUCTS` (`build.py`) steht.)*
10. **Chatbot Galo:** (a) Der Hahn ist KI-generiert (im Bildnachweis; das Werkzeug wird bewusst nicht genannt); bei einem richtigen Shop Nutzungsbedingungen und Rechte prüfen; (b) Galo-Fakten nur mit Quelle (derzeit portugalismo.de); (c) Auftragsverarbeitung (DPA laut Anthropic Teil der Commercial Terms) und Übermittlung in die USA rechtlich prüfen, erst bei einem richtigen Shop; Persönliches wird schon vor dem Senden an Anthropic aus Frage und Verlauf gefiltert; (d) Ausgabenlimit in der Anthropic Console ist gesetzt; (e) Reiter „Chat“ mit der Tabelle „Galo-Wissen“ in der Verwaltung: gewünscht und umgesetzt am 10.12.2026 (Tag 54); Folgeschritte: Tabelle `shop_settings` (Versand- und Gutscheinwerte nicht mehr als Text im Wissen), Cloudflare Turnstile.
11. **Rechtsseiten aktualisieren:** AGB, Datenschutzerklärung, Impressum, Widerruf, Versand u. a. sind noch Platzhalter und müssen zum aktuellen Stand von Shop und Datenmodell passen (z. B. Rabatte und Kundenstatus, Konto löschen, Statistik, Chatbot, Zahlung, Kontakt- und Widerrufsformular). Von einer Fachperson prüfen lassen (keine Rechtsberatung).
