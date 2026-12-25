// The seam with the kit, against a fake Arcade: the save and away time, the
// visit's round, offers in each outcome, and the decor shop, with points and
// problems each on or off.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { earnedForScales } from "../model/economy.ts"
import { emptySave, writeSave } from "../model/save.ts"
import { buy, rates, tick } from "../model/state.ts"
import { SKUS } from "../model/wardrobe.ts"
import { Seam, STORE_EVERY_MS } from "./seam.ts"

type Call = { method: string; input: unknown }

const HOUR = 3_600_000
const NOW = 1_800_000_000_000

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
  const answers = { load: [] as LoadResult[], store: [] as StoreResult[], spend: [] as SpendResult[], ask: [] as ProblemResult[] }
  let revision = 0
  const arcade: Arcade = {
    game: "sparkscale",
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
  const of = (method: string) => calls.filter((c) => c.method === method)
  return { arcade, calls, of, state, answers }
}

/** A clock the test moves, and waits that do not wait. */
function clock(start = NOW) {
  let now = start
  return { now: () => now, advance: (ms: number) => (now += ms), wait: async () => {} }
}

/** A stored save from `hoursAgo` hours ago, a few stations in. */
function savedPlace(hoursAgo: number) {
  const save = emptySave(3)
  save.state.run.lv = [20, 12, 0, 0, 0]
  save.state.run.ot = [6, 5, 0, 0, 0]
  save.state.run.pearls = 500
  return { ok: true as const, save: { data: writeSave(save, NOW - hoursAgo * HOUR) as unknown as Json, revision: 4 } }
}

const SETUPS = [
  { name: "points and problems on", wallet: true, problems: true },
  { name: "points off, problems on", wallet: false, problems: true },
  { name: "points on, problems off", wallet: true, problems: false },
  { name: "points and problems off", wallet: false, problems: false },
] as const

for (const setup of SETUPS) {
  test(`${setup.name}: a whole visit loads, earns away time, offers only what can be asked, and keeps the save`, async () => {
    const fake = fakeArcade({ wallet: setup.wallet, problems: setup.problems })
    const t = clock()
    fake.answers.load.push(savedPlace(5))
    const seam = new Seam(fake.arcade, t)
    assert.equal(await seam.load(), true)
    // Five hours away, counted up to the cap.
    assert.ok(seam.away)
    const cap = rates(seam.state).mults.awayHours * 3600
    assert.equal(seam.away.counted, cap)
    assert.equal(seam.boostOffered, setup.problems)
    seam.beginRound()
    assert.equal(fake.of("round.begin").length, 1)
    // The crate is offered only where a problem can be asked.
    seam.state.crate = true
    assert.equal(seam.crateOffered, setup.problems)
    if (!setup.problems) assert.equal(await seam.ask("chest"), null)
    // Decor is for sale only with points on.
    const roofs = seam.shop("roof")
    assert.equal(
      roofs.some((r) => r.action === "buy"),
      setup.wallet,
    )
    assert.ok(roofs.some((r) => r.action === "wear"), "the first roof is worn by anyone")
    // Taking the away pearls without a problem works everywhere.
    const before = seam.state.run.pearls
    assert.ok(seam.collectAway(1) > 0)
    assert.ok(seam.state.run.pearls > before)
    assert.equal(seam.away, null)
    seam.timeUp()
    await seam.settled()
    const report = fake.of("report").find((c) => (c.input as { name: string }).name === "visit")
    assert.ok(report, "the visit is reported")
    assert.equal(fake.of("round.end").length, 1)
    assert.ok(fake.of("save.store").length >= 1, "the save is kept at the end")
    const last = fake.of("save.store").at(-1)?.input as { data: { t: number }; base: number }
    assert.equal(last.data.t, NOW)
    assert.ok(last.base >= 4, "the revision never goes down")
  })
}

test("no save, or a save from moments ago: no welcome card", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, clock())
  assert.equal(await seam.load(), false)
  assert.equal(seam.away, null)
  const again = fakeArcade()
  again.answers.load.push(savedPlace(10 / 3600))
  const seam2 = new Seam(again.arcade, clock())
  await seam2.load()
  assert.equal(seam2.away, null)
})

test("a clock set backwards since the save gives nothing and takes nothing", async () => {
  const fake = fakeArcade()
  fake.answers.load.push(savedPlace(-30))
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  assert.equal(seam.away, null)
  assert.equal(seam.state.run.pearls, 500)
  assert.deepEqual(seam.state.run.lv, [20, 12, 0, 0, 0])
})

test("the crate: right opens it, wrong leaves it shut, declined and unavailable leave it on the dock", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  seam.beginRound()
  const s = seam.state
  s.run.ot = [3, 0, 0, 0, 0]
  for (const [outcome, opened, still] of [
    ["declined", false, true],
    ["unavailable", false, true],
    ["incorrect", false, false],
    ["correct", true, false],
  ] as const) {
    s.crate = true
    const before = s.run.pearls
    fake.answers.ask.push({ outcome, secondsAdded: outcome === "correct" ? 60 : 0 })
    const answer = await seam.ask("chest")
    assert.ok(answer)
    assert.equal(answer.outcome, outcome)
    assert.equal(s.run.pearls > before, opened, outcome)
    assert.equal(s.crate, still, outcome)
    assert.equal(answer.seconds, outcome === "correct" ? 60 : 0)
  }
  const offers = fake.of("report").filter((c) => (c.input as { name: string }).name === "offer")
  assert.deepEqual(
    offers.map((c) => (c.input as { outcome: string }).outcome),
    ["declined", "incorrect", "correct"],
    "an unavailable problem is not reported",
  )
})

test("the welcome card's offer: right doubles the away pearls, wrong still gives them, declined keeps the card", async () => {
  for (const [outcome, factor, kept] of [
    ["correct", 2, false],
    ["incorrect", 1, false],
    ["declined", 0, true],
  ] as const) {
    const fake = fakeArcade()
    fake.answers.load.push(savedPlace(1))
    const seam = new Seam(fake.arcade, clock())
    await seam.load()
    const away = seam.away?.pearls ?? 0
    assert.ok(away > 0)
    const before = seam.state.run.pearls
    fake.answers.ask.push({ outcome, secondsAdded: 0 })
    await seam.ask("boost")
    assert.ok(Math.abs(seam.state.run.pearls - before - away * factor) < 1e-6 * away, outcome)
    assert.equal(seam.away !== null, kept, outcome)
  }
})

test("nothing is asked while time is up or in the grace", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  seam.state.crate = true
  fake.state.grace = true
  assert.equal(seam.canAsk(), false)
  assert.equal(await seam.ask("chest"), null)
  fake.state.grace = false
  fake.state.over = true
  assert.equal(await seam.ask("chest"), null)
  assert.equal(fake.of("problem.ask").length, 0)
})

test("decor bought where the host keeps a record: owned from the host, worn at once", async () => {
  const fake = fakeArcade({ balance: 500 })
  fake.state.owned = []
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  assert.equal(await seam.buy("roof", "cherry"), "bought")
  assert.ok(seam.owned().has("roof-cherry"))
  assert.equal(seam.wearing("roof"), "cherry")
  // Already had: nothing to buy again.
  assert.equal(await seam.buy("roof", "cherry"), null)
})

test("decor bought where the host keeps no record: kept in the save, no other spend until it is stored", async () => {
  const fake = fakeArcade({ balance: 500 })
  fake.answers.store.push({ ok: false, code: "unavailable" } as StoreResult)
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  const bought = seam.buy("roof", "cherry")
  assert.equal(await bought, "bought")
  assert.ok(seam.save.own.includes("roof-cherry"))
  await seam.settled()
  const stores = fake.of("save.store").map((c) => (c.input as { data: { own: string[] } }).data.own)
  assert.ok(stores.at(-1)?.includes("roof-cherry"), "stored again until kept")
})

test("a refused spend changes nothing", async () => {
  const fake = fakeArcade({ balance: 500 })
  fake.state.owned = []
  fake.answers.spend.push({ ok: false, code: "declined" } as SpendResult)
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  assert.equal(await seam.buy("roof", "cherry"), "declined")
  assert.equal(seam.wearing("roof"), "cedar")
  assert.equal(seam.save.own.length, 0)
})

test("not enough points: shown, not offered", async () => {
  const fake = fakeArcade({ balance: 50 })
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  const cherry = seam.shop("roof").find((i) => i.item.id === "cherry")
  assert.equal(cherry?.price, 100)
  assert.equal(cherry?.action, null)
  assert.equal(await seam.buy("roof", "cherry"), null)
})

test("decor earned by play is worn with no points at all", async () => {
  const fake = fakeArcade({ wallet: false })
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  seam.state.life.dragons = 6000
  assert.ok(seam.wear("roof", "cherry"))
  assert.equal(seam.wearing("roof"), "cherry")
})

test("the save is stored at most every few seconds while playing, at once when it matters", async () => {
  const fake = fakeArcade()
  const t = clock()
  const seam = new Seam(fake.arcade, t)
  await seam.load()
  await seam.store()
  await seam.store()
  assert.equal(fake.of("save.store").length, 1)
  t.advance(STORE_EVERY_MS + 1)
  await seam.store()
  assert.equal(fake.of("save.store").length, 2)
  await seam.store(true)
  assert.equal(fake.of("save.store").length, 3)
})

test("another device saved first: the further place wins and both collections stay", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  seam.state.book["moss"] = 4
  const other = emptySave(9)
  other.state.mountain = 2
  other.state.book["golden"] = 1
  other.own = ["pip-rose"]
  fake.answers.store.push({ ok: false, code: "stale", save: { data: writeSave(other, NOW - 1000) as unknown as Json, revision: 7 } } as StoreResult)
  await seam.store(true)
  await seam.settled()
  assert.equal(seam.state.mountain, 2)
  assert.equal(seam.state.book["moss"], 4)
  assert.equal(seam.state.book["golden"], 1)
  assert.ok(seam.save.own.includes("pip-rose"))
  const last = fake.of("save.store").at(-1)?.input as { base: number }
  assert.equal(last.base, 7)
})

test("the move is reported and kept", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  seam.state.run.earned = earnedForScales(0, 4)
  assert.ok(seam.move("soap"))
  await seam.settled()
  assert.ok(fake.of("report").some((c) => (c.input as { name: string; mountain: number }).name === "move" && (c.input as { mountain: number }).mountain === 1))
  assert.ok(fake.of("save.store").length >= 1)
})

test("with saves unavailable nothing is stored and nothing is sold", async () => {
  const fake = fakeArcade({ saves: false })
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  await seam.store(true)
  assert.equal(fake.of("save.store").length, 0)
  assert.ok(seam.shop("roof").every((i) => i.action !== "buy"))
})

test("away pearls are never lost: the save keeps its old time until they are taken, and time-up gives them", async () => {
  const fake = fakeArcade()
  fake.answers.load.push(savedPlace(1))
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  const away = seam.away?.pearls ?? 0
  assert.ok(away > 0)
  await seam.store(true)
  await seam.settled()
  const first = fake.of("save.store").at(-1)?.input as { data: { t: number } }
  assert.equal(first.data.t, NOW - HOUR, "the away time is still counted from the old save")
  seam.beginRound()
  const before = seam.state.run.pearls
  seam.timeUp()
  await seam.settled()
  assert.ok(Math.abs(seam.state.run.pearls - before - away) < 1e-6 * away)
  const last = fake.of("save.store").at(-1)?.input as { data: { t: number; state: { run: { pearls: number } } } }
  assert.equal(last.data.t, NOW)
  assert.ok(last.data.state.run.pearls >= before + away * 0.999)
})

test("a save that could not be read: no decor is sold unless the host keeps the record", async () => {
  const fake = fakeArcade({ balance: 500 })
  fake.answers.load.push({ ok: false, code: "unavailable" } as LoadResult)
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  assert.ok(seam.shop("roof").every((i) => i.action !== "buy"))
  assert.equal(await seam.buy("roof", "cherry"), null)
  const kept = fakeArcade({ balance: 500 })
  kept.state.owned = []
  kept.answers.load.push({ ok: false, code: "unavailable" } as LoadResult)
  const seam2 = new Seam(kept.arcade, clock())
  await seam2.load()
  assert.ok(seam2.shop("roof").some((i) => i.action === "buy"))
})

/** The page opened again on the save the host was last given. */
async function opened(fake: ReturnType<typeof fakeArcade>, t: ReturnType<typeof clock>): Promise<Seam> {
  const last = fake.of("save.store").at(-1)?.input as { data: Json; base: number } | undefined
  assert.ok(last, "something was stored")
  fake.answers.load.push({ ok: true, save: { data: last.data, revision: last.base + 1 } })
  const seam = new Seam(fake.arcade, t)
  await seam.load()
  return seam
}

test("closing the page during each of the first goals takes none away", async () => {
  // What a child does for each of the first three, in every order.
  const steps = {
    splash: (seam: Seam) => void tick(seam.state, 0.1, { taps: 20 }),
    otters: (seam: Seam) => {
      seam.state.run.pearls = 1e4
      assert.ok(buy(seam.state, { kind: "otter", station: 0 }))
      tick(seam.state, 0.1)
    },
    open: (seam: Seam) => {
      seam.state.run.pearls = 1e4
      assert.ok(buy(seam.state, { kind: "open", station: 1 }))
      tick(seam.state, 0.1)
    },
  }
  const orders = [["splash", "otters", "open"], ["splash", "open", "otters"], ["otters", "splash", "open"], ["otters", "open", "splash"], ["open", "splash", "otters"], ["open", "otters", "splash"]] as const
  for (const gone of [2_000, 50_000]) {
    for (const order of orders) {
      const fake = fakeArcade()
      const t = clock()
      let seam = new Seam(fake.arcade, t)
      await seam.load()
      const kinds = seam.state.goals.map((g) => g.kind)
      assert.deepEqual(kinds, ["splash", "otters", "open"])
      for (const [n, step] of order.entries()) {
        const said = `${order.join(", ")}: closed after ${n}, for ${gone} ms`
        // Closed, and opened again.
        await seam.store(true)
        t.advance(gone)
        const before = structuredClone(seam.state.goals)
        seam = await opened(fake, t)
        assert.deepEqual(seam.state.goals, before, said)
        assert.equal(seam.state.goals.filter((g) => g.done).length, n, said)
        const [goals, had] = [seam.state.life.goals, seam.state.goals.find((g) => g.kind === step)]
        assert.ok(had && had.reward >= 20)
        steps[step](seam)
        assert.equal(seam.state.life.goals, goals + 1, `${said}: ${step} is met and pays`)
      }
      assert.ok(seam.state.goals.every((g) => !g.done) && seam.state.goals.length === 3, "and then come three more")
    }
  }
})

test("later goals too are as they were when the page is back within a minute; after longer, one never begun makes way", async () => {
  for (const [gone, same] of [[5_000, true], [3 * HOUR, false]] as const) {
    const fake = fakeArcade()
    const t = clock()
    let seam = new Seam(fake.arcade, t)
    await seam.load()
    const s = seam.state
    s.life.goals = 9
    s.run.lv[1] = 3
    s.goals = [{ kind: "splash", target: 50, at: -1, from: 0, reward: 30, done: true }, { kind: "greet", target: 1, at: -1, from: 0, reward: 30, done: false }, { kind: "otters", target: 5, at: -1, from: 0, reward: 30, done: false }]
    const before = structuredClone(s.goals)
    await seam.store(true)
    t.advance(gone)
    seam = await opened(fake, t)
    if (same) assert.deepEqual(seam.state.goals, before)
    else assert.ok(seam.state.goals.every((g) => !g.done), "a new three")
  }
})

test("a page opened again within a moment keeps its goals with the welcome card still open, and with the clock set back a little", async () => {
  for (const [who, hours, back] of [["the welcome card open", 5, 2_000], ["the clock a second behind", 0, -1_000]] as const) {
    const fake = fakeArcade()
    const t = clock()
    let seam = new Seam(fake.arcade, t)
    await seam.load()
    seam.state.run.ot[0] = 2
    seam.state.run.lv[0] = 5
    await seam.store(true)
    t.advance(hours * HOUR)
    seam = await opened(fake, t)
    assert.equal(seam.away !== null, hours > 0, who)
    const pearls = seam.away?.pearls
    tick(seam.state, 0.1, { taps: 20 })
    const before = structuredClone(seam.state.goals)
    assert.ok(before.some((g) => g.done) && before.some((g) => !g.done), who)
    await seam.store(true)
    t.advance(back)
    seam = await opened(fake, t)
    assert.deepEqual(seam.state.goals, before, who)
    // The pearls earned while away wait as they did.
    if (pearls !== undefined) assert.ok((seam.away?.pearls ?? 0) >= pearls, "nothing of the welcome is lost")
  }
})

test("a goal met on another device is not paid again here", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, clock())
  await seam.load()
  const other = structuredClone(seam.save)
  other.state.run.pearls = 1e4
  other.state.run.earned = 1e4
  assert.ok(buy(other.state, { kind: "open", station: 1 }))
  tick(other.state, 0.1)
  assert.equal(other.state.life.goals, 1)
  fake.answers.store.push({ ok: false, code: "stale", save: { data: writeSave(other, NOW) as unknown as Json, revision: 7 } } as StoreResult)
  await seam.store(true)
  await seam.settled()
  assert.equal(seam.state.run.lv[1], 1, "the further place is here now")
  tick(seam.state, 0.1)
  assert.equal(seam.state.life.goals, 1)
  assert.equal(seam.state.goals.length, 3)
})
