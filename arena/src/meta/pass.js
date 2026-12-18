// Battle Pass: 100 Stufen, kostenlose und Premium-Spur, saisonal (monatlich)
import { CATALOG, RARITY } from '../data/cosmetics.js';
import { Rng, hashStr } from '../shared/util.js';
import { seasonIndex, seasonName } from './dates.js';
import { grant } from './progress.js';

export const PASS_TIERS = 100, PASS_XP = 500, PREMIUM_PRICE = 1500;
/** Belohnungsplan der Saison (deterministisch) */
export function passPlan(season = seasonIndex()) {
  const rng = new Rng(hashStr('pass' + season)); const shop = Object.values(CATALOG).filter((i) => i.src === 'shop'); const used = new Set(); const take = (types, rar) => { const c = shop.filter((i) => types.includes(i.type) && rar.includes(i.rarity) && !used.has(i.id)); if (!c.length) return null; const it = rng.pick(c); used.add(it.id); return it.id; };
  const plan = [];
  for (let t = 1; t <= PASS_TIERS; t++) {
    let free = { credits: 40 + Math.floor(t / 10) * 15 }, prem = { credits: 100 + t * 3 };
    if (t % 10 === 5) free = { item: take(['emote', 'fx'], ['common', 'uncommon']), credits: 50 };
    if (t % 5 === 0 && t !== 100) prem = { item: take(t % 20 === 0 ? ['char'] : ['wskin', 'emote', 'fx'], t >= 60 ? ['epic', 'rare'] : t >= 30 ? ['rare', 'uncommon'] : ['uncommon', 'common']) };
    if (t === 100) { free = { credits: 500, title: 'pass100' }; prem = { item: take(['wskin'], ['legendary']), credits: 1000 }; }
    if (t === 50) free = { credits: 300, item: take(['wskin'], ['uncommon']) };
    if (!free.item && !free.title) delete free.item; if (prem.item === null) prem = { credits: 400 };
    plan.push({ tier: t, free, prem });
  }
  return plan;
}
export function ensureSeason(p, date = new Date()) {
  const s = seasonIndex(date); if (p.pass.season !== s) { const first = p.pass.season === 0; p.pass = { season: s, xp: 0, claimed: [], claimedP: [] }; p.bpOwned = false; if (!first && p.rank) { p.rank.rp = Math.round(p.rank.rp * 0.7); p.rank.shield = 0; } return true; }
  return false;
}
export const passTier = (p) => Math.min(PASS_TIERS, Math.floor(p.pass.xp / PASS_XP));
export function addPassXp(p, amount) { const before = passTier(p); p.pass.xp = Math.min(PASS_TIERS * PASS_XP, p.pass.xp + Math.round(amount)); return passTier(p) - before; }
export function buyPremium(p) { if (p.bpOwned) return { ok: false, err: 'Bereits freigeschaltet' }; if (p.credits < PREMIUM_PRICE) return { ok: false, err: `Es fehlen ${PREMIUM_PRICE - p.credits} Credits` }; p.credits -= PREMIUM_PRICE; p.bpOwned = true; return { ok: true }; }
export function claim(p, tier, track, plan = passPlan(p.pass.season)) {
  const prem = track === 'prem'; if (tier > passTier(p)) return { ok: false, err: 'Stufe noch nicht erreicht' }; if (prem && !p.bpOwned) return { ok: false, err: 'Premium-Pass nicht freigeschaltet' };
  const list = prem ? p.pass.claimedP : p.pass.claimed; if (list.includes(tier)) return { ok: false, err: 'Bereits abgeholt' };
  const r = plan[tier - 1][prem ? 'prem' : 'free']; list.push(tier); if (r.credits) p.credits += r.credits; if (r.item) grant(p, r.item); if (r.title) grant(p, 'title:' + r.title); return { ok: true, reward: r };
}
export function claimAll(p) { const plan = passPlan(p.pass.season); let n = 0, cr = 0; for (let t = 1; t <= passTier(p); t++) for (const tr of p.bpOwned ? ['free', 'prem'] : ['free']) { const r = claim(p, t, tr, plan); if (r.ok) { n++; cr += r.reward.credits || 0; } } return { n, credits: cr }; }
export const describeReward = (r) => [r.credits ? `${r.credits} Credits` : '', r.item ? (CATALOG[r.item] || {}).name : '', r.title ? 'Titel' : ''].filter(Boolean).join(' + ');
export const rarityColor = (r) => RARITY[(r.item && CATALOG[r.item] || {}).rarity || 'common'].color;
export { seasonName };
