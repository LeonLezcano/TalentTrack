/**
 * TalentTrack Service Worker (PWA Offline-First & Anti-Stale)
 * Network-First for HTML & version.json; Cache-First with background refresh for static assets.
 */

const CACHE_NAME = 'talenttrack-cache-v1.0.12';
const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './src/main.js',
  './src/sw-register.js',
  './src/utils/icons.js',
  './src/utils/sanitizer.js',
  './src/utils/notifier.js',
  './src/utils/authService.js',
  './src/utils/signature.js',
  './src/utils/rateLimiter.js',
  './src/utils/imageUploadService.js',
  './src/state/store.js',
  './src/state/initialData.js',
  './src/modules/compliance/expirationEngine.js',
  './src/modules/compliance/alertDispatcher.js',
  './src/modules/skills/skillsEngine.js',
  './src/modules/training/trainingEngine.js',
  './src/modules/epp/eppEngine.js',
  './src/modules/leaves/leaveEngine.js',
  './src/modules/payroll/payrollEngine.js',
  './src/modules/payroll/cctCatalog.js',
  './src/modules/payroll/lsdExporter.js',
  './src/modules/reports/exporter.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[ServiceWorker] Pre-cache warning:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Bypass cross-origin and API/Firestore traffic
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/') || url.pathname.includes('firestore')) return;

  const isNavigation = event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/';
  const isVersionCheck = url.pathname.endsWith('version.json') || url.pathname.endsWith('sw.js');

  if (isNavigation || isVersionCheck) {
    // Network-First with cache fallback
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !url.pathname.endsWith('sw.js')) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Cache-First with background refresh for static assets
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const networkFetch = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});
