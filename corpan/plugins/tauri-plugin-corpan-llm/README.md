# tauri-plugin-corpan-llm

The on-device language-model runtime for Corpán: llama.cpp with Metal on Apple devices and the CPU on Android, streaming tokens to the packs that use it.

## Architecture — pure Rust, on every platform

This is a **pure-Rust plugin**. Every command *and* the llama.cpp inference runtime live
in Rust and run on all platforms including iOS and Android, on a dedicated actor thread
(`src/state.rs`). Inference goes through the `llama-cpp-2` crate over a vendored
llama.cpp.

There is **no Swift and no Kotlin in the build**. `build.rs` deliberately calls
`tauri_plugin::Builder::new(COMMANDS).build()` with **no `.ios_path()` and no
`.android_path()`** (see the comment at `build.rs:10-18`), so there is no
`run_mobile_plugin` bridge and nothing to keep in sync across three languages.

> The `ios/` and `android/` directories are **inert reference scaffolding from the
> original design**. They are not compiled and not registered. Do **not** follow the old
> instructions to build an `llama.xcframework`, uncomment a `.binaryTarget`, or fill in
> the JNI bridge in `bridge.cpp` — that work is intentionally dead. If you touch native
> code here, you are on the wrong path; the Rust actor is the implementation.

Layout:

- `Cargo.toml` — crate + link target
- `build.rs` — registers the command list only (no native paths, on purpose)
- `src/lib.rs` — plugin init and command registration
- `src/commands.rs` — IPC command signatures
- `src/models.rs` — serde request/response types (the public IPC surface)
- `src/state.rs` — actor thread, session tracking, llama.cpp inference, KV-cache reuse
- `src/error.rs` — typed errors with serializable codes
- `permissions/schemas/schema.json` — Tauri permission identifiers
- `ios/`, `android/` — reference scaffolding, **not built**

Android performance (threads, prompt cost, KV-cache reuse): `ANDROID_PERF.md`.

## Public IPC surface (what packs can call)

| Command | Args | Returns |
|---|---|---|
| `plugin:corpan-llm\|llm_status` | — | `{ loaded, modelId, backend, availableMemoryMb, totalMemoryMb }` |
| `plugin:corpan-llm\|llm_load` | `{ modelPackId, gpuLayers?, contextSize? }` | `()` |
| `plugin:corpan-llm\|llm_chat` | `{ messages: [{role, content}], options }` | `sessionId: string` (then events) |
| `plugin:corpan-llm\|llm_stop` | `{ sessionId }` | `()` |
| `plugin:corpan-llm\|llm_unload` | — | `()` |
| `plugin:corpan-llm\|llm_query_pack_db` | `{ packId, dbName, sql, params }` | always an error; use `hostApi.queryPackDb` |

## Events during streaming

| Event | Payload |
|---|---|
| `llm-token:{sessionId}` | `{ sessionId, token }` |
| `llm-done:{sessionId}` | `{ sessionId, totalTokens, elapsedMs }` |
| `llm-error:{sessionId}` | `{ sessionId, code, error }` — codes are in `src/error.rs` |

`totalMemoryMb` is the stable device-class signal the host uses to pick a model size;
`availableMemoryMb` fluctuates and is diagnostic only.

## How a pack consumes this

Packs do not invoke the plugin directly — they go through the host wrapper,
`corpan-app/src/contentPacks/hostApi.ts` (`llm.chat` / `llm.unload`). The canonical
consumer is Tutomaton: `corpan/packs/tutomaton/src/chat.ts`, with model/RAM tiering in
`src/modelTiering.ts` and `src/modelManager.ts`.

## Known gaps

- **No GPU on Android.** `ANDROID_PERF.md` has the measurements and the reasons.
- **Cold start.** First `llm_load` on a flagship is ~3–5 s for a 2.5 GB GGUF (mmap +
  Metal pipeline state cache). The UI must show a loading state.
