import assert from "node:assert/strict"
import { test } from "node:test"

import { trackOf } from "./levels.ts"
import { starsFor } from "./progress.ts"
import { drive } from "./sim/driver.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"
import { PLACES } from "./game/theme.ts"
import { FINDS, STRETCHES, wildLevel } from "./wild.ts"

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

test("holding gas earns one star in a wild canyon, its gate shut or open; flips earn more, and finish every one", () => {
  let better = 0
  for (let n = 1; n <= 8; n++) {
    const level = wildLevel(n)
    for (const openGates of [true, false]) {
      const gas = drive(trackOf(level), VEHICLES[0] as Vehicle, { flips: false, openGates })
      assert.equal(gas && starsFor(level, gas.ticks), 1, `wild ${n}`)
    }
    const runs = [1, 2].map((seed) => drive(trackOf(level), VEHICLES[0] as Vehicle, { flips: true, error: 0.06, seed }))
    assert.ok(runs.some((r) => r !== null), `wild ${n} is finished`)
    if (runs.some((r) => r && starsFor(level, r.ticks) >= 2)) better++
  }
  assert.ok(better >= 7, `${better} of 8`)
})

test("what the canyons find is there in the canyon that finds it, a dozen or so apart, and stays in the mix", () => {
  let last = 0
  for (const find of FINDS) {
    assert.ok(find.at > last && find.at - last <= 16, `${find.name}: ${find.at - last} canyons after the one before`)
    last = find.at
    const level = wildLevel(find.at)
    if (find.kind === "place") {
      assert.equal(level.place, find.id)
      assert.ok(PLACES[find.id], `${find.id} has its colours`)
      assert.equal(level.data.name, find.name)
    } else if (find.kind === "gates") assert.equal(trackOf(level).flipGates.length, find.id === "two" ? 2 : 3)
    else assert.ok(JSON.stringify(level.data.track).includes(JSON.stringify(STRETCHES[find.id]).slice(1, -1)), find.name)
    for (const gate of trackOf(level).flipGates) assert.ok(trackOf(level).checkpoints.some((c) => c.x < gate.x && gate.x - c.x < 170), `${find.name}: a flag before each gate`)
  }
  const later = Array.from({ length: 60 }, (_, i) => wildLevel(200 + i))
  assert.ok(new Set(later.map((l) => l.place)).size >= 8, "the places come back")
  assert.deepEqual([...new Set(later.map((l) => trackOf(l).flipGates.length))].sort(), [1, 2, 3])
})

test("every wild canyon up to the three-hundredth can be built", () => {
  for (let n = 56; n <= 300; n++) assert.ok(wildLevel(n).data.stars[0] > 5, `wild ${n}`)
})
