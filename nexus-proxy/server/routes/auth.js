// Registrierung, Anmeldung, Abmeldung, Passwort und Sitzungen.
import { Router } from 'express';
import { z, parse, username as usernameSchema, password as passwordSchema, text } from '../lib/validate.js';
import { AppError, notFound } from '../lib/errors.js';
import { hashPassword, verifyPassword, dummyVerify } from '../lib/crypto.js';
import { checkPasswordPolicy } from '../lib/passwords.js';
import { RateLimiter, rateLimit } from '../lib/rateLimit.js';
import { defaultSettings } from '../lib/settings.js';
import { publicUser, requireUser } from '../middleware/session.js';

export function authRoutes({ db, config, sessions }) {
  const r = Router();
  const loginLimiter = new RateLimiter({ max: config.rate.auth[0], windowSec: config.rate.auth[1] });
  const loginIpLimiter = new RateLimiter({ max: config.rate.auth[0] * 3, windowSec: config.rate.auth[1] });
  const registerLimiter = new RateLimiter({ max: config.rate.register[0], windowSec: config.rate.register[1] });

  const session = (req) => (req.session ? { user: publicUser(req.user), csrfToken: sessions.csrfToken(req.session.id) } : { user: null, csrfToken: null });

  r.get('/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(session(req));
  });

  r.post('/register', rateLimit(registerLimiter), async (req, res) => {
    if (config.registration === 'closed') throw new AppError(403, 'REGISTRATION_CLOSED', 'Die Registrierung ist derzeit geschlossen.');
    const body = parse(z.object({
      username: usernameSchema,
      displayName: text(1, 40).optional(),
      password: passwordSchema,
      acceptTerms: z.literal(true, 'required'),
    }).strict(), req.body);
    const policy = checkPasswordPolicy(body.password, body.username);
    if (policy) throw new AppError(400, 'VALIDATION', 'Passwort zu schwach.', { fields: { password: policy } });
    if (db.get('SELECT 1 AS x FROM users WHERE username = ?', body.username)) {
      throw new AppError(409, 'USERNAME_TAKEN', 'Dieser Benutzername ist bereits vergeben.', { fields: { username: 'taken' } });
    }
    const hash = await hashPassword(body.password);
    let id;
    try {
      ({ lastInsertRowid: id } = db.run(
        'INSERT INTO users (username, display_name, password_hash, settings, created_at, last_login_at) VALUES (?,?,?,?,?,?)',
        body.username, body.displayName || body.username, hash, JSON.stringify(defaultSettings()), Date.now(), Date.now(),
      ));
    } catch {
      throw new AppError(409, 'USERNAME_TAKEN', 'Dieser Benutzername ist bereits vergeben.', { fields: { username: 'taken' } });
    }
    req.session = { id: sessions.create(req, res, id) };
    req.user = db.get('SELECT * FROM users WHERE id = ?', id);
    res.status(201).json(session(req));
  });

  r.post('/login', async (req, res) => {
    const body = parse(z.object({ username: z.string('invalid').trim().min(1, 'required').max(64, 'too_long'), password: z.string('invalid').min(1, 'required').max(128, 'too_long') }).strict(), req.body);
    const key = `${req.ip}|${body.username.toLowerCase()}`;
    const ipCheck = loginIpLimiter.peek(req.ip);
    const keyCheck = loginLimiter.peek(key);
    if (ipCheck.blocked || keyCheck.blocked) {
      const retry = Math.max(ipCheck.retryAfterSec, keyCheck.retryAfterSec);
      res.setHeader('Retry-After', String(retry));
      throw new AppError(429, 'RATE_LIMITED', 'Zu viele Anmeldeversuche. Bitte warte einige Minuten.', { retryAfterSec: retry });
    }
    const user = db.get('SELECT * FROM users WHERE username = ?', body.username);
    const ok = user ? await verifyPassword(body.password, user.password_hash) : await dummyVerify(body.password).then(() => false);
    if (!ok) {
      loginLimiter.consume(key);
      loginIpLimiter.consume(req.ip);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Benutzername oder Passwort ist falsch.');
    }
    if (user.status !== 'active') throw new AppError(403, 'ACCOUNT_DISABLED', 'Dieses Konto wurde deaktiviert.');
    loginLimiter.reset(key);
    db.run('UPDATE users SET last_login_at = ? WHERE id = ?', Date.now(), user.id);
    req.session = { id: sessions.create(req, res, user.id) };
    req.user = user;
    res.json(session(req));
  });

  r.post('/logout', (req, res) => {
    sessions.destroy(req, res);
    res.json({ ok: true });
  });

  r.post('/password', requireUser, async (req, res) => {
    const body = parse(z.object({ current: z.string('invalid').min(1, 'required').max(128), next: passwordSchema }).strict(), req.body);
    if (!(await verifyPassword(body.current, req.user.password_hash))) {
      throw new AppError(400, 'VALIDATION', 'Aktuelles Passwort ist falsch.', { fields: { current: 'wrong_password' } });
    }
    const policy = checkPasswordPolicy(body.next, req.user.username);
    if (policy) throw new AppError(400, 'VALIDATION', 'Passwort zu schwach.', { fields: { next: policy } });
    db.run('UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(body.next), req.user.id);
    db.run('DELETE FROM sessions WHERE user_id = ? AND id != ?', req.user.id, req.session.id);
    db.audit(req.user.id, 'password.change');
    res.json({ ok: true });
  });

  r.get('/sessions', requireUser, (req, res) => {
    const rows = db.all('SELECT id, created_at, last_seen_at, user_agent FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC', req.user.id, Date.now());
    res.json({ sessions: rows.map((s) => ({ id: s.id.slice(0, 16), current: s.id === req.session.id, createdAt: s.created_at, lastSeenAt: s.last_seen_at, userAgent: s.user_agent })) });
  });

  r.post('/sessions/revoke-others', requireUser, (req, res) => {
    const { changes } = db.run('DELETE FROM sessions WHERE user_id = ? AND id != ?', req.user.id, req.session.id);
    res.json({ revoked: changes });
  });

  r.delete('/sessions/:id', requireUser, (req, res) => {
    const pid = String(req.params.id);
    if (!/^[0-9a-f]{16}$/.test(pid)) throw notFound();
    const row = db.get("SELECT id FROM sessions WHERE user_id = ? AND substr(id, 1, 16) = ?", req.user.id, pid);
    if (!row) throw notFound();
    if (row.id === req.session.id) throw new AppError(400, 'CURRENT_SESSION', 'Die aktuelle Sitzung kann hier nicht beendet werden.');
    db.run('DELETE FROM sessions WHERE id = ?', row.id);
    res.json({ ok: true });
  });

  r.__limiters = [loginLimiter, loginIpLimiter, registerLimiter];
  return r;
}

