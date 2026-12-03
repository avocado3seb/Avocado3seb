# Drittkomponenten und Lizenzen

NEXUS PROXY bindet zur Laufzeit nur wenige Pakete ein; Schriften und Icons sind als Dateien im Repository enthalten.

## Laufzeit-Abhängigkeiten (npm)

| Paket | Zweck | Lizenz |
|---|---|---|
| express | HTTP-Server | MIT |
| compression | Antwort-Kompression | MIT |
| parse5 | HTML5-Parser für die Bereinigung | MIT |
| zod | Eingabe-Validierung | MIT |

Die vollständigen Lizenztexte liegen im jeweiligen Paket unter `node_modules/<paket>/LICENSE`.

## In `public/` ausgelieferte Dateien

| Komponente | Datei(en) | Lizenz |
|---|---|---|
| **Inter** (Variable) © The Inter Project Authors | `public/fonts/inter-*.woff2` | SIL Open Font License 1.1 |
| **Space Grotesk** (Variable) © The Space Grotesk Project Authors | `public/fonts/space-grotesk-*.woff2` | SIL Open Font License 1.1 |
| **Feather Icons** © Cole Bemis | Pfade in `public/js/lib/icons.js` (erzeugt von `server/scripts/build-assets.js`) | MIT |

Die Schriften stammen aus den npm-Paketen `@fontsource-variable/inter` und `@fontsource-variable/space-grotesk`,
die Icons aus `feather-icons`. Die Lizenztexte stehen in den jeweiligen Paketen unter `node_modules/`
(`LICENSE`). Die SIL Open Font License erlaubt die Weitergabe und Einbettung der Schriften, solange Lizenzhinweis
und Urheberrechtsvermerk erhalten bleiben; die Schriften dürfen nicht allein verkauft werden.

## Entwicklungswerkzeuge (nicht Teil der Auslieferung)

`server/scripts/build-icons.js` nutzt optional Playwright, um die PNG-Icons aus dem Logo zu rendern.
