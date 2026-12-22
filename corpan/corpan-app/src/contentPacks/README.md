# Content packs: the host side

A content pack is a web bundle the app installs and mounts. This directory finds packs in the catalog, installs them and gives them the host API. To write a pack, start at [PACK_DEV.md](../../../packs/PACK_DEV.md).

## Contract

`ContentPackHost.tsx` adds the pack's script and styles to the page, then calls the function the pack registered:

```ts
window.CorpanGames[id].mount(container, hostApi, initialState) // may return { unmount }
```

`types.ts` is the reference: `ContentPackManifest` for the manifest fields, `HostApi` for what a pack can call, `PackLaunchEntry` for launch hints. Many `HostApi` members are optional; a pack must check for them, because older apps lack them. `entry` and `styles` resolve against the manifest URL, or against `baseUrl` when it is set.

## Two ways to install

| URL given to the installer | Result |
|---|---|
| `.../<pack>.zip` | Downloaded, unpacked to `corpan-packs/<id>/` in the app's data directory and served from disk. Works offline. The catalog uses this. |
| `.../manifest.json` | Only the manifest URL is stored; files load from the network. In a dev build, a manifest on localhost or a private network is watched, and the pack reloads when it changes. |

Installed files are served by `plugins/tauri-plugin-game-packs` at `corpan-pack://localhost/<id>/...` (`http://corpan-pack.localhost/<id>/...` on Android).

How packs are published: [DELIVERY_PLAN.md](DELIVERY_PLAN.md).
