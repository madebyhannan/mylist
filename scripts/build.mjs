import { mkdir, readFile, writeFile, readdir, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'src'), out = resolve(root, 'dist');
const names = (await readdir(src)).sort();
const hash = createHash('sha256');
for (const name of names) hash.update(name).update(await readFile(resolve(src, name)));
hash.update(await readFile(fileURLToPath(import.meta.url)));
hash.update(await readFile(resolve(root, 'package-lock.json')));
const version = hash.digest('hex').slice(0, 16);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await esbuild.build({
  entryPoints: [resolve(src, 'main.js')],
  bundle: true, format: 'esm', minify: true, outdir: out, entryNames: 'app-' + version,
  target: ['safari16', 'chrome108'], legalComments: 'eof', logLevel: 'info'
});
let html = await readFile(resolve(src, 'index.html'), 'utf8');
html = html.replaceAll('./app.js', './app-' + version + '.js').replaceAll('./app.css', './app-' + version + '.css');
await writeFile(resolve(out, 'index.html'), html);
await writeFile(resolve(out, 'index-' + version + '.html'), html);
for (const name of names.filter(n => n.endsWith('.png') || n.endsWith('.txt') || n === 'manifest.webmanifest')) await copyFile(resolve(src, name), resolve(out, name));
await writeFile(resolve(out, 'version.txt'), 'MyList 1.0.6 R7 ' + version + '\n');
await writeFile(resolve(out, '.nojekyll'), '');
const files = (await readdir(out)).filter(n => !['.nojekyll', 'index.html', 'index-' + version + '.html', 'version.txt'].includes(n)).map(n => './' + n);
const worker = `// Cache the verified canonical app shell, never a login or redirected response.
const SCOPE = new URL(self.registration.scope);
const ROOT = new URL('./', SCOPE).href;
const INDEX = new URL('./index.html', SCOPE).href;
const SHELL = new URL('./index-${version}.html', SCOPE).href;
const VERSION = new URL('./version.txt', SCOPE).href;
const RELEASE = 'MyList 1.0.6 R7 ${version}\\n';
const PREFIX = 'mylist-shell-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(files)};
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
    if (!html.includes('<title>MyList</title>') || !html.includes('app-${version}.js')) throw new Error('Unexpected app shell');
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
`;
// Stable URL for R1-R5; immutable worker for newer update checks.
await writeFile(resolve(out, 'sw.js'), worker);
await writeFile(resolve(out, 'sw-' + version + '.js'), worker);
console.log('MyList 1.0.6 R7 build', version, 'complete:', files.length + 1, 'precached files');
