# Homeschool Offline

A private homeschool journal: mark school days on a calendar, write notes, attach photos, for one or more students. Everything stays on the device. There is no account and no server.

It is on [Google Play](https://play.google.com/store/apps/details?id=com.corpora.homeschool). The iOS and desktop targets are in the same code.

## Develop

Tauri 2, Rust, React and SQLite. From `app/`:

```sh
npm install
npm run tauri dev            # desktop
npm run tauri android dev
npm run tauri ios dev
npm run build                # typecheck and bundle the frontend
npm run tauri build          # desktop app
```

`src-tauri/src/db.rs` holds the schema and its migrations; `src-tauri/src/lib.rs` registers the commands the frontend calls. Data is `data.sqlite3` and a `photos/` directory in the app's data directory (identifier `com.corpora.homeschool`). A backup is a ZIP of both, exported and imported from Settings; an import replaces the data on the device.

## Release

No CI workflow builds this app. [`app/src-tauri/TESTFLIGHT_PLAYSTORE_SETUP.md`](app/src-tauri/TESTFLIGHT_PLAYSTORE_SETUP.md) covers signing and building by hand, and [`app/fastlane/README.md`](app/fastlane/README.md) lists the upload commands.

`app/src-tauri/plugins/tauri-plugin-ios-share` is also used by [¡AHA!](../aha/README.md): a change to it must build there too.
