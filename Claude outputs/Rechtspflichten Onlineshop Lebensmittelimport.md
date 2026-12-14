# Vor dem Livegang: Pflichten, Risiken und Rechte für den Alma-Ibérica-Shop

**Stand: 11. Dezember 2026. Keine Rechtsberatung.** Dieser Bericht fasst neun Recherche-Notizen zusammen. Er ist eine Arbeitsgrundlage, kein Rechtsgutachten. Vor dem Livegang sollten Fachanwalt/Fachanwältin für IT- und Wettbewerbsrecht (oder ein Schutzpaket einer IT-Recht-Kanzlei), Steuerberatung, Hauptzollamt und Lebensmittelüberwachung die Punkte prüfen.

**Kurzfazit:** Ein Online-Shop für portugiesische Lebensmittel, Wein und Kaffee ist rechtlich kein Hexenwerk, aber ein dichtes Netz aus Verbraucher-, Lebensmittel-, Steuer-, Datenschutz- und Wettbewerbsrecht. Der Demo-Shop ist technisch weit (Einwilligungsbanner, Datenminimierung beim Chat, Zahlung über Stripe-Weiterleitung), aber rechtlich noch nicht live-fähig. Die größten Lücken sind: Pflichtangaben auf Produktseiten (Zutaten, Allergene, Nährwerte), Altersprüfung bei Alkohol, Verbrauchsteuer-Erlaubnisse für Portwein, Spirituosen und Kaffee, der neue Widerrufsbutton, ein KI-Hinweis beim Chatbot, erfundene Demo-Bewertungen und die Verpackungsregistrierung (LUCID). Rechtstexte sind im Projekt noch `[PLATZHALTER]`. Die Recherche hat Gesetzestexte oft nur als Zusammenfassung gelesen (siehe Abschnitt 1.2); deshalb sind viele Punkte als „zu prüfen" gekennzeichnet.

## 1. Kurzfazit und Lesehilfe

### 1.1 Die 10 wichtigsten Punkte vor Livegang

1. **Lebensmittelunternehmer registrieren** (Veterinär- und Lebensmittelüberwachungsamt Essen), auch als reiner Online-Händler, je Lager- und Packstandort; die Gewerbeanmeldung ersetzt das nicht ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/registrierungspflicht-lebensmittelunternehmen-haendler.html)).
2. **Produktseiten vollständig machen:** Pflichtangaben nach LMIV (Bezeichnung, Zutaten, Allergene, Füllmenge, Aufbewahrung, Anschrift Hersteller/Importeur, Alkoholgehalt, Nährwerte) müssen vor der Bestellung sichtbar sein. Fehlende Angaben werden abgemahnt ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/abmahnung-fehlende-pflichtinformationen-lebensmittel.html)).
3. **Alkohol nur mit Alters- und Identitätsprüfung bei der Zustellung** (Wein/Sekt ab 16, Spirituosen ab 18). Ein „Ich bin 18"-Klick genügt nicht ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/jugendschutz-online-verkauf-alkohol-faq.html)).
4. **Verbrauchsteuern klären:** Für Portwein, Schaumwein, Spirituosen und Kaffee fallen Steuern an, die einen Zoll-Status (Erlaubnis, Sicherheit) voraussetzen ([§ 24a AlkStG](https://www.gesetze-im-internet.de/alkstg/__24a.html), [KaffeeStG](https://www.gesetze-im-internet.de/kaffeestg_2009/BJNR191900009.html)).
5. **Widerrufsbutton („Vertrag widerrufen" / „Widerruf bestätigen") und angepasste Widerrufsbelehrung** (neuer § 356a BGB, seit 19.06.2026) ([Noerr](https://www.noerr.com/de/insights/umsetzungsgesetz-zum-widerrufsbutton-veroeffentlicht)).
6. **Keine pauschale Klausel „Lebensmittel sind vom Widerruf ausgeschlossen".** Die Ausnahmen sind eng (nur wirklich schnell verderbliche Ware) ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/lebensmittel-ausnahme-widerrufsrecht.html)).
7. **Datenschutzerklärung nach Dienst aufschlüsseln** (Supabase, Stripe, PayPal, Resend, Anthropic, Hosting, Versand, Newsletter, WhatsApp) mit tatsächlichem Übermittlungsmechanismus (Abschnitt 5).
8. **Chatbot „Galo" als KI kennzeichnen** (Art. 50 KI-Verordnung, seit 02.08.2026) ([Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/kennzeichnungspflicht-ki-inhalte)).
9. **Demo-Inhalte entfernen:** erfundene Bewertungen, Platzhalterbilder, Pexels-Fotos mit lesbaren Fremdmarken, OS-Link ([Anhang UWG](https://www.gesetze-im-internet.de/uwg_2004/anhang.html), [Pexels](https://www.pexels.com/license/)).
10. **Verpackung (LUCID + Systembeteiligung) vor dem ersten Versand** und Impressum/AGB/Datenschutz/Preisangaben (Grundpreis, Versandkosten, 30-Tage-Preis) rechtssicher fassen ([ZSVR](https://www.verpackungsregister.org/ppwr/versand-und-onlinehandel)).

### 1.2 Wie belastbar ist dieser Bericht?

Jede Aussage trägt eine Kennzeichnung:

- **[B]** belegt durch eine in den Notizen genannte Quelle (Link im Text).
- **[F]** Folgerung der Recherche aus belegten Fakten, nicht selbst von einer Quelle ausgesprochen.
- **[?]** nicht belegt oder zu klären.
- **[AW]** allgemeines Wissen, nicht recherchiert, bitte prüfen. Wird bewusst sparsam verwendet.

Ehrlich zur Quellenlage: EUR-Lex war für die Recherche weitgehend gesperrt (EU-Verordnungen wie 852/2004, 853/2004, 178/2002, 1169/2011 konnten nicht im Wortlaut gelesen werden). Auch gesetze-im-internet.de lieferte meist nur automatische Zusammenfassungen („Paraphrase"), keinen Wortlaut. Viele Quellen sind Praxisseiten (IHK, IT-Recht Kanzlei, Händlerbund, eRecht24), die teils selbst Rechtsprodukte verkaufen. Die Demo-Seite selbst wurde in den Notizen nicht geöffnet. Der Abgleich in Abschnitt 8 stützt sich auf die Projektbeschreibung (CLAUDE.md) und auf Angaben aus Ihrer Aufgabenstellung.

## 2. Pflichten-Checkliste nach Themen

Spalten: Pflicht | Rechtsgrundlage | Wo umsetzen | Status.

### 2.1 Gewerbe und Behörden

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Online-Handel als Gewerbe anmelden bzw. Tätigkeit erweitern (Gebühr ca. 20 bis 80 €) | Gewerberecht | Gewerbeamt | [B] [Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/4216-online-shop-gewerbeanmeldung?hsLang=de) |
| IHK, Berufsgenossenschaft, Finanzamt (Fragebogen) | wie oben | Behörden | [B] gleiche Quelle; bestehender Mercado wohl schon gemeldet, dann Änderungsanzeige [F] |
| Handelsregister, falls Kaufmann (Istkaufmann oder GmbH/UG) | HGB | Registergericht | [B] [IHK Düsseldorf](https://www.ihk.de/duesseldorf/recht-und-steuern/recht/merkblaetter-von-a-bis-z/kaufmann-im-handelsrecht-5122860); bei 500+ Artikeln und Mercado wahrscheinlich eintragungspflichtig [F] |
| Kleinunternehmerregelung (Grenzen 25.000 € Vorjahr / 100.000 € laufend) | UStG | Finanzamt | [B] Grenzen; praktisch nicht anwendbar [F] |
| Registrierung als Lebensmittelunternehmer, auch reiner Online-Handel, je Betriebsstätte, ohne Umsatzgrenze | Art. 6 VO 852/2004 (laut Quelle) | Stadt Essen | [B] [IT-Recht Kanzlei, Stand 21.02.2026](https://www.it-recht-kanzlei.de/registrierungspflicht-lebensmittelunternehmen-haendler.html); zuständiges Amt Essen: Goldschmidtstr. 112, veterinaeramt@essen.de [B] [Stadt Essen](https://service.essen.de/detail/-/vr-bis-detail/dokument/2685313/download); dass dieses Amt die Registrierung entgegennimmt und ein Formular existiert: [?] |
| Warenrückruf-/Rückverfolgbarkeitsprozess (ein Schritt zurück, ein Schritt vor) | Art. 18/19 VO 178/2002 | Prozess | [?] nicht belegt (EUR-Lex gesperrt); Wareneingangskontrolle ist laut Stadt Essen Teil der Eigenkontrolle [B] |

### 2.2 Lebensmittelrecht

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Pflichtangaben vor Vertragsschluss: Bezeichnung, Zutaten, Allergene, Füllmenge, Aufbewahrung, Name/Anschrift Lebensmittelunternehmer, Herkunft wo vorgeschrieben, Alkohol über 1,2 Vol.-%, Nährwerttabelle; bei Lieferung alle Angaben auf der Verpackung | Art. 9, 14 LMIV | Produktseite | [B] [IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/abmahnung-fehlende-pflichtinformationen-lebensmittel.html) |
| MHD darf im Fernabsatz erst bei Lieferung erscheinen | Art. 14 LMIV | Produktseite | [F]/[?] aus dem Wortlaut gefolgert, Notiz bittet um Prüfung |
| Wein: Hinweis „Enthält Sulfite"; seit 08.12.2023 Zutatenverzeichnis und Nährwerte (auch per Verweis/QR) | Anhang II LMIV; Weinregeln | Produktseite | [B] [IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/abmahnungen-sulfit-hinweise-online-wein.html) (Quelle von 2015, veraltet bei Zutaten/Nährwerten), [IHK München](https://www.ihk-muenchen.de/ihk/International/Erwerb-von-Alkohol-aus-EU-Ländern-(05-2026).pdf) |
| Pflichtangaben in deutscher Sprache (für Wein, Spirituosen belegt; allgemein Art. 15 LMIV) | LMIV | Etikett, Zusatzetikett | [B] für Alkohol (IHK München); allgemein [?] |
| Eigenkontrollsystem (HACCP-Grundsätze): Reinigung, Wareneingang, Temperatur, Schädlingsbekämpfung, Schulung mindestens jährlich | Art. 5 VO 852/2004 | Betrieb, Dokumentation | [B] [Stadt Essen](https://service.essen.de/detail/-/vr-bis-detail/dokument/2685313/download) |
| Belehrung nach § 43 IfSG nur bei Umgang mit nicht verpackten, leicht verderblichen Lebensmitteln; Wiederholung alle 2 Jahre | §§ 42, 43 IfSG | Personal | [B] [§ 43 IfSG](https://www.gesetze-im-internet.de/ifsg/__43.html); reiner Handel mit verpackter Ware wohl nicht betroffen [F] |
| Aufschneiden, Portionieren, Umpacken von Schinken, Käse, Fisch: Zusatzanforderungen (Tier-LMHV Anlage 5, ggf. Zulassungsfragen) | Tier-LMHV, VO 853/2004 | Veterinäramt vorab klären | [B] Tier-LMHV [§ 7](https://www.gesetze-im-internet.de/tier-lmhv/__7.html); Zulassung selbst [?] |
| Kühlkette, Temperaturen, Transport | VO 852/2004 Anhang II | Versandprozess | [?] nicht belegt |
| g.U./g.g.A. (Port, Jamón, Bacalhau), Bio-Kontrolle, Olivenöl-Normen, Fischkennzeichnung (Fanggebiet), Health Claims | EU-Sonderrecht | Produktseite | [?] nicht recherchiert; Bio-Badge ohne Zertifizierung ist Irreführungsrisiko [F] |
| Bußgelder/Strafen LFGB: Freiheitsstrafe bis 1 Jahr oder Geldstrafe (bis 2 Jahre bei grobem Eigennutz); Bußgeldstufen laut Zusammenfassung 20.000/50.000/100.000 € | §§ 59, 60 LFGB | alle | [B] [§ 59](https://www.gesetze-im-internet.de/lfgb/__59.html), [§ 60](https://www.gesetze-im-internet.de/lfgb/__60.html), aber Stufenzuordnung ausdrücklich unsicher |

### 2.3 Alkohol, Kaffee, Steuern

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Abgabeverbot: Bier/Wein/Sekt unter 16, andere Alkoholika unter 18; Prüfung bei Zustellung (z. B. Ident-Check), Kosten weitergebbar | § 9 JuSchG; LG Bochum 23.01.2019 (I-13 O 1/19) | Checkout, AGB, Versandvertrag | [B] [IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/jugendschutz-online-verkauf-alkohol-faq.html) |
| Stillwein: keine Verbrauchsteuer in DE | Richtlinie 92/84/EWG | | [B] [IHK München](https://www.ihk-muenchen.de/ihk/International/Erwerb-von-Alkohol-aus-EU-Ländern-(05-2026).pdf); Gesetz nennt laut Zusammenfassung keinen Wein-Steuersatz [B] [SchaumwZwStG](https://www.gesetze-im-internet.de/schaumwzwstg_2009/BJNR189600009.html), Verifikation bei zoll.de [?] |
| Schaumwein, Portwein/Sherry (Zwischenerzeugnis), Spirituosen/Ginja (Alkoholsteuer): steuerpflichtig | AlkStG, SchaumwZwStG | Hauptzollamt | [B] Sätze: Branntwein 1.303 €/hl reiner Alkohol, Schaumwein 136 €/hl, Zwischenerzeugnisse 153 €/hl (Regelsatz) ([§ 2 AlkStG](https://www.gesetze-im-internet.de/alkstg/__2.html), [SchaumwZwStG](https://www.gesetze-im-internet.de/schaumwzwstg_2009/BJNR189600009.html)); Einreihung von Portwein und Ginja [?] |
| Erlaubnis als zertifizierter Empfänger (Alkohol aus dem freien Verkehr eines EU-Staats), Sicherheit in Höhe einer Monatssteuer | § 24, § 24a AlkStG | Hauptzollamt, vor Erstbezug | [B] [§ 24a AlkStG](https://www.gesetze-im-internet.de/alkstg/__24a.html); Anwendung auf den Shop [F]; Formulare, zuständiges Amt [?] |
| Kaffeesteuer: Röstkaffee 2,19 €/kg; Bezug aus EU vorher beim Hauptzollamt anzeigen, Sicherheit, Zahlung bis 20. Folgemonat | § 17 KaffeeStG | Hauptzollamt | [B] [KaffeeStG](https://www.gesetze-im-internet.de/kaffeestg_2009/BJNR191900009.html) |
| Umsatzsteuer: 7 % Kaffee, Tee, Gewürze; 19 % Wein und Spirituosen; Fruchtsäfte 19 %; Mischkörbe nach Sätzen aufteilen | Anlage 2 UStG | Buchhaltung, Shopsystem | [B] [Anlage 2 UStG](https://www.gesetze-im-internet.de/ustg_1980/anlage_2.html) (verbindlich ist die Zolltarifnummer); Aufteilung Körbe [F] |
| Innergemeinschaftlicher Erwerb mit USt-IdNr.; Erwerbsschwelle 12.500 € gilt nicht für regelbesteuerte Händler und nie für Alkohol | § 1a UStG | Einkauf | [B] [§ 1a UStG](https://www.gesetze-im-internet.de/ustg_1980/__1a.html) |
| Lieferungen an Verbraucher in anderen EU-Staaten: über 10.000 € Gesamtumsatz Besteuerung im Zielland, OSS-Registrierung | OSS-Regeln | BZSt | [B] [IHK Freiburg](https://www.ihk.de/freiburg/unternehmen-beraten/recht-steuern/steuerrecht/steuern-international/lieferungen-im-eu-binnenmarkt/lieferungen-an-nichtunternehmer-6799546); Alkohol-Fernverkauf ins Ausland: Alterslimits, Verbrauchsteuer des Ziellands [?] |
| Gutschein: Einzweck (USt bei Verkauf) vs. Mehrzweck (USt bei Einlösung) | § 3 UStG | Buchhaltung | [B] [IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/wertgutscheine-besteuerung-mehrwertsteuer-online-handel.html); der 15-bis-500-€-Gutschein ist vermutlich Mehrzweck (7 % und 19 % im Sortiment), dann kein „inkl. MwSt." beim Gutschein [F] |
| Aufbewahrung: Buchungsbelege 8 Jahre (seit 2025), Bücher/Abschlüsse 10, Geschäftsbriefe 6 | § 147 AO | Archiv | [B] [§ 147 AO](https://www.gesetze-im-internet.de/ao_1977/__147.html); Widerspruch zu IHK-Tabelle siehe 9.3 |
| E-Rechnung: Empfang seit 2025; Ausstellung B2B ab 2027 (über 800.000 € Vorjahresumsatz), ab 2028 für alle; B2C ausgenommen | UStG | Rechnungsprozess | [B] [IHK Stuttgart](https://www.ihk.de/stuttgart/fuer-unternehmen/recht-und-steuern/steuerrecht/steuermeldungen/e-rechnung-5864496) |
| Kleinbetragsrechnung bis 250 € | § 33 UStDV | Rechnung | [B] [§ 33 UStDV](https://www.gesetze-im-internet.de/ustdv_1980/__33.html) |
| Geldwäsche: erhöhte Pflichten bei Barzahlung ab 10.000 € (Güterhändler) | § 10 Abs. 6a GwG | Mercado-Kasse | [B] [§ 10 GwG](https://www.gesetze-im-internet.de/gwg_2017/__10.html), kaum online relevant [F] |

### 2.4 Verbraucherrecht und Bestellprozess

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Zahlungsmittel und Lieferbeschränkungen spätestens bei Beginn des Bestellvorgangs nennen | § 312j Abs. 1 BGB | Warenkorb, Kasse | [B] [§ 312j](https://www.gesetze-im-internet.de/bgb/__312j.html) |
| Wichtige Infos (Warenmerkmale, Gesamtpreis, Versandkosten) hervorgehoben unmittelbar vor Bestellung; Button „zahlungspflichtig bestellen"; sonst kein Vertrag | § 312j Abs. 2 bis 4 BGB | Kasse | [B] gleiche Quelle |
| Eingabefehler korrigierbar, Eingangsbestätigung unverzüglich, AGB speicherbar | § 312i BGB | Kasse, E-Mail | [B] [§ 312i](https://www.gesetze-im-internet.de/bgb/__312i.html) |
| Informationskatalog (Eigenschaften, Preis, Widerruf, Rücksendekosten) | Art. 246a § 1 EGBGB | AGB/Produktseite/Kasse | [B] [Art. 246a § 1](https://www.gesetze-im-internet.de/bgbeg/art_246a__1.html) |
| Widerrufsbelehrung und Muster-Widerrufsformular; Hinweis auf Widerrufsfunktion | Anlage 1/2 zu Art. 246a EGBGB | Widerrufsseite, AGB | [B] [Noerr](https://www.noerr.com/de/insights/umsetzungsgesetz-zum-widerrufsbutton-veroeffentlicht); Wortlaut Gestaltungshinweis 3 nicht gelesen [?] |
| Elektronische Widerrufsfunktion („Vertrag widerrufen", dann „Widerruf bestätigen", Eingangsbestätigung mit Datum/Uhrzeit), seit 19.06.2026 | § 356a BGB | Footer/Seite, E-Mail | [B] Noerr; Details Abschnitt 4.2 |
| Neue Informationen zu gesetzlicher Gewährleistung und Haltbarkeitsgarantien | Änderungsgesetz 2026 | AGB/Produktseite | [B] [CMS](https://cms.law/de/deu/legal-updates/neuerungen-im-verbraucherrecht-fuer-warenhaendler-finanzierer-und-versicherer); Startdatum widersprüchlich, siehe 9.1 |
| Transportgefahr beim Versand trägt der Händler | § 475 Abs. 2 BGB | AGB | [B] [§ 475](https://www.gesetze-im-internet.de/bgb/__475.html) |
| Keine Entgelte für SEPA und Karten (Verbraucher) | § 270a BGB | Checkout | [B] [§ 270a](https://www.gesetze-im-internet.de/bgb/__270a.html) |
| Teilnahme an Verbraucherschlichtung: Angabe auf Website/bei AGB; Ausnahme für höchstens 10 Beschäftigte | § 36 VSBG | Impressum/AGB | [B] [§ 36 VSBG](https://www.gesetze-im-internet.de/vsbg/__36.html), Reichweite der Ausnahme unklar (9.2) |
| Bewertungen: angeben, ob und wie Echtheit geprüft wird; keine gefälschten Bewertungen | § 5b Abs. 3 UWG, Anhang Nr. 23b/23c | Produktseite | [B] [§ 5b UWG](https://www.gesetze-im-internet.de/uwg_2004/__5b.html), [Anhang](https://www.gesetze-im-internet.de/uwg_2004/anhang.html) |
| Neue Produkthaftung (ProdHaftG) ab 09.12.2026 für ab dann in Verkehr gebrachte Produkte; Haftung nicht ausschließbar | EU-Richtlinie 2024/2853 | AGB (keine Haftungsausschlussklausel), Lieferantenakte | [B] [IHK Köln](https://www.ihk.de/koeln/hauptnavigation/recht-steuern/neues-produkthaftungsrecht-ab-dezember-2026-7219976) |

### 2.5 Preisangaben

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Gesamtpreis inkl. USt; „zzgl. Versand" dem Preis klar zuordnen; Pauschalen wie „zzgl. Logistikpauschale" genügen nicht | §§ 2, 3, 6 PAngV | Produktseite, Karten | [B] [IT-Recht Kanzlei, Stand 14.01.2026](https://www.it-recht-kanzlei.de/grundpreise-preisangabenverordnung.html) |
| Grundpreis je 1 kg oder 1 l (keine 100-g-Angaben); bei Geschenkkörben Ausnahme nur bei verschiedenartigen, nicht vermengten Produkten (Rechtsprechung uneinheitlich) | § 4, § 5 PAngV | Produktkarten | [B] gleiche Quelle |
| Pfand separat ausweisen, nicht im Gesamt-/Grundpreis | § 7 PAngV | Preiszeile | [B] gleiche Quelle |
| Preisermäßigung: niedrigster Preis der letzten 30 Tage; Ausnahme bei Ermäßigung wegen drohenden Verderbs, wenn kenntlich gemacht | § 11 PAngV | Streichpreise | [B] [§ 11 PAngV](https://www.gesetze-im-internet.de/pangv_2022/__11.html); BGH Okt. 2025: gut lesbar, Fußnote reicht nicht (laut Sekundärquelle) [B] [Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/streichpreise) |
| Kühlzuschlag vor Bestellabschluss sichtbar | PAngV | Warenkorb | [F] |

### 2.6 Verpackung

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| LUCID-Registrierung und Systembeteiligung (Lizenzvertrag) vor dem ersten Versand; Versandverpackungen ausnahmslos beteiligungspflichtig | VerpackDG, PPWR | Prozess | [B] [ZSVR, Stand 12.08.2026](https://www.verpackungsregister.org/ppwr/versand-und-onlinehandel); Status des Gesetzes widersprüchlich in den Notizen (9.4) |
| Eigene Marke/Logo auf Verpackung macht den Shop zum Hersteller dieser Verpackung | PPWR | | [B] ZSVR |
| Einwegpfand für Getränkeverpackungen (Wein/Spirituosen) | VerpackG/VerpackDG | | [?] Abruf scheiterte |

### 2.7 Barrierefreiheit

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| BFSG gilt seit 28.06.2025 für B2C-Onlineshops; **Ausnahme Kleinstunternehmen**: weniger als 10 Beschäftigte und höchstens 2 Mio. € Umsatz oder Bilanzsumme, Zahlen des Vorjahres, Prüfung für das ganze Unternehmen | § 2 Nr. 17 BFSG | Dokumentation | [B] [Händlerbund](https://ohn.haendlerbund.de/recht/rechtsfragen/kleinstunternehmen-bfsg-ausnahme), [eRecht24](https://www.e-recht24.de/ecommerce/13337-barrierefreiheit-online-shop.html) |
| Falls anwendbar: Barrierefreiheitserklärung (Anlage 3 BFSG), Marktüberwachung; Bußgeld bis 100.000 € | BFSG | Footer | [B] eRecht24 |
| Impressum muss barrierefrei erreichbar sein (außer Kleinstunternehmen) | BFSG | | [B] [IHK Düsseldorf](https://www.ihk.de/duesseldorf/recht-und-steuern/recht/internetrecht/impressum-5109750) |

### 2.8 Künstliche Intelligenz

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Chatbot: Nutzer informieren, dass sie mit einer KI sprechen (außer offensichtlich); gilt seit 02.08.2026 | Art. 50 Abs. 1 KI-VO | Chat-Widget | [B] [Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/kennzeichnungspflicht-ki-inhalte), [Heuking](https://www.heuking.de/de/news-events/newsletter-fachbeitraege/artikel/ki-omnibus-2026-trilog-einigung-zur-aenderung-des-ai-act-bringt-laengere-fristen-und-weniger-buerokratie.html) |
| KI-Bilder: Kennzeichnung, wenn KI das Produkt selbst oder realistische Personen erzeugt; ältere Bilder nicht nachträglich; Irreführungsverbot gilt immer | Art. 50, UWG | Produktbilder | [B] [IT-Recht Kanzlei, Stand 26.10.2026](https://www.it-recht-kanzlei.de/ki-bilder-online-shop-kennzeichnungspflicht.html) |
| KI-Kompetenz des Personals (Art. 4): nur noch fördern | KI-Omnibus 2026/1744 | Betrieb | [B] [IHK Frankfurt](https://www.frankfurt-main.ihk.de/recht/uebersicht-alle-rechtsthemen/digitalisierung2/neue-ki-omnibus-verordnung-eu-2026-1744-7137020) |

### 2.9 Wettbewerbsrecht, Marken, Bilder

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Keine irreführenden Angaben („traditionell", „handgemacht", „Bio", Herkunft) | UWG | Badges, Texte | [F] keine Quelle speziell zu diesen Begriffen |
| Pexels: keine Marken-/Personenempfehlung andeuten; nicht als Teil einer Marke nutzen | Pexels-Lizenz | Bilder | [B] [Pexels](https://www.pexels.com/license/) |
| Markenrecherche „Alma Ibérica" und Domain (DPMA/EUIPO) vor Livegang; DPMA-Anmeldung 290 € online für bis zu 3 Klassen, ab 4. Klasse 100 € je Klasse | MarkenG | | [B] [DPMA](https://www.dpma.de/service/gebuehren/marken/index.html) für Gebühren; Kollisionslage [?] nicht recherchiert |
| GPSR für Non-Food (Geschirr, Keramik, Kork, Zubehör): Herstellerangaben, Produktbild, Warnhinweise im Angebot, nicht nur im Impressum; Lebensmittel ausgenommen | Art. 19 GPSR | Produktseite | [B] [IHK Bremen](https://www.ihk.de/bremen-bremerhaven/branchen/handel/gpsr-onlinehandel-produktsicherheit-6252364) |

### 2.10 Betrieb und Versicherung

| Pflicht | Rechtsgrundlage | Wo | Status |
|---|---|---|---|
| Versicherungen: Betriebs-/Produkthaftpflicht, Inhalt, Cyber (Rückruf, Transport) | keine gesetzliche Pflicht genannt | Versicherer | [B] nur Versichererseite [Allianz](https://www.allianz.de/business/onlineshop-versicherung/); Rückruf-/Transportversicherung [?] |
| PCI-DSS: Weiterleitung zu Stripe Checkout entspricht der risikoarmen Integration | Stripe/PCI | Kasse | [B] [Stripe](https://docs.stripe.com/security/guide?locale=de-DE); SAQ-Kategorie [F] |
| NIS2: reiner Händler dieser Größe wohl nicht erfasst | BSIG | | [B] IHK Schleswig-Holstein (selbst widersprüchlich) [IHK SH](https://www.ihk.de/schleswig-holstein/produktmarken/branchen/handel/aktuelles/nsi-2-6191112); Folgerung [F] |
| Rechtsform/Haftung (e. K. vs. UG/GmbH) | HGB, GmbHG | Beratung | [?] kein Vergleich belegt |

## 3. Impressum

### 3.1 Pflichtangaben (§ 5 DDG, ersetzt § 5 TMG)

Die Liste stammt aus einer Zusammenfassung des Gesetzes und dem IHK-Merkblatt (Stand Januar 2026). Der Wortlaut und die Nummerierung (Nr. 1 bis 8) sind vor Veröffentlichung am Originaltext zu prüfen ([§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html), [IHK Düsseldorf](https://www.ihk.de/duesseldorf/recht-und-steuern/recht/internetrecht/impressum-5109750)).

1. **Name und ladungsfähige Anschrift.** Einzelunternehmen: ausgeschriebener Vor- und Nachname. Postfach reicht nicht [B].
2. **Juristische Personen (GmbH/UG):** Rechtsform, Vertretungsberechtigte, bei Kapitalangabe Stamm-/Grundkapital und ggf. ausstehende Einlagen [B].
3. **E-Mail plus eine weitere schnelle Kontaktmöglichkeit.** Für Online-Händler ist die Telefonnummer faktisch Pflicht (Art. 246a § 1 EGBGB) [B].
4. **Handelsregister und Registernummer**, falls eingetragen (Amtsgericht und Art, z. B. HRB) [B].
5. **USt-IdNr.** (nicht die Steuernummer), falls vorhanden [B].
6. **Aufsichtsbehörde** nur bei zulassungspflichtiger Tätigkeit [B]. Für reinen Lebensmittel- und Alkoholhandel: nach den Quellen nicht ausdrücklich verlangt [F].
7. **Hinweis auf Abwicklung/Liquidation** bei AG, KGaA, GmbH, falls zutreffend [B].
8. **Streitbeilegung (§ 36 VSBG):** Angabe zur Teilnahmebereitschaft, ggf. Stelle mit Anschrift und Website; **kein OS-Link mehr** (OS-Plattform seit 20.07.2025 eingestellt, Hinweis nicht mehr zulässig) [B] ([IHK Rhein-Neckar](https://www.ihk.de/rhein-neckar/recht/wirtschaftsrecht/internet/pflicht-zur-aenderung-der-hinweispflicht-6520940), [IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/impressum-fehlerquelle-abmahnung-ordnungswidrigkeit.html)).
9. **Verantwortlicher nach § 18 Abs. 2 MStV** nur bei journalistisch-redaktionellen Angeboten (z. B. meinungsbildender Blog) [B]; ein reiner Shop braucht ihn wohl nicht [F].
10. **Form:** Bezeichnung „Impressum" oder „Anbieterkennzeichnung", leicht erkennbar, unmittelbar erreichbar, ständig verfügbar; zwei Klicks genügen laut BGH (Aktenzeichen in den Notizen nicht genannt) [B].
11. **Social-Media- und Marktplatzprofile:** eigenes Impressum im Profil verlinken; der Satz „gilt auch hier" genügt nicht [B] ([eRecht24](https://www.e-recht24.de/impressum/13396-impressum-social-media.html), [IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/impressum-fehlerquelle-abmahnung-ordnungswidrigkeit.html)). Für **WhatsApp** wurde keine Quelle gefunden [?]; die Analogie (Profil mit Impressums-Link) ist eine Folgerung [F].

Typische Fehler laut IT-Recht Kanzlei: nur Firmenname statt Vor- und Nachname, abgekürzte Namen, Steuernummer statt USt-IdNr., fehlende Registerart, TMG statt DDG, OS-Link ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/impressum-fehlerquelle-abmahnung-ordnungswidrigkeit.html)). Nicht im Impressum verlangt: Registrierungsnummer als Lebensmittelunternehmer; sie kann freiwillig genannt werden [F]. Die Herstelleranschrift des Lebensmittels gehört auf Etikett/Produktseite, nicht ins Impressum [F].

### 3.2 Muster (erfundene Beispieldaten, Prüfung durch Fachperson nötig)

> **Impressum / Anbieterkennzeichnung nach § 5 DDG**
>
> *Variante Einzelunternehmen:* [Vorname Nachname, ausgeschrieben], Inhaber/in, handelnd unter [Alma Ibérica], [Straße Hausnummer], [PLZ] Essen, Deutschland
>
> *Variante GmbH/UG:* [Firma GmbH/UG (haftungsbeschränkt)], [Straße Hausnummer], [PLZ] Essen. Vertreten durch die Geschäftsführung: [Vorname Nachname]. Handelsregister: Amtsgericht Essen, [HRB-Nummer] (nur wenn eingetragen). Stammkapital: [Betrag] € (nur falls angegeben; ausstehende Einlagen nennen).
>
> *Kontakt:* Telefon [+49 201 000000] (Mo bis Fr [Zeiten]), E-Mail [shop@beispiel.test], Kontaktformular [Link]
>
> *Umsatzsteuer-ID nach § 27a UStG:* [DE000000000] (nur falls vorhanden)
>
> *Aufsichtsbehörde:* entfällt, sofern keine zulassungspflichtige Tätigkeit [prüfen]
>
> *Verantwortlich für redaktionelle Inhalte (§ 18 Abs. 2 MStV):* [Name, Anschrift] (nur bei redaktionellen Inhalten)
>
> *Verbraucherstreitbeilegung (§ 36 VSBG):* [Wir sind nicht bereit/verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen. ODER: Wir nehmen teil: Name, Anschrift, Website der Stelle]
>
> *Social-Media-Profile:* Impressum im Profil (Bio-Link) verlinken.

## 4. AGB und Kundeninformationen

### 4.1 Pflichtinhalte

Weder die Recherche noch die Quellen liefern einen geprüften Mustertext. Die IHK-Muster-AGB für Online-Shops (Stand 22.06.2026) tauchten als Suchtreffer auf, wurden aber nicht gelesen ([IHK-PDF](https://www.ihk.de/blueprint/servlet/resource/blob/7101552/ed1f32ab048ee8cf10db90a40a64793e/2026-06-22-muster-allgemeine-geschaeftsbedingungen-fuer-online-shops-data.pdf)). Das ist die naheliegende nächste Quelle. Aus den belegten Normen ergibt sich folgender Mindestinhalt:

- **Vertragspartner, Vertragsschluss, Vertragssprache, Speicherung des Vertragstexts** (§ 312i BGB) [B].
- **Zahlungsarten und Lieferbeschränkungen** spätestens bei Beginn des Bestellvorgangs; kein Aufschlag für Karte, SEPA (§ 270a BGB) [B].
- **Preise, Versandkosten, Kühlzuschlag**, Gesamtpreis inkl. USt [B] (PAngV).
- **Lieferung:** Versand durch den Händler, Gefahrübergang erst bei Übergabe an den Kunden; Klauseln „Versand auf Gefahr des Kunden" sind unwirksam [B]/[F]; ohne vereinbarten Termin Lieferung sofort, spätestens 30 Tage [B] ([§ 475](https://www.gesetze-im-internet.de/bgb/__475.html)).
- **Kühlware:** Kühlzuschlag und Lieferfenster offenlegen [F]. Haftung für Verderb, Kühlketten-Anforderungen: [?] nicht belegt.
- **Alkohol:** Altersgrenzen 16/18, Lieferung nur gegen Altersnachweis (Ident-Service), Kosten dürfen weitergegeben werden und sind bei Widerruf zu erstatten (§ 357 Abs. 2 S. 1 BGB laut Quelle) [B] ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/jugendschutz-online-verkauf-alkohol-faq.html)).
- **Selbstbelieferungsvorbehalt** nur wirksam bei konkretem Deckungsgeschäft, fehlendem Verschulden, unverzüglicher Information und Erstattung [B] ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/selbstbelieferungsvorbehalt-ruecktritt.html)). Lagerbestand allein ist kein Deckungsgeschäft [F].
- **Gewährleistung:** Information über die gesetzliche Gewährleistung und ggf. Haltbarkeitsgarantien (neu) [B] (CMS). Fristen (2 Jahre, Beweislastumkehr) [?] nicht belegt, aus allgemeinem Wissen bekannt [AW].
- **Widerruf** (4.2), **Gutscheine** (4.4), **Streitbeilegung** (§ 36 VSBG) [B].
- **Rechtswahl:** Pauschales „Es gilt deutsches Recht" wird laut Teaser einer Sekundärquelle als zu pauschal beanstandet [B, schwach]; bei Lieferung ins EU-Ausland muss zwingendes Verbraucherrecht des Wohnsitzstaats unberührt bleiben (Rom I Art. 6) [AW, nicht abrufbar] ([IT-Recht Kanzlei Übersicht](https://www.it-recht-kanzlei.de/Thema/unwirksame-AGB-klauseln-gerichtsentscheidungen.html)).
- **Haftung:** Produkthaftung nicht ausschließbar [B] (IHK Köln); sonstige Haftungsbeschränkungen (§ 309 Nr. 7 BGB) [?].

### 4.2 Widerrufsbelehrung und Widerrufsfunktion (§ 356a BGB)

**Belegt** ([Noerr](https://www.noerr.com/de/insights/umsetzungsgesetz-zum-widerrufsbutton-veroeffentlicht), [IHK Osnabrück](https://www.ihk.de/osnabrueck/recht-und-fair-play/recht/internetrecht/widerrufsbutton-ab-juni-2026-6975440), [IHK Braunschweig](https://www.ihk.de/braunschweig/beratung-und-service/rechtsthemen/wirtschaftsrecht-von-a-bis-z/internet-und-recht2/widerrufs-button-verpflichtend-seit-juni-2026-7103310)):

- Gesetz verkündet im Bundesgesetzblatt 2026 I Nr. 28 am 05.02.2026, **§ 356a BGB in Kraft seit 19.06.2026**.
- Bei online geschlossenen Fernabsatzverträgen muss eine Funktion bereitstehen, beschriftet „Vertrag widerrufen" oder gleichbedeutend; dauerhaft, hervorgehoben und leicht zugänglich während der Widerrufsfrist.
- Verbraucher gibt Name, Vertragsangaben (z. B. Bestellnummer) und Kommunikationsmittel an. Danach folgt die Bestätigung „Widerruf bestätigen". Der Händler bestätigt den Eingang unverzüglich auf dauerhaftem Datenträger mit Inhalt, Datum und Uhrzeit. Wird vor Fristablauf abgesendet, gilt der Widerruf als rechtzeitig.
- Nach der Gesetzesbegründung (laut Noerr): Die Funktion darf pauschal angezeigt werden; ein Login als Voraussetzung nur, wenn der Vertrag nur mit Konto möglich ist; Teilwiderruf muss möglich sein; im Footer genügt ein Textlink nicht, die Funktion muss besonders hervorgehoben sein.
- Der Widerrufsgrund darf nicht abgefragt werden; „stornieren" als Beschriftung vermeiden.
- Nur Online-Verträge, nur wo überhaupt ein Widerrufsrecht besteht; Barrierefreiheit verlangt.
- Die **Muster-Widerrufsbelehrung** ist angepasst (Gestaltungshinweis 3) und muss auf die Funktion hinweisen; auch die Datenschutzerklärung ist anzupassen.
- Das „ewige" Widerrufsrecht bei fehlerhafter Belehrung entfällt für Verträge ab 19.06.2026; Höchstfrist 12 Monate und 14 Tage (CMS).

**Folgerung für den Shop** [F]: Da Gastbestellungen möglich sind, gehört die Funktion nicht nur ins Kundenkonto. Sinnvoll sind ein hervorgehobener Footer-Button, eine Seite mit Formular (Name, Bestellnummer, E-Mail), ein zweiter Schritt „Widerruf bestätigen" und eine automatische Bestätigungs-E-Mail mit Zeitstempel. Bei Warenkörben mit widerruflicher und nicht widerruflicher Ware muss ein Teilwiderruf möglich sein.

**Nicht belegt** [?]: Wortlaut des neuen Gestaltungshinweises 3, Bußgeldhöhen (keine Beträge in den Quellen), Übergangsregeln. Widersprüche in den Quellen: siehe 9.1.

### 4.3 Ausnahmen vom Widerrufsrecht (§ 312g Abs. 2 BGB) bei Lebensmitteln

Die Ausnahmen sind eng. Laut Zusammenfassung des Gesetzes ([§ 312g](https://www.gesetze-im-internet.de/bgb/__312g.html)) und IT-Recht Kanzlei ([Artikel 2019](https://www.it-recht-kanzlei.de/lebensmittel-ausnahme-widerrufsrecht.html)) [B]:

| Produktgruppe | Einordnung | Status |
|---|---|---|
| Frische, leicht verderbliche Ware (Frischfisch, Frischkäse, Aufschnitt) | Ausnahme Nr. 2 (schnell verderblich/Verfallsdatum schnell überschritten) möglich; Maßstab eher Verbrauchsdatum als MHD | [F] aus Norm und Quelle abgeleitet; kein Urteil belegt |
| Tiefkühlware | unklar; Einordnung unter Nr. 2 nur Einschätzung | [?] |
| Konserven, Kaffee, Öl, trockener Bacalhau, Lagerwein | Widerrufsrecht besteht | [F] |
| Wein/Spirituosen aus dem Lager | Widerrufsrecht besteht; Ausnahme Nr. 5 nur bei Marktpreis-Schwankung und Lieferung erst nach 30 Tagen (Fassware, Subskription) | [B]/[F] |
| Versiegelte Ware (Nr. 3) | nur bei Hygiene-/Gesundheitsgründen und nach Entsiegelung; bei Lebensmitteln selten | [B]/[F] |
| Individuell zusammengestellter/personalisierter Geschenkkorb | evtl. Maßanfertigung (Nr. 1); Standardkorb nicht | [F] |
| Wertgutschein | keine Ausnahme im Katalog; Widerruf grundsätzlich möglich | [F]; Rechtsprechung [?] |

Eine **pauschale Wertersatzklausel** für angebrochene Ware kann unzulässig sein (LG Dortmund, 14.03.2007, 10 O 14/07, alt) [B]. Fehlt ein Widerrufsrecht oder erlischt es vorzeitig, muss der Verbraucher darüber informiert werden (Art. 246a § 1 Abs. 3 EGBGB) [B].

**Rücksendung, Erstattung** (Paraphrase von § 357 BGB) [B]: Erstattung spätestens nach 14 Tagen mit demselben Zahlungsmittel; ohne Mehrkosten einer teureren Liefer­art; Zurückbehaltungsrecht bis zum Rückerhalt oder Nachweis der Rücksendung; Rücksendekosten trägt der Verbraucher nur, wenn vorher informiert ([§ 357](https://www.gesetze-im-internet.de/bgb/__357.html)). Wertersatz (§ 357a), Kühlware-Rückläufer: [?] nicht recherchiert.

### 4.4 Gutscheine

- **Verjährung:** regelmäßig drei Jahre ab Jahresende des Kaufjahres (Kauf 2026: einlösbar bis 31.12.2029) [B] ([Verbraucherzentrale](https://www.verbraucherzentrale.de/wissen/vertraege-reklamation/kundenrechte/gutscheine-als-geschenk-so-lange-sind-sie-gueltig-13861)).
- **Kürzere Befristung** (z. B. ein Jahr) ist unangemessen, Folge: es gilt die Dreijahresfrist (OLG München, 17.01.2008, 29 U 3193/07; 14.04.2011, 29 U 4761/10) [B]. Ein BGH-Urteil wurde nicht gefunden.
- Teileinlösung gesetzlich nicht geregelt, kein Anspruch auf Barauszahlung des Restbetrags [B].
- **Umsatzsteuer:** siehe 2.3. **Zahlungsdienste-/Geldwäscherecht** bei Gutscheinen [?].
- Projektbezug: Betrag 15 bis 500 €, ganze Euro (CLAUDE.md); Grenzen im Shop und in der Datenbankfunktion gleich halten [B, Projekt].

### 4.5 Streitbeilegung

§ 36 VSBG: Information über Bereitschaft/Pflicht zur Teilnahme an Verbraucherschlichtung auf der Website oder bei den AGB; Ausnahme für Unternehmer mit höchstens zehn Beschäftigten am 31.12. des Vorjahres [B]. Der Standardsatz „nicht bereit/verpflichtet" entspricht der Praxis [F]. Unklarheit zur Reichweite der Ausnahme: 9.2.

### 4.6 Klauseln, die als unwirksam gelten oder riskant sind

Belegt ist nur eine Teaser-Liste ohne Aktenzeichen ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/Thema/unwirksame-AGB-klauseln-gerichtsentscheidungen.html)) sowie die oben genannten Normen. Vor der Verwendung Volltexte prüfen.

1. „Lebensmittel sind vom Widerruf ausgeschlossen" (pauschal) [F].
2. Pauschale 100-%-Wertersatz für angebrochene Ware (LG Dortmund) [B].
3. Aufschläge für Kartenzahlung/SEPA (§ 270a) [B].
4. Gutschein-Befristung unter drei Jahren (OLG München) [B].
5. Haftungsausschluss für Transportschäden („Versand auf Kundengefahr"), § 475 Abs. 2; BGH-Entscheidung VIII ZR 353/12 nur als Titel gesehen [B]/[F].
6. Haftungsausschluss für Produkthaftung (neues ProdHaftG) [B].
7. Rücksendekosten ohne vorherige Information (§ 357 Abs. 5) [B].
8. Pauschaler Selbstbelieferungsvorbehalt ohne Deckungsgeschäft [B].
9. Vertragsannahmefrist über zwei Tage (LG Hamburg), pauschale Mahn-/Rücklastschriftgebühren (LG Düsseldorf), pauschale Rechtswahl (OLG Oldenburg), Sonderpreis bei sofortiger Zahlung [B, nur Teaser, ohne Aktenzeichen].
10. „Gilt auch auf Marktplätzen/Social Media"-Impressumsverweis [B].
11. Altersprüfung nur per Klickfeld [B].
12. Nicht belegt: Mindestbestellwert, Preisänderungsvorbehalt, Gerichtsstandsklauseln, Gewährleistungsverkürzung [?].

## 5. Datenschutzerklärung

### 5.1 Pflichtinhalte (Art. 13 DSGVO)

Nach einer Zusammenfassung des Artikels ([gdpr-info.eu, Abbild des EUR-Lex-Textes](https://gdpr-info.eu/art-13-gdpr/)) [B]:

**Abs. 1:** (a) Identität und Kontakt des Verantwortlichen; (b) ggf. Datenschutzbeauftragter; (c) Zwecke und Rechtsgrundlagen; (d) bei „berechtigtem Interesse" Benennung des Interesses; (e) Empfänger; (f) Drittlandübermittlung mit Garantie (Angemessenheitsbeschluss, Klauseln) und Weg zu einer Kopie.

**Abs. 2:** (a) Speicherdauer; (b) Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch, Datenübertragbarkeit; (c) Widerruf der Einwilligung; (d) Beschwerde bei der Aufsichtsbehörde (hier LDI NRW) [F]; (e) ob die Bereitstellung vertraglich nötig ist und Folgen der Verweigerung; (f) automatisierte Entscheidungen/Profiling.

Weitere Punkte: Hinweis auf das Widerspruchsrecht gegen Werbung getrennt und klar (BayLDA Infoblatt 2019, ältere Quelle) [B]. Anpassung wegen Widerrufsfunktion [B]. **Kein DSB** bei weniger als 20 ständig mit automatisierter Verarbeitung beschäftigten Personen, außer bei DSFA-Pflicht ([§ 38 BDSG](https://www.gesetze-im-internet.de/bdsg_2018/__38.html)) [B]; ob Chat/Statistik eine DSFA auslösen: [?]. Nicht recherchiert [?]: Verarbeitungsverzeichnis (Art. 30), technische Maßnahmen (Art. 32), Meldung von Datenpannen binnen 72 Stunden (Art. 33), Betroffenenfristen (Art. 12), Verpflichtung der Mitarbeitenden.

**Wichtig:** Die Erklärung darf nicht „keine personenbezogenen Daten" zusichern. Der Chat-Filter ist laut Projekt nicht perfekt [B, Projekt]. Eine Aussage „keine automatisierte Entscheidungsfindung" ist üblich, aber hier nicht aus einer Quelle belegt [?]. Bei Rechnungskauf mit Bonitätsprüfung ändert sich das (Art. 22), dazu liegt keine Recherche vor [?].

### 5.2 Tabelle je Dienst

Rechtsgrundlagen sind überwiegend **Folgerungen [F]**, weil die Quellen sie selten ausdrücklich nennen.

| Dienst | Zweck | Daten | Rolle | Rechtsgrundlage | Drittland | AVV | Was in die Erklärung muss |
|---|---|---|---|---|---|---|---|
| **Supabase** (Datenbank, Konten, Funktionen) | Shop-Betrieb | Konto, Bestellungen, Kontaktanfragen, Chatverlauf, Statistik | Auftragsverarbeiter [F] | Art. 6 Abs. 1 b/f [F] | Region wählbar (EU); Hauptauftragsverarbeiter Supabase Pte. Ltd. Singapur, Support aus USA; Garantie: SCC, Transfer-Folgenabschätzung [B] ([Supabase](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq)) | Ja, DPA aktivieren [B]/[F] ([DPA](https://supabase.com/legal/dpa)) | gewählte Region, Anbieter, SCC; Restrisiko Konto-/Telemetriedaten außerhalb der Region [B]/[F] |
| **Stripe** (Kartenzahlung, Google Pay) | Zahlungsabwicklung | Name, E-Mail, Zahlungsdaten bei Stripe (Shop sieht keine Kartendaten, Projekt) | Auftragsverarbeiter für Abwicklung; **eigener Verantwortlicher** für Betrug, Geldwäsche-Compliance, Produktanalyse [B] ([Stripe DPA](https://stripe.com/de/legal/dpa)) | Art. 6 Abs. 1 b [F] | USA (Stripe LLC): DPF + SCC-Rückfall [B] ([Stripe FAQ](https://stripe.com/en-fr/legal/dpa/faqs)) | Ja, Teil der Stripe-Vereinbarung [B] | Empfänger, eigene Verantwortlichkeit, DPF/SCC, Link zur Stripe-Datenschutzerklärung |
| **PayPal** | Zahlung | Name, Adresse, E-Mail, Telefon werden an Händler übermittelt | **eigener Verantwortlicher**, Kreditauskunfteien genannt [B] ([PayPal](https://www.paypal.com/de/legalhub/paypal/privacy-full)) | Art. 6 Abs. 1 b [F] | weltweit, „Mustervertragsklauseln und/oder Ausnahmen" [B] | nicht erkennbar nötig [B]/[F] | Empfänger, eigener Verantwortlicher, Verweis auf PayPal |
| **Resend** (E-Mail, Kontaktformular) | Mailversand | Absender, Nachricht, E-Mail | Auftragsverarbeiter; für Konto-/Abrechnungsdaten eigener Verantwortlicher [B] ([Resend](https://resend.com/security/gdpr)) | Art. 6 Abs. 1 b bzw. f [F] | Speicherung in den USA (auch bei EU-Versandregion), DPF + SCC, 30 Tage [B] | Ja, vorab unterschrieben [B] | Anbieter, USA, 30 Tage; zusätzlich eigene Speicherung in `contact_messages` (laut Projekt 90 Tage) |
| **Anthropic Claude API** (Chat Galo, Antwortentwurf) | KI-Antworten | gefilterter Fragetext; bei Antwortentwurf nie Name/E-Mail (Projekt) | Auftragsverarbeiter über Commercial Terms/DPA; Anthropic Ireland [B] ([Commercial Terms](https://www.anthropic.com/legal/commercial-terms), [DPA](https://www.anthropic.com/legal/data-processing-addendum)) | Chat: Einwilligung/Information, **offen**, ob der Haken eine Einwilligung nach Art. 6 Abs. 1 a ist [?]; Entwurf: Art. 6 Abs. 1 f [F] | USA; SCC Module 2/3; DPF-Zertifizierung von Anthropic nicht belegt [B]/[?] | Ja [B] | KI-Hinweis, USA, kein Training mit Kundendaten (laut Terms) [B]; Speicherdauer: **unklar** (siehe 9.5) |
| **Hosting (Prototyp: GitHub Pages)** | Auslieferung der Seite | IP-Adresse, Geräte-/Sitzungsdaten als Nutzungsdaten | nicht geklärt | Art. 6 Abs. 1 f [F] | USA; GitHub DPF + SCC [B] ([GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)) | für Prototyp nicht geprüft | **Nur Demo:** GitHub Pages ist laut GitHub nicht zum Betrieb eines Online-Geschäfts gedacht ([GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)) [B]. Echtbetrieb: Hosting mit AVV, bevorzugt EU [F] |
| **Versand (DHL, Kühlspedition)** | Zustellung | Name, Adresse, E-Mail/Telefon für Benachrichtigung | meist eigener Verantwortlicher [F] | Art. 6 Abs. 1 b [F] | offen | offen | Empfängerangabe; Ident-Check bei Alkohol verarbeitet Ausweisdaten beim Zusteller [F]; alles [?] nicht recherchiert |
| **Newsletter** (Anbieter noch offen) | Werbung | E-Mail | offen | Einwilligung, Double-Opt-In; Bestandskunden nur unter 4 Bedingungen [B] ([§ 7 UWG](https://www.gesetze-im-internet.de/uwg_2004/__7.html)) | offen | offen | Zweck, Widerruf, Protokoll, Anbieter, Abmeldelink in jeder Mail |
| **WhatsApp** | Kontakt | Telefonnummer, Nachricht | Business-Plattform: Auftragsverarbeiter mit Unterauftragnehmern inkl. Meta und USA [B] ([WhatsApp](https://www.whatsapp.com/legal/business-data-processing-terms?lang=de_DE)); Business-App: [?] | [F] Art. 6 Abs. 1 b/f | USA, SCC-Status offen | Plattform ja; App [?] | Empfänger, Drittland, Hinweis „nur Kontaktaufnahme"; Aufsichtsposition zum Kontaktabgleich [?] |
| **Eigene Statistik** (`events`, A/B-Test) | Reichweite | Ereignisse, Sitzungs-ID, Variante, nur nach „Annehmen" | Verantwortlicher | Einwilligung (§ 25 TDDDG und Art. 6 Abs. 1 a) [F] | Supabase (s. o.) | Supabase-AVV | Banner, Widerruf, Löschung nach 30 Tagen (Projekt) |
| **Rechnungskauf/Klarna/Bonität** | Zahlart | Bonitätsdaten | offen | offen | offen | offen | [?] **nicht recherchiert**; vor Einführung zwingend klären |

Zur **Drittlandübermittlung USA:** Das EU-US Data Privacy Framework bleibt nach dem EuG-Urteil vom 03.09.2025 in Kraft, ein Rechtsmittel (Latombe) ist beim EuGH anhängig; eine Entscheidung wurde bis Dezember 2026 nicht gefunden. Empfehlung der Quelle: SCC als Rückfall vorhalten ([WilmerHale](https://www.wilmerhale.com/en/insights/blogs/wilmerhale-privacy-and-cybersecurity-law-blog/20251201-european-court-of-justice-to-review-challenge-to-eu-us-data-privacy-framework)) [B]. Die Erklärung sollte je Dienst den tatsächlichen Mechanismus nennen, nicht pauschal „Angemessenheitsbeschluss" [F].

### 5.3 Cookies, localStorage und Einwilligung

- § 25 TDDDG erfasst nach der DSK-Orientierungshilfe (Version 1.2, November 2024) auch localStorage/sessionStorage, unabhängig vom Personenbezug [B] ([DSK](https://datenschutzkonferenz-online.de/media/oh/OH_Digitale_Dienste.pdf)). Ausgenommen sind nur „unbedingt erforderliche" Speicherungen für einen ausdrücklich gewünschten Dienst.
- Einwilligung vor dem Setzen; Schweigen, Vorankreuzen, Scrollen genügen nicht; „Ablehnen" muss so einfach sein wie „Alles akzeptieren"; Widerruf so einfach wie Erteilung; Zwecke konkret nennen; Nachweis durch Speichern der Entscheidung genügt, Banner-Version dokumentieren [B].
- Warenkorb-Speicher erst bei tatsächlicher Nutzung erforderlich [B]. Das Projekt legt `ai_cart` erst bei Aktion an [F].
- **Wunschliste und „Zuletzt angesehen"** (`ai_wish`, `ai_recent`) als Komfortfunktionen: nur vertretbar erforderlich, wenn aktiv ausgelöst; sonst Einwilligung. Zu klären [F]/[?].
- Das Statistik-Tracking mit Sitzungs-ID und A/B-Zuteilung ist einwilligungsbedürftig und im Projekt entsprechend umgesetzt (gleich große Schaltflächen, nichts vorausgewählt, Versionszähler) [F].
- Rechtsprechung: BGH I ZR 5/26 verhandelt (Bericht 08.10.2026), Entscheidung offen; Vorinstanz sprach 100 € Schadensersatz zu [B] ([beck-aktuell](https://www.beck-aktuell.de/heute-im-recht/rechtsprechung/bgh-verhandelt-cookie-speicherung-schaden-2026-10-08)). BGH VI ZR 10/24: schon kurzer Kontrollverlust kann ein Schaden sein, 100 € im Fall unbedenklich [B] ([DLA Piper](https://www.dlapiper.com/de-de/insights/publications/2024/11/bgh-immaterieller-schadensersatz-auch-fur-verlust-der-kontrolle-uber-daten)).
- Selbst gehostete Schriften und Bootstrap vermeiden das Google-Fonts-Risiko [F].

### 5.4 Chatbot Galo

- **KI-Hinweis** vor oder bei der ersten Interaktion, z. B. „Du kommunizierst mit einem KI-gestützten Assistenten". Der Hahn als Maskottchen ersetzt den Hinweis nicht sicher [B]/[F].
- Der bestehende Hinweis (Text geht an Anthropic, USA; Haken „30 Tage speichern", nicht vorausgewählt) entspricht dem Grundsatz der Datenminimierung [F]. Er sollte „KI" ausdrücklich nennen [F].
- Speicherdauer bei Anthropic und DPF-Status vor Veröffentlichung gegen die Anthropic-Seiten prüfen (9.5).
- Datenschutzabschnitt `#chatbot` und Hinweistext synchron halten (Projektregel).

## 6. Rechte

### 6.1 Rechte der Kundinnen und Kunden

| Recht | Inhalt | Status |
|---|---|---|
| **Widerruf** | 14 Tage bei Fernabsatz (Frist aus Quellen nicht wörtlich belegt [AW]); ohne korrekte Belehrung/Funktion bis 12 Monate + 14 Tage | [B] Noerr, CMS, IHK; Widerspruch 9.1 |
| **Erstattung** | binnen 14 Tagen, gleiches Zahlungsmittel, Standardversandkosten | [B] [§ 357](https://www.gesetze-im-internet.de/bgb/__357.html) |
| **Gewährleistung** | Nacherfüllungswahlrecht, Rücksendekosten trägt Händler bei Rücktritt/Schadensersatz, Verlängerung der Verjährung um 12 Monate bei Nachbesserung | [B] [§ 475](https://www.gesetze-im-internet.de/bgb/__475.html); Fristen und Beweislastumkehr [?] |
| **Transportrisiko beim Händler** | | [B] § 475 Abs. 2 |
| **Produkthaftung** | ab 09.12.2026 erweitert; Verjährung 3 Jahre, Erlöschen nach 10 Jahren, Latenzschäden 25 Jahre; Selbstbehalt entfällt | [B] IHK Köln |
| **Gutschein einlösbar** mindestens drei Jahre | | [B] Verbraucherzentrale |
| **Kein Zahlungsaufschlag** | | [B] § 270a |
| **Schadensersatz bei Datenschutzverstoß** | Art. 82 DSGVO, 100 € Richtwert bei Kontrollverlust | [B] DLA Piper |
| **Datenschutzrechte** (Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch, Übertragbarkeit, Widerruf, Beschwerde) | | [B] Art. 13 |
| **Information über Bewertungsprüfung** | | [B] § 5b UWG |
| **Alterskontrolle** schützt Jugendliche; Verbraucher trägt Ident-Kosten (weitergebbar) | | [B] |
| **Barrierefreier Zugang**, soweit BFSG anwendbar | | [B] |
| **Information über KI-Interaktion** | | [B] |

### 6.2 Rechte und Spielräume des Händlers

| Recht | Inhalt | Status |
|---|---|---|
| **Ausnahmen vom Widerruf** | schnell verderbliche Ware, individuell Angefertigtes, entsiegelte Hygieneware, bestimmte Alkoholika (Nr. 1 bis 5) | [B]/[F] 4.3 |
| **Zurückhalten der Erstattung** | bis Rückerhalt der Ware oder Nachweis der Rücksendung | [B] § 357 (Paraphrase) |
| **Rücksendekosten auf Verbraucher** | wenn vorher informiert | [B] |
| **Ident-Kosten weitergeben** | zulässig, aber bei Widerruf erstatten | [B] IT-Recht Kanzlei |
| **Selbstbelieferungsvorbehalt** | unter den vier Voraussetzungen | [B] |
| **Kleinstunternehmen-Ausnahme BFSG** | unter 10 Beschäftigten und höchstens 2 Mio. € Umsatz oder Bilanzsumme; kein Pflichthinweis auf die Ausnahme | [B] Händlerbund; Berechnung dokumentieren [F] |
| **VSBG-Befreiung** (höchstens 10 Beschäftigte) | Reichweite unklar | [B]/[?] |
| **Nein sagen** zu unberechtigter Abmahnung: Kostenersatz für Abmahnungen von Mitbewerbern wegen Informationspflichten im E-Commerce und Datenschutz bei unter 250 Beschäftigten ausgeschlossen; bei unberechtigter Abmahnung Ersatz der Verteidigungskosten | [B] [§ 13 UWG](https://www.gesetze-im-internet.de/uwg_2004/__13.html) |
| **Mitbewerber-Abmahnung wegen DSGVO möglich** (Risiko, kein Recht) | EuGH C-21/23 | [B] [Curia](https://curia.europa.eu/jcms/upload/docs/application/pdf/2024-10/cp240159en.pdf) |
| **Einzelfallerlaubnis Alkohol** für gelegentlichen Bezug | § 24a Abs. 4 | [B]/[F] |
| **Kostenlose Beratung** durch die Bundesfachstelle Barrierefreiheit | | [B] IHK Gera |
| **Streichpreis-Ausnahme** bei drohendem Verderb | wenn kenntlich gemacht | [B] § 11 PAngV |

## 7. Risiken-Matrix

Quellenstatus: Zahlen nur, wenn in den Notizen belegt. „Wahrscheinlichkeit" ist Einschätzung der Recherche [F]. Priorität: **A** vor Livegang zwingend, **B** zeitnah, **C** beobachten.

| Risiko | Folge (mit Quelle) | Gegenmaßnahme | Prio |
|---|---|---|---|
| Fehlende LMIV-Pflichtangaben (Zutaten, Allergene, Nährwerte, Sulfite) | Abmahnung nach UWG (Art. 14 LMIV als Marktverhaltensregel) ([IT-Recht Kanzlei](https://www.it-recht-kanzlei.de/leitfaden-verkauf-lebensmittel-online.html)); Kostenerstattung durch Mitbewerber bei Verstößen gegen Informationspflichten teils ausgeschlossen (§ 13 UWG) [B] | Feldset je Produkt, Pflichtfelder im Backend | A |
| Alkohol ohne Alters-/Identitätsprüfung bei Zustellung | Bußgeld bis 50.000 € (laut IT-Recht Kanzlei; § 28 JuSchG Höhe in anderer Notiz „nicht belegt", 9.6), Abmahnung [B] | Ident-Check-Service, Altershinweise, getrennter Versand | A |
| Verbrauchsteuer fehlt (Alkohol, Kaffee) | Nachforderung, Ordnungswidrigkeit; Höhe nicht recherchiert [?]; Steuersätze Alkohol/Kaffee [B] | Hauptzollamt vorab, Erlaubnis, Sicherheit | A |
| Umsatzsteuer falsch (7 %/19 %, Körbe, Gutscheine) | Nachzahlung plus Zinsen, ggf. Steuerstrafrecht (Notiz, Eigeneinschätzung) [F] | Steuerberater, Artikelstammdaten | A |
| Widerrufsbutton fehlt/falsche Belehrung | Verlängerte Widerrufsfrist (12 Monate + 14 Tage, Quellenstreit 9.1); zivil-, wettbewerbs-, bußgeldrechtliche Folgen, **keine Beträge in den Quellen** [B]/[?] | § 356a umsetzen, Belehrung anpassen | A |
| Pauschale AGB-Klauseln | Unwirksamkeit, Abmahnung [F] | Mustertexte prüfen lassen | A |
| Registrierung als Lebensmittelunternehmer fehlt | Ordnungswidrigkeit/Strafe nach LFGB, Beträge unsicher [B, unsicher]; Behördenmaßnahme [F] | Anmeldung Amt Essen | A |
| LUCID/Systembeteiligung fehlt | Bußgeld bis 200.000 € ([Gleiss Lutz](https://www.gleisslutz.com/de/know-how/das-verpackungsrecht-durchfuehrungsgesetz-verpackdg-zur-durchfuehrung-der-eu-verpackungsverordnung-im-ueberblick)) [B]; laut Abmahnstudie 40 % der befragten Händler sehen hier das größte Risiko (Stichprobe 164, [Händlerbund](https://www.haendlerbund.de/de/news/aktuelles/abmahnstudie-2025)) [B] | Registrieren, Vertrag, Mengen melden | A |
| Datenschutzerklärung unvollständig, Tracking ohne Einwilligung | Schadensersatz (Richtwert 100 €), Mitbewerber-Abmahnung (EuGH C-21/23) [B]; Bußgeldrahmen Art. 83 [?] nicht belegt | Erklärung nach 5.2; Banner beibehalten | A |
| Chat ohne KI-Hinweis | Bußgeld bis 15 Mio. € oder 3 % (Sekundärquelle [Händlerbund](https://www.haendlerbund.de/de/ratgeber/recht/kennzeichnungspflicht-ki-inhalte), [Börse Express](https://www.boerse-express.com/news/articles/ki-transparenz-chatbots-und-deepfakes-muessen-sich-ab-sofort-kennzeichnen-934931)), theoretischer Rahmen [F] | Hinweis ergänzen | A |
| Erfundene Bewertungen live | Irreführung, per-se-unzulässig (Anhang Nr. 23b/23c) [B]; Abmahnung [F] | Demo-Daten entfernen, Prüfhinweis | A |
| Streichpreise/Grundpreis/Versandkosten fehlerhaft | Abmahnung; alte Kostenangabe 240 € (2018, veraltet) [B]; 18 % der Händler 2024 abgemahnt [B] | Referenzpreise dokumentieren | B |
| Impressum fehlerhaft/OS-Link | Bußgeld bis 50.000 € (§ 33 DDG), Abmahnung [B] ([§ 33 DDG](https://www.gesetze-im-internet.de/ddg/__33.html)) | Muster 3.2, OS-Link entfernen | A |
| BFSG: Ausnahme falsch angenommen | Aufforderung, dann Bußgeld bis 100.000 € [B] | Zahlen dokumentieren, WCAG freiwillig | B |
| Pexels-Fotos mit Fremdmarken | Lizenz-/Markenabmahnung [B]/[F] | ersetzen oder unkenntlich machen | B |
| KI-Produktbilder täuschen über Ware | Irreführung; Kennzeichnung [B] | echte Fotos, Kennzeichnung | B |
| GPSR-Angaben bei Non-Food fehlen | Abmahnung, Behördenmaßnahme [B]/[F] | Hersteller im Angebot | B |
| Neues ProdHaftG (ab 09.12.2026) | erweiterte Haftung, bei Eigenmarken/Drittlandimport besonders [B]/[F] | Lieferkettendoku, Versicherung | B |
| Gewerbe/IHK/BG nicht angepasst | Bußgeld, im Extremfall Steuerstrafverfahren [B] (Händlerbund) | Änderungsanzeige | B |
| Markenkollision „Alma Ibérica" | Unterlassung, Schadensersatz [?] | DPMA/EUIPO-Recherche | B |
| Hosting nur Prototyp | GitHub Pages nicht für Geschäftsbetrieb zulässig [B] | Hosting mit AVV | A |
| Ungedeckte Produkt-/Rückruf-/Transportschäden | nicht belegt [?] | Versicherungsberatung | B |
| NIS2 | bis 2 % Weltumsatz, aber Anwendbarkeit unwahrscheinlich [B]/[F] | BSI-Betroffenheitsprüfung | C |
| Zahlungsentgelte (§ 270a) | Klausel unwirksam [B] | kein Aufschlag | B |

## 8. Abgleich mit der Demo-Seite

Grundlage sind die Projektbeschreibung (CLAUDE.md) und ein Abruf der Startseite https://sukedesign.github.io/alma-iberica-shop/index.html am 11.12.2026 (zusammengefasst von einem Hilfsmodell, nicht Zeile für Zeile geprüft). Der Abruf zeigt: Zahlarten PayPal, Kreditkarte, Vorkasse und Rechnung; ein Chat-Widget „Deine Frage an Galo“; einen Cookie-Banner mit „Ablehnen“ und „Annehmen“ sowie „Datenschutz-Einstellungen“; ein Newsletter-Formular; Kontakt per Telefon, E-Mail und WhatsApp; im Fuß Impressum, Datenschutz, AGB, Widerrufsbelehrung, Bildnachweis, Versand, Kontakt, FAQ und Reklamation; kühlpflichtige Ware (tiefgekühlte Pastéis de Nata, Jamón Ibérico) und Wein/Spirituosen; in den abgerufenen Auszügen keine Allergen- oder Zutatenangaben. Die Punkte „Rechnung/Vorkasse“, Newsletter und WhatsApp sind damit bestätigt, wo die Tabelle sie als „laut Ihrer Angabe“ führt. Der Zahlungsdienst hinter Karte und Rechnung ist auf der Seite nicht benannt.

| Befund | Bewertung |
|---|---|
| **Zahlarten:** Sie nennen „Rechnung/Vorkasse" auf der Seite. CLAUDE.md nennt Stripe Checkout mit Karten, Google Pay, PayPal. Eine Notiz erwähnt, „der Shop plant Rechnungskauf". | Widerspruch zwischen Seite und Projektunterlagen [?]. Zahlarten spätestens bei Beginn der Bestellung korrekt nennen (§ 312j Abs. 1) [B]. Rechnungskauf bräuchte Bonitätsprüfung (Art. 22 DSGVO, Auskunfteien), nicht recherchiert [?]. Vorkasse per Überweisung ohne Aufschlag [B]. |
| **Allergene/Zutaten/Nährwerte** nur teils Platzhalter (CLAUDE.md: Herkunft/Zutaten/Nährwerte fest im HTML, Zutaten bei neuen Produkten `[Platzhalter]`, Nährwerte ausgeblendet) | Abmahnrelevant, LMIV Art. 14 [B]; Notiz nennt das ausdrücklich [B]. |
| **Newsletter-Formular** (laut Ihrer Angabe) | Double-Opt-In, Protokoll, nicht vorausgewählt, Abmeldelink, Anbieter in die Datenschutzerklärung [B]/[F]. Kopplung mit Gutschein [?] nicht geprüft. |
| **WhatsApp-Kontakt** (laut Ihrer Angabe) | Datenschutztext nötig (Empfänger, Drittland) [F]; Impressum im Profil [F]; Aufsichtsposition [?]. |
| **Chat „Galo"** | Braucht ausdrücklich KI-Hinweis (Art. 50), Datenschutztext zu Anthropic/USA [B]/[F]. Der Hinweis mit Haken ist ein guter Ansatz [F]. |
| **Demo-Bewertungen** (`rating`/`count` in `build.py`) | Dürfen live nicht als Kundenbewertungen erscheinen [F] (Anhang UWG Nr. 23b/23c [B]). |
| **OS-Link** | Entfernen, falls vorhanden [B]. Notiz bittet, `build.py`/Rechtstexte zu prüfen. |
| **GitHub Pages** | Nur Prototyp; nicht für Geschäftsbetrieb gedacht, „nur Lernzwecke"-Hinweis, keine echten Daten [B]. Der Prototyp sammelt Statistik/Kontakt/Chat/Konto über Supabase, das passt nur eingeschränkt zur Lern-Ausnahme [F]. |
| **Pexels-Slider-Bilder** mit lesbaren Fremdmarken (Burmester-Port, Espinheira-Ginja) | Ein Bild wurde bereits entfernt (CLAUDE.md); Rest ersetzen oder zuschneiden [B]/[F]. |
| **Platzhalterbilder** (Rioja, Portwein, Jamón, Manchego, Sardinen, Kaffee, Ginja) | Produktbilder müssen dem Artikel entsprechen (Irreführung) [F]. |
| **Gutschein (15 bis 500 €)** | Mehrzweck-Gutschein: USt bei Einlösung, nicht „inkl. MwSt." [F]; Gültigkeit mindestens 3 Jahre [B]; Widerruf grundsätzlich möglich [F]. |
| **Versand/Kühlzuschlag** (`BRAND`) | Vor Bestellabschluss sichtbar, im Gesamtpreis- und Versandkostenhinweis [F]. |
| **A/B-Test „Versand beim Preis"** | „Zzgl. Versand" bleibt in beiden Varianten stehen (Projekt) [B, Projekt]; gut. |
| **Barrierefreiheitserklärung** (`accessibility.html`) | Text muss zur Rechtslage passen (Ausnahme erwähnen oder freiwillige Erfüllung kennzeichnen) [F]. |
| **Rechtstexte** | `[PLATZHALTER]`, noch keine echten Angaben [B, Projekt]. |
| **Alkohol-Altersprüfung** | In CLAUDE.md nicht erwähnt [?]. Kaffee-/Alkoholsteuer nirgends erwähnt (Notiz) [B]. |
| **Wertungen wie „traditionell", „Bio"** (Badges) | Irreführungsrisiko, Bio braucht Zertifizierung [F]. |

## 9. Offene Fragen und Widersprüche

### 9.1 Widersprüche zwischen Notizen und Quellen

1. **Widerrufsfrist 12 Monate + 14 Tage:** Eine IHK-Seite verknüpft sie mit dem **fehlenden Widerrufsbutton**; CMS (Stand Dezember 2025) mit **fehlender/fehlerhafter Belehrung** und dem Wegfall des „ewigen" Widerrufsrechts. Die IHK-Seite beschreibt das Gesetz teils noch als „Entwurf", obwohl die Überschrift „verpflichtend seit Juni 2026" lautet; sie nennt außerdem weitere Informationspflichten **ab 27.09.2026**, die Noerr nicht erwähnt und die nicht verifiziert sind. Entscheidend ist § 356 BGB n. F., nicht abgerufen [?].
2. **Wo steht die Gesetzesänderung?** Noerr nennt Verkündung und Inkrafttreten bestätigt; Übergangsregeln nennt keine Quelle [?].

### 9.2 § 36 VSBG: Ausnahme

Die Zusammenfassung des Gesetzes sagt, die Ausnahme (höchstens 10 Beschäftigte) betreffe die Angabe der Teilnahmebereitschaft nach Abs. 1 Nr. 1 ([§ 36 VSBG](https://www.gesetze-im-internet.de/vsbg/__36.html)). Die IHK Düsseldorf formuliert, Kleinstunternehmen bis 10 Beschäftigte seien „ausgenommen" (nach Impressum-Notiz). Eine Notiz weist selbst auf unscharfe Formulierung hin. Wer freiwillig teilnimmt, muss informieren (Nr. 2) [F]. Gegen den Gesetzestext prüfen [?].

### 9.3 Aufbewahrungsfristen: 8 oder 10 Jahre

§ 147 AO (Zusammenfassung): Buchungsbelege 8 Jahre, Bücher 10, sonstige 6 ([§ 147 AO](https://www.gesetze-im-internet.de/ao_1977/__147.html)). Die IHK-Freiburg-Tabelle nennt teils noch 10 Jahre (z. B. Ausgangsrechnungen). **Widerspruch ungeklärt;** Steuerberatung entscheiden lassen [B]/[?]. § 22f UStG (10 Jahre) betrifft nur Marktplatzbetreiber, nicht den eigenen Shop (nach Wortlaut anscheinend) [B].

### 9.4 Verpackungsrecht: Stand VerpackDG

Eine Notiz (Lebensmittel/Alkohol) sagt: bis zu den Übergangsfristen gelte das VerpackG; das Kabinett habe im Februar 2026 das VerpackDG beschlossen, Stand nicht verifiziert. Die Betriebs-Notiz sagt: VerpackDG verkündet 17.07.2026, gilt ab 12.08.2026 und löst das VerpackG ab (Gleiss Lutz, ZSVR). **Die jüngere, detailliertere Quelle wird in diesem Bericht zugrunde gelegt;** den Status gegen das Bundesgesetzblatt prüfen [?]. Die Notiz zur PPWR nennt ihr Geltungsdatum 12.08.2026 einheitlich [B].

### 9.5 Anthropic: Speicherdauer und Zertifizierung

Die API-Dokumentation sagt, Prompts/Antworten würden standardmäßig nicht aufbewahrt (Ausnahme „Covered Models" 30 Tage; Sicherheitsmarkierungen bis 2 Jahre). Ältere Angaben nannten 30 Tage. Ob das im Projekt genutzte Modell ein „Covered Model" ist, geht aus den Seiten nicht hervor. DPF-Zertifizierung von Anthropic ist nicht belegt. Quelle prüfen: privacy.claude.com [?].

### 9.6 Weitere Widersprüche

- **Bußgeld Jugendschutz:** Die IT-Recht Kanzlei nennt bis 50.000 € (§ 28 JuSchG); die AGB-Notiz sagt, die Höhe sei „nicht belegt". Primärquelle fehlt [B]/[?].
- **Bußgeldbehörde Impressum:** IT-Recht Kanzlei nennt Landesmedienanstalten; die Zusammenfassung von § 33 DDG nennt für diesen Fall keine Behörde. Zuständigkeit in NRW unklar [?].
- **Verbrauchsteuer-Verfahren:** Die erste Alkohol-Notiz erwägt § 25 AlkStG (Versandhandel, Steuervertreter) bzw. „registrierter Empfänger"; die zweite Runde korrigiert: für einen deutschen Händler, der in PT/ES versteuerte Ware bezieht, gelten § 24/§ 24a AlkStG (zertifizierter Empfänger) und für Kaffee § 17 KaffeeStG; § 25/§ 18 betreffen den Versender im Ausland [B]/[F]. Zusätzlich: Wird die Ware unter Steueraussetzung geliefert, wäre der Händler registrierter Empfänger (§ 6 AlkStG), nicht geprüft [?]. Der Bericht folgt der zweiten Runde.
- **KI-Verordnung, Datum:** Art. 50 Abs. 1 gilt seit 02.08.2026; für Art. 50 Abs. 2 (Kennzeichnung synthetischer Inhalte) nennt die IHK Frankfurt 02.12.2026 für bereits vor dem 02.08.2026 in Verkehr gebrachte Systeme; Händlerbund: Übergangsfrist gilt nur für Anbieter, nicht für Händler. Eine Notiz wertet das als keinen echten Widerspruch [B].
- **NIS2-Schwellen:** Die IHK-SH-Seite widerspricht sich intern [B].
- **BFSG „und"/„oder":** Die eRecht24-FAQ sagt „oder", die Definition verlangt beides (Größe und Umsatz/Bilanz) [B].
- **Weinsteuer:** IHK München nennt Mindestsatz 0 €; das Gesetz enthält laut Zusammenfassung keinen Wein-Satz; ausdrückliche Bestätigung auf zoll.de fehlt [B]/[?].

### 9.7 Nicht recherchiert oder nicht belegt (Auswahl)

- **Lebensmittelrecht:** Zulassung nach VO 853/2004 und Einordnung des Online-Versands als „Einzelhandel"; Rückverfolgbarkeit/Rückruf (Art. 18/19); Kühlkette und Temperaturen; Umetikettierung PT/ES-Ware und deutsche Sprache; g.U./g.g.A.; Bio; Olivenöl; Fisch (VO 1379/2013); Health Claims; Lieferantenprüfung; TRACES. Klärung beim Veterinär- und Lebensmittelüberwachungsamt Essen (veterinaeramt@essen.de) [?].
- **Zoll/Steuern:** Zuständiges Hauptzollamt (Duisburg für Essen?), Formulare, Höhe der Sicherheitsleistung, § 26b AlkStG (Anmeldung), Einreihung von Portwein/Ginja; Wein-Steuer; Alkohol-Fernverkauf ins EU-Ausland; Steuer-Abwicklung bei Direktversand durch den Lieferanten [?]. Klärung beim Hauptzollamt und Steuerberatung.
- **Verbraucherrecht:** Wortlaut §§ 356, 356a, 357a, 312f, Art. 246c EGBGB; Gewährleistungsfristen; Rom I Art. 6; Bußgeldhöhen für Widerrufsfunktion; Rechtsprechung zur Button-Beschriftung.
- **Datenschutz:** Newsletter-Anbieter, Kopplung Gutschein/Newsletter, Versanddienstleister, Social Media, Art. 12, 21, 22, 30, 32 bis 34 DSGVO, Bußgeldrahmen Art. 83, Aufsichtspraxis LDI NRW, WhatsApp-Kontaktabgleich, DSFA-Pflicht.
- **Betrieb:** Rechtsform-Vergleich, Versicherungen (Rückruf, Transport), Markenrecherche, Herstellerfotos, Domainrecht, IHK-Beitrag, Rücknahmepflichten, Einwegpfand.
- **Verpackung:** LUCID-Details und Gebühren der Systembetreiber.
- **Rechtsprechung 2025/2026:** zum Impressum nach DDG, Fernabsatz-LMIV (LG Köln 22.05.2025, 88 O 79/24 und LG München I als Treffer genannt, nicht ausgewertet), BGH zu Gutscheinbefristung.
- **Klärung mit IHK:** Pflichten für den konkreten Fall; Gründungs- und Rechtsformfragen.

## 10. Quellenverzeichnis

Alle Links stammen aus den Notizen. **Sekundärquellen** (IHK-Merkblätter, Kanzlei-Ratgeber, Verbände) sind mit Interessenkonflikt möglich, da einige Anbieter Rechtsprodukte verkaufen. Gesetzestexte wurden meist als Zusammenfassung gelesen.

**Gesetze und Behörden (Primärquellen, meist als Zusammenfassung abgerufen):**
- [§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html), [§ 33 DDG](https://www.gesetze-im-internet.de/ddg/__33.html)
- [§ 312g](https://www.gesetze-im-internet.de/bgb/__312g.html), [§ 312i](https://www.gesetze-im-internet.de/bgb/__312i.html), [§ 312j](https://www.gesetze-im-internet.de/bgb/__312j.html), [§ 357](https://www.gesetze-im-internet.de/bgb/__357.html), [§ 270a](https://www.gesetze-im-internet.de/bgb/__270a.html), [§ 475 BGB](https://www.gesetze-im-internet.de/bgb/__475.html); [Art. 246a § 1 EGBGB](https://www.gesetze-im-internet.de/bgbeg/art_246a__1.html)
- [§ 11 PAngV](https://www.gesetze-im-internet.de/pangv_2022/__11.html); [§ 36 VSBG](https://www.gesetze-im-internet.de/vsbg/__36.html); [§ 7 UWG](https://www.gesetze-im-internet.de/uwg_2004/__7.html), [§ 5b UWG](https://www.gesetze-im-internet.de/uwg_2004/__5b.html), [§ 13 UWG](https://www.gesetze-im-internet.de/uwg_2004/__13.html), [Anhang UWG](https://www.gesetze-im-internet.de/uwg_2004/anhang.html)
- [§ 1 JuSchG](https://www.gesetze-im-internet.de/juschg/__1.html)
- AlkStG: [§ 2](https://www.gesetze-im-internet.de/alkstg/__2.html), [§ 15](https://www.gesetze-im-internet.de/alkstg/__15.html), [§ 24](https://www.gesetze-im-internet.de/alkstg/__24.html), [§ 24a](https://www.gesetze-im-internet.de/alkstg/__24a.html), [§ 25](https://www.gesetze-im-internet.de/alkstg/__25.html), [§ 26a](https://www.gesetze-im-internet.de/alkstg/__26a.html); [SchaumwZwStG](https://www.gesetze-im-internet.de/schaumwzwstg_2009/BJNR189600009.html); [KaffeeStG](https://www.gesetze-im-internet.de/kaffeestg_2009/BJNR191900009.html), [§ 18 KaffeeStG](https://www.gesetze-im-internet.de/kaffeestg_2009/__18.html)
- [§ 1a UStG](https://www.gesetze-im-internet.de/ustg_1980/__1a.html), [Anlage 2 UStG](https://www.gesetze-im-internet.de/ustg_1980/anlage_2.html), [§ 22f UStG](https://www.gesetze-im-internet.de/ustg_1980/__22f.html), [§ 33 UStDV](https://www.gesetze-im-internet.de/ustdv_1980/__33.html), [§ 147 AO](https://www.gesetze-im-internet.de/ao_1977/__147.html), [§ 10 GwG](https://www.gesetze-im-internet.de/gwg_2017/__10.html), [§ 38 BDSG](https://www.gesetze-im-internet.de/bdsg_2018/__38.html)
- LFGB [§ 59](https://www.gesetze-im-internet.de/lfgb/__59.html), [§ 60](https://www.gesetze-im-internet.de/lfgb/__60.html); IfSG [§ 42](https://www.gesetze-im-internet.de/ifsg/__42.html), [§ 43](https://www.gesetze-im-internet.de/ifsg/__43.html); Tier-LMHV [§ 6](https://www.gesetze-im-internet.de/tier-lmhv/__6.html), [§ 7](https://www.gesetze-im-internet.de/tier-lmhv/__7.html)
- [Stadt Essen, Eigenkontrolle](https://service.essen.de/detail/-/vr-bis-detail/dokument/2685313/download); [DPMA Gebühren](https://www.dpma.de/service/gebuehren/marken/index.html); [DSK Orientierungshilfe Digitale Dienste](https://datenschutzkonferenz-online.de/media/oh/OH_Digitale_Dienste.pdf); [BayLDA Infoblatt 4/2019](https://www.lda.bayern.de/media/Info-Blatt_Verantwortliche_Datenverwendung_Werbung_DS-GVO_4-2019.pdf); [Curia, Pressemitteilung C-21/23](https://curia.europa.eu/jcms/upload/docs/application/pdf/2024-10/cp240159en.pdf); [gdpr-info.eu Art. 13](https://gdpr-info.eu/art-13-gdpr/)
- Anbieter: [Stripe DPA](https://stripe.com/de/legal/dpa), [Stripe FAQ](https://stripe.com/en-fr/legal/dpa/faqs), [Stripe Sicherheit](https://docs.stripe.com/security/guide?locale=de-DE), [PayPal](https://www.paypal.com/de/legalhub/paypal/privacy-full), [Resend](https://resend.com/security/gdpr), [Supabase](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq), [Anthropic Commercial Terms](https://www.anthropic.com/legal/commercial-terms), [Anthropic DPA](https://www.anthropic.com/legal/data-processing-addendum), [WhatsApp](https://www.whatsapp.com/legal/business-data-processing-terms?lang=de_DE), [GitHub Privacy](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Pexels](https://www.pexels.com/license/)

**Sekundärquellen:**
- IHK: [Düsseldorf Impressum](https://www.ihk.de/duesseldorf/recht-und-steuern/recht/internetrecht/impressum-5109750), [Düsseldorf Kaufmann](https://www.ihk.de/duesseldorf/recht-und-steuern/recht/merkblaetter-von-a-bis-z/kaufmann-im-handelsrecht-5122860), [Rhein-Neckar OS-Plattform](https://www.ihk.de/rhein-neckar/recht/wirtschaftsrecht/internet/pflicht-zur-aenderung-der-hinweispflicht-6520940), [Braunschweig Widerrufsbutton](https://www.ihk.de/braunschweig/beratung-und-service/rechtsthemen/wirtschaftsrecht-von-a-bis-z/internet-und-recht2/widerrufs-button-verpflichtend-seit-juni-2026-7103310), [Osnabrück](https://www.ihk.de/osnabrueck/recht-und-fair-play/recht/internetrecht/widerrufsbutton-ab-juni-2026-6975440), [Köln ProdHaftG](https://www.ihk.de/koeln/hauptnavigation/recht-steuern/neues-produkthaftungsrecht-ab-dezember-2026-7219976), [Bremen GPSR](https://www.ihk.de/bremen-bremerhaven/branchen/handel/gpsr-onlinehandel-produktsicherheit-6252364), [München Alkohol aus EU](https://www.ihk-muenchen.de/ihk/International/Erwerb-von-Alkohol-aus-EU-Ländern-(05-2026).pdf), [Freiburg OSS](https://www.ihk.de/freiburg/unternehmen-beraten/recht-steuern/steuerrecht/steuern-international/lieferungen-im-eu-binnenmarkt/lieferungen-an-nichtunternehmer-6799546), [Freiburg Aufbewahrung](https://www.ihk.de/freiburg/unternehmen-beraten/recht-steuern/steuerrecht/aufbewahrung-von-geschaeftsunterlagen-6784604), [Stuttgart E-Rechnung](https://www.ihk.de/stuttgart/fuer-unternehmen/recht-und-steuern/steuerrecht/steuermeldungen/e-rechnung-5864496), [Gera BFSG](https://www.ihk.de/gera/recht-und-steuern/fokus-onlinehandel/barrierefreiheit-im-onlinehandel-6545152), [Frankfurt KI-Omnibus](https://www.frankfurt-main.ihk.de/recht/uebersicht-alle-rechtsthemen/digitalisierung2/neue-ki-omnibus-verordnung-eu-2026-1744-7137020), [Schleswig-Holstein NIS2](https://www.ihk.de/schleswig-holstein/produktmarken/branchen/handel/aktuelles/nsi-2-6191112), [Mittleres Ruhrgebiet PPWR](https://www.ihk.de/bochum/hauptnavigation/branchenbetreuung/handel/die-neue-europaeische-verpackungsverordnung-ppwr-2025-7249508)
- Kanzleien/Verbände: [Noerr](https://www.noerr.com/de/insights/umsetzungsgesetz-zum-widerrufsbutton-veroeffentlicht), [CMS](https://cms.law/de/deu/legal-updates/neuerungen-im-verbraucherrecht-fuer-warenhaendler-finanzierer-und-versicherer), [Gleiss Lutz](https://www.gleisslutz.com/de/know-how/das-verpackungsrecht-durchfuehrungsgesetz-verpackdg-zur-durchfuehrung-der-eu-verpackungsverordnung-im-ueberblick), [Heuking](https://www.heuking.de/de/news-events/newsletter-fachbeitraege/artikel/ki-omnibus-2026-trilog-einigung-zur-aenderung-des-ai-act-bringt-laengere-fristen-und-weniger-buerokratie.html), [WilmerHale](https://www.wilmerhale.com/en/insights/blogs/wilmerhale-privacy-and-cybersecurity-law-blog/20251201-european-court-of-justice-to-review-challenge-to-eu-us-data-privacy-framework), [DLA Piper](https://www.dlapiper.com/de-de/insights/publications/2024/11/bgh-immaterieller-schadensersatz-auch-fur-verlust-der-kontrolle-uber-daten), [beck-aktuell](https://www.beck-aktuell.de/heute-im-recht/rechtsprechung/bgh-verhandelt-cookie-speicherung-schaden-2026-10-08)
- IT-Recht Kanzlei: [Registrierungspflicht](https://www.it-recht-kanzlei.de/registrierungspflicht-lebensmittelunternehmen-haendler.html), [Leitfaden Lebensmittel online](https://www.it-recht-kanzlei.de/leitfaden-verkauf-lebensmittel-online.html), [fehlende Pflichtinformationen](https://www.it-recht-kanzlei.de/abmahnung-fehlende-pflichtinformationen-lebensmittel.html), [Sulfit](https://www.it-recht-kanzlei.de/abmahnungen-sulfit-hinweise-online-wein.html), [Jugendschutz](https://www.it-recht-kanzlei.de/jugendschutz-online-verkauf-alkohol-faq.html), [Widerrufsausnahmen](https://www.it-recht-kanzlei.de/lebensmittel-ausnahme-widerrufsrecht.html), [Grundpreise](https://www.it-recht-kanzlei.de/grundpreise-preisangabenverordnung.html), [Impressumsfehler](https://www.it-recht-kanzlei.de/impressum-fehlerquelle-abmahnung-ordnungswidrigkeit.html), [Selbstbelieferung](https://www.it-recht-kanzlei.de/selbstbelieferungsvorbehalt-ruecktritt.html), [unwirksame Klauseln](https://www.it-recht-kanzlei.de/Thema/unwirksame-AGB-klauseln-gerichtsentscheidungen.html), [Wertgutscheine USt](https://www.it-recht-kanzlei.de/wertgutscheine-besteuerung-mehrwertsteuer-online-handel.html), [KI-Bilder](https://www.it-recht-kanzlei.de/ki-bilder-online-shop-kennzeichnungspflicht.html)
- Weitere: [Händlerbund Gewerbeanmeldung](https://www.haendlerbund.de/de/ratgeber/recht/4216-online-shop-gewerbeanmeldung?hsLang=de), [Händlerbund Streichpreise](https://www.haendlerbund.de/de/ratgeber/recht/streichpreise), [Händlerbund KI](https://www.haendlerbund.de/de/ratgeber/recht/kennzeichnungspflicht-ki-inhalte), [Händlerbund BFSG](https://ohn.haendlerbund.de/recht/rechtsfragen/kleinstunternehmen-bfsg-ausnahme), [Händlerbund Abmahnstudie 2025](https://www.haendlerbund.de/de/news/aktuelles/abmahnstudie-2025), [eRecht24 BFSG](https://www.e-recht24.de/ecommerce/13337-barrierefreiheit-online-shop.html), [eRecht24 Social Media](https://www.e-recht24.de/impressum/13396-impressum-social-media.html), [Verbraucherzentrale Gutscheine](https://www.verbraucherzentrale.de/wissen/vertraege-reklamation/kundenrechte/gutscheine-als-geschenk-so-lange-sind-sie-gueltig-13861), [ZSVR](https://www.verpackungsregister.org/ppwr/versand-und-onlinehandel), [Allianz](https://www.allianz.de/business/onlineshop-versicherung/), [Börse Express](https://www.boerse-express.com/news/articles/ki-transparenz-chatbots-und-deepfakes-muessen-sich-ab-sofort-kennzeichnen-934931) (Presse, mit Vorsicht)

## Schluss

Wichtigste Erkenntnis: Die Hauptlast liegt nicht im Impressum oder in den AGB, sondern in drei Bereichen, die den Shop-Betrieb verändern: **Zoll-Status für Portwein, Spirituosen und Kaffee**, **Altersprüfung bei Zustellung** und **vollständige Produktdaten**. Zusätzlich verlangt das 2026 neue Recht (Widerrufsfunktion, KI-Kennzeichnung, neues Produkthaftungsrecht, Verpackungsregistrierung) Anpassungen, die in vielen Mustertexten noch fehlen. Nützlich ist ein gestaffeltes Vorgehen: erst die Behördenfragen (Veterinäramt Essen, Hauptzollamt, IHK), weil sie Wochen dauern können, dann Produktdaten und Prozesse, zuletzt die Rechtstexte, die auf den dann gesicherten Abläufen aufbauen. Die Recherche hat dabei bewusst offengelegt, wo sie nur Zusammenfassungen von Gesetzen lesen konnte; diese Lücken sind kein Beleg für „keine Pflicht", sondern für „noch nicht geprüft".
