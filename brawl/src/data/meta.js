// Meta-Inhalte: Skins (500), Emotes (100), Pins (100), Titel, Banner, Rahmen, Abzeichen, Quests, Herausforderungen (1000+), Erfolge,
// Battle Pass (100 Stufen), Trophäenpfad (bis 100000), Ligen, Kampagne (50 Missionen), News, FAQ, Patchnotes, Tipps
import { RNG, hashStr, hslToHex } from '../util.js';
import { BRAWLERS, RARITY } from './brawlers.js';
import { MODES } from './modes.js';
import { BOSSES, BOSS_KEYS } from './bosses.js';
import { THEMES } from './world.js';

// ---------- Skins: 5 je Brawler = 500 ----------
export const SKIN_RARITY = {
  rare: { id: 'rare', name: 'Selten', color: '#4cc3ff', gems: 29, order: 0 },
  epic: { id: 'epic', name: 'Episch', color: '#b266ff', gems: 79, order: 1 },
  legendary: { id: 'legendary', name: 'Legendär', color: '#ffd23c', gems: 149, order: 2 },
  mythic: { id: 'mythic', name: 'Mythisch', color: '#ff4d5e', gems: 299, order: 3 },
  season: { id: 'season', name: 'Saison', color: '#35d07f', gems: 199, order: 4 },
};
const SKIN_NAMES = {
  rare: ['Frostbiss', 'Neon-Edition', 'Zuckerguss', 'Waldgeist', 'Sonnenbrand', 'Nachtschicht', 'Retro-Look', 'Pastell', 'Rostiger Held', 'Wellenreiter'],
  epic: ['Kosmos', 'Lavaguss', 'Phantom', 'Kristall', 'Gewitter', 'Samurai', 'Vampir', 'Cyber-Edition', 'Dschungelkönig', 'Mondschein'],
  legendary: ['Goldrausch', 'Drachenblut', 'Sternenstaub', 'Eisfürst', 'Schattenmeister', 'Phönix', 'Regenbogen', 'Königlich', 'Titan', 'Weltraumheld'],
  mythic: ['Götterdämmerung', 'Ewige Flamme', 'Void-Walker', 'Himmelsstürmer', 'Urzeit-Titan', 'Chronos', 'Nova-Erbe', 'Weltenbrecher', 'Seelenfänger', 'Zenit'],
};
const SEASONS = [['halloween', 'Spuk', '#ff7a1a', 'pumpkin'], ['xmas', 'Winterzauber', '#ff4d6d', 'snow'], ['easter', 'Frühlingsfest', '#9ef01a', 'egg'], ['summer', 'Sommerparty', '#ffd60a', 'sun'], ['space', 'Sternenfest', '#9d4edd', 'star'], ['pirate', 'Piratenwoche', '#caa56a', 'anchor'], ['dragon', 'Drachentanz', '#ff4d4d', 'fire'], ['robot', 'Roboterfest', '#00b4d8', 'gear'], ['birthday', 'Geburtstag', '#ff70a6', 'balloon'], ['anniv', 'Jubiläum', '#ffd23c', 'confetti']];
const PROJ_FX = ['sparkle', 'fire', 'ice', 'bubbles', 'hearts', 'stars', 'pixel', 'rainbow', 'leaf', 'bolt'];
const AURA = ['glow', 'flames', 'snow', 'petals', 'embers', 'stars', 'bubbles', 'bolts', 'smoke', 'rainbow'];

export const SKINS = [];
BRAWLERS.forEach((b) => {
  const r = new RNG(hashStr('skin' + b.id));
  const hue = b.colors.hue;
  const mk = (n, rar, hOff, sat, light, fx, aura, extra = {}) => {
    const h = (hue + hOff + 360) % 360;
    const S = SKIN_RARITY[rar];
    const nm = extra.nm || SKIN_NAMES[rar][(b.id * 3 + n) % 10];
    SKINS.push({
      id: `s${b.id}_${n}`, b: b.id, n, name: `${b.short} · ${nm}`, rarity: rar, event: extra.event || null,
      c1: hslToHex(h, sat, light), c2: hslToHex(h + 36, sat - 6, light - 12), c3: hslToHex(h + 170, 85, 62),
      projColor: hslToHex(h + 170 + r.int(30), 90, 64), fx: { proj: fx, aura }, gems: S.gems, coins: rar === 'rare' ? 1500 + b.rarity * 700 : null, tint: extra.tint || null,
    });
  };
  mk(1, 'rare', r.int(2) ? 40 : -50, 70, 56, null, null);
  mk(2, 'epic', 120 + r.int(60), 80, 52, PROJ_FX[(b.id + 1) % 10], null);
  mk(3, 'legendary', 200 + r.int(100), 85, 58, PROJ_FX[(b.id + 3) % 10], AURA[(b.id + 2) % 10]);
  mk(4, 'mythic', 280 + r.int(60), 95, 50, PROJ_FX[(b.id + 6) % 10], AURA[(b.id + 5) % 10]);
  const S5 = SEASONS[b.id % SEASONS.length];
  mk(5, 'season', 0, 75, 55, PROJ_FX[(b.id + 4) % 10], AURA[(b.id + 7) % 10], { nm: S5[1], event: S5[0], tint: S5[2] });
});
export const SKIN_BY_ID = Object.fromEntries(SKINS.map((s) => [s.id, s]));
export const skinsOf = (bid) => SKINS.filter((s) => s.b === bid);
export const SEASON_EVENTS = SEASONS.map(([id, name, color, deco]) => ({ id, name, color, deco }));
// Welches Saison-Event läuft gerade (rotiert alle 30/10 Tage)?
export const currentEvent = (day) => SEASON_EVENTS[Math.floor(day / 3) % SEASON_EVENTS.length];

// ---------- Emotes (100) & Pins (100) ----------
const EMO = '😀 😎 😂 😡 😭 😱 🥳 🤔 😴 🤯 😈 🥺 😏 🤩 🙄 😇 🤪 🥶 🥵 🤑 👍 👎 👏 🙌 💪 🤝 ✌️ 🤞 🫡 🙏 👋 🤙 ❤️ 💔 💯 🔥 ⚡ ⭐ 🌟 💥 💫 🎉 🎊 🏆 🥇 👑 💎 🪙 🎁 🎈 🍀 🌈 ☀️ 🌙 ❄️ 🌊 🌋 🌵 🌴 🍕 🍔 🍟 🍦 🍩 🍪 🍉 🍓 🥑 🍌 ☕ 🧃 🐱 🐶 🦊 🐻 🐼 🐸 🐵 🦁 🐯 🐲 🦖 🦄 🐙 🦈 🐧 🦉 🤖 👾 👻 💀 🎃 🛸 🚀 ⚔️ 🛡️ 🏹 💣 🎯 🎮 🎲 🎸 🎺 🥁 🔔 🧿 🪄 🔮'.split(' ');
export const EMOTES = EMO.slice(0, 100).map((g, i) => ({ id: 'e' + i, glyph: g, name: `Emote ${i + 1}`, free: i < 8, coins: i < 8 ? 0 : 200 + (i % 10) * 150, gems: i >= 60 ? 20 + (i % 5) * 10 : 0, rare: i >= 60 }));
const PIN_BG = ['#ff4d5e', '#3b8cff', '#35d07f', '#ffd23c', '#b266ff', '#ff8a3c', '#2ee6d6', '#ff6fb1'];
export const PINS = EMO.slice(100 - 100 + 20, 120).concat(EMO.slice(0, 80)).slice(0, 100).map((g, i) => ({ id: 'p' + i, glyph: g, bg: PIN_BG[i % 8], name: `Pin ${i + 1}`, free: i < 10, coins: i < 10 ? 0 : 100 + (i % 10) * 90 }));
export const EMOTE_BY_ID = Object.fromEntries(EMOTES.map((e) => [e.id, e]));
export const PIN_BY_ID = Object.fromEntries(PINS.map((e) => [e.id, e]));

// ---------- Titel, Banner, Rahmen, Abzeichen ----------
export const TITLES = [
  ['t0', 'Neuling', 0], ['t1', 'Kämpfer', 1], ['t2', 'Veteran', 1], ['t3', 'Arena-Legende', 1], ['t4', 'Sammler', 1], ['t5', 'Gemjäger', 1], ['t6', 'Torschütze', 1], ['t7', 'Bossbezwinger', 1], ['t8', 'Überlebenskünstler', 1], ['t9', 'Schnellste Pfote', 1],
  ['t10', 'Teamplayer', 1], ['t11', 'Meister der Supers', 1], ['t12', 'Pfadfinder', 1], ['t13', 'Kartenbauer', 1], ['t14', 'Skin-Liebhaber', 1], ['t15', 'Trophäenjäger', 1], ['t16', 'Unaufhaltsam', 1], ['t17', 'Eiskalt', 1], ['t18', 'Feuerkopf', 1], ['t19', 'Schattenläufer', 1],
  ['t20', 'Sternenkind', 1], ['t21', 'Legende der Liga', 1], ['t22', 'Master', 1], ['t23', 'Pass-Profi', 1], ['t24', 'Clan-Herz', 1], ['t25', 'Champion', 1], ['t26', 'Hypercharged', 1], ['t27', 'Gadget-Genie', 1], ['t28', 'Sprint-König', 1], ['t29', 'Wellenbrecher', 1],
  ['t30', 'Kronenträger', 1], ['t31', 'Kopfgeldjäger', 1], ['t32', 'Zonen-Wächter', 1], ['t33', 'Tresorknacker', 1], ['t34', 'Flaggenräuber', 1], ['t35', 'Ballkünstler', 1], ['t36', 'Parkour-Profi', 1], ['t37', 'Allrounder', 1], ['t38', 'Avocado-Fan', 1], ['t39', 'Arena-Gott', 1],
].map(([id, name, locked]) => ({ id, name, locked: !!locked }));
export const BANNERS = Array.from({ length: 60 }, (_, i) => { const h = (i * 37) % 360; return { id: 'b' + i, name: `Banner ${i + 1}`, c1: `hsl(${h},75%,50%)`, c2: `hsl(${(h + 60) % 360},80%,35%)`, pat: i % 6, locked: i >= 6 }; });
export const FRAMES = Array.from({ length: 20 }, (_, i) => { const h = (i * 53) % 360; return { id: 'f' + i, name: `Rahmen ${i + 1}`, color: i === 0 ? '#ffffff' : `hsl(${h},85%,60%)`, glow: i > 8, locked: i >= 3 }; });
export const BADGES = Array.from({ length: 30 }, (_, i) => ({ id: 'bd' + i, name: `Abzeichen ${i + 1}`, glyph: ['🥉', '🥈', '🥇', '🏅', '🎖️', '🛡️', '⚔️', '👑', '🌟', '🔥'][i % 10], tier: Math.floor(i / 10) }));

// ---------- Währung & Verbesserung ----------
export const UPGRADE = { // Kosten von Stufe n -> n+1
  coins: [0, 20, 35, 75, 140, 290, 480, 800, 1250, 1875, 2800],
  pp: [0, 20, 30, 50, 80, 130, 210, 340, 550, 900, 1450],
};
export const MAX_LEVEL = 11;
export const accountXpNeed = (lvl) => 100 + lvl * 60;

// ---------- Tägliche Belohnungen (7 Tage) ----------
export const DAILY_LOGIN = [
  { coins: 150 }, { pp: 100 }, { coins: 300 }, { gems: 10 }, { coins: 500, pp: 150 }, { gems: 20 }, { gems: 50, coins: 800, pp: 300, big: true },
];

// ---------- Quests ----------
export const MISSION_T = [
  { id: 'win', t: (n) => `Gewinne ${n} Spiele`, stat: 'wins', n: [2, 3, 4], reward: { coins: 150, pass: 60 } },
  { id: 'play', t: (n) => `Spiele ${n} Matches`, stat: 'matches', n: [3, 5, 6], reward: { coins: 100, pass: 40 } },
  { id: 'kill', t: (n) => `Besiege ${n} Gegner`, stat: 'kills', n: [10, 15, 25], reward: { coins: 150, pass: 50 } },
  { id: 'dmg', t: (n) => `Verursache ${n.toLocaleString('de')} Schaden`, stat: 'dmg', n: [30000, 50000, 80000], reward: { coins: 130, pass: 50 } },
  { id: 'super', t: (n) => `Setze ${n}× deinen Super ein`, stat: 'supers', n: [3, 5, 8], reward: { pp: 60, pass: 40 } },
  { id: 'gadget', t: (n) => `Nutze ${n}× ein Gadget`, stat: 'gadgets', n: [3, 5, 8], reward: { pp: 60, pass: 40 } },
  { id: 'heal', t: (n) => `Heile ${n.toLocaleString('de')} Leben`, stat: 'heal', n: [8000, 12000, 20000], reward: { coins: 120, pass: 40 } },
  { id: 'gems', t: (n) => `Sammle ${n} Edelsteine`, stat: 'gems', n: [10, 20, 30], reward: { coins: 120, pass: 40 } },
  { id: 'goals', t: (n) => `Erziele ${n} Tore`, stat: 'goals', n: [1, 2, 3], reward: { coins: 140, pass: 50 } },
  { id: 'assist', t: (n) => `Unterstütze bei ${n} Abschüssen`, stat: 'assists', n: [3, 5, 8], reward: { coins: 100, pass: 40 } },
  { id: 'bush', t: (n) => `Besiege ${n} Gegner aus dem Busch`, stat: 'bushKills', n: [1, 2, 3], reward: { pp: 80, pass: 50 } },
  { id: 'hyper', t: (n) => `Aktiviere ${n}× Hypercharge`, stat: 'hypers', n: [1, 2, 3], reward: { pp: 80, pass: 50 } },
  { id: 'boss', t: (n) => `Besiege ${n} Boss`, stat: 'bossKills', n: [1, 1, 2], reward: { gems: 5, pass: 80 } },
  { id: 'cubes', t: (n) => `Sammle ${n} Kraftwürfel`, stat: 'cubes', n: [3, 6, 10], reward: { coins: 120, pass: 40 } },
];
export const WEEKLY_T = [
  { id: 'wwin', t: (n) => `Gewinne ${n} Spiele`, stat: 'wins', n: [15, 20, 25], reward: { gems: 15, pass: 300 } },
  { id: 'wkill', t: (n) => `Besiege ${n} Gegner`, stat: 'kills', n: [80, 120, 160], reward: { gems: 12, pass: 250 } },
  { id: 'wdmg', t: (n) => `Verursache ${n.toLocaleString('de')} Schaden`, stat: 'dmg', n: [250000, 400000, 600000], reward: { gems: 12, pass: 250 } },
  { id: 'wsup', t: (n) => `Setze ${n}× Supers ein`, stat: 'supers', n: [30, 45, 60], reward: { gems: 10, pass: 200 } },
  { id: 'wplay', t: (n) => `Spiele ${n} Matches`, stat: 'matches', n: [25, 35, 50], reward: { gems: 10, pass: 200 } },
  { id: 'wheal', t: (n) => `Heile ${n.toLocaleString('de')} Leben`, stat: 'heal', n: [60000, 90000, 120000], reward: { gems: 10, pass: 200 } },
  { id: 'wgoal', t: (n) => `Erziele ${n} Tore`, stat: 'goals', n: [6, 10, 15], reward: { gems: 10, pass: 200 } },
  { id: 'wboss', t: (n) => `Besiege ${n} Bosse`, stat: 'bossKills', n: [3, 5, 8], reward: { gems: 15, pass: 300 } },
];
export function dailyMissions(day) {
  const r = new RNG(hashStr('dm' + day)); const pool = r.shuffle([...MISSION_T]); const lv = [0, 1, 2];
  return pool.slice(0, 3).map((m, i) => ({ id: m.id, n: m.n[lv[i]], text: m.t(m.n[lv[i]]), stat: m.stat, reward: m.reward, base: null }));
}
export function weeklyChallenges(week) {
  const r = new RNG(hashStr('wk' + week)); const pool = r.shuffle([...WEEKLY_T]);
  return pool.slice(0, 5).map((m, i) => ({ id: m.id, n: m.n[i % 3], text: m.t(m.n[i % 3]), stat: m.stat, reward: m.reward }));
}

// ---------- Herausforderungen (1000+) & Erfolge (100) ----------
// Jede Herausforderung hat val(profile) -> aktueller Wert, need, reward. Fortschritt wird aus den Statistiken berechnet.
const bs = (p, id) => p.brawlers[id] || {};
export const CHALLENGES = [];
BRAWLERS.forEach((b) => {
  const R = b.rarity + 1;
  const add = (key, text, need, val, reward) => CHALLENGES.push({ id: `c_${b.id}_${key}`, cat: 'Brawler', brawler: b.id, text, need, val, reward });
  add('win', `Gewinne 10 Spiele mit ${b.short}`, 10, (p) => bs(p, b.id).wins || 0, { coins: 120 * R });
  add('win2', `Gewinne 50 Spiele mit ${b.short}`, 50, (p) => bs(p, b.id).wins || 0, { gems: 10 + R * 2, pp: 100 });
  add('kill', `Besiege 50 Gegner mit ${b.short}`, 50, (p) => bs(p, b.id).kills || 0, { coins: 150 * R });
  add('dmg', `Verursache 200.000 Schaden mit ${b.short}`, 200000, (p) => bs(p, b.id).dmg || 0, { coins: 200 * R, pp: 60 });
  add('sup', `Setze ${b.short}s Super 40× ein`, 40, (p) => bs(p, b.id).supers || 0, { pp: 80 + R * 20 });
  add('troph', `Erreiche 500 Trophäen mit ${b.short}`, 500, (p) => bs(p, b.id).highest || 0, { gems: 15 + R * 3, coins: 500 });
  add('play', `Spiele 100 Matches mit ${b.short}`, 100, (p) => bs(p, b.id).matches || 0, { coins: 300 * R });
});
MODES.forEach((m) => {
  const add = (key, text, need, val, reward) => CHALLENGES.push({ id: `c_m_${m.id}_${key}`, cat: 'Modus', mode: m.id, text, need, val, reward });
  add('p10', `Spiele 10× ${m.name}`, 10, (p) => p.stats.mode?.[m.id]?.played || 0, { coins: 200 });
  add('w5', `Gewinne 5× ${m.name}`, 5, (p) => p.stats.mode?.[m.id]?.won || 0, { coins: 300, pp: 80 });
  add('w25', `Gewinne 25× ${m.name}`, 25, (p) => p.stats.mode?.[m.id]?.won || 0, { gems: 15, pp: 200 });
});
const GEN = [
  ['matches', 'Spiele {n} Matches', [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000], 'matches'],
  ['wins', 'Gewinne {n} Spiele', [5, 15, 30, 75, 150, 300, 600, 1500, 3000, 6000], 'wins'],
  ['kills', 'Besiege insgesamt {n} Gegner', [25, 100, 250, 600, 1500, 4000, 10000, 25000, 60000, 100000], 'kills'],
  ['dmg', 'Verursache insgesamt {n} Schaden', [100000, 500000, 2000000, 8000000, 25000000, 80000000, 200000000], 'dmg'],
  ['heal', 'Heile insgesamt {n} Leben', [20000, 100000, 500000, 2000000, 8000000, 20000000], 'heal'],
  ['supers', 'Setze {n}× deinen Super ein', [10, 50, 200, 600, 1500, 4000, 10000], 'supers'],
  ['gadgets', 'Nutze {n}× ein Gadget', [10, 50, 200, 600, 1500, 4000], 'gadgets'],
  ['hypers', 'Aktiviere {n}× Hypercharge', [5, 25, 100, 300, 800, 2000], 'hypers'],
  ['goals', 'Erziele {n} Tore', [3, 10, 30, 80, 200, 500], 'goals'],
  ['gems', 'Sammle {n} Edelsteine', [50, 250, 1000, 4000, 10000, 30000], 'gems'],
  ['bossKills', 'Besiege {n} Bosse', [1, 5, 15, 40, 100, 250], 'bossKills'],
  ['bushKills', 'Besiege {n} Gegner aus Büschen', [5, 25, 100, 300, 800], 'bushKills'],
  ['assists', 'Unterstütze bei {n} Abschüssen', [10, 50, 200, 600, 1500], 'assists'],
  ['cubes', 'Sammle {n} Kraftwürfel', [10, 50, 200, 600, 1500], 'cubes'],
  ['captures', 'Erobere {n} Flaggen', [1, 5, 20, 60, 150], 'captures'],
  ['playtime', 'Spiele {n} Minuten', [30, 120, 600, 1800, 6000, 15000], 'playMin'],
  ['mvps', 'Werde {n}× MVP', [1, 5, 20, 60, 150, 400, 1000], 'mvps'],
  ['showWin', 'Gewinne {n}× einen Showdown', [1, 5, 20, 60, 150], 'showWins'],
  ['streak', 'Erreiche eine Siegesserie von {n}', [3, 5, 8, 12, 20], 'bestStreak'],
  ['coinsEarned', 'Verdiene insgesamt {n} Münzen', [1000, 5000, 20000, 80000, 250000, 1000000], 'coinsEarned'],
  ['replays', 'Speichere {n} Replays', [1, 5, 20], 'replaysSaved'],
  ['maps', 'Veröffentliche {n} eigene Karten', [1, 3, 10], 'mapsPublished'],
  ['purchases', 'Kaufe {n} Dinge im Shop', [1, 5, 20, 60, 150], 'purchases'],
  ['emotesUsed', 'Benutze {n} Emotes', [5, 30, 120, 400], 'emotesUsed'],
  ['campaign', 'Schließe {n} Kampagnen-Missionen ab', [1, 5, 15, 30, 50], 'campaignDone'],
  ['daily', 'Schließe {n} Tagesaufgaben ab', [3, 15, 50, 150, 400], 'dailyDone'],
];
GEN.forEach(([k, tmpl, tiers, stat]) => tiers.forEach((n, i) => CHALLENGES.push({ id: `c_g_${k}_${i}`, cat: 'Allgemein', text: tmpl.replace('{n}', n.toLocaleString('de')), need: n, val: (p) => p.stats[stat] || 0, reward: { coins: 100 * (i + 1) * (i + 1), gems: i >= 2 ? i * 2 : 0, pp: 40 * (i + 1) } })));
const OWN = [['owned', 'Besitze {n} Brawler', [10, 25, 50, 75, 100], (p) => Object.values(p.brawlers).filter((b) => b.owned).length], ['skins', 'Besitze {n} Skins', [1, 5, 20, 50, 100, 250], (p) => Object.keys(p.skins || {}).length], ['trophies', 'Erreiche {n} Trophäen', [100, 500, 1500, 4000, 10000, 25000, 60000, 100000], (p) => totalTrophies(p)], ['maxlvl', 'Bringe {n} Brawler auf Stufe 11', [1, 5, 15, 30, 60, 100], (p) => Object.values(p.brawlers).filter((b) => b.owned && b.level >= 11).length], ['level', 'Erreiche Kontostufe {n}', [5, 10, 25, 50, 75, 100], (p) => p.level]];
OWN.forEach(([k, tmpl, tiers, val]) => tiers.forEach((n, i) => CHALLENGES.push({ id: `c_o_${k}_${i}`, cat: 'Sammlung', text: tmpl.replace('{n}', n), need: n, val, reward: { coins: 200 * (i + 1) ** 2, gems: 3 * (i + 1) } })));
export function totalTrophies(p) { let s = 0; for (const k in p.brawlers) s += p.brawlers[k].trophies || 0; return s; }
export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));

// Erfolge: 100 Stück aus Kategorien × Stufen (mit Titeln/Abzeichen)
export const ACHIEVEMENTS = [];
[['Kämpfer', 'kills', [10, 100, 500, 2000, 10000], '⚔️'], ['Sieger', 'wins', [3, 25, 100, 500, 2500], '🏆'], ['Zerstörer', 'dmg', [50000, 1000000, 10000000, 80000000, 300000000], '💥'], ['Heiler', 'heal', [10000, 200000, 2000000, 10000000, 30000000], '💚'],
  ['Superheld', 'supers', [5, 40, 250, 1000, 5000], '⭐'], ['Gadget-Fan', 'gadgets', [5, 40, 250, 1000, 4000], '🧰'], ['Torjäger', 'goals', [1, 10, 50, 200, 600], '⚽'], ['Schatzsucher', 'gems', [10, 200, 1500, 8000, 40000], '💎'],
  ['Bossjäger', 'bossKills', [1, 5, 20, 80, 300], '👹'], ['Busch-Ninja', 'bushKills', [1, 10, 60, 250, 1000], '🌿'], ['Teamgeist', 'assists', [5, 50, 300, 1200, 5000], '🤝'], ['MVP-Jäger', 'mvps', [1, 10, 50, 200, 800], '🌟'],
  ['Marathon', 'matches', [5, 50, 300, 1500, 8000], '🏃'], ['Hyperlader', 'hypers', [1, 15, 100, 500, 2500], '🔮'], ['Flaggenräuber', 'captures', [1, 8, 40, 150, 500], '🏴'], ['Siegesserie', 'bestStreak', [2, 4, 7, 12, 25], '🔥'],
  ['Reicher Fund', 'coinsEarned', [500, 10000, 100000, 600000, 3000000], '🪙'], ['Kartenbauer', 'mapsPublished', [1, 2, 5, 10, 25], '🗺️'], ['Kampagne', 'campaignDone', [1, 5, 15, 30, 50], '📜'], ['Einkäufer', 'purchases', [1, 5, 25, 80, 250], '🛒'],
].forEach(([name, stat, tiers, icon], ci) => tiers.forEach((n, i) => ACHIEVEMENTS.push({ id: `a_${ci}_${i}`, name: `${name} ${['I', 'II', 'III', 'IV', 'V'][i]}`, icon, stat, need: n, tier: i, reward: { gems: [5, 10, 20, 40, 80][i], coins: [200, 500, 1500, 4000, 10000][i] }, title: i === 4 ? TITLES[(ci + 5) % TITLES.length].id : null, badge: i >= 3 ? BADGES[(ci * 2 + i) % BADGES.length].id : null })));
export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// ---------- Trophäenpfad (bis 100000) ----------
export const TROPHY_ROAD = [];
{
  let tr = 10; const r = new RNG(77); let i = 0;
  const brawlerUnlocks = BRAWLERS.filter((b) => b.rarity === 0 && !b.startOwned).concat(BRAWLERS.filter((b) => b.rarity === 1)).map((b) => b.id);
  while (tr <= 100000) {
    let reward; const k = i % 12;
    if (i === 0) reward = { coins: 100 };
    else if (k === 0) reward = { gems: 10 + Math.floor(tr / 400) };
    else if (k === 3) reward = { pp: 60 + Math.floor(tr / 15) };
    else if (k === 5 && i < 60) reward = { emote: EMOTES[8 + ((i * 3) % 90)].id };
    else if (k === 7) reward = { pin: PINS[10 + ((i * 7) % 90)].id };
    else if (k === 9 && i > 6) reward = { coins: 200 + Math.floor(tr * 0.4) };
    else if (k === 11 && i % 24 === 11 && brawlerUnlocks.length) reward = { brawler: brawlerUnlocks.shift() };
    else if (k === 10 && i > 20) reward = { skin: SKINS[(i * 17) % SKINS.length].id };
    else reward = { coins: 80 + Math.floor(tr * 0.3) };
    TROPHY_ROAD.push({ at: tr, reward, i });
    tr += tr < 100 ? 10 : tr < 500 ? 20 + r.int(20) : tr < 2000 ? 60 + r.int(60) : tr < 10000 ? 200 + r.int(200) : 800 + r.int(500); i++;
  }
  TROPHY_ROAD[TROPHY_ROAD.length - 1] = { at: 100000, reward: { gems: 1000, title: 't39' }, i: TROPHY_ROAD.length - 1 };
}

// ---------- Battle Pass (100 Stufen) ----------
export const PASS_TIERS = 100, PASS_XP_PER_TIER = 200, PASS_PRICE = 169;
export function passRewards(season) {
  const r = new RNG(hashStr('pass' + season)); const out = [];
  for (let t = 1; t <= PASS_TIERS; t++) {
    let free, prem;
    free = t % 10 === 0 ? { gems: 20 } : t % 5 === 0 ? { pp: 150 } : t % 3 === 0 ? { coins: 150 + t * 8 } : t % 7 === 0 ? { pin: PINS[(t * 5 + season) % 100].id } : { coins: 60 + t * 3 };
    prem = t === 100 ? { skin: SKINS.filter((s) => s.rarity === 'mythic')[(season * 7) % 100].id, gems: 100 } : t % 25 === 0 ? { skin: SKINS.filter((s) => s.rarity === 'legendary')[(season * 13 + t) % 100].id } : t % 10 === 0 ? { gems: 30 } : t % 5 === 0 ? { emote: EMOTES[(t * 3 + season * 11) % 100].id } : t % 4 === 0 ? { skin: SKINS.filter((s) => s.rarity === 'rare')[(season * 5 + t) % 100].id } : t % 3 === 0 ? { pp: 200 } : { coins: 200 + t * 10, gems: t % 2 ? 0 : 5 };
    out.push({ tier: t, free, prem });
  }
  return out;
}

// ---------- Ligen ----------
export const LEAGUES = [
  { id: 0, name: 'Bronze', color: '#cd7f32', from: 0, icon: '🥉' }, { id: 1, name: 'Silber', color: '#c0c8d8', from: 500, icon: '🥈' }, { id: 2, name: 'Gold', color: '#ffd23c', from: 1500, icon: '🥇' },
  { id: 3, name: 'Diamant', color: '#6ee7ff', from: 3500, icon: '💠' }, { id: 4, name: 'Mythisch', color: '#ff4d5e', from: 7000, icon: '🔴' }, { id: 5, name: 'Legendär', color: '#b266ff', from: 12000, icon: '🔮' }, { id: 6, name: 'Meister', color: '#ff7a1a', from: 20000, icon: '👑' },
];
export const leagueOf = (trophies) => { let l = LEAGUES[0]; for (const x of LEAGUES) if (trophies >= x.from) l = x; return l; };
export const SEASON_REWARDS = LEAGUES.map((l) => ({ league: l.id, reward: { coins: 500 + l.id * 1500, gems: l.id * 15, pp: 100 + l.id * 150 } }));

// ---------- Kampagne (50 Missionen) ----------
export const CAMPAIGN = [];
{
  const r = new RNG(1234); const objs = ['survive', 'collect', 'reach', 'defend']; const names = { survive: 'Überlebe', collect: 'Sammle', reach: 'Erreiche den Ausgang', defend: 'Verteidige den Kern' };
  for (let i = 0; i < 50; i++) {
    const th = THEMES[i % THEMES.length]; const chap = Math.floor(i / 10) + 1; const lv = 1 + Math.floor(i / 7);
    let kind, opts, title, desc;
    if (i % 10 === 9) { const bk = BOSS_KEYS[(Math.floor(i / 10) * 2 + (i % 3)) % BOSS_KEYS.length]; kind = 'bossfight'; opts = { boss: bk, bossHp: 0.12 + i * 0.002 }; title = `Boss: ${BOSSES[bk].name}`; desc = BOSSES[bk].story; }
    else if (i % 5 === 4) { kind = 'waves'; opts = { maxWave: 3 + Math.floor(i / 6) }; title = `Wellen ${opts.maxWave}`; desc = `Halte ${opts.maxWave} Gegnerwellen durch.`; }
    else { const o = objs[(i + chap) % 4]; kind = 'waves'; const p = { objective: o, need: 8 + Math.floor(i / 3), surviveTime: 60 + i, maxWave: 4 }; opts = p; title = names[o]; desc = o === 'collect' ? 'Sammle alle Münzen, bevor dich die Gegner stoppen.' : o === 'reach' ? 'Kämpfe dich bis zum Ausgang durch.' : o === 'defend' ? 'Beschütze den Kern vor den Angreifern.' : 'Überlebe die Angriffe bis die Zeit abläuft.'; }
    CAMPAIGN.push({ id: i, chapter: chap, title: `${chap}-${(i % 10) + 1}: ${th.name} – ${title}`, desc, theme: th.id, mode: kind, opts, scale: 0.7 + i * 0.045, reward: { coins: 150 + i * 30, pp: 40 + i * 6, gems: i % 5 === 4 ? 10 : 0 }, stars: 3, minLevel: Math.min(lv, 9) });
  }
}

// ---------- Texte ----------
export const NEWS = [
  { id: 'n1', title: 'Willkommen in der Arena!', text: 'Brawl Arena startet mit 100 Brawlern, über 240 Arenen und 37 Spielmodi. Viel Spaß!', icon: '🎉' },
  { id: 'n2', title: 'Neue Saison', text: 'Alle 30 Tage beginnt eine neue Saison: neuer Battle Pass, neue Liga-Belohnungen und ein neues Event.', icon: '🗓️' },
  { id: 'n3', title: 'Hypercharge', text: 'Ab Stufe 9 laden Brawler ihre Hypercharge auf – mehr Tempo, mehr Schaden, weniger Schaden erhalten.', icon: '🔮' },
  { id: 'n4', title: 'Kartenbauer', text: 'Im Editor kannst du eigene Karten bauen, testen und veröffentlichen.', icon: '🗺️' },
  { id: 'n5', title: 'Offline-Hinweis', text: 'Dieses Spiel läuft komplett in deinem Browser. Freunde, Clans und Ranglisten sind simuliert – es gibt keinen echten Server.', icon: 'ℹ️' },
];
export const PATCH_NOTES = [
  { v: '1.0.0', date: '2026-12', items: ['Erste Veröffentlichung', '100 Brawler in 5 Seltenheiten', '241 Arenen in 21 Welten', '37 Spielmodi mit Bots', 'Battle Pass, Trophäenpfad, Quests, Herausforderungen', 'Karten-, Brawler- und Skin-Editor', 'Replays und Zuschauermodus'] },
];
export const FAQ = [
  ['Wie bewege ich mich und greife an?', 'Am Computer: WASD bewegen, Maus zielen, linke Maustaste schießt, Leertaste oder rechte Maustaste ist der Super. Q = Gadget, E = Hypercharge, T = Emote-Rad. Auf dem Handy: linker Daumen bewegt, rechte Tasten zielen und schießen – kurz tippen zielt automatisch.'],
  ['Wie lade ich meinen Super auf?', 'Mit jedem Treffer auf Gegner füllt sich die Super-Leiste. Ist sie voll, leuchtet die Taste.'],
  ['Was bringen Gadgets, Star Powers und Hypercharge?', 'Gadgets schaltest du ab Stufe 4 frei, Star Powers ab Stufe 7 und die Hypercharge ab Stufe 9. Du wählst sie in der Brawler-Ansicht aus.'],
  ['Wie bekomme ich neue Brawler?', 'Kaufe sie im Shop mit Münzen oder Edelsteinen, oder hol sie dir über Trophäenpfad, Battle Pass und Aufgaben.'],
  ['Was sind Partner-Boni?', 'Je zwei Brawler sind Partner. Spielen beide im selben Team, bekommen sie einen kleinen Bonus.'],
  ['Wie funktionieren Büsche?', 'In Büschen bist du für Gegner unsichtbar, bis sie sehr nah sind oder du angreifst.'],
  ['Ist das Spiel online?', 'Nein. Alle Mitspieler sind Bots; Freunde, Clans und Ranglisten sind simuliert. Dein Fortschritt wird im Browser gespeichert – sichere ihn in den Einstellungen als Datei.'],
  ['Wie sichere ich meinen Spielstand?', 'Einstellungen → Daten → Sicherung exportieren. Mit „Importieren“ stellst du ihn wieder her, auch auf einem anderen Gerät.'],
  ['Wie baue ich eigene Karten?', 'Im Menü „Editor“. Wähle Pinsel und Kacheln, platziere Startpunkte, teste die Karte und veröffentliche sie.'],
  ['Mein Spiel ruckelt – was tun?', 'Stelle in den Einstellungen die Grafikqualität auf „Niedrig“ oder „Mittel“ und schalte Schatten/Wetter aus.'],
];
export const TIPS = [
  'Büsche verstecken dich – greife aus dem Busch an, um Gegner zu überraschen.', 'Zerstörbare Kisten und Wände kannst du mit Angriffen und Supers beseitigen.', 'Spare deinen Super für den richtigen Moment.',
  'Teleporter und Sprungfelder bringen dich schnell über die Karte.', 'Bleib in der Nähe deines Teams – Partner-Brawler bekommen Boni.', 'Verfügbare Munition zeigt der Balken unter deiner Lebensanzeige.',
  'Im Showdown schrumpft die Zone – bleib innerhalb des Rings!', 'Mit Gadgets kannst du Kämpfe wenden – sie sind nur dreimal pro Match nutzbar.', 'Im Training kannst du Schaden messen und Fähigkeiten testen.',
  'Täglich einloggen bringt Belohnungen – die 7. Tage-Belohnung ist die größte.', 'Der Battle Pass füllt sich durch Spielen und Aufgaben.', 'Emotes verwirren Gegner – oder motivieren dein Team.',
];
