// Every hole can be done, a careless child gets round, and aiming pays.

import assert from "node:assert/strict"
import { test } from "node:test"

import { GARDENS, gardenName, GROWN_HOLES, holeAt, holeOf, NINE } from "./gardens.ts"
import { advise, beside, CHILDREN, clear, FLINGER, NUDGE_AFTER, playHole, replays, straight } from "./mind.ts"
import { L, play, R, size, W } from "./sim.ts"

const GROWN = Array.from({ length: GROWN_HOLES }, (_, n) => holeAt(n))
const strokes = (n: number, who: keyof typeof CHILDREN | typeof FLINGER, times: number, nudge = false) => {
  let sum = 0
  let worst = 0
  let nudges = 0
  for (let s = 1; s <= times; s++) {
    const done = playHole(holeAt(n).hole, who === FLINGER ? FLINGER : CHILDREN[who], s * 31 + n, { nudge, most: 30 })
    sum += done.strokes.length
    worst = Math.max(worst, done.holed ? done.strokes.length : 99)
    nudges += Number(done.nudged)
  }
  return { mean: sum / times, worst, nudged: nudges / times }
}

test("every hole of the gardens is proved: its strokes, played again, end in the cup", () => {
  assert.equal(GARDENS.length, 16)
  for (const [n, { hole, proof, best, par }] of GROWN.entries()) {
    assert.ok(replays(hole, proof), `hole ${n + 1}`)
    assert.ok(best >= 1 && best <= 3 && par >= 2 && par <= 4, `hole ${n + 1}: best ${best}, par ${par}`)
  }
})

test("no two holes are alike, and everything in one is inside it, clear of the tee and the cup", () => {
  assert.equal(new Set(GROWN.map(({ hole }) => JSON.stringify([hole.way, hole.walls]))).size, GROWN_HOLES)
  for (const { hole } of GROWN) {
    for (const [x, y] of [hole.tee, hole.cup]) {
      assert.ok(x > 5 + R && x < W - 5 - R && y > 5 + R && y < L - 5 - R)
      for (const p of hole.posts) assert.ok(size(p.x - x, p.y - y) > p.r + R + 1, `a stone on the cup, ${hole.seed}`)
    }
  }
})

test("each garden's own thing is in all its holes but the very first", () => {
  const count = { stone: "posts", toadstool: "posts", sand: "sand", stream: "streams", lily: "lilies", frog: "frogs", gate: "gates" } as const
  GARDENS.forEach((garden, g) => {
    for (let i = g === 0 ? 1 : 0; i < NINE; i++) assert.ok((holeAt(g * NINE + i).hole[count[garden.has]] as readonly unknown[]).length > 0, `${garden.id} ${i + 1}`)
  })
})

test("sand by the cup lies on the cup's side of the bank", () => {
  for (const { hole } of GROWN) {
    const [x, y, w, h] = hole.cells.at(-1) as readonly [number, number, number, number]
    for (const s of hole.sand) if (s.x > x && s.x < x + w && s.y > y && s.y < y + h) assert.ok(s.x - s.rx > x && s.x + s.rx < x + w, `hole ${hole.seed}`)
  }
})

test("a gate has a bank at both ends: it is waited for, not walked round", () => {
  for (const { hole } of GROWN) for (const g of hole.gates) for (const [x, y] of [[g.at[0], g.at[1]], [g.at[2], g.at[3]]] as const) {
    assert.ok(hole.walls.some((w) => size(w[0] - x, w[1] - y) < 0.01 || size(w[2] - x, w[3] - y) < 0.01), `hole ${hole.seed}`)
  }
})

test("a careless child holes out everywhere, most often before the snail offers, and always soon after", () => {
  for (let n = 0; n < GROWN_HOLES; n++) {
    const s = strokes(n, "careless", 20, true)
    assert.ok(s.mean <= NUDGE_AFTER + 0.5, `hole ${n + 1}: ${s.mean}`)
    assert.ok(s.worst <= NUDGE_AFTER + 4, `hole ${n + 1}: ${s.worst}`)
    assert.ok(s.nudged <= 0.5, `hole ${n + 1}: carried ${s.nudged}`)
  }
})

test("care pays, and flinging does far worse than the most careless aim, in every garden", () => {
  GARDENS.forEach((garden, g) => {
    const mean = (who: keyof typeof CHILDREN | typeof FLINGER) => Array.from({ length: NINE }, (_, i) => strokes(g * NINE + i, who, 20).mean).reduce((a, b) => a + b, 0) / NINE
    const [careless, middling, careful, flung] = [mean("careless"), mean("middling"), mean("careful"), mean(FLINGER)]
    assert.ok(careful < middling && middling < careless, `${garden.id}: ${careful} ${middling} ${careless}`)
    assert.ok(flung > careless * 1.7, `${garden.id}: flung ${flung}, careless ${careless}`)
  })
})

test("the snail sets it down where a straight roll goes in, on every hole", () => {
  for (const [n, { hole }] of GROWN.entries()) {
    const at = beside(hole)
    assert.ok(clear(hole, at, hole.cup) && play(hole, at, straight(hole, at), 0).holed, `hole ${n + 1}`)
  }
})

test("the snail's line is a good one: followed, it is in within five strokes", () => {
  for (const [n, { hole }] of GROWN.entries()) {
    let at = hole.tee
    let tick = 0
    let k = 0
    for (; k < 5; k++) {
      const shot = advise(hole, at, tick)
      const roll = play(hole, at, shot, tick)
      if (roll.holed) break
      at = [roll.x, roll.y]
      tick = roll.tick
    }
    assert.ok(k < 5, `hole ${n + 1}`)
  }
})

test("the wild gardens go on for ever, each hole proved as it is made; and a hole for every day", () => {
  const seen = new Set<number>()
  for (let n = GROWN_HOLES; n < GROWN_HOLES + 180; n++) {
    const { hole, proof } = holeAt(n)
    assert.ok(replays(hole, proof), `hole ${n + 1}`)
    seen.add(hole.seed)
  }
  for (let d = 0; d < 120; d++) {
    const day = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10)
    const { hole, proof } = holeOf(day)
    assert.ok(replays(hole, proof), day)
    seen.add(hole.seed)
  }
  assert.equal(seen.size, 300)
  const names = Array.from({ length: 100 }, (_, i) => gardenName(16 + i))
  assert.equal(new Set(names).size, 100)
})
