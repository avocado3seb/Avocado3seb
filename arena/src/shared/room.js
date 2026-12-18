// Raum/Lobby/Match-Verwaltung. Transport-unabhängig: send(cid, obj) wird vom Host (Server, Browser-Host, Loopback) geliefert.
import { Sim } from './sim.js';
import { MODES } from './modes.js';
import { MAP_DEFS, PLAY_MAPS } from './maps.js';
import { cleanName, Rng } from './util.js';
import { isReservedName, ADMIN_NAME } from './admin.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('');
const BAD = /\b(fick\w*|scheiß\w*|hurensohn\w*|nazi\w*|fuck\w*|shit\w*|bitch\w*|nigg\w*|fag\w*)\b/gi;
export const cleanChat = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 120).replace(BAD, '***').trim();

export function defaultSettings(o = {}) {
  const mode = MODES[o.modeId] || MODES.tdm;
  const s = { mapId: o.mapId || 'training_yard', modeId: mode.id, size: o.size || mode.size, bots: true, diff: 1, mutator: 'none', scoreLimit: 0, timeLimit: 0, isPublic: true, autoStart: true, randomTeams: false, ranked: !!mode.ranked, rankDiff: undefined, aimVariant: 'flick', name: '', ...o };
  return forceMap(s);
}
export function forceMap(s) {
  const m = MODES[s.modeId];
  if (m.type === 'range' || m.type === 'aim') s.mapId = 'range'; else if (m.type === 'parkour') s.mapId = 'parkour1';
  else if (!PLAY_MAPS.find((x) => x.id === s.mapId)) s.mapId = PLAY_MAPS[0].id;
  if (!m.sizes.includes(s.size)) s.size = m.size;
  return s;
}

export class Room {
  /** o: {code, send, settings, solo, onEmpty} */
  constructor(o) {
    this.adminCheck = o.adminCheck || null; this.bans = o.bans || new Set(); this.onBan = o.onBan || null;
    this.code = o.code || newCode(); this.send = o.send; this.solo = !!o.solo; this.settings = defaultSettings(o.settings || {});
    this.clients = new Map(); this.phase = 'lobby'; this.sim = null; this.clock = 0; this.tickN = 0; this.lobbyT = 0; this.endT = 0; this.voteT = 0; this.votes = new Map(); this.voteOpts = [];
    this.rosterDirty = false; this.hostCid = null; this.reports = new Map(); this.idleT = 0; this.created = Date.now();
  }
  get humans() { return [...this.clients.values()].filter((c) => !c.gone); }
  get capacity() { const m = MODES[this.settings.modeId]; return m.teams ? this.settings.size * 2 : this.settings.size; }
  info() { return { code: this.code, mode: this.settings.modeId, map: this.settings.mapId, size: this.settings.size, humans: this.humans.length, cap: this.capacity, phase: this.phase, ranked: this.settings.ranked, name: this.settings.name }; }
  bcast(msg, except) { for (const c of this.clients.values()) if (!c.gone && c.cid !== except) this.send(c.cid, msg); }

  // ------------------------------------------------------------ Verbindungen
  join(cid, hello = {}) {
    if (this.humans.length >= Math.max(this.capacity, this.solo ? 1 : 1) && this.phase !== 'lobby' && !MODES[this.settings.modeId].training) {
      // Platz für Menschen: Bots werden ersetzt, bis capacity erreicht ist
      if (this.humans.length >= this.capacity) { this.send(cid, { k: 'full' }); return null; }
    }
    if (this.humans.length >= 20) { this.send(cid, { k: 'full' }); return null; }
    const uid0 = String(hello.uid || cid).slice(0, 40);
    if (this.bans.has(uid0)) { this.send(cid, { k: 'error', why: 'Du wurdest von diesem Server gesperrt' }); return null; }
    const admin = !!(this.adminCheck && hello.adminKey && this.adminCheck(hello.adminKey));
    let nm = cleanName(hello.name); if (isReservedName(nm)) nm = admin ? ADMIN_NAME : 'Spieler';
    const c = { cid, uid: uid0, admin, name: nm, loadout: hello.loadout || {}, cos: hello.cos || {}, pid: 0, host: false, ready: false, rate: { st: 0, fire: 0, chat: 0, other: 0, t: 0 }, ping: 0, muted: false, gone: 0 };
    this.clients.set(cid, c);
    if (!this.hostCid) { this.hostCid = cid; c.host = true; }
    const inMatch = this.phase === 'play' || this.phase === 'ended'; // vor dem Welcome festhalten: der Client kann darauf synchron „start“ senden
    this.send(cid, { k: 'welcome', code: this.code, you: cid, host: c.host, admin: c.admin, settings: this.settings, phase: this.phase, lobby: this.lobbyInfo() });
    if (inMatch) this.joinMatch(c);
    this.bcastLobby();
    return c;
  }
  lobbyInfo() { return this.humans.map((c) => ({ cid: c.cid, name: c.name, host: c.host, admin: c.admin, ready: c.ready, ping: c.ping })); }
  bcastLobby() { this.bcast({ k: 'lobby', players: this.lobbyInfo(), settings: this.settings, phase: this.phase, code: this.code, t: this.phase === 'lobby' ? Math.max(0, Math.round(8 - this.lobbyT)) : 0 }); }
  joinMatch(c) {
    const sim = this.sim; if (!sim) return;
    const p = sim.addPlayer({ name: c.name, uid: c.uid, loadout: c.loadout, cos: c.cos }); c.pid = p.id;
    sim.fillBots();
    this.send(c.cid, this.startMsg(c)); this.rosterDirty = true;
  }
  leave(cid, hard = true) {
    const c = this.clients.get(cid); if (!c) return;
    if (!hard && !this.solo) { c.gone = this.clock || 1; c.goneAt = this.clock; return; } // Wiederverbindung möglich
    this.drop(c);
  }
  drop(c) {
    this.clients.delete(c.cid);
    if (this.sim && c.pid) { this.sim.removePlayer(c.pid); if (!this.solo) this.sim.fillBots(); this.rosterDirty = true; }
    if (c.host) { const n = this.humans[0]; this.hostCid = n ? n.cid : null; if (n) n.host = true; }
    this.bcastLobby();
  }
  rebind(oldCid, newCid) {
    const c = this.clients.get(oldCid); if (!c) return null;
    this.clients.delete(oldCid); c.cid = newCid; c.gone = 0; this.clients.set(newCid, c); if (this.hostCid === oldCid) this.hostCid = newCid;
    this.send(newCid, { k: 'welcome', code: this.code, you: newCid, host: c.host, admin: c.admin, settings: this.settings, phase: this.phase, lobby: this.lobbyInfo(), rejoin: true });
    if (this.sim) this.send(newCid, this.startMsg(c));
    this.bcastLobby(); return c;
  }

  // ------------------------------------------------------------ Nachrichten
  message(cid, m) {
    const c = this.clients.get(cid); if (!c || !m || typeof m !== 'object') return;
    const r = c.rate; const now = this.clock; if (now - r.t > 1) { r.st = r.fire = r.chat = r.other = 0; r.t = now; }
    const sim = this.sim;
    switch (m.k) {
      case 'st': if (++r.st > 70) return; if (sim && c.pid) sim.applyState(c.pid, m); break;
      case 'fire': if (++r.fire > 40) return; if (sim && c.pid) sim.fire(c.pid, m); break;
      case 'rl': if (sim && c.pid) sim.reload(c.pid); break;
      case 'sw': if (sim && c.pid) sim.switchWeapon(c.pid, m.i | 0); break;
      case 'em': if (++r.other > 20) return; if (sim && c.pid) sim.emote(c.pid, m.e); break;
      case 'give': if (sim && c.pid) sim.give(c.pid, m.w); break;
      case 'ping': this.send(cid, { k: 'pong', t: m.t }); break;
      case 'pg': c.ping = Math.min(999, m.ms | 0); if (sim && c.pid && sim.players.get(c.pid)) sim.players.get(c.pid).ping = c.ping; break;
      case 'chat': {
        if (++r.chat > 3 || c.muted) return; const text = cleanChat(m.text); if (!text) return;
        const p = sim && c.pid ? sim.players.get(c.pid) : null; const msg = { k: 'chat', from: c.name, uid: c.uid, text, team: !!m.team && !!p, tm: p ? p.team : 0, adm: c.admin };
        for (const o of this.clients.values()) { if (o.gone) continue; if (msg.team) { const op = sim && o.pid ? sim.players.get(o.pid) : null; if (!op || op.team !== p.team) continue; } this.send(o.cid, msg); }
        break;
      }
      case 'settings': if ((c.host || c.admin) && this.phase === 'lobby') { this.applySettings(m.s || {}); this.bcastLobby(); } break;
      case 'ready': c.ready = !!m.v; this.bcastLobby(); break;
      case 'start': if ((c.host || c.admin) && this.phase === 'lobby') this.startMatch(); break;
      case 'kick': if (c.host || c.admin) { const t = [...this.clients.values()].find((x) => (x.cid === m.cid || (m.uid && x.uid === m.uid)) && !x.admin && (c.admin || !x.host)); if (t) { this.send(t.cid, { k: 'kicked', why: 'Vom Host entfernt' }); this.drop(t); } } break;
      case 'vote': if (this.phase === 'vote') this.votes.set(cid, m.i | 0); break;
      case 'rematch': if (this.solo && this.phase === 'ended') { if (m.s) this.applySettings(m.s); this.startMatch(); } break;
      case 'lobby': if (this.solo && (this.phase === 'ended' || this.phase === 'play')) { this.endSim(); } break;
      case 'report': { const t = [...this.clients.values()].find((x) => x.cid === m.cid || (m.uid && x.uid === m.uid)); if (t && t !== c) { const set = this.reports.get(t.uid) || new Set(); set.add(c.uid); this.reports.set(t.uid, set); if (set.size >= 3) t.muted = true; } break; }
      case 'admin': if (c.admin) this.adminCmd(c, m); break;
      default: break;
    }
  }
  /** Moderationsbefehle (nur für Admins): kick, ban, mute, unmute, say, end, lobby, restart, give, heal */
  adminCmd(c, m) {
    const find = () => [...this.clients.values()].find((x) => x !== c && !x.admin && (x.cid === m.cid || (m.uid && x.uid === m.uid)));
    const p = this.sim && c.pid ? this.sim.players.get(c.pid) : null;
    switch (m.cmd) {
      case 'kick': { const t = find(); if (t) { this.send(t.cid, { k: 'kicked', why: 'Vom Admin entfernt' }); this.drop(t); } break; }
      case 'ban': { const t = find(); if (t) { this.bans.add(t.uid); if (this.onBan) this.onBan(); this.send(t.cid, { k: 'kicked', why: 'Vom Admin gesperrt' }); this.drop(t); } break; }
      case 'mute': case 'unmute': { const t = find(); if (t) t.muted = m.cmd === 'mute'; break; }
      case 'say': { const text = cleanChat(m.text); if (text) this.bcast({ k: 'chat', from: 'ADMIN', uid: 'admin', text, team: false, tm: 0, adm: true, sys: true }); break; }
      case 'end': if (this.sim && this.phase === 'play') this.sim.finish(-1); break;
      case 'lobby': if (this.sim) this.endSim(); break;
      case 'restart': this.startMatch(); break;
      case 'give': if (this.sim && p && m.w) this.sim.give(c.pid, m.w, true); break;
      case 'heal': if (p && p.alive) { p.hp = p.maxHp || 100; } break;
      default: break;
    }
  }
  applySettings(s) {
    const cur = this.settings; const allowed = ['mapId', 'modeId', 'size', 'bots', 'diff', 'mutator', 'scoreLimit', 'timeLimit', 'isPublic', 'randomTeams', 'ranked', 'rankDiff', 'aimVariant', 'name', 'autoStart', 'tod'];
    for (const k of allowed) if (k in s) cur[k] = s[k];
    cur.modeId = MODES[cur.modeId] ? cur.modeId : 'tdm'; cur.size = Math.max(1, Math.min(10, cur.size | 0)); cur.diff = Math.max(0, Math.min(3, cur.diff | 0));
    cur.name = String(cur.name || '').slice(0, 24); cur.scoreLimit = Math.max(0, Math.min(999, +cur.scoreLimit || 0)); cur.timeLimit = Math.max(0, Math.min(3600, +cur.timeLimit || 0));
    forceMap(cur);
    if (MODES[cur.modeId].ranked) cur.ranked = true;
  }

  // ------------------------------------------------------------ Match
  startMatch() {
    const s = this.settings; if (this.sim) this.endSim(true);
    const mode = MODES[s.modeId];
    const opt = { size: s.size, bots: s.bots, diff: s.diff, mutator: s.mutator, aimVariant: s.aimVariant, seed: (Math.random() * 1e9) | 0 };
    if (s.scoreLimit) opt.scoreLimit = s.scoreLimit; if (s.timeLimit) opt.timeLimit = s.timeLimit; if (s.rankDiff !== undefined) opt.rankDiff = s.rankDiff;
    const sim = new Sim({ mapId: s.mapId, modeId: s.modeId, opt }); this.sim = sim; this.phase = 'play'; this.lobbyT = 0; this.votes.clear();
    let list = this.humans; if (s.randomTeams) list = new Rng(opt.seed).shuffle([...list]);
    for (const c of list) { const p = sim.addPlayer({ name: c.name, uid: c.uid, loadout: c.loadout, cos: c.cos }); c.pid = p.id; c.ready = false; }
    sim.fillBots();
    for (const c of this.humans) this.send(c.cid, this.startMsg(c));
    this.bcastLobby();
  }
  startMsg(c) { const s = this.sim; return { k: 'start', mapId: s.map.id, modeId: this.settings.modeId, opt: s.opt, you: c.pid, roster: s.roster(), settings: this.settings, code: this.code, ranked: this.settings.ranked, size: s.opt.size, mut: s.opt.mutator, scoreLimit: s.scoreLimit, roundsToWin: s.roundsToWin }; }
  endSim() { this.sim = null; this.phase = 'lobby'; for (const c of this.clients.values()) c.pid = 0; this.bcast({ k: 'lobbyReturn' }); this.bcastLobby(); }

  // ------------------------------------------------------------ Takt
  tick(dt) {
    this.clock += dt; this.tickN++;
    for (const c of [...this.clients.values()]) if (c.gone && this.clock - c.goneAt > 20) this.drop(c);
    if (this.phase === 'lobby') {
      if (!this.solo && this.settings.autoStart && this.humans.length) { this.lobbyT += dt; if (this.lobbyT >= 8 || (this.humans.length >= 2 && this.humans.every((c) => c.ready))) this.startMatch(); if (this.tickN % 60 === 0) this.bcastLobby(); }
      else if (!this.solo && this.humans.length && this.humans.every((c) => c.ready)) this.startMatch();
    } else if (this.sim) {
      const sim = this.sim; sim.update(dt);
      if (this.tickN % 3 === 0) this.flush();
      if (this.phase === 'ended' && !this.solo) { this.endT += dt; if (this.endT > 12) this.beginVote(); }
      if (this.phase === 'vote') { this.voteT += dt; if (this.voteT > 9) this.finishVote(); }
      if (this.phase === 'play') {
        for (const p of sim.humans()) if (p.out) { const c = [...this.clients.values()].find((x) => x.pid === p.id); if (c) { this.send(c.cid, { k: 'kicked', why: 'Wegen Inaktivität entfernt' }); this.drop(c); } }
      }
    }
    if (!this.humans.length) this.idleT += dt; else this.idleT = 0;
  }
  flush() {
    const sim = this.sim; const evs = sim.drain(); const snap = sim.snapshot();
    const common = [], priv = new Map();
    for (const e of evs) {
      if (e.t === 'join' || e.t === 'leave') this.rosterDirty = true;
      if (e.t === 'end') { this.phase = 'ended'; this.endT = 0; }
      if (e.to) { const a = priv.get(e.to) || []; a.push(e); priv.set(e.to, a); } else common.push(e);
    }
    if (this.rosterDirty) { this.rosterDirty = false; this.bcast({ k: 'roster', r: sim.roster() }); }
    const base = { k: 'tick', s: snap, e: common };
    for (const c of this.clients.values()) {
      if (c.gone) continue; const pe = priv.get(c.pid);
      this.send(c.cid, pe ? { k: 'tick', s: snap, e: common.concat(pe) } : base);
    }
  }
  beginVote() {
    this.phase = 'vote'; this.voteT = 0; this.votes.clear(); const rng = new Rng((Math.random() * 1e9) | 0);
    this.voteOpts = rng.shuffle(PLAY_MAPS.filter((m) => m.id !== this.settings.mapId)).slice(0, 3).map((m) => m.id);
    this.bcast({ k: 'vote', opts: this.voteOpts.map((id) => ({ id, name: MAP_DEFS.find((m) => m.id === id).name })), t: 9 });
  }
  finishVote() {
    const tally = new Array(this.voteOpts.length).fill(0); for (const i of this.votes.values()) if (tally[i] !== undefined) tally[i]++;
    const max = Math.max(...tally); const win = tally.map((v, i) => [v, i]).filter(([v]) => v === max).map(([, i]) => i); const idx = win[(Math.random() * win.length) | 0];
    if (MODES[this.settings.modeId].training) { this.settings.mapId = this.settings.mapId; } else this.settings.mapId = this.voteOpts[idx];
    this.startMatch();
  }
}

/** Mehrere Räume (Dedizierter Server): Schnellsuche, Serverbrowser, Wiederverbindung */
export class Hub {
  /** opts: {adminCheck(key)→bool, bans:Set<uid>, onBans()} */
  constructor(send, opts = {}) { this.send = send; this.rooms = new Map(); this.where = new Map(); this.clock = 0; this.adminCheck = opts.adminCheck || null; this.bans = opts.bans || new Set(); this.onBans = opts.onBans || null; this.fails = new Map(); }
  newRoom(settings, solo) { let code; do code = newCode(); while (this.rooms.has(code)); const r = new Room({ code, send: this.send, settings, solo, adminCheck: this.adminCheck, bans: this.bans, onBan: () => this.onBans && this.onBans() }); this.rooms.set(code, r); return r; }
  /** Server-weite Admin-Befehle: rooms, close, announce, bans, unban – mit Schlüssel (auch ohne Raum) oder als Admin im Raum */
  adminGlobal(cid, m) {
    const room = this.where.get(cid); const inRoom = room && room.clients.get(cid) && room.clients.get(cid).admin;
    let ok = !!inRoom;
    if (!ok) {
      const f = this.fails.get(cid) || 0; if (f >= 5) return this.send(cid, { k: 'error', why: 'Zu viele Fehlversuche' });
      ok = !!(this.adminCheck && m.key && this.adminCheck(m.key)); if (!ok) { this.fails.set(cid, f + 1); return this.send(cid, { k: 'error', why: 'Admin-Schlüssel ungültig' }); }
    }
    switch (m.cmd) {
      case 'rooms': this.send(cid, { k: 'adminRooms', rooms: [...this.rooms.values()].map((r) => ({ ...r.info(), isPublic: r.settings.isPublic, players: r.humans.map((c) => ({ cid: c.cid, uid: c.uid, name: c.name, admin: c.admin, muted: c.muted })) })), bans: [...this.bans] }); break;
      case 'close': { const r = this.rooms.get(String(m.code || '').toUpperCase()); if (r) { for (const c of r.humans) { this.send(c.cid, { k: 'kicked', why: 'Raum vom Admin geschlossen' }); this.where.delete(c.cid); } this.rooms.delete(r.code); } break; }
      case 'announce': { const text = cleanChat(m.text); if (text) for (const r of this.rooms.values()) r.bcast({ k: 'chat', from: 'ADMIN', uid: 'admin', text, team: false, tm: 0, adm: true, sys: true }); break; }
      case 'unban': this.bans.delete(String(m.uid || '')); this.onBans && this.onBans(); break;
      case 'banuid': if (m.uid) { this.bans.add(String(m.uid).slice(0, 40)); this.onBans && this.onBans(); } break;
      default: break;
    }
    if (m.cmd !== 'rooms') this.send(cid, { k: 'adminOk', cmd: m.cmd });
  }
  message(cid, m) {
    if (!m || typeof m !== 'object') return;
    if (m.k === 'admin' && ['rooms', 'close', 'announce', 'unban', 'banuid'].includes(m.cmd)) return this.adminGlobal(cid, m);
    const room = this.where.get(cid);
    if (room) { if (m.k === 'leave') return this.disconnect(cid, true); return room.message(cid, m); }
    switch (m.k) {
      case 'create': { const r = this.newRoom({ ...(m.settings || {}), isPublic: !!(m.settings && m.settings.isPublic) }, false); r.settings.autoStart = false; this.attach(cid, r, m); break; }
      case 'join': { const r = this.rooms.get(String(m.code || '').toUpperCase()); if (!r) return this.send(cid, { k: 'error', why: 'Raum nicht gefunden' }); this.attach(cid, r, m); break; }
      case 'quick': {
        const want = m.settings || {}; const open = [...this.rooms.values()].filter((r) => r.settings.isPublic && r.settings.modeId === want.modeId && r.settings.size === want.size && r.humans.length < r.capacity && (r.phase === 'lobby' || r.phase === 'play') && !!r.settings.ranked === !!want.ranked);
        open.sort((a, b) => b.humans.length - a.humans.length); const r = open[0] || this.newRoom({ ...want, isPublic: true }, false); this.attach(cid, r, m); break;
      }
      case 'rejoin': { const r = this.rooms.get(String(m.code || '').toUpperCase()); const c = r && [...r.clients.values()].find((x) => x.uid === m.uid && x.gone); if (!c) return this.send(cid, { k: 'error', why: 'Sitzung abgelaufen' }); const old = c.cid; r.rebind(old, cid); this.where.delete(old); this.where.set(cid, r); break; }
      case 'list': this.send(cid, { k: 'rooms', rooms: [...this.rooms.values()].filter((r) => r.settings.isPublic).map((r) => r.info()) }); break;
      case 'ping': this.send(cid, { k: 'pong', t: m.t }); break;
      default: break;
    }
  }
  attach(cid, room, hello) { const c = room.join(cid, hello); if (c) this.where.set(cid, room); }
  disconnect(cid, hard = false) {
    this.fails.delete(cid); const r = this.where.get(cid); this.where.delete(cid); if (r) r.leave(cid, hard); }
  tick(dt) {
    this.clock += dt;
    for (const [code, r] of this.rooms) { r.tick(dt); if (r.idleT > 30 || (!r.humans.length && r.clients.size === 0 && r.idleT > 5)) this.rooms.delete(code); }
  }
  stats() { return { rooms: this.rooms.size, players: [...this.rooms.values()].reduce((s, r) => s + r.humans.length, 0) }; }
}
