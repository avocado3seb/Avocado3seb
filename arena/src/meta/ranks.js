// Ränge: Bronze … Meister (je 3 Stufen) und Elite. Rang-Punkte (RP), Schutzschild, Platzierungsspiele, Abbruch-Strafe
import { RANKS } from '../data/cosmetics.js';

export const RP_PER_TIER = 100;
export const TIER_LIST = []; for (const r of RANKS) for (let t = r.tiers; t >= 1; t--) TIER_LIST.push({ rank: r, tier: t, name: r.tiers === 1 ? r.name : `${r.name} ${'I'.repeat(t)}`, color: r.color });
export const ELITE_RP = (TIER_LIST.length - 1) * RP_PER_TIER;
export function rankOf(rp) {
  rp = Math.max(0, Math.round(rp)); const idx = Math.min(TIER_LIST.length - 1, Math.floor(rp / RP_PER_TIER)); const t = TIER_LIST[idx];
  return { ...t, idx, into: idx === TIER_LIST.length - 1 ? rp - ELITE_RP : rp % RP_PER_TIER, rp, elite: idx === TIER_LIST.length - 1 };
}
export const PLACEMENT_MATCHES = 5;
/** Ergebnis eines Ranglistenspiels. res: {win, draw, k, d, a, diff (0..3)} */
export function applyRanked(p, res) {
  const R = p.rank; const before = rankOf(R.rp); const place = R.placed < PLACEMENT_MATCHES; const perf = Math.max(-6, Math.min(8, Math.round((res.k - res.d) / 2 + res.a / 4)));
  let d; if (res.draw) d = 0; else if (res.win) d = 22 + Math.max(0, perf) + (res.diff || 0) * 2; else d = -(16 + Math.max(-perf, 0)) + Math.max(0, perf > 0 ? Math.floor(perf / 2) : 0);
  if (place) d = Math.round(d * 1.6) + (res.win ? 20 : 0);
  if (!res.win && !res.draw && !place && R.shield > 0 && d < 0 && R.rp + d < Math.floor(R.rp / RP_PER_TIER) * RP_PER_TIER) { R.shield--; d = -(R.rp % RP_PER_TIER); if (R.rp % RP_PER_TIER === 0) d = 0; }
  R.rp = Math.max(0, R.rp + d); R.placed++; const after = rankOf(R.rp); if (after.idx > before.idx) R.shield = 1; R.peak = Math.max(R.peak, R.rp);
  R.history.push({ t: Date.now(), d, rp: R.rp }); if (R.history.length > 40) R.history.shift();
  return { delta: d, before, after, promoted: after.idx > before.idx, demoted: after.idx < before.idx, placement: place };
}
/** Ranglistenspiel verlassen = Niederlage + Zusatzstrafe */
export function applyQuit(p) { const R = p.rank; const before = rankOf(R.rp); R.rp = Math.max(0, R.rp - 30); R.placed++; R.history.push({ t: Date.now(), d: -30, rp: R.rp, quit: true }); return { delta: -30, before, after: rankOf(R.rp) }; }
export const diffForRank = (rp) => Math.min(3, Math.floor(rankOf(rp).idx / 5));
