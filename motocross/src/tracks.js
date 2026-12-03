// Streckenkatalog: Kategorien, Freischaltung, Klima/Wetter-Vorschlag und die Streckenauswahl (Filter + Vorschau)
import { G } from './state.js';
import { h } from './ui.js';
import { W, REGIONS } from './world.js';
import { TRACK_CATS } from './worldgen.js';
import { RNG, fmtTime, TAU } from './util.js';

export { TRACK_CATS };
import { garageLevel, ultraUnlocked, MAX_GARAGE } from './garagedata.js';
export const TIER_LABEL = ['Anfänger', 'Amateur', 'Profi', 'Elite', 'ULTRA'];
export const CAT_ICON = { ultra: '⭐', pro: '🏆', sand: '🏖', mud: '🟤', forest: '🌲', mountain: '⛰', desert: '🌵', snow: '❄', indoor: '🏟', night: '🌙', train: '🎓' };

// Strecke freigeschaltet? Freischaltung über Lizenzklasse oder Meisterschaftssiege (save.unlocked.tracks)
export const trackUnlocked = (P, save = G.save) => !save || (P.ultra ? ultraUnlocked(save) : (P.tier ?? 0) <= (save.cls ?? 0)) || !!save.unlocked?.tracks?.includes(P.id);
export const trackKm = (P) => (P.len / 1000).toFixed(2) + ' km';
export const trackRegion = (P) => REGIONS[P.reg]?.name || '';

// Klimatypisches Wetter einer Strecke (deterministisch aus Seed). Indoor immer trocken.
const CLIMATE = [
  { clear: 5, cloudy: 3, rain: 1, wind: 1 }, // Sonnental
  { fog: 4, rain: 3, cloudy: 2, clear: 1, heavy: 1 }, // Nebelforst
  { clear: 5, dust: 2, wind: 2, cloudy: 1 }, // Dünenmeer
  { clear: 5, dust: 1, cloudy: 1, storm: 1 }, // Kupfercanyon
  { snow: 5, cloudy: 2, fog: 1, clear: 2 }, // Eisgipfel
  { cloudy: 3, clear: 3, rain: 2, wind: 1 }, // Granitbruch
  { clear: 3, wind: 3, cloudy: 2, storm: 1, rain: 1 }, // Salzküste
  { fog: 4, rain: 3, heavy: 1, cloudy: 2 }, // Moorland
  { dust: 3, cloudy: 2, clear: 2, fog: 1 }, // Aschenfeld
  { clear: 3, rain: 3, cloudy: 2, storm: 1, heavy: 1 }, // Lichterstadt
];
export function climateWeather(P, seed = 1) {
  if (P.indoor) return 'clear';
  const rng = new RNG((seed * 2654435761 + (P.circuitId || 0) * 97) >>> 0); const tab = CLIMATE[P.reg] || CLIMATE[0]; const tot = Object.values(tab).reduce((a, b) => a + b, 0); let r = rng.next() * tot;
  for (const [k, w] of Object.entries(tab)) { r -= w; if (r <= 0) return k === 'wind' ? 'clear' : k; } return 'clear';
}
export const WEATHER_OPTIONS = [['auto', 'Automatisch (Klima)'], ['clear', 'Sonnig'], ['cloudy', 'Bewölkt'], ['rain', 'Regen'], ['heavy', 'Starkregen'], ['storm', 'Gewitter'], ['fog', 'Nebel'], ['snow', 'Schnee'], ['dust', 'Sandsturm'], ['dynamic', 'Dynamischer Wechsel']];
export const TIME_OPTIONS = [[6.2, 'Sonnenaufgang'], [10, 'Vormittag'], [13, 'Mittag'], [17, 'Nachmittag'], [19.4, 'Sonnenuntergang'], [22.4, 'Nacht']];
export const weatherLabel = (w) => (WEATHER_OPTIONS.find((x) => x[0] === w) || [0, w])[1];

// Wetter-Auswahl "auto"/"dynamic" in konkretes Rennwetter auflösen
export function resolveWeather(w, P, seed) {
  if (P?.indoor) return { weather: 'clear', dynamic: false };
  if (w === 'auto' || w == null) return { weather: climateWeather(P, seed), dynamic: false };
  if (w === 'dynamic') return { weather: climateWeather(P, seed), dynamic: true };
  return { weather: w, dynamic: false };
}

// Minikarte einer Strecke
export function drawTrackPreview(P, w = 260, hgt = 170) {
  const cv = h('canvas', { width: w * 2, height: hgt * 2, style: { width: w + 'px', height: hgt + 'px', borderRadius: '8px', background: '#0a0e14' } }); const c = cv.getContext('2d'); c.scale(2, 2);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.n; i++) { x0 = Math.min(x0, P.x[i]); x1 = Math.max(x1, P.x[i]); z0 = Math.min(z0, P.z[i]); z1 = Math.max(z1, P.z[i]); }
  const pad = 14, sc = Math.min((w - pad * 2) / (x1 - x0 || 1), (hgt - pad * 2) / (z1 - z0 || 1)); const ox = (w - (x1 - x0) * sc) / 2, oz = (hgt - (z1 - z0) * sc) / 2; const X = (x) => ox + (x - x0) * sc, Z = (z) => hgt - (oz + (z - z0) * sc);
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 8; c.beginPath(); for (let i = 0; i < P.n; i += 2) (i ? c.lineTo(X(P.x[i]), Z(P.z[i])) : c.moveTo(X(P.x[i]), Z(P.z[i]))); c.closePath(); c.stroke();
  c.strokeStyle = P.night ? '#7fb5ff' : '#ff9a3c'; c.lineWidth = 4; c.stroke();
  for (const j of P.meta?.jumps || []) { const i = Math.min(P.n - 1, Math.round(j.s0 / P.spacing)); c.fillStyle = j.k === 'dbl' || j.k === 'tri' ? '#ff4d4d' : j.k === 'whoops' || j.k === 'rollers' ? '#ffd400' : '#fff'; c.beginPath(); c.arc(X(P.x[i]), Z(P.z[i]), 2.6, 0, TAU); c.fill(); }
  c.fillStyle = '#3ddc84'; c.fillRect(X(P.x[0]) - 5, Z(P.z[0]) - 2, 10, 4);
  return cv;
}

// Streckenauswahl: Filterchips + Liste + Detailkarte. opts: { selected, onSelect(idx), onConfirm?, kinds, cls, records, filter }
export function trackPicker(opts = {}) {
  const save = G.save; const st = { cat: opts.cat || 'all', q: '', sel: opts.selected ?? 0, reg: -1 };
  const root = h('div', { class: 'trackpick' }); const chips = h('div', { class: 'tabs' }); const list = h('div', { class: 'tplist' }); const detail = h('div', { class: 'card tpdetail' });
  const search = h('input', { type: 'search', placeholder: 'Suchen …', style: { width: '170px' }, oninput: () => { st.q = search.value.toLowerCase(); renderList(); } });
  const regSel = h('select', { onchange: () => { st.reg = +regSel.value; renderList(); } }, h('option', { value: -1 }, 'Alle Regionen'), ...REGIONS.map((r, i) => h('option', { value: i }, r.name)));
  const filt = () => W.circuits.map((P, i) => ({ P, i })).filter(({ P }) => (st.cat === 'all' || P.cats.includes(st.cat)) && (st.reg < 0 || P.reg === st.reg) && (!st.q || (P.name + ' ' + trackRegion(P)).toLowerCase().includes(st.q)) && (!opts.filter || opts.filter(P)));
  function renderChips() { chips.innerHTML = ''; for (const [k, l] of TRACK_CATS) { const n = k === 'all' ? W.circuits.length : W.circuits.filter((P) => P.cats.includes(k)).length; chips.append(h('div', { class: 'tab' + (st.cat === k ? ' on' : ''), onclick: () => { st.cat = k; renderChips(); renderList(); } }, (CAT_ICON[k] ? CAT_ICON[k] + ' ' : '') + l + ' ', h('span', { class: 'dim' }, n))); } chips.append(search, regSel); }
  function renderList() {
    list.innerHTML = ''; const rows = filt(); if (!rows.some((r) => r.i === st.sel) && rows.length) st.sel = rows[0].i;
    for (const { P, i } of rows) { const lock = !trackUnlocked(P, save); const rec = save?.records?.[P.id + '_' + (opts.cls ?? save.cls)]; list.append(h('div', { class: 'tprow' + (i === st.sel ? ' on' : '') + (lock ? ' lock' : ''), onclick: () => { st.sel = i; opts.onSelect?.(i); renderList(); renderDetail(); } }, h('span', { class: 'tpn' }, (lock ? '🔒 ' : '') + P.name), h('span', { class: 'dim' }, trackRegion(P)), h('span', { class: 'tpi' }, P.cats.filter((c) => CAT_ICON[c]).map((c) => CAT_ICON[c]).join(' ')), h('span', { class: 'tpk' }, trackKm(P)), h('span', { class: 'tpb' }, rec?.best ? fmtTime(rec.best) : '–'))); }
    if (!rows.length) list.append(h('div', { class: 'dim', style: { padding: '12px' } }, 'Keine Strecke gefunden.'));
    list.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' }); renderDetail();
  }
  function renderDetail() {
    const P = W.circuits[st.sel]; detail.innerHTML = ''; if (!P) return; const lock = !trackUnlocked(P, save); const counts = {}; for (const j of P.meta?.jumps || []) counts[j.k] = (counts[j.k] || 0) + 1; const names = { table: 'Tables', dbl: 'Doubles', tri: 'Triples', whoops: 'Whoops', rollers: 'Rhythmus', step: 'Step-Ups' };
    detail.append(...[h('div', { class: 'row' }, h('b', { style: { fontSize: '17px' } }, P.name), h('div', { class: 'sp' }), h('span', { class: 'pill o' }, TIER_LABEL[P.tier ?? 0])), h('div', { class: 'dim' }, `${trackRegion(P)} · ${trackKm(P)} · ${P.meta?.style || ''}${P.indoor ? ' · Halle' : P.night ? ' · Flutlicht' : ''}`), drawTrackPreview(P),
      h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '6px' } }, Object.entries(counts).map(([k, n]) => `${n}× ${names[k] || k}`).join(' · ') || 'Fließende Strecke'), lock ? h('div', { class: 'bad', style: { marginTop: '6px' } }, P.ultra ? '🔒 Garage bis zum ULTRA-Rennzentrum ausbauen (Stufe 5)' : `🔒 Freigeschaltet mit der ${TIER_LABEL[P.tier]}-Lizenz`) : null].filter(Boolean));
  }
  renderChips(); renderList(); root.append(chips, h('div', { class: 'tpwrap' }, list, detail));
  root.get = () => st.sel; root.set = (i) => { st.sel = i; renderList(); }; return root;
}
