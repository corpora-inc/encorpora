import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { childTable, firstIsKind, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { careerFaults } from "../../../../parts/career/index.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { career } from "../career.ts"
import { BEDS, bedOf, DRUMS, has, type Kind, move, newPot, type Pot, put, ROWS } from "../core/bed.ts"
import { CHILDREN } from "../core/children.ts"
import { DANCES, example, wishOf } from "../core/dance.ts"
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
  assert.deepEqual(odd, { id: 4, bed: 4, tune: [31, 0, 3, 0, 0, 0, 0, 0], drums: [0, 0, 0, 0, 0, 0, 0, 0], seed: 2, ground: 0, water: 0, wind: "still", ways: [0, 0, 0, 0, 0], raked: [] })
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
  const { grown } = seam.save
  for (let i = 0; i < 20; i++) seam.round()
  assert.equal(seam.save.grown, grown, "a tune left playing alone brings nothing")
  change()
  assert.equal(seam.save.grown, grown + 1)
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
  for (let i = 0; i < 2200; i++) change()
  assert.equal(of("problem.ask").length, 0)
  assert.equal(seam.packetWaits(), false)
  assert.equal(seam.shed.beds.length, 5)
  assert.equal(seam.hasMore, false)
})

test("a career: something new in each of the first ten visits, and never ten without, for every child", async () => {
  for (const who of Object.keys(CHILDREN) as (keyof typeof CHILDREN)[])
    for (const seed of [1, 2, 3]) assert.deepEqual(careerFaults(await career(who, 50, seed)), [], `${who}, ${seed}`)
})

test("nothing is sold, the theme is whole, and no line names an amount", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual((JSON.parse(read("game.json")) as { skus: object }).skus, {})
  assert.deepEqual(missingTokens(read("src/style.css")), [])
  for (const [, line] of read("src/game/app.ts").matchAll(/(?:text|label|sub|word): "([^"]+)"/g)) assert.doesNotMatch(line as string, /\d|minute|second|point|hurry|quick!/i)
})

test("every dream is true: its picture, copied in its bed, is given that dance", async () => {
  for (const [bed, { cols }] of BEDS.entries())
    for (const dance of DANCES) {
      const { seam } = await ready()
      const pot = seam.potNew(bed) as Pot
      const as = example(dance, cols)
      pot.tune = [...as.tune]
      pot.drums = [...as.drums]
      assert.equal(seam.round().dance, dance, `${dance} in ${bed}`)
    }
})

type Square = { readonly kind: Kind; readonly col: number; readonly row: number }
/** A visit of about two minutes: 72 taps, and the light goes over the bed after every second one. `grown`: how far on the garden is. */
function visit(grown: number): Play<Square> {
  const seam = new Seam(fakeArcade().arcade)
  seam.save.grown = grown
  // Later on there is nothing overnight any more.
  seam.save.nights = grown > 0 ? 12 : 0
  const pot = seam.goTo()
  const { cols } = bedOf(pot.bed)
  const squares = (["tune", "drums"] as const).flatMap((kind) => Array.from({ length: cols * (kind === "tune" ? ROWS : DRUMS) }, (_, i): Square => ({ kind, col: i % cols, row: Math.floor(i / cols) })))
  let taps = 0
  return {
    moves: () => (taps < 72 ? squares : []),
    play: ({ kind, col, row }) => {
      put(pot[kind], col, row, !has(pot[kind], col, row))
      if (++taps % 2 === 0) seam.round()
    },
    outcome: () => ({ wins: 0, progress: 0, rewards: seam.visit.things + seam.visit.dances }),
    // The picture in the dancer's thought, a square at a time.
    think: (rng) => {
      const wish = wishOf(dancesOf(seam.save, pot.bed))
      const as = wish && example(wish, cols)
      return (as && squares.find((q) => has(as[q.kind], q.col, q.row) !== has(pot[q.kind], q.col, q.row))) ?? (squares[rng.int(squares.length)] as Square)
    },
  }
}
test("making a shape brings more than planting anywhere, on the first visit and long after, and the first visit is kind", () => {
  for (const grown of [0, 200]) {
    const table = playChildren({ name: `A visit, ${grown} grown`, games: 60, most: 80, start: () => visit(grown) })
    if (process.env["TABLE"]) console.log(childTable(table))
    thinkingPays(table, { by: 3, measure: "rewards" })
    if (grown === 0) firstIsKind(table, { least: 5, measure: "rewards" })
  }
})
