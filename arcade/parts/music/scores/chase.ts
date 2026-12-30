// Bell Road: running, and something behind. The bell is the bembe's, seven
// strokes in twelve, and it never stops; everything else crosses it, four
// against it in the feet, three in the wood, six in the bass.
//
// The scale is made of sevens: thirds of 7/6, sevenths of 7/4, darker and
// steadier than a piano's minor. In danger the key goes up by 9/8 and the
// second step comes down to 28/27, a third of a tone over the root: the floor
// tilts, and no child will be able to say what changed.

import { bembe } from "../book/grooves.ts"
import { defineScore, meter } from "../score.ts"
import { ratios } from "../tuning.ts"
import { air, shaken, skin, string, struck } from "../voices.ts"
import { septimal, shift } from "../world.ts"

const tilted = ratios("Septimal, tilted", [[1, 1], [28, 27], [7, 6], [4, 3], [3, 2], [14, 9], [7, 4]])

export const SCORE = defineScore({
  id: "bell-road",
  title: "Bell Road",
  about: "A fast chase in 12/8 on the bembe bell. Septimal minor (7/6, 7/4), interlocking balafon, kora, hand drums and horns that come in as it heats up.",
  tonic: 207.65,
  scale: septimal,
  pure: 7,
  meter: meter(3, 3, 3, 3),
  bpm: 124,
  feel: { human: 5 },
  rush: 0.06,
  space: { seconds: 1.1, bright: 6500, before: 6, level: -11, echo: { steps: 4, back: 0.3, bright: 3000, level: -12 } },
  trim: 8,

  voices: {
    bell: struck({ rings: [[1, 1, 0.32], [1.52, 0.55, 0.24], [2.74, 0.35, 0.16], [4.1, 0.2, 0.1]], around: 830, fixed: 830.6, beater: [4200, 2, 0.12], room: 0.2 }),
    balafon: struck({ rings: [[1, 1, 0.55], [3.02, 0.34, 0.16], [6.1, 0.14, 0.07]], around: 330, beater: [1500, 3, 0.16], rough: 22, rattle: 0.35, body: [[260, 2, 0.5]], bright: 11, room: 0.14 }),
    kora: string({ at: 0.18, edge: 0.55, sustain: 1.8, gut: 0.45, stiff: 0.00012, body: [[180, 3, 0.9], [390, 3, 0.6], [900, 2, 0.3]], ring: true, bright: 14, room: 0.3, echo: 0.3 }),
    bass: struck({ rings: [[1, 1, 1], [2, 0.75, 0.8], [3, 0.5, 0.5], [4, 0.28, 0.35], [5, 0.14, 0.2]], around: 90, beater: [700, 5, 0.12], drive: 0.6, ring: false, release: 0.09, bright: 16 }),
    horns: air({ partials: [1, 0.85, 0.7, 0.55, 0.42, 0.3, 0.22, 0.15, 0.1, 0.07, 0.05], wide: 16, breath: 0.08, breathAt: [2400, 1], body: [[620, 3, 0.8], [1300, 3, 0.7]], spread: 0.45, attack: 0.035, release: 0.16, bright: 10, room: 0.3 }),
    flute: air({ partials: [1, 0.32, 0.16, 0.05, 0.02], wide: 7, breath: 0.22, breathAt: [2800, 1.3], body: [[900, 2, 0.4]], spread: 0.25, attack: 0.045, release: 0.14, glide: 0.07, vibrato: { rate: 5.2, cents: 22, after: 0.3 }, room: 0.4, echo: 0.4 }),
    drone: air({ partials: [1, 0.7, 0.6, 0.4, 0.34, 0.22, 0.2, 0.1, 0.1], wide: 12, breath: 0.1, breathAt: [700, 1], body: [[240, 3, 0.8]], spread: 0.5, attack: 0.5, release: 0.8, bright: 7, room: 0.2 }),
    low: skin({ tune: 98, head: "plain", t60: 0.55, drop: 5, edge: 0.3, slap: [900, 6, 0.6], room: 0.12 }),
    open: skin({ tune: 208, head: "plain", t60: 0.34, drop: 2.5, edge: 0.4, slap: [1500, 4, 0.3], room: 0.14 }),
    high: skin({ tune: 312, head: "plain", t60: 0.2, drop: 1.5, edge: 0.75, slap: [2600, 5, 0.6], room: 0.14 }),
    foot: skin({ tune: 68, head: "plain", t60: 0.42, drop: 9, edge: 0.05, slap: [1300, 5, 0.5] }),
    seeds: shaken({ at: 5600, q: 1.4, long: 0.07, seeds: 26, room: 0.08 }),
    wood: struck({ rings: [[1, 1, 0.1], [2.6, 0.4, 0.05]], around: 1244, fixed: 1244, beater: [2600, 2, 0.2], room: 0.2 }),
    puff: air({ partials: [], wide: 0, breath: 1, breathAt: [1500, 1], body: [], spread: 0.8, attack: 0.015, release: 0.18, room: 0.15 }),
  },

  motifs: {
    hook: "4:2 3:1 4:3 2:2 0:4 | 0:2 1:1 2:3 1:2 0:4",
    shout: "6!:3 7:3 6:2 4:4 | 6:3 4:3 3:6",
    run: "0 1 2 3 4 3 4 5 6 5 6 7",
    ask: "4:2 6~:4 4:3 .:3 | 3:2 4~:7 .:3",
  },
  sections: {
    road: { chords: "0^7 | 0^7 | 3^7 | 0^7" },
    hill: { chords: "-2^7 | -1 | 0^7 | 0^7/4" },
    ridge: { chords: "3^7 | 3^7 | -2 | -1 | 3^7 | -2 | -1 | 4^7" },
    behind: { chords: "0^7 | 1^7 | 0^7 | -1" },
    closer: { chords: "0^7/4 | -2^7 | 1^7 | 1/0" },
    camp: { chords: "0^7 | 3^7" },
    over: { chords: "-2^7 | -1 | 0^9 | 0^9" },
    dust: { chords: "3^7 | -2^7 | 0^7 | 0o" },
  },
  states: {
    title: { form: "road road hill", tempo: 5 / 6, fade: 1.2 },
    run: { form: "road road hill road ridge hill", pickup: { voice: "open", phrase: "0? 0 0 0! 0! 0!", level: -9 }, fade: 0.5 },
    danger: { form: "behind behind closer", tempo: 16 / 15, scale: tilted, shift: shift(9, 8), land: "beat", fade: 0.25, pickup: { voice: "high", phrase: "0 0! 0!", level: -8 } },
    win: { form: "over", next: "run", land: "beat", fade: 0.4 },
    loss: { form: "dust", tempo: 3 / 4, next: "title", land: "beat", fade: 0.6 },
    camp: { form: "camp camp hill", tempo: 3 / 4, fade: 1 },
    problem: { form: "camp", tempo: 2 / 3, fade: 1.4 },
  },

  layers: {
    drums: {
      part: "groove",
      in: "run danger win",
      groove: bembe,
      fills: true,
      level: -9,
      arc: "7876878",
      kit: { agogo: { voice: "bell", level: -14, step: 14 }, "conga-lo": { voice: "low", from: 0.1, level: -5 }, "conga-hi": { voice: "open", from: 0.2, level: -3 }, shekere: { voice: "seeds", from: 0.3, level: -6 } },
    },
    quiet: { part: "groove", in: "title camp loss problem", groove: bembe, fills: false, level: -16, kit: { agogo: { voice: "wood", level: -6 }, "conga-lo": { voice: "low", level: -2 }, shekere: { voice: "seeds", level: -8 } } },
    feet: { part: "figure", voice: "foot", in: "run danger win", phrase: "0:3", vary: 0, steady: true, level: -16, over: { intensity: 0.4 }, octave: -2 },
    cross: { part: "figure", voice: "wood", in: "run danger", phrase: "2!:4 2:4 2:4", vary: 0, steady: true, octave: 2, level: -18, over: { intensity: 0.65 }, pan: 0.35 },
    bass: { part: "figure", voice: "bass", in: "title run win camp", phrase: ["c0:4 .:1 c0?:1 c2:2 .:1 c3:3", "c0:3 .:2 c0:1 .:2 c2:1 c3:3", "c0:4 .:1 c2?:1 c3:2 .:1 c2:1 c1?:2"], vary: 0.25, bass: true, octave: -1, level: -15 },
    chaser: { part: "figure", voice: "bass", in: "danger", phrase: "c0!:2 c0?:1 c0:2 c0?:1 c0!:2 c0:1 c2:1 c0:2", vary: 0.25, bass: true, octave: -1, level: -14 },
    right: { part: "figure", voice: "balafon", in: "title run danger win", phrase: ["c3 . c4 c2 . c3 c4 . c5 c3 . c2", "c4 . c3 c4 . c2 c3 . c4 c5 . c3"], vary: 0.6, level: -12, pan: 0.28, arc: "78796" },
    left: { part: "figure", voice: "balafon", in: "run danger win", phrase: [". c1 . . c0 . . c2 . . c1 .", ". c2 . . c1 c0? . c1 . . c0 ."], vary: 0.5, level: -11, over: { intensity: 0.25 }, pan: -0.28, arc: "7768978" },
    kora: { part: "line", voice: "kora", in: "title run win camp", plan: "hook . hook+2|hook? . | ask ask-1' .. hook run|hook%", octave: 0, level: -9, arc: "787.879", pan: -0.1 },
    flute: { part: "line", voice: "flute", in: "run win", plan: "... shout . ask+2 .. ~hook+4 . shout' ....", octave: 1, level: -17, over: { intensity: 0.5 }, arc: "78.97", pan: 0.12 },
    horns: { part: "chords", voice: "horns", in: "run win", count: 3, between: [230, 620], rhythm: ".:2 0!:1 .:3 0:2 .:4 | .:12", level: -14, over: { intensity: 0.6 }, arc: "7879." },
    alarm: { part: "chords", voice: "horns", in: "danger", count: 3, between: [230, 700], rhythm: ".:2 0!:1 .:2 0!:1 .:6", level: -14, over: { danger: 0.3 } },
    dread: { part: "figure", voice: "drone", in: "danger", phrase: "c0:12", vary: 0, steady: true, bass: true, level: -20 },
    needle: { part: "figure", voice: "kora", in: "danger", phrase: "1 0 . 1 0 . 1 0 2 1 0 .", vary: 0.3, octave: 1, level: -19, over: { danger: 0.55 }, pan: 0.3 },
    air: { part: "chords", voice: "drone", in: "title problem camp loss", count: 3, between: [150, 420], level: -23 },
    pick: { part: "figure", voice: "kora", in: "problem loss", phrase: "c0:3 c2:3 c3?:3 c1:3", vary: 0.5, level: -17 },
  },

  cues: {
    near: { on: "now", parts: [{ voice: "horns", phrase: "c2+c3!:2", level: -13 }, { voice: "low", phrase: "0", level: -8 }] },
    boost: { on: "now", parts: [{ voice: "kora", phrase: "c0 c1 c2 c3 c4 c5:3", level: -11, octave: 1 }], duck: { by: 2, seconds: 0.4 } },
    win: { on: "beat", chord: "0^7", parts: [{ voice: "horns", phrase: "c0+c2:1 .:1 c1+c3:1 .:1 .:1 c2+c4!:7", level: -9 }, { voice: "kora", phrase: ".:3 c2 c3 c4 c5 c6 c7:4", level: -10, octave: 1 }], duck: { by: 4, seconds: 1.4 }, next: "win" },
    caught: { on: "now", parts: [{ voice: "bass", phrase: "c0!:6", level: -6, octave: -1 }, { voice: "balafon", phrase: "c5 c4 c3 c2 c1 c0:3", level: -11 }], duck: { by: 7, seconds: 0.9 }, next: "loss" },
  },
  sounds: {
    jump: { phrase: "0:1 1:2", voice: "kora", on: "chord", octave: 1, level: -14, body: { voice: "puff", level: -22 } },
    land: { phrase: "0", voice: "open", on: "drum", level: -13, gap: 0.05 },
    coin: { phrase: "0:2", voice: "balafon", on: "chord", octave: 1, level: -11, gap: 0.03 },
    dodge: { phrase: "0", voice: "puff", on: "drum", level: -17 },
    hit: { phrase: "0:3", voice: "bass", on: "chord", level: -13, body: { voice: "high", level: -13 }, duck: 3 },
    tap: { phrase: "0", voice: "wood", on: "drum", level: -16 },
  },
})
