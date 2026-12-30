// Every kind of dragon as its shadow, and how unlike the two most alike are:
// what the layout tool asks, so no two kinds are ever one drawing in two
// colours again. Only in a page: it draws.

import { SPECIES } from "../model/dragons.ts"
import { type DragonLook, drawDragon, restPose } from "./dragon.ts"
import { PIP_SHAPE } from "./shapes.ts"

const SIZE = 64

function shadow(look: DragonLook): Uint8Array {
  const c = document.createElement("canvas")
  c.width = c.height = SIZE
  const g = c.getContext("2d", { willReadFrequently: true })
  if (!g) throw new Error("sparkscale needs a 2D canvas")
  drawDragon(g, SIZE * 0.52, SIZE * 0.92, SIZE * 0.62, look, { ...restPose(), t: 0.4 })
  const d = g.getImageData(0, 0, SIZE, SIZE).data
  const out = new Uint8Array(SIZE * SIZE)
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4 + 3] as number) > 140 ? 1 : 0
  return out
}

/** The pairs of kinds most alike, least different first: the share of either's shadow that is not the other's. */
export function silhouettes(): { a: string; b: string; apart: number }[] {
  const all = [
    ...SPECIES.map((sp) => ({ id: sp.id, s: shadow(sp) })),
    { id: "pip", s: shadow({ body: "#3cc4b4", belly: "#d8fff4", wing: "#1f9a8c", horn: "#fff6e0", feature: "fin", shape: PIP_SHAPE }) },
  ]
  const out: { a: string; b: string; apart: number }[] = []
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const p = all[i] as (typeof all)[number]
      const q = all[j] as (typeof all)[number]
      let either = 0
      let one = 0
      for (let k = 0; k < p.s.length; k++) {
        if (p.s[k] || q.s[k]) either += 1
        if (p.s[k] !== q.s[k]) one += 1
      }
      out.push({ a: p.id, b: q.id, apart: one / Math.max(1, either) })
    }
  }
  return out.sort((x, y) => x.apart - y.apart)
}
