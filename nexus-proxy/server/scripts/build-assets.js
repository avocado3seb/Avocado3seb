#!/usr/bin/env node
// Entwicklungswerkzeug: erzeugt public/js/lib/icons.js aus dem Feather-Icon-Set (MIT-Lizenz).
// Das Ergebnis wird eingecheckt – zur Laufzeit wird "feather-icons" nicht benötigt.
//   npm run icons
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT_DIR } from '../config.js';

const require = createRequire(import.meta.url);
const feather = JSON.parse(fs.readFileSync(require.resolve('feather-icons/dist/icons.json'), 'utf8'));

const USED = [
  'home', 'globe', 'star', 'bookmark', 'clock', 'bar-chart-2', 'settings', 'user', 'log-out', 'log-in', 'search', 'plus', 'x',
  'arrow-left', 'arrow-right', 'arrow-up', 'arrow-down', 'rotate-cw', 'chevron-down', 'chevron-right', 'chevron-left', 'chevron-up',
  'trash-2', 'edit-2', 'check', 'menu', 'more-horizontal', 'more-vertical', 'shield', 'lock', 'unlock', 'zap', 'eye', 'eye-off', 'moon', 'sun',
  'monitor', 'external-link', 'link', 'folder', 'tag', 'grid', 'list', 'download', 'upload', 'camera', 'image', 'mail',
  'message-circle', 'help-circle', 'book-open', 'info', 'alert-triangle', 'alert-circle', 'check-circle', 'x-circle', 'refresh-cw',
  'copy', 'filter', 'award', 'activity', 'trending-up', 'layers', 'cpu', 'database', 'users', 'key', 'smartphone', 'send', 'heart',
  'thumbs-up', 'wifi', 'tool', 'server', 'file-text', 'compass', 'command', 'sliders', 'move', 'maximize-2', 'sidebar', 'type',
  'life-buoy', 'loader', 'shield-off', 'power', 'clipboard', 'target', 'code', 'terminal', 'share-2', 'smile', 'frown', 'meh', 'calendar', 'inbox', 'user-x', 'user-check',
];

const SHAPES = new Set(['path', 'circle', 'line', 'polyline', 'polygon', 'rect', 'ellipse']);
function parseShapes(markup) {
  const out = [];
  const re = /<(\w+)((?:\s+[\w-]+="[^"]*")*)\s*\/?>(?:<\/\1>)?/g;
  let m;
  while ((m = re.exec(markup))) {
    if (!SHAPES.has(m[1])) throw new Error(`Unerwartetes Element ${m[1]}`);
    const attrs = {};
    for (const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    out.push([m[1], attrs]);
  }
  return out;
}

const icons = {};
for (const name of USED) {
  if (!feather[name]) throw new Error(`Icon fehlt im Feather-Set: ${name}`);
  icons[name] = parseShapes(feather[name]);
}

const body = `// GENERIERT von server/scripts/build-assets.js – nicht von Hand ändern.
// Icons: Feather (https://feathericons.com), MIT-Lizenz, Copyright (c) 2013-2023 Cole Bemis.
// Format: Name → Liste von [Element, Attribute]; wird per createElementNS gebaut (kein innerHTML).
export const ICONS = ${JSON.stringify(icons)};
`;
fs.writeFileSync(path.join(ROOT_DIR, 'public/js/lib/icons.js'), body);
console.log(`${USED.length} Icons geschrieben (${(body.length / 1024).toFixed(1)} KB).`);
