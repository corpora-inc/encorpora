// Steam and Bronze: a bathhouse that runs like a gamelan. Every eight bars one
// great gong closes a circle, and all that is bought in the springs is one more
// player between two of its strokes: brushes, wood, kettles, a drum. The kettles
// go round in ten and in fourteen against the bar's eight, so the work never
// falls into step and never stops.
//
// From how a gamelan is built (a cycle a gong closes, a plain melody in the
// middle, faster players filling it), and from no piece of its repertoire. The
// slendro is the just one of `world.ts` from its third key: 1/1 7/6 4/3 3/2 12/7.
// So its chords are two, a dark third of 7/6 and a bright one of 9/7, and no
// piano has either. Geysers and festival nights are in pelog, harmonics 13 to
// 21. Every key is a pair of bars a little apart, so the bronze beats.
//
// For Sparkscale Springs. Its `Sound` already tells a `Score` of every state and
// act (`src/game/sound.ts`), so wiring is one object:
//   state(mood, light)   to(mood): the states here have the moods' own names.
//                        `light` is how high the springs are, and each step up
//                        adds a player: set({ danger: night 0, dawn 0.25,
//                        bloom 0.5, snow 0.75, moon 1 }). Nothing is in danger.
//   set({ intensity })   stations open and crews at work, 0 to 1 (a rush adds 0.2)
//   set({ progress })    pearls held over the price of the move, 0 to 1
//   act(act, weight, pitch):
//     leave     sound("payout", { degree: -pitch, weight })   the signature: bigger is lower
//     splash    sound("splash", { degree: any })     wash      sound("wash", { degree: pitch })
//     a dragon's way of taking a splash (wriggle, sneeze, shake, duck, giggle ...)
//               sound(its name, { degree: pitch })
//     buy       sound("buy", { degree: pitch, weight }); at weight 1 (a new look) cue("grand") too
//     burst     sound("burst", { degree: pitch, weight })     visitor   sound("visitor")
//     greet     sound("greet")                       goal      sound("goal")
//     firework  sound("firework", { degree: any })   wish      sound("wish")
//     scrub     sound("scrub", { degree: pitch })    crate     sound("crate")
//     card      sound("card")                        press     sound("press", { degree: any })
//     short     sound("short")                       right     sound("right")
//     wrong     sound("wrong")
//     open      cue("open")      sparkle   cue("sparkle")     part      cue("part")
//     wake      cue("wake")      move      cue("move")        rest      cue("rest")
//   "any": count up from 0 to 4 and round, so that no two running are alike.

import { defineScore, meter } from "../score.ts"
import { rotated } from "../tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { pelogBarang, slendro } from "../world.ts"

const springs = rotated(slendro, 2, "Slendro, just, from its third key")

export const SCORE = defineScore({
  id: "steam-and-bronze",
  title: "Steam and Bronze",
  about: "A dragons' bathhouse at work. Kettles, bronze and wood in a just slendro of sevens, one gong every eight bars, steam and water under it, and a new player for all that is built.",
  tonic: 238,
  scale: springs,
  pure: false,
  meter: meter(4, 4),
  bpm: 76,
  feel: { swing: 0.53, human: 7 },
  rush: 0.05,
  space: { seconds: 1.9, bright: 4600, before: 14, level: -9, echo: { steps: 3, back: 0.28, bright: 2400, level: -16 } },
  trim: 10.5,

  voices: {
    gong: struck({ rings: [[1, 1, 5], [1.52, 0.2, 2.4], [2.03, 0.55, 3.8], [2.74, 0.2, 1.9], [3.1, 0.25, 1.7], [4.3, 0.12, 0.9]], around: 60, beater: [230, 16, 0.05], pair: 1.2, rough: 16, drive: 0.2, attack: 0.018, room: 0.35 }),
    kettlegong: struck({ rings: [[1, 1, 2.4], [1.48, 0.3, 0.9], [2.02, 0.42, 1.3], [3.05, 0.2, 0.6], [4.6, 0.1, 0.25]], around: 180, beater: [620, 7, 0.1], pair: 2.3, rough: 22, drive: 0.1, attack: 0.003, bright: 16, room: 0.4 }),
    kettle: struck({ rings: [[1, 1, 0.8], [1.53, 0.26, 0.32], [2.93, 0.22, 0.2], [4.52, 0.1, 0.1]], around: 430, beater: [1500, 3, 0.12], pair: 2.8, rough: 38, ring: false, release: 0.3, bright: 12, room: 0.28 }),
    bronze: struck({ rings: [[1, 1, 2.6], [2.74, 0.22, 0.8], [5.36, 0.12, 0.34], [8.7, 0.05, 0.14]], around: 300, beater: [1700, 4, 0.12], pair: 2.1, rough: 26, ring: false, release: 0.4, bright: 11, room: 0.3 }),
    deep: struck({ rings: [[1, 1, 2.7], [2, 0.34, 2], [2.98, 0.2, 1.1], [4.1, 0.1, 0.5]], around: 120, beater: [520, 8, 0.08], pair: 1.6, drive: 0.35, ring: false, release: 0.5, attack: 0.006, bright: 14, room: 0.15 }),
    leaf: struck({ rings: [[1, 1, 1.5], [2.71, 0.3, 0.5], [5.2, 0.16, 0.2]], around: 900, beater: [4200, 2, 0.14], pair: 3.8, rough: 30, ring: false, release: 0.35, bright: 9, room: 0.5, echo: 0.3 }),
    wood: struck({ rings: [[1, 1, 0.34], [3.93, 0.28, 0.1], [9.4, 0.1, 0.04]], around: 330, beater: [1900, 3, 0.22], rough: 14, body: [[300, 2, 0.6]], bright: 13, room: 0.16 }),
    zither: string({ at: 0.14, edge: 0.6, sustain: 1.5, gut: 0.35, stiff: 0.0002, body: [[340, 3, 0.8], [820, 3, 0.5]], bright: 13, ring: true, room: 0.3 }),
    hum: air({ partials: [1, 0.62, 0.4, 0.3, 0.17, 0.1, 0.06, 0.04], wide: 18, breath: 0.18, breathAt: [1500, 1.4], body: [[360, 4, 1.1], [820, 4, 0.7]], spread: 0.55, attack: 1.1, release: 1.9, bright: 12, room: 0.4 }),
    whistle: air({ partials: [1, 0.12, 0.05], wide: 9, breath: 0.4, breathAt: [2600, 0.9], body: [], spread: 0.3, attack: 0.16, release: 0.5, glide: 0.22, vibrato: { rate: 5.4, cents: 20, after: 0.5 }, room: 0.7, echo: 0.3 }),
    steam: air({ partials: [], wide: 0, breath: 1, breathAt: [2100, 1.8], body: [], spread: 0.9, attack: 2.4, release: 3.4, room: 0.1 }),
    puff: air({ partials: [], wide: 0, breath: 1, breathAt: [2700, 1.1], body: [[1300, 2, 0.5]], spread: 0.8, attack: 0.012, release: 0.22, room: 0.2 }),
    gush: air({ partials: [], wide: 0, breath: 1, breathAt: [950, 1.7], body: [], spread: 1, attack: 0.03, release: 0.8, room: 0.25 }),
    bubble: drip({ t60: 0.19, rise: 8, splash: 0.05, room: 0.45, echo: 0.3 }),
    drum: skin({ tune: 119, head: "loaded", t60: 0.5, drop: 1.6, edge: 0.2, slap: [820, 5, 0.2], room: 0.15 }),
    palm: skin({ tune: 317, head: "plain", t60: 0.13, drop: 1, edge: 0.75, slap: [1900, 4, 0.5], room: 0.18 }),
    brush: shaken({ at: 3900, q: 0.8, long: 0.11, seeds: 34, room: 0.12 }),
  },

  motifs: {
    soak: "/4 0 1 | 3 2 | 1 3 | 2 0",
    rinse: "/4 3 4 | 3 1 | 2 1 | -1 0",
    stand: "3:4 2:4 | 3:8 | 1:4 2:4 | 0:8",
    call: "3:3 4:1 5:2 3:2 | 4:3 3:1 1:4",
    chatter: ".:2 1 2 3:2 5:2 | 4 3 .:1 2:5",
    home: "5:3 4:1 3:2 1:2 | 2:3 1:1 0:4",
    glint: "5:1 .:1 4:1 .:1 3:4",
    steamsong: "3:6 4~:2 | 5:8 | 4:3 3~:5 | .:8",
  },
  // Eight bars each, one for each stroke of the gong.
  sections: {
    pools: { chords: "[0,1,3] | [0,1,3] | [2,4,0] | [2,4,0] | [-2,0,1] | [-2,0,1] | [3,0,2] | [-1,2,4]" },
    falls: { chords: "[2,4,0] | [2,4,0] | [0,1,3] | [-1,1,2] | [2,4,0] | [3,0,1] | [-2,0,2] | [3,0,2]" },
    eaves: { chords: "[-2,0,2] | [-1,1,2] | [0,1,3] | [0,1,3] | [1,3,4] | [2,4,0] | [3,0,1] | [3,0,2]" },
    under: { chords: "[0,2,3] | [0,2,3] | [-1,1,2] | [-1,1,2] | [0,2,3] | [1,2,4] | [-2,0,1] | [-1,1,3]" },
    lanterns: { chords: "[0,2,3] | [2,4,0] | [3,0,2] | [-1,2,4]" },
    close: { chords: "[2,4,0] | [3,0,2] | [0,1,3] | [0,3]" },
  },
  states: {
    title: { form: "pools falls", tempo: 15 / 16, fade: 2.2 },
    calm: { form: "pools falls pools eaves", fade: 2 },
    busy: { form: "pools eaves falls pools eaves", fade: 1.6 },
    rush: { form: "falls eaves", tempo: 9 / 8, land: "beat", fade: 0.7, pickup: { voice: "wood", phrase: "c0? c1 c2 c3 c4! c5!", level: -13 } },
    festival: { form: "lanterns lanterns under", scale: pelogBarang, tempo: 8 / 7, fade: 0.9, pickup: { voice: "palm", phrase: "0? 0 0 0! 0! 0!", level: -14 } },
    geysers: { form: "under", scale: pelogBarang, fade: 1.6 },
    nests: { form: "eaves falls", tempo: 7 / 8, fade: 2 },
    garden: { form: "falls pools", tempo: 15 / 16, fade: 1.6 },
    shelf: { form: "pools", tempo: 15 / 16, fade: 1.4 },
    problem: { form: "falls", tempo: 7 / 8, fade: 2.6 },
    win: { form: "close close", tempo: 8 / 7, next: "calm", land: "beat", fade: 0.8 },
    rest: { form: "close pools", tempo: 6 / 7, fade: 1.6 },
  },

  layers: {
    steam: { part: "figure", voice: "steam", in: "title calm busy rush festival geysers nests garden shelf problem rest", phrase: "0:17 .:14 0:25 .:20", vary: 0, steady: true, level: -29, arc: "78687" },
    gong: { part: "figure", voice: "gong", in: "title calm busy rush festival geysers nests garden shelf problem win rest", phrase: "0:64", vary: 0, steady: true, octave: -2, level: -16 },
    // The gong's answer, half way round, and its two lieutenants.
    answer: { part: "figure", voice: "kettlegong", in: "title calm busy rush festival geysers garden win", phrase: ".:32 c0:32", vary: 0, steady: true, octave: -1, level: -17, pan: -0.15 },
    between: { part: "figure", voice: "kettlegong", in: "busy rush festival", phrase: ".:16 c0:32 .:8 c1:8", vary: 0, steady: true, octave: -1, level: -20, over: { intensity: 0.35 }, pan: 0.2 },
    // The plain melody, and those who follow it.
    bronze: { part: "line", voice: "bronze", in: "title calm busy rush festival geysers garden shelf win", plan: "soak rinse stand|soak rinse-1 .. <soak rinse' ..", fit: "free", level: -15, arc: "8.76.79" },
    deep: { part: "figure", voice: "deep", in: "calm busy rush festival geysers win rest", phrase: ["c0:8 c0:8", "c0:6 c1?:2 c2:8", "c0:12 c2?:4"], vary: 0.25, bass: true, octave: -1, level: -19, over: { intensity: 0.15 }, arc: "78.7869" },
    leaf: { part: "double", of: "bronze", voice: "leaf", in: "busy rush festival win", octave: 1, twice: true, level: -24, over: { intensity: 0.6 }, pan: 0.2 },
    // Ten against eight, and fourteen against both.
    kettles: { part: "figure", voice: "kettle", in: "title calm busy rush festival garden win", phrase: "c1:2 c3:1 .:1 c2:2 c4:1 c3?:1 c2:2", vary: 0.45, level: -16, arc: "786.78.", pan: 0.24 },
    kettles2: { part: "figure", voice: "kettle", in: "calm busy rush festival geysers", phrase: ".:1 c4:2 c5?:1 .:1 c3:2 .:1 c4:1 c6?:1 c5:2 .:1 c3?:1", vary: 0.45, level: -19, over: { intensity: 0.4 }, arc: "7.86878", pan: -0.26 },
    wood: { part: "figure", voice: "wood", in: "busy rush festival geysers", phrase: ["c2 c3 . c4 c3 . c5 c3", "c4 . c3 c2 . c3 c4 c5", "c3 c2 c4 . c3 c5 . c4"], vary: 0.6, level: -20, over: { intensity: 0.3 }, arc: "76887", pan: -0.12 },
    call: { part: "line", voice: "kettle", in: "calm busy rush festival", plan: ".. call . chatter ... call+1|call? .. home . | glint .... ~call+3 . call home' ...", octave: 1, level: -14, arc: "8798.", pan: 0.06 },
    zither: { part: "figure", voice: "zither", in: "title nests garden shelf problem rest", phrase: ["c0:2 c2:2 c3:2 c1?:2", "c1:2 c3:2 c4:3 c2?:1", "c2:4 c0:2 c3:2", "c0:2 c1:2 c2:2 c4:2"], vary: 0.5, level: -17, arc: "78678", pan: -0.2 },
    lullaby: { part: "line", voice: "zither", in: "nests garden", plan: "home . call%|chatter .. call-1 home' .. ", octave: 1, level: -15, arc: "7887.", pan: 0.12 },
    // Dragons in warm water, humming.
    hum: { part: "chords", voice: "hum", in: "title calm busy geysers nests shelf problem rest win", count: 3, between: [140, 430], level: -21, arc: "79.67" },
    whistle: { part: "line", voice: "whistle", in: "title calm busy nests garden", plan: "...... steamsong ..... steamsong-1|steamsong+1 ...", fit: "free", octave: 1, level: -24, arc: "78887" },
    brush: { part: "figure", voice: "brush", in: "calm busy rush festival", phrase: [".:2 0:2 .:2 0:1 0?:1", ".:2 0:2 0?:1 .:1 0:2"], vary: 0.3, level: -23, over: { intensity: 0.2 }, push: -3, pan: 0.15 },
    drum: { part: "figure", voice: "drum", in: "calm busy rush festival geysers", phrase: ["0:6 0?:2 .:2 0:6", "0:3 0?:3 0:2 .:4 0:4", ".:4 0:4 0?:2 0:6"], vary: 0.4, octave: -1, level: -18, over: { intensity: 0.45 } },
    palm: { part: "figure", voice: "palm", in: "rush festival", phrase: [".:1 1 .:1 1? 1 .:1 1 1?", ".:2 1 1 .:1 1? 1 ."], vary: 0.4, level: -24, pan: -0.15 },
    bubbles: { part: "drops", voice: "bubble", in: "title calm busy geysers nests garden shelf problem rest", every: 13, grid: 1, notes: "c1 c2 c3 c4 c5", octave: 1, level: -21, pan: 0.3 },
    // Higher places, one more player for each.
    dawn: { part: "drops", voice: "zither", in: "calm busy geysers", every: 18, grid: 2, notes: "c3:2 c4:2 c5:2 c6:2", octave: 1, level: -19, over: { danger: 0.2 }, pan: -0.32 },
    bloom: { part: "double", of: "call", voice: "wood", in: "calm busy rush", after: 8, level: -19, over: { danger: 0.45 }, pan: 0.32 },
    snow: { part: "drops", voice: "leaf", in: "calm busy nests garden", every: 15, grid: 4, notes: "c3:4 c4:4 c5:4 c6:4", octave: 1, level: -21, over: { danger: 0.7 }, pan: 0.28 },
    moon: { part: "chords", voice: "whistle", in: "calm busy nests garden", count: 2, between: [470, 1200], level: -24, over: { danger: 0.95 } },
    // When there is nearly enough to move on, the melody is answered from the mountain.
    far: { part: "double", of: "bronze", voice: "leaf", in: "calm busy", after: 12, octave: 1, level: -22, over: { progress: 0.75 }, pan: -0.3 },
  },

  cues: {
    grand: { on: "now", parts: [{ voice: "leaf", phrase: ".:1 c2:1 c3:1 c5:4", level: -17, octave: 1 }], duck: { by: 2, seconds: 0.5 } },
    open: { on: "now", parts: [{ voice: "wood", phrase: "c0 c1 c2 c3 c4:2", level: -12 }, { voice: "kettlegong", phrase: ".:5 c0:8", level: -13 }, { voice: "leaf", phrase: ".:5 c4:6", level: -18, octave: 1 }, { voice: "gush", phrase: ".:1 0:4", level: -27 }], duck: { by: 4, seconds: 0.9 } },
    sparkle: { on: "now", parts: [{ voice: "leaf", phrase: "c1 c3 c2 c4 c3 c5 c7:6", level: -15, octave: 1 }], duck: { by: 3, seconds: 0.9 } },
    // A part of the Sleeper is clean: up from the deep, bronze by bronze.
    part: { on: "now", parts: [{ voice: "gong", phrase: "c0:16", level: -13, octave: -2 }, { voice: "bronze", phrase: ".:1 c0 c1 c2 c3 c4 c5:6", level: -12 }], duck: { by: 4, seconds: 1.4 } },
    wake: { on: "beat", chord: "[0,1,3]", parts: [{ voice: "gong", phrase: "0:32", level: -9, octave: -2 }, { voice: "hum", phrase: ".:2 c0+c1+c2:20", level: -16, octave: -1 }, { voice: "bronze", phrase: ".:4 c0:2 c1:2 c2:2 c3:2 c4:2 c5:10", level: -12 }, { voice: "leaf", phrase: ".:12 c3 c4 c5 c6 c7 c8 c9:10", level: -16, octave: 1 }], duck: { by: 7, seconds: 4 }, next: "win" },
    move: { on: "beat", chord: "[2,4,0]", parts: [{ voice: "wood", phrase: "c0 c1 c2 c3 c4 c5 c6 c7:3", level: -13 }, { voice: "gush", phrase: "0:9", level: -25 }, { voice: "kettlegong", phrase: ".:7 c0+c2:9", level: -12 }, { voice: "leaf", phrase: ".:8 c3:2 c5:6", level: -16, octave: 1 }], duck: { by: 5, seconds: 1.8 }, next: "calm" },
    rest: { on: "beat", chord: "[0,1,3]", parts: [{ voice: "bronze", phrase: "c4:2 c3:2 c2:2 c1:2 c0:8", level: -14 }], duck: { by: 4, seconds: 1.4 }, next: "rest" },
  },
  sounds: {
    // The signature: a dragon pays, and its kettle rings.
    payout: { phrase: "0:4", voice: "kettlegong", on: "chord", level: -11, body: { voice: "puff", level: -31 }, gap: 0.5 },
    splash: { phrase: "0", voice: "bubble", on: "chord", octave: 2, level: -15, body: { voice: "puff", level: -21 }, gap: 0.07 },
    wash: { phrase: "2:1 4:1", voice: "bubble", on: "chord", octave: 1, level: -16, body: { voice: "brush", level: -20 }, gap: 0.07 },
    // Sixteen ways a dragon takes a splash, each heard as it is done.
    wriggle: { phrase: "2:1 4:1 3:1", voice: "bubble", on: "chord", octave: 1, level: -16, body: { voice: "brush", level: -20 }, gap: 0.07 },
    sneeze: { phrase: "1:3 5:1", voice: "whistle", on: "scale", level: -17, body: { voice: "puff", level: -15 }, gap: 0.07 },
    shake: { phrase: "0 0 0 0", voice: "brush", on: "drum", level: -13, body: { voice: "puff", level: -21 }, gap: 0.07 },
    duck: { phrase: "4 2 0:3", voice: "bubble", on: "chord", level: -14, gap: 0.07 },
    giggle: { phrase: "3 5 3 5 6", voice: "kettle", on: "chord", octave: 1, level: -19, gap: 0.07 },
    splashback: { phrase: "0:3", voice: "gush", on: "drum", level: -17, body: { voice: "bubble", level: -16 }, gap: 0.07 },
    spin: { phrase: "0 1 2 3 4 5", voice: "leaf", on: "scale", level: -20, gap: 0.07 },
    hiccup: { phrase: "1:1 .:1 6:1", voice: "bubble", on: "chord", octave: 1, level: -14, body: { voice: "palm", level: -22 }, gap: 0.07 },
    puff: { phrase: "0:4", voice: "puff", on: "drum", level: -14, body: { voice: "deep", level: -23 }, gap: 0.07 },
    flap: { phrase: "0:1 .:1 0:1 .:1 0:1", voice: "palm", on: "drum", level: -17, body: { voice: "gush", level: -25 }, gap: 0.07 },
    hop: { phrase: "0:2 4:2", voice: "wood", on: "chord", octave: 1, level: -15, body: { voice: "bubble", level: -22 }, gap: 0.07 },
    suds: { phrase: "5 3 6 4 7", voice: "bubble", on: "chord", octave: 1, level: -18, gap: 0.07 },
    shiver: { phrase: "6 7 6 7 6 7", voice: "leaf", on: "scale", level: -23, body: { voice: "brush", level: -23 }, gap: 0.07 },
    yawn: { phrase: "5:4 1:5", voice: "whistle", on: "scale", octave: -1, level: -17, gap: 0.07 },
    sway: { phrase: "2:2 0:2 2:3", voice: "zither", on: "chord", level: -17, body: { voice: "bubble", level: -23 }, gap: 0.07 },
    somersault: { phrase: "0 2 4 6 4 2 0:3", voice: "kettle", on: "chord", level: -18, body: { voice: "bubble", level: -21 }, gap: 0.07 },
    buy: { phrase: "0:1 2:1", voice: "wood", on: "chord", octave: 1, level: -15, body: { voice: "palm", level: -21 }, gap: 0.05 },
    burst: { phrase: "0:3", voice: "deep", on: "chord", octave: -1, level: -13, body: { voice: "gush", level: -17 }, duck: 2, gap: 0.2 },
    visitor: { phrase: "4:3 6:5", voice: "leaf", on: "chord", level: -13 },
    greet: { phrase: "2 4 3 5:4", voice: "kettle", on: "chord", octave: 1, level: -15, body: { voice: "bubble", level: -22 } },
    goal: { phrase: "0 1 2 4:4", voice: "bronze", on: "chord", octave: 1, level: -16, duck: 2 },
    firework: { phrase: "3:1 5:1 7:3", voice: "leaf", on: "chord", level: -15, body: { voice: "gush", level: -20 } },
    wish: { phrase: "7 6 5 4 3 2 0:5", voice: "leaf", on: "chord", level: -16, duck: 2 },
    scrub: { phrase: "0:2", voice: "bronze", on: "scale", level: -13, body: { voice: "brush", level: -19 }, gap: 0.05 },
    crate: { phrase: "2:2 3:2 0:3", voice: "wood", on: "chord", level: -13, body: { voice: "palm", level: -18 } },
    card: { phrase: "3 4 5:3", voice: "zither", on: "chord", octave: 1, level: -14 },
    press: { phrase: "0", voice: "wood", on: "chord", octave: 1, level: -19, gap: 0.04 },
    short: { phrase: "1:1 0:2", voice: "wood", on: "scale", octave: -1, level: -17, gap: 0.15 },
    right: { phrase: "0 2 3 5:4", voice: "bronze", on: "chord", octave: 1, level: -16, duck: 2 },
    wrong: { phrase: "2:2 1:4", voice: "zither", on: "scale", level: -17 },
  },
})
