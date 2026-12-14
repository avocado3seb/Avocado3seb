# ULTRA MOTOCROSS SIMULATOR (Browser)

Ein vollständig prozedural erzeugtes 3D-Motocross-Spiel (three.js / WebGL2) – **ohne externe Assets**: Gelände, Strecken, Motorräder, Fahrer, Texturen, Motorsound und Musik entstehen zur Laufzeit.

- **Online spielen:** nach dem Deploy unter `https://<benutzer>.github.io/<repo>/motocross/`
- **Lokal:** `npm install && npm run dev` → <http://localhost:5173/motocross/>
- Empfohlen: aktueller Chrome/Edge/Firefox mit Hardware-Beschleunigung. Die Grafikqualität (Niedrig–Ultra) ist einstellbar, die Auflösung passt sich im Modus „Automatisch“ der Bildrate an.

## Steuerung

| Taste | Funktion |
| --- | --- |
| `W` / `S` | Gas / Bremse (vorn + hinten) |
| `A` `D` oder `←` `→` | Lenken / Schräglage |
| `↑` `↓` | Fahrer vor / zurück (Luft: Nick-Kontrolle; Wheelie / Stoppie) |
| `Leertaste` | Kupplung (ziehen + Gas = Wheelie) |
| `Shift` | nur Hinterradbremse (Slide) |
| `Strg` / `Z` | Vorspannung (Preload) – vor der Kuppe halten, am Absprung loslassen |
| `Q` `E` | Fahrer seitlich verlagern (Luft: Whip / Scrub) · `F` + `A/D`: Trick in der Luft |
| `X` / `Y`, `G` | hoch- / runterschalten, Automatik an/aus |
| `C`, `V` | Kamera (Verfolger, Weit, Helm, Lenker, TV-Regie, Heli) · zurückschauen |
| `R` | zurück auf die Strecke · `M` Weltkarte · `P` Foto-Modus · `L` Licht · `Tab` Wertung · `Esc` Pause |
| `E` | Interaktion an Gebäuden / Events (Garage, Shop, Sponsoren, Renn-Büro, Akademie …) |

Gamepad (Stick, RT/LT, A/B/X/Y, LB/RB) und Touch-Steuerung (erscheint bei der ersten Berührung) werden unterstützt.

## Funktionsumfang

1. **Riesige Open World (8 × 8 km, 10 Regionen):** Sonnental, Nebelforst, Dünenmeer, Kupfercanyon, Eisgipfel, Granitbruch, Salzküste, Moorland, Aschenfeld (Vulkan), Lichterstadt. Über **300 Trails**, **28 Rundstrecken**, **~100 versteckte Sprünge**, Berge, Wälder (instanziert), Wüste, Seen und Meer. Das Gelände wird in LOD-Ringen per Web-Worker gestreamt.
2. **Profi-Rennsystem:** vier Klassen (Anfänger, Amateur, Profi, Elite), acht Meisterschaften mit Rennkalender, Punktewertung, Preisgeldern, Teams, Sponsoren, Lizenzen, Weltrangliste, Streckenrekorden.
3. **Motorradphysik:** Starrkörper mit 6 Freiheitsgraden, Federbeine (Federung/Dämpfung/Anschlag, Zug- und Druckstufe), Reifenmodell mit Schlupf und Reibungskreis, Motor-/Kupplungs-/Getriebemodell, Lastwechsel (Wheelies und Stoppies entstehen physikalisch), Fahrer-Balance, Luftkontrolle, Sturzmodell mit Ragdoll-Fahrer. Fahrhilfen von „Einsteiger“ bis „Simulation“.
4. **Grafik:** PBR-Materialien, prozedurale hochauflösende Boden-Texturen mit Bump-Mapping, Tag-Nacht-Zyklus mit physikalischem Himmel, Wolken, Wetter (Regen, Nebel, Schnee, Sturm), Echtzeit-Schatten, Bloom, optional Ambient Occlusion, Filmlook, Tempo-Unschärfe, Partikel (Staub, Dreck, Funken, Wasser).
5. **Dynamische Strecke:** Reifen formen Spurrinnen, seitliche Aufwürfe (Bermen), Brems- und Beschleunigungswellen; Verdichtung färbt die Ideallinie dunkel. KI-Fahrer verändern die Strecke ebenfalls.
6. **Garage mit 100 Motorrädern:** 10 Marken × 10 Modelle in einer begehbaren Showroom-Halle, Händler (Kaufen/Verkaufen), Werkstatt mit Hebebühne.
7. **Mehrspieler bis 20 Spieler:** Peer-to-Peer über WebRTC (PeerJS), private Lobbys mit Code/Link, „Schnelles Spiel“ (öffentliche Lobby), Meisterschaften, Teamrennen, KI-Auffüllung, Session-Bestenliste. Zum lokalen Testen: `?localnet=1` (mehrere Tabs im selben Browser).
8. **KI:** sechs Fahrstile (Flüssig, Angreifer, Techniker, Springer, Verteidiger, Allrounder), Fähigkeiten, Stärken/Schwächen je Untergrund, Fehlerrate, Start-Können, Ausdauer und vier Rennstrategien.
9. **Foto-Modus:** freie Kamera, Brennweite, Schärfentiefe, Tageszeit, Wetter, Filter, Zeitlupe (auch automatisch in der Luft), Drittel-Raster, PNG-Export.
10. **Replay:** Aufzeichnung aller Fahrer, TV-Regie, Verfolger, Helm, Heli, freie Kamera, Zeitlupe, Rückwärts, Spulen.
11. **Zuschauer:** Tribünen mit animierten Menschen, Flaggen, Banner; Publikum reagiert auf Sprünge, Stürze, Führende; passender Lärm.
12. **Sponsoren:** Verträge mit Zielen (Top-Platzierung, Siege, sauberes Rennen, Sprungweite, Wheelie, Topspeed …), Gehalt, Boni, Fans; Aufkleber auf Bike und Banden.
13. **Streckeneditor:** Kontrollpunkte setzen/verschieben, Hindernisse (Kicker, Table, Double, Triple, Step-Up, Whoops, Rollers, Baumstamm, Drop), Breite/Untergrund/Nacht, Testfahrt, Rennen mit KI, Speichern, Teilen per Code, Mehrspieler-Übertragung.
14. **Rennakademie:** große Trainingsanlage mit Sprungpark, Whoops-Allee, Hindernispark, Kurvenschule, Technikplatz, Sand- und Matschbereichen; 13 Lektionen mit Belohnungen und Lizenz-Voraussetzungen.
15. **Nachtstrecke:** Flutlichtmasten mit echten Scheinwerfern (Licht-Pool), Lichtkegel, beleuchtete Tribünen, dunkle Umgebung, Sterne.
16. **Bodenarten:** 12 Untergründe (Gras, Festgefahren, Locker, Schlamm, Sand, Schotter, Fels, Schnee, Asphalt, Asche, Lehm, Wasser) mit eigenem Grip, Rollwiderstand, Spuren, Staub; Reifenwahl und Wetter wirken auf den Grip.
17. **Karriere:** Anfänger → Amateur → Profi → Elite mit Lizenzprüfungen, Fortschritt (XP/Level/Fans), Speicherstand.
18. **Wartung:** Verschleiß (Reifen, Bremsen, Motor, Fahrwerk, Kette, Filter), Prüfen mit Kamerafahrt, Waschen mit Hochdruckreiniger (Schmutz pro Bauteil), Fahrwerks-Klicks, Getriebe-Ritzel.
19. **Lebendige Welt:** NPC-Fahrer auf Trails, Camps mit Shops/Waschplätzen/Passanten, Events (Zeitfahren, Bergsprint, Trail-Rennen), Weltkarte mit Schnellreise, Aussichtspunkte, versteckte Sprünge.
20. **Fortschritt:** Autosave (localStorage), Export/Import des Spielstands, Leistungs-Auto-Anpassung.

## Technik

- `motocross/src/world.js`, `worldgen.js`, `circuits.js`: Höhenfeld, Regionen, Pfade, Sprünge, Strecken (reine Funktionen, laufen im Hauptthread **und** im Worker).
- `chunkgen.js`, `terrainWorker.js`, `terrain.js`: LOD-Chunks (4 Ebenen) mit Splat-Shader, Spurverformung (`deform.js`), Vegetation (`veg.js`).
- `physics.js`, `bikeModel.js`, `rider.js`, `entity.js`, `ai.js`, `track.js`: Motorrad, Fahrer, KI.
- `mod_*.js`: Rennen, Karriere, Garage, Editor, Akademie, Welt, Foto, Replay, Mehrspieler (werden über `import.meta.glob` geladen).

Tests (Node): `node` kann `worldgen.js`, `physics.js`, `ai.js` direkt importieren – so lassen sich Physik und KI ohne Browser prüfen.

## Hinweise & Grenzen

- Die Grafik ist prozedural (keine Foto-Texturen/Modelle) – „ultrarealistisch“ im Rahmen von WebGL ohne Asset-Dateien: PBR, Schatten, Nebel, Wetter und Nachbearbeitung, aber keine gescannten Assets.
- Die Mehrspieler-Verbindung nutzt den öffentlichen PeerJS-Vermittlungsserver; Spieldaten laufen direkt zwischen den Browsern. Globale Bestenlisten würden einen eigenen Server benötigen – daher sind Bestenlisten lokal (Strecken-Rekorde) und je Lobby-Sitzung.
- Online-Fahrer kollidieren nicht miteinander (Geister-Kollisionen), um Latenzprobleme zu vermeiden.


## Neu in Phase 2
- **Konto-Login** (Name + Passwort, lokal im Browser, Passwort nur als PBKDF2-Hash; je Konto ein Spielstand).
- **101 Strecken**: 100 Rundkurse (Sand, Schlamm, Wald, Berg, Wüste, Schnee, Nacht, Indoor-Arenen, Training) + **ULTRA SPEEDWAY** (~8,4 km), freigeschaltet durch den **Garage-Ausbau** (6 Stufen, sichtbare HQ-Gebäude).
- **Wetter**: Regen, Starkregen, Gewitter (Blitz/Donner), Nebel, Schnee, Sandsturm, Wind, Pfützen, dynamischer Wechsel.
- **Modi**: Karriere, Freie Fahrt, Zeitfahren mit Geist, Schnelles Rennen, Turniere, Saison (wöchentliche Events), Herausforderungen, Stunt-Modus, Training, Editor, Foto, Online (öffentlich/privat/Turnier/Team, Passwort, Freunde).
- **Tuning**: Teile-Stufen (an Garage gekoppelt), Fahrwerk, Ritzel, ECU-Mappings, Dyno-Diagramm.
- **Look**: Filmgrading, Sonnenglanz, goldene Stunde, texturierte Fahrer-Ausrüstung, PBR-Bike-Materialien, Kino-Zieleinfahrt + Siegerehrung.
- **CI/CD (GitHub Actions)**: `.github/workflows/ci.yml` – Unit-Tests, Build, Browser-Smoketest (Playwright), Deploy auf GitHub Pages (main/Tags), Release-ZIP bei Tags `v*`. Lokal: `npm test`.

## Neu in Phase 3
- **Realistischere Physik**: Luftwiderstand (CdA 0,55 m²), leichtere Kurbelwellen-Trägheit, Drehmomentkurven mit fahrbarem Drehmoment untenrum, Kupplung greift passend zum Drehmomentband, Automatikgetriebe schaltet nach Fahrgeschwindigkeit (kein Hochschalten bei durchdrehendem Rad, kein Pendeln). Richtwerte auf Hartboden: 450er 0–50 km/h ≈ 2,0 s, 0–100 ≈ 4,9 s.
- **Hügelige Landschaft** im Sonnental und Nebelforst.
- **5 Städte**: Lichterstadt Downtown (Hochhäuser mit Glasfassaden), Sonnenstadt, Hafenstadt Salzbucht, Copper Springs (Western), Tannhausen (Fachwerkdorf) – Straßenraster, Gehwege, Fassaden mit nachts beleuchteten Fenstern, Satteldächer, Laternen mit Lichtkegeln, Alleebäume, Läden, Brunnenplatz.
- **Schnellerer Start**: Der Ladebildschirm wartet nur noch auf das Gelände direkt am Startpunkt.
