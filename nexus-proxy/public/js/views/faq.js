// Häufige Fragen als Akkordeon (native <details>), durchsuchbar.
import { h, icon, clear, debounce } from '../lib/dom.js';
import { t, tRaw } from '../i18n.js';
import { emptyState } from '../components/ui.js';

const QUESTIONS = ['what', 'why', 'free', 'account', 'forgot', 'scripts', 'login', 'anonymous', 'data', 'delete', 'devices', 'speed', 'mobile', 'offline', 'admin'];

export function mount(container) {
  let query = '';
  const list = h('div', { class: 'faq-list' });
  const status = h('p', { class: 'muted small search-status', role: 'status', 'aria-live': 'polite' });
  const search = h('input', { class: 'input input-lg', type: 'search', placeholder: t('faq.search'), 'aria-label': t('faq.search'), maxlength: 80, autocomplete: 'off' });
  const body = h('div', { class: 'stack-l' }, list);

  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.faq')), h('p', {}, t('faq.lead')))),
    h('div', { class: 'search-hero' }, icon('search', 20), search),
    status,
    body);

  const answer = (id) => (Array.isArray(tRaw(`faq.q.${id}.a`)) ? tRaw(`faq.q.${id}.a`) : []);

  function paint() {
    clear(list);
    const hash = location.hash.replace(/^#faq-/, '');
    const items = QUESTIONS.filter((id) => !query || `${t(`faq.q.${id}.q`)} ${answer(id).join(' ')}`.toLowerCase().includes(query));
    for (const id of items) {
      list.append(h('details', { class: 'doc glass', id: `faq-${id}`, open: id === hash || (!!query && items.length <= 2) },
        h('summary', {}, h('span', {}, t(`faq.q.${id}.q`)), icon('chevron-down', 18)),
        h('div', { class: 'doc-body' }, answer(id).map((p) => h('p', {}, p)))));
    }
    status.textContent = query ? t('help.results', { n: items.length, q: query }) : '';
    if (!items.length) list.append(emptyState({ icon: 'search', title: t('faq.noResults'), text: t('help.noResultsText') }));
    if (hash) list.querySelector(`#faq-${CSS.escape(hash)}`)?.scrollIntoView({ block: 'center' });
  }

  body.append(h('section', { class: 'card glass cta-card' },
    h('div', {}, h('h2', {}, t('faq.stuckTitle')), h('p', { class: 'muted' }, t('faq.stuckText'))),
    h('div', { class: 'row wrap' },
      h('a', { class: 'btn', href: '/help', 'data-link': true }, icon('life-buoy', 18), t('faq.toHelp')),
      h('a', { class: 'btn btn-primary', href: '/contact', 'data-link': true }, icon('mail', 18), t('help.toContact')))));

  search.addEventListener('input', debounce(() => { query = search.value.trim().toLowerCase(); paint(); }, 120));
  paint();
  return undefined;
}
