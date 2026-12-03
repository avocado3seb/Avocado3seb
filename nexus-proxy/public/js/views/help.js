// Hilfe-Center: durchsuchbare Anleitungen, nach Themen gefiltert.
import { h, icon, clear, debounce } from '../lib/dom.js';
import { t, tRaw } from '../i18n.js';
import { emptyState } from '../components/ui.js';

const CATS = [['start', 'compass'], ['browse', 'globe'], ['organize', 'star'], ['privacy', 'shield'], ['account', 'user'], ['trouble', 'life-buoy']];
const ARTICLES = {
  start: ['first-steps', 'address-bar', 'shortcuts'],
  browse: ['tabs', 'navigation', 'what-works', 'request-site'],
  organize: ['favorites', 'categories', 'saved', 'history', 'stats'],
  privacy: ['how-secure', 'privacy-controls', 'export-delete'],
  account: ['password', 'themes', 'mobile'],
  trouble: ['not-loading', 'blocked', 'broken-layout'],
};

const arr = (key) => {
  const v = tRaw(key);
  return Array.isArray(v) ? v : [];
};

export function mount(container) {
  let query = '';
  let cat = null;
  const list = h('div', { class: 'stack-l' });
  const search = h('input', { class: 'input input-lg', type: 'search', placeholder: t('help.search'), 'aria-label': t('help.search'), maxlength: 80, autocomplete: 'off' });
  const status = h('p', { class: 'muted small search-status', role: 'status', 'aria-live': 'polite' });
  const catButtons = CATS.map(([id, ic]) => h('button', { class: 'cat-card', type: 'button', 'data-cat': id, 'aria-pressed': 'false', onClick: () => {
    cat = cat === id ? null : id;
    sync();
    paint();
  } },
  h('span', { class: 'cat-ico' }, icon(ic, 22)),
  h('span', { class: 'cat-text' }, h('b', {}, t(`help.cat.${id}.title`)), h('span', {}, t(`help.cat.${id}.text`)), h('em', {}, t('help.articles', { n: ARTICLES[id].length })))));
  const sync = () => { for (const b of catButtons) b.setAttribute('aria-pressed', String(b.dataset.cat === cat)); };

  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.help')), h('p', {}, t('help.lead')))),
    h('div', { class: 'search-hero' }, icon('search', 20), search),
    status,
    h('div', { class: 'cat-grid' }, catButtons),
    list);

  const matches = (id) => {
    if (!query) return true;
    const hay = [t(`help.a.${id}.title`), ...arr(`help.a.${id}.text`), ...arr(`help.a.${id}.steps`)].join(' ').toLowerCase();
    return query.split(/\s+/).every((w) => hay.includes(w));
  };

  function article(id, open) {
    const steps = arr(`help.a.${id}.steps`);
    const d = h('details', { class: 'doc', id: `help-${id}`, open }, h('summary', {}, h('span', {}, t(`help.a.${id}.title`)), icon('chevron-down', 18)),
      h('div', { class: 'doc-body' },
        arr(`help.a.${id}.text`).map((p) => h('p', {}, p)),
        steps.length ? h('ol', { class: 'doc-steps' }, steps.map((s) => h('li', {}, s))) : null));
    return d;
  }

  function paint() {
    clear(list);
    let total = 0;
    const hash = decodeURIComponent(location.hash.replace(/^#help-/, ''));
    for (const [id] of CATS) {
      if (cat && cat !== id) continue;
      const ids = ARTICLES[id].filter(matches);
      if (!ids.length) continue;
      total += ids.length;
      list.append(h('section', { class: 'doc-group glass' },
        h('h2', {}, t(`help.cat.${id}.title`)),
        ids.map((a) => article(a, a === hash || (!!query && ids.length === 1)))));
    }
    status.textContent = query ? t('help.results', { n: total, q: query }) : '';
    if (!total) {
      list.append(emptyState({ icon: 'search', title: t('help.noResults'), text: t('help.noResultsText') }));
    }
    list.append(h('section', { class: 'card glass cta-card' },
      h('div', {}, h('h2', {}, t('help.stuckTitle')), h('p', { class: 'muted' }, t('help.stuckText'))),
      h('div', { class: 'row wrap' },
        h('a', { class: 'btn', href: '/faq', 'data-link': true }, icon('help-circle', 18), t('help.toFaq')),
        h('a', { class: 'btn btn-primary', href: '/contact', 'data-link': true }, icon('mail', 18), t('help.toContact')))));
    if (hash) list.querySelector(`#help-${CSS.escape(hash)}`)?.scrollIntoView({ block: 'center' });
  }

  search.addEventListener('input', debounce(() => { query = search.value.trim().toLowerCase(); paint(); }, 120));
  paint();
  return undefined;
}
