// SSRF-Schutz: Hostnamen- und IP-Prüfung sowie ein DNS-Lookup, der nur öffentliche
// Adressen zulässt. Der Lookup wird direkt beim Verbindungsaufbau verwendet
// (kein separater "Check, dann Connect") – das schließt DNS-Rebinding aus.
import dns from 'node:dns';
import net from 'node:net';

const blocked = new net.BlockList();
const v4 = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];
for (const [a, p] of v4) blocked.addSubnet(a, p, 'ipv4');
const v6 = [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23],
  ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
];
for (const [a, p] of v6) blocked.addSubnet(a, p, 'ipv6');

/** true, wenn die Adresse eine öffentlich routbare IPv4/IPv6-Adresse ist. */
export function isPublicIp(ip) {
  const family = net.isIP(ip);
  if (!family) return false;
  // IPv4-gemappte IPv6-Adressen (::ffff:a.b.c.d) werden von BlockList wie IPv4 geprüft.
  return !blocked.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export class SsrfError extends Error {
  constructor(message, code = 'SSRF_BLOCKED') {
    super(message);
    this.name = 'SsrfError';
    this.code = code;
  }
}

const INTERNAL_SUFFIXES = [
  'localhost', 'local', 'localdomain', 'internal', 'intranet', 'lan', 'home', 'corp', 'private',
  'home.arpa', 'in-addr.arpa', 'ip6.arpa', 'onion', 'test', 'invalid', 'example', 'arpa',
];

/**
 * Normalisiert und prüft einen Hostnamen (bereits punycode, da aus WHATWG-URL).
 * Gibt den bereinigten Namen zurück oder wirft SsrfError mit passendem Code.
 */
export function assertPublicHostname(hostname, { allowSingleLabel = false } = {}) {
  let h = String(hostname || '').toLowerCase();
  if (h.endsWith('.')) h = h.slice(0, -1);
  if (!h || h.length > 253) throw new SsrfError('Ungültiger Hostname', 'BAD_URL');
  if (net.isIP(h) || (h.startsWith('[') && h.endsWith(']'))) throw new SsrfError('IP-Adressen sind nicht erlaubt', 'IP_LITERAL');
  const labels = h.split('.');
  if (labels.some((l) => !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) throw new SsrfError('Ungültiger Hostname', 'BAD_URL');
  if (!allowSingleLabel) {
    if (labels.length < 2) throw new SsrfError('Interner Hostname', 'INTERNAL_HOST');
    if (/^\d+$/.test(labels[labels.length - 1])) throw new SsrfError('Ungültiger Hostname', 'BAD_URL');
    for (const s of INTERNAL_SUFFIXES) {
      if (h === s || h.endsWith('.' + s)) throw new SsrfError('Interner Hostname', 'INTERNAL_HOST');
    }
  }
  return h;
}

/**
 * dns.lookup-kompatibler Resolver, der jede aufgelöste Adresse prüft.
 * Sobald auch nur EINE Adresse nicht öffentlich ist, wird die Verbindung verweigert.
 */
export function createGuardedLookup({ allowPrivate = false } = {}) {
  return function guardedLookup(hostname, options, callback) {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
      if (err) return callback(err);
      if (!addresses || addresses.length === 0) return callback(new SsrfError('Keine Adresse gefunden'));
      if (!allowPrivate && addresses.some((a) => !isPublicIp(a.address))) {
        return callback(new SsrfError('Zieladresse nicht öffentlich'));
      }
      if (options && options.all) return callback(null, addresses);
      const a = addresses[0];
      return callback(null, a.address, a.family);
    });
  };
}
