import { App } from './ui/app.js';
import { takeAdminCode, adminLogin } from './meta/admin.js';

const app = new App(document.getElementById('app'));
window.__app = app;
const q = new URLSearchParams(location.search);
const adminCode = takeAdminCode(); // ?admin=CODE (wird sofort aus der Adresszeile entfernt)
app.boot({ guest: q.has('guest') }).then(async () => { if (adminCode && app.p && await adminLogin(app.p, adminCode, true)) { app.save(); app.rerender?.(); } });
window.__brawlReady = true;
import('./ui/screens/online.js').then((m) => { if (location.hash.includes('room=')) setTimeout(() => m.joinFromHash(app), 600); });
