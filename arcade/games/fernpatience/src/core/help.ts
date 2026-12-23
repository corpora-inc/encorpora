// What Burr gives a child who asks. A hint that shows the next move of a solved
// game, over and over, plays the game; so it does not.
//
//   the first press    every card that fits somewhere is lit. Which of them to
//                      move, and where, is the child's to choose. Always
//                      there, for every position, without end
//   pressed again,     Burr's paw shows one whole move, from a way that wins.
//   nothing moved      three times in a gentle deal, twice in
//                      another: the leaves on the lamp count them
//   no way on          when nothing is left to do at once; when the way was
//                      lost, once the child has gone some way without it
//
// Pure: the app draws it, and help.test.ts plays a child who does nothing else.

import type { Game, Mood } from "./game.ts"
import type { Mind } from "./mind.ts"
import { canMove, countOf, DRAW, faceDown, fromOf, HOME, homeCount, legalMoves, type State, toOf, WASTE } from "./rules.ts"

/** Leaves on the lamp in one deal: each is a whole move shown when asked, or a way back to an open path. A tricky deal has fewer: it is for a child who likes to think. */
export const shows = (mood: Mood): number => (mood === "gentle" ? 3 : 2)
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

export class Help {
  /** The position last asked about: moves made and taken back. */
  private asked = ""
  /** Moves made when the way was lost, or -1 while there is one, or none is known to be lost. */
  private since = -1

  /** Another game on the table. */
  start(): void {
    this.asked = ""
    this.since = -1
  }

  private where(game: Game): string {
    return `${game.moves.length}:${game.undos}`
  }

  /** Follow what Burr knows. */
  note(game: Game, mind: Mind): void {
    if (mind.thinking) return
    if (!mind.lost || mind.stuck) this.since = -1
    else if (this.since < 0 || this.since > game.moves.length) this.since = game.moves.length
  }

  /** Moves made since the way was lost; 0 while it is not. */
  strayed(game: Game): number {
    return this.since < 0 ? 0 : game.moves.length - this.since
  }

  /** Whether Burr can still find the way back to an open path. */
  canFind(game: Game, mind: Mind): boolean {
    return game.shown < shows(game.deal.mood) && mind.clear !== null && mind.clear >= game.floor && mind.clear < game.moves.length
  }

  /** The child asks. `late`: Burr has thought for long enough, and says what can be said. */
  ask(game: Game, mind: Mind, late = false): Answer {
    this.note(game, mind)
    if (mind.stuck) return { kind: "stuck" }
    if (!mind.thinking && mind.lost && this.strayed(game) >= STRAYS) return { kind: "lost" }
    const again = this.asked === this.where(game)
    if (again && game.shown < shows(game.deal.mood)) {
      const move = mind.line?.[0]
      if (move !== undefined) {
        game.shown++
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
    this.table = this.of(s)
    this.far = this.reach(s)
    this.idle = 0
    this.turns = 0
    this.steps = 0
  }

  /** The cards laid out, whatever the pile shows. */
  private of(s: State): string {
    return JSON.stringify([s.cols, s.cells, s.home])
  }
  private reach(s: State): number {
    return homeCount(s) * 100 - faceDown(s) * 10 - (s.v.draw > 0 ? 0 : s.stock.length)
  }

  /** After a move. `turned`: the pile was turned over. */
  note(s: State, turned: boolean): void {
    const far = this.reach(s)
    if (far > this.far) {
      this.start(s)
      return
    }
    this.steps++
    if (s.v.draw > 0) {
      if (!turned) return
      const now = this.of(s)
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
