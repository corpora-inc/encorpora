// Swans' Ladder: music for a garden in the sky, with the wind in it.
//
// The scale is five notes, 1/1 9/8 5/4 3/2 15/8: the notes of the southern
// Indian raga Hamsadhvani, "the call of swans". Taken from it: that there is
// no fourth and no sixth, so the leading note hangs over the octave like
// something about to take off, and that a drone holds the ground while a line
// climbs. No composition in it is quoted, and none of its ornaments claimed.
// The bar is five, two and three, twice: a step and a skip.
//
// The idea: a ladder. Every link of a chain is struck one rung higher, in
// time, on glass that rings on; a long chain is the whole scale going up with
// nothing let go. And the wind plays too: an Aeolian harp, strings nobody
// touches, which sounds only while a gust is near.
//
//   In the game (games/jellygust/src/game/sound.ts):
//     link    { degree: the link's number }     each a rung higher
//     swap    { degree: the row }               back: it slid home again
//     feel    intensity: how much is done; danger: how near the gust is

import { defineScore, meter } from "../score.ts"
import { ratios } from "../tuning.ts"
import { air, drip, shaken, skin, struck } from "../voices.ts"

const SWANS = ratios("Hamsadhvani", [[1, 1], [9, 8], [5, 4], [3, 2], [15, 8]])
const ALL = "title play problem shelf"

export const SCORE = defineScore({
  id: "swans-ladder",
  title: "Swans' Ladder",
  about: "A garden in the sky, in fives. The five notes of the raga of swans over a drone, on glass, cane and bamboo chimes, with a bottle for a bass; a harp the wind plays; and a ladder of glass that every chain climbs.",
  tonic: 232.4,
  scale: SWANS,
  pure: false,
  meter: meter(2, 3, 2, 3),
  bpm: 126,
  feel: { human: 6 },
  rush: 0.04,
  space: { seconds: 1.7, bright: 5200, before: 14, level: -11, echo: { steps: 5, back: 0.22, bright: 3000, level: -16 } },
  trim: 11,

  voices: {
    // Bowls of thin glass, water in them: a soft hammer, a long clear ring.
    glass: struck({ rings: [[1, 1, 1.5], [2.32, 0.2, 0.7], [4.25, 0.12, 0.36], [6.63, 0.05, 0.14]], around: 670, beater: [2300, 2, 0.12], pair: 1.3, rough: 9, bright: 14, ring: true, room: 0.42, echo: 0.2 }),
    // A jelly: a soft mallet on something that gives.
    jelly: struck({ rings: [[1, 1, 0.26], [2.04, 0.34, 0.14], [3.1, 0.1, 0.06]], around: 330, beater: [620, 6, 0.2], rough: 14, body: [[310, 2, 0.7]], bright: 10, room: 0.18 }),
    // Tubes of bamboo on threads, knocked together by the wind: hollow, quick, high.
    bamboo: struck({ rings: [[1, 1, 0.42], [2.81, 0.42, 0.2], [5.36, 0.2, 0.1], [8.6, 0.08, 0.05]], around: 620, beater: [3100, 3, 0.26], rough: 16, body: [[880, 3, 0.8], [1900, 2, 0.5]], bright: 18, room: 0.34, echo: 0.16 }),
    // Breath over the neck of a big bottle.
    low: air({ partials: [1, 0.12, 0.2, 0.05], wide: 8, breath: 0.3, breathAt: [520, 1.4], body: [[240, 2, 0.5]], spread: 0.1, attack: 0.05, release: 0.2, bright: 12, room: 0.16 }),
    // A wet finger round the rim of a glass, and never lifted.
    drone: air({ partials: [1, 0.08, 0.34, 0.03, 0.16], wide: 5, breath: 0.03, breathAt: [3000, 1], body: [[1300, 1, 0.3]], spread: 0.3, attack: 0.8, release: 1.4, bright: 12, vibrato: { rate: 3.1, cents: 5, after: 0.6 }, room: 0.45 }),
    cane: air({ partials: [1, 0.3, 0.1, 0.05], wide: 9, breath: 0.34, breathAt: [2400, 1.5], body: [[900, 2, 0.4]], spread: 0.2, attack: 0.07, release: 0.24, glide: 0.11, vibrato: { rate: 5.3, cents: 13, after: 0.4 }, room: 0.5, echo: 0.2 }),
    // Strings in a window: only their upper notes, swelling as the wind does.
    harp: air({ partials: [0.3, 0.8, 1, 0.5, 0.42, 0.2], wide: 13, breath: 0.12, breathAt: [1500, 2], body: [[700, 1, 0.3]], spread: 0.6, attack: 0.9, release: 1.6, bright: 10, room: 0.5 }),
    sky: air({ partials: [1, 0.4, 0.2, 0.08], wide: 26, breath: 0.2, breathAt: [900, 2], body: [[420, 1, 0.4]], spread: 0.5, attack: 1.2, release: 1.8, bright: 8, room: 0.4 }),
    gust: air({ partials: [], wide: 40, breath: 1, breathAt: [1300, 1.6], body: [[1200, 2, 0.6]], spread: 0.6, attack: 0.16, release: 0.7, room: 0.4 }),
    pot: skin({ tune: 116.2, head: "plain", t60: 0.34, drop: 2.4, edge: 0.2, slap: [700, 5, 0.2], room: 0.14 }),
    rim: skin({ tune: 348.6, head: "loaded", t60: 0.16, drop: 0.6, edge: 0.8, slap: [2100, 3, 0.4], room: 0.2 }),
    seeds: shaken({ at: 5600, q: 1.3, long: 0.07, seeds: 34, room: 0.2 }),
    drop: drip({ t60: 0.13, rise: 0.9, splash: 0.2, room: 0.35 }),
  },

  motifs: {
    call: "0:2 3:3 2:2 4:3 | 5:5 .:5",
    other: "2:2 1:3 0:2 1:3 | 3:5 2:5",
    reply: "4:2 3:3 2:2 1:3 | 0:7 .:3",
    glint: "7:2 8:3 9~:5",
  },
  sections: {
    home: { chords: "[0,2,3] | [0,3,4] | [1,3,4] | [0,2,3]" },
    lift: { chords: "[1,3,4] | [2,3,4] | [-2,1,4] | [-1,1,3]" },
    far: { chords: "[-2,1,3] | [-1,1,3] | [-2,0,2] | [1,3,4]", shift: 203.91 },
    end: { chords: "[0,2,3] | [0,3,5]" },
  },
  states: {
    title: { form: "home lift", tempo: 5 / 6, fade: 2 },
    play: { form: "home lift home far lift", land: "bar", fade: 1.6 },
    problem: { form: "home", tempo: 4 / 5, fade: 2.4 },
    shelf: { form: "lift home", tempo: 9 / 10, fade: 1.4 },
    win: { form: "end", next: "play", land: "beat", fade: 0.7 },
    loss: { form: "end", tempo: 4 / 5, next: "play", fade: 1.2 },
  },

  layers: {
    sky: { part: "chords", voice: "sky", in: `${ALL} win loss`, count: 2, between: [165, 350], level: -23 },
    drone: { part: "figure", voice: "drone", in: ALL, phrase: ["0:10 -2:7 0:6", "-2:9 0:8 0:6"], vary: 0.2, level: -21, arc: "67767", pan: -0.1 },
    low: { part: "figure", voice: "low", in: "title play shelf win", phrase: ["c0:5 c0?:2 c1:3", "c0:7 c1?:3", "c0:2 c1:3 .:2 c0?:3"], vary: 0.4, octave: -1, level: -19, over: { intensity: 0.1 }, arc: "78687" },
    bamboo: { part: "figure", voice: "bamboo", in: "title play shelf win", phrase: ["c0:2 c2:3 c1:2 c3:3 c2:2", "c1:2 c3:3 c2:2 c0?:3 c4:2 c1:2"], vary: 0.5, level: -13, arc: "787.68.", pan: 0.2 },
    glass: { part: "figure", voice: "glass", in: "play problem shelf", phrase: ["c2:3 c4:4 c3:6", "c3:5 c2?:4 c5:4"], vary: 0.4, octave: 1, level: -18, arc: "6.7.576", pan: -0.24 },
    cane: { part: "line", voice: "cane", in: "title play shelf", plan: "call .. other . | ~call+1 ... reply .. | other+1 . glint .. call' ... reply ..", octave: 1, level: -20, arc: "787.8.7" },
    harp: { part: "chords", voice: "harp", in: "play", count: 3, between: [330, 900], level: -21, over: { danger: 0.45 } },
    pot: { part: "figure", voice: "pot", in: "play win", phrase: ["0:5 0?:2 0:3", "0:2 .:3 0:4 0?:1"], vary: 0.4, level: -16, over: { intensity: 0.25 }, arc: "78768" },
    rim: { part: "figure", voice: "rim", in: "play win", phrase: [".:2 0:2 0?:1 .:2 0:3", ".:2 0:3 0?:2 0:2 0?:1"], vary: 0.4, level: -17, over: { intensity: 0.4 }, arc: "6787.", pan: 0.14 },
    seeds: { part: "figure", voice: "seeds", in: "play win", phrase: "0! 0? 0 0? 0?", vary: 0.4, level: -25, over: { intensity: 0.3 }, push: -3 },
    drops: { part: "drops", voice: "glass", in: `${ALL} loss`, every: 27, grid: 1, notes: "7 9 8 5", octave: 1, level: -21, pan: 0.2 },
  },

  cues: {
    win: { on: "now", chord: "[0,2,3]", parts: [{ voice: "glass", phrase: "0:1 1:1 2:1 3:1 4:1 5:2 7:3 5+7+8:5", level: -11, octave: 1 }, { voice: "bamboo", phrase: "c0:2 c2:3 c3:2 c4:3 c5:5", level: -14 }, { voice: "low", phrase: ".:5 c0:10", level: -13, octave: -1 }], duck: { by: 4, seconds: 1.7 }, next: "win" },
    lost: { on: "now", parts: [{ voice: "cane", phrase: "2:2 1:3 0~:5", level: -17, octave: 1 }, { voice: "glass", phrase: ".:5 c1:5", level: -18 }], duck: { by: 3, seconds: 1.4 }, next: "loss" },
    gift: { on: "now", parts: [{ voice: "glass", phrase: "3:1 4:1 5:1 7:2 8:5", level: -13, octave: 1 }], duck: { by: 3, seconds: 1.1 } },
  },
  sounds: {
    // A link of a chain: glass, one rung higher than the last, and the jelly that went.
    link: { phrase: "0:4", voice: "glass", on: "scale", level: -8, octave: 1, body: { voice: "jelly", level: -14 }, duck: 1.5 },
    swap: { phrase: "0:1", voice: "jelly", on: "chord", level: -13, body: { voice: "drop", level: -22 } },
    back: { phrase: "1:1 0:2", voice: "jelly", on: "chord", level: -17 },
    pick: { phrase: "0:1", voice: "jelly", on: "chord", level: -16, octave: 1 },
    settle: { phrase: "0:1", voice: "pot", on: "drum", level: -21, gap: 0.07 },
    power: { phrase: "0:1 2:1 4:3", voice: "bamboo", on: "scale", level: -12, octave: 1 },
    burst: { phrase: "0:3", voice: "gust", on: "drum", level: -15, body: { voice: "rim", level: -16 } },
    gust: { phrase: "0:9", voice: "gust", on: "drum", level: -18, duck: 2 },
    mist: { phrase: "0:2", voice: "seeds", on: "drum", level: -19, gap: 0.05 },
    kite: { phrase: "4:1 3:1 2:1 0:4", voice: "cane", on: "scale", level: -14, octave: 1 },
    wake: { phrase: "0:1 3:1 5:3", voice: "jelly", on: "scale", level: -11, octave: 1 },
    stir: { phrase: "0:2", voice: "drop", on: "drum", level: -15 },
    shuffle: { phrase: "0:1 1:1 2:1 3:1 4:1 5:3", voice: "bamboo", on: "scale", level: -15 },
    tap: { phrase: "0:1", voice: "bamboo", on: "chord", level: -18 },
    step: { phrase: "0:1", voice: "rim", on: "drum", level: -22 },
  },
})
