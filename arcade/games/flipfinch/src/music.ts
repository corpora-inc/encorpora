// The Lattice Garden: a dance in six for a walled garden with finches in it.
//
// Dastgah Mahur, from Persia, in its own cents (1/1 and then 208, 397, 497,
// 702, 891, 994), over a drone, with no triads: the melody and the drone are
// the music. The one idea is the tradition's own. In the middle of Mahur a
// player turns to Delkash, where the fifth becomes home and the scale is
// Shur's, with a second that is neither wide nor narrow; and then comes back.
// Here the garden turns to Delkash when the other birds are ahead, and home to
// Mahur when the child's are. The dance is a reng, in six, with the tombak's
// low stroke on the one and its rim on the fourth and sixth.
//
// A santur (hammered strings in pairs) has the tune; a setar answers it; a ney
// is far away; the birds are the hand's. Every tune here is new.
//
// Signature: a bird turning is a whistled note that slips up into place, and a
// line of them climbs the scale a step a bird: a child hears how many turned.

import { defineScore, meter } from "../../../parts/music/score.ts"
import { persianMahur, persianShur } from "../../../parts/music/book/modes.ts"
import { asWritten } from "../../../parts/music/tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../../../parts/music/voices.ts"
import { shift } from "../../../parts/music/world.ts"

export const SCORE = defineScore({
  id: "lattice-garden",
  problem: "asking",
  title: "The Lattice Garden",
  about: "A Persian dance in six for finches on a garden lattice: santur, setar and ney over a drone in Mahur, turning to Delkash on the fifth when the other birds are ahead.",
  tonic: 163.4,
  scale: asWritten(persianMahur),
  pure: false,
  meter: meter(3, 3, 3, 3),
  bpm: 92,
  feel: { swing: 0.5, human: 7 },
  rush: 0.05,
  space: { seconds: 1.9, bright: 5200, before: 14, level: -11, echo: { steps: 3, back: 0.22, bright: 2400, level: -15 } },
  trim: 11,

  voices: {
    santur: struck({ rings: [[1, 1, 1.5], [2.003, 0.5, 1.1], [3.01, 0.32, 0.7], [4.03, 0.2, 0.45], [5.06, 0.1, 0.3]], around: 420, beater: [2600, 3, 0.16], rough: 9, body: [[310, 2, 0.4]], bright: 12, room: 0.35, echo: 0.16 }),
    setar: string({ at: 0.09, edge: 0.75, sustain: 1.2, gut: 0.2, stiff: 0.00012, body: [[280, 3, 0.6], [900, 3, 0.6]], ring: true, bright: 13, glide: 0.06, room: 0.3 }),
    low: string({ at: 0.16, edge: 0.5, sustain: 1.9, gut: 0.55, stiff: 0.00006, body: [[150, 2, 0.9], [320, 2, 0.8]], release: 0.2, bright: 17, room: 0.14 }),
    ney: air({ partials: [1, 0.22, 0.3, 0.06], wide: 11, breath: 0.42, breathAt: [2400, 1.1], body: [], spread: 0.25, attack: 0.09, release: 0.22, glide: 0.1, vibrato: { rate: 4.7, cents: 16, after: 0.5 }, room: 0.55, echo: 0.25 }),
    drone: air({ partials: [1, 0.55, 0.5, 0.3, 0.24, 0.14, 0.08], wide: 13, breath: 0.06, breathAt: [2200, 1], body: [[420, 3, 0.6]], spread: 0.4, attack: 0.5, release: 0.6, bright: 8, room: 0.3 }),
    whistle: air({ partials: [1, 0.12, 0.05], wide: 5, breath: 0.1, breathAt: [5200, 1.4], body: [], spread: 0.1, attack: 0.012, release: 0.07, glide: 0.04, room: 0.4, echo: 0.2 }),
    reed: air({ partials: [1, 0.6, 0.7, 0.3, 0.3, 0.12], wide: 7, breath: 0.12, breathAt: [2600, 1], body: [[760, 3, 0.8]], spread: 0.1, attack: 0.016, release: 0.08, glide: 0.05, room: 0.3 }),
    perch: struck({ rings: [[1, 1, 0.2], [2.71, 0.34, 0.09], [5.2, 0.14, 0.04]], around: 310, fixed: 310, beater: [1700, 4, 0.3], drive: 0.15, room: 0.18 }),
    tombak: skin({ tune: 81.7, head: "plain", t60: 0.42, drop: 2.6, edge: 0.25, slap: [600, 5, 0.25], room: 0.14 }),
    rim: skin({ tune: 392, head: "plain", t60: 0.09, drop: 0.8, edge: 0.9, slap: [2500, 3, 0.55], room: 0.2 }),
    rings: shaken({ at: 6400, q: 1, long: 0.1, seeds: 30, room: 0.3 }),
    water: drip({ t60: 0.26, rise: 6, splash: 0.04, room: 0.5, echo: 0.4 }),
    glass: struck({ rings: [[1, 1, 1.2], [2.76, 0.26, 0.5], [5.1, 0.12, 0.2]], around: 1300, beater: [4600, 2, 0.1], rough: 8, room: 0.5, echo: 0.2 }),
  },

  motifs: {
    call: "4:2 5 4:2 3 2:2 3 4:3 | 3:2 2 1:2 2 0:6",
    other: "0:2 1 2:2 3 4:3 6*:3 | 5:2 4 3:2 2 3:3 .:3",
    reply: "2:3 1:2 2 3*:3 2:3 | 1:2 -1 0:6 .:3",
    turn: "7:3 6:2 5 4:2 5 6:3 | 5 4 3 4:3 2:3 .:3",
    far: "4:6 5~:3 4~:3 | 2:9 .:3",
    glint: "7 . 9 8:3 .:6",
  },
  sections: {
    court: { chords: "[0,4] | [0,4] | [3,0] | [0,4] | [4,1] | [3,0] | [1,4] | [0,4]" },
    pool: { chords: "[3,0] | [3,0] | [2,4] | [0,4] | [4,1] | [4,1]" },
    shade: { chords: "[0,4] | [5,2] | [3,0] | [0,4]" },
    delkash: { chords: "[0,4] | [0,3] | [1,3] | [0,4]", shift: shift(3, 4), scale: asWritten(persianShur) },
    feast: { chords: "[4,1] | [3,0] | [0,4]" },
    dusk: { chords: "[3,0] | [0,4]" },
  },
  states: {
    title: { form: "shade court", tempo: 15 / 16, fade: 2 },
    play: { form: "court pool court shade", fade: 1.6 },
    behind: { form: "delkash", fade: 1.8 },
    won: { form: "feast", tempo: 9 / 8, land: "beat", next: "after", fade: 0.7 },
    lost: { form: "dusk", tempo: 7 / 8, land: "beat", next: "after", fade: 1.2 },
    after: { form: "shade court", tempo: 15 / 16, fade: 1.6 },
    shelf: { form: "pool shade", fade: 1.3 },
    asking: { form: "shade", tempo: 7 / 8, land: "beat", fade: 2 },
  },

  layers: {
    drone: { part: "chords", voice: "drone", in: "title play behind shelf after asking lost", count: 2, between: [150, 420], level: -23 },
    low: { part: "figure", voice: "low", in: "title play behind won after shelf", phrase: ["c0:6 c0:3 c1?:3", "c0:9 c1:3", "c0:6 c1:6"], vary: 0.25, bass: true, octave: -1, level: -17, arc: "77687", push: 5 },
    tombak: { part: "figure", voice: "tombak", in: "play behind won", phrase: ["0!:6 0?:3 0:3", "0!:5 0?:1 0:6", "0!:6 .:2 0?:1 0:3"], vary: 0.3, octave: 0, level: -14, over: { intensity: 0.12 }, arc: "7787.76" },
    rim: { part: "figure", voice: "rim", in: "play behind won", phrase: [".:3 0:2 0? .:3 0 0? 0", ".:3 0 .:1 0 .:3 0:2 0?", ".:2 0? 0:3 .:3 0? 0 0"], vary: 0.4, level: -19, over: { intensity: 0.3 }, arc: "67.7867", push: -3 },
    rings: { part: "figure", voice: "rings", in: "play won shelf", phrase: ["0?:3 0?:2 0? 0?:3 0?:3", "0?:3 0?:3 0?:3 0? 0? 0?"], vary: 0.4, level: -29, over: { intensity: 0.45 }, arc: "76.78" },
    santur: { part: "line", voice: "santur", in: "title play won after shelf", plan: "call . reply .. | call%+1? . other reply .. | ~call . turn|other . .. | other+1 . call? reply ..", octave: 1, level: -13, arc: "78697", pan: 0.08 },
    dark: { part: "line", voice: "santur", in: "behind", plan: "far . reply .. | turn-2 .. far? .", octave: 1, level: -14, pan: 0.05 },
    // Seven steps against twelve: it comes round every seventh bar.
    setar: { part: "figure", voice: "setar", in: "play behind won shelf", phrase: "c1 . c2 . c3? c2 .", vary: 0.45, octave: 0, level: -20, over: { intensity: 0.2 }, arc: "68.7867", pan: -0.25 },
    ney: { part: "line", voice: "ney", in: "title play behind after shelf", plan: "... far .... | . glint ... ~far|far+2 ..", octave: 1, level: -22, arc: "78.697.", pan: 0.3 },
    water: { part: "drops", voice: "water", in: "title play shelf after asking lost", every: 25, grid: 3, notes: "c2 c3 c4", octave: 2, level: -28, pan: -0.3 },
    glass: { part: "drops", voice: "glass", in: "asking title shelf", every: 29, grid: 3, notes: "c2:3 c3:3", octave: 2, level: -29, pan: 0.2 },
  },

  cues: {
    win: { on: "now", parts: [{ voice: "santur", phrase: "0 2 4 5 7 9 11!:5", level: -13, octave: 0 }, { voice: "whistle", phrase: ".:4 4 6 7!:4", level: -20, octave: 2 }, { voice: "tombak", phrase: "0:3 0:3 0:4", level: -15 }], duck: { by: 4, seconds: 1.2 }, next: "won" },
    win2: { on: "now", parts: [{ voice: "santur", phrase: "4 5 4 7 6 7 9!:5", level: -13, octave: 1 }, { voice: "whistle", phrase: ".:3 2 4 5 7!:4", level: -20, octave: 2 }, { voice: "tombak", phrase: "0:3 0:3 0:4", level: -15 }], duck: { by: 4, seconds: 1.2 }, next: "won" },
    lose: { on: "now", parts: [{ voice: "santur", phrase: "4:3 3:3 2:2 1 0:6", level: -15 }], duck: { by: 3, seconds: 1.2 }, next: "lost" },
    shared: { on: "now", parts: [{ voice: "santur", phrase: "0:2 4:2 3:2 4:5", level: -14, octave: 1 }, { voice: "setar", phrase: ".:1 2:2 4:2 0:6", level: -17, octave: 1 }], duck: { by: 3, seconds: 1 }, next: "after" },
    gift: { on: "now", parts: [{ voice: "glass", phrase: "0 2 4 7 9:5", level: -16, octave: 1 }, { voice: "whistle", phrase: ".:4 7 9:4", level: -21, octave: 1 }], duck: { by: 3, seconds: 1 } },
    soft: { on: "now", parts: [{ voice: "santur", phrase: "2:3 0:6", level: -16, octave: 1 }] },
  },
  sounds: {
    land: { phrase: "0:3", voice: "santur", on: "scale", octave: 1, level: -14, body: { voice: "perch", level: -13 } },
    "their-land": { phrase: "0:3", voice: "setar", on: "scale", octave: 0, level: -15, body: { voice: "perch", level: -15 } },
    turn: { phrase: "0:2", voice: "whistle", on: "scale", octave: 2, level: -16 },
    "their-turn": { phrase: "0:2", voice: "reed", on: "scale", octave: 1, level: -19 },
    aim: { phrase: "0:1", voice: "setar", on: "scale", octave: 1, level: -26, gap: 0.05 },
    no: { phrase: "0", voice: "rim", on: "drum", level: -18, body: { voice: "perch", level: -17 } },
    speak: { phrase: "0 2? 1:2", voice: "reed", on: "chord", octave: 1, level: -22, gap: 0.3 },
    hint: { phrase: "2:2 4:4", voice: "glass", on: "chord", octave: 1, level: -18 },
    undo: { phrase: "2:1 0:2", voice: "santur", on: "chord", octave: 1, level: -19 },
    skip: { phrase: "4 2 4:2", voice: "whistle", on: "scale", octave: 1, level: -19 },
    click: { phrase: "0", voice: "perch", on: "drum", level: -15 },
  },
})
