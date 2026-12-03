# Sicherheitskonzept

Dieses Dokument beschreibt, was NEXUS PROXY technisch tut – und was es **nicht** leisten kann.
Sicherheitslücken bitte vertraulich an den Betreiber der jeweiligen Instanz melden.

## Schutzziele

1. Die Plattform darf nicht als **offener Proxy** oder als Sprungbrett in interne Netze missbraucht werden.
2. Fremde Webseiten dürfen weder **Code in der Oberfläche ausführen** noch **Konten und Daten** der Nutzer erreichen.
3. **Konten** sind gegen Erraten, Wiederverwenden und Fälschen von Anfragen geschützt.
4. Es werden nur **so viele personenbezogene Daten** gespeichert, wie für die Funktion nötig sind.

## Proxy

| Maßnahme | Umsetzung |
|---|---|
| **Whitelist** | Nur Domains aus `allowed_domains` (Admin-Bereich) werden abgerufen, optional inkl. Subdomains. Alles andere → verständliche Fehlerseite und Möglichkeit, die Seite vorzuschlagen |
| **Blockliste** | `server/config/blocklist.txt` (Werbe-/Tracking-Domains) wird selbst für freigegebene Seiten und deren Unter-Ressourcen durchgesetzt |
| **SSRF-/Intranet-Schutz** | `guardedLookup` löst Namen auf und lässt nur öffentliche Adressen zu. Gesperrt sind u. a. `0/8`, `10/8`, `100.64/10`, `127/8`, `169.254/16` (inkl. Cloud-Metadaten), `172.16/12`, `192.168/16`, Test-/Benchmark-Netze, Multicast/Reserviert sowie IPv6 `::1`, `fc00::/7`, `fe80::/10`, IPv4-gemappte und NAT64-Adressen. Der Check läuft **beim Verbindungsaufbau** (kein „prüfen, dann verbinden“) → kein DNS-Rebinding |
| **Nur HTTP(S)** | Keine `file:`, `ftp:`, `data:`/`javascript:`-Ziele; URLs mit Zugangsdaten (`user:pass@`) werden abgelehnt |
| **HTTPS** | `http://` wird auf `https://` aufgewertet; TLS-Fehler (abgelaufen, selbstsigniert, falscher Host) führen zu einer Fehlerseite, nie zu einem Durchlassen |
| **Weiterleitungen** | Der Server folgt **keinen** Weiterleitungen. Jede Station wird dem Browser als umgeschriebene Proxy-URL gegeben und durchläuft Whitelist und SSRF-Prüfung erneut |
| **Limits** | Verbindungs- und Gesamt-Timeout; Größenlimits (HTML 5 MB, CSS 2 MB, Assets 15 MB, Medien 60 MB, nach Dekompression – Zip-Bomben greifen nicht); Rate-Limit pro Nutzer/IP |
| **Kein Durchreichen von Identität** | Zur Zielseite gehen nur `Host`, ein fester `User-Agent`, `Accept`, `Accept-Language`, `Accept-Encoding`, `DNT` und ggf. `Range` – keine Cookies, kein `Referer`, keine Client-IP, kein `Authorization`. Von der Antwort werden nur ausgewählte Header (z. B. Inhaltstyp, Länge, Bereich) weitergegeben; `Set-Cookie` der Zielseite wird verworfen |
| **Bereinigung** | HTML5-Parser statt Regex: `script`, `iframe`, `object`, `embed`, `base`, Event-Handler (`on*`), `javascript:`-/`vbscript:`-URLs, `srcdoc` u. a. werden entfernt; `data:` ist nur für eingebettete Bilder und Schriften erlaubt, nie für Navigation; `meta refresh` wird über den Proxy umgeschrieben, andere `http-equiv`-Meta-Tags entfallen; MathML-/SVG-Namespace-Tricks (mXSS) werden berücksichtigt |
| **CSP** | Proxy-Dokumente: `sandbox allow-scripts allow-forms`, `default-src 'none'`, Skripte nur mit Nonce (ausschließlich das eigene Laufzeit-Skript), `connect-src 'none'`, `frame-src 'none'`, `object-src 'none'`. Nicht-Dokumente: `sandbox; default-src 'none'` |
| **Isolation im Browser** | Die Seite läuft im `iframe` mit `sandbox="allow-scripts allow-forms"` – **ohne** `allow-same-origin`. Sie hat einen opaken Ursprung und kann weder Cookies noch `localStorage` noch die API der App erreichen |
| **Tickets** | Der Proxy-Pfad enthält ein HMAC-signiertes Ticket (Nutzer-ID, Ablauf, Sprache; 12 h). Ohne gültiges Ticket kein Abruf. Das Ticket ist ein **Bearer-Token**: Wer die URL hat, kann bis zum Ablauf Seiten über den Proxy laden. Deshalb `Referrer-Policy: no-referrer`, kein Ticket in Logs, und kurze Laufzeit |

## Konten und Sitzungen

| Thema | Umsetzung |
|---|---|
| **Passwörter** | scrypt (N = 2¹⁵, r = 8, p = 1, 16-Byte-Salt), Unicode-normalisiert (NFKC); mindestens 10 Zeichen, Sperre häufiger Passwörter, keine reinen Wiederholungen, Benutzername darf nicht enthalten sein |
| **Anmeldung** | Zeitkonstanter Vergleich; auch bei unbekanntem Benutzer wird gehasht (kein Nutzer-Orakel); Rate-Limit je IP und Konto (10 Versuche / 15 min); gesperrte Konten können sich nicht anmelden |
| **Sitzungen** | Zufälliges 256-Bit-Token im Cookie, in der Datenbank nur als SHA-256-Hash. Cookie: `HttpOnly`, `SameSite=Lax`, `Secure` (Produktion: `__Host-`-Präfix). Inaktivität 14 Tage, absolut 30 Tage. Gespeichert wird nur der User-Agent, **keine IP-Adresse**. Sitzungen sind einsehbar und einzeln beendbar; Passwortänderung beendet alle anderen Sitzungen |
| **CSRF** | Schreibende Requests: `Origin` muss zur eigenen Seite passen (oder `Sec-Fetch-Site` darf nicht `cross-site` sein) **und** ein an die Sitzung gebundenes Token im Header `X-CSRF-Token` mitgeschickt werden |
| **Rollen** | Admin-Routen prüfen serverseitig `role = admin`; die Oberfläche blendet Admin-Bereiche zusätzlich aus. Ein Admin kann sich nicht selbst sperren |
| **Konto löschen** | Passwortbestätigung; entfernt Sitzungen, Favoriten, Verlauf, Statistik, Avatar |

### Rate-Limits (Standard)

| Bereich | Limit |
|---|---|
| API gesamt | 400 / Minute |
| Schreibende Aktionen | 120 / Minute |
| Anmeldung | 10 / 15 Minuten |
| Registrierung | 6 / Stunde |
| Proxy-Abrufe | 600 / Minute |
| Such-Vorschläge | 90 / Minute |
| Kontakt/Feedback/Anfragen | 6 / Stunde |

Der Zähler liegt im Arbeitsspeicher (eine Instanz). Die IP-Adressen existieren nur dort und nur für das Zeitfenster.
Hinter einem Reverse-Proxy muss `NEXUS_TRUST_PROXY` stimmen, sonst zählt der Proxy statt des Nutzers.

## Oberfläche (Frontend)

- **Strikte CSP** für die App: `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'` – keine Inline-Skripte, keine Inline-Styles in Markup, keine externen Ressourcen.
- **Kein `innerHTML`**, kein `eval`: Inhalte werden über DOM-APIs gesetzt (automatisiert getestet), dadurch ist XSS durch Nutzerdaten (Favoriten-Namen, Notizen, Nachrichten) konstruktionsbedingt ausgeschlossen.
- Weitere Header: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (Kamera, Mikrofon, Standort, … aus), `Cross-Origin-Opener-Policy: same-origin`, in Produktion `Strict-Transport-Security` (2 Jahre, `includeSubDomains`).
- **Avatare** werden im Browser auf 256 × 256 zugeschnitten und serverseitig als Rohdaten (PNG/JPEG/WebP, ≤ 256 KB, Typ-Prüfung) gespeichert; Auslieferung mit `default-src 'none'; sandbox` und `nosniff`.
- **Formulare**: serverseitige Validierung mit zod bei jeder Eingabe; Länge, Zeichensatz, Steuerzeichen; Honeypot-Feld im Kontaktformular.

## Datenschutz

| Daten | Speicherung |
|---|---|
| Konto | Benutzername, Anzeigename, Passwort-Hash, Einstellungen, optional Avatar. **Keine E-Mail-Pflicht** |
| Sitzung | Token-Hash, Zeitpunkte, User-Agent – keine IP |
| Verlauf / Suchverlauf | Pro Konto, jederzeit löschbar und in den Einstellungen **abschaltbar** |
| Statistik | Pro Aufruf: Zeit, Host, Kategorie, Ladezeit, Bytes (abschaltbar, löschbar); automatische Löschung nach 400 Tagen |
| Postfach | Kontakt-/Feedback-Nachrichten mit den freiwillig angegebenen Daten; löschbar durch die Administration |
| Logs | JSON ohne Query-Strings, ohne Klartext-IP; Proxy-Pfade (Ticket!) werden nicht protokolliert |
| Export / Löschung | Datenexport als JSON in den Einstellungen; Konto löschen entfernt alle Daten |

Hinweis: Der **Betreiber** (und ggf. dessen Hosting-/Reverse-Proxy-Logs) kann abgerufene URLs sehen. NEXUS PROXY ist kein
Anonymisierungs- oder Umgehungsdienst.

## Grenzen und bekannte Einschränkungen

- Die Whitelist begrenzt das Risiko, kann aber nicht verhindern, dass eine **freigegebene** Seite selbst Schadinhalte
  (Bilder, Text, Links) ausliefert. Skripte sind entfernt; verbleibende Risiken sind klassische Inhaltsrisiken.
- Links in bereinigten Seiten führen wieder durch den Proxy – Freigabe gilt pro Domain, nicht pro Seite.
- Rate-Limits und Sitzungen sind prozesslokal. Für mehrere Instanzen müssen Rate-Limit-Speicher und Datenbank ersetzt werden.
- Die Tickets sind Bearer-Token (siehe oben). Wer sie weitergibt, gibt Proxy-Zugriff weiter.
- Es gibt **keine** Zwei-Faktor-Authentifizierung und **keinen** E-Mail-basierten Passwort-Reset (Admins setzen Passwörter per CLI zurück).
- Die Konfiguration der **Plattform** (TLS, Firewall, Updates von Node.js/Betriebssystem, Backups) liegt beim Betreiber.
- Ein externer Penetrationstest wurde nicht durchgeführt; die Tests in `test/` decken die genannten Schutzmaßnahmen
  (SSRF, Rewriting, CSRF, Rate-Limits, Rollen) ab, ersetzen aber keine unabhängige Prüfung.
