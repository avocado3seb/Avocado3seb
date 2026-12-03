// Zweisprachige Beschreibungen der Seiten aus der Standard-Whitelist: [Deutsch, English].
// Die deutsche Fassung entspricht dem Eintrag in server/config/default-allowlist.json. Hat die Administration
// die Beschreibung geändert, wird ihr eigener Text unverändert angezeigt.
export const SITE_DESCRIPTIONS = {
  'wikipedia.org': ['Die freie Enzyklopädie', 'The free encyclopedia'],
  'wikimedia.org': ['Medien & Bilder der Wikimedia-Projekte', 'Media & images of the Wikimedia projects'],
  'wiktionary.org': ['Das freie Wörterbuch', 'The free dictionary'],
  'wikibooks.org': ['Freie Lehrbücher', 'Free textbooks'],
  'wikisource.org': ['Freie Quellentexte', 'Free source texts'],
  'gutenberg.org': ['Über 70.000 freie E-Books', 'Over 70,000 free e-books'],
  'archive.org': ['Digitale Bibliothek des Internets', 'The internet’s digital library'],
  'developer.mozilla.org': ['Referenz für Web-Technologien', 'Reference for web technologies'],
  'mdn.dev': ['Medien der MDN Web Docs', 'Media of the MDN Web Docs'],
  'nodejs.org': ['Dokumentation der JavaScript-Laufzeit', 'Documentation of the JavaScript runtime'],
  'docs.python.org': ['Offizielle Python-Dokumentation', 'Official Python documentation'],
  'w3.org': ['Standards des World Wide Web', 'Standards of the World Wide Web'],
  'rfc-editor.org': ['Internet-Standards (RFCs)', 'Internet standards (RFCs)'],
  'news.ycombinator.com': ['Tech-Nachrichten & Diskussionen', 'Tech news & discussion'],
  'heise.de': ['IT-News aus Deutschland', 'IT news from Germany'],
  'tagesschau.de': ['Nachrichten der ARD', 'News from the ARD'],
  'bbc.com': ['Internationale Nachrichten', 'International news'],
  'bbc.co.uk': ['BBC Inhalte', 'BBC content'],
  'npr.org': ['Nachrichten als schlanke Textseite', 'News as a lean text page'],
  'theguardian.com': ['Britische Tageszeitung', 'British daily newspaper'],
  'nasa.gov': ['Raumfahrt & Wissenschaft', 'Space & science'],
  'esa.int': ['Europäische Weltraumorganisation', 'European Space Agency'],
  'arxiv.org': ['Preprints aus Wissenschaft & Forschung', 'Preprints from science & research'],
  'sciencedaily.com': ['Neueste Forschungsnachrichten', 'Latest research news'],
  'duckduckgo.com': ['Datenschutzfreundliche Suche (HTML-Version)', 'Privacy-friendly search (HTML version)'],
  'bing.com': ['Websuche von Microsoft', 'Web search by Microsoft'],
  'search.brave.com': ['Unabhängige Websuche', 'Independent web search'],
  'startpage.com': ['Google-Ergebnisse, privat', 'Google results, privately'],
  'example.com': ['Testseite der IANA', 'IANA test page'],
};

/** Beschreibung einer Whitelist-Seite in der gewählten Sprache. */
export function siteDescription(entry, language) {
  const known = SITE_DESCRIPTIONS[entry.domain];
  if (known && entry.description === known[0]) return known[language === 'en' ? 1 : 0];
  return entry.description || '';
}
