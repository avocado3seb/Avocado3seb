// Liefert das <script>-Tag mit Nonce für die Frame-Runtime.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME_SOURCE = fs.readFileSync(path.join(__dirname, 'runtime.client.js'), 'utf8');

const safeJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function runtimeScriptTag(nonce, config) {
  return `<script nonce="${nonce}">window.__NEXUS__=${safeJson(config)};${RUNTIME_SOURCE}</script>`;
}
