// Admin-Bereich: Whitelist, Wartungsmodus, Postfach, Benutzer, Protokoll.
import { Router } from 'express';
import { z, parse, text, optionalText, id as idSchema } from '../lib/validate.js';
import { AppError, notFound } from '../lib/errors.js';
import { requireAdmin } from '../middleware/session.js';
import { DOMAIN_RE, normalizeDomain } from '../proxy/allowlist.js';
import { DOMAIN_CATEGORIES } from '../../public/js/shared/categories.js';

const domainRow = (d) => ({
  domain: d.domain, label: d.label, category: d.category, featured: !!d.featured, subdomains: !!d.subdomains,
  startUrl: d.start_url, description: d.description, enabled: !!d.enabled, createdAt: d.created_at,
});

const domainSchema = z.object({
  domain: z.string('invalid').trim().min(3, 'too_short').max(253, 'too_long').transform(normalizeDomain).refine((v) => DOMAIN_RE.test(v), 'invalid'),
  label: text(1, 60).optional(),
  category: z.enum(DOMAIN_CATEGORIES, 'invalid').default('other'),
  featured: z.boolean('invalid').default(false),
  subdomains: z.boolean('invalid').default(true),
  startUrl: z.string('invalid').trim().max(2048).url('invalid').refine((v) => v.startsWith('https://'), 'invalid').optional().or(z.literal('')),
  description: optionalText(160).default(''),
  enabled: z.boolean('invalid').default(true),
}).strict();

export function adminRoutes({ db, config, allowlist, getMaintenance, setMaintenance }) {
  const r = Router();
  r.use(requireAdmin);

  r.get('/overview', (_req, res) => {
    const day = Date.now() - 86_400_000;
    res.json({
      users: db.get('SELECT COUNT(*) AS n FROM users').n,
      usersNew7d: db.get('SELECT COUNT(*) AS n FROM users WHERE created_at > ?', Date.now() - 7 * 86_400_000).n,
      activeSessions: db.get('SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?', Date.now()).n,
      pageViews24h: db.get('SELECT COUNT(*) AS n FROM page_views WHERE ts > ?', day).n,
      avgLoadMs24h: Math.round(db.get('SELECT COALESCE(AVG(load_ms),0) AS a FROM page_views WHERE ts > ?', day).a),
      domains: db.get('SELECT COUNT(*) AS n FROM allowed_domains WHERE enabled = 1').n,
      unreadMessages: db.get('SELECT COUNT(*) AS n FROM messages WHERE is_read = 0').n,
      dbBytes: db.size(),
      uptimeSec: Math.round(process.uptime()),
      node: process.version,
      production: config.production,
      ephemeralSecret: config.ephemeralSecret,
    });
  });

  // ── Whitelist ───────────────────────────────────────────────
  r.get('/domains', (_req, res) => {
    res.json({ domains: db.all('SELECT * FROM allowed_domains ORDER BY label COLLATE NOCASE').map(domainRow) });
  });

  r.post('/domains', (req, res) => {
    const b = parse(domainSchema, req.body);
    if (db.get('SELECT 1 AS x FROM allowed_domains WHERE domain = ?', b.domain)) throw new AppError(409, 'ALREADY_EXISTS', 'Diese Domain ist bereits eingetragen.', { fields: { domain: 'exists' } });
    db.run('INSERT INTO allowed_domains (domain,label,category,featured,subdomains,start_url,description,enabled,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      b.domain, b.label || b.domain, b.category, b.featured ? 1 : 0, b.subdomains ? 1 : 0, b.startUrl || null, b.description, b.enabled ? 1 : 0, Date.now());
    allowlist.reload();
    db.audit(req.user.id, 'domain.add', b.domain);
    res.status(201).json({ domain: domainRow(db.get('SELECT * FROM allowed_domains WHERE domain = ?', b.domain)) });
  });

  r.patch('/domains/:domain', (req, res) => {
    const key = normalizeDomain(req.params.domain);
    const cur = db.get('SELECT * FROM allowed_domains WHERE domain = ?', key);
    if (!cur) throw notFound();
    const b = parse(domainSchema.omit({ domain: true }).partial(), req.body);
    db.run('UPDATE allowed_domains SET label=?, category=?, featured=?, subdomains=?, start_url=?, description=?, enabled=? WHERE domain=?',
      b.label ?? cur.label, b.category ?? cur.category, (b.featured ?? !!cur.featured) ? 1 : 0, (b.subdomains ?? !!cur.subdomains) ? 1 : 0,
      b.startUrl === undefined ? cur.start_url : b.startUrl || null, b.description ?? cur.description, (b.enabled ?? !!cur.enabled) ? 1 : 0, key);
    allowlist.reload();
    db.audit(req.user.id, 'domain.update', key);
    res.json({ domain: domainRow(db.get('SELECT * FROM allowed_domains WHERE domain = ?', key)) });
  });

  r.delete('/domains/:domain', (req, res) => {
    const key = normalizeDomain(req.params.domain);
    const { changes } = db.run('DELETE FROM allowed_domains WHERE domain = ?', key);
    if (!changes) throw notFound();
    allowlist.reload();
    db.audit(req.user.id, 'domain.remove', key);
    res.json({ ok: true });
  });

  // ── Wartungsmodus ───────────────────────────────────────────
  r.get('/maintenance', (_req, res) => res.json({ maintenance: getMaintenance() }));
  r.put('/maintenance', (req, res) => {
    const b = parse(z.object({ enabled: z.boolean('invalid'), message: optionalText(300).default('') }).strict(), req.body);
    setMaintenance(b);
    db.audit(req.user.id, b.enabled ? 'maintenance.on' : 'maintenance.off');
    res.json({ maintenance: getMaintenance() });
  });

  // ── Postfach ────────────────────────────────────────────────
  const msgRow = (m) => ({ id: m.id, kind: m.kind, name: m.name, email: m.email, subject: m.subject, body: m.body, rating: m.rating, pageUrl: m.page_url, createdAt: m.created_at, isRead: !!m.is_read, userId: m.user_id });
  r.get('/messages', (req, res) => {
    const kind = ['contact', 'feedback', 'domain_request'].includes(String(req.query.kind)) ? String(req.query.kind) : null;
    const rows = kind
      ? db.all('SELECT * FROM messages WHERE kind = ? ORDER BY created_at DESC LIMIT 300', kind)
      : db.all('SELECT * FROM messages ORDER BY created_at DESC LIMIT 300');
    res.json({ messages: rows.map(msgRow) });
  });
  r.patch('/messages/:id', (req, res) => {
    const mid = parse(idSchema, req.params.id);
    const b = parse(z.object({ isRead: z.boolean('invalid') }).strict(), req.body);
    const { changes } = db.run('UPDATE messages SET is_read = ? WHERE id = ?', b.isRead ? 1 : 0, mid);
    if (!changes) throw notFound();
    res.json({ ok: true });
  });
  r.delete('/messages/:id', (req, res) => {
    const mid = parse(idSchema, req.params.id);
    const { changes } = db.run('DELETE FROM messages WHERE id = ?', mid);
    if (!changes) throw notFound();
    res.json({ ok: true });
  });

  // ── Benutzer ────────────────────────────────────────────────
  r.get('/users', (_req, res) => {
    const rows = db.all('SELECT id, username, display_name, role, status, created_at, last_login_at FROM users ORDER BY created_at DESC LIMIT 500');
    res.json({ users: rows.map((u) => ({ id: u.id, username: u.username, displayName: u.display_name, role: u.role, status: u.status, createdAt: u.created_at, lastLoginAt: u.last_login_at })) });
  });
  r.patch('/users/:id', (req, res) => {
    const uid = parse(idSchema, req.params.id);
    const b = parse(z.object({ status: z.enum(['active', 'disabled'], 'invalid') }).strict(), req.body);
    if (uid === req.user.id) throw new AppError(400, 'SELF_ACTION', 'Du kannst dein eigenes Konto nicht deaktivieren.');
    const { changes } = db.run('UPDATE users SET status = ? WHERE id = ?', b.status, uid);
    if (!changes) throw notFound();
    if (b.status === 'disabled') db.run('DELETE FROM sessions WHERE user_id = ?', uid);
    db.audit(req.user.id, `user.${b.status}`, String(uid));
    res.json({ ok: true });
  });

  r.get('/audit', (_req, res) => {
    const rows = db.all('SELECT a.id, a.action, a.detail, a.ts, u.username FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100');
    res.json({ entries: rows.map((a) => ({ id: a.id, action: a.action, detail: a.detail, ts: a.ts, username: a.username })) });
  });

  return r;
}
