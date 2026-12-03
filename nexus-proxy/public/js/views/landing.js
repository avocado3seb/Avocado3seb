// Öffentliche Startseite für Besucher.
import { h, icon } from '../lib/dom.js';
import { state } from '../store.js';
import { t } from '../i18n.js';
import { logoMark } from '../components/logo.js';

const FEATURES = [
  ['shield', 'f1'], ['compass', 'f2'], ['star', 'f3'], ['bar-chart-2', 'f4'], ['sliders', 'f5'], ['smartphone', 'f6'],
];
const SECURITY = [
  ['lock', 's1'], ['shield-off', 's2'], ['server', 's3'], ['code', 's4'], ['key', 's5'], ['eye-off', 's6'],
];

function browserMock() {
  return h('div', { class: 'mock', 'aria-hidden': 'true' },
    h('div', { class: 'mock-bar' },
      h('span', { class: 'mock-dots' }, h('i', {}), h('i', {}), h('i', {})),
      h('span', { class: 'mock-tab active' }, h('b', {}, 'W'), 'Wikipedia'),
      h('span', { class: 'mock-tab' }, h('b', {}, 'M'), 'MDN'),
      h('span', { class: 'mock-tab ghost' }, icon('plus', 14))),
    h('div', { class: 'mock-url' },
      h('span', { class: 'mock-nav' }, icon('arrow-left', 14), icon('arrow-right', 14), icon('rotate-cw', 14)),
      h('span', { class: 'mock-field' }, icon('lock', 13), 'de.wikipedia.org/wiki/Netzwerk'),
      h('span', { class: 'mock-star' }, icon('star', 15))),
    h('div', { class: 'mock-progress' }, h('span', {})),
    h('div', { class: 'mock-page' },
      h('div', { class: 'mock-h' }),
      h('div', { class: 'mock-line w90' }), h('div', { class: 'mock-line w75' }), h('div', { class: 'mock-line w85' }),
      h('div', { class: 'mock-cards' }, h('div', {}), h('div', {}), h('div', {})),
      h('div', { class: 'mock-line w60' }), h('div', { class: 'mock-line w80' })));
}

export function mount(container) {
  const closed = state.meta?.registration === 'closed';
  container.append(
    h('section', { class: 'hero' },
      h('div', { class: 'hero-copy' },
        h('span', { class: 'hero-badge' }, icon('zap', 14), `${t('landing.badge')} · v${state.meta?.version || '1.0.0'}`),
        h('h1', {}, t('landing.title1'), ' ', h('span', { class: 'grad-text' }, t('landing.title2'))),
        h('p', { class: 'hero-sub' }, t('landing.sub')),
        h('div', { class: 'hero-cta' },
          closed ? null : h('a', { class: 'btn btn-primary btn-lg', href: '/register', 'data-link': true }, t('landing.ctaStart'), icon('arrow-right', 20)),
          h('a', { class: 'btn btn-lg', href: '/login', 'data-link': true }, t('auth.login'))),
        h('ul', { class: 'hero-points' }, ['p1', 'p2', 'p3'].map((k) => h('li', {}, icon('check-circle', 18), t(`landing.${k}`))))),
      h('div', { class: 'hero-art' }, h('div', { class: 'hero-glow' }), browserMock(), h('div', { class: 'hero-mark' }, logoMark(88)))),

    h('section', { class: 'section', 'aria-labelledby': 'l-feat' },
      h('div', { class: 'section-head' }, h('h2', { id: 'l-feat' }, t('landing.featuresTitle')), h('p', { class: 'muted' }, t('landing.featuresSub'))),
      h('div', { class: 'grid cols-3 feature-grid' }, FEATURES.map(([ic, k]) => h('article', { class: 'card glass feature anim-in' },
        h('div', { class: 'feature-icon' }, icon(ic, 26)),
        h('h3', {}, t(`landing.${k}.title`)),
        h('p', { class: 'muted' }, t(`landing.${k}.text`)))))),

    h('section', { class: 'section', 'aria-labelledby': 'l-how' },
      h('div', { class: 'section-head' }, h('h2', { id: 'l-how' }, t('landing.howTitle'))),
      h('ol', { class: 'steps' }, [1, 2, 3].map((n) => h('li', { class: 'step glass' },
        h('span', { class: 'step-n' }, String(n)),
        h('h3', {}, t(`landing.step${n}.title`)),
        h('p', { class: 'muted' }, t(`landing.step${n}.text`)))))),

    h('section', { class: 'section', 'aria-labelledby': 'l-sec' },
      h('div', { class: 'section-head' }, h('h2', { id: 'l-sec' }, t('landing.securityTitle')), h('p', { class: 'muted' }, t('landing.securitySub'))),
      h('div', { class: 'grid cols-3' }, SECURITY.map(([ic, k]) => h('div', { class: 'sec-item' },
        h('span', { class: 'perk-icon' }, icon(ic, 20)),
        h('div', {}, h('b', {}, t(`landing.${k}.title`)), h('span', { class: 'muted' }, t(`landing.${k}.text`))))))),

    h('section', { class: 'cta-band glass' },
      h('div', {}, h('h2', {}, t('landing.ctaTitle')), h('p', { class: 'muted' }, t('landing.ctaText'))),
      h('div', { class: 'hero-cta' },
        closed ? null : h('a', { class: 'btn btn-primary btn-lg', href: '/register', 'data-link': true }, t('auth.register')),
        h('a', { class: 'btn btn-lg', href: '/faq', 'data-link': true }, t('nav.faq')))));
  return undefined;
}
