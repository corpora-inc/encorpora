// Sugar Seventh: a bakery before dawn, kneading in ten.
//
// The scale is a major one whose seventh is the seventh harmonic, 7/4: 31
// cents under a piano's. On it the home chord is 4:5:6:7, four notes of one
// string, which do not beat at all but melt into one: voices that sing without
// a piano fall into it by themselves. That chord is the sugar. The second and
// the sixth are pure to it (9/8, 5/3), and nothing is ever retuned.
//
// The bar is ten, as three, two, two and three: push, fold, fold, turn. The
// same ten is an old and noble bar in the classical music of Turkey and the
// Arab world (samai); only the count is shared here, and none of its drumming,
// its modes or its pieces.
//
// The idea: dough rises. The rolling pin goes from the first bar to the last,
// low and soft; over it tins, spoons and a squeezebox come in as the wall
// falls; and every block that crumbles is the next note up of the one chord,
// so a long rally spells the seventh out and goes on over the top.
//
//   In the game (games/crumblecomet/src/game/sound.ts):
//     crumble  { degree: how long the rally is }   up the chord
//     hat      { degree: where on the hat }        soft, low, a spring in it
//     wish, met: the chord to its fifth, and then to its seventh
//     gold     { degree: how full the basket is }  up the chord; toss, down it
//     intensity: how much of the wall is gone; danger: how low the comet is
//     with nobody under it

import { defineScore, meter } from "../score.ts"
import { ratios, type Scale } from "../tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"

const SUGAR: Scale = ratios("Sugar seventh, 4:5:6:7", [[1, 1], [9, 8], [5, 4], [4, 3], [3, 2], [5, 3], [7, 4]])
const ALL = "title play problem shelf"

export const SCORE = defineScore({
  id: "sugar-seventh",
  title: "Sugar Seventh",
  about: "A bakery before dawn, kneading in ten: a rolling pin, tins, spoons and a squeezebox, round one chord of 4:5:6:7 that melts like sugar.",
  tonic: 153.2,
  scale: SUGAR,
  pure: 7,
  meter: meter(3, 2, 2, 3),
  bpm: 98,
  feel: { human: 6 },
  rush: 0.05,
  space: { seconds: 1.1, bright: 4800, before: 8, level: -11 },
  trim: 12,

  voices: {
    // Cake tins, struck with a wooden spoon.
    tins: struck({ rings: [[1, 1, 0.6], [2.31, 0.34, 0.3], [3.9, 0.2, 0.16], [6.7, 0.08, 0.06]], around: 420, beater: [2100, 3, 0.12], rough: 12, bright: 15, room: 0.26 }),
    // Sugar glass: small, high, clear.
    glass: struck({ rings: [[1, 1, 0.9], [2.76, 0.16, 0.3], [5.4, 0.06, 0.1]], around: 1100, beater: [3600, 2, 0.08], rough: 6, bright: 14, room: 0.4 }),
    dough: string({ at: 0.32, edge: 0.18, sustain: 0.7, gut: 0.8, stiff: 0.00006, body: [[110, 2, 0.8], [260, 2, 0.5]], buzz: 0.02, bright: 10, ring: false, room: 0.1 }),
    guitar: string({ at: 0.17, edge: 0.45, sustain: 1.1, gut: 0.5, stiff: 0.00008, body: [[210, 3, 0.7], [520, 2, 0.4]], buzz: 0.03, bright: 13, ring: true, room: 0.24 }),
    squeeze: air({ partials: [1, 0.55, 0.4, 0.26, 0.18, 0.1], wide: 6, breath: 0.05, breathAt: [2600, 1.2], body: [[720, 2, 0.5]], spread: 0.25, attack: 0.05, release: 0.18, glide: 0.06, vibrato: { rate: 5.4, cents: 8, after: 0.3 }, room: 0.32 }),
    warm: air({ partials: [1, 0.4, 0.22, 0.1], wide: 14, breath: 0.1, breathAt: [480, 1.2], body: [[280, 2, 0.6]], spread: 0.5, attack: 1.2, release: 1.8, bright: 7, room: 0.35 }),
    pin: skin({ tune: 76.6, head: "loaded", t60: 0.3, drop: 2.5, edge: 0.2, slap: [340, 8, 0.25], room: 0.12 }),
    board: skin({ tune: 229.8, head: "plain", t60: 0.12, drop: 1.4, edge: 0.6, slap: [1300, 12, 0.5], room: 0.18 }),
    flour: shaken({ at: 5200, q: 1.1, long: 0.07, seeds: 30, room: 0.12 }),
    crust: shaken({ at: 2100, q: 1.4, long: 0.06, seeds: 14, room: 0.1 }),
    drop: drip({ t60: 0.13, rise: 0.6, splash: 0.2, room: 0.3 }),
  },

  motifs: {
    call: "0:3 2:2 4:2 6:3 | 5:3 4:4 .:3",
    fold: "4:2 3:1 2:2 3:2 1:3 | 2:3 1:2 0:5",
    reply: "6:3 5:2 4:2 2:3 | 1:2 0:5 .:3",
    glint: "7:3 6:2 4~:5",
  },
  sections: {
    home: { chords: "0^7 | 0 | 3 | 0^7" },
    rise: { chords: "3 | 0/2 | 5 | 0^7/4" },
    proof: { chords: "5 | 3 | 0/2 | 4sus" },
    end: { chords: "3 0^7 | 0" },
  },
  states: {
    title: { form: "home rise", tempo: 7 / 8, fade: 2 },
    play: { form: "home rise home proof rise", land: "bar", fade: 1.4 },
    problem: { form: "proof", tempo: 3 / 4, fade: 2.4 },
    shelf: { form: "rise home", tempo: 7 / 8, fade: 1.4 },
    win: { form: "end", tempo: 9 / 8, next: "play", land: "beat", fade: 0.6 },
    loss: { form: "end", tempo: 3 / 4, next: "play", fade: 1.2 },
  },

  layers: {
    warm: { part: "chords", voice: "warm", in: `${ALL} win loss`, count: 3, between: [150, 340], level: -19 },
    dough: { part: "figure", voice: "dough", in: "title play shelf win", bass: true, phrase: ["c0:3 .:2 c1?:2 c0:3", "c0:5 c1:2 c2?:3", "c0:3 c1?:2 c0:2 .:3"], vary: 0.35, octave: -1, level: -20, arc: "78786", push: 4 },
    pin: { part: "figure", voice: "pin", in: "title play win", phrase: ["0:5 0?:2 0:3", "0:3 0?:4 0:3"], vary: 0.3, level: -21, arc: "7867867" },
    guitar: { part: "figure", voice: "guitar", in: ALL, phrase: ["c0:1 c2:2 c1:2 c3:2 c2:3", "c1:3 c2:2 c0?:2 c3:3", "c2:3 c1:2 c3:2 c1?:3"], vary: 0.5, level: -14, arc: "67.7867", pan: -0.16 },
    // Seven against ten: it comes round once in seven bars.
    spoons: { part: "figure", voice: "tins", in: "play win", phrase: "c2:2 c3?:1 c1:2 c4?:2", vary: 0.4, octave: 1, level: -18, over: { intensity: 0.3 }, arc: "6.78.", pan: 0.2 },
    squeeze: { part: "line", voice: "squeeze", in: "title play shelf", plan: "call .. fold . | reply ... ~call+1 .. | fold' . glint ... reply .. | call .. fold-1 ...", octave: 1, level: -18, arc: "78.87.7" },
    answer: { part: "drops", voice: "glass", in: "title play shelf problem", every: 23, grid: 1, notes: "4 6 7 9", octave: 1, level: -20, pan: 0.24 },
    board: { part: "figure", voice: "board", in: "play win", phrase: [".:3 0:2 0?:2 .:3", ".:3 0:2 .:2 0?:1 0:2"], vary: 0.4, level: -17, over: { intensity: 0.45 }, arc: "78.68" },
    flour: { part: "figure", voice: "flour", in: "play shelf win", phrase: "0! 0? 0? 0 0? 0 0? 0! 0? 0?", vary: 0.4, level: -26, over: { intensity: 0.15 }, arc: "67.76", push: -3 },
  },

  cues: {
    win: { on: "now", chord: "0^7", parts: [{ voice: "tins", phrase: "c0:1 c1:1 c2:1 c3:1 c4:1 c5:1 c6!:4", level: -10 }, { voice: "guitar", phrase: "c0+c2:3 c1+c3:2 c0+c2+c3:5", level: -14 }, { voice: "glass", phrase: ".:6 c6:4", level: -15, octave: 1 }], duck: { by: 4, seconds: 1.6 }, next: "win" },
    lost: { on: "now", parts: [{ voice: "squeeze", phrase: "c2:3 c1:2 c0:5", level: -15 }, { voice: "pin", phrase: "0:5 0:5", level: -12 }], duck: { by: 3, seconds: 1.4 }, next: "loss" },
    gift: { on: "now", parts: [{ voice: "glass", phrase: "c1:1 c2:1 c3:1 c4:1 c5:6", level: -12 }], duck: { by: 3, seconds: 1 } },
  },
  sounds: {
    // A biscuit gone: the crust, and the next note of the chord.
    crumble: { phrase: "0:2", voice: "tins", on: "chord", level: -11, body: { voice: "crust", level: -10 } },
    crack: { phrase: "0:1", voice: "board", on: "drum", level: -13, body: { voice: "crust", level: -14 } },
    ting: { phrase: "0:1", voice: "glass", on: "chord", level: -20, octave: 1, gap: 0.05 },
    // The hat gives, and springs.
    hat: { phrase: "0:2", voice: "dough", on: "chord", level: -10, body: { voice: "pin", level: -14 } },
    throw: { phrase: "0:1 2:3", voice: "guitar", on: "chord", level: -12, octave: 1 },
    wall: { phrase: "0:1", voice: "board", on: "drum", level: -23, gap: 0.05 },
    slide: { phrase: "0:1 1:1 2:1 3:2", voice: "glass", on: "smooth", level: -19, octave: 1 },
    loose: { phrase: "2:1 0:3", voice: "guitar", on: "chord", level: -14, octave: 1 },
    bite: { phrase: "0:1", voice: "crust", on: "drum", level: -10, body: { voice: "drop", level: -14 } },
    puff: { phrase: "0:1", voice: "drop", on: "scale", level: -14, octave: 1 },
    taste: { phrase: "0:1 1:1 2:3", voice: "glass", on: "chord", level: -13 },
    fell: { phrase: "2:2 1:2 0:4", voice: "squeeze", on: "chord", level: -18 },
    wing: { phrase: "0:1 0?:1 0:1", voice: "flour", on: "drum", level: -15 },
    // What the baker wishes for: up the chord, and it stops short of the seventh. Met, it has it.
    wish: { phrase: "0:1 1:1 2:3", voice: "squeeze", on: "chord", level: -19, octave: 1 },
    met: { phrase: "0:1 1:1 2:1 3:5", voice: "tins", on: "chord", level: -11, octave: 1, body: { voice: "glass", level: -15 } },
    spoiled: { phrase: "2:1 1:3", voice: "squeeze", on: "chord", level: -21 },
    // Gold on the hat, a step of the chord for each piece; the whole chord for a full basket; and down again as she throws.
    gold: { phrase: "0:3", voice: "glass", on: "chord", level: -11, body: { voice: "crust", level: -13 } },
    full: { phrase: "0:1 1:1 2:1 3:1 4:6", voice: "guitar", on: "chord", level: -10, octave: 1, body: { voice: "glass", level: -14 } },
    toss: { phrase: "0:2", voice: "tins", on: "chord", level: -13, body: { voice: "dough", level: -14 } },
    missed: { phrase: "1:1 0:2", voice: "drop", on: "scale", level: -20 },
    tap: { phrase: "0:1", voice: "tins", on: "chord", level: -18 },
    step: { phrase: "0:1", voice: "board", on: "drum", level: -20 },
  },
})
