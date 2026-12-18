// A fresh release pointer is deliberately outside the service worker cache.
// Immutable worker and shell URLs identify the exact complete build, even
// while a CDN edge still serves the preceding homepage or stable worker.
export function parseRelease(text) {
  const match = /^MyList (\d+\.\d+\.\d+) R(\d+) ([a-f0-9]{16})$/.exec(String(text).trim());
  if (!match) return null;
  const revision = Number(match[2]);
  if (!Number.isSafeInteger(revision) || revision < 1) return null;
  return { version: match[1], revision, hash: match[3] };
}

export const isNewer = (candidate, current) => Boolean(candidate && current && candidate.revision > current.revision);

export function installUpdates(busy, report = () => {}) {
  if (!('serviceWorker' in navigator)) {
    report('Updates are unavailable in this browser.');
    return () => {};
  }
  const workers = navigator.serviceWorker;
  const base = new URL('.', import.meta.url);
  const hash = /app-([a-f0-9]{16})\.js$/.exec(import.meta.url)?.[1];
  const label = /MyList v(\d+\.\d+\.\d+)\s*·\s*R(\d+)/.exec(document.getElementById('version-note')?.textContent || '');
  const current = label && hash ? parseRelease('MyList ' + label[1] + ' R' + label[2] + ' ' + hash) : null;
  if (!current) {
    report('Could not identify the installed version.');
    return () => {};
  }
  const shell = build => new URL('index-' + build + '.html', base);
  // After the exact versioned shell loads, return to the original install
  // URL without navigating or changing storage origin.
  if (location.pathname === shell(hash).pathname && !location.search) {
    history.replaceState(history.state, '', base.href);
  }
  let timer, checking = false, reloading = false, verifiedOnline = false;
  const same = (a,b) => Boolean(a && b && a.hash === b.hash && a.revision === b.revision);
  const idle = () => !document.hidden && !busy() && !reloading;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  function schedule(ms) {
    clearTimeout(timer);
    if (!document.hidden && !reloading) timer = setTimeout(check, ms);
  }
  async function readVersion(fresh) {
    const url = new URL('version.txt', base);
    if (fresh) url.searchParams.set('check', Date.now() + '-' + Math.random().toString(36).slice(2));
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 8000);
    try {
      const response = await fetch(url, {cache:'no-store', credentials:'same-origin', redirect:'error', signal:abort.signal});
      if (!response.ok || response.redirected) throw Error('Release unavailable');
      const release = parseRelease(await response.text());
      if (!release) throw Error('Invalid release');
      return release;
    } finally { clearTimeout(timeout); }
  }
  async function installed() {
    if (!workers.controller) return null;
    try { return await readVersion(false); } catch { return null; }
  }
  function apply(next) {
    if (!isNewer(next,current)) return false;
    if (!idle()) {
      report('Update ready. Finish editing to apply it.');
      schedule(1500);
      return true;
    }
    // The worker caches this exact versioned HTML as a navigation. If the
    // browser retains the old root response, this URL still cannot load it.
    // No database/cache clearing or worker unregistration is used.
    report('Applying R' + next.revision + '…');
    reloading = true;
    location.replace(shell(next.hash).href);
    return true;
  }
  async function waitFor(target) {
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline) {
      const next = await installed();
      if (same(next,target)) return next;
      if (isNewer(next,target)) return next;
      await pause(300);
    }
    throw Error('Update installation did not finish');
  }
  async function check() {
    if (checking || reloading || document.hidden) return;
    clearTimeout(timer);
    if (!idle()) { schedule(1500); return; }
    checking = true;
    let retry = 60000;
    try {
      let active = await installed();
      if (apply(active)) { retry = 1500; return; }
      if (!navigator.onLine) {
        report('Offline. Your lists are available.');
        retry = 15000;
        return;
      }
      report('Checking for updates…');
      // On a fresh visit, install the version already on screen. An update
      // pointer failure must not leave that version without offline support.
      if (!active) {
        await workers.register(new URL('sw-' + hash + '.js',base), { scope:base.href, updateViaCache:'none' });
        active = await waitFor(current);
        if (apply(active)) return;
      }
      const latest = await readVersion(true);
      verifiedOnline = true;
      if (latest.revision < current.revision || (latest.revision === current.revision && !same(latest,current))) {
        report('Release information is catching up. Retrying…');
        retry = 8000;
        return;
      }
      if (same(latest,current) && same(active,current)) {
        report('You’re up to date (R' + current.revision + ').');
        return;
      }
      if (!idle()) { retry = 1500; return; }
      report('Downloading R' + latest.revision + '…');
      // Register the immutable script at the same scope. The old registration
      // remains active until this worker has verified and cached its shell.
      await workers.register(new URL('sw-' + latest.hash + '.js',base), {scope:base.href, updateViaCache:'none'});
      const next = await waitFor(latest);
      if (apply(next)) { retry = 1500; return; }
      if (same(next,current) && verifiedOnline) report('You’re up to date (R' + current.revision + ').');
    } catch {
      report(navigator.onLine ? 'Couldn’t finish checking. Retrying…' : 'Offline. Your lists are available.');
      retry = 8000;
    } finally {
      checking = false;
      schedule(retry);
    }
  }
  const wake = () => { if (!document.hidden) void check(); else clearTimeout(timer); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('online', wake);
  workers.addEventListener('controllerchange', wake);
  void check();
  return () => void check();
}
