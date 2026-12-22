import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { countAnswers, cluesOf, PAD, prove, runs, solve, UNKNOWN, WATER } from "./logic.ts"
import { facing, filledOf, PICTURES } from "./pictures.ts"
import { CHILDREN, playOut } from "./players.ts"
import { EMPTY, LILY, PEBBLE, pictureFor, proven, Round, STILL } from "./round.ts"
import { wild, WILD_SIZES, wildId } from "./wild.ts"

const round = (id: string) => new Round(pictureFor(id) as NonNullable<ReturnType<typeof pictureFor>>)

test("runs are read, and a line proves what every arrangement agrees on", () => {
  assert.deepEqual(runs([true, true, false, true]), [2, 1])
  assert.deepEqual(runs([false, false]), [])
  assert.deepEqual(prove([3], [0, 0, 0, 0, 0]).known, [UNKNOWN, UNKNOWN, PAD, UNKNOWN, UNKNOWN])
  assert.deepEqual(prove([2], [0, PAD, 0, 0]).known, [UNKNOWN, PAD, UNKNOWN, WATER])
  assert.deepEqual(prove([], [0, 0]).known, [WATER, WATER])
  assert.equal(prove([2], [WATER, PAD, WATER]).ways, 0)
})

test("the counter of answers finds two where there are two", () => {
  assert.equal(countAnswers({ n: 2, rows: [[1], [1]], cols: [[1], [1]] }), 2)
  assert.equal(solve({ n: 2, rows: [[1], [1]], cols: [[1], [1]] }).solved, false)
})

test("every drawn creature: square, one answer by a second count, and logic alone reaches the picture", () => {
  assert.equal(new Set(PICTURES.map((p) => p.id)).size, PICTURES.length)
  assert.equal(new Set(PICTURES.map((p) => p.rows.join())).size, PICTURES.length)
  for (const p of PICTURES) {
    const n = p.rows.length
    assert.ok([3, 5, 8, 10].includes(n) && p.rows.every((r) => r.length === n && /^[.#oe]+$/.test(r)), p.id)
    const filled = filledOf(p.rows)
    const { known, solved } = solve(cluesOf(n, filled))
    assert.ok(solved, `${p.id} needs a guess`)
    assert.deepEqual(known.map((k) => k === PAD), filled, p.id)
    assert.equal(countAnswers(cluesOf(n, filled)), 1, p.id)
    assert.ok(p.rows.join("").includes("e"), `${p.id} has no eye`)
  }
  // Told apart by shape alone, whichever way they face.
  for (const [i, a] of PICTURES.entries())
    for (const b of PICTURES.slice(i + 1)) {
      if (a.rows.length !== b.rows.length || a.rows.length === 3) continue
      const [fa, fb] = [filledOf(a.rows), filledOf(b.rows)]
      const apart = fa.filter((on, k) => on !== fb[k]).length
      assert.ok(apart >= 5, `${a.id} and ${b.id}: ${apart} squares apart`)
    }
})

test("strangers: 200 of each size are held to the same proof, are all different, and are the same again", () => {
  for (const n of WILD_SIZES) {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 200; seed++) {
      const p = wild(seed, n)
      assert.ok(p.rows.length === n && proven(p), p.id)
      if (seed <= 60) assert.equal(countAnswers(cluesOf(n, filledOf(p.rows))), 1, p.id)
      seen.add(p.rows.map((r) => r.replace(/[oe]/g, "#")).join())
    }
    assert.ok(seen.size > (n === 5 ? 150 : 198), `${n}: ${seen.size}`)
  }
  assert.deepEqual(wild(7, 8), wild(7, 8))
  // In children's saves: never to change.
  assert.deepEqual([wild(1, 5), wild(2, 8), wild(3, 10)].map((p) => p.rows.join("/")), PINNED)
})
const PINNED = [".e#e./.###./#####/#ooo#/#.#.#",".e....e./##.##.##/.#.##.#./#.####.#/#.####.#/.#oooo#./..#oo#../..#..#..","..e....e../####..####/.########./##########/###.##.###/#...##...#/.##.##.##./#..#oo#..#/##.####.##/.#......#."]

test("a wrong pad goes under and shows open water; nothing right is ever undone", () => {
  const r = round("minnow")
  assert.equal(r.plant(0).kind, "slip")
  assert.equal(r.cells[0], STILL)
  assert.equal(r.plant(0).kind, "none", "the same mistake is not counted twice")
  assert.equal(r.slips, 1)
  assert.equal(r.plant(2).kind, "pad")
  assert.equal(r.pebble(2).kind, "none", "a pebble does not land on a pad")
  assert.equal(r.cells[2], LILY)
})

test("a hint is about the board as it is: done by hand, asking again does nothing to it and costs nothing", () => {
  // A pebble that lies wrong is lifted by hand.
  const a = round("minnow")
  a.pebble(2)
  const lift = a.hint()
  assert.ok(lift?.kind === "lift")
  a.pebble(2)
  assert.equal(a.still(lift), null)
  assert.equal(a.take(lift).kind, "none")
  assert.equal(a.cells[2], EMPTY)
  // A square that was shown is planted by hand: what is left of the line is still a hint.
  const pad = a.hint()
  assert.ok(pad?.kind === "pad" && pad.found.length > 1)
  a.plant(pad.cell)
  const before = a.cells.join("")
  assert.equal(a.take(pad).kind, "none")
  assert.equal(a.cells.join(""), before)
  assert.deepEqual(a.still(pad)?.found, pad.found.slice(1))
  // Water that was shown gets a pebble.
  const b = round("dragonfly")
  for (let h = b.hint(); h && h.kind !== "still"; h = b.hint()) b.take(h)
  const h = b.hint()
  if (h) {
    b.pebble(h.cell)
    assert.equal(b.take(h).kind, "none")
    assert.equal(b.cells[h.cell], PEBBLE)
  }
  assert.deepEqual([a.leans, b.leans], [0, 0])
})

test("a lucky pebble is not built on", () => {
  const r = round("shrimp")
  const without = r.hint()
  r.answer.forEach((on, i) => {
    if (!on) r.pebble(i)
  })
  const h = r.hint()
  assert.deepEqual([h?.kind, h?.line], ["pad", without?.line])
})

test("slips close on one another cost more; after three good strokes the next is a first one again", () => {
  const r = round("grebe")
  const water = r.answer.flatMap((on, i) => (on ? [] : [i]))
  r.plant(water[0] as number)
  assert.equal(r.cost, 1)
  r.plant(water[1] as number)
  assert.equal(r.cost, 3)
  for (let k = 0; k < 3; k++) {
    r.plant(r.answer.findIndex((on, i) => on && r.cells[i] !== LILY))
    r.strokeWell()
  }
  const next = water.find((i) => r.cells[i] === EMPTY) as number
  r.plant(next)
  assert.equal(r.cost, 4)
})

test("the last pad of a line stills what is left of it", () => {
  const r = round("minnow")
  r.plant(2)
  const out = r.plant(3)
  assert.ok(out.kind === "pad" && out.lines.length === 1)
  assert.deepEqual(r.cells.slice(0, 5), [STILL, STILL, LILY, LILY, STILL])
})

test("a pebble is the child's own note: a wrong one is said only by the hint, which lifts it first", () => {
  const r = round("minnow")
  assert.equal(r.pebble(2).kind, "pebble")
  assert.equal(r.slips, 0)
  const h = r.hint()
  assert.ok(h?.kind === "lift" && h.cell === 2)
  r.take(h)
  assert.equal(r.cells[2], EMPTY)
})

test("the hint is always there, always right and always enough, from any muddle a child can make", () => {
  const rng = new Rng(4)
  for (const id of [...PICTURES.map((p) => p.id), wildId(3, 8), wildId(9, 10), wildId(12, 5)]) {
    const r = round(id)
    for (let k = 0; k < r.n * 2; k++) {
      const i = rng.int(r.cells.length)
      if (rng.chance(0.4)) r.plant(i)
      else r.pebble(i)
    }
    for (let k = 0; !r.done; k++) {
      const h = r.hint()
      assert.ok(h && k < 400, `${id}: no hint`)
      if (h.kind === "pad") assert.ok(h.found.every((i) => r.answer[i]))
      if (h.kind === "still") assert.ok(h.found.every((i) => !r.answer[i]))
      assert.notEqual(r.take(h).kind, "slip")
    }
    assert.equal(r.cells.includes(PEBBLE) && r.cells.some((c, i) => c === PEBBLE && r.answer[i]), false)
  }
})

const NEW = { slips: 0, guessed: 0, strokes: 0, looks: 0, leans: 0, given: 0, aside: 0 }
test("put down and picked up it is the same pond; a damaged one is mended or refused", () => {
  const r = round("koi")
  r.looked()
  r.shown()
  const h = r.hint()
  if (h) r.take(h)
  r.plant(0)
  r.pebble(1)
  const back = Round.from(r.data())
  assert.deepEqual(back?.cells, r.cells)
  assert.deepEqual([back?.slips, back?.leans, back?.looks, back?.strokes], [1, 1, 1, 1])
  assert.equal(Round.from({ ...r.data(), id: "nobody" }), null)
  assert.equal(Round.from({ ...r.data(), cells: "111" }), null)
  // Pads where none grow, still water where one does: neither is believed.
  const muddled = Round.from({ id: "koi", cells: "3".repeat(32) + "1".repeat(32), ...NEW })
  assert.ok(muddled?.cells.every((c, i) => (muddled.answer[i] ? c !== STILL : c !== LILY)))
})

test("a gentle start plants only what logic proves, costs nothing and leaves most of it", () => {
  for (const id of ["shrimp", "grebe", "mandarin"]) {
    const r = round(id)
    r.start(0.52)
    assert.ok(r.share > 0.3 && r.share < 0.75, `${id}: ${r.share}`)
    assert.deepEqual([r.slips, r.leans, r.glow], [0, 0, 3])
    assert.equal(r.begun, false, "looked at, and not begun")
    assert.equal(r.alone, false, "some of it was there already")
  }
})

test("a thumb on the glass keeps fewer fireflies than a child who looks, at every size", () => {
  const rng = new Rng(11)
  const mean = (n: number, child: (typeof CHILDREN)[keyof typeof CHILDREN]) => {
    const ids = PICTURES.filter((p) => p.rows.length === n).map((p) => p.id)
    let sum = 0
    for (let k = 0; k < 60; k++) {
      const r = round(ids[k % ids.length] as string)
      playOut(r, child, rng)
      sum += r.glow
    }
    return sum / 60
  }
  for (const n of [5, 8, 10]) {
    // Swiping every row with no look at a number is the best a thumb can do.
    const swiper = mean(n, CHILDREN.swiper)
    assert.ok(swiper + 0.45 < mean(n, CHILDREN.careless), `${n}: swiped ${swiper.toFixed(2)}`)
    const [mindless, careless, middling, careful] = [mean(n, CHILDREN.mindless), mean(n, CHILDREN.careless), mean(n, CHILDREN.middling), mean(n, CHILDREN.careful)]
    assert.ok(mindless + 0.5 < careless && careless < middling && middling <= careful, `${n}: ${[mindless, careless, middling, careful].map((x) => x.toFixed(2))}`)
  }
})

test("a creature goes the way it looks", () => {
  const way = (id: string) => facing(pictureFor(id) as NonNullable<ReturnType<typeof pictureFor>>)
  assert.deepEqual(["minnow", "koi", "frog", "duckling", "heron"].map(way), [1, 1, 1, -1, -1])
})
