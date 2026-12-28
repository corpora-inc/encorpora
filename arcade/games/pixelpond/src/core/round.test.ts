import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { arrangements, countAnswers, cluesOf, type Kind, PAD, prove, runs, SECOND, solve, UNKNOWN, WATER } from "./logic.ts"
import { facing, kindsOf, PICTURES } from "./pictures.ts"
import { grow, PLANS, planOf, together } from "./grow.ts"
import { CHILDREN, playOut } from "./players.ts"
import { CARE, EMPTY, isPad, LILY, OTHER, PEBBLE, pictureFor, proven, Round, STILL } from "./round.ts"
import { readWild, wild, WILD_SIZES, type WildKind, wildId, wildTwo } from "./wild.ts"

const round = (id: string) => new Round(pictureFor(id) as NonNullable<ReturnType<typeof pictureFor>>)

test("runs are read, and a line proves what every arrangement agrees on", () => {
  assert.deepEqual(runs([1, 1, 0, 1]), [2, 1])
  assert.deepEqual(runs([0, 0]), [])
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
    const kinds = kindsOf(p)
    const { known, solved } = solve(cluesOf(n, kinds))
    assert.ok(solved, `${p.id} needs a guess`)
    assert.deepEqual(known.map((k) => (k === PAD ? 1 : k === SECOND ? 2 : 0)), kinds, p.id)
    assert.equal(countAnswers(cluesOf(n, kinds)), 1, p.id)
    assert.ok(p.rows.join("").includes("e"), `${p.id} has no eye`)
  }
  // Told apart by shape alone, whichever way they face.
  for (const [i, a] of PICTURES.entries())
    for (const b of PICTURES.slice(i + 1)) {
      if (a.rows.length !== b.rows.length || a.rows.length === 3) continue
      // One planted in two kinds is told from its plain cousin by its marks as well.
      const [fa, fb] = a.two || b.two ? [kindsOf(a), kindsOf(b)] : [kindsOf(a).map(Boolean), kindsOf(b).map(Boolean)]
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
      if (seed <= 60) assert.equal(countAnswers(cluesOf(n, kindsOf(p))), 1, p.id)
      seen.add(p.rows.map((r) => r.replace(/[oe]/g, "#")).join())
    }
    assert.ok(seen.size > (n === 5 ? 150 : 198), `${n}: ${seen.size}`)
  }
  assert.deepEqual(wild(7, 8), wild(7, 8))
  // In children's saves: never to change.
  assert.deepEqual([wild(1, 5), wild(2, 8), wild(3, 10)].map((p) => p.rows.join("/")), PINNED)
})
test("two colors: runs that touch, a line proved, and two answers found where there are two", () => {
  assert.deepEqual(runs([1, 1, 2, 0, 2, 2]), [2, -1, -2])
  // Of different colors they may touch; of one color they may not.
  assert.equal(arrangements([2, -2], 4).length, 1)
  assert.equal(arrangements([2, 1], 4).length, 1)
  assert.deepEqual(prove([2, -2], [0, 0, 0, 0]).known, [PAD, PAD, SECOND, SECOND])
  assert.deepEqual(prove([1, -1], [0, SECOND, 0]).known, [PAD, SECOND, WATER])
  assert.equal(prove([1], [SECOND]).ways, 0)
  const swap = { n: 2, rows: [[1, -1], [-1, 1]], cols: [[1, -1], [-1, 1]] }
  assert.equal(countAnswers(swap), 1)
  assert.equal(countAnswers({ n: 2, rows: [[1], [-1]], cols: [[1, -1], []] }), 1)
  assert.equal(countAnswers({ n: 3, rows: [[-1], [1], [-1]], cols: [[-1], [1], [-1]] }), 2)
})

test("the prover and the counter agree on 600 small boards of either sort: what is solved has one answer, and every line proved is so", () => {
  const rng = new Rng(77)
  let [solvedOnes, others] = [0, 0]
  for (let k = 0; k < 600; k++) {
    const two = k % 2 === 1
    const kinds = Array.from({ length: 16 }, (): Kind => (rng.chance(0.45) ? 0 : two && rng.chance(0.5) ? 2 : 1))
    const clues = cluesOf(4, kinds)
    const { known, solved } = solve(clues)
    const answers = countAnswers(clues)
    assert.ok(answers >= 1)
    if (solved) assert.equal(answers, 1)
    if (answers === 2) assert.equal(solved, false)
    known.forEach((x, i) => {
      if (x !== UNKNOWN) assert.equal(x, [WATER, PAD, SECOND][kinds[i] as Kind])
    })
    if (solved) solvedOnes += 1
    else others += 1
  }
  assert.ok(solvedOnes > 100 && others > 50, `${solvedOnes}, ${others}`)
})

test("strangers of two colors: 120 of each size proved, both colors in every one, all different, the same again", () => {
  for (const n of WILD_SIZES) {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 120; seed++) {
      const p = wildTwo(seed, n)
      const kinds = kindsOf(p)
      assert.ok(proven(p) && kinds.includes(1) && kinds.includes(2), p.id)
      if (seed <= 40) assert.equal(countAnswers(cluesOf(n, kinds)), 1, p.id)
      seen.add(p.rows.join())
    }
    assert.ok(seen.size > 114, `${n}: ${seen.size}`)
  }
  assert.deepEqual([wildTwo(1, 8), wildTwo(2, 10)].map((p) => p.rows.join("/")), PINNED_TWO)
})
const PINNED_TWO = [".oeooeo./..#..#../########/########/oooooooo/########/.##..##./.#....#.","..#e..e#../##########/oooooooooo/##########/#..#..#..#/oo.oooo.oo/#.######.#/..######../..oooooo../....##...."]

test("the wrong kind of pad: it goes under, and the kind that grows there comes up", () => {
  const r = round("ladybird")
  assert.equal(r.two, true)
  // Its first row is an eye, water, a spot, water, an eye.
  assert.equal(r.plant(0, 2).kind, "slip")
  assert.equal(r.cells[0], LILY)
  assert.equal(r.slips, 1)
  const other = r.answer.indexOf(2)
  assert.equal(r.plant(other, 2).kind, "pad")
  assert.equal(r.cells[other], OTHER)
  assert.deepEqual(Round.from(r.data())?.cells, r.cells)
})

const GROWN = [".#e#./..#../#.#.#/oo#oo/.###.","....oo../...####./...oooo./o.######/e#oooooo/########/..##...#/..##...#","#o..##..o#/.#.e##e.#./.########./#.o#oo#o.#/##########/.#o#oo#o#./...o##o.../.########./.#......#./..........",".e##e.../..oo..../..###.../.#####../##oo##../#.###.../...###../....####","...#oo#.../..o#oo#o../..o#oo#o../.#o#oo#o#./.#oeooeo#./..o#oo#o../.##.##.##./##..##..##/....##..../...####..."]
const GROWN_VEILS = [["col1","ring"],["row5","asleep"],["col4","ring"],["row6","asleep"]]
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
  // Each of these is a guess as well: the numbers say nothing of it yet.
  r.plant(water[0] as number)
  assert.equal(r.cost, 2)
  r.plant(water[1] as number)
  assert.equal(r.cost, 5)
  for (let k = 0; k < 3; k++) {
    r.plant(r.answer.findIndex((on, i) => on && r.cells[i] !== LILY))
    r.strokeWell()
  }
  const next = water.find((i) => r.cells[i] === EMPTY) as number
  r.plant(next)
  assert.ok(r.cost === 6 || r.cost === 7, `${r.cost}`)
})

test("one slip puts one firefly to sleep at the most, whatever it costs, and a square the numbers speak of costs less than a guess", () => {
  for (const p of [...PICTURES, ...[1, 2, 3].map((n) => pictureFor(wildId(n, 10, "both")) as (typeof PICTURES)[number])]) {
    const r = new Round(p)
    let before = r.glow
    r.answer.forEach((on, i) => {
      if (on) return
      r.plant(i)
      assert.ok(before - r.glow <= 1, p.id)
      before = r.glow
    })
  }
  // Minnow's second row is one, water, three: planted, its water is known.
  const r = round("minnow")
  for (const i of [5, 7, 8]) r.plant(i)
  assert.equal(r.plant(6).kind, "slip")
  assert.equal(r.cost, 1)
})

test("a new child's two slips in the first real pond put nobody to sleep, and a third and a fourth only one", () => {
  const r = round("minnow")
  r.early = 1
  r.plant(0)
  assert.equal(r.glow, 3)
  r.plant(1)
  assert.equal(r.glow, 3)
  r.plant(4)
  assert.equal(r.glow, 2)
  r.plant(6)
  assert.equal(r.glow, 2)
  assert.equal(Round.from(r.data())?.glow, 2)
})

test("a sleeping firefly stirs with every proof a child finishes, and then wakes; what was shown or lucky does not stir it", () => {
  const water = (r: Round) => r.answer.flatMap((on, i) => (on ? [] : [i]))
  /** Guesses until one sleeps, and then every pad the numbers prove. */
  const asleep = (id: string) => {
    const r = round(id)
    for (const i of water(r)) if (r.glow === 3) r.plant(i)
    assert.deepEqual([r.glow, r.stirs], [2, 0], id)
    return r
  }
  const read = (r: Round, shown: boolean) => {
    const stirs: number[] = []
    for (let h = r.hint(); h && r.asleep > 0; h = r.hint()) {
      if (h.kind === "still") {
        r.take(h)
        continue
      }
      if (shown) r.shown(h)
      r.plant(h.cell)
      if (r.stirs !== stirs.at(-1)) stirs.push(r.stirs)
    }
    return stirs
  }
  for (const id of ["frog", "grebe", "otter", "kingfisher"]) {
    const reader = asleep(id)
    const stirs = read(reader, false)
    assert.deepEqual([reader.glow, reader.woken, reader.alone], [3, 1, false], id)
    assert.ok(stirs.some((x) => x > 0 && x < 1), `${id}: nothing was seen before it woke`)
    const asker = asleep(id)
    assert.ok(read(asker, true).every((x) => x === 0), id)
    assert.ok(asker.glow <= 2, id)
  }
  // Kept with the sleeper stirring, it is still stirring.
  const half = asleep("grebe")
  for (let k = 0; k < 40 && half.stirs === 0; k++) half.plant(half.hint()?.cell as number)
  assert.ok(half.stirs > 0)
  assert.deepEqual(Round.from(half.data())?.data(), half.data())
})

test("the first blind slip is free in ponds of every size and way", () => {
  for (const id of [...PICTURES.map((p) => p.id), ...[3, 4, 5].flatMap((n) => WILD_SIZES.flatMap((size) => (["plain", "two", "asleep", "ring", "both"] as const).map((kind) => wildId(n, size, kind))))]) {
    const r = round(id)
    const open = r.answer.flatMap((on, i) => (on || r.cells[i] !== EMPTY ? [] : [i]))
    for (const i of open) {
      const fresh = round(id)
      fresh.plant(i)
      assert.equal(fresh.glow, 3, `${id}, square ${i}`)
    }
  }
  for (const n of [5, 8, 10]) assert.ok((CARE[n]?.[0] ?? 0) >= 2)
})

test("to ask is not to slip: every square asked for leaves two fireflies, at every size", () => {
  for (const id of ["frog", "grebe", "otter", "ladybird", "kingfisher", "mantis"]) {
    const r = round(id)
    for (let h = r.hint(); h; h = r.hint()) {
      r.shown(h)
      r.take(h)
    }
    assert.deepEqual([r.done, r.glow], [true, 2], id)
  }
})

test("a number asleep says nothing, and one in a ring says how many and not how they lie", () => {
  assert.deepEqual(prove([3], [0, 0, 0], "asleep").known, [0, 0, 0])
  assert.deepEqual(prove([2, 1], [0, 0, 0, 0]).known, [PAD, PAD, WATER, PAD])
  assert.deepEqual(prove([2, 1], [0, 0, 0, 0], "ring").known, [0, 0, 0, 0])
  assert.deepEqual(prove([2, 1], [WATER, 0, 0, 0], "ring").known, [WATER, PAD, PAD, PAD])
  assert.deepEqual(prove([1, 1], [PAD, 0, 0, PAD], "ring").known, [PAD, WATER, WATER, PAD])
  // Counted the second way: two rows that say only "one each" leave two answers.
  const clues = { n: 2, rows: [[1], [1]], cols: [[1], [1]], veils: new Map([["col0", "asleep"], ["col1", "asleep"]] as const) }
  assert.equal(countAnswers(clues, 9), 4)
})

test("grown strangers: 60 of each size and way are proved, counted once a second way, hang together, are all different, and are the same again", () => {
  const drawnKinds = new Set<string>()
  for (const kind of ["plain", "two", "asleep", "ring", "both"] as const satisfies readonly WildKind[])
    for (const n of WILD_SIZES) {
      const seen = new Set<string>()
      for (let seed = 1; seed <= 60; seed++) {
        const id = wildId(seed, n, kind)
        const p = pictureFor(id) as (typeof PICTURES)[number]
        const r = new Round(p)
        assert.equal(p.id, id)
        assert.ok(solve(r.clues).solved, `${id} needs a guess`)
        if (seed <= (n === 10 ? 8 : 25)) assert.equal(countAnswers(r.clues), 1, id)
        assert.ok(together(n, r.answer.map(Boolean)), `${id} comes apart`)
        assert.ok(p.rows.join("").includes("e"), `${id} has no eye`)
        const veils = [...(p.veils?.values() ?? [])]
        assert.equal(veils.includes("asleep"), kind === "asleep" || kind === "both", id)
        assert.equal(veils.includes("ring"), kind === "ring" || kind === "both", id)
        seen.add(p.rows.join())
      }
      assert.ok(seen.size >= 55, `${kind} ${n}: ${seen.size}`)
      drawnKinds.add(kind)
    }
  assert.deepEqual(pictureFor("v7x8")?.rows, grow("again", 7, 8).rows)
  // In children's saves: never to change.
  assert.deepEqual(["v1x5", "v2x8", "u3x10", "q4x8", "v5x10d2"].map((id) => pictureFor(id)?.rows.join("/")), GROWN)
  assert.deepEqual([...(pictureFor("q4x8")?.veils ?? [])], GROWN_VEILS)
})

test("one stranger after another: another kind, another color, and no name again for a hundred and sixty", () => {
  const all = Array.from({ length: 160 }, (_, i) => pictureFor(wildId(i + 1, 5)) as (typeof PICTURES)[number])
  assert.equal(new Set(all.map((p) => p.name)).size, 160)
  assert.equal(new Set(PLANS).size, 8)
  for (const [i, p] of all.entries()) {
    const next = all[i + 1]
    if (!next) break
    assert.notEqual(planOf(i + 1), planOf(i + 2))
    assert.notEqual(p.colors[0], next.colors[0])
  }
})

test("a deeper pond takes more looks over the board", () => {
  const mean = (deep: number) => {
    let sum = 0
    for (let seed = 1; seed <= 24; seed++) sum += solve(new Round(pictureFor(wildId(seed, 10, "plain", deep)) as (typeof PICTURES)[number]).clues).rounds
    return sum / 24
  }
  const [shallow, deepest] = [mean(0), mean(3)]
  assert.ok(deepest > shallow + 1, `${shallow.toFixed(1)} and ${deepest.toFixed(1)}`)
  assert.equal(readWild("v5x10d2")?.deep, 2)
  assert.equal(readWild("w5x10")?.grown, false)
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
  for (const id of [...PICTURES.map((p) => p.id), "t3x8", "t4x10", "w3x8", "w9x10", "w12x5", wildId(3, 8, "two"), wildId(9, 10, "asleep", 2), wildId(5, 5, "ring"), wildId(8, 8, "both"), wildId(12, 10, "both", 1)]) {
    const r = round(id)
    for (let k = 0; k < r.n * 2; k++) {
      const i = rng.int(r.cells.length)
      if (rng.chance(0.4)) r.plant(i, rng.chance(0.5) ? 2 : 1)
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

const NEW = { slips: 0, guessed: 0, strokes: 0, looks: 0, leans: 0, asleep: 0, woken: 0, forgiven: 0, good: 0, cold: 0, tipped: 0, early: 0, given: 0, aside: 0 }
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
  assert.ok(muddled?.cells.every((c, i) => (muddled.answer[i] ? c !== STILL : !isPad(c))))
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

test("no drawing and no seed may change once children have them: a pond half done would lose pads, and a friend its face", () => {
  // If this fails, put the drawing back, or give the new one a new id. README, "What may never change".
  const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 12)
  const face = (id: string) => {
    const p = pictureFor(id) as (typeof PICTURES)[number]
    return `${id} ${p.name} ${p.colors.join()} ${p.two ? 2 : 1} ${p.rows.join("/")} ${[...(p.veils ?? [])].flat().join()}`
  }
  assert.deepEqual(Object.fromEntries(PICTURES.map((p) => [p.id, hash(face(p.id))])), DRAWN)
  const strangers = Object.fromEntries((["plain", "two", "asleep", "ring", "both"] as const).flatMap((kind) => WILD_SIZES.map((n) => [`${kind} ${n}`, hash(Array.from({ length: 40 }, (_, i) => face(wildId(i + 1, n, kind, n > 5 ? i % 4 : 0))).join("|"))])))
  assert.deepEqual(strangers, STRANGERS)
  const first = Object.fromEntries((["w", "t"] as const).flatMap((letter) => WILD_SIZES.map((n) => [`${letter} ${n}`, hash(Array.from({ length: 40 }, (_, i) => face(`${letter}${i + 1}x${n}`)).join("|"))])))
  assert.deepEqual(first, FIRST_SORT)
})
const DRAWN = {"spark":"8aae59466474","shell":"907ae4444fac","minnow":"5ebbacc44ee3","frog":"32466fcc0ef5","dragonfly":"0f278a7d8a94","snail":"8808494e2b15","crab":"4b5335d963c0","moth":"478c22122255","beetle":"7cd52cd63b7e","turtle":"07c9a2f233f1","tadpole":"2e6b1430868b","jelly":"b494c542466f","swan":"80280ec098de","clam":"6f05dd407613","duckling":"c84c41461174","shrimp":"94942ae2a07a","treefrog":"e0a5336727fd","koi":"03c3aaaefbb9","darter":"6ba73f0fde4a","crayfish":"bf2dda03a472","pondturtle":"3f88ba8f7f11","ramshorn":"236ef5608230","luna":"ef983ba5824d","stickle":"aa0698708cca","toad":"83442c12e15c","vole":"3575560e53d1","catfish":"29ed1ba803c4","newt":"6fa25d8600d3","duck":"cb18d4007784","grebe":"731fd57f269a","otter":"2d8d1ec949c0","axolotl":"9e0903ef9ba7","emperor":"8b45824a1767","beaver":"76cebb60c738","oldturtle":"ddd0c930d102","carp":"8a43c60a153e","pike":"8d1d74970cff","heron":"7ff5f0de1994","kingcrab":"a7e44fc8646e","mandarin":"819e6b14a026","ladybird":"d487f6305ec8","firefly":"2c959e4a0a53","bee":"c1f48ee22919","kingfisher":"9bf676b0c546","tigerkoi":"8b86ba807497","paintedfrog":"82dbb66eb78c","salamander":"2ed9fa53291c","terrapin":"f06534aae1b1","crested":"8f1c40ce406d","harlequin":"5dfb715def20","mantis":"fec12643e644","dragonkoi":"1d6856fa71f3"}
const STRANGERS = {"plain 5":"806acf738d90","plain 8":"6445e3ee1596","plain 10":"e233e54732cf","two 5":"b6aa65167a85","two 8":"7df95effd1c5","two 10":"c7b94b2f80ef","asleep 5":"51fd7f69840e","asleep 8":"9e25d6ae2ed8","asleep 10":"a0dafbe93f59","ring 5":"ed593ccda12b","ring 8":"f814854bfa9f","ring 10":"135041594d40","both 5":"5218059ea899","both 8":"85022dace077","both 10":"2728fef5da37"}
const FIRST_SORT = {"w 5":"c3fb27ce0f62","w 8":"6a8f678bf983","w 10":"62a7c394bb11","t 5":"8b1613c133f0","t 8":"4cbf6f48655f","t 10":"d2ab0ce5c1b0"}
