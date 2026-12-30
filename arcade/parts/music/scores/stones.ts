// Stone Garden: a game to think in, on struck bronze. Built on how a gamelan's
// music works, not on any piece of its repertoire: time is a circle a gong
// closes; a bare melody walks in the middle; faster instruments fill the space
// between its notes; and the weight of a phrase is on its last note, not its
// first. When play tightens, the walk slows to make room and the filling
// doubles (Java calls it irama), so it grows busier without growing louder.
//
// Two tunings, as a gamelan has: slendro (1/1 8/7 4/3 14/9 16/9) while all is
// well, and pelog (harmonics 12 to 21) when it is not. No chord is ever tuned
// to a triad. Each key is a pair a little apart, so the metal shimmers.

import { defineScore, meter } from "../score.ts"
import { air, skin, string, struck } from "../voices.ts"
import { pelogBem, slendro } from "../world.ts"

const METAL = [[1, 1, 3.4], [2.76, 0.4, 0.9], [5.4, 0.26, 0.4], [8.9, 0.12, 0.18]] as const

export const SCORE = defineScore({
  id: "stone-garden",
  title: "Stone Garden",
  about: "A board game to think in. Bronze keys in slendro and pelog, a cycle closed by a gong, a flute that comes and goes, and filling that thickens as the game tightens.",
  tonic: 264,
  scale: slendro,
  pure: false,
  meter: meter(4, 4, 4, 4),
  bpm: 58,
  feel: { human: 9 },
  space: { seconds: 2, bright: 4200, before: 12, level: -9 },
  trim: 12,

  voices: {
    slenthem: struck({ rings: [[1, 1, 4.6], [2.02, 0.12, 2], [2.7, 0.2, 0.9], [5.4, 0.08, 0.3]], around: 140, beater: [700, 7, 0.12], pair: 2.6, rough: 25, ring: false, release: 0.7, attack: 0.004, room: 0.25 }),
    saron: struck({ rings: METAL, around: 560, beater: [2900, 3, 0.16], pair: 3.4, rough: 30, ring: false, release: 0.22, bright: 13, room: 0.3 }),
    gender: struck({ rings: [[1, 1, 2.4], [2.72, 0.07, 0.35], [5.2, 0.03, 0.12]], around: 400, beater: [900, 5, 0.05], pair: 3, rough: 25, ring: false, release: 0.6, bright: 10, room: 0.35 }),
    bonang: struck({ rings: [[1, 1, 1.1], [1.51, 0.22, 0.4], [2.98, 0.2, 0.25], [4.4, 0.08, 0.12]], around: 420, beater: [1700, 3, 0.1], pair: 2.2, rough: 40, ring: false, release: 0.35, bright: 12, room: 0.3 }),
    kenong: struck({ rings: [[1, 1, 2.6], [1.98, 0.3, 1.1], [2.9, 0.16, 0.5], [4.7, 0.08, 0.2]], around: 260, beater: [1200, 5, 0.08], pair: 1.7, rough: 20, bright: 10, room: 0.4 }),
    gong: struck({ rings: [[1, 1, 6], [1.49, 0.24, 2.4], [2.01, 0.5, 3.4], [2.67, 0.18, 1.6], [3.02, 0.22, 1.8], [4.13, 0.12, 1]], around: 66, beater: [260, 14, 0.06], pair: 1.6, rough: 18, drive: 0.12, attack: 0.02, room: 0.35 }),
    siter: string({ at: 0.12, edge: 0.7, sustain: 1.1, gut: 0.3, stiff: 0.0003, body: [[420, 3, 0.8], [980, 3, 0.5]], bright: 14, ring: true, room: 0.25 }),
    suling: air({ partials: [1, 0.2, 0.09, 0.03], wide: 6, breath: 0.26, breathAt: [2300, 1.4], body: [], spread: 0.25, attack: 0.09, release: 0.35, glide: 0.16, vibrato: { rate: 4.6, cents: 26, after: 0.55 }, room: 0.6 }),
    hand: skin({ tune: 132, head: "loaded", t60: 0.6, drop: 1.2, edge: 0.3, slap: [900, 5, 0.18], room: 0.2 }),
    finger: skin({ tune: 330, head: "plain", t60: 0.16, drop: 0.8, edge: 0.8, slap: [2100, 4, 0.5], room: 0.2 }),
    stone: struck({ rings: [[1, 1, 0.07], [2.31, 0.6, 0.05], [3.9, 0.35, 0.03]], around: 1050, fixed: 1050, beater: [3100, 2, 0.4], room: 0.22 }),
  },

  motifs: {
    walk: "/4 2 1 2 0 | 2 3 4 3",
    climb: "/4 0 1 2 3 | 4 3 2 1",
    still: "/8 3 2 | 1:16",
    low: "/4 0 -1 -2 -1 | 0 1 0:8",
    breath: "4:6 3~:2 4:8 | 5:3 4~:1 3:4 2~:8",
    sigh: "3:4 2~:2 1:2 0~:8",
    bird: "7:3 6~:1 7:4 5~:8",
  },
  sections: {
    one: { chords: "[0,2,3] | [-2,0,2] | [-1,1,3] | [-2,1,0]" },
    two: { chords: "[-3,-1,0] | [1,3,4] | [-3,-2,0] | [0,2,3]" },
    three: { chords: "[-2,0,1] | [-1,0,2] | [1,3,0] | [-3,-1,1]" },
    end: { chords: "[1,3,4] | [0,2,3]" },
  },
  states: {
    title: { form: "one two", fade: 2.5 },
    think: { form: "one one two one three two", land: "bar", fade: 2.5 },
    tight: { form: "one three", scale: pelogBem, tempo: 7 / 8, fade: 1.8, pickup: { voice: "finger", phrase: "/2 0? 0 0 0!", level: -14 } },
    problem: { form: "two", tempo: 7 / 8, fade: 3 },
    win: { form: "end end", tempo: 8 / 7, next: "think", land: "beat", fade: 0.8 },
    loss: { form: "end", scale: pelogBem, tempo: 6 / 7, next: "title", fade: 1.5 },
    shelf: { form: "two three", tempo: 8 / 7, fade: 1.2 },
  },

  layers: {
    gong: { part: "figure", voice: "gong", in: "title think tight problem win loss shelf", phrase: "0:64", vary: 0, steady: true, octave: -2, level: -18 },
    kenong: { part: "figure", voice: "kenong", in: "title think tight shelf win", phrase: ".:32 c0:32", vary: 0, steady: true, level: -14, pan: -0.2 },
    kempul: { part: "figure", voice: "gong", in: "think tight shelf win", phrase: ".:24 0:32 .:8", vary: 0, steady: true, octave: -1, level: -21, pan: 0.2 },
    kethuk: { part: "figure", voice: "bonang", in: "think tight shelf", phrase: ".:4 -2:2 .:6 -2:2 .:2", vary: 0.1, steady: true, level: -21 },
    slenthem: { part: "line", voice: "slenthem", in: "title think tight shelf win loss", plan: "walk climb walk+1 low | walk still climb-1|low walk'", fit: "free", octave: -1, level: -17 },
    saron: { part: "double", of: "slenthem", voice: "saron", in: "think tight shelf win", octave: 1, level: -15, over: { intensity: 0.45 }, arc: "78.86" },
    peking: { part: "double", of: "slenthem", voice: "saron", in: "think tight win", octave: 2, twice: true, level: -22, over: { intensity: 0.7 }, pan: 0.2 },
    gender: { part: "figure", voice: "gender", in: "title think problem shelf loss", phrase: ["c0:2 c2:2 c1:2 c3:2 c2:2 c4?:2 c3:2 c1:2", "c3:2 c1:2 c2:2 c0:2 c1?:2 c2:2 c4:2 c2:2", "c1:4 c2:2 c0:2 c3:4 c2:2 c1:2"], vary: 0.5, level: -16, arc: "7685796", pan: -0.15 },
    polos: { part: "figure", voice: "bonang", in: "think tight win", phrase: "c2 . c3 . c2 . c3? . c4 . c3 . c2 . c3 .", vary: 0.4, level: -17, over: { intensity: 0.55 }, pan: 0.3 },
    sangsih: { part: "figure", voice: "bonang", in: "think tight win", phrase: ". c4 . c5 . c4? . c5 . c6 . c4 . c5 . c4?", vary: 0.4, level: -18, over: { intensity: 0.55 }, pan: -0.3 },
    siter: { part: "figure", voice: "siter", in: "tight shelf", phrase: ["c3 c2 c4 c3 c5 c3 c4 c2", "c2 c4 c3 c5 c4 c3 c2 c3"], vary: 0.6, level: -22, pan: 0.22 },
    suling: { part: "line", voice: "suling", in: "title think tight shelf", plan: "... breath .. bird . | .... sigh . breath-1? ... ~breath+1 ..", fit: "free", octave: 1, level: -22, arc: "78.7.98", pan: 0.1 },
    hand: { part: "figure", voice: "hand", in: "think tight shelf", phrase: ["0:6 0?:2 .:4 0:4", "0:8 .:2 0?:2 0:4", ".:4 0:4 0?:3 0?:1 0:4"], vary: 0.4, octave: -1, level: -18, over: { intensity: 0.25 } },
    finger: { part: "drops", voice: "finger", in: "think tight", every: 7, grid: 1, notes: "1 1 2", level: -24, over: { intensity: 0.4 }, pan: -0.1 },
  },

  cues: {
    capture: { on: "now", parts: [{ voice: "bonang", phrase: "c2 c3 c4:4", level: -12, octave: 1 }], duck: { by: 2, seconds: 0.5 } },
    win: { on: "beat", chord: "[0,2,3]", parts: [{ voice: "saron", phrase: "c0:1 c1:1 c2:1 c3:1 c2:1 c3:1 c4:1 c6!:9", level: -12 }, { voice: "gong", phrase: ".:7 c0:16", level: -10, octave: -2 }, { voice: "gender", phrase: "c3+c5:7 c4+c6:9", level: -14 }], duck: { by: 4, seconds: 1.8 }, next: "win" },
    lost: { on: "beat", parts: [{ voice: "gender", phrase: "c3:2 c2:2 c1:4 c0:8", level: -13 }], duck: { by: 3, seconds: 1.5 }, next: "loss" },
  },
  sounds: {
    lift: { phrase: "0:2", voice: "siter", on: "scale", octave: 1, level: -23 },
    place: { phrase: "0:4", voice: "gender", on: "scale", level: -15, body: { voice: "stone", level: -18 } },
    rival: { phrase: "0:4", voice: "slenthem", on: "scale", octave: -1, level: -16, body: { voice: "stone", level: -21 } },
    no: { phrase: "0", voice: "finger", on: "drum", level: -18 },
    hint: { phrase: "2:2 4:4", voice: "gender", on: "scale", octave: 1, level: -20 },
    tap: { phrase: "0", voice: "stone", on: "drum", level: -23 },
  },
})
