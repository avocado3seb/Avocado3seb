// Sitzungsverwaltung: zufälliges Token im HttpOnly-Cookie, in der DB nur als SHA-256-Hash.
import { newToken, sha256Hex, csrfTokenFor, safeEqual } from '../lib/crypto.js';
import { AppError, unauthorized, forbidden } from '../lib/errors.js';

const DAY = 24 * 3600 * 1000;

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!(k in out)) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function publicUser(row) {
  let settings = {};
  try {
    settings = JSON.parse(row.settings || '{}');
  } catch { /* Standard */ }
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    avatarVersion: row.avatar ? row.avatar_version : null,
    createdAt: row.created_at,
    settings,
  };
}

export function createSessionService({ db, config }) {
  const cookieName = config.session.cookieName;

  function cookieOptions(req) {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.production || req.secure,
      path: '/',
    };
  }

  return {
    /** Lädt Session + Benutzer aus dem Cookie (falls vorhanden). */
    middleware(req, _res, next) {
      req.user = null;
      req.session = null;
      const token = parseCookies(req.headers.cookie)[cookieName];
      if (!token || token.length > 128) return next();
      const now = Date.now();
      const row = db.get(
        `SELECT s.id AS sid, s.created_at AS s_created, s.last_seen_at, s.expires_at, u.*
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = ? AND s.expires_at > ? AND u.status = 'active'`,
        sha256Hex(token),
        now,
      );
      if (!row) return next();
      if (row.s_created + config.session.absoluteDays * DAY < now) {
        db.run('DELETE FROM sessions WHERE id = ?', row.sid);
        return next();
      }
      if (now - row.last_seen_at > 10 * 60 * 1000) {
        db.run('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?', now, now + config.session.idleDays * DAY, row.sid);
      }
      req.session = { id: row.sid };
      req.user = row;
      return next();
    },

    create(req, res, userId) {
      const token = newToken(32);
      const now = Date.now();
      const ua = String(req.headers['user-agent'] || '').slice(0, 200);
      db.run('INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, user_agent) VALUES (?,?,?,?,?,?)', sha256Hex(token), userId, now, now, now + config.session.idleDays * DAY, ua);
      res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: config.session.idleDays * DAY });
      return sha256Hex(token);
    },

    destroy(req, res) {
      if (req.session) db.run('DELETE FROM sessions WHERE id = ?', req.session.id);
      res.clearCookie(cookieName, cookieOptions(req));
    },

    csrfToken(sessionId) {
      return csrfTokenFor(config.secret, sessionId);
    },

    purgeExpired() {
      db.run('DELETE FROM sessions WHERE expires_at <= ?', Date.now());
    },
  };
}

export const requireUser = (req, _res, next) => (req.user ? next() : next(unauthorized()));
export const requireAdmin = (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  return req.user.role === 'admin' ? next() : next(forbidden());
};

/**
 * CSRF-Schutz für schreibende API-Aufrufe:
 *  1. Origin muss zur eigenen Seite passen (oder fehlen, wenn Sec-Fetch-Site nicht cross-site ist)
 *  2. angemeldete Nutzer müssen das an die Sitzung gebundene Token als Header senden
 */
export function csrfProtection({ config, sessions }) {
  const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
  return function csrf(req, _res, next) {
    if (SAFE.has(req.method)) return next();
    const origin = req.headers.origin;
    const expected = new Set([`${req.protocol}://${req.get('host')}`]);
    if (config.publicUrl) expected.add(config.publicUrl);
    if (origin) {
      if (!expected.has(origin)) return next(new AppError(403, 'CSRF_ORIGIN', 'Anfrage von fremdem Ursprung abgelehnt.'));
    } else if (req.headers['sec-fetch-site'] === 'cross-site') {
      return next(new AppError(403, 'CSRF_ORIGIN', 'Anfrage von fremdem Ursprung abgelehnt.'));
    }
    if (req.session) {
      const sent = req.headers['x-csrf-token'];
      if (typeof sent !== 'string' || !safeEqual(sent, sessions.csrfToken(req.session.id))) {
        return next(new AppError(403, 'CSRF_TOKEN', 'Sicherheits-Token ungültig. Bitte lade die Seite neu.'));
      }
    }
    return next();
  };
}
