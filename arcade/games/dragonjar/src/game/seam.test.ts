// The seam with the kit, against a fake Arcade: the save, rounds, reports,
// offers in each of the four outcomes, and the wardrobe's shop, with points
// and problems each on or off.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { emptySave, type Kept, keptDaily, keptJar, mergeSaves, readSave, type SaveData } from "../save.ts"
import { dailyFor, dayKey } from "../sim/daily.ts"
import { Game, type Stats } from "../sim/game.ts"
import { JAR_IDS, type JarId, jarById } from "../sim/jars.ts"
import { AGES } from "../sim/mates.ts"
import { DRAGON, KINDS } from "../sim/kinds.ts"
import { GIFT_ORDER, ITEMS, itemKey, SKUS } from "../wardrobe.ts"
import { CHEST_EVERY, newsKey, onCard, REVIVES_PER_RUN, Seam } from "./seam.ts"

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
  const answers = {
    load: [] as LoadResult[],
    store: [] as StoreResult[],
    spend: [] as SpendResult[],
    ask: [] as ProblemResult[],
  }
  let revision = 0
  const arcade: Arcade = {
    game: "dragonjar",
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
        return answers.ask.shift() ?? { outcome: "correct", secondsAdded: 30 }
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
  const fire = <K extends keyof ArcadeEvents>(event: K, data: ArcadeEvents[K]) => {
    for (const listener of listeners.get(event) ?? []) listener(data)
  }
  const of = (method: string) => calls.filter((c) => c.method === method)
  return { arcade, calls, of, state, answers, fire }
}

async function ready(options: Parameters<typeof fakeArcade>[0] = {}) {
  const fake = fakeArcade(options)
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  return { ...fake, seam }
}

const stats = (over: Partial<Stats> = {}): Stats => ({ score: 0, drops: 10, merges: 4, bestChain: 1, bestStreak: 0, bestMatch: 0, highest: 2, dragons: 0, powersUsed: 0, made: KINDS.map(() => 0), ...over })
const finish = (seam: Seam, jar: JarId = "pantry", s: Partial<Stats> = {}) => seam.finishRun({ jar, stats: stats(s), seconds: 61.24, daily: null })

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read and merged in; the next store builds on its revision", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  old.best = { pantry: 700 }
  old.hat = "party"
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  assert.equal(await seam.load(), true)
  assert.equal(seam.save.best["pantry"], 700)
  assert.equal(seam.save.hat, "party", "what the child wore is still worn")
  seam.see(1)
  await seam.settled()
  const stored = fake.of("save.store").at(-1)?.input as { base: number; data: { seen: number } }
  assert.equal(stored.base, 4)
  assert.equal(stored.data.seen, 1)
})

test("nothing is stored before the load resolves", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  seam.see(2)
  await Promise.resolve()
  assert.equal(fake.of("save.store").length, 0)
  await seam.load()
  await seam.settled()
  assert.equal(fake.of("save.store").length, 1)
})

test("a stale store merges the other device's save and tries again", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave()
  theirs.best = { moon: 900 }
  theirs.met = 0b100
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 9 } })
  seam.save.met = 0b001
  await seam.store()
  await seam.settled()
  assert.equal(seam.save.best["moon"], 900)
  assert.equal(seam.save.met, 0b101)
  assert.equal((of("save.store").at(-1)?.input as { base: number } | undefined)?.base, 9)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  seam.beginRound()
  finish(seam, "pantry", { score: 50 })
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.equal(seam.save.best["pantry"], 50)
})

// ─── Rounds, reports, the Book ──────────────────────────────────────────────

test("a run is one round, ended with its score and reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.beginRound()
  assert.equal(of("round.begin").length, 1)
  const made = KINDS.map(() => 0)
  made[4] = 1
  const result = finish(seam, "pantry", { score: 1234, highest: 4, made, bestChain: 3 })
  assert.deepEqual(
    of("round.end").map((c) => c.input),
    [1234],
  )
  assert.deepEqual(of("report")[0]?.input, { name: "run-ended", jar: "pantry", score: 1234, highest: 4, seconds: 61.2 })
  assert.equal(result.best, true)
  assert.equal(result.newStars, 0b011, "Make a Hoppit and Chain of 3")
  assert.equal(seam.save.stars["pantry"], 0b011)
  assert.equal(seam.save.made[4], 1)
  const again = finish(seam, "pantry", { score: 10, highest: 4, bestChain: 3 })
  assert.equal(again.newStars, 0, "a star is won once")
  assert.equal(again.best, false)
})

test("a dragon reports its highest as the dragon, and is kept at once", async () => {
  const { seam, of } = await ready()
  assert.equal(seam.firstDragon("storm"), true)
  seam.hatched("storm")
  await seam.settled()
  assert.equal(seam.firstDragon("storm"), false)
  assert.ok(of("save.store").length >= 1)
  finish(seam, "storm", { highest: DRAGON, dragons: 1 })
  assert.equal((of("report")[0]?.input as { highest: number } | undefined)?.highest, DRAGON)
})

test("every run warms the nest; full, it stays full until its egg hatches, kept at once", async () => {
  const { seam, of } = await ready()
  assert.equal(seam.nestReady(), false)
  let result = finish(seam, "pantry", { drops: 60, highest: 7 })
  assert.deepEqual(result.nest, { from: 0, to: 4, ready: false })
  while (!seam.nestReady()) result = finish(seam, "pantry", { drops: 60, highest: 8 })
  assert.equal(result.nest.ready, true)
  finish(seam, "pantry", { drops: 60, highest: 8 })
  assert.equal(seam.nestReady(), true, "still waiting for its egg")
  const stores = of("save.store").length
  seam.hatched("pantry", true)
  await seam.settled()
  assert.ok(of("save.store").length > stores)
  assert.equal(seam.nestReady(), false)
  assert.equal(seam.nestFill(), 0)
})

test("today's jar is reported as the daily and kept apart from the jar's best", async () => {
  const { seam, of } = await ready()
  const daily = dailyFor(new Date(2027, 0, 9))
  const result = seam.finishRun({ jar: daily.jar, stats: stats({ score: 5000, bestChain: 9, bestStreak: 9, highest: DRAGON }), seconds: 30, daily })
  assert.equal(result.dailyFirst, true)
  assert.equal(seam.save.daily.best, 5000)
  assert.equal(seam.save.best[daily.jar], undefined)
  assert.equal((of("report")[0]?.input as { jar: string } | undefined)?.jar, "daily")
})

test("a kind met for the first time is a page of the Book, once", async () => {
  const { seam } = await ready()
  assert.equal(seam.meet(3), true)
  assert.equal(seam.meet(3), false)
  assert.equal(seam.meet(99), false)
  assert.equal(seam.visit.met, 1)
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  seam.beginRound()
  finish(seam)
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("report").length, 0)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

test(`a gift is offered on every ${CHEST_EVERY}th run's card, and only then`, async () => {
  const { seam } = await ready()
  for (let i = 1; i < CHEST_EVERY; i++) {
    finish(seam)
    assert.equal(seam.offerAfterRun(), null)
  }
  finish(seam)
  assert.equal(seam.offerAfterRun(), "chest")
  assert.equal(seam.chestOnOffer, true)
})

test("no offer with problems off, in grace, after time is up, or under stress", async () => {
  for (const setup of ["off", "grace", "over", "stress"] as const) {
    const { seam, state, arcade } = await ready({ problems: setup !== "off" })
    if (setup === "grace") state.grace = true
    if (setup === "over") state.over = true
    if (setup === "stress") (arcade.settings as { stress: boolean }).stress = true
    for (let i = 0; i < CHEST_EVERY; i++) finish(seam)
    assert.equal(seam.offerAfterRun(), null, setup)
    assert.equal(seam.canRevive(0), false, setup)
  }
})

async function chestReady(answer: ProblemResult) {
  const r = await ready()
  for (let i = 0; i < CHEST_EVERY; i++) finish(r.seam)
  r.seam.offerAfterRun()
  r.answers.ask.push(answer)
  return r
}

test("a gift opened right gives the next wardrobe item and says time was added", async () => {
  const { seam, of } = await chestReady({ outcome: "correct", secondsAdded: 30 })
  const answer = await seam.ask("chest")
  assert.ok(answer)
  assert.equal(answer.outcome, "correct")
  assert.equal(answer.moreTime, true)
  assert.equal(answer.gift && itemKey(answer.gift), GIFT_ORDER[0])
  assert.ok(seam.save.gifts.includes(GIFT_ORDER[0] as string))
  assert.deepEqual(
    of("problem.ask").map((c) => c.input),
    ["chest"],
  )
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
  assert.equal(seam.chestOnOffer, false)
  assert.equal(await seam.ask("chest"), null, "a gift opens once")
})

test("a gift with every item given gives a power for the next run", async () => {
  const { seam } = await chestReady({ outcome: "correct", secondsAdded: 0 })
  for (const key of GIFT_ORDER) seam.save.gifts.push(key)
  const answer = await seam.ask("chest")
  assert.equal(answer?.gift, null)
  assert.ok(answer?.power)
  assert.equal(seam.bonusPower, answer?.power)
  assert.equal(answer?.moreTime, false)
})

test("a gift answered wrong: nothing given, the offer is used, the game goes on", async () => {
  const { seam, of } = await chestReady({ outcome: "incorrect", secondsAdded: 10 })
  const answer = await seam.ask("chest")
  assert.equal(answer?.outcome, "incorrect")
  assert.equal(answer?.gift, null)
  assert.equal(answer?.power, null)
  assert.equal(answer?.moreTime, true)
  assert.equal(seam.save.gifts.length, 0)
  assert.equal(seam.chestOnOffer, false)
  assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "offer").length, 1)
})

for (const outcome of ["declined", "unavailable"] as const) {
  test(`a gift ${outcome}: nothing happened, and it stays on offer`, async () => {
    const { seam, of } = await chestReady({ outcome, secondsAdded: 0 })
    const answer = await seam.ask("chest")
    assert.equal(answer?.outcome, outcome)
    assert.equal(answer?.gift, null)
    assert.equal(seam.save.gifts.length, 0)
    assert.equal(seam.chestOnOffer, true, "still there to open")
    assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "offer").length, outcome === "unavailable" ? 0 : 1)
  })
}

for (const outcome of ["correct", "incorrect", "declined", "unavailable"] as const) {
  test(`a sweep ${outcome}: the answer comes back plain, and only the run decides what it means`, async () => {
    const { seam, answers } = await ready()
    assert.equal(seam.canRevive(0), true)
    answers.ask.push({ outcome, secondsAdded: outcome === "correct" ? 30 : 0 })
    const answer = await seam.ask("revive")
    assert.equal(answer?.outcome, outcome)
    assert.equal(answer?.gift, null)
    assert.equal(answer?.power, null)
    // Declined or unavailable: the full jar's card offers it again.
    assert.equal(seam.canRevive(0), true)
  })
}

test(`a run may be swept ${REVIVES_PER_RUN} time`, async () => {
  const { seam } = await ready()
  assert.equal(seam.canRevive(REVIVES_PER_RUN - 1), true)
  assert.equal(seam.canRevive(REVIVES_PER_RUN), false)
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, arcade } = await ready()
  arcade.problems.ask = async () => {
    throw new Error("host went away")
  }
  const errors: unknown[] = []
  const original = console.error
  console.error = (...args: unknown[]) => errors.push(args)
  try {
    const answer = await seam.ask("revive")
    assert.equal(answer?.outcome, "unavailable")
  } finally {
    console.error = original
  }
  assert.equal(errors.length, 1)
})

// ─── The wardrobe's shop ─────────────────────────────────────────────────────

for (const config of [
  { wallet: true, problems: true },
  { wallet: true, problems: false },
  { wallet: false, problems: true },
  { wallet: false, problems: false },
] as const) {
  test(`wallet ${config.wallet ? "on" : "off"}, problems ${config.problems ? "on" : "off"}: everything can be had by play alone`, async () => {
    const { seam } = await ready({ ...config, balance: 0 })
    for (const id of JAR_IDS) seam.save.stars[id] = 2 ** 12 - 1
    seam.save.streak.days = 90
    seam.save.met = 2 ** KINDS.length - 1
    for (const id of JAR_IDS) seam.save.dragons[id] = 5
    seam.save.merges = 30_000
    for (const shelf of ["hat", "glass", "trail", "parasol"] as const) {
      for (const s of seam.shop(shelf)) {
        assert.ok(s.have, `${itemKey(s.item)} earned`)
        assert.equal(s.action, "wear")
        assert.equal(s.price, null)
      }
    }
  })
}

test("a price shows only where it can be paid; a buy spends through the host and wears it", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  const party = seam.shop("hat").find((s) => s.item.id === "party")
  assert.equal(party?.price, 100)
  assert.equal(party?.action, "buy")
  state.owned = []
  assert.equal(await seam.buy("hat", "party"), "bought")
  assert.deepEqual(
    of("wallet.spend").map((c) => c.input),
    ["hat-party"],
  )
  assert.equal(seam.wearing("hat"), "party")
  const crown = seam.shop("hat").find((s) => s.item.id === "crown")
  assert.equal(crown?.action, null, "not enough points: no buy button")
})

test("where the host keeps no record, a purchase is stored before anything else is sold", async () => {
  const { seam, answers, of } = await ready({ balance: 1000 })
  answers.store.push({ ok: false, code: "unavailable" })
  const errors = console.error
  console.error = () => {}
  try {
    assert.equal(await seam.buy("trail", "comet"), "bought")
    assert.equal(
      seam.shop("hat").every((s) => s.action !== "buy"),
      true,
      "no spend while the purchase is unkept",
    )
    await seam.settled()
  } finally {
    console.error = errors
  }
  assert.ok((of("save.store").at(-1)?.input as { data: { own: string[] } } | undefined)?.data.own.includes("trail-comet"))
  assert.equal(
    seam.shop("hat").some((s) => s.action === "buy"),
    true,
  )
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own = ["hat-crown"]
  state.owned = []
  const crown = ITEMS.find((i) => i.sku === "hat-crown")
  assert.ok(crown)
  assert.equal(seam.has(crown), false)
  state.owned = ["hat-crown"]
  assert.equal(seam.has(crown), true)
})

test("with the wallet off there are no prices and no buying", async () => {
  const { seam } = await ready({ wallet: false })
  for (const s of seam.shop("hat")) {
    assert.equal(s.price, null)
    assert.notEqual(s.action, "buy")
  }
  assert.equal(await seam.buy("hat", "crown"), null)
})

test("a declined spend changes nothing", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("glass", "rainbow"), "declined")
  assert.equal(seam.wearing("glass"), "clear")
  assert.deepEqual(seam.save.own, [])
})

test("wearing something not had is refused", async () => {
  const { seam } = await ready()
  assert.equal(seam.wear("hat", "crown"), false)
  assert.equal(seam.wear("hat", "none"), true)
  assert.equal(seam.wearing("hat"), "none")
  assert.ok(SKUS.length > 0)
})

// ─── What the screen says is won stays won ───────────────────────────────────

const lastStore = (of: (m: string) => { input: unknown }[]) => (of("save.store").at(-1) as { input: { data: SaveData } }).input.data

function inPlay(score = 0): Omit<Kept, "turn"> {
  const game = new Game({ jar: jarById("pantry"), seed: 5 })
  game.stats.score = score
  game.stats.drops = 40
  return { day: "", stars: 0, best: 0, set: 0, mate: "", game: game.keep() }
}

test("a star is kept the moment it is won, with the run still going; the run's card still shows it as new", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.win("pantry", 0b011)
  await seam.settled()
  assert.equal(lastStore(of).stars["pantry"], 0b011, "closing the game now loses nothing")
  assert.equal(seam.visit.stars, 2)
  const result = seam.finishRun({ jar: "pantry", stats: stats({ highest: 4, bestChain: 3 }), seconds: 9, daily: null, before: { stars: 0, best: 0, set: 0 } })
  assert.equal(result.newStars, 0b011)
  assert.equal(seam.visit.stars, 2, "counted once")
})

test("a jar put away keeps its best and itself; its round ends with its score; finished, it is gone", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.putAway("pantry", inPlay(812))
  await seam.settled()
  assert.deepEqual(of("round.end").map((c) => c.input), [812])
  assert.equal(of("report").length, 0, "the run has not ended")
  const kept = lastStore(of)
  assert.equal(kept.best["pantry"], 812)
  assert.equal(kept.kept.pantry?.game.stats.score, 812)
  assert.equal(seam.save.runs, 0)
  // A new visit finds it.
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: kept as unknown as Json, revision: 3 } })
  const next = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await next.load()
  assert.ok(keptJar(next.save, "pantry", "2027-01-01"))
  finish(next, "pantry", { score: 900 })
  await next.settled()
  assert.equal(keptJar(next.save, "pantry", "2027-01-01"), null)
  assert.equal(next.save.turns["pantry"], 1)
})

test("a jar that was full when the game was closed is counted when the child comes back", async () => {
  const save = emptySave()
  const full = inPlay(500)
  save.kept.pantry = { ...full, turn: 0, game: { ...full.game, over: true, stats: { ...full.game.stats, merges: 33, drops: 60, highest: 7 } } }
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(save)) as Json, revision: 3 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  assert.equal(seam.save.runs, 1)
  assert.equal(seam.save.merges, 33)
  assert.equal(seam.nestFill(), 4)
  assert.deepEqual(seam.save.kept, {})
})

test("today's goal is kept the moment it is met", async () => {
  const { seam, of } = await ready()
  const today = dailyFor(new Date(2027, 0, 5))
  assert.equal(seam.winToday(today.day, 640), true)
  assert.equal(seam.winToday(today.day, 700), false)
  await seam.settled()
  assert.equal(lastStore(of).daily.done, true)
  assert.equal(lastStore(of).streak.days, 1)
})

test("a hatched dragon comes along, grows with every run, and says so once an age", async () => {
  const { seam } = await ready()
  assert.equal(seam.mate, null)
  seam.choose("storm")
  assert.equal(seam.mate, null, "not hatched yet")
  seam.hatched("teacup")
  assert.equal(seam.mate, "teacup", "the newest comes along by itself")
  const grew: number[] = []
  for (let i = 1; i <= 30; i++) {
    const { news } = seam.finishRun({ jar: "pantry", stats: stats({ drops: 60 }), seconds: 9, daily: null, mate: "teacup" })
    for (const n of news) if ("mate" in n) grew.push(i)
    seam.tell(news)
  }
  assert.deepEqual(grew, AGES.slice(1))
  seam.choose("")
  assert.equal(seam.mate, null, "it may stay home")
})

test("a run's card names what is new, once", async () => {
  const { seam } = await ready()
  const before = { stars: 0, best: 0, set: 0 }
  const first = seam.finishRun({ jar: "pantry", stats: stats({ highest: 4, bestChain: 3 }), seconds: 9, daily: null, before })
  const names = first.news.map((n) => ("item" in n ? n.item.name : "jar" in n ? n.jar : n.mate))
  assert.deepEqual(names, ["teacup", "Party hats"], "two stars open the Teacup and earn the party hats")
  assert.equal(seam.untold().length, 2, "no card has drawn it yet")
  seam.tell(first.news)
  assert.deepEqual(seam.finishRun({ jar: "pantry", stats: stats(), seconds: 9, daily: null }).news, [])
})

test("runs that fill the jar early are counted; one long run, and it starts again", async () => {
  const { seam } = await ready()
  const full = (drops: number) => seam.finishRun({ jar: "pantry", stats: stats({ drops }), seconds: 9, daily: null, full: true })
  full(50)
  full(60)
  finish(seam, "pantry", { drops: 5 })
  assert.equal(seam.save.short, 2, "a jar left early says nothing")
  full(300)
  assert.equal(seam.save.short, 0)
})

test("a power a gift gave is kept with the save until the run it starts has begun", async () => {
  const { seam, of } = await ready()
  for (const key of GIFT_ORDER) seam.save.gifts.push(key)
  for (let i = 0; i < CHEST_EVERY; i++) finish(seam)
  seam.offerAfterRun()
  const answer = await seam.ask("chest")
  await seam.settled()
  assert.ok(answer?.power)
  assert.equal(readSave(lastStore(of)).bonus, answer.power, "closing the game now loses nothing")
  assert.equal(seam.bonusPower, answer.power)
  seam.spendBonus()
  await seam.settled()
  assert.equal(lastStore(of).bonus, "")
})

test("one full nest lays one egg, and a second hatching takes no warmth", async () => {
  const { seam } = await ready()
  seam.save.nest = { warmth: 36, hatched: 0 }
  assert.equal(seam.nestLays(), true)
  const waiting = inPlay()
  void seam.keep("pantry", { ...waiting, game: { ...waiting.game, bodies: [[9, 4, 11, 0]], egg: 0 } })
  assert.equal(seam.nestLays(), false, "its egg is in the Pantry Jar")
  assert.equal(seam.nestReady(), true)
  seam.hatched("pantry", true)
  finish(seam, "pantry", { drops: 60, highest: 8 })
  const warm = seam.nestFill()
  assert.ok(warm > 0)
  seam.hatched("teacup", true)
  assert.equal(seam.nestFill(), warm)
})

test("a dragon told to stay home stays home when another hatches, and on another device", async () => {
  const { seam } = await ready()
  seam.hatched("pantry")
  seam.choose("")
  seam.hatched("moon")
  assert.equal(seam.mate, null)
  const other = emptySave()
  other.mate = "pantry"
  assert.equal(mergeSaves(readSave(JSON.parse(JSON.stringify(seam.save))), other).mate, "home")
})

test("a daily jar left overnight can be carried on the next day; when another day's begins, what was made in it counts", async () => {
  const save = emptySave()
  const left = inPlay(700)
  save.kept.daily = { ...left, day: "2027-01-01", turn: 0, game: { ...left.game, stats: { ...left.game.stats, merges: 21 } } }
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(save)) as Json, revision: 3 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  assert.equal(keptDaily(seam.save), "2027-01-01")
  assert.ok(keptJar(seam.save, "daily", "2027-01-01"))
  seam.beginDaily("2027-01-01")
  assert.ok(seam.save.kept.daily, "the same day's: carried on")
  seam.beginDaily("2027-01-02")
  assert.equal(seam.save.merges, 21)
  assert.deepEqual(seam.save.kept, {})
  void seam.keep("daily", { ...inPlay(450), day: "2027-01-02" })
  assert.deepEqual(seam.save.daily, { day: "2027-01-02", best: 450, done: false }, "and today's best is kept as it goes")
})

test("loading loses nothing the child had: every field of a kept save comes back as it was", async () => {
  const save = emptySave()
  Object.assign(save, {
    stars: { pantry: 15 }, best: { pantry: 900 }, oldBest: { pantry: 1300 }, met: 255, made: KINDS.map((_, i) => i + 1), dragons: { moon: 2 }, merges: 321, runs: 12,
    daily: { day: dayKey(new Date()), best: 77, done: true }, streak: { last: "2027-01-02", days: 4 }, own: ["hat-crown"], gifts: ["trail:hearts"],
    hat: "crown", glass: "honey", trail: "hearts", parasol: "dots", chests: 3, jar: "moon", seen: 3, nest: { warmth: 50, hatched: 1 }, turns: { pantry: 2 }, mate: "moon", chose: true, grown: { moon: 5 }, bonus: "pop", sinceGift: 1, short: 2, last: { pantry: 2, moon: 3 }, told: ["jar:teacup", "hat:party", "parasols-came"],
  })
  save.kept.pantry = { ...inPlay(640), turn: 2 }
  for (const [field, value] of Object.entries(save)) if (field !== "v") assert.notDeepEqual(value, (emptySave() as Record<string, unknown>)[field], `${field} is set, so that losing it would show`)
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(save)) as Json, revision: 9 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  assert.deepEqual(seam.save, save)
  await seam.store()
  assert.deepEqual(lastStore(fake.of), save)
})

test("the way to a gift is kept: a child who plays one run a visit reaches it, and an unopened one is offered again", async () => {
  let data: SaveData = emptySave()
  const visit = async () => {
    const fake = fakeArcade()
    fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(data)) as Json, revision: 1 } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
    await seam.load()
    finish(seam)
    const offer = seam.offerAfterRun()
    await seam.settled()
    data = lastStore(fake.of)
    return { seam, offer }
  }
  assert.equal((await visit()).offer, null)
  assert.equal((await visit()).offer, "chest")
  const third = await visit()
  assert.equal(third.offer, "chest", "not opened last time: still there")
  await third.seam.ask("chest")
  assert.equal(third.seam.save.sinceGift, 0)
})

test("a load that fails, then a stale store: every choice and count is the child's own, and this visit's is on top", async () => {
  const save = emptySave()
  Object.assign(save, { hat: "crown", glass: "honey", trail: "hearts", parasol: "dots", jar: "moon", own: ["hat-crown"], gifts: ["trail:hearts"], merges: 500, runs: 9, sinceGift: 1, mate: "moon", dragons: { moon: 2 }, stars: { pantry: 7 }, nest: { warmth: 10, hatched: 0 }, turns: { pantry: 3 } })
  save.made[4] = 6
  save.kept.teacup = { ...inPlay(640), turn: 0 }
  const fake = fakeArcade()
  fake.answers.load.push({ ok: false, code: "unavailable" } as LoadResult)
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const theirs = { data: JSON.parse(JSON.stringify(save)) as Json, revision: 7 }
  fake.answers.store.push({ ok: false, code: "stale", save: theirs } as StoreResult)
  finish(seam, "pantry", { score: 50, merges: 40, drops: 60, highest: 7 })
  seam.save.jar = "pantry"
  await seam.settled()
  const kept = lastStore(fake.of)
  for (const choice of ["hat", "glass", "trail", "parasol", "mate"] as const) assert.equal(kept[choice], save[choice], choice)
  assert.equal(kept.merges, 540)
  assert.equal(kept.runs, 10)
  assert.equal(kept.sinceGift, 2)
  assert.equal(kept.made[4], 6)
  assert.deepEqual(kept.dragons, { moon: 2 })
  assert.equal(kept.stars["pantry"], 7)
  assert.equal(kept.nest.warmth, 14)
  assert.ok(kept.kept.teacup, "the jar left waiting still waits")
  // From now on it is one save: a second stale store adds nothing twice.
  fake.answers.store.push({ ok: false, code: "stale", save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 9 } } as StoreResult)
  await seam.store()
  assert.equal(lastStore(fake.of).merges, 540)
})

test("a store the host refused is tried again, a few times, for a star as for a purchase", async () => {
  const { seam, of, answers } = await ready()
  const refuse = () => answers.store.push({ ok: false, code: "unavailable" } as StoreResult)
  refuse()
  refuse()
  seam.win("pantry", 1)
  await seam.settled()
  assert.equal(of("save.store").length, 3)
  assert.equal(lastStore(of).stars["pantry"], 1)
  for (let i = 0; i < 50; i++) refuse()
  seam.win("pantry", 2)
  await seam.settled()
  assert.ok(of("save.store").length < 15, "but not for ever")
})

test("news won in a jar that is put away, or that no card had room for, is told at a later visit; and what an older save has is known already", async () => {
  const visit = async (data: unknown) => {
    const fake = fakeArcade()
    fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(data)) as Json, revision: 1 } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
    await seam.load()
    return { seam, of: fake.of }
  }
  const first = await visit(emptySave())
  first.seam.beginRound()
  first.seam.win("pantry", 0b011)
  first.seam.putAway("pantry", inPlay(300))
  await first.seam.settled()
  const second = await visit(lastStore(first.of))
  assert.deepEqual(second.seam.untold().map(newsKey), ["jar:teacup", "hat:party"])
  second.seam.tell(second.seam.untold().slice(0, 1))
  await second.seam.settled()
  const third = await visit(lastStore(second.of))
  assert.deepEqual(third.seam.untold().map(newsKey), ["hat:party"])
  const { told: _, ...before } = { ...emptySave(), stars: { pantry: 7 }, merges: 900 }
  const older = (await visit(before)).seam
  const news = older.untold()
  assert.ok(news.length >= 5 && news.every((n) => "item" in n && n.item.shelf === "parasol"), "a save from before news was kept brings only the parasols, which are new")
  // On a card they are one piece, true to its number, and once.
  const card = onCard(news)
  assert.equal(card.length, 1)
  const heap = card[0]
  assert.ok(heap && "shelf" in heap && heap.items.length === news.length)
  older.tell(card)
  assert.deepEqual(older.untold(), [])
  assert.deepEqual((await visit(JSON.parse(JSON.stringify(older.save)))).seam.untold(), [], "and never again")
  // The same child, whose save was written again before anyone told of them.
  const silent = { ...older.save, oldBest: { pantry: 5200 }, told: older.save.told.filter((key) => key !== "parasols-came") }
  assert.equal((await visit(JSON.parse(JSON.stringify(silent)))).seam.untold().length, news.length)
  // One or two at a time, each goes by its name.
  assert.deepEqual(onCard(news.slice(0, 2)), news.slice(0, 2))
})
