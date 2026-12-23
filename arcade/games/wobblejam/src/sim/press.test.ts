// The button: a tap made a moment too soon is kept, a press is one bonk, and
// mashing costs. The quiet help goes to a child who tries the bonk, and
// nobody who only stands about is left alone in Splash Out.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Bot } from "./bots.ts"
import type { CastId } from "./cast.ts"
import { Match } from "./match.ts"
import { createRound, type Critter, EARLY_TICKS, type Event, IDLE, type RoundConfig, SLIP_TICKS, type State, step } from "./sim.ts"

const alone = (over: Partial<RoundConfig> = {}): State => {
  const s = createRound({ arena: "green", mode: "scramble", seconds: 120, modifiers: [], critters: [{ cast: "you", team: 0, perk: null }, { cast: "gobbo", team: 1, perk: null }], ...over }, 4)
  s.phase = "play"
  s.ps = []
  s.spawnIn = 1e9
  const [me, foe] = s.cs as [Critter, Critter]
  Object.assign(me, { x: 0, y: 0, fx: 1, fy: 0 })
  Object.assign(foe, { x: -5, y: 3 })
  return s
}
const run = (s: State, ticks: number, charge: (t: number) => boolean): Event[] => {
  const out: Event[] = []
  for (let t = 0; t < ticks; t++) out.push(...step(s, [{ ...IDLE, charge: charge(t) }, IDLE]))
  return out
}
const dashes = (events: readonly Event[]) => events.filter((e) => e.t === "dash").length

test("a tap a moment before the rest ends is kept: one bonk, as soon as it can be", () => {
  for (const before of [1, 5, 10, EARLY_TICKS]) {
    for (const held of [1, 4, 7]) {
      const s = alone()
      ;(s.cs[0] as Critter).cool = before
      const events = run(s, before + 30, (t) => t < held)
      assert.equal(dashes(events), 1, `${before} ticks before, held for ${held}`)
    }
  }
})

test("a tap long before the rest ends is not kept, and a press held through it winds up as ever", () => {
  const s = alone()
  ;(s.cs[0] as Critter).cool = 40
  assert.equal(dashes(run(s, 90, (t) => t < 5)), 0)
  const held = alone()
  ;(held.cs[0] as Critter).cool = 10
  const events = run(held, 60, (t) => t < 45)
  assert.equal(dashes(events), 1)
  assert.ok(events.some((e) => e.t === "dash" && e.pow > 0.9), "a full wind-up")
})

test("one miss costs nothing; a second straight after it shakes the top of the tower loose", () => {
  const tower = [0, 1, 2, 3, 4, 5, 0, 1]
  const miss = (gap: number, always = false) => {
    const s = alone({ favour: { id: 0, chance: 0, always } })
    const me = s.cs[0] as Critter
    me.stack = [...tower]
    const one = run(s, 60, (t) => t < 5)
    assert.equal(dashes(one), 1)
    assert.equal(me.stack.length, tower.length, "the first is free")
    run(s, gap, () => false)
    Object.assign(me, { x: 0, y: 0 })
    const two = run(s, 60, (t) => t < 5)
    assert.equal(dashes(two), 1)
    return { left: me.stack.length, said: two.some((e) => e.t === "topple") }
  }
  assert.deepEqual(miss(0), { left: tower.length - 2, said: true })
  assert.deepEqual(miss(SLIP_TICKS + 60), { left: tower.length, said: false }, "after a breath it is free again")
  assert.deepEqual(miss(0, true), { left: tower.length, said: false }, "and always in the first rounds")
})

test("Splash Out: a child who only stands there is bonked like anyone else, after the first twenty seconds", () => {
  const casts: readonly CastId[] = ["you", "bonko", "snoot", "zigzag", "gloop"]
  let hits = 0
  let last = 0
  for (let seed = 1; seed <= 10; seed++) {
    const s = createRound({ arena: "pond", mode: "splash", seconds: 150, hearts: 3, modifiers: [], favour: { id: 0, chance: 0 }, critters: casts.map((cast, i) => ({ cast, team: i, perk: null, ...(i === 0 ? { ghost: true } : {}) })) }, seed)
    const m = new Match(s, [{ next: () => IDLE, save: () => null }, ...casts.slice(1).map((c, i) => Bot.forRival(c, 2, seed * 31 + i, 0, 0.3))])
    while (m.state.phase !== "done") m.tick()
    hits += m.state.cs[0]?.st.hits ?? 0
    if (!m.state.cs[0]?.gone && m.state.cs.filter((c) => !c.gone).length === 1) last += 1
  }
  assert.ok(hits >= 20, `${hits} bonks taken in ten rounds`)
  assert.ok(last <= 1, `the last one on in ${last} of ten rounds, never having moved`)
})
