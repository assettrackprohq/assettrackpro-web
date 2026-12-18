/* AssetTrackPro — service worker (offline app shell for the Field App)
 *
 * What it does
 *   • Lets the Field App open with no signal: the page, icons and the small helper libraries are cached.
 *   • Always tries the network first for the app page, so a new deployment reaches users straight
 *     away; the cached copy is only used when the network is down or very slow (> 4 s).
 *   • NEVER touches Supabase (data, login, photos) or anything on the Admin App — those always go
 *     straight to the network. Captured assets are queued by the app itself, not by this file.
 *
 * To force every phone to drop its old cache after an important release, change VERSION below.
 * Emergency off-switch: replace this file with one that only calls self.registration.unregister().
 */
const VERSION = 'atp-sw-2026.12.18-1';
const SHELL_CACHE = VERSION + '-shell';
const LIB_CACHE = VERSION + '-libs';
const NAV_TIMEOUT_MS = 4000;

const SHELL_URLS = ['/field-app', '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png'];
const LIB_HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // one failing file must not stop the whole install
    await Promise.allSettled(SHELL_URLS.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, LIB_CACHE]);
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('atp-sw-') && !keep.has(n)).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

function networkFirstWithTimeout(request, cacheName, fallbackUrl) {
  return new Promise((resolve) => {
    let settled = false;
    const fromCache = async () => (await caches.match(request)) || (fallbackUrl ? await caches.match(fallbackUrl) : undefined);
    const timer = setTimeout(async () => {
      const cached = await fromCache();
      if (cached && !settled) { settled = true; resolve(cached); }
    }, NAV_TIMEOUT_MS);
    fetch(request).then(async (res) => {
      clearTimeout(timer);
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(cacheName).then((c) => c.put(request, copy)).catch(() => {});
      }
      if (!settled) { settled = true; resolve(res); }
    }).catch(async () => {
      clearTimeout(timer);
      const cached = await fromCache();
      if (!settled) { settled = true; resolve(cached || Response.error()); }
    });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;                       // saves, uploads, logins: never cached
  const url = new URL(req.url);

  // Third-party libraries and fonts: cache-first
  if (LIB_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      const cache = await caches.open(LIB_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }

  // Anything else on another host (Supabase, maps, payment…): leave it alone
  if (url.origin !== self.location.origin) return;

  // The Field App page itself
  if (req.mode === 'navigate' && url.pathname.startsWith('/field-app')) {
    event.respondWith(networkFirstWithTimeout(req, SHELL_CACHE, '/field-app'));
    return;
  }

  // Icons and manifest: serve cached copy instantly, refresh in the background
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.json') {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(req);
      const refresh = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || refresh;
    })());
  }
  // everything else (Admin App, verify page, etc.): default browser behaviour
});
