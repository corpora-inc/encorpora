// A full save: every field away from what a new child has, with a real pool of
// each kind part way. For `tools/full-save.ts` and the desk's test; the game
// itself does not use it.

import { Board } from "./core/board.ts"
import { SPECIES } from "./core/creatures.ts"
import { makeDaily } from "./core/daily.ts"
import { Game, type GameData, type Setup } from "./core/game.ts"
import { LEVELS, type LevelRef, levelSetup } from "./core/levels.ts"
import { carefulMove } from "./core/players.ts"
import { POOLS } from "./core/shapes.ts"
import { emptySave, type LevelResume, recordWin, type SaveData } from "./save.ts"

/** A pool a few pieces in. */
function partWay(setup: Setup, moves: number): GameData {
  const game = new Game(setup)
  for (let i = 0; i < moves && !game.over; i++) {
    const m = carefulMove(game)
    if (!m) break
    game.playAhead(m[0], m[1], m[2])
  }
  if (game.over) throw new Error("tidebloom: a full save wants its pools unfinished")
  return game.toData()
}

export function fullSave(): SaveData {
  const level = (n: number, moves: number): LevelResume => ({ mode: "level", level: n, game: partWay(levelSetup(LEVELS[n - 1] as LevelRef), moves) })
  const save = emptySave()
  for (let i = 0; i < 20; i++) recordWin(save, i, 1 + (i % 3), 9 + i)
  const daily = makeDaily("2026-12-19")
  return {
    ...save,
    best: 4210,
    runs: 17,
    cove: SPECIES.map((_, i) => 1 + (i % 5)),
    glow: SPECIES.map((_, i) => (i % 3 === 0 ? 1 : 0)),
    goals: { list: [{ key: "score", need: 2500 }, { key: "multi", need: 3 }, { key: "pearls", need: 2 }], met: [false, true, false], done: 9, age: [2, 0, 1], swaps: 3 },
    pearls: 41,
    daily: { date: "2026-12-20", shells: 2, streak: 4, days: 12 },
    own: ["pieces-gold", "splash-rainbow"],
    gifts: ["pool:lagoon", "splash:fish"],
    chests: 5,
    clam: 2,
    seen: 1,
    pieces: "gold",
    pool: "lagoon",
    splash: "fish",
    pools: {
      level: level(21, 4),
      endless: { mode: "endless", seed: 77, game: partWay({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed: 77 }, 14) },
      daily: { mode: "daily", date: daily.date, seed: daily.seed, par: daily.par, game: partWay(daily.setup(), 3) },
    },
    last: "level",
    aside: [level(9, 3), level(14, 5)],
    rounds: 26,
    since: 2,
    sides: 5,
    washed: 3,
    untold: ["look:splash:petals", "place:2", "treasure:anchor"],
  }
}
