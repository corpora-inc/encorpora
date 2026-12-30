// What a score is: plain data. Pitches are steps and ratios, time is steps of
// the bar, levels are decibels. `defineScore` reads every string in it once
// and refuses a score with a mistake anywhere, so a wrong name or a phrase
// that does not fill its bars is found by the first test, not by a child.

import type { Groove } from "./book/grooves.ts"
import { chords, phrase, plan } from "./notation.ts"
import type { Scale } from "./tuning.ts"
import type { Patch } from "./voices.ts"

// ─── Time ────────────────────────────────────────────────────────────────────

/** A bar as groups of steps, one group to a beat: 4/4 in sixteenths is [4,4,4,4], 12/8 is [3,3,3,3], 7/8 is [2,2,3]. */
export type Meter = { readonly groups: readonly number[]; readonly steps: number }
export const meter = (...groups: number[]): Meter => ({ groups, steps: groups.reduce((a, b) => a + b, 0) })

export type Feel = {
  /** Where the second of each pair of steps falls, as a share of the pair: 0.5 straight, 2/3 a triplet, 3/5 a lilt. */
  readonly swing?: number
  /** How long one of the pair is, in steps. 1 if left out. */
  readonly swingUnit?: number
  /** How far a hand wanders from the grid, in milliseconds. It drifts, as hands do. */
  readonly human: number
}

/** A room, made of noise that fades. */
export type Space = {
  /** Seconds to fall 60 dB. */
  readonly seconds: number
  /** Where the highs end, in hertz, when the room is struck; it darkens as it fades. */
  readonly bright: number
  /** Milliseconds before the first wall answers. */
  readonly before: number
  /** How much comes back, in dB. */
  readonly level: number
  /** An echo in time with the music, for the voices that ask for it. */
  readonly echo?: { readonly steps: number; readonly back: number; readonly bright: number; readonly level: number }
}

// ─── Harmony and form ────────────────────────────────────────────────────────

export type Section = {
  /** A chord or more a bar (`notation.ts`). Its bars are the section's. */
  readonly chords: string
  /** The tonic moved, in cents: `shift(9, 8)`. Added to the state's. */
  readonly shift?: number
  /** Another scale on it. */
  readonly scale?: Scale
}

export type State<Name extends string = string, Voice extends string = string> = {
  /** Sections by name, in order, round and round. The music comes back to a state where it left it. */
  readonly form: string
  /** Times the score's tempo. 1 if left out. A small ratio is felt as the same music moved: 9/8, 5/4. */
  readonly tempo?: number
  readonly shift?: number
  readonly scale?: Scale
  /** Where the music may change to this state: the next beat, bar, or phrase. A bar if left out. */
  readonly land?: "beat" | "bar" | "phrase"
  /** Seconds the layers that leave take to go. 0.8 if left out. */
  readonly fade?: number
  /** Played into the landing, so that it is arrived at: a run, a roll. */
  readonly pickup?: { readonly voice: Voice; readonly phrase: string; readonly level: number }
  /** Played once through, and then this state. */
  readonly next?: Name
}

/** When a layer sounds: each over (or under) what the game has set, 0 to 1. */
export type Gate = { readonly intensity?: number; readonly danger?: number; readonly progress?: number }

type Common<Voice extends string> = {
  readonly voice: Voice
  /** The states it plays in, by name, with a space between. */
  readonly in: string
  /** Only in these sections. */
  readonly sections?: string
  /** Only while the game has chosen this: "ground:gnawa", one of the score's `choices`. */
  readonly only?: string
  readonly over?: Gate
  readonly under?: Gate
  readonly level: number
  /** Octaves up or down. */
  readonly octave?: number
  /**
   * The long arc: a digit for each phrase of four bars, "." silent, 1 soft to 9
   * full, round and round. Give layers arcs of different lengths, best with
   * no common factor (5, 7, 11): together they do not come round for hours.
   */
  readonly arc?: string
  /** Milliseconds ahead of the beat (below 0) or behind it: a drummer who leans. */
  readonly push?: number
  /** -1 left to 1 right. Keep under 0.5: many children have one speaker. */
  readonly pan?: number
}

/** A tune, from motifs and what becomes of them. */
export type LineLayer<V extends string> = Common<V> & {
  readonly part: "line"
  readonly plan: string
  /** Whether a note on the beat that grates on the chord moves to its nearest tone: "beats" if left out. */
  readonly fit?: "beats" | "free"
}
/** A pattern that goes round, whatever the length of the bar: an ostinato, a bass, a gong cycle, one hand of an interlock. */
export type FigureLayer<V extends string> = Common<V> & {
  readonly part: "figure"
  /** One, or several it goes between. */
  readonly phrase: string | readonly string[]
  /** How often a bar is varied a little, 0 to 1. */
  readonly vary: number
  /** c0 is the chord's bass, not its root. */
  readonly bass?: boolean
  /** Meant to be the same each time: a gong, a drone, a bell pattern. */
  readonly steady?: boolean
}
/** Chords, each voice moving as little as it can. */
export type ChordLayer<V extends string> = Common<V> & {
  readonly part: "chords"
  readonly count: number
  /** The lowest and highest it may reach, in hertz. */
  readonly between: readonly [number, number]
  /** Where they are struck, as a phrase of 0s; held through each chord if left out. */
  readonly rhythm?: string
  /** Milliseconds from one note to the next. */
  readonly strum?: number
}
/** Drums from the book of grooves. */
export type GrooveLayer<V extends string> = Omit<Common<V>, "voice" | "octave"> & {
  readonly part: "groove"
  readonly groove: Groove
  /** Which of the groove's roles play, on what, and from what intensity. `step`: the drum tuned to this step of the scale. */
  readonly kit: Readonly<Record<string, { readonly voice: V; readonly from?: number; readonly level?: number; readonly step?: number }>>
  /** Whether it rolls into the next section. */
  readonly fills: boolean
}
/** Now and then, by chance, never crowded: drops of water, a far bird, a glint. */
export type DropLayer<V extends string> = Common<V> & {
  readonly part: "drops"
  /** Steps from one to the next, on average. */
  readonly every: number
  /** They fall on multiples of this many steps. */
  readonly grid: number
  /** The notes it may be, as a phrase: only its pitches and lengths count. */
  readonly notes: string
}
/** Another layer's notes on another instrument: the same line in a second register, a canon, an echo that is played. Name it after the layer it follows. */
export type DoubleLayer<V extends string> = Common<V> & {
  readonly part: "double"
  readonly of: string
  /** Steps behind it: a bar is a canon. */
  readonly after?: number
  /** Each note struck twice, the first time early: how a small high metallophone leads the others. */
  readonly twice?: boolean
}
export type Layer<V extends string = string> = LineLayer<V> | FigureLayer<V> | ChordLayer<V> | GrooveLayer<V> | DropLayer<V> | DoubleLayer<V>

// ─── What the game asks for ──────────────────────────────────────────────────

/** A flourish over the music, in the chord sounding. */
export type Cue<Name extends string = string, V extends string = string> = {
  readonly parts: readonly { readonly voice: V; readonly phrase: string; readonly level: number; readonly octave?: number }[]
  /** When it starts: at once (it answers the hand), or on the next beat. */
  readonly on: "now" | "beat"
  /** Its own chord, if it must not depend on where the music is. */
  readonly chord?: string
  /** The music steps back: the dB, and for how many seconds. */
  readonly duck?: { readonly by: number; readonly seconds: number }
  /** When it is done, the music goes to this state. */
  readonly next?: Name
}

/**
 * The sound of something the hand did. The first note is at once (it may lean
 * to the grid by `lean`); any after it fall on the grid, so the hand is never
 * kept waiting and what it started lands in time.
 */
export type Sound<V extends string = string> = {
  /** Numbers in it are steps above the degree the game gives; times are steps of the bar. */
  readonly phrase: string
  readonly voice: V
  readonly level: number
  /**
   * The ladder `degree` climbs: the tones of the chord sounding; those and the
   * steps of the scale that do not grate on them; every step of the scale; or
   * "drum", no pitch but the voice's own.
   */
  readonly on: "chord" | "smooth" | "scale" | "drum"
  /** Octaves up or down. */
  readonly octave?: number
  /** Milliseconds it may wait for the grid. 12 if left out, and never over 20. */
  readonly lean?: number
  /** Struck with it: the body of the thing (a knock, a splash). */
  readonly body?: { readonly voice: V; readonly level: number }
  /** Not more often than this, in seconds. */
  readonly gap?: number
  /** How far the music steps back, in dB. */
  readonly duck?: number
}

// ─── The whole ───────────────────────────────────────────────────────────────

export type ScoreSpec<S extends string = string, C extends string = string, E extends string = string, V extends string = string> = {
  readonly id: string
  readonly title: string
  /** A sentence for whoever listens: the world, the system, the idea. */
  readonly about: string
  readonly tonic: number
  readonly scale: Scale
  /** Chords tuned to themselves with whole numbers up to 5 or 7; `false` leaves every note where the scale has it. */
  readonly pure: 5 | 7 | false
  readonly meter: Meter
  /** Beats a minute: the first group of the meter is a beat. */
  readonly bpm: number
  readonly feel: Feel
  /** How much quicker at full intensity: 0.06 is 6%. */
  readonly rush?: number
  readonly space: Space
  /** The whole, in dB, set by what `bin/render.ts` measures. */
  readonly trim: number
  readonly voices: Readonly<Record<V, Patch>>
  readonly motifs: Readonly<Record<string, string>>
  readonly sections: Readonly<Record<string, Section>>
  readonly states: Readonly<Record<S, State<NoInfer<S>, NoInfer<V>>>>
  /** The state for a problem on the screen, where it is not called "problem": it is held to being calmer than play. */
  readonly problem?: NoInfer<S>
  readonly layers: Readonly<Record<string, Layer<NoInfer<V>>>>
  /** What a game may choose between, by name: `{ ground: ["gnawa", "maqsum"] }`. The first is chosen until it says otherwise. */
  readonly choices?: Readonly<Record<string, readonly string[]>>
  readonly cues: Readonly<Record<C, Cue<NoInfer<S>, NoInfer<V>>>>
  readonly sounds: Readonly<Record<E, Sound<NoInfer<V>>>>
}

/** Bars to a phrase: arcs and "phrase" landings count in these. */
export const PHRASE = 4

export const words = (text: string): string[] => text.split(/\s+/).filter((w) => w !== "" && w !== "|")

export function defineScore<S extends string, C extends string, E extends string, V extends string>(spec: ScoreSpec<S, C, E, V>): ScoreSpec<S, C, E, V> {
  const bad = (where: string, what: string): never => {
    throw new Error(`score ${spec.id}: ${where}: ${what}`)
  }
  const reading = (where: string, read: () => void) => {
    try {
      read()
    } catch (error) {
      throw new Error(`score ${spec.id}: ${where}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const has = (where: string, kind: string, among: object, name: string) => {
    if (!Object.hasOwn(among, name)) bad(where, `no ${kind} "${name}"`)
  }
  /** A phrase with bar lines in it must have them where the bars end. */
  const barred = (where: string, text: string) => {
    const p = phrase(text)
    for (const [i, at] of p.bars.entries()) if (Math.abs(at % spec.meter.steps) > 1e-6) bad(where, `bar line ${i + 1} of "${text}" is at step ${at}; a bar is ${spec.meter.steps}`)
    if (p.bars.length > 0 && Math.abs(p.length % spec.meter.steps) > 1e-6) bad(where, `"${text}" is ${p.length} steps; a bar is ${spec.meter.steps}`)
  }
  for (const [name, text] of Object.entries(spec.motifs)) reading(`motif ${name}`, () => barred(`motif ${name}`, text))
  for (const [name, s] of Object.entries(spec.sections)) reading(`section ${name}`, () => void chords(s.chords))
  for (const [name, s] of Object.entries<State>(spec.states)) {
    if (words(s.form).length === 0) bad(`state ${name}`, "no form")
    for (const w of words(s.form)) has(`state ${name}`, "section", spec.sections, w)
    if (s.next !== undefined) has(`state ${name}`, "state", spec.states, s.next)
    if (s.pickup) {
      const { voice, phrase: text } = s.pickup
      has(`state ${name}`, "voice", spec.voices, voice)
      reading(`state ${name}`, () => void phrase(text))
    }
  }
  const seen = new Set<string>()
  if (!Object.hasOwn(spec.states, spec.problem ?? "problem")) bad("problem", "no state for a problem on the screen: call one \"problem\", or name it here")
  for (const [name, l] of Object.entries<Layer>(spec.layers)) {
    const where = `layer ${name}`
    seen.add(name)
    if (l.part === "double" && (l.of === name || !seen.has(l.of))) bad(where, `it doubles "${l.of}", which must be a layer named before it`)
    for (const w of words(l.in)) has(where, "state", spec.states, w)
    for (const w of words(l.sections ?? "")) has(where, "section", spec.sections, w)
    if (l.only !== undefined) {
      const [slot = "", name = ""] = l.only.split(":")
      if (!(spec.choices?.[slot] ?? []).includes(name)) bad(where, `"${l.only}" is not one of the score's choices`)
    }
    if (l.arc !== undefined && !/^[.1-9]+$/.test(l.arc)) bad(where, `an arc is digits and dots, not "${l.arc}"`)
    if (l.part === "groove") {
      const cells = l.groove.beats * l.groove.div
      if (cells % spec.meter.steps !== 0 && spec.meter.steps % cells !== 0) bad(where, `${l.groove.name} has ${cells} cells; a bar has ${spec.meter.steps} steps`)
      for (const [role, k] of Object.entries(l.kit)) {
        has(where, "voice", spec.voices, k.voice)
        if (!l.groove.lanes.some((x) => x.role === role)) bad(where, `${l.groove.name} has no "${role}": it has ${l.groove.lanes.map((x) => x.role).join(", ")}`)
      }
      continue
    }
    has(where, "voice", spec.voices, l.voice)
    if (l.part === "line") {
      reading(where, () => {
        for (const item of plan(l.plan)) if ("choices" in item) for (const c of item.choices) has(where, "motif", spec.motifs, c.motif)
      })
    }
    if (l.part === "figure") for (const text of typeof l.phrase === "string" ? [l.phrase] : l.phrase) reading(where, () => barred(where, text))
    if (l.part === "drops") reading(where, () => void phrase(l.notes))
    if (l.part === "chords") {
      if (l.rhythm !== undefined) barred(where, l.rhythm)
      if (l.between[1] < l.between[0] * 1.9) bad(where, "chords need about an octave to move in")
    }
  }
  for (const [name, c] of Object.entries<Cue>(spec.cues)) {
    for (const p of c.parts) {
      has(`cue ${name}`, "voice", spec.voices, p.voice)
      reading(`cue ${name}`, () => void phrase(p.phrase))
    }
    if (c.chord !== undefined) reading(`cue ${name}`, () => void chords(c.chord as string))
    if (c.next !== undefined) has(`cue ${name}`, "state", spec.states, c.next)
  }
  for (const [name, s] of Object.entries<Sound>(spec.sounds)) {
    has(`sound ${name}`, "voice", spec.voices, s.voice)
    if (s.body) has(`sound ${name}`, "voice", spec.voices, s.body.voice)
    reading(`sound ${name}`, () => void phrase(s.phrase))
    if ((s.lean ?? 0) > 20) bad(`sound ${name}`, "a hand feels more than 20 ms")
  }
  return spec
}
