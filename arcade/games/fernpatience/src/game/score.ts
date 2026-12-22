// What a score would follow: where play stands, and what the hand just did.
// The one place it is said. The game reports here; whoever plays music listens
// (`Sound.score`). Nothing here sounds by itself.

import { looks } from "../core/players.ts"
import { DRAW, homeCount, legalMoves, type State } from "../core/rules.ts"
import type { VariantId } from "../core/variants.ts"

/**
 * title: the name and Burr, nothing begun.
 * shelf: choosing, reading the book, dressing Burr.
 * deal: cards on the table, time to think.
 * run: a long run building, or cards going home one after another.
 * nearly: hardly anything left to do, and the stock has been seen.
 * stuck: nothing left; the choices are on the card.
 * flying: the last cards go home by themselves.
 * won: the finale and its card.
 * problem: the moment after an answer.
 * end: the visit is over.
 */
export type PlayState = "title" | "shelf" | "deal" | "run" | "nearly" | "stuck" | "flying" | "won" | "problem" | "end"

export type Scene = {
  readonly state: PlayState
  /** Each kind of patience may have its own colour; null away from the table. */
  readonly patience: VariantId | null
  /** 0 to 1: how much of the deal is home. */
  readonly home: number
}

export type ActionName = "lift" | "lay" | "draw" | "around" | "turn" | "home" | "suit" | "no" | "back" | "undo" | "hint" | "tickle" | "stuck" | "win" | "roll" | "whirl" | "good" | "soft" | "dig" | "click" | "page" | "guest"

export type Did = {
  /** 0 to 1: how much is moved, how much it matters. */
  readonly weight: number
  /** A step of the scale, where the action has a pitch that means something: the rank going home. */
  readonly step?: number
  /** Which of four voices: the suit. */
  readonly voice?: number
}

export type Score = {
  scene(scene: Scene): void
  did(action: ActionName, did: Did): void
}

/** Where a deal stands. `streak`: how many of the last moves brought a card home or made a run longer than five. */
export function dealState(s: State, seenAll: boolean, streak: number): "deal" | "run" | "nearly" {
  if (streak >= 3) return "run"
  const useful = legalMoves(s).filter((m) => m !== DRAW && looks(s, m) >= 4).length
  return useful === 0 && seenAll && homeCount(s) < 52 ? "nearly" : "deal"
}
