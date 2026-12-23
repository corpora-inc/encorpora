// What the child did in a round, told from its moves and nothing else: the one
// picture on the card after it, and an owl's wish. Every word of either rests
// on what is counted here.

import { type Habit, isOwn } from "./mind.ts"
import type { Round } from "./round.ts"
import { DECK, type Happened, isOwl, type State, topOf, winner } from "./rules.ts"

type Laid = Extract<Happened, { what: "lay" }>
/** Each card a seat laid, with the table as it was before. */
type Lay = { readonly before: State; readonly after: State; readonly e: Laid }
const laysOf = (states: readonly State[], seat: number): Lay[] =>
  states.flatMap((after, i) => {
    const before = states[i - 1]
    if (!before) return []
    return after.happened.filter((e): e is Laid => e.what === "lay" && e.seat === seat).map((e) => ({ before, after, e }))
  })
const sizeOf = ({ e }: Lay): number => 1 + e.mates.length + e.flock.length
/** Whoever was down to one card before anyone else; `null`: nobody has been. */
export const firstToOne = (states: readonly State[]): number | null => {
  for (const s of states) {
    const seat = s.hands.findIndex((h) => h.length === 1)
    if (seat >= 0) return seat
  }
  return null
}

export type Deed = { readonly is: "many" | "laid" | "back" | "change"; readonly n: number } | { readonly is: "owl" | "one" | "snow" | "sent" | "nap" | "none" | "woke" }
/** Everything true that could be told of the child's round, the rarest first. Empty: one card was laid, or none. */
export function deedsOf(round: Round): Deed[] {
  const states = round.history
  const lays = laysOf(states, 0)
  const last = lays.at(-1)
  if (!last) return []
  const most = Math.max(...lays.map(sizeOf))
  const all = lays.reduce((n, l) => n + sizeOf(l), 0)
  const out = winner(round.state) === 0 && round.state.hands[0]?.length === 0
  const held = Math.max(...states.map((s) => s.hands[0]?.length ?? 0))
  const changed = lays.filter((l) => l.after.suit !== l.before.suit).length
  const did = (what: (e: Happened) => boolean) => lays.some((l) => l.after.happened.some(what))
  const list: (Deed | false)[] = [
    most >= 3 && { is: "many", n: most },
    out && isOwl(last.e.card) && { is: "owl" },
    out && held >= 8 && { is: "back", n: held },
    did((e) => e.what === "ball" && e.seat > 0) && { is: "snow" },
    did((e) => e.what === "take" && e.gift && e.seat > 0 && e.cards.length === 2) && { is: "sent" },
    did((e) => e.what === "nap" && e.seat > 0) && { is: "nap" },
    lays.length >= 3 && !states.some((s) => s.happened.some((e) => e.what === "take" && e.seat === 0)) && { is: "none" },
    changed >= 3 && { is: "change", n: changed },
    most === 2 && { is: "many", n: 2 },
    lays.some((l) => isOwl(l.e.card)) && { is: "woke" },
    firstToOne(states) === 0 && { is: "one" },
    all > 1 && { is: "laid", n: all },
  ]
  return list.filter((d) => d !== false)
}
/** Which of them to tell: one not told yet, the rarest; or the one told longest ago. `told`: the kinds told so far, the last at the end. */
export function tellOf(deeds: readonly Deed[], told: readonly Deed["is"][]): Deed | null {
  const when = (d: Deed) => told.lastIndexOf(d.is)
  return deeds.reduce<Deed | null>((best, d) => (best === null || when(d) < when(best) ? d : best), null)
}

/**
 * What an owl asks for once it has given all three keepsakes: a new way to play
 * its table, and a keepsake turns to gold. `end`: finish on a card of a kind.
 * `run`: lay three of a kind on three turns running. `eight`: keep an eight to
 * the last. Each needs a plan: whoever lays what comes gets it less than half as
 * often as whoever sets out to (`wishes.test.ts`).
 */
export type Wish = { readonly is: "end" | "run"; readonly kind: Habit } | { readonly is: "eight" }
export const RUN = 3
const suit = (n: number): Habit => ({ is: "suit", suit: n })
const [MOON, ACORN, FEATHER, MUSHROOM] = [suit(0), suit(1), suit(2), suit(3)]
const SMALL: Habit = { is: "small" }
const EVEN: Habit = { is: "even" }
const BIG: Habit = { is: "big" }
const TRICK: Habit = { is: "show" }
const NEW: Habit = { is: "restless" }
const SAME: Habit = { is: "steady" }
const end = (kind: Habit): Wish => ({ is: "end", kind })
const run = (kind: Habit): Wish => ({ is: "run", kind })
/** By owl, as in `places.ts`: three each, and no two owls ask the same. */
export const WISHES: readonly (readonly [Wish, Wish, Wish])[] = [
  [end(SMALL), run(NEW), run(MUSHROOM)],
  [end(EVEN), run(ACORN), run(FEATHER)],
  [run(MUSHROOM), run(SAME), end(TRICK)],
  [end(MOON), run(NEW), run(ACORN)],
  [run(FEATHER), end(MUSHROOM), end(EVEN)],
  [end(BIG), run(ACORN), end(TRICK)],
  [end(FEATHER), run(NEW), end(SMALL)],
  [run(ACORN), end(ACORN), run(SAME)],
  [end(ACORN), end(SMALL), run(NEW)],
  [run(NEW), end(MUSHROOM), run(FEATHER)],
  [end(TRICK), end(MOON), { is: "eight" }],
  [run(MUSHROOM), run(NEW), run(FEATHER)],
]
/** Whether this lay is of the kind asked for. */
const ofKind = (kind: Habit, { before, e }: Lay): boolean => isOwn(kind, { table: before.table, top: topOf(before), suit: before.suit }, e.card, e.named)
/** Kinds that are of the suit: an eight counts as the one it names, which is a way to a run. For a number it neither counts nor breaks one. */
const BY_SUIT: readonly Habit["is"][] = ["suit", "steady", "restless"]
/** How far along a run is, 0 to 3. Once done it stays done. */
export function runOf(kind: Habit, states: readonly State[]): number {
  let n = 0
  for (const l of laysOf(states, 0)) {
    if (isOwl(l.e.card) && !BY_SUIT.includes(kind.is)) continue
    n = ofKind(kind, l) ? n + 1 : 0
    if (n >= RUN) return RUN
  }
  return n
}
export function granted(wish: Wish, states: readonly State[]): boolean {
  if (wish.is === "run") return runOf(wish.kind, states) >= RUN
  const last = laysOf(states, 0).at(-1)
  if (!last || states.at(-1)?.hands[0]?.length !== 0) return false
  return wish.is === "eight" ? DECK.rankOf(last.e.card) === 8 : !isOwl(last.e.card) && ofKind(wish.kind, last)
}
