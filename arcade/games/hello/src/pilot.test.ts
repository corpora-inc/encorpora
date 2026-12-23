import assert from "node:assert/strict"
import { test } from "node:test"

import { createPilot } from "./pilot.ts"
import { newWorld, seeded, step } from "./world.ts"

test("the pilot plays like a middling child: it catches most stars, finishes some rounds and loses some", () => {
  let finished = 0
  let caught = 0
  const rounds = 200
  for (let seed = 1; seed <= rounds; seed++) {
    const world = newWorld({ roundSeconds: 30, magnet: false, wide: false, random: seeded(seed) })
    const pilot = createPilot(seeded(seed + 1_000))
    while (!world.ending) {
      world.target = pilot.steer(world, 1 / 60)
      step(world, 1 / 60)
    }
    if (world.ending === "finished") finished++
    caught += world.caught
  }
  assert.ok(finished >= rounds * 0.25 && finished <= rounds * 0.75, `${finished} of ${rounds} rounds finished`)
  assert.ok(caught / rounds > 15, `${(caught / rounds).toFixed(1)} stars a round`)
})
