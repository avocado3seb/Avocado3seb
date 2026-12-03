// Der Proxy-Endpunkt  GET /p/<ticket>/<scheme>/<host>/<pfad>
// Ablauf: Ticket prüfen → Rate-Limit → Ziel validieren (Schema, Port, Host, SSRF, Blockliste,
// Whitelist) → Upstream abrufen (Limits) → je nach Typ umschreiben/durchreichen → Statistik.
import crypto from 'node:crypto';
import { pipeline } from 'node:stream';
import { parseProxyPath, buildProxyUrl } from '../../public/js/shared/proxyurl.js';
import { assertPublicHostname, SsrfError } from './ssrf.js';
import { decodeStream, readLimited, LimitStream, mapNetworkError, UpstreamError } from './fetcher.js';
import { decodeBody, rewriteHtml } from './rewriteHtml.js';
import { rewriteCss } from './rewriteCss.js';
import { createUrlRewriter } from './urlRewriter.js';
import { renderProxyErrorPage, PROXY_ERROR_STATUS } from './errorPage.js';
import { log } from '../lib/logger.js';

export class ProxyError extends Error {
  constructor(code, meta = {}) {
    super(code);
    this.name = 'ProxyError';
    this.code = code;
    this.meta = meta;
  }
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const TEXT_MIMES = new Set([
  'text/plain', 'application/json', 'text/xml', 'application/xml', 'application/rss+xml', 'application/atom+xml',
  'text/csv', 'text/markdown', 'text/vtt', 'application/manifest+json', 'application/ld+json',
]);
const FONT_MIMES = new Set(['application/font-woff', 'application/font-woff2', 'application/x-font-woff', 'application/x-font-ttf', 'application/x-font-opentype', 'application/vnd.ms-fontobject', 'application/font-sfnt']);

/** @returns {'html'|'css'|'image'|'font'|'media'|'text'|null} */
export function classify(mime) {
  if (!mime) return null;
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return 'html';
  if (mime === 'text/css') return 'css';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('font/') || FONT_MIMES.has(mime)) return 'font';
  if (mime.startsWith('audio/') || mime.startsWith('video/') || mime === 'application/ogg') return 'media';
  if (TEXT_MIMES.has(mime)) return 'text';
  return null;
}

const NAVIGATION_DEST = new Set(['document', 'iframe', 'frame', 'embed', 'object']);

function documentCsp(nonce) {
  return [
    'sandbox allow-scripts allow-forms',
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "media-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
    "connect-src 'none'",
    "object-src 'none'",
    "frame-src 'none'",
  ].join('; ');
}

// Für Nicht-HTML-Antworten (SVG, XML, Text …): keinerlei Skripte, eigener opaker Origin.
const ASSET_CSP = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'self'";

function baseHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  res.removeHeader('X-Powered-By');
}

const pickLang = (req) => (/^en\b/i.test(req.headers['accept-language'] || '') ? 'en' : 'de');
const sanitizeAccept = (v) => (typeof v === 'string' && v.length < 300 && /^[\w\s,;=.*+/-]+$/.test(v) ? v : undefined);

/**
 * @param {object} ctx
 * @param {import('../config.js').buildConfig} ctx.config
 * @param {import('../db/index.js').Db} ctx.db
 * @param {import('./allowlist.js').Allowlist} ctx.allowlist
 * @param {import('./blocklist.js').Blocklist} ctx.blocklist
 * @param {ReturnType<import('./ticket.js').createTicketService>} ctx.tickets
 * @param {ReturnType<import('./fetcher.js').createFetcher>} ctx.fetcher
 * @param {import('../lib/rateLimit.js').RateLimiter} ctx.limiter
 * @param {() => {enabled:boolean}} ctx.maintenance
 */
export function createProxyHandler(ctx) {
  const { config, db, allowlist, blocklist, tickets, fetcher, limiter, maintenance } = ctx;
  const pc = config.proxy;
  const unsafe = !!pc.unsafeTestMode;
  const inflight = new Map();
  let globalInflight = 0;
  const MAX_PER_USER = 24;
  const MAX_GLOBAL = 400;

  function validateTarget(urlString) {
    let u;
    try {
      u = new URL(urlString);
    } catch {
      throw new ProxyError('BAD_URL');
    }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ProxyError('UNSUPPORTED_SCHEME');
    if (u.username || u.password) throw new ProxyError('CREDENTIALS');
    if (u.protocol === 'http:' && !unsafe) {
      u.protocol = 'https:'; // HTTPS-Upgrade
      u.port = '';
    }
    if (u.port && !unsafe) throw new ProxyError('BAD_PORT');
    let host;
    try {
      host = assertPublicHostname(u.hostname, { allowSingleLabel: unsafe });
    } catch (e) {
      if (e instanceof SsrfError) throw new ProxyError(e.code, { host: u.hostname });
      throw e;
    }
    if (blocklist.isBlocked(host)) throw new ProxyError('BLOCKED', { host });
    const entry = allowlist.match(host);
    if (!entry) throw new ProxyError('NOT_ALLOWED', { host });
    u.hash = '';
    return { url: u, host, entry };
  }

  function sendError(req, res, err, { lang, nonce, host, url }) {
    const code = err.code in PROXY_ERROR_STATUS ? err.code : 'INTERNAL';
    const status = PROXY_ERROR_STATUS[code];
    baseHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    if (code === 'RATE_LIMITED' && err.meta?.retryAfterSec) res.setHeader('Retry-After', String(err.meta.retryAfterSec));
    if (code === 'MAINTENANCE') res.setHeader('Retry-After', '300');
    const dest = req.headers['sec-fetch-dest'];
    if (dest && !NAVIGATION_DEST.has(dest)) {
      // Bilder, Styles, Schriften …: kein HTML ausliefern, nur Statuscode
      res.status(status).type('text/plain').setHeader('Content-Security-Policy', ASSET_CSP);
      return res.end();
    }
    res.setHeader('Content-Security-Policy', documentCsp(nonce));
    return res.status(status).type('text/html; charset=utf-8').send(renderProxyErrorPage({ code, status, host: host || err.meta?.host || '', url: url || '', lang, nonce }));
  }

  return async function proxyHandler(req, res) {
    const started = Date.now();
    const nonce = crypto.randomBytes(16).toString('base64');
    let lang = pickLang(req);
    let host = '';
    let uid = null;
    let released = false;
    const release = () => {
      if (released || uid === null) return;
      released = true;
      globalInflight--;
      inflight.set(uid, Math.max(0, (inflight.get(uid) || 1) - 1));
    };
    try {
      if (maintenance().enabled) throw new ProxyError('MAINTENANCE');
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new ProxyError('METHOD_NOT_ALLOWED');
      const parsed = parseProxyPath(req.originalUrl);
      if (!parsed) throw new ProxyError('BAD_URL');
      const t = tickets.verify(parsed.ticket);
      if (t.error) throw new ProxyError(t.error === 'expired' ? 'TICKET_EXPIRED' : 'TICKET_INVALID');
      lang = t.lang;
      const user = db.get('SELECT id, status, settings FROM users WHERE id = ?', t.uid);
      if (!user || user.status !== 'active') throw new ProxyError('TICKET_INVALID');
      uid = user.id;

      const rl = limiter.consume(`u:${uid}`);
      if (!rl.allowed) throw new ProxyError('RATE_LIMITED', { retryAfterSec: rl.retryAfterSec });
      if ((inflight.get(uid) || 0) >= MAX_PER_USER || globalInflight >= MAX_GLOBAL) throw new ProxyError('RATE_LIMITED', { retryAfterSec: 2 });
      inflight.set(uid, (inflight.get(uid) || 0) + 1);
      globalInflight++;
      res.once('close', release);

      const { url, entry } = validateTarget(parsed.url);
      host = url.hostname;
      const wantsRange = typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range) ? req.headers.range : undefined;

      let up;
      try {
        up = await fetcher.fetchUpstream(url, { accept: sanitizeAccept(req.headers.accept), acceptLanguage: sanitizeAccept(req.headers['accept-language']), range: wantsRange });
      } catch (e) {
        const m = mapNetworkError(e);
        throw new ProxyError(m.code, { host });
      }
      req.on('close', () => {
        if (!res.writableEnded) up.close();
      });

      // Weiterleitungen nicht serverseitig folgen – der Browser fragt jede Station erneut an.
      if (REDIRECTS.has(up.status) && up.headers.location) {
        up.close();
        let next;
        try {
          next = new URL(String(up.headers.location), url);
        } catch {
          throw new ProxyError('UPSTREAM_ERROR', { host });
        }
        const target = buildProxyUrl(parsed.ticket, next, { upgradeHttp: !unsafe });
        if (!target) throw new ProxyError('UNSUPPORTED_SCHEME', { host });
        baseHeaders(res);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Security-Policy', ASSET_CSP);
        return res.redirect(302, target);
      }

      const ct = String(up.headers['content-type'] || '');
      const mime = ct.split(';')[0].trim().toLowerCase();
      const kind = classify(mime);
      if (!kind) {
        up.close();
        throw new ProxyError('UNSUPPORTED_TYPE', { host });
      }
      const limit = { html: pc.maxHtmlBytes, css: pc.maxCssBytes, image: pc.maxAssetBytes, font: pc.maxAssetBytes, text: pc.maxAssetBytes, media: pc.maxMediaBytes }[kind];
      const declared = Number(up.headers['content-length']);
      const encoded = up.headers['content-encoding'] && up.headers['content-encoding'] !== 'identity';
      if (Number.isFinite(declared) && declared > limit && !encoded) {
        up.close();
        throw new ProxyError('TOO_LARGE', { host });
      }
      if (up.status === 206 && (kind === 'html' || kind === 'css')) {
        up.close();
        throw new ProxyError('UPSTREAM_ERROR', { host });
      }

      baseHeaders(res);
      let decoded;
      try {
        decoded = decodeStream(up.res);
      } catch (e) {
        throw new ProxyError('UPSTREAM_ERROR', { host });
      }

      if (kind === 'html' || kind === 'css') {
        const buf = await readLimited(decoded, limit);
        const rewriter = createUrlRewriter({ ticket: parsed.ticket, base: url, allowHttp: unsafe, isBlockedHost: (h) => blocklist.isBlocked(h) });
        let body;
        if (kind === 'html') {
          const html = decodeBody(buf, ct);
          body = rewriteHtml(html, { ticket: parsed.ticket, baseUrl: url, nonce, allowHttp: unsafe, isBlockedHost: (h) => blocklist.isBlocked(h), status: up.status });
          res.setHeader('Content-Security-Policy', documentCsp(nonce));
          res.setHeader('Cache-Control', 'private, no-cache');
          res.status(up.status).type('text/html; charset=utf-8').send(body);
          recordView({ user, entry, up, bytes: Buffer.byteLength(body), req, started });
        } else {
          body = rewriteCss(decodeBody(buf, ct, { sniffMeta: false }), rewriter);
          res.setHeader('Content-Security-Policy', ASSET_CSP);
          res.setHeader('Cache-Control', 'private, max-age=600');
          res.status(up.status).type('text/css; charset=utf-8').send(body);
        }
        return undefined;
      }

      // Durchreichen: Bilder, Schriften, Medien, Text
      res.status(up.status === 206 ? 206 : up.status);
      res.setHeader('Content-Type', ct.length < 200 ? ct : mime);
      res.setHeader('Content-Security-Policy', ASSET_CSP);
      res.setHeader('Cache-Control', 'private, max-age=600');
      if (kind === 'font') res.setHeader('Access-Control-Allow-Origin', '*');
      if (!encoded && Number.isFinite(declared)) res.setHeader('Content-Length', String(declared));
      for (const h of ['content-range', 'accept-ranges', 'last-modified']) {
        if (up.headers[h]) res.setHeader(h, String(up.headers[h]));
      }
      const limiterStream = new LimitStream(limit);
      pipeline(decoded, limiterStream, res, (err) => {
        if (err && !res.headersSent) log.debug('proxy stream error', { code: err.code });
        if (err) res.destroy();
      });
      return undefined;
    } catch (e) {
      release();
      const err = e instanceof ProxyError ? e : e instanceof UpstreamError ? new ProxyError(e.code, { host }) : new ProxyError('INTERNAL', { host });
      if (!(e instanceof ProxyError) && !(e instanceof UpstreamError)) log.error('proxy internal error', { msg: e?.message });
      if (res.headersSent) return res.destroy();
      return sendError(req, res, err, { lang, nonce, host, url: '' });
    }
  };

  function recordView({ user, entry, up, bytes, req, started }) {
    const dest = req.headers['sec-fetch-dest'];
    if (dest && !NAVIGATION_DEST.has(dest)) return;
    let settings = {};
    try {
      settings = JSON.parse(user.settings || '{}');
    } catch { /* Standard */ }
    if (settings?.privacy?.collectStats === false) return;
    try {
      db.run('INSERT INTO page_views (user_id, host, category, status, load_ms, bytes, ts) VALUES (?,?,?,?,?,?,?)',
        user.id, entry.domain, entry.category || 'other', up.status, Date.now() - started, bytes, Date.now());
    } catch (e) {
      log.warn('could not record page view', { msg: e.message });
    }
  }
}
