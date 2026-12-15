# Sprachmodus im Chat mit Galo: Spracheingabe, Sprachausgabe, Transkripte (technische Dokumentation)

Stand: 15.12.2026 · Plan: `implementierungsplan-chatbot.md` Abschnitt 15 · Code: `assets/js/galo.js` (Abschnitt „Textmodus und Sprachmodus“) · Daten: `datenmodell.md` 4.16

## 1. Was die Funktion macht

Galo hat zwei Eingabearten, umschaltbar mit „Tippen“ / „Sprechen“ über dem Eingabefeld:

| Modus | Eingabe | Antwort |
|---|---|---|
| **Textmodus** (Standard) | Tastatur | als Text |
| **Sprachmodus** | Mikrofon (Sprache wird im Browser in Text umgewandelt), Tastatur geht weiter | als Text **und** vorgelesen (abschaltbar mit „Stumm“) |

**Eiserne Regel: Es wird nie Audio gespeichert.** Es gibt keine Audiodatei, kein Blob, keine Base64-Audiodaten, keine Audio-Adresse, keine Tabelle `chat_media` und keinen Speicher-Bucket für Audio. Erkennung (Sprache → Text) und Vorlesen (Text → Sprache) macht der Browser (Web Speech API); die Seite und die Datenbank sehen nur Text. **Stand 15.12.2026 (Entscheidung der Nutzerin): Der Chat zeigt keinen eigenen Datenschutz-Hinweis und keinen Haken. Gespeichert wird nur, wenn der Besucher im Datenschutz-Banner „Annehmen“ gewählt hat** (Abschnitt 6), und dann nur das **Transkript**.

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
Textmodus:   Tastatur → ask('text') → Funktion chat → Antwort als Text
Sprachmodus: Klick aufs Mikrofon → SpeechRecognition (im Browser) → erkannter Text live im Eingabefeld
             → Ende (Sprechpause, 2. Klick oder 15 s) → ask('voice') → Funktion chat → Antwort als Text
             → speechSynthesis liest die Antwort vor (im Browser, bevorzugt Stimmen auf dem Gerät)
```

- `ask(mod)` schickt `modality: 'voice' | 'text'` und immer `log: false` (keine Chat-Nummer) an die Funktion `chat`. **Audio ist nie Teil der Anfrage.**
- Getippt im Sprachmodus zählt als `text`.
- Alle Antworten der Funktion tragen `Cache-Control: no-store` (`reply()` in `chat/index.ts`). Es gibt keine Audio-Anfragen, deshalb gibt es nichts weiter zu verwerfen: Die Aufnahme existiert nur im Browser, wird nach dem Umwandeln verworfen und nie als Datei oder Blob in die Seite geholt.

## 4. Zustände im Sprachmodus

`vstate` in `galo.js`, angezeigt in der Statuszeile `#galoVoiceState` (`role="status"`) und am Mikrofonknopf (`data-state`, `aria-label`, `aria-pressed`):

| Zustand | Auslöser | Anzeige |
|---|---|---|
| `bereit` | Modus an, nichts läuft | keine Statuszeile; Mikrofon hell, Beschriftung „Frage einsprechen“ |
| `hoert` | Klick aufs Mikrofon | Mikrofon rot mit Puls, „Ich höre zu …“. Der erkannte Text erscheint **live** im Eingabefeld, bevor er gesendet wird |
| `verarbeitet` | Frage gesendet, Galo denkt | „Ich denke nach …“, Mikrofon gedämpft |
| `spricht` | Antwort wird vorgelesen | „Galo spricht … Mikrofon tippen zum Stoppen.“ |

Abbruch (Text wird verworfen, nichts gesendet): Esc beim Zuhören, Chat schließen, Tab in den Hintergrund, Wechsel in den Textmodus. Esc beim Vorlesen stoppt nur das Vorlesen. Zeitlimit Aufnahme: 15 s (`VOICE_MS`). Eine Aufnahme zur Zeit; solange Galo antwortet, startet keine neue.

## 5. Sprachausgabe (Vorlesen)

- `speakAnswer(text, lang)` zerlegt die Antwort in Sätze (`chunkText`, höchstens ca. 180 Zeichen je Teil, weil Chrome lange Äußerungen abbricht) und spricht sie nacheinander.
- Stimme: `pickVoice` bevorzugt Stimmen mit `localService = true` (laufen auf dem Gerät) in der Sprache der Antwort (`TTS_LANG`: de-DE, en-GB, pt-PT, es-ES). Gibt es keine, nimmt der Browser seine Stimme; **dann kann der Hersteller den Text verarbeiten** (Online-Stimmen), das steht in der Datenschutzerklärung.
- **Stumm:** Knopf „Stumm“ (`#galoMute`, `aria-pressed`), nur im Sprachmodus sichtbar; merkt sich `sessionStorage` `ai_chat_mute`. Stumm stoppt sofort das Vorlesen.
- Nicht vorgelesen wird die feste Kundenstatus-Karte (persönliche Zahlen) und es werden keine Produktlinks vorgelesen.
- Sicherheitsnetze: 6 s ohne Start → Abbruch mit Hinweis; jeder Fehler (`onerror`) wird abgefangen, die Antwort bleibt als Text im Chat; neue Frage, Schließen und Tab-Wechsel stoppen das Vorlesen.
- iOS/Safari: die erste Sprachausgabe muss aus einem Klick kommen; `unlockSpeech()` schickt dafür beim Umschalten und beim ersten Mikrofon-Klick eine stumme Äußerung.

## 6. Datenbank, Speichern und Löschen

> **Stand 15.12.2026 (Entscheidung der Nutzerin): Gespeichert wird, sobald der Besucher im Datenschutz-Banner „Annehmen“ wählt.** Im Chat gibt es keinen eigenen Datenschutz-Hinweis, keinen Haken, keinen Knopf „Datenschutz & Speichern“ und keinen Knopf „Verlauf löschen“. `galo.js` liest `ai_consent` (`{stat: true, v: 5}`, geschrieben von `alma.js`): bei „Annehmen“ schickt der Browser `log: true`, eine zufällige Chat-Nummer (`ai_chat_cid`, nur sessionStorage) und `consent_v`; sonst `log: false` und keine Nummer, die Funktion `chat` schreibt dann nichts in `chat_messages` (nur Tageszähler ohne Inhalt). Der Banner-Text nennt die Chat-Speicherung (`footer.html`), die Datenschutzseite ebenso. Die letzte Fassung mit eigenem Haken im Chat liegt im Commit `1430db3`.
>
> **Einspielen, damit das Speichern klappt (Reihenfolge):** (1) `schema.sql` im SQL Editor ausführen, (2) Funktion `chat` neu hochladen. Ohne das scheitert das Speichern an den neuen Spalten (die Antwort im Chat kommt trotzdem).

`chat_messages` hat eine Zeile je Frage mit Antwort (`datenmodell.md` 4.16). Vorbereitet (`schema.sql`, Abschnitt nach `chat_messages_guard`):

| Spalte | Regel |
|---|---|
| `modality` | `text` oder `voice`, Standard `text` (Prüfregel). Nur eine Auswertungshilfe, vom Browser gemeldet |
| `consent_v` | 1 bis 99; Fassung des **Banners**, in dem „Annehmen“ gewählt wurde (`ai_consent.v`, `CONSENT_V` in `galo.js`, derzeit 5) |

**Zuordnung zur Aufgabenstellung:** `session_id` = `conv_id` (zufällige Nummer des Tabs), `language` = `lang`, `role` + `content` = `question` (Besucher) und `answer` (Galo) in **einer** Zeile, `consent_id` = `consent_v`, `created_at` unverändert. Die Zeile je Frage und `conv_id` blieben, weil die Verwaltung (`admin_chat`, Statistik, Kosten) darauf aufbaut. Ein Umbau auf eine Zeile je Nachricht wäre möglich, würde aber diese Auswertungen und die Verwaltungsseite neu schreiben. `consent_v` ist bewusst **keine** feste Kennung der Person (sonst ließen sich Chats über Tabs hinweg verknüpfen); es belegt, welchem Banner-Text zugestimmt wurde.

**Einwilligung:** ein einziges „Annehmen“ im Banner gilt für Statistik **und** Chat-Speicherung (bewusste Entscheidung der Nutzerin; zwei Zwecke, eine Einwilligung: bei einem richtigen Shop rechtlich prüfen, getrennte Einwilligungen wären der sichere Weg). „Ablehnen“ oder keine Wahl: nichts wird gezählt oder gespeichert, der Chat läuft trotzdem (auch im Sprachmodus). Ändert sich der Banner-Text, **`v` in `alma.js`, `track.js` und `CONSENT_V` in `galo.js` gleichzeitig erhöhen** (alle werden neu gefragt) und die Datenschutzseite mitändern.

**Löschen:** Wer im Banner („Datenschutz-Einstellungen“ im Fuß) **Ablehnen** wählt (Widerruf), löst das Ereignis `ai:consent-changed` aus; `galo.js` ruft dann `deleteStored()` auf: `POST /rest/v1/rpc/chat_delete_conversation` mit der Chat-Nummer des Tabs (Funktion in `schema.sql`, Rolle `anon`/`authenticated`, löscht nur Zeilen dieser Nummer, gibt nur die Anzahl zurück) und vergisst die Nummer. Fragen aus früheren, geschlossenen Tabs lassen sich nicht einzeln löschen (die Nummer gibt es nicht mehr); sie verschwinden nach 30 Tagen. Einen eigenen „Verlauf löschen“-Knopf im Chat gibt es nicht mehr.

## 7. Dateien und Stellen

| Datei | Was |
|---|---|
| `src/partials/galo.html` | `#galoModes` (Umschalter `#galoModeText` / `#galoModeVoice`, `#galoMute`), `#galoVoiceState`, `#galoMic` (kein Hinweis-Panel mehr) |
| `src/partials/footer.html`, `assets/js/alma.js`, `assets/js/track.js` | Banner mit Chat-Speicherung im Text, Version 5 (`ai_consent`) |
| `assets/js/galo.js` | Abschnitt „Textmodus und Sprachmodus“: `setMode`, `startVoice`, `stopVoice`, `speakAnswer`, `stopSpeaking`, `pickVoice`, `chunkText`, `renderVoice`, `VOICE_TEXT`; außerdem `ask(mod)`, `request(question, modality)`, `chatConsent()`, `convId()`, `deleteStored()` |
| `assets/css/galo.css` | `.galo-modebar`, `.galo-mode`, `.galo-mute`, `.galo-mic` samt Zuständen |
| `supabase/functions/chat/index.ts` | liest `modality` und `consent_v`, speichert sie; `Cache-Control: no-store` |
| `supabase/schema.sql`, `datenmodell.md` | Spalten `modality`, `consent_v`, Funktion `chat_delete_conversation` |
| `build.py` | Datenschutzseite `#chatbot` und `#spracheingabe`, „Wer noch Daten bekommt“ |
| `assets/dist/*.min.*`, `privacy.html` | **erzeugt** durch `python build.py` |

**Einspielen (in dieser Reihenfolge):** (1) `schema.sql` im SQL Editor ausführen, (2) Funktion `chat` neu hochladen (`index.ts`; `filter.ts` und `wissen.ts` unverändert), (3) `python build.py`, Seiten hochladen. Ohne 1 und 2 funktioniert der Chat, aber es wird nichts gespeichert.

## 8. Browser und Voraussetzungen

Spracheingabe nur mit `SpeechRecognition`/`webkitSpeechRecognition` **und** `https` oder `localhost`. Sonst zeigt „Sprechen“ den Hinweis „Spracheingabe geht in diesem Browser nicht … Der Textmodus bleibt an“ und das Mikrofon bleibt weg. Vorlesen braucht `speechSynthesis`; fehlt es, bleibt die Spracheingabe, die Antworten kommen als Text.

| Browser | Spracheingabe | Wer verarbeitet das Audio |
|---|---|---|
| Chrome (Desktop, Android) | ja | Google, bei installiertem Sprachpaket auf dem Gerät |
| Edge | ja | Microsoft, teils auf dem Gerät |
| Safari (Mac, iPhone, iPad) | ja | Apple |
| Firefox (Desktop) | nein, Hinweis | – |
| Opera, Brave und andere Chromium-Forks | oft Fehler `network` | je nach Fork meist nicht erreichbar |

Auf dem Gerät erkannt wird nur, wenn das deutsche Sprachpaket **schon installiert** ist (`SpeechRecognition.available`); die Seite lädt nie ein Paket nach.

## 9. Datenschutz in Kürze

| Wer | Was | Wie lange |
|---|---|---|
| Browser-Hersteller (Google, Microsoft, Apple) | Aufnahme; bei Online-Stimmen der vorgelesene Text, in eigener Verantwortung | nach deren Regeln |
| Wir (Seite, Supabase) | **keine Aufnahme**; der erkannte Text geht wie eine getippte Frage durch die Funktion und wird **nur nach „Annehmen“ im Banner** gespeichert (mit `modality`, `consent_v`); sonst nur Tageszähler ohne Inhalt | 30 Tage |
| Anthropic | der erkannte Text (nach `filterPersonal()`) | siehe `#chatbot` |

- **Im Chat steht kein eigener Datenschutz-Hinweis mehr** (Entscheidung der Nutzerin, 15.12.2026). Die Information steht im Banner (nennt die Chat-Speicherung) und auf der Datenschutzseite (`#chatbot`, `#spracheingabe`, `#statistik`), im Fuß jeder Seite verlinkt. Solange aufgenommen wird, steht in der Statuszeile nur „Ich höre zu …“. Der Klick auf das Mikrofon ist die Handlung für die Aufnahme. **Rechtlich offen (bei einem richtigen Shop prüfen):** Die Information vor der ersten Frage (Weitergabe an Anthropic, USA, und an den Browser-Hersteller) fehlt im Chat selbst, und das eine „Annehmen“ deckt zwei Zwecke ab.
- Chat-Speichern **ist** an das „Annehmen“ im Statistik-Banner gekoppelt (Entscheidung der Nutzerin); die Aufnahme selbst ist es nicht (sie startet mit dem Klick aufs Mikrofon).
- **Der Filter ist nicht perfekt:** Gesprochene E-Mail-Adressen oder Straßen laufen durch denselben Filter wie getippte. Namen erkennt er nicht sicher.
- Datenschutzerklärung: `#chatbot`, `#spracheingabe`, `#statistik` und die Tabelle (`build.py`); sie sagt „Ohne Ihr ‚Annehmen‘ im Banner speichern wir keine Frage“. **Ändert sich das Verhalten, den Text dort mitändern.** Platzhalter für die Übermittlung in die USA und die Hinweise der Browser-Hersteller stehen im Text. Keine Rechtsberatung.

## 10. Barrierefreiheit (WCAG 2.2 AA)

Echte Buttons, mindestens 44 px, Fokusring 3 px; `aria-pressed` bei Umschalter, Mikrofon und Stumm; Zustand nie nur über Farbe (Statuszeile als Text); Statuszeile als `role="status"`; Puls nur beim Zuhören (höchstens 15 s) und bei `prefers-reduced-motion` aus; Esc bricht ab; wer nicht sprechen kann, tippt wie bisher; Sprachausgabe lässt sich stummschalten. Mobil (375 px) bleibt die Leiste einzeilig (kleinere Abstände unter 380 px).

## 11. Grenzen und Erweiterungen

- Erkennung nicht perfekt (Produktnamen wie „Bacalhau“, Dialekt). Text wird sofort gesendet (Entscheidung der Nutzerin). Wer das ändern will: in `onend` statt `ask('voice')` nur `input.value = text; input.focus();`.
- Sprache der Erkennung fest `de-DE` (`VOICE_LANG`); Galo antwortet in der Sprache der Frage, vorgelesen mit der passenden Stimme.
- Komplett lokale Erkennung (kein Audio an Dritte): `startVoice()` ersetzen, CSP anpassen, Datenschutztext ändern. Schnittstelle zum Rest bleibt: Text in `input.value` und `ask('voice')`.
- Ein `Permissions-Policy`-Header darf `microphone` für die eigene Herkunft nicht sperren.
- Vorlesen: Qualität und Verfügbarkeit der Stimmen hängen vom Betriebssystem ab.

## 12. Testfälle

Im Standardbrowser über `python -m http.server 8123` (nicht per Doppelklick), nur erfundene Beispiele sprechen. Für die Tests S13 bis S16 vorher `schema.sql` einspielen und die Funktion `chat` neu hochladen (Abschnitt 6).

| Nr | Schritt | Erwartung |
|---|---|---|
| S1 | Chat öffnen | Galos Begrüßung sofort, **kein** Datenschutz-Panel, kein Haken, keine Schaltflächen „Datenschutz & Speichern“ / „Verlauf löschen“; oben nur ✕. Banner mit „Darf Alma Ibérica mitzählen und Chat-Fragen speichern?“ |
| S2 | Textmodus (Standard): Frage tippen | Antwort als Text, kein Mikrofon, kein Vorlesen |
| S3 | „Sprechen“ in Chrome/Edge | Mikrofon und „Stumm“-Knopf erscheinen, keine Statuszeile im Ruhezustand |
| S4 | Mikrofon tippen, Mikrofon erlauben | „Ich höre zu …“, Text erscheint live im Feld |
| S5 | „Was kostet der Bacalhau?“ sprechen | wird gesendet, „Ich denke nach …“, Antwort als Text und **vorgelesen**, Zustand „Galo spricht“ |
| S6 | Beim Vorlesen Mikrofon tippen oder Esc | Vorlesen stoppt, Chat bleibt offen |
| S7 | „Stumm“ einschalten, erneut sprechen | Antwort nur als Text; Stumm beim Vorlesen stoppt es sofort |
| S8 | Beim Zuhören Esc / Chat schließen / Tab wechseln | Aufnahme endet, nichts gesendet |
| S9 | Mikrofon im Browser sperren | Meldung „Bitte erlaube das Mikrofon …“, Tippen geht |
| S10 | Nichts sagen | „Ich habe nichts gehört …“ |
| S11 | Firefox Desktop, „Sprechen“ | Hinweis „Spracheingabe geht in diesem Browser nicht …“, Textmodus bleibt, Tippen geht |
| S12 | Im Sprachmodus tippen | funktioniert |
| S13 | Banner **nicht** beantwortet oder „Ablehnen“, getippte und gesprochene Frage | in `chat_messages` (Supabase Dashboard) **keine** neue Zeile; Netzwerk-Tab: Anfrage mit `log: false`, ohne `conv_id` |
| S14 | Banner „Annehmen“, je eine getippte und gesprochene Frage | zwei Zeilen: `modality` = `text` bzw. `voice`, `consent_v` = 5, gleiche `conv_id`; keine Audio-Spalte oder -Adresse |
| S16 | Danach unten „Datenschutz-Einstellungen“ → „Ablehnen“ | die Zeilen dieses Chats sind gelöscht; neue Fragen werden nicht mehr gespeichert |
| S15 | Filter | `node tools/test-chat-filter.ts` läuft durch (der Filter greift in der Funktion vor Anthropic, auch bei gesprochenem Text) |
| S18 | Netzwerk-Tab: Anfrage an `chat` | Request nur JSON mit Text (`log`, `conv_id`, `modality`, `consent_v`; nach Annehmen `log: true`); Antwort mit `Cache-Control: no-store`; keine Audio-Anfrage |
| S19 | Tastatur, Bildschirmleser, Handy 375 px | alle Knöpfe per Tab, Zustände werden angesagt, nichts läuft über |
| S20 | Fehler beim Vorlesen simulieren (anderes Gerät ohne Stimme) | Hinweis, Antwort bleibt als Text |
| S21 | `privacy.html#spracheingabe` | Abschnitt sichtbar, Vorlesen und „nie Aufnahme“ erwähnt |

## 13. Wenn etwas nicht geht

1. „Sprechen“ zeigt den Hinweis: Browser ohne Funktion oder `file://`/`http://` statt `https`/`localhost`.
2. Änderung nicht sichtbar: `python build.py` vergessen (die Seiten laden `assets/dist/*.min.*`).
3. Immer `network`: Browser ohne Zugang zum Erkennungsdienst (Opera, Brave); in Chrome gegenprüfen.
4. Speichern klappt nicht (keine Zeilen mit Haken): `schema.sql` nicht eingespielt oder Funktion `chat` nicht neu hochgeladen (Spalten `modality`/`consent_v` fehlen).
5. Löschen meldet Fehler: `schema.sql` (Funktion `chat_delete_conversation`) nicht eingespielt.
6. Kein Ton: Stumm an, Systemlautstärke, oder keine Stimme für die Sprache installiert.
