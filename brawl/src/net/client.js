// WebSocket-Client zum Cloudflare-Relay (brawl/cloudflare/worker.js). Reiner Transport, die Spiellogik steckt in lockstep.js.
export const RELAY = 'brawl-relay.brawl-arena-game.workers.dev';
export const relayHttp = (p) => `https://${RELAY}${p}`;

// Schnellspiel: Raumcode für einen Modus holen (alle, die gleichzeitig suchen, landen im selben Raum)
export async function quickCode(mode, max) {
  const r = await fetch(relayHttp(`/quick?mode=${encodeURIComponent(mode)}&max=${max}`), { cache: 'no-store' });
  if (!r.ok) throw new Error('Server antwortet nicht');
  return r.json();
}
export async function relayOnline() {
  try { const r = await fetch(relayHttp('/health'), { cache: 'no-store' }); return r.ok; } catch { return false; }
}

export class RoomClient {
  constructor() { this.h = {}; this.ws = null; this.id = 0; this.host = 0; this.peers = new Map(); this.open = false; }
  on(ev, fn) { (this.h[ev] ||= []).push(fn); return this; }
  emit(ev, ...a) { for (const fn of this.h[ev] || []) fn(...a); }
  // Verbindet mit Raum <code>; löst nach dem Willkommen auf, lehnt ab bei voll/gesperrt/Zeitüberschreitung
  connect(code, name) {
    return new Promise((res, rej) => {
      let settled = false; const fail = (m) => { if (!settled) { settled = true; rej(new Error(m)); } };
      let ws; try { ws = new WebSocket(`wss://${RELAY}/room/${code}?name=${encodeURIComponent(name)}`); } catch (e) { fail('Verbindung nicht möglich'); return; }
      this.ws = ws; const to = setTimeout(() => { fail('Zeitüberschreitung'); try { ws.close(); } catch { /* */ } }, 9000);
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.r === 'welcome') {
          this.id = m.id; this.host = m.host; this.peers = new Map(m.peers.map((p) => [p.id, p.name])); this.open = true; clearTimeout(to);
          if (!settled) { settled = true; res(this); } return;
        }
        if (m.r === 'locked') return fail('Der Raum läuft schon');
        if (m.r === 'full') return fail('Der Raum ist voll');
        if (m.r === 'join') { this.peers.set(m.id, m.name); this.emit('join', m.id, m.name); return; }
        if (m.r === 'leave') { this.peers.delete(m.id); this.host = m.host; this.emit('leave', m.id, m.host); return; }
        if (m.f != null) this.emit('msg', m.f, m.d);
      };
      ws.onclose = () => { clearTimeout(to); const was = this.open; this.open = false; fail('Verbindung getrennt'); if (was) this.emit('close'); };
      ws.onerror = () => { fail('Verbindung fehlgeschlagen'); };
    });
  }
  get isHost() { return this.id === this.host; }
  send(obj) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  close() { this.open = false; try { this.ws?.close(); } catch { /* */ } }
}
