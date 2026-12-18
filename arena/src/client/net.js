// Transporte: lokal (Loopback), WebSocket (dedizierter Server), PeerJS (Peer-to-Peer, Host im Browser)
import { Room, Hub } from '../shared/room.js';

const TICK = 1 / 60;
/** Gemeinsame Schnittstelle: onmsg(cb), send(obj), close(), kind, ping */
class Base {
  constructor() { this.handlers = []; this.closeCbs = []; this.openCbs = []; this.ping = 0; this.up = false; this.msgQ = []; }
  on(cb) { this.handlers.push(cb); return this; }
  onClose(cb) { this.closeCbs.push(cb); return this; }
  emit(m) { for (const h of this.handlers) h(m); }
  startPing() { this.pt = setInterval(() => { if (this.up) { this.pingAt = performance.now(); this.send({ k: 'ping', t: this.pingAt }); } }, 2000); }
  gotPong(m) { this.ping = Math.round(performance.now() - m.t); this.send({ k: 'pg', ms: this.ping }); }
}

/** Einzelspieler: Room läuft im Browser, ohne Netzwerk */
export class LocalNet extends Base {
  constructor(settings) {
    super(); this.kind = 'local'; this.cid = 'me'; this.up = true;
    this.room = new Room({ solo: true, settings, send: (cid, msg) => { if (cid === this.cid) this.emit(msg); } });
    this.last = performance.now(); this.acc = 0; this.paused = false;
    this.timer = setInterval(() => this.pump(), 1000 / 60);
    queueMicrotask(() => this.room.join(this.cid, this.hello || {}));
  }
  hello = {};
  join(hello) { this.hello = hello; }
  pump() {
    const now = performance.now(); let dt = Math.min(0.25, (now - this.last) / 1000); this.last = now; if (this.paused) return; this.acc += dt;
    let n = 0; while (this.acc >= TICK && n++ < 12) { this.room.tick(TICK); this.acc -= TICK; }
  }
  send(m) { if (m.k === 'ping') { queueMicrotask(() => this.emit({ k: 'pong', t: m.t })); return; } this.room.message(this.cid, m); }
  close() { clearInterval(this.timer); this.up = false; }
}

/** Dedizierter Server per WebSocket mit automatischer Wiederverbindung */
export class WSNet extends Base {
  constructor(url) { super(); this.kind = 'ws'; this.url = url; this.tries = 0; this.closed = false; this.session = null; this.connect(); this.startPing(); }
  connect() {
    let ws; try { ws = new WebSocket(this.url); } catch (e) { this.fail(); return; } this.ws = ws;
    ws.onopen = () => { this.up = true; this.tries = 0; for (const f of this.openCbs) f(!!(this.session && this.dropped)); if (this.dropped && this.session) { this.ws.send(JSON.stringify({ k: 'rejoin', code: this.session.code, uid: this.session.uid })); } this.dropped = false; };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.k === 'pong') this.gotPong(m); this.emit(m); };
    ws.onclose = () => { const was = this.up; this.up = false; if (this.closed) return; if (was) { this.dropped = true; this.emit({ k: 'netstate', s: 'reconnecting' }); } this.fail(); };
    ws.onerror = () => { };
  }
  fail() { if (this.closed) return; if (++this.tries > 8) { this.emit({ k: 'netstate', s: 'failed' }); for (const f of this.closeCbs) f(); return; } setTimeout(() => this.connect(), Math.min(4000, 500 * this.tries)); }
  onOpen(cb) { this.openCbs.push(cb); if (this.up) cb(); return this; }
  send(m) { if (this.up && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { this.closed = true; clearInterval(this.pt); try { this.ws.close(); } catch { /* */ } this.up = false; }
}

/** Peer-to-Peer: Ein Browser hostet den Raum (PeerJS), die anderen verbinden sich über den Raumcode */
const PEER_PREFIX = 'avocado-arena-';
async function loadPeer() { const m = await import('peerjs'); return m.Peer || m.default; }

export class P2PHost extends Base {
  constructor(settings, code) {
    super(); this.kind = 'p2p-host'; this.cid = 'host'; this.settings = settings; this.code = code; this.conns = new Map(); this.status = 'init';
    this.room = new Room({ code, settings, send: (cid, msg) => { if (cid === this.cid) this.emit(msg); else { const c = this.conns.get(cid); if (c && c.open) c.send(msg); } } });
    this.room.settings.autoStart = false; this.last = performance.now(); this.acc = 0;
  }
  async open() {
    const Peer = await loadPeer();
    return new Promise((res, rej) => {
      const peer = this.peer = new Peer(PEER_PREFIX + this.code, { debug: 0 }); const to = setTimeout(() => rej(new Error('Vermittlungsserver nicht erreichbar')), 12000);
      peer.on('open', () => {
        clearTimeout(to); this.up = true; this.status = 'open'; this.timer = setInterval(() => this.pump(), 1000 / 60); this.room.join(this.cid, this.hello || {}); res(this.code);
      });
      peer.on('error', (e) => { clearTimeout(to); rej(new Error(e.type === 'unavailable-id' ? 'Code bereits vergeben' : 'Verbindung fehlgeschlagen: ' + e.type)); });
      peer.on('connection', (conn) => {
        const cid = 'p' + conn.peer.slice(-8) + Math.random().toString(36).slice(2, 5); conn.serialization = 'json';
        conn.on('open', () => { this.conns.set(cid, conn); this.room.join(cid, conn.metadata || {}); });
        conn.on('data', (m) => { if (m && m.k === 'ping') { conn.send({ k: 'pong', t: m.t }); return; } this.room.message(cid, m); });
        conn.on('close', () => { this.conns.delete(cid); this.room.leave(cid, true); }); conn.on('error', () => { });
      });
    });
  }
  join(hello) { this.hello = hello; }
  pump() { const now = performance.now(); const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now; this.acc += dt; let n = 0; while (this.acc >= TICK && n++ < 12) { this.room.tick(TICK); this.acc -= TICK; } }
  send(m) { if (m.k === 'ping') { queueMicrotask(() => this.emit({ k: 'pong', t: m.t })); return; } this.room.message(this.cid, m); }
  close() { clearInterval(this.timer); try { this.peer.destroy(); } catch { /* */ } this.up = false; }
}

export class P2PClient extends Base {
  constructor(code, hello) { super(); this.kind = 'p2p'; this.code = code.toUpperCase(); this.hello = hello; this.startPing(); }
  async open() {
    const Peer = await loadPeer();
    return new Promise((res, rej) => {
      const peer = this.peer = new Peer({ debug: 0 }); const to = setTimeout(() => rej(new Error('Raum nicht gefunden (Zeitüberschreitung)')), 14000);
      peer.on('error', (e) => { clearTimeout(to); rej(new Error(e.type === 'peer-unavailable' ? 'Raum nicht gefunden' : 'Verbindung fehlgeschlagen: ' + e.type)); });
      peer.on('open', () => {
        const conn = this.conn = peer.connect(PEER_PREFIX + this.code, { reliable: false, serialization: 'json', metadata: this.hello });
        conn.on('open', () => { clearTimeout(to); this.up = true; res(); });
        conn.on('data', (m) => { if (m.k === 'pong') this.gotPong(m); this.emit(m); });
        conn.on('close', () => { this.up = false; this.emit({ k: 'netstate', s: 'failed' }); for (const f of this.closeCbs) f(); });
      });
    });
  }
  send(m) { if (this.up && this.conn.open) this.conn.send(m); }
  close() { clearInterval(this.pt); try { this.peer.destroy(); } catch { /* */ } this.up = false; }
}

/** Wiedergabe einer aufgezeichneten Runde (spielt Start + Ticks aus der Aufzeichnung ab) */
export class ReplayNet extends Base {
  constructor(rec) {
    super(); this.kind = 'replay'; this.rec = rec; this.up = true; this.speed = 1; this.paused = false; this.i = 0; this.head = rec.ticks.length ? rec.ticks[0].s.t / 1000 : 0; this.t0 = this.head; this.end = rec.ticks.length ? rec.ticks[rec.ticks.length - 1].s.t / 1000 : 0; this.started = false;
    this.timer = setInterval(() => this.pump(), 1000 / 60); this.last = performance.now();
  }
  join() { queueMicrotask(() => { this.emit({ k: 'welcome', code: 'REPLAY', you: 'r', host: true, settings: this.rec.m.settings, phase: 'play', lobby: [] }); this.emit({ ...this.rec.m, you: 0 }); this.started = true; }); }
  pump() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (!this.started || this.paused) return; this.head += dt * this.speed;
    while (this.i < this.rec.ticks.length && this.rec.ticks[this.i].s.t / 1000 <= this.head) this.emit(this.rec.ticks[this.i++]);
    if (this.i >= this.rec.ticks.length) { this.paused = true; this.emit({ k: 'netstate', s: 'replayEnd' }); }
  }
  progress() { return this.end > this.t0 ? Math.max(0, Math.min(1, (this.head - this.t0) / (this.end - this.t0))) : 1; }
  restart() { this.i = 0; this.head = this.t0; this.paused = false; this.emit({ ...this.rec.m, you: 0 }); }
  send() { /* Zuschauer */ }
  close() { clearInterval(this.timer); this.up = false; }
}

/** Gemeinsamer Wrapper für Hub-Server: Nachrichten ohne Raum gehen an den Hub */
export { Hub };
