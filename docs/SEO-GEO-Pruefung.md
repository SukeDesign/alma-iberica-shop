# SEO- und GEO-Prüfung (Tag 56, 14.12.2026)

Grundlage: Folien „SEO, GEO und CMS“ (Block 1). Geprüft wurde der Stand der erzeugten Seiten im Projektordner, nicht die Live-Seite. Alle Daten im Shop sind erfunden (Demo).

## Was schon gut war

| Punkt | Ergebnis |
|---|---|
| Titel und Beschreibung | auf allen 18 Seiten vorhanden, Titel höchstens 65 Zeichen |
| Überschriften | genau ein H1 je Seite |
| Bilder | alle mit `alt` (reine Dekoration mit `alt=""`) |
| Links | keine kaputten Verweise, keine Links mit „hier klicken“ |
| noindex | Warenkorb, Kasse, Konto, Suche tragen `noindex, follow` |
| Strukturierte Daten | Organization, Store/LocalBusiness, WebSite, FAQPage, Product (Bacalhau) |
| Ohne JavaScript | Text und Produktkarten stehen im HTML (Startseite ca. 2.400, Shop ca. 4.300 Zeichen) |
| Bewertungen | keine erfundenen Sterne (`SHOW_RATINGS = False`), passt zu § 5b UWG |
| Rechtliches | keine gekauften oder gefälschten Bewertungen im Shop |

## Was geändert wurde

| Nr. | Problem | Änderung |
|---|---|---|
| 1 | `robots.txt` sperrte Seiten, die schon `noindex` tragen. Google kann dann das `noindex` nicht lesen (Folie 17). Die Pfade stimmten zudem nicht zum Unterordner. | `Disallow`-Zeilen entfernt, Erklärung als Kommentar in `build.py` |
| 2 | Der Abruf-Bot **Claude-User** fehlte in der Liste der KI-Bots (Folie 16). | Ergänzt; je Bot eine eigene Gruppe |
| 3 | Die Sitemap trug bei jeder Seite das Datum von heute. Ein falsches `lastmod` wird von Google ignoriert. | `lastmod` aus dem letzten Git-Commit der Quelldatei; Seiten ohne eigene Quelle bekommen keins |
| 4 | Die Produktliste in `shop.html` hatte 12 Einträge, alle außer dem ersten zeigten wieder auf `shop.html`. | `ItemList` mit allen 18 Produkten: eigene Adresse, Bild, Marke, Preis, Verfügbarkeit, direkt im HTML |
| 5 | Auf `shop.html` sprang die Gliederung von H1 auf H3. | Unsichtbare H2 „Produktliste“ davor (Bildschirmleser, Struktur) |
| 6 | Beschreibungen von Impressum, Datenschutz, Widerruf und Bildnachweis waren nur eine Standardzeile. | Eigene Beschreibungen (nur dort, wo die Seite den Inhalt auch hat) |
| 7 | Alle Produkte außer Bacalhau luden ihre Daten erst im Browser (`product.html?id=…`). KI-Crawler führen kein JavaScript aus, und Titel, Beschreibung, Canonical und Schema blieben die von Bacalhau (Folie 15). | **Eine vorab erzeugte Seite je Produkt** (`produkt-<id>.html`, 18 Stück) mit eigenem Titel, eigener Beschreibung, Canonical, Social-Bild und Product-Schema; Sitemap und `llms.txt` führen sie auf, `product.html` ist nur noch Lade-Seite (`noindex`) |
| 8 | Die Produktseiten zeigten bei allen Produkten die Zutaten und Nährwerte von Bacalhau. | Zutaten und Nährwerte erscheinen nur, wo sie belegt sind (nur Bacalhau); sonst Platzhalter in `[ ]`, der Nährwert-Block entfällt |

## Was offen bleibt (Reihenfolge nach Wirkung)

1. **Produkte, die nur in der Datenbank stehen,** haben keine eigene Seite. Sie erscheinen nicht in Suche und KI-Antworten, bis sie in `PRODUCTS` (`build.py`) stehen.
2. **Search Console und Bing Webmaster Tools einrichten** und die Sitemap melden. Auf GitHub Pages im Unterordner liest kein Crawler die `robots.txt` (Folie 17); die `Sitemap:`-Zeile dort hilft also nicht.
3. **Inhalte schreiben** (Folie 9, 14): Ratgeber zu echten Kundenfragen (z. B. Bacalhau wässern), Zahlen und Quellen statt allgemeiner Aussagen, Zutaten und Nährwerte je Produkt (Eintrag in `PDP_EXTRA`, `build.py`). Keine gehäuften Suchbegriffe.
4. **Echte Bewertungen sammeln**, erst dann `SHOW_RATINGS = True` (mit Hinweis zur Echtheitsprüfung).
5. **Backlinks verdienen** (Hersteller, Lieferanten, Presse); nie kaufen.
6. **Entscheidung zum KI-Training:** GPTBot, ClaudeBot, Google-Extended und Applebot-Extended sind erlaubt. Soll nur die Suche erlaubt sein, bei diesen Zeilen in `build.py` auf `Disallow: /` ändern. Echt sperren kann nur eine Firewall beim Hoster.

## Hinweise

- `llms.txt` bleibt, bringt aber laut Folie 13 wenig (kein Standard, wird kaum abgerufen). Gute Inhalte und saubere SEO-Technik wirken stärker.
- Ein Lighthouse-Score von 100 heißt „technisch sauber“, nicht Platz 1 (Folie 8). Lighthouse wurde hier nicht ausgeführt; die Prüfung oben ist ein eigenes Skript über die HTML-Dateien.
- Die Meta-Tags `geo.*` und `ICBM` im Kopf werden von Google nicht ausgewertet (harmlos, aber ohne Wirkung). Lokale Sichtbarkeit kommt von den strukturierten Daten und einem Google-Unternehmensprofil, und das gibt es nur für Betriebe mit Kundenkontakt vor Ort.
- Die Adresse im Shop ist erfunden. Vor dem Livegang echte Angaben eintragen (`BRAND` in `build.py`), sonst sind die strukturierten Daten falsch.
