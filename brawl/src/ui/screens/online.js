// Online-Mehrspieler: Lobby (Raumcode / Schnellspiel) und Start eines Lockstep-Matches über den Cloudflare-Relay
import { h, div, btn, modal, toast } from '../dom.js';
import { BRAWLERS } from '../../data/brawlers.js';
import { MODE_BY_ID, playerCount } from '../../data/modes.js';
import { RoomClient, quickCode, relayOnline } from '../../net/client.js';
import { Lockstep, NET_VER } from '../../net/lockstep.js';
import { buildMatch, diffForTrophies } from '../../sim/setup.js';
import { hashStr } from '../../util.js';
import { Audio_ } from '../../audio.js';
import { t } from '../../i18n.js';

const CODE_RE = /^[A-Z0-9]{4,8}$/;
export const randCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
export const shareLink = (code, modeId) => `${location.origin}${location.pathname}#room=${code}&mode=${modeId}`;
const QUICK_WAIT = 15; // Sekunden, bis das Schnellspiel mit Bots auffüllt

// opt: { code } (privater Raum) oder { quick: true }
export async function openLobby(app, m, sel, opt = {}) {
  const p = app.p; const total = playerCount(m); const max = Math.min(10, total);
  const body = div('lobby', div('lb-load', t('Verbinde mit Server …')));
  let client = null, started = false, closed = false, timer = null; const hello = new Map(); let left = QUICK_WAIT;
  const mm = modal(body, { title: `🌐 ${t(m.name)} – Online`, onClose: () => { closed = true; clearInterval(timer); if (!started) client?.close(); } });
  const fail = (msg) => { toast(msg, 'warn'); mm.close(); };
  let code = opt.code;
  try {
    if (!(await relayOnline())) return fail(t('Server nicht erreichbar'));
    if (opt.quick) { const q = await quickCode(m.id, max); code = q.code; }
    if (!CODE_RE.test(code || '')) return fail(t('Ungültiger Raumcode'));
    client = new RoomClient(); await client.connect(code, p.name);
  } catch (e) { return fail(t(e.message || 'Verbindung fehlgeschlagen')); }
  if (closed) { client.close(); return; }
  const mine = () => { const b = p.brawlers[sel.brawler]; return { t: 'hello', ver: NET_VER, brawler: sel.brawler, level: b.level, gadget: b.gadget ?? 0, star: b.star ?? 0, skin: app.skinObj(sel.brawler) || null, trophies: b.trophies || 0 }; };
  hello.set(client.id, mine());
  client.send(mine());
  const names = () => Object.fromEntries([...client.peers].map(([id, n]) => [id, n]));
  client.on('join', (id) => { client.send({ ...mine(), to: id }); draw(); });
  client.on('leave', () => { for (const id of [...hello.keys()]) if (!client.peers.has(id)) hello.delete(id); draw(); });
  client.on('close', () => { if (!started && !closed) fail(t('Verbindung getrennt')); });
  client.on('msg', (from, d) => {
    if (started) return;
    if (d.t === 'hello') { hello.set(from, d); draw(); }
    else if (d.t === 'start' && from === client.host) launch(d);
  });

  function draw() {
    if (closed || started) return;
    const ids = [...client.peers.keys()].sort((a, b) => a - b);
    const rows = ids.map((id) => { const hl = hello.get(id); const b = hl ? BRAWLERS[hl.brawler] : null; return div('lb-p' + (id === client.id ? ' me' : ''), h('b', null, (id === client.host ? '👑 ' : '') + client.peers.get(id)), h('span', null, b ? `${b.short} · Lv ${hl.level}` : '…')); });
    const free = Math.max(0, total - ids.length);
    const link = shareLink(code, m.id);
    body.replaceChildren(...[
      div('lb-code', h('span', null, 'Raumcode'), h('b', null, code), btn('🔗 Einladungslink', () => { navigator.clipboard?.writeText(link).then(() => toast('Link kopiert ✓'), () => toast(link)); if (!navigator.clipboard) toast(link); }, 'small blue')),
      div('lb-list', rows),
      h('p', { class: 'lb-info' }, `${ids.length}/${total} Spieler${free ? ` · ${free} Plätze werden mit Bots gefüllt` : ''}`),
      opt.quick && client.isHost ? h('p', { class: 'lb-info' }, `Start in ${left} s …`) : null,
      client.isHost ? btn('▶ Match starten', () => hostStart(), 'green big') : h('p', { class: 'lb-info' }, 'Warte auf den Gastgeber …'),
    ].filter(Boolean));
  }
  draw();
  if (opt.quick) timer = setInterval(() => { if (started || closed) return; left--; if (left <= 0) { clearInterval(timer); if (client.isHost) hostStart(); } else if (client.peers.size >= total && client.isHost) { clearInterval(timer); hostStart(); } else draw(); }, 1000);

  function hostStart() {
    if (started || !client.isHost) return; clearInterval(timer);
    const ids = [...client.peers.keys()].sort((a, b) => a - b).filter((id) => hello.has(id)).slice(0, total);
    const humans = ids.map((id) => { const hl = hello.get(id); return { pid: id, name: client.peers.get(id), brawler: hl.brawler, level: hl.level, gadget: hl.gadget, star: hl.star, skin: hl.skin, trophies: hl.trophies }; });
    const avg = humans.reduce((a, b) => a + b.trophies, 0) / Math.max(1, humans.length);
    const prm = { t: 'start', ver: NET_VER, modeId: m.id, seed: (Date.now() ^ 0x9e3779b1) >>> 0, arenaId: sel.arena === 'auto' ? undefined : sel.arena, diff: sel.diff === 'auto' ? diffForTrophies(avg) : sel.diff, humans, delay: 5 };
    if (sel.custom?.rows) { prm.custom = { rows: sel.custom.rows, theme: sel.custom.theme }; prm.customName = sel.custom.name; }
    const wire = JSON.parse(JSON.stringify(prm));
    try { wire.ch = hashStr(JSON.stringify(buildMatch(m.id, wire))); } catch (e) { toast('Karte konnte nicht gebaut werden', 'warn'); return; }
    if (JSON.stringify(wire).length > 15000) { toast('Eigene Karte ist für Online zu groß', 'warn'); return; }
    client.send(wire); launch(wire);
  }

  function launch(d) {
    if (started) return; started = true; clearInterval(timer);
    const mode = MODE_BY_ID[d.modeId];
    let cfg; try { cfg = buildMatch(d.modeId, d); } catch (e) { return fail(t('Karte konnte nicht gebaut werden')); }
    if (d.ver !== NET_VER || hashStr(JSON.stringify(cfg)) !== d.ch) { client.close(); toast(t('Unterschiedliche Spielversionen – bitte Seite neu laden'), 'warn'); mm.close(); return; }
    const k = d.humans.findIndex((x) => x.pid === client.id);
    if (k < 0) { client.close(); toast(t('Kein Platz mehr im Match'), 'warn'); mm.close(); return; }
    const nm = Object.fromEntries(d.humans.map((x) => [x.pid, x.name]));
    const ls = new Lockstep({ me: client.id, host: client.host, peers: d.humans.map((x, i) => ({ id: x.pid, slot: cfg.humanSlots[i] })), delay: d.delay, send: (o) => client.send(o), onKicked: () => { toast(t('Du wurdest wegen Verbindungsabbruch entfernt'), 'warn'); app.match?.quit(false); } });
    client.on('msg', (from, o) => ls.onMessage(from, o));
    client.on('leave', (id, host) => { ls.onLeave(id, host); if (nm[id]) toast(`${nm[id]} ${t('hat das Match verlassen')}`); });
    client.on('close', () => { if (app.match) { toast(t('Verbindung getrennt'), 'warn'); app.match.quit(false); } });
    mm.close();
    app.playNet(cfg, mode, { net: { ls, client, slot: cfg.humanSlots[k], names: nm } });
  }
}

// Einladungslink (#room=CODE&mode=ID) öffnet direkt die Lobby
export function joinFromHash(app) {
  const m = /room=([A-Za-z0-9]{4,8})&mode=([a-z0-9]+)/i.exec(location.hash || ''); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  const mode = MODE_BY_ID[m[2]]; if (!mode || mode.minLevel > app.p.level) return false;
  openLobby(app, mode, { arena: 'auto', diff: 'auto', brawler: app.p.selected }, { code: m[1].toUpperCase() }); return true;
}
