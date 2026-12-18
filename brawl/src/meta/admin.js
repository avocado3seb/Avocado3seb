// Admin-Modus – nur für den Spieler „Avocado3seb“ (Name + Admin-Code, gleicher Code wie im Vice-City-Spiel).
// Der Code steht nicht im Quelltext, nur sein SHA-256. Hinweis: Das Spiel läuft komplett im Browser – der Admin-Modus verändert nur den eigenen
// lokalen Spielstand und gibt in Online-Matches keinerlei Vorteil (sonst würde der Lockstep auseinanderlaufen).
import { BRAWLERS } from '../data/brawlers.js';
import { SKINS, EMOTES, PINS, TITLES, BANNERS, FRAMES, BADGES, MAX_LEVEL } from '../data/meta.js';

export const ADMIN_NAME = 'Avocado3seb';
const ADMIN_HASH = 'f7177d99ef4d95a72c4e1d9675d26f77986c88649c41e10a4cc0c3bb9a2d3013'; // SHA-256 von „vice-city-admin|<CODE>“
const KEY = 'brawl_admin';

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const isAdminName = (n) => (n || '').trim().toLowerCase() === ADMIN_NAME.toLowerCase();
export const isAdmin = (p) => { try { return !!p && isAdminName(p.name) && localStorage.getItem(KEY) === ADMIN_HASH; } catch { return false; } };

export async function adminLogin(p, code, byLink = false) {
  if (!p || (!byLink && !isAdminName(p.name))) return false; // Name muss Avocado3seb sein (der Link meldet mit gültigem Code direkt an)
  if ((await sha256('vice-city-admin|' + (code || '').trim().toUpperCase())) !== ADMIN_HASH) return false;
  try { localStorage.setItem(KEY, ADMIN_HASH); } catch { return false; }
  p.name = ADMIN_NAME; return true;
}
export const adminLogout = () => { try { localStorage.removeItem(KEY); } catch { /* */ } };

// Schnellanmeldung per Link: …/brawl/?admin=CODE (Code wird sofort aus der Adresszeile entfernt)
export function takeAdminCode() {
  try {
    const u = new URL(location.href); const c = u.searchParams.get('admin') || new URLSearchParams(u.hash.replace(/^#/, '')).get('admin');
    if (!c) return null; u.searchParams.delete('admin'); u.hash = ''; history.replaceState(null, '', u.pathname + u.search); return c;
  } catch { return null; }
}

// Aktionen des Admin-Panels (verändern nur den lokalen Spielstand)
export const ADMIN_ACTIONS = [
  ['🪙 +1.000.000 Münzen', (p) => { p.coins += 1e6; }],
  ['💎 +10.000 Edelsteine', (p) => { p.gems += 1e4; }],
  ['⚡ +100.000 Power Points', (p) => { p.pp += 1e5; }],
  ['🦸 Alle Brawler freischalten (Stufe 11)', (p) => { for (const b of BRAWLERS) { const x = p.brawlers[b.id]; x.owned = true; x.level = MAX_LEVEL; } }],
  ['👗 Alle Skins, Emotes & Pins', (p) => { for (const s of SKINS) p.skins[s.id] = 1; for (const e of EMOTES) p.emotes[e.id] = 1; for (const e of PINS) p.pins[e.id] = 1; }],
  ['🎖️ Alle Titel, Banner, Rahmen, Abzeichen', (p) => { for (const l of [[TITLES, p.titles], [BANNERS, p.banners], [FRAMES, p.frames], [BADGES, p.badges]]) for (const x of l[0]) l[1][x.id] = 1; }],
  ['🏆 Alle Brawler auf 1.000 Trophäen', (p) => { for (const b of BRAWLERS) { const x = p.brawlers[b.id]; if (x.owned) { x.trophies = Math.max(x.trophies, 1000); x.highest = Math.max(x.highest, x.trophies); } } }],
  ['🎫 Battle Pass Premium aktivieren', (p) => { p.pass.premium = true; }],
];
