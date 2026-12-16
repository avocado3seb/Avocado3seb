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

## Ehrlicher Hinweis zum Umfang
Das Spiel ist eine statische Seite ohne Server. **Online-Mehrspieler, globale Ranglisten, echte Freunde/Clans, Konten und Anti-Cheat gibt es daher nicht wirklich** –
diese Bereiche sind lokal simuliert (Bots, erfundene Spieler) und im Spiel entsprechend gekennzeichnet. Private „Raumcodes“ erzeugen deterministisch dieselbe Karte/denselben Seed für alle, die den Code eingeben.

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
npm test           # Daten-, Meta- und Simulationstests (alle 37 Modi)
npm run build
npm run e2e        # baut vorher nicht; erst "npm run build", Chromium via Playwright nötig
```
Die GitHub-Action `.github/workflows/deploy.yml` führt Tests, Build und E2E aus und veröffentlicht bei `main` auf GitHub Pages.
