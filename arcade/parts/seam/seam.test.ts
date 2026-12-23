// The seam against a fake host: the save, rounds, offers in each outcome,
// money and looks, in each of the four ways an adult can set points and
// problems. The game here is made up: it keeps stars and wears a coat.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, Json, LoadResult, ProblemReason } from "../../kit/src/index.ts"
import { choice, defineSave, flags, keys, type SaveOf, saveFaults, tallies, tally } from "../save/index.ts"
import { defineWardrobe, Rack } from "../wardrobe/index.ts"
import { type FakeOptions, fakeArcade, quietly, twoVisits } from "./fake.ts"
import { type Answer, type NamesOf, Seam, type SeamOptions, take, wireHost } from "./index.ts"

const EVERY = 3
const kind = defineSave({ version: 1, fields: { stars: tallies(8, 3), own: keys(), gifts: keys(), seen: flags(), coat: choice("plain") } })
type Save = SaveOf<typeof kind>
const wardrobe = defineWardrobe({
  measures: { stars: (s: Save) => s.stars.reduce((a, b) => a + b, 0) },
  shelves: { coat: [{ id: "plain", name: "Plain" }, { id: "oak", name: "Oak", earn: { stars: 5 } }, { id: "gold", name: "Gold", earn: { stars: 20 } }] },
  gifts: ["coat:oak", "coat:gold"],
})
type Manifest = { skus: { "coat-oak": object; "coat-gold": object }; awards: { daily: object }; events: { offer: object; finished: object } }

class Game extends Seam<Save, NamesOf<Manifest>> {
  readonly rack: Rack<Save, "coat", "stars">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "game", save: kind, offers: { chest: { every: EVERY }, revive: {} }, offerEvent: "offer" }, options)
    this.rack = new Rack(this, wardrobe)
  }
  finish(level: number, stars: number): ProblemReason | null {
    this.save.stars[level] = Math.max(this.save.stars[level] ?? 0, stars)
    void this.store()
    this.report("finished", { level, stars })
    this.endRound(stars)
    this.rested()
    return this.offer("chest")
  }
}

const wait = () => Promise.resolve()
async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: wardrobe.skus, ...options })
  const seam = new Game(fake.arcade, { wait })
  await seam.load()
  return { ...fake, seam }
}
const play = (seam: Game, level: number, stars = 3) => {
  seam.beginRound()
  return seam.finish(level, stars)
}
const toOffer = (seam: Game) => {
  for (let i = 0; i < EVERY; i++) play(seam, i, 1)
}
const base = (call: { input: unknown } | undefined) => (call?.input as { base: number } | undefined)?.base

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read and merged in, the choices made before with it", async () => {
  const fake = fakeArcade()
  const old = kind.empty()
  old.stars[0] = 3
  old.coat = "oak"
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Game(fake.arcade, { wait })
  seam.save.stars[1] = 2
  assert.equal(await seam.load(), true)
  assert.deepEqual(seam.save.stars.slice(0, 2), [3, 2])
  assert.equal(seam.save.coat, "oak")
  await seam.store()
  assert.equal(base(fake.of("save.store")[0]), 4)
})

test("nothing is stored before the load answers", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Game(fake.arcade, { wait })
  const loading = seam.load()
  const storing = seam.store()
  await Promise.resolve()
  assert.equal(fake.of("save.store").length, 0)
  assert.equal(seam.canSpend, false, "nor is anything sold")
  release({ ok: true, save: null })
  await loading
  await storing
  assert.equal(fake.of("save.store").length, 1)
})

test("everything a child has comes through save, load, save, and a choice another device made is not undone", async () => {
  const full = { ...kind.empty(), stars: [3, 1, 0, 2, 0, 0, 0, 0], own: ["coat-gold"], gifts: ["coat:oak"], seen: 3, coat: "gold" }
  assert.deepEqual(saveFaults(kind, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Game(arcade, { wait })), full)
  const { seam, answers, stored } = await ready()
  await seam.store()
  answers.store.push({ ok: false, code: "stale", save: { data: full as unknown as Json, revision: 9 } })
  seam.save.stars[2] = 3
  await seam.store()
  assert.deepEqual(stored<Save>(), { ...full, stars: [3, 1, 3, 2, 0, 0, 0, 0] })
})

test("the helper that plays two visits tries a refused store and a failed load, and says what was lost", async () => {
  const full = { ...kind.empty(), stars: [3, 1, 0, 2, 0, 0, 0, 0], own: ["coat-gold"], gifts: ["coat:oak"], seen: 3, coat: "gold" }
  // Two seams that are wrong only when things go wrong.
  class Hasty extends Game {
    override async load(): Promise<boolean> {
      const came = await super.load()
      if (!came) this.save.coat = "oak"
      return came
    }
  }
  const { value, logged } = await quietly(() => twoVisits(full, (arcade) => new Hasty(arcade, { wait })))
  assert.equal(value.coat, "oak", "a choice written over a save that had not come")
  assert.equal(logged, 1)
  const blunt = { ...kind, join: undefined, merge: (mine: Save, theirs: Save) => ({ ...theirs, coat: mine.coat === "gold" ? "plain" : mine.coat }) } as unknown as typeof kind
  class Blunt extends Seam<Save> {
    constructor(arcade: Arcade) {
      super(arcade, { game: "game", save: blunt, offers: {}, offerEvent: null }, { wait })
    }
  }
  assert.equal((await quietly(() => twoVisits(full, (arcade) => new Blunt(arcade)))).value.coat, "plain")
})

test("play asked for before the save has come waits for it, and begins on it, once", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Game(fake.arcade, { wait })
  const began: string[] = []
  const play = (what: string) => seam.startRound(() => began.push(`${what} in ${seam.save.coat}`))
  play("hill")
  const loading = seam.load()
  play("pond")
  await Promise.resolve()
  assert.deepEqual([began, seam.inRound], [[], false])
  release({ ok: true, save: { data: { ...kind.empty(), coat: "oak" } as unknown as Json, revision: 2 } })
  await loading
  assert.deepEqual([began, seam.inRound], [["pond in oak"], true], "the last thing asked for")
  play("moon")
  assert.equal(began.length, 2, "and from now on at once")
})

test("a load that fails still opens play; time up while it waited does not; a round begun without waiting is told of", async () => {
  for (const how of ["fails", "over", "off"] as const) {
    const { arcade, answers, state } = fakeArcade({ saves: how !== "off" })
    if (how === "fails") answers.load.push({ ok: false, code: "unavailable" })
    const seam = new Game(arcade, { wait })
    let began = 0
    seam.startRound(() => (began += 1))
    if (how === "over") state.over = true
    await quietly(() => seam.load())
    assert.equal(began, how === "over" ? 0 : 1, how)
  }
  const seam = new Game(fakeArcade().arcade, { wait })
  assert.equal((await quietly(() => seam.beginRound())).logged, 1)
})

test("a load that fails is logged, and the game plays and stores all the same", async () => {
  for (const how of ["refused", "threw"] as const) {
    const fake = fakeArcade()
    if (how === "refused") fake.answers.load.push({ ok: false, code: "unavailable" })
    else fake.arcade.saves.load = () => Promise.reject(new Error("gone"))
    const seam = new Game(fake.arcade, { wait })
    const { value, logged } = await quietly(() => seam.load())
    assert.equal(value, false)
    assert.equal(logged, 1)
    play(seam, 0)
    await seam.settled()
    assert.equal(fake.stored<Save>()?.stars[0], 3, how)
  }
})

test("a stale store merges the other device's save and tries again; the revision never goes down", async () => {
  const { seam, answers, of, stored } = await ready()
  const theirs = kind.empty()
  theirs.stars[1] = 2
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 7 } }, { ok: true, revision: 3 })
  seam.save.stars[0] = 3
  await seam.store()
  assert.deepEqual(stored<Save>()?.stars.slice(0, 2), [3, 2])
  assert.equal(base(of("save.store")[1]), 7)
  await seam.store()
  assert.equal(base(of("save.store")[2]), 7)
})

test("changes made while a store is on its way go in the next, and only one is on its way", async () => {
  const { seam, of, stored } = await ready()
  void seam.store()
  await Promise.resolve()
  for (let i = 0; i < 5; i++) {
    seam.save.stars[i] = 1
    void seam.store()
  }
  await seam.settled()
  assert.equal(of("save.store").length, 2)
  assert.deepEqual(stored<Save>()?.stars.slice(0, 5), [1, 1, 1, 1, 1])
})

test("a change made at any moment about the end of a store is kept, with nothing stored after it", async () => {
  for (const code of [null, "unavailable"] as const)
    for (let turns = 0; turns < 24; turns++) {
      const { seam, answers, stored } = await ready()
      if (code) answers.store.push({ ok: false, code })
      await quietly(async () => {
        void seam.store()
        for (let i = 0; i < turns; i++) await Promise.resolve()
        seam.save.stars[0] = 3
        void seam.store()
        await seam.settled()
      })
      assert.equal(stored<Save>()?.stars[0], 3, `${turns} turns after a store that ${code ?? "was kept"}`)
    }
})

test("an ordinary change that is not kept is logged and waits for the next", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, new Error("gone"))
  const { logged } = await quietly(async () => {
    await seam.store()
    await seam.store()
  })
  assert.equal(logged, 2)
  assert.equal(of("save.store").length, 2)
})

test("with saves off nothing is loaded or stored, nothing is sold, and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  play(seam, 0)
  await seam.settled()
  assert.equal(of("save.store").length + of("save.load").length, 0)
  assert.equal(seam.canSpend, false)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("something shown once is kept", async () => {
  const { seam, stored } = await ready()
  assert.equal(seam.seen(2), false)
  seam.see(2)
  await seam.settled()
  assert.equal(stored<Save>()?.seen, 2)
  assert.equal(seam.seen(2) && !seam.seen(1), true)
})

test("a change made while a store is failing is sent after it; one that failed itself is not tried for ever", async () => {
  const { seam, arcade, of, stored } = await ready()
  let fail: () => void = () => {}
  const real = arcade.saves.store
  arcade.saves.store = () =>
    new Promise((resolve) => {
      fail = () => resolve({ ok: false, code: "unavailable" })
    })
  const { logged } = await quietly(async () => {
    seam.save.stars[0] = 1
    const storing = seam.store()
    await new Promise((resolve) => setImmediate(resolve))
    // A win, ten seconds into a store that will not be kept.
    seam.save.stars[1] = 3
    void seam.store()
    arcade.saves.store = real
    fail()
    await storing
  })
  assert.equal(logged, 1)
  assert.deepEqual(stored<Save>()?.stars.slice(0, 2), [1, 3])
  assert.equal(of("save.store").length, 1)
})

// ─── Rounds ──────────────────────────────────────────────────────────────────

test("a round is begun once and ended once, with its score", async () => {
  const { seam, of } = await ready()
  seam.endRound(9)
  seam.beginRound()
  seam.beginRound()
  assert.equal(seam.inRound, true)
  seam.finish(0, 2)
  seam.endRound(3)
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [2])
})

test("after time is up no round begins, and nothing is reported, asked, sold or claimed", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  play(seam, 0)
  assert.equal(await seam.askHost("revive"), null)
  assert.equal(await seam.spend("coat-oak"), "unavailable")
  assert.equal((await seam.award("daily")).ok, false)
  assert.equal(seam.rack.wear("coat", "plain"), false)
  for (const m of ["round.begin", "report", "problem.ask", "wallet.spend", "wallet.award"]) assert.equal(of(m).length, 0, m)
})

test("an award is the host's to give: paid, refused or lost, the game hears which", async () => {
  const { seam, answers, arcade } = await ready()
  answers.award.push({ ok: true, amount: 60, balance: 1060 }, { ok: false, code: "repeat" })
  assert.deepEqual(await seam.award("daily"), { ok: true, amount: 60, balance: 1060 })
  assert.deepEqual(await seam.award("daily"), { ok: false, code: "repeat" })
  arcade.wallet.award = () => Promise.reject(new Error("gone"))
  const { value, logged } = await quietly(() => seam.award("daily"))
  assert.deepEqual(value, { ok: false, code: "unavailable" })
  assert.equal(logged, 1)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

test(`an offer comes after every ${EVERY} rests, and only then`, async () => {
  const { seam } = await ready()
  const offers = Array.from({ length: EVERY * 2 }, (_, i) => play(seam, i))
  assert.deepEqual(offers, [null, null, "chest", null, null, "chest"])
  play(seam, 0)
  assert.equal(seam.pending, null, "an offer left on the last card is gone from the next")
})

test("no offer with problems off, in the grace, or after time is up; one that was due still comes later", async () => {
  for (const how of ["off", "grace", "over"] as const) {
    const { seam, state } = await ready({ problems: how !== "off" })
    if (how === "grace") state.grace = true
    play(seam, 0)
    play(seam, 1)
    if (how === "over") state.over = true
    assert.equal(play(seam, 2), null, how)
    assert.equal(seam.canAsk, false, how)
    assert.equal(await seam.askHost("revive"), null, how)
    if (how === "grace") {
      state.grace = false
      assert.equal(play(seam, 3), "chest")
    }
  }
})

test("an offer on the card shows only while it can be taken", async () => {
  const { seam, state } = await ready()
  toOffer(seam)
  assert.equal(seam.onOffer, true)
  state.problems = false
  assert.equal(seam.onOffer, false)
  state.problems = true
  assert.equal(seam.onOffer, true)
  seam.dropOffer()
  assert.equal(seam.onOffer, false)
  assert.equal(await seam.askHost("chest"), null, "not offered, not asked")
})

test("answered, an offer is spent; declined or unavailable, it stays; unavailable is not reported", async () => {
  const { seam, answers, of } = await ready()
  toOffer(seam)
  for (const outcome of ["declined", "unavailable"] as const) {
    answers.ask.push({ outcome, secondsAdded: 0 })
    assert.equal((await seam.askHost("chest"))?.outcome, outcome)
    assert.equal(seam.pending, "chest")
  }
  answers.ask.push({ outcome: "incorrect", secondsAdded: 20 })
  assert.deepEqual(await seam.askHost("chest"), { outcome: "incorrect", secondsAdded: 20 })
  assert.equal(seam.pending, null)
  assert.equal(await seam.askHost("chest"), null, "a spent offer is not asked again")
  const reports = of("report").map((c) => c.input as { name: string; outcome: string }).filter((r) => r.name === "offer")
  assert.deepEqual(reports.map((r) => r.outcome), ["declined", "incorrect"])
})

test("one problem at a time, and one that throws is logged and read as unavailable", async () => {
  const { seam, answers, of } = await ready()
  const first = seam.askHost("revive")
  assert.equal(seam.asking, true)
  assert.equal(await seam.askHost("revive"), null)
  assert.equal((await first)?.outcome, "correct")
  assert.equal(of("problem.ask").length, 1)
  answers.ask.push(new Error("the host went away"))
  const { value, logged } = await quietly(() => seam.askHost("revive"))
  assert.deepEqual(value, { outcome: "unavailable", secondsAdded: 0 })
  assert.equal(logged, 1)
  assert.equal(seam.asking, false)
})

test("a reason the seam was not told of, or offered the wrong way, is a mistake said at once", async () => {
  const { seam } = await ready()
  await assert.rejects(seam.askHost("boost"), /boost/)
  assert.throws(() => seam.offer("revive"), /asked at once/)
})

test("after a problem the game shows what it meant, or goes back as it was; after time is up, neither", async () => {
  const { seam, answers, state } = await ready()
  const shown: string[] = []
  const go = (outcome: Answer["outcome"]) => {
    answers.ask.push({ outcome, secondsAdded: 0 })
    return take(seam, () => seam.askHost("revive"), { meant: (a) => shown.push(a.outcome), back: () => shown.push("back") })
  }
  for (const outcome of ["correct", "incorrect", "declined", "unavailable"] as const) await go(outcome)
  state.problems = false
  await take(seam, () => seam.askHost("revive"), { meant: () => shown.push("meant"), back: () => shown.push("back") })
  assert.deepEqual(shown, ["correct", "incorrect", "back", "back", "back"])
  state.problems = true
  const last = go("correct")
  state.over = true
  await last
  assert.equal(shown.length, 5)
})

/** Counts its rounds over visits. */
const counting = defineSave({ version: 1, fields: { rests: tally(99), own: keys(), seen: flags(), lights: tally() } })
type Counting = SaveOf<typeof counting>
class Lamps extends Seam<Counting> {
  constructor(arcade: Arcade) {
    super(arcade, { game: "lamps", save: counting, offers: { chest: { every: EVERY }, revive: {} }, offerEvent: null, keepRests: true }, { wait })
  }
  relight() {
    return this.askFor("revive", {
      right: () => {
        this.save.lights += 3
        return 3
      },
      wrong: () => 0,
    })
  }
}

test("what a right answer gives is given and stored on the answer, and time running out under the card keeps it", async () => {
  const { arcade, answers, state, stored } = fakeArcade()
  const seam = new Lamps(arcade)
  await seam.load()
  const shown: (number | null)[] = []
  // Time is up before the game could even draw the card.
  arcade.problems.ask = async () => {
    state.over = true
    return { outcome: "correct", secondsAdded: 0 }
  }
  await take(seam, () => seam.relight(), { meant: (a) => shown.push(a.given), back: () => shown.push(null) })
  await seam.settled()
  assert.deepEqual(shown, [])
  assert.equal(stored<Counting>()?.lights, 3)
  assert.equal(answers.ask.length, 0)
})

test("a wrong answer does what a wrong one does, and one declined does nothing", async () => {
  const { arcade, answers, of } = fakeArcade()
  const seam = new Lamps(arcade)
  await seam.load()
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 }, { outcome: "declined", secondsAdded: 0 })
  assert.equal((await seam.relight())?.given, 0)
  await seam.settled()
  const stores = of("save.store").length
  assert.equal((await seam.relight())?.given, null)
  assert.equal(of("save.store").length, stores)
  assert.equal(seam.save.lights, 0)
})

test("rounds toward an offer add up over visits, one a day; shown and not taken it is still there tomorrow", async () => {
  let data = counting.empty()
  const day = async (play: (seam: Lamps) => Promise<void> | void) => {
    const { arcade, answers, stored } = fakeArcade()
    answers.load.push({ ok: true, save: { data: data as unknown as Json, revision: 1 } })
    const seam = new Lamps(arcade)
    await seam.load()
    await play(seam)
    await seam.settled()
    data = stored<Counting>() ?? data
  }
  const offers: (string | null)[] = []
  const round = (seam: Lamps) => {
    seam.rested()
    offers.push(seam.offer("chest"))
  }
  for (let i = 0; i < EVERY + 1; i++) await day(round)
  assert.deepEqual(offers, [null, null, "chest", "chest"])
  await day(async (seam) => {
    round(seam)
    await seam.askFor("chest", { right: () => 1, wrong: () => 0 })
  })
  await day(round)
  assert.equal(offers.at(-1), null)
  assert.throws(() => new Seam(fakeArcade().arcade, { game: "g", save: kind, offers: {}, offerEvent: null, keepRests: true }), /rests/)
})

/** A win that changes the save and does nothing else: whatever stores it is `win`. */
const bare = (seam: Game) => () => {
  seam.save.stars[0] = 3
}

test("a win is stored by win itself, and is with the host before the screen says it", async () => {
  const { seam, stored, of } = await ready()
  const told: string[] = []
  const store = seam.store.bind(seam)
  seam.store = () => {
    told.push(`stored ${seam.save.stars[0]}`)
    return store()
  }
  seam.win(bare(seam), () => told.push("shown"))
  assert.deepEqual(told, ["stored 3", "shown"])
  await seam.settled()
  assert.equal(of("save.store").length, 1)
  assert.equal(stored<Save>()?.stars[0], 3)
})

test("a win whose showing breaks, or that ends the visit, is kept all the same, and the end card has the screen", async () => {
  for (const how of ["breaks", "ends"] as const) {
    const { seam, state, stored } = await ready()
    const keep = () => {
      bare(seam)()
      if (how === "ends") state.over = true
    }
    const show = () => {
      if (how === "breaks") throw new Error("no picture")
      assert.fail("the end card has the screen")
    }
    if (how === "breaks") assert.throws(() => seam.win(keep, show), /no picture/)
    else seam.win(keep, show)
    await seam.settled()
    assert.equal(stored<Save>()?.stars[0], 3, how)
  }
})

test("a box opened: the round count spent and the gift given are in the same store, whatever comes of the page after it", async () => {
  for (const outcome of ["correct", "incorrect"] as const) {
    const { arcade, answers, of } = fakeArcade()
    const seam = new Lamps(arcade)
    await seam.load()
    for (let i = 0; i < EVERY; i++) seam.rested()
    seam.offer("chest")
    await seam.settled()
    const before = of("save.store").length
    answers.ask.push({ outcome, secondsAdded: 0 })
    await seam.askFor("chest", {
      right: () => {
        seam.save.lights += 1
      },
      wrong: () => {
        seam.save.seen = 1
      },
    })
    await seam.settled()
    const first = (of("save.store")[before] as { input: { data: Counting } }).input.data
    assert.deepEqual([first.rests, first.lights, first.seen], outcome === "correct" ? [0, 1, 0] : [0, 0, 1], outcome)
  }
})

// ─── Money and looks ─────────────────────────────────────────────────────────

const coat = (seam: Game, id: string) => seam.rack.shop("coat").find((e) => e.item.id === id)

test("a price shows only where it can be paid; a buy spends through the host and puts it on", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  state.owned = []
  assert.equal(coat(seam, "plain")?.action, "wear")
  assert.deepEqual([coat(seam, "oak")?.price, coat(seam, "oak")?.action], [100, "buy"])
  assert.equal(await seam.rack.buy("coat", "oak"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["coat-oak"])
  assert.equal(seam.rack.wearing("coat"), "oak")
  assert.deepEqual([coat(seam, "gold")?.price, coat(seam, "gold")?.action], [100, null], "50 left: a price, not a buy")
  assert.equal(await seam.rack.buy("coat", "gold"), null)
})

test("nothing is sold on a save that is not known to be the child's: a load that failed is tried again, and what they own is not sold twice", async () => {
  const fake = fakeArcade({ skus: wardrobe.skus })
  const theirs = { ...kind.empty(), own: ["coat-oak"], coat: "oak" }
  const no: LoadResult = { ok: false, code: "unavailable" }
  fake.answers.load.push(no, no, { ok: true, save: { data: theirs as unknown as Json, revision: 5 } })
  const goOn: (() => void)[] = []
  const seam = new Game(fake.arcade, { wait: () => new Promise((resolve) => goOn.push(resolve)) })
  let drawn = 0
  wireHost(fake.arcade, seam, { settings: () => {}, timeUp: () => {}, wallet: () => (drawn += 1) }, page().el)
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  await quietly(() => seam.load())
  assert.equal(seam.isLoaded, true, "play is open")
  const shut = async () => {
    assert.equal(seam.canSpend, false)
    assert.equal(coat(seam, "oak")?.price, null)
    assert.equal(await seam.rack.buy("coat", "oak"), null)
    assert.equal(await seam.spend("coat-oak"), "unavailable")
  }
  await shut()
  goOn.shift()?.()
  await tick()
  await shut()
  goOn.shift()?.()
  await tick()
  assert.equal(coat(seam, "oak")?.have, true)
  assert.equal(coat(seam, "gold")?.action, "buy", "and now the shop is open")
  assert.equal(drawn, 1, "the screen was told")
  assert.equal(fake.of("wallet.spend").length, 0)
})

test("a store that finds the child's save after a failed load opens the shop on it", async () => {
  const fake = fakeArcade({ skus: wardrobe.skus })
  fake.answers.load.push({ ok: false, code: "unavailable" })
  fake.answers.store.push({ ok: false, code: "stale", save: { data: { ...kind.empty(), own: ["coat-oak"] } as unknown as Json, revision: 5 } })
  const seam = new Game(fake.arcade, { wait: () => new Promise(() => {}) })
  await quietly(() => seam.load())
  play(seam, 0)
  await seam.settled()
  assert.deepEqual([seam.canSpend, coat(seam, "oak")?.have], [true, true])
  assert.deepEqual(fake.stored<Save>()?.own, ["coat-oak"])
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own.push("coat-gold")
  assert.equal(coat(seam, "gold")?.have, true, "with no record, the save's word")
  state.owned = []
  assert.equal(coat(seam, "gold")?.have, false)
  state.owned = ["coat-gold"]
  assert.equal(coat(seam, "gold")?.have, true)
})

test("where the host keeps no record, a purchase is stored until kept, and nothing is sold meanwhile", async () => {
  const { seam, answers, of, stored } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, new Error("gone"), { ok: false, code: "unavailable" })
  const { value } = await quietly(async () => {
    const bought = await seam.rack.buy("coat", "oak")
    assert.equal(coat(seam, "gold")?.price, null)
    await seam.settled()
    return bought
  })
  assert.equal(value, "bought")
  assert.ok(of("save.store").length >= 4)
  assert.deepEqual(stored<Save>()?.own, ["coat-oak"])
  assert.equal(coat(seam, "gold")?.action, "buy")
})

test("one spend at a time; one declined or lost changes nothing", async () => {
  const { seam, answers, of } = await ready()
  const first = seam.rack.buy("coat", "oak")
  assert.equal(await seam.rack.buy("coat", "gold"), null)
  await first
  await seam.settled()
  answers.spend.push({ ok: false, code: "declined" }, new Error("gone"))
  assert.equal(await seam.rack.buy("coat", "gold"), "declined")
  const { value } = await quietly(() => seam.rack.buy("coat", "gold"))
  assert.equal(value, "unavailable")
  assert.deepEqual(seam.save.own, ["coat-oak"])
  assert.equal(seam.rack.wearing("coat"), "oak")
  assert.equal(of("wallet.spend").length, 3)
})

test("what is not had cannot be worn, and a look no longer had falls back to the first", async () => {
  const { seam } = await ready({ wallet: false })
  assert.equal(seam.rack.wear("coat", "gold"), false)
  assert.equal(seam.rack.wear("coat", "nothing"), false)
  seam.save.coat = "gold"
  assert.equal(seam.rack.wearing("coat"), "plain")
  seam.save.stars.fill(3)
  assert.equal(seam.rack.wearing("coat"), "gold", "earned by play, with no wallet at all")
})

test("a gift is the next look not had, put on at once and kept; with none left, null", async () => {
  const { seam, stored } = await ready()
  assert.equal(seam.rack.gift()?.id, "oak")
  assert.equal(seam.rack.wearing("coat"), "oak")
  await seam.settled()
  assert.deepEqual(stored<Save>()?.gifts, ["coat:oak"])
  assert.equal(seam.rack.gift()?.id, "gold")
  assert.equal(seam.rack.gift(), null)
})

// ─── The host's events ───────────────────────────────────────────────────────

/** Enough of an element for the attributes. */
function page() {
  const attributes = new Map<string, string>()
  return {
    attributes,
    el: {
      setAttribute: (k: string, v: string) => attributes.set(k, v),
      removeAttribute: (k: string) => attributes.delete(k),
      toggleAttribute: (k: string, on: boolean) => (on ? attributes.set(k, "") : attributes.delete(k)),
    } as unknown as HTMLElement,
  }
}

test("the document wears the settings and the pause", async () => {
  const { seam, arcade, state, emit } = await ready()
  const { el, attributes } = page()
  let settings = 0
  wireHost(arcade, seam, { settings: () => (settings += 1), timeUp: () => {} }, el)
  assert.deepEqual(Object.fromEntries(attributes), { "data-scheme": "dark" })
  state.settings = { ...state.settings, reducedMotion: true, scheme: "light" }
  emit("settings", state.settings)
  emit("pause")
  assert.deepEqual(Object.fromEntries(attributes), { "data-scheme": "light", "data-calm": "", "data-paused": "" })
  assert.equal(settings, 1)
  emit("resume")
  assert.equal(attributes.has("data-paused"), false)
})

test("the grace is told once each time, when it can be; a purchase elsewhere is told as money", async () => {
  const { seam, arcade, state, emit } = await ready()
  const told: string[] = []
  let busy = true
  const grace = () => {
    if (!busy) told.push("grace")
    return !busy
  }
  wireHost(arcade, seam, { settings: () => {}, timeUp: () => {}, grace, wallet: () => told.push("wallet"), warning: (s) => told.push(String(s)), problems: () => told.push("problems") }, page().el)
  const tick = (on: boolean) => {
    state.grace = on
    emit("clock", arcade.clock)
  }
  tick(true)
  busy = false
  for (const on of [true, true, false, true]) tick(on)
  emit("owned", { skus: [], known: true })
  emit("warning", 60)
  emit("problems", { available: false, remaining: null })
  assert.deepEqual(told, ["grace", "grace", "wallet", "60", "problems"])
})

test("time up: the game ends its round with its score; one it forgot, or threw over, is ended for it", async () => {
  for (const how of ["scores", "forgets", "throws"] as const) {
    const { seam, arcade, of, emit } = await ready()
    toOffer(seam)
    wireHost(arcade, seam, {
      settings: () => {},
      timeUp: () => {
        if (how === "scores") seam.endRound(7)
        if (how === "throws") throw new Error("no")
      },
    }, page().el)
    seam.beginRound()
    if (how === "throws") assert.throws(() => emit("time-up"))
    else emit("time-up")
    assert.equal(of("round.end").at(-1)?.input, how === "scores" ? 7 : 0, how)
    assert.equal(of("round.begin").length, of("round.end").length)
    assert.equal(seam.pending, null)
  }
})

// ─── All four settings ───────────────────────────────────────────────────────

for (const wallet of [true, false]) {
  for (const problems of [true, false]) {
    test(`a visit plays whole with points ${wallet ? "on" : "off"} and problems ${problems ? "on" : "off"}`, async () => {
      const { seam, of, state } = await ready({ wallet, problems })
      state.owned = wallet ? [] : null
      const offers = Array.from({ length: 6 }, (_, i) => play(seam, i))
      assert.equal(offers.filter(Boolean).length, problems ? 2 : 0)
      assert.equal((await seam.askHost("chest"))?.outcome, problems ? "correct" : undefined)
      assert.equal(coat(seam, "gold")?.price !== null, wallet)
      assert.equal(await seam.rack.buy("coat", "gold"), wallet ? "bought" : null)
      await seam.settled()
      assert.equal(of("round.begin").length, of("round.end").length)
      assert.equal(of("problem.ask").length, problems ? 1 : 0)
      assert.equal(of("wallet.spend").length, wallet ? 1 : 0)
      assert.equal(seam.save.stars[5], 3, "play is kept either way")
      assert.equal(coat(seam, "oak")?.have, true, "and earns its looks")
    })
  }
}
