// What the creatures declare is what they take, and PLATING does what its card
// says. Played in the real game, a step at a time.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { ENEMIES } from "./enemies.ts"
import { headless, inside } from "./headless.ts"
import { rollCards } from "./loadout.ts"

/** Life lost in one second with creature `type` held on the diver. */
function lost(type: number, armor: number, arcade: boolean): number {
  const g = inside(headless({ arcade }))
  g.reset(); g.mode = "play"; g.invuln = 0; g.director = () => {}; g.shoaled = g.burst = true
  g.build.weapons.length = 0
  g.build.stats.armor = armor
  g.build.stats.hp = g.build.stats.maxHp = 1000
  g.spawnAt(0, 0, type, 0)
  for (let i = 0; i < 60; i++) { g.E.x[0] = g.px; g.E.y[0] = g.py; g.E.st[0] = 9; g.step(1 / 60) }
  return 1000 - g.build.stats.hp
}

test("a creature takes what it declares, in both homes of the game", () => {
  for (const arcade of [true, false]) {
    ENEMIES.forEach((e, i) => {
      if (e.elite) return
      const n = lost(i, 0, arcade)
      assert.ok(Math.abs(n - e.dps) < e.dps * 0.05, `${e.name} declares ${e.dps} a second and takes ${n.toFixed(1)}`)
    })
  }
})

test("PLATING takes off what its card says", () => {
  const g = inside(headless())
  let card
  for (let k = 0; k < 400 && !card; k++) card = rollCards(g.build, g.rng, 3, 3).find((c) => c.id === "p-armor")
  assert.ok(card)
  const percent = Number(/−(\d+)%/.exec(card.tag)?.[1])
  assert.ok(percent > 0, card.tag)
  assert.ok(Math.abs(lost(0, percent, true) / lost(0, 0, true) - (1 - percent / 100)) < 0.02)
})

test("a meter's fill is a box: an inline one has no width to show", () => {
  const css = readFileSync(fileURLToPath(new URL("../style.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
  for (const fill of ["hz-xpfill", "hz-lifefill"]) {
    assert.match(new RegExp(`\\.${fill} \\{([^}]*)\\}`).exec(css)?.[1] ?? "", /display: block/, `.${fill} never shows`)
  }
})
