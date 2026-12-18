// Speichern: mehrere lokale Profile in localStorage, Auto-Backup, Export/Import als Datei-Text.
import { BRAWLERS } from '../data/brawlers.js';
import { EMOTES, PINS } from '../data/meta.js';
import { dayNum, weekNum, seasonNum } from '../util.js';

const KEY_IDX = 'brawl.index.v1', KEY_P = (id) => `brawl.p.${id}`, KEY_B = (id) => `brawl.bak.${id}`, KEY_S = 'brawl.settings.v1';
const mem = {};
const store = (() => { try { const t = '__t'; localStorage.setItem(t, '1'); localStorage.removeItem(t); return localStorage; } catch { return { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } }; } })();
export const storageOk = store === (typeof localStorage !== 'undefined' ? localStorage : null);

export const DEFAULT_SETTINGS = {
  lang: 'de', master: 0.8, music: 0.5, sfx: 0.9, voice: 0.8, muted: false, quality: 'medium', viewMode: 'angled', shake: 1, vibration: true, aimLine: true, autoAim: false,
  controls: 'auto', showFps: false, minimap: true, fullscreen: false, keys: null, damageNumbers: true, reducedMotion: false, bigText: false, colorblind: false, touchScale: 1, gamepadDead: 0.2, hapticStrength: 1, fpsCap: 0,
};
export function loadSettings() { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(store.getItem(KEY_S) || '{}') }; } catch { return { ...DEFAULT_SETTINGS }; } }
export function saveSettings(s) { try { store.setItem(KEY_S, JSON.stringify(s)); } catch { /* voll */ } }

export function newProfile(name = 'Spieler', guest = false) {
  const brawlers = {};
  BRAWLERS.forEach((b) => { brawlers[b.id] = { owned: !!b.startOwned, level: b.startOwned ? 1 : 0, trophies: 0, highest: 0, wins: 0, kills: 0, dmg: 0, supers: 0, matches: 0, mastery: 0, gadget: 0, star: 0, skin: null, masteryClaimed: 0 }; });
  const id = Math.random().toString(36).slice(2, 9);
  return {
    v: 1, id, name, guest, created: Date.now(), lastSeen: Date.now(),
    coins: 500, gems: 30, pp: 0, xp: 0, level: 1, selected: 0,
    brawlers, skins: {}, emotes: Object.fromEntries(EMOTES.filter((e) => e.free).map((e) => [e.id, 1])), pins: Object.fromEntries(PINS.filter((e) => e.free).map((e) => [e.id, 1])),
    titles: { t0: 1 }, banners: { b0: 1, b1: 1, b2: 1, b3: 1, b4: 1, b5: 1 }, frames: { f0: 1, f1: 1, f2: 1 }, badges: {},
    loadout: { emotes: EMOTES.filter((e) => e.free).slice(0, 6).map((e) => e.id), pins: PINS.filter((e) => e.free).slice(0, 6).map((e) => e.id) },
    look: { title: 't0', banner: 'b0', frame: 'f0', badge: null, icon: 0 },
    stats: { matches: 0, wins: 0, kills: 0, dmg: 0, heal: 0, supers: 0, gadgets: 0, hypers: 0, goals: 0, gems: 0, bossKills: 0, bushKills: 0, assists: 0, cubes: 0, captures: 0, playMin: 0, mvps: 0, showWins: 0, bestStreak: 0, streak: 0, coinsEarned: 0, replaysSaved: 0, mapsPublished: 0, purchases: 0, emotesUsed: 0, campaignDone: 0, dailyDone: 0, mode: {} },
    claimed: { road: {}, challenges: {}, achievements: {}, season: 0 },
    pass: { season: seasonNum(), xp: 0, premium: false, free: {}, prem: {} },
    login: { last: -1, streak: 0, claimedDay: -1 },
    daily: { day: -1, list: [] }, weekly: { week: -1, list: [] },
    season: { n: seasonNum(), start: 0, rewardClaimed: true },
    campaign: { done: {} }, shop: { day: -1, bought: {}, free: -1 },
    friends: [], clan: null, replays: [], maps: [], customBrawlers: {}, customSkins: {}, recent: [],
    flags: { tutorial: false, intro: false }, mastery: {},
  };
}
function migrate(p) {
  const d = newProfile(p.name || 'Spieler'); // fehlende Felder auffüllen
  const merge = (a, b) => { for (const k in b) { if (a[k] === undefined) a[k] = b[k]; else if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) && typeof b[k] === 'object' && b[k] && !Array.isArray(b[k])) merge(a[k], b[k]); } return a; };
  merge(p, d); delete d.id; return p;
}

function readIndex() { try { const x = JSON.parse(store.getItem(KEY_IDX) || 'null'); if (x && Array.isArray(x.list)) return x; } catch { /* kaputt */ } return { active: null, list: [] }; }
function writeIndex(ix) { try { store.setItem(KEY_IDX, JSON.stringify(ix)); } catch { /* voll */ } }

export function listProfiles() {
  const ix = readIndex(); const out = [];
  for (const id of ix.list) { const p = readProfile(id, true); if (p) out.push({ id, name: p.name, level: p.level, guest: p.guest, trophies: Object.values(p.brawlers).reduce((s, b) => s + (b.trophies || 0), 0), lastSeen: p.lastSeen }); }
  return out;
}
export function readProfile(id, quiet) {
  for (const k of [KEY_P(id), KEY_B(id)]) {
    try { const raw = store.getItem(k); if (!raw) continue; const p = JSON.parse(raw); if (p && p.brawlers) return migrate(p); } catch { if (!quiet) console.warn('Profil beschädigt, versuche Backup', k); }
  }
  return null;
}
let saveCount = 0;
export function saveProfile(p) {
  p.lastSeen = Date.now();
  try {
    const raw = JSON.stringify(p); const prev = store.getItem(KEY_P(p.id));
    if (prev && (++saveCount % 8 === 0)) store.setItem(KEY_B(p.id), prev); // Auto-Backup des vorherigen Stands
    store.setItem(KEY_P(p.id), raw);
    const ix = readIndex(); if (!ix.list.includes(p.id)) { ix.list.push(p.id); } ix.active = p.id; writeIndex(ix);
    return true;
  } catch (e) { console.warn('Speichern fehlgeschlagen', e); return false; }
}
export function loadActive() {
  const ix = readIndex();
  if (ix.active) { const p = readProfile(ix.active); if (p) return p; }
  for (const id of ix.list) { const p = readProfile(id); if (p) return p; }
  return null;
}
export function switchProfile(id) { const ix = readIndex(); if (!ix.list.includes(id)) return null; ix.active = id; writeIndex(ix); return readProfile(id); }
export function deleteProfile(id) { const ix = readIndex(); ix.list = ix.list.filter((x) => x !== id); if (ix.active === id) ix.active = ix.list[0] || null; writeIndex(ix); store.removeItem(KEY_P(id)); store.removeItem(KEY_B(id)); }
export function restoreBackup(id) { const raw = store.getItem(KEY_B(id)); if (!raw) return null; try { const p = JSON.parse(raw); store.setItem(KEY_P(id), raw); return migrate(p); } catch { return null; } }
export const hasBackup = (id) => !!store.getItem(KEY_B(id));

// Export/Import: Text mit Prüfsumme (Base64 des JSON)
const chk = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const b64 = (s) => btoa(unescape(encodeURIComponent(s))); const unb64 = (s) => decodeURIComponent(escape(atob(s)));
export function exportProfile(p) { const j = JSON.stringify(p); return `BRAWL1.${chk(j)}.${b64(j)}`; }
export function importProfile(text, asNew = true) {
  const parts = String(text).trim().split('.'); if (parts[0] !== 'BRAWL1' || parts.length < 3) throw new Error('Kein gültiger Brawl-Spielstand.');
  const j = unb64(parts.slice(2).join('.')); if (chk(j) !== parts[1]) throw new Error('Prüfsumme stimmt nicht – Datei beschädigt.');
  const p = migrate(JSON.parse(j)); if (asNew) p.id = Math.random().toString(36).slice(2, 9); p.guest = false; saveProfile(p); return p;
}
export function resetAll() { const ix = readIndex(); for (const id of ix.list) { store.removeItem(KEY_P(id)); store.removeItem(KEY_B(id)); } store.removeItem(KEY_IDX); }
export { dayNum, weekNum, seasonNum };
