// Upstream: a run of short games, bend after bend, each against a rival a
// little further up the river and with a turn of its own. It goes on until a
// game is lost. The seed and the bend decide everything.

import { BOTS, type Bot, EASE_MOST } from "./bots.ts"
import { kindOf } from "./kinds.ts"
import { type Board, type Rules, startBoard } from "./rules.ts"
import { hashSeed, Rng } from "./rng.ts"

export type Twist = "plain" | "friend" | "crowned" | "rocks" | "leaps" | "dash" | "few"

export type Bend = {
  readonly n: number
  readonly bot: Bot
  readonly twist: Twist
  /** What is different here, in a few words. */
  readonly text: string
  readonly rules: Rules
  readonly start: Board
}

export const TEXT: Record<Twist, string> = {
  plain: "Six frogs each",
  friend: "You start with a crown",
  crowned: "The rival starts with a crown",
  rocks: "Rocks in the middle",
  leaps: "Crowns glide, hops go back",
  dash: "First crown wins",
  few: "Four frogs each",
}

/** The bends each rival waits at: up to and including this one. */
const UNTIL = [1, 3, 5, 7, 9, 12, 16]

/** How much the rival eases at a bend lost this many times in a row: sooner than on the ponds, for the river does not go round it. */
export const bendEase = (lost: number): number => (lost > 0 ? Math.min(EASE_MOST, lost + 1) : 0)
/** Friends who come along to a bend lost twice, and four times. */
export const friendsAt = (lost: number): number => (lost >= 4 ? 2 : lost >= 2 ? 1 : 0)

/** `friends`: so many of the child's frogs begin with a crown; or, where the first crown wins and a crown is no help, so many toads stay at home. */
export function bendAt(seed: number, n: number, friends = 0): Bend {
  const at = UNTIL.findIndex((u) => n <= u)
  const bot = BOTS[at < 0 ? BOTS.length - 1 : at] as Bot
  // Each bend differs from the one before it.
  let twist: Twist = "plain"
  for (let k = 2; k <= n; k++) {
    const next = pickTwist(seed, k)
    twist = next === twist ? (next === "rocks" ? "few" : "rocks") : next
  }
  // Against the sharpest, a crown to start with keeps the river open.
  if (n > 16 && n <= 24 && n % 2 === 0) twist = "friend"
  const base = (kindOf("little") as { rules: Rules }).rules
  const rules: Rules =
    twist === "rocks" ? { ...base, rocks: [7, 10] } : twist === "leaps" ? { ...base, back: true, fly: true } : twist === "dash" ? { ...base, goal: "crown" } : base
  const start = startBoard(rules)
  const last = start.length - 1
  if (twist === "friend") start[last - 1] = 2
  if (twist === "crowned") start[1] = -2
  if (twist === "few") for (const i of [0, 2]) start[i] = start[last - i] = 0
  if (twist === "dash") for (let i = 0; i < friends; i++) start[3 + i * 2] = 0
  else for (const pad of [last - 1, last - 3].slice(0, friends)) if (start[pad]) start[pad] = 2
  // On the four-frog bend the second of those pads is bare.
  if (twist === "few" && friends > 1) start[last - 3] = 2
  return { n, bot, twist, text: TEXT[twist], rules, start }
}

function pickTwist(seed: number, n: number): Twist {
  const rng = new Rng(hashSeed(`twist ${seed} ${n}`))
  const list: Twist[] = n < 4 ? ["friend", "rocks", "few", "dash"] : ["plain", "friend", "crowned", "rocks", "leaps", "dash", "few"]
  return rng.pick(list)
}
