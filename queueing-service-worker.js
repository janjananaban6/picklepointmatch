/*
 * Queueing offline shell.
 * - Cache the authenticated Queueing document locally on this browser.
 * - Cache same-origin JS/CSS/images/fonts so refresh works without internet.
 * - Never cache /api responses; shared writes remain queued by script.js and
 *   are replayed when the authenticated server connection returns.
 */
'use strict';

const QUEUEING_SHELL_CACHE = 'ppm-queueing-shell-v2';
const QUEUEING_ASSET_CACHE = 'ppm-queueing-assets-v2';
const QUEUEING_SHELL_URL = new URL('/queueing', self.location.origin).href;
const QUEUEING_CORE_ASSETS = [
  '/style.css',
  '/searchbar-device-fix.css',
  '/network-skeleton.css',
  '/queueing-refresh.css',
  '/queueing-premium-fonts.css',
  '/session-brand.css',
  '/session-settings-polish.css',
  '/network-skeleton.js',
  '/tab-auth.js',
  '/auth-session.js',
  '/queueing-app-loader.js',
  '/script.js',
  '/pickleball-p-emblem.png',
  '/live-session-indicator.png',
  '/team-player-empty-icon.png',
  ...Array.from({length: 21}, (_, index) => `/registration-avatar-${String(index + 1).padStart(2, '0')}.png`)
];
const STATIC_ASSET_PATTERN = /\.(?:js|css|png|jpe?g|svg|ico|woff2?|ttf|otf)$/i;

function normalizedQueueingShellRequest() {
  return new Request(QUEUEING_SHELL_URL, {credentials: 'same-origin'});
}

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, {signal: controller.signal});
  } finally {
    clearTimeout(timeout);
  }
}

async function cacheSuccessfulAsset(request, response) {
  if (!response || !response.ok || response.type === 'opaque') return;
  const cache = await caches.open(QUEUEING_ASSET_CACHE);
  const cacheKey = new Request(new URL(request.url).origin + new URL(request.url).pathname);
  await cache.put(cacheKey, response.clone());
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const shellCache = await caches.open(QUEUEING_SHELL_CACHE);
    // A successful online visit installs the offline document and app bundle.
    // Keep failures non-fatal so a temporarily missing optional asset cannot
    // prevent the offline worker from activating.
    const shellPromise = fetchWithTimeout(normalizedQueueingShellRequest(), 4500)
      .then(async response => {
        if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html')) {
          await shellCache.put(QUEUEING_SHELL_URL, response.clone());
        }
      }).catch(() => {});
    const assetCache = await caches.open(QUEUEING_ASSET_CACHE);
    const assetPromises = QUEUEING_CORE_ASSETS.map(async path => {
      try {
        const request = new Request(new URL(path, self.location.origin).href, {credentials: 'same-origin'});
        const response = await fetchWithTimeout(request, 4500);
        await cacheSuccessfulAsset(request, response);
      } catch (_) {}
    });
    await Promise.all([shellPromise, ...assetPromises]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([QUEUEING_SHELL_CACHE, QUEUEING_ASSET_CACHE]);
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('ppm-queueing-') && !keep.has(name)).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate' && (url.pathname === '/queueing' || url.pathname === '/queueing.html')) {
    event.respondWith((async () => {
      try {
        if (self.navigator && self.navigator.onLine === false) {
          const offlineCached = await caches.match(QUEUEING_SHELL_URL);
          if (offlineCached) return offlineCached;
        }
        const response = await fetchWithTimeout(request, 1500);
        // Do not replace the saved Queueing app with a login redirect or error.
        if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html')) {
          const cache = await caches.open(QUEUEING_SHELL_CACHE);
          await cache.put(QUEUEING_SHELL_URL, response.clone());
        }
        return response;
      } catch (_) {
        const cached = await caches.match(QUEUEING_SHELL_URL);
        if (cached) return cached;
        return new Response('Queueing is not cached on this device yet. Connect to the internet and open Queueing once, then it can work offline.', {
          status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}
        });
      }
    })());
    return;
  }

  if (STATIC_ASSET_PATTERN.test(url.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetchWithTimeout(request, 3000);
        if (response.ok) await cacheSuccessfulAsset(request, response);
        return response;
      } catch (_) {
        const cached = await caches.match(request, {ignoreSearch: true});
        if (cached) return cached;
        throw new Error(`Offline asset unavailable: ${url.pathname}`);
      }
    })());
  }
});
