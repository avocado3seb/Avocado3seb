// Browser-Verlauf und Suchverlauf (beides abschaltbar in den Datenschutz-Einstellungen).
import { Router } from 'express';
import { z, parse, optionalText, webUrl, id as idSchema, text } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';
import { readSettings, } from '../lib/settings.js';
import { requireUser } from '../middleware/session.js';
import { ENGINE_IDS } from '../../public/js/shared/engines.js';

const MAX_HISTORY = 5000;
const MAX_SEARCHES = 500;
const esc = (s) => s.replace(/[\\%_]/g, '\\$&');

export function historyRoutes({ db }) {
  const r = Router();
  r.use(requireUser);
  const s = Router();
  s.use(requireUser);

  // ── Seitenverlauf ───────────────────────────────────────────
  r.get('/', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const limit = Math.min(300, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
    const before = Number.parseInt(req.query.before, 10) || Date.now() + 1;
    const like = `%${esc(q)}%`;
    const rows = q
      ? db.all("SELECT id, url, host, title, visited_at FROM history WHERE user_id = ? AND visited_at < ? AND (title LIKE ? ESCAPE '\\' OR url LIKE ? ESCAPE '\\') ORDER BY visited_at DESC LIMIT ?", req.user.id, before, like, like, limit)
      : db.all('SELECT id, url, host, title, visited_at FROM history WHERE user_id = ? AND visited_at < ? ORDER BY visited_at DESC LIMIT ?', req.user.id, before, limit);
    res.json({ items: rows.map((h) => ({ id: h.id, url: h.url, host: h.host, title: h.title, visitedAt: h.visited_at })), hasMore: rows.length === limit });
  });

  /** Zuletzt besuchte Seiten, eindeutig nach URL (für die Startseite). */
  r.get('/recent', (req, res) => {
    const rows = db.all(
      `SELECT url, host, MAX(title) AS title, MAX(visited_at) AS visited_at, COUNT(*) AS visits
         FROM history WHERE user_id = ? GROUP BY url ORDER BY visited_at DESC LIMIT 12`,
      req.user.id,
    );
    res.json({ items: rows.map((h) => ({ url: h.url, host: h.host, title: h.title, visitedAt: h.visited_at, visits: h.visits })) });
  });

  r.post('/', (req, res) => {
    const body = parse(z.object({ url: webUrl, title: optionalText(200).optional() }).strict(), req.body);
    if (!readSettings(req.user.settings).privacy.saveHistory) return res.json({ saved: false });
    const u = new URL(body.url);
    u.hash = '';
    const last = db.get('SELECT id, url, visited_at FROM history WHERE user_id = ? ORDER BY visited_at DESC LIMIT 1', req.user.id);
    if (last && last.url === u.href && Date.now() - last.visited_at < 30_000) {
      if (body.title) db.run('UPDATE history SET title = ? WHERE id = ?', body.title, last.id);
      return res.json({ saved: false });
    }
    db.run('INSERT INTO history (user_id, url, host, title, visited_at) VALUES (?,?,?,?,?)', req.user.id, u.href, u.hostname, body.title || '', Date.now());
    db.run('DELETE FROM history WHERE user_id = ? AND id NOT IN (SELECT id FROM history WHERE user_id = ? ORDER BY visited_at DESC LIMIT ?)', req.user.id, req.user.id, MAX_HISTORY);
    return res.status(201).json({ saved: true });
  });

  r.delete('/:id', (req, res) => {
    const hid = parse(idSchema, req.params.id);
    const { changes } = db.run('DELETE FROM history WHERE id = ? AND user_id = ?', hid, req.user.id);
    if (!changes) throw notFound();
    res.json({ ok: true });
  });

  r.delete('/', (req, res) => {
    const range = String(req.query.range || 'all');
    const since = range === 'hour' ? Date.now() - 3600_000 : range === 'day' ? Date.now() - 86_400_000 : range === 'week' ? Date.now() - 7 * 86_400_000 : 0;
    const { changes } = db.run('DELETE FROM history WHERE user_id = ? AND visited_at >= ?', req.user.id, since);
    res.json({ deleted: changes });
  });

  // ── Suchverlauf ─────────────────────────────────────────────
  s.get('/', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const rows = q
      ? db.all("SELECT MAX(id) AS id, query, MAX(searched_at) AS searched_at FROM search_history WHERE user_id = ? AND query LIKE ? ESCAPE '\\' GROUP BY query COLLATE NOCASE ORDER BY searched_at DESC LIMIT ?", req.user.id, `${esc(q)}%`, limit)
      : db.all('SELECT MAX(id) AS id, query, MAX(searched_at) AS searched_at FROM search_history WHERE user_id = ? GROUP BY query COLLATE NOCASE ORDER BY searched_at DESC LIMIT ?', req.user.id, limit);
    res.json({ items: rows.map((s) => ({ id: s.id, query: s.query, searchedAt: s.searched_at })) });
  });

  s.post('/', (req, res) => {
    const body = parse(z.object({ query: text(1, 200), engine: z.enum(ENGINE_IDS, 'invalid') }).strict(), req.body);
    if (!readSettings(req.user.settings).privacy.saveSearches) return res.json({ saved: false });
    db.run('INSERT INTO search_history (user_id, query, engine, searched_at) VALUES (?,?,?,?)', req.user.id, body.query, body.engine, Date.now());
    db.run('DELETE FROM search_history WHERE user_id = ? AND id NOT IN (SELECT id FROM search_history WHERE user_id = ? ORDER BY searched_at DESC LIMIT ?)', req.user.id, req.user.id, MAX_SEARCHES);
    return res.status(201).json({ saved: true });
  });

  s.delete('/:id', (req, res) => {
    const sid = parse(idSchema, req.params.id);
    const row = db.get('SELECT query FROM search_history WHERE id = ? AND user_id = ?', sid, req.user.id);
    if (!row) throw notFound();
    db.run('DELETE FROM search_history WHERE user_id = ? AND query = ? COLLATE NOCASE', req.user.id, row.query);
    res.json({ ok: true });
  });

  s.delete('/', (req, res) => {
    const { changes } = db.run('DELETE FROM search_history WHERE user_id = ?', req.user.id);
    res.json({ deleted: changes });
  });

  return { history: r, searches: s };
}
