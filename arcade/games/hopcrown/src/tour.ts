// Where Play leads. A child who touches nothing but the big button is taken
// round: a pond that has opened, a rival not yet beaten, and between them
// games on other ponds with rivals they know. Nobody but the duckling, the gentlest, is met three
// times in a row without a win: after two, somebody gentler is next, and the hard one
// comes back later, still eased. Everything is told from the save.

import { type Bot, BOTS, botRank } from "./core/bots.ts"
import { type Kind, KINDS, kindOf } from "./core/kinds.ts"
import { beaten, flowersOf, kindOpen, readStep, type SaveData, type Step } from "./save.ts"
import { openRivals } from "./wardrobe.ts"

export type Stop = { readonly kind: Kind; readonly bot: Bot }

/** Games without a win against one rival before somebody else is next. */
export const TRIES = 2
/** Games in a row without a win, against anybody, before Play turns to the gentlest, who then eases too (`comfort`). */
export const DRY = 3
/** Games with others between two meetings with a rival not yet beaten. */
const REST = 2

/** Games in a row, the latest first, that were not won. */
export function dryFor(save: SaveData): number {
  const won = save.trail.findIndex((s) => readStep(s)?.how === "w")
  return won < 0 ? save.trail.length : won
}

/** After a run without a win, how many steps more somebody who has been beaten before eases: a step for each game of it. */
export const comfort = (save: SaveData, bot: Bot): number => (dryFor(save) >= DRY && (bot.id === "dabble" || beaten(save, bot.id)) ? dryFor(save) : 0)

/** The child has won where losing every frog wins. */
export const knowsTurned = (save: SaveData): boolean => KINDS.some((k) => k.rules.goal === "lose" && BOTS.some((b) => (flowersOf(save, k.id, b.id) & 1) !== 0))

/**
 * How often a rival forgets, on a pond where losing every frog wins, that it is
 * one: always until the child has won there once, so that the first of them
 * shows what the pond is about; then half the time with a rival not yet beaten
 * there, seldom with one who was, and more after each loss there in a row. The
 * sharp ones hardly forget: whoever asks for them there knows.
 */
export function forgetful(save: SaveData, kind: Kind, bot: Bot): number {
  if (kind.rules.goal !== "lose") return 0
  const turned = save.trail.map(readStep).filter((s): s is Step => s !== null && kindOf(s.kind)?.rules.goal === "lose")
  const won = turned.findIndex((s) => s.how === "w")
  const lost = won < 0 ? turned.length : won
  if (bot.depth > 3) return Math.min(0.6, lost * 0.15)
  if (!knowsTurned(save)) return 1
  return Math.min(1, ((flowersOf(save, kind.id, bot.id) & 1) !== 0 ? 0.15 : 0.5) + lost * 0.25)
}

export function nextUp(save: SaveData): Stop {
  const stop = (kind: Kind | string, rank: number): Stop => ({ kind: typeof kind === "string" ? (kindOf(kind) as Kind) : kind, bot: BOTS[Math.max(0, rank)] as Bot })
  const trail = save.trail.map(readStep).filter((s): s is Step => s !== null)
  const last = trail[0]
  if (save.games === 0) return stop("little", 0)
  if (dryFor(save) >= DRY) {
    // A win is due: the duckling. A pond not seen yet, if one has opened; else one where the child has won
    // against him, the longest away.
    const unseen = KINDS.find((k) => kindOpen(save, k.id) && !save.been.includes(k.id) && (k.rules.goal !== "lose" || dryFor(save) > DRY * 2))
    if (unseen) return stop(unseen, 0)
    const been = KINDS.filter((k) => k.rules.goal !== "lose" && kindOpen(save, k.id) && (flowersOf(save, k.id, "dabble") & 1) !== 0)
    const away = (k: Kind) => (trail.findIndex((s) => s.kind === k.id) + trail.length + 1) % (trail.length + 1)
    return stop(been.sort((a, b) => away(b) - away(a))[0] ?? (save.been.includes("classic") ? "classic" : "little"), 0)
  }
  /** Games in a row, the latest first, without a win against the one played last. */
  const won = trail.findIndex((s) => s.how === "w" || s.bot !== last?.bot)
  const tries = won < 0 ? trail.length : won
  if (last && tries > 0 && tries < TRIES) return stop(last.kind, botRank(last.bot))
  /** The one that has just won twice: not now. */
  const wall = tries >= TRIES && last ? botRank(last.bot) : BOTS.length

  const open = openRivals(save).map(botRank)
  const top = Math.max(-1, ...open.filter((r) => beaten(save, (BOTS[r] as Bot).id)))
  const gentle = Math.max(0, Math.min(top, wall) - 1)

  // A pond that has opened and has not been seen, with somebody the child can beat.
  const fresh = KINDS.find((k) => kindOpen(save, k.id) && !save.been.includes(k.id))
  if (fresh) return stop(fresh, fresh.rules.goal === "lose" ? 0 : gentle)

  const ago = (k: Kind) => {
    const i = trail.findIndex((s) => s.kind === k.id)
    return i < 0 ? trail.length : i
  }
  /** The ponds the child has, the longest away first. */
  const ponds = KINDS.filter((k) => kindOpen(save, k.id)).sort((a, b) => ago(b) - ago(a))

  // The first rival not yet beaten anywhere, with a rest between two meetings.
  const next = open.find((r) => !beaten(save, (BOTS[r] as Bot).id))
  const met = trail.findIndex((s) => s.first)
  if (next !== undefined && next < wall && (met < 0 || met >= (top < 2 ? 1 : REST))) {
    return stop(ponds.find((k) => k.rules.goal !== "lose") as Kind, next)
  }

  // Somebody known, on the pond the longest away: a flower still to be had there.
  const known = open.filter((r) => r <= Math.max(0, top) && r !== wall)
  // After more losses than wins, the gentlest first.
  const lately = trail.slice(0, 5)
  const down = lately.filter((s) => s.how === "w").length * 2 < lately.length
  if (down) known.sort((a, b) => a - b)
  else if (wall < BOTS.length) known.sort((a, b) => Number(a > wall) - Number(b > wall))
  else known.reverse()
  if (known.length === 0) known.push(0)
  for (const all of [1, 7]) {
    for (const k of ponds) for (const r of known) if ((flowersOf(save, k.id, (BOTS[r] as Bot).id) & all) !== all) return stop(k, r)
  }
  return stop(ponds[0] as Kind, known[trail.length % known.length] as number)
}

