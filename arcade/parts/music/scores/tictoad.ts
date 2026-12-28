// Turn About: two people at one xylophone, each playing in the other's gaps.
// Built on how the amadinda of southern Uganda is played, not on any piece of
// its repertoire: a row of twelve even strokes belongs to one player, the
// twelve between them to another who sits across the same keys, and neither
// line is the tune. The tune is what the two make together, and a third player
// picks its lowest notes out again two octaves up. It is the game: your turn,
// my turn, and between us a pattern.
//
// The tuning is five near-equal steps of 240 cents, never a triad, never
// retuned. Under it a pond: water, a reed, and a toad who croaks in time.

import { defineScore, meter } from "../score.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { fiveEqual } from "../world.ts"

const ALL = "title play problem shelf"

export const SCORE = defineScore({
  id: "turn-about",
  title: "Turn About",
  about: "Two players at one xylophone, each in the other's gaps, over a pond. Five equal steps, twelve strokes to a player, a gourd, a lyre, and a toad who croaks in time.",
  tonic: 213.4,
  scale: fiveEqual,
  pure: false,
  meter: meter(3, 3, 3, 3),
  bpm: 92,
  feel: { human: 7 },
  rush: 0.05,
  space: { seconds: 1.4, bright: 4300, before: 10, level: -10 },
  trim: 12,

  voices: {
    // Logs of lusambya wood on banana stems: short, round, a knock in front.
    logs: struck({ rings: [[1, 1, 0.42], [2.72, 0.24, 0.12], [5.15, 0.12, 0.05], [8.4, 0.05, 0.03]], around: 260, beater: [1400, 3, 0.16], rough: 22, body: [[240, 2, 0.6], [700, 2, 0.3]], bright: 16, room: 0.18 }),
    high: struck({ rings: [[1, 1, 0.24], [2.81, 0.2, 0.08], [5.4, 0.1, 0.03]], around: 850, beater: [2700, 2, 0.2], rough: 26, bright: 12, room: 0.26 }),
    // The toad's own: a bigger log over a pit.
    pit: struck({ rings: [[1, 1, 0.7], [2, 0.42, 0.4], [3.05, 0.26, 0.24], [5.6, 0.1, 0.08]], around: 105, beater: [560, 5, 0.12], drive: 0.45, body: [[190, 2, 0.6]], ring: false, release: 0.16, bright: 14, room: 0.12 }),
    lyre: string({ at: 0.21, edge: 0.4, sustain: 1.2, gut: 0.6, stiff: 0.00009, body: [[180, 3, 0.7], [460, 2, 0.5]], buzz: 0.12, bright: 13, ring: true, room: 0.26 }),
    reed: air({ partials: [1, 0.12, 0.26, 0.05, 0.08], wide: 7, breath: 0.24, breathAt: [1900, 1.4], body: [[640, 2, 0.5]], spread: 0.2, attack: 0.09, release: 0.3, glide: 0.13, vibrato: { rate: 4.9, cents: 14, after: 0.5 }, room: 0.5 }),
    water: air({ partials: [1, 0.5, 0.3, 0.14, 0.09], wide: 20, breath: 0.16, breathAt: [520, 1.4], body: [[300, 2, 0.6]], spread: 0.5, attack: 1.4, release: 2, bright: 7, room: 0.35 }),
    croak: skin({ tune: 96, head: "loaded", t60: 0.22, drop: 5, edge: 0.55, slap: [430, 26, 0.7], room: 0.3 }),
    gourd: shaken({ at: 3900, q: 1.6, long: 0.09, seeds: 22, room: 0.16 }),
    drum: skin({ tune: 106.7, head: "plain", t60: 0.4, drop: 1.6, edge: 0.25, slap: [800, 5, 0.2], room: 0.18 }),
    plop: drip({ t60: 0.16, rise: 0.7, splash: 0.35, room: 0.35 }),
  },

  motifs: {
    call: "3:3 5:3 4:2 2:4 | 3:2 1:4 0:6",
    other: "0:2 1:2 2:2 3:3 2:3 | 1:3 2:3 0:6",
    reply: "5:3 4:3 2:3 1:3 | 0:12",
    glint: "7:3 6:3 5~:6",
  },
  sections: {
    home: { chords: "[0,2,3] | [0,1,3] | [-1,1,3] | [0,2,4]" },
    across: { chords: "[1,3,4] | [-1,2,3] | [1,2,4] | [-2,0,2]" },
    deep: { chords: "[-2,0,1] | [-1,1,2] | [-2,1,3] | [-1,0,2]", shift: -480 },
    end: { chords: "[0,2,3] | [0,3,5]" },
  },
  states: {
    title: { form: "home across", tempo: 7 / 8, fade: 2 },
    play: { form: "home across home deep across", land: "bar", fade: 1.6 },
    problem: { form: "deep", tempo: 7 / 8, fade: 2.4 },
    shelf: { form: "across home", fade: 1.4 },
    win: { form: "end", tempo: 9 / 8, next: "play", land: "beat", fade: 0.7 },
    loss: { form: "end", tempo: 7 / 8, next: "play", fade: 1.2 },
  },

  layers: {
    water: { part: "chords", voice: "water", in: `${ALL} win loss`, count: 2, between: [150, 330], level: -23 },
    pit: { part: "figure", voice: "pit", in: "title play shelf win", phrase: ["c0:5 c0?:4 c1:3", "c0:6 .:3 c1?:3", "c0:3 .:3 c1:4 c0?:2"], vary: 0.4, octave: -1, level: -16, arc: "78687" },
    // One player's strokes, on the beat; the other's, between them.
    mine: { part: "figure", voice: "logs", in: "title play shelf win", phrase: ["/2 c2 c3 c1 c4 c2 c0", "/2 c3 c1 c2 c4 c3 c2", "/2 c2 c4 c3 c1 c0? c3"], vary: 0.45, level: -17, arc: "7868.78", pan: -0.22 },
    yours: { part: "figure", voice: "logs", in: "play shelf win", phrase: [".:1 /2 c1 c3 c2 c0 c3? c1:1", ".:1 /2 c4 c2 c3 c1 c2 c3:1"], vary: 0.45, level: -18, over: { intensity: 0.2 }, arc: "87678", pan: 0.22 },
    third: { part: "double", of: "mine", voice: "high", in: "play win", octave: 2, level: -26, over: { intensity: 0.5 }, arc: "6.76.57", pan: 0.1 },
    lyre: { part: "figure", voice: "lyre", in: ALL, phrase: ["c0:4 c2:3 c1:4 c3:3 c2:4", "c1:3 c3:4 c2:3 c0:4 c4?:4", "c2:7 c1:4 c0:7"], vary: 0.5, level: -20, arc: "57.6857", pan: 0.16 },
    reed: { part: "line", voice: "reed", in: "title play shelf", plan: "call .. other . | ~call+1 ... reply .. | other-1 . glint .. call' ... reply ..", fit: "free", octave: 1, level: -22, arc: "787.8.7" },
    croaks: { part: "figure", voice: "croak", in: "title play shelf", phrase: "0:3 0?:2 .:19", vary: 0.3, level: -22, arc: "6.75.", pan: 0.3 },
    gourd: { part: "figure", voice: "gourd", in: "play shelf win", phrase: "0! 0? 0 0? 0 0?", vary: 0.4, level: -29, over: { intensity: 0.4 }, arc: "67.76", push: -4 },
    drum: { part: "figure", voice: "drum", in: "play win", phrase: ["0:3 .:2 0?:1 0:4 0?:2", "0:5 0?:4 0:3"], vary: 0.4, level: -19, over: { danger: 0.4 } },
    drops: { part: "drops", voice: "plop", in: `${ALL} loss`, every: 17, grid: 1, notes: "5 7 8 6", octave: 1, level: -27, pan: -0.1 },
  },

  cues: {
    win: { on: "now", chord: "[0,2,3]", parts: [{ voice: "logs", phrase: "c0:1 c1:1 c2:1 c3:1 c2:1 c4:1 c3:1 c5!:5", level: -10 }, { voice: "high", phrase: ".:1 c2:1 c3:1 c4:1 c3:1 c5:1 c4:1 c6:5", level: -17, octave: 1 }, { voice: "pit", phrase: ".:7 c0:5", level: -12, octave: -1 }], duck: { by: 4, seconds: 1.6 }, next: "win" },
    // The same thing said otherwise: they take turns, so no ending is heard twice running.
    winOver: { on: "now", chord: "[0,2,3]", parts: [{ voice: "logs", phrase: "c3:1 c1:1 c2:1 c0:1 c3:1 c2:1 c4:1 c3+c5!:5", level: -10 }, { voice: "high", phrase: ".:2 c4:1 c2:1 c5:1 c3:1 c4:1 c6:5", level: -17, octave: 1 }, { voice: "pit", phrase: "c0:3 .:4 c0:5", level: -12, octave: -1 }], duck: { by: 4, seconds: 1.6 }, next: "win" },
    winRound: { on: "now", chord: "[0,2,3]", parts: [{ voice: "logs", phrase: "c0:2 c2:1 c3:2 c1:1 c4:1 c5!:5", level: -10 }, { voice: "high", phrase: "c3:1 .:2 c4:1 .:2 c5:1 c4+c6:5", level: -17, octave: 1 }, { voice: "pit", phrase: ".:3 c0:4 c0:5", level: -12, octave: -1 }], duck: { by: 4, seconds: 1.6 }, next: "win" },
    lost: { on: "now", parts: [{ voice: "croak", phrase: "0:2 0:4", level: -12 }, { voice: "lyre", phrase: "c3:2 c2:2 c1:2 c0:6", level: -13 }], duck: { by: 3, seconds: 1.4 }, next: "loss" },
    lostSlow: { on: "now", parts: [{ voice: "croak", phrase: ".:3 0:1 0:2 0:3", level: -12 }, { voice: "lyre", phrase: "c2:3 c3:1 c1:3 c0:6", level: -13 }], duck: { by: 3, seconds: 1.4 }, next: "loss" },
    lostHop: { on: "now", parts: [{ voice: "croak", phrase: "0:1 .:1 0:1 .:3 0:4", level: -12 }, { voice: "lyre", phrase: "c1:2 c3:2 c2:3 c0:6", level: -13 }], duck: { by: 3, seconds: 1.4 }, next: "loss" },
    shared: { on: "now", chord: "[0,2,3]", parts: [{ voice: "logs", phrase: "c0:2 c2:2 c0+c2:6", level: -13 }, { voice: "croak", phrase: ".:4 0:2", level: -15 }], duck: { by: 3, seconds: 1.2 } },
    sharedTurn: { on: "now", chord: "[0,2,3]", parts: [{ voice: "logs", phrase: "c2:2 c0:2 c1:2 c0+c3:6", level: -13 }, { voice: "croak", phrase: "0:2 .:4 0:2", level: -15 }], duck: { by: 3, seconds: 1.2 } },
    gift: { on: "now", parts: [{ voice: "lyre", phrase: "c1:1 c2:1 c3:1 c4:1 c5:4", level: -12, octave: 1 }], duck: { by: 3, seconds: 1 } },
  },
  sounds: {
    // A blossom set down: a log, and the water under it. Higher the higher on the board.
    place: { phrase: "0:3", voice: "logs", on: "scale", level: -10, body: { voice: "plop", level: -15 } },
    // The toad's answer comes from the pit.
    snail: { phrase: "0:3", voice: "pit", on: "scale", level: -11, body: { voice: "croak", level: -17 } },
    // Eight toads, eight ways to croak.
    croak: { phrase: "0:4 0:5", voice: "croak", on: "drum", level: -13 },
    croakSkitter: { phrase: "0:1 0:1 0:1 0:2", voice: "croak", on: "drum", level: -14 },
    croakGlub: { phrase: "0:3 0:1 0:3", voice: "croak", on: "drum", level: -13 },
    croakWallow: { phrase: "0:6", voice: "croak", on: "drum", level: -12 },
    croakMoss: { phrase: "0:5 0:1 0:4", voice: "croak", on: "drum", level: -12 },
    croakThistle: { phrase: "0:1 0:3 0:1 0:3", voice: "croak", on: "drum", level: -13 },
    croakNinepence: { phrase: "0:2 0:2 0:3", voice: "croak", on: "drum", level: -13 },
    croakMoonwart: { phrase: "0:2 0:4 0:1 0:4", voice: "croak", on: "drum", level: -14 },
    row: { phrase: "0:1", voice: "high", on: "chord", level: -16, octave: 1 },
    fly: { phrase: "3:1 4:1 5:1 7:2", voice: "high", on: "scale", level: -17, octave: 1 },
    sink: { phrase: "2~:2 0:2", voice: "reed", on: "scale", level: -21 },
    no: { phrase: "0:1", voice: "drum", on: "drum", level: -18 },
    tap: { phrase: "0:1", voice: "high", on: "chord", level: -20 },
    step: { phrase: "0:1", voice: "gourd", on: "drum", level: -22 },
  },
})
