// The rivals: each plays the way its line in the rivals book says, shows
// what it means to do, never bonks the child in a round's first 20 seconds,
// and turns on a child who keeps losing less than on one who keeps winning.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Bot, rivalSkill, SAFE_START } from "./bots.ts"
import { type CastId, RIVAL_ORDER, RIVALS } from "./cast.ts"
import { HeldInput, Match } from "./match.ts"
import type { ArenaId } from "./arenas.ts"
import { botsFor, buildLineup } from "../lineup.ts"
import { emptySave } from "../save.ts"
import { suggest } from "../tour.ts"
import { COUNT_TICKS, createRound, type Event, placeOf, type RoundConfig, score, step, TICK_HZ } from "./sim.ts"

type Tally = Record<string, { bonks: number; pins: number; hits: number; grabs: number; steals: number; best: number; splashed: number; onLeader: number; rounds: number }>

/** Every rival in one arena, bots all, several rounds: what each did. */
function tally(arena: ArenaId, rounds: number): Tally {
  const out: Tally = {}
  for (let seed = 1; seed <= rounds; seed++) {
    const cfg: RoundConfig = { arena, mode: "scramble", seconds: 120, critters: RIVAL_ORDER.map((cast, i) => ({ cast, team: i, perk: null })), modifiers: [] }
    const m = new Match(
      createRound(cfg, seed),
      RIVAL_ORDER.map((c, i) => Bot.forRival(c, 2, seed * 100 + i, -1, 0)),
    )
    const onLeader: number[] = RIVAL_ORDER.map(() => 0)
    while (m.state.phase !== "done") {
      const top = [...m.state.cs].sort((a, b) => score(b) - score(a))[0]
      for (const e of m.tick()) if (e.t === "bonk" && top && e.v === top.id) onLeader[e.a] = (onLeader[e.a] ?? 0) + 1
    }
    for (const c of m.state.cs) {
      out[c.cast] ??= { bonks: 0, pins: 0, hits: 0, grabs: 0, steals: 0, best: 0, splashed: 0, onLeader: 0, rounds: 0 }
      const t = out[c.cast] as Tally[string]
      t.bonks += c.st.bonks
      t.pins += c.st.pins
      t.hits += c.st.hits
      t.grabs += c.st.grabs
      t.steals += c.st.steals
      t.best += c.st.best
      t.splashed += c.st.splashed
      t.onLeader += onLeader[c.id] ?? 0
      t.rounds += 1
    }
  }
  return out
}

const green = tally("green", 12)
const of = (id: string) => green[id] as Tally[string]
const fighters = ["bonko", "clank", "zigzag", "gloop", "snoot"]

test("Gobbo grabs every jelly and never starts a fight", () => {
  for (const id of RIVAL_ORDER) if (id !== "gobbo") assert.ok(of("gobbo").bonks < of(id).bonks, `gobbo ${of("gobbo").bonks} vs ${id} ${of(id).bonks}`)
  // Fresh jellies, from the sky: Gobbo gets there first.
  const fresh = (id: string) => of(id).grabs - of(id).steals
  for (const id of RIVAL_ORDER) if (id !== "gobbo") assert.ok(fresh("gobbo") > fresh(id), `gobbo ${fresh("gobbo")} vs ${id} ${fresh(id)}`)
})

test("Fizz runs from trouble and steals spills: it takes the fewest bonks", () => {
  for (const id of fighters) assert.ok(of("fizz").hits < of(id).hits, `fizz ${of("fizz").hits} vs ${id} ${of(id).hits}`)
  assert.ok(of("fizz").steals > of("gobbo").steals * 1.3)
})

test("Bonko bonks the most", () => {
  for (const id of RIVAL_ORDER) if (id !== "bonko" && id !== "snoot") assert.ok(of("bonko").bonks > of(id).bonks, `bonko ${of("bonko").bonks} vs ${id}`)
})

test("Zigzag lines towers up against walls: the most pins for each bonk", () => {
  const rate = (id: string) => of(id).pins / Math.max(1, of(id).bonks)
  for (const id of fighters) if (id !== "zigzag") assert.ok(rate("zigzag") > rate(id) * 1.2, `zigzag ${rate("zigzag").toFixed(2)} vs ${id} ${rate(id).toFixed(2)}`)
})

test("Gloop is slow and sticky: its tower is the hardest to shake", () => {
  for (const id of fighters) if (id !== "gloop") assert.ok(of("gloop").best > of(id).best, `gloop ${of("gloop").best} vs ${id} ${of(id).best}`)
})

test("Snoot goes after the tallest tower more than the other fighters do", () => {
  const share = (id: string) => of(id).onLeader / Math.max(1, of(id).bonks)
  const others = ["bonko", "clank", "gloop"].map(share)
  assert.ok(share("snoot") > Math.max(...others), `snoot ${share("snoot").toFixed(2)} vs ${others.map((x) => x.toFixed(2)).join(", ")}`)
})

test("Snoot never forgets a bonk: its grudge outlasts everyone's", () => {
  const left = (id: CastId) => {
    const mind = RIVALS[id as Exclude<CastId, "you">].mind
    return mind.grudge * 2 * Math.exp(-20 / mind.memory)
  }
  for (const id of RIVAL_ORDER) if (id !== "snoot") assert.ok(left("snoot") > left(id), id)
})

/** A charge comes at a rival: what does it do about it? */
function answer(cast: CastId, seed: number): "flee" | "hunt" | "other" {
  const cfg: RoundConfig = {
    arena: "green",
    mode: "scramble",
    seconds: 60,
    critters: [
      { cast: "bonko", team: 1, perk: null },
      { cast, team: 2, perk: null, start: 6 },
    ],
    modifiers: [],
  }
  const s = createRound(cfg, seed)
  s.ps = []
  s.spawnIn = 100_000
  const attacker = new HeldInput()
  const bot = Bot.forRival(cast, 2, seed, -1, 0)
  const m = new Match(s, [attacker, bot])
  while (m.state.phase === "count") m.tick()
  const [a, v] = m.state.cs as [(typeof m.state.cs)[0], (typeof m.state.cs)[0]]
  a.x = -4
  a.y = 0
  v.x = 0
  v.y = 0
  a.fx = 1
  a.fy = 0
  attacker.set({ x: 1, y: 0, charge: true })
  for (let i = 0; i < 40; i++) {
    m.tick()
    const g = bot.memory.goal
    if (g.kind === "flee") return "flee"
    if (g.kind === "hunt" && g.target === 0) return "hunt"
  }
  return "other"
}

test("a charge coming at it: Fizz runs, Clank bonks back", () => {
  const runs = { fizz: 0, clank: 0 }
  const counters = { fizz: 0, clank: 0 }
  for (let seed = 1; seed <= 12; seed++) {
    for (const id of ["fizz", "clank"] as const) {
      const a = answer(id, seed)
      if (a === "flee") runs[id] += 1
      if (a === "hunt") counters[id] += 1
    }
  }
  assert.ok(runs.fizz >= 9, `fizz ran ${runs.fizz} of 12`)
  assert.ok(counters.clank > counters.fizz + 3, `clank answered ${counters.clank}, fizz ${counters.fizz}`)
})

test("a bot shows what it means to do: its target, before the wind-up, and the wind-up itself", () => {
  const cfg: RoundConfig = {
    arena: "green",
    mode: "scramble",
    seconds: 60,
    critters: [
      { cast: "gobbo", team: 1, perk: null, start: 14 },
      { cast: "bonko", team: 2, perk: null },
    ],
    modifiers: [],
  }
  const s = createRound(cfg, 3)
  const bonko = Bot.forRival("bonko", 2, 3, -1, 0)
  const m = new Match(s, [new HeldInput(), bonko])
  let shown = -1
  let wound = -1
  let landed = -1
  for (let t = 0; t < COUNT_TICKS + 30 * TICK_HZ && landed < 0; t++) {
    const events: Event[] = m.tick()
    const intent = bonko.intent()
    if (shown < 0 && intent.kind === "hunt" && intent.target === 0 && intent.fresh) shown = t
    if (wound < 0 && events.some((e) => e.t === "charge" && e.c === 1)) wound = t
    if (events.some((e) => e.t === "bonk" && e.a === 1)) landed = t
  }
  assert.ok(shown >= 0 && wound > shown && landed > wound, `shown ${shown}, wound ${wound}, landed ${landed}`)
  // The tell: a wind-up of a third of a second or more before any bonk lands.
  assert.ok(landed - wound >= 12, `${landed - wound} ticks of tell`)
})

/** The child stands still with a small tower in the middle of a scramble: who bonks it, and when? */
function onChild(assist: number, seed: number, rank = 2): { early: number; total: number } {
  const casts: CastId[] = ["you", "bonko", "snoot", "zigzag", "clank", "gloop"]
  const cfg: RoundConfig = { arena: "green", mode: "scramble", seconds: 120, critters: casts.map((cast, i) => ({ cast, team: i, perk: null, start: cast === "you" ? 8 : 0 })), modifiers: [] }
  const child = new HeldInput()
  const m = new Match(createRound(cfg, seed), [child, ...casts.slice(1).map((c, i) => Bot.forRival(c, rank, seed * 17 + i, 0, assist))])
  let early = 0
  let total = 0
  let played = 0
  while (m.state.phase !== "done") {
    // A child who wanders slowly about.
    const t = m.state.tick / 90
    child.set({ x: Math.cos(t) * 0.5, y: Math.sin(t * 1.3) * 0.5, charge: false })
    for (const e of m.tick()) {
      if (e.t === "bonk" && e.v === 0) {
        total += 1
        if (played < SAFE_START) early += 1
      }
    }
    if (m.state.phase === "play") played += 1
  }
  return { early, total }
}

test("no rival bonks the child in a round's first 20 seconds", () => {
  for (let seed = 1; seed <= 10; seed++) assert.equal(onChild(0, seed, 3).early, 0, `seed ${seed}`)
})

test("the quiet help: rivals pick on a child who keeps losing less than on one who keeps winning", () => {
  let helped = 0
  let pushed = 0
  for (let seed = 1; seed <= 8; seed++) {
    helped += onChild(1, seed).total
    pushed += onChild(-0.45, seed).total
  }
  assert.ok(helped < pushed * 0.75, `helped ${helped}, pushed ${pushed}`)
})

test("ranks: a rival gets quicker and sharper as it is beaten", () => {
  const [a, b, c] = [rivalSkill(1), rivalSkill(2), rivalSkill(3)]
  assert.ok(a.react > b.react && b.react > c.react)
  assert.ok(a.aim > b.aim && b.aim > c.aim)
  assert.ok(a.tell > b.tell && b.tell > c.tell, "a higher rank still shows its wind-up, for less time")
  assert.ok(c.tell > 0)
})

test("a bot reads the round and never writes it", () => {
  const cfg: RoundConfig = { arena: "factory", mode: "scramble", seconds: 30, critters: RIVAL_ORDER.slice(0, 4).map((cast, i) => ({ cast, team: i, perk: null })), modifiers: [] }
  const s = createRound(cfg, 5)
  const bots = RIVAL_ORDER.slice(0, 4).map((c, i) => Bot.forRival(c, 3, i + 1, -1, 0))
  for (let t = 0; t < 900; t++) {
    const before = JSON.stringify(s)
    const inputs = bots.map((b, i) => b.next(s, i))
    assert.equal(JSON.stringify(s), before)
    step(s, inputs)
  }
})

test("the first round: a child who only wanders, stick pushed all the way, still wins more often than not, and Gobbo never bonks", () => {
  let wins = 0
  for (let seed = 1; seed <= 20; seed++) {
    const lineup = buildLineup(emptySave(), suggest(emptySave()), seed * 101)
    const child = new HeldInput()
    const m = new Match(
      createRound(lineup.cfg, lineup.seed),
      botsFor(lineup).map((b) => b ?? child),
    )
    while (m.state.phase !== "done") {
      const t = m.state.tick / 60
      child.set({ x: Math.cos(t * 0.9), y: Math.sin(t * 1.3), charge: false })
      m.tick()
    }
    if (placeOf(m.state, 0) === 1) wins += 1
    assert.equal(m.state.cs[0]?.st.hits, 0)
  }
  assert.ok(wins >= 11, `${wins} of 20`)
})
