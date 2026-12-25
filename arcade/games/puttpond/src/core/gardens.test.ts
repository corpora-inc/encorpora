// Every hole can be done, a careless child gets round, and aiming pays.

import assert from "node:assert/strict"
import { test } from "node:test"

import { GARDENS, gardenName, GROWN_HOLES, holeAt, holeOf, NINE, type Played, readyDay, readyHole, ROUND, roundOf, TODAY_FROM, WAYS, waysMet } from "./gardens.ts"
import { ASKER, beside, carefully, CHILDREN, clear, FLINGER, LINE_AFTER, metBy, nudgeAfter, opensNow, parFrom, type Player, playHole, PRESSER, proveQuickly, remaining, replays, straight, wayOn } from "./mind.ts"
import { crowded, type Thing } from "./maker.ts"
import { allDone, L, play, R, size, W, withLog } from "./sim.ts"

const GROWN = Array.from({ length: GROWN_HOLES }, (_, n) => holeAt(n))
const proved = ({ hole, proof, log }: Played) => replays(withLog(hole, log), proof)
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
  assert.equal(GARDENS.length, 40)
  for (const [n, one] of GROWN.entries()) {
    const { hole, best, par } = one
    assert.ok(proved(one), `hole ${n + 1}`)
    const cups = hole.stops.filter((s) => s.kind === "cup").length
    assert.ok(best >= 1 + cups && best <= 4 + cups && par >= Math.max(2, best), `hole ${n + 1}: best ${best}, par ${par}`)
  }
})

test("no two holes have the same lanes and banks (wherever the cup is), and everything in one is inside it, clear of the tee and the cup", () => {
  assert.equal(new Set(GROWN.map(({ hole }) => JSON.stringify([hole.cells, hole.walls]))).size, GROWN_HOLES)
  for (const { hole } of GROWN) {
    for (const [x, y] of [hole.tee, hole.cup]) {
      assert.ok(x > 5 + R && x < W - 5 - R && y > 5 + R && y < L - 5 - R)
      for (const p of hole.posts) assert.ok(size(p.x - x, p.y - y) > p.r + R + 1, `a stone on the cup, ${hole.seed}`)
    }
  }
})

test("each garden's own thing is in all its holes but the first round of all", () => {
  const count = { stone: "posts", toadstool: "posts", sand: "sand", stream: "streams", lily: "lilies", frog: "frogs", gate: "gates" } as const
  GARDENS.slice(0, 16).forEach((garden, g) => {
    for (let i = g === 0 ? ROUND : 0; i < NINE; i++) assert.ok((holeAt(g * NINE + i).hole[count[garden.has]] as readonly unknown[]).length > 0, `${garden.id} ${i + 1}`)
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
    const most = nudgeAfter(holeAt(n).hole)
    assert.ok(s.mean <= most + 0.5, `hole ${n + 1}: ${s.mean}`)
    assert.ok(s.worst <= most + 4, `hole ${n + 1}: ${s.worst}`)
    assert.ok(s.nudged <= 0.5, `hole ${n + 1}: carried ${s.nudged}`)
  }
})

test("care pays, and flinging does far worse than the most careless aim, in every garden", () => {
  GARDENS.forEach((garden, g) => {
    const of = (who: keyof typeof CHILDREN | typeof FLINGER) => Array.from({ length: NINE }, (_, i) => strokes(g * NINE + i, who, 20).mean).reduce((a, b) => a + b, 0) / NINE
    const [careless, middling, careful, flung] = [of("careless"), of("middling"), of("careful"), of(FLINGER)]
    assert.ok(careful < middling && middling < careless, `${garden.id}: ${careful} ${middling} ${careless}`)
    assert.ok(flung > careless * (garden.lantern || garden.relay || garden.log ? 1.4 : 1.7), `${garden.id}: flung ${flung}, careless ${careless}`)
  })
})

test("the snail sets it down where a straight roll goes in, on every hole", () => {
  for (const [n, { hole }] of GROWN.entries()) {
    const at = beside(hole)
    assert.ok(clear(hole, at, hole.cup) && play(hole, at, straight(hole, at), 0, 0, allDone(hole)).holed, `hole ${n + 1}`)
  }
})

const mean = (g: number, who: Player, o: { readonly asks?: boolean } = {}) => {
  let sum = 0
  for (let i = 0; i < NINE; i++) for (let k = 1; k <= 8; k++) sum += playHole(holeAt(g * NINE + i).hole, who, k * 31 + i, { most: 24, ...o }).strokes.length
  return sum / NINE / 8
}

test("the snail's line gets nearer, nearly always, and at a mill its moment comes within a turn", () => {
  let [nearer, all] = [0, 0]
  for (const [n, { hole }] of GROWN.entries()) {
    const line = wayOn(hole, hole.tee)
    let now = 0
    while (!opensNow(hole, hole.tee, line, now)) {
      now += 2
      assert.ok(now < 420, `hole ${n + 1}: the moment never comes`)
    }
    const roll = play(hole, hole.tee, line, now)
    all += 1
    nearer += Number(roll.holed || remaining(hole, [roll.x, roll.y], roll.did) < remaining(hole, hole.tee))
  }
  assert.ok(nearer / all > 0.9, `${nearer} of ${all}`)
})

test("a line hit too soon at a mill is told apart from one hit in time", () => {
  let told = 0
  for (const { hole } of GROWN.filter((p) => p.hole.gates.length > 0)) {
    for (const at of [hole.tee, ...hole.way.slice(1, -1)]) {
      const moments = Array.from({ length: 40 }, (_, k) => opensNow(hole, at, wayOn(hole, at), k * 10))
      if (moments.includes(true) && moments.includes(false)) told += 1
    }
  }
  assert.ok(told > 15, String(told))
})

test("the snail's line does not play the game", () => {
  assert.equal(LINE_AFTER, 2)
  let [alone, asking, careless, asker, best, bestAsking] = [0, 0, 0, 0, 0, 0]
  GARDENS.forEach((_, g) => {
    alone += mean(g, CHILDREN.middling)
    asking += mean(g, CHILDREN.careless, { asks: true })
    careless += mean(g, CHILDREN.careless)
    asker += mean(g, ASKER)
    best += mean(g, CHILDREN.careful)
    bestAsking += mean(g, CHILDREN.careful, { asks: true })
  })
  // It helps who is lost, but less than learning to aim; it gives the careful next to nothing; and only following it is worst of all.
  assert.ok(asking < careless && asking > alone, `careless ${careless}, asking ${asking}, middling ${alone}`)
  assert.ok(bestAsking > best * 0.95, `careful ${best}, asking ${bestAsking}`)
  assert.ok(asker > careless * 1.3, `only asking ${asker}, careless ${careless}`)
})

test("Space and Space again, with no thought, is far worse than a careless aim, in every garden", () => {
  GARDENS.forEach((garden, g) => {
    const [pressed, careless] = [mean(g, PRESSER), mean(g, CHILDREN.careless)]
    assert.ok(pressed > careless * 2, `${garden.id}: ${pressed} against ${careless}`)
  })
})

test("by lantern the cup is shut until every lantern is lit: another game, and a harder one", () => {
  let [day, night] = [0, 0]
  for (let n = 0; n < 16 * NINE; n++) {
    const { hole } = holeAt(n)
    const lamps = hole.stops.filter((s) => s.kind === "lamp").length
    assert.equal(lamps > 0, n >= 72, `hole ${n + 1}`)
    const took = strokes(n, "middling", 20).mean
    if (n < 72) day += took / 72
    else night += took / 72
    if (lamps === 0) continue
    // Straight in, with the lanterns dark: over it, and out.
    const at = beside(hole)
    assert.equal(play(hole, at, straight(hole, at), 0, 0, 0).holed, false)
    assert.equal(play(hole, at, straight(hole, at), 0, 0, allDone(hole)).holed, true)
  }
  assert.ok(night > day + 0.8, `by day ${day}, by lantern ${night}`)
})

test("three cups: each small one stops it, once, and the last opens when both are filled", () => {
  for (let n = 144; n < GROWN_HOLES; n++) {
    const garden = GARDENS[Math.floor(n / NINE)]
    const { hole } = holeAt(n)
    assert.equal(hole.stops.filter((s) => s.kind === "cup").length, garden?.relay ? 2 : 0)
    hole.stops.forEach((s, i) => {
      if (s.kind !== "cup") return
      const roll = play(hole, [s.x - 0.5, s.y - 0.5], { angle: 0.8, power: 0 }, 0)
      assert.ok(roll.did & (1 << i), `hole ${n + 1}`)
      assert.equal(roll.holed, false)
      // Filled, it is ground like any other: the acorn can be hit out of it.
      const out = play(hole, [roll.x, roll.y], { angle: 1, power: 0.6 }, 0, 0, roll.did)
      assert.ok(out.far > 20)
    })
  }
})

test("a log is laid clear of all else, and in about half of its holes it is known to save a stroke", () => {
  let holes = 0
  let saved = 0
  GARDENS.forEach((garden, g) => {
    for (let i = 0; i < NINE; i++) {
      const { hole, log, proof } = holeAt(g * NINE + i)
      assert.equal(hole.logs.length > 0, garden.log)
      assert.ok(hole.logs.length <= 3)
      if (!garden.log) continue
      holes += 1
      if (log < 0) continue
      saved += 1
      // Without the log the very same strokes do not do it.
      assert.equal(replays(hole, proof), false, `hole ${g * NINE + i + 1}`)
    }
  })
  assert.ok(saved / holes > 0.45, `${saved} of ${holes}`)
})

test("the two new ways are met one at a time, each first alone", () => {
  assert.deepEqual(waysMet(143), [])
  assert.deepEqual(waysMet(144), ["relay"])
  assert.deepEqual(waysMet(GROWN_HOLES), Object.keys(WAYS))
})

test("the wild gardens go on for ever, each hole proved as it is made; and a hole for every day", () => {
  const seen = new Set<number>()
  for (let n = GROWN_HOLES; n < GROWN_HOLES + 180; n++) {
    const one = holeAt(n)
    const { hole } = one
    assert.ok(proved(one), `hole ${n + 1}`)
    assert.ok(one.par >= one.best && one.par <= nudgeAfter(hole), `hole ${n + 1}: par ${one.par}`)
    seen.add(hole.seed)
  }
  for (let d = 0; d < 120; d++) {
    const day = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10)
    const one = holeOf(day)
    const { hole } = one
    assert.ok(proved(one) && proveQuickly(hole), day)
    seen.add(hole.seed)
  }
  assert.equal(seen.size, 300)
  const names = Array.from({ length: 100 }, (_, i) => gardenName(16 + i))
  assert.equal(new Set(names).size, 100)
})

test("the wild gardens and the day's hole seldom need the snail: no more than the gardens do", () => {
  const late = (holes: readonly Played[]) => holes.map(({ hole }) => {
    let n = 0
    for (let k = 0; k < 60; k++) n += Number(!playHole(hole, CHILDREN.middling, k * 7 + 3, { most: nudgeAfter(hole) }).holed)
    return n / 60
  })
  const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const wild = late(Array.from({ length: 90 }, (_, k) => holeAt(GROWN_HOLES + k)))
  const days = late(Array.from({ length: 60 }, (_, d) => holeOf(new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10))))
  for (const list of [wild, days]) {
    assert.ok(mean(list) < 0.05, `${mean(list)}`)
    assert.ok(Math.max(...list) < 0.3, `${Math.max(...list)}`)
  }
})

test("a hole made a little at a time is the very hole that is come to, and no one step of it is long", () => {
  let steps = 0
  const n = GROWN_HOLES + 400
  while (!readyHole(n)) steps += 1
  assert.ok(steps < 120 * 40)
  assert.equal(holeAt(n), holeAt(n))
  // Made in one go, after a hundred others have pushed it out: the same seed.
  const { seed } = holeAt(n).hole
  for (let k = 1; k <= 40; k++) holeAt(k)
  assert.equal(holeAt(n).hole.seed, seed)
  while (!readyDay("2027-05-05")) steps += 1
  assert.ok(proved(holeOf("2027-05-05")))
  assert.equal(readyHole(3), true)
})

const drain = <T>(on: Generator<void, T>): T => {
  for (;;) {
    const next = on.next()
    if (next.done) return next.value
  }
}
const mid = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length

test("par is a careful child's: within reach on every hole, and made more often than not, in every garden and far beyond", () => {
  const share = (n: number, times = 40) => {
    const { hole, par } = holeAt(n)
    // Other tries than the ones par was set from.
    return Array.from({ length: times }, (_, k) => Number(playHole(hole, CHILDREN.careful, k * 41 + 7, { most: 24 }).strokes.length <= par)).reduce((a, b) => a + b, 0) / times
  }
  for (let g = 0; g < GARDENS.length + 12; g++) {
    const made = Array.from({ length: NINE }, (_, i) => share(g * NINE + i))
    for (const [i, m] of made.entries()) assert.ok(m >= 0.25, `hole ${g * NINE + i + 1}: ${m}`)
    // The first garden of all is a gift: par is never under two.
    assert.ok(mid(made) >= 0.5 && mid(made) <= (g === 0 ? 0.97 : 0.85), `${GARDENS[g]?.id ?? g}: ${mid(made)}`)
  }
  assert.equal(parFrom([1, 1, 1, 1]), 2)
  assert.equal(parFrom([3, 3, 4, 4, 4, 6]), 4)
  assert.ok(drain(carefully(holeAt(9).hole, 5)).length === 5)
})

test("the wild grows harder, slowly, and is never easier than the gardens before it", () => {
  const strokes = (from: number) => mid(Array.from({ length: 60 }, (_, k) => mid(Array.from({ length: 12 }, (_, i) => playHole(holeAt(from + k).hole, CHILDREN.careful, i * 17 + 1, { most: 24 }).strokes.length))))
  const [near, on, deep] = [strokes(GROWN_HOLES), strokes(GROWN_HOLES + 130), strokes(GROWN_HOLES + 300)]
  assert.ok(near < on && on < deep, `${near} ${on} ${deep}`)
  assert.ok(near > strokes(0) + 1)
})

test("what a garden is about lies in the way: most who play it meet it, and all on its first hole", () => {
  GARDENS.slice(0, 16).forEach((garden, g) => {
    const met = Array.from({ length: NINE }, (_, i) => i).filter((i) => g > 0 || i >= ROUND).map((i) => metBy(holeAt(g * NINE + i).hole, garden.has, 60))
    assert.ok(met[0] as number >= 0.95, `${garden.id}, its first hole: ${met[0]}`)
    assert.ok(mid(met) >= 0.6, `${garden.id}: ${mid(met)}`)
  })
})

test("nothing is drawn on anything else, in the gardens, the wild and the days; and each new way to play begins with nothing else in it", () => {
  for (let n = 0; n < GROWN_HOLES + 100; n++) assert.equal(crowded(holeAt(n).hole), null, `hole ${n + 1}`)
  GARDENS.forEach((garden, g) => {
    if (!garden.first) return
    const { hole, log } = holeAt(g * NINE)
    assert.equal(hole.posts.length + hole.lilies.length + hole.frogs.length + hole.gates.length + hole.streams.length + hole.sand.length, 0, garden.id)
    // And where there is a log to lay, laying it is worth it.
    if (garden.log) assert.ok(log >= 0, garden.id)
  })
})

test("the day's hole has only what a child has met when Today opens, and is a short one", () => {
  const met = new Set<Thing>(GARDENS.slice(0, Math.floor(TODAY_FROM / NINE) + 1).map((g) => g.has))
  assert.deepEqual([...met], ["stone", "sand", "stream"])
  let sum = 0
  for (let d = 0; d < 120; d++) {
    const { hole, par } = holeOf(new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10))
    assert.equal(hole.stops.length + hole.logs.length + hole.lilies.length + hole.frogs.length + hole.gates.length, 0)
    assert.ok(hole.posts.every((p) => p.kind === "stone"))
    assert.ok(par <= 4)
    sum += mid(Array.from({ length: 10 }, (_, k) => playHole(hole, CHILDREN.careless, k * 13 + 5, { most: 24 }).strokes.length))
  }
  assert.ok(sum / 120 < 3.5, `careless: ${sum / 120}`)
})

test("a round is over in two minutes in every garden, for the careless child too", () => {
  assert.deepEqual([roundOf(0), roundOf(5), roundOf(143), roundOf(144), roundOf(147)], [{ first: 0, holes: 3 }, { first: 3, holes: 3 }, { first: 141, holes: 3 }, { first: 144, holes: 2 }, { first: 146, holes: 2 }])
  for (let g = 0; g < GARDENS.length + 8; g++) {
    const each = mid(Array.from({ length: NINE }, (_, i) => mid(Array.from({ length: 24 }, (_, k) => playHole(holeAt(g * NINE + i).hole, CHILDREN.careless, k * 7 + 3, { nudge: true }).strokes.length))))
    // A stroke rolls for 1.1 s (measured), and five to look and pull (a guess), as in career.test.ts.
    assert.ok(each * roundOf(g * NINE).holes * 6.1 < 120, `${GARDENS[g]?.id ?? g}: ${each} strokes a hole`)
  }
})
