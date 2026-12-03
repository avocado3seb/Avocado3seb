# Architektur

NEXUS PROXY besteht aus **einem** Node.js-Prozess, der drei Dinge ausliefert:

1. die **Single-Page-Oberfläche** (`public/`, statische Dateien),
2. eine **REST-API** unter `/api/*` (Konten, Favoriten, Verlauf, Statistik, Administration, …),
3. die **Proxy-Engine** unter `/p/*`, die freigegebene Webseiten abruft und bereinigt.

Daten liegen in einer einzigen SQLite-Datei (`$NEXUS_DATA_DIR/nexus.sqlite`, Modul `node:sqlite`).
Es gibt keine Build-Pipeline: Server und Frontend laufen so, wie sie im Repository stehen.

## Verzeichnisse

| Pfad | Inhalt |
|---|---|
| `server/index.js` | Startpunkt: HTTP/HTTPS-Server, geordnetes Herunterfahren, stündliches Aufräumen |
| `server/app.js` | `createApp()` – Express-Verkabelung; wird auch von den Tests genutzt |
| `server/config.js` | Konfiguration aus Umgebungsvariablen (+ optionaler `.env`) |
| `server/db/` | `Db`-Hülle um `node:sqlite`, Migrationen (versioniert) |
| `server/routes/` | API-Router je Fachbereich |
| `server/middleware/` | Sicherheits-Header, Sitzungen, CSRF, Rollenprüfung |
| `server/proxy/` | Whitelist, Blockliste, SSRF-Schutz, Abruf, HTML-/CSS-Umschreiben, Tickets, Fehlerseiten |
| `server/lib/` | Passwort-Hashing, Rate-Limiter, Validierung (zod), Logger, Einstellungs-Schema |
| `server/scripts/` | `admin.js` (CLI), `build-assets.js` (Feather-Icons → `icons.js`), `build-icons.js` (PNG-Icons) |
| `public/js/` | Frontend: Router, Shell, Ansichten, Komponenten, i18n, Diagramme |
| `public/js/shared/` | Code, den Server **und** Client importieren (Routen-Tabelle, Suchmaschinen, Omnibox-Logik, Kategorien) |

## Anfrage-Wege

### Oberfläche

Jede nicht-API-Route liefert dieselbe `index.html` (History-API-Routing). Die Routen-Tabelle
`public/js/routes.js` wird vom Server mitbenutzt: Er antwortet bei unbekannten Pfaden mit echtem
`404`. Im Wartungsmodus antworten API und Proxy für normale Nutzer mit `503 MAINTENANCE`; die Oberfläche zeigt dann die Wartungsseite.
Ansichten werden lazy per `import()` geladen und exportieren `mount(container, ctx)`; der Browser-Tab-Bereich
bleibt beim Seitenwechsel bestehen, damit geladene Seiten nicht verloren gehen.

### API

`/api/*` → Rate-Limit → Sitzung lesen → CSRF-Prüfung (schreibende Methoden) → Router.
Fehler werden zentral in `AppError` (HTTP-Status + stabiler Code + deutsche Meldung) übersetzt; die
Oberfläche übersetzt die Codes anhand von `err.*`-Schlüsseln in die gewählte Sprache.

### Proxy

```
GET /p/<ticket>/<scheme>/<host[:port]>/<pfad>?<query>
```

1. **Ticket prüfen** (`<payload>.<hmac>`: Nutzer-ID, Ablaufzeit und Sprache, mit `NEXUS_SECRET` per HMAC-SHA-256 signiert, Standard 12 h gültig). Das Ticket erlaubt Seiten im `sandbox`-iFrame (ohne Cookies) den Abruf, ohne dass eine Sitzung nötig ist.
2. **Whitelist** prüfen (Domain bzw. Subdomain freigegeben und aktiviert), **Blockliste** prüfen
   (Werbe-/Tracking-Domains).
3. **HTTP → HTTPS aufwerten** (ein angegebener HTTP-Port entfällt); Ziel wird per `guardedLookup` aufgelöst, der **nur öffentliche
   IP-Adressen** zulässt. Der Check findet im Verbindungsaufbau statt, nicht davor (kein DNS-Rebinding).
4. **Abruf** ohne Cookies, Referer, Client-IP; **keine** automatischen Weiterleitungen – jede
   Station geht erneut durch den Proxy; Zeitlimits und Größenlimits (nach Dekompression).
5. **Umschreiben**
   - HTML: HTML5-Parser (`parse5`) → Skripte, iFrames, Objekte, `base`, Event-Handler, `javascript:`-URLs
     entfernen; Links/Bilder/Stylesheets/Formular-Ziele auf `/p/<ticket>/…` umschreiben; Formulare auf GET beschränken.
   - CSS: `url()` und `@import` umschreiben.
   - Sonstiges (Bilder, Schriften, Medien): durchreichen mit passender Kategorie-Obergrenze.
6. **Ausliefern** mit eigener, strenger CSP (`sandbox`, Nonce für das **eigene** Laufzeit-Skript) und
   `Referrer-Policy: no-referrer`.
7. Das eingefügte **Laufzeit-Skript** (`runtime.client.js`) meldet per `postMessage` Titel, URL und
   Navigationsereignisse an die Oberfläche (für Tab-Titel, Verlauf, Zurück/Vor) – es ist das einzige Skript im Dokument.

### Browser-Bereich

Die Oberfläche lädt die Proxy-Seite in ein `iframe` mit `sandbox="allow-scripts allow-forms"` – ohne `allow-same-origin`, die Seite hat also einen
opaken Ursprung und keinen Zugriff auf Cookies oder Daten der App. Tabs, Verlauf je Tab und Fortschrittsbalken liegen im Frontend;
der Tab-Zustand wird im `localStorage` des Browsers (je Konto-ID) gehalten und beim nächsten Besuch wiederhergestellt.

## Datenmodell (SQLite)

| Tabelle | Zweck |
|---|---|
| `users` | Konto, Rolle (`user`/`admin`), Status, Einstellungen (JSON), scrypt-Hash, Avatar |
| `sessions` | gehashte Sitzungs-Tokens, Ablauf, User-Agent (keine IP) |
| `allowed_domains` | freigegebene Domains (Label, Kategorie, Start-URL, Flags) |
| `favorites`, `categories` | Favoriten und Favoriten-Kategorien |
| `saved_pages` | „Für später“ gespeicherte Seiten mit Notiz |
| `history`, `search_history` | Besuchsverlauf, Suchverlauf (je Nutzer abschaltbar) |
| `page_views` | Messwerte für die Statistik (Zeit, Host, Kategorie, Ladezeit, Bytes) |
| `messages` | Postfach: Kontakt, Feedback, Freigabe-Anfragen |
| `settings_kv`, `audit_log` | Systemeinstellungen (z. B. Wartungsmodus) und Admin-Protokoll |
| `schema_migrations` | Stand der Datenbank-Migrationen |

Schemaänderungen laufen über `server/db/migrations.js`; beim Start werden fehlende Migrationen automatisch
eingespielt. Ein stündliches Aufräumen entfernt abgelaufene Sitzungen sowie Messwerte und Protokolleinträge, die älter als 400 Tage sind.

## Frontend-Konventionen

- **Kein `innerHTML`.** DOM wird mit dem Helfer `h(tag, props, ...children)` gebaut. Für Kinder, die `null`
  sein können, `fill(parent, ...children)` verwenden (natives `Element.append(null)` schreibt den Text „null“).
  Beides wird von `test/frontend.test.js` geprüft.
- **i18n:** `public/js/i18n/{de,en}/*.js`, zusammengeführt in `de.js`/`en.js`. Ein Test stellt sicher, dass beide
  Sprachen dieselben Schlüssel haben und jeder im Code verwendete Schlüssel existiert.
- **Themes:** CSS-Variablen in `tokens.css`; Farbwelt per `data-theme`, Modus per `data-mode`.
  Diagrammfarben stammen aus einer validierten, farbfehlsichtigkeits-geprüften Palette.
- **Icons:** Feather-Pfade werden von `server/scripts/build-assets.js` in `public/js/lib/icons.js` erzeugt;
  nur tatsächlich genutzte Icons werden aufgenommen.
- **Strikte CSP:** keine Inline-Skripte, keine Inline-Event-Handler, keine externen Ressourcen.

## Tests

`npm test` (Node-Test-Runner, 82 Tests, ~15 s):

| Datei | Prüft |
|---|---|
| `test/unit.test.js` | Passwörter, Tickets, SSRF-Funktionen, Limiter, Einstellungen, URL-Umschreiben |
| `test/api.test.js` | Registrierung, Login, CSRF, Favoriten, Verlauf, Statistik, Admin, Wartungsmodus, Rate-Limits |
| `test/proxy.test.js` | Whitelist, SSRF (Loopback/Privat/Link-Local/Rebinding), Weiterleitungen, Limits, Bereinigung, CSP |
| `test/frontend.test.js` | i18n-Parität, Icons, Routen→Ansichten, Syntax, CSP-Hygiene, kein `innerHTML` |

Der Proxy wird gegen lokale Test-Server geprüft (nur im Test-Modus sind Einzel-Label-Hosts wie `localhost` erlaubt;
im Produktionsstart ist dieser Modus nicht erreichbar).
