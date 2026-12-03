// Persönliche Statistiken: Aufrufe, Ladezeiten, Top-Seiten, Kategorien, Tageszeiten.
import { h, icon, clear, fill } from '../lib/dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { t, formatNumber, formatMs, formatBytes, formatDate } from '../i18n.js';
import { skeleton, emptyState, toast, toastError, errorMessage, confirmDialog } from '../components/ui.js';
import { areaChart, columnChart, barList, donutChart } from '../lib/charts.js';
import { CATEGORY_SLOT } from '../shared/categories.js';

const RANGES = [7, 30, 90, 365];
const BUCKET_ORDER = ['lt200', 'lt500', 'lt1000', 'lt2000', 'lt5000', 'gte5000'];

const shortDate = (iso) => formatDate(new Date(`${iso}T12:00:00`).getTime(), { day: 'numeric', month: 'short' });
const longDate = (iso) => formatDate(new Date(`${iso}T12:00:00`).getTime(), { weekday: 'short', day: 'numeric', month: 'long' });

/** Karte mit Diagramm/Tabelle-Umschalter. */
function chartCard({ title, subtitle, chart, table, wide = false, id }) {
  let mode = 'chart';
  const body = h('div', { class: 'viz-body' }, chart());
  const seg = h('div', { class: 'segmented seg-sm', role: 'group', 'aria-label': t('stats.view') },
    ['chart', 'table'].map((m) => h('button', { type: 'button', 'aria-pressed': String(m === mode), onClick: () => {
      mode = m;
      for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.m === mode));
      clear(body).append(mode === 'chart' ? chart() : tableEl());
    }, 'data-m': m }, h('span', {}, t(`common.${m}`)))));
  const tableEl = () => {
    const { head, rows } = table();
    return h('div', { class: 'table-wrap viz-table' }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, head.map((c, i) => h('th', { scope: 'col', class: i ? 'num' : '' }, c)))),
      h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => (i ? h('td', { class: 'num' }, c) : h('th', { scope: 'row' }, c))))))));
  };
  return h('section', { class: ['card', 'glass', 'stat-card', wide && 'wide'], id },
    h('div', { class: 'card-head' }, h('div', {}, h('h2', { class: 'card-title' }, title), subtitle ? h('p', { class: 'muted small' }, subtitle) : null), seg),
    body);
}

export function mount(container) {
  let days = Number(localStorage.getItem('nexus.statsRange')) || 30;
  if (!RANGES.includes(days)) days = 30;
  let data = null;
  const dash = h('div', { class: 'stats-dash' });
  const seg = h('div', { class: 'segmented', role: 'group', 'aria-label': t('stats.range') },
    RANGES.map((d) => h('button', { type: 'button', 'data-d': d, 'aria-pressed': String(d === days), onClick: () => { days = d; localStorage.setItem('nexus.statsRange', String(d)); syncSeg(); load(); } }, t('stats.days', { n: d }))));
  const resetBtn = h('button', { class: 'btn btn-danger btn-sm', type: 'button', onClick: resetStats }, icon('trash-2', 16), t('stats.reset'));

  fill(container,
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, t('nav.stats')), h('p', {}, t('stats.lead'))),
      h('div', { class: 'page-actions' }, seg)),
    state.settings.privacy.collectStats ? null : h('div', { class: 'notice warn stats-off' }, icon('eye-off', 20), h('div', {}, t('stats.off'), ' ', h('a', { href: '/settings', 'data-link': true }, t('history.toSettings')))),
    dash,
    h('div', { class: 'stats-foot' }, h('span', { class: 'muted small' }, t('stats.privacyNote')), resetBtn));

  function syncSeg() {
    for (const b of seg.children) b.setAttribute('aria-pressed', String(Number(b.dataset.d) === days));
  }

  function kpi(label, value, sub, ic) {
    return h('div', { class: 'kpi glass' }, h('span', { class: 'kpi-ico' }, icon(ic, 18)), h('span', { class: 'kpi-label' }, label), h('b', { class: 'kpi-value' }, value), h('span', { class: 'kpi-sub' }, sub || ' '));
  }

  function paint() {
    const s = data;
    clear(dash);
    if (!s.totals.views) {
      dash.append(emptyState({ icon: 'bar-chart-2', title: t('stats.emptyTitle'), text: t('stats.emptyText', { n: days }), action: h('a', { class: 'btn btn-primary', href: '/browser', 'data-link': true }, t('home.openBrowser')) }));
      return;
    }
    const catLabel = (c) => t(`category.${c || 'other'}`);
    const busiestHour = s.hours.indexOf(Math.max(...s.hours));
    const topCat = s.categories[0];
    const busiestDay = s.daily.reduce((b, d) => (d.views > b.views ? d : b), s.daily[0]);

    dash.append(
      h('div', { class: 'kpi-grid' },
        kpi(t('stats.kpi.views'), formatNumber(s.totals.views), t('stats.kpi.viewsSub', { n: formatNumber(s.extra.activeDays) }), 'eye'),
        kpi(t('stats.kpi.domains'), formatNumber(s.totals.domains), t('stats.kpi.domainsSub'), 'globe'),
        kpi(t('stats.kpi.load'), formatMs(s.totals.avgMs), t('stats.kpi.loadSub', { p50: formatMs(s.totals.p50Ms), p95: formatMs(s.totals.p95Ms) }), 'zap'),
        kpi(t('stats.kpi.streak'), t('home.days', { n: s.streak }), t('stats.kpi.streakSub'), 'award'),
        kpi(t('stats.kpi.searches'), formatNumber(s.extra.searches), t('stats.kpi.searchesSub', { n: formatNumber(s.extra.favorites) }), 'search'),
        kpi(t('stats.kpi.data'), formatBytes(s.totals.bytes), t('stats.kpi.dataSub'), 'download')),
      h('p', { class: 'insight' }, icon('activity', 18), t('stats.insight', {
        hour: `${String(busiestHour).padStart(2, '0')}:00–${String((busiestHour + 1) % 24).padStart(2, '0')}:00`,
        day: longDate(busiestDay.date),
        category: topCat ? catLabel(topCat.category) : '–',
      })),
      h('div', { class: 'stats-grid' },
        chartCard({
          id: 'chart-daily', wide: true, title: t('stats.daily.title'), subtitle: t('stats.daily.sub', { n: days }),
          chart: () => areaChart({ points: s.daily.map((d) => ({ x: shortDate(d.date), y: d.views, label: longDate(d.date) })), unit: t('stats.unit.views'), ariaLabel: t('stats.daily.aria', { n: days }), xTicks: days <= 7 ? 7 : 6 }),
          table: () => ({ head: [t('stats.col.date'), t('stats.col.views'), t('stats.col.avgLoad')], rows: s.daily.filter((d) => d.views > 0).reverse().map((d) => [longDate(d.date), formatNumber(d.views), d.avgMs ? formatMs(d.avgMs) : '–']) }),
        }),
        chartCard({
          id: 'chart-top', title: t('stats.top.title'), subtitle: t('stats.top.sub'),
          chart: () => (s.topDomains.length
            ? barList({ ariaLabel: t('stats.top.title'), items: s.topDomains.map((d) => ({ label: d.label, sub: d.label === d.host ? '' : d.host, value: d.views, slot: CATEGORY_SLOT[d.category] || 1, tip: `${formatNumber(d.views)} ${t('stats.unit.views')} · Ø ${formatMs(d.avgMs)}` })) })
            : h('p', { class: 'muted' }, t('stats.noData'))),
          table: () => ({ head: [t('stats.col.site'), t('stats.col.views'), t('stats.col.avgLoad')], rows: s.topDomains.map((d) => [d.label, formatNumber(d.views), formatMs(d.avgMs)]) }),
        }),
        chartCard({
          id: 'chart-cat', title: t('stats.cat.title'), subtitle: t('stats.cat.sub'),
          chart: () => donutChart({ ariaLabel: t('stats.cat.title'), centerLabel: t('stats.unit.views'), items: s.categories.map((c) => ({ id: c.category, label: catLabel(c.category), value: c.views, slot: CATEGORY_SLOT[c.category] ?? 0 })) }),
          table: () => ({ head: [t('stats.col.category'), t('stats.col.views'), t('stats.col.share')], rows: s.categories.map((c) => [catLabel(c.category), formatNumber(c.views), `${formatNumber(Math.round((c.views / s.totals.views) * 1000) / 10)} %`]) }),
        }),
        chartCard({
          id: 'chart-load', title: t('stats.load.title'), subtitle: t('stats.load.sub'),
          chart: () => columnChart({ ariaLabel: t('stats.load.title'), slot: 3, labelEvery: 1, data: BUCKET_ORDER.map((id) => { const b = s.loadBuckets.find((x) => x.id === id); return { label: t(`stats.bucket.${id}`), value: b?.count || 0, tip: `${formatNumber(b?.count || 0)} ${t('stats.unit.views')}` }; }) }),
          table: () => ({ head: [t('stats.col.range'), t('stats.col.views')], rows: BUCKET_ORDER.map((id) => [t(`stats.bucket.${id}`), formatNumber(s.loadBuckets.find((x) => x.id === id)?.count || 0)]) }),
        }),
        chartCard({
          id: 'chart-hours', title: t('stats.hours.title'), subtitle: t('stats.hours.sub'),
          chart: () => columnChart({ ariaLabel: t('stats.hours.title'), slot: 7, labelEvery: 3, data: s.hours.map((n, hr) => ({ label: `${String(hr).padStart(2, '0')}`, value: n, tip: `${formatNumber(n)} ${t('stats.unit.views')} · ${String(hr).padStart(2, '0')}:00` })) }),
          table: () => ({ head: [t('stats.col.hour'), t('stats.col.views')], rows: s.hours.map((n, hr) => [`${String(hr).padStart(2, '0')}:00`, formatNumber(n)]).filter((r) => r[1] !== '0') }),
        })));
  }

  async function load() {
    dash.classList.toggle('refetch', !!data);
    if (!data) dash.append(h('div', { class: 'kpi-grid' }, Array.from({ length: 6 }, () => skeleton('100%', '110px', '18px'))), h('div', { class: 'stats-grid' }, skeleton('100%', '320px', '18px')));
    try {
      data = await api.get(`/stats?days=${days}&tz=${-new Date().getTimezoneOffset()}`);
      paint();
    } catch (e) {
      clear(dash).append(emptyState({ icon: 'alert-circle', title: errorMessage(e), action: h('button', { class: 'btn', type: 'button', onClick: load }, t('common.retry')) }));
    }
    dash.classList.remove('refetch');
  }

  async function resetStats() {
    if (!(await confirmDialog({ title: t('stats.reset'), message: t('stats.resetText'), confirmLabel: t('stats.resetConfirm'), danger: true }))) return;
    try {
      await api.delete('/stats');
      toast(t('history.cleared'));
      data = null;
      clear(dash);
      load();
    } catch (e) {
      toastError(e);
    }
  }

  load();
  return undefined;
}
