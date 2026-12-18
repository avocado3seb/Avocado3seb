# Vice City – PeerJS-Signalisierung (Cloudflare Worker)

Kleiner PeerJS-kompatibler Vermittlungsserver (Durable Object + WebSockets). Das Spiel verbindet sich damit statt mit dem öffentlichen PeerJS-Server.

Deploy (lokal, mit eigenem API-Token als Umgebungsvariable – **nie ins Repo committen**):

    cd peer-worker
    CLOUDFLARE_API_TOKEN=... npx wrangler deploy

Danach den Host in `src/netconfig.js` eintragen (oder per URL: `?peerhost=HOST&peerport=443&peerpath=/&peersecure=1`).
