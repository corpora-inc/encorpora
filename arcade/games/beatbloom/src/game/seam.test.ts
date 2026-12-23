import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { childTable, firstIsKind, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { SAVE_MAX_BYTES } from "../../../../kit/src/contract.ts"
import { careerFaults } from "../../../../parts/career/index.ts"
import { type Rng, stream } from "../../../../parts/rng/index.ts"
import { bookAdd, saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { career } from "../career.ts"
import { BEDS, bedOf, DRUMS, flowers, has, type Kind, move, newPot, pack, type Pot, put, ROWS, rowsIn } from "../core/bed.ts"
import { CHILDREN } from "../core/children.ts"
import { DANCES, dancesFor, example, wishOf } from "../core/dance.ts"
import { ORDER, type Thing, upTo } from "../core/grow.ts"
import { dreamedMoth, mothTune } from "../core/moths.ts"
import { fullSave } from "../full.ts"
import { BASKET, dancesOf, MOST, POTS, readPot, SAVE } from "../save.ts"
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
    pot.tune = [1, 2, 4, 8, n & 31, (n >> 5) & 31, (n >> 10) & 31, 0]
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
  const odd = readPot({ id: 4, bed: 99, tune: [999, "a", 3], drums: null, seed: 7, water: -2, wind: "gale", raked: [1, "zz", "0102040810080402"] })
  assert.deepEqual(odd, { id: 4, bed: 4, tune: [31, 0, 3, 0, 0, 0, 0, 0], drums: [0, 0, 0, 0, 0, 0, 0, 0], seed: 2, ground: 0, water: 0, wind: "still", ways: [0, 0, 0, 0, 0], raked: ["0102040810080402"], away: false })
})

test("no pot is ever thrown out: a full shelf makes no more, and two devices' pots are all kept", async () => {
  const { seam } = await ready()
  while (seam.canPot) assert.ok(seam.potNew(0))
  assert.equal(seam.save.pots.length, MOST)
  assert.equal(seam.potNew(1), null)
  const other = SAVE.empty()
  other.pots = fullSave().pots
  assert.equal(SAVE.merge(seam.save, other).pots.length, MOST + other.pots.length)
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
  // One flower to a column, a line to sing: stopped for, it brings much, and a heap nothing.
  change()
  assert.equal(seam.save.grown, grown + 1)
  // The last one was left on for twenty rounds. This one need not be.
  assert.ok(Array.from({ length: 4 }, () => seam.round().listened).includes(true))
  assert.ok(seam.save.grown >= grown + 15)
  grown = seam.save.grown
  const pot = seam.goTo()
  pot.tune = [31, 31, 31, 0, 0, 0, 0, 0]
  seam.round()
  assert.equal(seam.save.grown, grown + 1)
  assert.equal(seam.round().listened, false)
  assert.equal(seam.save.grown, grown + 1)
})

test("two things that come up at once are both told of", async () => {
  const { seam, change } = await ready()
  const told: Thing[] = []
  const before = upTo(seam.save.grown, seam.save.gifts)
  let most = 0
  for (let i = 0; i < 12; i++)
    for (const { things } of [change(), seam.round(), seam.round(), seam.round()]) {
      const up = things.filter((t) => t.kind !== "moth" && t.kind !== "hat")
      told.push(...up)
      most = Math.max(most, up.length)
    }
  assert.ok(most > 1, "two at once")
  assert.ok(told.length > 5)
  assert.deepEqual(told, ORDER.slice(before, before + told.length))
  assert.equal(before + told.length, upTo(seam.save.grown, seam.save.gifts))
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
  assert.ok(seam.save.grown > grown)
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
  assert.ok(ORDER.slice(1).includes(answer?.given as (typeof ORDER)[number]))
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
  assert.ok(seam.moths.length > 10, "and then moths, for as long as there is a garden")
})

test("a career: something new in each of the first ten visits, and never ten without, for every child", async () => {
  for (const who of Object.keys(CHILDREN) as (keyof typeof CHILDREN)[])
    for (const seed of [1, 2, 3]) for (const onlyPlay of [false, true]) assert.deepEqual(careerFaults(await career(who, 50, seed, onlyPlay)), [], `${who}, ${seed}${onlyPlay ? ", only Play" : ""}`)
})

test("a hundred visits and it has not run dry: after the fiftieth, too, no child waits six visits for something new", async () => {
  for (const who of Object.keys(CHILDREN) as (keyof typeof CHILDREN)[])
    for (const seed of [1, 2]) for (const onlyPlay of [false, true]) {
      const { sessions } = await career(who, 100, seed, onlyPlay)
      let dry = 0
      for (const s of sessions) {
        dry = s.new.length > 0 ? 0 : dry + 1
        assert.ok(dry < 7, `${who}, ${seed}${onlyPlay ? ", only Play" : ""}: visit ${s.n}`)
      }
      // And moths are not all of it.
      const late = sessions.slice(50)
      const others = late.filter((s) => s.new.some((x) => !x.startsWith("moth"))).length
      assert.ok(others >= 12, `${who}, ${seed}${onlyPlay ? ", only Play" : ""}: ${others} of the last fifty visits bring something that is not a moth`)
    }
})

test("with no dance left to dream of, the next moth's tune brings it, once; and the dream is the same one however slowly it is copied, over any old tune", async () => {
  for (const slow of [1, 2, 4])
    for (let from = 1500; from < 1620; from += 7) {
      const { seam } = await ready()
      seam.save.grown = from
      const pot = seam.potNew(4) as Pot
      pot.tune = [16, 1, 16, 1, 8, 2, 0, 0]
      for (const d of dancesFor(4)) bookAdd(seam.save.dances, bedOf(4).id, DANCES.indexOf(d))
      const n = seam.dreamed
      assert.equal(n, dreamedMoth(0))
      const want = mothTune(n)
      let came = false
      for (let c = 0; c < 6; c++) {
        pot.tune[c] = want[c] as number
        for (let k = 0; k < slow; k++) came ||= seam.round().things.some((t) => t.kind === "moth" && t.n === n)
        assert.ok(came || seam.dreamed === n, "the dream changed under the hand")
      }
      assert.ok(came)
      const { called } = seam.save
      for (let k = 0; k < 5; k++) seam.round()
      assert.equal(seam.save.called, called)
    }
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

test("a tune raked away can be had again: after one flower, after more rakes, and on the next visit", async () => {
  const { seam, stored } = await ready()
  const pot = seam.goTo()
  const was = [1, 2, 4, 8, 16, 8, 4, 2]
  pot.tune = [...was]
  seam.rake()
  put(pot.tune, 3, 3, true)
  assert.equal(seam.rake().did, true, "one tap clears what was planted since")
  assert.deepEqual(pot.tune, [0, 0, 0, 0, 0, 0, 0, 0])
  await seam.store()
  const next = await ready()
  next.seam.save = SAVE.read(stored())
  const again = next.seam.goTo()
  next.seam.back()
  next.seam.back()
  assert.deepEqual(again.tune, was)
  assert.equal(next.seam.save.pots.length, 1, "a raking is not a pot")
})

test("a child who makes and rakes, once a visit or four times, can have a new pot on every visit, for two hundred visits; no pot is lost that the child did not compost, and a raking goes from the bed to the basket and nowhere else", async () => {
  for (const [rakes, keeps] of [[1, 0], [4, 0], [1, 1], [4, 3]] as const) {
    const rng = stream(rakes * 10 + keeps, "raker")
    /** Every pot the child has kept, as it was left. */
    const kept = new Map<number, string>()
    /** What was raked, the last first. */
    let raked: string[] = []
    let save = SAVE.empty()
    for (let visit = 1; visit <= 200; visit++) {
      const { seam, stored } = await ready()
      seam.save = save
      seam.goTo()
      const tune = () => {
        const pot = seam.pot as Pot
        pot.tune = Array.from({ length: 8 }, () => 1 << rng.int(5))
        seam.round()
        return pot
      }
      for (let i = 0; i < rakes; i++) {
        const pot = tune()
        const text = `${pot.bed}${pack(pot)}`
        assert.equal(seam.rake().did, true)
        // Now and then a look at what was before.
        for (let look = rng.int(4); look > 0; look--) seam.back()
        seam.rake()
        raked = [text, ...raked.filter((t) => t !== text)]
      }
      if (keeps === 0) {
        const at = new Set([...(seam.pot as Pot).raked.map((t) => `${seam.pot?.bed}${t}`), ...seam.save.blown])
        for (const t of raked.slice(0, BASKET)) assert.ok(at.has(t), `visit ${visit}: a raking is neither in the bed's way back nor in the basket`)
      }
      const last = tune()
      kept.set(last.id, last.tune.join())
      for (let i = 0; i < keeps; i++) {
        if (!seam.canPot) {
          const old = seam.cellar.at(-1) as Pot
          assert.ok(seam.compost(old.id))
          kept.delete(old.id)
        }
        assert.ok(seam.potNew(rng.int(5)), `visit ${visit}: one composted, and there is room`)
        const made = tune()
        kept.set(made.id, made.tune.join())
        assert.ok(seam.shelf.length <= POTS)
      }
      await seam.store()
      save = SAVE.read(stored())
      for (const [id, was] of kept) assert.equal(save.pots.find((p) => p.id === id)?.tune.join(), was, `visit ${visit}: a kept pot is as it was left`)
    }
    if (keeps === 0) assert.equal(save.pots.length, 1)
  }
})

test("out of the basket a tune comes back whole, in a pot of its own; and with no room it stays where it is", async () => {
  const { seam } = await ready()
  const pot = seam.goTo()
  for (let i = 0; i < 6; i++) {
    pot.tune = [1, 2, 4, 8, 16, 1 + i, 0, 0]
    pot.drums = [1, 0, 0, 0, 2, 0, 0, 0]
    seam.rake()
  }
  assert.equal(seam.save.blown.length, 2)
  const oldest = seam.save.blown.at(-1) as string
  while (seam.canPot) seam.potNew(1)
  assert.equal(seam.fetch(oldest), null)
  assert.ok(seam.save.blown.includes(oldest))
  seam.compost((seam.cellar.at(-1) as Pot).id)
  const back = seam.fetch(oldest) as Pot
  assert.deepEqual([back.tune, back.drums, back.bed], [[1, 2, 4, 8, 16, 1, 0, 0], [1, 0, 0, 0, 2, 0, 0, 0], 0])
  assert.ok(!seam.save.blown.includes(oldest))
})

test("a pot composted can be had back until the game is closed", async () => {
  const { seam } = await ready()
  while (seam.canPot) seam.potNew(0)
  const [a] = seam.shelf as Pot[]
  seam.putAway((a as Pot).id)
  assert.equal(seam.compost((seam.shelf[0] as Pot).id), false, "only out of the cellar")
  assert.ok(seam.compost((a as Pot).id))
  assert.equal(seam.save.pots.includes(a as Pot), false)
  assert.ok(seam.uncompost())
  assert.ok(seam.cellar.some((p) => p.id === (a as Pot).id))
  assert.equal(seam.uncompost(), false)
})

test("two or three devices' full gardens, joined, lose no pot, fit the save, and have room for a new pot at once", async () => {
  const garden = (from: number) => {
    const s = SAVE.empty()
    s.pots = Array.from({ length: MOST }, (_, i) => ({ ...newPot(2 ** 40 - 1 - from - i, 4), tune: [31, 31, 31, 31, 31, 31, 31, 31], drums: [7, 7, 7, 7, 7, 7, 7, 7], wind: "ripple", ways: [8, 8, 8, 8, 8], raked: ["ffffffffffffffff", "fffffffffffffffe", "fffffffffffffffd", "fffffffffffffffc"], away: i > 10 }))
    s.blown = Array.from({ length: BASKET }, (_, i) => `4${(from * 1000 + i).toString(16).padStart(16, "0")}`)
    s.grown = 99999
    return s
  }
  for (const devices of [2, 3]) {
    const all = Array.from({ length: devices }, (_, i) => garden((i + 1) * 1000)).reduce((a, b) => SAVE.merge(a, b))
    assert.equal(all.pots.length, MOST * devices)
    const { seam } = await ready()
    seam.save = all
    for (let i = 0; i < 9; i++) assert.ok(seam.potNew(4), `${devices} devices, new pot ${i + 1}`)
    const bytes = new TextEncoder().encode(JSON.stringify(seam.save)).length
    assert.ok(bytes < SAVE_MAX_BYTES * 0.98, `${bytes}`)
  }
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
function visit(grown: number, most: number, per: number, think: (pot: Pot, seam: Seam, rng: Rng, n: number, squares: readonly Square[]) => Square, bed = 0): Play<Square> {
  const seam = new Seam(fakeArcade().arcade)
  seam.save.grown = grown
  // Later on there is nothing overnight any more.
  seam.save.nights = grown > 0 ? 12 : 0
  const pot = seam.goTo()
  // The first bed has two flowers in it; any other is come to bare.
  if (bed > 0) {
    move(pot, bed)
    pot.tune = pot.tune.map(() => 0)
  }
  const { cols } = bedOf(pot.bed)
  const squares: readonly Square[] = [...(["tune", "drums"] as const).flatMap((kind) => Array.from({ length: cols * (kind === "tune" ? ROWS : DRUMS) }, (_, i): Square => ({ kind, col: i % cols, row: Math.floor(i / cols) }))), "listens"]
  let taps = 0
  return {
    moves: () => (taps < most ? squares : []),
    play: (m) => {
      if (m !== "listens") put(pot[m.kind], m.col, m.row, !has(pot[m.kind], m.col, m.row))
      // Less than one: a slow hand, and the light goes over the bed more than once between taps.
      taps += 1
      if (per < 1) for (let i = 0; i < 1 / per; i++) seam.round()
      else if (taps % per === 0) seam.round()
    },
    outcome: () => ({ wins: 0, progress: 0, rewards: seam.visit.things + seam.visit.dances + seam.visit.moths + seam.visit.hats + seam.visit.chords + seam.visit.beats }),
    think: (rng) => think(pot, seam, rng, taps, squares),
  }
}
/** Copies the picture in the dancer's thought, a square at a time. */
const dreamer: Parameters<typeof visit>[3] = (pot, seam, rng, _n, squares) => {
  const wish = wishOf(dancesOf(seam.save, pot.bed), pot.bed)
  const as = wish ? example(wish, pot.bed) : { kind: "tune" as const, tune: mothTune(seam.dreamed), drums: [] }
  return squares.find((q) => q !== "listens" && q.kind === as.kind && has(as[q.kind], q.col, q.row) !== has(pot[q.kind], q.col, q.row)) ?? (squares[rng.int(squares.length)] as Square)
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
  const by = [-1, 0, 1, 1, 2][rng.int(5)] as number
  // At the edge of the bed a tune turns back; it does not stay there.
  return { kind: "tune", col: free, row: last + by < 0 || last + by >= ROWS ? last - by : last + by }
}
test("copying a dream brings much more than planting anywhere, on the first visit and long after, and the first visit is kind", () => {
  for (const grown of [0, 200]) {
    const table = playChildren({ name: `The dreamer, ${grown} grown`, games: 60, most: 80, start: () => visit(grown, 72, 2, dreamer) })
    if (process.env["TABLE"]) console.log(childTable(table))
    thinkingPays(table, { by: 3, measure: "rewards" })
    if (grown === 0) firstIsKind(table, { least: 5, measure: "rewards" })
  }
})
/** What a slip of the hand has left, for whoever is making a tune: flowers piled three high, or drums that got in. It is pulled. */
function mend(pot: Pot): Square | null {
  const piled = pot.tune.findIndex((bits) => rowsIn(bits).length > 2)
  if (piled >= 0) return { kind: "tune", col: piled, row: rowsIn(pot.tune[piled] as number)[1] as number }
  const drum = pot.drums.findIndex((bits) => bits > 0)
  return flowers(pot.drums, 8) > 2 ? { kind: "drums", col: drum, row: rowsIn(pot.drums[drum] as number)[0] as number } : null
}
/** Stacks two flowers on every other column, two rows apart, with one between; and later puts another in place of a single one. */
const harmonist = (): Parameters<typeof visit>[3] => {
  let at = -1
  /** The second flower of a two. */
  let then: Square | null = null
  return (pot, _seam, rng, n) => {
    if (then) {
      const one = then
      then = null
      return one
    }
    if (n % 3 === 2) return "listens"
    const slip = mend(pot)
    if (slip) return slip
    const { cols } = bedOf(pot.bed)
    // The first time round, a column that has its two already is left as it is.
    do at++
    while (at < cols && rowsIn(pot.tune[at] as number).length > 1)
    const col = at % cols
    const old = rowsIn(pot.tune[col] as number)
    // Later, what stands there goes first.
    if (old.length > 0 && at >= cols) {
      at--
      return { kind: "tune", col, row: old[0] as number }
    }
    const row = rng.int(ROWS)
    if (col % 2 === 0) then = { kind: "tune", col, row: (row + 2) % ROWS }
    return { kind: "tune", col, row }
  }
}
/** Any two flowers in each column, whatever they are, and then other twos. */
const pairs = (stops = true): Parameters<typeof visit>[3] => {
  let at = -1
  let then: Square[] = []
  return (pot, _seam, rng, n) => {
    const next = then.shift()
    if (next) return next
    if (stops && n % 3 === 2) return "listens"
    const slip = mend(pot)
    if (slip) return slip
    const { cols } = bedOf(pot.bed)
    const col = ++at % cols
    const old = rowsIn(pot.tune[col] as number)
    const low = rng.int(ROWS)
    const two = [low, (low + 1 + rng.int(ROWS - 1)) % ROWS]
    // Out goes what is not wanted, in comes what is not there.
    then = [...old.filter((r) => !two.includes(r)), ...two.filter((r) => !old.includes(r))].map((row) => ({ kind: "tune", col, row }))
    return then.shift() ?? "listens"
  }
}
/** Two notes, a skip apart, in a pattern that is said again; then one square of the pattern another way. */
const twoNotes = (): Parameters<typeof visit>[3] => {
  let plan: number[] | null = null
  return (pot, _seam, rng, n) => {
    if (n % 3 === 2) return "listens"
    const slip = mend(pot)
    if (slip) return slip
    const { cols } = bedOf(pot.bed)
    plan ??= Array.from({ length: cols }, (_, c) => ([0, 3, 3, 0][c % 4] as number))
    for (let col = 0; col < cols; col++) {
      const old = rowsIn(pot.tune[col] as number)
      const wrong = old.find((r) => r !== plan?.[col])
      if (wrong !== undefined) return { kind: "tune", col, row: wrong }
      if (old.length === 0) return { kind: "tune", col, row: plan[col] as number }
    }
    const col = rng.int(cols)
    plan[col] = 3 - (plan[col] as number)
    return { kind: "tune", col, row: rowsIn(pot.tune[col] as number)[0] as number }
  }
}
/** Only the drums: the gourd on each beat, and between them the mushroom and the pod by turns. */
const drummer: Parameters<typeof visit>[3] = (pot, _seam, rng, n) => {
  if (n % 3 === 2) return "listens"
  const { cols, beats } = bedOf(pot.bed)
  const own = (col: number) => (beats.includes(col) ? 0 : 1 + (col % 2))
  // A stroke out of its place, from a slip of the hand, is pulled; and flowers that have crept in.
  for (const [col, bits] of pot.drums.slice(0, cols).entries()) for (const row of rowsIn(bits)) if (row !== own(col)) return { kind: "drums", col, row }
  const flower = pot.tune.findIndex((bits) => bits > 0)
  if (flowers(pot.tune, 8) > 3) return { kind: "tune", col: flower, row: rowsIn(pot.tune[flower] as number)[0] as number }
  const col = rng.int(cols)
  return { kind: "drums", col, row: own(col) }
}
/** Any two flowers on each beat, with rests between; and then another two in place of the first. */
const chords = (): Parameters<typeof visit>[3] => {
  let at = -1
  let then: Square[] = []
  return (pot, _seam, rng, n) => {
    const next = then.shift()
    if (next) return next
    if (n % 3 === 2) return "listens"
    const { beats } = bedOf(pot.bed)
    // Between the beats nothing is meant to stand, nor any drum.
    const stray = pot.tune.findIndex((bits, c) => bits > 0 && !beats.includes(c))
    if (stray >= 0) return { kind: "tune", col: stray, row: rowsIn(pot.tune[stray] as number)[0] as number }
    const slip = mend(pot)
    if (slip) return slip
    const col = beats[++at % beats.length] as number
    const old = rowsIn(pot.tune[col] as number)
    const low = rng.int(ROWS)
    const two = [low, (low + 1 + rng.int(ROWS - 1)) % ROWS]
    then = [...old.filter((r) => !two.includes(r)), ...two.filter((r) => !old.includes(r))].map((row) => ({ kind: "tune", col, row }))
    return then.shift() ?? "listens"
  }
}
/** A line on every other column, and a chord to end on. */
const ending = (): Parameters<typeof visit>[3] => {
  let plan: number[][] | null = null
  return (pot, _seam, rng, n) => {
    if (n % 3 === 2) return "listens"
    const slip = mend(pot)
    if (slip) return slip
    const { cols } = bedOf(pot.bed)
    plan ??= Array.from({ length: cols }, (_, c) => (c === cols - 1 ? [0, 3] : c % 2 === 0 ? [(c * 3) % ROWS] : []))
    for (let col = 0; col < cols; col++) {
      const want = plan[col] as number[]
      const old = rowsIn(pot.tune[col] as number)
      const wrong = old.find((r) => !want.includes(r)) ?? want.find((r) => !old.includes(r))
      if (wrong !== undefined) return { kind: "tune", col, row: wrong }
    }
    // It stands: one flower of it another way.
    const col = 2 * rng.int(Math.floor((cols - 1) / 2))
    const was = (plan[col] as number[])[0] as number
    plan[col] = [(was + 1 + rng.int(ROWS - 1)) % ROWS]
    return { kind: "tune", col, row: was }
  }
}
/** The beat of every band: the gourd on the beats and the pod on every column, struck together. */
const together: Parameters<typeof visit>[3] = (pot, _seam, rng, n) => {
  if (n % 3 === 2) return "listens"
  const { cols, beats } = bedOf(pot.bed)
  const flower = pot.tune.findIndex((bits) => bits > 0)
  if (flowers(pot.tune, 8) > 3) return { kind: "tune", col: flower, row: rowsIn(pot.tune[flower] as number)[0] as number }
  for (let col = 0; col < cols; col++) {
    const want = beats.includes(col) ? 0b101 : 0b100
    const row = [0, 1, 2].find((r) => (((pot.drums[col] as number) ^ want) >> r) & 1)
    if (row !== undefined) return { kind: "drums", col, row }
  }
  return { kind: "drums", col: rng.int(cols), row: 2 }
}
/** Two flowers in each column, one column after another, and never a stop to hear. */
const marching = () => pairs(false)
/** Taps in a visit, and how many to a crossing of the light: a quick hand and a slow one. In one table all visits are as long, so more in a visit is more in a minute. */
const PACES = [[30, 1], [24, 1 / 2], [36, 1 / 2]] as const
const MAKERS = [["a line", () => maker], ["a harmony", harmonist], ["any two together", pairs], ["two notes", twoNotes], ["chords with rests", chords], ["a tune that ends on a chord", ending], ["a groove", () => drummer], ["two drums together", () => together]] as const
type Maker = () => Parameters<typeof visit>[3]
const rowsOf = (bed: number, grown: number, taps: number, per: number, think: Maker, name: string) => {
  const table = playChildren({ name: `${BEDS[bed]?.name}, ${grown} grown, ${name}, ${taps} taps, the light after ${per}`, games: 40, most: 80, start: () => visit(grown, taps, per, think(), bed) })
  if (process.env["TABLE"]) console.log(childTable(table))
  return table
}
const careful = (table: ReturnType<typeof rowsOf>) => table.rows.find((r) => r.child === "careful")?.rewards as number
for (const [bed, { name: where }] of BEDS.entries())
  test(`${where}: each of eight kinds of music, stopped for a third of the time, brings more than any hand with no thought in it and more than pairs marched from column to column, quick or slow, early or late`, () => {
    // Every shortfall is told, not only the first.
    const short: string[] = []
    for (const grown of [0, 200])
      for (const [taps, per] of PACES) {
        const marched = careful(rowsOf(bed, grown, taps, per, marching, "marched pairs"))
        for (const [name, think] of MAKERS) {
          const table = rowsOf(bed, grown, taps, per, think, name)
          const best = Math.max(...table.rows.filter((r) => r.mindless).map((r) => r.rewards))
          if (careful(table) < best + 1.5) short.push(`${table.name}: ${careful(table)}, a mindless hand ${best}`)
          if (careful(table) < marched + 0.5) short.push(`${table.name}: ${careful(table)}, marched ${marched}`)
          // In twenty-four taps, a third of them stops, a child whose hand slips every other time has not the time to mend it.
          if (taps !== 24) thinkingPays(table, { by: 1.5, measure: "rewards" })
        }
      }
    assert.deepEqual(short, [])
  })
test("a bed full of chords, stopped for, is worth no less than a line; and marched without a stop it is worth less than itself", () => {
  for (const bed of BEDS.keys()) {
    const [line, full, marched] = ([() => maker, pairs, marching] as readonly Maker[]).map((think) => careful(rowsOf(bed, 0, 30, 1, think, "full"))) as [number, number, number]
    assert.ok(full >= line - 0.3, `${BEDS[bed]?.name}: chords ${full}, a line ${line}`)
    assert.ok(full > marched + 1, `${BEDS[bed]?.name}: ${full}, marched ${marched}`)
  }
})
test("a chord lights up when the child stops to hear the tune it is in, and not as it is planted; each more round of listening, one more", async () => {
  const { seam } = await ready()
  const pot = seam.goTo()
  pot.tune = [0b01001, 0b00100, 0b00101, 0b00010, 0b01010, 0b00001, 0, 0]
  assert.equal(seam.round().chord, null)
  const lit = Array.from({ length: 5 }, () => seam.round().chord)
  assert.deepEqual(lit, [0b01001, 0b00101, 0b01010, null, null])
})
test("every bed has come by the twentieth visit, to every simulated child", async () => {
  for (const who of Object.keys(CHILDREN) as (keyof typeof CHILDREN)[])
    for (const seed of [1, 2, 3]) {
      const { sessions } = await career(who, 20, seed)
      for (const bed of [1, 2, 3, 4]) assert.ok(sessions.some((s) => s.new.includes(`thing bed:${bed}`)), `${who}, ${seed}: ${BEDS[bed]?.name}`)
    }
})
