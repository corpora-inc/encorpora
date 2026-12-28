import assert from "node:assert/strict"
import { test } from "node:test"

import { Bag, Rng } from "../../../../parts/rng/index.ts"
import { FETCH } from "../core/round.ts"
import { WARDROBE } from "../wardrobe.ts"
import { CATCHES, DROPS, RALLIES } from "./acts.ts"
import { BURSTS, handOver } from "./table.ts"

test("a drop, a catch, a long rally and a burst come in a dozen forms each, and none again before the rest", () => {
  for (const list of [DROPS, CATCHES, RALLIES, BURSTS] as readonly (readonly unknown[])[]) {
    assert.ok(list.length >= 12)
    assert.equal(new Set(list.map((a) => JSON.stringify(a))).size, list.length)
    const bag = new Bag(list, new Rng(4))
    for (let round = 0; round < 3; round++) assert.equal(new Set(list.map(() => bag.draw())).size, list.length)
  }
})

test("each bird brings the comet back its own way, and every one of them ends at the hat", () => {
  const birds = WARDROBE.items.filter((i) => i.shelf === "bird").map((i) => i.id)
  const paths = birds.map((id) => [0.25, 0.5, 0.75].flatMap((k) => handOver(id, k, 20, 70, false)))
  paths.forEach((a, i) => {
    for (const b of paths.slice(i + 1)) assert.ok(a.some((v, k) => Math.abs(v - (b[k] as number)) > 4), birds[i])
  })
  const ends = birds.map((id) => handOver(id, 1, 20, 70, false))
  for (const [i, [x, y, hangs]] of ends.entries()) assert.ok(Math.abs(x - 70) < 13 && Math.abs(y + hangs - 103.9) < 6, `${birds[i]}: ${x}, ${y}`)
  assert.ok(FETCH < 1.5)
})
