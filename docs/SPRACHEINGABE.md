# Spracheingabe im Chat mit Galo (technische Dokumentation)

Stand: 15.12.2026 · Plan: `implementierungsplan-chatbot.md` Abschnitt 15 · Code: `assets/js/galo.js` (Abschnitt „Spracheingabe“)

## 1. Was die Funktion macht

Kunden tippen auf ein Mikrofon im Chat, sprechen ihre Frage, und der erkannte Text wird **sofort** als Frage an Galo gesendet. Ab dort läuft alles wie bei einer getippten Frage (Filter, Claude, Antwort, Verlauf). Die Funktion ist freiwillig; wer nicht sprechen will oder kann, tippt wie bisher.

Kosten: **keine**. Es gibt kein neues Konto, keinen neuen Dienst, keine neue Bibliothek und keine Datei im Ordner `vendor/`.

## 2. Entscheidung: Browser-Funktion statt eigener Erkennung

| | Browser-Funktion (gewählt) | Whisper lokal im Browser (verworfen) |
|---|---|---|
| Kosten | keine | keine |
| Aufwand | ca. 100 Zeilen JavaScript | Modell (ca. 40 bis 150 MB) selbst hosten, WebAssembly und Worker, Änderung der CSP |
| Datenschutz | Audio geht je nach Browser an Google, Microsoft oder Apple | Audio verlässt das Gerät nie |
| Ladezeit | unverändert | großer Download beim ersten Mal, auf dem Handy langsam |
| Abdeckung | Chrome, Edge, Safari; **nicht** Firefox am Desktop | alle modernen Browser |

Gewählt wurde die Browser-Funktion, weil sie heute ohne Zusatzdienst läuft. Der Preis dafür ist die Verarbeitung durch den Browser-Hersteller. Deshalb gibt es den Hinweis vor der ersten Aufnahme und einen eigenen Abschnitt in der Datenschutzerklärung. Wer später mehr Datenschutz will, kann die Erkennung austauschen (siehe Abschnitt 10); der Rest des Chats bleibt gleich.

## 3. Ablauf

```
Klick auf den Mikrofonknopf (#galoMic), kein Zwischenschritt
   ▼
startVoice(): new SpeechRecognition(), lang de-DE, interimResults an, continuous aus
   │ Statuszeile (#galoVoiceState) zeigt solange den Hinweis, wer die Sprache verarbeitet
   │ Der Browser nimmt auf und erkennt (Google / Microsoft / Apple, selten nur lokal)
   │ onresult: Zwischenstand erscheint live im Eingabefeld (#galoQ), noch kein Senden
   ▼ Ende: Sprechpause, zweiter Klick auf das Mikrofon, oder 15 Sekunden
onend: Text vorhanden?  ja → ask()  (dieselbe Funktion wie beim Absenden des Formulars)
   ▼
request() → Edge Function chat (unverändert) → Antwort im Chat
```

**Wichtig:** Die Funktion `chat`, die Datenbank und die Sicherheitsregeln wissen nichts von der Sprache. Der Browser sendet keinen Hinweis „gesprochen“, kein Audio und keine zusätzliche Kennung. Deshalb muss für diese Funktion **nichts hochgeladen und kein SQL ausgeführt** werden.

## 4. Dateien und Stellen

| Datei | Was |
|---|---|
| `src/partials/galo.html` | `#galoMic` (Knopf, anfangs `hidden`), `#galoVoiceState` (Statuszeile, `role="status"`, enthält beim Zuhören den Datenschutzhinweis) |
| `assets/js/galo.js` | Abschnitt „Spracheingabe“: `startVoice()`, `stopVoice(discard)`, `setListening()`, `setVoiceState()`, `flashVoice()`, Texte in `VOICE_TEXT`; Anpassungen in `closeChat()` und der Esc-Behandlung |
| `assets/css/galo.css` | `.galo-mic`, `.galo-voice-state`, Puls beim Zuhören |
| `build.py` | Datenschutzseite: Abschnitt `#spracheingabe` im Block `#chatbot` und ein Satz unter „Wer noch Daten bekommt“ |
| `assets/dist/*.min.*`, `privacy.html` | **erzeugt** durch `python build.py`, nie von Hand ändern |

## 5. Zustände und Sicherheitsnetze

- **ruhig:** Knopf zeigt „Frage einsprechen“, `aria-pressed="false"`.
- **Hinweis offen:** Verlauf und Eingabe sind ausgeblendet (wie beim Datenschutz-Hinweis). Der Knopf „Datenschutz & Speichern“ schließt zuerst den Sprach-Hinweis, damit nichts versteckt bleibt.
- **hört zu:** `aria-pressed="true"`, Label „Aufnahme beenden und senden“, Statuszeile „Ich höre zu …“, Klasse `is-listening` an `#galoChat`.
- **Ende:** `onend` entscheidet: Text vorhanden und nicht abgebrochen → `ask()`. Läuft gerade eine Antwort (`busy`), bleibt der Text im Feld und der Kunde sendet selbst.
- **Abbruch (Text wird verworfen, nichts wird gesendet):** Esc (schließt nur die Aufnahme, nicht den Chat), Chat schließen, Tab in den Hintergrund (`visibilitychange`).
- **Zeitlimit:** nach 15 Sekunden (`VOICE_MS`) wird beendet und das bis dahin Erkannte gesendet. So bleibt das Mikrofon nie ewig offen.
- **Eine Aufnahme zur Zeit;** während Galo antwortet startet keine neue („Einen Moment, ich antworte noch.“).
- Text im Feld wird beim Start einer Aufnahme **ersetzt**; die Erkennung kürzt auf 500 Zeichen (gleiche Grenze wie getippt).

## 6. Browser und Voraussetzungen

Der Knopf erscheint nur, wenn **beides** stimmt: `SpeechRecognition` bzw. `webkitSpeechRecognition` existiert **und** `window.isSecureContext` ist wahr (https oder `localhost`). Sonst bleibt `#galoMic` unsichtbar, und der Chat funktioniert wie bisher.

| Browser | Spracheingabe | Wer verarbeitet das Audio |
|---|---|---|
| Chrome (Desktop, Android) | ja | Google, bei installiertem Sprachpaket auf dem Gerät |
| Edge | ja | Microsoft, teils auf dem Gerät |
| Safari (Mac, iPhone, iPad) | ja | Apple |
| Firefox (Desktop) | nein, kein Knopf | – |
| Brave und andere Chromium-Forks | oft Fehler `network` | je nach Fork, oft nicht erreichbar |

Nicht getestete Randfälle bitte beim Testen ergänzen. Per Doppelklick auf eine HTML-Datei (`file://`) bitte nicht testen, sondern mit `python -m http.server 8123` und `http://localhost:8123`.

**Erkennung auf dem Gerät:** Beim Start fragt die Seite nur `SpeechRecognition.available({langs: ['de-DE'], processLocally: true})`. Nur wenn das deutsche Sprachpaket **schon installiert** ist, wird `processLocally = true` gesetzt. Die Seite lädt nie ein Sprachpaket nach (ca. 60 MB). Auf dem Gerät erkannt wird also nur bei Kunden, die das Paket schon haben; alle anderen nutzen die Cloud ihres Browsers.

## 7. Datenschutz in Kürze

| Wer | Was | Wie lange |
|---|---|---|
| Browser-Hersteller (Google, Microsoft, Apple) | die Aufnahme, in eigener Verantwortung | nach deren Regeln, wir haben darauf keinen Einfluss |
| Wir (Seite, Supabase) | **keine Aufnahme**, nur der erkannte Text, wie eine getippte Frage | ohne Haken: nichts; mit Haken: 30 Tage wie jede Frage |
| Anthropic | der erkannte Text (nach `filterPersonal()`) | siehe Abschnitt `#chatbot` der Datenschutzseite |

- **Kurzer Weg, kein Extra-Bildschirm (Wunsch der Nutzerin, 15.12.2026):** Der Klick auf das Mikrofon startet sofort und ist die Handlung der Einwilligung. Solange aufgenommen wird, steht in der Statuszeile: „Ich höre zu … Dein Browser wandelt die Sprache in Text um (je nach Browser Google, Microsoft oder Apple). Wir speichern keine Aufnahme.“ (`VOICE_TEXT.zuhoeren`). Es gibt keinen Browser-Speicher dafür und keine Widerrufsoberfläche; jede Aufnahme braucht einen neuen Klick.
- **Nicht an den Statistik-Banner gekoppelt:** Der Banner fragt nach dem Zählen der Seitennutzung (anderer Zweck). Würde man die Sprache daran hängen, würden zwei Zwecke vermischt, und der Banner-Text müsste geändert werden (`v` in `ai_consent` erhöhen, alle würden neu gefragt). Das Mikrofon funktioniert deshalb unabhängig von „Annehmen“ oder „Ablehnen“.
- **Nichts vorausgewählt, keine automatische Aufnahme:** Ohne Klick auf das Mikrofon wird nichts aufgenommen.
- **Gesprochen oder getippt** wird nicht gespeichert und nicht gezählt (kein Feld in `chat_messages`, keine Statistik).
- **Der Filter ist nicht perfekt.** Gesprochene E-Mail-Adressen oder Straßen werden zum Text und laufen durch denselben Filter wie getippte (Test unten). Namen erkennt er nicht sicher; der Hinweis bittet deshalb, keine zu sprechen.
- **Datenschutzerklärung:** Abschnitt `#spracheingabe` (Quelle: `build.py`). Der Chat verlinkt nicht dorthin (kein eigener Hinweis-Bildschirm mehr). **Ändert sich `VOICE_TEXT.zuhoeren`, muss auch dieser Abschnitt angepasst werden** (und umgekehrt). `PREF_V` (Haken „Speichern“) bleibt unberührt.
- Rechtlich offen (wie bei Anthropic, erst bei einem richtigen Shop): Übermittlung in die USA und die Datenschutzhinweise der Browser-Hersteller prüfen. Im Text steht dafür ein Platzhalter. Das ist keine Rechtsberatung.

## 8. Fehler und Meldungen

Meldungen erscheinen in der Statuszeile `#galoVoiceState` (für Bildschirmleser per `role="status"` angesagt) und stehen **nicht** im Verlauf (`ai_chat_log`).

| Code des Browsers (`onerror`) | Meldung | Typische Ursache |
|---|---|---|
| `not-allowed`, `service-not-allowed` | Bitte erlaube das Mikrofon im Browser … | Mikrofon gesperrt oder verweigert |
| `no-speech` | Ich habe nichts gehört … | Stille, Mikrofon zu leise |
| `network` | Die Spracherkennung ist gerade nicht erreichbar … | kein Netz, Dienst des Herstellers nicht erreichbar (Brave) |
| `language-not-supported` | Deutsch wird hier gerade nicht erkannt … | Sprachpaket oder Gerät; setzt `localOk` zurück |
| `audio-capture` | Ich finde kein Mikrofon … | kein Mikrofon angeschlossen |
| `aborted` | keine | durch uns abgebrochen (Esc, Schließen) |
| anderes | Das hat nicht geklappt … | unbekannt |

## 9. Barrierefreiheit (WCAG 2.2 AA)

- Echter `<button>`, 44 × 44 px, Fokusring 3 px, `aria-pressed` und wechselndes `aria-label`.
- Zustand nie nur über Farbe: Statuszeile „Ich höre zu …“ zusätzlich zum roten Knopf.
- Der Puls beim Zuhören läuft höchstens 15 Sekunden und ist bei `prefers-reduced-motion` aus (Regel am Ende von `galo.css`).
- Esc bricht die Aufnahme ab. Wer nicht sprechen kann, hat das Tippen unverändert.
- Die Spracheingabe ist eine Zusatzfunktion, kein Ersatz für ein Eingabefeld.

## 10. Grenzen und Erweiterungen

- Erkennung ist nicht perfekt, besonders bei Produktnamen („Bacalhau“, „Manchego“) und Dialekt. Weil der Text sofort gesendet wird (Entscheidung der Nutzerin vom 15.12.2026), kann eine falsch erkannte Frage ungeprüft an Galo gehen. Wer das ändern will: in `onend` statt `ask()` nur `input.value = text; input.focus();` setzen, dann prüft der Kunde vor dem Senden.
- Sprache: fest `de-DE` (`VOICE_LANG`). Galo antwortet in der Sprache der Frage, die Eingabe ist aber Deutsch. Weitere Sprachen: `VOICE_LANG` aus der Seitensprache ableiten, Hinweistext und Datenschutz mitziehen.
- Antworten werden nicht vorgelesen (Sprachausgabe ist nicht gebaut).
- Komplett lokale Erkennung (kein Audio an Dritte): `startVoice()` durch eine Erkennung mit selbst gehostetem Modell ersetzen, CSP (`script-src`/`worker-src`, `wasm-unsafe-eval`) anpassen, den Hinweis und `#spracheingabe` umschreiben. Die Schnittstelle zum Rest des Chats bleibt: am Ende steht ein Text in `input.value` und ein Aufruf von `ask()`.
- Falls je ein `Permissions-Policy`-Header gesetzt wird (GitHub Pages setzt keinen), darf er `microphone` für die eigene Herkunft nicht sperren (`microphone=(self)`).

## 11. Testfälle

Im Standardbrowser über `python -m http.server 8123` (nicht per Doppelklick), nur erfundene Beispiele sprechen.

| Nr | Schritt | Erwartung |
|---|---|---|
| S1 | Chrome oder Edge, Chat öffnen | Mikrofonknopf neben „Senden“ sichtbar |
| S2 | Mikrofon tippen | kein Zwischenschritt; Browser fragt (beim ersten Mal) nach dem Mikrofon |
| S3 | Mikrofon erlaubt | Statuszeile „Ich höre zu … Dein Browser wandelt die Sprache in Text um …“, Knopf rot |
| S4 | „Was kostet der Bacalhau?“ sprechen | Text erscheint live im Feld, nach der Pause wird gesendet, Galo antwortet mit Produktlink |
| S5 | Beim Zuhören Mikrofon noch einmal tippen | Aufnahme endet, Erkanntes wird gesendet |
| S6 | Beim Zuhören Esc | Aufnahme endet, Feld leer, nichts gesendet, Chat bleibt offen |
| S7 | Beim Zuhören Chat schließen oder Tab wechseln | Aufnahme endet, nichts gesendet |
| S8 | Mikrofon im Browser sperren | Meldung „Bitte erlaube das Mikrofon …“, Tippen funktioniert |
| S9 | Nichts sagen | „Ich habe nichts gehört …“, nichts gesendet |
| S10 | Ohne Pause weitersprechen | nach 15 s Stopp, Erkanntes wird gesendet |
| S11 | Firefox Desktop | kein Mikrofonknopf, Chat wie bisher |
| S12 | Haken „Speichern“ aus, gesprochene Frage | keine Zeile in `chat_messages` |
| S13 | Haken an, „Meine Mail ist max at example punkt test“ bzw. eine Adresse mit Straße sprechen | in `chat_messages` steht `[entfernt]` statt der Angabe; kein Hinweis auf „gesprochen“ |
| S14 | Statistik-Banner „Ablehnen“ gewählt | Mikrofon funktioniert trotzdem (nicht gekoppelt) |
| S15 | Während Galo antwortet Mikrofon tippen | „Einen Moment, ich antworte noch.“ |
| S16 | Tab-Taste, Enter auf dem Knopf | bedienbar, Fokusring sichtbar; Bildschirmleser sagt „Ich höre zu“ an |
| S17 | Handy (375 px) | Knopf 44 px, nichts läuft über |
| S18 | `privacy.html#spracheingabe` | Abschnitt sichtbar, Link aus dem Hinweis springt dorthin |
| S19 | Angemeldet „Was fehlt mir bis Premium?“ sprechen | feste Statuskarte (ohne KI) wie bei getippter Frage |

## 12. Wenn etwas nicht geht

1. Knopf fehlt: Browser ohne Funktion (Firefox) oder `file://`/`http://` statt `https`/`localhost`; Konsole prüfen.
2. Änderung nicht sichtbar: `python build.py` vergessen. Die Seiten laden nur `assets/dist/*.min.*`.
3. Immer `network`: Browser ohne Zugang zum Erkennungsdienst (z. B. Brave); in Chrome gegenprüfen.
4. Mikrofon fragt nie: in den Seiteneinstellungen des Browsers die Erlaubnis für diese Adresse zurücksetzen.
