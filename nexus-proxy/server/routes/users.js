// Profil, Einstellungen, Avatar, Datenexport und Konto löschen.
import express, { Router } from 'express';
import { z, parse, text } from '../lib/validate.js';
import { AppError, notFound } from '../lib/errors.js';
import { verifyPassword } from '../lib/crypto.js';
import { readSettings, settingsSchema, settingsPatchSchema, mergeSettings } from '../lib/settings.js';
import { publicUser, requireUser } from '../middleware/session.js';

// Magic Bytes: nur echte Rasterbilder – kein SVG (könnte aktive Inhalte enthalten).
function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function userRoutes({ db, config, sessions }) {
  const r = Router();
  r.use(requireUser);

  r.get('/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ user: publicUser(req.user) });
  });

  r.patch('/me', (req, res) => {
    const body = parse(z.object({ displayName: text(1, 40) }).strict(), req.body);
    db.run('UPDATE users SET display_name = ? WHERE id = ?', body.displayName, req.user.id);
    res.json({ user: publicUser(db.get('SELECT * FROM users WHERE id = ?', req.user.id)) });
  });

  r.get('/me/settings', (req, res) => {
    res.json({ settings: readSettings(req.user.settings) });
  });

  r.put('/me/settings', (req, res) => {
    const current = readSettings(req.user.settings);
    const patch = parse(settingsPatchSchema, req.body);
    const next = parse(settingsSchema, mergeSettings(current, patch));
    db.run('UPDATE users SET settings = ? WHERE id = ?', JSON.stringify(next), req.user.id);
    res.json({ settings: next });
  });

  r.get('/me/avatar', (req, res) => {
    const row = db.get('SELECT avatar, avatar_mime FROM users WHERE id = ?', req.user.id);
    if (!row?.avatar) throw notFound();
    res.setHeader('Content-Type', row.avatar_mime);
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.send(Buffer.from(row.avatar));
  });

  r.put('/me/avatar', express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: config.limits.avatarBytes }), (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AppError(400, 'VALIDATION', 'Kein Bild übermittelt.', { fields: { avatar: 'required' } });
    const mime = sniffImage(req.body);
    if (!mime) throw new AppError(400, 'VALIDATION', 'Ungültiges Bildformat (PNG, JPEG oder WebP).', { fields: { avatar: 'invalid_image' } });
    db.run('UPDATE users SET avatar = ?, avatar_mime = ?, avatar_version = avatar_version + 1 WHERE id = ?', req.body, mime, req.user.id);
    res.json({ user: publicUser(db.get('SELECT * FROM users WHERE id = ?', req.user.id)) });
  });

  r.delete('/me/avatar', (req, res) => {
    db.run('UPDATE users SET avatar = NULL, avatar_mime = NULL, avatar_version = avatar_version + 1 WHERE id = ?', req.user.id);
    res.json({ user: publicUser(db.get('SELECT * FROM users WHERE id = ?', req.user.id)) });
  });

  // DSGVO: Datenauskunft/Export (alle gespeicherten Daten als JSON)
  r.get('/me/export', (req, res) => {
    const uid = req.user.id;
    const data = {
      exportedAt: new Date().toISOString(),
      account: { username: req.user.username, displayName: req.user.display_name, createdAt: new Date(req.user.created_at).toISOString(), role: req.user.role },
      settings: readSettings(req.user.settings),
      categories: db.all('SELECT name, color, sort_order FROM categories WHERE user_id = ? ORDER BY sort_order', uid),
      favorites: db.all('SELECT title, url, category_id, sort_order, visit_count, created_at FROM favorites WHERE user_id = ? ORDER BY sort_order', uid),
      savedPages: db.all('SELECT title, url, note, created_at FROM saved_pages WHERE user_id = ? ORDER BY created_at DESC', uid),
      history: db.all('SELECT url, title, visited_at FROM history WHERE user_id = ? ORDER BY visited_at DESC LIMIT 20000', uid),
      searches: db.all('SELECT query, engine, searched_at FROM search_history WHERE user_id = ? ORDER BY searched_at DESC LIMIT 20000', uid),
      pageViews: db.all('SELECT host, category, status, load_ms, bytes, ts FROM page_views WHERE user_id = ? ORDER BY ts DESC LIMIT 50000', uid),
    };
    res.setHeader('Content-Disposition', `attachment; filename="nexus-proxy-export-${req.user.username}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    res.json(data);
  });

  r.delete('/me', async (req, res) => {
    const body = parse(z.object({ password: z.string('invalid').min(1, 'required').max(128) }).strict(), req.body);
    if (!(await verifyPassword(body.password, req.user.password_hash))) {
      throw new AppError(400, 'VALIDATION', 'Passwort ist falsch.', { fields: { password: 'wrong_password' } });
    }
    if (req.user.role === 'admin' && db.get("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'").n <= 1) {
      throw new AppError(400, 'LAST_ADMIN', 'Der letzte Administrator kann nicht gelöscht werden.');
    }
    db.audit(req.user.id, 'account.delete', req.user.username);
    db.run('DELETE FROM users WHERE id = ?', req.user.id);
    sessions.destroy({ ...req, session: null }, res);
    res.json({ ok: true });
  });

  return r;
}
