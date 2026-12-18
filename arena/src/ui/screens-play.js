// Bildschirme: Start, Spielen, Training, Online, Lobby, Ergebnisse, Pause, Replay
import { store } from '../client/store.js';
import { audio } from '../client/audio.js';
import { MODES, MATCH_MODES, MUTATORS, DIFFS, weeklyMutator } from '../shared/modes.js';
import { PLAY_MAPS, MAP_DEFS, getMap } from '../shared/maps.js';
import { WEAPON_LIST } from '../shared/weapons.js';
import { THEMES } from '../shared/themes.js';
import { activeEvent, upcomingEvent, multiplierLabel, EVENTS } from '../meta/events.js';
import { seasonName, daysLeftInMonth } from '../meta/dates.js';
import { rankOf, diffForRank } from '../meta/ranks.js';
import { claimable } from '../meta/missions.js';
import { xpNeed } from '../meta/progress.js';
import { DIFF_NAMES } from '../meta/rewards.js';
import { ui, esc, fmt, $, $$, tabs, bar, fmtTimeS, frameStyle } from './core.js';
import { app, DEFAULT_SETUP } from './app.js';
import { TEAM_COL } from '../client/hud.js';
import { TITLE_BY_ID, CATALOG } from '../data/cosmetics.js';

const S = { play: { tab: 'modes' }, online: { tab: 'server', code: '', server: 0 }, results: { tab: 'score' } };
const DIFF_LABEL = DIFFS.map((d, i) => DIFF_NAMES[i] || d.name);
const MUT_LIST = ['none', 'lowgrav', 'turbo', 'bighead', 'hardcore'];
const TOD = [['default', 'Standard'], ['day', 'Tag'], ['dusk', 'Dämmerung'], ['night', 'Nacht']];
export const SIZE_LABEL = (m, n) => (m.teams ? `${n}v${n}` : `${n} Spieler`);

// ---------------------------------------------------------------- Kartenvorschau
const thumbCache = new Map();
export function mapThumb(id, w = 320, h = 200) {
  const key = id + w; if (thumbCache.has(key)) return thumbCache.get(key); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); const m = getMap(id); const th = m.theme;
  const col = (n) => '#' + n.toString(16).padStart(6, '0'); const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, col(th.sky[1])); grad.addColorStop(1, col(th.fog[0])); g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const b = m.bounds, sx = (w - 16) / (b.maxX - b.minX), sz = (h - 16) / (b.maxZ - b.minZ), sc = Math.min(sx, sz), ox = w / 2 - ((b.minX + b.maxX) / 2) * sc, oz = h / 2 - ((b.minZ + b.maxZ) / 2) * sc;
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(ox + b.minX * sc, oz + b.minZ * sc, (b.maxX - b.minX) * sc, (b.maxZ - b.minZ) * sc);
  for (const x of m.boxes.filter((q) => q.s !== 0 && q.k !== 'inv').sort((p, q) => p.y + p.h - (q.y + q.h))) { const hgt = Math.min(1, (x.y + x.h) / 9); const mt = th.mats[x.k] || th.mats.wall; const c = mt ? mt.c : 0x888888; const r = (c >> 16) & 255, gg = (c >> 8) & 255, bb = c & 255; const f = 0.55 + hgt * 0.6; g.fillStyle = `rgb(${Math.min(255, r * f)},${Math.min(255, gg * f)},${Math.min(255, bb * f)})`; g.fillRect(ox + (x.x - x.w / 2) * sc, oz + (x.z - x.d / 2) * sc, Math.max(1, x.w * sc), Math.max(1, x.d * sc)); }
  for (const t of [0, 1]) { const sp = m.spawns && m.spawns[t]; if (sp && sp[0]) { g.fillStyle = TEAM_COL[t]; g.beginPath(); g.arc(ox + sp[0].x * sc, oz + sp[0].z * sc, 4, 0, 7); g.fill(); } }
  thumbCache.set(key, cv); return cv;
}
function fillThumbs(root) { for (const el of $$('canvas[data-map]', root)) { const src = mapThumb(el.dataset.map); el.width = src.width; el.height = src.height; el.getContext('2d').drawImage(src, 0, 0); } }

// ---------------------------------------------------------------- Start
ui.register('home', {
  render(_, p) {
    const ev = activeEvent(), up = upcomingEvent(), r = rankOf(p.rank.rp), mult = multiplierLabel(); const wm = weeklyMutator();
    return `<div class="hero"><h1>Willkommen, ${esc(p.name)}</h1><p>Schnelle Arena-Gefechte gegen Bots oder Freunde. Sammle XP bis Level 500, klettere in den Rängen und sammle Skins.</p>
<div class="row wrap" style="margin-top:14px"><button class="btn p l" data-act="quickTdm">▶ Schnelles Spiel</button><button class="btn l" data-act="nav" data-to="play">Alle Modi</button><button class="btn l" data-act="nav" data-to="online">Online</button></div></div>
<div class="grid g3" style="margin-top:16px">
<div class="card"><h3>${ev ? `${ev.icon} ${esc(ev.name)}` : 'Ereignisse'}</h3><div class="muted sm" style="margin:6px 0">${ev ? esc(ev.desc) : up ? `Nächstes Ereignis: <b>${esc(up.name)}</b> in ${up.in} Tagen.` : ''}</div>${mult ? `<span class="pill t">${esc(mult)}</span>` : '<span class="pill">Kein Bonus aktiv</span>'}</div>
<div class="card"><h3>Saison „${seasonName()}“</h3><div class="muted sm" style="margin:6px 0">Noch ${daysLeftInMonth()} Tage – Battle-Pass-Belohnungen sammeln.</div><button class="btn s" data-act="nav" data-to="pass">Zum Pass</button></div>
<div class="card"><h3>Wochenmodus</h3><div class="muted sm" style="margin:6px 0">Diese Woche: <b>${esc(MUTATORS[wm].name)}</b> – ${esc(MUTATORS[wm].desc)}</div><button class="btn s" data-act="playWeekly">Jetzt spielen</button></div></div>
<div class="grid g3" style="margin-top:12px">
<div class="card"><h3>Rang</h3><div class="row" style="margin-top:8px"><div class="rank-badge" style="--rc:${r.color}">${r.elite ? '★' : r.name.split(' ')[1] || ''}</div><div><b>${esc(r.name)}</b><div class="muted sm">${r.into}${r.elite ? '' : ' / 100'} RP</div>${p.rank.placed < 5 ? `<div class="sm" style="color:var(--terra2)">Platzierung ${p.rank.placed}/5</div>` : ''}</div></div></div>
<div class="card"><h3>Missionen</h3><div class="muted sm" style="margin:6px 0">${claimable(p) ? `<b style="color:var(--avo2)">${claimable(p)} Belohnung(en)</b> warten auf dich.` : 'Täglich, wöchentlich und monatlich neue Aufgaben.'}</div><button class="btn s" data-act="nav" data-to="missions">Öffnen</button></div>
<div class="card"><h3>Training</h3><div class="muted sm" style="margin:6px 0">Schießstand, Aim-Trainer, Parcours und Tutorial.</div><button class="btn s" data-act="nav" data-to="training">${p.tutorialDone ? 'Training' : 'Tutorial starten'}</button></div></div>
<div class="card" style="margin-top:12px"><div class="row"><div class="lvl" style="min-width:260px"><b>Level ${p.level}</b>${bar(p.xp, xpNeed(p.level))}<small>${fmt(p.xp)} / ${fmt(xpNeed(p.level))} XP</small></div><div class="grow"></div><div class="stat"><b>${p.stats.matches}</b><small>Spiele</small></div><div class="stat"><b>${p.stats.matches ? Math.round((p.stats.wins / p.stats.matches) * 100) : 0}%</b><small>Siegquote</small></div><div class="stat"><b>${p.stats.deaths ? (p.stats.kills / p.stats.deaths).toFixed(2) : p.stats.kills}</b><small>K/T</small></div></div></div>`;
  },
});
ui.act('quickTdm', () => app.startSolo({ modeId: 'tdm', size: 3 }));
ui.act('playWeekly', () => app.startSolo({ modeId: 'weekly', size: 3 }));

// ---------------------------------------------------------------- Spielen
const sel = (cur, list) => list.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('');
function setupPanel(s, mode, opts = {}) {
  const maps = PLAY_MAPS; const ranked = mode.ranked; const lock = (x) => (ranked ? 'disabled' : x);
  return `<div class="card col"><h3>${mode.icon} ${esc(mode.name)}</h3><div class="muted sm">${esc(mode.desc)}</div>
<div class="grid g2"><label class="f">Spieler pro Team<select data-chg="setup" data-k="size">${sel(s.size, mode.sizes.map((n) => [n, SIZE_LABEL(mode, n)]))}</select></label>
<label class="f">Bot-Schwierigkeit<select data-chg="setup" data-k="diff" ${ranked ? 'disabled' : ''}>${sel(ranked ? diffForRank(store.profile.rank.rp) : s.diff, DIFF_LABEL.map((l, i) => [i, l]))}</select></label>
<label class="f">Spielregel<select data-chg="setup" data-k="mutator" ${lock('')}>${sel(mode.weekly ? weeklyMutator() : s.mutator, MUT_LIST.map((m) => [m, MUTATORS[m].name]))}</select></label>
<label class="f">Tageszeit<select data-chg="setup" data-k="tod">${sel(s.tod, TOD)}</select></label>
<label class="f">Zeitlimit (Min, 0 = Standard)<input type="number" min="0" max="60" value="${Math.round((s.timeLimit || 0) / 60)}" data-chg="setup" data-k="timeLimit" data-m="60" ${ranked ? 'disabled' : ''}></label>
<label class="f">Punktelimit (0 = Standard)<input type="number" min="0" max="500" value="${s.scoreLimit || 0}" data-chg="setup" data-k="scoreLimit" ${ranked ? 'disabled' : ''}></label></div>
${mode.teams ? `<div class="sw"><span>Teams zufällig mischen</span><input type="checkbox" data-chg="setupb" data-k="randomTeams" ${s.randomTeams ? 'checked' : ''}></div>` : ''}
<div class="hr" style="margin:6px 0"></div><div class="row wrap"><button class="btn p l" data-act="startSetup">▶ Gegen Bots starten</button>${opts.noOnline ? '' : '<button class="btn l" data-act="hostFromSetup">Online-Raum erstellen</button>'}</div>
${maps.length ? '' : ''}</div>`;
}
ui.register('play', {
  render() {
    const s = app.setupOf(); const mode = MODES[s.modeId] || MODES.tdm; const tab = S.play.tab; const mapsFixed = mode.type === 'range' || mode.type === 'parkour';
    return `<h2>Spielen</h2><div class="sub">Wähle einen Modus und eine Karte. Bots füllen leere Plätze auf.</div>
<div class="grid" style="grid-template-columns:minmax(280px,1fr) minmax(320px,1.35fr);align-items:start">
<div class="col"><div class="grid" style="gap:8px">${MATCH_MODES.map((id) => { const m = MODES[id]; return `<button class="btn modeBtn ${id === s.modeId ? 'p' : ''}" data-act="pickMode" data-id="${id}"><i>${m.icon}</i><span><b>${esc(m.name)}</b><small>${esc(m.desc)}</small></span></button>`; }).join('')}</div></div>
<div class="col">${setupPanel(s, mode)}${mapsFixed ? '' : `<div class="card"><h3>Karte</h3><div class="grid gb" style="margin-top:10px">${PLAY_MAPS.map((m) => `<div class="mapcard ${m.id === s.mapId ? 'on' : ''}" data-act="pickMap" data-id="${m.id}"><canvas data-map="${m.id}"></canvas><div>${esc(m.name)}<small>${esc(THEMES[m.theme] ? THEMES[m.theme].name : m.theme)} · ${m.size} · ${esc(m.desc || '')}</small></div></div>`).join('')}</div></div>`}</div></div>`;
  },
  after(_, root) { fillThumbs(root); },
});
const savePick = (k, v) => { const p = store.profile; p.lastSetup = { ...app.setupOf(), [k]: v }; store.touch(); };
ui.act('pickMode', (el) => { const m = MODES[el.dataset.id]; const s = app.setupOf(); const size = m.sizes.includes(s.size) ? s.size : m.size; const p = store.profile; p.lastSetup = { ...s, modeId: m.id, size }; ui.render(); });
ui.act('pickMap', (el) => { savePick('mapId', el.dataset.id); ui.render(); });
ui.act('setup', (el) => { let v = el.value; if (el.type === 'number') v = (+v || 0) * (+el.dataset.m || 1); else if (!isNaN(+v) && el.dataset.k !== 'mutator' && el.dataset.k !== 'tod') v = +v; savePick(el.dataset.k, v); });
ui.act('setupb', (el) => savePick(el.dataset.k, el.checked));
ui.act('startSetup', () => app.startSolo({}));
ui.act('hostFromSetup', () => { S.online.tab = 'p2p'; ui.go('online'); });

// ---------------------------------------------------------------- Training
ui.register('training', {
  render(_, p) {
    const T = (id, t, d, btn, act, extra = '') => `<div class="card col"><h3>${t}</h3><div class="muted sm">${d}</div>${extra}<div class="grow"></div><button class="btn p" data-act="${act}" data-id="${id}">${btn}</button></div>`;
    const bestAim = (v) => (p.bests.aim && p.bests.aim[v]) || 0;
    return `<h2>Training</h2><div class="sub">Übe Zielen, Bewegung und lerne alle Waffen kennen. Im Training gibt es keine Ranglisten-Wirkung.</div>
<div class="grid ga" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">
${T('tutorial', '📘 Tutorial', 'Schritt für Schritt: Bewegen, Schießen, Zielen, Nachladen, Waffenwechsel, Emotes. Einmalige Belohnung.', p.tutorialDone ? 'Wiederholen' : 'Starten', 'trainStart')}
${T('range', '◎ Schießstand', 'Statische, laufende und auftauchende Ziele in verschiedenen Entfernungen. Mit deiner Ausrüstung.', 'Starten', 'trainStart')}
${T('testarena', '🧪 Waffen-Testarena', 'Probiere jede Waffe der Arena aus – Waffenwahl im Pause-Menü (Esc). Keine Freischaltung nötig.', 'Starten', 'trainStart')}
${T('parkour', '⇪ Bewegungsparcours', 'Springen, Rutschen, Klettern. Bestzeit: <b>' + (p.bests.parkour ? p.bests.parkour.toFixed(2) + ' s' : '–') + '</b>', 'Starten', 'trainStart')}
${T('aim', '✛ Aim-Trainer', `60 Sekunden Ziele treffen. Bestwerte: Flick ${bestAim('flick')} · Tracking ${bestAim('track')} · Reaktion ${bestAim('react')}`, 'Flick', 'trainAim', '<div class="row" style="margin-top:6px"><button class="btn s" data-act="trainAim" data-id="track">Tracking</button><button class="btn s" data-act="trainAim" data-id="react">Reaktion</button></div>')}
</div>`;
  },
});
ui.act('trainStart', (el) => { const id = el.dataset.id; if (id === 'tutorial') app.startTutorial(); else app.startTraining(id); });
ui.act('trainAim', (el) => app.startTraining('aim', { aimVariant: el.dataset.id || 'flick' }));

// ---------------------------------------------------------------- Online
const serverList = () => store.settings.servers;
ui.register('online', {
  render() {
    const o = S.online; const servers = serverList(); const s = app.setupOf(); const mode = MODES[s.modeId]; const tab = o.tab; const srv = servers[o.server] || servers[0]; const rooms = app.rooms || [];
    return `<h2>Online</h2><div class="sub">Peer-to-Peer läuft direkt im Browser (ein Spieler hostet). Für Schnellsuche und Serverbrowser wird ein Avocado-Arena-Server benötigt (siehe README).</div>
${tabs([['p2p', 'Peer-to-Peer'], ['server', 'Dedizierter Server'], ['code', 'Per Code beitreten']], tab, 'onlineTab')}
${app.netErr ? `<div class="alert bad" style="margin-bottom:12px">${esc(app.netErr)}</div>` : ''}
${tab === 'p2p' ? `<div class="grid g2"><div class="card col"><h3>Raum hosten</h3><div class="muted sm">Aktuelle Einstellung: <b>${esc(mode.name)}</b> auf <b>${esc((MAP_DEFS.find((m) => m.id === s.mapId) || {}).name || '')}</b>, ${SIZE_LABEL(mode, s.size)}. Du bist Host, Freunde treten mit dem Raumcode oder Einladungslink bei. Der Vermittlungsdienst (PeerJS) benötigt eine Internetverbindung.</div><div class="row"><button class="btn p" data-act="hostP2P">Raum erstellen</button><button class="btn" data-act="nav" data-to="play">Einstellungen ändern</button></div></div>
<div class="card col"><h3>Beitreten</h3><label class="f">Raumcode<input type="text" id="joincode" maxlength="6" placeholder="z. B. K7QWA" value="${esc(o.code)}" style="text-transform:uppercase;letter-spacing:.2em" data-inp="joincode"></label><button class="btn p" data-act="joinP2P">Beitreten</button></div></div>` : ''}
${tab === 'server' ? `<div class="card col" style="margin-bottom:12px"><div class="row wrap"><label class="f" style="min-width:260px;flex:1">Server<select data-chg="srvSel">${servers.map((x, i) => `<option value="${i}" ${i === o.server ? 'selected' : ''}>${esc(x.name)} – ${esc(x.url)}</option>`).join('')}</select></label><div class="row" style="align-self:end"><button class="btn" data-act="srvList">↻ Raumliste</button><button class="btn p" data-act="srvQuick">⚡ Schnellsuche (${esc(mode.name)})</button><button class="btn" data-act="srvCreate">Raum erstellen</button></div></div><div class="muted sm">Server werden unter Einstellungen → Netzwerk verwaltet. Aktuell: ${esc(srv ? srv.url : '–')}</div></div>
<div class="card"><h3>Offene Räume</h3>${rooms.length ? `<table class="t"><tr><th>Code</th><th>Modus</th><th>Karte</th><th>Spieler</th><th>Status</th><th></th></tr>${rooms.map((r) => `<tr><td><b>${esc(r.code)}</b></td><td>${esc((MODES[r.mode] || {}).name || r.mode)}${r.ranked ? ' <span class="pill t">Ranked</span>' : ''}</td><td>${esc((MAP_DEFS.find((m) => m.id === r.map) || {}).name || r.map)}</td><td>${r.humans}/${r.cap}</td><td>${r.phase === 'lobby' ? 'Lobby' : 'läuft'}</td><td class="r"><button class="btn s p" data-act="srvJoin" data-code="${esc(r.code)}" ${r.humans >= r.cap ? 'disabled' : ''}>Beitreten</button></td></tr>`).join('')}</table>` : '<div class="empty">Keine Räume gefunden. Mit „Raumliste“ aktualisieren oder selbst einen Raum erstellen.</div>'}</div>` : ''}
${tab === 'code' ? `<div class="card col" style="max-width:520px"><h3>Raumcode eingeben</h3><input type="text" id="joincode2" maxlength="6" placeholder="Code" value="${esc(o.code)}" style="text-transform:uppercase;letter-spacing:.2em;font-size:22px" data-inp="joincode"><div class="row"><button class="btn p" data-act="joinP2P">Per Peer-to-Peer beitreten</button><button class="btn" data-act="srvJoinCode">Auf Server beitreten</button></div></div>` : ''}`;
  },
});
ui.act('onlineTab', (el) => { S.online.tab = el.dataset.id; ui.render(); });
ui.act('joincode', (el) => { S.online.code = el.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
ui.act('srvSel', (el) => { S.online.server = +el.value; });
const curSrv = () => serverList()[S.online.server] || serverList()[0];
ui.act('hostP2P', () => app.hostP2P(app.setupOf()));
ui.act('joinP2P', () => app.joinP2P(S.online.code || ($('#joincode') || {}).value));
ui.act('srvList', () => { const s = curSrv(); if (!s) return ui.toast('Kein Server eingetragen', 'bad'); app.ctx = { online: true, listOnly: true }; app.listRooms(s.url); });
ui.act('srvQuick', () => { const s = curSrv(); if (!s) return ui.toast('Kein Server eingetragen', 'bad'); app.quickplay(s.url, app.setupOf()); });
ui.act('srvCreate', () => { const s = curSrv(); if (!s) return ui.toast('Kein Server eingetragen', 'bad'); app.createServerRoom(s.url, app.setupOf()); });
ui.act('srvJoin', (el) => { const s = curSrv(); app.joinServerRoom(s.url, el.dataset.code); });
ui.act('srvJoinCode', () => { const s = curSrv(); const c = S.online.code; if (!c) return ui.toast('Code eingeben', 'bad'); app.joinServerRoom(s.url, c); });

// ---------------------------------------------------------------- Lobby
ui.register('lobby', {
  navId: 'online',
  render() {
    const L = app.lobby; if (!L) return '<div class="empty">Keine Verbindung.</div>'; const st = L.settings || {}; const mode = MODES[st.modeId] || MODES.tdm; const host = L.host; const me = app.game.cid; const link = `${location.origin}${location.pathname}?join=${L.code}`;
    return `<div class="row"><h2 style="margin:0">Lobby</h2><div class="grow"></div><div class="code" title="Raumcode">${esc(L.code)}</div></div>
<div class="sub">${host ? 'Du bist Host.' : 'Warte auf den Host.'} ${L.t ? `Automatischer Start in ${L.t} s.` : ''} <button class="btn s" data-act="copyLink" data-v="${esc(link)}">🔗 Einladungslink kopieren</button></div>
<div class="grid" style="grid-template-columns:1fr 1fr;align-items:start"><div class="col"><div class="card col"><h3>Spieler (${(L.players || []).length})</h3>${(L.players || []).map((p) => `<div class="lobbyp"><span>${p.admin ? '🛡' : p.host ? '👑' : '•'}</span><b>${esc(p.name)}</b><span class="grow"></span>${p.ready ? '<span class="pill g">bereit</span>' : ''}<span class="dim sm">${p.ping || 0} ms</span>${host && !p.admin && (!p.host || (L.admin)) && p.cid !== me ? `<button class="btn s d" data-act="kick" data-cid="${esc(p.cid)}">✕</button>` : ''}</div>`).join('')}</div>
<div class="card col"><h3>Chat</h3><div id="lobbychat" style="max-height:200px;overflow:auto;font-size:13px">${app.chat.map((m) => `<div><b${m.adm ? ' style="color:#D97757"' : ''}>${m.adm ? '🛡 ' : ''}${esc(m.from)}:</b> ${esc(m.text)}</div>`).join('') || '<span class="dim">Noch keine Nachrichten</span>'}</div><input type="text" id="lobbyin" maxlength="120" placeholder="Nachricht senden …" data-lobbychat></div></div>
<div class="col">${host ? lobbySettings(st, mode) : `<div class="card col"><h3>${mode.icon} ${esc(mode.name)}</h3><div class="muted">${esc((MAP_DEFS.find((m) => m.id === st.mapId) || {}).name || '')} · ${SIZE_LABEL(mode, st.size)} · Bots: ${st.bots ? 'an' : 'aus'}</div></div>`}
<div class="row"><button class="btn" data-act="ready">${(L.players || []).find((p) => p.cid === me && p.ready) ? 'Nicht bereit' : '✔ Bereit'}</button>${host ? '<button class="btn p l" data-act="startLobby">▶ Starten</button>' : ''}<div class="grow"></div><button class="btn d" data-act="leaveLobby">Verlassen</button></div></div></div>`;
  },
  after(_, root) { const i = $('#lobbyin', root); if (i) { i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && i.value.trim()) { app.game.send({ k: 'chat', text: i.value.trim(), team: false }); i.value = ''; } }); } const c = $('#lobbychat', root); if (c) c.scrollTop = c.scrollHeight; },
});
function lobbySettings(st, mode) {
  return `<div class="card col"><h3>Einstellungen (Host)</h3><div class="grid g2"><label class="f">Modus<select data-chg="lset" data-k="modeId">${sel(st.modeId, MATCH_MODES.map((id) => [id, MODES[id].name]))}</select></label>
<label class="f">Karte<select data-chg="lset" data-k="mapId">${sel(st.mapId, PLAY_MAPS.map((m) => [m.id, m.name]))}</select></label>
<label class="f">Größe<select data-chg="lset" data-k="size">${sel(st.size, mode.sizes.map((n) => [n, SIZE_LABEL(mode, n)]))}</select></label>
<label class="f">Bots<select data-chg="lset" data-k="bots" data-b="1">${sel(st.bots ? 1 : 0, [[1, 'Auffüllen'], [0, 'Keine']])}</select></label>
<label class="f">Schwierigkeit<select data-chg="lset" data-k="diff">${sel(st.diff, DIFF_LABEL.map((l, i) => [i, l]))}</select></label>
<label class="f">Sichtbarkeit<select data-chg="lset" data-k="isPublic" data-b="1">${sel(st.isPublic ? 1 : 0, [[1, 'Öffentlich'], [0, 'Privat']])}</select></label></div></div>`;
}
ui.act('lset', (el) => { let v = el.value; if (el.dataset.b) v = v === '1'; else if (!isNaN(+v) && !['modeId', 'mapId'].includes(el.dataset.k)) v = +v; app.game.send({ k: 'settings', s: { [el.dataset.k]: v } }); });
ui.act('ready', () => { const me = app.game.cid; const cur = (app.lobby.players || []).find((p) => p.cid === me); app.game.send({ k: 'ready', v: !(cur && cur.ready) }); });
ui.act('startLobby', () => app.game.send({ k: 'start' }));
ui.act('kick', (el) => app.game.send({ k: 'kick', cid: el.dataset.cid }));
ui.act('leaveLobby', () => { app.afterLeave = 'online'; app.leave(); });
ui.act('copyLink', async (el) => { try { await navigator.clipboard.writeText(el.dataset.v); ui.toast('Link kopiert', 'ok'); } catch { ui.alert('Einladungslink', `<input type="text" value="${esc(el.dataset.v)}" onfocus="this.select()">`); } });

// ---------------------------------------------------------------- Ergebnisse
ui.register('results', {
  bare: true,
  render() {
    const r = app.result, sm = app.summary; if (!r) return '<div class="empty">–</div>'; const p = store.profile; const mode = MODES[r.mode] || MODES.tdm; const me = r.rows.find((x) => x.uid === p.uid) || {};
    const title = r.draw ? 'UNENTSCHIEDEN' : r.win ? 'SIEG' : 'NIEDERLAGE'; const cls = r.draw ? '' : r.win ? 'win' : 'lose';
    const rows = r.rows.slice().sort((a, b) => b.pts - a.pts); const teams = r.teams;
    const tbl = (list) => `<table class="t"><tr><th>Spieler</th><th>K</th><th>T</th><th>A</th><th>Pkt</th><th>Schaden</th><th>Treffer%</th></tr>${list.map((x) => `<tr class="${x.uid === p.uid ? 'me' : ''}"><td>${teams ? `<span class="kc" style="background:${TEAM_COL[x.team]}"></span>` : ''}${esc(x.name)}${x.bot ? ' <span class="pill">BOT</span>' : ''}</td><td>${x.k}</td><td>${x.d}</td><td>${x.a}</td><td>${Math.round(x.pts)}</td><td>${x.dmg}</td><td>${x.acc}%</td></tr>`).join('')}</table>`;
    const V = app.vote;
    return `<div style="overflow:auto;height:100%;padding:24px;background:linear-gradient(180deg,rgba(27,23,19,.55),rgba(27,23,19,.94))"><div style="max-width:1000px;margin:0 auto" class="col">
<div class="c"><div class="bigtitle ${cls}">${title}</div><div class="muted">${esc(mode.name)} · ${esc((MAP_DEFS.find((m) => m.id === r.map) || {}).name || r.map)} · ${fmtTimeS(r.duration)}${teams ? ` · ${r.score ? r.score[0] + ' : ' + r.score[1] : ''}` : ''}</div></div>
${sm ? rewardCards(sm, r, p) : ''}
<div class="card"><h3>Punktetafel</h3>${tbl(rows)}</div>
${V ? `<div class="card"><h3>Nächste Karte wählen <span class="pill t" id="votet">${Math.max(0, Math.round(V.t - (Date.now() - V.at) / 1000))}</span></h3><div class="row wrap" style="margin-top:8px">${V.opts.map((o, i) => `<button class="btn ${V.picked === i ? 'p' : ''}" data-act="vote" data-i="${i}">${esc(o.name)}</button>`).join('')}</div></div>` : ''}
<div class="row wrap" style="justify-content:center">${app.ctx && app.ctx.solo ? '<button class="btn p l" data-act="rematch">↻ Nochmal spielen</button>' : ''}${app.game.lastRec ? '<button class="btn l" data-act="replay">▶ Wiederholung ansehen</button>' : ''}<button class="btn l" data-act="resHome">${app.ctx && app.ctx.solo ? 'Zum Menü' : 'Raum verlassen'}</button></div></div></div>`;
  },
});
function rewardCards(sm, r, p) {
  const out = [];
  if (!sm.training || sm.xp) out.push(`<div class="stat"><b>+${fmt(sm.xp)} XP</b><small>${sm.mult > 1 ? `Basis ${fmt(sm.base)} × ${sm.mult}` : 'Erfahrung'}${sm.firstWin ? ' · Tagessieg-Bonus' : ''}</small></div><div class="stat"><b class="cr">+${fmt(sm.credits)}</b><small>Credits</small></div>`);
  if (sm.passXp) out.push(`<div class="stat"><b>+${fmt(sm.passXp)}</b><small>Pass-XP${sm.passTiers ? ` · +${sm.passTiers} Stufe(n)` : ''}</small></div>`);
  if (sm.tokens) out.push(`<div class="stat"><b class="tk">+${sm.tokens}</b><small>Ereignis-Marken</small></div>`);
  if (sm.rank) { const rk = sm.rank; out.push(`<div class="stat"><b style="color:${rk.after.color}">${rk.delta >= 0 ? '+' : ''}${rk.delta} RP</b><small>${esc(rk.after.name)}${rk.promoted ? ' · Aufstieg!' : rk.demoted ? ' · Abstieg' : ''}${rk.placement ? ' · Platzierung' : ''}</small></div>`); }
  if (sm.score !== undefined && sm.training) out.push(`<div class="stat"><b>${sm.score}${r.parkour ? ' s' : ''}</b><small>${sm.newBest ? 'Neue Bestzeit!' : `Bestwert ${sm.best || ''}`}</small></div>`);
  const extras = []; for (const u of sm.ups) extras.push(`<span class="pill g">Level ${u.level}${u.frame ? ' · neuer Rahmen' : ''}${u.title ? ' · neuer Titel' : ''}</span>`); for (const d of sm.done) extras.push(`<span class="pill t">Mission: ${esc(d.text)}</span>`); for (const a of sm.ach) extras.push(`<span class="pill g">🏆 ${esc(a.name)} (+${a.credits})</span>`);
  return `<div class="row wrap" style="justify-content:center">${out.join('')}</div>${extras.length ? `<div class="row wrap" style="justify-content:center">${extras.join('')}</div>` : ''}<div class="lvl" style="max-width:420px;margin:0 auto;width:100%"><b>Level ${p.level}</b>${bar(p.xp, xpNeed(p.level))}</div>`;
}
ui.act('rematch', () => { ui.show(false); app.result = null; app.game.send({ k: 'rematch' }); });
ui.act('replay', () => app.startReplay());
ui.act('resHome', () => { app.afterLeave = 'home'; app.leave(); });
ui.act('vote', (el) => { const i = +el.dataset.i; if (app.vote) { app.vote.picked = i; app.game.send({ k: 'vote', i }); ui.render(); } });

// ---------------------------------------------------------------- Pause
ui.register('pause', {
  bare: true,
  render() {
    const g = app.game; const S2 = store.settings; const mode = g.mode; const rows = [...(g.roster ? g.roster.values() : [])].filter((r) => !r.dummy && !r.bot && r.id !== g.you);
    const lobby = app.lobby; const host = lobby && lobby.host; const multi = g.net && g.net.kind !== 'local';
    return `<div class="center col" style="max-height:100%;overflow:auto"><div class="c"><h2>Pause</h2><div class="muted">${esc(mode ? mode.name : '')} · ${esc(g.map ? g.map.name : '')}${multi ? ' · Das Spiel läuft weiter' : ''}</div></div>
<button class="btn p l" data-act="resume">▶ Fortsetzen</button>
${mode && mode.id === 'testarena' ? `<div class="card"><h3>Waffe wählen</h3><div class="row wrap" style="margin-top:8px">${WEAPON_LIST.map((w) => `<button class="btn s" data-act="giveWeapon" data-id="${w.id}">${esc(w.name)}</button>`).join('')}</div></div>` : ''}
<div class="card"><h3>Schnell-Einstellungen</h3><div class="sw"><span>Empfindlichkeit</span><input type="range" min="0.2" max="3" step="0.05" value="${S2.sens}" data-inp="qsens" style="width:180px"></div><div class="sw"><span>Gesamtlautstärke</span><input type="range" min="0" max="1" step="0.05" value="${S2.vol.master}" data-inp="qvol" style="width:180px"></div><div class="sw"><span>Sichtfeld (FOV)</span><input type="range" min="70" max="120" step="1" value="${S2.fov}" data-inp="qfov" style="width:180px"></div></div>
${rows.length ? `<div class="card"><h3>Spieler</h3>${rows.map((r) => `<div class="lobbyp" style="margin-top:6px"><b>${esc(r.name)}</b><span class="grow"></span><button class="btn s" data-act="report" data-uid="${esc(r.uid)}">Melden</button><button class="btn s" data-act="block" data-uid="${esc(r.uid)}" data-name="${esc(r.name)}">Blockieren</button>${host ? `<button class="btn s d" data-act="kickUid" data-uid="${esc(r.uid)}">Entfernen</button>` : ''}</div>`).join('')}</div>` : ''}
${g.isAdmin && multi ? `<div class="card col" style="border-color:#D97757"><h3>🛡 Admin</h3>${rows.map((r) => `<div class="lobbyp"><b>${esc(r.name)}</b><span class="grow"></span><button class="btn s" data-act="adm" data-cmd="mute" data-uid="${esc(r.uid)}">Stumm</button><button class="btn s" data-act="adm" data-cmd="unmute" data-uid="${esc(r.uid)}">Laut</button><button class="btn s d" data-act="adm" data-cmd="kick" data-uid="${esc(r.uid)}">Kick</button><button class="btn s d" data-act="adm" data-cmd="ban" data-uid="${esc(r.uid)}">Bann</button></div>`).join('') || '<span class="dim sm">Keine anderen Spieler</span>'}<div class="row"><input type="text" id="admsay" placeholder="Ansage an den Raum …" maxlength="120"><button class="btn p" data-act="admSay">Senden</button></div><div class="row wrap"><button class="btn s" data-act="adm" data-cmd="heal">Heilen</button><button class="btn s" data-act="adm" data-cmd="end">Match beenden</button><button class="btn s" data-act="adm" data-cmd="restart">Neustart</button><button class="btn s" data-act="adm" data-cmd="lobby">Zur Lobby</button><button class="btn s" data-act="admConsole">Server-Konsole</button></div><div class="row wrap">${WEAPON_LIST.map((w) => `<button class="btn s" data-act="adm" data-cmd="give" data-w="${w.id}">${esc(w.name)}</button>`).join('')}</div></div>` : ''}
<button class="btn d" data-act="leaveMatch">Match verlassen${mode && mode.ranked ? ' (Strafe!)' : ''}</button></div>`;
  },
});
ui.act('resume', () => app.game.resume());
ui.act('giveWeapon', (el) => { app.game.give(el.dataset.id); app.game.resume(); });
ui.act('qsens', (el) => { store.settings.sens = +el.value; store.touch(); });
ui.act('qvol', (el) => { store.settings.vol.master = +el.value; audio.setVolumes({ master: +el.value }); store.touch(); });
ui.act('qfov', (el) => { store.settings.fov = +el.value; store.touch(); });
ui.act('leaveMatch', async () => { const ranked = app.ctx && app.ctx.ranked; if (await ui.confirm('Match verlassen?', ranked ? 'Das Verlassen eines Ranglistenspiels zählt als Niederlage mit <b>−30 RP</b>.' : 'Dein Fortschritt in diesem Match geht verloren.', 'Verlassen')) { app.afterLeave = 'home'; app.leave(); } });
ui.act('adm', (el) => { app.game.send({ k: 'admin', cmd: el.dataset.cmd, uid: el.dataset.uid, w: el.dataset.w }); ui.toast('Admin: ' + el.dataset.cmd, 'ok'); });
ui.act('admSay', () => { const i = $('#admsay'); if (i && i.value.trim()) { app.game.send({ k: 'admin', cmd: 'say', text: i.value.trim() }); i.value = ''; } });
ui.act('report', (el) => { app.game.send({ k: 'report', uid: el.dataset.uid }); ui.toast('Spieler gemeldet', 'ok'); });
ui.act('kickUid', (el) => { app.game.send({ k: 'kick', uid: el.dataset.uid }); ui.toast('Spieler entfernt', 'ok'); });
ui.act('block', (el) => { const p = store.profile; if (!p.blocked.includes(el.dataset.uid)) p.blocked.push(el.dataset.uid); store.save(); ui.toast(`${el.dataset.name} blockiert (Chat ausgeblendet)`, 'ok'); });

ui.register('replayPause', {
  bare: true,
  render() { const n = app.game.net; return `<div class="center col"><div class="c"><h2>Wiederholung</h2><div class="muted">Klick im Spiel: nächsten Spieler beobachten</div></div><div class="card col"><div class="row wrap">${[0.5, 1, 2, 4].map((s) => `<button class="btn ${n && n.speed === s ? 'p' : ''}" data-act="rspeed" data-v="${s}">×${s}</button>`).join('')}</div><div class="row"><button class="btn" data-act="rrestart">↺ Neu starten</button></div></div><button class="btn p l" data-act="resume">▶ Weiter ansehen</button><button class="btn d" data-act="replayEnd">Wiederholung beenden</button></div>`; },
});
ui.act('rspeed', (el) => { const n = app.game.net; if (n) { n.speed = +el.dataset.v; n.paused = false; } ui.render(); });
ui.act('rrestart', () => { const n = app.game.net; if (n) n.restart(); app.game.resume(); });
ui.act('replayEnd', () => { app.game.detach(); ui.show(true, 'clear'); ui.go('results'); });
void EVENTS; void CATALOG; void TITLE_BY_ID; void frameStyle; void audio;
