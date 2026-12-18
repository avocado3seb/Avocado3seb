// Standard-Vermittlungsserver für den Mehrspielermodus (PeerJS-kompatibel, z. B. der Cloudflare-Worker aus /peer-worker).
// Leer lassen = öffentlicher PeerJS-Server. URL-Parameter (?peerhost=…) haben Vorrang.
export const PEER_DEFAULT = { host: 'vicecity-peer.brawl-arena-game.workers.dev', port: 443, path: '/', secure: true }; // Cloudflare-Worker aus /peer-worker
