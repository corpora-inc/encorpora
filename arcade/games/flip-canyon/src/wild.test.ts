import assert from "node:assert/strict"
import { test } from "node:test"

import { trackOf } from "./levels.ts"
import { starsFor } from "./progress.ts"
import { drive } from "./sim/driver.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"
import { wildLevel } from "./wild.ts"

test("wild canyons differ, never double back, and holding gas finishes each in every buggy", () => {
  const seen = new Set<string>()
  const names = new Set<string>()
  for (let n = 1; n <= 30; n++) {
    const level = wildLevel(n)
    seen.add(JSON.stringify(level.data.track))
    names.add(level.data.name)
    const vehicle = VEHICLES[n % VEHICLES.length] as Vehicle
    const run = drive(trackOf(level), vehicle, { flips: false, openGates: true })
    assert.ok(run && run.crashes <= 2, `wild ${n}, ${vehicle.name}`)
  }
  assert.equal(seen.size, 30)
  assert.ok(names.size >= 24, `${names.size} names in 30`)
})

test("a wild canyon is the same place every time", () => {
  const first = JSON.stringify(wildLevel(7).data)
  for (let n = 40; n < 56; n++) wildLevel(n)
  assert.equal(JSON.stringify(wildLevel(7).data), first)
})

test("the gas-only time is worth one star in a wild canyon; flips earn more", () => {
  let better = 0
  for (let n = 1; n <= 8; n++) {
    const level = wildLevel(n)
    const gas = drive(trackOf(level), VEHICLES[0] as Vehicle, { flips: false, openGates: true })
    assert.equal(gas && starsFor(level, gas.ticks), 1, `wild ${n}`)
    const runs = [1, 2, 3, 4].map((seed) => drive(trackOf(level), VEHICLES[0] as Vehicle, { flips: true, error: 0.06, seed }))
    if (runs.some((r) => r && starsFor(level, r.ticks) >= 2)) better++
  }
  assert.ok(better >= 7, `flips earned more in ${better} of 8`)
})

test("every wild canyon up to the three-hundredth can be built", () => {
  for (let n = 56; n <= 300; n++) assert.ok(wildLevel(n).data.stars[0] > 5, `wild ${n}`)
})
