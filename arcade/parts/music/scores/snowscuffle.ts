// Three Uneven Beats: a midwinter dance in boots, outdoors, on trodden snow.
//
// What is taken, and from where: the uneven three of the polska as it is danced
// in parts of Sweden and Norway, short, long, middling (3 + 5 + 4 steps here),
// so that the bar limps and lifts and no foot can march to it; a bowed string
// that sounds its neighbours with it, as a keyed fiddle does; and the steps
// between major and minor that old willow and spruce pipes of the same country
// have. None of its tunes. The scale is ours: a row of pure fifths (1/1 9/8 4/3
// 3/2 27/16), and a second pair of strings an eleventh harmonic away, a third of
// 11/9 and a seventh of 11/6, neither major nor minor, a pure fifth from each
// other. Nothing is retuned and there are no triads, only open fifths over a
// drone.
//
// The game in it: the arm goes back on the short beat and the ball is in the
// air for the long one. A hit rings ice, one step higher for each.
//
//   title    pipe and drone, bells far off
//   play     the dance; the second fiddle comes when it warms up
//   close    one more and it is won or lost: up 9/8, the boots double
//   problem  drone and plucked strings, slower
//   shelf    by the stove: plucked strings and pipe

import { defineScore, meter } from "../score.ts"
import { air, shaken, skin, string, struck } from "../voices.ts"
import { ratios } from "../tuning.ts"
import { shift } from "../world.ts"

const spruce = ratios("Spruce pipe, fifths and elevens", [[1, 1], [9, 8], [11, 9], [4, 3], [3, 2], [27, 16], [11, 6]])

export const SCORE = defineScore({
  id: "three-uneven-beats",
  title: "Three Uneven Beats",
  about: "A midwinter dance in boots: a polska's uneven three, a bowed string with its neighbours ringing, a willow pipe between major and minor, sleigh bells, and ice for every hit.",
  tonic: 196.8,
  scale: spruce,
  pure: false,
  meter: meter(3, 5, 4),
  bpm: 136,
  feel: { human: 7 },
  rush: 0.05,
  space: { seconds: 1.2, bright: 5200, before: 9, level: -12 },
  trim: 12,

  voices: {
    // Bowed, with the strings beside it sounding too.
    keyed: air({ partials: [1, 0.8, 0.52, 0.5, 0.34, 0.3, 0.2, 0.18, 0.12, 0.1, 0.07, 0.05], wide: 9, breath: 0.12, breathAt: [2900, 1.3], body: [[260, 4, 0.7], [520, 3, 0.7], [1900, 2, 0.5]], spread: 0.22, attack: 0.05, release: 0.14, glide: 0.05, vibrato: { rate: 5.1, cents: 7, after: 0.4 }, bright: 12, room: 0.3 }),
    willow: air({ partials: [1, 0.2, 0.3, 0.06, 0.09], wide: 6, breath: 0.34, breathAt: [3100, 1.2], body: [[980, 2, 0.5]], spread: 0.2, attack: 0.04, release: 0.13, glide: 0.08, vibrato: { rate: 5.4, cents: 10, after: 0.45 }, room: 0.45 }),
    drone: air({ partials: [1, 0.62, 0.5, 0.36, 0.26, 0.2, 0.13, 0.1], wide: 14, breath: 0.09, breathAt: [640, 1.2], body: [[230, 3, 0.8]], spread: 0.5, attack: 0.9, release: 1.2, bright: 7, room: 0.3 }),
    box: string({ at: 0.13, edge: 0.6, sustain: 1.5, gut: 0.15, stiff: 0.0002, body: [[210, 3, 0.7], [520, 2, 0.5], [1200, 2, 0.3]], ring: true, bright: 15, room: 0.24 }),
    bass: struck({ rings: [[1, 1, 0.8], [2, 0.7, 0.6], [3, 0.42, 0.4], [4, 0.2, 0.24]], around: 98, beater: [780, 5, 0.12], drive: 0.55, ring: false, release: 0.1, bright: 15, room: 0.06 }),
    ice: struck({ rings: [[1, 1, 0.9], [2.32, 0.35, 0.5], [4.25, 0.2, 0.26], [6.63, 0.1, 0.12]], around: 1180, beater: [5200, 2, 0.1], bright: 12, room: 0.4 }),
    boot: skin({ tune: 98.4, head: "loaded", t60: 0.24, drop: 6, edge: 0.1, slap: [620, 9, 0.55], room: 0.1 }),
    frame: skin({ tune: 147.6, head: "plain", t60: 0.32, drop: 2, edge: 0.4, slap: [1300, 5, 0.3], room: 0.16 }),
    bells: shaken({ at: 6800, q: 2.4, long: 0.12, seeds: 18, room: 0.22 }),
    crunch: shaken({ at: 1500, q: 0.8, long: 0.13, seeds: 44, room: 0.08 }),
    soft: air({ partials: [], wide: 0, breath: 1, breathAt: [900, 0.9], body: [], spread: 0.7, attack: 0.012, release: 0.2, room: 0.2 }),
  },

  motifs: {
    call: "4:3 6:2 4:3 3:4 | 2:3 3:2 1:3 0:4",
    other: "0:3 1:2 2:3 3:2 4:2 | 3:3 2:5 1:4",
    reply: "2:3 1:2 2?:1 1:2 -1:4 | 0:12",
    glint: "7:3 6:5 4~:4",
  },
  sections: {
    home: { chords: "[0,4] | [0,4] | [3,7] | [0,4]" },
    barn: { chords: "[-3,1] | [0,4] | [1,5] | [-3,1]" },
    hill: { chords: "[3,7] | [2,6] | [4,8] | [3,7]" },
    end: { chords: "[0,4,7] | [0,4,7]" },
  },
  states: {
    title: { form: "home hill", tempo: 5 / 6, fade: 2 },
    play: { form: "home home barn home hill barn", land: "bar", fade: 1.2 },
    close: { form: "barn hill", tempo: 16 / 15, shift: shift(9, 8), land: "beat", fade: 0.6 },
    problem: { form: "home", tempo: 3 / 4, fade: 2.2 },
    shelf: { form: "barn home", tempo: 7 / 8, fade: 1.4 },
    win: { form: "end", tempo: 9 / 8, next: "play", land: "beat", fade: 0.6 },
    loss: { form: "end", tempo: 7 / 8, next: "play", fade: 1 },
  },

  layers: {
    drone: { part: "chords", voice: "drone", in: "title play close problem shelf win loss", count: 2, between: [140, 330], level: -23, arc: "787.8" },
    boots: { part: "figure", voice: "boot", in: "play close win", phrase: ["0!:3 .:5 0:4", "0!:3 .:4 0?:1 0:4", "0!:3 .:5 0:3 0?:1"], vary: 0.4, level: -14, arc: "7878.8" },
    double: { part: "figure", voice: "frame", in: "play close", phrase: [". 0? 0 . 0 . 0? 0 . 0 0? 0", "0 . 0? . 0 0? . 0 0 . 0 ."], vary: 0.5, level: -20, over: { intensity: 0.4 }, arc: "78.76", pan: 0.2 },
    bells: { part: "figure", voice: "bells", in: "title play close win", phrase: ["0!:3 0:3 0?:2 0:4", "0!:3 0?:2 0:3 0:2 0?:2"], vary: 0.4, level: -27, arc: "7.76876", push: -4, pan: -0.15 },
    bass: { part: "figure", voice: "bass", in: "play close win shelf", phrase: ["c0:3 .:2 c1:3 c0:4", "c0:3 c0?:2 c1:3 c1:4", "c0:6 c1:2 c0:4"], vary: 0.3, bass: true, octave: -1, level: -17, arc: "78768.8" },
    box: { part: "figure", voice: "box", in: "title play close problem shelf loss", phrase: ["c0:3 c1:2 c2:3 c1:2 c3:2", "c1:3 c2:2 c0:3 c2?:2 c1:2", "c0:5 c2:3 c1:4"], vary: 0.5, level: -19, arc: "78.6877", pan: 0.18 },
    fiddle: { part: "line", voice: "keyed", in: "play close win", plan: "call .. other' reply .. | call+2|other . reply' ... | ~other+3 . call%+4|glint .. reply ...", fit: "free", octave: 1, level: -17, arc: "787.8.7", pan: -0.06 },
    second: { part: "double", of: "fiddle", voice: "keyed", in: "play close", octave: -1, level: -23, over: { intensity: 0.5 }, arc: "78.7", pan: -0.25 },
    pipe: { part: "line", voice: "willow", in: "title play shelf", plan: "... glint . ~call+3 ... | other+4' .. glint ..... | call' ... reply' ....", fit: "free", octave: 1, level: -21, arc: "8.7.87", pan: 0.12 },
    frost: { part: "drops", voice: "ice", in: "title play problem shelf", every: 13, grid: 1, notes: "7 9 11 8", octave: 0, level: -29, pan: 0.1 },
  },

  cues: {
    win: { on: "now", chord: "[0,4,7]", parts: [{ voice: "keyed", phrase: "c0:3 c1:2 c2:3 c1:2 c2:2 c3!:10", level: -12, octave: 1 }, { voice: "ice", phrase: ".:3 c2:1 c3:1 c4:1 c5:1 c6:8", level: -15 }, { voice: "bells", phrase: "0! 0 0 0! 0 0 0 0! 0 0 0! 0", level: -20 }, { voice: "boot", phrase: "0!:3 0:5 0!:6", level: -11 }], duck: { by: 4, seconds: 1.8 }, next: "win" },
    lost: { on: "now", parts: [{ voice: "box", phrase: "c3:3 c2:2 c1:3 c0:6", level: -13 }, { voice: "bells", phrase: "0:3 0:5 0:4", level: -22 }], duck: { by: 3, seconds: 1.4 }, next: "loss" },
    shared: { on: "now", chord: "[0,4]", parts: [{ voice: "box", phrase: "c0:3 c1:5 c0+c1+c2:6", level: -13 }], duck: { by: 3, seconds: 1.2 } },
    gift: { on: "now", parts: [{ voice: "ice", phrase: "c1:1 c2:1 c3:1 c4:1 c5:5", level: -14 }], duck: { by: 3, seconds: 1 } },
  },
  sounds: {
    // Snow pressed in two mittens: higher as the ball grows.
    pack: { phrase: "0:2", voice: "box", on: "chord", level: -20, body: { voice: "crunch", level: -15 } },
    throw: { phrase: "0?:1 2~:3", voice: "willow", on: "chord", octave: 1, level: -19, body: { voice: "soft", level: -15 } },
    // The signature: soft snow, and ice that rings in it.
    hit: { phrase: "0:3", voice: "ice", on: "chord", level: -10, body: { voice: "crunch", level: -9 }, gap: 0.04 },
    struck: { phrase: "2:2 0:3", voice: "box", on: "chord", level: -14, body: { voice: "crunch", level: -9 }, duck: 2 },
    puff: { phrase: "0:1", voice: "crunch", on: "drum", level: -17, gap: 0.05 },
    duck: { phrase: "0:1", voice: "boot", on: "drum", level: -15, body: { voice: "crunch", level: -21 } },
    dodge: { phrase: "0?:1 -2~:3", voice: "willow", on: "scale", octave: 1, level: -18 },
    windup: { phrase: "0:1", voice: "frame", on: "drum", level: -14 },
    fall: { phrase: "4:1 2:1 0:4", voice: "box", on: "chord", level: -14, body: { voice: "crunch", level: -8 } },
    clash: { phrase: "0:1 1:3", voice: "ice", on: "chord", octave: 1, level: -14, body: { voice: "crunch", level: -11 } },
    parcel: { phrase: "0:1 1:1 2:1 3:3", voice: "ice", on: "chord", level: -13, body: { voice: "bells", level: -14 } },
    sled: { phrase: "0:3", voice: "bells", on: "drum", level: -16 },
    build: { phrase: "0:3 2:4", voice: "box", on: "chord", level: -12, body: { voice: "boot", level: -11 } },
    bell: { phrase: "0:9", voice: "ice", on: "chord", octave: -1, level: -10, duck: 3 },
    tap: { phrase: "0:1", voice: "box", on: "chord", octave: 1, level: -19 },
    step: { phrase: "0:1", voice: "bells", on: "drum", level: -24 },
  },
})
