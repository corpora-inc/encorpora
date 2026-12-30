// The eight rivals, from a duckling who gives frogs away to a very old koi.
// Each has its own way of thinking (what it cares about, how far it looks,
// how often its mind wanders) and its own pace. `tools/ladder.ts` plays them
// against each other and against simulated children; `bots.test.ts` keeps the
// order true.

import type { Board, Rules, Side } from "./rules.ts"
import type { Rng } from "./rng.ts"
import { PLAIN, type RootMove, Search, type Taste } from "./search.ts"

export type BotId = "dabble" | "dozer" | "zizz" | "nibble" | "mossback" | "tumble" | "duskwing" | "moonfin"

export type Bot = {
  readonly id: BotId
  readonly name: string
  /** What it is, and its manner, in a few words. */
  readonly what: string
  readonly depth: number
  readonly nodes: number
  /** Its scores blur by about this much, in hundredths of a frog. */
  readonly blur: number
  /** How often it moves without looking. */
  readonly slip: number
  /** How often it picks the move that is kindest to you. */
  readonly gift: number
  readonly taste: Taste
  /** How much oftener its mind wanders with each step it eases. */
  readonly yields: number
  /** The least it takes over a move, in seconds. */
  readonly pace: number
}

export const BOTS: readonly Bot[] = [
  { id: "dabble", name: "Dabble", what: "Duckling. Loves to splash.", depth: 2, nodes: 200, blur: 60, slip: 0.38, gift: 0.34, taste: PLAIN, yields: 0.05, pace: 0.55 },
  { id: "dozer", name: "Dozer", what: "Snail. Naps between moves.", depth: 1, nodes: 200, blur: 90, slip: 0.4, gift: 0.05, taste: { ...PLAIN, forward: 1 }, yields: 0.05, pace: 0.95 },
  { id: "zizz", name: "Zing", what: "Dragonfly. Races for a crown.", depth: 2, nodes: 400, blur: 60, slip: 0.24, gift: 0, taste: { crown: 220, forward: 14, guard: 0, middle: 0, swap: 0 }, yields: 0.075, pace: 0.3 },
  { id: "nibble", name: "Nibble", what: "Water vole. Never misses a snack.", depth: 3, nodes: 900, blur: 38, slip: 0.1, gift: 0, taste: { crown: 130, forward: 4, guard: 2, middle: 2, swap: 30 }, yields: 0.085, pace: 0.5 },
  { id: "mossback", name: "Mossback", what: "Turtle. Guards the bank.", depth: 4, nodes: 2500, blur: 20, slip: 0.02, gift: 0, taste: { crown: 140, forward: 1, guard: 20, middle: 5, swap: 14 }, yields: 0.08, pace: 0.9 },
  { id: "tumble", name: "Tumble", what: "Otter. Full of tricks.", depth: 6, nodes: 9000, blur: 12, slip: 0, gift: 0, taste: { crown: 150, forward: 5, guard: 7, middle: 8, swap: 4 }, yields: 0.085, pace: 0.45 },
  { id: "duskwing", name: "Duskwing", what: "Owl. Sees far in the dark.", depth: 9, nodes: 40_000, blur: 5, slip: 0, gift: 0, taste: PLAIN, yields: 0.085, pace: 0.7 },
  { id: "moonfin", name: "Moonfin", what: "Koi. Older than the pond.", depth: 24, nodes: 260_000, blur: 2, slip: 0, gift: 0, taste: { ...PLAIN, guard: 11 }, yields: 0.085, pace: 0.8 },
]

export const botOf = (id: string): Bot | null => BOTS.find((b) => b.id === id) ?? null
export const botRank = (id: string): number => BOTS.findIndex((b) => b.id === id)

const EVERY = 60_000

/** The most a rival eases, in steps: one or two for each loss (`stepsFor`), the first of them not felt, and one back for each win. */
export const EASE_MOST = 6
/** How far the sharpest still looks when it has eased all the way, in moves. */
const SHORT = 2

/**
 * How far a rival has come toward its most eased, after each step. The sharp
 * ones begin slowly: to a child who thinks, one stray move in twelve already
 * turns a wall into a pushover, so their first steps are small ones. A child
 * who loses to them by a lot goes up two steps at a time (`stepsFor`).
 */
const SLOWLY = [0, 0.3, 0.65, 1.1, 2, 3.8, 6] as const
export const softened = (bot: Bot, steps: number): number => {
  const at = Math.min(EASE_MOST, Math.max(0, Math.round(steps)))
  return sharp(bot) ? (SLOWLY[at] as number) : at
}
const sharp = (bot: Bot): boolean => bot.depth > 3
/** Between them at the end, of the frogs a side began with (five of twelve, three of six), a crown for half a frog more: what a child who moves by eye loses by, and one who looks ahead does not so often. */
export const HEAVY = 0.4
/** How many steps a loss counts for. `by`: that share (`Match.lostBy`), or null where frogs left are not what counts. */
export const stepsFor = (bot: Bot, by: number | null): number => (sharp(bot) && (by === null || by >= HEAVY) ? 2 : 1)

/**
 * How a rival plays a turned pond when it has forgotten that it is one: the
 * usual game, and hungry. It hops away every frog it can, and the child sees
 * what it is to lose them all, and wins.
 */
const hungry = (bot: Bot): Bot => ({ ...bot, depth: 2, nodes: 300, blur: 40, slip: 0.15, gift: 0 })

/** A bot's thinking about one move: `step` it between frames, then `choose`. */
export class Thought {
  readonly search: Search
  private readonly bot: Bot
  private readonly blur: number
  private readonly slip: number
  private readonly gift: number

  /**
   * `ease` (0 to `EASE_MOST`, see `softened`): a rival who has won a few in a row lets its mind wander a little more.
   * `forgets`: where losing every frog wins, it plays this move as if it did not (`forgetful` in tour.ts).
   */
  constructor(self: Bot, played: Rules, board: Board, side: Side, past: readonly string[], ease = 0, forgets = false) {
    const lapse = forgets && played.goal === "lose"
    const bot = lapse ? hungry(self) : self
    const rules: Rules = lapse ? { ...played, goal: "last" } : played
    this.bot = bot
    this.blur = bot.blur + ease * Math.min(8, bot.blur * 0.2)
    this.slip = Math.min(0.62, bot.slip + ease * bot.yields)
    // Losing every frog is a strange thing to be good at: the gentlest one gives more away there, and nobody eases by gifts alone.
    this.gift = Math.min(0.7, bot.gift + (bot.gift > 0.1 && rules.goal === "lose" ? 0.12 : 0) + ease * (bot.gift > 0 ? 0.05 : bot.yields * 0.35))
    const nodes = Math.max(120, Math.round(bot.nodes / (1 + ease * 0.25)))
    // And it looks less far, to two moves at the most eased: a far-sighted rival who only dozes now and then wins all the same.
    const depth = Math.round(bot.depth - Math.max(0, bot.depth - SHORT) * (Math.min(ease, EASE_MOST) / EASE_MOST))
    // A blurry bot weighs every move; a sharp one only those near the best.
    const margin = this.blur >= 20 ? EVERY : Math.round(this.blur * 3)
    this.search = new Search(rules, board, side, { depth, nodes, margin }, bot.taste, past)
  }

  /** Think about `n` more positions. True when it knows. */
  step(n: number): boolean {
    return this.search.step(n)
  }

  choose(rng: Rng): RootMove {
    const { roots } = this.search
    if (roots.length === 0) throw new Error(`${this.bot.name} has no move`)
    const roll = rng.next()
    if (roll < this.gift) return roots.reduce((a, r) => (r.score < a.score ? r : a))
    if (roll < this.gift + this.slip) return rng.pick(roots)
    let best = this.search.choice as RootMove
    let top = Number.NEGATIVE_INFINITY
    for (const r of roots) {
      if (!r.exact) continue
      const s = r.score + rng.normal() * this.blur
      if (s > top) {
        top = s
        best = r
      }
    }
    return best
  }
}
