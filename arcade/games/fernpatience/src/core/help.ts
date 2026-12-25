// What Burr gives a child who asks. A hint that shows the next move of a solved
// game, over and over, plays the game; so it does not.
//
//   the first press    every card that fits somewhere is lit. Which of them to
//                      move, and where, is the child's to choose. Always
//                      there, for every position, without end
//   pressed again,     Burr's paw leads, a move at a time, along a way that
//   nothing moved      wins, until something new comes: a card home, one turned
//                      up. The child makes each move. It takes a leaf from the
//                      lamp, which has five (two in
//                      Windfall, and in Fern Path when it is not gentle); a leaf grows back for what
//                      the child does alone: for every two new things, or
//                      ten new tries on the table that bring none (`LEAF`)
//   no way on          when nothing is left to do at once; when the way was
//                      lost, once the child has gone some way without it. The
//                      way back to an open path takes a leaf too
//
// Pure: the app draws it, and help.test.ts plays a child who does nothing else.

import { type Deal, Game, type Mood } from "./game.ts"
import type { Mind } from "./mind.ts"
import { apply, canMove, countOf, DRAW, fromOf, HOME, legalMoves, reach, type State, toOf, WASTE } from "./rules.ts"

/** Leaves on the lamp: each is a stretch with the paw when asked, or a way back to an open path. In Windfall nearly all lies open and something new comes at every turn: there two go as far as five elsewhere. So has a Fern Path deal that is not gentle, where chance does half the work. */
export const leavesOf = ({ variant, mood }: Pick<Deal, "variant" | "mood">): number => (variant === "windfall" || (variant === "classic" && mood !== "gentle") ? 2 : 5)
/** Moves in a stretch at most, should nothing new come of them. */
export const STRETCH = 10
/**
 * What it takes for a leaf to grow back, and what a new thing and a move on the
 * table give toward it, when the child does them alone. A child who is stuck
 * brings about nothing new, and is the one who needs the lamp: trying grows it
 * too. Turning the pile does not, for that takes no looking; nor does a table
 * that has been seen in this deal before, nor anything done with the cards lit
 * or the paw leading.
 */
export const LEAF = 30
export const NEW = 15
export const TRIED = 3
/** Moves the paw shows by itself to a child who waits, in a deal that teaches; after them the cards are only lit. */
export const teaches = (mood: Mood): number => (mood === "gentle" ? 4 : 2)
/** Moves made since the way was lost, before Burr says so to one who asks: sooner would be to say which move was wrong. */
export const STRAYS = 8

/** Something that can be moved: `n` cards from `from`, or the stock (`DRAW`). */
export type Lit = { readonly from: number; readonly n: number }
export type Answer = { readonly kind: "lit"; readonly cards: readonly Lit[] } | { readonly kind: "show"; readonly move: number } | { readonly kind: "wait" } | { readonly kind: "stuck" } | { readonly kind: "lost" }

/**
 * Everything that has a card to go on, or a home to go to, and the pile; where
 * there is nothing of the kind, whatever can be moved at all. Good moves and
 * poor ones alike: which of them helps is the game. Of a column, the longest lift.
 */
export function movable(s: State): Lit[] {
  const all = legalMoves(s).filter((m) => canMove(s, m))
  // Where only a king may take an empty column, one that can is worth a light. Where any card may, that says nothing.
  const kings = s.v.family === "klondike" || s.v.family === "yukon"
  const fits = all.filter((m) => {
    if (m === DRAW) return true
    const [from, to] = [fromOf(m), toOf(m)]
    if (from >= HOME) return false
    if (to >= HOME) return true
    if (to >= WASTE) return false
    if ((s.cols[to] as number[]).length > 0) return true
    return kings && (from >= WASTE || (s.cols[from] as number[]).length > countOf(m))
  })
  const most = new Map<number, number>()
  for (const m of fits.length > 0 ? fits : all) {
    const [from, n] = m === DRAW ? [DRAW, 1] : [fromOf(m), countOf(m)]
    most.set(from, Math.max(n, most.get(from) ?? 0))
  }
  return [...most].map(([from, n]) => ({ from, n }))
}

/** The cards laid out, whatever the pile shows. */
const tableOf = (s: State): string => JSON.stringify([s.cols, s.cells, s.home])

export class Help {
  /** The position last asked about: moves made and taken back. */
  private asked = ""
  /** Moves made when the way was lost, or -1 while there is one, or none is known to be lost. */
  private since = -1
  /** Whether the child has been told that the way is lost. */
  told = false
  /** The tables seen in this deal: going back to one is not trying something. */
  private readonly seen = new Set<string>()

  /** Another game on the table, or one taken up again: the tables on its way here have been seen. */
  start(game: Game): void {
    this.asked = ""
    this.since = -1
    this.told = false
    this.seen.clear()
    const way = new Game(game.deal)
    this.seen.add(tableOf(way.state))
    for (const m of game.moves) {
      apply(way.state, m)
      this.seen.add(tableOf(way.state))
    }
  }

  private where(game: Game): string {
    return `${game.moves.length}:${game.undos}`
  }

  /** Follow what Burr knows. */
  note(game: Game, mind: Mind): void {
    if (mind.thinking) return
    if (!mind.lost || mind.stuck) {
      this.since = -1
      this.told = false
    }
    else if (this.since < 0 || this.since > game.moves.length) this.since = game.moves.length
  }

  /** Moves made since the way was lost; 0 while it is not. */
  strayed(game: Game): number {
    return this.since < 0 ? 0 : game.moves.length - this.since
  }

  /** Whether Burr can still find the way back to an open path. */
  canFind(game: Game, mind: Mind): boolean {
    return game.shown < leavesOf(game.deal) && mind.clear !== null && mind.clear >= game.floor && mind.clear < game.moves.length
  }

  /** After each move of the child's: the stretch goes on or ends, and a leaf may grow back. */
  moved(game: Game): void {
    const alone = this.asked !== `${game.moves.length - 1}:${game.undos}` && game.led === 0
    const far = reach(game.state)
    const fresh = far > game.far
    game.far = Math.max(far, game.far)
    if (game.led > 0) game.led = fresh ? 0 : game.led - 1
    const table = tableOf(game.state)
    const tried = game.moves[game.moves.length - 1] !== DRAW && !this.seen.has(table)
    this.seen.add(table)
    if (!alone || game.shown === 0) return
    game.grown += fresh ? NEW : tried ? TRIED : 0
    if (game.grown < LEAF) return
    game.shown--
    game.grown = game.shown > 0 ? game.grown - LEAF : 0
  }

  /** The next move of the stretch the paw is leading, or null: there is none, or the child has left the way. */
  leads(game: Game, mind: Mind): number | null {
    if (game.led === 0 || mind.thinking) return null
    const move = mind.line?.[0]
    if (move === undefined) game.led = 0
    return move ?? null
  }

  /** The child asks. `late`: Burr has thought for long enough, and says what can be said. */
  ask(game: Game, mind: Mind, late = false): Answer {
    this.note(game, mind)
    if (mind.stuck) return { kind: "stuck" }
    // While the paw leads, asking again only shows the same step again.
    const step = this.leads(game, mind)
    if (step !== null) return { kind: "show", move: step }
    const again = this.asked === this.where(game)
    // Told once unbidden; after that to one who presses again.
    if (!mind.thinking && mind.lost && this.strayed(game) >= STRAYS && (again || !this.told)) {
      this.told = true
      return { kind: "lost" }
    }
    if (again && game.shown < leavesOf(game.deal)) {
      const move = mind.line?.[0]
      if (move !== undefined) {
        game.shown++
        game.led = STRETCH
        this.asked = ""
        return { kind: "show", move }
      }
      if (mind.thinking && !late) return { kind: "wait" }
    }
    this.asked = this.where(game)
    return { kind: "lit", cards: movable(game.state) }
  }
}

/** Whether a deal is getting anywhere: something new came home, was turned up, or was laid on something else. */
export class Rounds {
  private table = ""
  private far = 0
  /** Times the pile has gone round, or its worth of moves elsewhere, with nothing changed; and with nothing gained. */
  idle = 0
  turns = 0
  private steps = 0

  start(s: State): void {
    this.table = tableOf(s)
    this.far = reach(s)
    this.idle = 0
    this.turns = 0
    this.steps = 0
  }

  /** After a move. `turned`: the pile was turned over. */
  note(s: State, turned: boolean): void {
    const far = reach(s)
    if (far > this.far) {
      this.start(s)
      return
    }
    this.steps++
    if (s.v.draw > 0) {
      if (!turned) return
      const now = tableOf(s)
      this.idle = now === this.table ? this.idle + 1 : 0
      this.table = now
      this.turns++
    } else if (this.steps % 20 === 0) {
      this.idle++
      this.turns++
    }
  }

  /** Nothing changed for two rounds, or a card or two moved to and fro for four. */
  get still(): boolean {
    return this.idle >= 2 || this.turns >= 4
  }
}
