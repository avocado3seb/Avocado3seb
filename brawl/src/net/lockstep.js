// Lockstep-Netcode: Jeder Spieler berechnet dieselbe deterministische Simulation, nur Eingaben werden getauscht.
// Reine Logik ohne DOM/WebSocket (testbar): Transport kommt über send(obj) und onMessage()/onLeave() herein.
import { makeAI } from '../sim/ai.js';

export const NET_VER = 1;
export const INPUT_DELAY = 5;          // Ticks (≈170 ms) Verzögerung, die Latenzspitzen abfängt
const FLUSH_EVERY = 2;                 // Ticks zwischen Paketen (≈15 Pakete/s)
const HASH_EVERY = 60;                 // Zustandsprüfung (Desync-Erkennung)
const DROP_AFTER = 12000;              // ms Stillstand, bis der Host einen Spieler entfernt

const q2 = (v) => Math.round((+v || 0) * 100) / 100;
const q1 = (v) => Math.round((+v || 0) * 10) / 10;

// Zustands-Hash (FNV-1a) über alles Wesentliche; gleich auf allen Rechnern, solange die Simulation übereinstimmt
export function stateHash(sim) {
  let h = 0x811c9dc5;
  const mix = (n) => { h ^= n | 0; h = Math.imul(h, 0x01000193); };
  mix(sim.tick); mix(sim.rng.s);
  for (const e of sim.players) { mix(Math.round(e.x * 100)); mix(Math.round(e.y * 100)); mix(Math.round(e.hp)); mix(e.alive ? 1 : 0); }
  mix(sim.ents.length); mix(sim.projs.length);
  return h >>> 0;
}

export class Lockstep {
  // opts: { me, peers:[{id,slot}], host, send(obj), delay?, now?(), onDesync?(tick), onKicked?() }
  constructor(o) {
    this.me = o.me; this.host = o.host; this.sendRaw = o.send; this.D = o.delay || INPUT_DELAY; this.now = o.now || (() => Date.now());
    this.onDesync = o.onDesync; this.onKicked = o.onKicked;
    this.slot = {}; this.known = {}; this.queue = {}; this.gone = {}; this.done = {};
    for (const p of o.peers) { this.slot[p.id] = p.slot; this.known[p.id] = this.D; this.queue[p.id] = new Map(); }
    this.out = []; this.lastRow = null; this.sentUpTo = this.D; this.lastFlush = -99;
    this.hashes = new Map(); this.remoteHashes = new Map(); this.desynced = false;
    this.stallSince = 0; this.waitingFor = null; this.stalled = false; this.lost = false;
  }

  // --- Eingänge vom Netz ---
  onMessage(from, d) {
    if (!d || !(from in this.slot)) return;
    if (d.t === 'in') {
      if (this.gone[from] != null) return;
      const q = this.queue[from];
      for (const r of d.rows || []) if (Array.isArray(r) && r[0] >= this.known[from]) q.set(r[0], r);
      if (d.k > this.known[from]) this.known[from] = d.k;
    } else if (d.t === 'h') {
      this.remoteHashes.set(d.tk + ':' + from, d.h); this.checkHash(d.tk, from, d.h);
    } else if (d.t === 'drop') {
      if (d.id === this.me) { this.lost = true; this.onKicked?.(); return; }
      if (d.id in this.slot && this.gone[d.id] == null) this.gone[d.id] = d.at;
    }
  }
  onLeave(id, host) {
    if (host != null) this.host = host;
    if (id in this.slot && this.gone[id] == null) this.gone[id] = this.known[id];
  }
  checkHash(tk, from, h) {
    const mine = this.hashes.get(tk); if (mine == null || this.desynced) return;
    if (mine !== h) { this.desynced = true; this.onDesync?.(tk, from); }
  }

  // --- Takt ---
  // Darf Tick n berechnet werden? (alle noch aktiven Mitspieler haben Eingaben bis einschließlich n geschickt)
  ready(n) {
    if (this.lost) return false;
    for (const id in this.known) {
      if (+id === this.me) continue;
      if (this.gone[id] != null && n >= this.gone[id]) continue;
      if (this.known[id] <= n) {
        const t = this.now();
        if (!this.stalled || this.waitingFor !== +id) { this.stalled = true; this.waitingFor = +id; this.stallSince = t; }
        else if (this.host === this.me && t - this.stallSince > DROP_AFTER) { this.drop(+id); }
        return false;
      }
    }
    this.stalled = false; this.waitingFor = null; return true;
  }
  drop(id) {
    const at = this.known[id]; this.gone[id] = at; this.sendRaw({ t: 'drop', id, at }); this.stalled = false;
  }
  // Wird unmittelbar vor sim.step aufgerufen (n = sim.tick vor dem Schritt): plant die eigene Eingabe, wendet alle fälligen an.
  prepare(sim, n, cur) {
    // 1) Eigene Eingabe für Tick n+D
    const c = cur || { mx: 0, my: 0, aimAng: 0, aimDist: 0 };
    const row = [n + this.D, q2(c.mx), q2(c.my), q2(c.aimAng ?? 0), q1(c.aimDist ?? 0), c.atk ? 1 : 0, c.sup ? 1 : 0, c.gad ? 1 : 0, c.hyp ? 1 : 0, c.emote || 0];
    const key = row.slice(1, 5).join(',');
    if (key !== this.lastRow || row[5] || row[6] || row[7] || row[8] || row[9]) { this.out.push(row); this.queue[this.me].set(row[0], row); this.lastRow = key; }
    this.known[this.me] = n + this.D + 1;
    if (this.out.length || n - this.lastFlush >= FLUSH_EVERY) this.flush(n);
    // 2) Fällige Eingaben anwenden
    for (const id in this.queue) {
      const g = this.gone[id];
      if (g != null && n === g) { this.botify(sim, this.slot[id]); continue; }
      if (g != null && n > g) continue;
      const r = this.queue[id].get(n);
      if (r) { sim.setInput(this.slot[id], { mx: r[1], my: r[2], aimAng: r[3], aimDist: r[4], atk: r[5], sup: r[6], gad: r[7], hyp: r[8], emote: r[9] || null }); this.queue[id].delete(n); }
    }
    // 3) Zustandsprüfung
    if (n > 0 && n % HASH_EVERY === 0) {
      const h = stateHash(sim); this.hashes.set(n, h); this.sendRaw({ t: 'h', tk: n, h });
      for (const id in this.slot) { const rh = this.remoteHashes.get(n + ':' + id); if (rh != null) this.checkHash(n, +id, rh); }
      if (this.hashes.size > 20) this.hashes.delete(this.hashes.keys().next().value);
    }
  }
  flush(n) {
    this.sendRaw({ t: 'in', k: this.known[this.me], rows: this.out }); this.out = []; this.lastFlush = n;
  }
  // Ausgestiegener Spieler wird deterministisch von der KI übernommen
  botify(sim, slot) {
    const e = sim.players[slot]; if (!e || e.ai) return;
    e.ai = makeAI(e.opts?.diff || 'normal', e.opts?.strat || 'objective'); e.controlled = false;
    e.input.mx = 0; e.input.my = 0;
  }
}
