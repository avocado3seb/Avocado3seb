import { App } from './ui/app.js';

const app = new App(document.getElementById('app'));
window.__app = app;
const q = new URLSearchParams(location.search);
app.boot({ guest: q.has('guest') });
window.__brawlReady = true;
import('./ui/screens/online.js').then((m) => { if (location.hash.includes('room=')) setTimeout(() => m.joinFromHash(app), 600); });
