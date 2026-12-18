// Reine Profil-/Einstellungsdaten (ohne Browser-APIs, daher testbar)
import { DEFAULT_OWNED } from '../data/cosmetics.js';
import { DEFAULT_LOADOUT } from '../shared/weapons.js';

/** Offizieller Server (Cloudflare Durable Object, siehe cloudflare/) */
export const OFFICIAL_SERVER = { name: 'Avocado Arena (offiziell)', url: 'wss://avocado-arena.brawl-arena-game.workers.dev' };
export const DEFAULT_KEYS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', crouch: 'KeyC', reload: 'KeyR',
  slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', last: 'KeyQ', scoreboard: 'Tab', chat: 'Enter', teamchat: 'KeyT', emote: 'KeyB', ping: 'KeyG', melee: 'KeyV',
};
export const KEY_LABELS = { forward: 'Vorwärts', back: 'Rückwärts', left: 'Links', right: 'Rechts', jump: 'Springen', sprint: 'Sprinten', crouch: 'Ducken/Rutschen', reload: 'Nachladen', slot1: 'Primärwaffe', slot2: 'Sekundärwaffe', slot3: 'Nahkampf', last: 'Letzte Waffe', scoreboard: 'Punktetafel', chat: 'Chat', teamchat: 'Team-Chat', emote: 'Emote-Rad', ping: 'Markierung (Ping)', melee: 'Schnell-Nahkampf' };
export const defaultSettings = () => ({
  sens: 1, adsSens: 0.85, invertY: false, fov: 100, quality: 'auto', renderScale: 1, fpsLimit: 0, showFps: true, showPing: true,
  vol: { master: 0.8, music: 0.35, sfx: 0.9, ui: 0.6 }, music: true, camShake: true, viewBob: true, damageNumbers: true, hitSound: true, autoSprint: false, toggleCrouch: false, toggleAds: false,
  minimap: true, chat: true, bloom: true, shadows: true, particles: true, weather: true, tod: 'default', hudScale: 1, motionBlur: false,
  crosshair: { style: 'cross', size: 9, thick: 2, gap: 4, color: '#f4efe6', outline: true, dot: false, dynamic: true, opacity: 1 },
  keys: { ...DEFAULT_KEYS }, pad: { sens: 1, dead: 0.14, assist: true, invertY: false }, touch: 'auto', adminKey: '', servers: [{ ...OFFICIAL_SERVER }, { name: 'Lokal (localhost)', url: 'ws://localhost:8787' }], serverIdx: -1, lastName: '',
});
export const mergeDeep = (a, b) => { for (const k of Object.keys(b || {})) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') mergeDeep(a[k], b[k]); else a[k] = b[k]; } return a; };

export function newProfile(name, guest = false) {
  const id = 'p' + Math.random().toString(36).slice(2, 9);
  return {
    id, uid: 'u' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36), name, guest, created: Date.now(), level: 1, xp: 0, credits: 600, tokens: 0, bpOwned: false,
    owned: [...DEFAULT_OWNED], weapons: ['vx7', 'pocket9', 'knife'],
    eq: { char: 'rookie', emotes: ['wave', null, null, null], fx: 'none', frame: 'none', title: null, skins: {} },
    loadouts: [{ name: 'Set A', ...DEFAULT_LOADOUT }, { name: 'Set B', ...DEFAULT_LOADOUT }, { name: 'Set C', ...DEFAULT_LOADOUT }], loadoutIdx: 0,
    stats: { matches: 0, wins: 0, losses: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, shots: 0, hits: 0, damage: 0, playtime: 0, bestStreak: 0, flags: 0, rounds: 0, waves: 0, melee: 0, perWeapon: {}, perMode: {}, perMap: {} },
    history: [], missions: {}, pass: { season: 0, xp: 0, claimed: [], claimedP: [] }, rank: { rp: 0, peak: 0, shield: 0, placed: 0, history: [] }, ach: {}, friends: [], daily: { last: '', streak: 0 }, shopSeen: '',
    bests: { aim: {}, parkour: 0 }, tutorialDone: false, wmastery: {}, notes: { welcome: true }, activeRanked: null, favs: [], lastRoom: null, blocked: [],
  };
}

