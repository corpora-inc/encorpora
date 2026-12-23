// The arcade's own children (arcade/parts/children) at every table: thinking
// pays, the eye does not play for whoever only asks it, and the first owl is kind.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { sorted } from "../../../../parts/deck/index.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { Hints } from "../../../../parts/search/teach.ts"
import { EYE, shown } from "./mind.ts"
import { homeSitting, PLACES } from "./places.ts"
import { childMove, newRound, wonBy } from "./round.ts"
import { isOwl, lay, type Move, moves, playable, SUITS } from "./rules.ts"

/** A round as the screen offers it: what goes, by its place in the hand, and what can be taken only when nothing goes. */
function table(place: number, seed: number, ease = 0): Play<Move> {
  const round = newRound(homeSitting(place), seed * 7919, ease)
  const eye = new Hints({ ...EYE, wait: Number.POSITIVE_INFINITY })
  const owls = () => {
    while (round.over === null && !round.mine) round.tick(9, 1)
  }
  return {
    moves: () => {
      if (round.over !== null) return []
      const goes = sorted(playable(round.state, 0)).flatMap((c) => (isOwl(c) ? SUITS.map((_, i) => lay(c, i)) : [lay(c)]))
      return goes.length > 0 ? goes : [...moves(round.state)].sort().reverse()
    },
    play: (m) => {
      assert.ok(round.play(m), m)
      eye.moved()
      owls()
    },
    outcome: () => {
      const won = wonBy(round) === 0 ? 1 : 0
      return { wins: won, progress: round.over === null ? 0 : 1, rewards: won }
    },
    think: (rng) => childMove(round, "careful", rng),
    hint: () => {
      if (!eye.ready) return null
      const a = shown(round.state, moves(round.state).includes("take"), stream(seed, `eye ${round.moves.length}`))
      if (a === null || !eye.ask()) return null
      return "take" in a ? a.take : lay(a.card, a.named)
    },
  }
}
const at = (place: number, ease = 0) => playChildren({ name: `${PLACES[place]?.name}, eased ${ease}`, games: 400, most: 400, start: (seed) => table(place, seed, ease) })

test("at the first table a careless child wins most rounds", () => {
  firstIsKind(at(0), { least: 0.75, measure: "wins" })
})
test("at every table, the first too, thinking beats every kind of not thinking, and the eye does not play the round", () => {
  for (const place of PLACES.keys()) {
    const t = at(place)
    thinkingPays(t, { by: 0.1, measure: "wins" })
    hintDoesNotPlay(t, { below: 0.05, measure: "wins" })
  }
})
test("and so it is with owls who have eased as far as they go, wherever a child may lose often enough for that", () => {
  for (const [i, { eases }] of PLACES.entries()) if (i >= 3) thinkingPays(at(i, eases), { by: 0.1, measure: "wins" })
})

test("in a first session the child has a real choice in four turns of ten and more", () => {
  let [turns, choices] = [0, 0]
  for (let seed = 1; seed <= 300; seed++)
    for (const place of [0, 0, 1]) {
      const p = table(place, seed + place * 1000)
      const rng = stream(seed, "first")
      for (let can = p.moves(); can.length > 0; can = p.moves()) {
        turns += 1
        // The four suits of one eight are one card.
        if (new Set(can.map((m) => m.split(">")[0])).size > 1) choices += 1
        p.play(rng.chance(0.55) && p.think ? p.think(rng) : rng.pick(can))
      }
    }
  assert.ok(choices / turns >= 0.4, String(choices / turns))
})
