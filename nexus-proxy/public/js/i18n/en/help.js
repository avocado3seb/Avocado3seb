export default {
  help: {
    lead: 'Guides for every feature – from the first steps to troubleshooting.',
    search: 'Search help …',
    results: '{n} results for “{q}”',
    noResults: 'There is no article for that',
    noResultsText: 'Try another keyword or ask us your question directly.',
    stuckTitle: 'Didn’t find what you need?',
    stuckText: 'Have a look at the frequently asked questions or write to us – we’re happy to help.',
    toFaq: 'Go to the FAQ',
    toContact: 'Get in touch',
    articles: '{n} articles',
    cat: {
      start: { title: 'Getting started', text: 'Up and running in a few minutes.' },
      browse: { title: 'Browsing & tabs', text: 'Open, switch and understand pages.' },
      organize: { title: 'Staying organized', text: 'Favorites, history and statistics.' },
      privacy: { title: 'Security & privacy', text: 'How we protect you – and what you control.' },
      account: { title: 'Account & settings', text: 'Password, devices, design, smartphone.' },
      trouble: { title: 'Troubleshooting', text: 'When something does not work as expected.' },
    },
    a: {
      'first-steps': {
        title: 'Getting started with NEXUS PROXY',
        text: ['NEXUS PROXY opens reviewed websites through a protected server. You use it like an ordinary browser – with tabs, favorites and history.'],
        steps: ['Create an account (a username and password are enough).', 'On the home page pick a popular site, or type an address or search term into the big bar.', 'The page opens in the browser area. Use the star to save it as a favorite.'],
      },
      'address-bar': {
        title: 'The address and search bar',
        text: ['You can enter a web address (e.g. wikipedia.org) or a search term. NEXUS works out what you mean: addresses are opened, everything else is searched with your default search engine.', 'While typing, suggestions appear from your favorites, your history, the approved sites and – if enabled – the search engine. Choose a suggestion with the arrow keys and open it with Enter.', 'Next to the bar you pick the search engine. The choice applies immediately and stays saved.'],
      },
      shortcuts: {
        title: 'Keyboard shortcuts',
        text: ['The keyboard makes things faster: “/” or Ctrl/Cmd + K jumps to the address and search bar, Alt + ← and Alt + → go back and forward, Alt + T opens a new tab, Alt + W closes it, Alt + R or F5 reloads and Alt + H opens the home page. “?” shows the full overview.'],
      },
      tabs: {
        title: 'Working with tabs',
        text: ['Every tab keeps its own page and its own history. “+” opens a new tab, “×” closes it. Click a tab to switch; the middle mouse button closes it quickly.', 'Your tabs are kept: when you reload the page or sign in again later, they are back. Up to 12 tabs can be open at once.'],
      },
      navigation: {
        title: 'Back, forward and reload',
        text: ['The arrows left of the address bar move through the history of the current tab. “Reload” fetches the page again; “Home” jumps to the NEXUS home page. While a page loads, a progress bar shows the status.'],
      },
      'what-works': {
        title: 'What works – and what doesn’t',
        text: ['NEXUS displays pages without scripts, because third-party code is the biggest security risk. Articles, reference works, news, documentation and forums work well: text, images, tables and layout are preserved.', 'Not possible are pages that show nothing without scripts (web apps such as webmail, maps, online banking), sign-ins and other submitting forms. Search forms (GET) work.'],
      },
      'request-site': {
        title: 'Requesting a site',
        text: ['Only domains approved by the administration are opened. If a site is missing you can suggest it:'],
        steps: ['Enter the address. If it is not approved, a notice appears with a “Request approval” button.', 'Briefly describe what you need the site for and send the request.', 'The administration reviews it. Once approved, the site can be opened right away.'],
      },
      favorites: {
        title: 'Saving and managing favorites',
        text: ['Click the star in the address bar to save the current page. Under “Favorites” you can rename entries, delete them, sort them into categories and reorder them by drag and drop. Alternatively sort by name, date or frequency.', 'Deleted by accident? An “Undo” appears right after deleting.'],
      },
      categories: {
        title: 'Categories for favorites',
        text: ['Your own categories help organize favorites. Create them under “Favorites → Categories → New category”, give them a name and a color, and assign favorites through their menu. The filter chips at the top show one category at a time.'],
      },
      saved: {
        title: 'Saved pages (“Read later”)',
        text: ['Saved pages are like bookmarks with a note: save a page through the browser menu, add a note and find it again later using search. Unlike favorites they do not appear on the home page.'],
      },
      history: {
        title: 'History and search history',
        text: ['Under “History” you see visited pages grouped by day and your earlier searches. You can remove single entries or delete history for the last hour, day, week or everything.', 'If you prefer not to store anything, switch history off under Settings → Privacy.'],
      },
      stats: {
        title: 'Understanding the statistics',
        text: ['The statistics only show your own usage: page views per day, most visited sites, distribution by category, load times and your most active hours. Every chart has a table view.', '“Avg. load” is the average, “p50” the typical value and “p95” the value that 95% of views stay below. You can switch collection off and reset the data at any time.'],
      },
      'how-secure': {
        title: 'How NEXUS PROXY protects you',
        text: ['Every page passes through several independent layers of protection: only approved domains are loaded, insecure connections are upgraded to HTTPS, addresses from internal networks are rejected, scripts and active content are removed and the page is shown in an isolated sandbox. Time and size limits and rate limiting prevent abuse.', 'Important: NEXUS PROXY protects against harmful content but is not an anonymization service. Your history data stays with you – not with the target site.'],
      },
      'privacy-controls': {
        title: 'Controlling your privacy',
        text: ['Under Settings → Privacy you decide what is stored: history, search history, statistics and fetching search suggestions. Features that are switched off store nothing new. Delete data that was already stored under “History” and “Statistics”.'],
      },
      'export-delete': {
        title: 'Exporting data and deleting your account',
        text: ['Under Settings → Data & account you can download all data stored for your account as a JSON file. You can also delete your account there: this permanently removes favorites, history, statistics, settings and profile picture. Your password is required to confirm.'],
      },
      password: {
        title: 'Changing your password and managing devices',
        text: ['A good password is long (at least 10 characters) and not used anywhere else. Change it under Settings → Security; all other devices are signed out in the process.', 'The same area lists all signed-in devices and lets you sign out single ones or all others – handy if you signed in on a device that isn’t yours.'],
      },
      themes: {
        title: 'Customizing design and language',
        text: ['Under Settings → Appearance choose Dark, Light or “Automatic” (follows your operating system), one of four color worlds and whether animations and the animated background should run. If you prefer less motion, turn animations off – NEXUS also respects the system setting “Reduce motion”.', 'Switch the language (German/English) at the top right or under Settings → Language & search.'],
      },
      mobile: {
        title: 'NEXUS PROXY on your smartphone',
        text: ['On small screens the sidebar becomes a navigation bar at the bottom, and all controls are designed for touch. You can add NEXUS to the home screen like an app: in Chrome via the menu “Add to home screen”, in Safari via “Share → Add to Home Screen”.'],
      },
      'not-loading': {
        title: 'A page does not load',
        text: ['When a page does not appear, NEXUS shows a clear message. Common causes and solutions:'],
        steps: ['“Unreachable / timeout”: the target site is not responding. Try again later or use “Reload”.', '“Too large”: the page or file exceeds the size limit.', '“Too many requests”: wait a moment, rate limiting lifts automatically.', 'If the error persists, write to us via the contact form – including the page address.'],
      },
      blocked: {
        title: '“Not approved” or “blocked”',
        text: ['“Not approved” means the domain is not on the allowlist – you can request approval (see “Requesting a site”). “Blocked” means the domain has been classified as unsafe; such pages are deliberately not opened.'],
      },
      'broken-layout': {
        title: 'A page looks different than usual',
        text: ['Because scripts are removed, features that rely on JavaScript are missing: dropdown menus, lazily loaded content, animations, cookie banners and the like. The actual content usually stays readable. For pages that show nothing at all without scripts, NEXUS PROXY is not the right tool.'],
      },
    },
  },
  faq: {
    lead: 'Answers to the most common questions.',
    search: 'Search FAQ …',
    noResults: 'No matching question found',
    stuckTitle: 'Your question isn’t here?',
    stuckText: 'The help center has detailed guides – or write to us directly.',
    toHelp: 'Go to the help center',
    q: {
      what: { q: 'What is NEXUS PROXY?', a: ['A web platform that fetches websites for you on a server, checks and cleans them, and shows them in a protected browser window. You also get tabs, favorites, history, statistics and settings in a modern interface.'] },
      why: { q: 'Why can’t I open every site?', a: ['For security reasons only domains reviewed and approved by the administration (allowlist) are opened. If a site is missing you can suggest it for approval right in the app.'] },
      free: { q: 'Does NEXUS PROXY cost anything?', a: ['Using it is free. Whether and how an operator offers the service is up to the respective operator (see imprint).'] },
      account: { q: 'Do I need an email address for an account?', a: ['No. A username and password are enough. In return there is no “forgot password” email – keep your password safe, for example in a password manager.'] },
      forgot: { q: 'I forgot my password. What now?', a: ['Without a stored email address the password cannot be reset automatically. Contact the administration via the contact form; they can check your account.'] },
      scripts: { q: 'Why don’t some pages work properly?', a: ['NEXUS removes scripts from pages because third-party code is the biggest security risk on the web. Content stays readable, but features that need JavaScript (web apps, maps, live content) do not run.'] },
      login: { q: 'Can I sign in to sites or submit forms?', a: ['No. Only fetches (GET) are passed through. Search forms work; sign-ins and other submitting forms do not. This is intentional: your credentials can never end up on a third-party site through the server.'] },
      anonymous: { q: 'Does NEXUS PROXY make me anonymous?', a: ['The target site only sees the address of the NEXUS server, not yours. But NEXUS is a security and convenience tool, not an anonymization service: the operator can technically see which pages are fetched if you have history enabled. You can switch off history, search history and statistics.'] },
      data: { q: 'Which data is stored?', a: ['Account (password only as a hash), settings, favorites and saved pages – plus, unless you switch them off, history, search history and personal statistics. Everything is visible only to you. Details are in the privacy policy.'] },
      delete: { q: 'How do I delete my data?', a: ['Delete history, search history and statistics in their respective areas. Delete your whole account under Settings → Data & account; before that you can export everything as a JSON file.'] },
      devices: { q: 'Can I use several devices?', a: ['Yes. Sign in on each device – favorites, history and settings are the same everywhere. Under Settings → Security you see all signed-in devices and can sign them out.'] },
      speed: { q: 'Why does loading sometimes take a little longer?', a: ['The page is first fetched and checked by our server before it reaches you. For large pages that takes a moment. You can see load times in your statistics.'] },
      mobile: { q: 'Is there an app?', a: ['NEXUS PROXY runs in the browser on desktop, tablet and smartphone and can be added to the home screen – then it starts like an app, without an address bar.'] },
      offline: { q: 'Does NEXUS PROXY work offline?', a: ['No, because pages are fetched live. If you lose your connection, NEXUS shows a notice and reconnects automatically once you are back online.'] },
      admin: { q: 'How do I become an administrator?', a: ['Administrators are created by the operator on the server (command “npm run admin”). There is deliberately no way to make yourself an administrator in the app.'] },
    },
  },
};
