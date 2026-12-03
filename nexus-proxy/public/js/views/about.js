// Über NEXUS PROXY: Version, Schutzschichten, Grenzen, Technik.
import { h, icon } from '../lib/dom.js';
import { state } from '../store.js';
import { t, tRaw } from '../i18n.js';
import { logoMark } from '../components/logo.js';
import { openFeedbackDialog } from '../components/dialogs.js';

const LAYER_ICONS = ['list', 'shield-off', 'lock', 'layers', 'shield', 'activity'];

export function mount(container) {
  const m = state.meta || {};
  const fact = (label, value) => h('div', { class: 'fact-pill glass' }, h('span', { class: 'muted small' }, label), h('b', {}, value));
  const layers = tRaw('about.layers') || [];
  container.append(
    h('section', { class: 'about-hero' },
      h('div', { class: 'about-logo' }, logoMark(72)),
      h('div', {},
        h('h1', {}, 'NEXUS PROXY'),
        h('p', { class: 'lead' }, t('about.lead')),
        h('div', { class: 'row wrap' },
          fact(t('about.version'), m.version || '–'),
          fact(t('about.edition'), m.edition || '–'),
          m.build ? fact(t('about.build'), m.build) : null))),
    h('section', { class: 'card glass' },
      h('h2', { class: 'card-title' }, t('about.heading')),
      (tRaw('about.text') || []).map((p) => h('p', {}, p))),
    h('section', {},
      h('h2', { class: 'section-title' }, t('about.howTitle')),
      h('div', { class: 'layer-grid' }, layers.map((l, i) => h('article', { class: 'card glass layer' },
        h('span', { class: 'cat-ico' }, icon(LAYER_ICONS[i] || 'shield', 22)), h('h3', {}, l.t), h('p', { class: 'muted' }, l.d))))),
    h('div', { class: 'two-col' },
      h('section', { class: 'card glass' },
        h('h2', { class: 'card-title' }, icon('info', 18), t('about.limitsTitle')),
        h('ul', { class: 'bullets' }, (tRaw('about.limits') || []).map((x) => h('li', {}, x)))),
      h('section', { class: 'card glass' },
        h('h2', { class: 'card-title' }, icon('cpu', 18), t('about.tech')),
        h('ul', { class: 'bullets' }, (tRaw('about.techItems') || []).map((x) => h('li', {}, x))),
        h('p', { class: 'faint small' }, t('about.credits')))),
    h('div', { class: 'row wrap about-actions' },
      h('a', { class: 'btn', href: '/help', 'data-link': true }, icon('life-buoy', 18), t('nav.help')),
      h('a', { class: 'btn', href: '/privacy', 'data-link': true }, icon('shield', 18), t('nav.privacy')),
      state.user ? h('button', { class: 'btn btn-primary', type: 'button', onClick: openFeedbackDialog }, icon('message-circle', 18), t('feedback.open')) : h('a', { class: 'btn btn-primary', href: '/contact', 'data-link': true }, icon('mail', 18), t('nav.contact'))));
  return undefined;
}
