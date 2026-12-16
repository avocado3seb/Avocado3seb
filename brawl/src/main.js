import { Match } from './game.js';
import { buildMatch } from './sim/setup.js';

const q = new URLSearchParams(location.search);
const app = document.getElementById('app');
const settings = { quality: q.get('q') || 'medium', viewMode: 'angled', shake: 1, vibration: true, aimLine: true, autoAim: false, controls: 'auto', showFps: true, minimap: true };
const human = q.get('spectate') ? false : true;
const cfg = buildMatch(q.get('mode') || 'gemgrab', { seed: +(q.get('seed') || 5), spectate: !human, profile: { selected: +(q.get('b') || 3), name: 'Du', brawlers: { [+(q.get('b') || 3)]: { level: 8, trophies: 300, gadget: 0, star: 0 } } }, arenaId: q.get('arena') || undefined });
window.__match = new Match(app, cfg, { settings, emotes: [{ id: 'e1', glyph: '😀' }, { id: 'e2', glyph: '😎' }], glyph: () => '😀', cb: { onEnd: (r) => console.log('END', JSON.stringify(r?.winTeam)) }, title: 'Test' });
window.__brawlReady = true;
