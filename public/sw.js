// Service Worker: App-Shell offline, API/Funktionen immer live.
const CACHE = 'kb-v30';
const SHELL = [
  '/', '/index.html', '/manifest.webmanifest',
  '/assets/css/tailwind.css', '/assets/css/extras.css', '/assets/css/account.css', '/assets/css/main.css', '/assets/css/responsive.css', '/assets/css/design.css',
  '/assets/js/tv.js', '/assets/js/gutschein.js', '/assets/js/extras.js', '/assets/js/account.js', '/assets/js/social.js', '/assets/js/main.js',
  '/assets/js/i18n/i18n.js', '/assets/js/i18n/more.js', '/assets/js/i18n/extra.js', '/assets/js/i18n/cal.js', '/assets/js/i18n/community.js', '/assets/js/i18n/polish.js',
  '/assets/img/logo.webp', '/assets/img/logo-trim.webp'
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/.netlify/') || u.pathname.includes('employee_portal') || u.pathname.endsWith('.mp4')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('/index.html'))));
});
