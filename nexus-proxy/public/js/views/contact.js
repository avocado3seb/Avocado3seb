// Kontaktformular (mit Honeypot gegen Bots). Funktioniert mit und ohne Anmeldung.
import { h, icon, clear } from '../lib/dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { t } from '../i18n.js';
import { errorMessage, setError, showFieldErrors, loadingButton } from '../components/ui.js';

export function mount(container) {
  const u = state.user;
  const name = h('input', { class: 'input', name: 'name', id: 'c-name', maxlength: 80, autocomplete: 'name', value: u?.displayName || '' });
  const email = h('input', { class: 'input', name: 'email', id: 'c-email', type: 'email', maxlength: 120, autocomplete: 'email', inputmode: 'email' });
  const subject = h('input', { class: 'input', name: 'subject', id: 'c-subject', maxlength: 120 });
  const message = h('textarea', { class: 'textarea', name: 'message', id: 'c-message', rows: 7, maxlength: 3000 });
  const counter = h('span', { class: 'faint small' }, '0 / 3000');
  const err = h('div', { class: 'form-error', role: 'alert', hidden: true });
  const submit = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, icon('send', 18), t('contact.send'));
  const form = h('form', { class: 'stack', novalidate: true },
    h('div', { class: 'grid-2' },
      h('div', { class: 'field' }, h('label', { for: 'c-name' }, t('contact.name')), name, h('div', { class: 'error' })),
      h('div', { class: 'field' }, h('label', { for: 'c-email' }, t('contact.email')), email, h('div', { class: 'hint' }, t('contact.emailHint')), h('div', { class: 'error' }))),
    h('div', { class: 'field' }, h('label', { for: 'c-subject' }, t('contact.subject')), subject, h('div', { class: 'error' })),
    h('div', { class: 'field' }, h('label', { for: 'c-message' }, t('contact.message')), message, h('div', { class: 'row between' }, h('span', { class: 'hint' }, t('contact.messageHint')), counter), h('div', { class: 'error' })),
    h('input', { class: 'honeypot', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' }),
    err,
    h('div', {}, submit));
  message.addEventListener('input', () => { counter.textContent = `${message.value.length} / 3000`; });

  const op = state.meta?.operator || {};
  const side = h('aside', { class: 'stack-l' },
    h('section', { class: 'card glass' },
      h('h2', { class: 'card-title' }, t('contact.sideTitle')),
      h('ul', { class: 'link-list' },
        h('li', {}, h('a', { href: '/help', 'data-link': true }, icon('life-buoy', 18), h('span', {}, t('contact.sideHelp')))),
        h('li', {}, h('a', { href: '/faq', 'data-link': true }, icon('help-circle', 18), h('span', {}, t('contact.sideFaq')))),
        u ? h('li', {}, h('a', { href: '/browser', 'data-link': true }, icon('globe', 18), h('span', {}, t('contact.sideDomain')))) : null)),
    op.name || op.email ? h('section', { class: 'card glass' },
      h('h2', { class: 'card-title' }, t('contact.operator')),
      h('p', {}, op.name || ''),
      op.address ? h('p', { class: 'muted pre' }, op.address) : null,
      op.email ? h('p', {}, h('a', { href: `mailto:${op.email}` }, op.email)) : null) : null);

  const formCard = h('section', { class: 'card glass' }, form);
  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.contact')), h('p', {}, t('contact.lead')))),
    h('div', { class: 'two-col contact-grid' }, formCard, side));

  function thanks() {
    clear(formCard).append(h('div', { class: 'empty' },
      h('div', { class: 'empty-icon ok' }, icon('check-circle', 34)),
      h('h3', {}, t('contact.sent')), h('p', { class: 'muted' }, t('contact.sentText')),
      h('button', { class: 'btn', type: 'button', onClick: () => { clear(formCard).append(form); form.reset(); counter.textContent = '0 / 3000'; name.value = u?.displayName || ''; } }, t('contact.another'))));
  }

  const send = loadingButton(submit, async () => {
    setError(err, '');
    const fields = {};
    const v = (el, min) => el.value.trim().length >= min;
    if (!v(name, 1)) fields.name = 'required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) fields.email = 'invalid';
    if (!v(subject, 3)) fields.subject = v(subject, 1) ? 'too_short' : 'required';
    if (!v(message, 10)) fields.message = v(message, 1) ? 'too_short' : 'required';
    if (Object.keys(fields).length) {
      showFieldErrors(form, { fields });
      form.querySelector('.field.invalid :is(input, textarea)')?.focus();
      return;
    }
    try {
      await api.post('/contact', { name: name.value.trim(), email: email.value.trim(), subject: subject.value.trim(), message: message.value.trim(), website: form.website.value });
      thanks();
    } catch (e) {
      if (!showFieldErrors(form, e)) setError(err, errorMessage(e));
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    send();
  });
  return undefined;
}
