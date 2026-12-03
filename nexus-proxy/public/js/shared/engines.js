// Suchmaschinen (gemeinsam genutzt von Server und Client).
// `domain` muss auf der Whitelist stehen, damit die Ergebnisseite über den Proxy lädt.
// `suggest` ist die Vorschlags-Schnittstelle (wird ausschließlich serverseitig abgefragt).

/** @type {Array<{id:string,name:string,domain:string,searchUrl:string,suggest:string|null,color:string,blurb:{de:string,en:string}}>} */
export const ENGINES = [
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    domain: 'duckduckgo.com',
    searchUrl: 'https://html.duckduckgo.com/html/?q={q}',
    suggest: 'https://duckduckgo.com/ac/?type=list&q={q}',
    color: '#de5833',
    blurb: { de: 'Privat & werbefrei (HTML-Version)', en: 'Private & ad-free (HTML version)' },
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    domain: 'wikipedia.org',
    searchUrl: 'https://{lang}.wikipedia.org/w/index.php?search={q}',
    suggest: 'https://{lang}.wikipedia.org/w/api.php?action=opensearch&format=json&limit=8&namespace=0&search={q}',
    color: '#9aa4b8',
    blurb: { de: 'Die freie Enzyklopädie durchsuchen', en: 'Search the free encyclopedia' },
  },
  {
    id: 'bing',
    name: 'Bing',
    domain: 'bing.com',
    searchUrl: 'https://www.bing.com/search?q={q}',
    suggest: 'https://api.bing.com/osjson.aspx?query={q}',
    color: '#2b8cff',
    blurb: { de: 'Websuche von Microsoft', en: 'Web search by Microsoft' },
  },
  {
    id: 'brave',
    name: 'Brave Search',
    domain: 'search.brave.com',
    searchUrl: 'https://search.brave.com/search?q={q}',
    suggest: 'https://search.brave.com/api/suggest?q={q}',
    color: '#fb542b',
    blurb: { de: 'Unabhängiger Suchindex', en: 'Independent search index' },
  },
  {
    id: 'startpage',
    name: 'Startpage',
    domain: 'startpage.com',
    searchUrl: 'https://www.startpage.com/do/search?q={q}',
    suggest: null,
    color: '#6a7bff',
    blurb: { de: 'Google-Ergebnisse, anonymisiert', en: 'Google results, anonymised' },
  },
];

export const ENGINE_IDS = ENGINES.map((e) => e.id);
export const getEngine = (id) => ENGINES.find((e) => e.id === id) || ENGINES[0];

/** Baut die Such-URL (Ziel-URL, noch nicht proxied). */
export function buildSearchUrl(engineId, query, lang = 'de') {
  const e = getEngine(engineId);
  return e.searchUrl.replace('{lang}', lang === 'en' ? 'en' : 'de').replace('{q}', encodeURIComponent(query));
}

/** Baut die Vorschlags-URL für den Server. */
export function buildSuggestUrl(engineId, query, lang = 'de') {
  const e = getEngine(engineId);
  const tpl = e.suggest || getEngine('duckduckgo').suggest;
  return tpl.replace('{lang}', lang === 'en' ? 'en' : 'de').replace('{q}', encodeURIComponent(query));
}
