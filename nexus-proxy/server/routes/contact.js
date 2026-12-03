// Kontaktformular, Feedback und Domain-Freigabe-Anfragen (landen im Admin-Postfach).
import { Router } from 'express';
import { z, parse, text, optionalText } from '../lib/validate.js';
import { AppError } from '../lib/errors.js';
import { RateLimiter, rateLimit } from '../lib/rateLimit.js';
import { DOMAIN_RE, normalizeDomain } from '../proxy/allowlist.js';

const email = z.string('invalid').trim().max(120, 'too_long').regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'invalid');

export function contactRoutes({ db, config }) {
  const r = Router();
  const limiter = new RateLimiter({ max: config.rate.mail[0], windowSec: config.rate.mail[1] });
  const limit = rateLimit(limiter);

  function store({ kind, user, name = '', email: mail = '', subject = '', body = '', rating = null, pageUrl = '' }) {
    const total = db.get('SELECT COUNT(*) AS n FROM messages').n;
    if (total >= 20000) throw new AppError(503, 'INBOX_FULL', 'Das Postfach ist derzeit voll.');
    db.run('INSERT INTO messages (kind, user_id, name, email, subject, body, rating, page_url, created_at) VALUES (?,?,?,?,?,?,?,?,?)', kind, user?.id ?? null, name, mail, subject, body, rating, pageUrl, Date.now());
  }

  r.post('/contact', limit, (req, res) => {
    const body = parse(z.object({
      name: text(1, 80),
      email,
      subject: text(3, 120),
      message: text(10, 3000),
      website: z.string().max(200).optional(), // Honeypot
    }).strict(), req.body);
    if (body.website) return res.status(201).json({ ok: true }); // Bot: stillschweigend verwerfen
    store({ kind: 'contact', user: req.user, name: body.name, email: body.email, subject: body.subject, body: body.message });
    return res.status(201).json({ ok: true });
  });

  r.post('/feedback', limit, (req, res) => {
    const body = parse(z.object({
      category: z.enum(['idea', 'bug', 'praise', 'other'], 'invalid'),
      rating: z.number('invalid').int('invalid').min(1, 'invalid').max(5, 'invalid').optional(),
      message: text(5, 2000),
      pageUrl: optionalText(300).optional(),
      website: z.string().max(200).optional(),
    }).strict(), req.body);
    if (body.website) return res.status(201).json({ ok: true });
    store({ kind: 'feedback', user: req.user, name: req.user?.username || '', subject: body.category, body: body.message, rating: body.rating ?? null, pageUrl: body.pageUrl || '' });
    return res.status(201).json({ ok: true });
  });

  r.post('/domain-request', (req, res, next) => (req.user ? next() : next(new AppError(401, 'UNAUTHORIZED', 'Bitte melde dich an.'))), limit, (req, res) => {
    const body = parse(z.object({ domain: text(3, 253), reason: optionalText(500).optional() }).strict(), req.body);
    const domain = normalizeDomain(body.domain);
    if (!DOMAIN_RE.test(domain)) throw new AppError(400, 'VALIDATION', 'Ungültige Domain.', { fields: { domain: 'invalid' } });
    store({ kind: 'domain_request', user: req.user, name: req.user.username, subject: domain, body: body.reason || '' });
    res.status(201).json({ ok: true });
  });

  r.__limiters = [limiter];
  return r;
}
