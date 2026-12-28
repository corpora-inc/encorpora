import assert from "node:assert/strict"
import { test } from "node:test"

import { birdOf, seat } from "./board.ts"
import { playOut, replay, wonBy } from "./rivals.ts"
import { tellings, toldOf } from "./told.ts"
import { TOUR } from "./tour.ts"

test("fifty matches that were not won each have something the child did, it is so, and they are not alike", () => {
  const said = new Set<string>()
  const kinds = new Set<string>()
  let n = 0
  for (let seed = 1; n < 50; seed++) {
    const { rival, garden } = TOUR[10 + (seed % 25)] as (typeof TOUR)[number]
    const side = seat(garden, seed)
    const match = playOut({ rival, garden, seed, side, ease: 0, child: seed % 2 === 0 ? "careless" : "mindless" })
    if (wonBy(match.over, side) === "won") continue
    n += 1
    const states = replay(match, garden)
    const told = toldOf(states, side, n)
    assert.ok(told, `${garden} ${seed}`)
    said.add(told.say)
    kinds.add(told.kind)
    for (const t of tellings(states, side)) {
      assert.ok(states.includes(t.at))
      const count = Number(/\d+/.exec(t.say)?.[0] ?? 1)
      if (t.kind === "many") assert.equal(t.at.last?.turned.length, count)
      if (t.kind === "ways") assert.equal(t.at.last?.ways, count)
      if (t.kind === "ahead") assert.equal(t.at.counts[side] - t.at.counts[side === 0 ? 1 : 0], count)
      if (t.kind === "shut") assert.ok(t.at.passed && t.at.turn === side)
      if (t.kind === "nest" || t.kind === "corner") assert.equal(t.at.board.perches.filter((c) => (t.kind === "nest" ? t.at.board.nest[c] : t.at.board.safe[c]) && t.at.cells[c] === birdOf(side) && states[0]?.cells[c] !== birdOf(side)).length, count)
      assert.ok(t.say.length <= 34, t.say)
    }
  }
  assert.ok(kinds.size >= 5 && said.size >= 15, `${[...kinds].join(" ")}; ${said.size} said`)
})
