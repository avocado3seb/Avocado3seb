// Eingaben der Adressleiste auflösen: URL oder Suche, Whitelist-Prüfung mit hilfreichen Rückmeldungen.
import { api } from '../api.js';
import { state } from '../store.js';
import { t, getLanguage } from '../i18n.js';
import { classifyInput, hostLabel } from '../shared/omnibox.js';
import { getEngine } from '../shared/engines.js';
import { toast, openModal } from '../components/ui.js';
import { openDomainRequestDialog } from '../components/dialogs.js';
import { h, icon } from './dom.js';
import { loadAllowlist, findAllowed } from './actions.js';

/** Link auf den Browser, der die echte URL in einem Tab öffnet (funktioniert auch mit Mittelklick). */
export const browserHref = (url, { newTab = false } = {}) => `/browser?open=${encodeURIComponent(url)}${newTab ? '&tab=new' : ''}`;

export function currentEngine() {
  return getEngine(state.settings?.searchEngine);
}

/** Zeigt den Hinweis "Seite nicht freigegeben" mit der Möglichkeit, sie anzufragen. */
export function showNotAllowed(host) {
  openModal({
    title: t('omnibox.notAllowedTitle'),
    body: h('div', { class: 'stack' },
      h('div', { class: 'notice warn' }, icon('shield', 20), h('div', {}, h('b', {}, host), h('p', { class: 'muted' }, t('omnibox.notAllowedText')))),
      h('p', { class: 'muted' }, t('omnibox.notAllowedHint'))),
    actions: [
      { label: t('common.close'), value: false },
      { label: t('omnibox.requestDomain'), primary: true, onClick: (close) => { close(true); openDomainRequestDialog(host.replace(/^www\./, '')); return true; } },
    ],
  });
}

/**
 * Wertet eine Eingabe aus. Gibt `{ url, type, query }` zurück oder `null`, wenn nichts geöffnet werden soll
 * (der Nutzer hat dann bereits eine Rückmeldung bekommen).
 */
export async function resolveInput(raw, { record = true } = {}) {
  const engine = currentEngine();
  const result = classifyInput(raw, { engine: engine.id, lang: getLanguage() });
  if (result.type === 'invalid') {
    if (result.reason !== 'empty') toast(t(`omnibox.err.${result.reason}`), { type: 'error' });
    return null;
  }
  try {
    await loadAllowlist();
  } catch { /* Server prüft ohnehin erneut */ }
  const host = new URL(result.url).hostname.replace(/\.$/, '').toLowerCase();
  if (state.allowlist.length && !findAllowed(host)) {
    if (result.type === 'search') toast(t('omnibox.engineNotAllowed', { engine: engine.name }), { type: 'error' });
    else showNotAllowed(host);
    return null;
  }
  if (result.type === 'search' && record && state.settings?.privacy?.saveSearches) {
    api.post('/searches', { query: result.query.slice(0, 200), engine: engine.id }).catch(() => {});
  }
  return result;
}

export { hostLabel };
