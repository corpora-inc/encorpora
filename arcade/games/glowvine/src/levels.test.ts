// Every level is proven: a recorded run (tools/solve.ts finds them) reaches
// its lantern, and another takes all three moon drops. If the physics or a
// level changes, run `node tools/solve.ts` again and look at what it says.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, LEVELS_PER_WORLD, WORLDS } from "./levels.ts"
import replays from "./levels/replays.json" with { type: "json" }
import { RANGE, Sim } from "./sim/sim.ts"
import { buildWorld } from "./sim/world.ts"
import { durations } from "../tools/durations.ts"
import { replay, type Tape } from "./sim/tape.ts"

const tapes = replays as Record<string, { finish: Tape; drops: Tape }>

test("eight worlds of five levels, each with a name of its own", () => {
  assert.equal(WORLDS.length, 8)
  for (const w of WORLDS) assert.equal(w.levels.length, LEVELS_PER_WORLD)
  assert.equal(LEVELS.length, 40)
  assert.equal(new Set(LEVELS.map((l) => l.data.name)).size, LEVELS.length)
  LEVELS.forEach((l, i) => {
    assert.equal(l.index, i)
    assert.equal(l.number, i + 1)
  })
})

for (const level of LEVELS) {
  const d = level.data
  test(`${level.number} ${d.name}: laid out fairly`, () => {
    assert.deepEqual(d.perches[0], [0, 6], "starts on the first perch")
    assert.equal(d.drops.length, 3, "three moon drops")
    let lastX = -Infinity
    for (const a of d.anchors) {
      assert.ok(a[0] > lastX, "blooms run left to right")
      lastX = a[0]
    }
    const first = d.anchors[0]
    assert.ok(first && Math.hypot(first[0], first[1] - 6.7) < RANGE, "the first bloom is in reach from the perch")
    assert.ok(d.finish[0] > lastX, "the lantern is past the last bloom")
    for (const [x] of d.drops) assert.ok(x > 0 && x < d.finish[0], "drops lie on the way")
  })

  test(`${level.number} ${d.name}: a journey, with lily pads close enough to be kind`, () => {
    const t = durations(level.index)
    assert.ok(t.solver !== null && t.solver >= 14, `the quickest run takes ${t.solver?.toFixed(1)} s`)
    assert.ok(t.pilot !== null && t.pilot >= 15 && t.pilot <= 40, `a good player takes ${t.pilot?.toFixed(1)} s`)
    assert.ok(t.learner !== null && t.learner <= 240, `a child still learning finishes (${t.learner?.toFixed(1)} s)`)
    const xs = [...d.perches.map(([x]) => x), d.finish[0]]
    for (let i = 1; i < xs.length; i++) assert.ok((xs[i] as number) - (xs[i - 1] as number) <= 135, `pads ${xs[i - 1]} to ${xs[i]} m apart`)
    // From every pad, one press catches a bloom.
    for (const [x, y] of d.perches) {
      const sim = new Sim(buildWorld(d), { respawn: true })
      sim.placeAt(x, y)
      for (let i = 0; i < 12; i++) sim.step(true)
      assert.equal(sim.mode, "swing", `a press from the pad at ${x} m catches a bloom`)
    }
  })

  test(`${level.number} ${d.name}: a recorded run reaches the lantern, another takes every drop`, () => {
    const tape = tapes[String(level.index)]
    assert.ok(tape, "solved")
    const finish = replay(d, tape.finish)
    assert.ok(finish.finished, "the finish run finishes")
    const drops = replay(d, tape.drops)
    assert.ok(drops.finished, "the drops run finishes")
    assert.equal(drops.drops, 3, "and takes all three drops")
  })
}
