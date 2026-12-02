// Speicherstand (localStorage) mit Versionierung, Export/Import und Autosave
import { lsGet, lsSet } from './util.js';
import { newOwned } from './bikeData.js';

let KEY = 'ultramx_save_v1'; const OLD_KEY = 'dirtking_save_v1'; // pro Konto ein eigener Speicherstand; alter Spielstand wird für das erste Konto übernommen
export function setSaveKey(k) { KEY = k; }
export const legacySave = () => lsGet('ultramx_save_v1', null) || lsGet(OLD_KEY, null);
export function defaultSave() {
  const first = newOwned(1, 'b0'); // 125 2T zum Start
  return {
    v: 1, name: 'Fahrer', created: Date.now(), money: 25000, xp: 0, level: 1, fans: 0, cls: 0, license: 0,
    garage: [first, newOwned(0, 'b00')], active: 'b0', kit: { jersey: '#ff6a00', pants: '#141414', helmet: '#f4f4f4', gloves: '#222222', boots: '#e8e8e8', accent: '#ff6a00', skin: '#c9967a' }, owned: { gear: ['kit0'], helmets: ['h0'] },
    career: { season: 1, week: 1, champs: {}, results: [], team: null, offers: [], sponsors: [], standings: {}, history: [], seed: Math.floor(Math.random() * 1e9) },
    found: { hidden: [], pois: [], regions: [], events: [], collect: [] }, lessons: {}, records: {}, tracks: [], achievements: {}, stats: { km: 0, jumps: 0, crashes: 0, races: 0, wins: 0, podiums: 0, airTime: 0, bestJump: 0, wheelie: 0, hiddenFound: 0, earned: 0 },
    settings: { quality: 'auto', master: 0.8, engine: 1, sfx: 1, music: 0.35, assist: 'normal', units: 'kmh', camera: 'chase', sens: 1, hud: true, touch: 'auto', shake: 1, fov: 65, mp: { name: 'Fahrer' } },
    pos: null, time: 10.5, playSeconds: 0,
  };
}
export const SAVE = { data: null, dirtyT: 0 };
export function loadSave(adoptLegacy = false) {
  const d = lsGet(KEY, null) || (adoptLegacy ? legacySave() : null); const def = defaultSave();
  if (!d || d.v !== 1) { SAVE.data = def; return SAVE.data; }
  // fehlende Felder ergänzen
  const merge = (a, b) => { for (const k of Object.keys(b)) { if (a[k] === undefined) a[k] = b[k]; else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && typeof a[k] === 'object') merge(a[k], b[k]); } return a; };
  SAVE.data = merge(d, def); return SAVE.data;
}
export function writeSave() { if (!SAVE.data) return false; return lsSet(KEY, SAVE.data); }
export function resetSave() { SAVE.data = defaultSave(); writeSave(); return SAVE.data; }
export const exportSave = () => btoa(unescape(encodeURIComponent(JSON.stringify(SAVE.data))));
export function importSave(str) { try { const d = JSON.parse(decodeURIComponent(escape(atob(str.trim())))); if (!d || d.v !== 1) return false; SAVE.data = d; writeSave(); return true; } catch { return false; } }
export const activeBike = (s) => s.garage.find((b) => b.uid === s.active) || s.garage[0];
