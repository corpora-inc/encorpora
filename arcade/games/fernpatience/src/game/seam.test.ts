// The seam with the kit, against a fake Arcade: the save, rounds, offers in
// each outcome, deals, and the shop, in each of the four ways an adult can set
// points and problems. Games are won by playing their proofs.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { dailyDeal, gentleSeeds } from "../core/deals.ts"
import { type Deal, Game, type Mood } from "../core/game.ts"
import proofs from "../core/proofs.json" with { type: "json" }
import { DIG, legalMoves, readMoves } from "../core/rules.ts"
import { Rng } from "../core/rng.ts"
import { emptySave, readSave, type SaveData } from "../save.ts"
import { GIFT_ORDER, type Shelf, SKUS } from "../wardrobe.ts"
import { CHEST_EVERY, Seam } from "./seam.ts"

const SHELVES: readonly Shelf[] = ["games", "back", "table", "flourish", "hat"]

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
    game: "fernpatience",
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
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), chance: () => 0.3 })
  await seam.load()
  return { ...fake, seam }
}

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

const lines = proofs as unknown as Record<string, Record<string, string>>

/** Play a proven deal to its end, or only its first `moves`. */
function played(d: Deal, moves = 9999): Game {
  const g = new Game(d)
  for (const m of (readMoves(lines[d.variant]?.[String(d.seed)] ?? "") as number[]).slice(0, moves)) assert.ok(g.play(m))
  return g
}

/** Deal the next one, win it, count it. */
const win = (seam: Seam, mood: Mood = "gentle") => {
  seam.beginRound()
  const h = seam.finish(played(seam.nextDeal("classic", mood)))
  return { h, offer: seam.offerAfterWin() }
}

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read, and its choices are taken", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  old.cards = 777
  old.table = "autumn"
  old.mood = "kind"
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  assert.equal(await seam.load(), true)
  assert.equal(seam.save.cards, 777)
  assert.equal(seam.save.mood, "kind")
  assert.equal(seam.wearing("table"), "autumn")
  await seam.store()
  assert.equal((fake.of("save.store")[0]?.input as { base: number } | undefined)?.base, 4)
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
  theirs.wins.three = 2
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 7 } })
  seam.save.wins.classic = 1
  await seam.store()
  const stored = of("save.store")
  assert.equal(stored.length, 2)
  assert.equal(lastStored(of)?.wins.three, 2)
  assert.equal(lastStored(of)?.wins.classic, 1)
  assert.equal((stored[1]?.input as { base: number } | undefined)?.base, 7)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  win(seam)
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.equal(of("save.load").length, 0)
  assert.deepEqual(of("round.end").map((c) => c.input), [52])
})

test("a game in progress is kept, today's beside it, and a finished one is cleared", async () => {
  const { seam, of } = await ready()
  const g = played(seam.nextDeal("classic", "gentle"), 20)
  seam.keep(g, false)
  const day = new Game(dailyDeal("2027-01-01"))
  seam.keep(day, true)
  await seam.settled()
  const kept = lastStored(of)
  assert.deepEqual(Game.from(kept?.resume)?.state, g.state)
  assert.equal(kept?.today?.d, "2027-01-01")
  seam.finish(g)
  await seam.settled()
  assert.equal(lastStored(of)?.resume, null)
  assert.equal(lastStored(of)?.today?.d, "2027-01-01")
})

// ─── Rounds ──────────────────────────────────────────────────────────────────

test("a deal is one round: begun once, ended with the cards brought home, reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  const { h } = win(seam)
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [52])
  const report = of("report")[0]?.input as Record<string, unknown>
  assert.deepEqual([report["name"], report["patience"], report["deal"], report["won"], report["cards"]], ["game-over", "classic", "gentle", 1, 52])
  assert.equal(h.cards, 52)
  assert.equal(h.finds.length, 1)
  assert.deepEqual(h.opened.map((i) => i.id), ["acorn"], "the first win opens a hat")
  assert.equal(seam.visit.won, 1)
})

test("a deal left keeps the cards it brought home, and presses nothing", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  const g = played(seam.nextDeal("classic", "gentle"), 60)
  assert.ok(g.home > 0 && !g.won)
  const h = seam.finish(g)
  assert.equal(seam.save.cards, g.home)
  assert.equal(seam.save.played.classic, 1)
  assert.equal(seam.save.wins.classic, 0)
  assert.equal(h.finds.length, 0)
  assert.deepEqual(of("round.end").map((c) => c.input), [g.home])
})

test("a deal never touched counts for nothing", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.finish(new Game(seam.nextDeal("classic", "gentle")))
  assert.equal(seam.save.played.classic, 0)
  assert.equal(of("report").length, 0)
})

test("each deal is a new one, and the choice of game and mood is remembered", async () => {
  const { seam } = await ready()
  const seeds = Array.from({ length: 30 }, () => seam.nextDeal("classic", "kind").seed)
  assert.equal(new Set(seeds).size, 30)
  assert.equal(seam.save.mood, "kind")
  assert.equal(seam.nextDeal("cobweb", "gentle").variant, "cobweb")
  assert.equal(seam.save.game, "cobweb")
})

test("today's deal counts its day once", async () => {
  const { seam } = await ready()
  for (const first of [true, false]) {
    seam.beginRound()
    assert.equal(seam.finish(played(dailyDeal("2027-04-01"))).day, first)
  }
  assert.equal(seam.save.days.total, 1)
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  const { offer } = win(seam)
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("report").length, 0)
  assert.equal(offer, null)
  assert.equal(seam.save.wins.classic, 1, "the win itself is kept")
})

// ─── Offers ──────────────────────────────────────────────────────────────────

test(`a basket is offered after every ${CHEST_EVERY} wins, and only then`, async () => {
  const { seam } = await ready()
  const offers: (string | null)[] = []
  for (let i = 0; i < CHEST_EVERY * 3; i++) {
    const { offer } = win(seam)
    offers.push(offer)
    if (offer) await seam.ask("chest")
  }
  assert.deepEqual(offers, offers.map((_, i) => (i % CHEST_EVERY === CHEST_EVERY - 1 ? "chest" : null)))
})

test("no offer with problems off, in grace, or after time is up", async () => {
  for (const setup of ["off", "grace", "over"] as const) {
    const { seam, state } = await ready({ problems: setup !== "off" })
    if (setup === "grace") state.grace = true
    for (let i = 0; i < CHEST_EVERY - 1; i++) win(seam)
    if (setup === "over") state.over = true
    assert.equal(win(seam).offer, null, setup)
    assert.equal(seam.canDig(new Game(dailyDeal("2027-01-01"))), false, setup)
    assert.equal(await seam.ask("revive"), null, setup)
  }
})

test("a basket opened gives the next thing, worn at once; with nothing left to give none is offered", async () => {
  const { seam, of } = await ready()
  for (let i = 0; i < CHEST_EVERY; i++) win(seam)
  assert.equal(seam.pending, "chest")
  const answer = await seam.ask("chest")
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.secondsAdded, 30)
  const gift = answer?.gift
  assert.ok(gift && gift.shelf !== "games")
  assert.equal(seam.wearing(gift.shelf), gift.id)
  assert.ok(seam.fresh.includes(gift), "told on the next card, if the visit ends before this one's")
  assert.equal(seam.pending, null)
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
  seam.save.gifts.push(...GIFT_ORDER)
  for (let i = 0; i < CHEST_EVERY; i++) assert.equal(win(seam).offer, null)
})

test("a basket missed is spent with no gift; declined or unavailable it stays on offer", async () => {
  const { seam, answers, of } = await ready()
  for (let i = 0; i < CHEST_EVERY; i++) win(seam)
  for (const outcome of ["declined", "unavailable"] as const) {
    answers.ask.push({ outcome, secondsAdded: 0 })
    assert.equal((await seam.ask("chest"))?.outcome, outcome)
    assert.equal(seam.pending, "chest")
  }
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  assert.equal((await seam.ask("chest"))?.gift, null)
  assert.equal(seam.pending, null)
  assert.equal(await seam.ask("chest"), null, "a spent basket is not asked again")
  assert.deepEqual(
    of("report").filter((c) => (c.input as { name: string }).name === "offer").map((c) => (c.input as { outcome: string }).outcome),
    ["declined", "incorrect"],
    "unavailable is not reported",
  )
})

test("Burr can dig once a game, and every outcome comes back", async () => {
  const { seam, answers } = await ready()
  const g = new Game(dailyDeal("2027-01-01"))
  assert.equal(seam.canDig(g), true)
  for (const outcome of ["correct", "incorrect", "declined", "unavailable"] as const) {
    answers.ask.push({ outcome, secondsAdded: outcome === "correct" ? 30 : 0 })
    const answer = await seam.ask("revive")
    assert.equal(answer?.outcome, outcome)
    assert.equal(answer?.gift, null)
  }
  g.play(DIG)
  assert.equal(seam.canDig(g), false)
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, answers } = await ready()
  answers.ask.push(new Error("the host went away"))
  const { value, logged } = await quietly(() => seam.ask("revive"))
  assert.equal(value?.outcome, "unavailable")
  assert.equal(logged, 1)
})

// ─── The shop ────────────────────────────────────────────────────────────────

test("a price shows only where it can be paid; a buy spends through the host and is worn", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  state.owned = []
  const moth = () => seam.shop("back").find((e) => e.item.id === "moth")
  assert.equal(seam.shop("back").find((e) => e.item.id === "fern")?.action, "wear")
  assert.equal(moth()?.price, 100)
  assert.equal(moth()?.action, "buy")
  assert.equal(await seam.buy("back", "moth"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["back-moth"])
  assert.equal(seam.wearing("back"), "moth")
  assert.equal(seam.shop("back").find((e) => e.item.id === "gold")?.action, null, "50 points left: no buy")
})

test("a patience may be opened sooner, and then it is there to play", async () => {
  const { seam, state } = await ready()
  state.owned = []
  assert.equal(seam.hasGame("tangle"), false)
  assert.equal(await seam.buy("games", "tangle"), "bought")
  assert.equal(seam.hasGame("tangle"), true)
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own.push("back-gold")
  state.owned = []
  assert.equal(seam.shop("back").find((e) => e.item.id === "gold")?.have, false)
  state.owned = ["back-gold"]
  assert.equal(seam.shop("back").find((e) => e.item.id === "gold")?.have, true)
})

test("where the host keeps no record, a buy is stored until kept, and no spend is offered meanwhile", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  const { value } = await quietly(async () => {
    const bought = await seam.buy("table", "snow")
    assert.equal(seam.shop("table").every((e) => e.action !== "buy"), true, "no spend while a purchase is unkept")
    await seam.settled()
    return bought
  })
  assert.equal(value, "bought")
  assert.ok(of("save.store").length >= 3)
  assert.ok(lastStored(of)?.own.includes("table-snow"))
  assert.equal(seam.shop("table").some((e) => e.action === "buy"), true)
})

test("a declined spend changes nothing; wearing what one has not is refused", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("hat", "crown"), "declined")
  assert.equal(seam.wearing("hat"), "none")
  assert.deepEqual(seam.save.own, [])
  assert.equal(seam.wear("back", "gold"), false)
  assert.equal(seam.wear("back", "nothing"), false)
  seam.save.back = "gold"
  assert.equal(seam.wearing("back"), "fern", "a look no longer had falls back")
})

// ─── All four settings ───────────────────────────────────────────────────────

for (const wallet of [true, false]) {
  for (const problems of [true, false]) {
    test(`a session plays whole with points ${wallet ? "on" : "off"} and problems ${problems ? "on" : "off"}`, async () => {
      const { seam, of, state } = await ready({ wallet, problems })
      state.owned = wallet ? [] : null
      const offers = Array.from({ length: 4 }, () => win(seam).offer)
      assert.equal(offers.filter(Boolean).length, problems ? 3 : 0, "a basket not opened waits")
      if (problems) assert.equal((await seam.ask("chest"))?.outcome, "correct")
      else assert.equal(await seam.ask("chest"), null)
      const priced = SHELVES.flatMap((s) => seam.shop(s)).filter((e) => e.price !== null)
      assert.equal(priced.length > 0, wallet)
      assert.equal(await seam.buy("flourish", "stars"), wallet ? "bought" : null)
      await seam.settled()
      assert.equal(of("round.begin").length, of("round.end").length)
      assert.equal(of("problem.ask").length, problems ? 1 : 0)
      assert.equal(of("wallet.spend").length, wallet ? 1 : 0)
      assert.equal(seam.hasGame("three"), true, "play opens a patience either way")
    })
  }
}

test("a deal left for a new one can be taken back, whole, and its cards count once", () => {
  const { arcade } = fakeArcade()
  const seam = new Seam(arcade)
  const old = new Game(seam.nextDeal("classic", "gentle"))
  const line = readMoves((proofs as Record<string, Record<string, string>>)["classic"]?.[String(old.deal.seed)] as string) as number[]
  while (old.home < 9) old.play(line[old.moves.length] as number)
  seam.finish(old)
  assert.deepEqual([seam.save.cards, seam.save.played.classic], [9, 1])
  const fresh = new Game(seam.nextDeal("classic", "gentle"))
  const back = seam.takeBack(fresh)
  assert.ok(back)
  assert.deepEqual([back.deal, back.moves, back.state], [old.deal, old.moves, old.state])
  assert.equal(seam.takeBack(fresh), null, "once")
  assert.deepEqual(seam.nextDeal("classic", "gentle"), fresh.deal, "the untouched one is still the next")
  // Saved, read again, and won: the nine are not counted twice.
  const again = Game.from(JSON.parse(JSON.stringify(back.toData()))) as Game
  while (!again.won) again.play(line[again.moves.length] as number)
  seam.finish(again)
  assert.deepEqual([seam.save.cards, seam.save.played.classic, seam.save.wins.classic], [52, 1, 1])
  assert.equal(seam.save.aside, null, "a win leaves nothing to take back")
})

test("a deal is taken back only for one still untouched, and today's keeps its day", () => {
  const { arcade } = fakeArcade()
  const seam = new Seam(arcade)
  const daily = new Game(dailyDeal("2027-04-01"))
  daily.play(legalMoves(daily.state)[0] as number)
  seam.finish(daily)
  const fresh = new Game(seam.nextDeal("classic", "gentle"))
  fresh.play(legalMoves(fresh.state)[0] as number)
  assert.equal(seam.takeBack(fresh), null)
  fresh.undo()
  assert.equal(seam.takeBack(fresh)?.deal.day, "2027-04-01")
})

// ─── A save that comes late, or from another device ──────────────────────────

/** A child of many visits, with a deal half played and looks of their own. */
function oldHand(): SaveData {
  const s = emptySave()
  s.cards = 900
  s.wins.classic = 12
  s.back = "toadstool"
  s.table = "autumn"
  s.hat = "mushroom"
  s.mood = "kind"
  s.game = "cobweb"
  s.resume = { ...played({ variant: "cobweb", mood: "gentle", seed: Number(Object.keys(lines["cobweb"] ?? {})[0]) }, 20).toData(), i: 77 }
  return s
}

test("a deal begun before the save came replaces nothing in it: not the deal there, not the looks", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), chance: () => 0.3 })
  const loading = seam.load()
  const eager = new Game(seam.nextDeal("classic", "gentle"))
  seam.keep(eager, false)
  const old = oldHand()
  release({ ok: true, save: { data: JSON.parse(JSON.stringify(old)) as Json, revision: 9 } })
  await loading
  await seam.settled()
  const kept = lastStored(fake.of)
  assert.deepEqual(kept?.resume, old.resume)
  // And after the first move in the deal on the table.
  eager.play(legalMoves(eager.state)[0] as number)
  seam.keep(eager, false)
  await seam.settled()
  assert.deepEqual(lastStored(fake.of)?.waiting, [old.resume])
  assert.deepEqual([kept?.back, kept?.table, kept?.hat, kept?.mood, kept?.game, kept?.cards], ["toadstool", "autumn", "mushroom", "kind", "cobweb", 900])
})

test("even with cards already moved, the deal in the save is set aside, never lost", async () => {
  const fake = fakeArcade()
  const old = oldHand()
  fake.answers.load.push({ ok: false, code: "unavailable" })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), chance: () => 0.3 })
  await quietly(() => seam.load())
  const g = played(seam.nextDeal("classic", "gentle"), 5)
  fake.answers.store.push({ ok: false, code: "stale", save: { data: JSON.parse(JSON.stringify(old)) as Json, revision: 9 } })
  seam.keep(g, false)
  await seam.settled()
  const kept = lastStored(fake.of)
  assert.equal(kept?.resume?.i, g.id)
  assert.deepEqual(kept?.waiting, [old.resume])
  seam.finish(g)
  seam.nextWaiting()
  assert.deepEqual(seam.save.resume, old.resume, "it is the next to go on")
  assert.deepEqual(seam.save.waiting, [])
  assert.equal(kept?.back, "toadstool")
})

test("a deal that is over does not come back from an older save", async () => {
  const { seam, answers, of } = await ready()
  const g = played(seam.nextDeal("classic", "gentle"), 30)
  seam.keep(g, false)
  await seam.settled()
  const older = JSON.parse(JSON.stringify(lastStored(of))) as Json
  answers.store.push({ ok: false, code: "stale", save: { data: older, revision: 20 } })
  seam.finish(g)
  await seam.settled()
  assert.equal(lastStored(of)?.resume, null)
})

test("the basket's count is kept: a child who wins once a visit is offered one", async () => {
  let kept: SaveData | undefined
  const offers: (string | null)[] = []
  for (let visit = 0; visit < 4; visit++) {
    const fake = fakeArcade()
    if (kept) fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: visit } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), chance: () => 0.3 })
    await seam.load()
    const { offer } = win(seam)
    offers.push(offer)
    if (offer) await seam.ask("chest")
    await seam.settled()
    kept = lastStored(fake.of)
  }
  assert.deepEqual(offers, [null, "chest", null, "chest"])
})

test("cards count as they come home, in a deal never finished, and once each", async () => {
  const { seam } = await ready()
  const g = new Game(seam.nextDeal("classic", "gentle"))
  const line = readMoves(lines["classic"]?.[String(g.deal.seed)] ?? "") as number[]
  while (g.home < 14) {
    g.play(line[g.moves.length] as number)
    seam.keep(g, false)
  }
  assert.equal(seam.save.cards, 14)
  while (g.home > 6) {
    g.undo()
    seam.keep(g, false)
  }
  while (!g.won) {
    g.play(line[g.moves.length] as number)
    seam.keep(g, false)
  }
  const h = seam.finish(g)
  assert.equal(seam.save.cards, 52)
  assert.deepEqual(h.opened.map((i) => i.id), ["acorn"])
})

test("yesterday's deal, unfinished, goes on as any other", async () => {
  const { seam } = await ready()
  seam.keep(played({ ...dailyDeal("2027-04-01") }, 20), true)
  seam.settleDay("2027-04-01")
  assert.ok(seam.save.today)
  seam.settleDay("2027-04-02")
  assert.equal(seam.save.today, null)
  const on = Game.from(seam.save.resume)
  assert.equal(on?.moves.length, 20)
  assert.equal(on?.deal.day, undefined)
})

test("yesterday's deal, unfinished, is kept with another in hand and a third set aside, and goes on when the one in hand is done", async () => {
  const { seam } = await ready()
  const left = played(seam.nextDeal("classic", "gentle"), 12)
  seam.keep(left, false)
  seam.finish(left)
  const inHand = played(seam.nextDeal("classic", "gentle"), 12)
  seam.keep(inHand, false)
  const daily = played({ ...dailyDeal("2027-04-01") }, 20)
  seam.keep(daily, true)
  seam.settleDay("2027-04-02")
  const { today, resume, aside, waiting } = seam.save
  assert.equal(today, null)
  assert.deepEqual([resume?.s, aside?.s, waiting.map((g) => g.s)], [inHand.deal.seed, left.deal.seed, [daily.deal.seed]])
  seam.finish(inHand)
  const on = seam.goesOn()
  assert.deepEqual([on?.deal.seed, on?.moves.length, on?.deal.day], [daily.deal.seed, 20, undefined])
})

test("day after day, a deal begun and left: the newest are kept, and one too long to wait has a place too", async () => {
  const { seam } = await ready()
  seam.keep(played(seam.nextDeal("classic", "gentle"), 12), false)
  for (let d = 1; d <= 6; d++) {
    const day = `2027-04-0${d}`
    seam.keep(played({ ...dailyDeal(day) }, 10 + d), true)
    seam.settleDay(`2027-04-0${d + 1}`)
    assert.equal(seam.save.waiting.at(-1)?.s, dailyDeal(day).seed, day)
  }
  const long = new Game(dailyDeal("2027-04-07"))
  const rng = new Rng(4)
  // Cards laid to and fro, and the pile turned: there is always a move in Fern Path.
  while (long.moves.length < 2900) {
    const moves = legalMoves(long.state).filter((m) => long.can(m))
    const laid = moves.filter((m) => m >= 0)
    assert.ok(moves.length > 0)
    long.play(rng.pick(laid.length > 0 ? laid : moves))
  }
  seam.keep(long, true)
  assert.ok(long.toData().p.length > 4000)
  seam.settleDay("2027-04-08")
  assert.ok([seam.save.aside, ...seam.save.waiting].some((g) => g?.s === long.deal.seed))
})

test("Play deals the child's own patience, each new one as it opens, and now and then another", async () => {
  const { seam } = await ready()
  const dealt = (n: number) => Array.from({ length: n }, () => {
    const d = seam.playDeal()
    seam.save.played[d.variant]++
    return d.variant
  })
  assert.deepEqual(dealt(4), ["classic", "classic", "classic", "classic"], "nothing else is open")
  seam.save.cards = 100
  assert.deepEqual(dealt(4), ["three", "classic", "classic", "three"])
  seam.save.cards = 650
  const all = dealt(60)
  assert.deepEqual(new Set(all), new Set(["classic", "three", "cobweb", "windfall", "burrows"]))
  assert.ok(all.filter((v) => v === "classic").length >= 36, "mostly the child's own")
  // Chosen by hand: that one, and several more of it.
  assert.equal(seam.nextDeal("cobweb", "gentle").variant, "cobweb")
  assert.deepEqual(dealt(5), ["cobweb", "cobweb", "cobweb", "cobweb", "cobweb"])
  assert.notEqual(dealt(1)[0], "cobweb")
  assert.equal(seam.playsNext().variant, "cobweb", "and what the title says is what is dealt")
})

test("Play's visit to another patience is gentle whatever the child chose for their own, begins with its kindest deal, and never follows a loss", async () => {
  const { seam } = await ready()
  seam.save.cards = 100
  seam.choose("mood", "kind")
  const lose = () => {
    const g = new Game(seam.playDeal())
    g.play(legalMoves(g.state)[0] as number)
    seam.finish(g)
    return g.deal
  }
  for (let i = 0; i < 12; i++) assert.deepEqual([lose()].map((d) => [d.variant, d.mood]), [["classic", "kind"]], "one who only loses stays at home")
  const own = seam.playDeal()
  assert.equal(own.variant, "classic")
  seam.save.played.classic++
  assert.deepEqual(seam.playsNext(), { variant: "three", mood: "gentle" })
  const visit = seam.playDeal()
  assert.deepEqual([visit.variant, visit.mood, visit.seed], ["three", "gentle", gentleSeeds("three")[0]])
  assert.equal(seam.save.mood, "kind", "and the child's own mood stands")
  // Lost: Play keeps away from it for a good while.
  const g = new Game(visit)
  g.play(legalMoves(g.state)[0] as number)
  seam.finish(g)
  const next = Array.from({ length: 19 }, () => seam.playDeal().variant)
  assert.ok(!next.includes("three"), next.join(" "))
  assert.ok(Array.from({ length: 6 }, () => seam.playDeal().variant).includes("three"), "but not for ever")
})

test("a deal that waited and has to give way is never dropped in silence", async () => {
  const { seam } = await ready()
  seam.keep(played(seam.nextDeal("classic", "gentle"), 12), false)
  const day = (d: number) => `2027-05-${String(d).padStart(2, "0")}`
  for (let d = 1; d <= 12; d++) {
    seam.keep(played({ ...dailyDeal(day(d)) }, 10), true)
    seam.settleDay(day(d + 1))
    assert.deepEqual([seam.save.waiting.length, seam.hasSwept], [d, false], "twelve have room")
  }
  seam.keep(played({ ...dailyDeal(day(13)) }, 10), true)
  seam.settleDay(day(14))
  assert.equal(seam.save.waiting.length, 12)
  assert.equal(seam.hasSwept, true)
  assert.equal(readSave(JSON.parse(JSON.stringify(seam.save))).swept, 1, "kept until it has been said")
  seam.saidSwept()
  assert.equal(seam.hasSwept, false)
})

test("a deal taken back brings back what Play was going to do", async () => {
  const { seam } = await ready()
  seam.save.cards = 100
  const old = played(seam.nextDeal("classic", "gentle"), 12)
  seam.keep(old, false)
  seam.finish(old)
  const other = new Game(seam.nextDeal("three", "kind"))
  assert.ok(seam.takeBack(other))
  assert.deepEqual([seam.save.game, seam.save.mood, seam.save.tour], ["classic", "gentle", 5])
})

test("the finales take turns: the one chosen every other win, the others between", async () => {
  const { seam } = await ready()
  assert.equal(seam.finale(), "leaves")
  seam.save.wins.classic = 5
  seam.save.cards = 900
  const seen = Array.from({ length: 8 }, (_, i) => {
    seam.save.wins.classic = 5 + i
    return seam.finale()
  })
  assert.deepEqual(seen, ["leaves", "petals", "leaves", "fireflies", "leaves", "petals", "leaves", "fireflies"])
})

test("a losing child's wins in a row do not come back from an older save", async () => {
  const { seam, answers } = await ready()
  for (let i = 0; i < 3; i++) win(seam)
  await seam.settled()
  const older = JSON.parse(JSON.stringify(seam.save)) as Json
  answers.store.push({ ok: false, code: "stale", save: { data: older, revision: 30 } })
  seam.finish(played(seam.nextDeal("classic", "gentle"), 12))
  await seam.settled()
  assert.equal(seam.save.run.gentle, 0)
})

test("a new guest comes in the first deal, the next two deals on, and each is remembered", async () => {
  const { seam } = await ready()
  assert.equal(seam.oldGuest(), null)
  assert.equal(seam.guest()?.shape, "ladybird")
  assert.equal(seam.guest(), null, "one is enough")
  win(seam)
  assert.equal(seam.guest(), null)
  win(seam)
  assert.equal(seam.guest()?.shape, "snail")
  assert.deepEqual(seam.save.guests.slice(0, 3), [1, 1, 0])
  assert.ok(["ladybird", "snail"].includes(seam.oldGuest()?.shape ?? ""))
})

test("a trickier deal is spoken of after four gentle wins in a row, and not again at once", async () => {
  const { seam } = await ready()
  const said = Array.from({ length: 8 }, () => {
    win(seam)
    return seam.offerTrickier()
  })
  assert.deepEqual(said, [false, false, false, true, false, false, false, true])
  for (let i = 0; i < 3; i++) win(seam)
  seam.finish(played(seam.nextDeal("classic", "gentle"), 20))
  win(seam)
  assert.equal(seam.offerTrickier(), false, "a deal left begins the count again")
})

test("what a child opened and has not been shown waits in the save for the next card", async () => {
  const { seam, of } = await ready()
  seam.save.cards = 95
  const g = played(seam.nextDeal("classic", "gentle"), 0)
  const line = readMoves(lines["classic"]?.[String(g.deal.seed)] ?? "") as number[]
  while (g.home < 6) g.play(line[g.moves.length] as number)
  seam.keep(g, false)
  await seam.settled()
  assert.deepEqual(lastStored(of)?.unseen, ["games:three"])
  while (!g.won) g.play(line[g.moves.length] as number)
  assert.deepEqual(seam.finish(g).opened.map((i) => i.id), ["three", "acorn"])
  assert.deepEqual(seam.fresh.map((i) => i.id), ["three", "acorn"], "a finale cut short does not lose them")
  seam.shown(seam.fresh.slice(0, 1))
  assert.deepEqual(seam.fresh.map((i) => i.id), ["acorn"])
})

test("what a right answer dug up is in the save before anything is shown", async () => {
  const { seam, of } = await ready()
  const g = played(seam.nextDeal("classic", "gentle"), 12)
  const home = g.home
  assert.equal((await seam.ask("revive"))?.outcome, "correct")
  assert.equal(seam.dig(g)?.dug.length, 3)
  await seam.settled()
  const kept = Game.from(lastStored(of)?.resume)
  assert.equal(kept?.home, home + 3)
  assert.equal(kept?.dug, true)
})
