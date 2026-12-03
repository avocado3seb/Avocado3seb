// Baut die Express-App. Wird vom Server-Start (index.js) und von den Tests verwendet.
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import compression from 'compression';
import { buildConfig, ROOT_DIR, VERSION, EDITION } from './config.js';
import { Db } from './db/index.js';
import { Allowlist, seedDefaultAllowlist } from './proxy/allowlist.js';
import { Blocklist } from './proxy/blocklist.js';
import { createTicketService } from './proxy/ticket.js';
import { createFetcher } from './proxy/fetcher.js';
import { createProxyHandler } from './proxy/handler.js';
import { RateLimiter, rateLimit } from './lib/rateLimit.js';
import { AppError, notFound } from './lib/errors.js';
import { log } from './lib/logger.js';
import { securityHeaders, forceHttps } from './middleware/security.js';
import { createSessionService, csrfProtection } from './middleware/session.js';
import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { favoriteRoutes } from './routes/favorites.js';
import { savedRoutes } from './routes/saved.js';
import { historyRoutes } from './routes/history.js';
import { statsRoutes } from './routes/stats.js';
import { proxyApiRoutes } from './routes/proxyApi.js';
import { contactRoutes } from './routes/contact.js';
import { adminRoutes } from './routes/admin.js';
import { ENGINES } from '../public/js/shared/engines.js';
import { matchRoute } from '../public/js/routes.js';

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const MAINTENANCE_OPEN_PATHS = new Set(['/meta', '/auth/me', '/auth/login', '/auth/logout']);

/**
 * @param {{config?: object, db?: Db}} [opts] Überschreibungen (für Tests)
 */
export function createApp(opts = {}) {
  const config = buildConfig(process.env, opts.config || {});
  const db = opts.db || new Db(config.dataDir === ':memory:' ? ':memory:' : path.join(config.dataDir, 'nexus.sqlite'));
  seedDefaultAllowlist(db);

  const unsafe = !!config.proxy.unsafeTestMode;
  const allowlist = new Allowlist(db, { allowSingleLabel: unsafe });
  const blocklist = Blocklist.fromFile();
  const tickets = createTicketService(config.secret, config.proxy.ticketTtlSeconds);
  const fetcher = createFetcher(config.proxy);
  const sessions = createSessionService({ db, config });

  const getMaintenance = () => {
    const s = db.getSetting('maintenance', { enabled: false, message: '' });
    return { enabled: !!(s.enabled || config.maintenanceEnv), message: s.message || '', forced: config.maintenanceEnv };
  };
  const setMaintenance = ({ enabled, message }) => db.setSetting('maintenance', { enabled, message });

  const apiLimiter = new RateLimiter({ max: config.rate.api[0], windowSec: config.rate.api[1] });
  const writeLimiter = new RateLimiter({ max: config.rate.write[0], windowSec: config.rate.write[1] });
  const proxyLimiter = new RateLimiter({ max: config.rate.proxy[0], windowSec: config.rate.proxy[1] });
  const limiters = [apiLimiter, writeLimiter, proxyLimiter];

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.set('etag', 'weak');

  app.get('/healthz', (_req, res) => {
    try {
      db.get('SELECT 1 AS ok');
      res.setHeader('Cache-Control', 'no-store');
      res.json({ status: 'ok', version: VERSION });
    } catch {
      res.status(503).json({ status: 'error' });
    }
  });

  app.use(forceHttps(config.forceHttps));
  app.use(securityHeaders({ production: config.production }));
  app.use(compression());

  // ── Proxy (eigene CSP/Header; keine Cookies/Sessions nötig – Ticket steckt in der URL) ──
  app.use('/p', createProxyHandler({ config, db, allowlist, blocklist, tickets, fetcher, limiter: proxyLimiter, maintenance: getMaintenance }));

  // ── Statische Dateien ──
  app.use(express.static(PUBLIC_DIR, {
    index: false,
    dotfiles: 'ignore',
    extensions: false,
    setHeaders(res, file) {
      if (/\.(woff2?|png|jpg|webp|ico)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      else res.setHeader('Cache-Control', 'no-cache');
    },
  }));

  // ── API ──
  const api = express.Router();
  api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.use(rateLimit(apiLimiter));
  api.use(express.json({ limit: config.limits.jsonBody, strict: true }));
  api.use(sessions.middleware);
  api.use(csrfProtection({ config, sessions }));
  api.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.user) {
      const r = writeLimiter.consume(`u:${req.user.id}`);
      if (!r.allowed) {
        res.setHeader('Retry-After', String(r.retryAfterSec));
        return next(new AppError(429, 'RATE_LIMITED', 'Zu viele Änderungen in kurzer Zeit.', { retryAfterSec: r.retryAfterSec }));
      }
    }
    return next();
  });
  api.use((req, _res, next) => {
    const m = getMaintenance();
    if (m.enabled && req.user?.role !== 'admin' && !MAINTENANCE_OPEN_PATHS.has(req.path)) {
      return next(new AppError(503, 'MAINTENANCE', 'NEXUS PROXY befindet sich im Wartungsmodus.', { message: m.message }));
    }
    return next();
  });

  api.get('/meta', (_req, res) => {
    res.json({
      name: 'NEXUS PROXY',
      version: VERSION,
      edition: EDITION,
      build: config.build,
      maintenance: getMaintenance(),
      registration: config.registration,
      operator: config.operator,
      engines: ENGINES.map((e) => ({ id: e.id, name: e.name, domain: e.domain })),
      serverTime: Date.now(),
      production: config.production,
      // Nur im Testmodus true: dann werden http-Ziele nicht auf https hochgestuft (lokale Test-Upstreams).
      insecureUpstream: unsafe,
    });
  });

  const auth = authRoutes({ db, config, sessions });
  const contact = contactRoutes({ db, config });
  const proxyApi = proxyApiRoutes({ config, tickets, allowlist, blocklist, fetcher });
  limiters.push(...auth.__limiters, ...contact.__limiters, ...proxyApi.__limiters);
  api.use('/auth', auth);
  api.use('/users', userRoutes({ db, config, sessions }));
  api.use('/favorites', favoriteRoutes({ db, allowlist, blocklist }));
  api.use('/saved', savedRoutes({ db }));
  const hist = historyRoutes({ db });
  api.use('/history', hist.history);
  api.use('/searches', hist.searches);
  api.use('/stats', statsRoutes({ db, allowlist }));
  api.use('/proxy', proxyApi);
  api.use('/', contact);
  api.use('/admin', adminRoutes({ db, config, allowlist, getMaintenance, setMaintenance }));
  api.use((_req, _res, next) => next(notFound('Diese API-Adresse existiert nicht.')));
  app.use('/api', api);

  // ── Single-Page-App-Fallback mit korrektem Statuscode ──
  const indexFile = path.join(PUBLIC_DIR, 'index.html');
  app.get(/.*/, (req, res, next) => {
    if (path.extname(req.path)) return next(notFound());
    const known = matchRoute(req.path);
    res.setHeader('Cache-Control', 'no-cache');
    res.status(known ? 200 : 404);
    if (!fs.existsSync(indexFile)) return next(notFound());
    return res.sendFile(indexFile);
  });

  // ── Fehlerbehandlung ──
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    let status = 500;
    let body = { code: 'INTERNAL', message: 'Interner Serverfehler.' };
    if (err instanceof AppError) {
      status = err.status;
      body = { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) };
    } else if (err?.type === 'entity.too.large') {
      status = 413;
      body = { code: 'PAYLOAD_TOO_LARGE', message: 'Die Anfrage ist zu groß.' };
    } else if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      status = 400;
      body = { code: 'BAD_JSON', message: 'Ungültiges JSON.' };
    } else if (err?.status && err.status >= 400 && err.status < 500) {
      status = err.status;
      body = { code: 'BAD_REQUEST', message: 'Ungültige Anfrage.' };
    } else {
      log.error('unhandled error', { path: req.path.startsWith('/p/') ? '/p/…' : req.path, msg: err?.message, stack: config.production ? undefined : err?.stack });
    }
    if (res.headersSent) return res.destroy();
    if (req.path.startsWith('/api')) return res.status(status).json({ error: body });
    return res.status(status).type('text/plain; charset=utf-8').send(status === 404 ? 'Nicht gefunden' : body.message);
  });

  function runHousekeeping() {
    sessions.purgeExpired();
    db.run('DELETE FROM page_views WHERE ts < ?', Date.now() - 400 * 86_400_000);
    db.run('DELETE FROM audit_log WHERE ts < ?', Date.now() - 400 * 86_400_000);
  }

  function stop() {
    for (const l of limiters) l.stop();
    fetcher.close();
    try {
      db.close();
    } catch { /* bereits geschlossen */ }
  }

  return { app, config, db, allowlist, blocklist, tickets, sessions, runHousekeeping, stop, getMaintenance, setMaintenance };
}
