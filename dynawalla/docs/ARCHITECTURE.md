# Dynawalla: architecture

Choices that are expensive to reverse are decision records: see [DECISIONS.md](DECISIONS.md).

## The app and its games

The app holds no exercise and no game ([ADR-0022](DECISIONS/ADR-0022-host-ships-no-content.md)); a boundary test fails the build if one creeps in. A game is a **pack**: a directory of built files with a manifest.

1. `packs/build.mjs` builds every directory under `games/` that has a `pack.json`, checks it with `dw-pack check`, and stages it into `dynawalla-app/src-tauri/packs/`. The packs ship inside the app.
2. At launch the Rust side (`src-tauri/src/packs/mod.rs`) syncs them into the pack root and removes the ids in `src-tauri/retired-packs.json`.
3. The app frames a pack from `dynawalla-pack://` with `sandbox="allow-scripts"` and a Content Security Policy that names only that scheme. The pack cannot reach the network, the app's storage or another pack's frame. It can read other installed packs' files, which the scheme serves to any pack.
4. The pack gets one `MessagePort`. Every message on it goes through `src/packs/bridge.ts`: shape, method, capability, rate, parameters, then dispatch.

`dynawalla-pack` is written into every published pack, so the scheme is never renamed.

The runtime can also download, verify (SHA-256) and install a pack from one pinned origin. Nothing is published there, so today every pack arrives with the app.

## Who decides what

- **The host owns the mathematics** ([ADR-0023](DECISIONS/ADR-0023-host-owns-the-mathematics.md)). `src/packs/items.ts` draws questions from `packs/shared/curriculum` and judges the answers. A pack draws and plays.
- **Capabilities are per pack** ([ADR-0021](DECISIONS/ADR-0021-pack-capabilities-are-per-pack.md)), declared in its manifest: `packs/sdk/src/capabilities.ts` is the table.
- `engine/` is a separate learner model that the app does not import.

## The app

| Path in `dynawalla-app/src/` | What it holds |
|---|---|
| `app/` | Shell, router, theme, storage keys, the native boundary |
| `shell/` | The destinations, described as data and drawn by one renderer; a test fails if one renders empty |
| `catalog/` | The front door: the games and their generated art |
| `packs/` | Library, installer, frame, bridge, questions |
| `pass/` | The day pass and the parental gate. No store billing is wired (`billing.ts`), and until it is no game is refused |
| `profiles/`, `settings/`, `learner/`, `world/` | Children, device settings, each child's totals, the progress figure |
| `design/` | Tokens and the primitives built on them |

State is in `localStorage`, read synchronously at load: `dynawalla.<profileId>.<name>` belongs to a child and is erased with them, `dynawalla.<name>` to the device. Stores treat what is on disk as untrusted input.

Native calls are granted one command at a time in `src-tauri/capabilities/default.json`; `capabilities.test.ts` fails if grants and calls differ in either direction.

## Rust

`dynawalla-app/src-tauri` is its own Cargo root, with its own lock file and no `[workspace]`. Read [ADR-0011](DECISIONS/ADR-0011-native-workspace-and-patch-placement.md) before touching a Cargo manifest. The haptics plugin comes from `corpan/plugins/`.
