// Impressum und Datenschutzerklärung. Die Betreiberangaben kommen aus der Server-Konfiguration.
import { h, icon } from '../lib/dom.js';
import { state } from '../store.js';
import { t, tRaw } from '../i18n.js';

function operatorBlock() {
  const op = state.meta?.operator || {};
  const missing = !op.name || !op.address || !op.email;
  const row = (label, value, link) => h('div', {}, h('dt', {}, label), h('dd', { class: value ? 'pre' : 'faint' }, value ? (link ? h('a', { href: link }, value) : value) : t('legal.notSet')));
  return { missing, el: h('dl', { class: 'dl-grid wide' },
    row(t('legal.imprint.provider'), [op.name, op.address].filter(Boolean).join('\n')),
    row(t('legal.imprint.email'), op.email, op.email ? `mailto:${op.email}` : null),
    op.phone ? row(t('legal.imprint.phone'), op.phone, `tel:${op.phone.replace(/[^+\d]/g, '')}`) : null,
    op.extra ? row(t('legal.imprint.extra'), op.extra) : null) };
}

function imprint() {
  const { missing, el } = operatorBlock();
  return [
    missing ? h('div', { class: 'notice warn' }, icon('alert-triangle', 20), h('div', {}, h('b', {}, t('legal.missingTitle')), ' ', t('legal.missingText'))) : null,
    h('section', { class: 'card glass legal' },
      h('h2', {}, t('legal.imprint.provider')), el,
      h('h2', {}, t('legal.imprint.responsible')), h('p', {}, t('legal.imprint.responsibleText')),
      h('h2', {}, t('legal.imprint.liability')), h('p', {}, t('legal.imprint.liabilityText')),
      h('p', { class: 'row wrap' }, h('a', { class: 'btn btn-sm', href: '/contact', 'data-link': true }, icon('mail', 16), t('nav.contact')))),
  ];
}

function privacy() {
  const sections = tRaw('legal.privacy.sections') || [];
  return [
    h('section', { class: 'card glass legal' },
      sections.map((s) => [h('h2', {}, s.h), s.p.map((p) => h('p', {}, p))]),
      h('p', { class: 'row wrap' },
        state.user ? h('a', { class: 'btn btn-sm', href: '/settings', 'data-link': true }, icon('sliders', 16), t('nav.settings')) : null,
        h('a', { class: 'btn btn-sm', href: '/imprint', 'data-link': true }, icon('file-text', 16), t('nav.imprint')),
        h('a', { class: 'btn btn-sm', href: '/contact', 'data-link': true }, icon('mail', 16), t('nav.contact')))),
  ];
}

export function mount(container, ctx) {
  const isPrivacy = ctx.route.path === '/privacy';
  const k = isPrivacy ? 'privacy' : 'imprint';
  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t(`legal.${k}.title`)), h('p', {}, t(`legal.${k}.lead`)))),
    h('div', { class: 'legal-wrap stack-l' }, ...(isPrivacy ? privacy() : imprint())));
  return undefined;
}
