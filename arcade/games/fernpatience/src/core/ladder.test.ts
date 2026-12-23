// The ladder: deals new while there are new ones, a climb for those who win,
// and for those who lose, deals they win again.

import assert from "node:assert/strict"
import { test } from "node:test"

import pools from "./deals.json" with { type: "json" }
import { foot, ladder, moved, nextSeed, putBack, REST, type Rung } from "./ladder.ts"
import { simpleGame } from "./players.ts"
import { Rng } from "./rng.ts"
import { deal } from "./rules.ts"
import { VARIANTS, type VariantId } from "./variants.ts"

const start = (v: VariantId, climb: "gentle" | "kind"): Rung => ({ at: foot(v, climb), dealt: "" })

/** A child's wins in blocks of 30 deals. `goes`: how often a deal is tried again from its start. */
export function shares(v: (typeof VARIANTS)[number], climb: "gentle" | "kind", goes: number, blocks: number, seed = 1): number[] {
  const rung = start(v.id, climb)
  return Array.from({ length: blocks }, (_, b) => {
    let won = 0
    for (let i = 0; i < 30; i++) {
      const s = deal(v, nextSeed(v.id, climb, rung))
      let win = false
      for (let go = 0; go < goes && !win; go++) win = simpleGame(s, seed * 100_000 + b * 1000 + i * 10 + go).won
      if (win) won++
      moved(v.id, climb, rung, win)
    }
    return won / 30
  })
}

test("a child who never looks ahead and stays on tricky deals keeps winning a fair share, however long", () => {
  for (const v of VARIANTS) {
    const by = shares(v, "kind", 1, 6)
    const all = by.reduce((a, b) => a + b, 0) / by.length
    assert.ok(all >= 0.28, `${v.name}: ${all.toFixed(2)} (${by.map((x) => x.toFixed(2)).join(" ")})`)
    assert.ok(Math.min(...by) >= 0.16, `${v.name}: a long run of losses (${by.map((x) => x.toFixed(2)).join(" ")})`)
  }
})

test("a child who always wins stands at the hardest deals within a hundred", () => {
  for (const v of VARIANTS) {
    const rung = start(v.id, "kind")
    for (let i = 0; i < 100; i++) {
      nextSeed(v.id, "kind", rung)
      moved(v.id, "kind", rung, true)
    }
    assert.equal(rung.at, ladder(v.id).length - 1)
  }
})

test("the first tricky deal is the easiest of them, the first gentle one the easiest of all", () => {
  for (const v of VARIANTS) {
    assert.equal(nextSeed(v.id, "gentle", start(v.id, "gentle")), pools[v.id].gentle[0])
    assert.equal(nextSeed(v.id, "kind", start(v.id, "kind")), pools[v.id].kind[0])
  }
})

test("no deal comes back within sixty, in any patience, for a child who always wins, nearly always, or little more than half the time", () => {
  for (const v of VARIANTS) for (const climb of ["gentle", "kind"] as const) for (const share of [1, 0.9, 0.6, 0]) {
    const rung = start(v.id, climb)
    const rng = new Rng(3)
    const seen: number[] = []
    for (let i = 0; i < 200; i++) {
      const seed = nextSeed(v.id, climb, rung)
      assert.ok(!seen.slice(-REST).includes(seed), `${v.name}, ${climb}, ${share}: deal ${i + 1} came back after ${seen.length - seen.lastIndexOf(seed)}`)
      seen.push(seed)
      moved(v.id, climb, rung, rng.next() < share)
    }
    if (share === 1) assert.ok(new Set(seen).size >= Math.min(200, ladder(v.id).length) * 0.9, `${v.name}, ${climb}: only ${new Set(seen).size} deals of ${ladder(v.id).length}`)
  }
})

test("a child who goes on losing is dealt gentle deals and no others", () => {
  for (const v of VARIANTS) {
    const rung = start(v.id, "gentle")
    for (let i = 0; i < 120; i++) {
      assert.ok((pools[v.id].gentle as number[]).includes(nextSeed(v.id, "gentle", rung)), v.name)
      moved(v.id, "gentle", rung, false)
    }
  }
})

test("a deal put back is the next one again", () => {
  const rung = start("three", "kind")
  nextSeed("three", "kind", rung)
  const b = nextSeed("three", "kind", rung)
  putBack("three", rung, b)
  assert.equal(nextSeed("three", "kind", rung), b)
})
