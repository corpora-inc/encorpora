// How the run is going, for its music: how fast, how close things have been
// lately, how far into the land. Each 0 to 1. Pure.

import { BIOME_LEN } from "./track.ts"
import type { World } from "./world.ts"

export type Going = { readonly intensity: number; readonly danger: number; readonly progress: number }

/** Closeness rises quickly with what is in the way, and is slow to leave. */
const RISE = 1.2
const FALL = 0.4

export function createTension(): (world: World, dt: number) => Going {
  let lately = 0
  return (w, dt) => {
    const r = w.runner
    const reach = w.speed * 1.2
    let close = 0
    for (const o of w.track.near(r.z, r.z + reach)) if (!o.broken && o.lane === r.lane && o.kind !== "block" && o.z > r.z) close = Math.max(close, 1 - (o.z - r.z) / reach)
    lately += (close - lately) * Math.min(1, dt * (close > lately ? RISE : FALL))
    const intensity = Math.max(0, Math.min(1, 0.15 + (w.speed - 9) / 11))
    return { intensity, danger: Math.max(0, Math.min(1, intensity * 0.25 + lately * 0.8)), progress: (r.z % BIOME_LEN) / BIOME_LEN }
  }
}
