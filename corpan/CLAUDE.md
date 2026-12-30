# CLAUDE.md

Guide for agents working on Corpán. **Read the root `AGENTS.md` first**: it says how work lands. What each directory holds is in [README.md](README.md).

## Release notes

- Every shippable unit (the app, each pack, each plugin, each narration series) has a `CHANGELOG.md` next to its manifest. Conventions: `corpan/CHANGELOGS.md`.
- **When you make a user-visible change to a unit, add a line to its `[Unreleased]` section before opening a PR.** No batching.
- When the version in the manifest changes, promote `[Unreleased]` to a dated, versioned entry and start a fresh `[Unreleased]` block.
- If a change crosses units, add the entry to *each* affected unit's changelog.

## Commands

From `corpan-app/`:

```bash
npm run tsc              # type check
npm test                 # unit tests
npm run check:i18n       # locale completeness
npm run build            # check:i18n + recommendations + tsc + vite build
npm run tauri dev        # the app in a desktop window
```

From `corpan-app/src-tauri/`, also after editing a plugin: `cargo check`, `cargo fmt`, `cargo clippy`.

Packs: `packs/PACK_DEV.md`. Phrase data: `dja/README.md`. Driving a device: `DEV_LOOP.md`.

## Data flow

1. `dja/db.sqlite3` holds the authored phrases and translations; the models are in `dja/cor/models.py`.
2. `dja/make_release_sqlite.py` writes `dja/release.sqlite3`.
3. `corpan-app/src-tauri/src/db.rs` embeds that file at compile time and writes it to the app's data directory at launch.
4. React calls Tauri commands (`corpan-app/src-tauri/src/lib.rs`), which query it read-only.

App state is in Zustand stores in `corpan-app/src/store/`. For anything that can grow, use `@/lib/storage`, never `localStorage` directly: `docs/STORAGE_ANALYTICS.md`.

## Generated files

`corpan-app/src-tauri/gen/` is generated and mostly ignored by git. Prefer the template (`src-tauri/ios/project.yml`) or a plugin. The Android files that are committed there carry edits that must stay: `corpan-app/src-tauri/MANUAL.md`.

`tauri-plugin-game-packs` is not legacy. It registers the `corpan-pack://` scheme that serves every installed pack's files. Without it no pack loads.

## Signing keys

Keep them in `~/.corpora-signing/`, never in the project tree: `DEV_LOOP.md` says why, `corpan-app/RELEASE_SETUP.md` says how.

## Internationalization (i18n)

Locales live in `corpan-app/public/locales/<code>/common.json`. `npm run check:i18n` (part of `npm run build`) requires **every locale to carry every `en` key**: a missing key **fails the build**. So any new `t()` key must be filled into all locales before a PR can go green.

**How we translate: agents do it directly.** When you add or change locale keys, **translate them yourself and edit each `common.json` directly.** Do NOT author or run the translate scripts (`public/locales/translate_*.py` / `add_*.py`); that pattern is retired. Fan out across subagents: each locale is an independent file, so edits never conflict. Preserve `{{placeholders}}` and separators (e.g. `·`) exactly; give point-of-sale and paywall copy real translations, not English fallback; keep the right-to-left scripts (ar, he, fa, ur, pa-Arab) intact.

## Corpán Plus

Subscription only. **Per-book purchase is retired**: existing owners keep their books; no new per-book buy buttons are shown.

**The free tier is cut on the server, not in the client.** The source is public, so a client-side "free up to segment N" check would be easy to bypass. The publisher (`ttsctl publish --with-preview`) makes a *truncated preview ZIP* (public, first `min(floor(total/3), 100)` segments) and a *full ZIP* (CloudFront-signed, for subscribers and for people who bought that book). A free user never receives the paid bytes.

**The catalog serves old and new apps.** `catalog-v2.json` entries carry both the old fields (`downloadUrl`/`tier`/`purchase`) and the new ones (`preview`/`full`/`totalSegments`/`freeSegments`). New apps install the preview or full ZIP when an entry has both, and the old public ZIP when it does not. The old ZIP stays published for old apps, so for those books the paywall is soft on purpose.

**Key code:**
- Install switch: `packs/shared/catalog/src/installManager.ts` (`isTwoZipEntry`). A subscriber, or an owner of the book, gets the signed full ZIP; anyone else gets the preview.
- Paywall: `corpan-app/src/components/paywall/PaywallSheet.tsx` and `store/paywall.ts`, opened by the `corpan:request-unlock` window event.
- Preview detection in the readers: the `is_preview` flag in `segments.json`, or `segments.length < total_segments`.
- Onboarding: `corpan-app/src/onboarding/graph.ts`. The primary language comes first, so every later screen is localized.
- Progress and streaks: `store/progress.ts`, fed by the `corpan:segment-progress` window event from the readers.

**Principles (design intent, not promises to ship in copy):** ad-free; no Corpán login (Apple or Google purchase identity only); anonymous analytics with an opt-out (`corpan-app/docs/ANALYTICS_FUNNEL.md`); a generous free tier; every new string localized; no dark patterns (the streak is opt-in). Don't ship marketing copy that says "forever / never / no X ever / 100% / entirely / always".
