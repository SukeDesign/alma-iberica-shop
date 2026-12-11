# Plan: Impressum, AGB, Widerruf und Datenschutz für Alma Ibérica

Stand: 11.12.2026. Arbeitsgrundlage, **keine Rechtsberatung**. Ich habe den Code aus Sicht einer Prüferin und aus Sicht einer Kundin gelesen, bin aber keine zugelassene Anwältin. Die endgültigen Texte muss eine Kanzlei oder ein Rechtstexter-Dienst liefern (Teil F).

**Quellen und Kennzeichnung**
- **[Code]** = ich habe es in den Dateien des Shops gesehen (Datei:Zeile).
- **[Liste]** = steht in `Rechtspflichten Onlineshop Lebensmittelimport.md` (die Liste selbst nennt viele Punkte nur aus Zusammenfassungen von Gesetzen).
- **[F]** = meine Folgerung, nicht belegt. **[?]** = weiß ich nicht, muss geklärt werden.
- Nicht im Browser getestet (deine Arbeitsregel). Alles stammt aus dem Lesen des Codes.

**Deine Entscheidungen von heute**
1. Supabase-Region: **EU Frankfurt**. Der Satz „Supabase (EU, Frankfurt)“ in der Datenschutzseite stimmt damit für die Datenbank.
2. Zahlarten: **nur Karte, Google Pay, PayPal**. Rechnung und Vorkasse fliegen raus.
3. Newsletter: **vorerst entfernen**.
4. Betreiber: **Einzelunternehmen** (Impressum mit ausgeschriebenem Vor- und Nachnamen).

---

## 1. Das Wichtigste in 8 Sätzen

1. Impressum, AGB, Widerrufsbelehrung, Versand und Barrierefreiheit sind noch **reine Platzhalter** (`build.py:333-339`). Es gibt keine Texte, die man prüfen könnte.
2. Die Datenschutzseite ist ein **Teilentwurf**: Statistik, Chat, Kontaktformular und Zahlung sind beschrieben, Verantwortlicher, Aufsichtsbehörde und Rechtsgrundlage des Chats sind Platzhalter.
3. Es gibt **mehrere falsche oder widersprüchliche Aussagen** im Shop, die Kundinnen und Kunden irreführen (Abschnitt 2, 9 Punkte). Die behebe ich zuerst, sie brauchen keinen Anwalt.
4. Es gibt **keine Widerrufsfunktion** („Vertrag widerrufen“, neuer § 356a BGB seit 19.06.2026) [Liste, 4.2]. Gesucht und nichts gefunden.
5. Es gibt **keine Altersprüfung** für Alkohol, obwohl 6 Produkte Alkohol sind (Wein, Portwein, Ginja-Likör). Das ist keine Textfrage, sondern ein Versandprozess [Liste, 2.3].
6. Die Pflichtangaben für Lebensmittel (Zutaten, Nährwerte, Alkoholgehalt, Anschrift Hersteller) sind **nicht vollständig** (Abschnitt 3.4).
7. Gute Nachrichten: kein OS-Link, Cookie-Banner mit gleich großen Knöpfen, selbst gehostete Schriften, KI-Hinweis im Chat, Kennzeichnung der KI-Bilder, „Zahlungspflichtig bestellen“-Knopf, Zustimmung zu AGB/Datenschutz/Widerruf.
8. Das Hosting über GitHub Pages ist laut der Liste nur für den Prototyp gedacht [Liste, 5.2]. Für den echten Betrieb brauchst du anderes Hosting.

---

## 2. Sofort korrigieren: falsche Aussagen im Shop (brauchen keinen Anwalt)

**Stand 11.12.2026: Nr. 1 bis 7 sind umgesetzt** (Nr. 5 mit neuem Text „Widerrufsrecht nach Widerrufsbelehrung“, Nr. 6 über den Schalter `SHOW_RATINGS = False` in `build.py`, Nr. 7 als „Widerruf & Rückgabe“). **Offen: Nr. 8 (Bio-Nachweis) und Nr. 9 (echte Betreiberdaten)**, beides braucht Angaben von dir. Zusätzlich geändert: Chat-Hinweis nennt „Galo ist eine KI“, `PREF_V` auf 2 (alle werden im Chat neu gefragt), Datenschutz nennt den Gutschein-Empfängernamen bei Stripe. Die Datenbank (`products.rating`, `rating_count`, `seed.sql`) enthält weiter die Demo-Bewertungen; sie werden für bestehende Produkte nicht mehr angezeigt, vor dem Livegang trotzdem leeren.

Aus Kundensicht sind das die Stellen, an denen der Shop etwas verspricht, was er nicht hält.

| # | Was steht da | Was stimmt | Wo | Korrektur |
|---|---|---|---|---|
| 1 | „Sichere Zahlung per PayPal, Karte, **Vorkasse oder Rechnung**“ | Kasse bietet nur Karte, Google Pay, PayPal (`checkout.html:44`) | `cart.html:28`; Symbole Bank und Beleg in `footer.html:19` | Text auf „Karte, Google Pay, PayPal“; Symbole Vorkasse/Rechnung entfernen. Pflicht: § 312j Abs. 1 BGB, Zahlungsmittel spätestens bei Beginn der Bestellung richtig nennen [Liste, 2.4] |
| 2 | Newsletter: „Bitte bestätigen Sie Ihre Anmeldung per E-Mail (Double-Opt-in)“ | Es wird nichts gesendet und nichts gespeichert (`alma.js:733-738`) | `index.html:134-144` | Bereich und Skript entfernen (deine Entscheidung). Datenschutz braucht dann keinen Newsletter-Abschnitt |
| 3 | „**Gastbestellungen werden nach 30 Tagen gelöscht**“ | Es gibt keinen Löschjob für Bestellungen. Die Cron-Jobs löschen nur Statistik, Chat, Kontaktanfragen und unbezahlte Bestellungen (`schema.sql:2581-2629`). Außerdem müssen Buchungsbelege aus steuerlichen Gründen aufbewahrt werden (laut Liste 8 Jahre, andere Quelle 10, Steuerberatung klärt; [Liste, 9.3]) | `build.py:380` | Text korrigieren (Abschnitt 5, Punkt 4) |
| 4 | Chat-Haken: „Meine Fragen **anonym** 30 Tage speichern“ | Gespeichert wird mit zufälliger Chat-Nummer (`conv_id`, `schema.sql:324`). Das ist **pseudonymisiert**, nicht anonym | `galo.html:13`, `build.py:388-389` | „ohne Namen und Kontaktdaten“ statt „anonym“. Dann `PREF_V` in `galo.js` erhöhen (Projektregel) |
| 5 | Produktseite: „14 Tage Widerrufsrecht*“ | In `product.html` finde ich keine Fußnote zum Sternchen. Bei Frischware gilt das Recht evtl. nicht [Liste, 4.3] | `product.html:36` | Fußnote ergänzen oder Sternchen streichen; erst nach Abschnitt 4 festlegen |
| 6 | „**212 Bewertungen**“, Sterne bei jedem Produkt | Erfundene Demo-Werte (`rating`, `count` in `PRODUCTS`, `build.py:50-85`) | `product.html:20`, Karten | Vor Livegang entfernen. Erfundene Bewertungen sind unzulässig [Liste, 2.4: Anhang UWG Nr. 23b/23c] |
| 7 | Fußlink „Reklamation“ | führt zur Widerrufsbelehrung (`footer.html:16`). Reklamation (Mängel) und Widerruf sind zwei verschiedene Dinge | `footer.html:16` | Umbenennen oder eigener Abschnitt in den AGB |
| 8 | Olivenöl „Bio“ (`bio=True`) | Bio-Angabe braucht eine Zertifizierung [Liste, 2.2: Irreführungsrisiko] | `build.py:52` | Nachweis (Bio-Kontrollnummer) einholen oder Badge entfernen |
| 9 | Adresse „Loremipsumstr. 422“, E-Mail `info@almaiberica.de` | Erfundene Demo-Daten (`build.py:21-33`) | überall | Echte Daten erst nach Entscheidung eintragen (Teil C) |

---

**Stand 11.12.2026, zweite Runde: Widerrufsfunktion gebaut** (Abschnitt 4.3, Punkte 2 bis 6): Seite `withdrawal.html` mit zwei Schritten, Fußknopf „Vertrag widerrufen“, Edge Function `withdraw`, Tabelle `withdrawals`, Datenschutz-Abschnitt `#widerruf`. **Noch zu tun von dir:** `schema.sql` im SQL Editor ausführen, Funktion `withdraw` hochladen (Verify JWT aus), für die E-Mail an Kundinnen und Kunden eine eigene Domain bei Resend bestätigen. **Weiter offen:** Text der Widerrufsbelehrung (Platzhalter, Rechtstexter), Ausnahmen für verderbliche Ware (Anwalt), Löschfrist der Widerrufe (Steuerberatung), Reiter in der Verwaltung.

**Stand 11.12.2026, dritte Runde: Datenschutzseite neu gebaut** (kurze Karten, fett nur Dauerhaftes, einfache Sprache, Art.-6-Angaben bleiben). Entschieden: Verantwortlicher = Demo-Daten aus `BRAND`, Bestelldaten 10 Jahre, Kontaktformular Datenbank 90 Tage und Postfach 6 Monate, Aufsicht LDI NRW. Bis auf den Versanddienstleister gibt es keinen Platzhalter mehr auf der Seite. **Dafür diese Aufgaben außerhalb der Seite:**
1. **IP-Adresse prüfen:** Im Code schreibt nichts eine IP in eine unserer Tabellen (auch nicht in `public.audit_log`, das hat keine IP-Spalte). Du hattest eine IP in „audit_logs“ gesehen. Schau nach, wo genau: Supabase Dashboard > Table Editor > Schema `auth` (zum Beispiel `audit_log_entries`, `sessions`) und > Logs. Die Seite sagt jetzt nur, dass Hoster und Supabase IPs protokollieren können, auch beim Anmelden. Steht die IP in einer Tabelle, die wir selbst befüllen, muss der Text „Ihre IP-Adresse“ angepasst werden.
2. **Verträge zur Auftragsverarbeitung** (Stand „teilweise“): Supabase, Stripe, Resend, Anthropic abschließen (Teil F3). Die Seite behauptet keinen Vertrag; sie nennt die Anbieter und dass für die USA Schutzmaßnahmen nötig sind. Sobald alle Verträge stehen, kann ein Satz „Mit allen Anbietern bestehen Verträge zur Auftragsverarbeitung“ dazu.
3. **Hosting:** Der Text nennt GitHub Pages als Demo-Hoster. Für den echten Shop den Absatz „Wenn Sie die Seite aufrufen“ ersetzen.
4. **Versanddienstleister:** der einzige Platzhalter in der Datenschutzseite.
5. **Frist „10 Jahre“** für Bestelldaten bei der Steuerberatung bestätigen lassen (Liste: 8 Jahre Buchungsbelege, 10 Jahre Bücher).
6. **Anbieter-Angaben entfernt:** Die frühere Aussage zu Anthropic („Löschung nach 30 Tagen, kein Training“) steht nicht mehr auf der Seite, weil sie nicht geprüft ist. Erst wieder aufnehmen, wenn du sie bei Anthropic nachgelesen hast (Teil F3).

## 3. Abgleich: Liste ↔ Code (Lücken je Thema)

Symbole: ✔ vorhanden | ⚠ falsch oder unvollständig | ✖ fehlt.

### 3.1 Impressum (Liste, Abschnitt 3)
| Pflicht | Befund | Status |
|---|---|---|
| Name + ladungsfähige Anschrift | Platzhalter (`build.py:336`), Demo-Adresse | ✖ |
| E-Mail, schnelle zweite Kontaktmöglichkeit, Telefon | Telefon und E-Mail stehen im Fuß (Demo-Werte) | ⚠ |
| USt-IdNr., Handelsregister (falls vorhanden) | nicht vorhanden | ✖ [?] ob eingetragen |
| Hinweis Verbraucherstreitbeilegung (§ 36 VSBG) | nicht vorhanden. Kein OS-Link, das ist richtig | ✖ |
| Erreichbarkeit | Link „Impressum“ steht im Fuß jeder Seite | ✔ |
| KI-Bilder | Abschnitt „KI-generierte Bilder“ vorhanden (`build.py:365-366`) | ✔ |
| Impressum in WhatsApp-Profil | [?] gibt es ein Profil? Im Shop nur ein Link `wa.me` (`gifts.html:22`, `search.html:13`) | [?] |

### 3.2 AGB und Widerruf (Liste, Abschnitt 4)
| Pflicht | Befund | Status |
|---|---|---|
| AGB-Text | Platzhalter (`build.py:333`) | ✖ |
| Widerrufsbelehrung + Muster-Formular | Platzhalter (`build.py:335`) | ✖ |
| **Widerrufsfunktion** „Vertrag widerrufen“ / „Widerruf bestätigen“ (§ 356a BGB) | im Code nicht vorhanden (Suche nach „Widerruf“ in `src`, `alma.js`, `db.js`, `account.js`) | ✖ |
| Zustimmung zu AGB/Datenschutz/Widerruf vor Bestellung, Speicherung mit Zeitpunkt | Häkchen vorhanden (`checkout.html:51`), Zeitpunkt in `orders.terms_accepted_at` (`schema.sql:184`) | ✔ |
| Knopf „zahlungspflichtig bestellen“ (§ 312j) | vorhanden (`checkout.html:54`) | ✔ |
| Zahlungsarten bei Bestellbeginn richtig nennen | Widerspruch (Abschnitt 2, Nr. 1) | ⚠ |
| Versandkosten, Kühlzuschlag vor Abschluss sichtbar | vorhanden in Warenkorb und Kasse | ✔ |
| Gutschein: Gültigkeit mindestens 3 Jahre, Regeln | nirgends beschrieben | ✖ |
| Seite „Versand“ | nur teilweise ausgefüllt, `[EU-Länder]` offen (`build.py:361`) | ⚠ |

### 3.3 Datenschutz (Liste, Abschnitt 5)
Siehe Teil E, dort jede Zeile deiner 12 Punkte.

### 3.4 Produktseiten und Lebensmittelrecht (Liste, 2.2)
| Pflicht | Befund | Status |
|---|---|---|
| Zutatenliste je Produkt | In `product.html:42` steht fest „Dorsch (Gadus morhua), Meersalz“. Für die anderen Produkte ersetzt `alma.js` das nicht (keine Treffer); nur `db.js` setzt bei neuen Datenbank-Produkten einen Platzhalter (`db.js:172`). **Vermutlich zeigt jede Produktseite die Zutaten des Bacalhau.** Nicht im Browser geprüft | ⚠ [F] |
| Nährwerte | feste „Beispielwerte“ des Bacalhau (`product.html:44`) | ⚠ |
| Allergene | Feld je Produkt vorhanden (`PRODUCTS`), Wein: „Sulfite“ | ✔ (Wortlaut „Enthält Sulfite“ prüfen) |
| Alkoholgehalt in Vol.-% bei Wein/Likör | Feld existiert nicht in `PRODUCTS` | ✖ |
| Name und Anschrift des Lebensmittelunternehmers/Importeurs | Platzhalter `[Anschrift … eintragen]` (`product.html:45`) | ✖ |
| MHD erst bei Lieferung | nicht betroffen, nirgends angezeigt | ✔ [F] |
| Altersprüfung 16/18 | im Code nicht vorhanden (Suche „Alter“, „Alkohol“, „Jugendschutz“ ohne Treffer) | ✖ |
| Registrierung als Lebensmittelunternehmer, Zoll, Verpackung | kein Code-Thema, siehe Teil F | ✖ |

### 3.5 KI und Barrierefreiheit
- Chat: Begrüßung „der KI-Bot hier im Shop“ (`galo.js:38`) **✔** erfüllt den KI-Hinweis wahrscheinlich [F, Liste 2.8]. Der Hinweis im Datenschutzfeld sagt „Claude (Anthropic, USA)“, ohne das Wort „KI“. Das Wort ergänzen.
- Barrierefreiheitserklärung: Platzhalter. Ob das Gesetz (BFSG) für dich gilt, hängt von Beschäftigten und Umsatz ab [Liste, 2.7]. **Das weiß ich nicht**, siehe Frage 4 in Teil G.

---

## 4. Plan Impressum, AGB, Widerruf

### 4.1 Impressum (Einzelunternehmen)
Felder, die **du** liefern musst (ich erfinde nichts):

1. Vollständiger Vor- und Nachname, ausgeschrieben, plus Firmierung „handelnd unter Alma Ibérica“.
2. Ladungsfähige Anschrift (kein Postfach). **Die Demo-Adresse ist erfunden.**
3. Telefonnummer und E-Mail-Adresse, die wirklich erreichbar sind.
4. USt-IdNr. (nicht die Steuernummer), falls vorhanden. Wenn noch keine, Zeile weglassen.
5. Handelsregister: nur, wenn eingetragen. Ob eine Eintragung nötig ist, klärt die IHK [Liste, 2.1].
6. Satz zur Verbraucherschlichtung (§ 36 VSBG): „nicht bereit/verpflichtet“ **oder** Stelle nennen. Welche Variante gilt, hängt von der Zahl der Beschäftigten ab; die Liste nennt die Reichweite der Ausnahme als unklar [Liste, 9.2]. Anwalt entscheiden lassen.
7. **Nicht** eintragen: OS-Link (seit 20.07.2025 eingestellt), Registriernummer als Lebensmittelunternehmer (freiwillig).
8. Der vorhandene Abschnitt „KI-generierte Bilder“ bleibt.

Dann in `build.py` bei `imprint.html` den Platzhalter durch den Text ersetzen (`static_body`), `python build.py`, prüfen.

### 4.2 AGB
Mindestinhalt laut Liste 4.1. Weil das Muster nicht geprüft ist, empfehle ich **kein selbst geschriebenes AGB**, sondern ein Rechtstexter-Paket (Teil F), dann gleiche ich die Texte mit dem Shop ab.

Muss zu **deinem Shop** passen (das prüfe ich im Text, sobald er da ist):
1. Vertragspartner, Vertragsschluss (Bestellung ist Angebot, Annahme per E-Mail oder Versand).
2. Zahlarten **nur Karte, Google Pay, PayPal**, kein Aufschlag.
3. Preise inkl. MwSt., Versand 5,90 €, frei ab 69 €, Kühlzuschlag 4,90 €, Brief für Gutscheine 1,95 € (`build.py:35-43`).
4. Lieferung nur Deutschland (FAQ), Click & Collect Essen, Kühlware.
5. **Alkohol**: Altersgrenzen und Prüfung bei der Zustellung (erst, wenn der Prozess steht).
6. Gutscheine: 15 bis 500 €, mindestens 3 Jahre gültig, kein Barverkauf des Restbetrags.
7. Gewährleistung, Transportschäden trägt der Händler (kein „Versand auf Kundengefahr“).
8. Keine Haftungsausschlussklausel für Produkthaftung (neues Recht ab 09.12.2026) [Liste, 2.4].
9. Selbstbelieferungsvorbehalt nur mit den Voraussetzungen [Liste, 4.1].

### 4.3 Widerrufsbelehrung + Widerrufsfunktion
Code-Aufgaben (mache ich nach deinem Go):
1. Seite `withdrawal.html`: Belehrung und Muster-Formular einsetzen (Text vom Rechtstexter, auf § 356a angepasst).
2. Neuer, hervorgehobener Knopf „Vertrag widerrufen“ im Fuß und auf der Widerrufsseite (ein Textlink im Fuß genügt laut Liste nicht).
3. Formular: Name, Bestellnummer, E-Mail. Zweiter Schritt „Widerruf bestätigen“. Danach Bestätigung per E-Mail **mit Datum und Uhrzeit**.
4. Teilwiderruf ermöglichen (Warenkorb mit mehreren Positionen).
5. Gastbestellungen müssen ohne Login gehen (der Shop erlaubt Gastkauf).
6. Neue Edge Function plus Tabelle (Datenmodell zuerst in `datenmodell.md`, dann `schema.sql`, Projektregel). Die E-Mail läuft wie beim Kontaktformular über Resend.

Rechtlich offen, nur der Anwalt kann das klären:
- Welche Produkte sind vom Widerruf **ausgenommen** (schnell verderblich: Frischkäse, Schinken in Scheiben, Tiefkühl-Pastéis?). Pauschal „Lebensmittel sind ausgeschlossen“ ist unzulässig [Liste, 4.3].

---

## 5. Plan Datenschutzerklärung: deine 12 Punkte

Alle Zeilen mit **Befund** (aus Code) und **Maßnahme**. Rechtsgrundlagen sind meine Folgerungen [F], der Anwalt bestätigt sie.

| # | Dein Punkt | Befund im Code | Maßnahme |
|---|---|---|---|
| 1 | **GitHub Pages und Server-Logs** | `base_url` ist `sukedesign.github.io` (`build.py:18`). Die Datenschutzseite sagt dazu **nichts**. Beim Aufruf sieht der Hoster die IP-Adresse. Außerdem sieht Supabase bei jeder Funktion die IP (`x-forwarded-for`, `send_contact/index.ts:91`; Schutz vor Missbrauch, nur im Arbeitsspeicher) | Abschnitt „Hosting und Server-Logs“: Hoster nennen, IP als Nutzungsdaten, Rechtsgrundlage Art. 6 Abs. 1 lit. f, Dauer laut Hoster, Drittland (GitHub: USA, Liste 5.2). **Für Livegang anderes Hosting wählen** und Text neu schreiben |
| 2 | **Supabase: AV-Vertrag und Drittlandzugriffe** | Satz „Supabase (EU, Frankfurt) [PLATZHALTER – Vertrag zur Auftragsverarbeitung prüfen]“ (`build.py:380`). Region ist laut deiner Antwort Frankfurt. Laut Liste ist der Anbieter Supabase Pte. Ltd. (Singapur) mit Support aus den USA, Garantien über Standardvertragsklauseln [Liste, 5.2] | 1) DPA aktivieren (Schritt in Teil F). 2) Text: „Datenbank in Frankfurt; Zugriff durch den Anbieter aus Drittländern ist nicht ausgeschlossen; Garantie: Standardvertragsklauseln“. 3) **Edge Functions prüfen**: Der Text sagt „Funktion bei Supabase (EU, Frankfurt)“. Ob die Funktionen wirklich nur in Frankfurt laufen, weiß ich nicht [?]. In der Supabase-Dokumentation nach „regional invocation“ suchen und die Region fest einstellen, sonst Text anpassen |
| 3 | **Stripe, PayPal, Google Pay getrennt** | Ein Block „Zahlung (Stripe)“ nennt alle drei in einem Satz (`build.py:384`). An Stripe gehen: E-Mail, Artikelnamen, Bestellnummer (`create_checkout/index.ts:97,113-116`). **Bei Gutscheinen geht auch der Name der beschenkten Person** („Wertgutschein für Max“) an Stripe, das steht im Text nicht | Drei Unterabschnitte: **Stripe** (Auftragsverarbeiter für Abwicklung, eigener Verantwortlicher für Betrugsprüfung, USA: Data Privacy Framework + Klauseln [Liste 5.2]), **PayPal** (eigener Verantwortlicher), **Google Pay** (Google; **nicht in der Liste**, Hinweise von Google selbst lesen). Satz zum Gutschein-Empfängernamen ergänzen |
| 4 | **30-Tage-Löschung von Bestellungen** | Siehe Abschnitt 2, Nr. 3. Bestellungen (Name, E-Mail, Anschrift, `schema.sql:165-191`) bleiben ohne Frist stehen. Gelöscht wird nichts automatisch | Text neu: Bestelldaten werden **solange aufbewahrt, wie das Gesetz es verlangt** (Zahl nach Steuerberatung, Liste 9.3: 8 oder 10 Jahre), danach gelöscht; Rechtsgrundlage Art. 6 Abs. 1 lit. c. Technisch: Löschjob für Bestellungen nach Fristende ergänzen. Offener Punkt: Aufbewahrung der Kontaktdaten bei Gastbestellungen |
| 5 | **Chat: anonym → pseudonymisiert** | Siehe Abschnitt 2, Nr. 4. Zusätzlich sagt der Text „Einzelne Fragen können wir nicht heraussuchen und löschen, weil sie keiner Person zugeordnet werden können“ (`build.py:389`). Die Chat-Nummer liegt im sessionStorage (`ai_chat_cid`); wer sie nennt, könnte seine Fragen finden | „pseudonymisiert“ statt „anonym“. Satz zum Löschen überprüfen: ehrlich schreiben, dass ohne die Chat-Nummer eine Zuordnung nicht möglich ist |
| 6 | **Rechtsgrundlage für Galo festlegen** | Platzhalter (`build.py:391`). Es gibt zwei getrennte Vorgänge: Frage beantworten, und Speichern mit Haken | Mein Vorschlag [F]: **Beantworten**: Art. 6 Abs. 1 lit. f (Kundenservice) bzw. lit. b bei Vertragsfragen. **Speichern mit Haken**: Art. 6 Abs. 1 lit. a (Einwilligung, Haken ist aus, nichts vorausgewählt, Widerruf durch Entfernen des Hakens). `sessionStorage` für Verlauf und Chat-Nummer: technisch erforderlich für den gewünschten Dienst (DSK-Orientierungshilfe, Liste 5.3) [F]. Anwalt bestätigt |
| 7 | **Anthropic-Filter auf den gesamten Verlauf prüfen** | Geprüft in `chat/index.ts:338-339`: Der Filter läuft auf die **aktuelle Frage** und auf **alle Nachrichten des Besuchers im Verlauf** (Rolle `user`). Die gespeicherten Antworten von Galo im Verlauf (Rolle `assistant`) werden **nicht** gefiltert; sie kommen vom Browser. Ein manipulierter Browser könnte dort Text einschleusen. Der Filter findet laut Code E-Mail, Telefon, IBAN, URL, Straße mit Hausnummer, Bestellnummer, „ich heiße …“; **Namen im Fließtext nicht sicher** | Ergebnis: Die Aussage in der Datenschutzseite („ein Programm entfernt …“) stimmt für Besuchertext. Ergänzen: „nicht jede Angabe wird erkannt“ (steht schon). Technische Option: auch `assistant`-Einträge filtern oder serverseitig den Verlauf nicht vom Browser nehmen. Das ist ein kleiner Eingriff, ich mache ihn nach deinem Go |
| 8 | **Kontaktformular und E-Mail-Aufbewahrung konkretisieren** | Text hat zwei Platzhalter: Aufbewahrungsfrist im Postfach und Frist von 90 Tagen (`build.py:382`). Technisch löscht die Datenbank nach 90 Tagen (`schema.sql:2625-2629`). Resend speichert laut Liste 30 Tage in den USA [Liste, 5.2] | Frist festlegen und im Text nennen (90 Tage Datenbank; Postfach: „nach Erledigung, spätestens nach … Monaten“; Resend: 30 Tage). Wenn Anfrage zu einem Vertrag gehört (Bestellung), gelten die längeren Aufbewahrungsfristen. Vorschlag zur Frist brauche ich von dir (Teil G) |
| 9 | **Betroffenenrechte und Aufsichtsbehörde vervollständigen** | Abschnitt „Ihre Rechte“ nennt Rechte in einem Satz, Aufsichtsbehörde ist Platzhalter (`build.py:393`). Es fehlt: Widerspruchsrecht (Art. 21) mit eigener Erklärung, Hinweis auf das Recht, die Einwilligung zu widerrufen, Kontakt für Anfragen. Technisch habe ich **keine Funktion zum Löschen oder Exportieren** des Kontos gefunden (Suche nach üblichen Funktionsnamen in `account.js`, `schema.sql`; nicht lückenlos geprüft) | Text: alle Rechte einzeln, Kontakt (E-Mail aus dem Impressum), Aufsichtsbehörde: für Essen ist das nach meiner Folgerung die Landesbeauftragte für Datenschutz und Informationsfreiheit NRW [F, Liste 5.1]; Anschrift von deren Website übernehmen. **Prozess festlegen**, wie ihr Anfragen erfüllt (wer löscht in Supabase, innerhalb welcher Frist) |
| 10 | **Widerruf der Statistik-Einwilligung beschreiben** | Es gibt den Knopf „Datenschutz-Einstellungen öffnen“ und den Fußlink (`build.py:404`, `footer.html:25`). Der Text sagt „Ablehnen hat keine Nachteile“, beschreibt aber den **Widerruf** nicht klar | Satz ergänzen: „Sie können Ihre Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen: Fuß der Seite, Datenschutz-Einstellungen. Die bereits gezählten Daten werden nach 30 Tagen gelöscht.“ Technik passt (Löschen von `ai_sid` und `ai_ab` beim Widerruf, `alma.js:830`) |
| 11 | **Datenaufbewahrung für Konten und Browser-Speicher** | Browser-Speicher in der Erklärung: „Warenkorb, Meine Lieblinge, Datenschutz-Wahl“. Im Code kommen aber vor: `ai_auth` (Anmelde-Token, bleibt dauerhaft), `ai_recent` (zuletzt angesehen), `ai_pay` (offene Bestellung), `ai_staff` (nur Verwaltung), im Chat `ai_chat`, `ai_chat_log`, `ai_chat_cid`. Frist für Konten: nirgends genannt | Tabelle „Browser-Speicher“: Name, Zweck, Dauer, ob erforderlich (Details siehe Anhang A). Konto: Aufbewahrung „bis zur Löschung durch Sie; Bestellungen nach den gesetzlichen Fristen aufbewahren“ |
| 12 | **Versanddienstleister und Authentifizierung ergänzen** | Versanddienstleister: im Code nirgends festgelegt (`[DHL Kühlversand / Paketdienst]`, `build.py:337`). Anmeldung: Supabase Auth (Passwort, E-Mail, Sitzungs-Token). Passwort-Reset gibt es nicht automatisch („Passwort vergessen?“ → Kontaktseite, `account.html:13`) | Abschnitte „Versand“ (Dienstleister benennen, was an ihn geht: Name, Anschrift, ggf. E-Mail/Telefon; bei Alkohol eventuell Alterssichtprüfung beim Zusteller [Liste, 2.3]) und „Konto/Anmeldung“ (Supabase Auth, Passwort wird nicht im Klartext gespeichert [F]) |

### Weitere Lücken in der Datenschutzseite (nicht auf deiner Liste)
13. **Verantwortlicher**: Platzhalter (`build.py:375`). Kommt aus dem Impressum, gleicher Text.
14. **Google Maps** und **WhatsApp**: nur Links (`contact.html`, `gifts.html`, `search.html`), erst beim Klick wird Verbindung aufgebaut. Ein Satz im Datenschutz genügt, mit Verweis auf deren Datenschutz [F].
15. **Antwortentwurf mit Claude** im Verwaltungsbereich ist beschrieben (`build.py:382`), passt.
16. **Aufbewahrung von Chat-Zählern** (30 Tage) ist beschrieben und passt zum Cron-Job.
17. **Drittland USA** pauschal „Angemessenheitsbeschluss“ vermeiden, den **tatsächlichen Mechanismus je Dienst** nennen (Data Privacy Framework oder Standardvertragsklauseln) [Liste, 5.2]. Das DPF wird derzeit gerichtlich überprüft [Liste, 5.2].
18. **Anthropic**: Speicherdauer unklar (Liste 9.5); der aktuelle Text sagt „in der Regel nach 30 Tagen“. Vor Livegang mit der Anthropic-Dokumentation abgleichen (Teil F).
19. **Datenschutzbeauftragter**: laut Liste nicht nötig bei weniger als 20 ständig beschäftigten Personen [Liste, 5.1]; ob Chat oder Statistik eine Folgenabschätzung auslösen, ist offen [?].
20. **Verarbeitungsverzeichnis, Datenpannen-Prozess** (Art. 30, 33): nicht in der Datenschutzseite, aber Pflicht im Hintergrund [Liste, 5.1: nicht recherchiert].

---

## 6. Anhang A: Browser-Speicher (für die Tabelle in der Datenschutzseite)

| Schlüssel | Wo | Zweck | Dauer | Quelle |
|---|---|---|---|---|
| `ai_cart` | localStorage | Warenkorb | bis Sie ihn leeren | CLAUDE.md |
| `ai_wish` | localStorage | Meine Lieblinge | dauerhaft | CLAUDE.md |
| `ai_recent` | localStorage | Zuletzt angesehen | dauerhaft | CLAUDE.md |
| `ai_consent` | localStorage | Ihre Datenschutz-Entscheidung | dauerhaft | `track.js:27` |
| `ai_auth` | localStorage | Anmeldung (nur bei Konto) | bis Abmeldung | `account.js:85` |
| `ai_pay` | sessionStorage | offene Bestellung für „Zahlung erneut versuchen“ | bis Tab schließt oder Zahlung | `alma.js:644` |
| `ai_sid`, `ai_ab` | sessionStorage | Statistik und A/B-Test, **nur nach „Annehmen“** | bis Tab schließt | `track.js` |
| `ai_chat` | localStorage | Entscheidung zum Haken | dauerhaft | `galo.js:32` |
| `ai_chat_log`, `ai_chat_cid` | sessionStorage | Chatverlauf, Chat-Nummer (nur mit Haken) | bis Tab schließt | `galo.js:32` |

Rechtlich [Liste, 5.3]: Auch localStorage und sessionStorage fallen unter § 25 TDDDG. Ausgenommen sind nur Speicherungen, die für einen ausdrücklich gewünschten Dienst unbedingt erforderlich sind. Ob Wunschliste und „Zuletzt angesehen“ dazu zählen, ist offen [Liste, 5.3] und eine Anwaltsfrage.

---

## 7. Teil F: Drittanbieter und Behörden, Schritte mit URL

Reihenfolge: zuerst Behörden (dauern Wochen), dann Verträge, dann Texte. Jede Zeile ist ein kleiner Auftrag. Nur URLs, die in deiner Liste stehen oder die ich sicher kenne, sind aufgeführt; was ich nicht prüfen konnte, ist markiert.

### F1. Rechtstexte beziehen (Impressum, AGB, Widerruf, Datenschutz)
Entscheide dich für **einen** Weg:
1. **IT-Recht Kanzlei** (Schutzpaket, deine Liste nennt sie oft): https://www.it-recht-kanzlei.de
2. **Händlerbund**: https://www.haendlerbund.de
3. **eRecht24** (Generatoren): https://www.e-recht24.de
4. **IHK-Muster-AGB für Online-Shops (Stand 22.06.2026, in der Liste nicht gelesen)**: https://www.ihk.de/blueprint/servlet/resource/blob/7101552/ed1f32ab048ee8cf10db90a40a64793e/2026-06-22-muster-allgemeine-geschaeftsbedingungen-fuer-online-shops-data.pdf
5. Kosten und Leistungsumfang je Anbieter selbst prüfen; ich nenne keine Preise, ich kenne sie nicht.
6. Wichtig: Der Anbieter liefert Standardtexte. Die Abschnitte zu **Galo, Statistik, Supabase, Kontaktformular** schreibe ich, weil sie nur aus dem Code kommen. Sie brauchst du trotzdem durch den Anwalt prüfen lassen.

### F2. Behörden (Liste, Abschnitt 2.1 bis 2.3)
1. **Lebensmittelunternehmer registrieren**, Veterinär- und Lebensmittelüberwachungsamt Essen: veterinaeramt@essen.de. Merkblatt der Stadt: https://service.essen.de/detail/-/vr-bis-detail/dokument/2685313/download
2. **Gewerbe anmelden bzw. erweitern** beim Gewerbeamt Essen, IHK und Berufsgenossenschaft informieren (Liste 2.1). Ob du schon gemeldet bist, weiß ich nicht.
3. **Hauptzollamt** wegen Verbrauchsteuer für Portwein, Likör, Kaffee: https://www.zoll.de (das zuständige Amt für Essen steht in der Liste als offen [?]).
4. **Steuerberatung**: Umsatzsteuersätze (7 % / 19 %), Gutscheine, Aufbewahrungsfrist 8 oder 10 Jahre, OSS-Meldung beim Bundeszentralamt für Steuern: https://www.bzst.de
5. **Verpackung**: LUCID-Registrierung und Systembeteiligung vor dem ersten Versand. Informationsseite (Liste): https://www.verpackungsregister.org/ppwr/versand-und-onlinehandel
6. **Markenrecherche „Alma Ibérica“** beim Patent- und Markenamt: https://www.dpma.de (Liste, 2.9)

### F3. Verträge zur Auftragsverarbeitung (nur Klicks, keine Programmierung)
1. **Supabase**: DPA lesen und im Dashboard aktivieren: https://supabase.com/legal/dpa. Region und Drittlandzugriffe: https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq
2. **Stripe**: https://stripe.com/de/legal/dpa (wird mit Stripe-Konto Teil der Vereinbarung, Liste 5.2)
3. **PayPal** (eigener Verantwortlicher, nur verlinken): https://www.paypal.com/de/legalhub/paypal/privacy-full
4. **Resend** (Kontaktformular): https://resend.com/security/gdpr (Liste: Vertrag **vorab unterschreiben**)
5. **Anthropic** (Chat Galo, Antwortentwurf): Commercial Terms https://www.anthropic.com/legal/commercial-terms und DPA https://www.anthropic.com/legal/data-processing-addendum. Speicherdauer prüfen (Liste, 9.5).
6. **Google Pay**: eigene Datenschutzhinweise von Google nachlesen. Die genaue Seite für Google Pay habe ich nicht geprüft; Einstieg: https://policies.google.com/privacy
7. **Hosting für den Livegang** (statt GitHub Pages): Anbieter mit AV-Vertrag, bevorzugt EU [Liste, 5.2]. Warum nicht GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits

### F4. Alkohol: Altersprüfung bei Zustellung
1. Zusteller mit **Alterssichtprüfung** (16 für Wein und Sekt, 18 für Likör und andere) wählen, Mehrkosten im Versandvertrag klären [Liste, 2.3]. Welchen Zusteller du nimmst, weiß ich nicht.
2. Hinweistext in Produkt, Warenkorb und AGB ergänzen.
3. Hintergrund: https://www.it-recht-kanzlei.de/jugendschutz-online-verkauf-alkohol-faq.html

### F5. Aufsicht
1. Datenschutz-Aufsichtsbehörde für NRW: https://www.ldi.nrw.de (Anschrift von dort übernehmen).

---

## 8. Reihenfolge (ein sinnvoller Fahrplan)

| Phase | Was | Wer |
|---|---|---|
| 1. Jetzt | Abschnitt 2, Nr. 1 bis 7 im Code korrigieren; Newsletter, Vorkasse/Rechnung, Demo-Bewertungen raus | **ich**, nach deinem Go |
| 2. Behörden | F2 anstoßen (Wochen Vorlauf) | du |
| 3. Verträge | F3 durchklicken | du (ich schreibe die Hinweistexte) |
| 4. Entscheidungen | Teil G beantworten | du |
| 5. Rechtstexte | F1 kaufen oder generieren, dann Abschnitt 4 und 5 in `build.py` einbauen | du + ich |
| 6. Code | Widerrufsfunktion, Datenmodell zuerst, Löschjob Bestellungen, Produktdaten (Zutaten, Nährwerte, Alkohol-%) | ich |
| 7. Prüfung | Anwalt liest alle Texte gegen den Shop | du |
| 8. Livegang | Hosting wechseln, Testkartenhinweis entfernen (`checkout.html:70`), Stripe-Livemodus | du + ich |

---

## 9. Teil G: Was ich **nicht** weiß (bitte beantworten)

1. **Betreiber**: Vor- und Nachname, ladungsfähige Anschrift, Telefon, E-Mail. Ist die E-Mail `info@almaiberica.de` echt, gehört dir die Domain?
2. **Mercado**: Die Liste spricht von einem „bestehenden Mercado“. Existiert ein Ladengeschäft? (Wichtig für Gewerbeanmeldung, Handelsregister, Kleinstunternehmer-Prüfung.)
3. **USt-IdNr.** und **Handelsregister**: vorhanden?
4. **Größe**: Zahl der Beschäftigten und Jahresumsatz (entscheidet über BFSG, Verbraucherschlichtung und Datenschutzbeauftragten).
5. **Alkohol und Kaffee im Echtbetrieb**: wirklich verkaufen? Dann Zoll (F2.3) und Altersprüfung (F4) zwingend vorher.
6. **Importeur**: Wer ist Lebensmittelunternehmer für die Produkte, du oder der portugiesische/spanische Erzeuger? Davon hängt die Anschrift auf der Produktseite ab.
7. **Versanddienstleister**: DHL, DPD, Kühlspedition? Pro Dienst ein Absatz in den Datenschutz.
8. **Aufbewahrungsfristen**: Welche Frist soll im Postfach für Kontaktanfragen gelten (Vorschlag: nach Erledigung, höchstens 6 Monate)? Und soll nach Ablauf der gesetzlichen Frist alles gelöscht werden?
9. **Rechtsberatung**: Hast du schon eine Kanzlei oder ein Schutzpaket? Wenn nicht, welche der Optionen in F1?
10. **Hosting für den Livegang**: Gibt es schon eine Entscheidung (eigene Domain, Anbieter)?
11. **Bilder**: Welche Pexels-Bilder und KI-Bilder bleiben? Platzhalterbilder (Rioja, Portwein, Jamón, Manchego, Sardinen, Kaffee, Ginja) dürfen als Produktbilder nur bleiben, wenn sie das Produkt zeigen [Liste, 8; CLAUDE.md].

---

## 10. Hinweise zur Arbeitsweise
- Alle Änderungen an Rechtstexten kommen in `build.py` (`static_body`), nicht in die erzeugten HTML-Dateien (Projektregel), danach `python build.py` und auf „WARN ungelöste Platzhalter“ achten.
- Keine echten Personendaten, nur erfundene Beispieldaten, bis du die echten Betreiberdaten freigibst.
- Arbeitsstände regelmäßig mit Git sichern.
