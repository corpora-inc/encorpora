// Where Play leads. A child who only ever taps Play sees the whole game: a jar
// left in the middle first, then a jar that has just opened, today's jar once a
// day (before the others while its twists are still new), and then the open jars in turn, those with stars to win before the rest.

import { jarOpen, keptJar, type SaveData, starsOf } from "./save.ts"
import type { Daily } from "./sim/daily.ts"
import { setOf, starsIn } from "./sim/goals.ts"
import { JAR_IDS, type JarId } from "./sim/jars.ts"

export type Stop = { readonly jar: JarId; readonly daily: boolean }

/** Runs finished before today's jar joins in: the first ones are for learning the game. */
export const DAILY_AFTER = 3
/** Until so many runs, today's jar comes before one left in the middle: each of its first dozen days is another twist. */
export const DAILY_FIRST = 24

const lastPlayed = (save: SaveData, jar: JarId) => save.last[jar] ?? 0
/** Every star of its set won, and no set after it. */
const allWon = (save: SaveData, jar: JarId) => starsIn(starsOf(save, jar), setOf(starsOf(save, jar))) === 7

export function suggest(save: SaveData, today: Daily): Stop {
  // Left in the middle: the one played last.
  if (keptJar(save, "daily", today.day)) return { jar: today.jar, daily: true }
  const now = { jar: today.jar, daily: true }
  const due = save.runs >= DAILY_AFTER && save.daily.day !== today.day
  if (due && save.runs < DAILY_FIRST) return now
  const open = JAR_IDS.filter((id) => jarOpen(save, id))
  const left = open.filter((id) => keptJar(save, id, today.day)).sort((a, b) => lastPlayed(save, b) - lastPlayed(save, a))
  if (left[0]) return { jar: left[0], daily: false }
  // Never played: it has just opened.
  const fresh = open.find((id) => lastPlayed(save, id) === 0 && (save.turns[id] ?? 0) === 0 && (save.best[id] ?? 0) === 0)
  if (fresh) return { jar: fresh, daily: false }
  if (due) return now
  const want = open.filter((id) => !allWon(save, id))
  const from = want.length > 0 ? want : open
  // The one not played for longest.
  return { jar: from.reduce((a, b) => (lastPlayed(save, b) < lastPlayed(save, a) ? b : a), from[0] ?? "pantry"), daily: false }
}

/** This jar is the one played last now. */
export function visited(save: SaveData, jar: JarId): void {
  save.last[jar] = Math.max(0, ...Object.values(save.last)) + 1
}
