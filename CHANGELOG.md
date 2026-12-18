# Changelog

All dates refer to original MyList development snapshots. The public history is reconstructed from verified release archives; it does not contain another repository’s commits.

## 1.0.7 (R8) — 2026-12-18

- Moved Check for updates into On this device, immediately below Install MyList.
- Moved the storage, backup, camera, barcode and product license details into an accessible Privacy & data sheet; removed redundant on-device shopping preference note.
- No changes to update logic, scanner behavior or stored lists.

## 1.0.6 (R7) — 2026-12-18

- Moved App updates to the top of Settings, ahead of shopping preferences. Update behavior, storage, and remaining settings are unchanged.

## 1.0.5 (R6) — 2026-12-18

- Added a Settings update check with observable status and automatic retries while visible.
- Uses fresh release pointers and build-addressed service workers and app shells. Older clients retain the stable worker entry point. Failed installs keep the last complete offline shell; no storage schema or shopping interaction changes.

## 1.0.4 (R5) — 2026-12-18

- Restored the clean product confirmation note. The information disclosure links the actual catalog and database license; complete credits remain in Settings.
- Corrected scanner crop geometry for portrait previews of landscape camera frames. Preserves original barcode pixel resolution and quiet zones.
- Added simulated camera regression coverage in WebKit and Chromium. The R5 barcode scan and clean confirmation were accepted on a physical iPhone.

## 1.0.3 (R4) — 2026-12-18

- Release hardening: stop camera tracks on close and backgrounding, including delayed camera access after a scan is dismissed.

- Restored automatic online lookup for unfamiliar barcodes and kept local names first. Distinguishes missing records, offline use and service failures.
- Restored update checks on return and pull-to-refresh. Switches only to an installed version when the screen is idle.
- Matched Store and Icon spacing and kept the full icon grid visible on compact phone keyboards. Shorter screens retain scrollable fields and fixed actions.
- Added barcode, layout, shopping and service-worker upgrade regression checks.

## 1.0.2 (R3) — 2026-12-17

- Kept Create list and Save controls above the mobile keyboard; scrollable fields in create, rename and edit sheets.

## 1.0.1 (R2) — 2026-12-17

- Hardened the service worker against redirected app shells, authentication navigations and poisoned cache entries; retained existing device data.

## 1.0.0 (R1) — 2026-12-17

- Initial standalone PWA: local-only lists, shopping and general lists, aisle grouping, barcode name memory, dark mode, offline cache, backup and restore.

