// A round as it is shown: the bell is said on the tick it rings, the count is
// heard on the tick it is seen, and the biggest catch is the biggest catch.

import assert from "node:assert/strict"
import { test } from "node:test"

import { goalMet, goalNumber, goalProgress, type Goal, goalText, pickGoals, RoundLog } from "../goals.ts"
import { buildLineup, type Lineup } from "../lineup.ts"
import { emptySave } from "../save.ts"
import { ARENA_ORDER } from "../sim/arenas.ts"
import { COUNT_TICKS, countOf, createRound, type Critter, DT, GOLD, IDLE, STAR, step, winnersOf } from "../sim/sim.ts"
import { PILES } from "./lines.ts"
import { quietHooks, Round, type RoundHooks } from "./play.ts"
import { type Band, Sound } from "./sound.ts"

function playing(mode: "scramble" | "buddies" | "boss" | "splash" = "scramble", hooks: Partial<RoundHooks> = {}) {
  const save = emptySave()
  save.rounds = 12
  const lineup: Lineup = buildLineup(save, { mode, arena: mode === "splash" ? "pond" : "green", perk: null }, 7)
  const heard: string[] = []
  const band: Band = { to: () => 0, set: () => {}, cue: (c) => void heard.push(`cue ${c}`), sound: (n) => void heard.push(n), stop: () => {} }
  const round = new Round("play", lineup, lineup.seats.map((s) => ({ cast: s.cast })), { ...quietHooks, ...hooks }, new Sound(band), () => false)
  return { round, heard, tick: () => round.update(DT, () => IDLE) }
}

test("the bell is said on the tick it rings, in every way to play, and somebody has the round", () => {
  for (const mode of ["scramble", "buddies", "boss", "splash"] as const) {
    let said = ""
    const { round, heard, tick } = playing(mode, { ended: (text) => (said = text) })
    const over = () => round.state.phase === "done"
    round.state.phase = "play"
    round.state.left = 3
    for (let t = 0; t < 10 && !over(); t++) tick()
    assert.ok(over())
    assert.ok((PILES.bell as readonly string[]).includes(said), `${mode}: "${said}"`)
    assert.ok(heard.includes("cue bell"))
    assert.ok(round.renderer.over && round.renderer.over.winners.size > 0, mode)
  }
})

test("who has the round: the first, the whole side, or both sides when they are level", () => {
  const { round } = playing("buddies")
  const s = round.state
  for (const c of s.cs) c.stack = c.team === 0 ? [0, 0] : []
  assert.ok(winnersOf(s).every((id) => s.cs[id]?.team === 0) && winnersOf(s).length > 1)
  for (const c of s.cs) c.stack = []
  assert.equal(winnersOf(s).length, s.cs.length, "level: everyone")
  const boss = playing("boss").round.state
  const wob = boss.cs.find((c) => c.boss) as Critter
  assert.deepEqual(winnersOf(boss), [wob.id])
  ;(boss.cs[0] as Critter).stack = [...wob.stack, ...wob.stack]
  assert.deepEqual(winnersOf(boss), [0])
})

test("three, two, one: each number is heard on the tick it is seen", () => {
  const { round } = playing()
  const s = createRound(round.lineup.cfg, 5)
  const heard: number[] = []
  let shown = 0
  for (let t = 0; t <= COUNT_TICKS && s.phase === "count"; t++) {
    const events = step(s, [])
    const n = countOf(s)
    const said = events.flatMap((e) => (e.t === "count" ? [e.n] : []))
    assert.deepEqual(said, n !== shown && n > 0 ? [n] : [], `tick ${t}`)
    if (n === 0) assert.ok(events.some((e) => e.t === "go"))
    shown = n
    heard.push(...said)
  }
  assert.deepEqual(heard, [3, 2, 1])
})

test("the big gold jelly: a fanfare of its own, and it counts as a gold; a plain one is a squelch", () => {
  const caught = (k: number) => {
    const { round, heard, tick } = playing()
    const s = round.state
    s.phase = "play"
    s.ps = []
    const me = s.cs[0] as Critter
    s.ps.push({ id: 9999, k, x: me.x, y: me.y, z: 0, vx: 0, vy: 0, vz: 0, from: -1, lock: 0, wash: 0 })
    tick()
    tick()
    assert.ok(me.stack.includes(k))
    return { heard, golds: me.st.golds }
  }
  assert.ok(caught(STAR).heard.includes("cue big-gold"))
  assert.equal(caught(STAR).golds, 1)
  assert.ok(caught(GOLD).heard.includes("gold"))
  const plain = caught(0)
  assert.ok(plain.heard.includes("grab") && !plain.heard.includes("cue big-gold"))
  assert.equal(plain.golds, 0)
})

test("every goal there is can be told: words, and a ring that is full just when the goal is met", () => {
  const seen = new Set<string>()
  const { round } = playing()
  const s = round.state
  const log = new RoundLog(s, 0)
  for (let i = 0; i < 400; i++) {
    const mode = (["first", "scramble", "buddies", "boss", "splash"] as const)[i % 5] as "scramble"
    for (const g of pickGoals({ mode, arena: ARENA_ORDER[Math.floor(i / 5) % ARENA_ORDER.length] ?? "green", critters: 5, against: ["gobbo", "fizz"], tier: Math.floor(i / 25) % 5, star: i % 3 === 0 }, { s: i * 977 })) {
      seen.add(g.kind)
      const text = goalText(g, "pond")
      assert.ok(text.length > 0 && text.length <= 22, text)
      assert.doesNotMatch(text, /second|minute|point/i, "no amount of time or points")
      const n = goalNumber(g)
      if (n !== null) assert.ok(text.includes(String(n)), text)
      if (g.n > 1 && g.kind !== "lead" && g.kind !== "top3") assert.equal(n, g.n, `${g.kind} shows its number`)
    }
  }
  assert.equal(seen.size, 15, [...seen].join(" "))
  const me = s.cs[0] as Critter
  const carry: Goal = { kind: "carry", n: 8 }
  me.st.best = 4
  assert.equal(goalProgress(carry, s, log), 0.5)
  me.st.best = 8
  assert.equal(goalProgress(carry, s, log), 1)
  assert.ok(goalMet(carry, s, log))
  assert.equal(goalProgress({ kind: "dry", n: 1 }, s, log), 0, "not said before the bell")
  s.phase = "done"
  assert.equal(goalProgress({ kind: "dry", n: 1 }, s, log), 1)
})
