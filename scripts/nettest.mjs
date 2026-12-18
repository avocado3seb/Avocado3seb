// Netzcode-Test ohne Browser: 3 simulierte Spieler mit Latenz/Jitter, Mitspieler-Austritt und Hängenbleiben müssen identische Zustände behalten
import { buildMatch } from '../brawl/src/sim/setup.js';
import { Sim, DT } from '../brawl/src/sim/sim.js';
import { Lockstep, stateHash } from '../brawl/src/net/lockstep.js';
import { RNG } from '../brawl/src/util.js';

let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } else console.log('✓', m); };

function run({ modeId, humans, ticks, leaveAt, hangAt, seed = 777, jitter = 4 }) {
  const cfg = buildMatch(modeId, { seed, humans, diff: 'normal' });
  const n = humans.length; const rng = new RNG(seed + 5);
  const net = []; let clock = 0; const flight = []; const desync = [];
  const alive = new Set(humans.map((_, i) => i + 1)); const kicked = new Set();
  const peers = humans.map((_, i) => ({ id: i + 1, slot: cfg.players.findIndex((p) => p.isHuman && p.name === humans[i].name) }));
  const sims = humans.map(() => new Sim({ ...cfg, wantEvents: false }));
  for (let i = 0; i < n; i++) {
    const id = i + 1;
    net.push(new Lockstep({ me: id, peers, host: 1, now: () => clock, onDesync: (tk) => desync.push([id, tk]), onKicked: () => kicked.add(id),
      send: (d) => { if (!alive.has(id)) return; for (let j = 0; j < n; j++) if (j !== i) post({ at: clock + 20 + rng.int(jitter * 33), to: j, from: id, d }); } }));
  }
  const srng = humans.map((_, i) => new RNG(1000 + i));
  const hung = new Set();
  const lastAt = {};
  const deliver = () => {
    while (flight.length && flight[0].at <= clock) { const m = flight.shift(); if (alive.has(m.to + 1) && !kicked.has(m.to + 1)) { if (m.leave) net[m.to].onLeave(m.from, [...alive][0]); else net[m.to].onMessage(m.from, m.d); } }
  };
  // Pakete pro Absender→Empfänger-Paar behalten ihre Reihenfolge (wie bei TCP): Ankunftszeit ist nie früher als beim Vorgänger
  const post = (m) => { const k = m.from + '>' + m.to; m.at = Math.max(m.at, lastAt[k] || 0); lastAt[k] = m.at; m.seq = flight.length; let i = flight.length; while (i > 0 && flight[i - 1].at > m.at) i--; flight.splice(i, 0, m); };
  let guard = 0;
  while (guard++ < ticks * 40) {
    clock += 8; deliver();
    for (let i = 0; i < n; i++) {
      const id = i + 1; if (!alive.has(id) || hung.has(id) || kicked.has(id)) continue;
      const s = sims[i];
      if (s.tick >= ticks || s.over) continue;
      if (leaveAt && id === leaveAt.id && s.tick >= leaveAt.tick) { alive.delete(id); const gone = net[i].known[id]; for (let j = 0; j < n; j++) if (j !== i && alive.has(j + 1)) post({ at: clock + 30, to: j, from: id, d: null, leave: true }); continue; }
      if (hangAt && id === hangAt.id && s.tick >= hangAt.tick && !hangAt.done) { hung.add(id); continue; }
      if (!net[i].ready(s.tick)) continue;
      const r = srng[i]; const cur = { mx: Math.round(r.range(-1, 1) * 4) / 4, my: Math.round(r.range(-1, 1) * 4) / 4, aimAng: r.range(-3, 3), aimDist: r.range(0, 8), atk: r.next() < 0.2 ? 1 : 0, sup: r.next() < 0.01 ? 1 : 0, gad: 0, hyp: 0 };
      net[i].prepare(s, s.tick, cur); s.step(DT);
    }
    // Austritt: wird nach Zustellung aller bisherigen Pakete des Absenders gemeldet (Relay-Reihenfolge)
    if (sims.every((s, i) => !alive.has(i + 1) || kicked.has(i + 1) || s.tick >= ticks || s.over)) break;
  }
  if (process.env.DBG) console.log(net.map((l,i)=>JSON.stringify({tick:sims[i].tick,known:l.known,gone:l.gone,stalled:l.stalled,wf:l.waitingFor,lost:l.lost})), kicked); return { sims, alive, kicked, desync, net };
}
// Leave-Nachrichten müssen hinter allen Paketen des Austretenden liegen: wir lassen sie beim Senden nach dem letzten Paket landen
{
  const humans = [{ name: 'Anna', brawler: 0, level: 6 }, { name: 'Ben', brawler: 3, level: 6 }, { name: 'Cleo', brawler: 7, level: 7 }];
  let r = run({ modeId: 'gemgrab', humans, ticks: 900 });
  const hs = r.sims.map((s) => stateHash(s)); const ticks = r.sims.map((s) => s.tick);
  ok(ticks.every((t) => t === ticks[0]) && ticks[0] >= 900, `3 Spieler Gem Grab: alle bei Tick ${ticks}`);
  ok(hs.every((h) => h === hs[0]), 'identischer Endzustand (Hash ' + hs[0].toString(16) + ')');
  ok(r.desync.length === 0, 'keine Desync-Meldung');
  ok(r.sims[0].players.filter((p) => p.isHuman).length === 3, '3 menschliche Plätze');
  const moved = r.sims[0].players.some((p) => p.isHuman && (p.stats.dmg > 0 || p.stats.deaths > 0));
  ok(moved, 'Spieler haben sich bewegt/gekämpft (Eingaben kommen an)');
  const a = run({ modeId: 'gemgrab', humans, ticks: 600, seed: 9, jitter: 12 }); const hh = a.sims.map(stateHash);
  ok(hh.every((h) => h === hh[0]) && a.desync.length === 0, 'starker Jitter: weiterhin identisch');
  // Showdown (Solo) + Austritt
  const sh = run({ modeId: 'showdown', humans, ticks: 700, leaveAt: { id: 3, tick: 200 } });
  const live = sh.sims.filter((_, i) => i !== 2); const h2 = live.map(stateHash);
  ok(live.every((s) => s.tick >= 700) && h2[0] === h2[1], 'Austritt eines Spielers: Rest bleibt identisch, Spieler wird zur KI');
  ok(sh.desync.length === 0, 'Austritt: keine Desync-Meldung');
}
// Mitspieler hängt (Tab im Hintergrund): Host wirft ihn nach Zeitüberschreitung raus, der Rest läuft weiter
{
  const humans = [{ name: 'Anna', brawler: 0, level: 6 }, { name: 'Ben', brawler: 3, level: 6 }, { name: 'Cleo', brawler: 7, level: 7 }];
  const r = run({ modeId: 'showdown', humans, ticks: 500, hangAt: { id: 3, tick: 120 } });
  const live = r.sims.slice(0, 2); const hh = live.map(stateHash);
  ok(live.every((s) => s.tick >= 500) && hh[0] === hh[1], 'hängender Spieler wird entfernt, Rest läuft identisch weiter');
  ok(r.kicked.has(3), 'der Entfernte erfährt davon');
}
// buildMatch mit mehreren Menschen
{
  const cfg = buildMatch('gemgrab', { seed: 5, humans: [{ name: 'A', brawler: 1, level: 5 }, { name: 'B', brawler: 2, level: 5 }, { name: 'C', brawler: 4, level: 5 }, { name: 'D', brawler: 6, level: 5 }] });
  const tm = cfg.players.filter((p) => p.isHuman).map((p) => p.team);
  ok(cfg.players.filter((p) => p.isHuman).length === 4 && tm.filter((t) => t === 0).length === 2, '4 Menschen verteilen sich 2:2 auf die Teams');
  const c2 = buildMatch('gemgrab', { seed: 5, humans: [{ name: 'A', brawler: 1, level: 5 }, { name: 'B', brawler: 2, level: 5 }, { name: 'C', brawler: 4, level: 5 }, { name: 'D', brawler: 6, level: 5 }] });
  ok(JSON.stringify(cfg) === JSON.stringify(c2), 'Konfiguration ist deterministisch');
}
console.log(fail ? `\n${fail} FEHLER` : '\nNetzcode OK'); process.exit(fail ? 1 : 0);
