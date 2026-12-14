import { describe, it, expect } from 'vitest';
import { newProfile } from '../src/meta/profile.js';
import { xpNeed, totalXpTo, addXp, MAX_LEVEL, syncWeapons, buyWeapon } from '../src/meta/progress.js';
import { dailyOffers, weeklyOffers, buyItem, equip, cosOf } from '../src/meta/shop.js';
import { passPlan, addPassXp, passTier, claim, buyPremium, PASS_TIERS, ensureSeason, claimAll } from '../src/meta/pass.js';
import { rankOf, applyRanked, TIER_LIST, applyQuit } from '../src/meta/ranks.js';
import { ensureMissions, progressMissions, TEMPLATES, rewardOf } from '../src/meta/missions.js';
import { checkAchievements, ACHIEVEMENTS } from '../src/meta/achievements.js';
import { processMatch, dailyLogin, settleQuit } from '../src/meta/rewards.js';
import { activeEvent, xpMultiplier, EVENTS, eventShop } from '../src/meta/events.js';
import { CATALOG, EMOTES } from '../src/data/cosmetics.js';
import { WEAPON_LIST } from '../src/shared/weapons.js';

const P = () => newProfile('Test');
const res = (o = {}) => ({ win: true, draw: false, duration: 300, rows: [{ uid: 'x', k: 10, d: 5, a: 3, hs: 4, pts: 900, dmg: 1500, shots: 200, hits: 80, best: 4, ms: 10 }], ...o });

describe('Fortschritt', () => {
  it('bis Level 500 levelbar, danach Deckel', () => {
    const p = P(); addXp(p, totalXpTo(MAX_LEVEL)); expect(p.level).toBe(MAX_LEVEL); const r = addXp(p, 9999); expect(r.ups.length).toBe(0); expect(p.level).toBe(MAX_LEVEL);
    expect(xpNeed(1)).toBeGreaterThan(200); expect(xpNeed(499)).toBeLessThan(7000);
  });
  it('Level-Ups geben Credits, Rahmen, Titel', () => { const p = P(); const c0 = p.credits; const r = addXp(p, totalXpTo(100)); expect(p.level).toBe(100); expect(p.credits).toBeGreaterThan(c0); expect(p.owned).toContain('frame:gold'); expect(p.owned).toContain('title:level100'); expect(r.ups.length).toBe(99); });
  it('Waffen: Level-Sperre, Kauf, Preis', () => {
    const p = P(); const w = WEAPON_LIST.find((x) => x.unlock > 1 && x.price > 0); expect(buyWeapon(p, w.id).ok).toBe(false); p.level = w.unlock; p.credits = w.price - 1; expect(buyWeapon(p, w.id).err).toMatch(/Credits/); p.credits = w.price; expect(buyWeapon(p, w.id).ok).toBe(true); expect(p.weapons).toContain(w.id); expect(p.credits).toBe(0);
    const q = P(); q.level = 500; syncWeapons(q); for (const x of WEAPON_LIST) if (x.price === 0) expect(q.weapons).toContain(x.id);
  });
});
describe('Shop', () => {
  it('Angebote sind deterministisch je Tag, 6 täglich + 3 wöchentlich', () => {
    const d = new Date(2026, 5, 3); const a = dailyOffers(d), b = dailyOffers(d); expect(a).toEqual(b); expect(a.length).toBe(6); expect(weeklyOffers(d).length).toBe(3); expect(dailyOffers(new Date(2026, 5, 4))).not.toEqual(a);
    for (const o of a) expect(CATALOG[o.id].src).toBe('shop');
  });
  it('Kaufen, Doppelkauf, Geldmangel, Ausrüsten', () => {
    const p = P(); const it = Object.values(CATALOG).find((i) => i.type === 'wskin' && i.rarity === 'common' && i.src === 'shop'); p.credits = it.price - 1; expect(buyItem(p, it.id).ok).toBe(false); p.credits = it.price; expect(buyItem(p, it.id).ok).toBe(true); expect(buyItem(p, it.id).ok).toBe(false); expect(p.credits).toBe(0);
    expect(equip(p, it.id).ok).toBe(true); expect(p.eq.skins[it.w]).toBe(it.style); expect(equip(p, 'char:phantom').ok).toBe(false); expect(cosOf(p).skins[it.w]).toBe(it.style);
    const em = Object.values(CATALOG).filter((i) => i.type === 'emote' && i.src === 'shop').slice(0, 2); for (const e of em) { p.owned.push(e.id); } equip(p, em[0].id, 1); equip(p, em[1].id, 2); expect(p.eq.emotes.filter(Boolean).length).toBe(3); equip(p, em[0].id, 3); expect(p.eq.emotes.filter((x) => x === em[0].ref).length).toBe(1);
  });
});
describe('Battle Pass', () => {
  it('100 Stufen mit Belohnungen in beiden Spuren', () => { const plan = passPlan(30000); expect(plan.length).toBe(PASS_TIERS); for (const t of plan) { expect(t.free.credits || t.free.item || t.free.title).toBeTruthy(); expect(t.prem.credits || t.prem.item).toBeTruthy(); } expect(plan[99].prem.item).toBeTruthy(); expect(passPlan(30000)).toEqual(plan); });
  it('XP → Stufen, Abholen, Premium nötig', () => {
    const p = P(); ensureSeason(p, new Date(2026, 5, 1)); addPassXp(p, 500 * 10 + 5); expect(passTier(p)).toBe(10); expect(claim(p, 11, 'free').ok).toBe(false); const c0 = p.credits; expect(claim(p, 1, 'free', passPlan(p.pass.season)).ok).toBe(true); expect(p.credits).toBeGreaterThan(c0); expect(claim(p, 1, 'free').ok).toBe(false); expect(claim(p, 1, 'prem').ok).toBe(false);
    p.credits = 1500; expect(buyPremium(p).ok).toBe(true); expect(p.credits).toBe(0); expect(claim(p, 1, 'prem').ok).toBe(true); const r = claimAll(p); expect(r.n).toBeGreaterThan(5);
  });
  it('neue Saison setzt zurück', () => { const p = P(); ensureSeason(p, new Date(2026, 4, 1)); addPassXp(p, 3000); p.bpOwned = true; expect(ensureSeason(p, new Date(2026, 5, 1))).toBe(true); expect(p.pass.xp).toBe(0); expect(p.bpOwned).toBe(false); });
});
describe('Ränge', () => {
  it('19 Stufen: Bronze–Meister je 3 + Elite', () => { expect(TIER_LIST.length).toBe(19); expect(rankOf(0).name).toBe('Bronze III'); expect(rankOf(100).name).toBe('Bronze II'); expect(rankOf(99999).name).toBe('Elite'); expect(rankOf(99999).elite).toBe(true); });
  it('Sieg +, Niederlage -, Schutzschild, Platzierung, Quit', () => {
    const p = P(); const r1 = applyRanked(p, { win: true, k: 10, d: 3, a: 2, diff: 1 }); expect(r1.delta).toBeGreaterThan(20); expect(r1.placement).toBe(true);
    for (let i = 0; i < 5; i++) applyRanked(p, { win: true, k: 8, d: 4, a: 0, diff: 1 }); expect(p.rank.rp).toBeGreaterThan(100); const peak = p.rank.rp; const l = applyRanked(p, { win: false, k: 3, d: 9, a: 0, diff: 1 }); expect(l.delta).toBeLessThan(0); expect(p.rank.rp).toBeLessThan(peak); expect(p.rank.rp).toBeGreaterThanOrEqual(0);
    const q = applyQuit(p); expect(q.delta).toBeLessThan(0); const z = P(); applyQuit(z); expect(z.rank.rp).toBe(0);
  });
  it('abgebrochenes Rang-Spiel wird bestraft', () => { const p = P(); p.rank.rp = 300; p.activeRanked = { t: 1 }; const r = settleQuit(p); expect(r.delta).toBe(-30); expect(p.rank.rp).toBe(270); expect(p.activeRanked).toBe(null); expect(settleQuit(p)).toBe(null); });
});
describe('Missionen / Erfolge / Ereignisse', () => {
  it('täglich 3, wöchentlich 3, monatlich 1; Fortschritt und Deckel', () => {
    const p = P(); const d = new Date(2026, 2, 5); ensureMissions(p, d); expect(p.missions.daily.list.length).toBe(3); expect(p.missions.weekly.list.length).toBe(3); expect(p.missions.monthly.list.length).toBe(1);
    const again = P(); ensureMissions(again, d); expect(again.missions.daily.list).toEqual(p.missions.daily.list);
    const done = progressMissions(p, { kills: 999, headshots: 999, wins: 99, matches: 99, assists: 99, damage: 99999, melee: 99, flags: 99, minutes: 99, streak: 9, kills_ar: 99, kills_smg: 99, kills_sniper: 99, kills_sg: 99, kills_pistol: 99 }); expect(done.length).toBeGreaterThan(2); for (const m of p.missions.daily.list) expect(m.prog).toBe(m.goal);
    expect(rewardOf('daily').xp).toBeGreaterThan(0); expect(TEMPLATES.length).toBeGreaterThan(10);
  });
  it('Erfolge schalten frei, einmalig, mit Credits/Titel', () => { const p = P(); p.stats.kills = 120; const a = checkAchievements(p); expect(a.map((x) => x.id)).toContain('first_blood'); expect(a.map((x) => x.id)).toContain('kills_100'); expect(checkAchievements(p).length).toBe(0); expect(ACHIEVEMENTS.length).toBeGreaterThan(35); p.stats.matches = 100; checkAchievements(p); expect(p.owned).toContain('title:veteran'); });
  it('Ereignisse: Winter aktiv im Dezember, Multiplikator, Ereignis-Shop', () => { expect(activeEvent(new Date(2026, 11, 14)).id).toBe('winter'); expect(activeEvent(new Date(2026, 4, 2))).toBe(null); expect(xpMultiplier(new Date(2026, 11, 14))).toBe(1.5); expect(xpMultiplier(new Date(2026, 4, 2))).toBe(1.25); expect(xpMultiplier(new Date(2026, 4, 5))).toBe(1); for (const e of EVENTS) expect(eventShop(e, 2026).length).toBeGreaterThan(2); expect(EMOTES.length).toBe(12); });
});
describe('Match-Auswertung', () => {
  it('Sieg: XP, Credits, Pass, Statistik, Verlauf, Missionen', () => {
    const p = P(); p.uid = 'x'; const d = new Date(2026, 4, 6); const r = processMatch(p, res(), { modeId: 'tdm', mapId: 'foundry', diff: 1, date: d, extra: { perWeapon: { vx7: 8, knife: 2 }, melee: 2 } });
    expect(r.xp).toBeGreaterThan(150); expect(r.firstWin).toBe(true); expect(p.stats.matches).toBe(1); expect(p.stats.wins).toBe(1); expect(p.stats.kills).toBe(10); expect(p.stats.perClass.ar).toBe(8); expect(p.history.length).toBe(1); expect(p.pass.xp).toBe(r.xp); expect(p.credits).toBeGreaterThan(600); expect(p.stats.perMode.tdm.w).toBe(1);
    const r2 = processMatch(p, res({ win: false }), { modeId: 'tdm', mapId: 'foundry', diff: 1, date: d, extra: {} }); expect(r2.firstWin).toBe(false); expect(r2.xp).toBeLessThan(r.xp); expect(p.stats.losses).toBe(1);
  });
  it('Training gibt keine Match-Statistik; Aim/Parkour-Bestwerte', () => {
    const p = P(); p.uid = 'x'; const r = processMatch(p, res({ aim: { score: 40, kills: 40 }, duration: 60 }), { modeId: 'aim', mapId: 'range', diff: 1, aimVariant: 'flick' }); expect(p.stats.matches).toBe(0); expect(p.bests.aim.flick).toBe(40); expect(r.xp).toBeGreaterThan(0);
    const pr = processMatch(p, res({ rows: [{ uid: 'x', fin: 75.5, k: 0, d: 0, a: 0, hs: 0, pts: 0, dmg: 0, ms: 7550 }] }), { modeId: 'parkour', mapId: 'parkour1', diff: 1 }); expect(p.bests.parkour).toBe(75.5); expect(pr.newBest).toBe(true); expect(pr.ach.map((a) => a.id)).toContain('parkour');
  });
  it('Rangliste verändert RP; tägliche Anmeldung mit Serie', () => {
    const p = P(); p.uid = 'x'; const r = processMatch(p, res(), { modeId: 'ranked', mapId: 'foundry', diff: 1, ranked: true, extra: {} }); expect(r.rank.delta).toBeGreaterThan(0); expect(p.rank.rp).toBeGreaterThan(0);
    const l1 = dailyLogin(p, new Date(2026, 0, 1)); expect(l1.streak).toBe(1); expect(dailyLogin(p, new Date(2026, 0, 1))).toBe(null); expect(dailyLogin(p, new Date(2026, 0, 2)).streak).toBe(2); expect(dailyLogin(p, new Date(2026, 0, 5)).streak).toBe(1);
  });
});
