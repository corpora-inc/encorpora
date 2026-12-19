// The round model: deterministic from its seed and inputs, saved and
// restored mid-round, and the rules a child meets: grabbing, the bonk, the
// pin, the snatch, the lean, the splash, the score, Splash Out, Big Wob.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ARENAS } from "./arenas.ts"
import { Bot } from "./bots.ts"
import type { CastId } from "./cast.ts"
import { HeldInput, type InputSource, Match, TapeInput } from "./match.ts"
import {
  CHARGE_FULL,
  COUNT_TICKS,
  createRound,
  type Event,
  fingerprint,
  GOLD,
  hurry,
  type Input,
  OUT_TICKS,
  placeOf,
  restore,
  revive,
  type RoundConfig,
  score,
  serialise,
  snatchCount,
  spillCount,
  type State,
  standings,
  step,
  teamScores,
} from "./sim.ts"

const CASTS: CastId[] = ["you", "gobbo", "fizz", "bonko", "clank", "zigzag"]

const scramble = (over: Partial<RoundConfig> = {}): RoundConfig => ({
  arena: "green",
  mode: "scramble",
  seconds: 60,
  critters: CASTS.map((cast, i) => ({ cast, team: i, perk: null })),
  modifiers: [],
  ...over,
})

/** Every seat a bot (the child's seat too, as on the title). */
const botsOf = (cfg: RoundConfig, seed: number): Bot[] =>
  cfg.critters.map((c, i) => Bot.forRival(c.cast === "you" ? "clank" : c.cast, 2, seed * 31 + i, -1, 0))

function play(match: Match, ticks = Number.POSITIVE_INFINITY): Event[] {
  const all: Event[] = []
  for (let i = 0; i < ticks && match.state.phase !== "done"; i++) all.push(...match.tick())
  return all
}

/** Through the count-in, nobody moving. */
function toPlay(state: State): void {
  const idle = state.cs.map(() => ({ x: 0, y: 0, charge: false }))
  while (state.phase === "count") step(state, idle)
}

// ─── Determinism, tapes, saving ──────────────────────────────────────────────

test("a round is a pure function of its seed and its inputs", () => {
  const cfg = scramble()
  const a = new Match(createRound(cfg, 99), botsOf(cfg, 5))
  const b = new Match(createRound(cfg, 99), botsOf(cfg, 5))
  play(a)
  play(b)
  assert.equal(fingerprint(a.state), fingerprint(b.state))
  assert.equal(a.state.phase, "done")
  const c = new Match(createRound(cfg, 100), botsOf(cfg, 5))
  play(c)
  assert.notEqual(fingerprint(a.state), fingerprint(c.state))
})

test("a recorded round plays back from its tapes alone, to the same end", () => {
  const cfg = scramble()
  const live = new Match(createRound(cfg, 7), botsOf(cfg, 3))
  live.record()
  play(live)
  const tapes = live.recorder?.tapes ?? []
  const replay = new Match(
    createRound(cfg, 7),
    tapes.map((t) => new TapeInput(t)),
  )
  play(replay)
  assert.equal(fingerprint(replay.state), fingerprint(live.state))
  // Small enough to send: run-length inputs.
  const numbers = tapes.reduce((n, t) => n + t.length, 0)
  assert.ok(numbers < cfg.critters.length * cfg.seconds * 60 * 4, `${numbers} numbers`)
})

test("a round saved mid-way, with its bots' memories, carries on to the same end", () => {
  const cfg = scramble()
  const whole = new Match(createRound(cfg, 21), botsOf(cfg, 8))
  play(whole)

  const first = new Match(createRound(cfg, 21), botsOf(cfg, 8))
  play(first, COUNT_TICKS + 30 * 60)
  const text = first.save()
  assert.ok(text.length < 200_000)
  const { state, sources } = Match.stateFrom(text)
  const bots = botsOf(cfg, 8).map((b, i) => new Bot(b.options, JSON.parse(JSON.stringify(sources[i]))))
  const second = new Match(state, bots)
  play(second)
  assert.equal(fingerprint(second.state), fingerprint(whole.state))
})

test("restore refuses what is not a round", () => {
  assert.throws(() => restore("{}"))
  assert.throws(() => restore('{"v":2,"cs":[],"ps":[],"rng":{"s":1}}'))
  const s = createRound(scramble(), 1)
  assert.equal(fingerprint(restore(serialise(s))), fingerprint(s))
})

test("bad inputs are made safe: no NaN, no stick longer than 1", () => {
  const s = createRound(scramble(), 3)
  toPlay(s)
  for (let i = 0; i < 120; i++) step(s, [{ x: Number.NaN, y: 1e9, charge: true } as Input, { x: 5, y: -5, charge: false }])
  for (const c of s.cs) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y))
})

// ─── The bonk ────────────────────────────────────────────────────────────────

/** Two critters face to face: the child at `ax`, Gobbo with a tower at `bx`. Returns the bonk. */
function duel(ax: number, bx: number, tower: number, hold: number): { bonk: Extract<Event, { t: "bonk" }> | null; state: State } {
  const cfg: RoundConfig = {
    arena: "green",
    mode: "scramble",
    seconds: 60,
    critters: [
      { cast: "you", team: 0, perk: null },
      { cast: "gobbo", team: 1, perk: null, start: tower },
    ],
    modifiers: [],
  }
  const s = createRound(cfg, 11)
  s.ps = []
  toPlay(s)
  const [a, b] = s.cs as [State["cs"][0], State["cs"][0]]
  a.x = ax
  a.y = 0
  a.fx = 1
  a.fy = 0
  b.x = bx
  b.y = 0
  b.stack = Array.from({ length: tower }, (_, i) => i % 6)
  s.spawnIn = 10_000
  for (let t = 0; t < hold + 90; t++) {
    const charge = t < hold
    const events = step(s, [{ x: 1, y: 0, charge }, { x: 0, y: 0, charge: false }])
    const bonk = events.find((e): e is Extract<Event, { t: "bonk" }> => e.t === "bonk")
    if (bonk) return { bonk, state: s }
  }
  return { bonk: null, state: s }
}

test("a bonk spills jellies off the tower it hits, and the bonker snatches half of them", () => {
  const { bonk, state } = duel(-2, 0.8, 12, CHARGE_FULL)
  assert.ok(bonk, "the dash lands")
  assert.equal(bonk.a, 0)
  assert.equal(bonk.v, 1)
  assert.equal(bonk.pinned, false)
  assert.ok(bonk.k >= 2, `spilled ${bonk.k}`)
  assert.equal(bonk.snatched, snatchCount(bonk.k))
  assert.equal(state.cs[1]?.stack.length, 12 - bonk.k)
  assert.equal(state.cs[0]?.stack.length, bonk.snatched)
  assert.equal(state.ps.length, bonk.k - bonk.snatched, "the rest fly off")
})

test("a full wind-up spills more than a tap", () => {
  const tap = duel(-1.6, 0, 20, 4).bonk
  const full = duel(-2.4, 0, 20, CHARGE_FULL).bonk
  assert.ok(tap && full)
  assert.ok(full.k > tap.k, `full ${full.k}, tap ${tap.k}`)
})

test("a tower pinned against the wall spills far more: the story move", () => {
  const wall = ARENAS.green.w / 2
  const free = duel(-2, 0.8, 16, CHARGE_FULL).bonk
  const pinned = duel(wall - 3.4, wall - 0.65, 16, CHARGE_FULL).bonk
  assert.ok(free && pinned)
  assert.equal(pinned.pinned, true)
  assert.ok(pinned.k >= free.k * 1.6, `pinned ${pinned.k}, free ${free.k}`)
})

test("spill and snatch counts", () => {
  assert.equal(spillCount(0, 1, true, 0, false), 0)
  assert.equal(spillCount(1, 0, false, 0, false), 1)
  assert.ok(spillCount(30, 1, false, 0, false) > spillCount(30, 0, false, 0, false))
  assert.ok(spillCount(30, 1, false, 0, true) > spillCount(30, 1, false, 0, false), "big bonk")
  assert.ok(spillCount(30, 1, false, 0.8, false) < spillCount(30, 1, false, 0, false), "grip")
  for (let n = 1; n < 60; n++) for (const pin of [false, true]) assert.ok(spillCount(n, 1, pin, 0, true) <= n)
  assert.equal(snatchCount(0), 0)
  assert.equal(snatchCount(1), 1)
  assert.equal(snatchCount(5), 3)
})

// ─── Grabbing, leaning, splashing ────────────────────────────────────────────

test("walking over a jelly stacks it; a gold one counts three", () => {
  const s = createRound(scramble({ critters: [{ cast: "you", team: 0, perk: null }] }), 4)
  toPlay(s)
  s.spawnIn = 10_000
  const me = s.cs[0] as State["cs"][0]
  s.ps = [
    { id: 900, k: 2, x: me.x + 1.5, y: me.y, z: 0, vx: 0, vy: 0, vz: 0, from: -1, lock: 0, wash: 0 },
    { id: 901, k: GOLD, x: me.x + 2.5, y: me.y, z: 0, vx: 0, vy: 0, vz: 0, from: -1, lock: 0, wash: 0 },
  ]
  const events: Event[] = []
  for (let i = 0; i < 90; i++) events.push(...step(s, [{ x: 1, y: 0, charge: false }]))
  assert.equal(events.filter((e) => e.t === "grab").length, 2)
  assert.deepEqual(me.stack, [2, GOLD])
  assert.equal(score(me), 4)
})

test("a very tall tower steered hard wobbles and drops jellies", () => {
  const s = createRound(scramble({ critters: [{ cast: "you", team: 0, perk: null, start: 50 }] }), 4)
  toPlay(s)
  s.spawnIn = 10_000
  s.ps = []
  let topples = 0
  for (let i = 0; i < 900 && topples === 0; i++) {
    const zig = Math.floor(i / 30) % 2 === 0 ? 1 : -1
    for (const e of step(s, [{ x: zig, y: 0, charge: false }])) if (e.t === "topple") topples += 1
    const me = s.cs[0] as State["cs"][0]
    // Keep it in the middle: this is about the lean, not the walls.
    me.x = Math.max(-4, Math.min(4, me.x))
    me.y = Math.max(-2, Math.min(2, me.y))
  }
  assert.ok(topples > 0)
  assert.ok((s.cs[0]?.stack.length ?? 0) < 50)
})

test("off the ice into the water: a splash, the jellies wash back, and the critter pops back in shielded", () => {
  const s = createRound(scramble({ critters: [{ cast: "you", team: 0, perk: null, start: 8 }], arena: "pond" }), 4)
  toPlay(s)
  s.spawnIn = 10_000
  s.ps = []
  const me = s.cs[0] as State["cs"][0]
  me.x = ARENAS.pond.w / 2 - 1
  me.y = 0
  const events: Event[] = []
  for (let i = 0; i < 120 && me.out === 0; i++) events.push(...step(s, [{ x: 1, y: 0, charge: false }]))
  const splash = events.find((e) => e.t === "splash")
  assert.ok(splash && splash.t === "splash" && splash.lost === 8)
  assert.equal(me.stack.length, 0)
  assert.equal(s.ps.filter((p) => p.wash > 0).length, 8)
  const after: Event[] = []
  for (let i = 0; i < OUT_TICKS + 240; i++) after.push(...step(s, [{ x: 0, y: 0, charge: false }]))
  assert.ok(after.some((e) => e.t === "back"))
  assert.equal(s.ps.filter((p) => p.wash > 0).length, 0, "every jelly came back to the ice")
})

test("a second chance brings the splashed tower home, once the child is out", () => {
  const s = createRound(scramble({ critters: [{ cast: "you", team: 0, perk: null, start: 9 }], arena: "pond" }), 4)
  toPlay(s)
  s.spawnIn = 10_000
  s.ps = []
  const me = s.cs[0] as State["cs"][0]
  assert.equal(revive(s, 0), false, "nothing to do while in play")
  me.x = ARENAS.pond.w / 2 - 1
  for (let i = 0; i < 120 && me.out === 0; i++) step(s, [{ x: 1, y: 0, charge: false }])
  assert.equal(revive(s, 0), true)
  assert.equal(me.stack.length, 9)
  const events = step(s, [{ x: 0, y: 0, charge: false }])
  assert.ok(events.some((e) => e.t === "back"))
  assert.ok(me.shield > 0)
})

// ─── Scores, places, modes ───────────────────────────────────────────────────

test("standings, places and team totals", () => {
  const s = createRound(
    scramble({
      mode: "buddies",
      critters: [
        { cast: "you", team: 0, perk: null, start: 3 },
        { cast: "gobbo", team: 0, perk: null, start: 4 },
        { cast: "bonko", team: 1, perk: null, start: 5 },
        { cast: "fizz", team: 1, perk: null, start: 1 },
      ],
    }),
    1,
  )
  assert.deepEqual(
    standings(s).map((c) => c.id),
    [2, 1, 0, 3],
  )
  assert.equal(teamScores(s).get(0), 7)
  assert.equal(teamScores(s).get(1), 6)
  assert.equal(placeOf(s, 0), 1, "team totals decide Buddies")
})

test("against Big Wob, the child wins by beating Wob's own tower", () => {
  const s = createRound(
    scramble({
      mode: "boss",
      critters: [
        { cast: "you", team: 0, perk: null, start: 20 },
        { cast: "gobbo", team: 0, perk: null, start: 40 },
        { cast: "wob", team: 1, perk: null, start: 30 },
      ],
    }),
    1,
  )
  assert.equal(placeOf(s, 0), 2, "a helper's tower does not count for the child")
  ;(s.cs[0] as State["cs"][0]).stack.push(...Array(11).fill(1))
  assert.equal(placeOf(s, 0), 1)
})

test("Splash Out: three splashes and out; the last one in ends it", () => {
  const s = createRound(
    scramble({
      mode: "splash",
      arena: "pond",
      hearts: 3,
      critters: [
        { cast: "you", team: 0, perk: null },
        { cast: "gobbo", team: 1, perk: null },
      ],
    }),
    2,
  )
  toPlay(s)
  const me = s.cs[0] as State["cs"][0]
  let ended = false
  for (let n = 0; n < 3 && !ended; n++) {
    while (me.out > 0) step(s, [IDLE, IDLE])
    me.x = ARENAS.pond.w / 2 - 0.8
    me.y = 0
    for (let i = 0; i < 120 && me.out === 0; i++) {
      for (const e of step(s, [{ x: 1, y: 0, charge: false }, IDLE])) if (e.t === "end") ended = true
    }
  }
  assert.equal(me.hearts, 0)
  assert.equal(me.gone, true)
  assert.equal(s.phase, "done")
  assert.equal(placeOf(s, 1), 1)
})

const IDLE: Input = { x: 0, y: 0, charge: false }

test("Big Wob's full wind-up is a stomp that shakes every tower near it; a small bonk only makes it grumble", () => {
  const cfg: RoundConfig = {
    arena: "green",
    mode: "boss",
    seconds: 60,
    critters: [
      { cast: "you", team: 0, perk: null, start: 10 },
      { cast: "gobbo", team: 0, perk: null, start: 10 },
      { cast: "wob", team: 1, perk: null, start: 30 },
    ],
    modifiers: [],
  }
  const s = createRound(cfg, 5)
  s.ps = []
  toPlay(s)
  s.spawnIn = 10_000
  const [me, friend, wob] = s.cs as [State["cs"][0], State["cs"][0], State["cs"][0]]
  wob.x = 0
  wob.y = 0
  me.x = -2.4
  me.y = 0
  friend.x = 2.4
  friend.y = 0
  const events: Event[] = []
  for (let t = 0; t < CHARGE_FULL + 30; t++) events.push(...step(s, [IDLE, IDLE, { x: 0, y: 0, charge: t < CHARGE_FULL + 2 }]))
  assert.ok(events.some((e) => e.t === "stomp"))
  assert.ok(me.stack.length < 10 && friend.stack.length < 10)

  // A tap of a bonk on the giant: a grumble, no jellies.
  const t = createRound(cfg, 6)
  t.ps = []
  toPlay(t)
  t.spawnIn = 10_000
  const [a, , w] = t.cs as [State["cs"][0], State["cs"][0], State["cs"][0]]
  w.x = 1.4
  w.y = 0
  a.x = -0.4
  a.y = 0
  a.fx = 1
  a.fy = 0
  const tap: Event[] = []
  for (let i = 0; i < 60; i++) tap.push(...step(t, [{ x: 1, y: 0, charge: i < 3 }, IDLE, IDLE]))
  assert.ok(tap.some((e) => e.t === "shrug"))
  assert.equal(w.stack.length, 30)
})

test("the bell can come sooner when the host's time runs out", () => {
  const s = createRound(scramble(), 3)
  toPlay(s)
  hurry(s, 2)
  let events: Event[] = []
  for (let i = 0; i < 200 && s.phase !== "done"; i++) events = events.concat(step(s, []))
  assert.equal(s.phase, "done")
  assert.ok(events.some((e) => e.t === "rush"))
})

test("a held input and a bot are both just input sources", () => {
  const cfg = scramble({ critters: [CASTS.slice(0, 2).map((cast, i) => ({ cast, team: i, perk: null }))].flat() })
  const held = new HeldInput()
  const sources: InputSource[] = [held, Bot.forRival("gobbo", 1, 3, 0, 0)]
  const m = new Match(createRound(cfg, 3), sources)
  held.set({ x: 1, y: 0, charge: false })
  play(m, COUNT_TICKS + 60)
  assert.ok((m.state.cs[0]?.x ?? 0) > (createRound(cfg, 3).cs[0]?.x ?? 0))
  assert.throws(() => new Match(createRound(cfg, 3), [held]))
})
