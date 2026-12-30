# How packs are delivered

1. **Catalog.** `web/pages/build.js` writes `catalog-v3.json` from `web/data/packs.json` and each pack's `manifest.json`. The app fetches it from `https://encorpora.io/corpan/packs/catalog-v3.json` and keeps the last good copy for offline use.
2. **Filter.** `filterCatalogForApp` in `catalog.ts` hides entries the app cannot run (`minAppVersion`, `maxAppVersion`, `platforms`, `minOSVersion`) and entries with `channel: "preview"` unless developer mode is on.
3. **Install.** `src-tauri/src/content_packs.rs` streams the ZIP to disk, computes its SHA-256 and unpacks it. When the catalog entry carries a hash, a mismatch stops the install. `catalog-v3.json` carries none, so those packs install with a logged warning. Packs are not signed.
4. **Update.** A higher `version` in the pack's manifest makes the app offer the new ZIP.

Narrations, phrase packs, word packs, course packs, image packs and models have their own catalogs on CloudFront. Which publisher writes what: [corpan/PUBLISHING.md](../../../PUBLISHING.md).

Paid narrations: the app sends the store's proof of purchase to the verify Lambda (`corpan/infra/terraform/lambda/verify_purchase.js`), which returns a signed CloudFront URL for the full ZIP. The free preview is a separate, shorter ZIP.
