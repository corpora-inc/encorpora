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
export function tellOf(deeds: readonly Deed[], told: readonly string[]): Deed | null {
  const when = (d: Deed) => told.lastIndexOf(d.is)
  return deeds.reduce<Deed | null>((best, d) => (best === null || when(d) < when(best) ? d : best), null)
}

/**
 * What an owl asks for once it has given all three keepsakes: a new way to play
 * its table, and a keepsake turns to gold. Each comes to a child who sets out for
 * it in the plainest way more often than not, won or lost; and seldom to one who
 * only presses Enter (`wishes.test.ts`).
 *
 * `run`: `n` of a kind on turns running. `lay`: `n` of a suit in the round,
 * however they go. `wake`: an eight, laid to call that suit. `each`: one of every
 * suit. `lit`: cards the lantern is on.
 */
export type Wish =
  | { readonly is: "run"; readonly kind: Habit; readonly n: 2 | 3 | 4 }
  | { readonly is: "lay"; readonly suit: number; readonly n: 3 }
  | { readonly is: "wake"; readonly suit: number; readonly n: 1 }
  | { readonly is: "each"; readonly n: 4 }
  | { readonly is: "lit"; readonly n: 4 }
const [ACORN, FEATHER, MUSHROOM] = [1, 2, 3]
const two = (suit: number): Wish => ({ is: "run", kind: { is: "suit", suit }, n: 2 })
const three = (suit: number): Wish => ({ is: "lay", suit, n: 3 })
const wake = (suit: number): Wish => ({ is: "wake", suit, n: 1 })
const EACH: Wish = { is: "each", n: 4 }
/** Only at the Bandstand, whose owl asks for it. */
const LIT: Wish = { is: "lit", n: 4 }
/** Four turns, each on the same suit, or three where rounds are quick; and three, each on a new one. */
const SAME: Wish = { is: "run", kind: { is: "steady" }, n: 4 }
const STAY: Wish = { is: "run", kind: { is: "steady" }, n: 3 }
const NEW: Wish = { is: "run", kind: { is: "restless" }, n: 3 }
/** By owl, as in `places.ts`: three each, and no two owls ask the same three. */
export const WISHES: readonly (readonly [Wish, Wish, Wish])[] = [
  [two(MUSHROOM), wake(FEATHER), NEW],
  [three(FEATHER), wake(MUSHROOM), NEW],
  [three(MUSHROOM), EACH, two(FEATHER)],
  [NEW, wake(ACORN), three(FEATHER)],
  [two(FEATHER), wake(ACORN), three(MUSHROOM)],
  [three(ACORN), EACH, wake(MUSHROOM)],
  [STAY, two(MUSHROOM), wake(FEATHER)],
  [three(ACORN), STAY, wake(MUSHROOM)],
  [NEW, two(FEATHER), wake(ACORN)],
  [EACH, three(MUSHROOM), NEW],
  [LIT, wake(FEATHER), two(MUSHROOM)],
  [SAME, EACH, wake(ACORN)],
]
/** The suits laid toward a wish so far, `n` of them at the most. Once it is done it stays done. An eight counts as the suit it names. */
export function toward(wish: Wish, states: readonly State[]): number[] {
  let got: number[] = []
  for (const { before, e } of laysOf(states, 0)) {
    const suit = e.named ?? DECK.suitOf(e.card)
    const all = [suit, ...[...e.mates, ...e.flock].map(DECK.suitOf)]
    switch (wish.is) {
      case "run":
        got = isOwn(wish.kind, { table: before.table, top: topOf(before), suit: before.suit }, e.card, e.named) ? [...got, suit] : []
        break
      case "lay":
        got.push(...all.filter((x) => x === wish.suit))
        break
      case "wake":
        if (isOwl(e.card) && suit === wish.suit) got.push(suit)
        break
      case "each":
        // The suit on top, that everyone sees; not what flew under it.
        if (!got.includes(suit)) got.push(suit)
        break
      case "lit":
        if (suit === before.lit) got.push(suit)
        break
    }
    if (got.length >= wish.n) return got.slice(0, wish.n)
  }
  return got
}
export const granted = (wish: Wish, states: readonly State[]): boolean => toward(wish, states).length >= wish.n
