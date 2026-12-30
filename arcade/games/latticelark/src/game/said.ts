// Which list the bird speaks from after a move. Every list in lines.ts is
// true only of some boards; this is where that is decided, and
// praise.test.ts holds each list to it.

import type { Outcome, Play } from "../core/play.ts"
import type { LINES } from "./lines.ts"

export type List = keyof typeof LINES

/** A full board with something wrong on it: one, a few, or a good many. */
export function fullOf(wrong: number, open: number): "oneOff" | "fewOff" | "manyOff" {
  if (wrong === 1) return "oneOff"
  return wrong <= 3 && wrong * 4 <= open ? "fewOff" : "manyOff"
}

/** The list for a move, how likely it is to be spoken, and how long the bird has been quiet first; or nothing. */
export function saidOf(play: Play, out: Outcome): { readonly list: List; readonly chance: number; readonly gap: number } | null {
  if (out.won || out.kind === "none") return null
  if (out.full) return { list: fullOf(play.slips().length, play.open), chance: 1, gap: 0 }
  if (out.bloomed.length > 0) {
    if (out.bloomed.length > 2) return { list: "many", chance: 1, gap: 2 }
    if (out.bloomed.length === 2) return { list: "double", chance: 1, gap: 2 }
    // "Nearly done" is for a board that nearly is.
    if (play.left <= 3 && play.shape.n > 4 && play.slips().length === 0) return { list: "last", chance: 0.7, gap: 5 }
    return { list: "bloom", chance: play.bloomed.size <= 1 ? 1 : 0.35, gap: 5 }
  }
  if (out.digitDone > 0 && play.shape.n > 4) return { list: "number", chance: 1, gap: 4 }
  if (out.clash.length > 0) return { list: out.clash.length === 1 ? "clash" : "crowd", chance: 0.6, gap: 5 }
  return null
}
