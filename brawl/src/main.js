import { GameView } from './render/view.js';
import { buildMatch } from './sim/setup.js';
import { Sim, DT } from './sim/sim.js';

const q = new URLSearchParams(location.search);
const app = document.getElementById('app');
app.style.cssText = 'position:fixed;inset:0';
const view = new GameView(app, { quality: q.get('q') || 'medium', viewMode: q.get('view') || 'angled' });
const cfg = buildMatch(q.get('mode') || 'gemgrab', { seed: +(q.get('seed') || 5), spectate: true, profile: { selected: 0, brawlers: { 0: { level: 6, trophies: 300 } } }, arenaId: q.get('arena') || undefined });
const sim = new Sim({ ...cfg, wantEvents: true, noIntro: true }); sim.phase = 'play';
view.loadSim(sim);
let acc = 0, last = performance.now();
window.__sim = sim; window.__view = view;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
  while (acc >= DT) { sim.step(DT); acc -= DT; if (!view.pendingEv) view.pendingEv = []; view.pendingEv.push(...sim.events); sim.events.length = 0; }
  const evs = view.pendingEv || []; view.pendingEv = [];
  const focus = sim.players[0];
  view.render(sim, dt, { viewerTeam: -1, focus, focusId: focus.id, alpha: acc / DT, events: evs });
  window.__frames = (window.__frames || 0) + 1;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__brawlReady = true;
