// Headless-Test: startet jeden Spielmodus mit Bots und prüft, dass er läuft, endet und keine Fehler wirft
import { MODES } from '../brawl/src/data/modes.js';
import { buildMatch } from '../brawl/src/sim/setup.js';
import { Sim, DT } from '../brawl/src/sim/sim.js';
const only = process.argv[2];
let bad = 0;
for (const m of MODES) {
  if (only && m.id !== only) continue;
  const cfg = buildMatch(m.id, { seed: 12345, spectate: true, profile: { selected: 0, brawlers: { 0: { level: 6, trophies: 300 } } } });
  const t0 = performance.now();
  let sim;
  try {
    sim = new Sim({ ...cfg, wantEvents: false, noIntro: true }); sim.phase = 'play';
    const inf = ['endless', 'training'].includes(m.id); const max = Math.round(((inf ? 200 : (m.opts.time || (m.engine === "pve" ? 520 : 200))) + 70) / DT);
    for (let i = 0; i < max && !sim.over; i++) {
      sim.step(DT);
      if (i % 15 === 0) for (const e of sim.ents) if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) throw new Error(`Ungültiger Zustand: ${e.name || e.kind} x=${e.x} y=${e.y} hp=${e.hp} t=${sim.t.toFixed(1)}`);
    }
    const alive = sim.players.filter((e) => e.alive).length;
    const kills = sim.players.reduce((s, e) => s + e.stats.kills, 0), dmg = sim.players.reduce((s, e) => s + e.stats.dmg, 0);
    const ok = (sim.over && !!sim.result) || inf;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${m.id.padEnd(11)} t=${sim.t.toFixed(0).padStart(3)}s players=${sim.players.length} alive=${alive} kills=${kills} dmg=${Math.round(dmg)} score=${sim.score} win=${sim.result?.winTeam} ${(performance.now() - t0).toFixed(0)}ms`);
    if (!ok) bad++;
  } catch (e) { bad++; console.log('ERR ', m.id, e.stack.split('\n').slice(0, 4).join(' | ')); }
}
process.exit(bad ? 1 : 0);
