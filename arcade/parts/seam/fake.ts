// The host, for a game's own tests: an Arcade that records what it was asked
// and answers as told. `emit` sends an event as the host would.
//
//     const { arcade, of, state, answers } = fakeArcade({ game: "mygame", skus: wardrobe.skus })
//     answers.ask.push({ outcome: "declined", secondsAdded: 0 })
//     ...
//     assert.deepEqual(of("round.end").map((c) => c.input), [3])

import { deepStrictEqual } from "node:assert"

import type { Arcade, ArcadeEvents, AwardResult, Json, LoadResult, ProblemResult, Settings, SpendResult, StoreResult } from "../../kit/src/index.ts"

export type Call = { readonly method: string; readonly input: unknown }
export type FakeOptions = {
  readonly game?: string
  /** What the game sells; each costs 100. */
  readonly skus?: readonly string[]
  /** `false`: no child's wallet. */
  readonly wallet?: boolean
  readonly problems?: boolean
  readonly saves?: boolean
  readonly balance?: number
  readonly settings?: Partial<Settings>
}

export function fakeArcade(options: FakeOptions = {}) {
  const calls: Call[] = []
  const listeners = new Map<string, Set<(data: unknown) => void>>()
  const loops = new Set<(dt: number) => void>()
  const state = {
    over: false,
    paused: false,
    grace: false,
    balance: options.wallet === false ? null : (options.balance ?? 1000),
    problems: options.problems ?? true,
    saves: options.saves ?? true,
    /** The host's record of what was bought; `null`: it cannot say. */
    owned: null as string[] | null,
    settings: { sound: false, reducedMotion: false, scheme: "dark", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: true, ...options.settings } as Settings,
  }
  const prices = Object.fromEntries((options.skus ?? []).map((sku) => [sku, 100]))
  /** What the host says next, first in first out; it says yes when nothing is left. */
  const answers = { load: [] as LoadResult[], store: [] as (StoreResult | Error)[], spend: [] as (SpendResult | Error)[], ask: [] as (ProblemResult | Error)[], award: [] as AwardResult[] }
  /** What the host holds, and its revision: a store over any other is stale, as the real one's is. */
  let held: Json = null
  let revision = 0
  const say = <T>(list: (T | Error)[], otherwise: () => T): T => {
    const answer = list.shift()
    if (answer instanceof Error) throw answer
    return answer ?? otherwise()
  }
  const arcade: Arcade = {
    game: options.game ?? "fake",
    get settings() {
      return state.settings
    },
    avatar: null,
    get clock() {
      return { remaining: 100, rate: 1 as const, grace: state.grace }
    },
    get paused() {
      return state.paused
    },
    get over() {
      return state.over
    },
    on<K extends keyof ArcadeEvents>(event: K, listener: (data: ArcadeEvents[K]) => void) {
      const set = listeners.get(event) ?? new Set()
      listeners.set(event, set.add(listener as (data: unknown) => void))
      return () => set.delete(listener as (data: unknown) => void)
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
        return say(answers.ask, () => ({ outcome: "correct", secondsAdded: 30 }))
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
        const answer = say<SpendResult>(answers.spend, () => ({ ok: true, balance: (state.balance ?? 0) - (prices[sku] ?? 0) }))
        if (answer.ok) {
          state.balance = answer.balance
          if (state.owned && !state.owned.includes(sku)) state.owned.push(sku)
        }
        return answer
      },
      award: async (name) => {
        calls.push({ method: "wallet.award", input: name })
        return say<AwardResult>(answers.award, () => ({ ok: false, code: "unavailable" }))
      },
    },
    saves: {
      get available() {
        return state.saves
      },
      load: async () => {
        calls.push({ method: "save.load", input: null })
        const answer = say<LoadResult>(answers.load, () => ({ ok: true, save: revision === 0 ? null : { data: held, revision } }))
        if (answer.ok && answer.save) {
          held = answer.save.data
          revision = Math.max(revision, answer.save.revision)
        }
        return answer
      },
      store: async (data: Json, base: number) => {
        calls.push({ method: "save.store", input: { data: JSON.parse(JSON.stringify(data)), base } })
        const answer = say<StoreResult>(answers.store, () => (base === revision ? { ok: true, revision: revision + 1 } : { ok: false, code: "stale", save: { data: held, revision } }))
        if (answer.ok) {
          held = JSON.parse(JSON.stringify(data)) as Json
          revision = Math.max(revision, answer.revision)
        } else if (answer.code === "stale") {
          held = answer.save.data
          revision = Math.max(revision, answer.save.revision)
        }
        return answer
      },
    },
    report: (name, fields) => calls.push({ method: "report", input: { name, ...fields } }),
    rooms: { scopes: [], join: async () => null },
    end: (reason) => calls.push({ method: "end", input: reason }),
    loop: (step) => {
      loops.add(step)
      return () => loops.delete(step)
    },
    audio: () => null,
  }
  return {
    arcade,
    calls,
    of: (method: string) => calls.filter((c) => c.method === method),
    state,
    answers,
    /** As the host would, `state` changed to match. */
    emit<K extends keyof ArcadeEvents>(event: K, data?: ArcadeEvents[K]) {
      if (event === "pause") state.paused = true
      if (event === "resume") state.paused = false
      if (event === "time-up") state.over = true
      for (const listener of listeners.get(event) ?? []) listener(data)
    },
    /** Frames of the loop, stopped as the kit stops them. */
    frames(seconds: number, dt = 1 / 60) {
      for (let t = 0; t < seconds - dt / 2; t += dt) if (!state.paused && !state.over) for (const step of loops) step(dt)
    },
    /** The last save the host was given. */
    stored: <S>(): S | undefined => (calls.findLast((c) => c.method === "save.store")?.input as { data: S } | undefined)?.data,
  }
}

/**
 * The way a child's save goes: the host has `full`, the game loads it, changes
 * nothing and stores it, and a second visit loads that. Gone through three
 * ways: as it should be; with a store refused, because the host's save had
 * moved on (its last answer was lost); and with a first visit whose load
 * failed. What the second visit holds, of the first way that lost something.
 * Hold it to `full`, with every field set (`saveFaults` checks that).
 */
export async function twoVisits<S>(full: S, seamOn: (arcade: Arcade) => { save: S; load(): Promise<boolean>; store(): Promise<void> }): Promise<S> {
  const copy = (data: S) => JSON.parse(JSON.stringify(data)) as Json
  const visit = async (data: S, how: "well" | "stale" | "failed") => {
    const fake = fakeArcade()
    const save = (revision: number) => ({ data: copy(data), revision })
    fake.answers.load.push(how === "failed" ? { ok: false, code: "unavailable" } : { ok: true, save: save(1) })
    if (how !== "well") fake.answers.store.push({ ok: false, code: "stale", save: save(2) })
    const seam = seamOn(fake.arcade)
    await quietly(async () => {
      await seam.load()
      await seam.store()
    })
    return { held: seam.save, stored: fake.stored<S>() as S }
  }
  let held = full
  for (const how of ["well", "stale", "failed"] as const) {
    held = (await visit((await visit(full, how)).stored, "well")).held
    try {
      deepStrictEqual(copy(held), copy(full))
    } catch (error) {
      console.error(`twoVisits: something was lost (${how})`, error instanceof Error ? error.message : error)
      return held
    }
  }
  return held
}

/** Silence the logs a test means to cause, and count them. */
export async function quietly<T>(run: () => T | Promise<T>): Promise<{ value: T; logged: number }> {
  const before = { error: console.error, warn: console.warn }
  let logged = 0
  console.error = console.warn = () => {
    logged += 1
  }
  try {
    return { value: await run(), logged }
  } finally {
    Object.assign(console, before)
  }
}
