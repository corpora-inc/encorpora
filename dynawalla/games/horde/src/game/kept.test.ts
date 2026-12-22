// What a child has earned stays earned: the guardian stays until it is sent
// home, the dive is kept as it happens, and a choice is a choice.
import assert from "node:assert/strict"
import { test } from "node:test"
import { ENEMIES } from "./enemies.ts"
import { headless, inside, type Insides } from "./headless.ts"

function guardians(g: Insides): number[] {
  const at: number[] = []
  for (let i = 0; i < g.E.pool.cap; i++) if (g.E.pool.alive[i] === 1 && ENEMIES[g.E.type[i]]!.elite) at.push(i)
  return at
}

test("swim away from a guardian for as long as you like: it comes after you, no healthier", () => {
  const h = headless({ seed: 2 })
  const g = inside(h)
  g.ui.onStart()
  g.build.stats.hp = g.build.stats.maxHp = 1e7
  g.build.weapons.length = 0
  g.guardianComes(1)
  const [i] = guardians(g) as [number]
  g.E.hp[i] = 100
  g.input.stick.x = 1
  g.input.stick.mag = 1
  for (let k = 0; k < 60 * 20; k++) { g.step(1 / 60); g.levels.clear() }
  assert.deepEqual(guardians(g), [i], "the guardian was thrown away")
  assert.equal(g.E.hp[i], 100)
  assert.ok(Math.hypot(g.E.x[i] - g.px, g.E.y[i] - g.py) < (g.halfW + g.halfH) * 1.9)
})
