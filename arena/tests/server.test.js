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

describe('Admin', () => {
  let asrv; let aurl; const KEY = 'test-admin-key-123456';
  beforeAll(async () => { asrv = await createServer({ port: 0, host: '127.0.0.1', adminKey: KEY }); aurl = `ws://127.0.0.1:${asrv.port}`; });
  afterAll(async () => { await asrv.close(); });
  const cl = () => { const ws = new WebSocket(aurl); const msgs = []; ws.on('message', (d) => msgs.push(JSON.parse(d.toString()))); return { ws, msgs, send: (m) => ws.send(JSON.stringify(m)), open: () => new Promise((r) => ws.once('open', r)), until: async (f, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = msgs.find(f); if (m) return m; await new Promise((r) => setTimeout(r, 25)); } throw new Error('timeout'); } }; };
  it('Name Avocado3seb ist ohne Schlüssel reserviert, mit Schlüssel Admin', async () => {
    const fake = cl(); await fake.open(); fake.send({ k: 'create', name: 'Avocado3seb', uid: 'fake', settings: { modeId: 'ffa', size: 4 } });
    const wf = await fake.until((m) => m.k === 'welcome'); expect(wf.admin).toBeFalsy(); expect(wf.lobby[0].name).toBe('Spieler');
    const adm = cl(); await adm.open(); adm.send({ k: 'join', code: wf.code, name: 'Avocado3seb', uid: 'adm', adminKey: KEY });
    const wa = await adm.until((m) => m.k === 'welcome'); expect(wa.admin).toBe(true);
    const lobby = await adm.until((m) => m.k === 'lobby' && m.players.length === 2); expect(lobby.players.find((p) => p.admin).name).toBe('Avocado3seb');
    // Admin kann den Fake-Spieler sperren, Normalspieler können keine Admin-Befehle
    fake.send({ k: 'admin', cmd: 'say', text: 'hacked' }); await new Promise((r) => setTimeout(r, 150)); expect(adm.msgs.some((m) => m.text === 'hacked')).toBe(false);
    adm.send({ k: 'admin', cmd: 'say', text: 'Hallo Welt' }); expect((await fake.until((m) => m.k === 'chat' && m.sys)).adm).toBe(true);
    adm.send({ k: 'admin', cmd: 'ban', uid: 'fake' }); await fake.until((m) => m.k === 'kicked');
    const again = cl(); await again.open(); again.send({ k: 'join', code: wf.code, name: 'X', uid: 'fake' }); expect((await again.until((m) => m.k === 'error')).why).toMatch(/gesperrt/);
    adm.send({ k: 'admin', cmd: 'unban', uid: 'fake', key: KEY }); await adm.until((m) => m.k === 'adminOk');
    fake.ws.close(); adm.ws.close(); again.ws.close();
  });
  it('Falscher Schlüssel gibt keine Rechte; globale Befehle brauchen den Schlüssel', async () => {
    const a = cl(); await a.open(); a.send({ k: 'create', name: 'Avocado3seb', uid: 'x', adminKey: 'falsch-falsch-falsch', settings: { modeId: 'ffa', size: 4 } });
    expect((await a.until((m) => m.k === 'welcome')).admin).toBeFalsy();
    const g = cl(); await g.open(); g.send({ k: 'admin', cmd: 'rooms', key: 'falsch' }); expect((await g.until((m) => m.k === 'error')).why).toMatch(/ungültig/);
    g.send({ k: 'admin', cmd: 'rooms', key: KEY }); const r = await g.until((m) => m.k === 'adminRooms'); expect(r.rooms.length).toBeGreaterThan(0);
    a.ws.close(); g.ws.close();
  });
  it('ohne konfigurierten Schlüssel ist Admin deaktiviert', async () => {
    const a = cl.call(null); void a; const s2 = await createServer({ port: 0, host: '127.0.0.1' }); const ws = new WebSocket(`ws://127.0.0.1:${s2.port}`); const msgs = []; ws.on('message', (d) => msgs.push(JSON.parse(d.toString()))); await new Promise((r) => ws.once('open', r));
    ws.send(JSON.stringify({ k: 'create', name: 'Avocado3seb', uid: 'q', adminKey: 'irgendwas-langes-123', settings: { modeId: 'ffa', size: 4 } })); await new Promise((r) => setTimeout(r, 300));
    expect(msgs.find((m) => m.k === 'welcome').admin).toBeFalsy(); ws.close(); await s2.close();
  });
});
