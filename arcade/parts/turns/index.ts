// A match of two, one move at a time: whose move it is, moves made and taken
// back, an opponent that takes its time, and a match put down and picked up
// with nothing lost. No screen, no sound, no clock: `tick` is time, from the
// game's loop, so a pause stops the thinking with everything else.
//
//   `TurnRules`   what the game says of its own rules
//   `Match`       one match over them
//   `Opponent`    who plays the other side; `../search` makes one that thinks
//   `readMatch`   a match from a save, for `kept` in `../save`
//   `losses`, `afterMatch`, `easeOf`
//                 an opponent who eases for a child who keeps losing to it, and
//                 remembers tomorrow

import { type Rng, stream } from "../rng/index.ts"
import { type Field, field, readInt, readObject } from "../save/index.ts"

/** 0 moves first, by custom; `turn` has the last word. */
export type Side = 0 | 1
export type Result = Side | "draw"
export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0)

/**
 * The rules of a game. A state is never changed: `play` makes a new one, so a
 * take-back is the state before, and nothing can be left behind by it. A move
 * is a number or a short text, so a match is kept as the list of its moves.
 */
export type TurnRules<S, M extends number | string> = {
  /** The same seed, the same start: chance goes here and nowhere else. `about`: who begins, and which board, as the match was begun with. */
  readonly start: (seed: number, about?: MatchAbout) => S
  readonly turn: (s: S) => Side
  /** Every move there is; none only when it is over. A side with nothing to do passes: make that a move. */
  readonly moves: (s: S) => readonly M[]
  readonly play: (s: S, m: M) => S
  readonly over: (s: S) => Result | null
}

/** A mind at work on one move. */
export type Thinker<M> = {
  /** Think for about `ms` and no longer. True when the mind is made up. */
  readonly think: (ms: number, clock?: () => number) => boolean
  /** The move, now, with what has been thought so far. */
  readonly decide: () => M
  /** The move being weighed, for a character's eyes to follow. */
  readonly looking?: () => M
}
export type Opponent<S, M> = {
  /** Seconds it takes over a move at least, and how much more at most: the same wait each time is a machine's. */
  readonly pace: readonly [least: number, more: number]
  /** Seconds after which it plays what it has, however slow the device. */
  readonly patience: number
  /** `rng` is this move's own: the same match gives the same reply, today, tomorrow or after a take-back. */
  readonly mind: (s: S, about: { readonly rng: Rng; readonly ease: number }) => Thinker<M>
}

/** What a match is of, kept with it: rules made anew for each game would have to be kept beside it. */
export type MatchAbout = {
  /** Who begins, where it is not always the same side. */
  readonly begins?: Side
  /** Which board, garden or table: a short name of yours. */
  readonly board?: string
}
/** A match in a save. */
export type MatchData<M extends number | string> = MatchAbout & {
  readonly seed: number
  /** The child's side. */
  readonly side: Side
  /** How far the opponent eased when it began: it does not change under the child's hands. */
  readonly ease: number
  readonly moves: readonly M[]
  readonly undone: number
  readonly hints: number
}

export type MatchStart = MatchAbout & { readonly seed: number; readonly side: Side; readonly ease?: number }

export class Match<S, M extends number | string> {
  readonly seed: number
  readonly side: Side
  readonly ease: number
  readonly about: MatchAbout
  /** Moves taken back, and hints given: for a game that marks a win won alone. */
  undone = 0
  hints = 0
  private readonly rules: TurnRules<S, M>
  private readonly opponent: Opponent<S, M> | null
  /** Every state so far, the start first. */
  private readonly states: S[]
  private readonly log: M[] = []
  private mind: Thinker<M> | null = null
  private thought = 0
  private least = 0
  private advice: Thinker<M> | null = null

  /** `opponent`: `null` for two children at one screen. */
  constructor(rules: TurnRules<S, M>, opponent: Opponent<S, M> | null, start: MatchStart) {
    this.rules = rules
    this.opponent = opponent
    this.seed = start.seed >>> 0
    this.side = start.side
    this.ease = start.ease ?? 0
    this.about = aboutOf(start.begins, start.board)
    this.states = [rules.start(this.seed, this.about)]
  }

  /** Pick a match up. `null`: these moves cannot be played (a damaged save, or rules that have changed). */
  static from<S, M extends number | string>(rules: TurnRules<S, M>, opponent: Opponent<S, M> | null, data: MatchData<M>): Match<S, M> | null {
    const match = new Match(rules, opponent, data)
    for (const m of data.moves) if (!match.make(m)) return null
    match.undone = data.undone
    match.hints = data.hints
    return match
  }
  /** Put it down. Keep it after every move; it is small. */
  data(): MatchData<M> {
    const { seed, side, ease, undone, hints } = this
    return { seed, side, ease, ...this.about, moves: [...this.log], undone, hints }
  }

  get state(): S {
    return this.states.at(-1) as S
  }
  /** Every state so far, the start first: for what is told of a match when it is over. */
  get history(): readonly S[] {
    return this.states
  }
  get moves(): readonly M[] {
    return this.log
  }
  get over(): Result | null {
    return this.rules.over(this.state)
  }
  /** Whether the child is to move. */
  get mine(): boolean {
    return this.over === null && (this.opponent === null || this.rules.turn(this.state) === this.side)
  }
  /** Whether the opponent is thinking. */
  get theirs(): boolean {
    return this.over === null && !this.mine
  }
  get looking(): M | null {
    return this.mind?.looking?.() ?? null
  }

  /** The child's move. False when it is not theirs to make, or cannot be made: nothing has happened. */
  play(m: M): boolean {
    return this.mine && this.make(m)
  }
  private make(m: M): boolean {
    if (this.over !== null || !this.rules.moves(this.state).includes(m)) return false
    this.states.push(this.rules.play(this.state, m))
    this.log.push(m)
    this.still()
    return true
  }
  /** Whatever anyone was thinking was about the position before. */
  private still(): void {
    this.mind = null
    this.advice = null
  }

  /**
   * Time passes. On its turn the opponent thinks for at most `ms` of the frame
   * and, when it has made up its mind and taken its time, moves: the move is
   * returned, once. `null` otherwise.
   */
  tick(dt: number, ms: number, clock?: () => number): M | null {
    this.advice?.think(ms, clock)
    if (!this.theirs || !this.opponent) return null
    if (!this.mind) {
      const rng = stream(this.seed, `move ${this.log.length}`)
      const [least, more] = this.opponent.pace
      this.least = least + more * rng.next()
      this.thought = 0
      this.mind = this.opponent.mind(this.state, { rng, ease: this.ease })
    }
    this.thought += dt
    const ready = this.mind.think(ms, clock) || this.thought >= this.opponent.patience
    if (!ready || this.thought < this.least) return null
    const m = this.mind.decide()
    if (!this.make(m)) throw new Error(`turns: the opponent chose ${JSON.stringify(m)}, which cannot be played`)
    return m
  }

  // ─── Taking back ───────────────────────────────────────────────────────────

  /** How many moves come out to give the child their last turn again; 0 when they have not moved. */
  private get back(): number {
    for (let i = this.log.length - 1; i >= 0; i--) if (this.opponent === null || this.rules.turn(this.states[i] as S) === this.side) return this.log.length - i
    return 0
  }
  /** From a game that is over it takes back the move that lost: ask first whether yours allows that. */
  get canUndo(): boolean {
    return this.back > 0
  }
  /** The child's last turn again, with whatever was answered. How many moves came out. */
  undo(): number {
    const n = this.back
    if (n === 0) return 0
    this.states.length -= n
    this.log.length -= n
    this.undone += 1
    this.still()
    return n
  }

  // ─── A hint ────────────────────────────────────────────────────────────────

  /** Begin to look for a good move: `tick` thinks, `hinted` tells. `adviser` is `../search`'s `advise`. */
  askHint(adviser: (s: S) => Thinker<M>): void {
    if (this.mine && !this.advice) this.advice = adviser(this.state)
  }
  get hinting(): boolean {
    return this.advice !== null
  }
  /** The move, once, when it has been found. Any move or take-back lets a hint go. */
  hinted(): M | null {
    if (!this.advice?.think(0)) return null
    const m = this.advice.decide()
    this.advice = null
    this.hints += 1
    return m
  }
}

const aboutOf = (begins: unknown, board: unknown): MatchAbout => ({ ...(begins === 0 || begins === 1 ? { begins } : {}), ...(typeof board === "string" && board.length <= 40 ? { board } : {}) })

/** A match from a save, or `null`. Whether its moves can be played `Match.from` says. `boards`: the ones there are; a match on any other is `null`. */
export function readMatch<M extends number | string>(v: unknown, most = 400, boards: readonly string[] | null = null): MatchData<M> | null {
  const o = readObject(v)
  const moves = o?.["moves"]
  if (!o || !Array.isArray(moves) || moves.length > most) return null
  if (!moves.every((m) => (typeof m === "number" && Number.isFinite(m)) || (typeof m === "string" && m.length <= 24))) return null
  if (boards && !boards.includes(o["board"] as string)) return null
  return { ...aboutOf(o["begins"], o["board"]), seed: readInt(o["seed"], 0xffffffff), side: o["side"] === 1 ? 1 : 0, ease: readInt(o["ease"], EASE_MOST), moves: moves as M[], undone: readInt(o["undone"], 9999), hints: readInt(o["hints"], 9999) }
}

// ─── An opponent who eases ───────────────────────────────────────────────────

/** The most an opponent eases, in steps. */
export const EASE_MOST = 6

/**
 * Losses not yet won back, by opponent: a field of the save. Never "the
 * smaller of the two", which at load is always a new visit's nothing, and
 * tomorrow the wall is back.
 */
export const losses = (opponents: readonly string[]): Field<Record<string, number>> =>
  field<Record<string, number>>({
    empty: () => ({}),
    read: (v) => {
      const o = readObject(v)
      const out: Record<string, number> = {}
      for (const id of opponents) {
        const n = readInt(o?.[id], EASE_MOST + 1)
        if (n > 0) out[id] = n
      }
      return out
    },
    merge: (mine, theirs) => ({ ...theirs, ...mine }),
    // Each opponent by itself, and the count as it went where it was played.
    join: (base, mine, theirs) => Object.fromEntries(opponents.flatMap((id) => {
      const n = (mine[id] ?? 0) === (base[id] ?? 0) ? theirs[id] : mine[id]
      return n === undefined ? [] : [[id, n]]
    })),
  })
/** A match is over, `result` for the child: one more loss, or a win that takes back one step and not all. */
export function afterMatch(lost: Record<string, number>, opponent: string, result: "won" | "lost" | "draw"): void {
  const n = lost[opponent] ?? 0
  lost[opponent] = Math.max(0, Math.min(EASE_MOST + 1, n + (result === "lost" ? 1 : result === "won" ? -1 : 0)))
}
/** Steps to ease by, for the next match: none for a first loss, one for each after. Nobody says so on screen. */
export const easeOf = (lost: Readonly<Record<string, number>>, opponent: string): number => Math.max(0, Math.min(EASE_MOST, (lost[opponent] ?? 0) - 1))
