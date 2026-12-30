// Where ladybirds sit. A red one, in a ring, warns of a place where the animal
// would finish a row; a green one, on a blossom, shows where the child would.
// The green ones are for the first games: once a few are won they have flown,
// and a row of one's own is there to be found. For a child who has been losing
// they come back.

import { other, type Position, type Side } from "../core/board.ts"
import { ANIMALS } from "../core/animals.ts"
import type { SaveData } from "../save.ts"
import { losing } from "../tour.ts"

export type Mark = { readonly cell: number; readonly mine: boolean }

/** Games won, and the green ladybirds are gone. */
export const GREEN_UNTIL = 2
export const greenShows = (save: SaveData): boolean => ANIMALS.reduce((n, a) => n + save.animals[a.id].w, 0) < GREEN_UNTIL || losing(save)

export function marksOf(pos: Position, side: Side, green: boolean): Mark[] {
  if (pos.result !== -1) return []
  const mine = green ? pos.winsNow(side).map((c) => ({ cell: pos.landing(c), mine: true })) : []
  const foes = pos.winsNow(other(side)).map((c) => ({ cell: pos.landing(c), mine: false }))
  return [...mine, ...foes.filter((f) => !mine.some((m) => m.cell === f.cell))]
}
