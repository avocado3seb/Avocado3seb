// Kampagne: alle 50 Missionen mit KI-Spielern simulieren (Absturz-/Hänger-Test + grobe Schaffbarkeit)
import { buildMatch } from '../brawl/src/sim/setup.js';
import { simulateHeadless } from '../brawl/src/sim/sim.js';
import { CAMPAIGN } from '../brawl/src/data/meta.js';
const brawlers = {}; for (let i = 0; i < 100; i++) brawlers[i] = { level: 6, trophies: 300, gadget: 0, star: 0 };
let won = 0, ended = 0, bad = 0; const rows = [];
for (const m of CAMPAIGN) {
  const cfg = buildMatch(m.mode, { seed: 1000 + m.id, spectate: true, theme: m.theme, pveOpts: m.opts, scale: m.scale, boss: m.opts.boss, profile: { selected: 0, name: 'T', brawlers } });
  let sim; try { sim = simulateHeadless(cfg, 600); } catch (e) { console.log('FEHLER Mission', m.id, e.message); bad++; continue; }
  const r = sim.result; if (r) { ended++; if (r.winTeam === 0) won++; }
  const nan = sim.players.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.hp)); if (nan) { console.log('NaN in Mission', m.id); bad++; }
  rows.push(`${m.id}:${r ? (r.winTeam === 0 ? 'W' : 'L') : '?'}`);
}
console.log(rows.join(' ')); console.log(`Missionen: ${CAMPAIGN.length}, beendet ${ended}, von KI gewonnen ${won}`);
process.exit(bad ? 1 : 0);
