// What was true of a game that has ended, from the side that won it, and what
// may be said of it. A title or a line that claims something is said only when
// it is so (tale.test.ts plays a thousand games and checks each one).

import { other, type Position, type Side } from "../core/board.ts"
import { type Facts, factsOf } from "../core/jars.ts"
import type { AnimalId } from "../core/animals.ts"
import type { PuzzleKind } from "../core/puzzles.ts"
import type { TwistId } from "../core/twists.ts"

export type Tale = Facts & {
  /** More than two in three of the places were filled. */
  readonly long: boolean
}

/** Told of whoever won: the child's own facts, or the animal's. Of a shared game, the child's. */
export function taleOf(p: Position, child: Side, about: { who: AnimalId; twist: TwistId; helped: boolean }): Tale {
  const side = p.result === other(child) ? other(child) : child
  return { ...factsOf(p, side, { ...about, winsOver: 0 }), long: p.moves.length * 3 > p.w * p.h * 2 }
}

export type When = (t: Tale) => boolean
const only = (dir: number): When => (t) => t.dirs.length === 1 && t.dirs[0] === dir
export const UP: When = only(0)
export const ACROSS: When = only(1)
export const SLANT: When = only(2)
/** There was a slant in it, whatever else. */
export const SLANTS: When = (t) => t.dirs.includes(2)
export const TRAP: When = (t) => t.trap
export const CLOSE: When = (t) => t.close
export const LONG: When = (t) => t.long
export const QUICK: When = (t) => t.mine <= 6
export const FLOOR: When = (t) => t.floor
export const TOP: When = (t) => t.top
export const CORNER: When = (t) => t.corner
export const TWO_ROWS: When = (t) => t.rows >= 2
export const LONGER: When = (t) => t.longest > (t.twist === "wide" ? 5 : 4) && t.twist !== "mix"
export const SECOND: When = (t) => t.second
export const ALONE: When = (t) => !t.helped
export const PULLED: When = (t) => t.pulled
export const DEW: When = (t) => t.dewdrop

type Title<T> = readonly [text: string, when?: (t: T) => boolean, /** Seldom so: said whenever it is. */ rare?: true]

/** Over the card of a game the child won. */
export const WON_TITLES: readonly Title<Tale>[] = [
  ["Two ways at once!", TRAP],
  ["They could stop only one!", TRAP],
  ["Straight up!", UP],
  ["A whole tower!", UP],
  ["Up, up, up!", UP],
  ["Right across!", ACROSS],
  ["Side by side!", ACROSS],
  ["On the slant!", SLANT],
  ["Up like a ladder!", SLANT],
  ["From the very top!", TOP],
  ["Along the ground!", FLOOR],
  ["Into the corner!", CORNER],
  ["Two rows, one drop!", (t) => TWO_ROWS(t) && !t.pulled, true],
  ["One more than you need!", LONGER, true],
  ["Quick as a wren!", QUICK],
  ["A long game, and yours!", LONG],
  ["Just in time!", CLOSE],
  ["They began, you finished!", SECOND],
  ["All your own work!", ALONE],
  ["Pulled it off!", PULLED, true],
  ["With a drop of dew!", DEW, true],
  ["You did it!"],
  ["What a row!"],
  ["Sweet!"],
  ["In full flower!"],
  ["Your row!"],
  ["Look at it bloom!"],
]
/** Over the card of a game the animal won; `~` is its name. */
export const LOST_TITLES: readonly Title<Tale>[] = [
  ["~ had two ways", TRAP],
  ["~ built a tower", UP],
  ["Straight up, for ~", UP],
  ["~ went right across", ACROSS],
  ["Side by side, for ~", ACROSS],
  ["~ came in on the slant", SLANT],
  ["~ got to the top", TOP],
  ["~ kept to the ground", FLOOR],
  ["You were one fruit away", CLOSE],
  ["A long game, that", LONG],
  ["~'s row!"],
  ["~ made a row"],
  ["This one's ~'s"],
  ["A row for ~"],
  ["~ got there"],
]
export const SHARED_TITLES: readonly Title<Tale>[] = [["Shared!"], ["Full to the top!"], ["Jam for everybody!"], ["Nobody's row!"], ["Not a place left!"], ["Half each!"]]

/** A puzzle solved. */
export type Solved = { readonly kind: PuzzleKind; readonly n: number; readonly tries: number; /** The drop was pointed at. */ readonly shown: boolean }
const own = (s: Solved) => !s.shown
export const SOLVED_TITLES: readonly Title<Solved>[] = [
  ["First try!", (s) => s.tries === 1 && own(s)],
  ["Straight to it!", (s) => s.tries === 1 && own(s)],
  ["You kept at it!", (s) => s.tries > 2],
  ["You found it!", own],
  ["You saw it!", own],
  ["Worked out!", own],
  ["Saved!", (s) => s.kind === "save"],
  ["That holds!", (s) => s.kind === "save"],
  ["One drop, one row!", (s) => s.kind === "win" && s.n === 1],
  ["Two drops, one row!", (s) => s.kind === "win" && s.n === 2],
  ["Three drops, one row!", (s) => s.kind === "win" && s.n === 3],
  ["Four drops, one row!", (s) => s.kind === "win" && s.n === 4],
  ["Solved!"],
  ["That's the one!"],
  ["Got it!"],
  ["Neat!"],
  ["Click!"],
]

/** Titles that are true, what they did before what anybody could say, and none again soon. */
export class Titles {
  private readonly said: string[] = []
  private readonly random: () => number
  constructor(random: () => number = Math.random) {
    this.random = random
  }
  pick<T>(from: readonly Title<T>[], of: T): string {
    const fits = from.filter(([, when]) => !when || when(of))
    const fresh = fits.filter(([text]) => !this.said.includes(text))
    const rare = fresh.filter(([, , seldom]) => seldom)
    const told = rare.length > 0 ? rare : fresh.filter(([, when]) => when)
    // Three times in four, what was special about it.
    const list = told.length > 0 && (rare.length > 0 || this.random() < 0.75 || told.length === fresh.length) ? told : fresh.length > 0 ? fresh.filter(([, when]) => !when || told.length === fresh.length) : fits
    const [text] = (list[Math.floor(this.random() * list.length)] ?? fits[0]) as Title<T>
    this.said.push(text)
    if (this.said.length > 5) this.said.shift()
    return text
  }
}

/** How a win is danced: up in a fountain, round in a swirl, or down in a shower. */
export type Dance = "shower" | "fountain" | "swirl" | "seeds" | "leaves" | "wave"
export const danceOf = (t: Tale): Dance => (UP(t) || TOP(t) ? "fountain" : SLANTS(t) || TRAP(t) ? "swirl" : "shower")
/** And how the animal's row is: seeds float up, leaves blow across, or its fruit nod in turn. Quiet, all three. */
export const lossOf = (t: Tale): Dance => (UP(t) || TOP(t) ? "seeds" : SLANTS(t) || TRAP(t) ? "leaves" : "wave")
