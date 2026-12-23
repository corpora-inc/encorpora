// Low Water: a tide pool in the morning. Three slow beats, as a wave has.
//
// Just intonation, and it moves: each chord is tuned to itself, and the key
// goes down a pure third (4/5) into deep water and comes back. The tune is six
// notes over a leap and the way home; it is turned over, answered and
// stretched, and rests more than it plays. A marimba goes round in ten against
// the twelve of the bar, so the two meet every fifth bar and never sit still.
//
// For Tidebloom, in place of its sound.ts:
//   pickup       sound("lift")                 place(cells)   sound("place", { degree: column, weight: cells / 9 })
//   burst(i, n)  sound("tile", { degree: n * 2 + (i >> 1) })  wash           sound("wash", { weight: lines / 3 })
//   freed        sound("freed")                back, hint     sound("back"), sound("hint")
//   click        sound("tap")                  two lines or more, a swell   cue("clear")
//   win          cue("win")                    over           cue("over")
//   good, gift   cue("gift")                  tide           cue("tide")
//   crack, kelp, puff, deal                      the sounds of the same names
//   set({ intensity: tiles in the pool / 40, progress: goals met / goals })
//   to("rising") while the tray hardly fits, back to("play") when it does;
//   to("problem") before a problem is asked; to("cove") in the cove and the shop

import { ionian } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { JUST, tuned } from "../tuning.ts"
import { air, drip, string, struck } from "../voices.ts"
import { shift } from "../world.ts"

export const SCORE = defineScore({
  id: "low-water",
  title: "Low Water",
  about: "A calm block puzzle in a tide pool. Pure ratios that retune with every chord, a slow three, glass tines, harp, a soft choir and the sea.",
  tonic: 155.56,
  scale: tuned(ionian, JUST),
  pure: 7,
  meter: meter(4, 4, 4),
  bpm: 69,
  feel: { swing: 0.53, human: 7 },
  rush: 0.05,
  space: { seconds: 2.6, bright: 5200, before: 18, level: -7, echo: { steps: 6, back: 0.34, bright: 2600, level: -9 } },
  trim: 10.5,

  voices: {
    tine: struck({ rings: [[1, 1, 2.2], [2.01, 0.2, 1.1], [5.42, 0.3, 0.5], [11.3, 0.12, 0.2]], around: 440, beater: [3400, 3, 0.12], pair: 0.9, rough: 14, bright: 30, room: 0.5, echo: 0.35 }),
    marimba: struck({ rings: [[1, 1, 1], [3.98, 0.3, 0.2], [9.9, 0.1, 0.06]], around: 220, beater: [900, 4, 0.12], rough: 8, body: [[190, 2, 0.6]], bright: 12, room: 0.28 }),
    harp: string({ at: 0.31, edge: 0.4, sustain: 3, gut: 0.45, stiff: 0.00006, body: [[210, 3, 0.7], [440, 2, 0.4]], ring: true, bright: 20, room: 0.4 }),
    bass: struck({ rings: [[1, 1, 2.6], [2, 0.6, 1.8], [3, 0.34, 1.2], [4, 0.14, 0.7]], around: 80, beater: [500, 6, 0.04], drive: 0.6, ring: false, release: 0.5, attack: 0.012, bright: 14, room: 0.08 }),
    choir: air({ partials: [1, 0.7, 0.5, 0.36, 0.27, 0.2, 0.15, 0.12, 0.09, 0.07], wide: 26, breath: 0.3, breathAt: [3000, 1.3], body: [[480, 3, 0.7], [1150, 4, 1.1], [2700, 4, 1.6]], spread: 0.6, attack: 1.3, release: 2.4, bright: 18, room: 0.45 }),
    sea: air({ partials: [], wide: 0, breath: 1, breathAt: [900, 2.2], body: [], spread: 0.9, attack: 3.6, release: 5.5, room: 0.1 }),
    lap: air({ partials: [], wide: 0, breath: 1, breathAt: [4600, 1.4], body: [], spread: 1, attack: 2.2, release: 3.4, room: 0.2 }),
    foam: air({ partials: [], wide: 0, breath: 1, breathAt: [3400, 1.1], body: [], spread: 1, attack: 0.05, release: 0.9, room: 0.3 }),
    whale: air({ partials: [1, 0.3, 0.12, 0.05], wide: 9, breath: 0.05, breathAt: [900, 1], body: [[330, 4, 1]], spread: 0.4, attack: 0.7, release: 1.8, glide: 1.6, vibrato: { rate: 3.1, cents: 14, after: 1.2 }, room: 0.9, echo: 0.5 }),
    drop: drip({ t60: 0.22, rise: 9, splash: 0.03, room: 0.6, echo: 0.6 }),
    tock: struck({ rings: [[1, 1, 0.13], [2.7, 0.4, 0.06], [5.1, 0.2, 0.03]], around: 230, fixed: 230, beater: [1300, 4, 0.35], room: 0.15 }),
    shell: struck({ rings: [[1, 1, 0.05], [1.62, 0.7, 0.04], [2.9, 0.4, 0.02]], around: 1480, fixed: 1480, beater: [3600, 5, 0.7], room: 0.2 }),
    snip: air({ partials: [], wide: 0, breath: 1, breathAt: [2300, 0.9], body: [], spread: 0.7, attack: 0.03, release: 0.16, room: 0.2 }),
  },

  motifs: {
    call: "2:4 4:2 6:6 | 5:4 4:2 2:6",
    tide: "0:2 1:2 2:2 4:6 | 3:4 1:2 2?:6",
    reply: "4:6 7:4 6:2 | 4:4 2:2 0:6",
    glint: "7:2 6:2 4:8",
  },
  sections: {
    shallows: { chords: "0^9 | 0^9 | 3^9 | 3^9 | -2^7 | 1^7 | 3^6 | 4sus" },
    garden: { chords: "2^7 | -2^7 | 1^9 | 1^9 | 2^7 | 3^9 | 4sus^7 | 4^7" },
    deep: { chords: "0^9 | 0^9 | 3^9 | 1^7 | 0^9 | 0^9/2 | 3^9 | 3^6", shift: shift(4, 5) },
    turning: { chords: "-2^7 | -2^7/0 | 1^9 | 2^7" },
    cove: { chords: "3^9 | 0^9/2 | 1^7 | 4^7" },
    home: { chords: "3^9 | 4sus | 0^9 | 0^9" },
    ebb: { chords: "3^6 | 2^7 | 1^7 | 0^9" },
  },
  states: {
    title: { form: "shallows deep", fade: 2.5 },
    play: { form: "shallows shallows garden shallows deep garden", fade: 2 },
    rising: { form: "turning", tempo: 9 / 8, fade: 1.6, pickup: { voice: "harp", phrase: "c0 c1 c2 c3", level: -15 } },
    problem: { form: "shallows", tempo: 15 / 16, fade: 2.4 },
    cove: { form: "cove cove shallows", fade: 1.4 },
    win: { form: "home", next: "play", land: "beat", fade: 0.9 },
    ebb: { form: "ebb", tempo: 8 / 9, next: "title", fade: 1.2 },
  },

  layers: {
    sea: { part: "figure", voice: "sea", in: "title play rising problem cove ebb", phrase: "0:22 .:26", vary: 0, steady: true, level: -25, arc: "79687" },
    lap: { part: "figure", voice: "lap", in: "title play rising problem cove ebb", phrase: ".:10 0:8 .:44", vary: 0, steady: true, level: -31, arc: "7986857" },
    choir: { part: "chords", voice: "choir", in: "title play rising problem win ebb", count: 4, between: [150, 560], level: -20, arc: "7687578" },
    bass: { part: "figure", voice: "bass", in: "play rising cove win ebb", phrase: ["c0:9 c0?:3", "c0:8 c2?:4", "c0:12"], vary: 0.2, bass: true, octave: -1, level: -22, over: { intensity: 0.12 } },
    harp: { part: "figure", voice: "harp", in: "title play cove win", phrase: ["c0:2 c2:2 c3:2 c4?:2 c3:2 c2?:2", "c0:2 c1:2 c3:2 c5:2 c4?:2 c2:2", "c0:2 c2:2 c4:2 c6:4 .:2"], vary: 0.5, level: -17, arc: "756.86.", pan: -0.25 },
    marimba: { part: "figure", voice: "marimba", in: "play rising", phrase: "c0:2 .:1 c2?:1 c3:2 .:2 c2?:2", vary: 0.5, octave: 1, level: -17, over: { intensity: 0.3 }, arc: "57678", pan: 0.22 },
    second: { part: "figure", voice: "marimba", in: "rising", phrase: "c3:1 .:2 c4:1 c2:1 .:1", vary: 0.4, octave: 1, level: -22, pan: -0.2 },
    tune: { part: "line", voice: "tine", in: "title play cove win", plan: "call .. call+2|call? . tide reply' .. | ~call . tide+1 call%+4|glint reply' ... | call*2 .. reply'", octave: 1, level: -13, arc: "78768.798", pan: 0.08 },
    // Late in a game the tune is answered by itself, a bar behind and an octave down.
    canon: { part: "double", of: "tune", voice: "harp", in: "play", after: 12, octave: -1, level: -19, over: { progress: 0.45 }, pan: -0.3 },
    far: { part: "line", voice: "harp", in: "play", plan: ".. glint . ... glint-2 . .. tide%+4 ...", octave: 1, level: -21, over: { intensity: 0.45 }, pan: -0.3 },
    whale: { part: "figure", voice: "whale", in: "title play", sections: "deep", phrase: ".:12 0:7 4~:17 .:12 2:9 0~:15 .:24", vary: 0, steady: true, octave: 1, level: -21 },
    drops: { part: "drops", voice: "drop", in: "title play problem cove ebb", every: 22, grid: 2, notes: "c2 c3 c4 c5 c6", octave: 1, level: -18, pan: 0.3 },
    glass: { part: "drops", voice: "tine", in: "problem ebb", every: 14, grid: 4, notes: "c1:4 c2:4 c3:4 c4:4", octave: 1, level: -21 },
  },

  cues: {
    clear: { on: "now", parts: [{ voice: "tine", phrase: "c0 c1 c2 c3 c4:4", level: -13, octave: 1 }, { voice: "foam", phrase: "0:3", level: -28 }], duck: { by: 3, seconds: 0.5 } },
    win: { on: "beat", chord: "0^9", parts: [{ voice: "tine", phrase: "c0:1 c1:1 c2:1 c3:1 c4:1 c5:1 c6:1 c7!:8", level: -10, octave: 1 }, { voice: "harp", phrase: "c0+c2:4 c1+c3:4 c2+c4+c5:8", level: -13 }], duck: { by: 5, seconds: 1.6 }, next: "win" },
    over: { on: "beat", parts: [{ voice: "tine", phrase: "c3:2 c2:2 c1:2 c0:6", level: -13, octave: 1 }], duck: { by: 4, seconds: 1 }, next: "ebb" },
    gift: { on: "now", chord: "0^9", parts: [{ voice: "tine", phrase: "c2:1 c4:1 c5:1 c7:6", level: -12, octave: 1 }, { voice: "drop", phrase: ".:1 c5:1 c6:1 c8:2", level: -16, octave: 1 }], duck: { by: 4, seconds: 0.9 } },
    // The tide comes in: a conch far off, its fifth, and the water behind it.
    tide: { on: "now", parts: [{ voice: "whale", phrase: "c0:8 c2~:10", level: -15 }, { voice: "sea", phrase: ".:2 0:14", level: -20 }], duck: { by: 3, seconds: 2 } },
  },
  sounds: {
    lift: { phrase: "0", voice: "harp", on: "smooth", octave: 1, level: -17 },
    place: { phrase: "0:3", voice: "marimba", on: "chord", octave: 1, level: -14, body: { voice: "tock", level: -17 } },
    back: { phrase: "1:1 0:2", voice: "harp", on: "smooth", level: -19 },
    tile: { phrase: "0:3", voice: "tine", on: "smooth", octave: 1, level: -15, gap: 0.03 },
    wash: { phrase: "0:4", voice: "foam", on: "drum", level: -25 },
    freed: { phrase: "0:1 2:3", voice: "tine", on: "chord", octave: 2, level: -17, body: { voice: "drop", level: -17 } },
    hint: { phrase: "2:2 4:3", voice: "tine", on: "chord", octave: 1, level: -18 },
    tap: { phrase: "0", voice: "drop", on: "smooth", octave: 2, level: -14 },
    // A shell giving way, kelp cut, a puffer letting go, a new hand washing in.
    crack: { phrase: "0", voice: "shell", on: "drum", level: -17, body: { voice: "tock", level: -22 } },
    kelp: { phrase: "0:1", voice: "snip", on: "drum", level: -24 },
    puff: { phrase: "0:2", voice: "marimba", on: "chord", level: -17, body: { voice: "foam", level: -24 } },
    deal: { phrase: "0:3", voice: "foam", on: "drum", level: -30 },
  },
})
