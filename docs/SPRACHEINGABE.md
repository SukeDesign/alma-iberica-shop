# Audio-Version im Chat mit Galo: Mikrofon, Vorlesen mit Jungenstimme, Transkripte (technische Dokumentation)

Stand: 15.12.2026 · Plan: `implementierungsplan-chatbot.md` Abschnitt 15 · Code: `assets/js/galo.js` (Abschnitt „Audio-Version“) · Daten: `datenmodell.md` 4.16

## 1. Was die Funktion macht

Es gibt **keine Umschalter** mehr („Tippen“, „Sprechen“, „Stumm“ sind entfernt). Neben „Senden“ sitzt immer ein Mikrofon:

- **Tippen:** Frage tippen, Galo antwortet nur mit Text.
- **Mikrofon klicken:** Galo springt in die **Audio-Version**: Er hört zu, der erkannte Text erscheint live im Eingabefeld, nach der Sprechpause wird er gesendet, Galo antwortet als Text **und liest die Antwort vor**, mit hoher, flotter Jungenstimme („freches Kind“). Getippte Fragen werden nie vorgelesen.
- **Vorlesen stoppen:** Mikrofon tippen oder Esc (oder Chat schließen).

**Eiserne Regel: Es wird nie Audio gespeichert.** Es gibt keine Audiodatei, kein Blob, keine Base64-Audiodaten, keine Audio-Adresse, keine Tabelle `chat_media` und keinen Speicher-Bucket für Audio. Erkennung (Sprache → Text) und Vorlesen (Text → Sprache) macht der Browser (Web Speech API); die Seite und die Datenbank sehen nur Text. Gespeichert wird (nur nach „Annehmen“ im Banner, 30 Tage) das **Transkript**.

Kosten: **keine**. Kein neues Konto, kein neuer Dienst, keine Bibliothek.

## 2. Entscheidung: Browser-Funktion statt eigener Erkennung

| | Browser-Funktion (gewählt) | Whisper lokal im Browser (verworfen) |
|---|---|---|
| Kosten | keine | keine |
| Aufwand | ca. 200 Zeilen JavaScript | Modell (40 bis 150 MB) selbst hosten, WebAssembly und Worker, Änderung der CSP |
| Datenschutz | Audio geht je nach Browser an Google, Microsoft oder Apple | Audio verlässt das Gerät nie |
| Abdeckung | Chrome, Edge, Safari; **nicht** Firefox am Desktop | alle modernen Browser |

Wer später mehr Datenschutz will, kann die Erkennung austauschen (Abschnitt 11); der Rest des Chats bleibt gleich.

## 3. Ablauf

```
Tippen:    Tastatur → ask('text') → Funktion chat → Antwort als Text
Mikrofon:  Klick → SpeechRecognition (im Browser) → erkannter Text live im Eingabefeld
           → Ende (Sprechpause, 2. Klick oder 15 s) → ask('voice') → Funktion chat → Antwort als Text
           → speechSynthesis liest die Antwort vor (im Browser, Jungenstimme)
```

- `ask(mod)` schickt `modality: 'voice' | 'text'` und die Speicher-Felder (Abschnitt 6) an die Funktion `chat`. **Audio ist nie Teil der Anfrage.** `showAnswer(q, j, mod)` liest nur vor, wenn `mod === 'voice'`.
- Alle Antworten der Funktion tragen `Cache-Control: no-store` (`reply()` in `chat/index.ts`). Es gibt keine Audio-Anfragen; die Aufnahme existiert nur im Browser, wird nach dem Umwandeln verworfen und nie als Datei oder Blob in die Seite geholt.

## 4. Zustände des Mikrofons

`vstate` in `galo.js`, angezeigt in der Statuszeile `#galoVoiceState` (`role="status"`) und am Knopf (`data-state`, `aria-label`, `aria-pressed`):

| Zustand | Auslöser | Anzeige |
|---|---|---|
| `bereit` | nichts läuft | keine Statuszeile; Mikrofon hell, „Frage einsprechen“ |
| `hoert` | Klick aufs Mikrofon | Mikrofon rot mit Puls, „Ich höre zu …“; erkannter Text **live** im Feld, bevor er gesendet wird |
| `verarbeitet` | Frage gesendet, Galo denkt | „Ich denke nach …“, Mikrofon gedämpft |
| `spricht` | Antwort wird vorgelesen | „Galo spricht … Mikrofon tippen zum Stoppen.“, Mikrofon mit weinrotem Rahmen |

Abbruch (Text verworfen, nichts gesendet): Esc beim Zuhören, Chat schließen, Tab in den Hintergrund. Esc beim Vorlesen stoppt nur das Vorlesen. Zeitlimit Aufnahme: 15 s (`VOICE_MS`). Eine Aufnahme zur Zeit; solange Galo antwortet, startet keine neue („Einen Moment, ich antworte noch.“).

## 5. Sprachausgabe: die Jungenstimme

- `speakAnswer(text, lang)` zerlegt die Antwort in Sätze (`chunkText`, höchstens ca. 180 Zeichen je Teil, weil Chrome lange Äußerungen abbricht) und spricht sie nacheinander.
- **Stimme (`BOY`):** `pitch = 1.9` (sehr hoch, Maximum der API ist 2) und `rate = 1.3` (schnell; 15.12.2026 von 1.6 und 1.1 erhöht). `pickVoice` wählt eine Stimme der Antwortsprache (`TTS_LANG`: de-DE, en-GB, pt-PT, es-ES) und bewertet: Stimme auf dem Gerät (`localService`) +4, männlicher Name (Liste `MALE`, z. B. Stefan, Conrad, Florian) +2, weiblicher Name oder Google-Stimme (`FEMALE`) −2, exakte Sprache +1. Eine männliche Stimme mit hoher Tonhöhe klingt am ehesten nach Junge.
- **Ehrliche Grenze:** Browser haben keine echten Kinderstimmen. Wie „kindlich“ es klingt, hängt vom Gerät ab (Windows: Microsoft-Stimmen wie „Stefan“ oder „Conrad“ funktionieren gut; manche Online-Stimmen ignorieren `pitch`). Feinabstimmung: `BOY.pitch` und `BOY.rate` in `galo.js`. Eine wirklich kindliche, immer gleiche Stimme wäre nur mit einem Online-Sprachdienst möglich (meist kostenpflichtig, daher nicht gebaut).
- Stimmen auf dem Gerät werden bevorzugt (nichts geht an einen Online-Dienst). Gibt es keine, kann der Hersteller den Antworttext verarbeiten; das steht in der Datenschutzerklärung.
- Nicht vorgelesen werden die Kundenstatus-Karte (persönliche Zahlen) und Produktlinks.
- Sicherheitsnetze: 6 s ohne Start → Abbruch mit Hinweis; jeder Fehler (`onerror`) wird abgefangen, die Antwort bleibt als Text im Chat; neue Frage, Schließen und Tab-Wechsel stoppen das Vorlesen. Fehlt `speechSynthesis`, steht „Vorlesen geht in diesem Browser nicht. Du bekommst die Antwort als Text.“
- iOS/Safari: das erste Sprechen muss aus einem Klick kommen; `unlockSpeech()` schickt dafür beim ersten Mikrofon-Klick eine stumme Äußerung.
- Der Sprachname der Antwort (`de`, `en`, `pt`, `es`) kommt von der Funktion; Galo antwortet in der Sprache der Frage.

## 6. Datenbank, Speichern und Löschen

> **Stand 15.12.2026 (Entscheidung der Nutzerin): Gespeichert wird, sobald der Besucher im Datenschutz-Banner „Annehmen“ wählt.** Im Chat gibt es keinen eigenen Datenschutz-Hinweis, keinen Haken und keinen Knopf „Verlauf löschen“. `galo.js` liest `ai_consent` (`{stat: true, v: 5}`, geschrieben von `alma.js`): bei „Annehmen“ schickt der Browser `log: true`, eine zufällige Chat-Nummer (`ai_chat_cid`, nur sessionStorage) und `consent_v`; sonst `log: false` und keine Nummer, die Funktion `chat` schreibt dann nichts in `chat_messages` (nur Tageszähler ohne Inhalt). Der Banner-Text nennt die Chat-Speicherung (`footer.html`), die Datenschutzseite ebenso. Die letzte Fassung mit eigenem Haken im Chat liegt im Commit `1430db3`.
>
> **Einspielen, damit das Speichern klappt (Reihenfolge):** (1) `schema.sql` im SQL Editor ausführen, (2) Funktion `chat` neu hochladen. Ohne das scheitert das Speichern an den neuen Spalten (die Antwort im Chat kommt trotzdem).

`chat_messages` hat eine Zeile je Frage mit Antwort (`datenmodell.md` 4.16). Neu (`schema.sql`, Abschnitt nach `chat_messages_guard`):

| Spalte | Regel |
|---|---|
| `modality` | `text` oder `voice`, Standard `text` (Prüfregel). Nur eine Auswertungshilfe, vom Browser gemeldet |
| `consent_v` | 1 bis 99; Fassung des **Banners**, in dem „Annehmen“ gewählt wurde (`ai_consent.v`, `CONSENT_V` in `galo.js`, derzeit 5) |

**Zuordnung zur Aufgabenstellung:** `session_id` = `conv_id` (zufällige Nummer des Tabs), `language` = `lang`, `role` + `content` = `question` (Besucher) und `answer` (Galo) in **einer** Zeile, `consent_id` = `consent_v`, `created_at` unverändert. Die Zeile je Frage und `conv_id` blieben, weil die Verwaltung (`admin_chat`, Statistik, Kosten) darauf aufbaut. `consent_v` ist bewusst **keine** feste Kennung der Person (sonst ließen sich Chats über Tabs hinweg verknüpfen); es belegt, welchem Banner-Text zugestimmt wurde.

**Einwilligung:** ein einziges „Annehmen“ im Banner gilt für Statistik **und** Chat-Speicherung (bewusste Entscheidung der Nutzerin; zwei Zwecke, eine Einwilligung: bei einem richtigen Shop rechtlich prüfen, getrennte Einwilligungen wären der sichere Weg). „Ablehnen“ oder keine Wahl: nichts wird gezählt oder gespeichert, der Chat läuft trotzdem (auch mit Mikrofon). Ändert sich der Banner-Text, **`v` in `alma.js`, `track.js` und `CONSENT_V` in `galo.js` gleichzeitig erhöhen** (alle werden neu gefragt) und die Datenschutzseite mitändern.

**Löschen:** Wer im Banner („Datenschutz-Einstellungen“ im Fuß) **Ablehnen** wählt (Widerruf), löst das Ereignis `ai:consent-changed` aus; `galo.js` ruft dann `deleteStored()` auf: `POST /rest/v1/rpc/chat_delete_conversation` mit der Chat-Nummer des Tabs (Funktion in `schema.sql`, Rolle `anon`/`authenticated`, löscht nur Zeilen dieser Nummer, gibt nur die Anzahl zurück) und vergisst die Nummer. Fragen aus früheren, geschlossenen Tabs lassen sich nicht einzeln löschen (die Nummer gibt es nicht mehr); sie verschwinden nach 30 Tagen.

## 7. Dateien und Stellen

| Datei | Was |
|---|---|
| `src/partials/galo.html` | `#galoMic` (Mikrofon neben „Senden“, immer sichtbar), `#galoVoiceState` (Statuszeile) |
| `src/partials/footer.html`, `assets/js/alma.js`, `assets/js/track.js` | Banner mit Chat-Speicherung im Text, Version 5 (`ai_consent`) |
| `assets/js/galo.js` | Abschnitt „Audio-Version“: `startVoice`, `stopVoice`, `speakAnswer`, `stopSpeaking`, `pickVoice`, `chunkText`, `renderVoice`, `VOICE_TEXT`, `BOY`; außerdem `ask(mod)`, `request(question, modality)`, `chatConsent()`, `convId()`, `deleteStored()` |
| `assets/js/galo-aussprache.js` | Aussprache-Korrektur portugiesischer Produktnamen im erkannten Text (`buildTerms`, `fix`, `best`); Prüfskript `tools/test-aussprache.ts` |
| `assets/css/galo.css` | `.galo-mic` samt Zuständen, `.galo-voice-state` |
| `supabase/functions/chat/index.ts` | liest `modality` und `consent_v`, speichert sie; `Cache-Control: no-store` |
| `supabase/schema.sql`, `datenmodell.md` | Spalten `modality`, `consent_v`, Funktion `chat_delete_conversation` |
| `build.py` | Datenschutzseite `#chatbot`, `#spracheingabe`, `#statistik`, Tabelle, „Wer noch Daten bekommt“ |
| `assets/dist/*.min.*`, `privacy.html` | **erzeugt** durch `python build.py` |

**Einspielen (in dieser Reihenfolge):** (1) `schema.sql` im SQL Editor ausführen, (2) Funktion `chat` neu hochladen (`index.ts`; `filter.ts` und `wissen.ts` unverändert), (3) `python build.py`, Seiten hochladen. Ohne 1 und 2 funktioniert der Chat, aber es wird nichts gespeichert.

## 8. Browser und Voraussetzungen

Spracheingabe nur mit `SpeechRecognition`/`webkitSpeechRecognition` **und** `https` oder `localhost`. Sonst bleibt das Mikrofon sichtbar, ein Klick zeigt aber „Spracheingabe geht in diesem Browser nicht … Bitte tippe deine Frage“ (Tippen funktioniert normal). Vorlesen braucht `speechSynthesis`; fehlt es, bleibt die Spracheingabe, die Antworten kommen als Text.

| Browser | Spracheingabe | Wer verarbeitet das Audio |
|---|---|---|
| Chrome (Desktop, Android) | ja | Google, bei installiertem Sprachpaket auf dem Gerät |
| Edge | ja | Microsoft, teils auf dem Gerät |
| Safari (Mac, iPhone, iPad) | ja | Apple |
| Firefox (Desktop) | nein, Hinweis beim Klick | – |
| Opera, Brave und andere Chromium-Forks | oft Fehler `network` | je nach Fork meist nicht erreichbar |

Auf dem Gerät erkannt wird nur, wenn das deutsche Sprachpaket **schon installiert** ist (`SpeechRecognition.available`); die Seite lädt nie ein Paket nach.

## 9. Datenschutz in Kürze

| Wer | Was | Wie lange |
|---|---|---|
| Browser-Hersteller (Google, Microsoft, Apple) | Aufnahme; bei Online-Stimmen der vorgelesene Text, in eigener Verantwortung | nach deren Regeln |
| Wir (Seite, Supabase) | **keine Aufnahme**; der erkannte Text geht wie eine getippte Frage durch die Funktion und wird **nur nach „Annehmen“ im Banner** gespeichert (mit `modality`, `consent_v`); sonst nur Tageszähler ohne Inhalt | 30 Tage |
| Anthropic | der erkannte Text (nach `filterPersonal()`) | siehe `#chatbot` |

- **Im Chat steht kein eigener Datenschutz-Hinweis** (Entscheidung der Nutzerin). Die Information steht im Banner (nennt die Chat-Speicherung) und auf der Datenschutzseite (`#chatbot`, `#spracheingabe`, `#statistik`), im Fuß jeder Seite verlinkt. Solange aufgenommen wird, steht in der Statuszeile nur „Ich höre zu …“. Der Klick auf das Mikrofon ist die Handlung für die Aufnahme. **Rechtlich offen (bei einem richtigen Shop prüfen):** Die Information vor der ersten Frage (Weitergabe an Anthropic, USA, und an den Browser-Hersteller) fehlt im Chat selbst, und das eine „Annehmen“ deckt zwei Zwecke ab.
- Chat-Speichern **ist** an das „Annehmen“ im Statistik-Banner gekoppelt; die Aufnahme selbst nicht (sie startet mit dem Klick aufs Mikrofon).
- **Der Filter ist nicht perfekt:** Gesprochene E-Mail-Adressen oder Straßen laufen durch denselben Filter wie getippte. Namen erkennt er nicht sicher.
- Datenschutzerklärung: `#chatbot`, `#spracheingabe`, `#statistik` und die Tabelle (`build.py`). **Ändert sich das Verhalten, den Text dort mitändern.** Platzhalter für die Übermittlung in die USA und die Hinweise der Browser-Hersteller stehen im Text. Keine Rechtsberatung.

## 10. Barrierefreiheit (WCAG 2.2 AA)

Echter Button, 44 × 44 px, Fokusring 3 px; `aria-pressed` und wechselndes `aria-label` je Zustand; Zustand nie nur über Farbe (Statuszeile als Text, `role="status"`); Puls nur beim Zuhören (höchstens 15 s) und bei `prefers-reduced-motion` aus; Esc bricht ab; wer nicht sprechen kann, tippt wie bisher (Tippen bleibt immer möglich und bekommt Text). Vorlesen lässt sich jederzeit mit dem Mikrofon-Knopf oder Esc beenden.

## 11. Grenzen und Erweiterungen

- **Portugiesische Wörter (Stand 15.12.2026):** Die Erkennung läuft auf Deutsch und hört „Chouriço“ oder „Pastéis de Nata“ falsch. Das Modell des Browsers lässt sich nicht trainieren, deshalb korrigiert `assets/js/galo-aussprache.js` den erkannten **Text**: Lautschlüssel (sch/ch/x/j/ç = s, ou = o, ei/ai = a, v/w = f, d = t, b = p, lh/nh = lj/nj), gewichteter Abstand zum Wortschatz des Shops (Produktnamen und Marken aus `window.AI_PRODUCTS`, dazu die Liste `EXTRA` im Skript) und Ersetzen nur bei kleinem Abstand. `galo.js` holt dafür bis zu 4 Alternativen (`maxAlternatives`) und nimmt die mit den meisten Treffern (`pickAlt`). Neue Produkte kommen von selbst dazu; Zusatzbegriffe in `EXTRA` eintragen; echte deutsche Wörter, die fälschlich umgeschrieben werden, in `STOP`. Prüfen: `node tools/test-aussprache.ts`. Zusätzlich steht in den festen Regeln der Funktion `chat` (`wissen.ts`), dass Claude falsch geschriebene Wörter aus der Spracheingabe auf die Produktliste deutet (Funktion `chat` neu hochladen). Kein Audio, nur Text. Grenze: Was die Erkennung gar nicht ähnlich schreibt, wird nicht gefunden. **Vorlesen mit portugiesischer Aussprache:** `speechParts()` in `galo.js` schneidet Namen aus dem Wortschatz (`AU.split`, genaue Schreibweise, Akzente und Groß/Klein egal) als eigene Stücke heraus und liest sie mit einer `pt-PT`-Stimme vor (spanische Begriffe wie Jamón, Manchego, Rioja mit `es-ES`); gleiche Tonhöhe und Geschwindigkeit (`BOY`). Gibt es auf dem Gerät keine passende Stimme (`pickVoice` findet keine), bleibt das Stück in der Sprache der Antwort. Zwischen den Stücken kann eine kurze Pause entstehen.
- Erkennung nicht perfekt (Dialekt, Lärm). Text wird sofort gesendet (Entscheidung der Nutzerin). Wer das ändern will: in `onend` statt `ask('voice')` nur `input.value = text; input.focus();`.
- Sprache der Erkennung fest `de-DE` (`VOICE_LANG`); Galo antwortet in der Sprache der Frage, vorgelesen mit der passenden Stimme.
- Stimme anpassen: `BOY` und die Namenslisten `MALE`/`FEMALE` in `galo.js`. Soll Galo in der Audio-Version auch frecher **formulieren**: Baustein im Bereich `stil` in „Galo-Wissen“ (Reiter Chat) anpassen, nicht im Code.
- Komplett lokale Erkennung (kein Audio an Dritte): `startVoice()` ersetzen, CSP anpassen, Datenschutztext ändern. Schnittstelle zum Rest bleibt: Text in `input.value` und `ask('voice')`.
- Ein `Permissions-Policy`-Header darf `microphone` für die eigene Herkunft nicht sperren.

## 12. Testfälle

Im Standardbrowser über `python -m http.server 8123` (nicht per Doppelklick), nur erfundene Beispiele sprechen. Für die Tests S10 bis S13 vorher `schema.sql` einspielen und die Funktion `chat` neu hochladen (Abschnitt 6).

| Nr | Schritt | Erwartung |
|---|---|---|
| S1 | Chat öffnen | Galos Begrüßung sofort, kein Datenschutz-Panel, **keine** Knöpfe „Tippen“/„Sprechen“/„Stumm“; Mikrofon neben „Senden“ sichtbar; Banner mit „… mitzählen und Chat-Fragen speichern?“ |
| S2 | Frage tippen | Antwort nur als Text, nicht vorgelesen |
| S3 | Mikrofon klicken, Mikrofon erlauben | „Ich höre zu …“, Knopf rot, Text erscheint live im Feld |
| S4 | „Was kostet der Bacalhau?“ sprechen | wird gesendet, „Ich denke nach …“, Antwort als Text und **vorgelesen** mit hoher Jungenstimme, „Galo spricht …“ |
| S5 | Beim Vorlesen Mikrofon tippen oder Esc | Vorlesen stoppt, Chat bleibt offen |
| S6 | Beim Zuhören Mikrofon noch einmal tippen | Aufnahme endet, Erkanntes wird gesendet |
| S7 | Beim Zuhören Esc / Chat schließen / Tab wechseln | Aufnahme endet, nichts gesendet |
| S8 | Mikrofon im Browser sperren | Meldung „Bitte erlaube das Mikrofon …“, Tippen geht |
| S9 | Firefox Desktop, Mikrofon klicken | Hinweis „Spracheingabe geht in diesem Browser nicht …“, Tippen geht |
| S10 | Banner **nicht** beantwortet oder „Ablehnen“, getippte und gesprochene Frage | in `chat_messages` (Supabase Dashboard) **keine** neue Zeile; Netzwerk-Tab: Anfrage mit `log: false`, ohne `conv_id` |
| S11 | Banner „Annehmen“, je eine getippte und gesprochene Frage | zwei Zeilen: `modality` = `text` bzw. `voice`, `consent_v` = 5, gleiche `conv_id`; keine Audio-Spalte oder -Adresse |
| S12 | Danach unten „Datenschutz-Einstellungen“ → „Ablehnen“ | Zeilen dieses Chats gelöscht; neue Fragen werden nicht gespeichert |
| S13 | Netzwerk-Tab: Anfrage an `chat` | nur JSON mit Text (`log`, `conv_id`, `modality`, `consent_v`); Antwort mit `Cache-Control: no-store`; keine Audio-Anfrage |
| S14 | Während Galo antwortet Mikrofon tippen | „Einen Moment, ich antworte noch.“ |
| S15 | Stimme | hoch und flott; falls zu tief oder zu hoch: `BOY` anpassen; falls weiblich klingende Stimme: Windows-Stimme „Microsoft Stefan“/„Conrad“ installieren |
| S16 | Vorlesen auf Gerät ohne Stimme | Hinweis, Antwort bleibt als Text |
| S17 | Filter | `node tools/test-chat-filter.ts` läuft durch |
| S18 | Tastatur, Bildschirmleser, Handy 375 px | Mikrofon per Tab/Enter, Zustände werden angesagt, nichts läuft über |
| S19 | `privacy.html#spracheingabe` | Abschnitt sichtbar, Vorlesen mit Kinderstimme und „nie Aufnahme“ erwähnt |

## 13. Wenn etwas nicht geht

1. Mikrofon-Klick zeigt den Hinweis: Browser ohne Funktion oder `file://`/`http://` statt `https`/`localhost`.
2. Änderung nicht sichtbar: `python build.py` vergessen (die Seiten laden `assets/dist/*.min.*`); danach Strg+F5.
3. Immer `network`: Browser ohne Zugang zum Erkennungsdienst (Opera, Brave); in Chrome gegenprüfen.
4. Kein Ton: Systemlautstärke, oder keine Stimme für die Sprache installiert (Windows: Einstellungen → Zeit und Sprache → Sprache).
5. Stimme klingt nicht nach Kind: Online-Stimmen ignorieren `pitch`; eine Stimme auf dem Gerät installieren, `BOY` anpassen.
6. Speichern klappt nicht (keine Zeilen nach „Annehmen“): `schema.sql` nicht eingespielt oder Funktion `chat` nicht neu hochgeladen (Spalten `modality`/`consent_v` fehlen).

- **Eine Stimme (Stand 15.12.2026):** Das Vorlesen nutzt für die ganze Antwort dieselbe Stimme. Der frühere Wechsel auf eine portugiesische oder spanische Stimme für Produktnamen ist entfernt, weil das Gerät dafür oft nur weibliche Stimmen hatte (`speechParts` teilt nur noch in Sätze). Portugiesische Namen werden deshalb mit deutscher Betonung gelesen. `pickVoice` gewichtet männliche Namen mit +8, weibliche mit −8.
