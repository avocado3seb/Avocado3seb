// Gestaltete Fehlerseiten des Proxys (laufen im sandboxed iframe, siehe CSP in handler.js).
import { runtimeScriptTag } from './runtimeScript.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const T = {
  de: {
    NOT_ALLOWED: ['Diese Webseite ist nicht freigegeben', 'Die Domain „{host}“ steht nicht auf der Whitelist dieser NEXUS-PROXY-Instanz. Aus Sicherheitsgründen lassen sich nur ausdrücklich erlaubte Webseiten öffnen.', 'Du kannst die Freigabe beim Betreiber anfragen.'],
    BLOCKED: ['Webseite blockiert', 'Die Domain „{host}“ steht auf der Blockliste (Werbung, Tracking oder bekannter Missbrauch).', 'Aus Sicherheitsgründen wird sie nicht geladen.'],
    BAD_URL: ['Ungültige Adresse', 'Diese Web-Adresse kann nicht verarbeitet werden.', 'Prüfe die Schreibweise und versuche es erneut.'],
    UNSUPPORTED_SCHEME: ['Protokoll nicht unterstützt', 'Es werden nur http- und https-Adressen unterstützt.', ''],
    BAD_PORT: ['Port nicht erlaubt', 'Es sind nur die Standard-Ports 80 und 443 erlaubt.', ''],
    CREDENTIALS: ['Zugangsdaten in der Adresse', 'Adressen mit Benutzername und Passwort werden aus Sicherheitsgründen nicht geöffnet.', ''],
    IP_LITERAL: ['IP-Adressen sind gesperrt', 'Direkte IP-Adressen sind nicht erlaubt. Verwende einen freigegebenen Domainnamen.', 'Dieser Schutz verhindert Zugriffe auf interne Netzwerke.'],
    INTERNAL_HOST: ['Interner Hostname gesperrt', 'Interne Netzwerknamen sind nicht erreichbar.', 'Dieser Schutz verhindert Zugriffe auf interne Netzwerke.'],
    SSRF_BLOCKED: ['Zieladresse gesperrt', 'Der Server hinter dieser Domain liegt in einem nicht öffentlichen Netzwerk und wird deshalb nicht kontaktiert.', ''],
    TICKET_INVALID: ['Sitzung ungültig', 'Dieser Proxy-Link ist ungültig oder gehört nicht zu deiner Sitzung.', 'Lade die Seite über NEXUS PROXY neu.'],
    TICKET_EXPIRED: ['Sitzung abgelaufen', 'Dein Proxy-Ticket ist abgelaufen.', 'Lade den Tab neu, um ein frisches Ticket zu erhalten.'],
    METHOD_NOT_ALLOWED: ['Aktion nicht unterstützt', 'Aus Sicherheits- und Datenschutzgründen sind nur lesende Zugriffe (GET) erlaubt. Formulare mit POST – z. B. Anmeldungen – werden nicht übertragen.', 'Gib niemals Passwörter auf Seiten ein, die über einen Proxy geöffnet sind.'],
    UPSTREAM_TIMEOUT: ['Zeitüberschreitung', 'Die Webseite „{host}“ hat nicht rechtzeitig geantwortet.', 'Versuche es in einem Moment erneut.'],
    UPSTREAM_UNREACHABLE: ['Webseite nicht erreichbar', 'Der Server „{host}“ konnte nicht erreicht werden.', 'Prüfe die Adresse oder versuche es später erneut.'],
    UPSTREAM_TLS: ['Unsichere Verbindung', 'Das HTTPS-Zertifikat von „{host}“ ist ungültig oder abgelaufen. Die Verbindung wurde aus Sicherheitsgründen abgebrochen.', ''],
    UPSTREAM_ERROR: ['Fehler beim Abruf', 'Die Webseite „{host}“ hat eine ungültige Antwort geliefert.', ''],
    TOO_LARGE: ['Inhalt zu groß', 'Die Antwort überschreitet das Größenlimit dieses Proxys.', ''],
    UNSUPPORTED_TYPE: ['Dateityp nicht unterstützt', 'Dieser Inhalt (Skripte, Downloads, Programme, PDF …) wird im sicheren Modus nicht geladen.', 'Erlaubt sind Webseiten, Bilder, Schriften, Audio/Video und Text.'],
    RATE_LIMITED: ['Zu viele Anfragen', 'Du hast das Anfrage-Limit erreicht. Bitte warte einen Moment.', ''],
    MAINTENANCE: ['Wartungsarbeiten', 'NEXUS PROXY ist vorübergehend wegen Wartungsarbeiten nicht verfügbar.', 'Bitte versuche es später erneut.'],
    INTERNAL: ['Interner Fehler', 'Beim Verarbeiten der Seite ist ein Fehler aufgetreten.', ''],
    ui: { back: 'Zurück', reload: 'Neu laden', home: 'Startseite', request: 'Freigabe anfragen', code: 'Fehlercode', safe: 'Geschützt durch NEXUS PROXY' },
  },
  en: {
    NOT_ALLOWED: ['This website is not enabled', 'The domain “{host}” is not on this NEXUS PROXY instance’s allowlist. For security reasons only explicitly permitted websites can be opened.', 'You can ask the operator to enable it.'],
    BLOCKED: ['Website blocked', 'The domain “{host}” is on the blocklist (advertising, tracking or known abuse).', 'It is not loaded for security reasons.'],
    BAD_URL: ['Invalid address', 'This web address cannot be processed.', 'Check the spelling and try again.'],
    UNSUPPORTED_SCHEME: ['Protocol not supported', 'Only http and https addresses are supported.', ''],
    BAD_PORT: ['Port not allowed', 'Only the standard ports 80 and 443 are allowed.', ''],
    CREDENTIALS: ['Credentials in address', 'Addresses containing a username and password are not opened for security reasons.', ''],
    IP_LITERAL: ['IP addresses are blocked', 'Direct IP addresses are not allowed. Use an enabled domain name instead.', 'This protection prevents access to internal networks.'],
    INTERNAL_HOST: ['Internal hostname blocked', 'Internal network names are not reachable.', 'This protection prevents access to internal networks.'],
    SSRF_BLOCKED: ['Target address blocked', 'The server behind this domain is in a non-public network and is therefore not contacted.', ''],
    TICKET_INVALID: ['Invalid session', 'This proxy link is invalid or does not belong to your session.', 'Reload the page through NEXUS PROXY.'],
    TICKET_EXPIRED: ['Session expired', 'Your proxy ticket has expired.', 'Reload the tab to get a fresh ticket.'],
    METHOD_NOT_ALLOWED: ['Action not supported', 'For security and privacy reasons only read access (GET) is allowed. Forms using POST – such as logins – are not transmitted.', 'Never enter passwords on pages opened through a proxy.'],
    UPSTREAM_TIMEOUT: ['Timeout', 'The website “{host}” did not respond in time.', 'Try again in a moment.'],
    UPSTREAM_UNREACHABLE: ['Website unreachable', 'The server “{host}” could not be reached.', 'Check the address or try again later.'],
    UPSTREAM_TLS: ['Insecure connection', 'The HTTPS certificate of “{host}” is invalid or expired. The connection was aborted for security reasons.', ''],
    UPSTREAM_ERROR: ['Retrieval error', 'The website “{host}” returned an invalid response.', ''],
    TOO_LARGE: ['Content too large', 'The response exceeds this proxy’s size limit.', ''],
    UNSUPPORTED_TYPE: ['File type not supported', 'This content (scripts, downloads, programs, PDF …) is not loaded in safe mode.', 'Allowed: web pages, images, fonts, audio/video and text.'],
    RATE_LIMITED: ['Too many requests', 'You have reached the request limit. Please wait a moment.', ''],
    MAINTENANCE: ['Maintenance', 'NEXUS PROXY is temporarily unavailable due to maintenance.', 'Please try again later.'],
    INTERNAL: ['Internal error', 'An error occurred while processing the page.', ''],
    ui: { back: 'Back', reload: 'Reload', home: 'Home', request: 'Request access', code: 'Error code', safe: 'Protected by NEXUS PROXY' },
  },
};

export const PROXY_ERROR_STATUS = {
  NOT_ALLOWED: 403, BLOCKED: 403, BAD_URL: 400, UNSUPPORTED_SCHEME: 400, BAD_PORT: 403, CREDENTIALS: 400,
  IP_LITERAL: 403, INTERNAL_HOST: 403, SSRF_BLOCKED: 403, TICKET_INVALID: 401, TICKET_EXPIRED: 401,
  METHOD_NOT_ALLOWED: 405, UPSTREAM_TIMEOUT: 504, UPSTREAM_UNREACHABLE: 502, UPSTREAM_TLS: 502,
  UPSTREAM_ERROR: 502, TOO_LARGE: 413, UNSUPPORTED_TYPE: 415, RATE_LIMITED: 429, MAINTENANCE: 503, INTERNAL: 500,
};

const ICONS = {
  lock: '<path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
  wifi: '<path d="M2 8.8a15 15 0 0 1 20 0M5 12.9a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0"/><circle cx="12" cy="20" r="1"/><path d="m3 3 18 18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  alert: '<path d="m10.3 3.9-8.5 14.7A2 2 0 0 0 3.5 21.6h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3 17.7V21h3.3l6.3-6.3a4 4 0 0 0 5.1-5.4l-2.5 2.5-2.8-.7-.7-2.8 2.5-2.5z"/>',
};
const ICON_FOR = {
  UPSTREAM_TIMEOUT: 'clock', UPSTREAM_UNREACHABLE: 'wifi', UPSTREAM_ERROR: 'wifi', MAINTENANCE: 'wrench',
  TOO_LARGE: 'alert', UNSUPPORTED_TYPE: 'alert', RATE_LIMITED: 'clock', INTERNAL: 'alert', METHOD_NOT_ALLOWED: 'alert',
};

/**
 * @param {{code:string, status?:number, host?:string, url?:string, lang?:string, nonce:string}} p
 */
export function renderProxyErrorPage({ code, status, host = '', url = '', lang = 'de', nonce }) {
  const dict = T[lang] || T.de;
  const entry = dict[code] || dict.INTERNAL;
  const [title, msg, hint] = entry;
  const ui = dict.ui;
  const message = msg.replace('{host}', esc(host || '—'));
  const icon = ICONS[ICON_FOR[code] || 'lock'];
  const st = status || PROXY_ERROR_STATUS[code] || 500;
  const canRequest = code === 'NOT_ALLOWED' && host;
  const canReload = !['NOT_ALLOWED', 'BLOCKED', 'BAD_URL', 'UNSUPPORTED_SCHEME', 'BAD_PORT', 'CREDENTIALS', 'IP_LITERAL', 'INTERNAL_HOST', 'SSRF_BLOCKED', 'METHOD_NOT_ALLOWED'].includes(code);
  return `<!doctype html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${esc(title)} – NEXUS PROXY</title>
<style>
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#05050f;color:#e8e9ff;display:grid;place-items:center;padding:20px;
background-image:radial-gradient(60rem 40rem at 10% -10%,rgba(124,58,237,.35),transparent 60%),radial-gradient(50rem 36rem at 110% 110%,rgba(37,99,235,.30),transparent 60%)}
.card{width:min(560px,100%);padding:36px 32px;border-radius:22px;background:rgba(18,18,40,.62);border:1px solid rgba(160,140,255,.22);box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);text-align:center}
.ico{width:64px;height:64px;margin:0 auto 18px;border-radius:18px;display:grid;place-items:center;background:linear-gradient(135deg,rgba(124,58,237,.35),rgba(37,99,235,.35));box-shadow:0 0 36px rgba(124,58,237,.45)}
.ico svg{width:30px;height:30px;stroke:#fff;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
h1{margin:0 0 10px;font-size:24px;letter-spacing:-.01em}
p{margin:0 0 10px;color:#b9bbe0;line-height:1.55;font-size:15px}
p.hint{color:#8c8fc0;font-size:13.5px}
.chip{display:inline-block;margin:10px 0 4px;padding:4px 10px;border-radius:999px;font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:#a99cff;background:rgba(124,58,237,.14);border:1px solid rgba(124,58,237,.3)}
.actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:22px}
button{font:600 14px Inter,system-ui,sans-serif;color:#fff;cursor:pointer;border:1px solid rgba(160,140,255,.28);background:rgba(255,255,255,.05);padding:11px 18px;border-radius:12px;transition:transform .15s,box-shadow .2s,background .2s}
button:hover{background:rgba(255,255,255,.1);transform:translateY(-1px)}
button.primary{border:0;background:linear-gradient(135deg,#7c3aed,#2563eb);box-shadow:0 8px 28px rgba(124,58,237,.45)}
button.primary:hover{box-shadow:0 10px 34px rgba(124,58,237,.65)}
.foot{margin-top:22px;font-size:12px;color:#6f72a8}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<main class="card" role="alert"><div class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></div>
<h1>${esc(title)}</h1><p>${message}</p>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}
<span class="chip">${esc(ui.code)}: ${esc(code)} · ${st}</span>
<div class="actions">
${canRequest ? `<button class="primary" data-nexus-action="request-domain" data-nexus-data="${esc(host)}">${esc(ui.request)}</button>` : ''}
${canReload ? `<button data-nexus-action="reload">${esc(ui.reload)}</button>` : ''}
<button data-nexus-action="back">${esc(ui.back)}</button>
<button data-nexus-action="home">${esc(ui.home)}</button>
</div><div class="foot">${esc(ui.safe)}</div></main>
${runtimeScriptTag(nonce, { real: url, err: code, status: st })}
</body></html>`;
}
