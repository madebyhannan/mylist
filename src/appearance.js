// CSS follows the phone without a saved preference or an app-specific switch.
// Keep browser chrome in step, returning to its original colour for scanning.
const themeColor = document.querySelector('meta[name="theme-color"]');

if (themeColor) {
  const lightColor = themeColor.content;
  const preference = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const sync = () => {
    themeColor.content = preference.matches && !root.classList.contains('scanning')
      ? '#000000' : lightColor;
  };
  preference.addEventListener('change', sync);
  new MutationObserver(sync).observe(root, {
    attributes: true,
    attributeFilter: ['class']
  });
  sync();
}
