// Cache the verified canonical app shell, never a login or redirected response.
const SCOPE = new URL(self.registration.scope);
const ROOT = new URL('./', SCOPE).href;
const INDEX = new URL('./index.html', SCOPE).href;
const SHELL = new URL('./index-c412ae011c2aba3e.html', SCOPE).href;
const VERSION = new URL('./version.txt', SCOPE).href;
const RELEASE = 'MyList 1.0.6 R7 c412ae011c2aba3e\n';
const PREFIX = 'mylist-shell-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + 'c412ae011c2aba3e';
const FILES = ["./app-c412ae011c2aba3e.css","./app-c412ae011c2aba3e.js","./apple-touch-icon.png","./icon-192.png","./icon-512.png","./icon-maskable.png","./manifest.webmanifest","./third-party-notices.txt"];
function cleanResponse(response, body) {
  const headers = new Headers(response.headers);
  // Fetch supplies decoded bytes. Remove transfer metadata and the redirect flag
  // by returning a new Response, including on navigation from the offline cache.
  for (const name of ['content-encoding','content-length','transfer-encoding','location']) headers.delete(name);
  headers.set('cache-control', 'no-store');
  return new Response(body ?? response.body, {status: response.status, statusText: response.statusText, headers});
}
async function installShell() {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(SHELL, {cache:'reload', credentials:'same-origin', redirect:'error'});
    if (!response.ok || response.url !== SHELL || response.redirected || !response.headers.get('content-type')?.includes('text/html')) throw new Error('App shell unavailable');
    const html = await response.text();
    if (!html.includes('<title>MyList</title>') || !html.includes('app-c412ae011c2aba3e.js')) throw new Error('Unexpected app shell');
    await cache.put(ROOT, cleanResponse(response, html));
    // The live version file is a release pointer, not part of this shell.
    // Cache the exact worker's version so an old CDN response cannot poison it.
    await cache.put(VERSION, new Response(RELEASE, {headers:{'content-type':'text/plain', 'cache-control':'no-store'}}));
    for (const file of FILES) {
      const target = new URL(file,SCOPE).href;
      const asset = await fetch(target,{cache:'reload',credentials:'same-origin',redirect:'error'});
      if (!asset.ok || asset.url !== target || asset.redirected || asset.headers.get('content-type')?.includes('text/html')) throw new Error('App asset unavailable');
      await cache.put(target, asset);
    }
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
  // R1 users may be unable to open a tab at all. Activate the repaired worker
  // immediately after the complete verified shell has been cached.
  await self.skipWaiting();
}
self.addEventListener('install', event => event.waitUntil(installShell()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  if (event.request.mode === 'navigate') {
    // Never intercept the host's authentication flow or other routes.
    if (url.search || ![ROOT, INDEX, SHELL].includes(url.href)) return;
    event.respondWith(caches.open(CACHE).then(cache => cache.match(ROOT)).then(hit => hit ? cleanResponse(hit) : fetch(event.request)));
    return;
  }
  if (url.href !== VERSION && !FILES.some(file => new URL(file, SCOPE).href === url.href)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(hit => hit || fetch(event.request)));
});
