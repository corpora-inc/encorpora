# Corpán pack SDK

`index.js` registers a pack with the Corpán app and provides a mock host API, so a pack can run in a plain browser. `index.d.ts` has the types.

```js
import { registerGame, mountStandalone } from "../../sdk/index.js"

const pack = registerGame({
  id: "my-pack",
  mount(container, hostApi, initialState) {
    // render into container; return { unmount } to clean up
  },
})

if (import.meta.env.DEV) mountStandalone(pack)
```

`activityContract.ts` is generated from `corpan-app/src/contentPacks/activityContract.ts`. Refresh it with `node corpan/packs/sdk/sync-contract.mjs`; `--check` reports drift.

`devConsole.ts` sends a pack's console output to a development machine: [DEV_LOOP.md](../../DEV_LOOP.md).

The whole path from an empty directory to a published pack: [PACK_DEV.md](../PACK_DEV.md).
