// Wiederverwendete Dialoge: Feedback, Domain-Anfrage, Tastenkürzel.
import { h, icon } from '../lib/dom.js';
import { api } from '../api.js';
import { t } from '../i18n.js';
import { openModal, toast, toastError, setError, errorMessage, showFieldErrors } from './ui.js';

export function openFeedbackDialog() {
  let category = 'idea';
  let rating = 0;
  const error = h('div', { class: 'form-error', hidden: true, role: 'alert' });
  const cats = ['idea', 'bug', 'praise', 'other'];
  const catButtons = cats.map((c) => h('button', { type: 'button', 'aria-pressed': String(c === category), onClick: () => {
    category = c;
    catButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(cats[i] === c)));
  } }, t(`feedback.cat.${c}`)));
  const stars = [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', class: 'star-btn', 'aria-label': t('feedback.stars', { n }), 'aria-pressed': 'false', onClick: () => {
    rating = rating === n ? 0 : n;
    stars.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i < rating));
      b.classList.toggle('on', i < rating);
    });
  } }, icon('star', 24)));
  const message = h('textarea', { class: 'textarea', name: 'message', maxlength: 2000, placeholder: t('feedback.placeholder'), rows: 5 });
  const form = h('form', { novalidate: true, class: 'stack' },
    h('div', { class: 'field' }, h('label', {}, t('feedback.category')), h('div', { class: 'segmented', role: 'group' }, catButtons)),
    h('div', { class: 'field' }, h('label', {}, t('feedback.rating')), h('div', { class: 'stars' }, stars)),
    h('div', { class: 'field' }, h('label', { for: 'fb-msg' }, t('feedback.message')), message, h('div', { class: 'error' })),
    h('input', { class: 'honeypot', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' }),
    error);
  message.id = 'fb-msg';
  const send = async (close) => {
    setError(error, '');
    const body = { category, message: message.value.trim(), pageUrl: location.pathname, website: form.website.value };
    if (rating) body.rating = rating;
    try {
      await api.post('/feedback', body);
      toast(t('feedback.thanks'));
      close(true);
      return true;
    } catch (e) {
      if (!showFieldErrors(form, { fields: e.fields ? Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v])) : {} })) setError(error, errorMessage(e));
      return false;
    }
  };
  openModal({
    title: t('feedback.title'),
    subtitle: t('feedback.subtitle'),
    body: form,
    actions: [{ label: t('common.cancel'), value: false }, { label: t('feedback.send'), primary: true, onClick: send }],
  });
}

export function openDomainRequestDialog(prefill = '') {
  const error = h('div', { class: 'form-error', hidden: true, role: 'alert' });
  const domain = h('input', { class: 'input', name: 'domain', placeholder: 'beispiel.de', value: prefill, maxlength: 253, autocapitalize: 'off', autocomplete: 'off', spellcheck: false });
  const reason = h('textarea', { class: 'textarea', name: 'reason', maxlength: 500, rows: 3, placeholder: t('domainRequest.reasonPlaceholder') });
  const form = h('form', { novalidate: true, class: 'stack' },
    h('div', { class: 'field' }, h('label', {}, t('domainRequest.domain')), domain, h('div', { class: 'error' })),
    h('div', { class: 'field' }, h('label', {}, t('domainRequest.reason')), reason, h('div', { class: 'error' })),
    error);
  const send = async (close) => {
    setError(error, '');
    try {
      await api.post('/domain-request', { domain: domain.value.trim(), reason: reason.value.trim() });
      toast(t('domainRequest.sent'));
      close(true);
      return true;
    } catch (e) {
      if (!showFieldErrors(form, e)) setError(error, errorMessage(e));
      return false;
    }
  };
  form.addEventListener('submit', (e) => e.preventDefault());
  openModal({
    title: t('domainRequest.title'),
    subtitle: t('domainRequest.subtitle'),
    body: form,
    actions: [{ label: t('common.cancel'), value: false }, { label: t('domainRequest.send'), primary: true, onClick: send }],
  });
}

export function openShortcutsDialog() {
  const rows = [
    [['/'], t('shortcuts.search')],
    [['Ctrl', 'K'], t('shortcuts.search')],
    [['Alt', '←'], t('shortcuts.back')],
    [['Alt', '→'], t('shortcuts.forward')],
    [['Alt', 'T'], t('shortcuts.newTab')],
    [['Alt', 'W'], t('shortcuts.closeTab')],
    [['Alt', 'R'], t('shortcuts.reload')],
    [['Alt', 'H'], t('shortcuts.home')],
    [['?'], t('shortcuts.help')],
  ];
  openModal({
    title: t('shortcuts.title'),
    subtitle: t('shortcuts.subtitle'),
    body: h('div', {}, rows.map(([keys, label]) => h('div', { class: 'setting-row' },
      h('div', { class: 'info' }, h('b', {}, label)),
      h('div', { class: 'keys' }, keys.map((k) => h('kbd', { class: 'kbd' }, k)))))),
    actions: [{ label: t('common.close'), value: true, primary: true }],
  });
}

export { toastError };
