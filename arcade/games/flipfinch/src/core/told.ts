// One true thing the child did in a match, for its card: a match that was not
// won had something in it too. Each is said only where it is so.

import type { Side } from "../../../../parts/turns/index.ts"
import { birdOf, type State } from "./board.ts"

export type Told = {
  readonly kind: "found" | "many" | "ways" | "corner" | "nest" | "ahead" | "shut" | "all"
  /** After "You". */
  readonly say: string
  /** The tower as it stood then. */
  readonly at: State
}

/** All there is to tell, the rarer first. The last is always there, if the child landed at all. */
export function tellings(states: readonly State[], side: Side): readonly Told[] {
  const end = states.at(-1)
  if (!end) return []
  const other: Side = side === 0 ? 1 : 0
  const mine = states.filter((s) => s.last?.side === side)
  const most = (worth: (s: State) => number) => mine.reduce<State | null>((best, s) => (best === null || worth(s) > worth(best) ? s : best), null)
  const lead = (s: State) => s.counts[side] - s.counts[other]
  const out: Told[] = []

  const shut = mine.find((s) => s.passed && s.turn === side)
  if (shut) out.push({ kind: "shut", say: "left them nowhere to land", at: shut })
  const ways = most((s) => s.last?.ways ?? 0)
  if (ways?.last && ways.last.ways >= 2) out.push({ kind: "ways", say: `turned birds ${ways.last.ways} ways at once`, at: ways })
  // Only what the child came by: a riddle, or a tower with guests, begins with birds already at home.
  const start = states[0] as State
  const held = end.board.perches.filter((c) => end.board.safe[c] && end.cells[c] === birdOf(side) && start.cells[c] !== birdOf(side))
  const nests = held.filter((c) => end.board.nest[c])
  if (nests.length > 0) out.push({ kind: "nest", say: nests.length === 1 ? "took a nest" : `took ${nests.length} nests`, at: end })
  else if (held.length > 0) out.push({ kind: "corner", say: held.length === 1 ? "took a safe corner" : `took ${held.length} safe corners`, at: end })
  const many = most((s) => s.last?.turned.length ?? 0)
  if (many?.last && many.last.turned.length >= 3) out.push({ kind: "many", say: `turned ${many.last.turned.length} at once`, at: many })
  const ahead = most(lead)
  if (ahead && lead(ahead) >= 3 && lead(ahead) > lead(start)) out.push({ kind: "ahead", say: `were ${lead(ahead)} birds ahead`, at: ahead })
  const all = mine.reduce((n, s) => n + (s.last?.turned.length ?? 0), 0)
  const last = mine.at(-1)
  if (last) out.push({ kind: "all", say: all === 1 ? "turned a bird" : `turned ${all} birds in all`, at: last })
  return out
}
/** One of them; `n` (matches played) goes round, so that one card is not like the last. */
export function toldOf(states: readonly State[], side: Side, n: number): Told | null {
  const all = tellings(states, side)
  // "In all" is for a match with nothing else to tell.
  const from = all.length > 1 ? all.slice(0, -1) : all
  return from[n % Math.max(1, from.length)] ?? null
}
