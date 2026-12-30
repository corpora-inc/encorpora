// The seam with the kit, against a fake Arcade: the save, rounds, offers in
// each outcome, the harvest run, and the wardrobe's shop, in each of the
// four ways an adult can set points and problems.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import type { AnimalId } from "../core/animals.ts"
import { type Facts, JARS } from "../core/jars.ts"
import { PACK } from "../core/puzzles.ts"
import { emptySave, goldRibbons, readSave, type SaveData, WON, WON_ALONE, WON_SECOND } from "../save.ts"
import { GIFT_ORDER, SHELVES, SKUS } from "../wardrobe.ts"
import { Match } from "./match.ts"
import { BASKET_EVERY, Seam } from "./seam.ts"

type Call = { method: string; input: unknown }

/** An Arcade that records what it was asked and answers as told. */
function fakeArcade(options: { wallet?: boolean; problems?: boolean; saves?: boolean; balance?: number } = {}) {
  const calls: Call[] = []
  const listeners = new Map<string, ((data: unknown) => void)[]>()
  const state = {
    over: false,
    grace: false,
    balance: options.wallet === false ? null : (options.balance ?? 1000),
    problems: options.problems ?? true,
    saves: options.saves ?? true,
    owned: null as string[] | null,
  }
  const prices: Record<string, number> = {}
  for (const sku of SKUS) prices[sku] = 100
  const answers = { load: [] as LoadResult[], store: [] as StoreResult[], spend: [] as SpendResult[], ask: [] as (ProblemResult | Error)[] }
  let revision = 0
  const arcade: Arcade = {
    game: "plumrow",
    settings: { sound: false, reducedMotion: false, scheme: "dark", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: true },
    avatar: null,
    get clock() {
      return { remaining: 100, rate: 1, grace: state.grace }
    },
    paused: false,
    get over() {
      return state.over
    },
    on<K extends keyof ArcadeEvents>(event: K, listener: (data: ArcadeEvents[K]) => void) {
      const list = listeners.get(event) ?? []
      list.push(listener as (data: unknown) => void)
      listeners.set(event, list)
      return () => {}
    },
    round: {
      begin: () => calls.push({ method: "round.begin", input: null }),
      end: (score) => calls.push({ method: "round.end", input: score }),
    },
    problems: {
      get available() {
        return state.problems && !state.over
      },
      remaining: null,
      ask: async (reason) => {
        calls.push({ method: "problem.ask", input: reason })
        const answer = answers.ask.shift() ?? { outcome: "correct", secondsAdded: 30 }
        if (answer instanceof Error) throw answer
        return answer
      },
    },
    wallet: {
      get balance() {
        return state.balance
      },
      price: (sku) => (state.balance === null ? null : (prices[sku] ?? null)),
      get owned() {
        return state.owned ?? []
      },
      get ownedKnown() {
        return state.owned !== null
      },
      spend: async (sku) => {
        calls.push({ method: "wallet.spend", input: sku })
        const answer = answers.spend.shift() ?? ({ ok: true, balance: (state.balance ?? 0) - (prices[sku] ?? 0) } as SpendResult)
        if (answer.ok) {
          state.balance = answer.balance
          if (state.owned && !state.owned.includes(sku)) state.owned.push(sku)
        }
        return answer
      },
      award: async () => ({ ok: false, code: "unavailable" }),
    },
    saves: {
      get available() {
        return state.saves
      },
      load: async () => {
        calls.push({ method: "save.load", input: null })
        return answers.load.shift() ?? { ok: true, save: null }
      },
      store: async (data: Json, base: number) => {
        calls.push({ method: "save.store", input: { data: JSON.parse(JSON.stringify(data)), base } })
        const answer = answers.store.shift()
        if (answer) {
          if (answer.ok) revision = answer.revision
          return answer
        }
        revision += 1
        return { ok: true, revision }
      },
    },
    report: (name, fields) => calls.push({ method: "report", input: { name, ...fields } }),
    rooms: { scopes: [], join: async () => null },
    end: (reason) => calls.push({ method: "end", input: reason }),
    loop: () => () => {},
    audio: () => null,
  }
  const of = (method: string) => calls.filter((c) => c.method === method)
  return { arcade, calls, of, state, answers }
}

async function ready(options: Parameters<typeof fakeArcade>[0] = {}) {
  const fake = fakeArcade(options)
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  return { ...fake, seam }
}

const facts = (over: Partial<Facts> = {}): Facts => ({
  who: "nodkin", twist: "classic", won: true, shared: false, dirs: [1], rows: 1, longest: 4, mine: 8, total: 15, second: false, helped: true,
  close: false, trap: false, pulled: false, dewdrop: false, floor: false, top: false, corner: false, winsOver: 1, ...over,
})
const lost = (over: Partial<Facts> = {}) => facts({ won: false, dirs: [], rows: 0, longest: 0, ...over })
const lastStored = (of: (m: string) => Call[]) => (of("save.store").at(-1)?.input as { data: SaveData } | undefined)?.data

/** Silence the logs a test means to cause, and count them. */
async function quietly<T>(run: () => Promise<T>): Promise<{ value: T; logged: number }> {
  const before = { error: console.error, warn: console.warn }
  let logged = 0
  console.error = () => {
    logged += 1
  }
  console.warn = () => {
    logged += 1
  }
  try {
    return { value: await run(), logged }
  } finally {
    console.error = before.error
    console.warn = before.warn
  }
}

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read and merged in", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  old.animals.nodkin.b = WON
  old.fruit = "apple"
  old.jars[2] = 5
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  seam.save.animals.nodkin.b = WON_ALONE
  assert.equal(await seam.load(), true)
  assert.equal(seam.save.animals.nodkin.b, WON | WON_ALONE)
  assert.equal(seam.save.jars[2], 5)
  await seam.store()
  assert.equal((fake.of("save.store")[0]?.input as { base: number } | undefined)?.base, 4)
})

test("what the child chose last visit is still chosen, unless they chose anew before the load", async () => {
  const kept = { ...emptySave(), gifts: ["orchard:frost", "fruit:apple", "trellis:birch"], orchard: "frost", fruit: "apple", trellis: "birch", ladybirds: false, start: "you" as const }
  const { arcade, answers } = fakeArcade()
  const load = () => answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 4 } } as LoadResult)
  load()
  const seam = new Seam(arcade)
  await seam.load()
  assert.deepEqual([seam.wearing("orchard"), seam.wearing("fruit"), seam.wearing("trellis"), seam.save.ladybirds, seam.save.start], ["frost", "apple", "birch", false, "you"])
  load()
  const quick = new Seam(arcade)
  const loading = quick.load()
  quick.save.start = "them"
  await loading
  assert.equal(quick.save.start, "them")
  assert.equal(quick.wearing("orchard"), "frost")
})

test("nothing is stored before the load answers", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  const loading = seam.load()
  const storing = seam.store()
  await Promise.resolve()
  assert.equal(fake.of("save.store").length, 0)
  release({ ok: true, save: null })
  await loading
  await storing
  assert.equal(fake.of("save.store").length, 1)
})

test("a stale store merges the other device's save and tries again", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave()
  theirs.animals.pipwick.b = WON
  theirs.solved = `011${theirs.solved.slice(3)}`
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 7 } })
  seam.save.animals.nodkin.b = WON
  seam.save.solved = `100${seam.save.solved.slice(3)}`
  await seam.store()
  const stored = of("save.store")
  assert.equal(stored.length, 2)
  const kept = lastStored(of)
  assert.equal(kept?.animals.nodkin.b, WON)
  assert.equal(kept?.animals.pipwick.b, WON)
  assert.equal(kept?.solved.slice(0, 4), "1110")
  assert.equal((stored[1]?.input as { base: number } | undefined)?.base, 7)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  seam.beginRound()
  seam.finishGame(facts(), "game")
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.equal(of("save.load").length, 0)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("a game in progress is kept in the save, and a finished one is cleared", async () => {
  const { seam, of } = await ready()
  seam.keepResume({ mode: "game", who: "mumble", twist: "cones", seed: 9, side: 1, moves: [3, 3], helped: false, revived: false })
  await seam.settled()
  const kept = readSave(JSON.parse(JSON.stringify(lastStored(of))))
  assert.deepEqual(kept.resume, { mode: "game", who: "mumble", twist: "cones", seed: 9, side: 1, moves: [3, 3], helped: false, revived: false })
  seam.beginRound()
  seam.finishGame(facts(), "game")
  await seam.settled()
  assert.equal(lastStored(of)?.resume, null)
})

// ─── Rounds ──────────────────────────────────────────────────────────────────

test("a game is one round: begun once, ended with its score, reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.beginRound()
  seam.finishGame(facts({ total: 21 }), "game")
  seam.beginRound()
  seam.finishGame(lost({ shared: true }), "game")
  seam.beginRound()
  seam.finishGame(lost(), "game")
  assert.equal(of("round.begin").length, 3)
  assert.deepEqual(of("round.end").map((c) => c.input), [3, 1, 0])
  assert.deepEqual(of("report")[0]?.input, { name: "game", who: "nodkin", twist: "classic", result: "won", moves: 21 })
  assert.deepEqual(seam.save.animals.nodkin, { b: WON, w: 1, l: 1, s: 1, r: 1 })
})

test("blossoms: a win, a win going second, a win with no help; each once, only in the plain game", async () => {
  const { seam } = await ready()
  assert.equal(seam.finishGame(facts(), "game").blossoms, WON)
  assert.equal(seam.finishGame(facts(), "game").blossoms, 0)
  assert.equal(seam.finishGame(facts({ second: true, helped: false }), "game").blossoms, WON_SECOND | WON_ALONE)
  assert.equal(seam.finishGame(facts({ who: "pipwick", twist: "cones" }), "game").blossoms, 0)
  assert.equal(seam.save.twists.cones, 2)
  assert.equal(seam.finishGame(facts({ who: "mumble", twist: "cones" }), "game").ribbon, "cones")
  assert.equal(seam.finishGame(facts({ who: "mumble", twist: "cones" }), "game").ribbon, null)
  let lids = 0
  for (let i = 0; i < 12; i++) lids += seam.finishGame(facts(), "game").gold.length
  assert.equal(lids, 1)
})

test("news: the next animal, a twist, the run, a look and new jars are said once", async () => {
  const { seam } = await ready()
  const one = seam.finishGame(facts({ who: "nodkin" }), "game")
  assert.equal(one.met, "pipwick")
  assert.equal(one.twist, null)
  assert.deepEqual(one.jars, [JARS.findIndex((j) => j.id === "level")])
  const two = seam.finishGame(facts({ who: "pipwick" }), "game")
  assert.equal(two.twist, "cones")
  assert.deepEqual(two.jars, [])
  const three = seam.finishGame(facts({ who: "mumble", dirs: [2], second: true, helped: false }), "game")
  assert.equal(three.runOpened, true)
  assert.equal(three.twist, "pull")
  assert.ok(three.looks.length > 0)
  assert.equal(seam.finishGame(facts({ who: "mumble" }), "game").met, null)
})

test("every tenth puzzle past the pack hangs a lantern", async () => {
  const { seam } = await ready()
  const hung = Array.from({ length: 20 }, (_, i) => seam.finishPuzzle(PACK.length + i, "win", 1).lantern)
  assert.deepEqual(hung.flatMap((x, i) => (x ? [i + 1] : [])), [10, 20])
  assert.equal(seam.save.lanterns, 2)
  assert.equal(seam.finishPuzzle(PACK.length + 19, "win", 1).lantern, false, "not twice for one puzzle")
})

test("the run goes on with each win, keeps its best, and reports its length when it ends", async () => {
  const { seam, of } = await ready()
  seam.startRun(77)
  assert.equal(seam.finishGame(facts(), "run").best, true)
  assert.equal(seam.finishGame(facts({ won: false, shared: true }), "run").best, true)
  assert.equal(seam.save.animals.nodkin.b, 0, "the run gives no blossoms")
  seam.finishGame(lost(), "run")
  assert.equal(seam.endRun(), 2)
  assert.equal(seam.endRun(), 0)
  assert.equal(seam.save.run.best, 2)
  assert.deepEqual(of("report").filter((c) => (c.input as { name: string }).name === "run").map((c) => c.input), [{ name: "run", length: 2 }])
})

test("puzzles: solved ones are kept, past the pack they count on, and the day's one once a day", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.finishPuzzle(4, "win", 2)
  assert.equal(seam.save.solved[4], "1")
  seam.finishPuzzle(PACK.length, "win", 1)
  seam.finishPuzzle(PACK.length, "win", 1)
  assert.equal(seam.save.more, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [1])
  seam.finishDaily("2027-04-01", 1)
  seam.finishDaily("2027-04-01", 1)
  seam.finishDaily("2027-04-02", 3)
  assert.deepEqual(seam.save.daily, { date: "2027-04-02", streak: 2, days: 2 })
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  seam.beginRound()
  seam.finishGame(facts(), "game")
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("report").length, 0)
  assert.equal(seam.offerAfter(), null)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

const play = (seam: Seam, who: AnimalId = "nodkin") => {
  seam.beginRound()
  seam.finishGame(facts({ who }), "game")
  return seam.offerAfter()
}

test(`a picnic basket is offered after every ${BASKET_EVERY} games, and only then`, async () => {
  const { seam } = await ready()
  const offers: (string | null)[] = []
  for (let i = 0; i < BASKET_EVERY * 2; i++) offers.push(play(seam))
  assert.deepEqual(offers, [null, null, "chest", null, null, "chest"])
})

test("no offer with problems off, in grace, or after time is up", async () => {
  for (const setup of ["off", "grace", "over"] as const) {
    const { seam, state } = await ready({ problems: setup !== "off" })
    if (setup === "grace") state.grace = true
    for (let i = 0; i < BASKET_EVERY - 1; i++) play(seam)
    if (setup === "over") state.over = true
    assert.equal(play(seam), null, setup)
    assert.equal(seam.canRevive(false), false, setup)
    assert.equal(await seam.ask("revive"), null, setup)
  }
})

test("a basket solved gives the next look, leaves on what the child chose, and says time was added", async () => {
  const { seam, of } = await ready()
  for (let i = 0; i < BASKET_EVERY; i++) play(seam)
  const chosen = SHELVES.map((s) => seam.wearing(s))
  const answer = await seam.ask("chest")
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.secondsAdded, 30)
  assert.ok(answer?.gift)
  assert.equal(seam.pending, null)
  assert.ok(seam.save.gifts.includes(`${answer.gift.shelf}:${answer.gift.id}`))
  assert.deepEqual(SHELVES.map((s) => seam.wearing(s)), chosen)
  assert.equal(seam.wear(answer.gift.shelf, answer.gift.id), true, "and it can be put on there and then")
  assert.equal(seam.wearing(answer.gift.shelf), answer.gift.id)
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
})

test("a basket with every look given holds a lantern", async () => {
  const { seam } = await ready()
  seam.save.gifts.push(...GIFT_ORDER)
  for (let i = 0; i < BASKET_EVERY; i++) play(seam)
  const answer = await seam.ask("chest")
  assert.equal(answer?.gift, null)
  assert.equal(answer?.lantern, true)
  assert.equal(seam.save.lanterns, 1)
})

test("a basket missed is spent with no gift; declined or unavailable it stays on offer", async () => {
  const { seam, answers, of } = await ready()
  for (let i = 0; i < BASKET_EVERY; i++) play(seam)
  answers.ask.push({ outcome: "declined", secondsAdded: 0 })
  assert.equal((await seam.ask("chest"))?.outcome, "declined")
  assert.equal(seam.pending, "chest")
  answers.ask.push({ outcome: "unavailable", secondsAdded: 0 })
  assert.equal((await seam.ask("chest"))?.outcome, "unavailable")
  assert.equal(seam.pending, "chest")
  answers.ask.push({ outcome: "incorrect", secondsAdded: 20 })
  const missed = await seam.ask("chest")
  assert.equal(missed?.outcome, "incorrect")
  assert.equal(missed?.secondsAdded, 20)
  assert.equal(missed?.gift, null)
  assert.equal(seam.pending, null)
  assert.equal(await seam.ask("chest"), null, "a spent basket is not asked again")
  assert.deepEqual(
    of("report").filter((c) => (c.input as { name: string }).name === "offer").map((c) => (c.input as { outcome: string }).outcome),
    ["declined", "incorrect"],
    "unavailable is not reported",
  )
})

test("a second chance is offered once a game, every outcome comes back, and the loss is taken back", async () => {
  const { seam, answers } = await ready()
  assert.equal(seam.canRevive(false), true)
  assert.equal(seam.canRevive(true), false)
  for (const outcome of ["correct", "incorrect", "declined", "unavailable"] as const) {
    answers.ask.push({ outcome, secondsAdded: outcome === "correct" ? 30 : 0 })
    const answer = await seam.ask("revive")
    assert.equal(answer?.outcome, outcome)
    assert.equal(answer?.secondsAdded, outcome === "correct" ? 30 : 0)
  }
  seam.finishGame(lost(), "game")
  seam.takeBackLoss("nodkin")
  assert.deepEqual(seam.save.animals.nodkin, { b: 0, w: 0, l: 0, s: 0, r: 0 })
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, answers } = await ready()
  answers.ask.push(new Error("the host went away"))
  const { value, logged } = await quietly(() => seam.ask("revive"))
  assert.equal(value?.outcome, "unavailable")
  assert.equal(logged, 1)
})

// ─── The shop ────────────────────────────────────────────────────────────────

test("a price shows only where it can be paid; a buy spends through the host and wears it", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  state.owned = []
  const shelf = seam.shop("fruit")
  const candy = shelf.find((e) => e.item.id === "apple")
  assert.equal(shelf.find((e) => e.item.id === "plum")?.action, "wear")
  assert.equal(candy?.price, 100)
  assert.equal(candy?.action, "buy")
  assert.equal(await seam.buy("fruit", "apple"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["fruit-apple"])
  assert.equal(seam.wearing("fruit"), "apple")
  assert.equal(seam.shop("fruit").find((e) => e.item.id === "lantern")?.action, null, "50 points left: the lanterns show their price, not a buy")
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own.push("fruit-lantern")
  state.owned = []
  assert.equal(seam.shop("fruit").find((e) => e.item.id === "lantern")?.have, false)
  state.owned = ["fruit-lantern"]
  assert.equal(seam.shop("fruit").find((e) => e.item.id === "lantern")?.have, true)
})

test("where the host keeps no record, a buy is stored until kept, and no spend is offered meanwhile", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  const { value } = await quietly(async () => {
    const bought = await seam.buy("trellis", "copper")
    assert.equal(seam.shop("trellis").every((e) => e.action !== "buy"), true, "no spend while a purchase is unkept")
    await seam.settled()
    return bought
  })
  assert.equal(value, "bought")
  assert.ok(of("save.store").length >= 3)
  assert.ok(lastStored(of)?.own.includes("trellis-copper"))
  assert.equal(seam.shop("trellis").some((e) => e.action === "buy"), true)
})

test("with the wallet off there are no prices and no buying; play still earns everything", async () => {
  const { seam, of } = await ready({ wallet: false })
  for (const shelf of ["fruit", "trellis", "orchard"] as const) assert.ok(seam.shop(shelf).every((e) => e.price === null && e.action !== "buy"))
  assert.equal(await seam.buy("fruit", "apple"), null)
  assert.equal(of("wallet.spend").length, 0)
  for (const id of ["nodkin", "pipwick"] as const) seam.save.animals[id].b = 7
  assert.equal(seam.wear("fruit", "apple"), true)
})

test("a declined spend changes nothing", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("orchard", "frost"), "declined")
  assert.equal(seam.wearing("orchard"), "morning")
  assert.deepEqual(seam.save.own, [])
})

test("wearing something not had is refused", async () => {
  const { seam } = await ready()
  assert.equal(seam.wear("fruit", "lantern"), false)
  assert.equal(seam.wear("fruit", "nothing"), false)
  seam.save.fruit = "lantern"
  assert.equal(seam.wearing("fruit"), "plum", "a worn item no longer had falls back")
})

// ─── All four settings ───────────────────────────────────────────────────────

for (const wallet of [true, false]) {
  for (const problems of [true, false]) {
    test(`a session plays whole with points ${wallet ? "on" : "off"} and problems ${problems ? "on" : "off"}`, async () => {
      const { seam, of, state } = await ready({ wallet, problems })
      state.owned = wallet ? [] : null
      const offers: (string | null)[] = []
      for (let i = 0; i < 6; i++) offers.push(play(seam))
      assert.deepEqual(offers.filter(Boolean).length, problems ? 2 : 0)
      if (problems) assert.equal((await seam.ask("chest"))?.outcome, "correct")
      else assert.equal(await seam.ask("chest"), null)
      assert.equal(seam.canRevive(false), problems)
      seam.beginRound()
      seam.finishPuzzle(0, "win", 1)
      const prices = seam.shop("orchard").filter((e) => e.price !== null)
      assert.equal(prices.length > 0, wallet)
      if (wallet) assert.equal(await seam.buy("orchard", "frost"), "bought")
      await seam.settled()
      assert.equal(of("round.begin").length, of("round.end").length)
      assert.equal(of("problem.ask").length, problems ? 1 : 0)
      assert.equal(of("wallet.spend").length, wallet ? 1 : 0)
      assert.equal(seam.save.animals.nodkin.w, 6, "play is kept either way")
    })
  }
}

test("a harvest game waits while another is played: it is not got out of", () => {
  const { arcade } = fakeArcade()
  const seam = new Seam(arcade, { wait: () => Promise.resolve() })
  const run = { mode: "run", who: "mumble", twist: "classic", seed: 9, side: 1, moves: [3, 3], helped: false, revived: false } as const
  seam.keepResume({ ...run, moves: [...run.moves] })
  seam.keepResume({ mode: "game", who: "nodkin", twist: "classic", seed: 2, side: 0, moves: [1], helped: false, revived: false })
  assert.equal(seam.save.held?.mode, "run")
  assert.equal(readSave(JSON.parse(JSON.stringify(seam.save))).held?.who, "mumble")
  seam.keepResume(null)
  assert.equal(seam.save.held?.who, "mumble", "still there when the other game is over")
  assert.equal(readSave({ v: 1 }).held, null, "an older save has none")
})

test("every tenth of today's puzzles hangs a lantern, days in a row or not, and once a day", () => {
  const { arcade } = fakeArcade()
  const seam = new Seam(arcade, { wait: () => Promise.resolve() })
  const lit = Array.from({ length: 20 }, (_, i) => seam.finishDaily(`2030-0${1 + (i % 9)}-${10 + i}`, 1).lantern)
  assert.deepEqual(lit.flatMap((l, i) => (l ? [i + 1] : [])), [10, 20])
  assert.equal(seam.finishDaily("2030-02-29", 1).lantern, false, "the same day again gives nothing")
  assert.equal(seam.save.lanterns, 2)
})

test("a loss taken back leaves nothing to farm: the save is as if that game had not ended", async () => {
  const { seam } = await ready()
  const same = () => JSON.stringify({ ...seam.save, resume: null })
  const before = same()
  for (let i = 0; i < 10; i++) {
    seam.beginRound()
    seam.finishGame(lost(), "game")
    seam.takeBackLoss("nodkin")
  }
  assert.equal(same(), before)
  assert.equal(seam.offerAfter(), null, "and no basket comes of it")
})

/** The child comes back another day: whatever the host kept is read by a new visit. */
async function nextVisit(kept: SaveData | undefined) {
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 9 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  return { ...fake, seam }
}

test("losses in a row are remembered from visit to visit, so an animal goes on easing", async () => {
  let visit = await ready()
  for (let day = 1; day <= 3; day++) {
    visit.seam.finishGame(lost({ who: "thumpkin" }), "game")
    visit.seam.finishGame(lost({ who: "thumpkin" }), "game")
    await visit.seam.settled()
    visit = { ...visit, ...(await nextVisit(lastStored(visit.of))) }
    assert.equal(visit.seam.save.animals.thumpkin.r, day * 2)
  }
  visit.seam.finishGame(facts({ who: "thumpkin" }), "game")
  await visit.seam.settled()
  const after = await nextVisit(lastStored(visit.of))
  assert.equal(after.seam.save.animals.thumpkin.r, 0, "and a win is remembered too")
})

test("a game ended before the save arrives counts on from what it brings", async () => {
  const kept = emptySave()
  kept.animals.mumble = { b: 0, w: 0, l: 6, s: 0, r: 6 }
  for (const [end, r] of [[lost({ who: "mumble" }), 7], [facts({ who: "mumble" }), 0]] as const) {
    const fake = fakeArcade()
    fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 2 } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
    seam.finishGame(end, "game")
    await seam.load()
    assert.equal(seam.save.animals.mumble.r, r)
  }
})

test("a first harvest run left in its first game is still that run on the next visit", async () => {
  const { seam, of } = await ready()
  seam.startRun(77)
  seam.keepResume({ mode: "run", who: "nodkin", twist: "classic", seed: 77, side: 0, moves: [3, 3], helped: false, revived: false })
  await seam.settled()
  const back = await nextVisit(lastStored(of))
  assert.deepEqual(back.seam.save.run, { at: 0, seed: 77, best: 0, runs: 0 })
  assert.equal(back.seam.save.resume?.mode, "run")
  back.seam.finishGame(facts(), "run")
  await back.seam.settled()
  const third = await nextVisit(lastStored(back.of))
  assert.deepEqual(third.seam.save.run, { at: 1, seed: 77, best: 1, runs: 0 })
})

test("a second chance won by a problem is kept at once: time running out on its card does not lose it", async () => {
  for (const mode of ["game", "run"] as const) {
    const { seam, of } = await ready()
    if (mode === "run") seam.startRun(5)
    const m = new Match({ mode, who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [0, 3, 0, 3, 1, 3, 6, 3] })
    assert.equal(m.over, true)
    seam.finishGame(lost(), mode)
    seam.carryOn(m)
    assert.equal(m.over, false, "so the end of time keeps the game, and does not end the run")
    seam.timeUp()
    await seam.settled()
    const back = await nextVisit(lastStored(of))
    assert.deepEqual(back.seam.save.resume?.moves, [...m.pos.moves])
    assert.equal(back.seam.save.resume?.revived, true)
    assert.equal(back.seam.save.animals.nodkin.l, 0)
    assert.equal(back.seam.save.run.seed, mode === "run" ? 5 : 0)
  }
})

test("a child who plays one game a visit comes to the picnic basket too", async () => {
  let visit = await ready()
  const offers: unknown[] = []
  for (let day = 1; day <= BASKET_EVERY * 2; day++) {
    visit.seam.finishGame(facts(), "game")
    offers.push(visit.seam.offerAfter())
    await visit.seam.settled()
    visit = { ...visit, ...(await nextVisit(lastStored(visit.of))) }
  }
  assert.deepEqual(offers, [null, null, "chest", null, null, "chest"])
  assert.equal(readSave({ v: 1 }).since, 0, "an older save has no count")
})

test("a game ended before the save arrives counts toward the basket with those before it", async () => {
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: { ...emptySave(), since: 2 } as unknown as Json, revision: 2 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  seam.finishGame(facts(), "game")
  await seam.load()
  assert.equal(seam.save.since, 3)
})

test("looking in on another animal and leaving does not lose the game kept", async () => {
  const { seam } = await ready()
  seam.keepGame(new Match({ mode: "game", who: "mumble", twist: "classic", seed: 4, side: 0, moves: [3, 2] }))
  const looked = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 5, side: 0 })
  seam.keepGame(looked)
  assert.equal(seam.save.resume?.who, "mumble")
  looked.play(3)
  seam.keepGame(looked)
  assert.equal(seam.save.resume?.who, "nodkin", "once played in, it is the game kept")
})

test("a harvest run that was lost is over, even if its card was never left", async () => {
  const { seam, of } = await ready()
  seam.startRun(5)
  seam.finishGame(facts(), "run")
  seam.finishGame(lost(), "run")
  await seam.settled()
  const back = await nextVisit(lastStored(of))
  assert.equal(back.seam.save.run.lost, true)
  assert.equal(back.seam.endRun(), 1)
  assert.deepEqual(back.seam.save.run, { at: 0, seed: 0, best: 1, runs: 1 })
  // A second chance takes the mark away.
  back.seam.startRun(6)
  const m = new Match({ mode: "run", who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [0, 3, 0, 3, 1, 3, 6, 3] })
  back.seam.finishGame(lost(), "run")
  back.seam.carryOn(m)
  assert.equal(back.seam.save.run.lost, undefined)
})

test("a twist won with no help gives its gold ribbon, once, and it is kept", async () => {
  const { seam, of } = await ready()
  const first = seam.finishGame(facts({ twist: "cones", helped: true }), "game")
  assert.deepEqual([first.ribbon, first.goldRibbon], ["cones", null])
  const second = seam.finishGame(facts({ twist: "cones", helped: false }), "game")
  assert.deepEqual([second.ribbon, second.goldRibbon], [null, "cones"])
  assert.equal(seam.finishGame(facts({ twist: "cones", helped: false }), "game").goldRibbon, null)
  assert.equal(seam.finishGame(facts({ helped: false }), "game").goldRibbon, null, "the plain game has its blossoms")
  await seam.settled()
  const back = await nextVisit(lastStored(of))
  assert.equal(goldRibbons(back.seam.save), 1)
  assert.equal(goldRibbons(readSave({ v: 1, twists: { cones: 1 } })), 0, "an older save has none")
  assert.equal(goldRibbons(readSave({ v: 1, alone: { cones: 7 } })), 0, "nor a gold one with no ribbon")
})

test("a load that failed once costs the child nothing: the save met later is taken up, not written over", async () => {
  const kept = emptySave()
  Object.assign(kept, { fruit: "apple", trellis: "white", orchard: "frost", ladybirds: false, start: "them", since: 2, games: 40, gifts: ["fruit:apple", "trellis:white", "orchard:frost"] })
  kept.animals.mumble = { b: 1, w: 3, l: 6, s: 0, r: 4 }
  const fake = fakeArcade()
  fake.answers.load.push({ ok: false, code: "unavailable" } as LoadResult)
  fake.answers.store.push({ ok: false, code: "stale", save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 12 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  let met = 0
  seam.onMet = () => {
    met += 1
  }
  await quietly(async () => {
    await seam.load()
    seam.finishGame(lost({ who: "mumble" }), "game")
    await seam.settled()
  })
  const now = lastStored(fake.of)
  assert.deepEqual([now?.fruit, now?.trellis, now?.orchard, now?.ladybirds, now?.start, now?.since], ["apple", "white", "frost", false, "them", 3])
  assert.equal(now?.animals.mumble.r, 5)
  assert.equal(met, 1, "and the game is told, to put it on")
  // From then on this visit's choices stand against another device's.
  seam.save.fruit = "plum"
  fake.answers.store.push({ ok: false, code: "stale", save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 20 } })
  await seam.store()
  assert.equal(lastStored(fake.of)?.fruit, "plum")
})

test("a win the host could not keep is tried again by itself, and not for ever", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  await quietly(async () => {
    seam.finishGame(facts(), "game")
    await seam.settled()
  })
  assert.equal(of("save.store").length, 3)
  assert.equal(lastStored(of)?.animals.nodkin.w, 1)
  for (let i = 0; i < 40; i++) answers.store.push({ ok: false, code: "unavailable" })
  await quietly(async () => {
    await seam.store()
  })
  assert.ok(of("save.store").length < 15, `${of("save.store").length}`)
})
