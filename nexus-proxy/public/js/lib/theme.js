// Design-Anwendung: Modus (dunkel/hell/auto), Farbthema, Animationen.
import { on } from '../store.js';

const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
let current = { mode: 'dark', theme: 'nexus', animations: true };

export function resolveMode(mode) {
  if (mode === 'auto') return mq && mq.matches ? 'light' : 'dark';
  return mode === 'light' ? 'light' : 'dark';
}

export function applyTheme(settings) {
  if (!settings) return;
  current = { mode: settings.mode || 'dark', theme: settings.theme || 'nexus', animations: settings.animations !== false };
  const root = document.documentElement;
  root.setAttribute('data-mode', resolveMode(current.mode));
  root.setAttribute('data-theme', current.theme);
  if (current.animations) root.removeAttribute('data-anim');
  else root.setAttribute('data-anim', 'off');
  try {
    localStorage.setItem('nexus.theme', JSON.stringify(current));
  } catch { /* Speicher evtl. gesperrt */ }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolveMode(current.mode) === 'light' ? '#eef0ff' : '#05050f');
  window.dispatchEvent(new CustomEvent('nexus:theme'));
}

export function initTheme() {
  if (mq) mq.addEventListener('change', () => current.mode === 'auto' && applyTheme(current));
  on('settings', (s) => applyTheme(s));
}

export const accentRgb = () => getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim().split(/\s+/).map(Number);
export const accent2Rgb = () => getComputedStyle(document.documentElement).getPropertyValue('--accent2-rgb').trim().split(/\s+/).map(Number);
