# Corpán app

The Corpán app: a React and TypeScript interface in a Tauri 2 (Rust) shell. It ships on iOS and Android. `npm run tauri dev` opens the same app in a desktop window for development; there is no desktop or web release.

## What it does

- **Phrases.** Phrase Flip shows a phrase in the languages of the user's stack, filtered by CEFR level and topic. The phrases are embedded in the binary, so this works offline. Phrase packs add more.
- **Stacks.** A stack is a list of languages with its levels, topics, speech rate and voices. A stack may hold one language.
- **Journey.** A guided course in a scrolling feed. Its scheduler (`src/journey/engine/`) runs on the device.
- **Speech out.** The device's own text-to-speech voices, through `tauri-plugin-tts`.
- **Speech in.** Pronunciation scoring with whisper.cpp (`tauri-plugin-stt`) and dictation with the operating system's recognizer (`tauri-plugin-asr-native`). Whisper models are downloaded when first needed.
- **Tutor.** Tutomaton runs a Qwen3 model on the device (`tauri-plugin-corpan-llm`). The app offers a model size that fits the device's memory and downloads it on request.
- **Packs.** Games, readers and music tools installed from a catalog: [../packs](../packs/README.md).
- **Corpán Plus.** A monthly or annual subscription, bought through the App Store or Google Play.

Interface languages are the directories in `public/locales/`; the languages a user can study are `ALL_LANGUAGES` in `src/store/settings.ts`.

## Run it

You need Node.js 22, Rust, [Git LFS](../../GIT_LFS.md) (the phrase database is an LFS file) and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform.

The speech plugin builds against whisper.cpp, which is not in the repository. For Android and iOS, fetch it first, as the comments in `../plugins/tauri-plugin-stt/android/.gitignore` and `../plugins/tauri-plugin-stt/ios/.gitignore` say.

```bash
npm install
npm install --prefix ../packs/shared/capabilities
npm run tauri dev            # desktop window
npm run tauri android dev    # Android device or emulator
./scripts/ios-gen.sh         # once, before the first iOS build
npm run tauri ios dev        # iOS device or simulator
```

Only one iOS build may run at a time on a machine: two builds collide on the Cargo and DerivedData locks.

`npm run dev` serves the interface alone at `http://localhost:1421`. Phrases, purchases and pack installs go through Tauri commands, so they do not work there; speech uses the browser's voices.

## Check it

```bash
npm run tsc
npm test
npm run check:i18n           # every locale has every key of en
(cd src-tauri && cargo check)
```

## Test packs from a local catalog

The app installs packs from `catalog-v3.json` (`src/lib/offlineCache/resources.ts`). In a dev build, point it at another one:

```bash
VITE_GAME_CATALOG_V3_URL=http://<lan-ip>:8000/corpan/packs/catalog-v3.json \
  npm run tauri android dev
```

- The file must have the v3 shape: `{ "version": 3, "generatedAt": "...", "packs": [...] }`. A v1 array fails to parse and the app falls back to the production catalog without an error.
- Each entry's `minAppVersion` must not be above the running app's version.
- Android debug builds allow plain `http://`. If the device cannot reach the computer, run `adb reverse tcp:8000 tcp:8000` and use `http://localhost:8000/...`.
- Release builds ignore the variable.

To load one pack while you write it, see [PACK_DEV.md](../packs/PACK_DEV.md).

## Release

A change to the version in `src-tauri/tauri.conf.json` on `main` builds the signed iOS and Android apps and uploads them to TestFlight and Play internal testing: [RELEASE_SETUP.md](RELEASE_SETUP.md).

## Data

`src-tauri/src/db.rs` embeds `../dja/release.sqlite3` at compile time and writes it to the app's data directory at launch. To change the phrases, rebuild that file ([../dja](../dja/README.md)) and rebuild the app.

Rules for the interface code are in [AGENTS.md](AGENTS.md).
