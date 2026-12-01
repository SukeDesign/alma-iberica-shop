# Datenmodell – Alma Ibérica Online Shop

Stand: 01.12.2026 (Kurs Tag 47). Dieses Dokument ist der **Bauplan** für die Datenbank (Supabase / PostgreSQL), die ab Tag 48 angelegt wird.
**Regel:** Änderungen am Datenmodell erst hier eintragen, dann in der Datenbank und im Code umsetzen.

Alle Personen, Adressen und E-Mail-Adressen unten sind erfunden (Testdaten). Keine echten personenbezogenen Daten verwenden.

## 1. Ausgangslage

| Was | Heute | Künftig |
|---|---|---|
| Produkte | fest in `build.py` (`PRODUCTS`, 18 Stück), daraus entstehen alle Seiten | einmal in der Tabelle `products` pflegen |
| Warenkorb | Browser (`ai_cart`) | bleibt im Browser, bis bestellt wird |
| Bestellung | Demo ohne Speicherung (Checkout in `alma.js`) | Tabellen `orders` und `order_items` |
| Konto | nur Formulare, keine Logik | Login-Dienst + Tabelle `profiles` |

## 2. Die vier Tabellen

Namen: klein, ohne Umlaute, Wörter mit Unterstrich. Geld immer in **Cent** (ganze Zahl), Zeit immer als **timestamptz**, Postleitzahl als **Text**.

### 2.1 `products` (Produkte)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | text | Primärschlüssel; klein, Ziffern, Bindestriche (= bisherige Artikelnummer) | `bacalhau-graudo` |
| `name` | text | Pflichtfeld | Bacalhau Graúdo, Stockfisch getrocknet |
| `brand` | text | Pflichtfeld | Casa do Mar |
| `category` | text | Pflichtfeld; erlaubt: wein, bacalhau, oel, brot, schinken, kaese, konserven, kaffee, spirituosen, suess | `bacalhau` |
| `region` | text | Pflichtfeld; erlaubt: alentejo, douro, minho, setubal, rioja, andalusien, katalonien, kastilien, azoren | `minho` |
| `description` | text | – | Handverlesener Gadus morhua … |
| `price_cents` | integer | Pflichtfeld, mindestens 0 | `2490` |
| `amount` | integer | Pflichtfeld, größer 0; Gramm bzw. Milliliter (für den Grundpreis) | `1000` |
| `unit` | text | Pflichtfeld; erlaubt: `kg`, `l` | `kg` |
| `stock` | integer | Pflichtfeld, mindestens 0, Standard 0 | `14` |
| `cool` | boolean | Standard: falsch (kühlpflichtig → Kühlaufschlag beim Versand) | falsch |
| `bio`, `trad` | boolean | Standard: falsch | `trad` = wahr |
| `badges` | jsonb | Standard: leere Liste | `["import"]` |
| `image_path`, `image_alt` | text | Pflichtfelder (nur Pfad und Alternativtext, nie das Bild selbst) | `assets/img/bacalhau.webp` |
| `details` | jsonb | Standard: leer; Allergene und Herkunft | `{"allergens":"Fisch (Dorsch)","origin":"Portugal"}` |
| `active` | boolean | Standard: wahr (im Shop sichtbar) | wahr |
| `created_at` | timestamptz | Standard: jetzt | wird automatisch gesetzt |

Nicht gespeichert, weil berechnet: der **Grundpreis** (`price_cents / amount * 1000`).

### 2.2 `profiles` (Kundenprofile)

Das Konto (E-Mail, Passwort) verwaltet der **Login-Dienst**; hier steht nur, was der Shop für die Bestellung braucht.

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

### 2.3 `orders` (Bestellungen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, fortlaufend ab 1001 | `1001` |
| `customer_id` | uuid | Pflicht; Fremdschlüssel → `profiles.id`, **Löschen verhindern** | Mia |
| `status` | text | erlaubt: `eingegangen`, `versendet`, `storniert`; Standard `eingegangen` | `eingegangen` |
| `delivery_mode` | text | erlaubt: `versand`, `abholung` (wie `cart.mode` im Shop) | `versand` |
| `shipping_cents` | integer | Pflicht, mindestens 0; Versand zum Bestellzeitpunkt | `590` |
| `total_cents` | integer | Pflicht; Warenwert plus Versand | `5460` |
| `created_at` | timestamptz | Standard: jetzt | automatisch |

### 2.4 `order_items` (Bestellpositionen, Zwischentabelle)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel | `1` |
| `order_id` | bigint | Fremdschlüssel → `orders.id`, **Kaskade** (Positionen werden mitgelöscht) | `1001` |
| `product_id` | text | Fremdschlüssel → `products.id`, **Löschen verhindern** | `azeite-alentejo` |
| `quantity` | integer | Pflicht, 1 bis 10 (siehe offene Frage 4) | `2` |
| `unit_price_cents` | integer | Pflicht, mindestens 0; **Preis zum Kaufzeitpunkt** | `1190` |
| – | – | eindeutig: `order_id` + `product_id` (jedes Produkt einmal je Bestellung) | – |

Den Preis übernimmt die Datenbank aus `products`, **nicht aus dem Browser** (der Warenkorb im Browser speichert heute den Preis selbst und ist nicht vertrauenswürdig).

## 3. Beziehungen

- Login-Konto **1 : 1** Profil (gleiche ID)
- Profil **1 : n** Bestellungen (Fremdschlüssel `orders.customer_id`)
- Bestellung **1 : n** Positionen (Fremdschlüssel `order_items.order_id`)
- Produkt **1 : n** Positionen (Fremdschlüssel `order_items.product_id`)
- Bestellung ↔ Produkt ist **n : m**, aufgelöst über `order_items`.

## 4. ER-Diagramm

```mermaid
erDiagram
    LOGIN_KONTO ||--|| PROFILES : "hat genau ein"
    PROFILES ||--o{ ORDERS : "gibt auf"
    ORDERS ||--|{ ORDER_ITEMS : "enthält"
    PRODUCTS ||--o{ ORDER_ITEMS : "steckt in"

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
        uuid customer_id FK
        text status
        text delivery_mode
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
    PRODUCTS {
        text id PK "Artikelnummer"
        text name
        text brand
        text category
        text region
        text description
        integer price_cents
        integer amount
        text unit
        integer stock
        boolean cool
        boolean bio
        boolean trad
        jsonb badges
        text image_path
        text image_alt
        jsonb details
        boolean active
        timestamptz created_at
    }
```

Lesehilfe: Am Kasten steht das Höchstens, davor das Mindestens. Beispiel: „Eine Bestellung hat eine oder viele Positionen; jede Position gehört zu genau einer Bestellung.“

## 5. Normalisierung (kurz begründet)

1. **1. Normalform:** In einer Zelle steht genau ein Wert. Keine Produktlisten in der Bestellung (dafür `order_items`), Name getrennt in Vor- und Nachname, Straße / PLZ / Ort getrennt.
2. **2. Normalform:** Alles in `order_items` hängt vom ganzen Schlüssel ab; Produktname und Marke stehen nur in `products`.
3. **3. Normalform:** Kundenname und Adresse stehen nur in `profiles`, nicht in jeder Bestellung.
4. **Bewusst festgehalten:** Preis und Versand zum Kaufzeitpunkt (`unit_price_cents`, `shipping_cents`, `total_cents`), damit alte Bestellungen richtig bleiben, auch wenn sich der Produktpreis ändert.
5. **Bewusste Ausnahmen:** `badges` und `details` als jsonb; Kategorie und Region als Text mit Prüfregel statt eigener Tabellen (nur 10 bzw. 9 feste Werte, Anzeigenamen bleiben in `build.py`).

## 6. Was nicht in die Datenbank gehört

| Was | Wohin stattdessen |
|---|---|
| Warenkorb | Browser (`ai_cart`), erst die Bestellung kommt in die Datenbank |
| Cookie-Einwilligung | Browser (`ai_consent`), ohne Kennung |
| Bilder | Dateien in `assets/img`; in der Tabelle nur Pfad und Alt-Text |
| Passwörter | nur beim Login-Dienst, als Hashwert |
| Zahlungsdaten | im Kurs wird nicht bezahlt; im echten Shop ein Zahlungsdienst |
| Wunschliste, zuletzt angesehen | Browser (`ai_wish`, `ai_recent`), siehe offene Frage 8 |
| Bewertungen (`rating`, `count`) | Demo-Werte, nicht im Modell (offene Frage 3) |
| Statistik-Ereignisse | kommen am Donnerstag als eigene Tabelle `events`, ohne Kundenbezug |

## 7. Rollen-Matrix: Wer darf was?

| Tabelle | Besucher ohne Login | Kunde | Admin |
|---|---|---|---|
| `products` | aktive lesen | aktive lesen | alle lesen, anlegen, ändern |
| `profiles` | – | eigenes lesen und ändern, **ohne Rolle** | alle lesen |
| `orders` | – | eigene lesen und anlegen | alle lesen, Status ändern |
| `order_items` | – | eigene lesen, mit der Bestellung anlegen | alle lesen |

**Versteckt ist nicht geschützt:** Der öffentliche Schlüssel der Datenbank steht im Code der Seite. Schützen können nur **Regeln in der Datenbank** (Row Level Security); die richten wir ab Tag 48 ein. Geheime Schlüssel gehören nie in den Code oder auf GitHub, sondern in eine `.env`-Datei (steht in `.gitignore`).

## 8. Datenschutz im Modell

- **Datenminimierung:** nur Spalten, die der Shop braucht; kein Geburtsdatum, keine Telefonnummer.
- **Voreinstellung:** neue Profile haben die Rolle `kunde`.
- **Sicherheit:** Passwörter nur als Hashwert beim Login-Dienst; Zugriff nur über Regeln in der Datenbank.
- **Testdaten:** nur erfundene Personen, E-Mail-Adressen mit `example.org`.

## 9. Beispieldaten

### 9.1 Produkte (alle 18 aus `build.py`, Preis in Cent)

Zusätzlich je Produkt: `image_path` = `assets/img/<img>.webp`, `bio`/`trad`/`badges`/`details` wie in `build.py`.

| id | name | brand | category | region | price_cents | amount | unit | stock | cool |
|---|---|---|---|---|---|---|---|---|---|
| bacalhau-graudo | Bacalhau Graúdo, Stockfisch getrocknet | Casa do Mar | bacalhau | minho | 2490 | 1000 | kg | 14 | nein |
| azeite-alentejo | Azeite Virgem Extra, Alentejo 0,5 l | Herdade Aurora | oel | alentejo | 1190 | 500 | l | 40 | nein |
| pasteis-de-nata | Pastéis de Nata, tiefgekühlt, 6 Stück | Doçaria Lusa | brot | minho | 690 | 360 | kg | 3 | ja |
| alentejo-tinto | Alentejo DOC Tinto 2021, 0,75 l | Herdade Aurora | wein | alentejo | 1290 | 750 | l | 26 | nein |
| rioja-reserva | Rioja Reserva 2018, 0,75 l | Bodega Vega Alta | wein | rioja | 1650 | 750 | l | 18 | nein |
| porto-tawny-10 | Vinho do Porto Tawny 10 Anos, 0,75 l | Quinta da Serra | wein | douro | 2190 | 750 | l | 9 | nein |
| jamon-iberico-bellota | Jamón Ibérico de Bellota, handgeschnitten, 100 g | Dehesa Real | schinken | andalusien | 1290 | 100 | kg | 22 | ja |
| manchego-curado | Queso Manchego Curado D.O.P., 250 g | Finca Llanura | kaese | kastilien | 890 | 250 | kg | 31 | ja |
| chourico-carne | Chouriço de Carne, geräuchert, 250 g | Casa do Monte | schinken | alentejo | 590 | 250 | kg | 45 | nein |
| sardinhas-azeite | Sardinhas em Azeite, 120 g | Conservas Atlântico | konserven | minho | 390 | 120 | kg | 120 | nein |
| cafe-torrado | Café Torrado em Grão, 500 g | Torra Lusa | kaffee | alentejo | 990 | 500 | kg | 0 | nein |
| ginja-licor | Ginja Likör mit Sauerkirschen, 0,7 l | Casa Óbidos | spirituosen | alentejo | 1390 | 700 | l | 16 | nein |
| moscatel-setubal | Moscatel de Setúbal, Süßwein, 0,75 l | Adega da Arrábida | wein | setubal | 1490 | 750 | l | 21 | nein |
| vinho-verde-doc | Vinho Verde DOC Branco, 0,75 l | Quinta do Lima | wein | minho | 890 | 750 | l | 38 | nein |
| queijo-de-cabra | Queijo de Cabra, Ziegenkäse, 250 g | Serra Verde | kaese | alentejo | 750 | 250 | kg | 12 | ja |
| queijo-da-ilha | Queijo da Ilha, Schnittkäse, 300 g | Ilha Azul | kaese | azoren | 990 | 300 | kg | 15 | ja |
| farinheira | Farinheira, portugiesische Mehlwurst, 200 g | Casa do Monte | schinken | alentejo | 490 | 200 | kg | 33 | nein |
| mel-de-portugal | Mel de Portugal, Blütenhonig, 500 g | Apiário Serra | suess | alentejo | 890 | 500 | kg | 52 | nein |

Hinweis: Bei den Einheiten (`unit`) steht in `build.py` für feste Waren „kg“ (Grundpreis je kg), für Flüssigkeiten „l“; `amount` ist in Gramm bzw. Millilitern.

### 9.2 Kunden und Admin (erfunden)

| id (uuid) | first_name | last_name | street | postal_code | city | role | E-Mail (nur beim Login-Dienst) |
|---|---|---|---|---|---|---|---|
| 3f8c2b1e-7a4d-4c9e-9b2f-5d6e8a1c0f47 | Mia | Beispiel | Musterweg 1 | 01099 | Dresden | kunde | mia@example.org |
| 9b1d4e72-0c3a-4f58-8a6e-2c7f91b3d5a0 | Jonas | Muster | Beispielstraße 7 | 80331 | München | kunde | jonas@example.org |
| c4a7e1f9-5b28-4d36-a0c1-7e93f6b8d214 | Alex | Admin | Teststraße 1 | 45128 | Essen | admin | admin@example.org |

### 9.3 Bestellungen mit geprüften Summen

Versandregel (aus `cart.shipping` in `alma.js`, Werte aus `BRAND` in `build.py`): Warenwert ab 69,00 € ⇒ Standardversand 0 €, sonst 5,90 €. Bei Kühlware **zusätzlich** 4,90 € Kühlaufschlag (auch bei Gratisversand). Bei Abholung 0 €.

| Bestellung | Kunde | Datum | Positionen (Menge × Preis) | Warenwert | Versand | Summe |
|---|---|---|---|---|---|---|
| 1001 | Mia | 28.11.2026 | bacalhau-graudo 1 × 2490; azeite-alentejo 2 × 1190 | 4870 | 590 | **5460** |
| 1002 | Jonas | 29.11.2026 | jamon-iberico-bellota 2 × 1290 (kühl); manchego-curado 1 × 890 (kühl) | 3470 | 590 + 490 = 1080 | **4550** |
| 1003 | Mia | 30.11.2026 | porto-tawny-10 2 × 2190; rioja-reserva 2 × 1650; queijo-de-cabra 1 × 750 (kühl) | 8430 | 0 + 490 = 490 | **8920** |

(Alle Beträge in Cent. Die Summen wurden mit einem Python-Skript nachgerechnet und stimmen: 5460 / 4550 / 8920 Cent = 54,60 € / 45,50 € / 89,20 €.) Alle Bestellungen: `status` = `eingegangen`, `delivery_mode` = `versand`. Das sind 7 Positionen.

## 10. Prüfliste vor Tag 48

- [x] Jede Tabelle hat einen Primärschlüssel
- [x] Beziehungen laufen über Fremdschlüssel
- [x] Geld in Cent, Zeit mit Zeitzone, PLZ als Text
- [x] Normalisiert: jede Information an einer Stelle (Ausnahmen in Abschnitt 5 begründet)
- [x] Keine Passwörter in den Tabellen
- [x] Für jede Tabelle sind die Rechte festgelegt (Abschnitt 7)
- [ ] Offene Fragen unten klären

## 11. Offene Fragen

1. **Gastbestellung?** Der Prototyp lässt Bestellen ohne Konto zu. Im Modell ist `customer_id` Pflicht. Entscheiden: Konto erzwingen oder Gäste zulassen?
2. **Lieferadresse je Bestellung?** Zieht ein Kunde um, ändert sich sonst die Adresse alter Bestellungen. Evtl. Adresse in `orders` festhalten.
3. **Bewertungen** (`rating`, `count`) sind Demo-Daten und stehen bewusst nicht im Modell. Später evtl. eigene Tabelle `reviews`.
4. **Maximale Menge:** Der Shop erlaubt 1 bis 99, die Kursregel nennt 1 bis 10. Welche gilt?
5. **Geschenkkörbe** (`x-…`) haben im Warenkorb keine Produkt-ID. Als eigene Produkte anlegen oder weglassen?
6. **Lagerbestand:** Soll `stock` bei einer Bestellung automatisch sinken?
7. **Kategorien und Regionen:** Langfristig eigene Tabellen statt Prüfregel?
8. **Wunschliste:** Im Browser lassen oder pro Kunde speichern (dann eigene Tabelle `wishlist_items`)?
9. **Bestellnummern:** Fortlaufend ab 1001 verrät, wie viele Bestellungen es gibt; für einen Demo-Shop in Ordnung.
