// Garage-Ausbau: Stufen, Kosten, Vorteile (reine Daten/Logik, keine DOM-Abhängigkeit)
export const GARAGE_LEVELS = [
  { lvl: 0, name: 'Hinterhof-Schuppen', cost: 0, req: 1, slots: 3, disc: 0, perk: 'Werkbank, Reifenwechsel, Tuning bis Stufe 1', icon: '🛖' },
  { lvl: 1, name: 'Werkstatt', cost: 12000, req: 3, slots: 6, disc: 0.04, perk: '6 Stellplätze · Tuning bis Stufe 2 · 4 % Teilerabatt', icon: '🔧' },
  { lvl: 2, name: 'Pro-Garage', cost: 40000, req: 6, slots: 12, disc: 0.08, perk: '12 Stellplätze · Tuning bis Stufe 3 · 8 % Rabatt · Showroom-Anbau', icon: '🏠' },
  { lvl: 3, name: 'Renn-Werk', cost: 110000, req: 10, slots: 25, disc: 0.13, perk: '25 Stellplätze · Werks-Motorumbau (Stufe 4) · 13 % Rabatt · Prüfstand-Halle', icon: '🏭' },
  { lvl: 4, name: 'Fabrik-Komplex', cost: 280000, req: 15, slots: 50, disc: 0.19, perk: '50 Stellplätze · 19 % Rabatt · Hubschrauberlandeplatz & Teststrecke', icon: '🏢' },
  { lvl: 5, name: 'ULTRA-Rennzentrum', cost: 700000, req: 20, slots: 100, disc: 0.25, perk: '100 Stellplätze · 25 % Rabatt · schaltet die ULTRA SPEEDWAY frei (riesige Rennstrecke in der Freifahrt-Welt)', icon: '🏆' },
];
export const MAX_GARAGE = GARAGE_LEVELS.length - 1;
export const garageLevel = (s) => Math.min(MAX_GARAGE, Math.max(0, s?.garageLevel || 0));
export const garageInfo = (s) => GARAGE_LEVELS[garageLevel(s)];
export const garageSlots = (s) => garageInfo(s).slots;
export const garageDiscount = (s) => garageInfo(s).disc;
export const upgradeCap = (s) => garageLevel(s) + 1; // höchste kaufbare Tuning-Stufe
export const ultraUnlocked = (s) => garageLevel(s) >= MAX_GARAGE;
export function nextGarage(s) { const l = garageLevel(s); return l < MAX_GARAGE ? GARAGE_LEVELS[l + 1] : null; }
export function canUpgradeGarage(s) {
  const n = nextGarage(s); if (!n) return { ok: false, why: 'Maximale Ausbaustufe erreicht' };
  if ((s.level || 1) < n.req) return { ok: false, why: `Fahrer-Level ${n.req} nötig (du: ${s.level})` }; if (s.money < n.cost) return { ok: false, why: 'Zu wenig Geld' }; return { ok: true };
}
export function upgradeGarage(s) { const c = canUpgradeGarage(s); if (!c.ok) return c; const n = nextGarage(s); s.money -= n.cost; s.garageLevel = n.lvl; s.xp += 150 * n.lvl; return { ok: true, level: n }; }
