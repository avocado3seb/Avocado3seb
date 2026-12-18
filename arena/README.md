# ✻ AVOCADO ARENA

Schneller Arena-Shooter im Browser (three.js) mit autoritativem Multiplayer – gebaut mit Claude Code.

**Live-Server:** `wss://avocado-arena.brawl-arena-game.workers.dev` (Cloudflare Durable Object, vorkonfiguriert unter *Online → Server*).

## Starten

```bash
cd arena
npm ci
npm run dev        # Spiel auf http://localhost:5174
npm run server     # optional: eigener Multiplayer-Server auf ws://localhost:8787
npm test           # Vitest (Simulation, Meta, Server)
npm run build && npm run e2e   # Browser-Tests (Playwright/Chromium)
```

## Multiplayer – drei Wege

| Weg | Wie | Hinweis |
|---|---|---|
| **Server (empfohlen)** | *Online → Server*: Schnellsuche, Raum erstellen, Raumliste, Code beitreten | Offizieller Server ist eingetragen; eigene Server in *Einstellungen → Netzwerk* |
| **Eigener Server** | `npm run server` oder Docker (`arena/Dockerfile`, Image per GitHub Actions in GHCR) | Node + `ws`, Statusseite `/stats` |
| **Peer-to-Peer** | *Online → P2P*: ein Browser hostet, andere treten per Code bei | nutzt den öffentlichen PeerJS-Broker |

Der Server ist **autoritativ**: Bewegung wird geprüft, Treffer serverseitig mit Lag-Compensation (≤ 300 ms Rewind) ausgewertet, Raten-Limits, Chat-Filter, Kick/Melden, Wiederverbindung innerhalb von 20 s.

## Admin

Der Spielername **Avocado3seb** ist reserviert: Ohne gültigen Schlüssel wird er auf dem Server zu „Spieler“ umbenannt. Admin-Rechte gibt es nur mit dem geheimen Server-Schlüssel (`ADMIN_KEY`, mind. 12 Zeichen; bei Cloudflare als Secret: `wrangler secret put ADMIN_KEY`, beim Node-Server als Umgebungsvariable).

- Schlüssel eintragen: *Einstellungen → Netzwerk → Admin*. Er wird nur an den offiziellen Server und `localhost` gesendet (nie an andere Server oder P2P-Hosts) und nicht in Sicherungsdateien exportiert.
- Im Raum: 🛡-Badge, Admin-Chat, Start/Einstellungen/Kick wie ein Host; im Pause-Menü Stumm/Kick/Bann pro Spieler, Ansage, Match beenden/neu starten/zur Lobby, Heilen, beliebige Waffe.
- **Server-Konsole** (Einstellungen oder Pause-Menü): alle Räume inkl. privater ansehen und schließen, Ansage an alle, Sperrliste verwalten.
- Banns gelten pro Spieler-ID (auf Cloudflare dauerhaft gespeichert, beim Node-Server nur bis zum Neustart). Die ID liegt lokal beim Spieler – wer sie ändert, umgeht einen Bann; das ist ohne Konten nicht zu verhindern.

## Cloudflare-Server selbst ausrollen

```bash
cd arena/cloudflare
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… npx wrangler@4 deploy
```
Danach die URL (`wss://…workers.dev`) in *Einstellungen → Netzwerk* eintragen. Per Actions: Secrets `CLOUDFLARE_API_TOKEN` und `CLOUDFLARE_ACCOUNT_ID` setzen (`arena-worker-deploy.yml`).

## GitHub Actions & Claude

| Workflow | Zweck |
|---|---|
| `arena-ci.yml` | Vitest, Build, Playwright-Browsertests, Screenshots als Artefakt |
| `deploy.yml` | GitHub Pages: Vice City + Arena unter `/arena/` (nur Branch `main`) |
| `arena-server-image.yml` | Docker-Image des Servers nach GHCR |
| `arena-worker-deploy.yml` | Cloudflare-Worker ausrollen |
| `claude.yml` | `@claude` in Issues/PRs (Secret `ANTHROPIC_API_KEY` + Claude GitHub App nötig) |

## Was drin ist

- **18 Waffen** (Gewehre, SMGs, Schrotflinten, Scharfschützen, Pistolen, Nahkampf) mit Rückstoß, Streuung, ADS, Nachladen, Kopftreffer; 486 Waffen-Skins mit Seltenheiten.
- **24 spielbare Karten** (10 Layouts × Themes inkl. Wetter/Tageszeit), Schießstand, Parcours; Navigationsnetz für Bots.
- **15 Match-Modi** (u. a. TDM, FFA, Domination, CTF, Search & Destroy, Gun Game, Wellen-Überleben, Ranked, Wochen-Modus) + Training: Tutorial, Schießstand, Waffen-Testarena, Parcours, Aim-Training (Flick/Tracking/Reflex).
- **Bewegung:** Sprint, Rutschen, Ducken, Springen, Klettern; Maus+Tastatur (frei belegbar), Controller, Touch.
- **Meta:** Level bis 500, Battle Pass (100 Stufen), Shop mit täglicher/wöchentlicher Rotation, Ränge Bronze–Elite mit Platzierungsspielen, Missionen, Erfolge, Titel, Rahmen, 30 Charaktere, Emotes, Kill-Effekte, Events nach Datum.
- **Speichern:** localStorage mit Prüfsumme, 3 rotierende Backups, Export/Import, mehrere Profile, Gast.
- **UI:** HUD, Minimap, Killfeed, Scoreboard, Ping-Markierungen, Emote-Rad, Replay.

## Ehrlicher Stand – Grenzen

- **Karten:** 24 aus 10 Layout-Typen × Themes, keine 30 einzeln handgebauten Karten.
- **Munition:** Reserve ist unendlich (nur Magazin zählt). Kein Motion-Blur.
- **Zuschauen:** nur nach dem eigenen Tod, kein freier Zuschauer-Beitritt.
- **Replay:** nur für die laufende Sitzung (geht beim Neuladen verloren).
- **Bestenliste / Fortschritt / Shop:** lokal auf dem Gerät, ohne Server-Konto – Credits und Freischaltungen sind client-seitig vertrauenswürdig (nicht manipulationssicher). Der Server prüft Spiellogik, nicht das Profil.
- **Battle-Pass-Premium** wird mit Ingame-Credits gekauft, kein Echtgeld. Pass-Kosmetik ist nicht exklusiv.
- **Freunde:** nur lokal gespeicherte Codes, keine Online-Anzeige.
- **Cloudflare-Server:** ein einziger Durable Object hält alle Räume (reicht für kleine bis mittlere Last, skaliert nicht horizontal). P2P-Modus konnte in der Entwicklungsumgebung nicht getestet werden (PeerJS-Broker nicht erreichbar).
- Anti-Cheat: serverseitige Validierung, Raten-Limits, Inaktivitäts-Kick – kein Client-Anti-Cheat.
- Performance headless nur per Software-Rendering geprüft; auf echter GPU nicht gemessen.
