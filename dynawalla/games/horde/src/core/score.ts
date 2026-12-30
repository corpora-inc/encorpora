/**
 * The seam for a composer. The game says here, and only here, what a score
 * needs: the state play is in, and each action with its weight and pitch.
 * `Audio` makes the action sounds itself; whoever writes the music listens
 * with `Audio.listen` and gets both.
 */

export type ScoreState =
  | "title" | "shelf"
  | "calm" | "rising" | "danger" | "guardian" | "core"
  | "cards" | "problem"
  | "fallen" | "revived" | "cleared" | "surfaced"

export type ScoreAct =
  | "hit" | "wake" | "gem" | "level" | "card" | "sun" | "burst" | "hurt" | "fall" | "revive"
  | "tide" | "guardian-comes" | "guardian-home" | "seal-opens" | "seal-holds" | "treasure" | "wish"
  | "vent" | "turn" | "press" | "shot" | "tick" | "dive" | "core" | "chime" | "cleared" | "right"

/** `weight` 0 to 1: how big. `pitch` 0 to 1: low to high, where it means something. */
export type ScoreEvent =
  | { readonly kind: "state"; readonly state: ScoreState; readonly water: number; readonly depth: number }
  | { readonly kind: "act"; readonly act: ScoreAct; readonly weight: number; readonly pitch: number }

export type Facts = {
  readonly mode: "title" | "play" | "levelup" | "over" | "other"
  readonly shelf: boolean
  readonly problem: boolean
  readonly guardian: boolean
  readonly shining: boolean
  /** 0 to 1. */
  readonly life: number
  /** Creatures in the water over what this water calls full. */
  readonly crowd: number
  readonly surfaced: boolean
  /** The light is coming back after a revive. */
  readonly risen?: boolean
  /** The first few seconds after a depth is cleared. */
  readonly cleared?: boolean
}

/** Life under this is danger; it takes a little more to be out of it, so the score does not flicker. */
const DANGER = 0.3
const SAFE = 0.42
const RISING = 0.62
const CALM = 0.48

export function stateOf(f: Facts, was: ScoreState): ScoreState {
  if (f.problem) return "problem"
  if (f.shelf) return "shelf"
  if (f.mode === "title") return "title"
  if (f.mode === "over" && f.risen) return "revived"
  if (f.mode === "over") return f.surfaced ? "surfaced" : "fallen"
  if (f.mode === "levelup") return "cards"
  if (f.cleared) return "cleared"
  if (f.shining) return "core"
  if (f.life < (was === "danger" ? SAFE : DANGER)) return "danger"
  if (f.guardian) return "guardian"
  return f.crowd > (was === "rising" ? CALM : RISING) ? "rising" : "calm"
}
