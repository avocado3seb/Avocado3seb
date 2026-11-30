// Adresse des Cloudflare-Workers (Konten, Cloud-Speicherstände, Mehrspieler-Relay). Ändert sich die workers.dev-Subdomain, ist das die EINZIGE Stelle im Code.
// Zum Testen ohne Neuaufbau: ?api=https://… (Konto/Cloud) bzw. ?relay=wss://… (Mehrspieler) in der Adresszeile.
export const WORKER_HOST = 'ecs-relay.entityavodb.workers.dev';
export const API_BASE = 'https://' + WORKER_HOST;
export const RELAY_BASE = 'wss://' + WORKER_HOST;
