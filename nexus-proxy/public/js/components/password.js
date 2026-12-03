// Passwortfeld mit Anzeigen-Schalter und Stärkeanzeige.
import { h, icon } from '../lib/dom.js';
import { t } from '../i18n.js';

/** Grobe Stärkebewertung 0–4 (Länge + Zeichenvielfalt); die verbindliche Prüfung macht der Server. */
export function scorePassword(pw) {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 10) score++;
  if (pw.length >= 14) score++;
  const classes = [/[a-zß-ÿ]/, /[A-ZÀ-Þ]/, /\d/, /[^A-Za-z0-9À-ÿ]/].filter((r) => r.test(pw)).length;
  if (classes >= 3) score++;
  if (classes === 4 && pw.length >= 12) score++;
  if (new Set(pw).size < 5) score = Math.min(score, 1);
  return Math.min(4, score);
}

const COLORS = ['var(--danger)', 'var(--danger)', 'var(--warn)', 'var(--ok)', 'var(--ok)'];

export function passwordField({ name, label, autocomplete, meter = false, maxlength = 128 }) {
  const input = h('input', { class: 'input', type: 'password', name, autocomplete, maxlength, required: true, id: `f-${name}`, spellcheck: false, autocapitalize: 'off' });
  const eye = h('button', { class: 'btn btn-ghost btn-icon btn-sm reveal', type: 'button', 'aria-label': t('auth.showPassword'), 'aria-pressed': 'false', title: t('auth.showPassword') }, icon('eye', 18));
  eye.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.replaceChildren(icon(show ? 'eye-off' : 'eye', 18));
  });
  const bar = h('span', {});
  const meterEl = meter ? h('div', { class: 'meter', 'aria-hidden': 'true' }, bar) : null;
  const meterLabel = meter ? h('div', { class: 'hint', 'aria-live': 'polite' }, t('auth.passwordHint')) : null;
  if (meter) {
    input.addEventListener('input', () => {
      const s = scorePassword(input.value);
      bar.style.width = `${input.value ? Math.max(12, s * 25) : 0}%`;
      bar.style.background = COLORS[s];
      meterLabel.textContent = input.value ? t(`auth.strength.${s}`) : t('auth.passwordHint');
    });
  }
  const field = h('div', { class: 'field' },
    h('label', { for: `f-${name}` }, label),
    h('div', { class: 'input-wrap' }, input, eye),
    meterEl, meterLabel,
    h('div', { class: 'error' }));
  return { field, input };
}
