// 404-Seite.
import { h, icon } from '../lib/dom.js';
import { state } from '../store.js';
import { t } from '../i18n.js';

export function mount(container) {
  container.append(h('section', { class: 'status-page' },
    h('div', { class: 'status-code', 'aria-hidden': 'true' }, '404'),
    h('span', { class: 'badge' }, t('notfound.code')),
    h('h1', {}, t('notfound.title')),
    h('p', { class: 'muted' }, t('notfound.text')),
    h('div', { class: 'row wrap center-row' },
      h('a', { class: 'btn btn-primary', href: state.user ? '/' : '/welcome', 'data-link': true }, icon('home', 18), t('notfound.home')),
      h('a', { class: 'btn', href: '/help', 'data-link': true }, icon('life-buoy', 18), t('notfound.help')))));
  return undefined;
}
