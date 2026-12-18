// AVOCADO ARENA auf Cloudflare: ein Durable Object hält den Hub (alle Räume) im Speicher
// und tickt die autoritative Simulation mit 60 Hz, solange Spieler verbunden sind.
import { Hub } from '../src/shared/room.js';
import { makeAdminCheck } from '../src/shared/admin.js';

const TICK = 1 / 60;
const MAX_FRAME = 16 * 1024;
const MAX_MSG_PER_SEC = 240;

export class ArenaHub {
  constructor(state, env) {
    this.sockets = new Map(); this.started = Date.now(); this.timer = null; this.budgetTimer = null; this.last = Date.now(); this.acc = 0;
    this.bans = new Set();
    this.hub = new Hub((cid, msg) => { const ws = this.sockets.get(cid); if (ws) { try { ws.send(JSON.stringify(msg)); } catch { /* Verbindung weg */ } } }, {
      adminCheck: makeAdminCheck(env.ADMIN_KEY), bans: this.bans, onBans: () => { state.storage.put('bans', [...this.bans]); },
    });
    state.blockConcurrencyWhile(async () => { const b = await state.storage.get('bans'); if (Array.isArray(b)) for (const u of b) this.bans.add(u); });
  }
  startLoop() {
    if (this.timer) return; this.last = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now(); this.acc += Math.min(0.25, (now - this.last) / 1000); this.last = now; let n = 0;
      while (this.acc >= TICK && n++ < 10) { this.hub.tick(TICK); this.acc -= TICK; }
      if (n >= 10) this.acc = 0;
    }, 1000 / 60);
    this.budgetTimer = setInterval(() => { for (const s of this.sockets.values()) s.budget = MAX_MSG_PER_SEC; }, 1000);
  }
  stopLoop() { clearInterval(this.timer); clearInterval(this.budgetTimer); this.timer = this.budgetTimer = null; }
  stats() { return { ok: true, uptime: Math.round((Date.now() - this.started) / 1000), connections: this.sockets.size, ...this.hub.stats() }; }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/stats') return json(this.stats());
    if (url.pathname === '/rooms') return json({ rooms: [...this.hub.rooms.values()].filter((r) => r.settings.isPublic).map((r) => r.info()) });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Erwarte WebSocket', { status: 426 });
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    server.accept(); const cid = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    server.budget = MAX_MSG_PER_SEC; this.sockets.set(cid, server); this.startLoop();
    server.addEventListener('message', (e) => {
      if (typeof e.data !== 'string' || e.data.length > MAX_FRAME || server.budget-- <= 0) return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      try { this.hub.message(cid, m); } catch (err) { console.log('Fehler bei Nachricht', String(err)); }
    });
    const bye = () => { if (!this.sockets.delete(cid)) return; try { this.hub.disconnect(cid, false); } catch { /* */ } if (!this.sockets.size) this.stopLoop(); };
    server.addEventListener('close', bye); server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }
}

const json = (obj) => new Response(JSON.stringify(obj), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/healthz') return json({ ok: true });
    const stub = env.HUB.get(env.HUB.idFromName('main'));
    if (url.pathname === '/' && request.headers.get('Upgrade') !== 'websocket') return new Response('AVOCADO ARENA Server läuft. WebSocket: wss://' + url.host + ' · Status: /stats\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return stub.fetch(request);
  },
};
