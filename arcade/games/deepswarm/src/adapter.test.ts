import assert from "node:assert/strict"
import { test } from "node:test"

import { type Deep, freshDeep } from "../../../../dynawalla/games/horde/src/game/deep.ts"
import { freshProgress, mergeProgress, type Progress, recordRun } from "../../../../dynawalla/games/horde/src/game/progress.ts"
import { answer, CUES, SOUNDS } from "../../../../dynawalla/games/horde/src/core/band.ts"
import { type Facts, type ScoreState, stateOf } from "../../../../dynawalla/games/horde/src/core/score.ts"
import { SCORE } from "../../../parts/music/scores/deepswarm.ts"
import type { Arcade, Json, LoadResult, ProblemResult, Save, StoreResult } from "../../../kit/src/index.ts"
import { hostFor, offered, playFor, ProgressStore, playSettings, score } from "./adapter.ts"

type Listener = (data: unknown) => void

/** As much of the kit's `Arcade` as the seam touches, with a save that can go stale. */
function fakeArcade(options: { saves?: boolean; problems?: ProblemResult } = {}) {
  const listeners = new Map<string, Set<Listener>>()
  const reports: [string, Record<string, number | string>][] = []
  const rounds: (string | number)[] = []
  const stores: { data: Json; revision: number }[] = []
  let saved: Save | null = null
  const settings = {
    sound: true,
    reducedMotion: false,
    scheme: "dark" as const,
    locale: "en",
    safeArea: { top: 47, right: 0, bottom: 34, left: 0 },
    stress: false,
    hostClock: false,
  }
  const arcade = {
    settings,
    clock: { remaining: 120, rate: 1, grace: false },
    paused: false,
    over: false,
    problems: { available: true, remaining: null, ask: async () => options.problems ?? { outcome: "correct", secondsAdded: 60 } },
    round: { begin: () => rounds.push("begin"), end: (n: number) => rounds.push(n) },
    saves: {
      available: options.saves ?? true,
      async load(): Promise<LoadResult> {
        return { ok: true, save: saved }
      },
      async store(data: Json, revision: number): Promise<StoreResult> {
        stores.push({ data, revision })
        const current = saved?.revision ?? 0
        if (revision !== current && saved) return { ok: false, code: "stale", save: saved }
        saved = { data, revision: current + 1 }
        return { ok: true, revision: current + 1 }
      },
    },
    report: (name: string, fields: Record<string, number | string>) => reports.push([name, fields]),
    audio: () => null,
    on(event: string, fn: Listener) {
      const set = listeners.get(event) ?? new Set()
      set.add(fn)
      listeners.set(event, set)
      return () => set.delete(fn)
    },
  }
  const emit = (event: string, data?: unknown) => {
    for (const fn of listeners.get(event) ?? []) fn(data)
  }
  const elsewhere = (data: Json, revision: number) => {
    saved = { data, revision }
  }
  return { arcade: arcade as unknown as Arcade, emit, reports, rounds, stores, elsewhere, listeners }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

test("a problem's outcome is the seal's: right opens, wrong shuts, the rest stay shut", () => {
  assert.deepEqual(offered({ outcome: "correct", secondsAdded: 60 }), { outcome: "opened", secondsAdded: 60 })
  assert.deepEqual(offered({ outcome: "incorrect", secondsAdded: 0 }), { outcome: "shut", secondsAdded: 0 })
  assert.equal(offered({ outcome: "declined", secondsAdded: 0 }).outcome, "declined")
  assert.equal(offered({ outcome: "unavailable", secondsAdded: 0 }).outcome, "unavailable")
})

test("the score the kit gets is a whole number in its range", () => {
  assert.equal(score(12.9), 12)
  assert.equal(score(-4), 0)
  assert.equal(score(Number.NaN), 0)
  assert.equal(score(5e12), 1_000_000_000)
})

test("settings carry the kit's safe area, never a CSS env()", () => {
  const { arcade } = fakeArcade()
  assert.deepEqual(playSettings(arcade.settings).insets, { top: 47, right: 0, bottom: 34, left: 0 })
})

test("stress passes through, off unless the host turns it on", () => {
  const { arcade } = fakeArcade()
  assert.equal(playSettings(arcade.settings).stress, false)
  assert.equal(playSettings({ ...arcade.settings, stress: true }).stress, true)
})

test("the host's clock passes through: the game draws its own only when the host does not", () => {
  const { arcade } = fakeArcade()
  assert.equal(playSettings(arcade.settings).hostClock, false)
  assert.equal(playSettings({ ...arcade.settings, hostClock: true }).hostClock, true)
})

test("the game's own Host never hands out a question in the arcade", () => {
  const { arcade } = fakeArcade()
  const host = hostFor(arcade)
  assert.throws(() => host.next())
  assert.equal(host.prefersReducedMotion(), false)
})

test("rounds, offers and events pass through as the manifest declares them", async () => {
  const { arcade, reports, rounds } = fakeArcade()
  const play = playFor(arcade)
  play.beginRound()
  play.endRound(41.6)
  assert.deepEqual(rounds, ["begin", 41])
  assert.deepEqual(await play.offer("chest"), { outcome: "opened", secondsAdded: 60 })
  play.report({ name: "run-ended", seconds: 99.6, level: 0, slain: 41, ending: "fell" })
  play.report({ name: "seal", kind: "chest", step: "opened" })
  play.report({ name: "seal", kind: "revive", step: "unavailable" })
  assert.deepEqual(reports, [
    ["run-ended", { seconds: 100, level: 1, slain: 41, ending: "fell" }],
    ["seal", { kind: "chest", step: "opened" }],
    ["seal", { kind: "revive", step: "unavailable" }],
  ])
})

test("kit events reach the game in its own shapes, and unsubscribe", () => {
  const { arcade, emit, listeners } = fakeArcade()
  const play = playFor(arcade)
  const seen: unknown[] = []
  const offs = [
    play.on("clock", (c) => seen.push(c)),
    play.on("offers", (open) => seen.push(open)),
    play.on("warning", (s) => seen.push(s)),
    play.on("pause", () => seen.push("pause")),
  ]
  emit("clock", { remaining: 9, rate: 1, grace: false })
  emit("problems", { available: false, remaining: 0 })
  emit("warning", 10)
  emit("pause")
  assert.deepEqual(seen, [{ remaining: 9, grace: false }, false, 10, "pause"])
  for (const off of offs) off()
  assert.equal([...listeners.values()].reduce((n, set) => n + set.size, 0), 0)
})

test("progress is stored over the last revision, one write at a time, newest last", async () => {
  const { arcade, stores } = fakeArcade()
  const store = new ProgressStore(arcade.saves)
  assert.deepEqual(await store.load(), freshProgress())
  const one = recordRun(freshProgress(), { slain: 10, seconds: 30, level: 2 }).progress
  const two = recordRun(one, { slain: 20, seconds: 40, level: 3 }).progress
  const three = recordRun(two, { slain: 5, seconds: 10, level: 1 }).progress
  store.store(one)
  store.store(two)
  store.store(three)
  for (let i = 0; i < 5; i++) await settle()
  // The second was overtaken before it was sent.
  assert.deepEqual(
    stores.map((s) => s.revision),
    [0, 1],
  )
  assert.deepEqual(stores.at(-1)?.data, three)
})

test("a stale save is merged with this one and stored again, never overwritten", async () => {
  const { arcade, stores, elsewhere } = fakeArcade()
  const store = new ProgressStore(arcade.saves)
  await store.load()
  // Another device saved a bigger lifetime total first.
  const tablet = recordRun(freshProgress(), { slain: 400, seconds: 200, level: 9 }).progress
  elsewhere(tablet as unknown as Json, 3)
  const phone = recordRun(freshProgress(), { slain: 50, seconds: 300, level: 4 }).progress
  store.store(phone)
  for (let i = 0; i < 5; i++) await settle()
  const kept = stores.at(-1)
  assert.ok(kept)
  assert.equal(kept.revision, 3)
  assert.deepEqual((kept.data as { best: unknown }).best, { slain: 400, seconds: 300, level: 9 })
})

test("with no saves, progress lives for the session and nothing is sent", async () => {
  const { arcade, stores } = fakeArcade({ saves: false })
  const store = new ProgressStore(arcade.saves)
  assert.deepEqual(await store.load(), freshProgress())
  store.store(freshProgress())
  await settle()
  assert.equal(stores.length, 0)
})

/** The kit's one save on the server: revisions, and a refusal over a stale one. */
function server() {
  let save: Save | null = null
  const saves = (): Arcade["saves"] => ({
    available: true,
    load: async (): Promise<LoadResult> => ({ ok: true, save }),
    store: async (data: Json, revision: number): Promise<StoreResult> => {
      if ((save?.revision ?? 0) !== revision && save) return { ok: false, code: "stale", save }
      save = { data, revision: revision + 1 }
      return { ok: true, revision: save.revision }
    },
  })
  return { saves, kept: () => save?.data as unknown as Progress | undefined }
}

/** One device as the game drives it: load, then a run, a store, and what the store hands back. */
async function device(saves: Arcade["saves"]) {
  const store = new ProgressStore(saves)
  let progress = freshProgress()
  const loading = store.load().then((loaded) => {
    progress = mergeProgress(progress, loaded)
  })
  return {
    loading,
    async run(slain: number, seconds: number, level: number) {
      progress = recordRun(progress, { slain, seconds, level }).progress
      progress = mergeProgress(progress, await store.store(progress))
    },
    get progress() {
      return progress
    },
  }
}

test("two devices over three runs: neither loses the other's best, total or earned weapon", async () => {
  const cloud = server()
  const phone = await device(cloud.saves())
  const tablet = await device(cloud.saves())
  await phone.loading
  await tablet.loading
  // The tablet earns HALO (150 slain) and a long best.
  await tablet.run(160, 400, 9)
  // The phone's store is stale: merged on the server, and handed back.
  await phone.run(20, 60, 2)
  assert.equal(phone.progress.best.seconds, 400)
  assert.equal(phone.progress.start, "halo")
  // The phone's next store is over a current revision: it must not write its old, smaller numbers.
  await phone.run(10, 30, 1)
  await tablet.run(5, 20, 1)
  const kept = cloud.kept()
  assert.ok(kept)
  assert.deepEqual(kept.best, { slain: 160, seconds: 400, level: 9 })
  assert.ok(kept.slain >= 160, `the lifetime total fell to ${kept.slain}`)
  assert.equal(kept.start, "halo")
  assert.deepEqual(phone.progress.best, kept.best)
})

test("a start weapon chosen again is the one kept, merge or not", async () => {
  const cloud = server()
  const store = new ProgressStore(cloud.saves())
  await store.load()
  const rich = recordRun(freshProgress(), { slain: 600, seconds: 100, level: 5 }).progress
  const halo = { ...rich, start: "halo" as const }
  assert.equal((await store.store(halo)).start, "halo")
  assert.equal((await store.store({ ...rich, start: "arc" as const })).start, "arc")
  assert.equal(cloud.kept()?.start, "arc")
})

test("a run that ends before the save loads keeps both: the late load is merged, not dropped", async () => {
  const cloud = server()
  const earlier = await device(cloud.saves())
  await earlier.loading
  await earlier.run(300, 500, 12)
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const slow = cloud.saves()
  const late = await device({
    ...slow,
    load: async () => {
      await gate
      return slow.load()
    },
  })
  await late.run(7, 20, 1)
  release()
  await late.loading
  assert.deepEqual(late.progress.best, { slain: 300, seconds: 500, level: 12 })
  assert.ok(late.progress.runs >= 1)
  assert.equal(cloud.kept()?.best.seconds, 500)
})

test("a child who wore SHELLY can go back to LUMI, and from CORAL to BUBBLES, on this device and the next", async () => {
  const cloud = server()
  const store = new ProgressStore(cloud.saves())
  await store.load()
  let mine: Progress = { ...freshProgress(), deep: { ...freshDeep(), cleared: [3, 0, 0, 0, 0, 0], wishes: 5 } }
  // As the game does it: choose, store, and take back what the store kept.
  const choose = async (pick: Partial<Deep>) => {
    const deep = mine.deep as Deep
    mine = { ...mine, deep: { ...deep, ...pick, picks: deep.picks + 1 } }
    mine = mergeProgress(mine, await store.store(mine))
  }
  await choose({ diver: "shelly", trail: "coral" })
  assert.equal(mine.deep?.diver, "shelly")
  await choose({ diver: "lumi" })
  await choose({ trail: "bubbles" })
  assert.deepEqual([mine.deep?.diver, mine.deep?.trail], ["lumi", "bubbles"])
  const next = new ProgressStore(cloud.saves())
  const there = mergeProgress(freshProgress(), await next.load())
  assert.deepEqual([there.deep?.diver, there.deep?.trail], ["lumi", "bubbles"])
})

test("every state, flourish and sound the game says is one the score has", () => {
  const base: Facts = { mode: "play", shelf: false, problem: false, guardian: false, shining: false, life: 1, crowd: 0, surfaced: false }
  const states = new Set<ScoreState>()
  for (const f of [{}, { crowd: 1 }, { life: 0.1 }, { guardian: true }, { shining: true }, { cleared: true }, { problem: true }, { shelf: true }] as Partial<Facts>[]) states.add(stateOf({ ...base, ...f }, "calm"))
  for (const f of [{ mode: "title" }, { mode: "levelup" }, { mode: "over" }, { mode: "over", risen: true }, { mode: "over", surfaced: true }] as Partial<Facts>[]) states.add(stateOf({ ...base, ...f }, "calm"))
  assert.equal(states.size, 13)
  for (const s of states) assert.ok(s in SCORE.states, s)
  for (const c of Object.values(CUES)) assert.ok(c in SCORE.cues, c)
  for (const [name] of Object.values(SOUNDS)) assert.ok(name in SCORE.sounds, name)
})

test("the band answers play: pitch where it means something, and never the same step twice running where it does not", () => {
  const said: string[] = []
  const hear = answer({ to: (s) => said.push(`to ${s}`), set() {}, cue: (c) => said.push(`cue ${c}`), sound: (n, how) => said.push(`${n} ${how?.degree}`), stop() {} })
  hear({ kind: "state", state: "danger", water: 0, depth: 1 })
  hear({ kind: "act", act: "guardian-comes", weight: 1, pitch: 0 })
  hear({ kind: "act", act: "gem", weight: 0.2, pitch: 1 })
  hear({ kind: "act", act: "gem", weight: 0.2, pitch: 0 })
  for (let i = 0; i < 3; i++) hear({ kind: "act", act: "hit", weight: 0.2, pitch: 0.5 })
  assert.deepEqual(said, ["to danger", "cue guardian", "gem 11", "gem 0", "hit 0", "hit 1", "hit 2"])
})

test("a dive stored before a new child's empty save answers is not handed back to be counted again", async () => {
  const cloud = server()
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const slow = cloud.saves()
  const store = new ProgressStore({ ...slow, load: async () => { await gate; return { ok: true, save: null } } } as Arcade["saves"])
  const loading = store.load()
  await store.store(recordRun(freshProgress(), { slain: 40, seconds: 60, level: 3 }).progress)
  release()
  assert.deepEqual(await loading, freshProgress())
  assert.equal(cloud.kept()?.slain, 40)
})
