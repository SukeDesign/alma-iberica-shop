# Sprachversionen: Texte ergänzen und korrigieren

Der Shop gibt es auf Deutsch (Stammordner) und, als Entwurf, auf Portugiesisch (`pt/`), Englisch (`en/`) und Spanisch (`es/`).
Alle Texte stehen in vier Dateien in diesem Ordner. Die Seiten werden daraus von `build.py` erzeugt.

| Datei | Inhalt |
|---|---|
| `de.json` | Deutsche Texte (die Quelle; hier steht, welche Texte es überhaupt gibt) |
| `pt.json`, `en.json`, `es.json` | Übersetzungen, Schlüssel genau wie in `de.json` |
| `sprachen.json` | Welche Sprachen es gibt und ob sie freigegeben sind |
| `UEBERSICHT.md` | Alle Sprachen nebeneinander zum Lesen (wird erzeugt, nicht ändern) |

## Einen Text korrigieren

1. Datei der Sprache öffnen, z. B. `i18n/en.json`.
2. Den Schlüssel suchen (Strg + F), z. B. `"cart.checkout"`.
3. Nur den Text rechts vom Doppelpunkt ändern. Der Schlüssel links bleibt unverändert.
4. Speichern, dann im Terminal:

```powershell
python tools/check_i18n.py
```

```powershell
python build.py
```

5. Seite im Browser öffnen, z. B. `en/index.html`, und mit Strg + F5 neu laden.

Tipp: `python tools/check_i18n.py --uebersicht` schreibt `UEBERSICHT.md` mit allen Sprachen nebeneinander. Dort findet man gut, was noch falsch klingt, und sucht dann den Schlüssel in der JSON-Datei.

## Einen fehlenden Text ergänzen

Ist ein Text in `pt.json`, `en.json` oder `es.json` leer oder fehlt die Zeile, erscheint auf der Seite der **deutsche** Text. Zeile ergänzen (oder den leeren Wert füllen) und neu bauen.

## Die Regeln für JSON (damit nichts kaputtgeht)

- Jede Zeile hat die Form `"schluessel": "Text",`. Am Ende jeder Zeile steht ein Komma, **nur die letzte Zeile hat keins**.
- Ein Anführungszeichen **im** Text schreibt man mit Gegenschrägstrich: `\"`. Typografische Zeichen wie „ “ « » ' sind ohne Gegenschrägstrich erlaubt.
- Platzhalter in geschweiften Klammern **nicht übersetzen und nicht entfernen**: `{name}`, `{n}`, `{{phone}}`, `{{brand}}`, `{{cool_cost_de}}`. Sie werden beim Bauen durch Werte ersetzt (`{{…_de}}` = Zahl mit Komma, `{{…}}` ohne `_de` = Zahl mit Punkt, praktisch für Englisch).
- Schlüssel, die auf `_html` enden, enthalten Links oder Fettdruck (`<a href="…">…</a>`, `<strong>…</strong>`). Nur den Text **zwischen** den Marken übersetzen, die Marken selbst und die Adressen in `href="…"` nicht ändern. Alle anderen Texte sind reiner Text: Ein `&` darf einfach als `&` stehen.
- Zeilen mit `"_____ … _____": ""` sind nur Überschriften für die Leserin und werden ignoriert.
- Fehler zeigen `python tools/check_i18n.py` und `python build.py` mit Zeile und Spalte an.

## Einen neuen Text einführen (nur nötig, wenn jemand Seiten ändert)

1. In `de.json` eine neue Zeile mit neuem Schlüssel anlegen, z. B. `"footer.newsletter": "Newsletter"`.
2. In der Vorlage `{{t:footer.newsletter}}` an die Stelle schreiben (in Attributen wie `aria-label` `{{ta:footer.newsletter}}`).
3. Im Browser-Code (JavaScript) `tx('footer.newsletter')`, mit Werten `tx('js.cart.added', { qty: 2, name: 'Mel' })`.
4. Zeile mit demselben Schlüssel in `pt.json`, `en.json`, `es.json` ergänzen und `python tools/check_i18n.py` laufen lassen.

## Entwurf und Freigabe

In `sprachen.json` steht je Sprache `"freigegeben"`. Solange es `false` ist, sind die Seiten dieser Sprache für Google gesperrt (`noindex`), stehen nicht in der Sitemap und tauchen nicht in den `hreflang`-Angaben auf. Die Besucherinnen können sie über den Sprachumschalter trotzdem öffnen. Erst wenn Texte geprüft sind (am besten von einer Muttersprachlerin), auf `true` setzen und neu bauen.

## Produkte, Seitentitel und FAQ

- **Produktnamen und -beschreibungen:** In `pt.json`, `en.json`, `es.json` unter `prod.<produkt>.name` und `prod.<produkt>.desc` (z. B. `prod.mel-de-portugal.desc`). Die **deutschen** Texte stehen nicht in `de.json`, sondern in `build.py` in der Liste `PRODUCTS` (Felder `name` und `desc`); die Übersicht zeigt sie trotzdem in der Spalte DE. Zutaten und Nährwert-Überschrift von Bacalhau: `prod.bacalhau-graudo.ingredients` und `.nutrition_caption`. Allergene und Herkunft: Schlüssel `allergen.…` und `origin.…`.
- **Seitentitel und Beschreibung für Google:** `meta.<seite>.title` und `meta.<seite>.desc` (Titel ohne „| Alma Ibérica“). Ideal sind Titel bis etwa 60 und Beschreibungen bis etwa 155 Zeichen. Für Produktseiten setzt `build.py` Titel und Beschreibung aus Name und Beschreibung des Produkts zusammen (Vorlagen `meta.product.d1` bis `d4`).
- **FAQ:** `faq.1.q` / `faq.1.a` bis `faq.10.q` / `faq.10.a`. Eine neue Frage bekommt die nächste Nummer, in allen vier Dateien.
- Produktnamen, die in der Datenbank (Supabase) stehen, überschreiben auf der deutschen Seite die Texte aus `build.py`. In den anderen Sprachen bleiben die Texte aus diesen Dateien stehen.

## Stand der Umstellung

Fertig (Schritt 1 bis 4): Kopf, Menü, Fuß, Warenkorb, Kasse, Suche, Produktkarten, Banner, Browser-Meldungen, Startseite, Shop mit Filtern, Produktseiten, Geschenke, Wertgutschein, FAQ, Kontakt, Versand, Seitentitel und Beschreibungen sowie der Galo-Chat (Schlüssel `galo.…`: Begrüßung, Fehlermeldungen, Kundenstatus-Karte, Meldungen der Spracheingabe, Beschriftungen). Galos Antworten selbst schreibt die KI in der Sprache der Frage, sonst in der Sprache der Seite; Galos Wissen (Tabelle „Galo-Wissen“ in der Verwaltung) bleibt Deutsch.
Dazu gehören auch Datenschutz, Impressum, Widerruf (Schlüssel `privacy.…`, `imprint.…`, `withdrawal.…`), Bildnachweis (`credits.…`, `credit.…`) und der Kundenbereich „Mein Konto“ (`acct.…`). Über jedem Rechtstext in PT/EN/ES steht ein Hinweis, dass die deutsche Fassung verbindlich ist (`legal.note_html`). Lassen Sie diese Übersetzungen vor dem Livegang von einer Fachperson prüfen.
Noch Deutsch (bewusst): die Verwaltung in „Mein Konto“ (Reiter für Team und Admin) sowie AGB und Barrierefreiheitserklärung, solange dort nur Platzhalter stehen.
Preise bleiben in allen Sprachen im Format `12,90 €`.
