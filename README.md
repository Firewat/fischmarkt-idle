# Fischmarkt Idle

Unternehmenssimulation zu Fischverschwendung und IT, für ein Symposium gebaut. Läuft im Browser, auch auf dem Handy, ohne Konto oder Installation. Jede Person spielt für sich.

- **Spielen:** https://firewat.github.io/fischmarkt-idle/
- **Beamer (Raum, QR-Code, Rangliste):** https://firewat.github.io/fischmarkt-idle/beamer.html

## Ablauf (35 Minuten)

1. **5 min:** Beamer-Seite zeigen. Alle scannen den Code, geben einen Spitznamen ein und warten. Dann „Runde starten“ drücken.
2. **20 min spielen:** 120 Spieltage. Die Uhr läuft für alle gleich, auch bei gesperrtem Handy. Wer später kommt, steigt am aktuellen Tag ein.
3. **10 min auswerten:** Endstand am Beamer, danach diskutieren: Welche Technik hat allein wenig gebracht und erst mit einer anderen gewirkt?

Der QR-Code am Beamer gehört zu einem Raum und zu einer Runde. Für die nächste Runde „Neuer Raum“ drücken. Einen festen Raum für Folien bekommt man mit `beamer.html?raum=FISCH27`; er lässt sich nur einmal starten. `qr.svg` und `qr.png` führen zum Einzelspiel ohne Raum.

## Punkte und Zahlen

**+1 je kg verkauft, −2 je kg in der Tonne**, ohne Obergrenze. Selbst eintragen kann man Bestellmenge, Temperatur, Preis, Rabatt und Werbung. Flotte, Kühlhaus und Filialen lassen sich unbegrenzt ausbauen (je Stufe +25 %), dazu kommen sechs Technik-Käufe.

Alle haben dieselbe Tagesform des Markts, dieselben Hitzewellen und Störungen. Haltbarkeit nach FAO/Huss: 0 °C 11,8 Tage, 5 °C 8 Tage, 10 °C 3 Tage, dazwischen interpoliert. Preise, Nachfrage, Störungen und Messfehler sind **erfunden**. Die Ergebnisse sind Spielwerte und keine Forschungsergebnisse. Fisch wird im Spiel nie nach Ablauf des Datums verkauft.

## Live-Rangliste einrichten (einmalig, kostenloser Spark-Tarif)

1. Auf https://console.firebase.google.com ein Projekt anlegen. Google Analytics wird nicht gebraucht.
2. Realtime Database erstellen, Standort Belgien (`europe-west1`), im gesperrten Modus.
3. Unter „Regeln“ den Inhalt von `database.rules.json` einfügen und veröffentlichen.
4. Die Adresse der Datenbank (`https://…firebasedatabase.app`) in `config.js` eintragen und hochladen.

Ohne Adresse spielt jeder allein, und die Punkte trägt man am Beamer von Hand ein.

Gespeichert werden je Raum nur Startzeit, Spitzname, Punkte, Tonnenanteil und Zeitpunkt. Wer den Raumcode kennt, kann das lesen. Es gibt keinen Login und keinen Schutz gegen gezieltes Schummeln. Nach der Veranstaltung den Knoten `rooms` in der Konsole löschen.

## Entwicklung

- `engine.js` Regeln, `game.js` Bedienung, `world.js` 3D-Welt, `net.js` Raum und Rangliste, `test.cjs` Strategietest (`node test.cjs`)
- `?tempo=20` beschleunigt das Einzelspiel. Auf `localhost` geht es auch im Raum.
- Rangliste lokal testen: `firebase emulators:start --only database --project demo-fisch`, dann `beamer.html?emu`
- Optik inspiriert von „Messenger“ (messenger.abeto.co), alle Modelle und Shader sind selbst gebaut
- Schrift „Dela Gothic One“, SIL Open Font License. Three.js r160 (`THREE-LICENSE.txt`) und qrcode-generator von Kazuhiko Arase, beide MIT
