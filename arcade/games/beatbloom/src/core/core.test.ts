// The rules with no sound and no screen: a stroke, a rake, the winds, the dances, what comes up.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ALL } from "../../../../parts/music/scores/beatbloom.ts"
import { BEDS, bringBack, canBring, COLS, DRUMS, flowers, newPot, put, rake, ROWS, Stroke, type Tune } from "./bed.ts"
import { type Dance, DANCES, danceOf, dancesFor, dancesIn, example, ownOf, wishOf } from "./dance.ts"
import { stream } from "../../../../parts/rng/index.ts"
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

test("the rake keeps what it cleared, and brings it back over a bed with less in it, which is kept in turn", () => {
  const pot = newPot(1)
  pot.tune = [1, 2, 4, 8, 16, 8, 4, 2]
  const was = [...pot.tune]
  assert.equal(canBring(pot), false)
  rake(pot)
  assert.equal(flowers(pot.tune, COLS), 0)
  assert.ok(canBring(pot))
  put(pot.tune, 0, 0, true)
  assert.ok(canBring(pot), "one flower later it is still there to be had")
  bringBack(pot)
  assert.deepEqual(pot.tune, was)
  assert.deepEqual(pot.raked.slice(0, COLS), [1, 0, 0, 0, 0, 0, 0, 0])
  assert.equal(rake(pot), null, "one flower is no tune to find a place for")
  put(pot.tune, 0, 0, true)
  bringBack(pot)
  assert.deepEqual(pot.tune, was)
  // As much in the bed as was raked: what was raked is handed over, not written over.
  pot.raked = [...was].reverse().concat(new Array<number>(COLS).fill(0))
  assert.deepEqual(rake(pot)?.slice(0, COLS), [...was].reverse())
  assert.equal(rake(newPot(2)), null)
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
    else if (t.kind !== "wind") assert.ok(beds.has(t.bed), keyOf(t))
  }
  const all = shed(ORDER)
  assert.deepEqual(all.beds, [0, 1, 2, 3, 4])
  assert.deepEqual(all.winds, WINDS.map((w) => w.id))
  for (const b of all.beds) assert.deepEqual([all.seeds(b), all.grounds(b)], [[0, 1, 2], [0, 1, 2]])
  assert.equal(things(0, 0).length, 0)
  assert.equal(upTo(1e9, 9), ORDER.length)
  for (let n = 0; n < 2000; n += 7) assert.ok(nearness(n) >= 0 && nearness(n) <= 1)
  assert.equal(nextOf([0, 1, 2], 2), 0)
  assert.equal(nextOf([0, 1, 2], 0, (n) => n === 2), 2, "what is new comes first")
  assert.equal(DRUMS, 3)
})
