// What the play feels like now, for a score to follow, worked out in one
// place from what is on screen. `Sound.tell` carries it; `Sound.listen` is
// where a score takes it, with every action's name, weight and pitch.

import type { Game } from "../core/game.ts"
import type { Look } from "../core/hills.ts"

export type MoodState =
  /** The title, its neighbors looking out. */
  | "title"
  /** A page over the hill: hills, friends, village, looks. */
  | "shelf"
  /** A hill in play, nothing pressing. */
  | "calm"
  /** The last pair is still out. */
  | "last"
  /** One lantern left on a walk. */
  | "danger"
  /** A friend is choosing. */
  | "friend"
  /** Everyone is home, before the card. */
  | "party"
  | "won"
  /** A match a friend won, or a tie; a walk that ended short of the best. */
  | "lost"
  /** The lanterns have gone out. */
  | "dark"
  /** The host has a problem up. */
  | "problem"
  /** What its answer meant. */
  | "moment"
  | "end"

export type Mood = {
  readonly state: MoodState
  /** Whose ground it is: each world may have its own tune. */
  readonly world: Look
  readonly night: boolean
  /** The share of the hill that is home, 0 to 1. */
  readonly full: number
  /** Matches in a row. */
  readonly run: number
}

export function moodOf(now: { readonly screen: string; readonly game: Game | null; readonly world: Look; readonly asking: boolean; /** How the card up now tells it; `null` before there is one. */ readonly won: boolean | null }): Mood {
  const { screen, game: g, world, asking, won } = now
  const state = (): MoodState => {
    if (asking) return "problem"
    if (screen === "home") return "title"
    if (screen === "moment" || screen === "end") return screen
    if (screen === "result") return won === null ? "dark" : won ? "won" : "lost"
    if (screen !== "play" || !g) return "shelf"
    if (g.over) return g.over === "done" ? "party" : "dark"
    if (g.lanterns === 1) return "danger"
    if (g.turn === 1) return "friend"
    return g.left === 1 ? "last" : "calm"
  }
  return { state: state(), world, night: g?.setup.twists.night === true, full: g ? g.found / g.groups : 0, run: g?.streak ?? 0 }
}
export const sameMood = (a: Mood | null, b: Mood) => a !== null && a.state === b.state && a.world === b.world && a.night === b.night && a.full === b.full && a.run === b.run
