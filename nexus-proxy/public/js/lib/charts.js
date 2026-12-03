// Handgeschriebene SVG-Diagramme (keine Bibliothek, kein innerHTML).
// Farben kommen ausschließlich aus CSS-Klassen (.viz-*), die die validierte Palette in views.css definieren.
// Jedes Diagramm: Hover-/Fokus-Tooltip (Werte zuerst), Tastaturbedienung, Direktlabel für Extremwerte und
// eine Tabellenansicht (im Aufrufer), damit keine Information nur über Farbe oder Hover erreichbar ist.
import { h, svgEl } from './dom.js';
import { formatNumber } from '../i18n.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Rundet ein Maximum auf eine "schöne" Zahl (1, 2, 5 × 10^n). */
export function niceMax(max) {
  if (max <= 4) return Math.max(1, Math.ceil(max));
  const pow = 10 ** Math.floor(Math.log10(max));
  const f = max / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * pow;
}

export function ticksFor(max) {
  const top = niceMax(max);
  const count = top <= 4 ? top : 4;
  return Array.from({ length: count + 1 }, (_, i) => (top / count) * i);
}

export const compact = (n) => (n >= 10000 ? `${formatNumber(Math.round(n / 1000))}K` : formatNumber(n));

// ── Tooltip ────────────────────────────────────────────────────────────
function makeTooltip(host) {
  const el = h('div', { class: 'viz-tip', role: 'tooltip', hidden: true });
  host.append(el);
  return {
    show(x, y, { value, label, key }) {
      el.replaceChildren(
        h('div', { class: 'viz-tip-value' }, key ? h('i', { class: `viz-key ${key}` }) : null, value),
        h('div', { class: 'viz-tip-label' }, label));
      el.hidden = false;
      const w = el.offsetWidth;
      const hostW = host.clientWidth;
      el.style.left = `${clamp(x - w / 2, 4, hostW - w - 4)}px`;
      el.style.top = `${Math.max(4, y - el.offsetHeight - 12)}px`;
    },
    hide() { el.hidden = true; },
  };
}

/** Ruft fn(width) auf, sobald der Container gemessen ist und bei jeder Größenänderung. */
function responsive(host, fn) {
  let last = 0;
  const run = () => {
    const w = Math.floor(host.clientWidth);
    if (w && w !== last) {
      last = w;
      fn(w);
    }
  };
  if (typeof ResizeObserver !== 'undefined') {
    let raf = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(run);
    }).observe(host);
  }
  queueMicrotask(run);
  setTimeout(run, 60);
}

// ── Mini-Verlauf ───────────────────────────────────────────────────────
export function sparkline(values, { label = '', height = 56 } = {}) {
  const w = 240;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => [i * step, height - 6 - (v / max) * (height - 16)]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return svgEl('svg', { class: 'spark', viewBox: `-6 0 ${w + 12} ${height}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `${label}: ${values.join(', ')}` },
    svgEl('path', { class: 'viz-area viz-fill-1', d: `${d} L${w} ${height} L0 ${height} Z` }),
    svgEl('path', { class: 'viz-line viz-stroke-1', d }),
    svgEl('circle', { class: 'viz-dot viz-fill-1', cx: lx, cy: ly, r: 4 }));
}

// ── Flächen-/Liniendiagramm (eine Serie) ───────────────────────────────
/**
 * @param {{points:Array<{x:string, y:number, label:string}>, unit?:string, ariaLabel:string, slot?:number, height?:number, xTicks?:number}} o
 */
export function areaChart({ points, ariaLabel, unit = '', slot = 1, height = 250, xTicks = 6 }) {
  const host = h('div', { class: 'viz viz-area-chart' });
  const tip = makeTooltip(host);
  const M = { t: 18, r: 22, b: 30, l: 40 };
  let index = -1;
  let layout = null;
  const svgHost = h('div', { class: 'viz-svg', tabindex: 0, role: 'group', 'aria-label': ariaLabel });
  host.prepend(svgHost);

  function draw(width) {
    const W = width;
    const innerW = Math.max(10, W - M.l - M.r);
    const innerH = height - M.t - M.b;
    const max = Math.max(1, ...points.map((p) => p.y));
    const ticks = ticksFor(max);
    const top = ticks[ticks.length - 1];
    const X = (i) => M.l + (points.length > 1 ? (i / (points.length - 1)) * innerW : innerW / 2);
    const Y = (v) => M.t + innerH - (v / top) * innerH;
    layout = { X, Y, W };
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ');
    const area = `${line} L${X(points.length - 1).toFixed(1)} ${Y(0)} L${X(0).toFixed(1)} ${Y(0)} Z`;
    const every = Math.max(1, Math.ceil(points.length / (W < 520 ? Math.min(xTicks, 3) : xTicks)));
    const peakIdx = points.reduce((b, p, i) => (p.y > points[b].y ? i : b), 0);
    const svg = svgEl('svg', { width: W, height, viewBox: `0 0 ${W} ${height}`, 'aria-hidden': 'true', focusable: 'false' },
      ...ticks.map((v) => svgEl('g', {},
        svgEl('line', { class: 'viz-grid', x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v) }),
        svgEl('text', { class: 'viz-axis', x: M.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, compact(v)))),
      ...points.map((p, i) => (i % every === 0 || i === points.length - 1) && (points.length - 1 - i === 0 || points.length - 1 - i >= every * 0.6)
        ? svgEl('text', { class: 'viz-axis', x: X(i), y: height - 8, 'text-anchor': i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle' }, p.x) : null),
      svgEl('path', { class: `viz-area viz-fill-${slot}`, d: area }),
      svgEl('path', { class: `viz-line viz-stroke-${slot}`, d: line }),
      // Extremwert und Endpunkt direkt beschriften
      points[peakIdx].y > 0 && peakIdx !== points.length - 1 ? svgEl('g', {},
        svgEl('circle', { class: `viz-dot viz-fill-${slot}`, cx: X(peakIdx), cy: Y(points[peakIdx].y), r: 4 }),
        svgEl('text', { class: 'viz-label', x: clamp(X(peakIdx), M.l + 14, W - M.r - 14), y: Y(points[peakIdx].y) - 10, 'text-anchor': 'middle' }, formatNumber(points[peakIdx].y))) : null,
      svgEl('circle', { class: `viz-dot viz-fill-${slot}`, cx: X(points.length - 1), cy: Y(points[points.length - 1].y), r: 4 }),
      svgEl('text', { class: 'viz-label', x: W - M.r, y: Y(points[points.length - 1].y) - 10, 'text-anchor': 'end' }, formatNumber(points[points.length - 1].y)),
      svgEl('line', { class: 'viz-cross', x1: 0, x2: 0, y1: M.t, y2: M.t + innerH, visibility: 'hidden' }),
      svgEl('circle', { class: `viz-dot viz-hover viz-fill-${slot}`, r: 5, visibility: 'hidden' }));
    svgHost.replaceChildren(svg);
    if (index >= 0) focusIndex(index, false);
  }

  function focusIndex(i, show = true) {
    index = clamp(i, 0, points.length - 1);
    const svg = svgHost.querySelector('svg');
    if (!svg || !layout) return;
    const cross = svg.querySelector('.viz-cross');
    const dot = svg.querySelector('.viz-hover');
    const p = points[index];
    const x = layout.X(index);
    const y = layout.Y(p.y);
    cross.setAttribute('x1', x);
    cross.setAttribute('x2', x);
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    dot.setAttribute('visibility', 'visible');
    if (show) tip.show(x, y, { value: `${formatNumber(p.y)}${unit ? ` ${unit}` : ''}`, label: p.label, key: `viz-stroke-${slot}` });
  }
  const clear = () => {
    index = -1;
    svgHost.querySelector('.viz-cross')?.setAttribute('visibility', 'hidden');
    svgHost.querySelector('.viz-hover')?.setAttribute('visibility', 'hidden');
    tip.hide();
  };
  svgHost.addEventListener('pointermove', (e) => {
    if (!layout) return;
    const rect = svgHost.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const i = Math.round(((x - M.l) / (layout.W - M.l - M.r)) * (points.length - 1));
    focusIndex(i);
  });
  svgHost.addEventListener('pointerleave', clear);
  svgHost.addEventListener('blur', clear);
  svgHost.addEventListener('focus', () => focusIndex(index < 0 ? points.length - 1 : index));
  svgHost.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      focusIndex((index < 0 ? points.length - 1 : index) + (e.key === 'ArrowRight' ? 1 : -1));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusIndex(e.key === 'Home' ? 0 : points.length - 1);
    } else if (e.key === 'Escape') clear();
  });
  responsive(host, draw);
  return host;
}

// ── Säulendiagramm (Histogramm / Tageszeiten) ──────────────────────────
/**
 * @param {{data:Array<{label:string, value:number, tip:string}>, ariaLabel:string, slot?:number, height?:number, labelEvery?:number, highlight?:number}} o
 */
/** Grobe Breite der längsten Achsenbeschriftung in px (damit Beschriftungen nie überlappen). */
const labelWidth = (data) => Math.max(...data.map((d) => String(d.label).length)) * 6.6 + 10;

export function columnChart({ data, ariaLabel, slot = 1, height = 220, labelEvery = 1 }) {
  const host = h('div', { class: 'viz viz-columns' });
  const tip = makeTooltip(host);
  const M = { t: 22, r: 10, b: 28, l: 38 };
  const svgHost = h('div', { class: 'viz-svg', role: 'group', 'aria-label': ariaLabel });
  host.prepend(svgHost);
  let hit = -1;

  function draw(W) {
    const innerW = Math.max(10, W - M.l - M.r);
    const innerH = height - M.t - M.b;
    const max = Math.max(1, ...data.map((d) => d.value));
    const ticks = ticksFor(max);
    const top = ticks[ticks.length - 1];
    const band = innerW / data.length;
    const bw = Math.min(24, Math.max(4, band - 2 - Math.min(6, band * 0.2)));
    const Y = (v) => M.t + innerH - (v / top) * innerH;
    const peak = data.reduce((b, d, i) => (d.value > data[b].value ? i : b), 0);
    const bars = data.map((d, i) => {
      const cx = M.l + band * i + band / 2;
      const bh = Math.max(d.value > 0 ? 2 : 0, (d.value / top) * innerH);
      const r = Math.min(4, bw / 2, bh);
      const x = cx - bw / 2;
      const y = M.t + innerH - bh;
      const path = bh <= 0 ? '' : `M${x} ${M.t + innerH} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + bw - r} Q${x + bw} ${y} ${x + bw} ${y + r} V${M.t + innerH} Z`;
      const g = svgEl('g', { class: 'viz-col', tabindex: 0, role: 'img', 'aria-label': d.tip, 'data-i': i },
        svgEl('rect', { class: 'viz-hit', x: M.l + band * i, y: M.t, width: band, height: innerH + 4 }),
        path ? svgEl('path', { class: `viz-bar viz-fill-${slot}`, d: path }) : null);
      const show = () => {
        hit = i;
        tip.show(cx, y, { value: d.tip, label: d.label, key: `viz-fill-${slot}` });
      };
      g.addEventListener('pointerenter', show);
      g.addEventListener('focus', show);
      g.addEventListener('pointerleave', () => tip.hide());
      g.addEventListener('blur', () => tip.hide());
      return g;
    });
    const svg = svgEl('svg', { width: W, height, viewBox: `0 0 ${W} ${height}`, focusable: 'false' },
      ...ticks.map((v) => svgEl('g', {},
        svgEl('line', { class: 'viz-grid', x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v) }),
        svgEl('text', { class: 'viz-axis', x: M.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, compact(v)))),
      ...bars,
      ...data.map((d, i) => (i % Math.max(labelEvery, Math.ceil(labelWidth(data) / band)) === 0 ? svgEl('text', { class: 'viz-axis', x: M.l + band * i + band / 2, y: height - 8, 'text-anchor': 'middle' }, d.label) : null)),
      data[peak].value > 0 ? svgEl('text', { class: 'viz-label', x: M.l + band * peak + band / 2, y: Y(data[peak].value) - 7, 'text-anchor': 'middle' }, formatNumber(data[peak].value)) : null);
    svgHost.replaceChildren(svg);
    void hit;
  }
  responsive(host, draw);
  return host;
}

// ── Balkenliste (horizontale Balken, Wert an der Spitze) ───────────────
/**
 * @param {{items:Array<{label:string, sub?:string, value:number, tip:string, slot?:number}>, ariaLabel:string, format?:(n:number)=>string}} o
 */
export function barList({ items, ariaLabel, format = (n) => formatNumber(n) }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const host = h('div', { class: 'viz viz-bars', role: 'list', 'aria-label': ariaLabel });
  const tip = makeTooltip(host);
  for (const it of items) {
    const pct = Math.max(2, (it.value / max) * 100);
    const row = h('div', { class: 'viz-row', role: 'listitem', tabindex: 0, 'aria-label': it.tip },
      h('div', { class: 'viz-row-label' }, h('span', { class: 'truncate' }, it.label), it.sub ? h('small', { class: 'truncate' }, it.sub) : null),
      h('div', { class: 'viz-row-track' }, h('span', { class: `viz-row-bar viz-bg-${it.slot ?? 1}`, style: { width: `${pct}%` } }), h('b', { class: 'viz-row-value' }, format(it.value))));
    const show = () => {
      const r = row.getBoundingClientRect();
      const hr = host.getBoundingClientRect();
      tip.show(clamp(r.left - hr.left + (r.width * Math.min(pct, 100)) / 200 + r.width * 0.25, 20, hr.width - 20), r.top - hr.top, { value: it.tip, label: it.label, key: `viz-bg-${it.slot ?? 1}` });
    };
    row.addEventListener('pointerenter', show);
    row.addEventListener('focus', show);
    row.addEventListener('pointerleave', () => tip.hide());
    row.addEventListener('blur', () => tip.hide());
    host.append(row);
  }
  return host;
}

// ── Ringdiagramm mit Legende ───────────────────────────────────────────
/**
 * @param {{items:Array<{id:string,label:string,value:number,slot:number}>, centerLabel:string, ariaLabel:string}} o
 */
export function donutChart({ items, centerLabel, ariaLabel, size = 190 }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const host = h('div', { class: 'viz viz-donut' });
  const tip = makeTooltip(host);
  const R = size / 2 - 14;
  const C = size / 2;
  const sw = 26;
  let angle = -Math.PI / 2;
  const gapAngle = items.length > 1 ? (2.4 / R) : 0; // ≈ 2 px Lücke in Oberflächenfarbe
  const arcs = items.map((it) => {
    const span = (it.value / total) * Math.PI * 2;
    const a0 = angle + gapAngle / 2;
    const a1 = angle + span - gapAngle / 2;
    angle += span;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a) => [C + R * Math.cos(a), C + R * Math.sin(a)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    const d = span >= Math.PI * 2 - 0.001 ? `M${C} ${C - R} A${R} ${R} 0 1 1 ${C - 0.01} ${C - R}` : `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    const mid = (a0 + a1) / 2;
    return { it, d, mid };
  });
  const pctText = (v) => `${formatNumber(Math.round((v / total) * 1000) / 10)} %`;
  const slices = arcs.map(({ it, d, mid }) => {
    const path = svgEl('path', { class: `viz-slice ${it.slot ? `viz-stroke-${it.slot}` : 'viz-stroke-other'}`, d, 'stroke-width': sw, fill: 'none', tabindex: 0, role: 'img', 'aria-label': `${it.label}: ${formatNumber(it.value)} (${pctText(it.value)})` });
    const show = () => {
      path.classList.add('hot');
      tip.show(C + (R + 4) * Math.cos(mid), C + (R + 4) * Math.sin(mid), { value: `${formatNumber(it.value)} · ${pctText(it.value)}`, label: it.label, key: it.slot ? `viz-bg-${it.slot}` : 'viz-bg-other' });
    };
    const hide = () => {
      path.classList.remove('hot');
      tip.hide();
    };
    path.addEventListener('pointerenter', show);
    path.addEventListener('focus', show);
    path.addEventListener('pointerleave', hide);
    path.addEventListener('blur', hide);
    return path;
  });
  const svg = svgEl('svg', { class: 'viz-donut-svg', width: size, height: size, viewBox: `0 0 ${size} ${size}`, focusable: 'false' },
    svgEl('circle', { class: 'viz-donut-track', cx: C, cy: C, r: R, fill: 'none', 'stroke-width': sw }),
    ...slices,
    svgEl('text', { class: 'viz-center-value', x: C, y: C + 4, 'text-anchor': 'middle' }, formatNumber(total)),
    svgEl('text', { class: 'viz-center-label', x: C, y: C + 24, 'text-anchor': 'middle' }, centerLabel));
  const legend = h('ul', { class: 'viz-legend' }, items.map((it) => h('li', {},
    h('i', { class: `viz-key viz-bg-${it.slot || 'other'}` }), h('span', { class: 'viz-legend-name' }, it.label), h('b', {}, pctText(it.value)))));
  host.prepend(h('div', { class: 'viz-donut-body', role: 'group', 'aria-label': ariaLabel }, h('div', { class: 'viz-donut-fig' }, svg), legend));
  return host;
}
