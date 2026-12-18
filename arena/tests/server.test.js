import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';

let srv; let url;
beforeAll(async () => { srv = await createServer({ port: 0, host: '127.0.0.1' }); url = `ws://127.0.0.1:${srv.port}`; });
afterAll(async () => { await srv.close(); });

function client() {
  const ws = new WebSocket(url); const msgs = []; const waiters = [];
  ws.on('message', (d) => { const m = JSON.parse(d.toString()); msgs.push(m); for (const w of [...waiters]) if (w.f(m)) { waiters.splice(waiters.indexOf(w), 1); w.r(m); } });
  const c = {
    ws, msgs, send: (m) => ws.send(JSON.stringify(m)),
    open: () => new Promise((r) => (ws.readyState === 1 ? r() : ws.once('open', r))),
    wait: (k, ms = 6000) => { const hit = msgs.find((m) => m.k === k); if (hit) return Promise.resolve(hit); return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('Timeout: ' + k)), ms); waiters.push({ f: (m) => m.k === k, r: (m) => { clearTimeout(t); res(m); } }); }); },
  };
  return c;
}

describe('WebSocket-Server', () => {
  it('Health- und Statistik-Endpunkte antworten', async () => {
    const h = await fetch(`http://127.0.0.1:${srv.port}/healthz`).then((r) => r.json()); expect(h.ok).toBe(true);
    const s = await fetch(`http://127.0.0.1:${srv.port}/stats`).then((r) => r.json()); expect(s).toHaveProperty('rooms');
  });
  it('Raum erstellen, beitreten, Serverliste, Match starten, Snapshots', async () => {
    const a = client(); await a.open();
    a.send({ k: 'create', name: 'Alice', settings: { modeId: 'tdm', size: 2, mapId: 'training_yard', isPublic: true, name: 'Testraum' } });
    const w = await a.wait('welcome'); expect(w.code).toHaveLength(5); expect(w.host).toBe(true);
    const b = client(); await b.open(); b.send({ k: 'list' }); const l = await b.wait('rooms'); expect(l.rooms.some((r) => r.code === w.code)).toBe(true);
    b.send({ k: 'join', code: w.code, name: 'Bob' }); const wb = await b.wait('welcome'); expect(wb.host).toBe(false);
    a.send({ k: 'start' }); await a.wait('start'); await b.wait('start'); const t = await a.wait('tick'); expect(t.s).toBeTruthy();
    a.send({ k: 'chat', text: 'hi' }); expect((await b.wait('chat')).text).toBe('hi');
    a.ws.close(); b.ws.close();
  });
  it('Wiederverbindung mit uid und Raumcode', async () => {
    const a = client(); await a.open(); a.send({ k: 'create', name: 'Alice', uid: 'uid-a', settings: { modeId: 'ffa', size: 4, mapId: 'training_yard' } });
    const w = await a.wait('welcome'); a.send({ k: 'start' }); await a.wait('start'); a.ws.terminate();
    await new Promise((r) => setTimeout(r, 200));
    const a2 = client(); await a2.open(); a2.send({ k: 'rejoin', code: w.code, uid: 'uid-a' }); const w2 = await a2.wait('welcome'); expect(w2.code).toBe(w.code); await a2.wait('start'); a2.ws.close();
  });
  it('Ungültige Nachrichten stürzen den Server nicht ab', async () => {
    const a = client(); await a.open(); a.ws.send('kein json'); a.ws.send('{"k":"join","code":"ZZZZZ"}'); a.ws.send('null'); a.ws.send('[1,2]');
    expect((await a.wait('error')).why).toBeTruthy(); a.send({ k: 'ping', t: 5 }); expect((await a.wait('pong')).t).toBe(5); a.ws.close();
  });
});
