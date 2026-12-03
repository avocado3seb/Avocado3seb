// Favoriten (Startseiten-Kacheln) und eigene Kategorien.
import { Router } from 'express';
import { z, parse, text, webUrl, id as idSchema, hexColor } from '../lib/validate.js';
import { AppError, notFound } from '../lib/errors.js';
import { requireUser } from '../middleware/session.js';

const MAX_FAVORITES = 500;
const MAX_CATEGORIES = 30;

const favRow = (f) => ({
  id: f.id, title: f.title, url: f.url, host: f.host, categoryId: f.category_id, sortOrder: f.sort_order, visitCount: f.visit_count, createdAt: f.created_at,
});
const catRow = (c) => ({ id: c.id, name: c.name, color: c.color, sortOrder: c.sort_order });

export function favoriteRoutes({ db, allowlist, blocklist }) {
  const r = Router();
  r.use(requireUser);

  /** Nur freigegebene, nicht blockierte Domains dürfen als Favorit gespeichert werden. */
  function normalizeUrl(input) {
    const u = new URL(input);
    u.hash = '';
    const host = u.hostname.replace(/\.$/, '').toLowerCase();
    if (blocklist.isBlocked(host)) throw new AppError(400, 'DOMAIN_BLOCKED', 'Diese Domain ist blockiert.', { fields: { url: 'domain_blocked' } });
    if (!allowlist.isAllowed(host)) throw new AppError(400, 'DOMAIN_NOT_ALLOWED', 'Diese Domain ist nicht freigegeben.', { fields: { url: 'domain_not_allowed' }, host });
    return { href: u.href, host };
  }

  const ownCategory = (uid, cid) => {
    if (cid == null) return null;
    const c = db.get('SELECT id FROM categories WHERE id = ? AND user_id = ?', cid, uid);
    if (!c) throw new AppError(400, 'VALIDATION', 'Kategorie nicht gefunden.', { fields: { categoryId: 'invalid' } });
    return c.id;
  };

  // ── Kategorien ──────────────────────────────────────────────
  r.get('/categories', (req, res) => {
    res.json({ categories: db.all('SELECT * FROM categories WHERE user_id = ? ORDER BY sort_order, id', req.user.id).map(catRow) });
  });

  r.post('/categories', (req, res) => {
    const body = parse(z.object({ name: text(1, 30), color: hexColor.default('#8b5cf6') }).strict(), req.body);
    const n = db.get('SELECT COUNT(*) AS n FROM categories WHERE user_id = ?', req.user.id).n;
    if (n >= MAX_CATEGORIES) throw new AppError(400, 'LIMIT_REACHED', 'Maximale Anzahl an Kategorien erreicht.');
    if (db.get('SELECT 1 AS x FROM categories WHERE user_id = ? AND name = ? COLLATE NOCASE', req.user.id, body.name)) {
      throw new AppError(409, 'ALREADY_EXISTS', 'Eine Kategorie mit diesem Namen existiert bereits.', { fields: { name: 'exists' } });
    }
    const { lastInsertRowid } = db.run('INSERT INTO categories (user_id, name, color, sort_order, created_at) VALUES (?,?,?,?,?)', req.user.id, body.name, body.color, n, Date.now());
    res.status(201).json({ category: catRow(db.get('SELECT * FROM categories WHERE id = ?', lastInsertRowid)) });
  });

  r.post('/categories/reorder', (req, res) => {
    const { ids } = parse(z.object({ ids: z.array(idSchema).max(MAX_CATEGORIES) }).strict(), req.body);
    db.transaction(() => ids.forEach((cid, i) => db.run('UPDATE categories SET sort_order = ? WHERE id = ? AND user_id = ?', i, cid, req.user.id)));
    res.json({ ok: true });
  });

  r.patch('/categories/:id', (req, res) => {
    const cid = parse(idSchema, req.params.id);
    const body = parse(z.object({ name: text(1, 30).optional(), color: hexColor.optional() }).strict(), req.body);
    const cat = db.get('SELECT * FROM categories WHERE id = ? AND user_id = ?', cid, req.user.id);
    if (!cat) throw notFound();
    if (body.name && db.get('SELECT 1 AS x FROM categories WHERE user_id = ? AND name = ? COLLATE NOCASE AND id != ?', req.user.id, body.name, cid)) {
      throw new AppError(409, 'ALREADY_EXISTS', 'Eine Kategorie mit diesem Namen existiert bereits.', { fields: { name: 'exists' } });
    }
    db.run('UPDATE categories SET name = ?, color = ? WHERE id = ?', body.name ?? cat.name, body.color ?? cat.color, cid);
    res.json({ category: catRow(db.get('SELECT * FROM categories WHERE id = ?', cid)) });
  });

  r.delete('/categories/:id', (req, res) => {
    const cid = parse(idSchema, req.params.id);
    const { changes } = db.run('DELETE FROM categories WHERE id = ? AND user_id = ?', cid, req.user.id);
    if (!changes) throw notFound();
    res.json({ ok: true });
  });

  // ── Favoriten ───────────────────────────────────────────────
  r.get('/', (req, res) => {
    const favorites = db.all('SELECT * FROM favorites WHERE user_id = ? ORDER BY sort_order, id', req.user.id).map(favRow);
    const categories = db.all('SELECT * FROM categories WHERE user_id = ? ORDER BY sort_order, id', req.user.id).map(catRow);
    res.json({ favorites, categories });
  });

  r.post('/', (req, res) => {
    const body = parse(z.object({ title: text(1, 80).optional(), url: webUrl, categoryId: idSchema.nullable().optional() }).strict(), req.body);
    const { href, host } = normalizeUrl(body.url);
    const count = db.get('SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?', req.user.id).n;
    if (count >= MAX_FAVORITES) throw new AppError(400, 'LIMIT_REACHED', 'Maximale Anzahl an Favoriten erreicht.');
    const existing = db.get('SELECT id FROM favorites WHERE user_id = ? AND url = ?', req.user.id, href);
    if (existing) throw new AppError(409, 'ALREADY_EXISTS', 'Diese Seite ist bereits ein Favorit.', { id: existing.id });
    const cat = ownCategory(req.user.id, body.categoryId);
    const now = Date.now();
    const next = db.get('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM favorites WHERE user_id = ?', req.user.id).n;
    const { lastInsertRowid } = db.run(
      'INSERT INTO favorites (user_id, category_id, title, url, host, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)',
      req.user.id, cat, body.title || host.replace(/^www\./, ''), href, host, next, now, now,
    );
    res.status(201).json({ favorite: favRow(db.get('SELECT * FROM favorites WHERE id = ?', lastInsertRowid)) });
  });

  r.post('/reorder', (req, res) => {
    const { ids } = parse(z.object({ ids: z.array(idSchema).max(MAX_FAVORITES) }).strict(), req.body);
    db.transaction(() => ids.forEach((fid, i) => db.run('UPDATE favorites SET sort_order = ? WHERE id = ? AND user_id = ?', i, fid, req.user.id)));
    res.json({ ok: true });
  });

  r.patch('/:id', (req, res) => {
    const fid = parse(idSchema, req.params.id);
    const body = parse(z.object({ title: text(1, 80).optional(), url: webUrl.optional(), categoryId: idSchema.nullable().optional() }).strict(), req.body);
    const fav = db.get('SELECT * FROM favorites WHERE id = ? AND user_id = ?', fid, req.user.id);
    if (!fav) throw notFound();
    let { url: href, host } = fav;
    if (body.url && body.url !== fav.url) {
      ({ href, host } = normalizeUrl(body.url));
      if (db.get('SELECT 1 AS x FROM favorites WHERE user_id = ? AND url = ? AND id != ?', req.user.id, href, fid)) {
        throw new AppError(409, 'ALREADY_EXISTS', 'Diese Seite ist bereits ein Favorit.');
      }
    }
    const cat = body.categoryId === undefined ? fav.category_id : ownCategory(req.user.id, body.categoryId);
    db.run('UPDATE favorites SET title = ?, url = ?, host = ?, category_id = ?, updated_at = ? WHERE id = ?', body.title ?? fav.title, href, host, cat, Date.now(), fid);
    res.json({ favorite: favRow(db.get('SELECT * FROM favorites WHERE id = ?', fid)) });
  });

  r.post('/:id/visit', (req, res) => {
    const fid = parse(idSchema, req.params.id);
    db.run('UPDATE favorites SET visit_count = visit_count + 1 WHERE id = ? AND user_id = ?', fid, req.user.id);
    res.json({ ok: true });
  });

  r.delete('/:id', (req, res) => {
    const fid = parse(idSchema, req.params.id);
    const { changes } = db.run('DELETE FROM favorites WHERE id = ? AND user_id = ?', fid, req.user.id);
    if (!changes) throw notFound();
    res.json({ ok: true });
  });

  return r;
}
