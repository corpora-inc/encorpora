import assert from "node:assert/strict"
import { test } from "node:test"

import { Fresh } from "../../../../parts/rng/index.ts"
import { GARDENS } from "../core/gardens.ts"
import { KNOTS } from "../core/knots.ts"
import { BUMPS, CROSSINGS, EATS, faceAt, hides, laneFor } from "./moods.ts"

test("a dozen ways and more to eat a dumpling, a dozen to bump, no two alike", () => {
  assert.ok(EATS.length >= 12 && BUMPS.length >= 12)
  const looks = (list: readonly { readonly id: string }[]) => new Set(list.map(({ id: _, ...rest }) => JSON.stringify(rest))).size
  assert.equal(new Set([...EATS, ...BUMPS].map((m) => m.id)).size, EATS.length + BUMPS.length)
  assert.equal(looks(EATS), EATS.length)
  assert.equal(looks(BUMPS), BUMPS.length)
  assert.equal(new Set(BUMPS.map((b) => b.word)).size, BUMPS.length)
})

test("none comes back before eight others have been", () => {
  const fresh = new Fresh<(typeof EATS)[number]>(8)
  const seen: string[] = []
  for (let i = 0; i < 300; i++) {
    const { id } = fresh.from(EATS)
    assert.ok(!seen.slice(-8).includes(id))
    seen.push(id)
  }
})

test("every guest crosses the soup in a manner of its own, in and out of sight, never off into nothing", () => {
  assert.equal(CROSSINGS.length, KNOTS.length)
  const ways = new Set(CROSSINGS.map((at) => JSON.stringify([0.1, 0.3, 0.5, 0.7, 0.9].map((u) => at(u)))))
  assert.equal(ways.size, KNOTS.length)
  for (const [i, at] of CROSSINGS.entries()) {
    let seen = 0
    for (let u = 0; u <= 1; u += 0.02) {
      const p = at(u)
      for (const v of Object.values(p)) assert.ok(Number.isFinite(v))
      if (p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && p.size > 1) seen += 1
    }
    assert.ok(seen >= 25, `${KNOTS[i]?.guest}: ${seen} of 51`)
  }
})

test("no stone and no clay ever lies on the face of a guest on its way over, in any garden", () => {
  for (const garden of GARDENS) for (const [k, { guest }] of KNOTS.entries()) {
    const hard = [...garden.stones, ...(garden.whirls ?? []), ...(garden.clay ?? [])]
    const lane = laneFor(k, hard, [])
    assert.ok(lane.size >= 0.55)
    let seen = 0
    for (let u = 0; u <= 1; u += 0.02) {
      const f = faceAt(k, u, lane)
      if (f.x > 0 && f.x < 11 && f.y > 0 && f.y < 11) seen += 1
      for (const c of hard) assert.ok(!hides(f, c, 0.42), `${guest} in ${garden.name}, at ${u.toFixed(2)}`)
    }
    assert.ok(seen >= 24, `${guest} in ${garden.name}: seen ${seen} of 51`)
  }
})
