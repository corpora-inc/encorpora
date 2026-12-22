// The seam for a score: the one place play says what music needs to know.
// Nothing here makes a sound. `Sound` keeps a `Stage` and passes on every
// state and action; a score sets `stage.listener` and hears them.
//
// The signature of this game is a sweet release that rings into the next
// catch: `release` says how good the timing was and which step of the tune is
// waiting (`next`); the `catch` that follows says whether it answers one
// (`answers`), so a score can resolve the phrase there.

export type StageState =
  /** The title, nobody playing. */
  | "title"
  /** On the pad, or swinging along. */
  | "calm"
  /** A run of sweet releases or a long chain: `level` 0..1 is how long. */
  | "streak"
  /** Low over the mist with nothing in reach. */
  | "danger"
  /** Bobbin popped or sank. */
  | "fall"
  /** At the lantern. */
  | "lantern"
  /** Endless, far out and fast: `level` 0..1 is how far. */
  | "rush"
  | "results"
  | "shelf"
  /** A problem is open. */
  | "problem"
  | "end"

export type StageAction =
  | { readonly a: "release"; /** 0 plain, 1 sweet, 2 perfect. */ readonly quality: 0 | 1 | 2; readonly run: number; /** The step of the tune the next catch will play. */ readonly next: number }
  | { readonly a: "catch"; readonly step: number; readonly chain: number; readonly answers: 0 | 1 | 2 }
  | { readonly a: "berry"; readonly combo: number }
  | { readonly a: "drop"; readonly index: number }
  | { readonly a: "bounce"; /** 0..1. */ readonly weight: number }
  | { readonly a: "fling" | "hoop" | "draft" | "moonlight" | "puff" | "pad" | "help" | "hop" | "back" }
  | { readonly a: "pop"; readonly why: "thorn" | "mist" }
  | { readonly a: "arrive"; readonly steps: readonly number[] }
  | { readonly a: "gift" | "milestone" | "best" | "tap" }

export type StageListener = { state(state: StageState, level: number): void; action(action: StageAction): void }

export class Stage {
  listener: StageListener | null = null
  now: StageState = "title"
  private level = 0

  state(state: StageState, level = 0): void {
    const rounded = Math.round(level * 8) / 8
    if (state === this.now && rounded === this.level) return
    this.now = state
    this.level = rounded
    this.listener?.state(state, rounded)
  }

  action(action: StageAction): void {
    this.listener?.action(action)
  }
}
