// English dictionary. Must contain exactly the same keys as de.js (checked by the test suite).
import { merge } from './merge.js';
import core from './en/core.js';
import start from './en/start.js';
import home from './en/home.js';
import browser from './en/browser.js';
import lists from './en/lists.js';
import stats from './en/stats.js';
import settings from './en/settings.js';
import pages from './en/pages.js';
import help from './en/help.js';

export default merge(core, start, home, browser, lists, stats, settings, pages, help);
