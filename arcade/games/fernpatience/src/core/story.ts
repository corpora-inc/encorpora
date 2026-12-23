// One true thing about the game just won: what this child did in it, read from
// the moves themselves. `story` lists all that are true, the rarest first; the
// card says one, and not the same kind again until the others have had a turn.

import { Game } from "./game.ts"
import { apply, clone, faceDown, HOME, type State, stacks, suitOf, toOf, WASTE } from "./rules.ts"

export type Deed = "opened" | "straight" | "alone" | "run" | "first" | "up" | "moves"
export type Fact = { readonly deed: Deed; readonly text: string }

/** Cards in a row that are worth a word. */
export const LONG = 8
const FIRST = ["Berries", "Ferns", "Maples", "Mushrooms"] as const

/** The cards in order at a column's end, whatever may be lifted. */
export function inOrder(s: State, c: number): number {
  const col = s.cols[c] as number[]
  const open = col.length - (s.down[c] as number)
  let n = Math.min(1, open)
  while (n > 0 && n < open && stacks(s.v, col[col.length - n] as number, col[col.length - n - 1] as number)) n++
  return n
}

/** All that is true of a game that was won. */
export function story(game: Game): Fact[] {
  if (!game.won) return []
  const s = clone(new Game(game.deal).state)
  const hidden = faceDown(s)
  let longest = 0
  let up = 0
  let first: number | null = null
  for (const [i, m] of game.moves.entries()) {
    apply(s, m)
    if (m >= 0 && toOf(m) < WASTE) longest = Math.max(longest, inOrder(s, toOf(m)))
    // In the spider kind the pile lays a card on every column.
    else if (m < 0 && s.v.family === "spider") longest = Math.max(longest, ...s.cols.map((_, c) => inOrder(s, c)))
    if (up === 0 && faceDown(s) === 0) up = i + 1
    if (first === null && s.v.family !== "spider" && m >= 0 && toOf(m) >= HOME && (s.home[toOf(m) - HOME] as number) === 13) first = suitOf(s.v, (toOf(m) - HOME) * 13)
  }
  const out: Fact[] = []
  if (game.jammed) out.push({ deed: "opened", text: "Out of a tight spot" })
  if (game.undos === 0) out.push({ deed: "straight", text: "Nothing taken back" })
  if (game.asked === 0) out.push({ deed: "alone", text: "No hints asked" })
  if (longest >= LONG) out.push({ deed: "run", text: `${longest} cards in a row` })
  if (first !== null) out.push({ deed: "first", text: `${FIRST[first]} home first` })
  if (hidden > 0 && up > 0) out.push({ deed: "up", text: `All turned up by move ${up}` })
  out.push({ deed: "moves", text: `Home in ${game.moves.length} moves` })
  return out
}

/** The one to say, and what has been said by then. */
export function tell(facts: readonly Fact[], told: readonly Deed[]): { fact: Fact | null; told: Deed[] } {
  const fresh = facts.find((f) => !told.includes(f.deed))
  if (fresh) return { fact: fresh, told: [...told, fresh.deed] }
  // All have had a turn: the one said longest ago, if it is true of this game.
  const old = told.map((d) => facts.find((f) => f.deed === d)).find((f) => f !== undefined) ?? null
  return { fact: old, told: old ? [...told.filter((d) => d !== old.deed), old.deed] : [...told] }
}
