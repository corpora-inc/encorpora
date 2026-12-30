// Snail's Pace: music for a garden where nobody hurries, in a slow ten.
//
// The scale is Archytas' diatonic, as a lyre player of Tarentum tuned it in the
// fourth century before our era: 1/1 28/27 32/27 4/3 3/2 14/9 16/9. Its first
// step is a third of a tone, so small that the ear hears a lean, not a move: a
// snail's step. What is taken from it is the tuning, and the way old Greek
// melody hangs from the fourth above and sinks to the home note by that small
// step. No ancient piece is quoted. There are no triads; open fourths and
// fifths stand still, and nothing is retuned.
//
// The bar is ten, three and two and two and three: a long foot, two short, a
// long. The idea: every line slides the last little way home, as the acorn does.
//
//   In the game (games/puttpond/src/game/sound.ts):
//     putt    weight: how hard. bank { degree: the bounce's number } climbs
//     drop    the acorn in the cup: the signature
//     feel    intensity: how fast it rolls; progress: holes of the round done

import { defineScore, meter } from "../score.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { archytas } from "../world.ts"

const ALL = "title play problem shelf"

export const SCORE = defineScore({
  id: "snails-pace",
  title: "Snail's Pace",
  about: "A gut lyre, a hollow reed and wooden cups in a slow ten, tuned as Archytas tuned: every line leans the last third of a tone home.",
  tonic: 176.3,
  scale: archytas,
  pure: false,
  meter: meter(3, 2, 2, 3),
  bpm: 80,
  feel: { human: 8 },
  rush: 0.04,
  space: { seconds: 1.7, bright: 3900, before: 14, level: -11 },
  trim: 11,

  voices: {
    // A tortoise's shell strung with gut: short, warm, a little nasal.
    lyre: string({ at: 0.17, edge: 0.5, sustain: 1.5, gut: 0.75, stiff: 0.00006, body: [[230, 3, 0.8], [610, 2.4, 0.6]], bright: 14, ring: true, room: 0.24 }),
    low: string({ at: 0.28, edge: 0.3, sustain: 1.7, gut: 0.8, stiff: 0.00012, body: [[120, 3, 0.7], [310, 2, 0.5]], bright: 11, ring: true, room: 0.16 }),
    reed: air({ partials: [1, 0.09, 0.4, 0.04, 0.17], wide: 6, breath: 0.2, breathAt: [2100, 1.3], body: [[820, 2, 0.6]], spread: 0.15, attack: 0.1, release: 0.35, glide: 0.16, vibrato: { rate: 4.4, cents: 11, after: 0.6 }, room: 0.45 }),
    dew: air({ partials: [1, 0.34, 0.12, 0.2, 0.05], wide: 16, breath: 0.12, breathAt: [700, 1.2], body: [[340, 2, 0.5]], spread: 0.45, attack: 1.6, release: 2.2, bright: 7, room: 0.4 }),
    // Acorn cups knocked together, and a hollow stump.
    cups: struck({ rings: [[1, 1, 0.2], [2.61, 0.3, 0.09], [4.9, 0.16, 0.05], [7.7, 0.07, 0.03]], around: 700, beater: [2300, 2.4, 0.2], rough: 18, body: [[900, 3, 0.4]], bright: 13, room: 0.22 }),
    stump: struck({ rings: [[1, 1, 0.55], [2.3, 0.34, 0.26], [3.9, 0.16, 0.12]], around: 120, beater: [480, 4, 0.14], drive: 0.4, body: [[210, 2, 0.6]], ring: false, release: 0.18, bright: 12, room: 0.14 }),
    bell: struck({ rings: [[1, 1, 1.5], [2.76, 0.32, 0.7], [5.4, 0.14, 0.3]], around: 900, beater: [3100, 2, 0.12], rough: 6, bright: 13, room: 0.42 }),
    hand: skin({ tune: 117.5, head: "plain", t60: 0.34, drop: 1.4, edge: 0.3, slap: [900, 5, 0.18], room: 0.18 }),
    husk: shaken({ at: 4300, q: 1.4, long: 0.08, seeds: 26, room: 0.18 }),
    plop: drip({ t60: 0.14, rise: 0.8, splash: 0.3, room: 0.36 }),
  },

  motifs: {
    call: "3:3 4:2 3:2 1:1 0:2 | 0:7 .:3",
    other: "4:2 5:1 4:4 3:3 | 2:3 1:2 0:5",
    reply: "6:3 4:2 3:5 | 1:2 0:8",
    glint: "7:2 8~:1 7:7",
  },
  sections: {
    home: { chords: "[0,3,4] | [0,3,4] | [-1,2,3] | [0,3,4]" },
    shade: { chords: "[-2,2,5] | [-1,2,3] | [0,3,6] | [0,3,4]" },
    deep: { chords: "[-3,0,3] | [-2,2,4] | [-3,0,1] | [0,3,4]", shift: -498 },
    end: { chords: "[0,3,4] | [0,4,7]" },
  },
  states: {
    title: { form: "home shade", tempo: 7 / 8, fade: 2 },
    play: { form: "home shade home deep shade", land: "bar", fade: 1.8 },
    problem: { form: "deep", tempo: 7 / 8, fade: 2.4 },
    shelf: { form: "shade home", fade: 1.5 },
    win: { form: "end", tempo: 9 / 8, next: "play", land: "beat", fade: 0.7 },
  },

  layers: {
    dew: { part: "chords", voice: "dew", in: `${ALL} win`, count: 2, between: [160, 340], level: -23 },
    low: { part: "figure", voice: "low", in: "title play shelf win", phrase: ["c0:5 c1:5", "c0:3 .:2 c1:5", "c0:7 c0?:3"], vary: 0.4, octave: -1, level: -15, arc: "78687" },
    lyre: { part: "figure", voice: "lyre", in: ALL, phrase: ["c0:2 c1:1 c2:2 c1:2 c2?:1 c1:2", "c2:3 c1:2 c0:2 c1?:3", "c1:1 c2:2 c0:2 c2:2 c1:3"], vary: 0.5, level: -18, arc: "68.7857", pan: -0.18 },
    // Eleven against ten: it never sits down.
    cups: { part: "figure", voice: "cups", in: "play shelf win", phrase: "c1:2 c2:3 c0:2 c2?:4", vary: 0.5, octave: 1, level: -24, over: { intensity: 0.25 }, arc: "7.687", pan: 0.24 },
    stump: { part: "figure", voice: "stump", in: "play win", phrase: ["c0:3 .:4 c0?:3", "c0:5 c0?:2 .:3"], vary: 0.4, octave: -1, level: -18, over: { intensity: 0.35 }, arc: "8767." },
    reed: { part: "line", voice: "reed", in: "title play shelf", plan: "call .. other . | ~call+1 ... reply .. | other . glint .. call' ... reply ..", fit: "free", octave: 1, level: -21, arc: "787.8.7" },
    hand: { part: "figure", voice: "hand", in: "play win", phrase: ["0:3 0?:2 0:2 0?:3", "0:5 0?:2 0:3"], vary: 0.4, level: -21, over: { intensity: 0.5 } },
    husk: { part: "figure", voice: "husk", in: "play shelf win", phrase: "0! 0? 0 0? 0", vary: 0.4, level: -30, over: { intensity: 0.4 }, arc: "67.76", push: -4 },
    drops: { part: "drops", voice: "plop", in: ALL, every: 19, grid: 1, notes: "4 7 6 8", octave: 1, level: -27, pan: 0.12 },
  },

  cues: {
    win: { on: "now", chord: "[0,3,4]", parts: [{ voice: "lyre", phrase: "c0:1 c1:1 c2:1 c3:2 c4:1 c5!:4", level: -11 }, { voice: "bell", phrase: ".:3 c2:2 c3:1 c4:4", level: -16, octave: 1 }, { voice: "low", phrase: "c0:6 c0:4", level: -12, octave: -1 }], duck: { by: 4, seconds: 1.6 }, next: "win" },
    gift: { on: "now", parts: [{ voice: "bell", phrase: "c1:1 c2:1 c3:1 c4:5", level: -14, octave: 1 }, { voice: "lyre", phrase: "c0:2 c2:6", level: -13 }], duck: { by: 3, seconds: 1 } },
  },
  sounds: {
    putt: { phrase: "0:2", voice: "stump", on: "chord", level: -10, body: { voice: "cups", level: -13 } },
    // Wood on wood, a rung higher for each bank of one stroke.
    bank: { phrase: "0:1", voice: "cups", on: "chord", level: -12 },
    spring: { phrase: "0:1 3:2", voice: "lyre", on: "chord", level: -13 },
    // The acorn rattles in the cup, and the small step leans home: the signature.
    drop: { phrase: "1:1 0:4", voice: "bell", on: "scale", level: -11, body: { voice: "cups", level: -10 } },
    sand: { phrase: "0:2", voice: "husk", on: "drum", level: -16 },
    water: { phrase: "0:2", voice: "plop", on: "chord", level: -13 },
    leaf: { phrase: "0:1 1:1 2:2", voice: "lyre", on: "chord", level: -16 },
    frog: { phrase: "0:1 2:1 4:3", voice: "reed", on: "chord", level: -14 },
    pull: { phrase: "0:1", voice: "lyre", on: "chord", level: -21 },
    over: { phrase: "2:1 1:2", voice: "cups", on: "scale", level: -17 },
    tap: { phrase: "0:1", voice: "cups", on: "chord", level: -20 },
    step: { phrase: "0:1", voice: "husk", on: "drum", level: -22 },
  },
})
