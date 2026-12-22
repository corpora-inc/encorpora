// The seam for a score. Play says here, and nowhere else, what a composer
// needs to know: the mood it is in, everything that is done and how much it
// weighs, and the tune the bird is growing. Nothing here makes a sound.
// `sound.ts` plays the actions and the bird; a score listens beside it.

import type { Mode, Note } from "../core/song.ts"

export type Mood =
  /** The title: the bird fills a board by itself. */
  | "title"
  /** Choose, Today, the Garden, the Nest, a bed's page, the menu. */
  | "shelf"
  /** The first puzzle, while it is being shown how. */
  | "lesson"
  /** Play with no group about to close. Most of a puzzle; may last minutes with no action. */
  | "thinking"
  /** A group round the square chosen, or the last one filled, is one square short. */
  | "nearly"
  /** One square is left on the board. */
  | "last"
  /** A hint is open and waits for the child. */
  | "hint"
  /** The board is full and something in it is wrong. */
  | "tangled"
  /** The finale: the bird flies and sings the whole tune. */
  | "won"
  /** The card after a puzzle. */
  | "card"
  /** A problem is open: the host has paused the game, and sound with it. */
  | "problem"
  /** The egg opened: something new, often a new bird. */
  | "hatched"
  /** The egg slept on. */
  | "asleep"
  /** Time is up; no sound may be made. */
  | "end"

export type Act =
  | { readonly act: "start" }
  | { readonly act: "choose" }
  /** `digit` is its pitch; `weight`, 0 to 1, how full the fullest group round it now is. */
  | { readonly act: "put"; readonly digit: number; readonly weight: number }
  /** Shown how: a number of a group steps forward, the `at`th of them. */
  | { readonly act: "roll"; readonly digit: number; readonly at: number }
  | { readonly act: "clash"; readonly digit: number }
  | { readonly act: "erase"; readonly digit: number }
  | { readonly act: "undo" | "redo"; readonly digit: number }
  | { readonly act: "pencil"; readonly on: boolean }
  /** `count` groups finished at once. The bird's `sing` follows it. */
  | { readonly act: "bloom"; readonly count: number }
  | { readonly act: "number"; readonly digit: number }
  /** The bird sings, from now: these notes, a beat of so many seconds, after a wait. `whole`: the finished tune. */
  | { readonly act: "sing"; readonly notes: readonly Note[]; readonly beat: number; readonly wait: number; readonly whole: boolean }
  | { readonly act: "look" | "why" | "click" | "no" | "crack" | "good" | "asleep" }
  /** Someone new came to live in the garden. */
  | { readonly act: "visitor" }

/** The puzzle's tune: one note for each group, `sung` of them earned so far, in the bird's own scale and on its own root. */
export type Tune = { readonly notes: readonly Note[]; readonly sung: number; readonly root: number; readonly mode: Mode }

export type Listener = { readonly mood?: (now: Mood, before: Mood) => void; readonly act?: (act: Act) => void; readonly tune?: (tune: Tune | null) => void }

export class ScoreSeam {
  mood: Mood = "title"
  tune: Tune | null = null
  private readonly listeners = new Set<Listener>()

  listen(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  setMood(now: Mood): void {
    if (now === this.mood) return
    const before = this.mood
    this.mood = now
    for (const l of this.listeners) l.mood?.(now, before)
  }
  setTune(tune: Tune | null): void {
    this.tune = tune
    for (const l of this.listeners) l.tune?.(tune)
  }
  did(act: Act): void {
    for (const l of this.listeners) l.act?.(act)
  }
}
