// Gemeinsam genutzt von Server (Rewriter, Handler) und Browser (Shell).
// Schema:  /p/<ticket>/<scheme>/<host[:port]>/<pfad>?<query>#<fragment>
//
// Der Ziel-Host steht lesbar im Pfad. Dadurch lösen sich relative Links auch dann
// korrekt auf, wenn ein Rewriter-Treffer einmal ausbleibt, und GET-Formulare
// funktionieren nativ (Query-String wird einfach an die Proxy-URL gehängt).

export const PROXY_PREFIX = '/p';

const HOST_SEGMENT = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/;
const TICKET_SEGMENT = /^[A-Za-z0-9_-]{8,400}(?:\.[A-Za-z0-9_-]{8,200})?$/;

/**
 * Erzeugt die Proxy-URL für eine Ziel-URL. Gibt `null` zurück, wenn die Ziel-URL
 * nicht http(s) ist oder nicht geparst werden kann.
 * @param {string} ticket
 * @param {string|URL} target
 * @param {{upgradeHttp?: boolean}} [opts]
 */
export function buildProxyUrl(ticket, target, opts = {}) {
  let u;
  try {
    u = target instanceof URL ? new URL(target.href) : new URL(String(target));
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  const upgrade = opts.upgradeHttp !== false;
  let scheme = u.protocol === 'http:' ? 'http' : 'https';
  let host = u.host;
  if (scheme === 'http' && upgrade) {
    scheme = 'https';
    if (u.port) host = u.hostname; // Port gehört zu http – bei Upgrade auf https verwerfen
  }
  return `${PROXY_PREFIX}/${ticket}/${scheme}/${host}${u.pathname}${u.search}${u.hash}`;
}

/**
 * Zerlegt einen Request-Pfad (inkl. Query) in Ticket und echte Ziel-URL.
 * @param {string} pathAndQuery z. B. "/p/TICKET/https/example.com/a?b=1"
 * @returns {{ticket: string, url: string, scheme: string, host: string} | null}
 */
export function parseProxyPath(pathAndQuery) {
  if (typeof pathAndQuery !== 'string' || pathAndQuery.length > 8192) return null;
  const hashAt = pathAndQuery.indexOf('#');
  const raw = hashAt === -1 ? pathAndQuery : pathAndQuery.slice(0, hashAt);
  const prefix = PROXY_PREFIX + '/';
  if (!raw.startsWith(prefix)) return null;
  const rest = raw.slice(prefix.length);
  const m = /^([^/?]+)\/(https?)\/([^/?]+)(\/[^?]*)?(\?.*)?$/.exec(rest);
  if (!m) return null;
  const [, ticket, scheme, host, path = '/', query = ''] = m;
  if (!TICKET_SEGMENT.test(ticket)) return null;
  if (!HOST_SEGMENT.test(host)) return null;
  return { ticket, scheme, host, url: `${scheme}://${host}${path}${query}` };
}

/** Wandelt eine Proxy-URL (absolut oder pfadrelativ) zurück in die echte URL. */
export function proxyUrlToReal(proxyUrl, base = 'http://localhost') {
  try {
    const u = new URL(proxyUrl, base);
    const parsed = parseProxyPath(u.pathname + u.search);
    if (!parsed) return null;
    return parsed.url + u.hash;
  } catch {
    return null;
  }
}
