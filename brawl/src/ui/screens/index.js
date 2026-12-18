import { home, modes } from './home.js';
import { brawlers } from './brawlers.js';
import { shop } from './shop.js';
import { path } from './path.js';
import { social, news, help } from './community.js';
import { more, settings, profile, replays, campaign } from './more.js';
import { editor, skinEditor } from './editor.js';

export const SCREENS = { home, modes, brawlers, shop, path, social, more, settings, profile, replays, campaign, editor, skinEditor, news, help, events: { nav: 'social', render: (app) => { app.go('social', { tab: 'events' }); } } };
export const NAV = [['home', '⚔️', 'Kampf'], ['brawlers', '🦸', 'Brawler'], ['shop', '🛒', 'Shop'], ['path', '🏆', 'Pfad'], ['social', '👥', 'Community'], ['more', '☰', 'Mehr']];
