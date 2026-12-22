// What play tells the music. One seam: `Sound` reports here, and a score
// listens. The game itself plays only its action sounds; with no score
// attached every report is dropped. The score is `music.ts`.
//
//   sound.score = { state(now) { … }, action(what) { … } }
//
// `state` comes only when something in it changes. `action` comes as the
// action happens, before its own sound; a score that plays an action itself
// answers `true`, and the game's sound for it stays silent.

import type { Look } from "../core/levels.ts"

export type ScoreState =
  /** The title, its pool playing itself. */
  | "title"
  /** The levels, the cove, the wardrobe, a menu over the pool. */
  | "menu"
  /** Play with no swell, or a small one. */
  | "calm"
  /** Play with the swell at ×2 or more: `swell` says how high. */
  | "swell"
  /** The tide washing in: a second or two. */
  | "tide"
  /** From the winning splash until the card is left. */
  | "win"
  /** An endless pool with no room. */
  | "stuck"
  /** The host's problem is open, and the moment after it. */
  | "problem"
  /** The visit is over. */
  | "end"

export type ScoreNow = {
  readonly state: ScoreState
  /** Where: each place may have its own color. */
  readonly look: Look
  /** 0 to 8. */
  readonly swell: number
  /** How full the pool is, 0 (empty sand) to 1, in tenths. */
  readonly full: number
  /** How far through the goals, 0 to 1, in tenths. */
  readonly progress: number
}

export type ScoreActionKind =
  | "pickup" | "aim" | "back" | "place" | "splash" | "tile" | "swell" | "freed" | "bloom" | "crack" | "kelp" | "puff" | "pearl" | "deal"
  | "tide" | "win" | "shell" | "stuck" | "gift" | "miss" | "goal" | "treasure" | "hint" | "undo" | "tap"

export type ScoreAction = {
  readonly kind: ScoreActionKind
  /** 0 to 1: how much it matters. A tap is 0.05, a win 1. */
  readonly weight: number
  /** Which one: cells in a piece, lines in a splash, the tile's place in its run, the friend's id, the shell. */
  readonly n: number
  /** How high it should sound, in steps, where that means something: the column a piece lands in, the step of a run. */
  readonly high: number
}

export type Score = {
  state(now: ScoreNow): void
  action(what: ScoreAction): boolean | undefined
}
