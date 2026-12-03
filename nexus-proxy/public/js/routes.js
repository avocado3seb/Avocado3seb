// Routentabelle der Single-Page-App. Wird vom Client (Router) UND vom Server
// (korrekte 404-Statuscodes, Seitentitel) importiert – deshalb ohne DOM-Abhängigkeiten.
//
// auth: 'public' = ohne Anmeldung, 'user' = Anmeldung nötig, 'admin' = Administrator,
// 'guest' = nur für Abgemeldete (Landing).

/** @type {Array<{path:string, view:string, auth:'public'|'user'|'admin'|'guest', title:string, nav?:string}>} */
export const ROUTES = [
  { path: '/', view: 'home', auth: 'user', title: 'nav.home', nav: 'home' },
  { path: '/welcome', view: 'landing', auth: 'guest', title: 'nav.welcome' },
  { path: '/login', view: 'auth', auth: 'guest', title: 'auth.login' },
  { path: '/register', view: 'auth', auth: 'guest', title: 'auth.register' },
  { path: '/browser', view: 'browser', auth: 'user', title: 'nav.browser', nav: 'browser' },
  { path: '/favorites', view: 'favorites', auth: 'user', title: 'nav.favorites', nav: 'favorites' },
  { path: '/saved', view: 'saved', auth: 'user', title: 'nav.saved', nav: 'saved' },
  { path: '/history', view: 'history', auth: 'user', title: 'nav.history', nav: 'history' },
  { path: '/stats', view: 'stats', auth: 'user', title: 'nav.stats', nav: 'stats' },
  { path: '/settings', view: 'settings', auth: 'user', title: 'nav.settings', nav: 'settings' },
  { path: '/profile', view: 'profile', auth: 'user', title: 'nav.profile', nav: 'profile' },
  { path: '/admin', view: 'admin', auth: 'admin', title: 'nav.admin', nav: 'admin' },
  { path: '/help', view: 'help', auth: 'public', title: 'nav.help' },
  { path: '/faq', view: 'faq', auth: 'public', title: 'nav.faq' },
  { path: '/contact', view: 'contact', auth: 'public', title: 'nav.contact' },
  { path: '/imprint', view: 'legal', auth: 'public', title: 'nav.imprint' },
  { path: '/privacy', view: 'legal', auth: 'public', title: 'nav.privacy' },
  { path: '/about', view: 'about', auth: 'public', title: 'nav.about' },
];

export function matchRoute(pathname) {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTES.find((r) => r.path === clean) || null;
}
