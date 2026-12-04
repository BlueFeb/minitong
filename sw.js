// sw.js — offline app shell for 미니 통장. Owned by the shell agent.
// IMPORTANT: bump VERSION whenever ANY shell/screen/core/asset file changes, otherwise installed
// apps keep serving the old cached copy (cache-first). Add every new file to PRECACHE.

const VERSION = 'v1.0.2'; // = 'v' + APP_VERSION in js/ui/version.js
const SHELL_CACHE = `minitong-shell-${VERSION}`;
const FONT_CACHE = 'minitong-fonts-v1';
const KEEP = [SHELL_CACHE, FONT_CACHE];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Gowun+Dodum&family=Jua&display=swap';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  // bootstrap + shared UI
  './js/app.js',
  './js/ui/dom.js',
  './js/ui/router.js',
  './js/ui/components.js',
  './js/ui/sound.js',
  './js/ui/version.js',
  // core
  './js/core/db.js',
  './js/core/dates.js',
  './js/core/money.js',
  './js/core/catalog.js',
  './js/core/store.js',
  './js/core/rewards.js',
  './js/core/advice.js',
  './js/core/backup.js',
  './js/core/images.js',
  // screens
  './js/screens/onboarding.js',
  './js/screens/home.js',
  './js/screens/settings.js',
  './js/screens/characters.js',
  './js/screens/record.js',
  './js/screens/ledger.js',
  './js/screens/review.js',
  './js/screens/missions.js',
  './js/screens/exchange.js',
  './js/screens/savings.js',
  './js/screens/stickers.js',
  './js/screens/decorate.js',
  // icons
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  // images (characters, stickers, UI)
  './assets/img/bear.png',
  './assets/img/cake.png',
  './assets/img/cat.png',
  './assets/img/cloud.png',
  './assets/img/coin.png',
  './assets/img/cookie.png',
  './assets/img/crown.png',
  './assets/img/cupcake.png',
  './assets/img/dizzy.png',
  './assets/img/dog.png',
  './assets/img/donut.png',
  './assets/img/gem.png',
  './assets/img/gift.png',
  './assets/img/glowstar.png',
  './assets/img/hamster.png',
  './assets/img/heartribbon.png',
  './assets/img/icecream.png',
  './assets/img/lollipop.png',
  './assets/img/milk.png',
  './assets/img/moneybag.png',
  './assets/img/moon.png',
  './assets/img/moonface.png',
  './assets/img/mouse.png',
  './assets/img/pudding.png',
  './assets/img/rabbit.png',
  './assets/img/rainbow.png',
  './assets/img/ribbon.png',
  './assets/img/ring.png',
  './assets/img/sparkheart.png',
  './assets/img/sparkles.png',
  './assets/img/squirrel.png',
  './assets/img/star.png',
  './assets/img/sun.png',
];

// On a local dev server, prefer the network so edits show up immediately (cache = offline fallback).
const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // All or nothing: if ANY shell file cannot be fetched, the install fails and the current
    // (complete) version keeps serving. The browser retries the update later. A half-filled new
    // cache must never replace a complete old one (offline the missing modules could not load).
    const existed = await caches.has(SHELL_CACHE); // same VERSION as the running worker: never delete it
    const cache = await caches.open(SHELL_CACHE);
    const results = await Promise.allSettled(
      PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))),
    );
    const failed = results.map((r, i) => (r.status === 'rejected' ? PRECACHE[i] : null)).filter(Boolean);
    if (failed.length) {
      console.warn('[sw] precache failed, keeping the current version:', failed);
      if (!existed) await caches.delete(SHELL_CACHE); // don't leave a partial cache behind
      throw new Error(`precache failed: ${failed.join(', ')}`);
    }
    // Best effort: keep the Google Fonts stylesheet for offline use (font files are cached on demand).
    try {
      const fontCache = await caches.open(FONT_CACHE);
      const res = await fetch(FONT_CSS, { mode: 'cors', credentials: 'omit' });
      if (res.ok) await fontCache.put(FONT_CSS, res);
    } catch { /* offline during install: fine */ }
    // No skipWaiting() here: the page shows "새 버전이 있어요" and asks us (SKIP_WAITING).
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Reached only after a complete install. Old caches go, then every open window is claimed; each
  // window reloads on 'controllerchange' (js/app.js), so no window mixes old and new code.
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith('minitong-') && !KEEP.includes(n))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

function isFontRequest(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

async function putIfOk(cacheName, request, response) {
  if (!response || !(response.ok || response.type === 'opaque')) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
  } catch { /* quota or opaque issues: ignore */ }
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(event.request, { ignoreVary: true });
  const network = fetch(event.request).then((res) => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(event.request, res.clone()).catch(() => {});
    return res;
  }).catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  // Offline and never cached: an empty stylesheet keeps the console clean; system fonts are used.
  if (new URL(event.request.url).hostname === 'fonts.googleapis.com') {
    return new Response('', { status: 200, headers: { 'Content-Type': 'text/css' } });
  }
  return new Response('', { status: 504, statusText: 'offline' });
}

async function shellFallback(request) {
  if (request.mode === 'navigate') {
    const cache = await caches.open(SHELL_CACHE);
    return (await cache.match('./index.html')) || (await cache.match('./'));
  }
  return null;
}

async function cacheFirst(event) {
  const { request } = event;
  const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && res.ok && res.type === 'basic') event.waitUntil(putIfOk(SHELL_CACHE, request, res.clone()));
    return res;
  } catch (err) {
    const fb = await shellFallback(request);
    if (fb) return fb;
    throw err;
  }
}

async function networkFirst(event) {
  const { request } = event;
  try {
    const res = await fetch(request);
    if (res && res.ok && res.type === 'basic') event.waitUntil(putIfOk(SHELL_CACHE, request, res.clone()));
    return res;
  } catch (err) {
    const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    const fb = await shellFallback(request);
    if (fb) return fb;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return; // never touch non-GET
  let url;
  try { url = new URL(request.url); } catch { return; }
  if (isFontRequest(url)) {
    event.respondWith(staleWhileRevalidate(event));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.headers.has('range')) return;
  event.respondWith(IS_LOCAL ? networkFirst(event) : cacheFirst(event));
});
