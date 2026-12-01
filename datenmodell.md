# Datenmodell – Alma Ibérica Online Shop

Stand: 01.12.2026 (Kurs Tag 47, überarbeitet nach den Entscheidungen zu den offenen Fragen). Dieses Dokument ist der **Bauplan** für die Datenbank (Supabase / PostgreSQL), die ab Tag 48 angelegt wird.
**Regel:** Änderungen am Datenmodell erst hier eintragen, dann in der Datenbank und im Code umsetzen.

Alle Personen, Adressen, E-Mail-Adressen, Bewertungen und Preise sind erfundene Demo-Daten. Keine echten personenbezogenen Daten verwenden.

## 1. Ausgangslage

| Was | Heute | Künftig |
|---|---|---|
| Produkte | fest in `build.py` (`PRODUCTS`, 18 Stück), daraus entstehen alle Seiten | einmal in der Datenbank pflegen (später im CMS) |
| Bilder | Dateien in `assets/img`, Herkunft in `IMAGE_CREDITS` (`build.py`) | Tabelle `images` (Pfad, Alt-Text, Bildnachweis) |
| Geschenkkörbe | nur Teaser auf `gifts.html`, im Warenkorb ohne Produkt-ID (`x-…`) | echte Produkte vom Typ „Set“ |
| Warenkorb | Browser (`ai_cart`) | bleibt im Browser, bis bestellt wird |
| Bestellung | Demo ohne Speicherung | Tabellen `orders` und `order_items` |
| Konto | nur Formulare | Login-Dienst + Tabelle `profiles` |

## 2. Entscheidungen

| Frage | Entscheidung | Folge im Modell |
|---|---|---|
| Gastbestellung ohne Konto? | **Ja** | `orders.customer_id` darf leer sein; E-Mail steht in der Bestellung |
| Lieferadresse je Bestellung? | **Ja**; die Adresse im Profil darf später überschrieben werden | Name und Adresse werden in `orders` festgehalten (Wert zum Kaufzeitpunkt) |
| Bewertungen? | **Ja, als Demo-Daten** | `products.rating` und `products.rating_count` |
| Maximale Menge | 1–99 wie im Shop (Erklärung siehe 4.9) | Prüfregel `quantity` 1 bis 99 |
| Geschenkkörbe | **eigene Produkte** (z. B. Lisboa, Porto, Faro) mit unterschiedlichem Inhalt | `products.is_bundle` + Tabelle `bundle_items` |
| Lagerbestand | **sinkt bei jeder Bestellung**; die Verwaltung soll wissen, wann nachbestellt wird | Bestellung ändert `stock`; Spalte `reorder_level` (Meldebestand) |
| Kategorien / Regionen | **eigene Tabellen** | `categories`, `regions` |
| Bilder | **eigene Tabelle** | `images` + Zwischentabelle `product_images` |

## 3. Überblick: neun Tabellen

| Tabelle | Zweck |
|---|---|
| `categories` | Produktkategorien (Wein, Käse, …, Geschenkkörbe) |
| `regions` | Herkunftsregionen mit Land |
| `products` | Produkte **und** Geschenkkörbe (Sets) |
| `bundle_items` | Inhalt eines Geschenkkorbs (Set → enthaltene Produkte) |
| `images` | Bilddateien mit Alt-Text und Bildnachweis |
| `product_images` | Zuordnung Produkt ↔ Bilder (Hauptbild, Reihenfolge) |
| `profiles` | Kundenprofile (Konto beim Login-Dienst) |
| `orders` | Bestellungen (mit Kontakt- und Lieferdaten zum Kaufzeitpunkt) |
| `order_items` | Bestellpositionen |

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

Die Felder sind bewusst nach Aufgabe gruppiert (wichtig fürs CMS, siehe Abschnitt 7).

| Gruppe | Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|---|
| Stammdaten | `id` | text | Primärschlüssel; klein, Ziffern, Bindestriche (= Artikelnummer, auch URL) | `bacalhau-graudo` |
| | `name` | text | Pflichtfeld | Bacalhau Graúdo, Stockfisch getrocknet |
| | `brand` | text | Pflichtfeld | Casa do Mar |
| | `is_bundle` | boolean | Standard: falsch; wahr = Geschenkkorb (Set) | falsch |
| | `active` | boolean | Standard: wahr (im Shop sichtbar) | wahr |
| | `created_at` | timestamptz | Standard: jetzt | automatisch |
| Zuordnung | `category_id` | text | Pflicht; Fremdschlüssel → `categories.id` | `bacalhau` |
| | `region_id` | text | **darf leer sein** (Sets); Fremdschlüssel → `regions.id` | `minho` |
| Preis und Einheit | `price_cents` | integer | Pflichtfeld, mindestens 0 | `2490` |
| | `amount` | integer | Pflichtfeld, größer 0; Gramm bzw. Milliliter (für den Grundpreis) | `1000` |
| | `unit` | text | Pflichtfeld; erlaubt: `kg`, `l` | `kg` |
| Lager | `stock` | integer | mindestens 0; **Pflicht bei Einzelprodukten, leer bei Sets** | `14` |
| | `reorder_level` | integer | mindestens 0, Standard 5; Meldebestand: ab hier nachbestellen | `5` |
| Versand | `cool` | boolean | Standard: falsch; kühlpflichtig. Bei Sets nicht gepflegt, sondern aus dem Inhalt abgeleitet | falsch |
| Texte | `description` | text | – | Handverlesener Gadus morhua … |
| Fakten | `allergens` | text | Standard: „keine“ | Fisch (Dorsch) |
| | `bio`, `trad` | boolean | Standard: falsch | `trad` = wahr |
| Auszeichnung | `badges` | text[] | Standard: leer; erlaubt: `bestseller`, `new`, `import` (das Badge „Kühlpflichtig“ kommt aus `cool`) | `{import}` |
| Bewertung (Demo) | `rating` | numeric(2,1) | 0 bis 5, darf leer sein; **Demo-Wert** | `4.8` |
| | `rating_count` | integer | mindestens 0, Standard 0; **Demo-Wert** | `212` |

Zusätzliche Regel: `stock` ist Pflicht, wenn `is_bundle` falsch ist (Prüfregel). Bilder stehen nicht hier, sondern in `images` / `product_images` (4.6, 4.7).
Nicht gespeichert, weil berechnet: **Grundpreis** (`price_cents / amount * 1000`) und **Herkunftsland** (aus der Region).
Bewertungen sind hier Demo-Daten; mit echten Bewertungen kommt später eine Tabelle `reviews`, und `rating`/`rating_count` werden daraus berechnet.

### 4.4 `bundle_items` (Inhalt der Geschenkkörbe)

Ein Geschenkkorb ist ein Produkt mit `is_bundle` = wahr. Was drin ist, steht hier (Zwischentabelle, Produkt ↔ Produkt).

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `bundle_id` | text | Fremdschlüssel → `products.id` (der Korb), **Kaskade**; der Korb muss `is_bundle` = wahr sein | `geschenkkorb-lisboa` |
| `product_id` | text | Fremdschlüssel → `products.id` (Inhalt), **Löschen verhindern**; darf selbst kein Set sein | `sardinhas-azeite` |
| `quantity` | integer | Pflicht, 1 bis 99 | `2` |
| – | – | Primärschlüssel: `bundle_id` + `product_id` | – |

**Lager bei Sets:** Ein Set hat keinen eigenen Bestand. Verfügbar sind so viele Körbe, wie die Bestandteile hergeben (kleinster Wert aus Bestand ÷ Menge je Bestandteil). Bestellt jemand einen Korb, sinkt der Bestand der **enthaltenen Produkte**. Kühlaufschlag: gilt, wenn ein Bestandteil `cool` ist.

### 4.5 `images` (Bilder)

Die Bilddatei bleibt eine Datei im Projekt; die Tabelle hält Pfad, Alt-Text und den **Bildnachweis** (heute `IMAGE_CREDITS` in `build.py`, Pflicht laut CLAUDE.md).

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel | `1` |
| `path` | text | Pflicht, eindeutig; Hauptdatei | `assets/img/bacalhau.webp` |
| `path_small` | text | darf leer sein; kleine Variante (180×240, `-s`) | `assets/img/bacalhau-s.webp` |
| `alt` | text | Pflicht, bei Produktbildern nicht leer (reine Dekoration: leer erlaubt) | Bacalhau Graúdo, Stockfisch getrocknet |
| `author` | text | Urheber | Alma Ibérica (Eigenleistung) |
| `license` | text | Lizenz (mit Version) | KI-generiert, keine Rechte Dritter bekannt |
| `source_url` | text | Link zu Quelle / Lizenz, darf leer sein | – |
| `origin_note` | text | Herkunft: wie das Bild entstand | Selbst erzeugt mit tools/make_images.py |
| `ai_generated` | boolean | Standard: falsch; wahr = Badge „KI-generiert“ | wahr |
| `credit_open` | boolean | Standard: falsch; wahr = Herkunft noch unklar (nachfragen) | falsch |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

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
| `first_name`, `last_name` | text | Pflichtfelder | Mia, Beispiel |
| `street` | text | Pflichtfeld | Musterweg 1 |
| `postal_code` | text | Pflichtfeld; genau fünf Ziffern (`^[0-9]{5}$`) | `01099` |
| `city` | text | Pflichtfeld | Dresden |
| `role` | text | erlaubt: `kunde`, `admin`; Standard `kunde`; ändern darf nur der Admin | `kunde` |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

Bewusst **nicht** gespeichert: Geburtsdatum, Telefonnummer, Passwort (Datenminimierung).

### 4.8 `orders` (Bestellungen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend ab 1001 | `1001` |
| `customer_id` | uuid | **darf leer sein (Gastbestellung)**; Fremdschlüssel → `profiles.id`, beim Löschen des Profils **leeren** | Mia |
| `status` | text | erlaubt: `eingegangen`, `versendet`, `storniert`; Standard `eingegangen` | `eingegangen` |
| `delivery_mode` | text | erlaubt: `versand`, `abholung` (wie `cart.mode` im Shop) | `versand` |
| `email` | text | Pflicht (Bestätigung, auch bei Gästen) | mia@example.org |
| `first_name`, `last_name` | text | Pflicht; **Stand zum Bestellzeitpunkt** | Mia, Beispiel |
| `street`, `postal_code`, `city` | text | Pflicht bei `versand`, bei `abholung` leer erlaubt; PLZ genau fünf Ziffern; **Stand zum Bestellzeitpunkt** | Musterweg 1, 01099, Dresden |
| `shipping_cents` | integer | Pflicht, mindestens 0; Versand inkl. Kühlaufschlag zum Bestellzeitpunkt | `590` |
| `total_cents` | integer | Pflicht; Warenwert plus Versand | `5460` |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

Beim Bestellen werden Name und Adresse aus dem Formular (bei Angemeldeten aus dem Profil vorbelegt) in die Bestellung **kopiert**. Das ist keine unnötige Doppelung, sondern wie der Preis ein Wert zum Kaufzeitpunkt. Aufbewahrungsfristen und Löschpflichten für Bestelldaten sind noch zu klären (keine Rechtsberatung).

### 4.9 `order_items` (Bestellpositionen, Zwischentabelle)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel | `1` |
| `order_id` | bigint | Fremdschlüssel → `orders.id`, **Kaskade** (Positionen werden mitgelöscht) | `1001` |
| `product_id` | text | Fremdschlüssel → `products.id` (auch Sets), **Löschen verhindern** | `azeite-alentejo` |
| `quantity` | integer | Pflicht, **1 bis 99** | `2` |
| `unit_price_cents` | integer | Pflicht, mindestens 0; **Preis zum Kaufzeitpunkt** | `1190` |
| – | – | eindeutig: `order_id` + `product_id` (jedes Produkt einmal je Bestellung) | – |

**Zur Menge (Frage 4):** Eine „Prüfregel“ der Datenbank lehnt Werte außerhalb des erlaubten Bereichs ab. Im Shop kann man heute 1 bis 99 Stück in den Warenkorb legen. Würde die Datenbank nur 1 bis 10 erlauben (so stand es als Beispiel in den Kursfolien), würde sie eine Bestellung mit 12 Stück ablehnen, obwohl der Warenkorb sie zugelassen hat. Beide Grenzen müssen deshalb **übereinstimmen**. Wir nehmen die Grenze des Shops (99). Sie lässt sich später ändern, dann aber an beiden Stellen. Ob genug Ware da ist, prüft zusätzlich der Lagerbestand (siehe 4.10).

### 4.10 Bestellablauf und Lager („ganz oder gar nicht“)

Die Bestellung läuft später über **eine Datenbank-Funktion** in einem Zug:

1. Preise und Bestand aus `products` lesen (**nicht** aus dem Browser).
2. Warenwert, Versand (ab 69 € gratis, sonst 5,90 €; Kühlaufschlag 4,90 €; Abholung 0 €) und Summe berechnen.
3. Bestellung und Positionen speichern, Name und Adresse festhalten.
4. `stock` um die bestellte Menge verringern (bei Sets: Bestand der enthaltenen Produkte).
5. Reicht der Bestand nicht (`stock` würde unter 0), wird **die ganze Bestellung abgelehnt**.

**Nachbestellen:** Die Verwaltung bekommt eine Liste der Produkte mit `stock` ≤ `reorder_level` (im Admin-Bereich bzw. CMS). Ein Verlaufsprotokoll der Lagerbewegungen (`stock_movements`) wäre später möglich (siehe offene Fragen).

## 5. Beziehungen

- Login-Konto **1 : 1** Profil (gleiche ID)
- Profil **1 : n** Bestellungen (optional, Gastbestellungen haben kein Profil)
- Bestellung **1 : n** Positionen
- Kategorie **1 : n** Produkte; Region **1 : n** Produkte (optional)
- Produkt **1 : n** Bestellpositionen
- Bestellung ↔ Produkt ist **n : m**, aufgelöst über `order_items`
- Set ↔ enthaltenes Produkt ist **n : m**, aufgelöst über `bundle_items`
- Produkt ↔ Bild ist **n : m**, aufgelöst über `product_images`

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
        text role "kunde oder admin"
        timestamptz created_at
    }
    ORDERS {
        bigint id PK "ab 1001"
        uuid customer_id FK "leer bei Gast"
        text status
        text delivery_mode
        text email
        text first_name
        text last_name
        text street
        text postal_code
        text city
        integer shipping_cents
        integer total_cents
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
```

Lesehilfe: Am Kasten steht das Höchstens, davor das Mindestens. Beispiel: „Eine Bestellung hat eine oder viele Positionen; jede Position gehört zu genau einer Bestellung.“ Und: „Ein Profil hat keine oder viele Bestellungen; eine Bestellung gehört zu keinem oder einem Profil (Gast).“

## 7. Fürs CMS: Felder sauber trennen

Weil das Theme später in ein CMS kommt, ist die Frage berechtigt: **Ja, die Felder eines Produkts sollten getrennt und einzeln pflegbar sein.** Ein CMS bildet jedes Feld als eigenes Eingabefeld ab, und das Theme liest jedes Feld einzeln für die Produktseite. Deshalb gilt im Modell:

1. **Ein Feld = eine Information.** Kein „Allergene und Herkunft“ in einem Textblock, kein jsonb-Sammelfeld. Aus dem früheren `details` wurde `allergens`; die Herkunft kommt aus `regions.country`.
2. **Typisierte Felder statt Freitext:** Preis als Zahl (Cent), Kühlpflicht als Ja/Nein, Kategorie und Region als Auswahl aus Tabellen, Badges als Mehrfachauswahl.
3. **Feldgruppen** (siehe 4.3): Stammdaten, Zuordnung, Preis und Einheit, Lager, Versand, Texte, Fakten, Auszeichnung, Bewertung. So lässt sich im CMS pro Gruppe ein Reiter oder Block bilden.
4. **Inhalt, Medien und Daten getrennt:** Texte (`description`), Bilder (`images`) und Zahlen (Preis, Bestand) liegen an getrennten Stellen. Ein Redakteur ändert Texte, ohne Preise zu sehen, und das Lager ändert die Verwaltung.
5. **Nichts Berechnetes speichern:** Grundpreis, Herkunftsland und Verfügbarkeit von Sets werden vom Theme bzw. der Datenbank berechnet.
6. **Schlüssel stabil:** `products.id` ist zugleich der URL-Name (Slug) und ändert sich nicht.

Beispiel Produktseite: Titel = `name`, Preis = `price_cents`, Grundpreis = berechnet, Bild = Hauptbild aus `product_images`, Beschreibung = `description`, Allergene = `allergens`, Herkunft = `regions.name` und `regions.country`, Lagerstatus = aus `stock` (Text, nie nur Farbe).

Noch offen: **Welches CMS** genau? Je nach System (z. B. ein Headless-CMS wie Directus oder Strapi, oder WordPress) bringt es ein eigenes Datenmodell mit, auf das dieses Modell dann abgebildet wird. Der Bauplan hier bleibt die Grundlage.

## 8. Normalisierung (kurz begründet)

1. **1. Normalform:** In einer Zelle steht genau ein Wert. Keine Produktlisten in der Bestellung (dafür `order_items`), Name getrennt in Vor- und Nachname, Straße / PLZ / Ort getrennt.
2. **2. Normalform:** Alles in `order_items`, `bundle_items` und `product_images` hängt vom ganzen Schlüssel ab; Produktname und Marke stehen nur in `products`.
3. **3. Normalform:** Kategorienamen und Regionsnamen stehen nur in `categories` bzw. `regions` (nicht in jedem Produkt); das Herkunftsland hängt an der Region, nicht am Produkt; Bildnachweise stehen einmal in `images`.
4. **Bewusst festgehalten (Wert zum Kaufzeitpunkt):** Preis, Versand und Summe sowie Name und Adresse in `orders`, damit alte Bestellungen richtig bleiben.
5. **Bewusste Ausnahmen:** `badges` als Liste (text[]), weil nur drei feste Werte; `rating` und `rating_count` als gespeicherte Demo-Werte (später aus `reviews` berechnet).

## 9. Was nicht in die Datenbank gehört

| Was | Wohin stattdessen |
|---|---|
| Warenkorb | Browser (`ai_cart`), erst die Bestellung kommt in die Datenbank |
| Cookie-Einwilligung | Browser (`ai_consent`), ohne Kennung |
| Bilddateien | Dateien im Projekt (oder später Speicher des CMS); in der Datenbank nur Pfad, Alt-Text und Nachweis |
| Passwörter | nur beim Login-Dienst, als Hashwert |
| Zahlungsdaten | im Kurs wird nicht bezahlt; im echten Shop ein Zahlungsdienst |
| Wunschliste, zuletzt angesehen | Browser (`ai_wish`, `ai_recent`), siehe offene Fragen |
| Statistik-Ereignisse | kommen am Donnerstag als eigene Tabelle `events`, ohne Kundenbezug |

## 10. Rollen-Matrix: Wer darf was?

| Tabelle | Besucher ohne Login | Kunde | Admin |
|---|---|---|---|
| `categories`, `regions` | lesen | lesen | lesen, anlegen, ändern |
| `products`, `bundle_items` | aktive lesen | aktive lesen | alle lesen, anlegen, ändern |
| `images`, `product_images` | lesen | lesen | lesen, anlegen, ändern |
| `profiles` | – | eigenes lesen und ändern, **ohne Rolle** | alle lesen |
| `orders` | **anlegen** nur über die Bestell-Funktion, nicht lesen | eigene lesen; anlegen nur über die Bestell-Funktion | alle lesen, Status ändern |
| `order_items` | wie `orders` (nur mit der Bestellung) | eigene lesen | alle lesen |

`stock` ändert niemand direkt, nur die Bestell-Funktion und der Admin (Wareneingang).

**Versteckt ist nicht geschützt:** Der öffentliche Schlüssel der Datenbank steht im Code der Seite. Schützen können nur **Regeln in der Datenbank** (Row Level Security); die richten wir ab Tag 48 ein. Geheime Schlüssel gehören nie in den Code oder auf GitHub, sondern in eine `.env`-Datei (steht in `.gitignore`).

## 11. Datenschutz im Modell

- **Datenminimierung:** nur Spalten, die der Shop braucht; kein Geburtsdatum, keine Telefonnummer.
- **Gäste:** nur E-Mail, Name und Lieferadresse, nichts darüber hinaus.
- **Voreinstellung:** neue Profile haben die Rolle `kunde`.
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

### 12.3 Geschenkkörbe als Produkte (Beispiele, Demo-Preise)

Kategorie `geschenke`, `is_bundle` wahr, `stock` leer, keine Region. Die Preise sind frei gesetzt und liegen leicht unter der Summe der Einzelpreise.

| id | name | price_cents | Inhalt (Menge × Produkt) | Summe der Einzelpreise | cool |
|---|---|---|---|---|---|
| geschenkkorb-lisboa | Geschenkkorb Lisboa | 3490 | 1 × ginja-licor, 2 × sardinhas-azeite, 1 × chourico-carne, 1 × mel-de-portugal | 3650 | nein |
| geschenkkorb-porto | Geschenkkorb Porto | 3890 | 1 × porto-tawny-10, 1 × queijo-da-ilha, 1 × mel-de-portugal | 4070 | ja (Käse) |
| geschenkkorb-faro | Geschenkkorb Faro | 3390 | 1 × moscatel-setubal, 1 × azeite-alentejo, 2 × sardinhas-azeite | 3460 | nein |

Die vier bisherigen Teaser auf `gifts.html` (Sabor de Portugal, Natal Ibérico, Firmengeschenk Premium, Wertgutschein) müssten beim Umstieg ebenfalls als Produkte angelegt werden; der Wertgutschein ist ein Sonderfall (siehe offene Fragen).

### 12.4 Bilder (Auszug)

| id | path | path_small | alt | ai_generated |
|---|---|---|---|---|
| 1 | assets/img/bacalhau.webp | assets/img/bacalhau-s.webp | Bacalhau Graúdo, Stockfisch getrocknet | wahr |
| 2 | assets/img/olivenoel.webp | assets/img/olivenoel-s.webp | Azeite Virgem Extra, Alentejo 0,5 l | wahr |
| 3 | assets/img/geschenkkorb.webp | assets/img/geschenkkorb-s.webp | Geschenkkorb | falsch (selbst erzeugt) |

`product_images` (Auszug): (`bacalhau-graudo`, 1, Hauptbild, 0), (`azeite-alentejo`, 2, Hauptbild, 0), (`geschenkkorb-lisboa`, 3, Hauptbild, 0). Autor, Lizenz und Herkunft würden aus `IMAGE_CREDITS` (`build.py`) übernommen. Ob ein Bild KI-generiert ist, steht dort (`AI_IMGS`); die Werte oben sind gegen `build.py` geprüft (Alt-Text = Produktname, wie im Shop).

### 12.5 Kunden und Admin (erfunden)

| id (uuid) | first_name | last_name | street | postal_code | city | role | E-Mail (nur beim Login-Dienst) |
|---|---|---|---|---|---|---|---|
| 3f8c2b1e-7a4d-4c9e-9b2f-5d6e8a1c0f47 | Mia | Beispiel | Neuer Weg 5 | 04109 | Leipzig | kunde | mia@example.org |
| 9b1d4e72-0c3a-4f58-8a6e-2c7f91b3d5a0 | Jonas | Muster | Beispielstraße 7 | 80331 | München | kunde | jonas@example.org |
| c4a7e1f9-5b28-4d36-a0c1-7e93f6b8d214 | Alex | Admin | Teststraße 1 | 45128 | Essen | admin | admin@example.org |

Mia ist am 01.12.2026 umgezogen und hat ihre Adresse im Profil überschrieben (vorher Musterweg 1, 01099 Dresden). Bestellung 1001 behält die alte Adresse.

### 12.6 Bestellungen mit geprüften Summen

Versandregel (aus `cart.shipping` in `alma.js`, Werte aus `BRAND` in `build.py`): Warenwert ab 69,00 € ⇒ Standardversand 0 €, sonst 5,90 €. Bei Kühlware **zusätzlich** 4,90 € Kühlaufschlag (auch bei Gratisversand). Bei Abholung 0 €.

| Bestellung | Kunde | Datum | Lieferung an | Positionen (Menge × Preis) | Warenwert | Versand | Summe |
|---|---|---|---|---|---|---|---|
| 1001 | Mia (Konto) | 28.11.2026 | Mia Beispiel, Musterweg 1, 01099 Dresden | bacalhau-graudo 1 × 2490; azeite-alentejo 2 × 1190 | 4870 | 590 | **5460** |
| 1002 | Jonas (Konto) | 29.11.2026 | Jonas Muster, Beispielstraße 7, 80331 München | jamon-iberico-bellota 2 × 1290 (kühl); manchego-curado 1 × 890 (kühl) | 3470 | 590 + 490 = 1080 | **4550** |
| 1003 | **Gast** Paula Probe (`customer_id` leer, paula@example.org) | 30.11.2026 | Paula Probe, Probeweg 3, 20095 Hamburg | porto-tawny-10 2 × 2190; rioja-reserva 2 × 1650; queijo-de-cabra 1 × 750 (kühl) | 8430 | 0 + 490 = 490 | **8920** |
| 1004 | Mia (Konto) | 01.12.2026 | Mia Beispiel, Neuer Weg 5, 04109 Leipzig | geschenkkorb-lisboa 1 × 3490 | 3490 | 590 | **4080** |

(Alle Beträge in Cent. Die Summen wurden mit einem Python-Skript nachgerechnet.) Alle Bestellungen: `status` = `eingegangen`, `delivery_mode` = `versand`. Das sind 7 Positionen in 4 Bestellungen.

**Wirkung auf das Lager** (Beispiel Bestellung 1004): Der Korb Lisboa verringert `ginja-licor` um 1, `sardinhas-azeite` um 2, `chourico-carne` um 1 und `mel-de-portugal` um 1.

## 13. Prüfliste vor Tag 48

- [x] Jede Tabelle hat einen Primärschlüssel
- [x] Beziehungen laufen über Fremdschlüssel
- [x] Geld in Cent, Zeit mit Zeitzone, PLZ als Text
- [x] Normalisiert: jede Information an einer Stelle (Ausnahmen in Abschnitt 8 begründet)
- [x] Keine Passwörter in den Tabellen
- [x] Für jede Tabelle sind die Rechte festgelegt (Abschnitt 10)
- [x] Fragen 1 bis 7 entschieden (Abschnitt 2)
- [ ] Noch offene Fragen unten klären

## 14. Noch offen

1. **Welches CMS** kommt später zum Einsatz? Daran hängt, wie die Tabellen dort abgebildet werden.
2. **Wertgutschein und Firmengeschenk (Staffelpreis):** Ein Gutschein ist kein Versandprodukt (kein Lager, kein Versand, Code per E-Mail). Eigener Produkttyp oder weglassen?
3. **Versandwerte** (69 € Grenze, 5,90 €, 4,90 €) stehen heute in `build.py`. Sollen sie in eine Tabelle `shop_settings`, damit die Verwaltung sie im CMS ändern kann?
4. **Lagerverlauf:** Reicht `reorder_level` oder soll jede Bewegung in `stock_movements` protokolliert werden (wer, wann, warum)?
5. **Echte Bewertungen:** Wann ersetzt eine Tabelle `reviews` die Demo-Werte `rating` und `rating_count`?
6. **Wunschliste:** Im Browser lassen oder pro Kunde speichern (dann Tabelle `wishlist_items`)?
7. **Gastbestellungen einsehen:** Gäste haben kein Konto, sehen ihre Bestellung also nur in der Bestätigung per E-Mail. Reicht das?
8. **Bestellnummern:** Fortlaufend ab 1001 verrät, wie viele Bestellungen es gibt; für einen Demo-Shop in Ordnung.
9. **Aufbewahrung und Löschen** von Bestelldaten (Adresse in `orders`) rechtlich klären.
