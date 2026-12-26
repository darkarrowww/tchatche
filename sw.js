/* Réseau d'abord, copie locale hors connexion. Les IA et les modèles ne passent pas par ici. */
const CACHE = 'tchatche-5';
const SHELL = ['./', 'css/style.css', 'js/app.js', 'js/ui.js', 'js/store.js', 'js/ai.js', 'js/voice.js', 'js/voice-worker.js', 'js/content.js', 'js/slang.js', 'fonts/bricolage.woff2', 'fonts/atkinson-400.woff2', 'fonts/atkinson-700.woff2', 'icons/icon.svg', 'img/maya.webp', 'img/dex.webp', 'img/june.webp', 'img/arthur.webp', 'img/kemi.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('tchatche-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
