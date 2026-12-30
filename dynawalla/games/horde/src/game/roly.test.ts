// OLD ROLY, the guardian of deep dives: another way of moving, another way of
// being beaten. The real game, and then a careless child in it.
import assert from "node:assert/strict"
import { test } from "node:test"
import { type Deep, freshDeep, recordDive } from "./deep.ts"
import { E_INDEX } from "./enemies.ts"
import { headless, inside, type Insides } from "./headless.ts"
import { dive } from "./simulate.ts"
import { guardianOf, WATERS } from "./waters.ts"

function met(): { g: Insides; i: number } {
  const g = inside(headless({ seed: 8 }))
  g.ui.onStart()
  g.shoaled = g.burst = true
  g.director = () => {}
  g.build.weapons.length = 0
  g.build.stats.hp = g.build.stats.maxHp = 1e7
  const i = g.spawnAt(g.px + 300, g.py, E_INDEX["roly"], 1)
  g.E.st[i] = 2
  return { g, i }
}
const until = (g: Insides, done: () => boolean, seconds = 20) => {
  for (let k = 0; k < seconds * 60; k++) { if (done()) return k / 60; g.step(1 / 60); g.levels.clear() }
  return Number.POSITIVE_INFINITY
}

test("it guards every other depth from the fifth; the water's own guards the rest", () => {
  WATERS.forEach((w, water) => {
    for (let depth = 1; depth <= 12; depth++) assert.equal(guardianOf({ water, depth }), [5, 7, 9, 11].includes(depth) ? "roly" : w.guardian)
  })
})

test("rolled up it goes round the diver, nothing hurts it and nothing aims at it", () => {
  const { g, i } = met()
  const life = g.E.hp[i]
  let around = 0
  let last = Math.atan2(g.E.y[i] - g.py, g.E.x[i] - g.px)
  let nearest = 1e9
  until(g, () => {
    const a = Math.atan2(g.E.y[i] - g.py, g.E.x[i] - g.px)
    around += Math.atan2(Math.sin(a - last), Math.cos(a - last))
    last = a
    nearest = Math.min(nearest, Math.hypot(g.E.y[i] - g.py, g.E.x[i] - g.px))
    if (g.shut(i)) { g.damage(i, 500, false, 0, 0, 0); assert.equal(g.nearest(g.px, g.py, 900), -1) }
    return !g.shut(i)
  })
  assert.equal(g.E.hp[i], life)
  assert.ok(Math.abs(around) > 1.5, `it went ${around.toFixed(1)} round`)
  assert.ok(nearest > 60, "it rolled over the diver")
})

test("dizzy, it opens; no blow takes more than a third, and it takes three", () => {
  const { g, i } = met()
  const life = g.E.maxHp[i]
  for (const left of [2 / 3, 1 / 3]) {
    assert.ok(until(g, () => !g.shut(i)) < 20)
    assert.equal(g.nearest(g.px, g.py, 900), i)
    g.damage(i, 1e6, true, 0, 0, 0)
    assert.ok(Math.abs(g.E.hp[i] - life * left) < 1, `${g.E.hp[i]} of ${life}`)
    assert.equal(g.shut(i), true, "it rolls up again at once")
    g.damage(i, 1e6, false, 0, 0, 0)
    assert.ok(Math.abs(g.E.hp[i] - life * left) < 1)
  }
  until(g, () => !g.shut(i))
  g.damage(i, 1e6, false, 0, 0, 0)
  assert.equal(g.E.pool.alive[i], 0)
  assert.equal(g.dive.cleared, true)
})

test("left alone it opens and shuts by itself, for as long as it is there", () => {
  const { g, i } = met()
  for (let n = 0; n < 4; n++) {
    assert.ok(until(g, () => !g.shut(i)) < 12)
    assert.ok(until(g, () => g.shut(i)) < 6)
  }
})

test("a careless child who starts with no help sends it home within six dives, at the fifth depth and the ninth", () => {
  for (const depth of [5, 9]) {
    for (const child of [1, 2, 3]) {
      let deep: Deep = { ...freshDeep(), cleared: [depth - 1, 5, 5, 4, 4, 3, 2] }
      let won = 0
      const lasted: number[] = []
      for (let n = 1; n <= 6 && won === 0; n++) {
        const d = dive({ child: "careless", seed: child * 100 + n, water: 0, start: "swarm", slain: 9000, cap: 150, deep })
        lasted.push(Math.round(d.seconds))
        deep = recordDive(deep, { water: 0, depth, seconds: d.seconds, cleared: d.cleared, wish: d.wished, lost: d.lost, lit: d.lit }).deep
        if (!d.cleared) continue
        won = n
        assert.ok(d.clearedAt > 46, "it comes at 38 s, and takes three openings")
      }
      assert.ok(won > 0, `depth ${depth}, child ${child}: not in six dives of ${lasted.join(", ")} s`)
    }
  }
})
