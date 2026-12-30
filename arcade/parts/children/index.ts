// The children every game's tests should play against. Two faults were in game
// after game, and no test had tried them: input with no thought in it did
// nearly as well as thinking, and the hint played the game for whoever waited.
//
//   `Play`          one game under way, as a child meets it: what can be done
//                   now, and doing it. Turns, a puzzle or an action game
//   `playChildren`  all of them, over many seeds: a table
//   `thinkingPays`, `hintDoesNotPlay`, `firstIsKind`
//                   one line each in your test; they throw, with the table
//   `ofMatch`       a `Match` (../turns) as a `Play`
//   `mindOf`        one child's way of choosing, for a career
//   `childTable`    the table for the game's README
//
// These are not children. They say what a game rewards, and nothing about
// whether anyone likes it.

import { type Rng, stream } from "../rng/index.ts"
import type { Match, TurnRules } from "../turns/index.ts"

/** How it ended, or how it stands. Each is an average in the table. */
export type Outcome = {
  /** 1 won, 0 not, 0.5 a draw. */
  readonly wins: number
  /** How far, 0 to 1: of the board, of the way. */
  readonly progress: number
  /** What it brought, in the game's own count: stars, coins. */
  readonly rewards: number
}
export type Measure = keyof Outcome

/**
 * One game under way. `M` is whatever a child does at once: a card, a stroke
 * over five squares, what the thumb holds for one step of the clock.
 */
export type Play<M> = {
  /** All that can be done now, in the order the keys come to it: the first is what Enter alone does. None: it is over. */
  readonly moves: () => readonly M[]
  /** Do it, and let all that follows happen, up to the child's next choice: the other side's move, one step of the clock. */
  readonly play: (m: M) => void
  readonly outcome: () => Outcome
  /** What a child who thinks would do: by what can be seen, and not the answer. */
  readonly think?: (rng: Rng) => M
  /**
   * What the game would show a child who takes all the help there is: presses
   * the button, or waits for the hand. `null`: no help now. Ask through the
   * game's own budget (`Hints` in ../search), so that it runs out here too.
   */
  readonly hint?: () => M | null
}

/** Holds one option for the whole game: "holds 0" is the first. */
export type Holder = `holds ${number}`
export type ChildName = "tapper" | "key-holder" | "sweeper" | "hint-taker" | "careless" | "careful" | Holder
/** Any of them, or one of your own for the cheapest trick you can think of. */
export type Mind<M> = (play: Play<M>) => M

/** How often the careless child thinks. The rest of the time the hand goes anywhere. */
const CARE = 0.55

const thought = <M>(play: Play<M>, rng: Rng): M => {
  if (!play.think) throw new Error("children: this one thinks, and the game's `Play` has no `think`")
  return play.think(rng)
}
/**
 * One child's way of choosing, for one game. `hold`: steps a hand with no
 * thought in it keeps to one thing, where a clock steps the game: no thumb
 * changes its mind sixty times a second. 1 where the child is waited for.
 */
export function mindOf<M>(child: ChildName, rng: Rng, hold = 1): Mind<M> {
  if (!Number.isInteger(hold) || hold < 1) throw new Error(`children: a hand cannot hold for ${hold} steps`)
  let step = 0
  let at = 0
  let thinks = false
  /** True when the hand may change. */
  const fresh = () => step++ % hold === 0
  const option = (moves: readonly M[], i: number) => moves[i % moves.length] as M
  const wander = (moves: readonly M[], now: boolean) => {
    if (now) at = rng.int(moves.length)
    return option(moves, at)
  }
  switch (child) {
    case "tapper":
      return (p) => wander(p.moves(), fresh())
    case "key-holder":
      return (p) => option(p.moves(), 0)
    case "sweeper":
      return (p) => option(p.moves(), fresh() ? at++ : at - 1)
    case "hint-taker":
      // With no help, it does not begin to think.
      return (p) => {
        const now = fresh()
        return p.hint?.() ?? wander(p.moves(), now)
      }
    case "careless":
      return (p) => {
        const now = fresh()
        if (now) thinks = rng.chance(CARE)
        return thinks ? thought(p, rng) : wander(p.moves(), now)
      }
    case "careful":
      return (p) => thought(p, rng)
    default: {
      const i = Number(child.slice("holds ".length))
      return (p) => option(p.moves(), i)
    }
  }
}

export type Row = Outcome & {
  readonly child: string
  /** No thought in it: what thinking must beat. */
  readonly mindless: boolean
  /** Games that never came to an end, as a share. */
  readonly stuck: number
  /** Things done in a game. */
  readonly moves: number
}
export type Table = { readonly name: string; readonly games: number; readonly rows: readonly Row[] }

export type ChildrenSpec<M> = {
  /** What is played, for the table: "The Stump, a fresh owl". */
  readonly name: string
  /** Seeds 1 to this. The same ones for every child. */
  readonly games: number
  /** A new game. Everything in it comes from the seed. */
  readonly start: (seed: number) => Play<M>
  /** A game stepped by a clock: how many steps a hand with no thought keeps to one thing (about a fifth of a second). Each option is then held for a whole game too. */
  readonly hold?: number
  /** Things done before a game counts as stuck. */
  readonly most: number
  /** Your own cheap tricks: they count as mindless. */
  readonly tricks?: Readonly<Record<string, (rng: Rng) => Mind<M>>>
}

/** Every child, the same games. The careless and the careful one if the game can `think`; the hint-taker if it has a `hint`. */
export function playChildren<M>(spec: ChildrenSpec<M>): Table {
  const { name, games, start, hold = 1, most, tricks = {} } = spec
  if (!Number.isInteger(games) || games < 1) throw new Error(`children: ${games} games`)
  const first = start(1)
  const options = first.moves().length
  if (options === 0) throw new Error(`children: "${name}" is over before it begins`)
  const mindless: readonly ChildName[] = ["tapper", "key-holder", "sweeper", ...(spec.hold !== undefined ? Array.from({ length: options - 1 }, (_, i): Holder => `holds ${i + 1}`) : [])]
  const others: readonly ChildName[] = [...(first.hint ? ["hint-taker" as const] : []), ...(first.think ? ["careless" as const, "careful" as const] : [])]
  const run = (child: string, idle: boolean, mind: (rng: Rng) => Mind<M>): Row => {
    const sum = { wins: 0, progress: 0, rewards: 0, stuck: 0, moves: 0 }
    for (let seed = 1; seed <= games; seed++) {
      const play = start(seed)
      const choose = mind(stream(seed, `child ${child}`))
      let n = 0
      for (let can = play.moves(); can.length > 0 && n < most; can = play.moves(), n++) {
        const m = choose(play)
        // Something that is made anew each time (a list of squares) is the same move if it says the same.
        if (!can.includes(m) && !can.some((c) => JSON.stringify(c) === JSON.stringify(m))) throw new Error(`children: the ${child} chose ${JSON.stringify(m)}, which "${name}" does not allow`)
        play.play(m)
      }
      const o = play.outcome()
      sum.wins += o.wins
      sum.progress += o.progress
      sum.rewards += o.rewards
      sum.moves += n
      if (play.moves().length > 0) sum.stuck += 1
    }
    return { child, mindless: idle, wins: sum.wins / games, progress: sum.progress / games, rewards: sum.rewards / games, stuck: sum.stuck / games, moves: sum.moves / games }
  }
  return {
    name,
    games,
    rows: [
      ...mindless.map((c) => run(c, true, (rng) => mindOf(c, rng, hold))),
      ...Object.entries(tricks).map(([c, mind]) => run(c, true, mind)),
      ...others.map((c) => run(c, false, (rng) => mindOf(c, rng, hold))),
    ],
  }
}

// ─── What must be so ─────────────────────────────────────────────────────────

const fail = (table: Table, what: string): never => {
  throw new Error(`${table.name}: ${what}\n\n${childTable(table)}`)
}
const rowOf = (table: Table, child: ChildName): Row => table.rows.find((r) => r.child === child) ?? fail(table, `no ${child} played: give the game's \`Play\` a \`${child === "hint-taker" ? "hint" : "think"}\``)
const say = (n: number) => String(Math.round(n * 100) / 100)

/**
 * The careful child does better than the best of the mindless by `by`, and even
 * the careless one does better than all of them. Never lower `by` to pass:
 * change what the game rewards.
 */
export function thinkingPays(table: Table, { by, measure }: { readonly by: number; readonly measure: Measure }): void {
  if (!(by > 0)) throw new Error("children: thinking must pay something: `by` is more than 0")
  // With fewer, chance alone moves the table by about as much.
  if (measure !== "rewards" && table.games * by * by < 0.999) throw new Error(`children: ${table.games} games cannot show a difference of ${by}: play ${Math.ceil(1 / (by * by))}`)
  const careful = rowOf(table, "careful")
  const careless = rowOf(table, "careless")
  const best = table.rows.filter((r) => r.mindless).reduce((a, b) => (b[measure] > a[measure] ? b : a))
  if (careful[measure] - best[measure] < by) fail(table, `thinking does not pay. The careful child has ${measure} ${say(careful[measure])}, and the ${best.child}, with no thought at all, ${say(best[measure])}: less than ${by} between them`)
  if (careless[measure] <= best[measure]) fail(table, `the ${best.child}, with no thought at all, has ${measure} ${say(best[measure])}, and a careless child who is learning ${say(careless[measure])}`)
  if (careful.stuck > 0) fail(table, `the careful child never came to the end of ${say(careful.stuck * 100)} games in 100`)
}
/** Whoever takes every hint there is, and thinks of nothing, does not do better than the careful child; `below`: does worse by this much. */
export function hintDoesNotPlay(table: Table, { below, measure }: { readonly below: number; readonly measure: Measure }): void {
  if (!(below >= 0)) throw new Error("children: `below` is 0 or more")
  const taker = rowOf(table, "hint-taker")
  const careful = rowOf(table, "careful")
  if (taker[measure] > careful[measure] - below) fail(table, `the hint plays the game. Whoever takes every hint has ${measure} ${say(taker[measure])}, and the careful child ${say(careful[measure])}`)
}
/** For the first stage: a careless child gets at least this. */
export function firstIsKind(table: Table, { least, measure }: { readonly least: number; readonly measure: Measure }): void {
  const careless = rowOf(table, "careless")
  if (careless[measure] < least) fail(table, `too hard to begin with. A careless child has ${measure} ${say(careless[measure])}, and should have ${least}`)
}

/** Markdown, for the README. */
export function childTable(table: Table): string {
  const row = (cells: readonly string[]) => `| ${cells.join(" | ")} |`
  return [
    row([`${table.name}, ${table.games} games`, "Wins", "Progress", "Rewards", "Moves", "Never ended"]),
    row(["---", "---", "---", "---", "---", "---"]),
    ...table.rows.map((r) => row([r.child, `${Math.round(r.wins * 100)}%`, `${Math.round(r.progress * 100)}%`, say(r.rewards), say(r.moves), `${Math.round(r.stuck * 100)}%`])),
  ].join("\n")
}

// ─── A match ─────────────────────────────────────────────────────────────────

/** A `Match` as a `Play`: the opponent answers at once. `rewards`: what the result card gives; a win is 1 if left out. */
export function ofMatch<S, M extends number | string>(
  rules: TurnRules<S, M>,
  match: Match<S, M>,
  about: { readonly think?: (s: S, rng: Rng) => M; readonly hint?: (s: S) => M | null; readonly rewards?: (match: Match<S, M>) => number } = {},
): Play<M> {
  const { think, hint, rewards } = about
  const answer = () => {
    for (let n = 0; match.theirs; n++) {
      if (n > 10_000) throw new Error("children: the opponent never moves")
      match.tick(1, 1000)
    }
  }
  // It may be the other side that begins.
  answer()
  return {
    moves: () => (match.over === null ? rules.moves(match.state) : []),
    play: (m) => {
      if (!match.play(m)) throw new Error(`children: ${JSON.stringify(m)} cannot be played`)
      answer()
    },
    outcome: () => {
      const wins = match.over === "draw" ? 0.5 : match.over === match.side ? 1 : 0
      return { wins, progress: match.over === null ? 0 : 1, rewards: rewards ? rewards(match) : wins }
    },
    ...(think ? { think: (rng: Rng) => think(match.state, rng) } : {}),
    ...(hint ? { hint: () => hint(match.state) } : {}),
  }
}
