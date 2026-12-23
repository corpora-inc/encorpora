// Twenty wins, no two alike, and nothing of any of them off the screen before it goes.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type FlourishKind, FORMS, pose, twist } from "./flourish.ts"
import { Rng } from "../core/rng.ts"

const KINDS: readonly FlourishKind[] = ["leaves", "fireflies", "petals", "birds", "stars"]
const [W, H] = [390, 844]
const at = (kind: FlourishKind, seed: number, t: number) => Array.from({ length: 52 }, (_, i) => pose(kind, i, t, 40 + (i % 4) * 60, 90, W, H, seed))

test("twenty wins of each finale, no two alike, on the way out and in their shape", () => {
  for (const kind of KINDS) {
    const rng = new Rng(12)
    const seeds = Array.from({ length: 20 }, () => rng.int(1 << 20))
    assert.equal(new Set(seeds.map((s) => twist(s).form)).size, FORMS)
    for (const t of [0.45, 1.6]) for (let a = 0; a < seeds.length; a++) for (let b = 0; b < a; b++) {
      const [x, y] = [at(kind, seeds[a] as number, t), at(kind, seeds[b] as number, t)]
      const apart = x.reduce((n, p, i) => n + Math.hypot(p.x - (y[i]?.x ?? 0), p.y - (y[i]?.y ?? 0)), 0) / 52
      assert.ok(apart > 6, `${kind}: wins ${a} and ${b} are alike at ${t} s (${apart.toFixed(1)} px)`)
    }
  }
})

test("whatever its form, a finale fills the middle of the screen and stays on it", () => {
  for (const kind of KINDS) for (let seed = 0; seed < 72; seed++) {
    const p = at(kind, seed, 1.9)
    for (const { x, y } of p) assert.ok(x > 0 && x < W && y > 0 && y < H, `${kind}, ${seed}: ${x.toFixed(0)},${y.toFixed(0)}`)
    assert.ok(Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x)) > W * 0.4, `${kind}, ${seed}: small`)
  }
})

test("birds, stars, petals and leaves lie apart, each to be seen as itself", () => {
  for (const kind of KINDS) for (let seed = 0; seed < 60; seed++) {
    const p = at(kind, seed, 1.9)
    // How near the next one is, for the middling card. What it became is 30 px across or a little more.
    const near = p.map((a, i) => Math.min(...p.filter((_, j) => j !== i).map((b) => Math.hypot(a.x - b.x, a.y - b.y)))).sort((a, b) => a - b)
    assert.ok((near[26] as number) >= 11, `${kind}, ${seed}: ${near[26]?.toFixed(1)} px apart`)
  }
})
