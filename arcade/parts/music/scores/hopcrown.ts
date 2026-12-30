// Nine Ponds: silk and bamboo by the water. One row of five notes made of four
// pure fifths, as the old books of China count them out (a third taken away, a
// third given back), and each pond sits down on another of the five. The notes
// hardly change; what is home does, and the whole color with it.
//
// From the teahouse bands of Jiangnan it takes how a tune is shared: every
// player has the same line and says it in their own way, at once. From the
// zither, that a note is not finished when it is plucked: it is bent after.
// The mouth organ's chords are fifths and fourths, never triads. No tune here
// is an old one.
//
//   pond      turn of the five, key, pace          who leads
//   morning   gong,  1/1,   66                     bamboo flute
//   lotus     zhi,   3/4,   a little under         the low flute, slides
//   rain      yu,    27/32, slower                 zither, among the drops
//   maple     jue,   8/9,   a little under         two-string fiddle
//   spring    gong,  9/8,   quicker                bamboo flute and lute
//   snow      shang, 4/3,   slowest                stone chimes
//   dusk      yu,    3/4,   slower                 fiddle, crickets
//   bamboo    shang, 1/1,   66                     low flute, clappers in twelve
//   aurora    jue,   4/3,   slowest                chimes over a held breath
//
// For Hopcrown, in place of the kalimba and the pitched half of sound.ts. The
// seam there is `scene` and `onCue`: the names here are its names.
//   scene({ state, pond, tension })
//     title, shelf, puzzle, problem, end    to(state)
//     calm        to(pond); set({ intensity: 0.3 + 0.4 * tension, danger: 0 })
//     thinking    to(pond); set({ intensity: 0.15 + 0.3 * tension })
//     tension     to(pond); set({ intensity: 0.5 + 0.5 * tension })
//     danger      to(pond); set({ danger: 1 }), eased over two seconds
//     forced      stay; its act "call" says it
//     multihop, crowning    stay; "grand" and "crown" say it
//     win, loss, draw       begun by their cues; card goes on from them: no call
//     every frame           set({ progress: 1 while a frog of the child's is one row from its crown, else 0 })
//   onCue({ act, weight, step, side })
//     cues        crown ("crown-far" when side is -1), grand, win, loss, tie, gift, soft, sing, call, stuck
//     the rest    sound(act, { degree: step, weight }); when side is -1: "leap-far", "land-far", "hop-far"
//   the croaks (ribbit) and the rivals' voices (speak) are the game's own and stay: connect them to
//   music.desk()?.effects, and to .room at 0.3; a croak at the tonic, 95.3 Hz, is in key in the morning

import { defineScore, meter } from "../score.ts"
import { rotated } from "../tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { shang, shift, wusheng, yu, zhi } from "../world.ts"

const jue = rotated(wusheng, 2, "Wusheng (jue)")

const PONDS = "morning lotus rain maple spring snow dusk bamboo aurora"

export const SCORE = defineScore({
  id: "nine-ponds",
  title: "Nine Ponds",
  about: "Frogs, lily pads and thinking. The five notes of China by pure fifths, seated on a different one for each pond; zither, bamboo flutes, fiddle, mouth organ and stone chimes sharing one line; every hop a bent string.",
  tonic: 190.6,
  scale: wusheng,
  pure: false,
  meter: meter(4, 4, 4, 4),
  bpm: 66,
  feel: { swing: 0.54, human: 9 },
  rush: 0.06,
  space: { seconds: 2.2, bright: 4600, before: 20, level: -9, echo: { steps: 3, back: 0.24, bright: 2000, level: -13 } },
  trim: 6.5,

  voices: {
    zheng: string({ at: 0.13, edge: 0.7, sustain: 3.1, gut: 0.24, stiff: 0.00008, body: [[230, 3, 0.7], [520, 3, 0.6], [1250, 2, 0.3]], ring: true, glide: 0.17, vibrato: { rate: 4.4, cents: 15, after: 0.35 }, bright: 15, room: 0.34, echo: 0.12 }),
    pipa: string({ at: 0.085, edge: 0.95, sustain: 0.7, gut: 0.5, stiff: 0.00018, body: [[430, 3, 1], [1100, 3, 0.8]], ring: false, release: 0.12, glide: 0.08, bright: 13, room: 0.22 }),
    ruan: string({ at: 0.3, edge: 0.42, sustain: 2.4, gut: 0.5, stiff: 0.00005, body: [[190, 2, 1], [380, 2, 0.8]], ring: false, release: 0.4, bright: 14, room: 0.18 }),
    dizi: air({ partials: [1, 0.52, 0.42, 0.24, 0.2, 0.12, 0.1, 0.06, 0.04], wide: 5, breath: 0.17, breathAt: [3900, 1], body: [[2600, 3, 0.9]], spread: 0.16, attack: 0.05, release: 0.18, glide: 0.11, vibrato: { rate: 5, cents: 18, after: 0.4 }, bright: 11, room: 0.42, echo: 0.2 }),
    xiao: air({ partials: [1, 0.24, 0.13, 0.05, 0.02], wide: 6, breath: 0.3, breathAt: [1500, 1.3], body: [], spread: 0.2, attack: 0.1, release: 0.32, glide: 0.2, vibrato: { rate: 4.2, cents: 21, after: 0.5 }, room: 0.55 }),
    erhu: air({ partials: [1, 0.8, 0.74, 0.5, 0.4, 0.34, 0.22, 0.18, 0.12, 0.09, 0.06, 0.05], wide: 5, breath: 0.07, breathAt: [2600, 1.1], body: [[470, 5, 1.1], [1150, 4, 1], [2700, 3, 0.5]], spread: 0.14, attack: 0.08, release: 0.2, glide: 0.19, vibrato: { rate: 5.7, cents: 27, after: 0.3 }, bright: 10, room: 0.38 }),
    sheng: air({ partials: [1, 0.5, 0.56, 0.42, 0.22, 0.26, 0.14, 0.12, 0.07], wide: 5, breath: 0.05, breathAt: [2800, 1], body: [[900, 2, 0.4]], spread: 0.4, attack: 0.35, release: 0.9, bright: 7, room: 0.35 }),
    qing: struck({ rings: [[1, 1, 1.7], [1.52, 0.2, 0.8], [2.31, 0.24, 0.5], [3.42, 0.1, 0.24], [4.9, 0.05, 0.1]], around: 640, beater: [2600, 3, 0.09], rough: 16, bright: 16, room: 0.5, echo: 0.25 }),
    muyu: struck({ rings: [[1, 1, 0.16], [2.42, 0.24, 0.07], [4.2, 0.1, 0.03]], around: 380, beater: [1250, 4, 0.24], rough: 20, body: [[420, 2, 0.8]], bright: 12, room: 0.24 }),
    clapper: struck({ rings: [[1, 1, 0.07], [1.83, 0.7, 0.05], [3.1, 0.4, 0.03]], around: 1143.6, fixed: 1143.6, beater: [3000, 3, 0.5], room: 0.28 }),
    drum: skin({ tune: 95.3, head: "plain", t60: 0.6, drop: 3, edge: 0.16, slap: [650, 7, 0.22], room: 0.25 }),
    drop: drip({ t60: 0.17, rise: 8, splash: 0.05, room: 0.5, echo: 0.4 }),
    water: air({ partials: [], wide: 0, breath: 1, breathAt: [1250, 1.5], body: [], spread: 0.8, attack: 0.02, release: 0.4, room: 0.25 }),
    reeds: shaken({ at: 5200, q: 2.2, long: 0.09, seeds: 11, room: 0.2 }),
  },

  motifs: {
    // Three and one, three and one: a frog that looks before it goes.
    bank: "0:3 1:1 3:4 4:2 3:2 2:4 | 3:3 2:1 1:4 0:8",
    ripple: "5:2 4:2 3:4 4:2 3:2 2:4 | 1:2 2:2 3~:8 .:4",
    home: "3:4 4:2 3:2 2:4 1:4 | 2:2 1:2 -1:4 0:8",
    willow: "3:4 4~:8 3~:4 | 2:6 1~:2 2~:8",
    wade: "0:4 .:2 1:2 2:4 .:2 3:2 | 4:6 3~:2 2:8",
    skim: "7:1 6:1 5:6 8:8",
    // A hand drawn across the strings.
    sweep: "/0.5 0? 1? 2? 3? 4? 5 6 7 8 9 10:3 .:8",
  },
  sections: {
    // Written as steps of a scale of five: fifths, and fifths turned over.
    gongA: { chords: "[0,3] | [0,3] | [-1,2] | [-2,1] | [0,3] | [1,4] | [-2,1] | [0,3]" },
    gongB: { chords: "[-1,2] | [1,4] | [-1,2] | [2,4] | [0,3] | [-1,2] | [1,4] | [-2,1]" },
    zhiA: { chords: "[0,3] | [2,5] | [0,3] | [1,4] | [2,5] | [0,3] | [-2,1] | [0,3]" },
    zhiB: { chords: "[2,5] | [2,5] | [1,4] | [-2,1] | [2,5] | [1,4] | [-2,1] | [0,2]" },
    yuA: { chords: "[0,3] | [0,3] | [1,4] | [2,5] | [0,3] | [-1,2] | [2,5] | [0,3]" },
    yuB: { chords: "[1,4] | [-1,2] | [2,5] | [0,3] | [1,4] | [1,4] | [-1,2] | [0,2]" },
    shangA: { chords: "[0,3] | [2,5] | [0,3] | [-1,2] | [-2,1] | [0,3] | [2,5] | [0,3]" },
    shangB: { chords: "[-1,2] | [-2,1] | [2,5] | [0,3] | [-1,2] | [2,5] | [-2,1] | [0,2]" },
    jueA: { chords: "[0,2] | [1,4] | [2,5] | [0,2] | [-2,1] | [-1,2] | [2,5] | [0,2]" },
    jueB: { chords: "[-2,1] | [1,4] | [-1,2] | [2,5] | [1,4] | [-2,1] | [-1,2] | [0,2]" },
    dawn: { chords: "[0,3] | [-2,1] | [0,3] | [0,1,3]" },
    even: { chords: "[1,4] | [0,3] | [-2,1] | [0,3]" },
  },
  states: {
    title: { form: "gongA gongB", tempo: 15 / 16, fade: 1.8 },
    morning: { form: "gongA gongA gongB gongA gongB", fade: 1.6 },
    lotus: { form: "zhiA zhiB zhiA zhiA zhiB", scale: zhi, shift: shift(3, 4), tempo: 15 / 16, fade: 1.6 },
    rain: { form: "yuA yuA yuB yuA yuB", scale: yu, shift: shift(27, 32), tempo: 8 / 9, fade: 1.6 },
    maple: { form: "jueA jueB jueA jueA jueB", scale: jue, shift: shift(8, 9), tempo: 15 / 16, fade: 1.6 },
    spring: { form: "gongA gongB gongA gongA gongB", shift: shift(9, 8), tempo: 9 / 8, fade: 1.4 },
    snow: { form: "shangA shangB shangA shangB shangA", scale: shang, shift: shift(4, 3), tempo: 27 / 32, fade: 2 },
    dusk: { form: "yuB yuA yuB yuA yuA", scale: yu, shift: shift(3, 4), tempo: 8 / 9, fade: 1.8 },
    bamboo: { form: "shangA shangA shangB shangA shangB", scale: shang, fade: 1.6 },
    aurora: { form: "jueB jueA jueB jueA jueA", scale: jue, shift: shift(4, 3), tempo: 27 / 32, fade: 2 },
    shelf: { form: "gongB zhiB", fade: 1.4 },
    puzzle: { form: "yuA gongB", scale: shang, tempo: 8 / 9, fade: 1.8 },
    problem: { form: "gongB gongA", tempo: 5 / 6, fade: 2.4 },
    win: { form: "dawn gongA", tempo: 9 / 8, land: "beat", fade: 0.9 },
    loss: { form: "even zhiA", scale: zhi, shift: shift(3, 4), tempo: 8 / 9, land: "beat", fade: 1.4 },
    draw: { form: "even dawn", tempo: 15 / 16, land: "beat", fade: 1.2 },
    end: { form: "even gongB", tempo: 5 / 6, fade: 2.2 },
  },

  layers: {
    breath: { part: "chords", voice: "sheng", in: `title ${PONDS} shelf puzzle problem win loss draw end`, count: 3, between: [180, 480], level: -21, arc: "7687578" },
    ruan: { part: "figure", voice: "ruan", in: `title ${PONDS} shelf puzzle win loss draw`, phrase: ["c0:6 c1:2 c0:4 .:4", "c0:4 .:4 c1:4 c0?:4", "c0:10 c1?:2 c0:4"], vary: 0.25, bass: true, octave: -1, push: 6, level: -14, arc: "78768.8" },
    // The zither's left and right hand, going between three ways of filling a bar.
    zheng: { part: "figure", voice: "zheng", in: "title morning lotus maple spring dusk shelf win draw", phrase: ["c0:2 c1:2 c2:2 c3:4 c2:2 c1:4", "c1:2 c3:2 c2:2 c4:6 c3?:2 c2:2", "c0:4 c2:2 c3:2 c1:2 c2:6"], vary: 0.5, level: -15, arc: "76858.7", pan: -0.2 },
    thread: { part: "figure", voice: "zheng", in: "snow bamboo aurora puzzle problem loss end rain", phrase: ["c1:4 c3:4 c2:8", "c0:6 c2:2 c3:8", "c2:3 c3:3 c1:10"], vary: 0.45, level: -16, arc: "78677", pan: -0.2 },

    flute: { part: "line", voice: "dizi", in: "title morning spring win", plan: "bank . ripple .. home' . | bank+2 ripple .. ~bank+3 . home' ... | wade . skim .. bank home'", octave: 1, level: -14, arc: "7876.88", pan: 0.1 },
    low: { part: "line", voice: "xiao", in: "lotus bamboo shelf draw", plan: "willow .. wade . home' .. | willow+2 . ripple ... | ~wade+4 . willow-1 .. home' .", octave: 1, level: -13, arc: "787.868", pan: 0.08 },
    silk: { part: "line", voice: "erhu", in: "maple dusk", plan: "willow . bank .. | ripple? . home' ... | willow+2 .. ~bank+3 . wade home' ..", octave: 1, level: -15, arc: "78768.", pan: 0.08 },
    plucked: { part: "line", voice: "zheng", in: "rain", plan: "bank? . ripple .. willow . | home' ... bank+2 . ~ripple+1 .. home' .", octave: 1, level: -10, arc: "7868.78", pan: 0.08 },
    stones: { part: "line", voice: "qing", in: "snow aurora", plan: "wade .. willow . | skim ... bank . home' .. | willow+2 . ~wade+4 ...", octave: 1, level: -13, arc: "78768.8", pan: 0.1 },
    // The same line at the same time on another instrument, as a teahouse band has it.
    withFlute: { part: "double", of: "flute", voice: "pipa", in: "morning spring win", octave: 0, level: -14, over: { intensity: 0.4 }, arc: "7.86878", pan: -0.28 },
    withLow: { part: "double", of: "low", voice: "zheng", in: "lotus bamboo", octave: -1, level: -16, over: { intensity: 0.4 }, arc: "78.68", pan: -0.28 },
    withSilk: { part: "double", of: "silk", voice: "zheng", in: "maple dusk", octave: 0, level: -16, over: { intensity: 0.4 }, arc: "7.878", pan: -0.28 },
    // In the cold the second player comes a bar late: an answer from the far bank.
    farBank: { part: "double", of: "stones", voice: "xiao", in: "snow aurora", after: 16, octave: -1, level: -17, over: { intensity: 0.3 }, arc: "78.7", pan: -0.25 },
    sweep: { part: "line", voice: "zheng", in: `title ${PONDS} win`, plan: "..... sweep ...... sweep-2 .... sweep+1 .......", octave: 0, level: -17, arc: "7867", pan: -0.1 },

    // A pulse as the frogs grow few.
    knock: { part: "figure", voice: "muyu", in: PONDS, phrase: "c2:3 c2?:3 c3:2 c2:3 c3?:1", vary: 0.4, level: -18, over: { intensity: 0.45 }, arc: "78767", pan: 0.24 },
    heart: { part: "figure", voice: "drum", in: PONDS, phrase: ["0:6 0?:2 0:8", "0:4 .:2 0?:2 0:4 0?:4"], vary: 0.3, octave: -1, level: -17, over: { intensity: 0.6 } },
    lute: { part: "figure", voice: "pipa", in: PONDS, phrase: ["c2 c3 c2 c4 . c3 c2? c3", "c3 c2 c3 c4 c3? . c2 c4"], vary: 0.5, level: -20, over: { intensity: 0.7 }, arc: "786.8", pan: 0.28 },
    // The child is behind: one low string under everything, that does not move when the chord does.
    under: { part: "figure", voice: "erhu", in: PONDS, phrase: "0:14 .:2", vary: 0, steady: true, octave: -1, level: -22, over: { danger: 0.35 } },
    tremble: { part: "figure", voice: "pipa", in: PONDS, phrase: ".:8 /0.5 c2? c2 c2 c2 c2 c2 c3 c2 c2? c2 c2 c2 c3 c3 c3 c2", vary: 0.2, octave: 0, level: -21, over: { danger: 0.6 }, arc: "7.8.67", pan: 0.2 },
    // A crown is one row away.
    nearly: { part: "figure", voice: "qing", in: PONDS, phrase: ["c4:2 c5:2 c4:2 c6?:2", "c5:2 c4:2 c6:2 c4?:2"], vary: 0.4, level: -21, over: { progress: 0.5 }, pan: 0.3 },

    drizzle: { part: "drops", voice: "drop", in: "rain", every: 4, grid: 1, notes: "c3 c4 c5 c6 c4", octave: 1, level: -21, pan: 0.3 },
    plips: { part: "drops", voice: "drop", in: "title morning lotus maple spring bamboo shelf puzzle problem win loss draw end", every: 26, grid: 1, notes: "c2 c3 c4 c5", octave: 1, level: -17, pan: 0.32 },
    crickets: { part: "figure", voice: "reeds", in: "dusk", phrase: "0:2 0:1 .:5 0?:2 0?:1 .:8", vary: 0.3, octave: 1, level: -24, pan: 0.35 },
    clappers: { part: "figure", voice: "clapper", in: "bamboo", phrase: "0:3 0?:3 0:2 .:4", vary: 0.3, octave: 2, level: -23, pan: 0.3 },
    lapping: { part: "figure", voice: "water", in: "title lotus snow aurora problem end", phrase: "0:9 .:20", vary: 0, steady: true, level: -31, arc: "7687" },
    frost: { part: "drops", voice: "qing", in: "snow aurora problem puzzle", every: 22, grid: 2, notes: "c3 c4 c5", octave: 1, level: -22, pan: -0.3 },
  },

  cues: {
    crown: { on: "now", parts: [{ voice: "qing", phrase: "0:1 2:1 3:1 5:1 7!:8", level: -11, octave: 1 }, { voice: "zheng", phrase: "/0.5 0 1 2 3 4 5 6 7 8:6", level: -12 }], duck: { by: 4, seconds: 1 } },
    "crown-far": { on: "now", parts: [{ voice: "zheng", phrase: "4:1 3:1 2~:6", level: -13 }], duck: { by: 2, seconds: 0.5 } },
    // Three hops or more in a turn: the drum, a hand across all the strings, the stones answering.
    grand: { on: "now", parts: [{ voice: "drum", phrase: "0!:4", level: -6, octave: -1 }, { voice: "zheng", phrase: "/0.5 0 1 2 3 4 5 6 7 8 9 10 11 12!:8", level: -10 }, { voice: "qing", phrase: ".:6 5:1 7:1 10!:8", level: -11, octave: 1 }, { voice: "sheng", phrase: ".:2 0+3+5:12", level: -17 }], duck: { by: 6, seconds: 1.4 } },
    sing: { on: "now", parts: [{ voice: "muyu", phrase: "0:1 2:1 3:1 2?:1 5:1", level: -13 }] },
    // A hop must be taken: two knocks, and a string that asks.
    call: { on: "now", parts: [{ voice: "muyu", phrase: "3:1 3!:1", level: -12 }, { voice: "zheng", phrase: ".:1 2?:1 3~:5", level: -13, octave: 1 }], duck: { by: 2, seconds: 0.5 } },
    stuck: { on: "now", parts: [{ voice: "zheng", phrase: "1:1 0~:2 1~:1 0~:5", level: -13 }, { voice: "muyu", phrase: "0:3 0?:1", level: -14 }], duck: { by: 2, seconds: 0.8 } },
    win: { on: "beat", chord: "[0,3]", parts: [{ voice: "dizi", phrase: "0:1 1:1 2:1 3:1 4:1 3:1 5!:10", level: -13, octave: 1 }, { voice: "zheng", phrase: ".:4 /0.5 0 1 2 3 4 5 6 7 8 9 10:8", level: -11 }, { voice: "qing", phrase: ".:6 5+8:10", level: -13, octave: 1 }, { voice: "drum", phrase: "0:3 0?:1 0:2 0!:10", level: -11, octave: -1 }], duck: { by: 6, seconds: 1.8 }, next: "win" },
    // Falls, and then lifts at the end: there is another game in it.
    loss: { on: "beat", parts: [{ voice: "xiao", phrase: "4:2 3:2 1:3 2~:9", level: -14, octave: 1 }, { voice: "zheng", phrase: ".:4 0+3:12", level: -14 }], duck: { by: 5, seconds: 1.6 }, next: "loss" },
    // Two players who meet on one note.
    tie: { on: "beat", chord: "[0,3]", parts: [{ voice: "dizi", phrase: "5:2 4:2 3~:8", level: -15, octave: 0 }, { voice: "zheng", phrase: "0:2 2:2 3~:8", level: -12, octave: 0 }, { voice: "qing", phrase: ".:4 3:8", level: -14, octave: 1 }], duck: { by: 5, seconds: 1.4 }, next: "draw" },
    gift: { on: "now", parts: [{ voice: "qing", phrase: "0:1 3:1 5:1 8:6", level: -12, octave: 1 }, { voice: "drop", phrase: ".:1 7:1 8:1 10:2", level: -16, octave: 1 }], duck: { by: 4, seconds: 0.9 } },
    soft: { on: "now", parts: [{ voice: "zheng", phrase: "3:2 2~:6", level: -15 }] },
  },
  sounds: {
    // The signature: a string plucked as the frog leaves, and bent up a step to where it lands.
    leap: { phrase: "0?:1 1~:4", voice: "zheng", on: "scale", octave: 0, level: -14, body: { voice: "muyu", level: -16 } },
    "leap-far": { phrase: "0?:1 1~:4", voice: "zheng", on: "scale", octave: -1, level: -16, body: { voice: "muyu", level: -20 } },
    land: { phrase: "0:1", voice: "muyu", on: "scale", octave: 0, level: -11, body: { voice: "drop", level: -20 } },
    "land-far": { phrase: "0:1", voice: "muyu", on: "scale", octave: -1, level: -13, body: { voice: "drop", level: -23 } },
    // Over a frog: a note higher for each in the turn.
    hop: { phrase: "0:4", voice: "qing", on: "scale", octave: 1, level: -11, body: { voice: "muyu", level: -17 }, duck: 2 },
    "hop-far": { phrase: "0:3", voice: "pipa", on: "scale", octave: 0, level: -14, body: { voice: "muyu", level: -20 } },
    pick: { phrase: "2:1", voice: "zheng", on: "scale", octave: 0, level: -17 },
    down: { phrase: "1?:1 0~:2", voice: "zheng", on: "scale", octave: 0, level: -18 },
    splash: { phrase: "0:2", voice: "water", on: "drum", level: -16, body: { voice: "drop", level: -14 } },
    dry: { phrase: "0:1 1:1", voice: "drop", on: "scale", octave: 1, level: -19 },
    no: { phrase: "1:1 0:1", voice: "muyu", on: "scale", octave: 0, level: -14 },
    water: { phrase: "0:1", voice: "drop", on: "scale", octave: 1, level: -14 },
    back: { phrase: "3:1 2:1 1:1", voice: "zheng", on: "scale", level: -17 },
    hint: { phrase: "2:1 4:4", voice: "qing", on: "scale", octave: 0, level: -17 },
    flower: { phrase: "0:4", voice: "qing", on: "scale", octave: 1, level: -12, body: { voice: "drop", level: -18 } },
    step: { phrase: "0:1", voice: "muyu", on: "scale", octave: 1, level: -21 },
    open: { phrase: "0:1", voice: "drop", on: "scale", octave: 1, level: -16, body: { voice: "clapper", level: -29 } },
    close: { phrase: "0:1", voice: "drop", on: "scale", octave: 0, level: -16, body: { voice: "clapper", level: -29 } },
    go: { phrase: "0:1 3:3", voice: "muyu", on: "scale", level: -11, body: { voice: "drum", level: -14 } },
  },
})
