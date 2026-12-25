// The children every game is tried against (arcade/parts/children), at a table
// of this one: for the test, and for the README's table (tools/ladder.ts).

import { mindOf, ofMatch, playChildren, type Table } from "../../../../parts/children/index.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { Match } from "../../../../parts/turns/index.ts"
import { type GardenId, rulesOf, seat } from "./board.ts"
import { canHint, childMove, eggsOf, hintFor, opponent, type RivalId } from "./rivals.ts"

/** One bird in one tower, seated as the game seats them. What a match brings is its eggs. */
export const thumbs = (rival: RivalId, garden: GardenId, games: number, ease = 0): Table =>
  playChildren<number>({
    name: `${rival}, ${garden}${ease > 0 ? `, eased by ${ease}` : ""}`,
    games,
    most: 99,
    start: (seed) => {
      const match = new Match(rulesOf(garden), opponent(rival, garden), { seed, side: seat(garden, seed), ease })
      return ofMatch(rulesOf(garden), match, {
        rewards: eggsOf,
        think: (s) => childMove("careful", garden, s, seed, match.moves.length),
        hint: (s) => {
          if (!canHint(s, match.hints)) return null
          const hint = hintFor(garden, s)
          hint.think(60_000)
          match.hints += 1
          const lit = hint.places()
          return lit.length > 0 ? stream(seed, `lit ${match.moves.length}`).pick(lit) : null
        },
      })
    },
  })

/**
 * A stop played by a hand that takes the first place that is lit, and by the
 * careless child of arcade/parts/children, who looks about half the time:
 * how often each wins, and what share of the birds it ends with.
 */
export function firstLit(rival: RivalId, garden: GardenId, games: number): { readonly first: Hand; readonly careless: Hand } {
  const play = (child: "key-holder" | "careless"): Hand => {
    let wins = 0
    let share = 0
    for (let seed = 1; seed <= games; seed++) {
      const side = seat(garden, seed)
      const match = new Match(rulesOf(garden), opponent(rival, garden), { seed, side })
      const one = ofMatch(rulesOf(garden), match, { think: (s) => childMove("careful", garden, s, seed, match.moves.length) })
      const mind = mindOf<number>(child, stream(seed, `child ${child}`))
      while (one.moves().length > 0) one.play(mind(one))
      const { counts } = match.state
      wins += one.outcome().wins
      share += counts[side] / (counts[0] + counts[1])
    }
    return { wins: wins / games, share: share / games }
  }
  return { first: play("key-holder"), careless: play("careless") }
}
export type Hand = { readonly wins: number; readonly share: number }
