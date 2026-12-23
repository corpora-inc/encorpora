// What changes the rounds after round 11: the happenings (jelly rain, the
// big gold jelly, the squeeze), the rivals' tricks, Big Wob's second form,
// the second layouts, and the schedule that brings something new at least
// every three rounds through round 30.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ARENA_AFTER, LATER, MODE_AFTER, RIVAL_AFTER } from "../career.ts"
import { buildLineup, dailyPlan } from "../lineup.ts"
import { emptySave } from "../save.ts"
import { ARENAS, arenaFor, edgeDistance } from "./arenas.ts"
import { Bot } from "./bots.ts"
import type { CastId } from "./cast.ts"
import { Match } from "./match.ts"
import {
  CHARGE_FULL,
  createRound,
  type Critter,
  type CritterConfig,
  type Event,
  fingerprint,
  HOP_TICKS,
  inPlay,
  maxSpeed,
  type RoundConfig,
  STAR,
  STAR_VALUE,
  score,
  type State,
  step,
  worth,
} from "./sim.ts"

const idle = (s: State) => s.cs.map(() => ({ x: 0, y: 0, charge: false }))
function toPlay(s: State): void {
  while (s.phase === "count") step(s, idle(s))
}

type Of<T extends Event["t"]> = Extract<Event, { t: T }>

/**
 * Two critters face to face on the green, `a` at `ax` dashing right after
 * winding up for `hold` ticks, `v` at `vx` with a tower, and whatever `v`
 * does meanwhile. Every event, and the state at the end.
 */
function duel(
  a: CritterConfig,
  v: CritterConfig,
  o: { ax?: number; vx?: number; tower?: number; hold?: number; vInput?: (t: number) => { x: number; y: number; charge: boolean }; ticks?: number; arena?: RoundConfig["arena"] } = {},
): { events: Event[]; state: State } {
  const cfg: RoundConfig = { arena: o.arena ?? "green", mode: "scramble", seconds: 60, critters: [a, v], modifiers: [] }
  const s = createRound(cfg, 5)
  s.ps = []
  s.spawnIn = 100_000
  toPlay(s)
  const [ca, cv] = s.cs as [Critter, Critter]
  ca.x = o.ax ?? -2.4
  ca.y = 0
  ca.fx = 1
  ca.fy = 0
  cv.x = o.vx ?? 0.6
  cv.y = 0
  cv.fx = -1
  cv.fy = 0
  cv.stack = Array.from({ length: o.tower ?? 16 }, (_, i) => i % 6)
  const hold = o.hold ?? CHARGE_FULL
  const events: Event[] = []
  for (let t = 0; t < (o.ticks ?? hold + 60); t++) {
    events.push(...step(s, [{ x: 1, y: 0, charge: t < hold }, o.vInput?.(t) ?? { x: 0, y: 0, charge: false }]))
  }
  return { events, state: s }
}

const first = <T extends Event["t"]>(events: Event[], t: T) => events.find((e): e is Of<T> => e.t === t)

// ─── The tricks ──────────────────────────────────────────────────────────────

test("Fizz's trick: a quick tap hops it sideways, and a dash cannot catch it mid-hop", () => {
  const plain = duel({ cast: "you", team: 0, perk: null }, { cast: "fizz", team: 1, perk: null })
  assert.ok(first(plain.events, "bonk"), "without the trick, the bonk lands")
  // Fizz taps the button (one tick) just as the dash comes, stick pointing up the screen.
  const hop = (t: number) => ({ x: 0, y: -1, charge: t === CHARGE_FULL - 1 })
  const tricked = duel({ cast: "you", team: 0, perk: null }, { cast: "fizz", team: 1, perk: null, trick: true }, { vInput: hop })
  assert.ok(first(tricked.events, "hop"), "it hops")
  assert.equal(first(tricked.events, "bonk"), undefined, "the dash misses")
  assert.ok((tricked.state.cs[1] as Critter).y < -0.8, "it went sideways")
  assert.ok(HOP_TICKS > 0)
})

test("Bonko's trick: a bonk that lands leaves him ready to bonk again at once", () => {
  const { events, state } = duel({ cast: "bonko", team: 0, perk: null, trick: true }, { cast: "gobbo", team: 1, perk: null })
  const bonk = first(events, "bonk")
  assert.ok(bonk && bonk.k > 0)
  assert.ok(first(events, "again"))
  const plain = duel({ cast: "bonko", team: 0, perk: null }, { cast: "gobbo", team: 1, perk: null })
  assert.equal(first(plain.events, "again"), undefined)
  assert.ok((state.cs[0] as Critter).cool <= (plain.state.cs[0] as Critter).cool)
})

test("Clank's trick: winding up and facing the bonk, its shell turns it back; from behind it does not", () => {
  const shell = (t: number) => ({ x: -1, y: 0, charge: t > 2 })
  const front = duel({ cast: "you", team: 0, perk: null, start: 4 }, { cast: "clank", team: 1, perk: null, trick: true }, { vInput: shell, ticks: CHARGE_FULL + 8 })
  assert.ok(first(front.events, "block"), "blocked")
  assert.equal(first(front.events, "bonk"), undefined)
  assert.equal((front.state.cs[1] as Critter).stack.length, 16, "Clank keeps its tower")
  assert.ok((front.state.cs[0] as Critter).dizzy > 0, "the bonker is knocked dizzy")
  // Clank winding up the other way: the bonk lands on its back.
  const away = (t: number) => ({ x: 1, y: 0, charge: t > 2 })
  const back = duel({ cast: "you", team: 0, perk: null }, { cast: "clank", team: 1, perk: null, trick: true }, { vInput: away, ticks: CHARGE_FULL + 8 })
  assert.equal(first(back.events, "block"), undefined)
  assert.ok(first(back.events, "bonk"))
})

test("Zigzag's trick: a dash glances off one wall and carries on", () => {
  const cfg: RoundConfig = { arena: "green", mode: "scramble", seconds: 60, critters: [{ cast: "zigzag", team: 0, perk: null, trick: true }], modifiers: [] }
  const s = createRound(cfg, 3)
  s.ps = []
  toPlay(s)
  const z = s.cs[0] as Critter
  const wall = ARENAS.green.w / 2
  z.x = wall - 2.5
  z.y = 0
  const events: Event[] = []
  // Wind up facing the wall at an angle, let go.
  for (let t = 0; t < CHARGE_FULL + 30; t++) events.push(...step(s, [{ x: 0.8, y: 0.6, charge: t < CHARGE_FULL }]))
  assert.ok(first(events, "bank"), "banked")
  assert.ok(z.x < wall - 2, "came back off the wall")
})

test("Gloop's trick: a big shove leaves jam, and jam slows whoever stands in it", () => {
  const { events, state } = duel({ cast: "gloop", team: 0, perk: null, trick: true }, { cast: "you", team: 1, perk: null })
  assert.ok(first(events, "bonk"))
  assert.ok(first(events, "jam"))
  assert.equal(state.jam.length, 1)
  const you = state.cs[1] as Critter
  const j = state.jam[0] as State["jam"][0]
  const before = maxSpeed(you, state)
  you.x = j.x
  you.y = j.y
  assert.ok(maxSpeed(you, state) < before * 0.6)
  // Its own jam does not slow Gloop.
  const gloop = state.cs[0] as Critter
  const own = maxSpeed(gloop, state)
  gloop.x = j.x
  gloop.y = j.y
  assert.equal(maxSpeed(gloop, state), own)
})

test("Snoot's trick: its bonk takes every jelly it knocks off", () => {
  const { events } = duel({ cast: "snoot", team: 0, perk: null, trick: true }, { cast: "gobbo", team: 1, perk: null })
  const bonk = first(events, "bonk")
  assert.ok(bonk && bonk.k >= 2)
  assert.equal(bonk.snatched, bonk.k)
})

test("Gobbo's trick: winding up, it breathes in and jellies near slide to it", () => {
  const cfg: RoundConfig = { arena: "green", mode: "scramble", seconds: 60, critters: [{ cast: "gobbo", team: 0, perk: null, trick: true }], modifiers: [] }
  const s = createRound(cfg, 3)
  toPlay(s)
  const g = s.cs[0] as Critter
  g.x = 0
  g.y = 0
  s.ps = [{ id: 999, k: 1, x: 2.8, y: 0, z: 0, vx: 0, vy: 0, vz: 0, from: -1, lock: 0, wash: 0 }]
  s.spawnIn = 100_000
  for (let t = 0; t < 60; t++) step(s, [{ x: 0, y: 0, charge: true }])
  assert.ok(s.ps.length === 0 || (s.ps[0] as State["ps"][0]).x < 1.6, "the jelly came to Gobbo")
})

test("bots use their tricks in play, and a rival without one never does", () => {
  const casts: CastId[] = ["fizz", "bonko", "clank", "zigzag", "gloop", "snoot", "gobbo"]
  const tally = (trick: boolean) => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 6; seed++) {
      const cfg: RoundConfig = { arena: "green", mode: "scramble", seconds: 90, critters: casts.map((cast, i) => ({ cast, team: i, perk: null, trick })), modifiers: [] }
      const m = new Match(
        createRound(cfg, seed),
        casts.map((c, i) => Bot.forRival(c, 3, seed * 17 + i, -1, 0, false, trick)),
      )
      while (m.state.phase !== "done") for (const e of m.tick()) seen.add(e.t)
    }
    return seen
  }
  const on = tally(true)
  for (const t of ["hop", "again", "block", "bank", "jam"]) assert.ok(on.has(t), `${t} seen`)
  const off = tally(false)
  for (const t of ["hop", "again", "block", "bank", "jam"]) assert.ok(!off.has(t), `${t} without the trick`)
})

// ─── Happenings ──────────────────────────────────────────────────────────────

function happen(cfg: Partial<RoundConfig>, seed = 9): { events: Event[]; state: State; loose: number[] } {
  const full: RoundConfig = { arena: "green", mode: "scramble", seconds: 60, critters: [{ cast: "you", team: 0, perk: null }, { cast: "gobbo", team: 1, perk: null }], modifiers: [], ...cfg }
  const s = createRound(full, seed)
  const events: Event[] = []
  const loose: number[] = []
  while (s.phase !== "done") {
    events.push(...step(s, idle(s)))
    loose.push(s.ps.filter((p) => p.from === -1 && p.wash === 0).length)
  }
  return { events, state: s, loose }
}

test("jelly rain: warned two seconds ahead, then the floor fills", () => {
  const plain = happen({})
  const rain = happen({ happenings: [{ kind: "rain", at: 20 }] })
  const soon = first(rain.events, "soon")
  const go = first(rain.events, "happen")
  assert.ok(soon && go && soon.kind === "rain" && go.kind === "rain")
  assert.ok(rain.events.indexOf(soon) < rain.events.indexOf(go))
  const at = (l: number[]) => Math.max(...l.slice(150 + 20 * 60, 150 + 28 * 60))
  assert.ok(at(rain.loose) >= at(plain.loose) * 2, `rain ${at(rain.loose)}, plain ${at(plain.loose)}`)
})

test("the big gold jelly: everyone sees where it will land, it floats down, and it is worth five", () => {
  const { events, state } = happen({ happenings: [{ kind: "star", at: 20 }] })
  const soon = first(events, "soon")
  assert.ok(soon && soon.kind === "star")
  assert.ok(edgeDistance(ARENAS.green, soon.x, soon.y) < -2)
  const star = state.ps.find((p) => p.k === STAR)
  assert.ok(star, "nobody moved, so it is still there")
  assert.ok(Math.hypot(star.x - soon.x, star.y - soon.y) < 0.01)
  assert.equal(worth(STAR), STAR_VALUE)
  assert.equal(STAR_VALUE, 5)
  // It takes a good while to fall: a race anyone can see coming.
  const s2 = createRound({ arena: "green", mode: "scramble", seconds: 60, critters: [{ cast: "you", team: 0, perk: null }], modifiers: [], happenings: [{ kind: "star", at: 5 }] }, 3)
  let fall = 0
  let landed = false
  while (!landed && s2.phase !== "done") {
    const ev = step(s2, idle(s2))
    const p = s2.ps.find((q) => q.k === STAR)
    if (p && p.z > 0) fall += 1
    if (p && p.z === 0 && fall > 0) landed = true
    void ev
  }
  assert.ok(fall > 2 * 60, `falls for ${fall} ticks`)
})

test("the squeeze: the field closes in for the last half minute, and everyone stays inside", () => {
  const cfg: RoundConfig = {
    arena: "green",
    mode: "scramble",
    seconds: 60,
    critters: ["you", "gobbo", "fizz", "bonko"].map((cast, i) => ({ cast: cast as CastId, team: i, perk: null })),
    modifiers: [],
    happenings: [{ kind: "squeeze", at: 30 }],
  }
  const m = new Match(
    createRound(cfg, 4),
    cfg.critters.map((c, i) => Bot.forRival(c.cast === "you" ? "clank" : c.cast, 2, i + 1, -1, 0)),
  )
  let least = 1
  while (m.state.phase !== "done") {
    m.tick()
    least = Math.min(least, m.state.shrink)
    for (const c of m.state.cs) if (inPlay(c)) assert.ok(edgeDistance(ARENAS.green, c.x, c.y, m.state.shrink) <= 0.01)
  }
  assert.ok(least < 0.76 && least > 0.7, `shrank to ${least}`)
})

test("Big Wob's second form: cross at half time, quicker, and its stomp reaches further", () => {
  const cfg: RoundConfig = {
    arena: "green",
    mode: "boss",
    seconds: 60,
    critters: [
      { cast: "you", team: 0, perk: null },
      { cast: "wob", team: 1, perk: null, start: 40 },
    ],
    modifiers: [],
    wob2: true,
  }
  const s = createRound(cfg, 2)
  const events: Event[] = []
  while (s.phase !== "done" && !s.angry) events.push(...step(s, idle(s)))
  assert.ok(first(events, "angry"))
  const played = cfg.seconds * 60 - s.left
  assert.ok(Math.abs(played - 30 * 60) <= 1)
  const wob = s.cs[1] as Critter
  const calm = createRound({ ...cfg, wob2: false }, 2)
  assert.ok(maxSpeed(wob, s) > maxSpeed(calm.cs[1] as Critter, calm) * 1.2)
})

test("happenings, tricks and a second layout keep the round a pure function of seed and inputs", () => {
  const casts: CastId[] = ["clank", "fizz", "bonko", "zigzag", "gloop", "snoot", "gobbo"]
  const cfg: RoundConfig = {
    arena: "factory",
    mode: "scramble",
    seconds: 90,
    critters: casts.map((cast, i) => ({ cast, team: i, perk: null, trick: true })),
    modifiers: ["breezy"],
    happenings: [
      { kind: "rain", at: 20 },
      { kind: "star", at: 45 },
      { kind: "squeeze", at: 60 },
    ],
    layout: 1,
  }
  const run = () => {
    const m = new Match(
      createRound(cfg, 31),
      casts.map((c, i) => Bot.forRival(c, 3, 100 + i, -1, 0, false, true)),
    )
    while (m.state.phase !== "done") m.tick()
    return m.state
  }
  assert.equal(fingerprint(run()), fingerprint(run()))
  assert.notEqual(arenaFor("factory", 1).belts[0]?.vy, 0)
  assert.equal(score(run().cs[0] as Critter) >= 0, true)
})

// ─── The schedule ────────────────────────────────────────────────────────────

test("from round 11 to round 100 there is something new at least every three rounds", () => {
  // The round in which each thing is first there to meet (after N finished: round N + 1).
  const rounds = [
    ...Object.values(ARENA_AFTER),
    ...Object.values(MODE_AFTER),
    ...Object.values(RIVAL_AFTER),
    ...LATER.map((l) => l.after),
  ]
    .map((n) => n + 1)
    .filter((r) => r >= 11 && r <= 100)
  const uniq = [...new Set(rounds)].sort((a, b) => a - b)
  let last = 10
  for (const r of [...uniq, 101]) {
    assert.ok(r - last <= 3, `a gap from round ${last} to ${r}`)
    last = r
  }
})

test("the round just after something opens is sure to show it", () => {
  const save = emptySave()
  save.rounds = LATER.find((l) => l.id === "rain")?.after ?? 0
  const lineup = buildLineup(save, { mode: "scramble", arena: "green", perk: null }, 7)
  assert.ok(lineup.cfg.happenings?.some((h) => h.kind === "rain"))
  save.rounds = LATER.find((l) => l.id === "trick-gobbo")?.after ?? 0
  const g = buildLineup(save, { mode: "scramble", arena: "green", perk: null }, 7)
  assert.ok(g.seats.some((s) => s.cast === "gobbo" && s.trick), "Gobbo comes to show its slurp")
  const pip = Array.from({ length: 20 }, (_, i) => dailyPlan(`2027-01-${String(i + 1).padStart(2, "0")}`).rivals.includes("pip")).filter(Boolean).length
  assert.ok(pip >= 5 && pip <= 15, `Pip on ${pip} days of 20`)
  for (const m of ["scramble", "buddies", "boss", "splash"] as const) {
    for (let seed = 1; seed < 30; seed++) assert.ok(buildLineup(save, { mode: m, arena: "pond", perk: null }, seed).seats.every((s) => s.cast !== "pip"), "Pip only in the daily")
  }
  const early = emptySave()
  early.rounds = 8
  const none = buildLineup(early, { mode: "scramble", arena: "green", perk: null }, 7)
  assert.equal(none.cfg.happenings, undefined)
  assert.ok(none.seats.every((s) => !s.trick))
})
