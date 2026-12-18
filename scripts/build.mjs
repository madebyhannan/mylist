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
  bundle: true, minify: true, outdir: out, entryNames: 'app-' + version,
  target: ['safari16', 'chrome108'], legalComments: 'eof', logLevel: 'info'
});
let html = await readFile(resolve(src, 'index.html'), 'utf8');
html = html.replaceAll('./app.js', './app-' + version + '.js').replaceAll('./app.css', './app-' + version + '.css');
await writeFile(resolve(out, 'index.html'), html);
for (const name of names.filter(n => n.endsWith('.png') || n.endsWith('.txt') || n === 'manifest.webmanifest')) await copyFile(resolve(src, name), resolve(out, name));
await writeFile(resolve(out, 'version.txt'), 'MyList 1.0.0 R1 ' + version + '\n');
await writeFile(resolve(out, '.nojekyll'), '');
const files = (await readdir(out)).filter(n => n !== '.nojekyll').map(n => './' + n);
const worker = `// One immutable precached app shell per version and installation scope.
const PREFIX = 'mylist-shell-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(file => new Request(file, {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if (event.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match('./index.html')).then(hit => hit || fetch(event.request)));
    return;
  }
  if (!FILES.some(file => new URL(file, scope).href === url.href)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(hit => hit || fetch(event.request)));
});
`;
await writeFile(resolve(out, 'sw.js'), worker);
console.log('MyList 1.0.0 R1 build', version, 'complete:', files.length, 'precached files');
