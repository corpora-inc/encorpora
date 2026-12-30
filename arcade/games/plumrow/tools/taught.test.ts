// Both sides of a hint. It costs nobody a game: the same child, taking every
// one, wins about as often as alone or oftener. And it does not play for
// anybody: fair.test.ts holds whoever only takes hints below the careful child.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { AnimalId } from "../src/core/animals.ts"
import type { ChildId } from "../src/core/players.ts"
import { taught } from "./taught.ts"

/** Forty games move by a few either way by chance alone: this much of them, over all the pairs together, is no cost. */
const CHANCE = 0.03

test("a child who takes every hint wins no less than the same child alone, and one who wins seldom wins more", () => {
  const pairs: readonly (readonly [ChildId, AnimalId])[] = [["careful", "thumpkin"], ["careful", "hazelnip"], ["middle", "thumpkin"], ["middle", "hazelnip"], ["careless", "nodkin"], ["careless", "pipwick"]]
  const sum = { careful: [0, 0], middle: [0, 0], careless: [0, 0] } as Record<string, [number, number]>
  for (const [child, who] of pairs) {
    // The careless child's games are short, and there are more of them.
    const games = child === "careless" ? 100 : 40
    const t = taught(child, who, games)
    console.log(`${child} v ${who}: ${t.alone} alone, ${t.hinted} with every hint, of ${games}`)
    const s = sum[child] as [number, number]
    // As shares: each pair counts the same.
    s[0] += t.alone / games / 2
    s[1] += t.hinted / games / 2
  }
  const all = Object.values(sum).reduce((a, s) => [a[0] + s[0], a[1] + s[1]] as [number, number], [0, 0] as [number, number])
  assert.ok(all[1] >= all[0] - CHANCE * 3, `${all}`)
  for (const [child, s] of Object.entries(sum)) assert.ok(s[1] >= s[0] - 2 * CHANCE, `${child}: ${s[0]} alone, ${s[1]} with hints`)
  assert.ok((sum["careless"] as [number, number])[1] > (sum["careless"] as [number, number])[0], "it helps the child who needs it")
})

test("looked at longer, no drop pointed at loses, and none lets a sure win go, in the twists too", () => {
  let pointed = 0
  for (const twist of ["classic", "pull", "cones"] as const) {
    const t = taught("middle", "thumpkin", 6, { twist, check: 200_000 })
    assert.deepEqual([t.loses, t.lets], [0, 0], twist)
    pointed += t.pointed
  }
  assert.ok(pointed >= 15, `${pointed}`)
})
