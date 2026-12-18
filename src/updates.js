// The active worker serves version.txt from the same verified cache as
// index.html. Reload only after the replacement worker controls this tab.
export function installUpdates(busy, onFailure) {
  if (!('serviceWorker' in navigator)) return () => {};
  const workers = navigator.serviceWorker;
  const build = /app-([a-f0-9]{16})\.js$/.exec(import.meta.url)?.[1];
  const key = 'mylist.reloaded.' + new URL('.', import.meta.url).pathname;
  let registration, lastCheck = -Infinity, reloading = false;
  const idle = () => !document.hidden && !busy() && !reloading;
  async function applyReadyBuild() {
    if (!build || !workers.controller || !idle()) return;
    try {
      const response = await fetch('./version.txt', { cache: 'no-store', redirect: 'error' });
      if (!response.ok) return;
      const next = /^MyList [\d.]+ R\d+ ([a-f0-9]{16})$/.exec((await response.text()).trim())?.[1];
      if (!next || next === build || !idle() || sessionStorage.getItem(key) === next) return;
      sessionStorage.setItem(key, next);
      reloading = true;
      location.reload();
    } catch { /* The current app can keep working offline. */ }
  }
  function check(force = false) {
    if (!registration || !idle() || (!force && performance.now() - lastCheck < 10000)) return;
    lastCheck = performance.now();
    void applyReadyBuild();
    registration.update().catch(() => {});
  }
  workers.addEventListener('controllerchange', applyReadyBuild);
  workers.register('./sw.js', { updateViaCache: 'none' }).then(active => {
    registration = active;
    void applyReadyBuild();
  }).catch(onFailure);
  document.addEventListener('visibilitychange', () => check());
  window.addEventListener('pageshow', () => check());
  return () => check(true);
}
