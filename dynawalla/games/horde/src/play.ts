/**
 * The arcade mode: what DEEPSWARM needs from a host where play is a metered
 * round and every problem belongs to the host.
 *
 * Under Dynawalla the game draws the arithmetic itself (the CORE's orbs, the
 * sealed card's sum, the RIFT) from questions the host hands it through
 * `Host.next`. Under this mode it never shows or grades a problem:
 *
 *   - the CORE is a power-up you swim into;
 *   - the sealed card is an OFFER: choosing it asks the host for a problem
 *     (`offer("chest")`), and only a right answer opens it. Where the host has
 *     no problem to give, the card is one you can CARRY, and it opens on its
 *     own as the run goes on;
 *   - falling offers one revive a run (`offer("revive")`); diving again from
 *     the start is always free;
 *   - a run is a round, and the host's clock can warn, give a grace, and end
 *     play.
 *
 * `arcade/games/deepswarm` adapts the arcade kit to this. Nothing here knows
 * the kit, and Dynawalla never constructs one, so its pack is untouched.
 */
import type { Band } from "./core/band.ts"
import type { Progress } from "./game/progress.ts"
import type { Insets } from "./shell.ts"

export type Scheme = "light" | "dark"

export type PlaySettings = {
  readonly sound: boolean
  readonly reducedMotion: boolean
  readonly scheme: Scheme
  /** The safe insets, from the host: never `env()`, which is zero in a frame. */
  readonly insets: Insets
  /**
   * The host's stress setting: the late game's water, at once, for a frame-rate
   * check. Never true for a child's run. Absent is false.
   */
  readonly stress?: boolean
  /** The acceptance check asks the game to play itself, as a middling child would. */
  readonly pilot?: boolean
  /**
   * The host shows the time left in its own bar, so the game draws no play
   * clock of its own. Absent is false.
   */
  readonly hostClock?: boolean
}

export type OfferReason = "chest" | "revive"

export type Offered = {
  /** `opened`: answered right. `shut`: answered wrong. */
  readonly outcome: "opened" | "shut" | "declined" | "unavailable"
  /** Seconds the host added to the play clock for the right answer. */
  readonly secondsAdded: number
}

export type PlayClock = {
  /** Seconds of play left, or `null` when play is not metered. */
  readonly remaining: number | null
  /** Time ran out during a round; the round may finish, briefly. */
  readonly grace: boolean
}

export type RunEnding = "fell" | "time-up"

export type PlayReport =
  | { readonly name: "run-ended"; readonly seconds: number; readonly level: number; readonly slain: number; readonly ending: RunEnding }
  | {
      readonly name: "seal"
      readonly kind: "chest" | "revive" | "carry"
      readonly step: "offered" | "opened" | "shut" | "declined" | "unavailable" | "kept" | "ripened"
    }

export type PlayEvents = {
  readonly settings: PlaySettings
  /** Stop every motion and sound now. */
  readonly pause: undefined
  readonly resume: undefined
  readonly clock: PlayClock
  /** Seconds left: 60, then 10. */
  readonly warning: number
  /** Play is over. Nothing resumes. */
  readonly "time-up": undefined
  /** Whether an offer could be answered now changed. */
  readonly offers: boolean
}

export type PlayHost = {
  readonly settings: PlaySettings
  readonly clock: PlayClock
  readonly paused: boolean
  readonly over: boolean
  /** Whether `offer` could show a problem now. */
  readonly offersOpen: boolean
  offer(reason: OfferReason): Promise<Offered>
  /** Puts the arcade's own mark on a button that asks for a problem, and says so in its name: `words`, then what follows. Once a button. */
  readonly markOffer?: (button: HTMLElement, words: string) => void
  beginRound(): void
  endRound(score: number): void
  /** The audio context to play through, which the host pauses; `null` for silence. */
  audio(): AudioContext | null
  /** A band to play the score and every sound; absent, the game makes its own. */
  readonly band?: Band
  report(event: PlayReport): void
  /**
   * The child's lasting progress: loaded once, stored after every run. A store
   * resolves with what was kept, which may hold another device's larger
   * numbers: the game merges it into its own.
   */
  readonly progress: {
    load(): Promise<Progress>
    store(progress: Progress): Promise<Progress>
  }
  on<K extends keyof PlayEvents>(event: K, listener: (data: PlayEvents[K]) => void): () => void
}
