// Where Play leads. A child who only ever taps Play sees the whole game: a jar
// left in the middle first, always; then a jar that has just opened, today's
// jar once a day, and then the open jars in turn, those with stars to win
// before the rest.

import { type JarKey, jarOpen, keptDaily, keptJar, type SaveData, starsOf } from "./save.ts"
import { type Daily, dailyOf } from "./sim/daily.ts"
import { setOf, starsIn } from "./sim/goals.ts"
import { JAR_IDS, type JarId } from "./sim/jars.ts"

/** A jar; and the day's, when it is a daily one. */
export type Stop = { readonly jar: JarId; readonly daily: Daily | null }

/** Runs finished before today's jar joins in: the first ones are for learning the game. */
export const DAILY_AFTER = 3

const latest = (save: SaveData) => Math.max(0, ...Object.values(save.last))
const lastPlayed = (save: SaveData, jar: JarKey) => save.last[jar] ?? 0
/** Every star of its set won, and no set after it. */
const allWon = (save: SaveData, jar: JarId) => starsIn(starsOf(save, jar), setOf(starsOf(save, jar))) === 7

export function suggest(save: SaveData, today: Daily): Stop {
  // Left in the middle: always first. A daily jar left on another day is still that day's jar.
  const day = keptDaily(save)
  const daily = day ? dailyOf(day) : null
  if (daily) return { jar: daily.jar, daily }
  const open = JAR_IDS.filter((id) => jarOpen(save, id))
  const left = open.filter((id) => keptJar(save, id)).sort((a, b) => lastPlayed(save, b) - lastPlayed(save, a))
  if (left[0]) return { jar: left[0], daily: null }
  // Never played: it has just opened.
  const fresh = open.find((id) => lastPlayed(save, id) === 0 && (save.turns[id] ?? 0) === 0 && (save.best[id] ?? 0) === 0 && (save.oldBest[id] ?? 0) === 0)
  if (fresh) return { jar: fresh, daily: null }
  // Once a day, and not straight after another daily one: a child of short visits finishes jars of its own between.
  if (dailyDue(save, today) && (lastPlayed(save, "daily") < latest(save) || save.last["daily"] === undefined)) return { jar: today.jar, daily: today }
  const want = open.filter((id) => !allWon(save, id))
  const from = want.length > 0 ? want : open
  // The one not played for longest.
  return { jar: from.reduce((a, b) => (lastPlayed(save, b) < lastPlayed(save, a) ? b : a), from[0] ?? "pantry"), daily: null }
}

/** Today's jar has not been played, and the child has learned the game. */
export const dailyDue = (save: SaveData, today: Daily): boolean => save.runs >= DAILY_AFTER && save.daily.day !== today.day

/** This jar is the one played last now. */
export function visited(save: SaveData, jar: JarKey): void {
  save.last[jar] = latest(save) + 1
}
