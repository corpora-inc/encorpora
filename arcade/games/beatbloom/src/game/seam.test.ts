import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { childTable, firstIsKind, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { careerFaults } from "../../../../parts/career/index.ts"
import type { Rng } from "../../../../parts/rng/index.ts"
import { bookAdd, saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { career } from "../career.ts"
import { BEDS, bedOf, DRUMS, has, type Kind, move, newPot, type Pot, put, ROWS, rowsIn } from "../core/bed.ts"
import { CHILDREN } from "../core/children.ts"
import { DANCES, dancesFor, example, wishOf } from "../core/dance.ts"
import { ORDER } from "../core/grow.ts"
import { fullSave } from "../full.ts"
import { dancesOf, POTS, readPot, SAVE } from "../save.ts"
import { PACKET_EVERY, Seam } from "./seam.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade(options)
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  let n = 0
  /** The bed changed, and heard. */
  const change = () => {
    const pot = seam.goTo()
    n++
    // Another tune each time.
    pot.tune = [1, 1, 1, n & 31, (n >> 5) & 31, (n >> 10) & 31, 0, 0]
    return seam.round()
  }
  return { ...fake, seam, change }
}

test("every tune a child has, and all the rest, is there on the next visit", async () => {
  const full = fullSave()
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a pot that cannot be read is left out, and one that is odd is mended", () => {
  for (const bad of [null, 3, "x", {}, { id: -1 }, { id: "4" }]) assert.equal(readPot(bad), null)
  const odd = readPot({ id: 4, bed: 99, tune: [999, "a", 3], drums: null, seed: 7, water: -2, wind: "gale", raked: [1] })
  assert.deepEqual(odd, { id: 4, bed: 4, tune: [31, 0, 3, 0, 0, 0, 0, 0], drums: [0, 0, 0, 0, 0, 0, 0, 0], seed: 2, ground: 0, water: 0, wind: "still", ways: [0, 0, 0, 0, 0], raked: [], away: false })
})

test("no pot is ever thrown out: a full shelf makes no more, and two devices' pots are all kept", async () => {
  const { seam } = await ready()
  while (seam.canPot) assert.ok(seam.potNew(0))
  assert.equal(seam.save.pots.length, POTS)
  assert.equal(seam.potNew(1), null)
  const other = SAVE.empty()
  other.pots = fullSave().pots
  assert.equal(SAVE.merge(seam.save, other).pots.length, POTS + other.pots.length)
})

test("only a bed that has changed and been heard makes the garden grow", async () => {
  const { seam, change } = await ready()
  change()
  let { grown } = seam.save
  assert.equal(seam.round().listened, true)
  assert.ok(seam.save.grown > grown + 1, "a tune just made is heard out: that is part of making it")
  grown = seam.save.grown
  for (let i = 0; i < 20; i++) assert.equal(seam.round().listened, false)
  assert.equal(seam.save.grown, grown, "left playing alone it brings nothing more")
  // One flower to a column, a line to sing: it brings more than a heap does.
  change()
  assert.equal(seam.save.grown, grown + 4)
  const pot = seam.goTo()
  pot.tune = [31, 31, 31, 0, 0, 0, 0, 0]
  seam.round()
  assert.equal(seam.save.grown, grown + 5)
})

test("one flower pulled and planted again and again brings nothing more", async () => {
  const { seam, change } = await ready()
  for (let i = 0; i < 6; i++) change()
  const pot = seam.goTo()
  const flick = (n: number) => {
    for (let i = 0; i < n; i++) {
      put(pot.tune, 7, 4, i % 2 === 0)
      seam.round()
    }
  }
  flick(2)
  const { grown } = seam.save
  flick(60)
  assert.equal(seam.save.grown, grown)
  // The same tune with a wind on it is something new to hear.
  pot.wind = "canon"
  seam.round()
  assert.equal(seam.save.grown, grown + 1)
})

test("a guest sings the last tune left in its own bed, and each two are found once", async () => {
  const { seam } = await ready()
  const home = seam.potNew(1) as Pot
  home.tune = [1, 0, 4, 0, 16, 0, 0, 0]
  const here = seam.potNew(3) as Pot
  here.tune = [1, 2, 4, 0, 0, 0, 0, 0]
  seam.save.guest = 2
  assert.deepEqual(seam.song, home.tune)
  assert.equal(seam.sang(), true)
  assert.equal(seam.sang(), false)
  assert.equal(seam.heardIn(3), 2)
  seam.save.guest = 5
  assert.equal(seam.song, null, "no tune was ever made in the cave")
  assert.equal(seam.sang(), false)
})

test("round the beds and back, each has the instrument and the drums it had", () => {
  const pot = { ...newPot(1), seed: 2, ground: 1 }
  move(pot, 1)
  assert.deepEqual([pot.seed, pot.ground], [0, 0])
  pot.ground = 2
  for (const b of [2, 3, 0]) move(pot, b)
  assert.deepEqual([pot.seed, pot.ground], [2, 1])
  move(pot, 1)
  assert.deepEqual([pot.seed, pot.ground], [0, 2])
})

test("a packet comes after things have come up, and a right answer brings the next one early", async () => {
  const { seam, change } = await ready()
  while (seam.save.rests < PACKET_EVERY) change()
  assert.equal(seam.packetWaits(), true)
  const answer = await seam.openPacket()
  assert.deepEqual(answer?.given, ORDER[PACKET_EVERY])
  assert.equal(seam.packetWaits(), false)
})

test("a wrong answer brings nothing and takes nothing", async () => {
  const { seam, change, answers } = await ready()
  while (seam.save.rests < PACKET_EVERY) change()
  const before = seam.shed
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  assert.equal((await seam.openPacket())?.given, null)
  assert.deepEqual([seam.shed.winds, seam.shed.beds], [before.winds, before.beds])
})

test("with points and problems off everything still comes up", async () => {
  const { seam, change, of } = await ready({ wallet: false, problems: false })
  for (let i = 0; i < 3200; i++) change()
  assert.equal(of("problem.ask").length, 0)
  assert.equal(seam.packetWaits(), false)
  assert.equal(seam.shed.beds.length, 5)
  assert.equal(seam.hasMore, false)
})

test("a career: something new in each of the first ten visits, and never ten without, for every child", async () => {
  for (const who of Object.keys(CHILDREN) as (keyof typeof CHILDREN)[])
    for (const seed of [1, 2, 3]) for (const onlyPlay of [false, true]) assert.deepEqual(careerFaults(await career(who, 50, seed, onlyPlay)), [], `${who}, ${seed}${onlyPlay ? ", only Play" : ""}`)
})

test("nothing is sold, the theme is whole, and no line names an amount", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual((JSON.parse(read("game.json")) as { skus: object }).skus, {})
  assert.deepEqual(missingTokens(read("src/style.css")), [])
  for (const [, line] of read("src/game/app.ts").matchAll(/(?:text|label|sub|word): "([^"]+)"/g)) assert.doesNotMatch(line as string, /\d|minute|second|point|hurry|quick!/i)
})

test("every dream is true: its picture, copied in its bed over any tune, is given that dance", async () => {
  for (const [bed, { cols }] of BEDS.entries())
    for (const dance of dancesFor(bed))
      for (const n of [0, 5, 8, 12]) {
        const { seam } = await ready()
        const pot = seam.potNew(bed) as Pot
        // As when it is dreamed of: those before it have been danced.
        const before = dancesFor(bed).slice(0, dancesFor(bed).indexOf(dance))
        for (const d of dancesFor(bed)) if (d !== dance && (before.includes(d) || n > 0)) bookAdd(seam.save.dances, bedOf(bed).id, DANCES.indexOf(d))
        const as = example(dance, bed)
        for (let k = 0; k < n; k++) pot[as.kind === "tune" ? "drums" : "tune"][k % cols] = as.kind === "tune" ? 1 + (k % 7) : 1 + ((k * 11) % 31)
        pot[as.kind] = [...as[as.kind]]
        assert.equal(seam.round().dance, dance, `${dance} in ${bed}, over ${n}`)
      }
})

test("a tune raked away can be had again: after one flower, after a second rake, and on the next visit", async () => {
  const { seam, stored } = await ready()
  const pot = seam.goTo()
  const was = [1, 2, 4, 8, 16, 8, 4, 2]
  pot.tune = [...was]
  assert.equal(seam.rake(), "raked")
  put(pot.tune, 3, 3, true)
  assert.equal(seam.rake(), "back")
  assert.deepEqual(pot.tune, was)
  // Raked again, and another as long made in its place, and that one raked too.
  seam.rake()
  pot.tune = [16, 16, 8, 8, 4, 4, 2, 1]
  assert.equal(seam.rake(), "raked")
  await seam.store()
  const kept = SAVE.read(stored())
  assert.deepEqual(kept.pots[0]?.raked.slice(0, 8), [16, 16, 8, 8, 4, 4, 2, 1])
  assert.deepEqual(kept.pots[1]?.tune, was, "it has a pot of its own")
  assert.equal(kept.pots[1]?.away, true)
  assert.equal(seam.shelf.length, 1)
})

test("a pot put away is off the shelf with all that is in it, and comes back; the last one stays", async () => {
  const { seam, stored } = await ready()
  while (seam.canPot) seam.potNew(0)
  assert.equal(seam.shelf.length, POTS)
  const gone = seam.shelf[0] as Pot
  gone.tune = [1, 2, 4, 8, 16, 8, 4, 2]
  assert.ok(seam.putAway(gone.id))
  assert.ok(seam.canPot, "there is room")
  assert.notEqual(seam.pot?.id, gone.id)
  assert.ok(seam.potNew(1))
  await seam.store()
  assert.equal(SAVE.read(stored()).pots.find((p) => p.id === gone.id)?.away, true)
  assert.equal(seam.goTo(gone.id).away, false)
  assert.equal(seam.pot?.id, gone.id)
  while (seam.shelf.length > 1) assert.ok(seam.putAway((seam.shelf[0] as Pot).id))
  assert.equal(seam.putAway((seam.shelf[0] as Pot).id), false)
})

test("a garden is said to be kept only when the host has kept it", async () => {
  const { seam, answers, change } = await ready()
  change()
  assert.equal(await seam.isKept(), true)
  answers.store.push(new Error("no disk"))
  change()
  assert.equal(await seam.isKept(), false)
  change()
  assert.equal(await seam.isKept(), true)
})

type Square = { readonly kind: Kind; readonly col: number; readonly row: number } | "listens"
/** A visit of so many taps, and the light goes over the bed after every `per`. `grown`: how far on the garden is. */
function visit(grown: number, most: number, per: number, think: (pot: Pot, seam: Seam, rng: Rng, n: number, squares: readonly Square[]) => Square): Play<Square> {
  const seam = new Seam(fakeArcade().arcade)
  seam.save.grown = grown
  // Later on there is nothing overnight any more.
  seam.save.nights = grown > 0 ? 12 : 0
  const pot = seam.goTo()
  const { cols } = bedOf(pot.bed)
  const squares: readonly Square[] = [...(["tune", "drums"] as const).flatMap((kind) => Array.from({ length: cols * (kind === "tune" ? ROWS : DRUMS) }, (_, i): Square => ({ kind, col: i % cols, row: Math.floor(i / cols) }))), "listens"]
  let taps = 0
  return {
    moves: () => (taps < most ? squares : []),
    play: (m) => {
      if (m !== "listens") put(pot[m.kind], m.col, m.row, !has(pot[m.kind], m.col, m.row))
      if (++taps % per === 0) seam.round()
    },
    outcome: () => ({ wins: 0, progress: 0, rewards: seam.visit.things + seam.visit.dances }),
    think: (rng) => think(pot, seam, rng, taps, squares),
  }
}
/** Copies the picture in the dancer's thought, a square at a time. */
const dreamer: Parameters<typeof visit>[3] = (pot, seam, rng, _n, squares) => {
  const wish = wishOf(dancesOf(seam.save, pot.bed), pot.bed)
  const as = wish && example(wish, pot.bed)
  return (as && squares.find((q) => q !== "listens" && q.kind === as.kind && has(as[q.kind], q.col, q.row) !== has(pot[q.kind], q.col, q.row))) ?? (squares[rng.int(squares.length)] as Square)
}
/** Never looks at the dream: makes a tune, one flower to a column and mostly by near steps, changes a note when it is full, and stops to hear it a third of the time. */
const maker: Parameters<typeof visit>[3] = (pot, _seam, rng, n) => {
  if (n % 3 === 2) return "listens"
  const { cols } = bedOf(pot.bed)
  const free = Array.from({ length: cols }, (_, c) => c).find((c) => pot.tune[c] === 0)
  if (free === undefined) {
    // One flower out: its place is planted again at the next tap.
    const col = rng.int(cols)
    return { kind: "tune", col, row: rowsIn(pot.tune[col] as number)[0] as number }
  }
  const last = free > 0 ? (rowsIn(pot.tune[free - 1] as number)[0] as number) : 2
  return { kind: "tune", col: free, row: Math.max(0, Math.min(ROWS - 1, last + ([-1, 0, 1, 1, 2][rng.int(5)] as number))) }
}
test("copying a dream brings much more than planting anywhere, on the first visit and long after, and the first visit is kind", () => {
  for (const grown of [0, 200]) {
    const table = playChildren({ name: `The dreamer, ${grown} grown`, games: 60, most: 80, start: () => visit(grown, 72, 2, dreamer) })
    if (process.env["TABLE"]) console.log(childTable(table))
    thinkingPays(table, { by: 3, measure: "rewards" })
    if (grown === 0) firstIsKind(table, { least: 5, measure: "rewards" })
  }
})
test("making a tune and stopping to hear it brings more than any hand with no thought in it, in a short visit and a long one", () => {
  for (const [grown, taps, per, by] of [[0, 30, 1, 4], [0, 30, 2, 2.5], [0, 72, 1, 4], [0, 72, 2, 3.5], [200, 30, 1, 1], [200, 30, 2, 0.6], [200, 72, 1, 2.5], [200, 72, 2, 1]] as const) {
    const table = playChildren({ name: `The maker, ${grown} grown, ${taps} taps, the light after ${per}`, games: 300, most: 80, start: () => visit(grown, taps, per, maker) })
    if (process.env["TABLE"]) console.log(childTable(table))
    thinkingPays(table, { by, measure: "rewards" })
  }
})
