# Storage and analytics

How the app and its packs keep data on the device, and how anonymous usage events leave it. The code is in `corpan-app/src/lib/storage/`, `corpan-app/src/util/analytics.ts`, `packs/shared/state/safeStorage.ts` and `packs/shared/analytics/`.

## Why there is one storage layer

The app and every pack share one WebView origin, so they share one `localStorage` of about 5 MB. When it is full, `setItem` throws, and one pack's write can break another's. So:

- Never call `localStorage.setItem` for data that can grow.
- The app uses `storage.namespace(...)` from `@/lib/storage`.
- A pack uses `createPackStore(...)` from `@shared/state`.

## Two tiers

| Tier | Where | For |
|---|---|---|
| `tiny` | `localStorage` | settings, flags, tokens: small, and needed synchronously at first paint |
| `large` (default) | IndexedDB, database `corpan-store` | catalogs, content, analytics events |

Running out of space never throws. When the quota is hit, the layer logs, evicts volatile entries and then the least recently used, retries once, and if that fails keeps the value in memory for the session.

## Use it

```ts
import { storage } from "@/lib/storage"

const catalog = storage.namespace("phrase-pack-catalog", { tier: "large", volatile: true })
await catalog.setJSON("catalog", value, { ttlMs: 5 * 60_000, schema: 1 })
const v = await catalog.getJSON<Catalog>("catalog", { schema: 1 })
```

```ts
import { createPackStore } from "@shared/state"

const store = createPackStore("my-pack", { volatile: false }) // keep: this is progress
await store.setJSON("progress", { level: 3 })
const flags = createPackStore("my-pack", { tier: "tiny" })
```

- `volatile: true` marks what may be evicted first. Use it for caches, never for a user's progress. The large tier is volatile unless you say otherwise, in the app and in packs.
- `ttlMs`: a read after expiry returns `undefined`. Large tier only.
- `schema`: a read with another schema number is a miss. Raise the number instead of writing a migration.
- `createLocalStorageShim` puts a zustand `persist` store on this layer.
- Failed writes and evictions are logged on purpose. Do not silence them.

`src/lib/storage/storageHarness.test.ts` checks these guarantees; it runs with `npm test`.

## Analytics

Call the `track*` functions in `src/util/analytics.ts`, never `analytics.track` directly. Each event goes to two places:

1. the shared queue, which posts batches to the ingest endpoint;
2. an IndexedDB log (`eventStore.ts`) that keeps the newest events up to `MAX_EVENTS`. At start, `syncLocalEvents()` uploads what is in the log and removes an event only after the upload succeeds. An event the queue already delivered can arrive twice.

Requests omit credentials (except the last-resort `sendBeacon` when a page closes), because the endpoint answers with `Access-Control-Allow-Origin: *`, which browsers refuse to combine with credentials.

Events are anonymous and on by default. The switch in Settings sets `corpan-analytics-disabled`, which stops both the upload and the local log. Event names and the privacy contract: [ANALYTICS_FUNNEL.md](../corpan-app/docs/ANALYTICS_FUNNEL.md).
