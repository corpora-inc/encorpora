// The seam with the kit, against a fake Arcade: the save, rounds, the egg in
// each outcome, and the shop, in each of the four ways an adult can set
// points and problems.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { GIFT_ORDER, ITEMS, SKUS } from "../catalog.ts"
import type { Kind } from "../core/bank.ts"
import { Play } from "../core/play.ts"
import { deal } from "../core/scramble.ts"
import { dailyPuzzle, slotOf } from "../core/daily.ts"
import { fullSave } from "../full.ts"
import { emptySave, mergeSaves, type Open, readSave, recordWin, type SaveData, today } from "../save.ts"
import { EGG_SEEDS, Seam } from "./seam.ts"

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
    game: "latticelark",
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
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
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

const small: Kind = { size: 4, pattern: "plain", tier: 1 }
const large: Kind = { size: 9, pattern: "plain", tier: 4 }
const playOf = (kind: Kind) => {
  const p = deal(kind, 0, 7)
  return new Play(p.shape, p.givens, p.solution)
}
/** The same, every square found by the child. */
const solved = (kind: Kind) => {
  const p = playOf(kind)
  for (const [c, v] of p.solution.entries()) if (!p.val[c]) p.put(c, v)
  return p
}
/** A puzzle of a kind, begun and won, and whether an egg lies on its card. */
const win = (seam: Seam, kind: Kind = small, date = "") => {
  seam.beginRound()
  const result = seam.win(`${date ? "d" : ""}${kind.size}` as "4", kind, date, solved(kind), 9)
  return { ...result, egg: seam.offerEgg() }
}

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read and merged in, its choices kept", async () => {
  const fake = fakeArcade()
  const old = emptySave(55)
  recordWin(old, small, true, "")
  old.garden = "orchard"
  old.prefs.size = 9
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { salt: 7 })
  assert.equal(await seam.load(), true)
  assert.equal(seam.save.wins["4-plain-1"], 1)
  assert.equal(seam.save.garden, "orchard")
  assert.equal(seam.save.prefs.size, 9)
  assert.equal(seam.save.salt, 55, "the child's own walk through the puzzles goes on")
  await seam.store()
  assert.equal((fake.of("save.store")[0]?.input as { base: number } | undefined)?.base, 4)
})

test("nothing is stored before the load answers, and play begun meanwhile is not lost", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Seam(fake.arcade, { salt: 7 })
  const loading = seam.load()
  seam.keep("4", { kind: small, turn: 0, salt: 7, date: "" }, playOf(small))
  const storing = seam.store()
  await Promise.resolve()
  assert.equal(fake.of("save.store").length, 0)
  release({ ok: true, save: null })
  await loading
  await storing
  assert.ok(lastStored(fake.of)?.open["4"])
})

test("a load that throws or fails is logged and play goes on", async () => {
  for (const kind of ["throws", "fails"]) {
    const fake = fakeArcade()
    if (kind === "throws") fake.arcade.saves.load = () => Promise.reject(new Error("gone"))
    else fake.answers.load.push({ ok: false, code: "unavailable" })
    const seam = new Seam(fake.arcade, { salt: 7 })
    const { value, logged } = await quietly(() => seam.load())
    assert.equal(value, false)
    assert.equal(logged, 1)
    assert.equal(seam.isLoaded, true)
  }
})

test("a stale store merges the other device's save and tries again", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave(3)
  recordWin(theirs, large, true, "")
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 7 } })
  recordWin(seam.save, small, true, "")
  await seam.store()
  const stored = of("save.store")
  assert.equal(stored.length, 2)
  assert.deepEqual(lastStored(of)?.wins, { "4-plain-1": 1, "9-plain-4": 1 })
  assert.equal((stored[1]?.input as { base: number } | undefined)?.base, 7)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  win(seam)
  await seam.settled()
  assert.equal(of("save.store").length + of("save.load").length, 0)
  assert.deepEqual(of("round.end").map((c) => c.input), [9])
})

test("an open puzzle is kept, a won one is cleared, and the next of its size is another", async () => {
  const { seam, of } = await ready()
  seam.keep("9", { kind: large, turn: 0, salt: 7, date: "" }, playOf(large))
  seam.keep("4", { kind: small, turn: 0, salt: 7, date: "" }, playOf(small))
  await seam.settled()
  assert.deepEqual(Object.keys(lastStored(of)?.open ?? {}).sort(), ["4", "9"])
  win(seam, small)
  await seam.settled()
  assert.deepEqual(Object.keys(lastStored(of)?.open ?? {}), ["9"])
  assert.equal(seam.turn(4), 1)
  assert.equal(seam.turn(9), 0)
  seam.drop("9")
  assert.equal(seam.turn(9), 1)
  assert.equal(seam.save.open["9"], undefined)
})

test("a half-done puzzle put aside is taken up again, and won without moving the walk on", async () => {
  const { seam, of } = await ready()
  seam.keep("9", { kind: large, turn: 0, salt: 7, date: "" }, playOf(large))
  seam.setAside("9")
  assert.equal(seam.turn(9), 1)
  await seam.settled()
  assert.equal(lastStored(of)?.aside.length, 1)
  const waits = seam.waiting(large)
  assert.ok(waits)
  seam.takeUp(waits)
  assert.equal(seam.save.aside.length, 0)
  seam.keep("9", { kind: large, turn: 0, salt: 7, date: "" }, playOf(large))
  win(seam, large)
  assert.equal(seam.turn(9), 1, "the next puzzle was never seen: it is not skipped")
  assert.deepEqual(seam.save.gone, ["9-7-0"])
})

// ─── Rounds ──────────────────────────────────────────────────────────────────

test("a puzzle is one round: begun once, ended with its squares, reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  const r = win(seam)
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [9])
  assert.deepEqual(of("report").map((c) => c.input), [{ name: "puzzle-finished", size: 4, pattern: "plain", strength: 1, helped: 0, daily: "no" }])
  assert.equal(r.wins, 1)
  assert.equal(seam.visit.won, 1)
})

test("what a win brings is named on its card, once", async () => {
  const { seam } = await ready()
  const fresh: string[] = []
  for (let i = 0; i < 8; i++) fresh.push(...win(seam).fresh.map((x) => `${x.shelf}:${x.id}`))
  assert.equal(new Set(fresh).size, fresh.length)
  assert.ok(fresh.includes("pics:fruit") && fresh.includes("pattern:cross") && fresh.includes("bird:wren"))
})

test("a start asked for before the save has come waits for it, and nothing kept is lost", async () => {
  const fake = fakeArcade()
  const theirs = emptySave(5)
  theirs.bird = "wren"
  theirs.garden = "orchard"
  theirs.pics = "fruit"
  theirs.gifts = ["bird:wren", "garden:orchard", "pics:fruit"]
  theirs.prefs.size = 9
  theirs.prefs.tell = true
  const d = deal(small, 0, 5)
  theirs.open["4"] = { kind: small, turn: 0, salt: 5, date: "", at: 9, game: new Play(d.shape, d.givens, d.solution).toData() }
  let answer: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise((resolve) => {
    answer = resolve
  })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
  const loading = seam.load()
  const did: string[] = []
  const none: string[] = []
  seam.whenLoaded(() => did.push("first"))
  seam.whenLoaded(() => did.push(`starts with ${seam.wearing("bird")}, ${seam.save.prefs.size}, ${seam.save.open["4"] ? "the kept 4x4" : "none"}`))
  await Promise.resolve()
  assert.deepEqual(did, none, "nothing begins on a save that is not there yet")
  answer({ ok: true, save: { data: theirs as unknown as Json, revision: 4 } })
  await loading
  assert.deepEqual(did, ["starts with wren, 9, the kept 4x4"], "the last thing asked for, once, on the save itself")
  assert.equal(seam.save.garden, "orchard")
  assert.equal(seam.save.prefs.tell, true)
  assert.equal(fake.of("save.store").length, 0)
  seam.whenLoaded(() => did.push("now"))
  assert.equal(did.length, 2, "and at once from then on")
})

test("every field of a save survives a load, a store and another load", async () => {
  const theirs = fullSave()
  for (const [key, empty] of Object.entries(emptySave(1))) if (key !== "v") assert.notDeepEqual((theirs as unknown as Record<string, unknown>)[key], empty, `the full save sets ${key}`)
  const first = fakeArcade()
  first.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(theirs)) as Json, revision: 4 } })
  const seam = new Seam(first.arcade, { wait: () => Promise.resolve(), salt: 7 })
  await seam.load()
  assert.deepEqual(seam.save, theirs)
  await seam.store()
  const stored = first.of("save.store").at(-1)?.input as { data: Json }
  const second = fakeArcade()
  second.answers.load.push({ ok: true, save: { data: stored.data, revision: 5 } })
  const again = new Seam(second.arcade, { wait: () => Promise.resolve(), salt: 8 })
  await again.load()
  assert.deepEqual(again.save, theirs)
})

test("what a win brought waits in the save until a card names it, two at a time, a visitor first", async () => {
  const { seam } = await ready()
  const brought = new Set<string>()
  for (let i = 0; i < 6; i++) for (const x of win(seam).fresh) brought.add(`${x.shelf}:${x.id}`)
  assert.ok(brought.size >= 3)
  const kept = JSON.parse(JSON.stringify(seam.save)) as SaveData
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: kept as unknown as Json, revision: 4 } })
  const next = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 8 })
  await next.load()
  const first = next.nameTwo()
  assert.equal(first.length, 2)
  assert.equal(first[0]?.shelf, "visitor")
  const named = [...first]
  for (let two = next.nameTwo(); two.length > 0; two = next.nameTwo()) named.push(...two)
  assert.deepEqual(new Set(named.map((x) => `${x.shelf}:${x.id}`)), brought)
  assert.deepEqual(next.save.unnamed, [])
})

test("a start asked for goes ahead when the save cannot be had", async () => {
  const fake = fakeArcade({ saves: false })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
  let begun = false
  seam.whenLoaded(() => {
    begun = true
  })
  await seam.load()
  assert.equal(begun, true)
})

test("one of today's, won and half way through again, is still there after a reload", async () => {
  const fake = fakeArcade()
  const theirs = emptySave(5)
  recordWin(theirs, small, true, today())
  const d = deal(small, 0, 5)
  theirs.open["d6"] = { kind: { size: 6, pattern: "plain", tier: 1 }, turn: 0, salt: 0, date: "2020-01-05", at: 9, game: new Play(d.shape, d.givens, d.solution).toData() }
  theirs.open["d4"] = { kind: small, turn: 0, salt: 0, date: today(), at: 9, game: new Play(d.shape, d.givens, d.solution).toData() }
  fake.answers.load.push({ ok: true, save: { data: theirs as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
  await seam.load()
  assert.ok(seam.save.open["d4"])
  assert.equal(seam.save.open["d6"], undefined, "one from another day is not promised")
})

test("one of today's, half done, is there the next day with every square, and is won as a puzzle like any other", async () => {
  const yesterday = "2027-03-02"
  const size = 9
  const d = dailyPuzzle(yesterday, slotOf(size))
  const play = new Play(d.shape, d.givens, d.solution)
  let n = 0
  for (const [c, v] of d.solution.entries()) if (!play.val[c] && n++ < 30) play.put(c, v)
  const theirs = emptySave(5)
  theirs.open["d9"] = { kind: d.kind, turn: 0, salt: 0, date: yesterday, at: 9, game: play.toData() }
  // Only looked at: nothing to keep.
  const small4 = dailyPuzzle(yesterday, slotOf(4))
  theirs.open["d4"] = { kind: small4.kind, turn: 0, salt: 0, date: yesterday, at: 9, game: new Play(small4.shape, small4.givens, small4.solution).toData() }
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(theirs)) as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
  await seam.load()
  assert.deepEqual(seam.earlier().map((o) => [o.date, o.kind.size]), [[yesterday, 9]])
  // Today's own of that size has the place now; the earlier one is taken up, and today's waits in its turn.
  const now = dailyPuzzle(today(), slotOf(size))
  const other = new Play(now.shape, now.givens, now.solution)
  other.put(other.val.indexOf(0), now.solution[other.val.indexOf(0)] as number)
  seam.keep("d9", { kind: now.kind, turn: 0, salt: 0, date: today() }, other)
  seam.setAside("d9")
  assert.equal(seam.waitingToday(9)?.date, today())
  assert.equal(seam.earlier().length, 1, "today's is not an earlier day's")
  seam.takeUp(seam.earlier()[0] as Open)
  const back = new Play(d.shape, d.givens, d.solution)
  assert.ok(back.restore(seam.save.open["d9"]?.game))
  assert.deepEqual(back.val, play.val, "every square")
  assert.equal(back.filled, 30)
  for (const [c, v] of d.solution.entries()) if (!back.val[c]) back.put(c, v)
  const won = seam.win("d9", d.kind, "", back, 30)
  assert.ok(won.wins === 1 && won.seeds > 0)
  assert.equal(seam.save.daily.days, 0, "no day is marked for it")
  assert.deepEqual(seam.earlier(), [])
  // A save from another device does not bring it back.
  assert.deepEqual(mergeSaves(seam.save, readSave(JSON.parse(JSON.stringify(theirs)))).open["d9"], undefined)
  await seam.settled()
})

test("the egg is reached over several visits, and waits through one that time ran out on", async () => {
  let kept: SaveData = emptySave(5)
  const visit = async (wins: number) => {
    const fake = fakeArcade()
    fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 4 } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
    await seam.load()
    let egg = false
    for (let i = 0; i < wins; i++) egg = win(seam).egg
    await seam.settled()
    kept = JSON.parse(JSON.stringify(seam.save)) as SaveData
    return { seam, egg }
  }
  assert.equal((await visit(2)).egg, false)
  assert.equal((await visit(1)).egg, false)
  assert.equal((await visit(1)).egg, true, "the fourth, on a third visit")
  const later = await visit(1)
  assert.equal(later.egg, true, "not taken, it is still there")
  await later.seam.hatch()
  assert.equal(later.seam.save.toEgg, 0)
})

test("a child who was leaning on the bird yesterday finds a gentle start today, and yesterday's visitor", async () => {
  const fake = fakeArcade()
  const theirs = { ...emptySave(5), lean: 3, met: { date: "2027-01-01", n: 4 } }
  fake.answers.load.push({ ok: true, save: { data: theirs as unknown as Json, revision: 2 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
  await seam.load()
  assert.equal(seam.save.lean, 3)
  assert.equal(seam.save.met.n, 4)
})

test("a puzzle the bird worked out plants a clover, and once a day grows its bed; one the child did, all of them; and either is worth keeping half done", async () => {
  const { seam } = await ready()
  const alone = playOf(large)
  const led = playOf(large)
  assert.equal(led.begun, false)
  for (let h = led.hint(); h && !led.won; h = led.hint()) led.follow(h)
  assert.ok(led.won && led.begun)
  assert.equal(led.own, 0)
  for (const [c, v] of alone.solution.entries()) if (!alone.val[c]) alone.put(c, v)
  assert.equal(alone.own, 1)
  const first = seam.win("9", large, "", led, 1)
  assert.deepEqual([first.together, first.seeds, first.wins, first.clover], [true, 1, 1, 1], "the first of a day grows its bed and brings a seed")
  const second = seam.win("9", large, "", led, 1)
  assert.deepEqual([second.seeds, second.wins, second.clover], [0, 1, 2], "after that, a clover each")
  assert.equal(seam.turn(9), 2, "and the next puzzle is another")
  assert.equal(seam.win("9", large, "", alone, 50).seeds, 10)
})

test("the end card counts every square of the visit, not only the last puzzle's", async () => {
  const { seam } = await ready()
  for (const squares of [9, 12]) {
    seam.beginRound()
    seam.endRound(squares)
  }
  seam.beginRound()
  seam.endRound(3)
  seam.endRound(3)
  assert.equal(seam.visit.squares, 24)
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  assert.equal(win(seam).egg, false)
  assert.equal(of("round.begin").length + of("round.end").length + of("report").length, 0)
})

// ─── The egg ─────────────────────────────────────────────────────────────────

test("an egg comes after a few small puzzles or one large one, never after every one", async () => {
  const { seam } = await ready()
  const eggs: boolean[] = []
  for (let i = 0; i < 8; i++) {
    const { egg } = win(seam)
    eggs.push(egg)
    if (egg) await seam.hatch()
  }
  assert.deepEqual(eggs, [false, false, false, true, false, false, false, true])
  const other = await ready()
  assert.equal(win(other.seam, large).egg, true)
})

test("no egg with problems off, in grace, or after time is up", async () => {
  for (const setup of ["off", "grace", "over"] as const) {
    const { seam, state, of } = await ready({ problems: setup !== "off" })
    if (setup === "grace") state.grace = true
    if (setup === "over") state.over = true
    assert.equal(win(seam, large).egg, false, setup)
    assert.equal(await seam.hatch(), null, setup)
    assert.equal(of("problem.ask").length, 0)
  }
})

test("an egg hatched gives the next thing, wears it, and says time was added", async () => {
  const { seam, of } = await ready()
  win(seam, large)
  const answer = await seam.hatch()
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.secondsAdded, 30)
  assert.ok(answer?.gift)
  assert.equal(seam.egg, false)
  assert.ok(seam.has(answer.gift))
  if (answer.gift.shelf !== "pattern" && answer.gift.shelf !== "visitor") assert.equal(seam.wearing(answer.gift.shelf), answer.gift.id)
  assert.deepEqual(of("problem.ask").map((c) => c.input), ["chest"])
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", outcome: "correct" })
})

test("with everything given, an egg holds seeds", async () => {
  const { seam } = await ready()
  seam.save.gifts.push(...GIFT_ORDER)
  win(seam, large)
  const before = seam.save.seeds
  const answer = await seam.hatch()
  assert.equal(answer?.gift, null)
  assert.equal(answer?.seeds, EGG_SEEDS)
  assert.equal(seam.save.seeds, before + EGG_SEEDS)
})

test("missed, the egg is spent with no gift; declined or unavailable, it stays", async () => {
  const { seam, answers, of } = await ready()
  win(seam, large)
  for (const outcome of ["declined", "unavailable"] as const) {
    answers.ask.push({ outcome, secondsAdded: 0 })
    assert.equal((await seam.hatch())?.outcome, outcome)
    assert.equal(seam.egg, true)
  }
  answers.ask.push({ outcome: "incorrect", secondsAdded: 20 })
  const missed = await seam.hatch()
  assert.deepEqual([missed?.outcome, missed?.secondsAdded, missed?.gift, missed?.seeds], ["incorrect", 20, null, 0])
  assert.equal(seam.egg, false)
  assert.equal(await seam.hatch(), null, "a spent egg is not asked again")
  assert.deepEqual(of("report").filter((c) => (c.input as { name: string }).name === "offer").map((c) => (c.input as { outcome: string }).outcome), ["declined", "incorrect"])
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, answers } = await ready()
  win(seam, large)
  answers.ask.push(new Error("the host went away"))
  const { value, logged } = await quietly(() => seam.hatch())
  assert.equal(value?.outcome, "unavailable")
  assert.equal(logged, 1)
  assert.equal(seam.egg, true)
})

// ─── The shop ────────────────────────────────────────────────────────────────

test("a price shows only where it can be paid; a buy spends through the host and wears it", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  state.owned = []
  const wren = seam.shop("bird").find((e) => e.item.id === "wren")
  assert.equal(seam.shop("bird").find((e) => e.item.id === "lark")?.action, "wear")
  assert.deepEqual([wren?.price, wren?.action], [100, "buy"])
  assert.equal(await seam.buy("bird", "wren"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["bird-wren"])
  assert.equal(seam.wearing("bird"), "wren")
  assert.equal(seam.shop("bird").find((e) => e.item.id === "finch")?.action, null, "50 points left")
})

test("a pattern bought opens at once", async () => {
  const { seam, state } = await ready()
  state.owned = []
  assert.equal(seam.patternOpen("panes"), false)
  assert.equal(await seam.buy("pattern", "panes"), "bought")
  assert.equal(seam.patternOpen("panes"), true)
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own.push("bird-owl")
  state.owned = []
  assert.equal(seam.shop("bird").find((e) => e.item.id === "owl")?.have, false)
  state.owned = ["bird-owl"]
  assert.equal(seam.shop("bird").find((e) => e.item.id === "owl")?.have, true)
})

test("where the host keeps no record, a buy is stored until kept, and no spend is offered meanwhile", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  const { value } = await quietly(async () => {
    const bought = await seam.buy("garden", "frost")
    assert.equal(seam.shop("garden").every((e) => e.action !== "buy"), true)
    await seam.settled()
    return bought
  })
  assert.equal(value, "bought")
  assert.ok(of("save.store").length >= 3)
  assert.ok(lastStored(of)?.own.includes("garden-frost"))
  assert.equal(seam.shop("garden").some((e) => e.action === "buy"), true)
})

test("a declined spend changes nothing; wearing something not had is refused", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("bird", "wren"), "declined")
  assert.equal(seam.wearing("bird"), "lark")
  assert.deepEqual(seam.save.own, [])
  assert.equal(seam.wear("bird", "sunbird"), false)
  seam.save.bird = "sunbird"
  assert.equal(seam.wearing("bird"), "lark", "a worn thing no longer had falls back")
})

// ─── All four settings ───────────────────────────────────────────────────────

for (const wallet of [true, false]) {
  for (const problems of [true, false]) {
    test(`a session plays whole with points ${wallet ? "on" : "off"} and problems ${problems ? "on" : "off"}`, async () => {
      const { seam, of, state } = await ready({ wallet, problems })
      state.owned = wallet ? [] : null
      const eggs = Array.from({ length: 6 }, () => win(seam).egg)
      assert.equal(eggs.filter(Boolean).length, problems ? 3 : 0, "from the fourth on it lies there until it is taken")
      assert.equal(win(seam, large, "2027-04-01").egg, problems)
      assert.equal((await seam.hatch())?.outcome ?? null, problems ? "correct" : null)
      assert.equal(seam.shop("garden").some((e) => e.price !== null), wallet)
      assert.equal(await seam.buy("garden", "frost"), wallet ? "bought" : null)
      await seam.settled()
      assert.equal(of("round.begin").length, of("round.end").length)
      assert.equal(seam.patternOpen("cross"), true, "play earns everything either way")
      assert.equal(seam.save.daily.days, 1)
    })
  }
}

test("every puzzle that waits can be reached, and with sixteen the child is asked before another is begun: none goes by itself", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
  await seam.load()
  const back = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() - n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  }
  const wait = (date: string) => {
    const d = dailyPuzzle(date, slotOf(9))
    const play = new Play(d.shape, d.givens, d.solution)
    play.put(play.val.indexOf(0), d.solution[play.val.indexOf(0)] as number)
    seam.keep("d9", { kind: d.kind, turn: 0, salt: 0, date }, play)
    seam.setAside("d9")
  }
  for (let i = 1; i <= 16; i++) {
    assert.equal(seam.crowded, false, `${i - 1} wait`)
    wait(back(i))
  }
  assert.equal(seam.crowded, true, "asked before a seventeenth")
  // One on the board as midnight passes still joins them.
  wait(back(17))
  assert.equal(seam.allWaiting().length, 17)
  assert.deepEqual(new Set(seam.allWaiting().map((o) => o.date)).size, 17)
  const old = seam.allWaiting().find((o) => o.date === back(16)) as Open
  const other = readSave(JSON.parse(JSON.stringify(seam.save)))
  seam.letGo(old)
  assert.equal(seam.allWaiting().length, 16)
  assert.equal(mergeSaves(seam.save, other).aside.some((o) => o.date === old.date), false, "let go on one device, gone from both")
  for (const o of seam.allWaiting()) {
    seam.takeUp(o)
    assert.equal(seam.save.open["d9"]?.date, o.date)
    seam.setAside("d9")
  }
  assert.equal(seam.allWaiting().length, 16)
  await seam.settled()
})

/** Saves written by the game as it was before the visitors were counted anew, by its own code: `tools/live.json`. */
const live = JSON.parse(readFileSync(new URL("../../tools/live.json", import.meta.url), "utf8")) as { saves: { seeds: number; visitors: string[]; save: SaveData }[] }
test("whoever lives in the garden stays: every visitor of a kept save is there when it is opened, and after that whatever the seeds say", async () => {
  assert.deepEqual(live.saves.map((s) => s.seeds), [30, 46, 100, 174, 300])
  for (const { seeds, visitors, save } of live.saves) {
    const fake = fakeArcade()
    fake.answers.load.push({ ok: true, save: { data: save as unknown as Json, revision: 4 } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve(), salt: 7 })
    await seam.load()
    const here = () => ITEMS.filter((i) => i.shelf === "visitor" && seam.has(i)).map((i) => i.id)
    for (const id of visitors) assert.ok(here().includes(id), `${id}, at ${seeds} seeds`)
    assert.deepEqual([seam.save.seeds, seam.save.wins], [save.seeds, save.wins])
    const met = here()
    seam.save.seeds = 0
    seam.save.met = { date: "", n: 0 }
    assert.deepEqual(here(), met, "met once, met for good")
    await seam.store()
    assert.deepEqual(readSave(JSON.parse(JSON.stringify(lastStored(fake.of)))).guests, seam.save.guests)
  }
})

test("any finished one of today's marks its day, with whatever help, and never twice", async () => {
  for (const seconds of [1, 900]) {
    const seam = new Seam(fakeArcade().arcade, { wait: () => Promise.resolve(), salt: 7 })
    await seam.load()
    const d = dailyPuzzle(today(), slotOf(4))
    for (const again of [false, true]) {
      const play = new Play(d.shape, d.givens, d.solution)
      for (let h = play.hint(); h && !play.won; h = play.hint()) play.follow(h)
      play.seconds = seconds
      const r = seam.win("d4", d.kind, today(), play, 1)
      assert.equal(r.firstToday, !again)
      assert.equal(r.clover > 0, seconds === 1)
    }
    assert.deepEqual([seam.save.daily.days, seam.save.daily.done, seam.save.wins["day"]], [1, 1, 1])
    assert.equal(seam.save.daily.months[today().slice(0, 7)], 1 << (Number(today().slice(8)) - 1))
  }
})
