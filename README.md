# MyList

A free, mobile-first shopping and everyday list app. Install it from your browser, use it offline, and keep your lists on your own device. No account, AI subscription, API key, or backend required.

**Source version** 1.0.7 (R8) · [Open the currently deployed MyList](https://madebyhannan.github.io/mylist/)

## Features

- Create multiple grocery or everyday lists, choose icons, reorder lists and search.
- Add, edit, categorize and move items; remember frequently used names and aisles.
- Set quantities and package sizes; cross items off, undo changes and view completed items.
- Scan UPC or EAN barcodes, review product matches and remember custom names locally.
- Automatic light/dark appearance, keyboard-aware forms and mobile-friendly layout.
- Offline shopping after the first successful load; export and restore local backups.
- A cache-bypassing release check, automatic retries, and **Settings → On this device → Check for updates**. The version and revision are shown at the bottom of Settings.

## Screenshots

These screenshots use synthetic test data.

| Light | Dark |
| --- | --- |
| ![Shopping list in light mode](docs/images/shopping-light.png) | ![Shopping list in dark mode](docs/images/shopping-dark.png) |

## Install

1. Open [MyList](https://madebyhannan.github.io/mylist/) in a browser while online.
2. **iPhone/iPad:** Safari → Share → Add to Home Screen. Choose Open as Web App if offered.
3. **Android:** Chrome → menu → Install app or Add to Home screen.
4. **Desktop:** Chrome or Edge may offer installation in the address bar or browser menu; otherwise use the web app normally.

Once the service worker has cached the app, reopening and editing lists works offline. Browser and operating system support can vary.

## Privacy and data

The in-app **Settings → About → Privacy & data** sheet contains the storage and backup warning, camera and barcode details, and product catalog attribution with license links.

MyList is local-first. It uses IndexedDB for lists, items, history and remembered barcodes; browser storage holds preferences. It does not send list contents to a server, use analytics, or require sign-in. Barcode decoding runs on the device. When you scan an unfamiliar code online, the app sends its digits to [Open Food Facts](https://world.openfoodfacts.org/data), which may route the request to Open Beauty Facts, Open Pet Food Facts or Open Products Facts. These services receive ordinary network metadata including IP address. No camera images, list names or personal identifiers are included in the lookup. Catalog data is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). GitHub Pages processes ordinary hosting traffic under its own privacy policy.

There is no household sharing, cloud synchronization, or account recovery. Data is specific to the browser/device and site origin; clearing site data or uninstalling may remove it. Use **Settings → Export backup** before moving devices or changing hosting origins. Importing a valid backup replaces current data after confirmation. Backups are not encrypted; keep them private.

## Develop locally

Node.js 24 was used for verification. Dependencies are pinned by the lockfile.

```bash
git clone https://github.com/madebyhannan/mylist.git
cd mylist
npm ci
npm test
npm run build
npm run serve
```

Open http://localhost:4173. For full browser regression tests:

```bash
npx playwright install chromium
npm run test:browser
```

Alternatively set `CHROMIUM_PATH` to an installed Chromium executable. Tests use isolated synthetic data. The generated `dist/` directory is disposable and should not be edited by hand. HTTPS or localhost is required for service workers and the camera. A LAN HTTP address is not a supported installation test.

Run `node scripts/update-test.mjs` for foreground and pull-to-refresh upgrades. Set `PREVIOUS_DIST` to a built prior release directory to include legacy migration. Use `WEBKIT=1` for WebKit after installing Playwright WebKit. In WebKit the test origin refuses requests during offline checks because Playwright offline emulation can block the service worker. The Chromium scanner test uses synthetic camera frames and catalog responses.

## Updates

Use **Settings → Check for updates**, or pull to refresh while online. The installed version is printed at the bottom of Settings. MyList checks when it returns to the foreground and periodically while visible. Updates are verified and applied only when no scanner, editor or pending change is open. It fetches a fresh release pointer and an exact build-specific worker and app shell, rather than relying on the cached homepage. An offline or interrupted update leaves the current app usable and retries later. The stable worker remains available to older installed clients. Do not uninstall or clear storage to update; the initial upgrade from an older revision can still be delayed by that client's cache. Physical iPhone acceptance of the new updater is pending.

## Publish a new build

The `main` branch contains the editable app, tests and documentation. GitHub Pages serves the static output at `/mylist/` from the root of the separate `gh-pages` branch. Rebuild with `npm ci && npm test && npm run build`; after the browser checks pass, commit only the contents of `dist/` to `gh-pages` (including `.nojekyll`). Preserve the scoped manifest and service worker. Keep at least the preceding release’s immutable hashed scripts, styles, app shell and service worker on `gh-pages` during deployment so that an older cached homepage can still start. Do not copy user backups, credentials, or private configuration. Updating main alone does not deploy. Publish every completed, tested revision to both branches and verify the live version and assets before asking users to refresh their installed app. Do not publish intermediate experiments or untested changes.

## Known limitations

- Online catalog coverage varies by product. When offline, the app can use names previously entered on this device. You can name a missing product or skip it.
- No accounts, synchronization, or shared household lists.
- Physical iPhone and Android installation, camera and offline acceptance remain in testing; desktop/mobile Chromium regression tests are not a substitute for native device testing.
- Browser storage is not a replacement for a backup.

See [CHANGELOG.md](CHANGELOG.md) for development history. MyList's application source is MIT-licensed; dependencies retain their respective licenses. See [LICENSE](LICENSE) and [third-party notices](src/third-party-notices.txt).
