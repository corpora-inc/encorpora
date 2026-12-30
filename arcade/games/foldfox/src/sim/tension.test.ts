// The music follows the run a child really has: mostly calm in the first
// land, tight in stretches, and tighter the deeper and quicker it goes.

import assert from "node:assert/strict"
import { test } from "node:test"

import { CHILDREN, createChild } from "./child.ts"
import { createTension } from "./tension.ts"
import { World } from "./world.ts"

/** Where the score's damped lute comes in. */
const TIGHT = 0.45

test("calm at first with moments of danger, more of it deeper in, and never without rest", () => {
  const share = new Map<number, { tight: number; all: number; quick: number }>()
  for (let seed = 1; seed <= 24; seed++) {
    const world = new World({ seed, learned: ["jump", "slide", "lane"] })
    const child = createChild(world, CHILDREN.careful, seed)
    const going = createTension()
    for (let t = 0; t < 150 && world.status === "running"; t += 1 / 60) {
      child.step(1 / 60)
      world.update(1 / 60)
      const g = going(world, 1 / 60)
      for (const v of [g.intensity, g.danger, g.progress]) assert.ok(v >= 0 && v <= 1)
      const land = Math.min(3, Math.floor(world.distance / 400))
      const s = share.get(land) ?? { tight: 0, all: 0, quick: 0 }
      s.all++
      s.quick += g.intensity
      if (g.danger > TIGHT) s.tight++
      share.set(land, s)
    }
  }
  const tight = [0, 1, 2, 3].map((l) => (share.get(l)?.tight ?? 0) / (share.get(l)?.all ?? 1))
  const quick = [0, 1, 2, 3].map((l) => (share.get(l)?.quick ?? 0) / (share.get(l)?.all ?? 1))
  assert.ok((tight[0] ?? 0) > 0.03 && (tight[0] ?? 1) < 0.25, `first land ${tight[0]}`)
  assert.ok((tight[3] ?? 0) > (tight[0] ?? 0) && (tight[3] ?? 1) < 0.85, `deep ${tight[3]}`)
  assert.ok((quick[0] ?? 0) > 0.3 && (quick[1] ?? 0) > 0.45, "the drums and the brush are heard by a child who runs two lands")
})
