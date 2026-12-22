# Performance and memory

What was measured or audited and should stay as it is.

## Build settings

- **`[profile.release]`** in `Cargo.toml` (`opt-level = "z"`, LTO, one codegen unit, `panic = "abort"`, `debug = 1`, `strip = false`) keeps the binary small. Gradle strips it and uploads the symbols.
- **`.cargo/config.toml`**: the Apple linker is pinned to `/usr/bin/cc`, which fixes a desktop link error. The Android 16 KB page-size arguments are required by Google Play.
- **`vendor/llama-cpp-sys-2`** is a fork that builds for `armv8.2-a+dotprod+fp16` on Android. The stock crate runs prompts about three times slower: `plugins/tauri-plugin-corpan-llm/ANDROID_PERF.md`.

## Memory

- **Models are freed when a pack closes.** `hostApi.dispose()` unloads the language model and Whisper, releases the audio session and stops radio and keep-alive audio. Without this, iOS kills the app. Anything new and heavy that a pack can hold must be released there too.
- A pack cleans up its own listeners, timers, `AudioContext` and WebGL in `unmount()`. The host does not track them.
- Large caches go in IndexedDB, never `localStorage`: `corpan/docs/STORAGE_ANALYTICS.md`.

## Interface

- `DialogContent` caps its height and scrolls. Never give a dialog a fixed height without a way to scroll and a reachable close button.
- The home screen does not scroll while an experience is open (`body[data-experience-active]`).
