// Thinking pays, the snail does not play for a child, and the first garden is
// kind: the arcade's own children (arcade/parts/children) at every stage.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type ChildrenSpec, firstIsKind, hintDoesNotPlay, type Play, playChildren, type Table, thinkingPays } from "../../../../parts/children/index.ts"
import { bloomsFor } from "../game/seam.ts"
import { GROWN_HOLES, holeAt, NINE, ROUND } from "./gardens.ts"
import { beside, CHILDREN, childShot, keysFrom, LINE_AFTER, nudgeAfter, wayOn } from "./mind.ts"
import { allDone, play as roll, type Shot, type Spot, size } from "./sim.ts"

const TURNS = 32
const HARD = 8
/** Every way to hit it, coarsely. The first is what Space, Space does; the last is the snail's ride, once it is offered. */
type Move = Shot | "ride"
const SHOTS: readonly Shot[] = [keysFrom(null), ...Array.from({ length: TURNS * HARD }, (_, i) => ({ angle: (Math.floor(i / HARD) / TURNS) * Math.PI * 2, power: ((i % HARD) + 1) / HARD }))]
const nearest = ({ angle, power }: Shot): Shot => {
  const a = ((Math.round((angle / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS
  return SHOTS[a * HARD + Math.max(1, Math.min(HARD, Math.round(power * HARD)))] as Shot
}

/** One hole as a child meets it. Won: in, before the snail had to carry it. Rewards: its blossoms. */
const holes = (from: number, many: number): ChildrenSpec<Move>["start"] => (seed): Play<Move> => {
  const { hole, par } = holeAt(from + ((seed - 1) % many))
  let at: Spot = hole.tee
  let did = 0
  let tick = seed * 37
  let n = 0
  let holed = false
  let carried = false
  /** Strokes running that got nowhere: a child then tries another way, as in `playHole`. */
  let stuck = 0
  return {
    moves: () => (holed ? [] : n >= nudgeAfter(hole) ? [...SHOTS, "ride"] : SHOTS),
    play: (m) => {
      if (m === "ride") {
        at = beside(hole)
        did = allDone(hole)
        carried = true
        return
      }
      n += 1
      const end = roll(hole, at, m, tick, 0, did)
      stuck = size(end.x - at[0], end.y - at[1]) < 9 ? Math.min(3, stuck + 1) : 0
      at = [end.x, end.y]
      did = end.did
      tick = end.tick + 137
      holed = end.holed
    },
    outcome: () => ({ wins: Number(holed && !carried && n <= nudgeAfter(hole)), progress: Number(holed), rewards: holed ? bloomsFor(n, par) : 0 }),
    // A child who has had enough of it takes the ride when it is offered, as in a career.
    think: (rng) => (n >= nudgeAfter(hole) && !carried ? "ride" : nearest(childShot(hole, at, CHILDREN.middling, rng, stuck, did))),
    // The line says which way and not how hard: that is anyone's guess.
    hint: () => (n >= LINE_AFTER ? nearest({ angle: wayOn(hole, at, did).angle, power: 0.25 + ((n * 7 + seed) % 7) / 10 }) : null),
  }
}
const table = (name: string, from: number, many: number): Table => playChildren({ name, games: 216, start: holes(from, many), most: 40 })

const STAGES = [
  ...["Moss Steps", "Sandy Nook", "Brook Bend", "Lily Turn", "Frog Landing", "Mill Row", "Toadstool Ring", "Old Roots"].map((name, g) => [name, g * NINE, NINE] as const),
  ["By lantern", 8 * NINE, 8 * NINE],
  ["Far gardens", 16 * NINE, GROWN_HOLES - 16 * NINE],
  ["Wild gardens", GROWN_HOLES, 27],
] as const

test("at every stage aiming wins far more often than tapping, one key or sweeping, and brings more blossoms", () => {
  for (const [name, from, many] of STAGES) {
    const played = table(name, from, many)
    thinkingPays(played, { by: 0.4, measure: "wins" })
    thinkingPays(played, { by: 0.6, measure: "rewards" })
  }
})

test("whoever takes every line the snail gives, and thinks of nothing, does worse than who thinks, at every stage", () => {
  for (const [name, from, many] of STAGES) hintDoesNotPlay(table(name, from, many), { below: 0.4, measure: "rewards" })
})

test("the first round is kind: a careless child wins, and in the first few strokes", () => {
  const first = table("The first round", 0, ROUND)
  firstIsKind(first, { least: 0.9, measure: "wins" })
  firstIsKind(first, { least: 2, measure: "rewards" })
  const one = table("The first hole", 0, 1).rows.find((r) => r.child === "careless")
  // About six seconds a stroke: in the cup within twenty.
  assert.ok(one && one.moves < 3.3, `${one?.moves} strokes`)
})
