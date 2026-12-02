// Mehrspieler: bis zu 20 Spieler (Peer-to-Peer via WebRTC/PeerJS), private Lobbys, Meisterschaften, Teamrennen, Bestenlisten
import * as THREE from 'three';
import Peer from 'peerjs';
import { G } from './state.js';
import { h } from './ui.js';
import { W, REGIONS } from './world.js';
import { Entity } from './entity.js';
import { RaceSession } from './mod_race.js';
import { newOwned, BIKES } from './bikeData.js';
import { roster, aiOwned, kitFor, POINTS, CAREER_CLASSES, TEAMS } from './careerdata.js';
import { clamp, fmtTime, RNG, lerp } from './util.js';
import { writeSave, activeBike } from './save.js';
import { TRACK_CATS, WEATHER_OPTIONS, TIME_OPTIONS, resolveWeather } from './tracks.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const rcode = () => Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
const TEAMC = [['#e74c3c', '#fff'], ['#3498db', '#fff'], ['#2ecc71', '#111'], ['#f1c40f', '#111']]; const TEAMN = ['Rot', 'Blau', 'Grün', 'Gelb'];
const SEND_HZ = 15;

// ------------------------------------------------------------------ Transport
class LocalTransport { // BroadcastChannel (gleicher Browser, auch für Tests)
  constructor(code, host) { this.code = code; this.host = host; this.id = host ? 'host' : 'c' + Math.random().toString(36).slice(2, 7); this.bc = new BroadcastChannel('umxs-' + code); this.bc.onmessage = (e) => { const m = e.data; if (m.to && m.to !== this.id && m.to !== '*') return; if (m.from === this.id) return; if (m.hello) { if (this.host) { this.onconnect?.(m.from); } return; } this.onmessage?.(m.from, m.data); }; setTimeout(() => this.onopen?.(this.id), 20); }
  connect() { this.bc.postMessage({ from: this.id, hello: 1, to: 'host' }); }
  send(to, data) { this.bc.postMessage({ from: this.id, to, data }); } broadcast(data, except) { this.bc.postMessage({ from: this.id, to: '*', data, except }); }
  close() { this.bc.close(); }
}
class PeerTransport {
  constructor(code, host, onFail) {
    this.code = code; this.host = host; this.conns = new Map(); const pid = host ? 'umxs-' + code : undefined; this.peer = new Peer(pid, { debug: 0 }); const to = setTimeout(() => onFail?.('Zeitüberschreitung beim Verbindungsserver'), 12000);
    this.peer.on('open', (id) => { clearTimeout(to); this.id = host ? 'host' : id; this.onopen?.(this.id); if (!host) { const c = this.peer.connect('umxs-' + code, { reliable: false, serialization: 'json' }); this.setup(c, 'host'); } });
    this.peer.on('connection', (c) => { this.setup(c, c.peer); }); this.peer.on('error', (e) => { clearTimeout(to); onFail?.(e.type === 'unavailable-id' ? 'Raumcode bereits vergeben' : e.type === 'peer-unavailable' ? 'Raum nicht gefunden' : String(e.message || e.type)); });
  }
  setup(c, pid) { c.on('open', () => { this.conns.set(pid, c); this.onconnect?.(pid); }); c.on('data', (d) => this.onmessage?.(pid, d)); c.on('close', () => { this.conns.delete(pid); this.onclose?.(pid); }); c.on('error', () => { }); }
  connect() { }
  send(to, data) { const c = this.conns.get(to === 'host' ? 'host' : to); if (c && c.open) c.send(data); } broadcast(data, except) { for (const [p, c] of this.conns) if (p !== except && c.open) c.send(data); }
  close() { this.peer.destroy(); }
}

export function install() {
  let net = null; // aktive Verbindung/Lobby
  G.modules.net = { open, leave, join: (c) => joinLobby(c), state: () => net };
  const q = G.query; if (q?.get('join')) setTimeout(() => joinLobby(q.get('join').toUpperCase()), 1500);
  // ------------------------------------------------------------ Menü
  function open() {
    G.hideMenu?.(); G.input.enabled = false; const s = G.save; s.friends ||= []; s.online ||= { races: 0, wins: 0, podiums: 0, points: 0, best: {} };
    const name = h('input', { value: G.user || s.settings.mp?.name || s.name, maxlength: 18, style: { width: '180px' }, disabled: true, title: 'Dein Kontoname' }); const code = h('input', { placeholder: 'CODE', maxlength: 5, style: { width: '100px', textTransform: 'uppercase' } }); const jpw = h('input', { placeholder: 'Passwort (falls nötig)', type: 'password', style: { width: '170px' } }); const cpw = h('input', { placeholder: 'Lobby-Passwort (optional)', type: 'password', style: { width: '190px' } });
    const local = h('input', { type: 'checkbox', checked: G.query?.get('localnet') ? true : null }); const info = h('div', { class: 'dim', style: { fontSize: '12px' } }, 'Verbindung über WebRTC (PeerJS, direkt zwischen den Spielern – kein eigener Server). Bis 20 Spieler. Für Tests im selben Browser (mehrere Tabs): „Lokal“ aktivieren.');
    const btn = (l, fn, c = '') => h('button', { class: 'btn ' + c, onclick: () => { G.audio.ui('click'); fn(); } }, l);
    const mode = (ic, t, d, fn) => h('button', { class: 'tile', style: { width: '100%', minHeight: '78px' }, onclick: () => { G.audio.ui('click'); fn(); } }, h('span', { class: 'ti' }, ic), h('span', { class: 'tt' }, t), h('span', { class: 'td' }, d));
    const pre = (p) => { net0 = p; };
    const friendRow = (f, i) => h('div', { class: 'row', style: { margin: '3px 0' } }, h('span', null, '👤 ' + f.name), h('div', { class: 'sp' }), f.code ? btn('Beitreten ' + f.code, () => joinLobby(f.code, G.user, local.checked, jpw.value), 'small') : h('span', { class: 'dim', style: { fontSize: '12px' } }, 'kein Code'), btn('✕', () => { s.friends.splice(i, 1); writeSave(); open(); }, 'small ghost'));
    const fname = h('input', { placeholder: 'Freund hinzufügen (Name)', maxlength: 18, style: { width: '170px' } }), fcode = h('input', { placeholder: 'Lobby-Code', maxlength: 5, style: { width: '90px', textTransform: 'uppercase' } });
    const el = G.ui.panel('Online-Modi · ' + (G.user || ''), h('div', null,
      h('div', { class: 'grid g3' },
        mode('⚡', 'Öffentliches Schnellspiel', 'Sofort in ein offenes Rennen', () => { net0 = { mode: 'race' }; quickPlay(G.user, local.checked); }),
        mode('🏆', 'Öffentliches Turnier', '3 Läufe, Punkte & Rangliste', () => { net0 = { mode: 'champ' }; quickPlay(G.user, local.checked); }),
        mode('🔒', 'Privates Rennen', 'Eigene Lobby mit Code & Passwort', () => { net0 = { mode: 'race', pw: cpw.value }; createLobby(G.user, local.checked); }),
        mode('👥', 'Teamrennen', '2–4 Teams, Teampunkte', () => { net0 = { mode: 'team', teams: 2, pw: cpw.value }; createLobby(G.user, local.checked); }),
        mode('🏁', 'Online-Meisterschaft', 'Privat, 3 Läufe mit Freunden', () => { net0 = { mode: 'champ', pw: cpw.value }; createLobby(G.user, local.checked); }),
        mode('📊', 'Profil & Rangliste', 'Siege, Punkte, Bestzeiten', () => rankingUI())),
      h('div', { class: 'grid g2', style: { marginTop: '12px' } },
        h('div', { class: 'card' }, h('h4', null, 'Lobby-Optionen'), h('div', { class: 'row' }, 'Name', name), h('div', { class: 'row', style: { marginTop: '8px' } }, cpw), h('div', { class: 'row', style: { marginTop: '8px' } }, local, h('span', null, 'Lokal (Broadcast, für Tests)'))),
        h('div', { class: 'card' }, h('h4', null, 'Beitreten mit Code'), h('div', { class: 'row' }, code, jpw, btn('Beitreten', () => { joinLobby(code.value.toUpperCase(), G.user, local.checked, jpw.value); })), info)),
      h('div', { class: 'card', style: { marginTop: '12px' } }, h('h4', null, `Freunde (${s.friends.length})`), s.friends.length ? s.friends.map(friendRow) : h('div', { class: 'dim', style: { fontSize: '13px' } }, 'Noch keine Freunde. Trage Namen und (optional) den Lobby-Code ein, dann kannst du ihnen mit einem Klick beitreten.'), h('div', { class: 'row', style: { marginTop: '8px' } }, fname, fcode, btn('Hinzufügen', () => { if (!fname.value.trim()) return; s.friends.push({ name: fname.value.trim(), code: fcode.value.toUpperCase() || null }); writeSave(); open(); }, 'small'))),
      h('div', { class: 'card', style: { marginTop: '12px' } }, h('h4', null, 'Bestenlisten (Session)'), lbTable())), { cls: 'wide', onBack: () => { G.ui.close(); G.showMainMenu(); }, backLabel: '← Hauptmenü' });
    G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto';
  }
  let net0 = null; // Voreinstellung für die nächste Lobby
  function accountsRanking() { const rows = []; try { const db = JSON.parse(localStorage.getItem('ultramx_accounts_v1') || '{"users":{}}'); for (const u of Object.values(db.users)) { const k = 'ultramx_save_u_' + u.name.trim().toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '_'); const sv = JSON.parse(localStorage.getItem(k) || 'null'); const o = sv?.online; rows.push({ name: u.name, level: sv?.level || 1, races: o?.races || 0, wins: o?.wins || 0, podiums: o?.podiums || 0, points: o?.points || 0 }); } } catch { } return rows.sort((a, b) => b.points - a.points || b.wins - a.wins); }
  function rankingUI() {
    const s = G.save; const o = s.online; const rows = accountsRanking(); const t = h('table', null, h('tr', null, h('th', null, '#'), h('th', null, 'Fahrer'), h('th', null, 'Level'), h('th', null, 'Rennen'), h('th', null, 'Siege'), h('th', null, 'Podien'), h('th', null, 'Punkte')));
    rows.forEach((r, i) => t.append(h('tr', { class: r.name === G.user ? 'me' : '' }, h('td', null, i + 1), h('td', null, r.name), h('td', null, r.level), h('td', null, r.races), h('td', null, r.wins), h('td', null, r.podiums), h('td', null, r.points))));
    const best = Object.entries(o.best || {}).slice(0, 10).map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('span', null, fmtTime(v))));
    const el = G.ui.panel('Online-Profil · ' + G.user, h('div', { class: 'grid g2' }, h('div', null, h('h4', null, 'Rangliste (Konten auf diesem Gerät)'), t, h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '6px' } }, 'Ohne zentralen Server werden Ranglisten lokal geführt; in Lobbys zählt die Lobby-Wertung.')), h('div', null, h('div', { class: 'card' }, h('h4', null, 'Dein Online-Profil'), h('div', { class: 'kv' }, h('span', null, 'Online-Rennen'), h('span', null, o.races)), h('div', { class: 'kv' }, h('span', null, 'Siege'), h('span', null, o.wins)), h('div', { class: 'kv' }, h('span', null, 'Podien'), h('span', null, o.podiums)), h('div', { class: 'kv' }, h('span', null, 'Online-Punkte'), h('span', { class: 'acc' }, o.points))), h('div', { class: 'card', style: { marginTop: '10px' } }, h('h4', null, 'Online-Bestzeiten'), best.length ? best : h('div', { class: 'dim' }, 'Noch keine.')))), { cls: 'wide', onBack: open, backLabel: '← Online' });
    G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto';
  }
  const lbHistory = []; function lbTable() { if (!lbHistory.length) return h('div', { class: 'dim' }, 'Noch keine Online-Rennen in dieser Sitzung.'); const t = h('table', null, h('tr', null, h('th', null, 'Strecke'), h('th', null, 'Sieger'), h('th', null, 'Zeit'), h('th', null, 'Dein Platz'))); for (const r of lbHistory.slice(-8).reverse()) t.append(h('tr', null, h('td', null, r.track), h('td', null, r.winner), h('td', null, fmtTime(r.time)), h('td', null, r.me + '.'))); return t; }
  function quickPlay(name, local) {
    const tryN = (n) => { if (n > 4) { createLobby(name, local, true, 1); return; } const code = 'PUB' + n; const t = mkTransport(code, false, () => { try { t.close(); } catch { } tryN(n + 1); }); const to = setTimeout(() => { try { t.close(); } catch { } tryN(n + 1); }, 4500); t.onconnect = () => { clearTimeout(to); }; startClient(code, name, t, to); }; tryN(1);
  }
  function mkTransport(code, host, onFail) { const useLocal = G.query?.get('localnet') || document.querySelector('#loc')?.checked; return (net?.forceLocal || G.query?.get('localnet')) ? new LocalTransport(code, host) : new PeerTransport(code, host, onFail); }
  // ------------------------------------------------------------ Gastgeber
  function createLobby(name, local, pub, pubN) {
    if (G.query?.get('localnet')) local = true;
    const code = pub ? 'PUB' + (pubN || 1) : rcode(); net = { host: true, code, name: name || G.save.name, players: new Map(), me: 'host', settings: { ...defaults(), ...(net0 || {}), teams: net0?.mode === 'team' ? net0.teams || 2 : 0 }, forceLocal: local, snap: new Map(), points: {}, round: 0, state: 'lobby', ai: [] };
    G.save.settings.mp = { name: net.name }; const t = net.t = local ? new LocalTransport(code, true) : new PeerTransport(code, true, (m) => { G.toast('Lobby-Fehler: ' + m, 'bad', 5000); net = null; open(); });
    net.players.set('host', playerInfo('host', net.name)); t.onconnect = (pid) => { /* hello folgt */ }; t.onmessage = hostMsg; t.onclose = (pid) => { net.players.delete(pid); broadcastLobby(); }; t.onopen = () => { lobbyUI(); };
  }
  const defaults = () => ({ track: 0, laps: 3, mode: 'race', teams: 0, weather: 'clear', time: 12, max: 20, aiFill: true, cls: 1, custom: null, rounds: 3, pw: '' });
  function bikeInfo() { const o = activeBike(G.save); return { model: o.model, look: o.look, tire: o.tire, upg: o.upg, gear: o.gear, tune: o.tune, name: o.name }; }
  function playerInfo(id, name) { return { id, name, bike: bikeInfo(), kit: G.save.kit, team: 0, ready: false, ping: 0 }; }
  function hostMsg(pid, m) {
    switch (m.t) {
      case 'hello': { if (net.players.size >= net.settings.max) { net.t.send(pid, { t: 'full' }); return; } if (net.settings.pw && m.pw !== net.settings.pw) { net.t.send(pid, { t: 'badpw' }); return; } const p = { id: pid, name: (m.name || 'Gast').slice(0, 18), bike: m.bike, kit: m.kit, team: net.players.size % 4, ready: false, ping: 0 }; net.players.set(pid, p); net.t.send(pid, { t: 'welcome', id: pid }); broadcastLobby(); break; }
      case 'ready': { const p = net.players.get(pid); if (p) p.ready = !!m.v; broadcastLobby(); break; }
      case 'team': { const p = net.players.get(pid); if (p) p.team = clamp(m.v | 0, 0, 3); broadcastLobby(); break; }
      case 'S': { net.snap.set(pid, m.s); net.t.broadcast({ t: 'S', list: [m.s] }, pid); break; }
      case 'fin': { net.fin = net.fin || new Map(); net.fin.set(pid, m); break; }
      case 'ping': net.t.send(pid, { t: 'pong', ts: m.ts }); break;
    }
  }
  function broadcastLobby() { if (!net?.host) return; const msg = { t: 'lobby', settings: net.settings, players: [...net.players.values()], points: net.points, round: net.round, state: net.state, code: net.code }; net.t.broadcast(msg); applyLobby(msg); }
  // ------------------------------------------------------------ Client
  function joinLobby(code, name, local, pw) {
    if (local == null) local = !!G.query?.get('localnet'); if (!code) { G.toast('Code eingeben', 'bad'); return; } net = { host: false, code, pw: pw || '', name: name || G.save.name, players: new Map(), forceLocal: local, snap: new Map(), points: {}, round: 0, state: 'lobby', settings: defaults() };
    const t = net.t = local ? new LocalTransport(code, false) : new PeerTransport(code, false, (m) => { G.toast('Beitritt fehlgeschlagen: ' + m, 'bad', 5000); net = null; open(); }); startClient(code, name, t);
  }
  function startClient(code, name, t, to) {
    if (!net) net = { host: false, code, name, players: new Map(), snap: new Map(), points: {}, round: 0, state: 'lobby', settings: defaults() }; net.t = t; net.name = name || G.save.name; net.host = false;
    t.onopen = () => { t.connect?.(); }; t.onconnect = (pid) => { if (pid === 'host' || pid === 'h') { t.send('host', { t: 'hello', name: net.name, pw: net.pw, bike: bikeInfo(), kit: G.save.kit }); } };
    if (t instanceof LocalTransport) { t.onopen = () => { t.connect(); setTimeout(() => t.send('host', { t: 'hello', name: net.name, pw: net.pw, bike: bikeInfo(), kit: G.save.kit }), 60); }; }
    t.onmessage = clientMsg; t.onclose = () => { G.toast('Verbindung zum Gastgeber verloren', 'bad'); leave(); };
  }
  function clientMsg(pid, m) {
    switch (m.t) {
      case 'welcome': net.me = m.id; if (net.joinTimer) clearTimeout(net.joinTimer); break; case 'full': G.toast('Lobby ist voll', 'bad'); leave(); break; case 'badpw': G.toast('Falsches Lobby-Passwort', 'bad', 4500); leave(); break;
      case 'lobby': applyLobby(m); break; case 'start': startNetRace(m); break; case 'S': for (const s of m.list) net.snap.set(s.id, s); break; case 'res': showRes(m); break; case 'pong': net.ping = Math.round(performance.now() - m.ts); break; case 'toLobby': if (G.session) { G.stopSession(); } lobbyUI(); break;
    }
  }
  function applyLobby(m) { if (!net) return; net.settings = m.settings; net.points = m.points || {}; net.round = m.round || 0; net.players = new Map(m.players.map((p) => [p.id, p])); net.state = m.state; if (net.state === 'lobby' && G.mode !== 'race') lobbyUI(); }
  function leave() { if (!net) return; try { net.t.close(); } catch { } if (G.session?.name === 'race') G.stopSession(); net = null; G.ui.E.net.style.display = 'none'; G.customLoop = null; G.showMainMenu(); }
  // ------------------------------------------------------------ Lobby-Oberfläche
  function lobbyUI() {
    if (!net) return; const s = net.settings; const isHost = net.host; const me = net.players.get(net.me) || net.players.get('host');
    const sel = (arr, cur, cb, dis) => { const e = h('select', { disabled: dis || null, onchange: () => cb(e.value) }, ...arr.map(([v, l]) => h('option', { value: v, selected: String(v) === String(cur) }, l))); return e; };
    const row = (l, el) => h('div', { class: 'row', style: { margin: '5px 0' } }, h('div', { style: { width: '130px' } }, l), el); const set = (k, v) => { s[k] = v; broadcastLobby(); };
    const customs = G.save.tracks.map((t, i) => ['c' + i, '★ ' + t.name]);
    const cat = net.trackCat || 'all'; const tracks = [...W.circuits.map((c, i) => [i, `${c.name} (${REGIONS[c.reg]?.name})`, c]).filter(([i, , c]) => cat === 'all' || c.cats.includes(cat) || i === s.track).map(([i, l]) => [i, l]), ...customs];
    const players = h('table', null, h('tr', null, h('th', null, '#'), h('th', null, 'Spieler'), h('th', null, 'Bike'), h('th', null, 'Team'), h('th', null, 'Status'), h('th', null, 'Punkte')));
    [...net.players.values()].forEach((p, i) => players.append(h('tr', { class: p.id === net.me ? 'me' : '' }, h('td', null, i + 1), h('td', null, (p.id === 'host' ? '👑 ' : '') + p.name), h('td', null, BIKES[p.bike.model]?.model.replace(/^.*? /, '') || '?'), h('td', null, s.teams ? h('select', { onchange: (e) => (isHost && p.id === 'host' ? (p.team = +e.target.value, broadcastLobby()) : net.t.send('host', { t: 'team', v: +e.target.value })) }, ...TEAMN.slice(0, s.teams).map((n, k) => h('option', { value: k, selected: p.team === k }, n))) : '–'), h('td', null, p.ready || p.id === 'host' ? '✅ bereit' : '⏳'), h('td', null, net.points[p.id] || 0))));
    const link = `${location.origin}${location.pathname}?join=${net.code}${net.forceLocal ? '&localnet=1' : ''}`;
    const el = G.ui.panel(`Lobby ${net.code}`, h('div', { class: 'grid g2' },
      h('div', null, h('div', { class: 'card' }, h('h4', null, `Spieler (${net.players.size}/${s.max})`), players, h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '6px' } }, isHost ? `Einladungs-Code: ${net.code} · Link: ${link}` : 'Warte auf den Gastgeber …'), isHost ? h('div', { class: 'row', style: { marginTop: '6px' } }, h('button', { class: 'btn small ghost', onclick: () => { navigator.clipboard?.writeText(link); G.toast('Link kopiert'); } }, '🔗 Link kopieren')) : null),
        h('div', { class: 'card', style: { marginTop: '10px' } }, h('h4', null, 'Rangliste (Lobby)'), rankTable())),
      h('div', { class: 'card' }, h('h4', null, 'Einstellungen' + (isHost ? '' : ' (nur Gastgeber)')),
        row('Modus', sel([['race', 'Einzelrennen'], ['champ', 'Meisterschaft (3 Läufe)'], ['team', 'Teamrennen']], s.mode, (v) => { s.mode = v; s.teams = v === 'team' ? 2 : 0; broadcastLobby(); }, !isHost)), s.mode === 'team' ? row('Teams', sel([[2, '2 Teams'], [3, '3 Teams'], [4, '4 Teams']], s.teams, (v) => set('teams', +v), !isHost)) : null,
        row('Kategorie', sel(TRACK_CATS, cat, (v) => { net.trackCat = v; lobbyUI(); }, false)), row('Strecke', sel(tracks, s.track, (v) => set('track', isNaN(+v) ? v : +v), !isHost)), row('Runden', sel([1, 2, 3, 4, 5].map((n) => [n, n]), s.laps, (v) => set('laps', +v), !isHost)), row('Wetter', sel(WEATHER_OPTIONS, s.weather, (v) => set('weather', v), !isHost)), row('Tageszeit', sel(TIME_OPTIONS, s.time, (v) => set('time', +v), !isHost)),
        row('Max. Spieler', sel([[4, 4], [8, 8], [12, 12], [16, 16], [20, 20]], s.max, (v) => set('max', +v), !isHost)), row('KI füllt auf', h('input', { type: 'checkbox', checked: s.aiFill || null, disabled: !isHost || null, onchange: (e) => set('aiFill', e.target.checked) })),
        h('div', { class: 'row', style: { marginTop: '12px' } }, isHost ? h('button', { class: 'btn big', onclick: () => hostStart() }, '▶ Rennen starten') : h('button', { class: 'btn big', onclick: () => { me.ready = !me.ready; net.t.send('host', { t: 'ready', v: me.ready }); lobbyUI(); } }, me?.ready ? 'Nicht bereit' : '✔ Bereit'), h('button', { class: 'btn ghost', onclick: leave }, 'Verlassen')))), { cls: 'wide', back: false });
    G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto'; G.input.enabled = false;
  }
  function rankTable() { const arr = [...net.players.values()].map((p) => ({ n: p.name, pts: net.points[p.id] || 0, team: p.team })); arr.sort((a, b) => b.pts - a.pts); const t = h('table', null, h('tr', null, h('th', null, '#'), h('th', null, 'Spieler'), h('th', null, 'Punkte'))); arr.forEach((r, i) => t.append(h('tr', null, h('td', null, i + 1), h('td', null, r.n), h('td', null, r.pts)))); if (net.settings.teams) { const tt = {}; for (const p of net.players.values()) tt[p.team] = (tt[p.team] || 0) + (net.points[p.id] || 0); t.append(h('tr', null, h('td', { colspan: 3 }, 'Teams: ' + Object.entries(tt).map(([k, v]) => `${TEAMN[k]} ${v}`).join(' · ')))); } return t; }
  // ------------------------------------------------------------ Start
  function hostStart() {
    const s = net.settings; const humans = [...net.players.keys()]; const total = s.aiFill ? clamp(Math.max(s.max, humans.length), humans.length, 20) : humans.length; const seed = (Math.random() * 1e9) | 0; const slotIds = []; const order = [...humans]; new RNG(seed).shuffle(order); order.forEach((id, i) => slotIds[i] = id); for (let i = order.length; i < total; i++) slotIds[i] = 'ai' + i;
    let trackIdx = s.track; if (s.mode === 'champ') trackIdx = typeof s.track === 'number' ? (s.track + net.round) % W.circuits.length : s.track;
    const msg = { t: 'start', seed, slots: slotIds, settings: { ...s, track: trackIdx }, custom: typeof trackIdx === 'string' ? G.save.tracks[+trackIdx.slice(1)] : null, startAt: Date.now() + 1500, players: [...net.players.values()] };
    net.state = 'race'; net.t.broadcast(msg); startNetRace(msg); G.save.settings.mp = { name: net.name };
  }
  let lastRes = null;
  function startNetRace(m) {
    if (!net) return; G.ui.close(); net.state = 'race'; const s = m.settings; let P; if (m.custom) { P = G.modules.editor.buildTrack(m.custom).P; } else P = W.circuits[s.track]; if (!P) { G.toast('Strecke nicht gefunden', 'bad'); return; }
    if (m.custom) { /* eigene Strecke im Gelände sichtbar machen */ const tr = G.modules.editor; const { P: P2, feats } = tr.buildTrack(m.custom); W.dyn.clear(); W.dynFeats.clear(); W.dyn.add(P2); for (const f of feats) W.dynFeats.add(f); G.terrain.syncDynamic(W.dyn.paths, W.dynFeats.list); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < P2.n; i++) { a = Math.min(a, P2.x[i]); b = Math.min(b, P2.z[i]); c = Math.max(c, P2.x[i]); d = Math.max(d, P2.z[i]); } G.terrain.invalidate(a - 40, b - 40, c + 40, d + 40); P = P2; }
    const slots = m.slots; const my = slots.indexOf(net.me); const humans = new Set(m.players.map((p) => p.id)); const aiSlots = slots.map((id, i) => (String(id).startsWith('ai') ? i : -1)).filter((i) => i >= 0);
    const skip = new Set(slots.map((id, i) => (id !== net.me && (humans.has(id) || !net.host) ? i : -1)).filter((i) => i >= 0));
    const rr = roster(); const riders = net.host ? new RNG(m.seed).shuffle([...rr.filter((r) => r.cls === s.cls || Math.abs(r.cls - s.cls) === 1)]).slice(0, aiSlots.length) : [];
    const o = { circuit: P, laps: s.laps, cls: s.cls, field: slots.length, slot: my, riders, seed: m.seed, weather: resolveWeather(s.weather, P, m.seed).weather, dynWeather: resolveWeather(s.weather, P, m.seed).dynamic, time: s.time, night: P.night, skipSlots: skip, difficulty: 1, prizeMul: 0.5, net: { m, slots, humans, aiSlots }, onExit: () => { net.state = 'lobby'; lobbyUI(); } };
    const sess = new NetRace(o); G.startSession(sess); G.ui.E.net.style.display = '';
  }
  class NetRace extends RaceSession {
    start() {
      super.start(); const n = this.o.net; this.remotes = new Map(); this.sendT = 0; this.last = 0; const pls = new Map(n.m.players.map((p) => [p.id, p])); const me = net;
      n.slots.forEach((id, i) => { if (id === me.me) return; if (!me.host && String(id).startsWith('ai')) { this.getAI(id); return; } if (pls.has(id)) { const pi = pls.get(id); const own = newOwned(pi.bike.model); Object.assign(own, { tire: pi.bike.tire, upg: pi.bike.upg || own.upg, gear: pi.bike.gear || 0 }); own.look = { ...pi.bike.look }; const team = me.settings.teams ? TEAMC[pi.team] : null; if (team) { own.look.c1 = team[0]; } const g = this.T.grid(i); const e = new Entity(G, own, { kind: 'remote', name: pi.name, kit: pi.kit, x: g.x, z: g.z, yaw: g.ang, low: true, id: 5000 + i }); e.noAudio = true; e.net = { id, tgt: null, prev: null, t: 0 }; e.isRemote = true; e.lap = -1; e.lastS = this.T.len - 4; e.laps = []; e.finishT = null; e.hint = -1; e.crashN = 0; e.penalty = 0; e.best = null; G.ents.push(e); this.ents.push(e); this.remotes.set(id, e); } });
      // Gastgeber: KI als Netzwerkteilnehmer registrieren
      this.aiNet = []; if (me.host) { let k = 0; for (const e of this.ents) if (e.ai) { e.net = { id: 'ai' + (n.aiSlots[k++] ?? k) }; this.aiNet.push(e); } }
      this.me = this.player; this.player.net = { id: net.me }; if (net.settings.teams) { const t = TEAMC[(net.players.get(net.me)?.team) | 0]; this.player.own.look.c1 = t[0]; }
    }
    preUpdate(dt) {
      super.preUpdate(dt); const now = performance.now(); // Snapshots senden
      this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / SEND_HZ; const mk = (e, id) => { const b = e.bike; return { id, p: [+b.p.x.toFixed(2), +b.p.y.toFixed(2), +b.p.z.toFixed(2)], q: [+b.q.x.toFixed(3), +b.q.y.toFixed(3), +b.q.z.toFixed(3), +b.q.w.toFixed(3)], d: +b.delta.toFixed(3), wf: +b.front.omega.toFixed(1), wr: +b.rear.omega.toFixed(1), fl: +(b.front.L).toFixed(3), rl: +(b.rear.L).toFixed(3), ln: +b.lean.toFixed(3), f: (b.crashed ? 1 : 0) + (b.grounded === 0 ? 2 : 0) + (b.c.brake > 0.2 ? 4 : 0), rpm: Math.round(b.rpm), lap: e.lap, rt: +this.raceT.toFixed(2), tt: now }; };
        if (net.host) { const list = [mk(this.player, 'host'), ...this.aiNet.map((e) => mk(e, e.net.id))]; net.t.broadcast({ t: 'S', list }); } else { net.t.send('host', { t: 'S', s: mk(this.player, net.me) }); }
        if (G.frame % 4 === 0 && !net.host) net.t.send('host', { t: 'ping', ts: performance.now() }); }
      // Gegner anwenden (Host-KI wird nicht lokal angewandt)
      for (const [id, e] of this.remotes) { const s = net.snap.get(id); if (s) applySnap(e, s, dt); }
      for (const [id, s] of net.snap) { if (!id.startsWith('ai') || net.host) continue; const e = this.remotes.get(id) || this.getAI(id); if (e) applySnap(e, s, dt); }
      G.ui.E.net.textContent = `🌐 ${net.players.size} Spieler${net.host ? ' (Gastgeber)' : ' · Ping ' + (net.ping || '–') + ' ms'}`;
    }
    getAI(id) { this.remotesAI ||= new Map(); if (this.remotesAI.has(id)) return this.remotesAI.get(id); const n = this.o.net; const idx = n.slots.indexOf(id); if (idx < 0) return null; const rr = roster(); const r = rr[idx % rr.length]; const own = aiOwned(r, this.cls, new RNG(idx * 13), null); const g = this.T.grid(idx); const e = new Entity(G, own, { kind: 'remote', name: r.name, kit: kitFor(r, null), x: g.x, z: g.z, yaw: g.ang, low: true, id: 6000 + idx }); e.noAudio = true; e.flag = r.nat; e.isRemote = true; e.net = { id }; e.lap = -1; e.lastS = this.T.len - 4; e.laps = []; e.finishT = null; e.hint = -1; e.crashN = 0; e.penalty = 0; e.best = null; G.ents.push(e); this.ents.push(e); this.remotesAI.set(id, e); return e; }
    finishRace() {
      if (this.over) return; super.finishRace(); const pos = this.reward.pos; { const o = (G.save.online ||= { races: 0, wins: 0, podiums: 0, points: 0, best: {} }); o.races++; if (pos === 1) o.wins++; if (pos <= 3) o.podiums++; o.points += POINTS[pos - 1] || 0; const bt = this.player.best; if (bt != null && (!o.best[this.P.name] || bt < o.best[this.P.name])) o.best[this.P.name] = +bt.toFixed(2); writeSave(); } const winner = this.results[0]?.name; lbHistory.push({ track: this.P.name, winner, time: this.results[0]?.finishT || 0, me: pos });
      // Punkte an den Gastgeber melden und Lobby-Wertung aktualisieren
      if (net) { const res = this.results.map((e, i) => ({ id: e.net?.id ?? 'x', name: e.name, pos: i + 1, t: e.finishT })); if (net.host) { for (const r of res) net.points[r.id] = (net.points[r.id] || 0) + (POINTS[r.pos - 1] || 0); net.round++; net.state = 'lobby'; net.t.broadcast({ t: 'res', res }); setTimeout(() => broadcastLobby(), 100); } }
    }
    showResults() { super.showResults(); }
    exit() { const cb = this.o.onExit; G.ui.close(); G.input.enabled = true; G.stopSession(); for (const e of [...G.ents]) if (e.isRemote) G.removeEntity(e); if (net && !net.host) { /* auf Gastgeber warten */ } if (cb) cb(); }
    pauseExtra() { return h('button', { class: 'btn red', style: { width: '100%' }, onclick: () => { G.resume(); this.over = true; G.stopSession(); leave(); } }, '🏳 Lobby verlassen'); }
  }
  function showRes(m) { }
  function applySnap(e, s, dt) {
    const b = e.bike; if (!e.net.first) { e.net.first = true; b.p.set(...s.p); b.q.set(...s.q); } const k = Math.min(1, dt * 12); const tx = s.p[0], ty = s.p[1], tz = s.p[2]; const pv = b.p.clone(); b.p.x += (tx - b.p.x) * k; b.p.y += (ty - b.p.y) * k; b.p.z += (tz - b.p.z) * k; const tq = new THREE.Quaternion(...s.q); b.q.slerp(tq, k); b.updateAxes();
    b.delta = s.d; b.front.omega = s.wf; b.rear.omega = s.wr; b.front.L = s.fl; b.rear.L = s.rl; b.lean = s.ln; b.crashed = !!(s.f & 1); b.grounded = s.f & 2 ? 0 : 2; b.c.brake = s.f & 4 ? 1 : 0; b.rpm = s.rpm; if (dt > 0) b.v.set((b.p.x - pv.x) / dt, (b.p.y - pv.y) / dt, (b.p.z - pv.z) / dt); b.speed = b.v.length(); b.vFwd = b.v.dot(b.bz); b.pitch = Math.atan2(b.bz.y, Math.hypot(b.bz.x, b.bz.z)); b.alive = true; b.c.steer = s.d * 10;
  }
}
