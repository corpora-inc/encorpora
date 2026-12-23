// Where Play leads. A child who only ever taps the big button is taken round
// the whole orchard: each animal in turn, a new way to play the moment it
// opens, puzzles, the day's one, a harvest run, and when all nine are beaten
// the ribbons and blossoms still to be had. It is worked out from the save, so
// the same child on the same day is led to the same place on any device.

import { ANIMALS, type AnimalId, animalOf, DROWSY } from "./core/animals.ts"
import { PACK } from "./core/puzzles.ts"
import { TWISTS, type TwistId } from "./core/twists.ts"
import { BASKET, basketOpen, packSolved, runOpen, type SaveData, stepsOf, twistOpen, WON, WON_ALONE, WON_SECOND } from "./save.ts"

export type Plan =
  | {
      readonly kind: "game"
      readonly who: AnimalId
      readonly twist: TwistId
      /** With no help, for the blossom or the gold ribbon that asks for it. */
      readonly bare?: true
      /** The animal begins, for the blossom that asks for that. */
      readonly second?: true
    }
  | { readonly kind: "puzzle"; readonly index: number }
  | { readonly kind: "daily" }
  | { readonly kind: "run" }

export type Now = {
  /** Today, as the daily puzzle's key. */
  readonly day: string
  /** The day's puzzle has been made and can be opened. */
  readonly daily: boolean
  /** An animal to leave be for now: it has just won twice running, or nobody did. */
  readonly apart?: AnimalId
}

const idOf = (i: number) => (ANIMALS[i] as { id: AnimalId }).id
const bitOf = (i: number) => 1 << i

/** Endings since the last win or puzzle solved: games not won, whoever they were with, and puzzles left. */
export const dry = (save: SaveData): number => /[lsq]*$/.exec(save.form)?.[0].length ?? 0
/** No more than half of the last games won. */
export function losing(save: SaveData): boolean {
  const games = [...save.form].filter((c) => c !== "p" && c !== "q").slice(-8)
  return games.length >= 4 && games.filter((c) => c === "w").length * 2 <= games.length
}
/** Something that is likely to go well comes next: two without a win, or one by a child who has been losing. After a win there is always something new. */
export const struggling = (save: SaveData): boolean => dry(save) >= 2 || (losing(save) && !save.form.endsWith("w"))
/** Whether Play may lead to a puzzle. Not for a while after one was left, and for longer if the last two were. */
export function puzzlesWelcome(save: SaveData): boolean {
  const last = save.form.lastIndexOf("q")
  if (last < 0) return true
  const two = /q[^p]*q[^p]*$/.test(save.form)
  return !two && save.form.length - 1 - last >= 6
}
/** The puzzle Play leads to: the first not solved that was not left lately. None, if they all were. */
export function puzzleNext(save: SaveData): number | null {
  const { puzzles } = save.left
  for (let i = 0; i < PACK.length; i++) if (save.solved[i] !== "1" && basketOpen(save, Math.floor(i / BASKET)) && !puzzles.includes(i)) return i
  const past = PACK.length + save.more
  return packSolved(save) === PACK.length && !puzzles.includes(past) ? past : null
}
/**
 * How sleepy an animal is for this child: the losses in a row to it, and no
 * more for one picked from the menu, who is met as it is. Where Play leads
 * (`led`), a little more for a child who has been losing to everybody; and
 * after three things that did not go well the easiest friend, and only that
 * one, can hardly keep its eyes open.
 */
export function easeOf(save: SaveData, who: AnimalId, led: boolean): number {
  const own = save.animals[who].r
  if (!led) return own
  const easiest = idOf(friends(save)[0] ?? 0)
  const drowsy = dry(save) >= 3 && who === easiest && (animalOf(who)?.mind.depth ?? 9) <= 1
  return own + (losing(save) ? 2 : 0) + (drowsy ? DROWSY : 0)
}
/** The animals this child usually beats, the easiest first; the first of all if there are none. */
export function friends(save: SaveData): number[] {
  const list = ANIMALS.flatMap((a, i) => {
    const { b, w, l, s } = save.animals[a.id]
    return b & WON && (w + 1) / (w + l + s + 2) >= 0.5 ? [i] : []
  })
  return list.length > 0 ? list : [0]
}

/** The strongest animal this child holds its own against. */
export function strength(save: SaveData): number {
  let at = 0
  for (const [i, a] of ANIMALS.entries()) {
    const t = save.animals[a.id]
    if (t.w > 0 && t.w >= t.l) at = i
  }
  return at
}

type Slot = "story" | "twist" | "puzzle" | "daily" | "run" | "plain" | "gold" | "friend"
/** While there are animals to meet, most games are with the next. */
const MEETING: readonly Slot[] = ["story", "puzzle", "story", "twist", "story", "daily", "story", "plain", "puzzle", "story", "twist", "run"]
/** And once all are beaten. */
const AFTER: readonly Slot[] = ["twist", "plain", "daily", "friend", "puzzle", "gold", "twist", "run", "friend", "plain", "puzzle", "gold"]

export function nextUp(save: SaveData, now: Now): Plan {
  const steps = stepsOf(save)
  const beatenOnes = ANIMALS.flatMap((a, i) => (save.animals[a.id].b & WON ? [i] : []))
  const next = ANIMALS.findIndex((a) => (save.animals[a.id].b & WON) === 0)
  const own = strength(save)
  const story: Plan | null = next >= 0 && idOf(next) !== now.apart ? { kind: "game", who: idOf(next), twist: "classic" } : null
  if (beatenOnes.length === 0) return { kind: "game", who: idOf(0), twist: "classic" }

  /** One of these animals: those the child can beat first, the strongest of them before the rest, and not the same one each time. */
  const near = (from: readonly number[]): number | null => {
    const list = from.filter((i) => idOf(i) !== now.apart)
    if (list.length === 0) return null
    const far = (i: number) => (i <= own ? own - i : (i - own) * 3)
    const sorted = [...list].sort((a, b) => far(a) - far(b)).slice(0, 3)
    return sorted[steps % sorted.length] as number
  }
  const open = TWISTS.filter((t) => t.id !== "classic" && twistOpen(save, t.id))
  /** In one of the twists, turn about, an animal whose bit is not yet in `has`. */
  const inTwist = (has: Record<TwistId, number>, bare: boolean): Plan | null => {
    for (let k = 0; k < open.length; k++) {
      const { id } = open[(steps + k) % open.length] as (typeof open)[number]
      const who = near(beatenOnes.filter((i) => (has[id] & bitOf(i)) === 0))
      if (who !== null) return { kind: "game", who: idOf(who), twist: id, ...(bare ? { bare: true as const } : {}) }
    }
    return null
  }

  /** A puzzle, the day's or the next, if they are welcome. */
  const day = (): Plan | null => (puzzlesWelcome(save) && now.daily && save.daily.date !== now.day && save.left.day !== now.day ? { kind: "daily" } : null)
  const puzzle = (): Plan | null => {
    const index = puzzlesWelcome(save) ? puzzleNext(save) : null
    return index === null ? null : { kind: "puzzle", index }
  }

  /** The easiest thing not yet had, with one of these: something new that is likely to go well. */
  const gentle = (from: readonly number[]): Plan | null => {
    const first1 = (packSolved(save) === 0 ? puzzle() : null) ?? (save.daily.days === 0 ? day() : null)
    if (first1) return first1
    for (const i of from) {
      const who = idOf(i)
      if (who === now.apart) continue
      const { b } = save.animals[who]
      const ribbon = open.find((t) => (save.twists[t.id] & bitOf(i)) === 0)
      if (ribbon) return { kind: "game", who, twist: ribbon.id }
      if ((b & WON_SECOND) === 0) return { kind: "game", who, twist: "classic", second: true }
      if ((b & WON_ALONE) === 0) return { kind: "game", who, twist: "classic", bare: true }
      const gold = open.find((t) => (save.alone[t.id] & bitOf(i)) === 0)
      if (gold) return { kind: "game", who, twist: gold.id, bare: true }
    }
    return null
  }
  // Nobody goes long without something going well: a friend, and if that was lost too, a puzzle; and if puzzles
  // are not for this child, the easiest animal there is, sleepier than ever.
  if (dry(save) >= 3) return day() ?? puzzle() ?? { kind: "game", who: idOf(friends(save)[0] ?? 0), twist: "classic" }
  if (struggling(save)) {
    const known = friends(save)
    const plan = gentle(known)
    // Something new with a friend while there is any, and then just the friend.
    if (plan) return plan
    const ways = [TWISTS[0] as (typeof TWISTS)[number], ...open]
    return { kind: "game", who: idOf(known[steps % known.length] as number), twist: ways[(steps * 5) % ways.length]?.id ?? "classic" }
  }
  // Just won, by a child who wins seldom: the next animal to meet, or the easiest thing still to be had, turn about.
  if (losing(save)) {
    const plan = story && steps % 2 === 0 ? story : gentle(beatenOnes)
    if (plan) return plan
  }
  if (now.apart) {
    const plan = gentle(beatenOnes)
    if (plan) return plan
  }

  // Something has opened and not been won yet: that first, but not over and over for a child who finds it hard.
  const untried = open.find((t) => save.twists[t.id] === 0)
  const first = near(beatenOnes.slice(0, 3))
  if (untried && first !== null && steps % 3 !== 2) return { kind: "game", who: idOf(first), twist: untried.id }
  if (runOpen(save) && save.run.runs === 0 && save.run.best === 0) return { kind: "run" }

  /** Somebody the child can beat, in any of the ways: for the pleasure of it, and the jars. */
  const friend = (): Plan => {
    const known = beatenOnes.filter((i) => i <= own && idOf(i) !== now.apart)
    const list = known.length > 0 ? known : beatenOnes
    const twist = [TWISTS[0] as (typeof TWISTS)[number], ...open][(steps * 5) % (open.length + 1)]?.id ?? "classic"
    return { kind: "game", who: idOf(list[steps % list.length] as number), twist }
  }

  const make: Record<Slot, () => Plan | null> = {
    story: () => story,
    twist: () => inTwist(save.twists, false),
    puzzle,
    daily: day,
    run: () => (runOpen(save) ? { kind: "run" } : null),
    // The blossoms still to be had: winning when they began, then winning with no help at all.
    plain: () => {
      const second = near(beatenOnes.filter((i) => (save.animals[idOf(i)].b & WON_SECOND) === 0))
      if (second !== null) return { kind: "game", who: idOf(second), twist: "classic", second: true }
      const alone = near(beatenOnes.filter((i) => (save.animals[idOf(i)].b & WON_ALONE) === 0))
      return alone === null ? null : { kind: "game", who: idOf(alone), twist: "classic", bare: true }
    },
    gold: () => inTwist(save.alone, true),
    friend,
  }
  const round = story ? MEETING : AFTER
  const slot = round[steps % round.length] as Slot
  // Nothing left of that kind: whatever comes next in the round, and at the last a friend.
  const from = round.indexOf(slot, steps % round.length)
  for (let k = 0; k < round.length; k++) {
    const kind = round[(from + k) % round.length] as Slot
    // The puzzles have no end: they stand in for nothing else.
    if (k > 0 && (kind === "puzzle" || kind === "run")) continue
    const plan = make[kind]()
    if (plan) return plan
  }
  return friend()
}

// ─── The big button on a card ────────────────────────────────────────────────

/** A game that has ended, as its card needs it. */
export type Ended = {
  readonly result: "won" | "lost" | "shared"
  readonly mode: "game" | "run"
  readonly who: AnimalId
  readonly twist: TwistId
  /** The drop that lost can come back out, and the turn it returns to is not lost already. */
  readonly backHelps: boolean
  /** Play led here, and not a choice in the menus. */
  readonly touring: boolean
  /** A way to play that has just opened. */
  readonly opened: TwistId | null
  readonly met: AnimalId | null
}

/** "again": the same animal once more. "back": the drop that lost comes back out. "on": the run goes on. */
export type Big = "again" | "back" | "on" | "new run" | Plan

export function bigButton(e: Ended, save: SaveData, now: Now): Big {
  if (e.mode === "run") return e.result !== "lost" ? "on" : e.touring ? nextUp(save, now) : "new run"
  if (e.result === "lost") {
    if (e.backHelps) return "back"
    if (e.opened && dry(save) < 3) return { kind: "game", who: idOf(friends(save)[0] ?? 0), twist: e.opened }
    // Twice in a row to one animal: something else for a while. It will be sleepier when they meet again.
    return e.touring && (save.animals[e.who].r % 2 === 0 || struggling(save)) ? nextUp(save, { ...now, apart: e.who }) : "again"
  }
  // What has just opened is played there and then, with somebody already beaten.
  if (e.opened) return { kind: "game", who: ANIMALS[Math.max(0, ANIMALS.findIndex((a) => a.id === e.who) - 1)]?.id ?? e.who, twist: e.opened }
  if (e.met) return { kind: "game", who: e.met, twist: "classic" }
  if (!e.touring) return "again"
  return nextUp(save, e.result === "shared" ? { ...now, apart: e.who } : now)
}
