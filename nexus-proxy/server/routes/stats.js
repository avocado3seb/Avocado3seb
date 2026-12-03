// Persönliche Statistiken: Seitenaufrufe, Ladezeiten, Top-Seiten, Kategorien.
import { Router } from 'express';
import { z, parse } from '../lib/validate.js';
import { requireUser } from '../middleware/session.js';

const DAY = 86_400_000;
export const LOAD_BUCKETS = [
  { id: 'lt200', max: 200 },
  { id: 'lt500', max: 500 },
  { id: 'lt1000', max: 1000 },
  { id: 'lt2000', max: 2000 },
  { id: 'lt5000', max: 5000 },
  { id: 'gte5000', max: Infinity },
];

const percentile = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function statsRoutes({ db, allowlist }) {
  const r = Router();
  r.use(requireUser);

  r.get('/', (req, res) => {
    const q = parse(z.object({
      days: z.coerce.number().int().refine((v) => [7, 30, 90, 365].includes(v), 'invalid').default(30),
      tz: z.coerce.number().int().min(-840).max(840).default(0),
    }), req.query);
    const uid = req.user.id;
    const now = Date.now();
    const since = now - q.days * DAY;
    const offsetSec = q.tz * 60;

    const totals = db.get('SELECT COUNT(*) AS views, COUNT(DISTINCT host) AS domains, COALESCE(AVG(load_ms),0) AS avg_ms, COALESCE(SUM(bytes),0) AS bytes FROM page_views WHERE user_id = ? AND ts >= ?', uid, since);
    const loads = db.all('SELECT load_ms FROM page_views WHERE user_id = ? AND ts >= ? ORDER BY load_ms LIMIT 20000', uid, since).map((x) => x.load_ms);
    const buckets = LOAD_BUCKETS.map((b) => ({ id: b.id, count: 0 }));
    for (const ms of loads) buckets[LOAD_BUCKETS.findIndex((b) => ms < b.max)].count++;

    const dailyRows = db.all(
      `SELECT strftime('%Y-%m-%d', ts/1000 + ?, 'unixepoch') AS day, COUNT(*) AS views, AVG(load_ms) AS avg_ms
         FROM page_views WHERE user_id = ? AND ts >= ? GROUP BY day`, offsetSec, uid, since);
    const byDay = new Map(dailyRows.map((d) => [d.day, d]));
    const daily = [];
    const todayShifted = new Date(now + offsetSec * 1000);
    for (let i = q.days - 1; i >= 0; i--) {
      const key = ymd(new Date(todayShifted.getTime() - i * DAY));
      const d = byDay.get(key);
      daily.push({ date: key, views: d?.views || 0, avgMs: Math.round(d?.avg_ms || 0) });
    }

    const hourRows = db.all(
      `SELECT CAST(strftime('%H', ts/1000 + ?, 'unixepoch') AS INTEGER) AS h, COUNT(*) AS n
         FROM page_views WHERE user_id = ? AND ts >= ? GROUP BY h`, offsetSec, uid, since);
    const hours = Array.from({ length: 24 }, (_, h) => hourRows.find((x) => x.h === h)?.n || 0);

    const top = db.all('SELECT host, COUNT(*) AS views, AVG(load_ms) AS avg_ms, MAX(category) AS category FROM page_views WHERE user_id = ? AND ts >= ? GROUP BY host ORDER BY views DESC, host LIMIT 8', uid, since);
    const topDomains = top.map((t) => ({ host: t.host, label: allowlist.map.get(t.host)?.label || t.host, category: t.category, views: t.views, avgMs: Math.round(t.avg_ms) }));
    const categories = db.all('SELECT category, COUNT(*) AS views FROM page_views WHERE user_id = ? AND ts >= ? GROUP BY category ORDER BY views DESC', uid, since);

    // Serie ("Streak"): aufeinanderfolgende Tage mit Aufrufen bis heute
    let streak = 0;
    for (let i = daily.length - 1; i >= 0; i--) {
      if (daily[i].views > 0) streak++;
      else if (i === daily.length - 1) continue; // heute darf noch leer sein
      else break;
    }

    const extra = {
      searches: db.get('SELECT COUNT(*) AS n FROM search_history WHERE user_id = ? AND searched_at >= ?', uid, since).n,
      favorites: db.get('SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?', uid).n,
      saved: db.get('SELECT COUNT(*) AS n FROM saved_pages WHERE user_id = ?', uid).n,
      sessions: db.get('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?', uid, now).n,
      activeDays: daily.filter((d) => d.views > 0).length,
    };

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      range: { days: q.days, since },
      totals: { views: totals.views, domains: totals.domains, avgMs: Math.round(totals.avg_ms), p50Ms: percentile(loads, 50), p95Ms: percentile(loads, 95), bytes: totals.bytes },
      today: daily[daily.length - 1]?.views || 0,
      streak,
      daily,
      hours,
      topDomains,
      categories,
      loadBuckets: buckets,
      extra,
    });
  });

  r.delete('/', (req, res) => {
    const { changes } = db.run('DELETE FROM page_views WHERE user_id = ?', req.user.id);
    res.json({ deleted: changes });
  });

  return r;
}
