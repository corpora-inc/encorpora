import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { DEEDS, deedLine } from "../game/words.ts"
import { type Deed, deedsOf, firstToOne, tellOf } from "./deeds.ts"
import { homeSitting, PLACES } from "./places.ts"
import { newRound, playOut, wonBy } from "./round.ts"
import { DECK, isOwl, readMove } from "./rules.ts"

test("everything that could be told of a round is true of it, at every table", () => {
  const seen = new Set<string>()
  for (const place of PLACES.keys())
    for (let seed = 1; seed <= 200; seed++) {
      const round = playOut(newRound(homeSitting(place), seed, 0), "middling", new Rng(seed))
      // Counted again, another way: by how the child's hand went up and down.
      const mine = round.moves.flatMap((m, i) => {
        const [before, after] = [round.history[i], round.history[i + 1]]
        return before && after && before.seat === 0 ? [{ m, card: readMove(m)?.card ?? null, before, after, fell: (before.hands[0]?.length ?? 0) - (after.hands[0]?.length ?? 0) }] : []
      })
      const lays = mine.filter((x) => x.card !== null)
      const total = lays.reduce((n, x) => n + x.fell, 0)
      const others = (x: (typeof mine)[number]) => x.after.hands.slice(1).reduce((n, h) => n + h.length, 0) - x.before.hands.slice(1).reduce((n, h) => n + h.length, 0)
      for (const deed of deedsOf(round)) {
        seen.add(deed.is)
        const so: Readonly<Record<Deed["is"], () => boolean>> = {
          many: () => "n" in deed && deed.n === Math.max(...lays.map((x) => x.fell)) && deed.n >= 2,
          laid: () => "n" in deed && deed.n === total && total > 1,
          back: () => "n" in deed && deed.n >= 8 && wonBy(round) === 0 && round.history.some((s) => s.hands[0]?.length === deed.n),
          change: () => "n" in deed && deed.n >= 3 && lays.filter((x) => x.before.suit !== x.after.suit).length === deed.n,
          owl: () => wonBy(round) === 0 && isOwl(lays.at(-1)?.card as number),
          woke: () => lays.some((x) => DECK.rankOf(x.card as number) === 8),
          one: () => firstToOne(round.history) === 0,
          snow: () => lays.some((x) => others(x) >= 1),
          sent: () => lays.some((x) => others(x) >= 2),
          nap: () => lays.some((x) => x.after.happened.some((e) => e.what === "nap")),
          none: () => total === 5 + (round.history[0]?.hands[0]?.length === 6 ? 1 : 0) - (round.state.hands[0]?.length ?? 0) && mine.every((x) => !x.m.startsWith("take")),
        }
        assert.ok(so[deed.is](), `${deed.is} at ${place}, seed ${seed}`)
      }
      if (total > 1) assert.ok(deedsOf(round).length > 0)
    }
  assert.deepEqual([...seen].sort(), Object.keys(DEEDS).sort())
})
test("two cards running never tell the same thing where another is true, and a first session tells three different ones", () => {
  let varied = 0
  for (let child = 1; child <= 100; child++) {
    const told: Deed["is"][] = []
    for (const [i, place] of [0, 0, 1, 1, 1, 2].entries()) {
      const deeds = deedsOf(playOut(newRound(homeSitting(place), child * 100 + i, 0), "careless", new Rng(child * 10 + i)))
      const deed = tellOf(deeds, told)
      if (!deed) continue
      if (new Set(deeds.map((d) => d.is)).size > 1) assert.notEqual(deed.is, told.at(-1))
      told.push(deed.is)
    }
    if (new Set(told.slice(0, 3)).size === 3) varied += 1
  }
  assert.ok(varied >= 85, String(varied))
})
test("the count is a word, short, and never a digit", () => {
  for (const line of Object.values(DEEDS).flat()) for (let n = 2; n <= 12; n++) assert.ok(deedLine(line, n).length <= 24 && !/[0-9]|\bN\b/.test(deedLine(line, n)), deedLine(line, n))
})
