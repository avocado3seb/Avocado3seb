// Fortschritt: Belohnungen, Trophäen, Mastery, Quests, Pass, Shop, Saison. Alle Funktionen verändern das Profil direkt und liefern Texte/Ergebnisse für die UI.
import { BRAWLERS, RARITY, masteryLevel } from '../data/brawlers.js';
import { MODE_BY_ID } from '../data/modes.js';
import { t } from '../i18n.js';
import { dayNum, weekNum, seasonNum, RNG, hashStr, clamp } from '../util.js';
import {
  SKIN_BY_ID, SKINS, EMOTES, EMOTE_BY_ID, PINS, PIN_BY_ID, TITLES, BANNERS, FRAMES, BADGES, UPGRADE, MAX_LEVEL, accountXpNeed, DAILY_LOGIN, dailyMissions, weeklyChallenges,
  CHALLENGES, CHALLENGE_BY_ID, ACHIEVEMENTS, ACHIEVEMENT_BY_ID, TROPHY_ROAD, PASS_TIERS, PASS_XP_PER_TIER, passRewards, leagueOf, SEASON_REWARDS, CAMPAIGN, totalTrophies,
} from '../data/meta.js';

export { totalTrophies };
export const nBrawlersOwned = (p) => Object.values(p.brawlers).filter((b) => b.owned).length;
const nm = (id) => BRAWLERS[id]?.name || '?';

// ---------- Belohnungen ----------
export function describeReward(r) {
  const o = [];
  if (r.coins) o.push(`🪙 ${r.coins.toLocaleString('de')}`); if (r.gems) o.push(`💎 ${r.gems}`); if (r.pp) o.push(`⚡ ${r.pp} ${t('Kraftpunkte')}`); if (r.xp) o.push(`✨ ${r.xp} XP`);
  if (r.brawler != null) o.push(`🦸 ${nm(r.brawler)}`); if (r.skin) o.push(`🎨 ${SKIN_BY_ID[r.skin]?.name}`); if (r.emote) o.push(`${EMOTE_BY_ID[r.emote]?.glyph} ${t('Emote')}`); if (r.pin) o.push(`${PIN_BY_ID[r.pin]?.glyph} ${t('Pin')}`);
  if (r.title) o.push(`🏷️ ${TITLES.find((t) => t.id === r.title)?.name}`); if (r.pass) o.push(`🎫 ${r.pass} ${t('Pass-XP')}`);
  return o.join('  ');
}
export function grant(p, r, src) {
  if (!r) return;
  if (r.coins) { p.coins += r.coins; p.stats.coinsEarned += r.coins; } if (r.gems) p.gems += r.gems; if (r.pp) p.pp += r.pp;
  if (r.xp) addXp(p, r.xp);
  if (r.pass) addPassXp(p, r.pass);
  if (r.brawler != null) { const b = p.brawlers[r.brawler]; if (!b.owned) { b.owned = true; b.level = 1; } else p.pp += 100; }
  if (r.skin) { if (p.skins[r.skin]) p.gems += Math.round((SKIN_BY_ID[r.skin]?.gems || 30) / 4); else p.skins[r.skin] = 1; }
  if (r.emote) p.emotes[r.emote] = 1; if (r.pin) p.pins[r.pin] = 1; if (r.title) p.titles[r.title] = 1; if (r.banner) p.banners[r.banner] = 1; if (r.frame) p.frames[r.frame] = 1; if (r.badge) p.badges[r.badge] = 1;
}
export function addXp(p, xp) {
  p.xp += xp; const ups = [];
  while (p.level < 100 && p.xp >= accountXpNeed(p.level)) { p.xp -= accountXpNeed(p.level); p.level++; const r = { coins: 100 + p.level * 20, gems: p.level % 5 === 0 ? 10 : 0, pp: 30 }; grant(p, r); ups.push({ level: p.level, reward: r }); }
  if (p.level >= 100) p.xp = Math.min(p.xp, accountXpNeed(99));
  return ups;
}
export function addPassXp(p, xp) { p.pass.xp += xp; }
export const passTier = (p) => Math.min(PASS_TIERS, Math.floor(p.pass.xp / PASS_XP_PER_TIER));

// ---------- Tageswechsel, Login, Saison ----------
export function ensureFresh(p, now = Date.now()) {
  const day = dayNum(now), week = weekNum(now), sn = seasonNum(now); const events = [];
  if (p.daily.day !== day) { p.daily = { day, list: dailyMissions(day).map((m) => ({ ...m, prog: 0, claimed: false })), bonusClaimed: false }; }
  if (p.weekly.week !== week) { p.weekly = { week, list: weeklyChallenges(week).map((m) => ({ ...m, prog: 0, claimed: false })) }; }
  if (p.shop.day !== day) { p.shop = { day, bought: {}, free: -1 }; }
  if (p.login.last !== day) { p.login.streak = p.login.last === day - 1 ? p.login.streak + 1 : p.login.last === -1 ? 1 : 1; p.login.last = day; p.login.claimedDay = -1; events.push('login'); }
  if (p.season.n !== sn) {
    const t = totalTrophies(p); const lg = leagueOf(t);
    p.season.pending = { from: p.season.n, league: lg.id, reward: SEASON_REWARDS[lg.id].reward, trophies: t };
    for (const b of BRAWLERS) { const q = p.brawlers[b.id]; if (q.trophies > 500) q.trophies = 500 + Math.floor((q.trophies - 500) * 0.5); }
    p.season.n = sn; p.pass = { season: sn, xp: 0, premium: false, free: {}, prem: {} }; events.push('season');
  }
  return events;
}
export const loginReward = (p) => DAILY_LOGIN[(p.login.streak - 1) % 7];
export const canClaimLogin = (p) => p.login.claimedDay !== p.login.last;
export function claimLogin(p) { if (!canClaimLogin(p)) return null; const r = DAILY_LOGIN[(p.login.streak - 1) % 7]; p.login.claimedDay = p.login.last; grant(p, r); return r; }
export function claimSeason(p) { const s = p.season.pending; if (!s) return null; grant(p, s.reward); delete p.season.pending; return s; }

// ---------- Matchergebnis ----------
export function trophyDelta(mode, win, draw, place, count, trophies) {
  if (mode.trophy === 'none' || mode.engine === 'training') return 0;
  if (mode.trophy === 'place' && place) { const d = Math.round(10 - (place - 1) * (18 / Math.max(1, count - 1))); return trophies < 30 ? Math.max(0, d) : d; }
  if (draw) return 0;
  if (win) return trophies > 20000 ? 5 : trophies > 5000 ? 6 : trophies > 1000 ? 7 : 8;
  if (trophies < 30) return 0; return -(trophies < 100 ? 2 : trophies < 300 ? 4 : trophies < 800 ? 6 : 8);
}
const STAT_MAP = (s, extra) => ({ kills: s.kills, dmg: Math.round(s.dmg), heal: Math.round(s.heal), supers: s.supers, gadgets: s.gadgets, hypers: s.hypers, goals: s.goals, gems: s.gems, bushKills: s.bushKills, assists: s.assists, cubes: s.orbs, captures: s.captures, bossKills: extra.bossKills || 0 });

function bumpQuests(p, delta) {
  for (const list of [p.daily.list, p.weekly.list]) for (const q of list) { if (q.claimed) continue; q.prog = Math.min(q.n, q.prog + (delta[q.stat] || 0)); }
}
export function applyMatch(p, res, cfg, o = {}) {
  const mode = MODE_BY_ID[cfg.modeId]; const me = res.players.find((x) => x.human); if (!me) return null;
  const b = p.brawlers[me.brawler]; const win = res.winTeam != null && me.team === res.winTeam; const draw = res.winTeam == null && mode.trophy !== 'place';
  const fail = !!res.extra?.fail; const placeCount = res.extra?.teams || res.players.length;
  const s = me.stats; const isMvp = res.mvp === me.slot; const sim = o.sim;
  const bossWin = win && !!res.extra?.boss;
  const delta = { matches: 1, wins: win ? 1 : 0, ...STAT_MAP(s, { bossKills: bossWin ? 1 : 0 }) };
  if (win || draw === false) { /* keine Extra-Logik */ }
  const out = { win, draw, place: me.place, mvp: isMvp, trophies: 0, coins: 0, xp: 0, pp: 0, mastery: 0, pass: 0, levelUps: [], newDone: [], items: [], stats: s, rewardLines: [] };
  // Trophäen (nur wenn Brawler besessen & Modus zählt)
  const rated = !o.custom && !o.replay && !o.private && mode.trophy !== 'none';
  if (rated) {
    out.trophies = trophyDelta(mode, win, draw, me.place, placeCount, b.trophies);
    b.trophies = Math.max(0, b.trophies + out.trophies); b.highest = Math.max(b.highest, b.trophies);
  }
  // Belohnungen
  const rm = mode.reward || 1; const cheat = !!o.custom || (!!o.private && !o.online);
  const perf = clamp((s.kills * 0.12 + Math.min(1, s.dmg / 12000) * 0.4), 0, 1.2);
  let coins = Math.round(((win ? 35 : draw ? 22 : 12) + perf * 22 + (isMvp ? 15 : 0)) * rm);
  let xp = Math.round((win ? 40 : 22) + perf * 18 + (isMvp ? 10 : 0));
  let pp = win ? 10 + Math.round(perf * 8) : 4;
  let pass = Math.round((win ? 55 : 30) * Math.min(1.5, rm));
  if (mode.trophy === 'place') { const f = 1 - (me.place - 1) / Math.max(1, placeCount - 1); coins = Math.round((10 + f * 40) * rm); pp = Math.round(3 + f * 14); xp = Math.round(20 + f * 40); pass = Math.round(25 + f * 50); }
  if (mode.engine === 'training') { coins = 0; xp = 5; pp = 0; pass = 0; }
  if (o.eventBonus) { coins = Math.round(coins * 1.5); pass = Math.round(pass * 1.5); out.eventBonus = true; }
  if (cheat) { coins = Math.round(coins * 0.3); pp = 0; pass = Math.round(pass * 0.3); xp = Math.round(xp * 0.5); }
  if (res.extra?.waveRewards?.length) for (const w of res.extra.waveRewards) { coins += w.coins; p.gems += w.gems || 0; }
  if (sim?.waveRewards?.length && !res.extra?.waveRewards) for (const w of sim.waveRewards) { coins += w.coins; p.gems += w.gems || 0; }
  out.coins = coins; out.xp = xp; out.pp = pp; out.pass = pass;
  p.coins += coins; p.pp += pp; p.stats.coinsEarned += coins; addPassXp(p, pass); out.levelUps = addXp(p, xp);
  // Brawler-Statistik & Mastery
  b.matches++; if (win) b.wins++; b.kills += s.kills; b.dmg += Math.round(s.dmg); b.supers += s.supers;
  const mxp = Math.round(15 + me.score / 120 + (win ? 25 : 0)); const lvB = masteryLevel(b.mastery).level; b.mastery += mxp; out.mastery = mxp; const lvA = masteryLevel(b.mastery).level; if (lvA > lvB) { out.masteryUp = lvA; grant(p, { coins: 200 * lvA, pp: 40 * lvA }); out.rewardLines.push(`Mastery-Stufe ${lvA}: 🪙 ${200 * lvA}  ⚡ ${40 * lvA}`); }
  // Allgemeine Statistik
  const st = p.stats; st.matches++; if (win) st.wins++;
  for (const k of ['kills', 'dmg', 'heal', 'supers', 'gadgets', 'hypers', 'goals', 'gems', 'bushKills', 'assists', 'cubes', 'captures', 'bossKills']) st[k] = (st[k] || 0) + (delta[k] || 0);
  st.playMin += Math.round(res.time / 60); if (isMvp && win) st.mvps++; if (mode.engine === 'showdown' && me.place === 1) st.showWins++;
  st.streak = win ? st.streak + 1 : 0; st.bestStreak = Math.max(st.bestStreak, st.streak);
  const ms = (st.mode[cfg.modeId] ||= { played: 0, won: 0 }); ms.played++; if (win) ms.won++;
  bumpQuests(p, delta);
  // Kampagne
  if (o.campaignId != null) { const stars = campaignResult(p, o.campaignId, res, win); out.campaign = stars; }
  // Letzte Matches
  p.recent.unshift({ t: Date.now(), mode: cfg.modeId, brawler: me.brawler, win, draw, trophies: out.trophies, place: me.place }); p.recent.length = Math.min(p.recent.length, 20);
  out.newDone = newlyCompleted(p);
  return out;
}
export function applyForfeit(p, cfg, brawlerId) {
  const mode = MODE_BY_ID[cfg.modeId]; if (!mode || mode.trophy === 'none') return 0;
  const b = p.brawlers[brawlerId]; const d = Math.min(0, trophyDelta(mode, false, false, mode.trophy === 'place' ? 9 : 0, 10, b.trophies)) ; b.trophies = Math.max(0, b.trophies + d); p.stats.streak = 0; return d;
}

// ---------- Kampagne ----------
export function campaignResult(p, id, res, win) {
  const m = CAMPAIGN[id]; if (!m || !win) return 0;
  const x = res.extra || {}; let stars = 1; if ((x.deaths ?? 9) <= 1) stars++; if ((x.hpLeft ?? 0) >= 40 || (x.time && x.time < 150)) stars++;
  const old = p.campaign.done[id] || 0;
  if (!old) { grant(p, m.reward); p.stats.campaignDone++; }
  if (stars > old) { p.campaign.done[id] = stars; if (old) grant(p, { gems: stars - old }); }
  return stars;
}
export const campaignUnlocked = (p, id) => id === 0 || !!p.campaign.done[id - 1];

// ---------- Brawler verbessern / kaufen ----------
export const upgradeCost = (lvl) => ({ coins: UPGRADE.coins[lvl] ?? Infinity, pp: UPGRADE.pp[lvl] ?? Infinity }); // von lvl -> lvl+1
export function canUpgrade(p, id) { const b = p.brawlers[id]; if (!b.owned || b.level >= MAX_LEVEL) return false; const c = upgradeCost(b.level); return p.coins >= c.coins && p.pp >= c.pp; }
export function upgrade(p, id) { if (!canUpgrade(p, id)) return false; const b = p.brawlers[id]; const c = upgradeCost(b.level); p.coins -= c.coins; p.pp -= c.pp; b.level++; return b.level; }
export function brawlerPrice(id, disc = 0) { const r = RARITY[BRAWLERS[id].rarity].price; return { coins: Math.round(r.coins * (1 - disc)), gems: Math.round(r.gems * (1 - disc)) }; }
export function buyBrawler(p, id, cur = 'coins', disc = 0) {
  const b = p.brawlers[id]; if (b.owned) return 'Schon freigeschaltet'; const pr = brawlerPrice(id, disc); const cost = cur === 'gems' ? pr.gems : pr.coins;
  if ((cur === 'gems' ? p.gems : p.coins) < cost) return cur === 'gems' ? 'Nicht genug Edelsteine' : 'Nicht genug Münzen';
  if (cur === 'gems') p.gems -= cost; else p.coins -= cost; b.owned = true; b.level = 1; p.stats.purchases++; return true;
}
export function buySkin(p, skinId, disc = 0) {
  const s = SKIN_BY_ID[skinId]; if (!s) return 'Unbekannt'; if (p.skins[skinId]) return 'Schon im Besitz'; if (!p.brawlers[s.b].owned) return 'Brawler fehlt';
  const gem = Math.round(s.gems * (1 - disc)); if (p.gems < gem) return 'Nicht genug Edelsteine'; p.gems -= gem; p.skins[skinId] = 1; p.stats.purchases++; return true;
}
export function buySkinCoins(p, skinId) { const s = SKIN_BY_ID[skinId]; if (!s?.coins) return 'Nur mit Edelsteinen'; if (p.skins[skinId]) return 'Schon im Besitz'; if (!p.brawlers[s.b].owned) return 'Brawler fehlt'; if (p.coins < s.coins) return 'Nicht genug Münzen'; p.coins -= s.coins; p.skins[skinId] = 1; p.stats.purchases++; return true; }
export function buyEmote(p, id) { const e = EMOTE_BY_ID[id]; if (p.emotes[id]) return 'Schon im Besitz'; if (e.gems ? p.gems < e.gems : p.coins < e.coins) return e.gems ? 'Nicht genug Edelsteine' : 'Nicht genug Münzen'; if (e.gems) p.gems -= e.gems; else p.coins -= e.coins; p.emotes[id] = 1; p.stats.purchases++; return true; }
export function buyPin(p, id) { const e = PIN_BY_ID[id]; if (p.pins[id]) return 'Schon im Besitz'; if (p.coins < e.coins) return 'Nicht genug Münzen'; p.coins -= e.coins; p.pins[id] = 1; p.stats.purchases++; return true; }
export const unlockedSkins = (p, bid) => SKINS.filter((s) => s.b === bid && p.skins[s.id]);
export function setLoadout(p, kind, slot, id) { const arr = p.loadout[kind]; if ((kind === 'emotes' ? p.emotes : p.pins)[id]) arr[slot] = id; }

// ---------- Shop (täglich wechselnd) ----------
export function shopOffers(p, now = Date.now()) {
  const day = dayNum(now); const r = new RNG(hashStr('shop' + day)); const out = [];
  const unowned = BRAWLERS.filter((b) => !p.brawlers[b.id].owned); const pick = (arr) => arr[r.int(arr.length)];
  out.push({ id: 'gift', kind: 'gift', label: 'Tägliches Geschenk', icon: '🎁', reward: { coins: 150, pp: 50 }, free: true });
  if (unowned.length) { const b = pick(unowned); out.push({ id: 'b' + b.id, kind: 'brawler', ref: b.id, label: b.name, disc: 0.2, cost: brawlerPrice(b.id, 0.2), tag: '-20 %' }); }
  for (let i = 0; i < 3; i++) { const owned = BRAWLERS.filter((b) => p.brawlers[b.id].owned); const b = pick(owned); const sk = SKINS.filter((s) => s.b === b.id && !p.skins[s.id] && s.rarity !== 'season'); if (sk.length) { const s = pick(sk); out.push({ id: 's' + s.id, kind: 'skin', ref: s.id, label: s.name, disc: 0.25, cost: { gems: Math.round(s.gems * 0.75) }, tag: '-25 %' }); } }
  const ppPacks = [{ pp: 100, coins: 400 }, { pp: 350, coins: 1300 }, { pp: 1000, coins: 3400 }];
  ppPacks.forEach((x, i) => out.push({ id: 'pp' + i, kind: 'pp', label: `${x.pp} Kraftpunkte`, icon: '⚡', reward: { pp: x.pp }, cost: { coins: x.coins } }));
  const coinPacks = [{ coins: 500, gems: 15 }, { coins: 2000, gems: 50 }, { coins: 6000, gems: 140 }];
  coinPacks.forEach((x, i) => out.push({ id: 'co' + i, kind: 'coins', label: `${x.coins.toLocaleString('de')} Münzen`, icon: '🪙', reward: { coins: x.coins }, cost: { gems: x.gems } }));
  const em = EMOTES.filter((e) => !p.emotes[e.id]); if (em.length) { const e = pick(em); out.push({ id: 'e' + e.id, kind: 'emote', ref: e.id, label: 'Emote ' + e.glyph, cost: e.gems ? { gems: e.gems } : { coins: e.coins } }); }
  const pn = PINS.filter((e) => !p.pins[e.id]); if (pn.length) { const e = pick(pn); out.push({ id: 'p' + e.id, kind: 'pin', ref: e.id, label: 'Pin ' + e.glyph, cost: { coins: e.coins } }); }
  return out;
}
export function buyOffer(p, o) {
  if (p.shop.bought[o.id]) return 'Heute schon gekauft';
  if (o.kind === 'gift') { grant(p, o.reward); p.shop.bought[o.id] = 1; return true; }
  const c = o.cost || {}; if ((c.coins || 0) > p.coins) return 'Nicht genug Münzen'; if ((c.gems || 0) > p.gems) return 'Nicht genug Edelsteine';
  let res = true;
  if (o.kind === 'brawler') { if (p.brawlers[o.ref].owned) return 'Schon im Besitz'; p.coins -= c.coins || 0; p.gems -= c.gems || 0; const b = p.brawlers[o.ref]; b.owned = true; b.level = 1; }
  else if (o.kind === 'skin') { if (p.skins[o.ref]) return 'Schon im Besitz'; if (!p.brawlers[SKIN_BY_ID[o.ref].b].owned) return 'Brawler fehlt'; p.gems -= c.gems; p.skins[o.ref] = 1; }
  else if (o.kind === 'emote') { if (p.emotes[o.ref]) return 'Schon im Besitz'; p.coins -= c.coins || 0; p.gems -= c.gems || 0; p.emotes[o.ref] = 1; }
  else if (o.kind === 'pin') { if (p.pins[o.ref]) return 'Schon im Besitz'; p.coins -= c.coins; p.pins[o.ref] = 1; }
  else { p.coins -= c.coins || 0; p.gems -= c.gems || 0; grant(p, o.reward); }
  p.shop.bought[o.id] = 1; p.stats.purchases++; return res;
}
// Unbegrenzte Pakete (nicht tageslimitiert)
export function buyPack(p, o) { const c = o.cost; if ((c.coins || 0) > p.coins) return 'Nicht genug Münzen'; if ((c.gems || 0) > p.gems) return 'Nicht genug Edelsteine'; p.coins -= c.coins || 0; p.gems -= c.gems || 0; grant(p, o.reward); p.stats.purchases++; return true; }

// ---------- Quests / Herausforderungen / Erfolge / Pfad / Pass ----------
export function claimQuest(p, kind, i) { const q = (kind === 'weekly' ? p.weekly : p.daily).list[i]; if (!q || q.claimed || q.prog < q.n) return null; q.claimed = true; grant(p, q.reward); p.stats.dailyDone++; return q.reward; }
export function challengeProgress(p, c) { const v = Math.min(c.need, Math.floor(c.val(p))); return { v, need: c.need, done: v >= c.need, claimed: !!p.claimed.challenges[c.id] }; }
export function claimChallenge(p, id) { const c = CHALLENGE_BY_ID[id]; if (!c) return null; const s = challengeProgress(p, c); if (!s.done || s.claimed) return null; p.claimed.challenges[id] = 1; grant(p, c.reward); return c.reward; }
export const achievementProgress = (p, a) => { const v = Math.min(a.need, Math.floor(p.stats[a.stat] || 0)); return { v, need: a.need, done: v >= a.need, claimed: !!p.claimed.achievements[a.id] }; };
export function claimAchievement(p, id) { const a = ACHIEVEMENT_BY_ID[id]; if (!a) return null; const s = achievementProgress(p, a); if (!s.done || s.claimed) return null; p.claimed.achievements[id] = 1; grant(p, a.reward); if (a.title) p.titles[a.title] = 1; if (a.badge) p.badges[a.badge] = 1; return a.reward; }
export function claimableCount(p) {
  let n = 0; for (const c of CHALLENGES) { const s = challengeProgress(p, c); if (s.done && !s.claimed) n++; } return n;
}
function newlyCompleted(p) {
  const out = []; p._seen ||= {};
  for (const a of ACHIEVEMENTS) { const s = achievementProgress(p, a); if (s.done && !s.claimed && !p._seen[a.id]) { p._seen[a.id] = 1; out.push({ type: 'Erfolg', name: a.name, icon: a.icon }); } }
  for (const q of [...p.daily.list, ...p.weekly.list]) { const k = 'q' + q.id + p.daily.day; if (q.prog >= q.n && !q.claimed && !p._seen[k]) { p._seen[k] = 1; out.push({ type: 'Aufgabe', name: q.text, icon: '✅' }); } }
  return out;
}
export const roadState = (p) => { const t = totalTrophies(p); return TROPHY_ROAD.map((r) => ({ ...r, reached: t >= r.at, claimed: !!p.claimed.road[r.i] })); };
export function claimRoad(p, i) { const r = TROPHY_ROAD[i]; if (!r || p.claimed.road[i] || totalTrophies(p) < r.at) return null; p.claimed.road[i] = 1; grant(p, r.reward); return r.reward; }
export function claimAllRoad(p) { let n = 0; for (const r of TROPHY_ROAD) if (totalTrophies(p) >= r.at && !p.claimed.road[r.i]) { claimRoad(p, r.i); n++; } return n; }
let _passCache = { s: -1, v: null };
export const passList = (p) => { if (_passCache.s !== p.pass.season) _passCache = { s: p.pass.season, v: passRewards(p.pass.season) }; return _passCache.v; };
export function claimPass(p, tier, which) { if (tier > passTier(p)) return null; const e = passList(p)[tier - 1]; const store = which === 'prem' ? p.pass.prem : p.pass.free; if (store[tier]) return null; if (which === 'prem' && !p.pass.premium) return null; store[tier] = 1; grant(p, which === 'prem' ? e.prem : e.free); return which === 'prem' ? e.prem : e.free; }
export function claimAllPass(p) { let n = 0; const t = passTier(p); for (let i = 1; i <= t; i++) { if (claimPass(p, i, 'free')) n++; if (p.pass.premium && claimPass(p, i, 'prem')) n++; } return n; }
export function buyPass(p, price = 169) { if (p.pass.premium) return 'Schon aktiv'; if (p.gems < price) return 'Nicht genug Edelsteine'; p.gems -= price; p.pass.premium = true; return true; }
export function buyPassTier(p, price = 25) { if (passTier(p) >= PASS_TIERS) return 'Bereits Maximum'; if (p.gems < price) return 'Nicht genug Edelsteine'; p.gems -= price; p.pass.xp = (passTier(p) + 1) * PASS_XP_PER_TIER; return true; }

// ---------- Profil ----------
export function setLook(p, key, id) { const lists = { title: p.titles, banner: p.banners, frame: p.frames, badge: p.badges }; if (key === 'icon') { p.look.icon = id; return true; } if (lists[key]?.[id] || id == null) { p.look[key] = id; return true; } return false; }
export function ownedTitle(p, id) { return !!p.titles[id]; }
export function unlockCosmetic(p, kind, id, cost) { const m = { banner: p.banners, frame: p.frames, title: p.titles }[kind]; if (m[id]) return 'Schon im Besitz'; if (p.coins < cost) return 'Nicht genug Münzen'; p.coins -= cost; m[id] = 1; return true; }
export { BANNERS, FRAMES, BADGES, TITLES };
