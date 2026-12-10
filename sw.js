/* Offline-Unterstützung: die App-Dateien werden zwischengespeichert, damit sie auch ohne Netz (z. B. in der Bibliothek) starten.
   Online wird immer beim Server nachgefragt, ob es eine neuere Fassung gibt (cache: 'no-cache'), damit Änderungen sofort ankommen. */
const VERSION = 'lp-v12';
const FILES = ['./', 'index.html', 'css/app.css', 'js/db.js', 'js/md.js', 'js/srs.js', 'js/parse.js', 'js/sync.js', 'js/mindmap.js', 'js/marks.js', 'js/app.js', 'js/search.js', 'js/forge.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Dropbox-Anfragen nie zwischenspeichern
  if (url.pathname.endsWith('version.json')) return; // immer direkt vom Server
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    .then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
