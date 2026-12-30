// What a card says is what happened: the place in Splash Out is the order the
// critters went out, a tower kept is the whole tower, and a child who is out
// still has something to do.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { CastId } from "./cast.ts"
import { type Critter, createRound, type Event, GHOST_LEFT, OUT_TICKS, placeOf, revive, type RoundConfig, restore, type State, score, serialise, step } from "./sim.ts"

const CASTS: readonly CastId[] = ["you", "gobbo", "fizz", "bonko", "clank"]
const splash = (over: Partial<RoundConfig> = {}): State => {
  const cfg: RoundConfig = { arena: "pond", mode: "splash", seconds: 150, hearts: 1, modifiers: [], critters: CASTS.map((cast, i) => ({ cast, team: i, perk: null })), ...over }
  const s = createRound(cfg, 9)
  s.phase = "play"
  s.ps = []
  s.spawnIn = 1e9
  return s
}
const still = (s: State) => s.cs.map(() => ({ x: 0, y: 0, charge: false }))
const shove = (c: Critter) => {
  c.x = 30
  c.y = 0
}

test("Splash Out: the later out, the better the place, whatever was bonked", () => {
  const s = splash()
  // The first out bonked the most: that must not lift it over those who stayed on longer.
  const order = [3, 0, 4, 1]
  for (const [i, id] of order.entries()) {
    const c = s.cs[id] as Critter
    c.st.bonks = 20 - i * 5
    shove(c)
    step(s, still(s))
    for (let t = 0; t < 5 && s.phase === "play"; t++) step(s, still(s))
  }
  assert.equal(s.phase, "done")
  assert.deepEqual([2, 1, 4, 0, 3].map((id) => placeOf(s, id)), [1, 2, 3, 4, 5])
})

test("a tower kept is the whole tower, whenever the answer comes, and no jelly is made or lost", () => {
  for (const wait of [0, 50, 78, 110, OUT_TICKS - 1]) {
    for (let seed = 0; seed < 8; seed++) {
      const s = splash({ mode: "scramble", hearts: 0 })
      const me = s.cs[0] as Critter
      s.rng.s = seed * 77 + 5
      me.stack = [0, 1, 9, 3, 10, 5, 0, 1, 2, 3, 4, 5]
      const before = [...me.stack]
      shove(me)
      step(s, still(s))
      assert.equal(me.stack.length, 0)
      for (let t = 0; t < wait - 1; t++) step(s, still(s))
      const worth = (st: State) => st.cs.reduce((n, c) => n + c.stack.length, 0) + st.ps.length
      const grabbed = s.cs.slice(1).reduce((n, c) => n + c.stack.length, 0)
      assert.equal(revive(s, 0), true, `after ${wait} ticks`)
      assert.deepEqual(me.stack, before, `after ${wait} ticks`)
      assert.equal(worth(s), before.length + grabbed, "only what others already carried is extra")
      step(s, still(s))
      assert.equal(me.out, 0)
      assert.ok(me.shield > 0)
      assert.ok(score(me) >= 12)
    }
  }
})

test("a second splash keeps the second tower, not the first", () => {
  const s = splash({ mode: "scramble", hearts: 0 })
  const me = s.cs[0] as Critter
  me.stack = [1, 1, 1, 1, 1]
  shove(me)
  step(s, still(s))
  for (let t = 0; t < OUT_TICKS + 2; t++) step(s, still(s))
  me.stack = [2, 2]
  shove(me)
  step(s, still(s))
  assert.ok(revive(s, 0))
  assert.deepEqual(me.stack, [2, 2])
})

test("a child who is out floats as a bubble and can puff; the round then ends soon, and the place stands", () => {
  const s = splash({ critters: CASTS.map((cast, i) => ({ cast, team: i, perk: null, ...(i === 0 ? { ghost: true } : {}) })) })
  const me = s.cs[0] as Critter
  shove(me)
  step(s, still(s))
  assert.equal(me.gone, true)
  assert.ok(s.left > GHOST_LEFT, "a second chance may still come")
  for (let t = 0; t < OUT_TICKS + 1; t++) step(s, still(s))
  assert.ok(s.left <= GHOST_LEFT, "nobody waits long")
  // A round kept by an older version, which let it wait longer.
  const old = restore(serialise({ ...s, left: 24 * 60 }))
  step(old, still(old))
  assert.ok(old.left <= GHOST_LEFT, "nor does one who comes back to it")
  const foe = s.cs[1] as Critter
  const go = (charge: boolean) => {
    const d = Math.hypot(foe.x - me.x, foe.y - me.y) || 1
    return s.cs.map((c) => (c === me ? { x: (foe.x - me.x) / d, y: (foe.y - me.y) / d, charge } : { x: 0, y: 0, charge: false }))
  }
  for (let t = 0; t < 400 && Math.hypot(foe.x - me.x, foe.y - me.y) > 1; t++) step(s, go(false))
  assert.ok(Math.hypot(foe.x - me.x, foe.y - me.y) <= 1.2, "the bubble goes where it is steered")
  for (let t = 0; t < 20; t++) step(s, go(true))
  const events: Event[] = step(s, go(false))
  assert.ok(events.some((e) => e.t === "puff"))
  assert.ok(Math.hypot(foe.vx, foe.vy) > 1, "a puff pushes")
  assert.equal(placeOf(s, 0), 5)
})

test("a round saved before these existed still loads", () => {
  const s = JSON.parse(serialise(splash())) as Record<string, unknown> & { cs: Record<string, unknown>[] }
  for (const c of s.cs) {
    delete c["goneAt"]
    delete c["had"]
    delete c["hadIds"]
    delete c["ghost"]
  }
  const back = restore(JSON.stringify(s))
  step(back, still(back))
  assert.equal(placeOf(back, 0) >= 1, true)
})
