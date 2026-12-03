// Gespeicherte Webseiten ("Später lesen") mit Notizen.
import { Router } from 'express';
import { z, parse, text, optionalText, webUrl, id as idSchema } from '../lib/validate.js';
import { AppError, notFound } from '../lib/errors.js';
import { requireUser } from '../middleware/session.js';

const MAX_SAVED = 1000;
const row = (s) => ({ id: s.id, title: s.title, url: s.url, host: s.host, note: s.note, createdAt: s.created_at });

export function savedRoutes({ db }) {
  const r = Router();
  r.use(requireUser);

  r.get('/', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const rows = q
      ? db.all("SELECT * FROM saved_pages WHERE user_id = ? AND (title LIKE ? ESCAPE '\\' OR url LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\') ORDER BY created_at DESC LIMIT 500", req.user.id, like, like, like)
      : db.all('SELECT * FROM saved_pages WHERE user_id = ? ORDER BY created_at DESC LIMIT 500', req.user.id);
    res.json({ saved: rows.map(row) });
  });

  r.post('/', (req, res) => {
    const body = parse(z.object({ title: text(1, 160), url: webUrl, note: optionalText(500).optional() }).strict(), req.body);
    const u = new URL(body.url);
    u.hash = '';
    if (db.get('SELECT COUNT(*) AS n FROM saved_pages WHERE user_id = ?', req.user.id).n >= MAX_SAVED) throw new AppError(400, 'LIMIT_REACHED', 'Maximale Anzahl gespeicherter Seiten erreicht.');
    const existing = db.get('SELECT id FROM saved_pages WHERE user_id = ? AND url = ?', req.user.id, u.href);
    if (existing) throw new AppError(409, 'ALREADY_EXISTS', 'Diese Seite ist bereits gespeichert.', { id: existing.id });
    const { lastInsertRowid } = db.run('INSERT INTO saved_pages (user_id, title, url, host, note, created_at) VALUES (?,?,?,?,?,?)', req.user.id, body.title, u.href, u.hostname, body.note || '', Date.now());
    res.status(201).json({ saved: row(db.get('SELECT * FROM saved_pages WHERE id = ?', lastInsertRowid)) });
  });

  r.patch('/:id', (req, res) => {
    const sid = parse(idSchema, req.params.id);
    const body = parse(z.object({ title: text(1, 160).optional(), note: optionalText(500).optional() }).strict(), req.body);
    const cur = db.get('SELECT * FROM saved_pages WHERE id = ? AND user_id = ?', sid, req.user.id);
    if (!cur) throw notFound();
    db.run('UPDATE saved_pages SET title = ?, note = ? WHERE id = ?', body.title ?? cur.title, body.note ?? cur.note, sid);
    res.json({ saved: row(db.get('SELECT * FROM saved_pages WHERE id = ?', sid)) });
  });

  r.delete('/:id', (req, res) => {
    const sid = parse(idSchema, req.params.id);
    const { changes } = db.run('DELETE FROM saved_pages WHERE id = ? AND user_id = ?', sid, req.user.id);
    if (!changes) throw notFound();
    res.json({ ok: true });
  });

  // Lookup per URL (für den Lesezeichen-Button in der Browser-Leiste)
  r.get('/by-url/lookup', (req, res) => {
    const url = parse(z.object({ url: webUrl }), { url: req.query.url }).url;
    const u = new URL(url);
    u.hash = '';
    const s = db.get('SELECT * FROM saved_pages WHERE user_id = ? AND url = ?', req.user.id, u.href);
    res.json({ saved: s ? row(s) : null });
  });

  return r;
}
