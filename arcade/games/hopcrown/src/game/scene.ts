// What a score needs to know, in one place: what is going on on the pond, and
// every action as it sounds. Pure, so `scene.test.ts` can try it.

import type { Match } from "../core/match.ts"

export const STATES = [
  /** The title. */
  "title",
  /** Rivals, puzzles, looks, feats. */
  "shelf",
  /** The child's turn, nothing pressing. */
  "calm",
  /** The rival is thinking. */
  "thinking",
  /** A puzzle on the pond. */
  "puzzle",
  /** Few frogs left, or a frog one row from a crown. */
  "tension",
  /** The child is two frogs behind, or more. */
  "danger",
  /** A hop must be taken. */
  "forced",
  /** A second or two after two hops or more in one turn. */
  "multihop",
  /** A second or two after a frog of the child's is crowned. */
  "crowning",
  "win",
  "loss",
  "draw",
  /** The card after a game. */
  "card",
  /** A problem is open, or its answer is showing. */
  "problem",
  /** Time is up. */
  "end",
] as const
export type State = (typeof STATES)[number]

export type Scene = {
  readonly state: State
  /** The pond being worn: each has its own music. */
  readonly pond: string
  /** 0 calm, 1 the last frogs. */
  readonly tension: number
  /** A frog of the child's is one row from its crown. */
  readonly crowning?: boolean
}
export const QUIET_SCENE: Scene = { state: "title", pond: "morning", tension: 0 }

export type Act =
  | "pick" | "down" | "call" | "leap" | "land" | "hop" | "splash" | "dry" | "crown" | "grand" | "sing" | "no" | "stuck" | "tie" | "water" | "back" | "hint" | "speak"
  | "win" | "loss" | "flower" | "gift" | "soft" | "step" | "open" | "close" | "go"

/** An action: how heavy, 0 to 1; which step of the pond's scale it means; whose it is. */
export type Cue = { readonly act: Act; readonly weight: number; readonly step: number; readonly side: 1 | -1 | 0 }

/** How tight the game is: fewer frogs, a side ahead, a frog about to be crowned. */
export function tensionOf(match: Match): number {
  const mine = match.frogs(1)
  const theirs = match.frogs(-1)
  const all = match.start.reduce((n, v) => n + (v === 0 ? 0 : 1), 0) || 1
  const gone = 1 - (mine + theirs) / all
  const last = Math.min(mine, theirs) <= 2 ? 0.3 : 0
  const half = match.rules.size / 2
  const near = match.board.some((v, i) => (v === 1 && i >= half && i < half * 2) || (v === -1 && i >= match.board.length - half * 2 && i < match.board.length - half)) ? 0.2 : 0
  return Math.min(1, gone * 0.6 + last + near)
}

/** A frog of the child's waits one row from the far bank. */
export const nearCrown = (match: Match): boolean => {
  const half = match.rules.size / 2
  return match.rules.goal !== "lose" && match.board.slice(half, half * 2).some((v) => v === 1)
}

export type Facts = {
  readonly screen: string
  readonly asking: boolean
  readonly match: Match | null
  readonly puzzle: boolean
  readonly thinking: boolean
  readonly forced: boolean
  /** What just happened, for a second or two. */
  readonly moment: "multihop" | "crowning" | null
}

export function stateOf(f: Facts): State {
  if (f.asking || f.screen === "moment") return "problem"
  if (f.screen === "end") return "end"
  if (f.screen === "result") return "card"
  if (f.screen === "home") return "title"
  if (f.screen !== "play") return "shelf"
  if (f.match?.over) return f.match.over.winner === 1 ? "win" : f.match.over.winner === -1 ? "loss" : "draw"
  if (f.moment) return f.moment
  if (f.forced) return "forced"
  if (f.puzzle) return "puzzle"
  if (!f.match) return "calm"
  const down = f.match.frogs(-1) - f.match.frogs(1)
  if ((f.match.rules.goal === "lose" ? -down : down) >= 2) return "danger"
  if (tensionOf(f.match) >= 0.5) return "tension"
  return f.thinking ? "thinking" : "calm"
}
