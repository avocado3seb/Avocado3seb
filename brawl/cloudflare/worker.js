// Cloudflare Worker + Durable Objects für Brawl Arena (Mehrspieler).
// Lockstep-Relay: Alle Spieler führen dieselbe deterministische Simulation aus und tauschen nur Eingaben aus.
// Der Server speichert kein Spielgeschehen, er verteilt nur Nachrichten innerhalb eines Raums.
//   Client → Raum:  JSON {…, to?: <peerId>}       → andere Spieler erhalten {f: <absender>, d: {…}}
//   Raum → Client:  {r:'welcome', id, host, peers:[{id,name}]} | {r:'join', id, name} | {r:'leave', id, host} | {r:'locked'|'full'}
// Schnellspiel: GET /quick?mode=<id>&max=<n> liefert einen Raumcode, in dem noch Platz ist.
const MAX_PEERS = 10, MAX_MSG = 16384, BURST = 90;
const ORIGIN_OK = /^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|https:\/\/[a-z0-9-]+\.github\.io)$/i;
const okOrigin = (o, env) => !o || ORIGIN_OK.test(o) || (env.ALLOWED_ORIGIN && o === env.ALLOWED_ORIGIN);
const cors = (o) => ({ 'access-control-allow-origin': o || '*', 'access-control-allow-methods': 'GET, OPTIONS', vary: 'Origin' });
const CODE = /^[A-Z0-9]{4,8}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('Origin');
    if (!okOrigin(origin, env)) return new Response('Origin nicht erlaubt', { status: 403 });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (url.pathname === '/health') return new Response('ok', { headers: cors(origin) });
    if (url.pathname === '/quick') {
      const r = await env.MATCH.get(env.MATCH.idFromName('mm')).fetch(req);
      return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', ...cors(origin) } });
    }
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]{4,8})$/);
    if (!m) return new Response('Brawl Arena relay', { headers: cors(origin) });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    const code = m[1].toUpperCase(); if (!CODE.test(code)) return new Response('Ungültiger Code', { status: 400 });
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
  },
};

// Ein Raum = eine Instanz
export class Room {
  constructor(state) { this.peers = new Map(); this.next = 1; this.host = 0; this.locked = false; }
  async fetch(req) {
    const url = new URL(req.url); const name = (url.searchParams.get('name') || 'Spieler').replace(/[^\p{L}\p{N}_ .\-]/gu, '').slice(0, 14) || 'Spieler';
    const pair = new WebSocketPair(), [client, server] = Object.values(pair); server.accept();
    const refuse = (r) => { try { server.send(JSON.stringify({ r })); } catch { /* */ } server.close(1000, r); return new Response(null, { status: 101, webSocket: client }); };
    if (this.locked && this.peers.size) return refuse('locked');
    if (this.peers.size >= MAX_PEERS) return refuse('full');
    if (!this.peers.size) { this.locked = false; this.host = 0; }
    const id = this.next++; const peer = { id, name, ws: server, tokens: BURST, t: Date.now() }; this.peers.set(id, peer);
    if (!this.host) this.host = id;
    server.send(JSON.stringify({ r: 'welcome', id, host: this.host, peers: [...this.peers.values()].map((p) => ({ id: p.id, name: p.name })) }));
    this.broadcast({ r: 'join', id, name }, id);
    server.addEventListener('message', (ev) => this.onMsg(peer, ev));
    const gone = () => {
      if (this.peers.get(id) !== peer) return; this.peers.delete(id);
      if (this.host === id) this.host = this.peers.size ? Math.min(...this.peers.keys()) : 0;
      this.broadcast({ r: 'leave', id, host: this.host }); if (!this.peers.size) { this.locked = false; this.next = 1; }
    };
    server.addEventListener('close', gone); server.addEventListener('error', gone);
    return new Response(null, { status: 101, webSocket: client });
  }
  onMsg(peer, ev) {
    if (typeof ev.data !== 'string' || ev.data.length > MAX_MSG) return;
    const now = Date.now(); peer.tokens = Math.min(BURST, peer.tokens + (now - peer.t) * 0.09); peer.t = now; // ~90 Nachrichten/s
    if (peer.tokens < 1) return; peer.tokens -= 1;
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    if (!d || typeof d !== 'object') return;
    if (d.t === 'start' && peer.id === this.host) this.locked = true;
    if (d.t === 'open' && peer.id === this.host) this.locked = false;
    const out = JSON.stringify({ f: peer.id, d });
    if (d.to != null) { const p = this.peers.get(d.to); if (p) try { p.ws.send(out); } catch { /* */ } return; }
    for (const p of this.peers.values()) if (p !== peer) try { p.ws.send(out); } catch { /* */ }
  }
  broadcast(obj, except) { const s = JSON.stringify(obj); for (const p of this.peers.values()) if (p.id !== except) try { p.ws.send(s); } catch { /* */ } }
}

// Schnellspiel-Vermittlung: sammelt Spieler pro Modus in einem Raum, solange er jung und nicht voll ist
export class Matchmaker {
  constructor(state) { this.rooms = new Map(); }
  async fetch(req) {
    const u = new URL(req.url); const mode = (u.searchParams.get('mode') || 'any').replace(/[^a-z0-9]/gi, '').slice(0, 16) || 'any'; const max = Math.min(MAX_PEERS, Math.max(2, +u.searchParams.get('max') || 6)); const now = Date.now();
    for (const [k, r] of this.rooms) if (now - r.t > 45000) this.rooms.delete(k);
    let r = this.rooms.get(mode);
    if (!r || r.n >= max || now - r.t > 20000) { r = { code: Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''), n: 0, t: now }; this.rooms.set(mode, r); }
    r.n++; return new Response(JSON.stringify({ code: r.code, first: r.n === 1, age: now - r.t }), { headers: { 'content-type': 'application/json' } });
  }
}
