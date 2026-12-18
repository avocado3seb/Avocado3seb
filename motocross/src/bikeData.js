// 100 Motorräder (10 fiktive Marken × 10 Modelle), Klassen, Upgrades, Spezifikationsberechnung
import { RNG, clamp, lerp, hashStr } from './util.js';

export const CLASSES = {
  mini: { name: 'Mini 85', tier: 1, scale: 0.82, kind: '2t', power: [9, 12], mass: [58, 64], rpm: [10500, 12500], gears: 5, v: [38, 92], travel: [0.22, 0.24], cc: 85, price: [2400, 3600], pegY: 0.8 },
  c125: { name: '125 2T', tier: 1, scale: 0.95, kind: '2t', power: [24, 30], mass: [84, 92], rpm: [10800, 12000], gears: 6, v: [48, 112], travel: [0.29, 0.31], cc: 125, price: [5200, 7600] },
  c250t: { name: '250 2T', tier: 2, scale: 1.0, kind: '2t', power: [34, 42], mass: [95, 103], rpm: [8200, 9400], gears: 5, v: [52, 118], travel: [0.30, 0.32], cc: 250, price: [8200, 11500] },
  c250f: { name: '250F 4T', tier: 2, scale: 1.0, kind: '4t', power: [30, 37], mass: [100, 107], rpm: [11500, 13000], gears: 5, v: [54, 124], travel: [0.30, 0.32], cc: 250, price: [8800, 12400] },
  c450f: { name: '450F 4T', tier: 3, scale: 1.0, kind: '4t', power: [38, 46], mass: [104, 111], rpm: [8800, 10200], gears: 5, v: [55, 128], travel: [0.30, 0.32], cc: 450, price: [10500, 14800] },
  enduro: { name: 'Enduro', tier: 2, scale: 1.0, kind: '4t', power: [26, 36], mass: [109, 118], rpm: [8400, 9400], gears: 6, v: [44, 118], travel: [0.30, 0.33], cc: 350, price: [9400, 13200], softer: 1 },
  ev: { name: 'Elektro', tier: 3, scale: 1.0, kind: 'ev', power: [36, 52], mass: [112, 124], rpm: [7600, 8800], gears: 2, v: [60, 118], travel: [0.30, 0.32], cc: 0, price: [14500, 21500] },
  vintage: { name: 'Klassiker', tier: 1, scale: 1.0, kind: '2t', power: [16, 21], mass: [104, 112], rpm: [7400, 8200], gears: 5, v: [40, 98], travel: [0.22, 0.25], cc: 250, price: [3800, 5600], soft: 1.5 },
  factory: { name: 'Factory 450', tier: 4, scale: 1.0, kind: '4t', power: [46, 53], mass: [101, 106], rpm: [9400, 10800], gears: 5, v: [58, 135], travel: [0.31, 0.33], cc: 450, price: [22000, 34000] },
  hyper: { name: 'Elite Works', tier: 4, scale: 1.0, kind: '4t', power: [50, 58], mass: [99, 103], rpm: [9800, 11200], gears: 5, v: [60, 140], travel: [0.31, 0.34], cc: 450, price: [34000, 52000] },
};
const SLOT_CLASSES = ['mini', 'c125', 'c250t', 'c250f', 'c450f', 'enduro', 'ev', 'vintage', 'factory', 'hyper'];

export const BRANDS = [
  { id: 'kestrel', name: 'Kestrel', country: 'DE', c: ['#ff6a00', '#111111', '#ffffff'], char: { power: 1.0, mass: 1.0, susp: 1.0, grip: 1.0 }, prefix: 'KX' },
  { id: 'vortex', name: 'Vortex', country: 'US', c: ['#2fb34a', '#101010', '#d9d9d9'], char: { power: 1.06, mass: 1.03, susp: 0.97, grip: 1.0 }, prefix: 'VR' },
  { id: 'ironfang', name: 'Ironfang', country: 'SE', c: ['#c0111f', '#161616', '#e8e8e8'], char: { power: 1.02, mass: 1.05, susp: 1.0, grip: 1.02 }, prefix: 'IF' },
  { id: 'helix', name: 'Helix', country: 'IT', c: ['#1c4fd8', '#f2f2f2', '#ffd400'], char: { power: 0.98, mass: 0.96, susp: 1.04, grip: 1.0 }, prefix: 'HX' },
  { id: 'apex', name: 'Apex Racing', country: 'AT', c: ['#f4f4f4', '#d6001c', '#0a0a0a'], char: { power: 1.04, mass: 0.97, susp: 1.06, grip: 1.03 }, prefix: 'AP' },
  { id: 'rolfson', name: 'Rolfson', country: 'FI', c: ['#2b2b2b', '#ffb300', '#f5f5f5'], char: { power: 0.97, mass: 1.02, susp: 1.08, grip: 1.0 }, prefix: 'RS' },
  { id: 'tundra', name: 'Tundra', country: 'NO', c: ['#0d6e8c', '#e8eef2', '#ff5a1f'], char: { power: 0.96, mass: 1.04, susp: 1.02, grip: 1.04 }, prefix: 'TN' },
  { id: 'sakura', name: 'Sakura', country: 'JP', c: ['#e8e8e8', '#d4145a', '#111'], char: { power: 1.05, mass: 0.98, susp: 0.98, grip: 0.99 }, prefix: 'SK' },
  { id: 'matador', name: 'Matador', country: 'ES', c: ['#ffcf00', '#111111', '#c8102e'], char: { power: 1.03, mass: 1.0, susp: 0.96, grip: 1.0 }, prefix: 'MT' },
  { id: 'nova', name: 'Nova Electric', country: 'CH', c: ['#00c2a8', '#0a0f14', '#f0f4f8'], char: { power: 1.02, mass: 0.99, susp: 1.0, grip: 1.01 }, prefix: 'NV' },
];
const SUFFIX = ['R', 'RS', 'X', 'Pro', 'SX', 'GP', 'Works', 'Evo', 'Max', 'Edition'];
export const PATTERNS = ['solid', 'stripes', 'chevron', 'splatter', 'gradient', 'flames', 'camo', 'geo', 'checker', 'wave'];

export const BIKES = [];
(function build() {
  BRANDS.forEach((b, bi) => {
    SLOT_CLASSES.forEach((cls, ci) => {
      const rng = new RNG(hashStr(b.id + cls) + 7); const C = CLASSES[cls]; const ch = b.char;
      const t = rng.range(0.15, 0.95); const pw = lerp(C.power[0], C.power[1], t) * ch.power; const mass = lerp(C.mass[0], C.mass[1], 1 - t * 0.6) * ch.mass;
      const rpmLo = C.rpm[0], rpmHi = C.rpm[1]; const pRpm = lerp(rpmLo, rpmHi, rng.next());
      const redline = pRpm * (C.kind === '2t' ? 1.2 : C.kind === 'ev' ? 1.1 : 1.19);
      const price = Math.round(lerp(C.price[0], C.price[1], t) / 50) * 50 * (1 + bi * 0.012);
      const num = Math.floor(rng.range(1, 99)); const body = (bi + ci) % 6;
      const year = 2019 + Math.floor(rng.range(0, 8)); const yearV = cls === 'vintage' ? 1984 + Math.floor(rng.range(0, 8)) : year;
      const code = b.prefix + '-' + (C.cc ? C.cc : 'E') + SUFFIX[(bi * 3 + ci) % SUFFIX.length];
      const susp = ch.susp * (C.softer ? 0.9 : 1) * (C.soft ? 0.78 : 1);
      BIKES.push({
        id: bi * 10 + ci, brand: b.id, brandName: b.name, cls, model: `${b.name} ${code}`, year: yearV, tier: C.tier, price: Math.round(price),
        spec: {
          name: `${b.name} ${code}`, kind: C.kind, mass, scale: C.scale, power: pw, powerRpm: pRpm, torqueRpm: pRpm * (C.kind === '2t' ? 0.86 : C.kind === 'ev' ? 0.5 : 0.82), idle: C.kind === 'ev' ? 600 : 1700, redline, gears: C.gears, v1: C.v[0] * rng.range(0.96, 1.04), vTop: C.v[1] * rng.range(0.97, 1.04),
          engI: C.kind === '2t' ? 0.011 : C.kind === 'ev' ? 0.03 : 0.017, travelF: lerp(C.travel[0], C.travel[1], rng.next()), travelR: lerp(C.travel[0], C.travel[1], rng.next()) + 0.005,
          fk: 9800 * susp * C.scale ** 1.4 * (mass / 106), rk: 10800 * susp * C.scale ** 1.4 * (mass / 106), fcc: 1250 * susp, fcr: 2600 * susp, rcc: 1350 * susp, rcr: 2900 * susp,
          tireGrip: ch.grip * rng.range(0.98, 1.03), brakeF: 520 * (mass / 106) * C.scale, brakeR: 240 * (mass / 106) * C.scale, cdA: 0.58 * C.scale,
        },
        look: { body, pat: (bi * 3 + ci * 7) % PATTERNS.length, c1: b.c[0], c2: b.c[1], c3: b.c[2], num, rim: cls === 'vintage' ? '#c8c8c8' : ci % 2 ? '#1a1a1a' : '#e0b020', seat: '#151515', plastic: 0 },
        desc: `${C.name} · ${C.cc ? C.cc + ' cm³' : 'Elektro'} · ${pw.toFixed(0)} kW (${(pw * 1.36).toFixed(0)} PS) · ${mass.toFixed(0)} kg`,
      });
    });
  });
})();
export const bikeById = (id) => BIKES[id];
export const bikesByTier = (t) => BIKES.filter((b) => b.tier <= t);

// ------------------------------------------------------------------ Upgrades
export const UPGRADES = {
  engine: { name: 'Motor-Tuning', levels: [null, { n: 'Luftfilter Pro', cost: 280, d: 'Mehr Durchsatz: +2 % Leistung', pw: 1.02 }, { n: 'Sport-Auspuff', cost: 900, d: '+5 % Leistung', pw: 1.05 }, { n: 'Zylinderkit / Steuerzeiten', cost: 2600, d: '+9 % Leistung, Drehzahl +300', pw: 1.09, rpm: 300 }, { n: 'Werks-Motorumbau', cost: 7800, d: '+14 % Leistung, leichter Motor', pw: 1.14, rpm: 500, mass: -1.5 }] },
  susp: { name: 'Fahrwerk', levels: [null, { n: 'Gabelfedern angepasst', cost: 420, d: 'Besseres Ansprechen', damp: 1.06 }, { n: 'Dämpferkit', cost: 1400, d: 'Gabel & Federbein, mehr Kontrolle', damp: 1.12, travel: 0.01 }, { n: 'Werks-Fahrwerk', cost: 6200, d: 'Optimale Dämpfung, +2 cm Federweg', damp: 1.2, travel: 0.02 }] },
  brakes: { name: 'Bremsen', levels: [null, { n: 'Sinter-Beläge', cost: 160, d: '+8 % Bremskraft', k: 1.08 }, { n: 'Wave-Scheiben', cost: 620, d: '+16 % Bremskraft', k: 1.16 }, { n: 'Werks-Bremsanlage', cost: 2100, d: '+24 % Bremskraft', k: 1.24 }] },
  weight: { name: 'Gewicht', levels: [null, { n: 'Leichte Räder', cost: 700, d: '−1,2 kg', m: -1.2 }, { n: 'Titan-Schrauben & Alu-Teile', cost: 1500, d: '−2,5 kg', m: -2.5 }, { n: 'Carbon-Kit', cost: 4200, d: '−4 kg', m: -4 }] },
  grip: { name: 'Fahrerkomfort', levels: [null, { n: 'Griffe & Lenker', cost: 120, d: '+2 % Reifengefühl', g: 1.02 }, { n: 'Sitzbank Grip', cost: 240, d: '+3 % Kontrolle', g: 1.03 }, { n: 'Ergonomie-Paket', cost: 800, d: '+5 % Kontrolle', g: 1.05 }] },
};
export const TIRES = {
  all: { name: 'Allround', cost: 140, d: 'Guter Kompromiss' }, hard: { name: 'Hartboden', cost: 160, d: 'Beste Haftung auf festem Boden' }, soft: { name: 'Weichboden', cost: 160, d: 'Griffig auf lockerem Untergrund' },
  mud: { name: 'Schlamm', cost: 180, d: 'Große Stollen für Matsch & Schnee' }, sand: { name: 'Sand-Paddel', cost: 200, d: 'Paddel-Hinterrad für Dünen' },
};
export const GEARING = { min: -3, max: 3, name: 'Kettenritzel', d: 'Negativ = mehr Beschleunigung, positiv = mehr Endgeschwindigkeit' };
export const COMPONENTS = [ // Verschleißteile
  { id: 'tire', name: 'Reifen', cost: 180, icon: '⚫' }, { id: 'brake', name: 'Bremsbeläge', cost: 120, icon: '🛑' }, { id: 'engine', name: 'Motor (Revision)', cost: 650, icon: '⚙️' },
  { id: 'susp', name: 'Federelemente (Öl & Dichtungen)', cost: 380, icon: '🔧' }, { id: 'chain', name: 'Kette & Ritzel', cost: 140, icon: '⛓️' }, { id: 'filter', name: 'Luftfilter', cost: 30, icon: '🌬️' },
];

export function newOwned(modelId, uid) {
  const m = BIKES[modelId];
  return { uid: uid ?? Math.random().toString(36).slice(2, 9), model: modelId, upg: { engine: 0, susp: 0, brakes: 0, weight: 0, grip: 0 }, tire: 'all', gear: 0, tune: { pre: 0, comp: 0, reb: 0 }, wear: { tire: 0, brake: 0, engine: 0, susp: 0, chain: 0, filter: 0 }, dirt: { wheelF: 0, wheelR: 0, frame: 0, engine: 0, plastic: 0, chain: 0 }, look: { ...m.look }, hours: 0, km: 0, name: m.model };
}
// physikalische Spezifikation aus Basismodell + Upgrades + Abnutzung
// ECU-Kennfelder (Motormapping)
export const ECU_MAPS = { eco: { n: 'Eco', d: 'Sanfte Leistung (−8 %), schont den Motor', pw: 0.92, wear: 0.6 }, standard: { n: 'Standard', d: 'Ausgewogen', pw: 1, wear: 1 }, attack: { n: 'Attack', d: '+5 % Leistung, mehr Verschleiß', pw: 1.05, wear: 1.5 }, wet: { n: 'Regen/Schlamm', d: 'Weiche Gasannahme, mehr Grip (−10 % Leistung)', pw: 0.9, wear: 0.9, grip: 1.04 } };
export function computeSpec(own) {
  const m = BIKES[own.model]; const s = { ...m.spec, wear: { ...own.wear } };
  let pw = 1, rpm = 0, mass = 0, damp = 1, trav = 0, brk = 1, grip = 1;
  const U = own.upg; for (const [k, lv] of Object.entries(U)) { const up = UPGRADES[k]?.levels[lv]; if (!up) continue; for (let i = 1; i <= lv; i++) { const u = UPGRADES[k].levels[i]; if (u.pw) pw = u.pw; if (u.rpm) rpm = u.rpm; if (u.mass) mass += u.mass; if (u.m) mass += u.m; if (u.damp) damp = u.damp; if (u.travel) trav = u.travel; if (u.k) brk = u.k; if (u.g) grip *= u.g; } }
  const ecu = ECU_MAPS[own.map || 'standard'] || ECU_MAPS.standard; pw *= ecu.pw; grip *= ecu.grip || 1; s.ecuWear = ecu.wear; s.power *= pw; s.redline += rpm; s.powerRpm += rpm * 0.7; s.mass += mass; s.fcc *= damp; s.fcr *= damp; s.rcc *= damp; s.rcr *= damp; s.travelF += trav; s.travelR += trav; s.brakeF *= brk; s.brakeR *= brk; s.tireGrip *= grip; s.tireType = own.tire;
  // Getriebe: Ritzel
  const gf = 1 + own.gear * 0.04; s.v1 *= gf; s.vTop *= gf; // mehr Zähne vorn → höhere Geschwindigkeit
  const t = own.tune; const k = 1 + t.pre * 0.07; s.fk *= k; s.rk *= k; const cc = 1 + t.comp * 0.09, rr = 1 + t.reb * 0.09; s.fcc *= cc; s.rcc *= cc; s.fcr *= rr; s.rcr *= rr;
  s.wear.chain = own.wear.chain; s.wear.engine = Math.min(1, own.wear.engine + own.wear.filter * 0.25);
  s.drive = 1 - 0.05 * own.wear.chain; s.name = own.name || m.model;
  return s;
}
export const rating = (spec) => Math.round(clamp((spec.power / spec.mass) * 22 + spec.tireGrip * 8, 10, 100));
