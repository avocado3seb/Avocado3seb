// Upstream-Abruf mit Sicherheits- und Ressourcenlimits:
//  • DNS-Lookup nur auf öffentliche Adressen (kein Rebinding, da der Lookup selbst prüft)
//  • keine automatische Weiterleitung (der Browser fragt jede Station erneut beim Proxy an)
//  • Zeitlimits (Verbindung/Inaktivität + Gesamtdauer) und Größenlimits (nach Dekompression)
//  • keine Cookies, kein Referer, keine Client-IP nach außen
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { Transform } from 'node:stream';
import { createGuardedLookup, SsrfError } from './ssrf.js';

export class UpstreamError extends Error {
  constructor(code, message, status) {
    super(message || code);
    this.name = 'UpstreamError';
    this.code = code;
    this.status = status;
  }
}

const TLS_CODES = new Set([
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_NOT_YET_VALID', 'CERT_UNTRUSTED',
  'ERR_SSL_WRONG_VERSION_NUMBER', 'EPROTO', 'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION',
]);

export function mapNetworkError(err) {
  if (err instanceof UpstreamError) return err;
  if (err instanceof SsrfError || err?.code === 'SSRF_BLOCKED') return new UpstreamError('SSRF_BLOCKED', err.message);
  const code = err?.code || '';
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT' || err?.name === 'TimeoutError') return new UpstreamError('UPSTREAM_TIMEOUT', 'Zeitüberschreitung');
  if (TLS_CODES.has(code)) return new UpstreamError('UPSTREAM_TLS', 'TLS-Fehler');
  if (['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE', 'ENODATA', 'ECONNABORTED'].includes(code)) return new UpstreamError('UPSTREAM_UNREACHABLE', 'Nicht erreichbar');
  return new UpstreamError('UPSTREAM_ERROR', err?.message || 'Upstream-Fehler');
}

/** Zählt Bytes und bricht ab, sobald das Limit überschritten wird. */
export class LimitStream extends Transform {
  constructor(limit) {
    super();
    this.limit = limit;
    this.count = 0;
  }

  _transform(chunk, _enc, cb) {
    this.count += chunk.length;
    if (this.count > this.limit) return cb(new UpstreamError('TOO_LARGE', 'Antwort zu groß'));
    return cb(null, chunk);
  }
}

export function decodeStream(res) {
  const enc = String(res.headers['content-encoding'] || 'identity').toLowerCase().trim();
  if (enc === 'identity' || enc === '') return res;
  let d;
  if (enc === 'gzip' || enc === 'x-gzip') d = zlib.createGunzip();
  else if (enc === 'deflate') d = zlib.createInflate();
  else if (enc === 'br') d = zlib.createBrotliDecompress();
  else throw new UpstreamError('UPSTREAM_ERROR', 'Nicht unterstützte Kodierung: ' + enc);
  res.on('error', (e) => d.destroy(e));
  return res.pipe(d);
}

export async function readLimited(stream, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) {
      stream.destroy?.();
      throw new UpstreamError('TOO_LARGE', 'Antwort zu groß');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

/**
 * @param {{upstreamTimeoutMs:number,totalTimeoutMs:number,unsafeTestMode?:boolean}} proxyCfg
 */
export function createFetcher(proxyCfg) {
  const lookup = createGuardedLookup({ allowPrivate: !!proxyCfg.unsafeTestMode });
  const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 64, maxFreeSockets: 16, timeout: 60000 });
  const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 64, maxFreeSockets: 16, timeout: 60000 });

  /**
   * @param {URL} url
   * @param {{accept?:string, acceptLanguage?:string, range?:string, signal?:AbortSignal}} [opts]
   * @returns {Promise<{status:number, headers:Record<string,string|string[]>, res:import('http').IncomingMessage, close:()=>void, ms:number}>}
   */
  function fetchUpstream(url, opts = {}) {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const isHttps = url.protocol === 'https:';
      const headers = {
        host: url.host,
        'user-agent': 'Mozilla/5.0 (compatible; NexusProxy/1.0; +safe-reader)',
        accept: opts.accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/*,*/*;q=0.5',
        'accept-language': opts.acceptLanguage || 'de,en;q=0.8',
        'accept-encoding': 'gzip, deflate, br',
        connection: 'keep-alive',
        dnt: '1',
      };
      if (opts.range) headers.range = opts.range;
      const req = (isHttps ? https : http).request(
        {
          protocol: url.protocol,
          hostname: url.hostname,
          port: url.port || (isHttps ? 443 : 80),
          path: url.pathname + url.search,
          method: 'GET',
          headers,
          lookup,
          agent: isHttps ? httpsAgent : httpAgent,
          servername: isHttps ? url.hostname : undefined,
          timeout: proxyCfg.upstreamTimeoutMs,
          rejectUnauthorized: true,
        },
        (res) => {
          clearTimeout(total);
          // Gesamtdauer des Body-Transfers separat begrenzen
          const bodyTimer = setTimeout(() => res.destroy(new UpstreamError('UPSTREAM_TIMEOUT', 'Zeitüberschreitung beim Laden')), proxyCfg.totalTimeoutMs);
          res.once('close', () => clearTimeout(bodyTimer));
          resolve({ status: res.statusCode || 502, headers: res.headers, res, close: () => req.destroy(), ms: Date.now() - started });
        },
      );
      const total = setTimeout(() => req.destroy(new UpstreamError('UPSTREAM_TIMEOUT', 'Zeitüberschreitung')), proxyCfg.totalTimeoutMs);
      req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
      req.on('error', (err) => {
        clearTimeout(total);
        reject(mapNetworkError(err));
      });
      if (opts.signal) {
        const onAbort = () => req.destroy(new UpstreamError('UPSTREAM_ERROR', 'abgebrochen'));
        if (opts.signal.aborted) onAbort();
        else opts.signal.addEventListener('abort', onAbort, { once: true });
      }
      req.end();
    });
  }

  return { fetchUpstream, close: () => { httpsAgent.destroy(); httpAgent.destroy(); } };
}

