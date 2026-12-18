// AVOCADO ARENA – dedizierter Multiplayer-Server (Node + ws)
// Derselbe autoritative Simulationskern wie im Browser (src/shared), hier mit mehreren Räumen.
//   npm run server            → ws://localhost:8787
//   PORT=9000 node server/index.js
//   ADMIN_KEY=<mind. 12 Zeichen> node server/index.js   → schaltet die Admin-Rechte frei
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Hub } from '../src/shared/room.js';
import { makeAdminCheck } from '../src/shared/admin.js';

const TICK = 1 / 60;
const MAX_FRAME = 16 * 1024; // Bytes pro Nachricht
const MAX_MSG_PER_SEC = 240; // pro Verbindung (die Räume haben zusätzlich eigene Limits)

export function createServer({ port = 8787, host = '0.0.0.0', maxConnections = 400, origins = null, adminKey = '', log = () => { } } = {}) {
  const sockets = new Map(); // cid → ws
  const started = Date.now();
  const hub = new Hub((cid, msg) => {
    const ws = sockets.get(cid);
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  }, { adminCheck: makeAdminCheck(adminKey) });

  const stats = () => ({ ok: true, uptime: Math.round((Date.now() - started) / 1000), connections: sockets.size, ...hub.stats() });
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };

  const httpServer = http.createServer((req, res) => {
    const path = (req.url || '/').split('?')[0];
    if (path === '/healthz') return json(res, 200, { ok: true });
    if (path === '/stats') return json(res, 200, stats());
    if (path === '/rooms') return json(res, 200, { rooms: [...hub.rooms.values()].filter((r) => r.settings.isPublic).map((r) => r.info()) });
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('AVOCADO ARENA Server läuft. Verbinde dich per WebSocket (ws://<host>:<port>). Status: /stats\n');
  });

  const wss = new WebSocketServer({ server: httpServer, maxPayload: MAX_FRAME, perMessageDeflate: false });
  wss.on('connection', (ws, req) => {
    if (origins && origins.length && req.headers.origin && !origins.includes(req.headers.origin)) { ws.close(1008, 'origin'); return; }
    if (sockets.size >= maxConnections) { ws.close(1013, 'voll'); return; }
    const cid = randomBytes(8).toString('hex');
    sockets.set(cid, ws); ws.isAlive = true; ws.budget = MAX_MSG_PER_SEC;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (data, isBinary) => {
      if (isBinary || ws.budget-- <= 0) return;
      let m; try { m = JSON.parse(data.toString()); } catch { return; }
      try { hub.message(cid, m); } catch (e) { log('Fehler bei Nachricht', e); }
    });
    ws.on('close', () => { sockets.delete(cid); try { hub.disconnect(cid, false); } catch (e) { log('Fehler beim Trennen', e); } });
    ws.on('error', () => { });
    log('verbunden', cid);
  });

  // Haupttakt mit fester Schrittweite
  let last = process.hrtime.bigint(); let acc = 0;
  const loop = setInterval(() => {
    const now = process.hrtime.bigint(); acc += Math.min(0.25, Number(now - last) / 1e9); last = now; let n = 0;
    while (acc >= TICK && n++ < 10) { hub.tick(TICK); acc -= TICK; }
    if (n >= 10) acc = 0;
  }, 1000 / 60);
  const budget = setInterval(() => { for (const ws of sockets.values()) ws.budget = MAX_MSG_PER_SEC; }, 1000);
  const beat = setInterval(() => { for (const ws of sockets.values()) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch { /* */ } } }, 15000);

  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => {
      const addr = httpServer.address();
      resolve({
        hub, wss, port: addr.port, stats,
        close: () => new Promise((done) => { clearInterval(loop); clearInterval(budget); clearInterval(beat); for (const ws of sockets.values()) ws.terminate(); wss.close(() => httpServer.close(() => done())); }),
      });
    });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = +process.env.PORT || 8787;
  const origins = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const srv = await createServer({ port, host: process.env.HOST || '0.0.0.0', maxConnections: +process.env.MAX_CONNECTIONS || 400, origins, adminKey: process.env.ADMIN_KEY || '', log: process.env.VERBOSE ? console.log : () => { } });
  console.log(`AVOCADO ARENA Server auf Port ${srv.port} (Status: http://localhost:${srv.port}/stats)`);
  const bye = async () => { console.log('Server wird beendet …'); await srv.close(); process.exit(0); };
  process.on('SIGINT', bye); process.on('SIGTERM', bye);
}
