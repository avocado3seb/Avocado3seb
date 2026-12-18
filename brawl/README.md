# Brawl Arena

Ein farbenfroher 3D-Arena-Brawler für den Browser (three.js, ohne externe Assets – alles wird zur Laufzeit erzeugt).
Läuft unter `…/brawl/` (nach dem Deploy) oder lokal mit `npm run dev` → http://localhost:5173/brawl/

## Inhalt
- **100 Brawler** (5 Seltenheiten × 20) mit Angriff, Super, 2 Gadgets, 2 Star Powers, Passiv, Hypercharge, Partner-Bonus, Stimme, Geschichte, Mastery und Stufen 1–11
- **241 Arenen** in 21 Welten (Zonen, Wasser, Lava, Eis, Teleporter, Sprungfelder, Geheimgänge, Wetter, Nacht) · Karten-Editor mit Teilen per Code
- **37 Spielmodi** (Juwelenjagd, Showdown, Brawl-Ball, Basketball, Volleyball, Tresor, Belagerung, Boss-Rush, Wellen, Rennen, Training …) mit Bots in 4 Schwierigkeitsstufen
- 500 Skins (+ Skin-Editor), 100 Emotes, 100 Pins, Titel, Banner, Rahmen
- Trophäenpfad bis 100.000, Battle Pass (100 Stufen), Ligen & 30-Tage-Saisons, Tages-/Wochenaufgaben, ~1000 Herausforderungen, 100 Erfolge, Shop mit täglich wechselnden Angeboten
- Kampagne (50 Missionen mit Sternen), Turnier, Replays, Zuschauermodus
- Steuerung: Tastatur+Maus (frei belegbar), Touch (Joysticks, Ziehen zum Zielen), Gamepad; Deutsch/Englisch; Grafik-/Audio-/Barrierefreiheits-Optionen
- Mehrere lokale Profile, Auto-Backup, Export/Import des Spielstands als Text/Datei

## Online-Mehrspieler (echt)
Über **Spielmodi → Modus wählen → „Online mit Freunden“** gibt es zwei Wege: einen **Raum mit Code** (Code teilen oder den 🔗-Einladungslink verschicken) und das **Schnelle Match** (alle, die gleichzeitig denselben Modus suchen, landen im selben Raum; nach 15 s werden freie Plätze mit Bots gefüllt).
Technik: **Lockstep** – jeder Browser berechnet dieselbe deterministische Simulation (fester Zeitschritt, Zufall aus gemeinsamem Seed), es werden nur Eingaben getauscht (5 Ticks Eingabeverzögerung). Der Server (`brawl/cloudflare/worker.js`, Cloudflare Worker + Durable Objects) ist nur ein Nachrichten-Relay und kennt keine Spiellogik.
Sicherung: Konfigurations-Hash beim Start (Versionsabgleich), Zustands-Hash alle 2 s (Warnhinweis bei Abweichung), Ausgestiegene/Hängende werden deterministisch von der KI übernommen.
Grenzen: Online-Matches zählen **nicht** für Trophäen (keine serverseitige Prüfung, Spieler könnten manipulieren). Alle Spieler sollten denselben Browser-Typ nutzen – Gleitkomma-Unterschiede zwischen Browser-Engines können den Lockstep auseinanderlaufen lassen (die Anzeige warnt dann). Das Match läuft mit dem langsamsten Mitspieler.
Relay selbst betreiben: `CF_API_TOKEN=… CF_ACCOUNT_ID=… node brawl/cloudflare/deploy.mjs [workerName] [subdomain]` (Token nur über Umgebungsvariablen, nie ins Repo) und `RELAY` in `brawl/src/net/client.js` anpassen. Tests: `npm run brawl:test` (inkl. Netzcode-Simulation mit Latenz/Austritt/Hänger), `npm run brawl:net` (zwei echte Browser über den Relay).

## Admin
Der Spieler **Avocado3seb** ist Admin: Einstellungen → Spiel → „Admin → Anmelden“ (Spielername muss `Avocado3seb` sein, dazu der Admin-Code – derselbe wie im Vice-City-Spiel; im Quelltext steht nur der SHA-256). Schnellanmeldung per Link `…/brawl/?admin=CODE` (der Code verschwindet sofort aus der Adresszeile). Das Admin-Panel schenkt Münzen/Edelsteine/Power Points, schaltet alle Brawler (Stufe 11), Skins, Emotes, Pins und Titel frei, setzt Trophäen und aktiviert den Battle Pass. Es verändert nur den lokalen Spielstand (alles läuft im Browser) und gibt in Online-Matches keinen Vorteil.

## Ehrlicher Hinweis zum Umfang
Außer dem Online-Mehrspieler läuft alles lokal im Browser. **Globale Ranglisten, echte Freunde/Clans, Konten und Anti-Cheat gibt es nicht wirklich** –
diese Bereiche sind lokal simuliert (Bots, erfundene Spieler) und im Spiel entsprechend gekennzeichnet.

## Aufbau
```
brawl/src/
  sim/        deterministische Simulation (fester Zeitschritt, Seed-RNG, ohne DOM) – Modi, KI, Fähigkeiten, Physik
  render/     three.js: Modelle, Arena, Effekte, Kamera
  data/       Brawler, Arenen, Modi, Meta-Inhalte (Skins, Quests, Pass …), Übersetzungen
  meta/       Speichern (localStorage) und Fortschritt (Belohnungen, Trophäen, Shop …)
  ui/         Menüs (Screens), 3D-Bühne, Stile
  game.js hud.js controls.js audio.js
scripts/      validate.mjs (Daten), metatest.mjs (Profil/Fortschritt), simtest.mjs (alle Modi mit Bots)
tests/        e2e.mjs (Browser-Test gegen den Build)
```

## Entwicklung
```
npm install
npm run dev        # Dev-Server
npm run brawl:test  # Daten-, Meta-, Kampagnen- und Simulationstests (alle 37 Modi)
npm run build
npm run brawl:e2e  # erst "npm run build"; Chromium via Playwright nötig
```
Die GitHub-Action `.github/workflows/deploy.yml` führt Tests, Build und E2E aus und veröffentlicht bei `main` auf GitHub Pages.
