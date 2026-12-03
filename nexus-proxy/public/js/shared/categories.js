// Kategorien für freigegebene Domains (Statistik & Admin).
export const DOMAIN_CATEGORIES = ['knowledge', 'culture', 'dev', 'tech', 'news', 'science', 'search', 'other'];

/**
 * Feste Zuordnung Kategorie → Farb-Slot der Datenvisualisierung (--viz-1 … --viz-8).
 * Die Farbe folgt der Kategorie, nie ihrem Rang; "other" bekommt das neutrale Grau.
 */
export const CATEGORY_SLOT = {
  dev: 1,
  search: 2,
  tech: 3,
  news: 4,
  culture: 5,
  science: 6,
  knowledge: 7,
  other: 0,
};
