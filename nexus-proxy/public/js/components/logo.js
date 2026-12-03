// NEXUS-Logo: Sechseck mit "N" aus verbundenen Knoten (Netzwerk-Motiv).
import { h, svgEl } from '../lib/dom.js';

let counter = 0;

export function logoMark(size = 40) {
  const id = `nxg${++counter}`;
  const svg = svgEl('svg', { viewBox: '0 0 64 64', width: size, height: size, role: 'img', 'aria-label': 'NEXUS PROXY' },
    svgEl('defs', {},
      svgEl('linearGradient', { id: `${id}a`, x1: '8', y1: '4', x2: '56', y2: '60', gradientUnits: 'userSpaceOnUse' },
        svgEl('stop', { offset: '0', 'stop-color': '#c4b5fd' }),
        svgEl('stop', { offset: '0.5', 'stop-color': '#8b5cf6' }),
        svgEl('stop', { offset: '1', 'stop-color': '#3b82f6' })),
      svgEl('linearGradient', { id: `${id}b`, x1: '0', y1: '0', x2: '1', y2: '1' },
        svgEl('stop', { offset: '0', 'stop-color': '#8b5cf6', 'stop-opacity': '0.32' }),
        svgEl('stop', { offset: '1', 'stop-color': '#3b82f6', 'stop-opacity': '0.08' }))),
    svgEl('polygon', { points: '32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5', fill: `url(#${id}b)`, stroke: `url(#${id}a)`, 'stroke-width': '2.6', 'stroke-linejoin': 'round' }),
    svgEl('path', { d: 'M21 45V20L43 45V20', fill: 'none', stroke: `url(#${id}a)`, 'stroke-width': '4.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    ...[[21, 20], [21, 45], [43, 20], [43, 45]].map(([cx, cy]) => svgEl('circle', { cx, cy, r: '4', fill: '#0b0b22', stroke: '#e9e3ff', 'stroke-width': '2.2' })));
  return svg;
}

/** Logo mit Wortmarke; als Link zur Startseite (data-link). */
export function logo({ size = 40, href = '/', compact = false } = {}) {
  return h('a', { class: 'logo', href, 'data-link': true, 'aria-label': 'NEXUS PROXY' },
    logoMark(size),
    compact ? null : h('span', { class: 'wordmark' }, 'NEXUS', h('small', {}, 'PROXY')));
}
