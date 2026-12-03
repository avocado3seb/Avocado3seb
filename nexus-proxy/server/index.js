// Einstiegspunkt:  node server/index.js
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import { loadDotEnv, VERSION, EDITION } from './config.js';

loadDotEnv();
const { createApp } = await import('./app.js');
const { log } = await import('./lib/logger.js');

const ctx = createApp();
const { app, config } = ctx;

if (config.production && config.ephemeralSecret) {
  log.warn('NEXUS_SECRET ist nicht gesetzt (oder zu kurz): es wird ein temporärer Schlüssel verwendet. Proxy-Tickets verfallen bei jedem Neustart. Bitte NEXUS_SECRET mit 32+ Zeichen setzen.');
}
if (config.production && !config.publicUrl) {
  log.warn('NEXUS_PUBLIC_URL ist nicht gesetzt. Setze die öffentliche https-URL für die Origin-Prüfung.');
}
if (config.production && !config.operator.name) {
  log.warn('NEXUS_OPERATOR_* ist nicht gesetzt: Impressum und Datenschutzerklärung zeigen nur Platzhalterhinweise.');
}

const server = config.tls
  ? https.createServer({ key: fs.readFileSync(config.tls.key), cert: fs.readFileSync(config.tls.cert), minVersion: 'TLSv1.2' }, app)
  : http.createServer(app);
server.requestTimeout = 60_000;
server.headersTimeout = 20_000;
server.keepAliveTimeout = 65_000;
server.maxRequestsPerSocket = 0;

server.listen(config.port, config.host, () => {
  log.info(`NEXUS PROXY ${VERSION} ${EDITION} läuft`, { url: `${config.tls ? 'https' : 'http'}://${config.host}:${config.port}`, env: config.env });
});

ctx.runHousekeeping();
const hk = setInterval(() => ctx.runHousekeeping(), 3600_000);
hk.unref();

let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  log.info(`${signal} empfangen – fahre herunter`);
  server.close(() => {
    ctx.stop();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (e) => log.error('unhandledRejection', { msg: String(e?.message || e) }));
