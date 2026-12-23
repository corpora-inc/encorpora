// Where play stands, in the words its score follows (`sound.ts` says them to it).

import { looks } from "../core/players.ts"
import { DRAW, homeCount, legalMoves, type State } from "../core/rules.ts"

/**
 * title: the name and Burr, nothing begun.
 * shelf: choosing, reading the book, dressing Burr.
 * deal: cards on the table, time to think.
 * run: a long run building, or cards going home one after another.
 * nearly: hardly anything left to do, and the stock has been seen.
 * stuck: nothing left; the choices are on the card.
 * flying: the last cards go home by themselves.
 * won: the finale and its card.
 * problem: a problem is asked, and the moment after its answer.
 * end: the visit is over.
 */
export type PlayState = "title" | "shelf" | "deal" | "run" | "nearly" | "stuck" | "flying" | "won" | "problem" | "end"

/** `home`: 0 to 1, how much of the deal is home. */
export type Scene = { readonly state: PlayState; readonly home: number }

/** Where a deal stands. `streak`: how many of the last moves brought a card home or made a run longer than five. */
export function dealState(s: State, seenAll: boolean, streak: number): "deal" | "run" | "nearly" {
  if (streak >= 3) return "run"
  const useful = legalMoves(s).filter((m) => m !== DRAW && looks(s, m) >= 4).length
  return useful === 0 && seenAll && homeCount(s) < 52 ? "nearly" : "deal"
}
