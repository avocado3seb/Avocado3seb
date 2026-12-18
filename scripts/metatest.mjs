// Testet Profil, Fortschritt, Shop, Pass, Export/Import mit echten Headless-Matches
import { newProfile, saveProfile, loadActive, exportProfile, importProfile } from '../brawl/src/meta/save.js';
import * as P from '../brawl/src/meta/progress.js';
import { buildMatch } from '../brawl/src/sim/setup.js';
import { simulateHeadless } from '../brawl/src/sim/sim.js';
import { CHALLENGES, CAMPAIGN } from '../brawl/src/data/meta.js';
let fail = 0; const ok = (c, m) => { if (!c) { console.error('FEHLER:', m); fail++; } };
const p = newProfile('Test'); P.ensureFresh(p);
ok(p.daily.list.length === 3 && p.weekly.list.length === 5, 'Quests');
ok(P.canClaimLogin(p) && P.claimLogin(p), 'Login'); ok(!P.claimLogin(p), 'Login doppelt');
const modes = ['gemgrab', 'showdown', 'brawlball', 'bounty', 'heist', 'waves', 'bossfight', 'knockout'];
let n = 0;
for (const m of modes) {
  const cfg = buildMatch(m, { seed: 11 + n, profile: { selected: n % 6, name: 'Test', brawlers: p.brawlers } });
  const sim = simulateHeadless(cfg, 400);
  if (!sim.result) { sim.finish(null); }
  const out = P.applyMatch(p, sim.result, cfg, { sim });
  ok(out && Number.isFinite(out.coins) && Number.isFinite(out.trophies), 'Ergebnis ' + m);
  n++;
}
ok(p.stats.matches === modes.length, 'Matches gezählt'); ok(p.coins > 500, 'Münzen gestiegen');
for (const k of ['coins', 'gems', 'pp', 'xp']) ok(Number.isFinite(p[k]), 'finite ' + k);
// Shop & Upgrade
p.coins = 100000; p.pp = 100000; p.gems = 5000;
for (let i = 0; i < 10; i++) P.upgrade(p, 0); ok(p.brawlers[0].level === 11, 'Upgrade bis 11');
ok(P.buyBrawler(p, 10) === true, 'Brawler kaufen'); ok(P.buySkin(p, 's10_2') === true, 'Skin kaufen');
const offers = P.shopOffers(p); ok(offers.length >= 8, 'Angebote'); for (const o of offers) { const r = o.kind === 'gift' || o.cost ? P.buyOffer(p, o) : true; ok(r === true || typeof r === 'string', 'Angebot ' + o.id); }
// Pass
p.pass.xp = 5000; ok(P.passTier(p) === 25, 'Passstufe'); P.buyPass(p); ok(P.claimAllPass(p) > 20, 'Pass einlösen');
// Trophäenpfad
p.brawlers[0].trophies = 3000; ok(P.claimAllRoad(p) > 30, 'Pfad');
// Herausforderungen
p.stats.matches = 99999; let cl = 0; for (const c of CHALLENGES) if (P.claimChallenge(p, c.id)) cl++; ok(cl > 0, 'Challenges');
// Kampagne: jede Mission einmal bauen
for (const m of CAMPAIGN) { const cfg = buildMatch(m.mode, { seed: m.id, theme: m.theme, pveOpts: m.opts, scale: m.scale, profile: { selected: 0, name: 'T', brawlers: p.brawlers } }); ok(cfg.arena && cfg.players.length > 0, 'Kampagne ' + m.id); }
// Export/Import
saveProfile(p); const txt = exportProfile(p); const q = importProfile(txt); ok(q.id !== p.id && q.coins === p.coins, 'Import');
let bad = false; try { importProfile(txt.slice(0, -5) + 'AAAA'); } catch { bad = true; } ok(bad, 'Kaputter Import');
ok(loadActive(), 'Aktives Profil');
if (fail) { console.error(fail + ' Fehler'); process.exit(1); } console.log('Meta-Test ok:', P.totalTrophies(p), 'Trophäen,', cl, 'Herausforderungen eingelöst');
