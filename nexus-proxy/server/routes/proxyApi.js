// API rund um den Proxy: Ticket, Whitelist-Einsicht und Such-Vorschläge.
import { Router } from 'express';
import { z, parse } from '../lib/validate.js';
import { rateLimit, RateLimiter } from '../lib/rateLimit.js';
import { requireUser } from '../middleware/session.js';
import { readSettings } from '../lib/settings.js';
import { buildSuggestUrl, ENGINE_IDS } from '../../public/js/shared/engines.js';
import { readLimited, decodeStream } from '../proxy/fetcher.js';

const SUGGEST_TTL = 10 * 60_000;

export function proxyApiRoutes({ config, tickets, allowlist, blocklist, fetcher }) {
  const r = Router();
  r.use(requireUser);
  const suggestLimiter = new RateLimiter({ max: config.rate.suggest[0], windowSec: config.rate.suggest[1] });
  const cache = new Map();

  r.get('/ticket', (req, res) => {
    const lang = readSettings(req.user.settings).language;
    const ticket = tickets.issue({ uid: req.user.id, lang });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ticket, ttl: config.proxy.ticketTtlSeconds, issuedAt: Date.now() });
  });

  /** Öffentlich einsehbare Whitelist (für Omnibox-Prüfung, Startseiten-Kacheln, Admin-Hinweise). */
  r.get('/allowlist', (req, res) => {
    const entries = allowlist.list()
      .map((e) => ({ domain: e.domain, label: e.label, category: e.category, featured: !!e.featured, subdomains: !!e.subdomains, startUrl: e.start_url || `https://${e.domain}/`, description: e.description }))
      .sort((a, b) => a.label.localeCompare(b.label));
    res.setHeader('Cache-Control', 'private, max-age=30');
    res.json({ entries, version: allowlist.version });
  });

  r.get('/suggest', rateLimit(suggestLimiter, (req) => `u:${req.user.id}`), async (req, res) => {
    const q = parse(z.object({
      q: z.string('invalid').trim().min(1, 'required').max(100, 'too_long'),
      engine: z.enum(ENGINE_IDS, 'invalid').default('duckduckgo'),
    }), req.query);
    const settings = readSettings(req.user.settings);
    if (!settings.privacy.remoteSuggestions) return res.json({ suggestions: [] });
    const key = `${q.engine}|${settings.language}|${q.q.toLowerCase()}`;
    const hit = cache.get(key);
    if (hit && hit.exp > Date.now()) return res.json({ suggestions: hit.list });
    let list = [];
    try {
      const url = new URL(buildSuggestUrl(q.engine, q.q, settings.language));
      if (!blocklist.isBlocked(url.hostname)) {
        const up = await fetcher.fetchUpstream(url, { accept: 'application/json', acceptLanguage: settings.language });
        if (up.status === 200) {
          const buf = await readLimited(decodeStream(up.res), 64 * 1024);
          const json = JSON.parse(buf.toString('utf8'));
          // OpenSearch-Format: [query, [vorschläge …]]  –  DuckDuckGo "type=list" ebenso
          const arr = Array.isArray(json) && Array.isArray(json[1]) ? json[1] : [];
          list = arr
            .map((s) => (typeof s === 'string' ? s : typeof s?.phrase === 'string' ? s.phrase : ''))
            .map((s) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim())
            .filter((s) => s && s.length <= 120 && s.toLowerCase() !== q.q.toLowerCase())
            .slice(0, 8);
        } else up.close();
      }
    } catch {
      list = []; // Vorschläge sind optional – Fehler werden still übergangen
    }
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    cache.set(key, { list, exp: Date.now() + (list.length ? SUGGEST_TTL : 60_000) });
    return res.json({ suggestions: list });
  });

  r.__limiters = [suggestLimiter];
  return r;
}
