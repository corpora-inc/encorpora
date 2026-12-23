// Counted Water: a row of china bowls with water in them, struck with two thin
// sticks at night. Bowls like these are played in several countries of Asia;
// what is taken is only the thing itself: that water tunes a bowl, and that the
// note leans for a moment while the water settles.
//
// The bar is eleven, as 3 and 3 and 3 and 2, because the game is counting: every
// motif is a clue, runs of notes with one gap between them, and the last beat
// comes a step early, as a run does that ends before the edge. The scale is that
// of Kalyan, a parent scale of North India, as its shruti have it: the pure third
// 5/4, and a raised fourth, 45/32, that keeps the water from ever quite lying
// still. The scale only: no raga is played, and there is no drone. Harmony stands
// on the first, third, fifth, sixth and seventh, where the fifths are pure.
//
// Under the bowls a slow string counts seven against the eleven, so the two meet
// once in seven bars. As the picture fills, a second row of bowls joins.

import { thaatKalyan } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { inShruti } from "../tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { shift } from "../world.ts"

const ALL = "title play problem shelf"

export const SCORE = defineScore({
  id: "counted-water",
  title: "Counted Water",
  about: "China bowls with water in them, struck at night. Bars of eleven, every motif a clue: runs with a gap between. The pure scale of Kalyan with its raised fourth, over a string that counts seven.",
  tonic: 137.6,
  scale: inShruti(thaatKalyan),
  pure: false,
  meter: meter(3, 3, 3, 2),
  bpm: 62,
  feel: { human: 8 },
  rush: 0.05,
  space: { seconds: 2.6, bright: 3900, before: 24, level: -9, echo: { steps: 3, back: 0.22, bright: 1800, level: -15 } },
  trim: 9,

  voices: {
    // Thin china, half full: the rim's second and third ways of bending, damped by the water.
    bowl: struck({ rings: [[1, 1, 1.15], [2.62, 0.3, 0.42], [4.93, 0.16, 0.16], [7.7, 0.06, 0.06]], around: 520, beater: [3100, 2, 0.12], pair: 1.7, rough: 12, bright: 16, room: 0.44, echo: 0.2 }),
    // The hand's own: fuller, nearer, and it leans into its note.
    near: struck({ rings: [[1, 1, 0.8], [2.62, 0.36, 0.3], [4.93, 0.2, 0.12], [7.7, 0.08, 0.05]], around: 520, beater: [2300, 3, 0.18], pair: 2.3, rough: 8, body: [[640, 2, 0.5]], bright: 18, room: 0.3, glide: 0.07 }),
    crock: struck({ rings: [[1, 1, 1.1], [2.1, 0.4, 0.5], [3.4, 0.2, 0.2], [5.2, 0.08, 0.08]], around: 160, beater: [700, 5, 0.12], drive: 0.4, body: [[230, 2, 0.6]], ring: false, release: 0.4, bright: 13, room: 0.2 }),
    wire: string({ at: 0.27, edge: 0.3, sustain: 2.6, gut: 0.32, stiff: 0.00006, body: [[210, 2, 0.8], [560, 3, 0.4]], bright: 12, ring: true, room: 0.3 }),
    breath: air({ partials: [1, 0.3, 0.2, 0.09, 0.05], wide: 14, breath: 0.12, breathAt: [760, 1.3], body: [[420, 2, 0.5]], spread: 0.4, attack: 1.1, release: 1.8, bright: 7, room: 0.4 }),
    reed: air({ partials: [1, 0.2, 0.34, 0.1, 0.12, 0.04], wide: 6, breath: 0.2, breathAt: [2100, 1.3], body: [[780, 3, 0.7]], spread: 0.18, attack: 0.08, release: 0.3, glide: 0.16, vibrato: { rate: 4.5, cents: 16, after: 0.5 }, room: 0.55, echo: 0.2 }),
    stone: struck({ rings: [[1, 1, 0.11], [1.72, 0.6, 0.07], [3.3, 0.3, 0.03]], around: 412.8, fixed: 412.8, beater: [1700, 4, 0.4], room: 0.24 }),
    hand: skin({ tune: 103.2, head: "plain", t60: 0.5, drop: 2, edge: 0.14, slap: [520, 7, 0.16], room: 0.2 }),
    drop: drip({ t60: 0.15, rise: 1.4, splash: 0.12, room: 0.5, echo: 0.35 }),
    gulp: drip({ t60: 0.28, rise: 0.4, splash: 0.4, room: 0.35 }),
    crickets: shaken({ at: 4700, q: 5, long: 0.06, seeds: 9, room: 0.24 }),
  },

  motifs: {
    // Three, a gap, two. One, a gap, four. Two and two.
    threeTwo: "4 5 6 .:2 4 2:5 | .:3 3:2 2:6",
    oneFour: "7:2 . 4 5 6 4 2:4 | 1:3 2:3 0:5",
    twoTwo: "0:3 2:3 .:1 4:2 5:2 | 6:3 5:3 4:5",
    home: "4:3 2:3 1:3 2:2 | 0:8 .:3",
    far: "7:1 9:1 8:4 .:5",
  },
  sections: {
    still: { chords: "[0,4,7] | [2,6,9] | [0,2,4] | [4,8,9]" },
    turn: { chords: "[5,9,11] | [4,6,8] | [2,4,6] | [0,4,7]" },
    under: { chords: "[0,2,4] | [-1,3,6] | [4,6,8] | [2,6,7]", shift: shift(4, 5) },
    clear: { chords: "[0,4,7] | [0,2,4,7]" },
  },
  states: {
    title: { form: "still turn", tempo: 15 / 16, fade: 2 },
    play: { form: "still turn still under turn", land: "bar", fade: 1.6 },
    problem: { form: "under still", tempo: 5 / 6, fade: 2.4 },
    shelf: { form: "turn still", fade: 1.4 },
    win: { form: "clear", tempo: 9 / 8, next: "play", land: "beat", fade: 0.8 },
  },

  layers: {
    breath: { part: "chords", voice: "breath", in: `${ALL} win`, count: 3, between: [150, 420], level: -22 },
    crock: { part: "figure", voice: "crock", in: "title play shelf win", phrase: ["c0:6 .:3 c1?:2", "c0:3 .:6 c0?:2", "c0:9 c1?:2"], vary: 0.3, octave: -1, bass: true, level: -15, arc: "7868.", push: 5 },
    // Seven against the eleven.
    wire: { part: "figure", voice: "wire", in: ALL, phrase: ["c1:3 c2:4", "c2:3 c0:4", "c1:2 c3:5"], vary: 0.4, level: -18, arc: "78.6877", pan: -0.2 },
    bowls: { part: "line", voice: "bowl", in: "title play shelf win", plan: "threeTwo .. twoTwo . | oneFour .. home' ... | threeTwo+2 . ~twoTwo+1 .. home' . | oneFour%+2 ... twoTwo? . home' ..", octave: 1, level: -14, arc: "787.868", pan: 0.12 },
    second: { part: "figure", voice: "bowl", in: "play win", phrase: ["c2 c3 c2 .:3 c4 c3 . c2:2", "c3 . c2 c4:2 .:3 c3 c2:2", ".:3 c4 c3 c2 .:3 c3 c4"], vary: 0.55, level: -20, over: { progress: 0.35 }, arc: "78.76.8", pan: -0.28 },
    reed: { part: "line", voice: "reed", in: "title play", plan: "... far .. home . | .... twoTwo-2 ... far+2 .", octave: 0, level: -20, arc: "76.87", fit: "free", pan: 0.05 },
    hand: { part: "figure", voice: "hand", in: "play win", phrase: ["0:3 0?:3 .:3 0?:2", "0:6 0?:3 .:2"], vary: 0.4, level: -20, over: { intensity: 0.5 }, arc: "78.67" },
    crickets: { part: "figure", voice: "crickets", in: `${ALL}`, phrase: "0:1 0?:1 0?:1 .:20", vary: 0, steady: true, level: -31, arc: "67576", pan: 0.32 },
    drops: { part: "drops", voice: "drop", in: ALL, every: 19, grid: 1, notes: "4 5 7 9", octave: 1, level: -24, pan: -0.3 },
  },

  cues: {
    // The creature opens its eyes: every bowl from the low one up, and the breath under it.
    win: { on: "now", chord: "[0,4,7]", parts: [{ voice: "near", phrase: "0:1 1:1 2:1 3:1 4:1 .:1 4:1 7:1 9!:8", level: -10, octave: 1 }, { voice: "crock", phrase: "0:5 0!:8", level: -12, octave: -1 }, { voice: "reed", phrase: ".:8 4:3 7~:9", level: -17 }], duck: { by: 5, seconds: 1.8 }, next: "win" },
    gift: { on: "now", parts: [{ voice: "near", phrase: "4:1 5:1 7:1 11:5", level: -12, octave: 1 }, { voice: "drop", phrase: ".:2 7:1 9:2", level: -17, octave: 1 }], duck: { by: 3, seconds: 0.9 } },
    soft: { on: "now", parts: [{ voice: "wire", phrase: "4:3 2:5", level: -13 }] },
  },
  sounds: {
    // The signature: a bowl that answers one step higher for every pad of a run.
    pad: { phrase: "0:3", voice: "near", on: "scale", octave: 1, level: -9, body: { voice: "drop", level: -18 } },
    line: { phrase: "0:1 2:1 4:3", voice: "bowl", on: "scale", octave: 1, level: -14 },
    line2: { phrase: "4:1 2:1 0:3", voice: "bowl", on: "scale", octave: 1, level: -14 },
    line3: { phrase: "0:1 4:1 2:1 4:2", voice: "bowl", on: "scale", octave: 1, level: -14.5 },
    slip: { phrase: "0:2", voice: "gulp", on: "scale", octave: 0, level: -12 },
    slip2: { phrase: "2:1 0:2", voice: "gulp", on: "scale", octave: 0, level: -13 },
    slip3: { phrase: "0:1 1:1", voice: "gulp", on: "scale", octave: 0, level: -13, body: { voice: "drop", level: -22 } },
    pebble: { phrase: "0:1", voice: "stone", on: "drum", level: -13, body: { voice: "drop", level: -24 } },
    lift: { phrase: "0:1", voice: "drop", on: "scale", octave: 1, level: -17 },
    none: { phrase: "0:1", voice: "stone", on: "drum", level: -23 },
    hint: { phrase: "2:2 4:4", voice: "wire", on: "scale", octave: 1, level: -14 },
    step: { phrase: "0:1", voice: "drop", on: "scale", octave: 1, level: -23 },
    tap: { phrase: "0:1", voice: "drop", on: "scale", octave: 1, level: -15, body: { voice: "stone", level: -26 } },
    tick: { phrase: "0:2", voice: "bowl", on: "chord", octave: 2, level: -19 },
  },
})
