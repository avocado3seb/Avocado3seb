# NEXUS PROXY – Version 1.0 · Ultimate Edition

Eine selbst betreibbare Proxy-Browser-Plattform: Webseiten werden **serverseitig** abgerufen,
bereinigt und in einer modernen Oberfläche mit Tabs, Favoriten, Verlauf und Statistiken angezeigt.
Nur Seiten, die die Administration ausdrücklich freigegeben hat (Whitelist), werden geladen.

- **Backend:** Node.js ≥ 22.13, Express 5, eingebaute SQLite-Datenbank (`node:sqlite`), parse5, zod
- **Frontend:** Vanilla-ES-Module, keine Build-Pipeline, keine externen Dienste, strikte CSP
- **Laufzeit-Abhängigkeiten:** nur 4 npm-Pakete (`express`, `compression`, `parse5`, `zod`)

> **Wichtig, bevor du startest:** NEXUS PROXY ist ein *kuratierter, skriptfreier Lese-Browser* –
> kein VPN, kein Anonymisierungsdienst und kein offener Proxy. Was das konkret bedeutet,
> steht im Abschnitt [Ehrliche Grenzen](#ehrliche-grenzen).

---

## Schnellstart (lokal)

Voraussetzung: **Node.js 22.13 oder neuer** (`node -v`).

```bash
cd nexus-proxy
npm install            # installiert die Abhängigkeiten
npm start              # startet den Server auf http://localhost:3000
```

Dann `http://localhost:3000` öffnen und ein Konto registrieren. Es gibt keine Standard-Passwörter.

### Administrator anlegen

Die Administration (Whitelist, Postfach, Benutzer, Wartungsmodus) ist nur für Admin-Konten sichtbar.
Ein Admin wird per Kommandozeile angelegt – direkt auf der Datenbank, ohne offene Hintertür:

```bash
npm run admin -- create meinname            # Passwort wird erzeugt und einmalig angezeigt
npm run admin -- create-user alice        # normales Konto (nützlich bei NEXUS_REGISTRATION=closed)
npm run admin -- promote benutzername       # bestehendes Konto zum Admin machen
npm run admin -- reset-password benutzername
npm run admin -- list
```

### Entwicklungsmodus und Tests

```bash
npm run dev            # Neustart bei Änderungen
npm test               # 82 Tests (Unit, API, Proxy, SSRF, Frontend-Konsistenz)
```

---

## Veröffentlichen (kurz)

Ausführlich in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Der kürzeste Weg mit automatischem HTTPS:

```bash
cp .env.example .env
# .env anpassen: NEXUS_PUBLIC_URL, NEXUS_SECRET (openssl rand -hex 32), NEXUS_OPERATOR_*
echo "NEXUS_DOMAIN=proxy.deine-domain.de" >> .env
docker compose up -d --build
docker compose exec nexus node server/scripts/admin.js create meinname
```

`docker-compose.yml` startet NEXUS PROXY zusammen mit **Caddy**, der das Zertifikat bei Let's Encrypt
besorgt. Ohne Docker: `NODE_ENV=production npm start` hinter einem beliebigen Reverse-Proxy mit HTTPS
(nginx, Caddy, Traefik, Plattform-Router) – Details in der Deployment-Anleitung.

**Vor dem öffentlichen Betrieb zwingend:**

1. `NEXUS_SECRET` setzen (32+ Zeichen, zufällig) – sonst verfallen Proxy-Tickets bei jedem Neustart.
2. `NEXUS_PUBLIC_URL` auf die `https://`-Adresse setzen.
3. `NEXUS_OPERATOR_NAME`, `…_ADDRESS`, `…_EMAIL` ausfüllen. Impressum und Datenschutzerklärung
   werden daraus erzeugt; solange die Angaben fehlen, zeigen die Seiten einen deutlichen Hinweis.
   **Die Texte sind eine Vorlage und keine Rechtsberatung** – bitte rechtlich prüfen lassen.
4. Ein Admin-Konto anlegen und die Whitelist nach deinem Bedarf anpassen.

---

## Funktionsumfang

| Bereich | Was drin ist |
|---|---|
| **Design** | Dunkles, futuristisches Design (Schwarz/Dunkelblau/Violett), Glas-Effekte, animierter Hintergrund, leuchtende Buttons, Logo; vier Farbwelten (Nexus, Aurora, Sunset, Matrix) mit Dunkel/Hell/Auto; responsiv für PC, Tablet, Smartphone; `prefers-reduced-motion` wird respektiert |
| **Startseite** | Große Suche, Begrüßung, Suchmaschinen-Auswahl, beliebte Seiten, Favoriten, zuletzt besucht, persönliches Dashboard, Schnellzugriffe, Ladeanzeigen |
| **Intelligente Suche** | Erkennt URL vs. Suchbegriff, Autovervollständigung (Favoriten, Verlauf, freigegebene Seiten, optional Vorschläge der Suchmaschine), Suchverlauf, mehrere Suchmaschinen, Tastenkürzel (`/`, Strg/Cmd + K, Alt + ←/→ …), verständliche Fehler |
| **Proxy** | Serverseitiger Abruf, Whitelist, HTTPS-Aufwertung, SSRF-/Intranet-Schutz, Blockliste, Zeit- und Größenlimits, sichere Weiterleitungen, Fehlerseiten |
| **Konten** | Registrierung, Anmeldung, Abmeldung, Anzeigename, Avatar (wird im Browser auf 256 × 256 zugeschnitten), Einstellungen, Passwort ändern, Sitzungen verwalten, Datenexport, Konto löschen |
| **Favoriten** | Anlegen, Umbenennen, Löschen (mit Rückgängig), Sortieren (Drag & Drop **und** Tastatur/Menü), Kategorien, Suche, dauerhaft gespeichert |
| **Browser** | Tabs, Zurück/Vor, Neu laden, Startseite, Fortschrittsbalken, Verlauf, Lesezeichen, Seiten „für später“ speichern mit Notiz |
| **Einstellungen** | Dunkel/Hell/Auto, Farbwelten, Sprache (Deutsch/Englisch), Standard-Suchmaschine, Animationen, Datenschutz (Verlauf/Suchverlauf/Statistik an- und abschaltbar) |
| **Statistik** | Aufrufe, Nutzung, Ladezeiten (p50/p95), Kategorien, Tageszeiten, Serie; Diagramm *und* Tabellenansicht, Zeiträume 7/30/90/365 Tage |
| **Sicherheit** | Siehe [`docs/SECURITY.md`](docs/SECURITY.md) |
| **Mobil** | Touch-Bedienung, untere Navigation, Menü, angepasste Diagramme |
| **Extras** | Fehlerseiten, Wartungsmodus, Kontakt, Hilfe-Center, FAQ, Impressum, Datenschutz, Feedback, Versionsanzeige, Freigabe-Anfragen für neue Domains |
| **Administration** | Whitelist verwalten, Postfach (Kontakt/Feedback/Anfragen), Benutzer sperren, Wartungsmodus, Protokoll, Systemkennzahlen |

---

## Wie es funktioniert

```
Browser ──► /p/<ticket>/https/example.org/seite ──► NEXUS-Server ──► Zielseite
              (nur Whitelist, nur HTTPS)         (SSRF-Schutz, Limits,
                                                  Bereinigung, Umschreiben)
```

1. Die App holt sich für die angemeldete Sitzung ein **Ticket** (HMAC-signiert, 12 h gültig).
2. Das Ticket steckt im Pfad der Proxy-URL; Cookies oder Header sind für den Proxy nicht nötig.
3. Der Server prüft Whitelist und Blockliste, löst den Host auf und lässt nur **öffentliche IP-Adressen** zu
   (der Check passiert direkt beim Verbindungsaufbau – DNS-Rebinding wird so ausgeschlossen).
4. Die Antwort wird mit einem HTML5-Parser bereinigt (Skripte, iFrames, Objekte, Event-Handler werden entfernt),
   alle Links, Bilder und Stylesheets werden auf den Proxy umgeschrieben und mit strenger CSP ausgeliefert.

Mehr dazu in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Konfiguration

Alle Einstellungen laufen über Umgebungsvariablen oder eine `.env`-Datei (Vorlage: `.env.example`).

| Variable | Standard | Bedeutung |
|---|---|---|
| `NODE_ENV` | `development` | `production` aktiviert Secure-Cookies (`__Host-`), HSTS und strengere Standardwerte |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Netzwerk-Adresse des Servers |
| `NEXUS_PUBLIC_URL` | – | Öffentliche Basis-URL (`https://…`) |
| `NEXUS_SECRET` | zufällig pro Start | **Pflicht in Produktion**, 32+ Zeichen; signiert Tickets und CSRF-Tokens |
| `NEXUS_DATA_DIR` | `./data` | Ordner der SQLite-Datenbank (persistent sichern!) |
| `NEXUS_TRUST_PROXY` | `1` (Produktion) / `0` | Anzahl vertrauenswürdiger Reverse-Proxy-Hops |
| `NEXUS_FORCE_HTTPS` | `0` | HTTP → HTTPS umleiten (hinter Proxy mit `X-Forwarded-Proto`) |
| `NEXUS_REGISTRATION` | `open` | `closed` schließt die Registrierung |
| `NEXUS_MAINTENANCE` | `0` | Wartungsmodus von außen erzwingen |
| `NEXUS_TLS_KEY` / `NEXUS_TLS_CERT` | – | Pfade, falls Node selbst TLS terminieren soll |
| `NEXUS_UPSTREAM_TIMEOUT_MS` | `15000` | Zeitlimit je Verbindung zur Zielseite |
| `NEXUS_TOTAL_TIMEOUT_MS` | `30000` | Gesamtdauer je Abruf |
| `NEXUS_MAX_HTML_BYTES` | `5242880` | Größenlimit für HTML (nach Dekompression) |
| `NEXUS_MAX_CSS_BYTES` | `2097152` | Größenlimit für CSS |
| `NEXUS_MAX_ASSET_BYTES` | `15728640` | Größenlimit für Bilder/Schriften |
| `NEXUS_MAX_MEDIA_BYTES` | `62914560` | Größenlimit für Audio/Video |
| `NEXUS_TICKET_TTL` | `43200` | Gültigkeit der Proxy-Tickets in Sekunden |
| `NEXUS_OPERATOR_NAME/ADDRESS/EMAIL/PHONE/EXTRA` | – | Betreiberangaben für Impressum und Datenschutz |
| `NEXUS_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |

---

## Projektstruktur

```
nexus-proxy/
├── server/
│   ├── index.js            Einstieg (HTTP/HTTPS, Shutdown, Housekeeping)
│   ├── app.js              Express-App, Routen, Wartungsmodus, Fehlerbehandlung
│   ├── config.js           Konfiguration aus Umgebungsvariablen
│   ├── config/             Standard-Whitelist (29 Seiten) und Blockliste
│   ├── db/                 SQLite-Zugriff und Migrationen
│   ├── proxy/              Whitelist, SSRF-Schutz, Abruf, HTML/CSS-Umschreiben, Tickets
│   ├── routes/             REST-API (auth, users, favorites, history, stats, admin, …)
│   ├── middleware/         Sicherheits-Header, Sitzungen, CSRF
│   ├── lib/                Krypto, Passwörter, Rate-Limits, Validierung, Logger
│   └── scripts/            admin.js (CLI), build-assets.js, build-icons.js
├── public/                 Frontend (ES-Module, CSS, Schriften, Icons, Manifest)
│   ├── js/views/           Ansichten (Start, Browser, Favoriten, Statistik, Admin, …)
│   ├── js/i18n/            Deutsch und Englisch
│   └── js/shared/          Code, der von Server und Client geteilt wird
├── test/                   Node-Test-Runner (Unit, API, Proxy, Frontend)
├── docs/                   Architektur, Deployment, Sicherheit
├── Dockerfile · docker-compose.yml · Caddyfile
└── THIRD_PARTY.md          Lizenzen eingebundener Schriften und Icons
```

---

## Ehrliche Grenzen

Damit niemand etwas Falsches erwartet:

- **Skripte werden absichtlich entfernt.** Das macht die Plattform sicher, aber stark JavaScript-abhängige Seiten
  (Web-Apps, Single-Page-Anwendungen, Video-Player, Cookie-Banner-Zwang) erscheinen unvollständig oder leer.
  Artikel, Dokumentationen, Wikis, Nachrichten- und Wissensseiten funktionieren am besten.
- **Nur lesend (GET).** Formulare mit GET (z. B. Suchfelder) funktionieren; POST-Formulare, Logins und Warenkörbe
  fremder Seiten nicht. Die Plattform leitet keine Cookies der Zielseiten weiter.
- **Nur freigegebene Domains.** Das ist gewollt (Schutz und Kontrolle), bedeutet aber: Eine neue Seite muss erst
  von der Administration freigegeben werden. Nutzer können über „Seite vorschlagen“ eine Freigabe anfragen.
- **Kein Anonymisierungsdienst.** Der Betreiber des Servers sieht, welche Seiten abgerufen werden
  (er kann das protokollieren). Zielseiten sehen die IP des Servers, nicht die der Nutzer – das ist aber kein
  Schutz vor dem Betreiber. Wer Anonymität braucht, nutzt dafür geeignete Werkzeuge.
- **Rechtstexte sind Vorlagen.** Impressum und Datenschutz müssen vom Betreiber geprüft und ergänzt werden.
- **Das Browser-Design wurde mit der enthaltenen Test-Suite und einem echten Chromium geprüft** (Registrierung bis
  Administration, Desktop/Tablet/Mobil, Dunkel/Hell, Deutsch/Englisch). Der Abruf *echter* Internetseiten
  konnte in der Entwicklungsumgebung nicht getestet werden (kein Internetzugang); die Proxy-Engine wurde stattdessen
  gegen lokale Test-Server und die Test-Suite geprüft. Bitte nach dem ersten Deployment einige Whitelist-Seiten
  durchklicken.
- **Docker-Dateien** (Dockerfile, Compose, Caddy) wurden in der Entwicklungsumgebung nicht gebaut; sie folgen den
  üblichen Mustern, sollten aber beim ersten Einsatz einmal durchlaufen werden.
- **Eine einzelne SQLite-Datei** reicht für Hunderte gleichzeitiger Nutzer. Für horizontale Skalierung über
  mehrere Server müsste die Datenbankschicht ausgetauscht werden.

---

## Lizenzen von Drittkomponenten

Siehe [`THIRD_PARTY.md`](THIRD_PARTY.md).
