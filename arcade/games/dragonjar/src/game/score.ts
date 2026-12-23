// The seam for a score. Play says here, and only here, what a composer needs:
// the state the game is in, how tense it is, and each thing the child does with
// its weight and what its pitch means. The band (music.ts) takes its cues from
// this and nowhere else.

/**
 *   title     the title: a dragon in its jar
 *   shelf     jars, today, the Book, the wardrobe
 *   calm      a run with room in the jar
 *   rising    a run with the pile near the line
 *   danger    something rests over the line: a couple of seconds are left
 *   hatching  an egg cracks, the dragon roars and flies
 *   full      the jar is full: its card
 *   results   the run's card
 *   problem   a problem is open, and the moment after it
 *   bye       play time is over
 */
export type PlayState = "title" | "shelf" | "calm" | "rising" | "danger" | "hatching" | "full" | "results" | "problem" | "bye"

/** What happened. `weight` is 0..1, how big it is; `step` is its place on the scale, or null when it has no pitch. */
export type Act =
  | "press"
  | "drop"
  | "land"
  | "merge"
  | "spark"
  | "match"
  | "streak"
  | "power-ready"
  | "power"
  | "trick"
  | "fizzle"
  | "bumper"
  | "gust-warn"
  | "gust"
  | "shake-warn"
  | "shake"
  | "new-kind"
  | "star"
  | "crack"
  | "roar"
  | "sweep"
  | "overflow"
  | "warn"
  | "good"
  | "soft"

/** How the run is going, each 0..1. */
export type Levels = {
  /** How near the pile is to the top. */
  readonly tension: number
  /** How much is going on: creatures in the jar, drops in a row that merged. */
  readonly intensity: number
  /** The biggest creature in the jar: 1 is an egg. */
  readonly progress: number
}

export type Listener = {
  state?(state: PlayState, before: PlayState): void
  feel?(levels: Levels): void
  act?(act: Act, weight: number, step: number | null): void
}

export class Score {
  state: PlayState = "title"
  private levels: Levels = { tension: 0, intensity: 0.2, progress: 0 }
  private readonly listeners: Listener[] = []

  listen(listener: Listener): void {
    this.listeners.push(listener)
  }

  enter(state: PlayState): void {
    if (state === this.state) return
    const before = this.state
    this.state = state
    for (const l of this.listeners) l.state?.(state, before)
  }

  /** Told when any of it has moved a little. */
  feel(levels: Levels): void {
    const was = this.levels
    if (Math.abs(levels.tension - was.tension) < 0.03 && Math.abs(levels.intensity - was.intensity) < 0.03 && Math.abs(levels.progress - was.progress) < 0.03) return
    this.levels = levels
    for (const l of this.listeners) l.feel?.(levels)
  }

  act(act: Act, weight: number, step: number | null = null): void {
    for (const l of this.listeners) l.act?.(act, Math.max(0, Math.min(1, weight)), step)
  }
}
