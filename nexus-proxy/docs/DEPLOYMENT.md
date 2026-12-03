# Veröffentlichen (Deployment)

NEXUS PROXY ist ein einzelner Node.js-Prozess mit einer SQLite-Datei. Du brauchst:

- einen Server/Dienst, auf dem **Node.js ≥ 22.13** läuft (oder Docker),
- **HTTPS** vor der Anwendung (ohne HTTPS funktionieren die sicheren Cookies der Produktionsbetriebsart nicht),
- einen **persistenten Ordner** für die Datenbank (`NEXUS_DATA_DIR`),
- eine Domain, die auf den Server zeigt.

> Die Anwendung ruft fremde Webseiten ab. Betreibe sie deshalb nicht in einem Netz mit sensiblen internen Diensten
> ohne Netzwerkregeln: Der SSRF-Schutz blockiert private Adressbereiche, ersetzt aber keine Firewall.

## Checkliste vor dem Start

| | |
|---|---|
| ☐ | `NODE_ENV=production` |
| ☐ | `NEXUS_SECRET` – 32+ zufällige Zeichen (`openssl rand -hex 32`), dauerhaft gleich halten |
| ☐ | `NEXUS_PUBLIC_URL=https://deine-domain.de` |
| ☐ | `NEXUS_OPERATOR_NAME`, `NEXUS_OPERATOR_ADDRESS`, `NEXUS_OPERATOR_EMAIL` ausgefüllt (Impressum/Datenschutz) |
| ☐ | `NEXUS_TRUST_PROXY` passend zur Zahl der Reverse-Proxys davor (Standard in Produktion: `1`) |
| ☐ | `NEXUS_FORCE_HTTPS=1`, wenn der Proxy `X-Forwarded-Proto` setzt |
| ☐ | Ein Admin-Konto angelegt (`npm run admin -- create <name>`) |
| ☐ | Backup für `NEXUS_DATA_DIR` eingerichtet |
| ☐ | Impressum und Datenschutzerklärung rechtlich geprüft |

Beim Start warnt der Server im Log, wenn `NEXUS_SECRET`, `NEXUS_PUBLIC_URL` oder die Betreiberangaben fehlen.

---

## Variante A – Docker Compose mit Caddy (empfohlen)

Caddy besorgt und erneuert das Zertifikat automatisch.

```bash
git clone <dein-repository> && cd <repository>/nexus-proxy
cp .env.example .env
```

In `.env` setzen (Beispiel):

```ini
NODE_ENV=production
NEXUS_PUBLIC_URL=https://proxy.deine-domain.de
NEXUS_DOMAIN=proxy.deine-domain.de
NEXUS_SECRET=<Ausgabe von: openssl rand -hex 32>
NEXUS_OPERATOR_NAME=Max Mustermann
NEXUS_OPERATOR_ADDRESS=Musterstraße 1, 12345 Musterstadt
NEXUS_OPERATOR_EMAIL=kontakt@deine-domain.de
```

DNS: A-/AAAA-Eintrag auf den Server, Ports **80** und **443** erreichbar.

```bash
docker compose up -d --build
docker compose logs -f nexus
docker compose exec nexus node server/scripts/admin.js create meinname
```

Daten liegen im Volume `nexus-data`, Zertifikate im Volume `caddy-data`.

**Update:** `git pull && docker compose up -d --build` (Datenbank-Migrationen laufen beim Start automatisch).

## Variante B – eigener Linux-Server ohne Docker

```bash
# Node 22 installieren (z. B. über nodesource oder nvm), dann:
git clone <dein-repository> && cd <repository>/nexus-proxy
npm ci --omit=dev
cp .env.example .env && nano .env
NODE_ENV=production node server/index.js     # Test
```

**systemd** (`/etc/systemd/system/nexus-proxy.service`):

```ini
[Unit]
Description=NEXUS PROXY
After=network.target

[Service]
User=nexus
WorkingDirectory=/opt/nexus-proxy
EnvironmentFile=/opt/nexus-proxy/.env
ExecStart=/usr/bin/node server/index.js
Restart=on-failure
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/opt/nexus-proxy/data
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now nexus-proxy
```

**Reverse-Proxy** – Caddy (`/etc/caddy/Caddyfile`):

```
proxy.deine-domain.de {
	reverse_proxy 127.0.0.1:3000
}
```

oder nginx (Zertifikate z. B. mit certbot):

```nginx
server {
  listen 443 ssl http2;
  server_name proxy.deine-domain.de;
  # ssl_certificate / ssl_certificate_key …

  client_max_body_size 1m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;                       # wichtig für die Origin-/CSRF-Prüfung
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;
  }
}
```

Der Reverse-Proxy **muss** `Host` und `X-Forwarded-Proto` korrekt weitergeben und darf Antwort-Header
(insbesondere `Content-Security-Policy`) nicht verändern oder entfernen.

## Variante C – Plattform-Dienste (Render, Fly.io, Railway, …)

- Build: `npm ci --omit=dev` · Start: `npm start` · Node-Version ≥ 22.13
- **Persistenter Speicher** (Volume/Disk) einbinden und `NEXUS_DATA_DIR` darauf zeigen lassen. Ohne persistenten
  Speicher gehen Konten bei jedem Neustart verloren.
- Umgebungsvariablen aus der Checkliste im Dashboard setzen; `PORT` setzen viele Plattformen selbst – die Anwendung liest ihn.
- HTTPS und der Reverse-Proxy gehören zur Plattform: `NEXUS_TRUST_PROXY=1` und `NEXUS_FORCE_HTTPS=1` setzen.
- Health-Check-Pfad: `/healthz`
- Nur **eine** Instanz betreiben (SQLite-Datei, Rate-Limits im Arbeitsspeicher).

## Variante D – Node terminiert TLS selbst

```ini
NEXUS_TLS_KEY=/etc/ssl/private/key.pem
NEXUS_TLS_CERT=/etc/ssl/certs/fullchain.pem
NEXUS_TRUST_PROXY=0
PORT=443
```

Port 443 erfordert Root-Rechte oder `setcap 'cap_net_bind_service=+ep' $(which node)`. Zertifikatserneuerung und
Neustart musst du selbst organisieren – ein Reverse-Proxy ist meist bequemer.

---

## Betrieb

**Health-Check:** `GET /healthz` → `{"status":"ok","version":"1.0.0"}` (ohne Anmeldung, auch bei Wartungsmodus).

**Wartungsmodus:** Admin-Bereich → System, oder `NEXUS_MAINTENANCE=1`. Normale Nutzer sehen eine Wartungsseite,
Administratoren können weiterarbeiten.

**Registrierung schließen:** `NEXUS_REGISTRATION=closed`. Konten legst du dann per Kommandozeile an:
`npm run admin -- create-user <name>` (normales Konto) bzw. `create <name>` (Administrator). Das Passwort wird erzeugt
und einmalig angezeigt.

**Whitelist:** Admin-Bereich → Whitelist. Neue Domains wirken sofort. Vorschläge der Nutzer erscheinen im Postfach
(„Freigabe-Anfragen“) und lassen sich dort mit einem Klick prüfen und freigeben.

**Passwort vergessen:** `npm run admin -- reset-password <name>` (Docker: `docker compose exec nexus node server/scripts/admin.js reset-password <name>`).
Alle Sitzungen des Kontos werden dabei beendet.

**Backup:** Die Datenbank läuft im WAL-Modus. Sicher sichern lässt sie sich
- im laufenden Betrieb mit `sqlite3 data/nexus.sqlite ".backup 'backup.sqlite'"`, oder
- indem du `nexus.sqlite`, `nexus.sqlite-wal` und `nexus.sqlite-shm` gemeinsam kopierst (am besten bei gestopptem Dienst).

Bewahre `NEXUS_SECRET` getrennt auf: Mit einem anderen Wert werden alle laufenden Tickets ungültig (Nutzer laden die Seite neu und erhalten ein neues).

**Logs:** JSON-Zeilen auf stdout/stderr (`NEXUS_LOG_LEVEL=debug|info|warn|error`). Es werden keine Query-Strings und keine
Klartext-IP-Adressen protokolliert.

**Datenschutz der Betreiber-Seite:** Der Server sieht jede abgerufene URL, speichert sie aber nur im Verlauf des jeweiligen Kontos
(abschaltbar) und aggregiert in der Statistik (Host, Kategorie, Ladezeit). Aktivitätsprotokolle der Administration (`audit_log`)
enthalten Aktionen der Admins, keine Seitenaufrufe der Nutzer. Passe die Datenschutzerklärung an deine tatsächliche
Verarbeitung (Hosting, Reverse-Proxy-Logs, E-Mail) an.

## Fehlersuche

| Symptom | Ursache / Lösung |
|---|---|
| Anmeldung klappt, aber man ist sofort wieder abgemeldet | Zugriff über `http://` bei `NODE_ENV=production` (Secure-Cookie) → HTTPS verwenden |
| „Anfrage von fremdem Ursprung abgelehnt“ (403) | `NEXUS_PUBLIC_URL` stimmt nicht mit der Domain überein oder der Proxy gibt `Host` nicht weiter |
| Endlose Weiterleitung auf https | `NEXUS_FORCE_HTTPS=1`, aber der Proxy setzt `X-Forwarded-Proto` nicht – oder `NEXUS_TRUST_PROXY=0` |
| Alle Nutzer teilen sich eine Rate-Limit-IP | `NEXUS_TRUST_PROXY` zu niedrig (Proxy-IP wird gezählt) |
| „Seite nicht freigegeben“ | Domain fehlt in der Whitelist (Admin → Whitelist) |
| Seite lädt, wirkt aber leer | Die Seite braucht JavaScript, das bewusst entfernt wird – siehe „Ehrliche Grenzen“ in der README |
| Nach Neustart „Ticket abgelaufen“ | `NEXUS_SECRET` nicht gesetzt (temporärer Schlüssel) |
| `ERR_UNKNOWN_BUILTIN_MODULE node:sqlite` | Node-Version zu alt – ≥ 22.13 installieren |
