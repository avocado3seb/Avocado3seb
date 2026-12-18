# Ultra Motocross Simulator

3D-Motocross im Browser: eigene WebGL-Engine (ohne Bibliotheken), 100 Bikes, 100 Strecken, Wetter, Karriere, Garage, Editoren.
Das Spiel ist **eine einzige HTML-Datei**.

**Online:** `<Seiten-Adresse>/ultra-motocross/` (nach dem Deploy auf `main`).

## Lokal
```
node ultra-motocross/build.js            # erzeugt ultra-motocross/dist/index.html
node ultra-motocross/build.js <ordner>   # oder in einen anderen Ordner
node ultra-motocross/test/sim.js         # Physik-/KI-Test ohne Grafik
```

## GitHub Actions
`.github/workflows/ultra-motocross.yml` baut und testet das Spiel bei jeder Änderung in `ultra-motocross/`.
Auf `main` wird `public/ultra-motocross/index.html` aktualisiert und der Seiten-Deploy angestoßen.
Die Vice-City- und Coaster-Workflows bleiben unverändert.

## Aufbau
`src/00_core.js … 99_main.js` werden in Dateinamen-Reihenfolge zusammengefügt; `src/style.css` und `src/template.html` ergeben die Seite.

## Steuerung
W/↑ Gas · S/↓ Bremse · A/D Lenken · Q/E (oder Shift/Strg) Gewicht verlagern · Leertaste Hop · R Respawn · C Kamera · F Foto · T Zeitlupe · X Wiederholung · Esc Pause. Am Handy: Touch-Buttons (Querformat) oder Gamepad.
