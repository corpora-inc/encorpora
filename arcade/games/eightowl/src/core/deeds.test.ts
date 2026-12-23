import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { DEEDS, deedLine } from "../game/words.ts"
import { deedOf, firstToOne, granted, wishOf } from "./deeds.ts"
import { homeSitting, OWLS, PLACES } from "./places.ts"
import { newRound, playOut, wonBy } from "./round.ts"
import { isOwl, readMove } from "./rules.ts"

test("what is said of a round is true of it, at every table", () => {
  const seen = new Set<string>()
  for (const place of PLACES.keys())
    for (let seed = 1; seed <= 200; seed++) {
      const round = playOut(newRound(homeSitting(place), seed, 0), "middling", new Rng(seed))
      const deed = deedOf(round)
      // Counted again, another way: by how the child's hand went down.
      const falls = round.history.slice(1).map((s, i) => (readMove(round.moves[i] as string) && round.history[i]?.seat === 0 ? (round.history[i]?.hands[0]?.length ?? 0) - (s.hands[0]?.length ?? 0) : 0))
      const most = Math.max(0, ...falls)
      if (deed === null) {
        assert.ok(falls.reduce((a, b) => a + b, 0) <= 1)
        continue
      }
      seen.add(deed.is)
      if (deed.is === "many") assert.equal(deed.n, most)
      else assert.ok(most < 3)
      if (deed.is === "laid") assert.equal(deed.n, falls.reduce((a, b) => a + b, 0))
      if (deed.is === "owl") assert.ok(wonBy(round) === 0 && isOwl(readMove(round.moves.at(-1) as string)?.card as number))
      if (deed.is === "one") assert.equal(firstToOne(round.history), 0)
      // A wish is granted by the same count.
      assert.equal(granted({ is: "three" }, round.history), most >= 3)
      if (granted({ is: "end", suit: 1 }, round.history)) assert.equal(wonBy(round), 0)
    }
  assert.deepEqual([...seen].sort(), ["laid", "many", "one", "owl"])
})
test("an owl has three wishes and then none; one that loves a suit asks for it", () => {
  for (const [i, { mind }] of OWLS.entries()) {
    assert.deepEqual([0, 1, 2, 3].map((n) => wishOf(i, mind.habit, n)?.is ?? null), ["one", "end", "three", null])
    const last = wishOf(i, mind.habit, 1)
    if (mind.habit.is === "suit" && last?.is === "end") assert.equal(last.suit, mind.habit.suit)
  }
})
test("the count is a word, short, and never a digit", () => {
  for (const line of Object.values(DEEDS).flat()) for (let n = 2; n <= 12; n++) assert.ok(deedLine(line, n).length <= 24 && !/[0-9]/.test(deedLine(line, n)), deedLine(line, n))
})
