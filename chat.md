Beim sprechenden Galo laufen vier Teile zusammen. Der Ablauf kommt aus dem Code und der Doku. Ich habe ihn nicht neu getestet.


SpeechRecognition (Web Speech API)	Browser, in galo.js	Hört zu und macht aus deiner Stimme Text (de-DE, höchstens 15 s, 4 Alternativen).
galo-aussprache.js	eigene Datei im Shop	Korrigiert den erkannten Text. Aus falsch gehörten Wörtern wie „Schurisso“ wird „Chouriço“, per Lautschlüssel-Abgleich mit den Produktnamen.
Edge Function chat (Supabase)	Server	Prüft Herkunft und Bremsen, filtert persönliche Daten aus der Frage und liest die aktuellen Produkte aus der Datenbank.
Claude Haiku 5.5 (Anthropic)	Antwort der Funktion	Schreibt die Antwort als reinen Text.
speechSynthesis (Web Speech API)	Browser, in galo.js	Liest die Antwort vor, mit einer Stimme (Tonhöhe 1,9, Tempo 1,3).

Ablauf: Mikrofon klicken → der Browser erkennt die Sprache → galo-aussprache.js korrigiert den Text → galo.js schickt den Text an chat → Claude antwortet → die Antwort erscheint als Text und wird vorgelesen.

Sprache und Vorlesen: Beides macht der Browser selbst. Je nach Browser läuft die Spracherkennung über Google, Microsoft oder Apple. Es gibt keine zusätzliche Bibliothek und keine Kosten dafür.
Audio: Der Shop sendet und speichert nie Audio, nur Text. Gespeichert wird nur das Transkript, und nur nach „Annehmen“ im Datenschutz-Banner.
Antwort: Sie kommt immer von Claude. Die Stimme bestimmt nur, wie sie klingt.
Offen: Die Übermittlung der Spracherkennung an die Browser-Hersteller in die USA ist rechtlich noch zu prüfen.