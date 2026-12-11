/* ============================================================
   HALID SHOP — service worker
   Stratégie :
     - pages et scripts de l'app : réseau d'abord, cache en secours
     - CDN, images, polices    : cache d'abord
   Un fichier absent ne doit JAMAIS bloquer l'installation.
   ============================================================ */
const CACHE_VERSION = 'halid-shop-v31';

const CACHE_URLS = [
  './',
  './index.html',
  './app.html',
  './worker.html',
  './styles.css',
  './splash.js',
  './db.js',
  './cloud.js',
  './ui.js',
  './assistant.js',
  './app.js',
  './report-wizard.js',
  './pdf.js',
  './manifest.json',
  './image/icon-192.png',
  './image/icon-512.png',
  './image/icon-maskable-512.png',
  './image/apple-touch-icon.png',
  './image/favicon.ico',
  './image/logo-mark.png',
  './image/logo-mark-blanc.png',
  './image/logo-complet-blanc.png',
  './image/logo-texte.png',
  './vendor/css/bootstrap.min.css',
  './vendor/js/bootstrap.bundle.min.js',
  './vendor/fa/css/all.min.css',
  './vendor/fa/webfonts/fa-solid-900.woff2',
  './vendor/fa/webfonts/fa-regular-400.woff2',
  './vendor/js/sql-wasm.js',
  './vendor/js/sql-wasm.wasm',
  './vendor/js/jspdf.umd.min.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache =>
      // Chaque fichier est mis en cache séparément : un fichier manquant
      // ne bloque plus l'installation du service worker.
      Promise.all(CACHE_URLS.map(url => cache.add(url).catch(() => null)))
    )
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const isOwnCode = url.origin === location.origin && /\.(html|js|css)$|\/$/.test(url.pathname);

  // Pages et scripts : réseau d'abord (les mises à jour sont visibles tout de
  // suite), cache en secours hors-ligne.
  if (isOwnCode) {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          if (res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then(c => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(event.request).then(c => c || caches.match('./index.html'))
        )
    );
    return;
  }

  // Le reste (CDN, images) : cache d'abord.
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request)
      .then(res => {
        if (res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(c => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => null))
  );
});

/* ------------------------------------------------------------------
   CLIC SUR UNE NOTIFICATION

   Une notification arrivée alors que l'application était fermée doit
   ramener l'utilisateur directement sur l'élément concerné (le rapport,
   la sortie de caisse, le manquant) et non sur la page d'accueil.
   ------------------------------------------------------------------ */
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const cible = (event.notification.data && event.notification.data.link) || 'app.html#notifications';
  /* « reports:lxxxx » -> page « reports » + référence du rapport. */
  const [page, ref] = String(cible).split(':');
  const url = page.endsWith('.html') ? page : 'app.html?go=' + encodeURIComponent(page) + (ref ? '&ref=' + encodeURIComponent(ref) : '');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      for (const c of clients) {
        if (c.url.indexOf('app.html') !== -1) {
          c.postMessage({ type: 'ouvrir', page: page, ref: ref || '' });
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
