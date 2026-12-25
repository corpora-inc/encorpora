// The Egg and the Gong: a night market inside a glass jar. One line of tune, and
// everyone plays it: an oud says it, a reed breathes it a moment late, a qanun
// trembles it an octave up. There are no triads. The drone only changes its
// foot, from the first step to the fourth, the seventh, the second, and each
// time the same notes are another maqam.
//
// Maqam Hijaz, as the book has it: 0 128 386 498 702 792 996 cents. Its second
// step is wider than a piano's semitone and its third is a pure 5/4, so the gap
// between them, which is what everyone hears in Hijaz, is a little gentler than
// a piano makes it. In the garden the upper half turns to Rast on the fourth
// (a sixth step at 853, between major and minor), and as the jar fills it turns
// to Hijazkar, with a second wide gap. The drum is a saidi, dum tek . dum dum .
// tek . , whose two dums in the middle are what makes shoulders move.
//
// For Dragonjar: `sound.score.listen({ state, tension, act })` (`src/game/score.ts`).
// The roar's growl and the dragons' hellos stay the game's own; send them to
// music.desk()?.effects.
//   state(s)      to(s): the states here have the seam's own names
//   tension(t)    set({ danger: t })
//   set({ intensity: 0.2 + creatures in the jar / 40 + streak / 20, progress: biggest kind / 9 })
//                 at progress 1 there is an egg in the jar, and its heart is heard
//   act(act, weight, step), with weight passed on, and degree:
//     drop        sound("drop", { degree: 4 - tier })   land       sound("land")
//     merge       sound("merge", { degree: step }): each in a chain is the maqam's next step;
//                 from a chain of 3, sound("spark", { degree: step }) too
//     match       sound("match", { degree: step })      streak     sound("streak", { degree: step })
//     power-ready sound("ready")     power      sound("power")     fizzle     sound("fizzle")
//     trick       cue("trick")       bumper     sound("bumper")    new-kind   cue("kind")
//     gust-warn   sound("breath")    gust       sound("gust")
//     shake-warn  sound("rattle")    shake      sound("shake")
//     crack       sound("crack", { weight })  the signature: shell, and a gong that blooms after it
//     roar        cue("roar")        sweep      cue("sweep")       overflow   cue("overflow")
//     star        sound("star", { degree: step - 9 })              warn       sound("warn", { weight })
//     good        sound("good")      soft       sound("soft")      press      sound("press", { degree: any })
//   "any": count up from 0 to 4 and round, so that no two running are alike.

import type { Groove } from "../book/grooves.ts"
import { maqamHijaz, maqamHijazkar } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { asWritten, type Scale } from "../tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"

/** Hijaz below, and Rast from the fourth step above it: the other way up that Hijaz has. */
const hijazRast: Scale = { name: "Hijaz, with Rast on the fourth", period: 1200, cents: [0, 128, 386, 498, 702, 853, 996] }

/** Upper Egypt's, as drummers count it: D T . D D . T . */
const saidi: Groove = {
  id: "saidi-jar", name: "Saidi", origin: "Upper Egypt", time: "4/4", beats: 4, div: 2, bpm: 104,
  lanes: [
    { role: "dum", key: true, hits: [100, 0, 0, 88, 96, 0, 0, 0] },
    { role: "tek", key: false, hits: [0, 78, 0, 0, 0, 0, 84, 0] },
    { role: "ka", key: false, hits: [0, 0, 46, 0, 0, 52, 0, 56] },
    { role: "riq", key: false, hits: [58, 40, 70, 40, 58, 40, 70, 46] },
  ],
}

export const SCORE = defineScore({
  id: "egg-and-gong",
  title: "The Egg and the Gong",
  about: "A night market in a glass jar. Maqam Hijaz on a saidi beat: one tune shared by oud, reed and qanun over a drone that changes its foot, and a gong that waits for the egg.",
  tonic: 149,
  scale: asWritten(maqamHijaz),
  pure: false,
  meter: meter(2, 2, 2, 2),
  bpm: 104,
  feel: { swing: 0.52, human: 6 },
  rush: 0.06,
  space: { seconds: 1.3, bright: 5600, before: 8, level: -10, echo: { steps: 3, back: 0.26, bright: 2800, level: -13 } },
  trim: 8.5,

  voices: {
    oud: string({ at: 0.21, edge: 0.5, sustain: 1.5, gut: 0.8, stiff: 0.00005, body: [[130, 3, 0.8], [290, 3, 0.8], [640, 2, 0.4]], ring: false, release: 0.22, bright: 15, room: 0.2 }),
    qanun: string({ at: 0.09, edge: 0.75, sustain: 1.7, gut: 0.3, stiff: 0.00016, body: [[480, 2, 0.7], [1250, 3, 0.5]], ring: true, bright: 11, room: 0.35, echo: 0.2 }),
    reed: air({ partials: [1, 0.5, 0.75, 0.42, 0.4, 0.25, 0.2, 0.12, 0.08, 0.05], wide: 10, breath: 0.2, breathAt: [2200, 1.2], body: [[560, 3, 0.7], [1350, 3, 0.8]], spread: 0.25, attack: 0.06, release: 0.2, glide: 0.1, bright: 9, vibrato: { rate: 5, cents: 20, after: 0.45 }, room: 0.4, echo: 0.2 }),
    drone: air({ partials: [1, 0.6, 0.5, 0.36, 0.24, 0.16, 0.1, 0.07], wide: 11, breath: 0.1, breathAt: [900, 1.2], body: [[220, 3, 0.8], [600, 3, 0.5]], spread: 0.45, attack: 0.9, release: 1.2, bright: 9, room: 0.3 }),
    low: string({ at: 0.16, edge: 0.7, sustain: 1.6, gut: 0.6, stiff: 0.0001, body: [[330, 2, 1], [720, 2, 0.8]], ring: false, release: 0.16, bright: 22, room: 0.1 }),
    glass: struck({ rings: [[1, 1, 1.3], [2.32, 0.26, 0.6], [4.25, 0.14, 0.28], [6.6, 0.05, 0.12]], around: 700, beater: [4400, 2, 0.1], rough: 12, bright: 12, room: 0.45, echo: 0.3 }),
    gong: struck({ rings: [[1, 1, 5], [1.5, 0.3, 2.6], [2, 0.6, 3.4], [2.68, 0.26, 2], [3.02, 0.34, 2.2], [4.2, 0.2, 1.4], [5.4, 0.12, 0.9]], around: 74.5, beater: [300, 20, 0.02], pair: 1.4, rough: 14, drive: 0.25, attack: 0.3, room: 0.5 }),
    dum: skin({ tune: 99.4, head: "plain", t60: 0.4, drop: 3, edge: 0.4, slap: [760, 6, 0.55], room: 0.12 }),
    tek: skin({ tune: 447, head: "plain", t60: 0.1, drop: 0.6, edge: 0.95, slap: [3100, 3, 0.7], room: 0.2 }),
    ka: skin({ tune: 372, head: "plain", t60: 0.08, drop: 0.5, edge: 0.85, slap: [2300, 3, 0.6], room: 0.2 }),
    clay: skin({ tune: 149, head: "loaded", t60: 0.22, drop: 3, edge: 0.25, slap: [900, 4, 0.25], room: 0.2 }),
    riq: shaken({ at: 7400, q: 2.2, long: 0.045, seeds: 12, room: 0.15 }),
    shell: struck({ rings: [[1, 1, 0.09], [1.83, 0.8, 0.07], [3.1, 0.5, 0.05], [4.7, 0.3, 0.03]], around: 1490, fixed: 1490, beater: [4600, 5, 0.9], room: 0.35 }),
    bubble: drip({ t60: 0.15, rise: 12, splash: 0.04, room: 0.3, echo: 0.2 }),
    wind: air({ partials: [], wide: 0, breath: 1, breathAt: [760, 1.6], body: [], spread: 0.9, attack: 0.35, release: 0.7, room: 0.2 }),
    puff: air({ partials: [], wide: 0, breath: 1, breathAt: [2400, 1.2], body: [], spread: 0.7, attack: 0.012, release: 0.2, room: 0.2 }),
  },

  motifs: {
    call: "0:1 4:3 5:1 4:1 3:2 | 2:3 3:1 2:1 1:1 0:2",
    walk: ".:1 1:1 2:2 3:1 2:1 4:2 | 3:1 4:1 3*:2 2:4",
    lift: "7:3 6:1 5:1 6:1 4:2 | .:1 5:1 4:1 3:1 4:4",
    reply: "4:1 3:1 2:3 1:3 | 1:1 2:1 1*:2 0:4",
    glint: "7:1 8:1 7:1 .:1 4:4",
    breath: "0:4 1:2 0~:2 | 2:6 1~:2 | 3:2 2~:2 1:4 | 0:8",
    upper: "4:6 5~:2 | 6:3 5~:1 4:4 | 5:2 4~:1 3:1 4:4 | .:8",
  },
  // No triads: what is held is the drone's foot, its fifth, and one step that leans.
  sections: {
    market: { chords: "[0,3,4] | [0,3,4] | [0,3,4] | [-1,0,3] | [0,3,4] | [0,3,4] | [3,4,7] | [-1,0,3]" },
    fourth: { chords: "[3,6,7] | [3,6,7] | [3,4,7] | [3,6,7] | [-1,3,4] | [-1,3,4] | [0,3,4] | [0,3,4]" },
    garden: { chords: "[3,6,7] | [3,6,7] | [6,9,10] | [3,6,7] | [0,3,4] | [-1,3,4] | [0,3,4] | [0,3,4]", scale: hijazRast },
    lantern: { chords: "[1,3,5] | [1,3,5] | [-1,1,3] | [0,3,4] | [3,5,7] | [1,3,5] | [-1,1,3] | [0,3,4]" },
    narrow: { chords: "[0,4,7] | [1,4,5] | [0,4,7] | [-1,3,4]", scale: asWritten(maqamHijazkar) },
    foot: { chords: "[0,4] | [0,4] | [0,4] | [0,4]" },
    rest: { chords: "[3,6,7] | [-1,3,4] | [0,3,4] | [0,4]" },
  },
  states: {
    title: { form: "market fourth", tempo: 12 / 13, fade: 2 },
    calm: { form: "market fourth market garden market lantern", land: "beat", fade: 1.2 },
    rising: { form: "market narrow lantern narrow", tempo: 14 / 13, fade: 0.9, pickup: { voice: "tek", phrase: "0?:1/2 0:1/2 0:1/2 0!:1/2", level: -14 } },
    danger: { form: "narrow", tempo: 15 / 13, land: "beat", fade: 0.4 },
    hatching: { form: "foot", tempo: 10 / 13, land: "beat", fade: 0.35 },
    full: { form: "rest", tempo: 9 / 13, land: "beat", fade: 1.2 },
    results: { form: "garden market", tempo: 12 / 13, fade: 1.2 },
    problem: { form: "fourth", tempo: 10 / 13, fade: 2 },
    shelf: { form: "garden fourth", tempo: 12 / 13, fade: 1.4 },
    bye: { form: "rest garden", tempo: 10 / 13, fade: 1.6 },
  },

  layers: {
    drone: { part: "chords", voice: "drone", in: "title calm rising danger hatching full results problem shelf bye", count: 3, between: [140, 460], level: -19, arc: "7867687" },
    gong: { part: "figure", voice: "gong", in: "title full results problem bye", phrase: "0:64", vary: 0, steady: true, octave: -1, level: -21 },
    drums: {
      part: "groove", in: "calm rising", groove: saidi, fills: true, level: -15, arc: "7876887",
      kit: { dum: { voice: "dum", level: 0 }, tek: { voice: "tek", from: 0.15, level: -1 }, ka: { voice: "ka", from: 0.4, level: -5 }, riq: { voice: "riq", from: 0.3, level: -5 } },
    },
    soft: { part: "groove", in: "title results shelf", groove: saidi, fills: false, level: -18, kit: { dum: { voice: "dum", level: 0 }, tek: { voice: "ka", level: -2 } } },
    // Nearly full: the dums close up, two in every beat.
    close: { part: "figure", voice: "dum", in: "danger", phrase: "4!:1 4?:1 4:1 4:1 4!:1 4?:1 4:1 4:1/2 4?:1/2", vary: 0.3, octave: -1, level: -19 },
    riqs: { part: "figure", voice: "riq", in: "danger", phrase: "0?:1/2 0:1/2 0!:1/2 0?:1/2", vary: 0.2, level: -25, pan: 0.15 },
    low: { part: "figure", voice: "low", in: "calm rising danger results shelf", phrase: ["c0:3 c0?:1 c0:2 c1:2", "c0:3 c0:1 c2:3 c1?:1", "c0:4 c2:2 c0?:2"], vary: 0.3, bass: true, octave: -1, level: -19, over: { intensity: 0.1 }, arc: "7879.7" },
    // The one tune, and those who share it.
    oud: { part: "line", voice: "oud", in: "title calm rising results shelf", plan: "call . walk|walk+1 reply .. | lift call . walk+2|<walk reply' ... | ~walk+3 . glint|lift%", fit: "free", level: -12, arc: "78879.8", pan: -0.08 },
    late: { part: "double", of: "oud", voice: "reed", in: "calm rising results", octave: 1, after: 1, level: -19, over: { intensity: 0.5 }, arc: "7.86", pan: 0.14 },
    tremble: { part: "double", of: "oud", voice: "qanun", in: "calm rising", octave: 1, twice: true, level: -18, over: { intensity: 0.35 }, arc: "8.779", pan: 0.25 },
    qanun: { part: "figure", voice: "qanun", in: "title calm rising results shelf bye", phrase: ["c2 c4 c3 c5 c4 c3 c5?", "c3 . c5 c4 c6 c4? c5", "c4 c3 c2 . c4 c5 c3?"], vary: 0.6, level: -18, arc: "7.868", pan: -0.24 },
    reed: { part: "line", voice: "reed", in: "title calm shelf bye", plan: "..... upper ... breath+3|breath ....", fit: "free", level: -18, arc: "78887", pan: 0.1 },
    // Thinking: an oud alone, in no hurry.
    think: { part: "figure", voice: "oud", in: "problem full bye", phrase: ["c0:4 c2:4", "c1:3 c2:3 c3:2", "c2:6 c0?:2", "c0:3 c1:5"], vary: 0.5, level: -14 },
    needle: { part: "figure", voice: "qanun", in: "danger", phrase: ["0:1 1:1 0:1 -1?:1 0:1 1:1 2:1", "1:1 0:1 1:1 2:1 1:1 0?:1 -1:1"], vary: 0.4, octave: 1, level: -17, pan: 0.2 },
    alarm: { part: "line", voice: "reed", in: "danger rising", plan: ". glint-3 . ~glint-2 ..", fit: "free", level: -17, over: { danger: 0.6 }, pan: -0.15 },
    // An egg in the jar has a heart: two soft beats and a wait.
    heart: { part: "figure", voice: "clay", in: "calm rising problem hatching", phrase: "0:1 0?:7 .:4", vary: 0, steady: true, octave: -1, level: -21, over: { progress: 0.97 } },
    drops: { part: "drops", voice: "bubble", in: "title calm problem shelf bye", every: 19, grid: 1, notes: "c3 c4 c5 c6", octave: 1, level: -18, pan: 0.3 },
    lamps: { part: "drops", voice: "glass", in: "title calm problem results shelf bye full", every: 21, grid: 2, notes: "c2:4 c3:4 c4:4", octave: 1, level: -19, pan: -0.3 },
    still: { part: "figure", voice: "low", in: "hatching", phrase: "c0:12 c0?:4", vary: 0, steady: true, bass: true, octave: -1, level: -15 },
  },

  cues: {
    // The third crack is answered in full; the growl has a second to itself, and then the street.
    roar: { on: "now", chord: "[0,4,7]", parts: [{ voice: "gong", phrase: "0:24", level: -8, octave: -1 }, { voice: "drone", phrase: "c0+c1:8", level: -15, octave: -1 }, { voice: "qanun", phrase: ".:4 0:1/2 1:1/2 2:1/2 3:1/2 4:1/2 5:1/2 6:1/2 7:1/2 9:1 8:1 7:4", level: -11, octave: 1 }, { voice: "oud", phrase: ".:8 4:1 5:1 4:4", level: -10 }, { voice: "reed", phrase: ".:8 4+7:6", level: -18 }, { voice: "dum", phrase: ".:4 4:3 4:1 4:4", level: -11, octave: -1 }], duck: { by: 8, seconds: 2.4 } },
    kind: { on: "now", parts: [{ voice: "qanun", phrase: "0:1 2:1/2 3:1/2 4:1 7:3", level: -13, octave: 1 }], duck: { by: 3, seconds: 0.7 } },
    trick: { on: "now", parts: [{ voice: "reed", phrase: "0:1/2 2:1/2 4:1 5:1/2 4:2", level: -15 }, { voice: "wind", phrase: "0:2", level: -22 }, { voice: "glass", phrase: ".:1 c5:1/2 c4:1/2 c3:1/2 c2:2", level: -17, octave: 1 }], duck: { by: 3, seconds: 0.8 } },
    sweep: { on: "now", parts: [{ voice: "wind", phrase: "0:2", level: -20 }, { voice: "qanun", phrase: "9:1/2 8:1/2 7:1/2 6:1/2 5:1/2 4:3", level: -14, octave: 1 }], duck: { by: 3, seconds: 0.7 } },
    overflow: { on: "now", chord: "[3,6,7]", parts: [{ voice: "oud", phrase: "4:2 3:1 2:1 1:2 0:6", level: -13 }, { voice: "gong", phrase: ".:4 3:16", level: -15, octave: -1 }], duck: { by: 5, seconds: 1.2 }, next: "full" },
  },
  sounds: {
    drop: { phrase: "0", voice: "bubble", on: "chord", octave: 1, level: -17, body: { voice: "puff", level: -29 } },
    land: { phrase: "0", voice: "clay", on: "drum", level: -18, gap: 0.05 },
    // One step of the maqam for each merge in a chain.
    merge: { phrase: "0:2", voice: "glass", on: "scale", octave: 1, level: -12, body: { voice: "bubble", level: -19 }, gap: 0.03 },
    spark: { phrase: "2:1/2 4:1/2 6:2", voice: "qanun", on: "scale", octave: 1, level: -18 },
    match: { phrase: "0:1/2 2:2", voice: "qanun", on: "scale", octave: 1, level: -14, body: { voice: "tek", level: -22 } },
    streak: { phrase: "0:2", voice: "qanun", on: "scale", octave: 1, level: -15 },
    ready: { phrase: "2:1 3:1 5:3", voice: "glass", on: "chord", octave: 1, level: -16 },
    power: { phrase: "5:1/2 3:1/2 1:1/2 0:2", voice: "qanun", on: "chord", octave: 1, level: -17, body: { voice: "puff", level: -17 }, duck: 2 },
    fizzle: { phrase: "0", voice: "puff", on: "drum", level: -24 },
    bumper: { phrase: "0:1/2 1:1", voice: "clay", on: "chord", octave: 1, level: -16, body: { voice: "tek", level: -24 }, gap: 0.06 },
    breath: { phrase: "0:4", voice: "wind", on: "drum", level: -26 },
    gust: { phrase: "0:5", voice: "wind", on: "drum", level: -20 },
    rattle: { phrase: "0 0 0 0", voice: "riq", on: "drum", level: -20 },
    shake: { phrase: "0:1 0:1", voice: "clay", on: "drum", level: -13, body: { voice: "wind", level: -19 }, duck: 2 },
    // The signature: the shell now, and under it a gong that takes a third of a second to bloom.
    crack: { phrase: "0", voice: "shell", on: "drum", level: -11, body: { voice: "gong", level: -12 }, duck: 4 },
    star: { phrase: "0:1/2 2:3", voice: "glass", on: "scale", octave: 2, level: -14, duck: 2 },
    warn: { phrase: "0", voice: "ka", on: "drum", level: -22 },
    good: { phrase: "0:1/2 2:1/2 4:1 7:4", voice: "qanun", on: "scale", octave: 1, level: -13, duck: 2 },
    soft: { phrase: "2:1 0:4", voice: "oud", on: "chord", level: -16 },
    press: { phrase: "0", voice: "glass", on: "chord", octave: 2, level: -21, gap: 0.04 },
  },
})
