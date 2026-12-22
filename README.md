# Fischmarkt Idle

Lernspiel für ein Symposium zu Fischverschwendung und IT. Läuft im Browser, auch auf dem Handy, ohne Konto oder Installation.

- **Spielen:** https://firewat.github.io/fischmarkt-idle/
- **Beamer (QR-Code und Rangliste):** https://firewat.github.io/fischmarkt-idle/beamer.html

## Ablauf (35 Minuten)

1. **5 min:** Beamer-Seite zeigen, Teams scannen den Code, ein Handy pro Team. Alle starten auf Kommando.
2. **15 min spielen:** 45 Spieltage aufbauen, dann 15 Tage halten. Die Kette läuft weiter, auch wenn das Handy gesperrt ist.
3. **15 min auswerten:** Teams rufen ihre Punkte zu, die Spielleitung trägt sie ein. Danach diskutieren: Welche Technik hat allein wenig gebracht und erst mit einer anderen gewirkt?

Alle Teams haben dieselbe Nachfrage und dieselben Störungen. Es gibt keinen Server: Spielstand und Rangliste bleiben auf dem jeweiligen Gerät.

## Modell

Eine Kiste entspricht 10 kg, ein Spieltag 15 Sekunden. Haltbarkeit nach FAO/Huss: 0 °C 11,8 Tage, 5 °C 8 Tage, 10 °C 3 Tage, dazwischen interpoliert. Preise, Nachfrage, Störungen und Messfehler sind **erfunden**. Die Ergebnisse sind Spielwerte und keine Forschungsergebnisse. Fisch wird im Spiel nie nach Ablauf des Datums verkauft.

## Entwicklung

- `engine.js` Regeln, `game.js` Bedienung, `world.js` 3D-Welt, `test.cjs` Strategietest (`node test.cjs`)
- `?tempo=20` an die Adresse hängen, um schneller zu testen
- Optik inspiriert von „Messenger“ (messenger.abeto.co), alle Modelle und Shader sind selbst gebaut
- Schrift „Dela Gothic One“, SIL Open Font License
- Three.js r160, MIT-Lizenz (siehe `THREE-LICENSE.txt`), liegt lokal bei
