// Anmelden / Registrieren
import { h, icon } from '../lib/dom.js';
import { api } from '../api.js';
import { state, setSession } from '../store.js';
import { t } from '../i18n.js';
import { logoMark } from '../components/logo.js';
import { errorMessage, setError, showFieldErrors, loadingButton } from '../components/ui.js';
import { passwordField } from '../components/password.js';

export function mount(container, ctx) {
  const register = ctx.route.path === '/register';
  if (register && state.meta?.registration === 'closed') {
    container.append(h('div', { class: 'auth-wrap' }, h('section', { class: 'auth-card glass' },
      h('h1', {}, t('auth.registrationClosedTitle')), h('p', { class: 'muted' }, t('err.REGISTRATION_CLOSED')),
      h('a', { class: 'btn btn-primary', href: '/login', 'data-link': true }, t('auth.login')))));
    return undefined;
  }

  const error = h('div', { class: 'form-error', role: 'alert', hidden: true });
  const username = h('input', { class: 'input', name: 'username', autocomplete: 'username', autocapitalize: 'off', spellcheck: false, maxlength: 24, required: true, placeholder: t('auth.usernamePlaceholder') });
  const displayName = h('input', { class: 'input', name: 'displayName', autocomplete: 'nickname', maxlength: 40, placeholder: t('auth.displayNamePlaceholder') });
  const pw = passwordField({ name: 'password', label: t('common.password'), autocomplete: register ? 'new-password' : 'current-password', meter: register, maxlength: 128 });
  const pw2 = register ? passwordField({ name: 'password2', label: t('auth.passwordRepeat'), autocomplete: 'new-password', maxlength: 128 }) : null;
  const terms = register ? h('input', { type: 'checkbox', name: 'acceptTerms', id: 'terms' }) : null;

  const submit = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'submit' }, register ? t('auth.createAccount') : t('auth.login'));
  const form = h('form', { class: 'stack auth-form', novalidate: true },
    h('div', { class: 'field' }, h('label', { for: 'f-user' }, t('common.username')), username, h('div', { class: 'error' }),
      register ? h('div', { class: 'hint' }, t('auth.usernameHint')) : null),
    register ? h('div', { class: 'field' }, h('label', { for: 'f-name' }, `${t('auth.displayName')} (${t('common.optional')})`), displayName, h('div', { class: 'error' })) : null,
    pw.field,
    pw2?.field,
    register ? h('div', { class: 'field check-field' },
      h('label', { class: 'check', for: 'terms' }, terms, h('span', {}, t('auth.acceptPrefix'), ' ',
        h('a', { href: '/privacy', 'data-link': true, target: '_blank' }, t('nav.privacy')), ' ', t('auth.and'), ' ',
        h('a', { href: '/imprint', 'data-link': true, target: '_blank' }, t('nav.imprint')), ' ', t('auth.acceptSuffix'))),
      h('div', { class: 'error' }, t('validation.required'))) : null,
    error,
    submit);
  username.id = 'f-user';
  displayName.id = 'f-name';

  const doSubmit = loadingButton(submit, async () => {
    setError(error, '');
    const pass = pw.input.value;
    const clientErrors = {};
    if (!username.value.trim()) clientErrors.username = 'required';
    if (!pass) clientErrors.password = 'required';
    if (register) {
      if (username.value.trim() && username.value.trim().length < 3) clientErrors.username = 'too_short';
      if (pass && pass.length < 10) clientErrors.password = 'too_short';
      if (pw2.input.value !== pass) clientErrors.password2 = 'mismatch';
      if (!terms.checked) clientErrors.acceptTerms = 'required';
    }
    if (Object.keys(clientErrors).length) {
      showFieldErrors(form, { fields: clientErrors });
      form.querySelector('.field.invalid input')?.focus();
      return;
    }
    try {
      const body = register
        ? { username: username.value.trim(), displayName: displayName.value.trim() || undefined, password: pass, acceptTerms: true }
        : { username: username.value.trim(), password: pass };
      const res = await api.post(register ? '/auth/register' : '/auth/login', body);
      setSession(res.user, res.csrfToken);
    } catch (e) {
      if (e.code === 'VALIDATION' || e.code === 'USERNAME_TAKEN') {
        if (!showFieldErrors(form, e)) setError(error, errorMessage(e));
      } else {
        setError(error, e.code === 'RATE_LIMITED' && e.details?.retryAfterSec ? `${errorMessage(e)} (${Math.ceil(e.details.retryAfterSec / 60)} min)` : errorMessage(e));
      }
      if (!register) pw.input.select();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    doSubmit();
  });

  const perks = [
    ['shield', 'landing.f1.title', 'auth.perk1'],
    ['star', 'landing.f2.title', 'auth.perk2'],
    ['bar-chart-2', 'landing.f3.title', 'auth.perk3'],
  ];
  const side = h('aside', { class: 'auth-side' },
    h('div', { class: 'auth-side-mark' }, logoMark(64)),
    h('h2', {}, t('auth.sideTitle')),
    h('p', { class: 'muted' }, t('auth.sideText')),
    h('ul', { class: 'perk-list' }, perks.map(([ic, titleKey, textKey]) => h('li', {}, h('span', { class: 'perk-icon' }, icon(ic, 20)), h('div', {}, h('b', {}, t(titleKey)), h('span', {}, t(textKey)))))));

  container.append(h('div', { class: 'auth-wrap' },
    side,
    h('section', { class: 'auth-card glass', 'aria-labelledby': 'auth-title' },
      h('h1', { id: 'auth-title' }, register ? t('auth.registerTitle') : t('auth.loginTitle')),
      h('p', { class: 'muted auth-sub' }, register ? t('auth.registerSub') : t('auth.loginSub')),
      form,
      h('p', { class: 'auth-switch' },
        register ? t('auth.haveAccount') : t('auth.noAccount'), ' ',
        h('a', { href: register ? '/login' : '/register', 'data-link': true }, register ? t('auth.login') : t('auth.register'))))));
  setTimeout(() => username.focus(), 60);
  return undefined;
}
