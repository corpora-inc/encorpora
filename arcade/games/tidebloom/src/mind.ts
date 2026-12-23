// The game as a `Play` for the shared simulated children
// (`arcade/parts/children`): a run or a pool under way, what can be done now,
// and doing it. For the tests and `tools/players.ts`; the game does not use it.

import { type Mind, type Play, playChildren, type Table } from "../../../parts/children/index.ts"
import { Board } from "./core/board.ts"
import { Game } from "./core/game.ts"
import { LEVELS, LEVELS_PER_WORLD, type LevelRef, levelSetup, shellsFor, WORLDS } from "./core/levels.ts"
import { middleMove } from "./core/players.ts"
import { Rng } from "./core/rng.ts"
import { POOLS } from "./core/shapes.ts"
import { type Move, moves } from "./core/solver.ts"

const own = (rng: { next(): number }) => new Rng(1 + Math.floor(rng.next() * 0x7ffffffe))

/** The child who thinks is the middling one of `players.ts`: it takes a clear it can see, and never looks ahead. */
const under = (game: Game, rewards: () => number): Play<Move> => ({
  moves: () => (game.over ? [] : moves(game)),
  play: (m) => void game.playAhead(m[0], m[1], m[2]),
  outcome: () => ({ wins: game.over === "won" ? 1 : 0, progress: 1, rewards: rewards() }),
  think: (rng) => middleMove(game, own(rng)) as Move,
})

/** Cheap tricks of this game: one corner filled and filled again, by columns, by the far corner, or from the corner out. The shared key-holder is the first: row by row. */
const first = (value: (m: Move) => number) => (): Mind<Move> => (play) => play.moves().reduce((a, b) => (value(b) < value(a) ? b : a))
const tricks = {
  "column by column": first((m) => m[0] * 1000 + m[1] * 20 + m[2]),
  "from the last place": first((m) => m[0] * 1000 - m[2] * 20 - m[1]),
  "out from the corner": first((m) => m[0] * 1000 + (m[1] + m[2]) * 20 + m[1]),
}

export const endlessTable = (games: number): Table =>
  playChildren({
    name: "Endless",
    games,
    most: 4000,
    tricks,
    start: (seed) => {
      const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed: 5000 + seed })
      return under(game, () => game.score)
    },
  })

/** One place's eight pools, in turn; what they bring is shells. */
export const placeTable = (world: number, games: number): Table =>
  playChildren({
    name: WORLDS[world]?.name ?? "",
    games,
    most: 1000,
    tricks,
    start: (seed) => {
      const level = LEVELS[world * LEVELS_PER_WORLD + (seed % LEVELS_PER_WORLD)] as LevelRef
      const game = new Game(levelSetup(level))
      return under(game, () => (game.over === "won" ? shellsFor(level, game.moves, game.tides) : 0))
    },
  })
