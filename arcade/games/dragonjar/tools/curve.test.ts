// The curve, held: care pays in every jar against every hand with no thought
// in it, the youngest wins in the first session, and the hardest goals stay
// hard. Whole runs through the real physics.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, thinkingPays } from "../../../parts/children/index.ts"
import { Game } from "../src/sim/game.ts"
import { goalsOf, met } from "../src/sim/goals.ts"
import { JARS, type JarId, jarById } from "../src/sim/jars.ts"
import { Pilot, type Style } from "../src/sim/pilot.ts"
import { tableOf } from "./children.ts"

const GAMES = 5
/** Points, in thousands, that the careful child has over the best of the mindless. */
const BY = 2

for (const jar of JARS) {
  test(`${jar.name}: thinking pays, over one spot, a wall, a sweep and scattered taps`, () => {
    const table = tableOf(jar.id, GAMES)
    thinkingPays(table, { by: BY, measure: "rewards" })
    // A careless child gets well up the chain all the same.
    firstIsKind(table, { least: 0.6, measure: "progress" })
  })
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] as number

/** Runs of one kind of child in one jar. */
function runs(jar: JarId, style: Style, seconds = 900): Game[] {
  return Array.from({ length: GAMES }, (_, i) => {
    const game = new Game({ jar: jarById(jar), seed: i + 1 })
    const pilot = new Pilot(style, (i + 1) * 7 + 1)
    while (!game.over && game.seconds < seconds) {
      pilot.play(game, 1 / 60)
      game.update(1 / 60)
      game.events.length = 0
    }
    return game
  })
}

test("a clumsy young child wins two stars in the first two minutes, every time", () => {
  for (const game of runs("pantry", "clumsy", 120)) assert.ok(goalsOf("pantry", 0).filter((g) => met(g, game.stats)).length >= 2)
})

test("a careful child wins two of any jar's first three stars in a middling run, and hardly any of the last three", () => {
  for (const jar of JARS) {
    const games = runs(jar.id, "careful")
    const won = (set: number) => median(games.map((g) => goalsOf(jar.id, set).filter((goal) => met(goal, g.stats)).length))
    assert.ok(won(0) >= 2, `${jar.name}, first set: ${won(0)}`)
    assert.ok(won(3) <= 1, `${jar.name}, last set: ${won(3)}`)
  }
})
