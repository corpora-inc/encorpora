// The seam with the kit, against a fake Arcade: the save, rounds, what games
// and puzzles earn, offers in each outcome, and the shop, in each of the four
// ways an adult can set points and problems.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { twoVisits } from "../../../../parts/seam/fake.ts"
import { fullSave } from "../full.ts"
import { BOTS, type Bot, EASE_MOST, softened } from "../core/bots.ts"
import { KINDS, type Kind } from "../core/kinds.ts"
import { Match } from "../core/match.ts"
import { readBoard } from "../core/rules.ts"
import { emptySave, type SaveData } from "../save.ts"
import { GIFT_ORDER, SKUS } from "../wardrobe.ts"
import { BUD_EVERY, flowersFor, PUZZLES_A_GAME, Seam } from "./seam.ts"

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
    game: "hopcrown",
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

const [little, classic] = KINDS as [Kind, Kind]
const dabble = BOTS[0] as Bot
const lastStored = (of: (m: string) => Call[]) => (of("save.store").at(-1)?.input as { data: SaveData } | undefined)?.data

/** A finished game: won clean with every frog, or lost, or drawn. */
function ended(winner: 1 | -1 | 0, kind = little): Match {
  const match = new Match(kind.rules)
  match.over = { winner, why: winner === 0 ? "hands" : "stuck" }
  return match
}
const playOne = (seam: Seam, winner: 1 | -1 | 0 = 1, bot = dabble, kind = little) => {
  seam.beginRound()
  const haul = seam.finishMatch(ended(winner, kind), kind, bot)
  return { haul, offer: seam.offerBud() }
}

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

test("a save from the host is taken up: progress, looks and switches", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  old.fl["classic:nibble"] = 3
  old.frogs = "berry"
  old.gifts = ["frogs:berry"]
  old.must = false
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  assert.equal(await seam.load(), true)
  assert.equal(seam.save.fl["classic:nibble"], 3)
  assert.equal(seam.wearing("frogs"), "berry")
  assert.equal(seam.save.must, false)
  await seam.store()
  assert.equal((fake.of("save.store")[0]?.input as { base: number } | undefined)?.base, 4)
})

test("nothing is stored before the load answers, and a choice made meanwhile stands", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  const loading = seam.load()
  seam.choose({ must: false })
  await Promise.resolve()
  assert.equal(fake.of("save.store").length, 0)
  release({ ok: true, save: { data: emptySave() as unknown as Json, revision: 2 } })
  await loading
  await seam.settled()
  assert.equal(fake.of("save.store").length, 1)
  assert.equal(lastStored(fake.of)?.must, false)
})

test("a game begun before a slow load answers keeps every choice the save holds, but one made by hand since", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  const loading = seam.load()
  // The title is tapped at once: a game begins, and a move is kept.
  seam.choose({ last: { kind: "little", bot: "dabble" } })
  seam.keepResume({ mode: "match", kind: "little", bot: "dabble", game: new Match(little.rules).toData() })
  seam.choose({ look: false })
  const old = emptySave()
  Object.assign(old, { frogs: "berry", ponds: "rain", crowns: "daisy", gifts: ["frogs:berry", "ponds:rain", "crowns:daisy"], must: false, look: true, ease: { zizz: 4 }, wins: 9, last: { kind: "classic", bot: "zizz" } })
  release({ ok: true, save: { data: old as unknown as Json, revision: 3 } })
  await loading
  await seam.settled()
  for (const save of [seam.save, lastStored(fake.of) as SaveData]) {
    assert.deepEqual([save.frogs, save.ponds, save.crowns], ["berry", "rain", "daisy"])
    assert.equal(save.must, false)
    assert.deepEqual(save.ease, { zizz: 4 })
    assert.equal(save.wins, 9)
    assert.equal(save.look, false, "this one was chosen since")
  }
})

for (const failure of ["throws", "says no"] as const) {
  test(`a load that ${failure} costs the child nothing: play goes on, and what was kept is met before anything is stored over it`, async () => {
    const old = emptySave()
    Object.assign(old, { frogs: "berry", ponds: "rain", crowns: "daisy", gifts: ["frogs:berry", "ponds:rain", "crowns:daisy"], must: false, look: false, ease: { zizz: 4 }, wins: 9, games: 12, feats: ["double"], puz: [1, 2], buds: 1, since: 2 })
    const kept = { data: old as unknown as Json, revision: 5 }
    // The host may be down for the whole of a visit's start, or for one asking.
    for (const down of [1, 3, 6]) {
      const fake = fakeArcade()
      let asked = 0
      fake.arcade.saves.load = async () => {
        asked += 1
        if (asked > down) return { ok: true, save: kept }
        if (failure === "throws") throw new Error("the host went away")
        return { ok: false, code: "unavailable" }
      }
      const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
      await quietly(async () => {
        await seam.load()
        seam.choose({ last: { kind: "little", bot: "dabble" } })
        seam.keepResume({ mode: "match", kind: "little", bot: "dabble", game: new Match(little.rules).toData() })
        await seam.settled()
      })
      const stored = fake.of("save.store").map((c) => c.input as { data: SaveData; base: number })
      assert.ok(stored.length > 0)
      for (const { data, base } of stored) {
        assert.equal(base >= 5, true, "never stored over a save not seen")
        for (const key of ["frogs", "ponds", "crowns", "gifts", "must", "look", "ease", "wins", "games", "feats", "puz", "buds", "since"] as const) assert.deepEqual(data[key], old[key], `${key}, down ${down}`)
      }
      assert.equal(seam.save.resume?.mode, "match", "and the game begun meanwhile is there")
    }
  })
}

test("what waits for the save runs once it is there, or at once if it is", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Seam(fake.arcade, { wait: () => new Promise(() => {}) })
  const loading = seam.load()
  const ran: string[] = []
  void seam.whenLoaded().then(() => ran.push(seam.save.frogs))
  await Promise.resolve()
  assert.deepEqual(ran, [])
  const old = emptySave()
  old.frogs = "berry"
  release({ ok: true, save: { data: old as unknown as Json, revision: 1 } })
  await loading
  await seam.whenLoaded()
  assert.deepEqual(ran, ["berry"])
})

test("a stale store merges the other device's save and tries again", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave()
  theirs.fl["little:dozer"] = 5
  theirs.puz = [3]
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 7 } })
  seam.save.fl["little:dozer"] = 2
  seam.save.puz = [9]
  await seam.store()
  const stored = of("save.store")
  assert.equal(stored.length, 2)
  assert.equal(lastStored(of)?.fl["little:dozer"], 7)
  assert.deepEqual(lastStored(of)?.puz, [3, 9])
  assert.equal((stored[1]?.input as { base: number } | undefined)?.base, 7)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  playOne(seam)
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.equal(of("save.load").length, 0)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("a game in progress is kept in the save, and a finished one is cleared", async () => {
  const { seam, of } = await ready()
  seam.keepResume({ mode: "match", kind: "little", bot: "dabble", game: new Match(little.rules).toData() })
  await seam.settled()
  assert.equal(lastStored(of)?.resume?.mode, "match")
  playOne(seam)
  await seam.settled()
  assert.equal(lastStored(of)?.resume, null)
})

// ─── Rounds and what play earns ──────────────────────────────────────────────

test("a game is one round: begun once, ended with its flowers, reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  const { haul } = playOne(seam, 1, BOTS[3] as Bot, classic)
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
  assert.deepEqual(of("report").map((c) => c.input), [{ name: "game", pond: "classic", rival: 4, result: "won", moves: 0 }])
  assert.equal(haul.newBits, 7)
  assert.equal(playOne(seam, 1, BOTS[3] as Bot, classic).haul.newBits, 0, "the same flowers are not new twice")
  assert.equal(seam.visit.flowers, 3)
})

test("a win is in the save the moment the winning move is made; its round ends when the frog has landed", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.holdRound()
  seam.finishMatch(ended(1), little, dabble)
  await seam.settled()
  assert.equal(lastStored(of)?.wins, 1)
  assert.equal(of("round.end").length, 0)
  // Time up, or the way out, says nought: the score of the game stands.
  seam.endRound(0)
  seam.releaseRound()
  seam.releaseRound()
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("flowers: a win, frogs to spare, and no help", () => {
  assert.equal(flowersFor(ended(1), little), 7)
  assert.equal(flowersFor(ended(-1), little), 0)
  assert.equal(flowersFor(ended(0), little), 0)
  const helped = ended(1)
  helped.hints = 1
  assert.equal(flowersFor(helped, little), 3)
  const thin = new Match(little.rules, 1, Int8Array.from([-1, ...Array(16).fill(0), 1]))
  thin.over = { winner: 1, why: "stuck" }
  assert.equal(flowersFor(thin, little), 5)
})

test("a loss ends its round with nothing, and from the second in a row the rival eases; a win takes one step of it back", async () => {
  const { seam, of } = await ready()
  // One not beaten before: those who have been ease for a run without a win too (tour.ts).
  const zizz = BOTS[2] as Bot
  const eases: number[] = []
  for (let i = 0; i < 9; i++) {
    playOne(seam, -1, zizz)
    eases.push(seam.easeOf(zizz))
  }
  assert.deepEqual(eases, [0, 1, 2, 3, 4, 5, 6, 6, 6])
  playOne(seam, 1, zizz)
  assert.equal(seam.easeOf(zizz), 5)
  for (let i = 0; i < 6; i++) playOne(seam, 1, zizz)
  assert.equal(seam.easeOf(zizz), 0)
  assert.deepEqual(seam.save.ease, {})
  assert.equal(of("round.end")[0]?.input, 0)
})

test("a look earned and a feat done are told once, on the card of the game that did it", async () => {
  const { seam } = await ready()
  assert.deepEqual(playOne(seam).haul.items.map((i) => i.id), [])
  const second = playOne(seam, 1, BOTS[1] as Bot).haul
  assert.deepEqual(second.items.map((i) => i.id), ["lemon", "daisy"], "six flowers: past four; and two games played")
  const match = ended(1)
  match.bestHop = 3
  seam.beginRound()
  const third = seam.finishMatch(match, little, dabble)
  assert.deepEqual(third.feats, ["double", "triple"])
  assert.deepEqual(third.items.map((i) => i.id), [])
  seam.beginRound()
  assert.deepEqual(seam.finishMatch(match, little, dabble).feats, [])
})

test("the daily puzzle counts once a day; a book puzzle once ever", async () => {
  const { seam, of } = await ready()
  for (const which of [{ day: "2027-04-01" }, { day: "2027-04-01" }, { day: "2027-04-02" }, { book: 5 }, { book: 5 }]) {
    seam.beginRound()
    seam.finishPuzzle(which, 1)
  }
  assert.deepEqual(seam.save.daily, { date: "2027-04-02", streak: 2, days: 2 })
  assert.deepEqual(seam.save.puz, [5])
  assert.deepEqual(of("report").at(-1)?.input, { name: "puzzle", place: 6, misses: 1 })
  assert.equal(of("round.begin").length, of("round.end").length)
})

test("an upstream run keeps its furthest bend, and a bend lost does not count", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.finishBend(ended(1), 1, dabble)
  seam.beginRound()
  seam.finishBend(ended(0), 2, dabble)
  seam.beginRound()
  seam.finishBend(ended(-1), 3, dabble)
  seam.finishRun(2)
  assert.equal(seam.save.up.best, 2)
  assert.equal(seam.save.up.runs, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [1, 1, 0], "one for a bend passed")
  assert.deepEqual(of("report").at(-1)?.input, { name: "upstream", bends: 2 })
})

test("the only problem ever asked is the bud's: playing a bend again, or anything else, needs none", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../game.json", import.meta.url), "utf8")) as { problems: string[] }
  assert.deepEqual(manifest.problems, ["chest"])
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  assert.equal(playOne(seam).offer, null)
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("report").length, 0)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

test(`a lotus bud is offered after every ${BUD_EVERY} games, won or lost, and puzzles count toward it`, async () => {
  const { seam } = await ready()
  const offers: (string | null)[] = []
  for (const w of [1, -1, 0, 1, 1, -1, 1] as const) {
    offers.push(playOne(seam, w).offer)
    // Shown on the third and left there; opened on the fourth.
    if (offers.length === 4 || offers.length === 7) await seam.ask("chest")
  }
  assert.deepEqual(offers, [null, null, "chest", "chest", null, null, "chest"])
  for (let i = 0; i < BUD_EVERY * PUZZLES_A_GAME; i++) {
    assert.equal(seam.offerBud(), null)
    seam.finishPuzzle({ book: i }, 0)
  }
  assert.equal(seam.offerBud(), "chest")
})

test("the count toward a bud is kept: one game a visit reaches it on the third", async () => {
  let data: Json | null = null
  const offers: (string | null)[] = []
  for (let visit = 0; visit < 4; visit++) {
    const fake = fakeArcade()
    if (data !== null) fake.answers.load.push({ ok: true, save: { data, revision: visit } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
    await seam.load()
    offers.push(playOne(seam).offer)
    await seam.settled()
    data = lastStored(fake.of) as unknown as Json
  }
  assert.deepEqual(offers, [null, null, "chest", "chest"], "and it waits until it is opened")
})

test("no offer with problems off, in grace, or after time is up", async () => {
  for (const setup of ["off", "grace", "over"] as const) {
    const { seam, state } = await ready({ problems: setup !== "off" })
    if (setup === "grace") state.grace = true
    for (let i = 0; i < BUD_EVERY; i++) playOne(seam)
    if (setup === "over") state.over = true
    assert.equal(seam.offerBud(), null, setup)
    assert.equal(await seam.ask("chest"), null, setup)
  }
})

const toBud = (seam: Seam) => {
  for (let i = 0; i < BUD_EVERY; i++) playOne(seam, -1)
}

test("a bud solved gives the next look, worn at once, and says time was added", async () => {
  const { seam, of } = await ready()
  toBud(seam)
  assert.equal(seam.pending, "chest")
  const answer = await seam.ask("chest")
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.secondsAdded, 30)
  assert.ok(answer?.gift)
  assert.equal(seam.pending, null)
  assert.equal(`${answer.gift.shelf}:${answer.gift.id}`, GIFT_ORDER[1], "the first in line is had by now")
  assert.equal(seam.wearing(answer.gift.shelf), answer.gift.id)
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
})

test("with everything given there are no more buds", async () => {
  const { seam } = await ready()
  seam.save.gifts.push(...GIFT_ORDER)
  toBud(seam)
  assert.equal(seam.pending, null)
})

test("a bud missed is spent with no gift; declined or unavailable it stays on offer", async () => {
  const { seam, answers, of } = await ready()
  toBud(seam)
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
  assert.equal(await seam.ask("chest"), null, "a spent bud is not asked again")
  assert.deepEqual(
    of("report").filter((c) => (c.input as { name: string }).name === "offer").map((c) => (c.input as { outcome: string }).outcome),
    ["declined", "incorrect"],
    "unavailable is not reported",
  )
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, answers } = await ready()
  toBud(seam)
  answers.ask.push(new Error("the host went away"))
  const { value, logged } = await quietly(() => seam.ask("chest"))
  assert.equal(value?.outcome, "unavailable")
  assert.equal(logged, 1)
})

// ─── The shop ────────────────────────────────────────────────────────────────

test("a price shows only where it can be paid; a buy spends through the host and wears it", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  state.owned = []
  const shelf = seam.shop("frogs")
  const lemon = shelf.find((e) => e.item.id === "lemon")
  assert.equal(shelf.find((e) => e.item.id === "leaf")?.action, "wear")
  assert.equal(lemon?.price, 100)
  assert.equal(lemon?.action, "buy")
  assert.equal(await seam.buy("frogs", "lemon"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["frog-lemon"])
  assert.equal(seam.wearing("frogs"), "lemon")
  assert.equal(seam.shop("frogs").find((e) => e.item.id === "moon")?.action, null, "50 points left: a price, not a buy")
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own.push("frog-moon")
  state.owned = []
  assert.equal(seam.shop("frogs").find((e) => e.item.id === "moon")?.have, false)
  state.owned = ["frog-moon"]
  assert.equal(seam.shop("frogs").find((e) => e.item.id === "moon")?.have, true)
})

test("where the host keeps no record, a buy is stored until kept, and no spend is offered meanwhile", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  const { value } = await quietly(async () => {
    const bought = await seam.buy("ponds", "snow")
    assert.equal(seam.shop("ponds").every((e) => e.action !== "buy"), true, "no spend while a purchase is unkept")
    await seam.settled()
    return bought
  })
  assert.equal(value, "bought")
  assert.ok(of("save.store").length >= 3)
  assert.ok(lastStored(of)?.own.includes("pond-snow"))
  assert.equal(seam.shop("ponds").some((e) => e.action === "buy"), true)
})

test("with the wallet off there are no prices and no buying; play still earns everything", async () => {
  const { seam, of } = await ready({ wallet: false })
  for (const shelf of ["frogs", "ponds", "crowns"] as const) assert.ok(seam.shop(shelf).every((e) => e.price === null && e.action !== "buy"))
  assert.equal(await seam.buy("frogs", "lemon"), null)
  assert.equal(of("wallet.spend").length, 0)
  playOne(seam)
  playOne(seam, 1, BOTS[1] as Bot)
  assert.equal(seam.wear("frogs", "lemon"), true)
})

test("a declined spend changes nothing", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("crowns", "sun"), "declined")
  assert.equal(seam.wearing("crowns"), "gold")
  assert.deepEqual(seam.save.own, [])
})

test("wearing something not had is refused", async () => {
  const { seam } = await ready()
  assert.equal(seam.wear("frogs", "moon"), false)
  assert.equal(seam.wear("frogs", "nothing"), false)
  seam.save.frogs = "moon"
  assert.equal(seam.wearing("frogs"), "leaf", "a look no longer had falls back")
})

// ─── All four settings ───────────────────────────────────────────────────────

for (const wallet of [true, false]) {
  for (const problems of [true, false]) {
    test(`a session plays whole with points ${wallet ? "on" : "off"} and problems ${problems ? "on" : "off"}`, async () => {
      const { seam, of, state } = await ready({ wallet, problems })
      state.owned = wallet ? [] : null
      const offers = Array.from({ length: 6 }, (_, i) => playOne(seam, i % 2 ? 1 : -1).offer)
          assert.equal(offers.filter(Boolean).length, problems ? 4 : 0)
      if (problems) assert.equal((await seam.ask("chest"))?.outcome, "correct")
      else assert.equal(await seam.ask("chest"), null)
      const prices = seam.shop("crowns").filter((e) => e.price !== null)
      assert.equal(prices.length > 0, wallet)
      if (wallet) assert.equal(await seam.buy("crowns", "sun"), "bought")
      await seam.settled()
      assert.equal(of("round.begin").length, of("round.end").length)
      assert.equal(of("problem.ask").length, problems ? 1 : 0)
      assert.equal(of("wallet.spend").length, wallet ? 1 : 0)
      assert.equal(seam.save.games, 6, "play is kept either way")
    })
  }
}

// ─── What is new is told ─────────────────────────────────────────────────────

test("a full save goes through two visits, a refused store and a failed load, and nothing of it is lost", async () => {
  const full = fullSave()
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade, { wait: () => Promise.resolve() })), full)
})

test("a pond or a rival that opens is on a card once: first in line, and next time if there was no room or no time", async () => {
  let data: Json | null = null
  const cards: string[][] = []
  for (let visit = 0; visit < 4; visit++) {
    const fake = fakeArcade()
    if (data !== null) fake.answers.load.push({ ok: true, save: { data, revision: visit } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
    await seam.load()
    if (visit === 0) {
      // Two wins and five games so far: this win opens Crown Dash and brings Nibble, with looks and feats besides.
      Object.assign(seam.save, { wins: 2, games: 5, fl: { "little:dabble": 7, "classic:dabble": 1 } })
      const match = ended(1, classic)
      match.bestHop = 3
      seam.finishMatch(match, classic, BOTS[2] as Bot)
      assert.ok(seam.save.unshown.length > 3, "more than one card holds")
      // Time runs out before any card.
      fake.state.over = true
    } else {
      const told = seam.news()
      cards.push(told)
      seam.shown(told)
    }
    await seam.settled()
    data = lastStored(fake.of) as unknown as Json
  }
  assert.deepEqual(cards[0]?.slice(0, 2), ["pond:dash", "rival:nibble"])
  const all = cards.flat()
  assert.equal(new Set(all).size, all.length, "each once")
  assert.ok(all.some((k) => k.startsWith("look:")) && all.some((k) => k.startsWith("feat:")))
  for (const c of cards) assert.ok(c.length <= 3)
})

test("every pond and every rival is told when it opens, and nothing that was there from the start", async () => {
  const { seam } = await ready()
  const told = new Set<string>()
  for (let g = 0; g < 140; g++) {
    playOne(seam, 1, BOTS[g % 8] as Bot, KINDS[g % 9] as Kind)
    for (let k = seam.news(); k.length > 0; k = seam.news()) {
      for (const x of k) {
        assert.equal(told.has(x), false, x)
        told.add(x)
      }
      seam.shown(k)
    }
  }
  assert.deepEqual([...told].filter((k) => k.startsWith("pond:")).sort(), KINDS.slice(2).map((k) => `pond:${k.id}`).sort())
  assert.deepEqual([...told].filter((k) => k.startsWith("rival:")).sort(), BOTS.slice(3).map((b) => `rival:${b.id}`).sort())
})

test("a loss by a lot to one of the sharp ones counts for two steps; by a little, for one", async () => {
  const turtle = BOTS[4] as Bot
  const big = KINDS[1] as Kind
  const lose = (seam: Seam, board: string) => {
    const m = new Match(big.rules, 1)
    m.board = readBoard(board.padEnd(32, "."), 32) as never
    m.over = { winner: -1, why: "stuck" }
    seam.finishMatch(m, big, turtle)
    return seam.easeOf(turtle)
  }
  const { seam: heavy } = await ready()
  assert.deepEqual([1, 2, 3, 4, 5].map(() => lose(heavy, "rrrrr")), [1, 3, 5, 6, 6].map((step) => softened(turtle, step)))
  const { seam: light } = await ready()
  assert.deepEqual([1, 2, 3].map(() => lose(light, "rrr.......................mm")), [0, 1, 2].map((step) => softened(turtle, step)))
})

test("a bend lost eases and brings a friend; passed, some of it stays for the next; an old bend is as it was", async () => {
  const { seam } = await ready()
  const zizz = BOTS[2] as Bot
  seam.finishBend(ended(1), 1, dabble)
  const seen: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    seen.push([seam.easeOfBend(2), seam.friendsAt(2)])
    seam.finishBend(ended(-1), 2, zizz)
  }
  assert.deepEqual(seen, [[0, 0], [2, 0], [3, 1], [4, 1], [5, 2], [6, 2]])
  assert.equal(seam.easeOfBend(2), EASE_MOST)
  assert.equal(seam.easeOfBend(1), 0)
  seam.finishBend(ended(1), 2, zizz)
  assert.equal(seam.save.up.best, 2)
  assert.equal(seam.save.up.lost, 4)
  assert.equal(seam.easeOfBend(2), 0)
})
