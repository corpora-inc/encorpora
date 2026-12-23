import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { PICTURES, SKIES, type Sky } from "./bakes.ts"
import { type Child, CHILDREN, Follower, playOut } from "./players.ts"
import { asPlay, HOLD, MOST, perSecond, TO_AND_FRO } from "./thinking.ts"

/** The pictures of one sky, played with the keys by the arcade's shared children. */
const children = (at: number, most = MOST) => {
  const pics = PICTURES.filter((p) => p.sky === at)
  return playChildren({ name: (SKIES[at] as Sky).name, games: 24, hold: HOLD, most, tricks: { "to and fro": TO_AND_FRO }, start: (seed) => asPlay({ rows: (pics[seed % pics.length] as (typeof pics)[number]).rows, sky: SKIES[at] as Sky, seed, ease: 0 }, seed) })
}
test("thinking pays in every sky: a bun and a half of the three over tapping, sweeping or holding a key, and a careless child beats them all", () => {
  for (const at of SKIES.keys()) thinkingPays(children(at), { by: 1.5, measure: "rewards" })
})

test("the first wall is kind: in its first twenty seconds a careless child has crumbled a quarter of it", () => {
  firstIsKind(children(0, perSecond * 20), { least: 0.25, measure: "progress" })
})

/** Two dozen rounds and more of every picture in a sky. */
const many = (at: number, child: Child) => {
  const pics = PICTURES.filter((p) => p.sky === at)
  const all = { rounds: 0, three: 0, clear: 0, rise: 0, lean: 0 }
  for (const [i, p] of pics.entries()) for (let k = 0; k < 120 / pics.length; k++) {
    let seen = 0
    const r = playOut({ rows: p.rows, sky: SKIES[at] as Sky, seed: k * 37 + i * 1009, ease: 0 }, new Follower(child, k * 91 + i * 13), 400, (q) => {
      if (q.time - seen < 0.1) return
      seen = q.time
      for (const c of q.comets) if (c.how === "fly" && c.vy < 0) {
        all.rise += 1
        if (q.leaning) all.lean += 1
      }
    })
    all.rounds += 1
    if (r.over !== "clear") continue
    all.clear += 1
    if (r.buns === 3) all.three += 1
  }
  return { three: all.three / all.rounds, clear: all.clear / all.rounds, lean: all.lean / all.rise }
}
test("the hat decides: the comet leans by itself for under a tenth of its rise, and a child who aims fills the basket far more often than the same child who does not", () => {
  let [aims, not] = [0, 0]
  for (const at of SKIES.keys()) {
    const aiming = many(at, CHILDREN.careful)
    const blind = many(at, { ...CHILDREN.careful, aims: 0 })
    assert.ok(aiming.lean < 0.1 && many(at, CHILDREN.careless).lean < 0.12, `${SKIES[at]?.id}: ${aiming.lean}`)
    assert.ok(aiming.three > blind.three + 0.05, `${SKIES[at]?.id}: ${aiming.three} against ${blind.three}`)
    aims += aiming.three / SKIES.length
    not += blind.three / SKIES.length
  }
  assert.ok(aims > not + 0.17, `${aims} against ${not}`)
})

test("each sky asks a little more: a careful child's three buns go from nine walls in ten to about half", () => {
  const three = SKIES.map((_, at) => many(at, CHILDREN.careful).three)
  const say = three.map((n) => n.toFixed(2)).join()
  assert.ok((three[0] as number) > 0.85 && (three[9] as number) > 0.4 && (three[9] as number) < 0.62, say)
  // By twos, for one sky of a hundred and twenty walls is a little of a throw of the dice.
  const pairs = [0, 2, 4, 6, 8].map((i) => ((three[i] as number) + (three[i + 1] as number)) / 2)
  assert.ok(pairs.every((n, i) => i === 0 || n < (pairs[i - 1] as number)), say)
})

test("Oven Row is a step and not a wall: a hand far behind clears a third of it and more at the first try", () => {
  const poor: Child = { late: 0.45, wander: 11, away: 0.25, sees: 0, aims: 0, chases: 0.2, quick: 80 }
  const { clear } = many(4, poor)
  assert.ok(clear > 0.34, `${clear}`)
})
