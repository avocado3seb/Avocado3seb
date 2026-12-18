// Mock-Relay für den Admin-Test (gleiches Protokoll wie cloudflare/worker.js; Token tokA → Avocado3seb, tokC → Bob). Start: node coaster/tools/mock-relay.mjs
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { WebSocketServer } = require('ws');
const USERS = { tokA: 'Avocado3seb', tokC: 'Bob' }; const rooms = new Map();
const wss = new WebSocketServer({ port: 8787 });
wss.on('connection', (ws, req) => {
  const u = new URL(req.url, 'http://x'), code = u.pathname.split('/')[2], role = u.searchParams.get('role'), user = USERS[u.searchParams.get('token')] || '';
  let R = rooms.get(code); if (!R) rooms.set(code, R = { host: null, guests: new Map(), next: 1 });
  const send = (w, o) => { try { w.send(JSON.stringify(o)); } catch (e) {} };
  if (role === 'host') { if (R.host) { send(ws, { r: 'taken' }); ws.close(); return; } R.host = ws; send(ws, { r: 'hosting', u: user });
    ws.on('message', d => { const m = JSON.parse(d); if (m.kick !== undefined) { const g = R.guests.get(m.kick); if (g) { R.guests.delete(m.kick); g.close(); } return; } const out = { d: m.d }; if (m.to === '*') { for (const [id, g] of R.guests) if (id !== m.except) send(g, out); } else { const g = R.guests.get(m.to); if (g) send(g, out); } });
    ws.on('close', () => { R.host = null; for (const g of R.guests.values()) g.close(); R.guests.clear(); });
  } else { if (!R.host) { send(ws, { r: 'nohost' }); ws.close(); return; } const cid = R.next++; R.guests.set(cid, ws); send(R.host, { r: 'open', c: cid, u: user });
    ws.on('message', d => { let m; try { m = JSON.parse(d); } catch (e) { return; } send(R.host, { c: cid, d: m }); });
    ws.on('close', () => { if (R.guests.get(cid) === ws) { R.guests.delete(cid); send(R.host, { r: 'close', c: cid }); } }); }
});
console.log('mock relay :8787');
