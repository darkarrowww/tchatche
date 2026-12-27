/* Réseau d'abord, copie locale hors connexion. Les IA et les modèles ne passent pas par ici. */
const CACHE = 'tchatche-18';
const SHELL = ['./', 'css/style.css', 'js/app.js', 'js/ui.js', 'js/store.js', 'js/ai.js', 'js/voice.js', 'js/turns.js', 'js/scripts.js', 'js/voice-worker.js', 'js/tts-worker.js', 'js/vad-worker.js', 'js/mic-worklet.js', 'js/phonemes.js', 'js/content.js', 'js/slang.js', 'js/lives.js', 'js/photos.js', 'js/clips.js', 'js/clips-list.js', 'fonts/bricolage.woff2', 'fonts/atkinson-400.woff2', 'fonts/atkinson-700.woff2', 'icons/icon.svg', 'img/maya.webp', 'img/dex.webp', 'img/june.webp', 'img/arthur.webp', 'img/kemi.webp', 'img/kayla.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('tchatche-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  /* Safari demande l'audio par morceaux (Range) : on le laisse parler directement au serveur. */
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/(audio|vendor)\//.test(url.pathname) || e.request.headers.has('range')) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
