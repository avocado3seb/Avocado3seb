// Deployt den Brawl-Arena-Relay per Cloudflare-API (ohne wrangler).
// Benötigt die Umgebungsvariablen CF_API_TOKEN (Berechtigung „Workers Scripts: Edit“) und CF_ACCOUNT_ID – niemals ins Repo schreiben!
//   CF_API_TOKEN=… CF_ACCOUNT_ID=… node brawl/cloudflare/deploy.mjs [workerName] [subdomain-falls-noch-keine-existiert]
import { readFileSync } from 'fs';
const T = process.env.CF_API_TOKEN, A = process.env.CF_ACCOUNT_ID, NAME = process.argv[2] || 'brawl-relay', WANT_SUB = process.argv[3];
if (!T || !A) { console.error('CF_API_TOKEN und CF_ACCOUNT_ID setzen'); process.exit(1); }
const api = (p, o = {}) => fetch('https://api.cloudflare.com/client/v4' + p, { ...o, headers: { authorization: 'Bearer ' + T, ...(o.headers || {}) } }).then((r) => r.json());
let sd = await api(`/accounts/${A}/workers/subdomain`);
if (!sd.success && WANT_SUB) { sd = await api(`/accounts/${A}/workers/subdomain`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subdomain: WANT_SUB }) }); if (!sd.success) { console.error('Subdomain nicht anlegbar:', JSON.stringify(sd.errors)); process.exit(1); } }
if (!sd.success) { console.error('Keine workers.dev-Subdomain. Als 2. Parameter einen Namen übergeben.'); process.exit(1); }
const code = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const base = { main_module: 'worker.js', compatibility_date: '2025-01-01', bindings: [{ type: 'durable_object_namespace', name: 'ROOM', class_name: 'Room' }, { type: 'durable_object_namespace', name: 'MATCH', class_name: 'Matchmaker' }] };
const attempts = [{ new_tag: 'v1', new_sqlite_classes: ['Room', 'Matchmaker'] }, undefined];
let r;
for (const mig of attempts) {
  const fd = new FormData(); fd.append('metadata', new Blob([JSON.stringify({ ...base, ...(mig ? { migrations: mig } : {}) })], { type: 'application/json' }));
  fd.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
  r = await api(`/accounts/${A}/workers/scripts/${NAME}`, { method: 'PUT', body: fd }); if (r.success) break;
  console.error('Versuch fehlgeschlagen:', JSON.stringify(r.errors).slice(0, 300));
}
if (!r.success) { console.error('Upload fehlgeschlagen'); process.exit(1); }
const s = await api(`/accounts/${A}/workers/scripts/${NAME}/subdomain`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: true, previews_enabled: false }) });
console.log('Deployt:', `https://${NAME}.${sd.result.subdomain}.workers.dev`, s.success ? '(workers.dev aktiv)' : JSON.stringify(s.errors));
