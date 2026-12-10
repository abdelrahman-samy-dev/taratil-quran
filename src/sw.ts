/// <reference lib="webworker" />
/**
 * Taratil service worker.
 * - Precaches the app shell (injected by vite-plugin-pwa).
 * - Quran text, mushaf layout and page fonts: cache-first, kept for offline reading.
 * - Recitations downloaded by the user: served from cache with Range support.
 * - Live APIs: stale-while-revalidate or network-first.
 */
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { RangeRequestsPlugin } from 'workbox-range-requests';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope;

const AUDIO_CACHE = 'taratil-audio-offline';
const LEGACY = [/^taratil-pwa-v\d+$/, /^taratil-api-cache-v\d+$/, /^mushaf-pages-v\d+$/];

self.addEventListener('install', (event) => {
  // Users coming from v3 have a cache-first worker serving the old shell; replace it right away.
  event.waitUntil(
    caches.keys().then((names) => {
      if (names.some((n) => LEGACY.some((re) => re.test(n)))) return self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      const legacy = names.filter((n) => LEGACY.some((re) => re.test(n)));
      await Promise.all(legacy.map((n) => caches.delete(n)));
      if (legacy.length) {
        // Reload pages still running the v3 code so they pick up the new app.
        const clients = await self.clients.matchAll({ type: 'window' });
        for (const c of clients) void c.navigate(c.url);
      }
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Tapping a prayer reminder opens the prayer screen.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data as { url?: string } | null)?.url ?? '/prayer';
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (clients) => {
      const c = clients[0];
      if (!c) return self.clients.openWindow(target).then(() => undefined);
      // Navigate inside the running app (no reload, so a recitation keeps playing).
      await c.focus();
      c.postMessage({ type: 'NAVIGATE', url: target });
    }),
  );
});

clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// SPA navigation → app shell (works offline).
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/data\//, /^\/sw\.js/] }));

const ok = new CacheableResponsePlugin({ statuses: [0, 200] });

// Static Quran data shipped with the app: instant from cache, refreshed in the
// background so corrections reach installed apps.
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/data/'),
  new StaleWhileRevalidate({
    cacheName: 'taratil-quran-data-v2',
    plugins: [new CacheableResponsePlugin({ statuses: [200] }), new ExpirationPlugin({ maxEntries: 1000 })],
  }),
);

// Reciter portraits and banner photos: kept once seen, so they work offline.
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/img/'),
  new CacheFirst({
    cacheName: 'taratil-images-v1',
    plugins: [new CacheableResponsePlugin({ statuses: [200] }), new ExpirationPlugin({ maxEntries: 120, purgeOnQuotaError: true })],
  }),
);

// YouTube thumbnails in the library.
registerRoute(
  ({ url }) => url.hostname === 'i.ytimg.com',
  new CacheFirst({
    cacheName: 'taratil-thumbs-v1',
    plugins: [ok, new ExpirationPlugin({ maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true })],
  }),
);

// QCF v2 per-page mushaf fonts.
registerRoute(
  ({ url }) => /(^|\.)qurancdn\.com$|quran\.foundation$/.test(url.hostname) && url.pathname.includes('/fonts/'),
  new CacheFirst({
    cacheName: 'taratil-mushaf-fonts-v1',
    plugins: [ok, new ExpirationPlugin({ maxEntries: 640, purgeOnQuotaError: true })],
  }),
);

// The list of recitations that have timings changes over time.
registerRoute(
  ({ url }) => url.hostname.endsWith('mp3quran.net') && url.pathname.endsWith('/ayat_timing/reads'),
  new StaleWhileRevalidate({ cacheName: 'taratil-api-v1', plugins: [ok] }),
);

// Verse timings never change for a given recitation.
registerRoute(
  ({ url }) => url.hostname.endsWith('mp3quran.net') && url.pathname.includes('/ayat_timing'),
  new CacheFirst({
    cacheName: 'taratil-timings-v1',
    plugins: [ok, new ExpirationPlugin({ maxEntries: 400, purgeOnQuotaError: true })],
  }),
);

// Reciter & radio lists.
registerRoute(
  ({ url }) => url.hostname.endsWith('mp3quran.net') && url.pathname.startsWith('/api/'),
  new StaleWhileRevalidate({ cacheName: 'taratil-api-v1', plugins: [ok] }),
);

// Tafsir texts (alquran.cloud, and the pinned tafsir_api books on jsDelivr).
registerRoute(
  ({ url }) =>
    url.hostname === 'api.alquran.cloud' || (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/gh/spa5k/tafsir_api@')),
  new CacheFirst({
    cacheName: 'taratil-tafsir-v1',
    plugins: [ok, new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 90, purgeOnQuotaError: true })],
  }),
);

// Hadith collections.
registerRoute(
  ({ url }) => url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/hadith-api'),
  new CacheFirst({
    cacheName: 'taratil-hadith-v1',
    plugins: [ok, new ExpirationPlugin({ maxEntries: 30, purgeOnQuotaError: true })],
  }),
);

// City search.
registerRoute(
  ({ url }) => url.hostname === 'geocoding-api.open-meteo.com',
  new NetworkFirst({ cacheName: 'taratil-geo-v1', networkTimeoutSeconds: 6, plugins: [ok] }),
);

// Recitations the user downloaded: serve from cache (with Range for seeking); otherwise stream.
registerRoute(
  // Only recitation files; live radio streams bypass the worker entirely.
  ({ url }) => url.hostname.endsWith('mp3quran.net') && /\.mp3$/i.test(url.pathname),
  async ({ request }) => {
    const cache = await caches.open(AUDIO_CACHE);
    const hit = await cache.match(request.url);
    if (hit) {
      const range = new RangeRequestsPlugin();
      const res = await range.cachedResponseWillBeUsed!({
        cacheName: AUDIO_CACHE,
        request,
        cachedResponse: hit,
        event: undefined as unknown as ExtendableEvent,
        state: {},
      } as never);
      return (res as Response | undefined) ?? hit;
    }
    return fetch(request);
  },
);
