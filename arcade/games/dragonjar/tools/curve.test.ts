// The curve, held: care pays, the youngest wins in the first session, and the
// hardest goals stay hard. Whole runs through the real physics.

import assert from "node:assert/strict"
import { test } from "node:test"

import { goalsOf, met } from "../src/sim/goals.ts"
import { JARS } from "../src/sim/jars.ts"
import { Game } from "../src/sim/game.ts"
import { Pilot, type Style } from "../src/sim/pilot.ts"

const SEEDS = 5
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] as number

const played = new Map<string, Game[]>()

/** Runs of one kind of child in one jar, played once and looked at by every test. */
function runs(jar: number, style: Style, seconds = 900): Game[] {
  const key = `${jar}:${style}:${seconds}`
  const known = played.get(key)
  if (known) return known
  const games = Array.from({ length: SEEDS }, (_, i) => {
    const game = new Game({ jar: JARS[jar] as (typeof JARS)[number], seed: i + 1 })
    const pilot = new Pilot(style, (i + 1) * 7 + 1)
    while (!game.over && game.seconds < seconds) {
      pilot.play(game, 1 / 60)
      game.update(1 / 60)
      game.events.length = 0
    }
    return game
  })
  played.set(key, games)
  return games
}

for (const [i, jar] of JARS.entries()) {
  test(`${jar.name}: taps scattered with no thought score well below careful play`, () => {
    const careful = median(runs(i, "careful").map((g) => g.stats.score))
    const scatter = median(runs(i, "scatter").map((g) => g.stats.score))
    assert.ok(careful >= scatter * 1.5, `careful ${careful}, scattered ${scatter}`)
  })
}

test("a clumsy young child wins two stars in the first two minutes, every time", () => {
  for (const game of runs(0, "clumsy", 120)) assert.ok(goalsOf("pantry", 0).filter((g) => met(g, game.stats)).length >= 2)
})

test("the last set of every jar is still hard for a careful older child", () => {
  for (const [i, jar] of JARS.entries()) {
    const won = runs(i, "careful").map((g) => goalsOf(jar.id, 3).filter((goal) => met(goal, g.stats)).length)
    assert.ok(median(won) <= 1, `${jar.name}: ${won}`)
  }
})
