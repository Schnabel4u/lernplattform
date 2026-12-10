/* Offline-Unterstützung: die App-Dateien werden zwischengespeichert, damit sie auch ohne Netz (z. B. in der Bibliothek) starten. */
const VERSION = 'lp-v6';
const FILES = ['./', 'index.html', 'css/app.css', 'js/db.js', 'js/md.js', 'js/srs.js', 'js/parse.js', 'js/sync.js', 'js/mindmap.js', 'js/marks.js', 'js/app.js', 'js/search.js', 'js/forge.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Dropbox-Anfragen nie zwischenspeichern
  // Erst Netz (damit Updates sofort ankommen), sonst Zwischenspeicher
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
