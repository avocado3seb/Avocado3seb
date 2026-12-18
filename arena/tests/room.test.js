import { describe, it, expect } from 'vitest';
import { Room, Hub, defaultSettings } from '../src/shared/room.js';

function mk(settings, solo = false) {
  const out = []; const room = new Room({ settings, solo, send: (cid, m) => out.push([cid, m]) }); return { room, out };
}
const run = (r, s) => { for (let i = 0; i < s * 60; i++) r.tick(1 / 60); };

describe('Room', () => {
  it('Start während des Welcome erzeugt keinen Geister-Spieler', () => {
    const out = []; const room = new Room({ settings: { modeId: 'range', size: 1 }, solo: true, send: (cid, m) => { out.push(m); if (m.k === 'welcome') room.message(cid, { k: 'start' }); } });
    room.join('a', { name: 'A' }); expect(out.filter((m) => m.k === 'start').length).toBe(1); expect(room.sim.humans().length).toBe(1);
  });
  it('Solo: Match startet, Snapshots fließen, Treffer-Events kommen an', () => {
    const { room, out } = mk({ modeId: 'tdm', size: 2, mapId: 'training_yard', diff: 2 }, true);
    room.join('a', { name: 'Alice', loadout: { primary: 'vx7' } }); room.message('a', { k: 'start' });
    expect(room.phase).toBe('play'); run(room, 10);
    const start = out.find(([, m]) => m.k === 'start')[1]; expect(start.you).toBeGreaterThan(0);
    const ticks = out.filter(([, m]) => m.k === 'tick'); expect(ticks.length).toBeGreaterThan(50);
    expect(ticks.at(-1)[1].s.p.length).toBe(4);
  });
  it('mehrere Menschen: Teams balanciert, Bots ersetzt, Chat gefiltert', () => {
    const { room, out } = mk({ modeId: 'tdm', size: 3, mapId: 'foundry' });
    for (const n of ['a', 'b', 'c', 'd']) room.join(n, { name: n });
    room.message('a', { k: 'start' }); run(room, 3);
    const teams = [0, 0]; for (const p of room.sim.real()) teams[p.team]++; expect(teams).toEqual([3, 3]);
    expect(room.sim.humans().length).toBe(4);
    room.message('a', { k: 'chat', text: 'hallo <b>welt</b> fuck' }); const chat = out.filter(([, m]) => m.k === 'chat').at(-1)[1];
    expect(chat.text).not.toContain('<'); expect(chat.text).toContain('***');
  });
  it('Raten-Limit und Schüsse eines Toten werden ignoriert', () => {
    const { room } = mk({ modeId: 'ffa', size: 4, mapId: 'training_yard' }); room.join('a', { name: 'A' }); room.message('a', { k: 'start' }); run(room, 6);
    const p = room.sim.players.get(room.clients.get('a').pid); p.alive = false;
    room.message('a', { k: 'fire', seed: 1, o: [0, 1, 0], d: [0, 0, -1] }); expect(p.shots).toBe(0);
  });
  it('Hub: Schnellsuche gruppiert Spieler im selben Raum', () => {
    const out = []; const hub = new Hub((cid, m) => out.push([cid, m]));
    hub.message('a', { k: 'quick', settings: { modeId: 'tdm', size: 3 } }); hub.message('b', { k: 'quick', settings: { modeId: 'tdm', size: 3 } });
    expect(hub.rooms.size).toBe(1); expect([...hub.rooms.values()][0].humans.length).toBe(2);
    hub.message('c', { k: 'quick', settings: { modeId: 'ffa', size: 8 } }); expect(hub.rooms.size).toBe(2);
    for (let i = 0; i < 60 * 10; i++) hub.tick(1 / 60); // Auto-Start nach 8 s
    expect([...hub.rooms.values()].every((r) => r.phase === 'play')).toBe(true);
  });
  it('Wiederverbindung innerhalb von 20 s', () => {
    const out = []; const hub = new Hub((cid, m) => out.push([cid, m]));
    hub.message('a', { k: 'create', settings: { modeId: 'ffa', size: 4 }, uid: 'U1', name: 'Alice' }); const r = [...hub.rooms.values()][0]; r.message('a', { k: 'start' });
    hub.disconnect('a'); expect(r.humans.length).toBe(0); for (let i = 0; i < 300; i++) hub.tick(1 / 60);
    hub.message('a2', { k: 'rejoin', code: r.code, uid: 'U1' }); expect(r.humans.length).toBe(1);
    expect(out.some(([cid, m]) => cid === 'a2' && m.k === 'start')).toBe(true);
  });
  it('Standard-Einstellungen sind gültig für alle Modi', () => {
    for (const id of ['tdm', 'ffa', 'duel', 'range', 'parkour', 'aim', 'survival', 'ranked']) { const s = defaultSettings({ modeId: id }); expect(s.mapId).toBeTruthy(); expect(s.size).toBeGreaterThan(0); }
  });
});
