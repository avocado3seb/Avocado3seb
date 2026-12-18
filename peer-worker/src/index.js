// PeerJS-kompatibler Signalisierungs-Server für Cloudflare Workers (Durable Object + WebSockets).
// Verbindungsdaten laufen weiterhin direkt per WebRTC zwischen den Spielern – dieser Server vermittelt nur den Verbindungsaufbau.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, OPTIONS' };
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (url.pathname.endsWith('/peerjs/id')) return new Response(rid(), { headers: { ...CORS, 'content-type': 'text/html' } });
    if (url.pathname.endsWith('/peerjs') && req.headers.get('Upgrade') === 'websocket') {
      const stub = env.HUB.get(env.HUB.idFromName('hub'));
      return stub.fetch(req);
    }
    if (url.pathname === '/' || url.pathname.endsWith('/peerjs')) return new Response(JSON.stringify({ name: 'Vice City PeerJS signaling', ok: true }), { headers: { ...CORS, 'content-type': 'application/json' } });
    return new Response('Not found', { status: 404, headers: CORS });
  },
};

export class Hub {
  constructor(state) { this.state = state; }
  peers() { return this.state.getWebSockets().map((ws) => ({ ws, id: ws.deserializeAttachment()?.id })).filter((p) => p.id); }
  async fetch(req) {
    const url = new URL(req.url);
    const id = (url.searchParams.get('id') || '').slice(0, 64), token = url.searchParams.get('token') || '';
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    if (!id) { server.send(JSON.stringify({ type: 'ERROR', payload: { msg: 'No id' } })); server.close(1008, 'no id'); return new Response(null, { status: 101, webSocket: client }); }
    const old = this.peers().find((p) => p.id === id);
    if (old) {
      // Gleiche ID mit gleichem Token = Wiederverbindung, sonst belegt
      if ((old.ws.deserializeAttachment()?.token || '') !== token) { server.send(JSON.stringify({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } })); server.close(1008, 'ID taken'); return new Response(null, { status: 101, webSocket: client }); }
      try { old.ws.close(1000, 'replaced'); } catch (e) { /* ignore */ }
    }
    server.serializeAttachment({ id, token });
    server.send(JSON.stringify({ type: 'OPEN' }));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, data) {
    let m; try { m = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data)); } catch (e) { return; }
    const me = ws.deserializeAttachment()?.id; if (!me || !m || !m.type) return;
    if (m.type === 'HEARTBEAT') return;
    if (!m.dst) return;
    const dst = this.peers().find((p) => p.id === m.dst);
    if (dst) { try { dst.ws.send(JSON.stringify({ ...m, src: me })); } catch (e) { /* ignore */ } }
    else if (m.type === 'OFFER' || m.type === 'ANSWER' || m.type === 'CANDIDATE') ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst }));
  }
  webSocketClose(ws) { try { ws.close(); } catch (e) { /* ignore */ } }
  webSocketError(ws) { try { ws.close(); } catch (e) { /* ignore */ } }
}
