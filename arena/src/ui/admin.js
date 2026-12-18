// Admin-Konsole: Server-weite Moderation (Räume ansehen/schließen, Ansage an alle, Sperrliste).
// Funktioniert nur mit gültigem Admin-Schlüssel – die Prüfung passiert auf dem Server.
import { store } from '../client/store.js';
import { OFFICIAL_SERVER } from '../meta/profile.js';
import { ui, esc, $ } from './core.js';
import { app } from './app.js';

let ws = null; let data = { rooms: [], bans: [] }; let status = '';
const key = () => store.settings.adminKey;
const send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ k: 'admin', key: key(), ...m })); };

function render() {
  const rooms = data.rooms.map((r) => `<div class="card col" style="margin-top:8px"><div class="row"><b>${esc(r.name || r.code)}</b><span class="dim sm">#${esc(r.code)} · ${esc(r.mode)} · ${esc(r.map)} · ${r.humans}/${r.cap} · ${esc(r.phase)}${r.isPublic ? '' : ' · privat'}</span><span class="grow"></span><button class="btn s d" data-act="admClose" data-code="${esc(r.code)}">Raum schließen</button></div>${r.players.map((p) => `<div class="dim sm">• ${p.admin ? '🛡 ' : ''}${esc(p.name)} <span style="opacity:.6">(${esc(p.uid)})</span>${p.muted ? ' · stumm' : ''} ${p.admin ? '' : `<button class="btn s d" data-act="admBan" data-uid="${esc(p.uid)}">Bann</button>`}</div>`).join('')}</div>`).join('') || '<div class="empty">Keine Räume.</div>';
  const bans = data.bans.map((u) => `<span class="pill">${esc(u)} <a href="#" data-act="admUnban" data-uid="${esc(u)}">✕</a></span>`).join(' ') || '<span class="dim sm">Keine gesperrten Spieler</span>';
  ui.modal(`<h3>🛡 Admin-Konsole</h3><div class="muted sm">${esc(status)}</div><div class="row" style="margin:10px 0"><input type="text" id="admall" placeholder="Ansage an alle Räume …" maxlength="120"><button class="btn p" data-act="admAll">Senden</button><button class="btn" data-act="admReload">↻</button></div><div style="max-height:46vh;overflow:auto">${rooms}</div><h4 style="margin-top:12px">Gesperrt</h4><div class="row wrap">${bans}</div><div class="acts"><button class="btn" data-act="mclose" data-v="0">Schließen</button></div>`, { wide: true, onClose: () => { if (ws) { try { ws.close(); } catch { /* */ } ws = null; } } });
}

export function openAdminConsole(url) {
  if (!key()) { ui.toast('Kein Admin-Schlüssel gespeichert (Einstellungen → Netzwerk)', 'bad'); return; }
  url = url || (app.conn && app.conn.kind === 'ws' ? app.conn.url : OFFICIAL_SERVER.url); status = 'Verbinde …'; data = { rooms: [], bans: [] }; render();
  try { ws = new WebSocket(url); } catch { status = 'Ungültige Adresse'; render(); return; }
  ws.onopen = () => { status = url; send({ cmd: 'rooms' }); };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.k === 'adminRooms') { data = { rooms: m.rooms, bans: m.bans }; render(); } else if (m.k === 'error') { status = '⚠ ' + m.why; render(); } else if (m.k === 'adminOk') send({ cmd: 'rooms' }); };
  ws.onclose = () => { if (ws) { status = 'Verbindung beendet'; } };
  ws.onerror = () => { status = 'Server nicht erreichbar'; render(); };
}
ui.act('admConsole', () => openAdminConsole());
ui.act('admReload', () => send({ cmd: 'rooms' }));
ui.act('admClose', (el) => send({ cmd: 'close', code: el.dataset.code }));
ui.act('admBan', (el) => send({ cmd: 'banuid', uid: el.dataset.uid }));
ui.act('admUnban', (el, e) => { e.preventDefault(); send({ cmd: 'unban', uid: el.dataset.uid }); });
ui.act('admAll', () => { const i = $('#admall'); if (i && i.value.trim()) { send({ cmd: 'announce', text: i.value.trim() }); i.value = ''; } });
ui.act('setAdminKey', () => { const v = ($('#admkey').value || '').trim(); store.settings.adminKey = v; store.save(); store.touch(); ui.toast(v ? 'Admin-Schlüssel gespeichert' : 'Admin-Schlüssel entfernt', 'ok'); ui.render(); });
