// Slow Soup: a pot stirred in three, three and two, and never quite evenly.
// Pots, bowls and a ladle play it; a long gut string is drawn out like dough.
//
// The scale is seven notes after the harmonics that many mbiras of Zimbabwe
// are tuned near: thirds and sixths that are neither major nor minor (11/9,
// 18/11), which here are the steam. What is taken is the scale, and the way
// two short lines cross to make a third; no piece, and no thumb piano.
// Nothing is harmonized in triads: open fourths and fifths over a low hum.

import { defineScore, meter } from "../score.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { mbira } from "../world.ts"

/** The gardens: open soup, among clay and stones, where it flows; and what a guest may do to it for a while. */
const SOUP = "play clay river ride slow"
const ALL = `title ${SOUP} moon problem shelf`

export const SCORE = defineScore({
  id: "slow-soup",
  title: "Slow Soup",
  about: "A pot stirred in three, three and two by bowls, a ladle and a long gut string, in a scale whose thirds are neither major nor minor; and every dumpling goes down with a slurp.",
  tonic: 168.7,
  scale: mbira,
  pure: false,
  meter: meter(3, 3, 2),
  bpm: 86,
  feel: { human: 6 },
  rush: 0.08,
  space: { seconds: 1.1, bright: 4600, before: 12, level: -11 },
  trim: 8,

  voices: {
    // Rice bowls, struck with a wooden spoon: thick, a little cracked.
    bowls: struck({ rings: [[1, 1, 0.62], [2.24, 0.3, 0.3], [3.61, 0.34, 0.2], [6.3, 0.07, 0.06]], around: 340, beater: [2100, 3, 0.14], rough: 12, bright: 15, room: 0.24 }),
    // Small cups, for the hand and for what glints.
    cups: struck({ rings: [[1, 1, 0.5], [2.31, 0.22, 0.2], [4.05, 0.12, 0.09]], around: 900, beater: [3600, 2, 0.12], pair: 1.6, bright: 14, room: 0.3 }),
    pot: struck({ rings: [[1, 1, 0.9], [2.02, 0.5, 0.5], [2.93, 0.24, 0.3], [5.1, 0.08, 0.1]], around: 100, beater: [420, 4, 0.12], drive: 0.5, body: [[170, 2, 0.6]], ring: false, release: 0.2, bright: 13, room: 0.12 }),
    dough: string({ at: 0.13, edge: 0.3, sustain: 1.7, gut: 0.8, stiff: 0.00005, body: [[210, 3, 0.7], [540, 2, 0.4]], buzz: 0.05, bright: 12, ring: true, room: 0.28 }),
    pipe: air({ partials: [1, 0.3, 0.07, 0.1], wide: 6, breath: 0.3, breathAt: [2300, 1.2], body: [[820, 2, 0.4]], spread: 0.18, attack: 0.07, release: 0.26, glide: 0.16, vibrato: { rate: 4.4, cents: 18, after: 0.45 }, room: 0.45 }),
    steam: air({ partials: [1, 0.4, 0.22, 0.12, 0.05], wide: 16, breath: 0.22, breathAt: [760, 1.2], body: [[340, 2, 0.5]], spread: 0.5, attack: 1.2, release: 1.9, bright: 7, room: 0.35 }),
    // Someone eating a noodle, whole.
    slurp: air({ partials: [1, 0.55, 0.42, 0.3, 0.16, 0.1], wide: 9, breath: 0.6, breathAt: [1500, 2.2], body: [[900, 4, 0.9], [1900, 4, 0.5]], spread: 0.05, attack: 0.02, release: 0.07, glide: 0.09, room: 0.12 }),
    plop: drip({ t60: 0.2, rise: 1.1, splash: 0.22, room: 0.3 }),
    ladle: skin({ tune: 253, head: "loaded", t60: 0.09, drop: 1.4, edge: 0.7, slap: [1300, 9, 0.6], room: 0.16 }),
    lid: skin({ tune: 84.4, head: "plain", t60: 0.5, drop: 2, edge: 0.3, slap: [600, 5, 0.2], room: 0.16 }),
    sesame: shaken({ at: 6100, q: 1.3, long: 0.07, seeds: 30, room: 0.14 }),
  },

  motifs: {
    call: "0:3 4:3 3:2 | 2:3 4:1 5:4 | 4:3 1:5",
    other: "7:2 6:1 5:3 4:2 | 5:3 4:5",
    reply: "2:3 1:3 3:2 | 0:8",
    chip: "4:1 2:1 .:1 3:2 .:3",
    drift: "0:2 2:3 4:3 | 5:3 4:2 2:3",
    glint: "7:1 9:2 8:5",
  },
  sections: {
    home: { chords: "[0,4,7] | [0,3,7] | [-1,3,6] | [0,4,7]" },
    stir: { chords: "[1,4,8] | [3,7,10] | [1,5,8] | [-1,3,6]" },
    deep: { chords: "[3,7,10] | [2,6,9] | [0,3,7] | [-1,3,6]", shift: -498.045 },
    end: { chords: "[0,3,7] | [0,4,7]" },
  },
  states: {
    title: { form: "home stir", tempo: 7 / 8, fade: 2 },
    play: { form: "home home stir home deep stir", land: "bar", fade: 1.4 },
    moon: { form: "deep home deep stir", land: "bar", tempo: 7 / 8, fade: 1.8 },
    clay: { form: "stir home home deep", land: "bar", fade: 1.4 },
    river: { form: "home stir home stir deep", land: "bar", tempo: 15 / 16, fade: 1.4 },
    // Over its own back: quick and light. And the soup standing still.
    ride: { form: "stir home", land: "beat", tempo: 9 / 8, fade: 0.6 },
    slow: { form: "deep home", land: "beat", tempo: 3 / 4, fade: 0.9 },
    problem: { form: "deep home", tempo: 3 / 4, fade: 2.4 },
    shelf: { form: "stir home", fade: 1.4 },
    supper: { form: "end", tempo: 9 / 8, next: "shelf", land: "beat", fade: 0.7 },
    burnt: { form: "end", tempo: 7 / 8, next: "shelf", fade: 1.1 },
  },

  layers: {
    steam: { part: "chords", voice: "steam", in: `${ALL} supper burnt`, count: 2, between: [160, 340], level: -23 },
    pot: { part: "figure", voice: "pot", in: "title play clay river ride moon shelf supper", phrase: ["c0:3 c0?:3 c1:2", "c0:6 c1?:2", "c0:3 .:3 c0:2"], vary: 0.4, octave: -1, level: -19, arc: "78687" },
    bowls: { part: "figure", voice: "bowls", in: "title play river ride shelf supper", phrase: ["c0 .:1 c2 c1:2 c2 c0:2", "c1 .:1 c0 c2:2 c1? c2:2", "c2 .:1 c1 c0:2 c1 c2? c0"], vary: 0.45, level: -12, arc: "786.878", pan: -0.2 },
    // Seven against eight: it comes round once in seven bars.
    cross: { part: "figure", voice: "bowls", in: "play clay river moon shelf", phrase: [".:1 c2:2 c0:2 c1?:2", ".:1 c1:2 c2:2 c0:2"], vary: 0.45, level: -15, octave: 1, over: { intensity: 0.3 }, arc: "8.76.", pan: 0.24 },
    dough: { part: "figure", voice: "dough", in: "title play ride slow moon problem shelf", phrase: ["c0:3 c2:3 c1:2", "c1:3 c0:5", "c0:5 c2:3", "c2:3 c1:5"], vary: 0.5, level: -14, arc: "68.5786", pan: 0.14 },
    pipe: { part: "line", voice: "pipe", in: "title play ride slow moon shelf", plan: "call . other .. | ~call+2 .. reply . | other-1 .. call' . | glint ... reply' ..", octave: 1, level: -17, arc: "787.8.6" },
    plucks: { part: "figure", voice: "dough", in: "clay", phrase: ["c0:2 c0:1 c2:3 c0:2", "c1:2 c0:4 c2:2", "c2:5 c0:1 c1:2"], vary: 0.5, level: -14, arc: "7.86.8", pan: 0.14 },
    tow: { part: "figure", voice: "dough", in: "river", phrase: ["c0:8", "c2:5 c1:3", "c1:8", "c0:3 c1:2 c2:3"], vary: 0.4, level: -14, arc: "78.678", pan: 0.14 },
    // Among clay the pipe is short of breath and answers itself; where it flows it goes on and on.
    piper: { part: "line", voice: "pipe", in: "clay", plan: "chip . . chip+2 | . reply chip-1 . | other . chip' .", octave: 1, level: -17, arc: "7.86.8" },
    rower: { part: "line", voice: "pipe", in: "river", plan: "drift ~drift+1 . call | drift-1 . drift' ~call+2 | . drift+2 other .", octave: 1, level: -17, arc: "78.687" },
    cups: { part: "drops", voice: "cups", in: `${ALL} burnt`, every: 19, grid: 1, notes: "4 7 5 9", octave: 1, level: -20, pan: -0.1 },
    ladle: { part: "figure", voice: "ladle", in: "play clay ride shelf supper", phrase: ["0 .:2 0 .:2 0 0?", "0 .:1 0? 0 .:2 0 .:1"], vary: 0.4, level: -22, over: { intensity: 0.15 }, arc: "78.67" },
    lid: { part: "figure", voice: "lid", in: "play clay ride supper", phrase: ["0:6 0?:2", "0:3 0?:3 0:2"], vary: 0.35, level: -18, over: { intensity: 0.45 }, arc: "8778." },
    // Among clay the bowls are turned over and knocked, low, on the other side of the three.
    crocks: { part: "figure", voice: "bowls", in: "clay", phrase: ["c0:2 c1 c0:3 c2:2", "c1:3 c0:2 c2 c0:2", "c0 .:1 c0 c2:3 c1:2"], vary: 0.4, octave: -1, level: -12, arc: "78.876", pan: -0.22 },
    // Where it flows the cups run, up and over and down.
    flow: { part: "figure", voice: "cups", in: "river", phrase: ["c0 c1 c2 c3 c2 c1 c2 c1", "c1 c2 c3 c4 c3 c2 c1 .", "c0 c2 c1 c3 c2 c4 c3 c2"], vary: 0.45, octave: 1, level: -21, arc: "8767.", pan: 0.2 },
    skip: { part: "figure", voice: "cups", in: "ride", phrase: ["c2 . c3 c4 . c3 c2 .", "c3 . c4 c2 . c4 c3 ."], vary: 0.4, octave: 1, level: -18, pan: 0.18 },
    sesame: { part: "figure", voice: "sesame", in: "play river ride supper", phrase: "0! 0? 0 0! 0? 0 0! 0?", vary: 0.4, level: -29, over: { intensity: 0.6 }, push: -4 },
  },

  cues: {
    supper: { on: "now", chord: "[0,4,7]", parts: [{ voice: "bowls", phrase: "c0:1 c1:1 c2:1 c1:1 c2:1 c3:3", level: -10 }, { voice: "cups", phrase: ".:2 c2:1 c3:1 c4:1 c5:3", level: -16 }, { voice: "pot", phrase: "c0:5 c0:3", level: -12, octave: -1 }], duck: { by: 4, seconds: 1.6 }, next: "supper" },
    burnt: { on: "now", parts: [{ voice: "lid", phrase: "0:3 0:5", level: -12 }, { voice: "dough", phrase: "c2:2 c1:2 c0:4", level: -12 }], duck: { by: 3, seconds: 1.4 }, next: "burnt" },
    // A flourish for each guest, in the order they come: its gait, on one of the instruments.
    guest0: { on: "beat", chord: "[0,4,7]", parts: [{ voice: "pipe", phrase: "c0:1 c2:1 c4:4", level: -13, octave: 1 }, { voice: "cups", phrase: ".:2 c3:1 c4:3", level: -14, octave: 1 }], duck: { by: 3, seconds: 1.2 } },
    guest1: { on: "beat", chord: "[1,4,8]", parts: [{ voice: "dough", phrase: "c1:1 .:1 c1:1 c3:4", level: -11 }, { voice: "bowls", phrase: ".:4 c2:1 c3:2", level: -13 }], duck: { by: 4, seconds: 1 } },
    guest2: { on: "beat", chord: "[0,3,7]", parts: [{ voice: "ladle", phrase: "0:1 0:1 0:1 0:4", level: -14 }, { voice: "cups", phrase: "c0:1 c2:1 c1:1 c3:4", level: -14, octave: 1 }], duck: { by: 2, seconds: 0.9 } },
    guest3: { on: "beat", chord: "[-1,3,6]", parts: [{ voice: "pot", phrase: "c0:2 c0:4", level: -12 }, { voice: "cups", phrase: ".:2 c1:1 c2:1 c4:3", level: -14, octave: 1 }], duck: { by: 4, seconds: 1.6 } },
    guest4: { on: "beat", chord: "[3,7,10]", parts: [{ voice: "cups", phrase: "c5:1 c4:1 c3:1 c2:1 c1:3", level: -11, octave: 1 }, { voice: "pipe", phrase: ".:2 c4:4", level: -15, octave: 1 }], duck: { by: 2, seconds: 1.4 } },
    guest5: { on: "beat", chord: "[0,4,9]", parts: [{ voice: "bowls", phrase: "c0:1 c2:1 c0:1 c3:4", level: -10 }, { voice: "ladle", phrase: "0:2 0:2 0:2", level: -18 }], duck: { by: 3, seconds: 0.9 } },
    guest6: { on: "beat", chord: "[1,5,8]", parts: [{ voice: "bowls", phrase: "c1:1 c2:1 c3:1 c2:1 c1:3", level: -10 }, { voice: "pipe", phrase: ".:3 c1:4", level: -15, octave: 1 }], duck: { by: 2, seconds: 1.6 } },
    guest7: { on: "beat", chord: "[2,6,9]", parts: [{ voice: "pipe", phrase: "c4:1 c1:1 c5:4", level: -13, octave: 1 }, { voice: "bowls", phrase: ".:1 c1:2 c3:3", level: -13 }], duck: { by: 3, seconds: 1 } },
    guest8: { on: "beat", chord: "[0,3,8]", parts: [{ voice: "dough", phrase: "c0:3 c1:3 c2:4", level: -11 }, { voice: "cups", phrase: ".:6 c3:4", level: -14, octave: 1 }], duck: { by: 5, seconds: 2 } },
    guest9: { on: "beat", chord: "[-1,2,6]", parts: [{ voice: "lid", phrase: "0:2 0:2 0:2", level: -13 }, { voice: "bowls", phrase: "c0:2 c1:2 c3:4", level: -13 }], duck: { by: 4, seconds: 1.2 } },
    gift: { on: "now", parts: [{ voice: "dough", phrase: "c0:1 c1:1 c2:1 c3:5", level: -11 }], duck: { by: 3, seconds: 1 } },
  },
  sounds: {
    // The signature: up it goes, and a drop falls back in. Higher the longer the wyrm.
    slurp: { phrase: "0:1 4~:1", voice: "slurp", on: "scale", level: -12, octave: 1, body: { voice: "plop", level: -13 } },
    // After the slurp, now and then: a hiccup, a puff of steam, a hum.
    hic: { phrase: "2:1", voice: "plop", on: "scale", level: -14, octave: 1 },
    puff: { phrase: "0:2", voice: "pipe", on: "chord", level: -20, octave: 1 },
    hum: { phrase: "0:1 2:1 1:2", voice: "pipe", on: "chord", level: -18 },
    // A wish that was nearly drawn: two cups, and the second stays open.
    nearly: { phrase: "3:1 2:3", voice: "cups", on: "chord", level: -15 },
    turn: { phrase: "0:1", voice: "cups", on: "chord", level: -11 },
    no: { phrase: "0:1", voice: "ladle", on: "drum", level: -18 },
    // Something to bump into has come close ahead: two knocks, once.
    warn: { phrase: "0:1 0:2", voice: "lid", on: "drum", level: -17, gap: 1.5 },
    bump: { phrase: "2:1 0:3", voice: "dough", on: "chord", level: -11, octave: -1, body: { voice: "lid", level: -15 } },
    lantern: { phrase: "0:2", voice: "bowls", on: "scale", level: -14, octave: 1 },
    whirl: { phrase: "0:1 2~:1 5~:2", voice: "pipe", on: "scale", level: -17, octave: 1 },
    tap: { phrase: "0:1", voice: "bowls", on: "chord", level: -17 },
    step: { phrase: "0:1", voice: "sesame", on: "drum", level: -20 },
  },
})
