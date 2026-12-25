// The rules with no sound and no screen: a stroke, a rake, the winds, the dances, what comes up.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ALL } from "../../../../parts/music/scores/beatbloom.ts"
import { BACK, BEDS, bringBack, COLS, DRUMS, flowers, newPot, pack, put, rake, ROWS, Stroke, type Tune, unpack } from "./bed.ts"
import { type Dance, DANCES, danceOf, dancesFor, dancesIn, example, ownOf, wishOf } from "./dance.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { CENTS, chordsOf, madeOf, sweet } from "./harmony.ts"
import { hatAt, hatsFor } from "./hats.ts"
import { dreamedMoth, type Moth, mothAt, mothsHere, mothTune } from "./moths.ts"
import { AT, keyOf, nearness, nextOf, ORDER, shed, things, upTo } from "./grow.ts"
import { gust, WINDS, windOf } from "./winds.ts"

const TUNE: Tune = [1, 0, 4, 2, 0, 16, 0, 8]
const text = (list: readonly { readonly at: number; readonly row: number }[]) => list.map((p) => `${p.at}:${p.row}`).join(" ")

test("a bed is as long as its score's round, with its beats where the score has them", () => {
  assert.equal(ALL.length, BEDS.length)
  for (const [i, bed] of BEDS.entries()) {
    const { groups, steps } = (ALL[i] as (typeof ALL)[number]).meter
    assert.equal(bed.cols, steps, bed.id)
    assert.deepEqual(bed.beats, groups.map((_, k) => groups.slice(0, k).reduce((a, n) => a + n, 0)), bed.id)
    assert.ok(bed.cols <= COLS)
  }
})

test("a finger held or dragged back plants a square once; from a flower it plants on, and pulls nothing", () => {
  const tune = [...newPot(1).tune]
  put(tune, 2, 1, true)
  const run = (...cols: number[]) => {
    const s = new Stroke()
    const planted = cols.filter((col) => s.at(tune, "tune", col, 1) && put(tune, col, 1, true))
    return { planted, pulled: s.lift(), again: s.lift() }
  }
  assert.deepEqual(run(0, 0, 0, 0, 1, 2, 1, 0).planted, [0, 1])
  assert.deepEqual(run(2, 3, 4, 3, 2), { planted: [3, 4], pulled: null, again: null }, "carried on from its last flower")
  assert.deepEqual(run(0, 1, 2, 3).pulled, null, "along four flowers")
  assert.equal(flowers(tune, COLS), 5)
  assert.deepEqual(run(2, 2, 2), { planted: [], pulled: { kind: "tune", col: 2, row: 1 }, again: null }, "a tap on one")
  assert.deepEqual(run(7), { planted: [7], pulled: null, again: null }, "what a tap has just planted, its lift does not pull")
})

test("one tap of the rake clears any bed, and the way back goes through the last few rakings and round", () => {
  const pot = newPot(1)
  for (let i = 0; i < BACK; i++) {
    pot.tune = [1, 2, 4, 8, 16, 1 << i, 1 + i, 0]
    assert.deepEqual(rake(pot), { did: true, left: null })
    assert.equal(flowers(pot.tune, COLS), 0)
  }
  const looked = Array.from({ length: BACK + 1 }, () => {
    bringBack(pot)
    return pot.tune[6]
  })
  assert.deepEqual(looked, [4, 3, 2, 1, 4], "the last made first, and round")
  assert.equal(rake(newPot(2)).did, false)
  assert.equal(bringBack(newPot(2)).did, false)
})

test("a fifth tune is made, the way back tapped once to look, and then the rake: it is the oldest that leaves, and the newest is there", () => {
  const pot = newPot(1)
  const tune = (n: number) => [1 << (n % 5), 2, 4, 8, 16, 1 << ((n + 1) % 5), 1 << ((n + 2) % 5), 1 + n]
  const text = (n: number) => pack({ tune: tune(n), drums: [0, 0, 0, 0, 0, 0, 0, 0] })
  for (let n = 0; n < 4; n++) {
    pot.tune = tune(n)
    rake(pot)
  }
  pot.tune = tune(4)
  const looked = bringBack(pot)
  const raked = rake(pot)
  assert.deepEqual([looked.left, raked.left], [text(0), null])
  assert.deepEqual(pot.raked, [4, 3, 2, 1].map(text))
})

test("every way through the rake and the way back: nothing made is lost untold, and what leaves is always the oldest", () => {
  // All orders of making, raking and looking back, nine deep.
  const OPS = ["make", "rake", "back"] as const
  for (let path = 0; path < 3 ** 9; path++) {
    const pot = newPot(1)
    /** By when it was last put there by the hand, the oldest first. */
    let there: string[] = []
    let made = 0
    let p = path
    for (let k = 0; k < 9; k++, p = Math.floor(p / 3)) {
      const op = OPS[p % 3]
      if (op === "make") {
        made++
        // Over whatever stands there: that was the hand's own doing, if it was never raked.
        there = there.filter((t) => pot.raked.includes(t))
        pot.tune = [1, 2, 4, 8, 1 + (made % 31), 1 + (made >> 5), 0, 0]
        there.push(pack(pot))
      } else {
        const { left } = op === "rake" ? rake(pot) : bringBack(pot)
        if (left) {
          assert.equal(left, there[0], `path ${path}`)
          there.shift()
        }
      }
      const kept = new Set([...pot.raked, pack(pot)])
      for (const t of there) assert.ok(kept.has(t), `path ${path}, step ${k}: a tune is gone, and nobody was told`)
      assert.deepEqual(pot.raked, [...there].reverse().filter((t) => pot.raked.includes(t)), "in the order of making")
    }
  }
})

test("the rows of each bed are where its score has them, and each has chords of its own that ring", () => {
  for (const [i, bed] of BEDS.entries()) {
    const { cents } = (ALL[i] as (typeof ALL)[number]).scale
    for (const [row, at] of CENTS[bed.id].entries()) {
      const step = bed.steps[row] as number
      assert.ok(Math.abs((cents[step % cents.length] as number) + Math.floor(step / cents.length) * 1200 - at) < 1, `${bed.id}, row ${row}`)
    }
    assert.ok(chordsOf(i).length >= 4 && chordsOf(i).length <= 11, bed.id)
    assert.ok(sweet(i, 0, bed.id === "lanterns" ? 2 : 3), "a fifth rings everywhere")
  }
  assert.equal(sweet(0, 1, 4), false, "14 to 9 does not")
})

test("what is made: tunes children know, chords with rests, one note in a rhythm, and the beat of every band; and what is strewn is none of them", () => {
  const none = [0, 0, 0, 0, 0, 0, 0, 0]
  /** Rows by column: -1 a rest, a list a chord. */
  const of = (...rows: (number | number[])[]) => rows.map((x) => (Array.isArray(x) ? x.reduce((bits, r) => bits | (1 << r), 0) : x < 0 ? 0 : 1 << x))
  for (const [name, tune] of Object.entries({
    "a climb and a fall, with an end": of(0, 0, 3, 3, 4, 4, 3, -1),
    "steps down and home": of(2, 1, 0, 1, 2, 2, 2, -1),
    "three down, and again": of(2, 1, 0, -1, 2, 1, 0, -1),
    "one note in a rhythm": of(2, -1, 2, 2, -1, 2, -1, 2),
    "two bells by turns": of(3, -1, 1, -1, 3, -1, 1, -1),
    "chord, rest, chord, rest": of([0, 3], -1, [1, 3], -1, [0, 2], -1, [0, 3], -1),
    "a tune with rests that ends on a chord": of(0, -1, 2, -1, 3, -1, 2, [0, 3]),
    "twos with ones between": of([0, 2], 1, [1, 3], 0, [0, 3], 2, -1, -1),
    "any two together, side by side": of([0, 1], [1, 2], [1, 4], [0, 1], [1, 2], -1, -1, -1),
  })) assert.equal(madeOf(tune, none, 0).tune, true, name)
  for (const [bed, { name, cols, beats }] of BEDS.entries()) assert.equal(madeOf(none.map((_, c) => (c < cols && beats.includes(c) ? 9 : 0)), none, bed).tune, true, `chords on the beats of ${name}`)
  for (const [name, tune] of Object.entries({
    "everything at once": of([0, 1, 2, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4], -1, -1, -1, -1),
    "twos strewn about": of([0, 1], -1, -1, [1, 4], [0, 2], -1, [1, 2], -1),
    "a hand drawn along a row": of(0, 0, 0, 0, 0, 0, 0, 0),
    "and along the next": of([0, 1], [0, 1], [0, 1], [0, 1], 0, 0, 0, 0),
  })) assert.equal(madeOf(tune, none, 0).tune, false, name)
  for (const [name, drums, beat] of [
    ["said twice", [1, 4, 2, 4, 1, 4, 2, 4], "said twice"],
    ["the beat of every band", [5, 4, 6, 4, 5, 4, 6, 4], "said twice"],
    ["gourd and pod on the beats", [5, 0, 5, 0, 5, 0, 5, 0], "said twice"],
    ["gourd on the beats, pod on every column but one", [5, 4, 5, 4, 5, 4, 5, 0], "gourd and pod"],
    ["by turns", [1, 0, 2, 0, 1, 0, 2, 0], "gourd and mushroom"],
    ["several at once, anywhere", [1, 3, 2, 0, 5, 2, 0, 0], null],
    ["one drum alone", [1, 1, 1, 1, 0, 0, 0, 0], null],
  ] as const) assert.equal(madeOf(none, drums, 0).beat, beat, name)
  assert.equal(madeOf(of([0, 1], -1, [1, 4], -1, -1, [0, 2], -1, -1), [1, 0, 2, 0, 1, 0, 2, 0], 0).beat, null, "a groove under strewn flowers is not heard")
})

test("hats: none like another for years, each dancer's its own", () => {
  const all = Array.from({ length: 280 }, (_, n) => hatAt(n))
  assert.equal(new Set(all.map(({ n: _n, ...look }) => JSON.stringify(look))).size, 280)
  for (const bed of BEDS.keys()) assert.deepEqual(hatsFor(bed, 5000).map((n) => n % BEDS.length), hatsFor(bed, 5000).map(() => bed))
})

test("a moth that is dreamed of stays the same, whoever comes meanwhile", () => {
  for (let grown = 0; grown < 3000; grown += 50) assert.ok(!mothsHere(grown, 4, grown % 7).includes(dreamedMoth(4)))
  const here = mothsHere(900, 5, 3)
  assert.equal(new Set(here).size, here.length)
})

test("what is packed small comes out as it was", () => {
  const rng = stream(1, "pack")
  for (let i = 0; i < 200; i++) {
    const pot = { tune: Array.from({ length: COLS }, () => rng.int(32)), drums: Array.from({ length: COLS }, () => rng.int(8)) }
    assert.deepEqual(unpack(pack(pot)), pot)
  }
})

test("moths as children meet them: on each road every wing in the first six, no two side by side with one wing, pattern or color, on a road or on a page; and no two alike on all of them", () => {
  const same = (a: Moth, b: Moth) => a.wing === b.wing || a.pattern === b.pattern || a.tint === b.tint
  for (const road of [0, 1, 2]) {
    const met = Array.from({ length: 200 }, (_, k) => mothAt(k * 3 + road))
    assert.equal(new Set(met.slice(0, 6).map((m) => m.wing)).size, 6)
    assert.ok(new Set(met.slice(0, 12).map((m) => `${m.wing} ${m.tail}`)).size >= 9, "outlines")
    for (const [k, m] of met.entries()) if (k > 0) assert.ok(!same(m, met[k - 1] as Moth), `road ${road}, moth ${k}`)
  }
  // A page of a garden that has had some of each.
  for (const [grown, called, brought] of [[400, 0, 0], [900, 3, 1], [2000, 9, 4], [9000, 60, 12]] as const) {
    const page = mothsHere(grown, called, brought).slice(0, 24).map(mothAt)
    for (const [i, m] of page.entries()) if (i > 0) assert.ok(!same(m, page[i - 1] as Moth), `${grown}: ${i}`)
  }
  const all = Array.from({ length: 3456 }, (_, n) => mothAt(n))
  assert.equal(new Set(all.map(({ n: _n, name: _name, ...look }) => JSON.stringify(look))).size, 3456)
})

test("a moth's tune is a line that fits every bed, and none is called what the last twenty were", () => {
  const all = Array.from({ length: 500 }, (_, n) => mothAt(n))
  for (const [n, m] of all.entries()) {
    assert.ok(!all.slice(Math.max(0, n - 20), n).some((x) => x.name === m.name), m.name)
    const tune = mothTune(n)
    assert.ok(tune.slice(0, 6).every((b) => b === 0 || (b & (b - 1)) === 0) && tune.slice(6).every((b) => b === 0))
    assert.ok(flowers(tune, 6) >= 5)
  }
  assert.ok(new Set(all.map((m) => mothTune(m.n).join())).size > 440)
})

test("each wind is what it says", () => {
  const blow = (id: string, cols = 8) => text(windOf(id).blow(TUNE, cols))
  assert.equal(blow("still"), "")
  assert.equal(blow("canon"), "1:4 3:3 4:0 6:2 7:1")
  assert.equal(blow("mirror"), "0:4 2:2 3:3 5:0 7:1")
  assert.equal(blow("back"), "0:3 2:4 4:1 5:2 7:0")
  assert.equal(blow("climb"), "0:2 2:4 3:3 5:6 7:5")
  assert.equal(blow("slow"), "0:0 4:2 6:1 10:4 14:3")
  assert.equal(blow("quick"), "0:0 1:2 1.5:1 2.5:4 3.5:3 4:0 5:2 5.5:1 6.5:4 7.5:3")
  assert.equal(blow("ripple").split(" ").length, 10)
  // A shorter bed hears only its own columns.
  assert.equal(blow("back", 6), "0:4 2:1 3:2 5:0")
})

test("turned over twice, or blown back twice, a tune is itself again; and a wind leaves the bed alone", () => {
  const again = (id: string, cols: number) => {
    const out = new Array<number>(COLS).fill(0)
    for (const p of windOf(id).blow(TUNE, cols)) put(out, p.at, p.row, true)
    return text(windOf(id).blow(out, cols))
  }
  const plain = (cols: number) => text(windOf("ripple").blow(TUNE, cols).filter((p) => Number.isInteger(p.at)))
  for (const cols of [8, 7, 6]) for (const id of ["mirror", "back"]) assert.equal(again(id, cols), plain(cols), `${id} ${cols}`)
  assert.equal(again("canon", 8), plain(8))
  const copy = [...TUNE]
  for (const w of WINDS) w.blow(TUNE, 8)
  assert.deepEqual(TUNE, copy)
})

test("every note of a wind falls in one round and only one; an answer waits for its turn", () => {
  for (const w of WINDS)
    for (const { cols } of BEDS) {
      const whole = w.blow(TUNE, cols).length
      const rounds = Array.from({ length: 4 }, (_, i) => gust(w, TUNE, cols, i))
      for (const p of rounds.flat()) assert.ok(p.at >= 0 && p.at < cols && p.row >= 0 && p.row < ROWS + 2, w.id)
      const heard = rounds.flat().length
      assert.equal(heard, whole * (w.manner === "answer" ? 2 : 4 / w.rounds), w.id)
      if (w.manner === "answer") assert.equal(rounds[0]?.length, 0)
    }
})

test("the picture in the dancer's thought brings the dance, whatever stands in the other bed", () => {
  const rng = stream(3, "dreams")
  for (const [bed, { cols, id }] of BEDS.entries())
    for (const d of dancesFor(bed)) {
      const as = example(d, bed)
      assert.ok(flowers(as[as.kind], cols) >= 3)
      // All the others have been danced, so the shape itself must be there; and as the dream would find it.
      const got = dancesFor(bed).slice(0, dancesFor(bed).indexOf(d)).reduce((bits, x) => bits | (1 << DANCES.indexOf(x)), 0)
      assert.equal(wishOf(got, bed), d)
      for (const n of [0, 3, 5, 8, 12]) {
        const other = new Array<number>(COLS).fill(0)
        const rows = as.kind === "drums" ? ROWS : DRUMS
        for (let k = 0; k < n; ) if (put(other, rng.int(cols), rng.int(rows), true)) k++
        const [tune, drums] = as.kind === "tune" ? [as.tune, other] : [other, as.drums]
        assert.ok(dancesIn(tune, drums, bed).includes(d), `${d} in ${id} with ${n} in the other bed`)
        const now = danceOf(tune, drums, bed, got) as Dance
        assert.ok(now === d || !dancesFor(bed).slice(0, dancesFor(bed).indexOf(d)).includes(now), `${d} in ${id}: ${now}`)
      }
    }
  assert.equal(danceOf(newPot(1).tune, newPot(1).drums, 0), null)
  for (const bed of BEDS.keys()) assert.equal(wishOf(2 ** DANCES.length - 1, bed), null)
})

test("each bed has a dance of its own, and no other bed's picture or tune brings it", () => {
  const own = BEDS.map((_, i) => ownOf(i))
  assert.equal(new Set(own).size, BEDS.length)
  for (const [bed, d] of own.entries()) for (const other of BEDS.keys()) if (other !== bed) {
    const as = example(d, bed)
    assert.ok(!dancesFor(other).includes(d) && !dancesIn(as.tune, as.drums, other).includes(d), `${d} in ${other}`)
  }
})

test("everything comes up once, in an order where nothing needs what is not there yet", () => {
  assert.equal(new Set(ORDER.map(keyOf)).size, ORDER.length)
  assert.ok(AT.every((at, i) => i === 0 || at > (AT[i - 1] as number)))
  const beds = new Set([0])
  for (const t of ORDER) {
    if (t.kind === "bed") beds.add(t.bed)
    else if (t.kind !== "wind" && t.kind !== "moth" && t.kind !== "hat") assert.ok(beds.has(t.bed), keyOf(t))
  }
  const all = shed(ORDER)
  assert.deepEqual(all.beds, [0, 1, 2, 3, 4])
  assert.deepEqual(all.winds, WINDS.map((w) => w.id))
  for (const b of all.beds) assert.deepEqual([all.seeds(b), all.grounds(b)], [[0, 1, 2], [0, 1, 2]])
  assert.equal(things(0, 0).length, 0)
  assert.equal(upTo(1e9, 9), ORDER.length)
  for (let n = 0; n < 9000; n += 7) assert.ok(nearness(n) >= 0 && nearness(n) < 1, "there is always one more")
  assert.equal(nextOf([0, 1, 2], 2), 0)
  assert.equal(nextOf([0, 1, 2], 0, (n) => n === 2), 2, "what is new comes first")
  assert.equal(DRUMS, 3)
})
