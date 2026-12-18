// Cache the verified canonical app shell, never a login or redirected response.
const SCOPE = new URL(self.registration.scope);
const ROOT = new URL('./', SCOPE).href;
const INDEX = new URL('./index.html', SCOPE).href;
const PREFIX = 'mylist-shell-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + '96643bd0ec70696b';
const FILES = ["./app-96643bd0ec70696b.css","./app-96643bd0ec70696b.js","./apple-touch-icon.png","./icon-192.png","./icon-512.png","./icon-maskable.png","./manifest.webmanifest","./third-party-notices.txt","./version.txt"];
function cleanResponse(response, body) {
  const headers = new Headers(response.headers);
  // Fetch supplies decoded bytes. Remove transfer metadata and the redirect flag
  // by returning a new Response, including on navigation from the offline cache.
  for (const name of ['content-encoding','content-length','transfer-encoding','location']) headers.delete(name);
  return new Response(body ?? response.body, {status: response.status, statusText: response.statusText, headers});
}
async function installShell() {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(ROOT, {cache:'reload', credentials:'same-origin'});
    if (!response.ok || ![ROOT, INDEX].includes(response.url) || !response.headers.get('content-type')?.includes('text/html')) throw new Error('App shell unavailable');
    const html = await response.text();
    if (!html.includes('<title>MyList</title>') || !html.includes('app-96643bd0ec70696b.js')) throw new Error('Unexpected app shell');
    await cache.put(ROOT, cleanResponse(response, html));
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
    if (url.search || ![SCOPE.pathname, new URL(INDEX).pathname].includes(url.pathname)) return;
    event.respondWith(caches.open(CACHE).then(cache => cache.match(ROOT)).then(hit => hit ? cleanResponse(hit) : fetch(event.request)));
    return;
  }
  if (!FILES.some(file => new URL(file, SCOPE).href === url.href)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(hit => hit || fetch(event.request)));
});
