// The arcade's own children (arcade/parts/children) at every table: thinking
// pays, the eye does not play for whoever only asks it, and the first owl is kind.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { sorted } from "../../../../parts/deck/index.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { Hints } from "../../../../parts/search/teach.ts"
import { advice, EYE } from "./mind.ts"
import { homeSitting, OWLS, PLACES } from "./places.ts"
import { childMove, newRound, wonBy } from "./round.ts"
import { isOwl, lay, type Move, moves, play, playable, SUITS } from "./rules.ts"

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
      const a = advice(round.state, moves(round.state).includes("take"))
      if (a === null || !eye.ask()) return null
      return "take" in a ? a.take : lay(a.card, a.named)
    },
  }
}
const at = (place: number, ease = 0) => playChildren({ name: `${PLACES[place]?.name}, eased ${ease}`, games: 1000, most: 400, start: (seed) => table(place, seed, ease) })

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

/** How long a round takes a child who looks at each move for three seconds: the owls at their own pace, and half a second for each card to go. */
function secondsOf(place: number, seed: number, child: "careless" | "middling"): { readonly seconds: number; readonly keeps: Map<number, number> } {
  const sitting = homeSitting(place)
  const round = newRound(sitting, seed * 7919, 0)
  const rng = stream(seed, "clock")
  const [least, more] = sitting.owls.length === 1 ? [0.7, 0.5] : sitting.owls.length === 2 ? [0.6, 0.35] : [0.5, 0.3]
  const keeps = new Map<number, number>()
  let seconds = 0
  while (round.over === null) {
    const { seat } = round.state
    if (round.mine) {
      round.play(childMove(round, child, rng))
      seconds += 3.5
      continue
    }
    const m = round.tick(9, 4)
    if (m === "keep") keeps.set(seat, (keeps.get(seat) ?? 0) + 1)
    const tempo = OWLS[sitting.owls[seat - 1] as number]?.mind.tempo ?? 1
    seconds += least + more / 2 + Math.max(0, tempo * 0.9 - 0.5) + 0.5
  }
  return { seconds, keeps }
}
test("at every place nine rounds in ten end within two minutes, with room to spare at the first, and no owl holds back more than once in a round", () => {
  for (const [place, { name }] of PLACES.entries()) {
    for (const child of ["careless", "middling"] as const) {
      const rounds = Array.from({ length: 1000 }, (_, i) => secondsOf(place, i + 1, child))
      const long = rounds.map((r) => r.seconds).sort((a, b) => a - b)
      assert.ok((long[900] as number) <= (place === 0 ? 112 : 120), `${name}, ${child}: one in ten takes ${long[900]} s`)
      for (const { keeps } of rounds) for (const n of keeps.values()) assert.ok(n <= 1, name)
    }
  }
})

type Kid = "careless" | "middling" | "careful"
/** Rounds played by a child who thinks as well as this one does: alone, or taking every hint the eye has. `missed`: hints that showed something else where a card would have won at once. */
function hinted(place: number, child: Kid, asks: boolean, rounds: number): { readonly won: readonly boolean[]; readonly wins: number; readonly missed: number } {
  let [wins, missed] = [0, 0]
  const won = Array.from({ length: rounds }, (_, i) => {
    const round = newRound(homeSitting(place), (i + 1) * 7919, 0)
    const rng = stream(i, "hinted")
    const eye = new Hints({ ...EYE, wait: Number.POSITIVE_INFINITY })
    while (round.over === null) {
      if (!round.mine) {
        round.tick(9, 1)
        continue
      }
      const s = round.state
      let m = childMove(round, child, rng)
      const a = asks && eye.ready ? advice(s, moves(s).includes("take")) : null
      if (a && eye.ask()) {
        m = "take" in a ? a.take : lay(a.card, a.named)
        const out = moves(s).filter((x) => play(s, x).hands[0]?.length === 0)
        if (out.length > 0) wins += 1
        if (out.length > 0 && !out.includes(m)) missed += 1
      }
      assert.ok(round.play(m), m)
      if (!m.startsWith("take")) eye.moved()
    }
    return wonBy(round) === 0
  })
  return { won, wins, missed }
}
test("a hint costs nobody a round: with every hint a child wins no less than alone, and no more than one who thinks; a card that wins at once is always the one shown", () => {
  const ROUNDS = 800
  const count = (list: readonly boolean[]) => list.filter(Boolean).length
  const all = { careless: [0, 0], middling: [0, 0], careful: [0, 0] }
  let shown = 0
  for (const [place, { name }] of PLACES.entries()) {
    const best = count(hinted(place, "careful", false, ROUNDS).won)
    for (const child of ["careless", "middling", "careful"] as const) {
      const [alone, helped] = [hinted(place, child, false, ROUNDS), hinted(place, child, true, ROUNDS)]
      const [a, h] = [count(alone.won), count(helped.won)]
      assert.equal(helped.missed, 0, `${name}, ${child}: a hint pointed away from a win`)
      shown += helped.wins
      // The careful child is shown what it would do: the same round, card for card.
      if (child === "careful") assert.deepEqual(helped.won, alone.won, name)
      // At one place chance alone moves the count: by three times what it may, and no more.
      const chance = 3 * Math.sqrt(alone.won.filter((w, i) => w !== helped.won[i]).length)
      assert.ok(h >= a - chance, `${name}, ${child}: ${h} of ${ROUNDS} with every hint, ${a} alone`)
      assert.ok(h <= best + 3 * Math.sqrt(ROUNDS / 2), `${name}, ${child}: ${h} with every hint, and the careful child ${best}`)
      all[child][0] = (all[child][0] as number) + a
      all[child][1] = (all[child][1] as number) + h
    }
  }
  assert.ok(shown > 500, String(shown))
  // Over every place together there is no such allowance.
  const [careless, middling, careful] = [all.careless, all.middling, all.careful] as [[number, number], [number, number], [number, number]]
  assert.ok(careless[1] > careless[0] && middling[1] > middling[0], JSON.stringify(all))
  assert.ok(careless[1] < careful[0] && middling[1] < careful[0], JSON.stringify(all))
})
