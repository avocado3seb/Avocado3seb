// Einfacher In-Memory-Rate-Limiter (Fixed Window). Für mehrere Instanzen ersetzt man
// den Store durch Redis – die Schnittstelle (consume/peek/reset) bleibt gleich.
import { AppError } from './errors.js';

export class RateLimiter {
  constructor({ max, windowSec }) {
    this.max = max;
    this.windowMs = windowSec * 1000;
    this.hits = new Map();
    this.timer = setInterval(() => this.sweep(), Math.min(this.windowMs, 60_000));
    this.timer.unref?.();
  }

  /** @returns {{allowed:boolean, remaining:number, retryAfterSec:number}} */
  consume(key, now = Date.now()) {
    let e = this.hits.get(key);
    if (!e || e.reset <= now) {
      e = { count: 0, reset: now + this.windowMs };
      this.hits.set(key, e);
    }
    e.count++;
    const allowed = e.count <= this.max;
    return { allowed, remaining: Math.max(0, this.max - e.count), retryAfterSec: Math.max(1, Math.ceil((e.reset - now) / 1000)) };
  }

  /** Prüft, ob ein Schlüssel das Limit bereits erreicht hat, ohne zu zählen. */
  peek(key, now = Date.now()) {
    const e = this.hits.get(key);
    if (!e || e.reset <= now) return { blocked: false, retryAfterSec: 0 };
    return { blocked: e.count >= this.max, retryAfterSec: Math.max(1, Math.ceil((e.reset - now) / 1000)) };
  }

  reset(key) {
    this.hits.delete(key);
  }

  sweep(now = Date.now()) {
    for (const [k, e] of this.hits) if (e.reset <= now) this.hits.delete(k);
  }

  stop() {
    clearInterval(this.timer);
  }
}

/** Express-Middleware auf Basis des Limiters. */
export function rateLimit(limiter, keyFn = (req) => req.ip) {
  return (req, res, next) => {
    const r = limiter.consume(keyFn(req));
    res.setHeader('RateLimit-Remaining', String(r.remaining));
    if (!r.allowed) {
      res.setHeader('Retry-After', String(r.retryAfterSec));
      return next(new AppError(429, 'RATE_LIMITED', 'Zu viele Anfragen. Bitte warte kurz.', { retryAfterSec: r.retryAfterSec }));
    }
    return next();
  };
}
