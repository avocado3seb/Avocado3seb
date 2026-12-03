// Verlauf: besuchte Seiten (nach Tagen gruppiert, durchsuchbar) und Suchverlauf.
import { h, icon, clear, fill, debounce } from '../lib/dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { t, formatDate } from '../i18n.js';
import { siteIcon, skeleton, emptyState, openMenu, toast, toastError, errorMessage, confirmDialog } from '../components/ui.js';
import { browserHref } from '../lib/navigate.js';
import { hostLabel } from '../shared/omnibox.js';
import { navigate } from '../router.js';

const dayKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const dayLabel = (ts) => {
  const today = dayKey(Date.now());
  if (dayKey(ts) === today) return t('common.today');
  if (dayKey(ts) === dayKey(Date.now() - 86_400_000)) return t('common.yesterday');
  return formatDate(ts, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const timeLabel = (ts) => formatDate(ts, { timeStyle: 'short' });

export function mount(container) {
  let tab = 'pages'; // 'pages' | 'searches'
  let query = '';
  let pages = [];
  let hasMore = false;
  let searches = [];
  const body = h('div', {});
  const search = h('input', { class: 'input', type: 'search', placeholder: t('history.search'), 'aria-label': t('history.search'), maxlength: 100 });
  const seg = h('div', { class: 'segmented', role: 'tablist' }, ['pages', 'searches'].map((k) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), 'data-k': k, onClick: () => { tab = k; syncTabs(); load(true); } }, t(`history.tab.${k}`))));
  const clearBtn = h('button', { class: 'btn btn-danger', type: 'button' }, icon('trash-2', 18), t('history.clear'));

  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.history')), h('p', {}, t('history.lead'))), h('div', { class: 'page-actions' }, clearBtn)),
    h('div', { class: 'toolbar-row' }, seg, h('div', { class: 'toolbar-fields grow' }, search)),
    body);

  function syncTabs() {
    for (const b of seg.children) b.setAttribute('aria-selected', String(b.dataset.k === tab));
    search.placeholder = t(tab === 'pages' ? 'history.search' : 'history.searchSearches');
    search.setAttribute('aria-label', search.placeholder);
  }

  const offNotice = () => {
    const p = state.settings.privacy;
    const off = tab === 'pages' ? !p.saveHistory : !p.saveSearches;
    return off ? h('div', { class: 'notice warn' }, icon('eye-off', 20), h('div', {}, t(tab === 'pages' ? 'history.offPages' : 'history.offSearches'), ' ', h('a', { href: '/settings', 'data-link': true }, t('history.toSettings')))) : null;
  };

  function renderPages() {
    fill(clear(body), offNotice());
    if (!pages.length) {
      body.append(query
        ? emptyState({ icon: 'search', title: t('history.noMatch'), text: t('common.noResults', { q: query }) })
        : emptyState({ icon: 'clock', title: t('history.emptyTitle'), text: t('history.emptyText'), action: h('a', { class: 'btn btn-primary', href: '/browser', 'data-link': true }, t('home.openBrowser')) }));
      return;
    }
    let last = '';
    const wrap = h('div', { class: 'stack-l' });
    let group = null;
    for (const it of pages) {
      const k = dayKey(it.visitedAt);
      if (k !== last) {
        last = k;
        group = h('section', { class: 'hist-group glass' }, h('h2', { class: 'hist-day' }, dayLabel(it.visitedAt)), h('div', { class: 'list' }));
        wrap.append(group);
      }
      const del = h('button', { class: 'btn btn-ghost btn-icon btn-sm', type: 'button', 'aria-label': t('history.remove'), title: t('history.remove'), onClick: async () => {
        try {
          await api.delete(`/history/${it.id}`);
          pages = pages.filter((x) => x.id !== it.id);
          renderPages();
        } catch (e) { toastError(e); }
      } }, icon('x', 18));
      group.lastChild.append(h('div', { class: 'list-row' },
        h('span', { class: 'hist-time faint' }, timeLabel(it.visitedAt)),
        h('a', { class: 'hist-link', href: browserHref(it.url), 'data-link': true },
          siteIcon(it.title || it.host, it.host, 34),
          h('div', { class: 'grow' }, h('div', { class: 'title truncate' }, it.title || hostLabel(it.url)), h('div', { class: 'sub truncate' }, it.url.replace(/^https?:\/\//, '')))),
        del));
    }
    body.append(wrap);
    if (hasMore) body.append(h('div', { class: 'center more-row' }, h('button', { class: 'btn', type: 'button', onClick: () => load(false) }, t('history.loadMore'))));
  }

  function renderSearches() {
    fill(clear(body), offNotice());
    if (!searches.length) {
      body.append(query
        ? emptyState({ icon: 'search', title: t('history.noMatch'), text: t('common.noResults', { q: query }) })
        : emptyState({ icon: 'search', title: t('history.noSearches'), text: t('history.noSearchesText') }));
      return;
    }
    body.append(h('section', { class: 'hist-group glass' }, h('div', { class: 'list' }, searches.map((s) => h('div', { class: 'list-row' },
      h('span', { class: 'omni-ico' }, icon('search', 16)),
      h('a', { class: 'hist-link', href: `/?q=${encodeURIComponent(s.query)}`, onClick: (e) => { e.preventDefault(); searchAgain(s.query); } }, h('div', { class: 'grow' }, h('div', { class: 'title truncate' }, s.query), h('div', { class: 'sub' }, formatDate(s.searchedAt)))),
      h('button', { class: 'btn btn-ghost btn-icon btn-sm', type: 'button', 'aria-label': t('history.remove'), title: t('history.remove'), onClick: async () => {
        try {
          await api.delete(`/searches/${s.id}`);
          searches = searches.filter((x) => x.id !== s.id);
          renderSearches();
        } catch (e) { toastError(e); }
      } }, icon('x', 18)))))));
  }

  async function searchAgain(q) {
    const { resolveInput } = await import('../lib/navigate.js');
    const r = await resolveInput(q, { record: false });
    if (r) navigate(browserHref(r.url));
  }

  async function load(reset) {
    if (reset) {
      clear(body).append(...Array.from({ length: 5 }, () => skeleton('100%', '56px', '14px')));
      pages = tab === 'pages' ? [] : pages;
    }
    try {
      if (tab === 'pages') {
        const before = !reset && pages.length ? pages[pages.length - 1].visitedAt : undefined;
        const res = await api.get(`/history?limit=100${query ? `&q=${encodeURIComponent(query)}` : ''}${before ? `&before=${before}` : ''}`);
        pages = reset ? res.items : pages.concat(res.items);
        hasMore = res.hasMore;
        renderPages();
      } else {
        searches = (await api.get(`/searches?limit=50${query ? `&q=${encodeURIComponent(query)}` : ''}`)).items;
        renderSearches();
      }
    } catch (e) {
      clear(body).append(emptyState({ icon: 'alert-circle', title: errorMessage(e), action: h('button', { class: 'btn', type: 'button', onClick: () => load(true) }, t('common.retry')) }));
    }
  }

  clearBtn.addEventListener('click', () => {
    if (tab === 'searches') {
      confirmDialog({ title: t('history.clearSearches'), message: t('history.clearSearchesText'), confirmLabel: t('history.clearConfirm'), danger: true }).then(async (ok) => {
        if (!ok) return;
        try {
          await api.delete('/searches');
          toast(t('history.cleared'));
          load(true);
        } catch (e) { toastError(e); }
      });
      return;
    }
    const ranges = [['hour', 'history.range.hour'], ['day', 'history.range.day'], ['week', 'history.range.week'], ['all', 'history.range.all']];
    openMenu(clearBtn, ranges.map(([range, key]) => ({ label: t(key), icon: 'trash-2', danger: range === 'all', onClick: async () => {
      if (!(await confirmDialog({ title: t('history.clear'), message: t(`${key}Text`), confirmLabel: t('history.clearConfirm'), danger: true }))) return;
      try {
        const res = await api.delete(`/history?range=${range}`);
        toast(t('history.deleted', { n: res.deleted }));
        load(true);
      } catch (e) { toastError(e); }
    } })), { align: 'end' });
  });

  search.addEventListener('input', debounce(() => { query = search.value.trim(); load(true); }, 250));
  syncTabs();
  load(true);
  return undefined;
}
