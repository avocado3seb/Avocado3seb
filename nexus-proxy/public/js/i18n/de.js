// Deutsches Wörterbuch (Hauptsprache). Aufgeteilt in Bereiche, die tief zusammengeführt werden.
import { merge } from './merge.js';
import core from './de/core.js';
import start from './de/start.js';
import home from './de/home.js';
import browser from './de/browser.js';
import lists from './de/lists.js';
import stats from './de/stats.js';
import settings from './de/settings.js';
import pages from './de/pages.js';
import help from './de/help.js';

export default merge(core, start, home, browser, lists, stats, settings, pages, help);
