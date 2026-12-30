// Five Orchards: a dance under fruit trees, for two who take turns.
//
// Baiao, from Brazil's Northeast: a deep drum on the one and just before the
// third beat, a stick on its underside, a triangle that never sits down, and
// over them guitar, a ten-stringed viola, an accordion and a cane fife. The
// groove and the way the parts lock are the tradition's; every tune is new.
//
// The one idea: five notes, five homes. All the orchards share the same five
// pitches in pure ratios (1/1 9/8 5/4 3/2 5/3 on 148.5 Hz), and each has a
// different one of them for its home. The same tunes stand in each and mean
// something else: the light changes and the trees do not. Morning is the third
// turn (1/1 6/5 4/3 8/5 9/5), which has no fifth, so it leans and never sits.
// When the animal can win, the whole floor lifts by a half step, 16/15, the
// guitar stops and the drum is left with the accordion's held breath.
//
// For Plumrow, in place of the tune and the notes of its sound.ts:
//   const music = Music.of(arcade, orchard(seam.wearing("orchard")))   where setTune is called;
//     another orchard put on: music.stop(), and a new one started in "shelf".
//   setState(s): to(s), for title shelf calm rising danger won lost shared
//     asking. "end": stop(). A win, a loss and a shared trellis are danced once
//     and go on to "after" by themselves, under the card.
//   set({ intensity: fruit on the trellis / places, progress: games won in this
//     run / 5, or the puzzle's drops made / drops }), after each landing. danger: not used.
//   Actions, as sounds of the same name:
//     land, their-land   { degree: the row it rests in, 0 the lowest; weight: 0.4 + 0.15 * kin; pan }
//     bounce             { weight: strength }
//     place, their-place { degree: row * 2 + (the row is level ? i : 0) }  so a finished
//                        row climbs, falls or runs along as it does on the trellis
//     drop pull undo no click    no degree
//     aim                { degree: column }          jar     { degree: i % 4 }
//     hint               { degree: turn % 3 }
//   Actions, as cues: win or win2 or win3, in turn; lose or lose2 or lose3, shared or shared2, gift or gift2, tumble or tumble2 or tumble3, dew, soft
//   speak(): the nine voices stay the game's own; connect them to music.desk()?.effects.
//   Signature: fruit on wood, tuned by the row it lands in; the animal's is an octave lower, on darker wood.

import { baiao } from "../book/grooves.ts"
import { defineScore, meter } from "../score.ts"
import { ratios, rotated } from "../tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { shift } from "../world.ts"

const ROOT = 148.5
const FIVE = ratios("Five orchards", [[1, 1], [9, 8], [5, 4], [3, 2], [5, 3]])

/** Which of the five notes is home, the octave it sits in, and how the orchard walks. */
const ORCHARDS = {
  morning: { turn: 2, tonic: (ROOT * 5) / 4, bpm: 88, swing: 0.55 },
  blossom: { turn: 3, tonic: (ROOT * 3) / 2, bpm: 84, swing: 0.56 },
  harvest: { turn: 4, tonic: (ROOT * 5) / 3, bpm: 93, swing: 0.54 },
  firefly: { turn: 1, tonic: (ROOT * 9) / 8, bpm: 76, swing: 0.58 },
  frost: { turn: 0, tonic: ROOT, bpm: 80, swing: 0.52 },
} as const
export type Orchard = keyof typeof ORCHARDS

const homeOf = (id: Orchard) => {
  const o = ORCHARDS[id]
  return { tonic: o.tonic, bpm: o.bpm, scale: o.turn === 0 ? FIVE : rotated(FIVE, o.turn, `Five orchards, ${id}`), feel: { swing: o.swing, human: 6 } }
}

export const SCORE = defineScore({
  id: "five-orchards",
  problem: "asking",
  title: "Five Orchards",
  about: "Four in a row under fruit trees. A soft baiao: guitar, viola, accordion, fife, a triangle and a deep drum, on five pure notes that take a different one for home in each orchard.",
  ...homeOf("morning"),
  pure: 5,
  meter: meter(4, 4, 4, 4),
  rush: 0.05,
  space: { seconds: 1.3, bright: 5400, before: 9, level: -10, echo: { steps: 3, back: 0.24, bright: 2600, level: -14 } },
  trim: 12.5,

  voices: {
    nylon: string({ at: 0.23, edge: 0.4, sustain: 1.7, gut: 0.75, stiff: 0.00004, body: [[105, 3, 0.6], [215, 4, 0.8], [430, 3, 0.4]], ring: true, bright: 15, glide: 0.07, room: 0.3, echo: 0.15 }),
    low: string({ at: 0.13, edge: 0.55, sustain: 1.5, gut: 0.5, stiff: 0.00007, body: [[160, 2, 0.9], [330, 2, 0.9]], release: 0.12, bright: 18, room: 0.1 }),
    viola: string({ at: 0.12, edge: 0.85, sustain: 1.3, gut: 0.24, stiff: 0.00026, body: [[340, 3, 0.6], [1250, 3, 0.7]], ring: true, bright: 13, room: 0.35, echo: 0.2 }),
    fole: air({ partials: [1, 0.8, 0.62, 0.55, 0.36, 0.3, 0.2, 0.16, 0.11, 0.08, 0.05], wide: 15, breath: 0.08, breathAt: [3200, 1], body: [[640, 3, 0.7], [1500, 3, 0.4]], spread: 0.35, attack: 0.07, release: 0.16, bright: 9, room: 0.28 }),
    pife: air({ partials: [1, 0.34, 0.2, 0.05], wide: 9, breath: 0.3, breathAt: [3300, 1.2], body: [], spread: 0.2, attack: 0.05, release: 0.14, glide: 0.08, vibrato: { rate: 5.2, cents: 14, after: 0.4 }, room: 0.5, echo: 0.25 }),
    lath: struck({ rings: [[1, 1, 0.62], [2.62, 0.34, 0.16], [4.9, 0.2, 0.07], [8.3, 0.08, 0.03]], around: 370, beater: [1500, 4, 0.22], rough: 14, body: [[420, 2, 0.5]], bright: 13, room: 0.28 }),
    beam: struck({ rings: [[1, 1, 0.55], [2.4, 0.4, 0.2], [3.9, 0.16, 0.08]], around: 185, beater: [620, 6, 0.24], rough: 20, body: [[260, 2, 0.6]], drive: 0.15, bright: 11, room: 0.22 }),
    zabumba: skin({ tune: 92.8, head: "plain", t60: 0.5, drop: 2.2, edge: 0.3, slap: [520, 6, 0.3], room: 0.1 }),
    stick: skin({ tune: 455, head: "plain", t60: 0.1, drop: 0.6, edge: 0.9, slap: [2900, 3, 0.5], room: 0.16 }),
    ting: struck({ rings: [[1, 0.6, 0.12], [1.83, 1, 0.09], [2.76, 0.6, 0.07]], around: 3480, fixed: 3480, beater: [7200, 1.5, 0.3], room: 0.2 }),
    tang: struck({ rings: [[1, 0.6, 1.1], [1.83, 1, 0.8], [2.76, 0.5, 0.5]], around: 3480, fixed: 3480, beater: [7200, 1.5, 0.2], ring: false, release: 0.12, room: 0.25 }),
    thud: struck({ rings: [[1, 1, 0.11], [1.71, 0.4, 0.06]], around: 176, fixed: 176, beater: [900, 5, 0.4], drive: 0.3, room: 0.12 }),
    leaf: shaken({ at: 5200, q: 0.8, long: 0.12, seeds: 38, room: 0.25 }),
    dew: drip({ t60: 0.3, rise: 7, splash: 0.03, room: 0.5, echo: 0.5 }),
    glass: struck({ rings: [[1, 1, 1.3], [2.32, 0.3, 0.6], [4.25, 0.18, 0.25]], around: 1100, beater: [4200, 2, 0.1], rough: 10, room: 0.45, echo: 0.2 }),
  },

  motifs: {
    call: "2:3 3:3 4:2 5:3 4:5 | 3:3 2:3 1:2 0:8",
    reply: "4:3 3:3 2:2 3:2 2:2 1:4 | 1:3 2:3 1:2 0:8",
    skip: ".:2 5 5 4:2 5:2 7:3 5:5 | .:2 4 4 3:2 4:2 5:3 2:5",
    sway: "0:6 2:2 3:8 | 4:6 3~:2 2:8",
    reed: "7:2 8 7 5:2 7*:4 .:6 | 5:2 7 5 4:2 5:4 .:6",
    glint: "9 . 7 . 8:4 .:8",
  },
  sections: {
    yard: { chords: "[0,1,4] | [0,1,4] | [3,0,1] | [3,0,1] | [2,3,0] | [2,3,0] | [4,1,2] | [0,1,4]" },
    rows: { chords: "[3,0,1] | [4,1,2] | [2,3,0] | [0,1,4] | [3,0,1] | [4,1,2] | [2,4,0] | [2,4,0]" },
    shade: { chords: "[0,1,4] | [3,0,1] | [2,3,0] | [4,1,2]", shift: shift(4, 3) },
    stream: { chords: "[0,1,4] | [2,4,0] | [3,0,1] | [1,3,4]", shift: shift(8, 9) },
    edge: { chords: "[0,1,4] | [0,1,4] | [2,4,0] | [2,4,0]" },
    feast: { chords: "[3,0,1] | [4,1,2] | [2,3,0] | [0,1,4]" },
    dusk: { chords: "[2,3,0] | [0,1,4]" },
  },
  states: {
    title: { form: "yard shade", tempo: 15 / 16, fade: 2 },
    calm: { form: "yard rows yard shade rows stream", fade: 1.8 },
    rising: { form: "rows yard", tempo: 17 / 16, land: "beat", fade: 1.2 },
    danger: { form: "edge", shift: shift(16, 15), land: "beat", fade: 0.9 },
    won: { form: "feast", tempo: 9 / 8, land: "beat", next: "after", fade: 0.7 },
    lost: { form: "dusk", tempo: 7 / 8, land: "beat", next: "after", fade: 1.1 },
    shared: { form: "dusk", land: "beat", next: "after", fade: 0.9 },
    after: { form: "shade yard", tempo: 15 / 16, fade: 1.6 },
    shelf: { form: "stream yard shade", fade: 1.3 },
    asking: { form: "shade", tempo: 7 / 8, land: "beat", fade: 2 },
  },

  layers: {
    drum: { part: "groove", groove: baiao, in: "calm rising won", kit: { surdo: { voice: "zabumba", step: -5, from: 0.12, level: -7 }, "hi-tom": { voice: "stick", from: 0.3, level: -8 }, triangle: { voice: "ting", from: 0.06, level: -13 } }, fills: true, level: -13, arc: "78687.7", push: 3 },
    open: { part: "figure", voice: "tang", in: "calm rising won shelf after", phrase: ["0? .:3", ".:2 0:2", ".:2 0:1 .:1"], vary: 0.2, octave: 4, level: -33, over: { intensity: 0.2 }, arc: "7.867", pan: 0.3 },
    // In danger only the deep drum, off the one, like a held step.
    held: { part: "figure", voice: "zabumba", in: "danger", phrase: ["-5!:6 -5?:10", "-5!:6 -5:6 -5?:4", "-5:16"], vary: 0.3, level: -18 },
    leaves: { part: "drops", voice: "leaf", in: "title calm shelf after asking lost", every: 21, grid: 2, notes: "0", octave: 1, level: -29, pan: -0.35 },
    guitar: { part: "figure", voice: "nylon", in: "title calm rising shared after shelf won", phrase: ["c0:3 c2:1 c3:2 c2:2 c1:2 c3:2 c2:2 c4?:2", "c0:3 c3:3 c2:2 c1:2 c4:2 c3?:2 c2:2", "c0:2 c2:1 c3:3 c4:2 c3?:2 c2:2 c1:4"], vary: 0.55, level: -15, arc: "7687.86", pan: -0.22 },
    low: { part: "figure", voice: "low", in: "calm rising danger won after shelf", phrase: ["c0:6 c0:6 c2?:4", "c0:6 c0:4 c1?:2 c2:4", "c0:6 c2:4 c0:6"], vary: 0.25, bass: true, octave: -1, level: -18, arc: "7787", push: 5 },
    // Ten steps against sixteen: it comes round every fifth bar.
    viola: { part: "figure", voice: "viola", in: "calm rising won shelf", phrase: "c3 . c4 . c5? c4 . c6? . .", vary: 0.5, octave: 0, level: -18, over: { intensity: 0.35 }, arc: "68.7867", pan: 0.26 },
    tremble: { part: "figure", voice: "viola", in: "danger", phrase: "c3 c3? . c4 . c3? c5 .", vary: 0.6, level: -19, pan: 0.2 },
    breath: { part: "chords", voice: "fole", in: "danger asking lost shared", count: 3, between: [180, 620], level: -21 },
    fole: { part: "chords", voice: "fole", in: "calm rising won", count: 3, between: [240, 760], rhythm: ".:2 0:1 .:3 0?:1 .:3 0:2 .:2 0?:1 .:1", level: -20, over: { intensity: 0.45 }, arc: "7.86", pan: 0.12 },
    tune: { part: "line", voice: "nylon", in: "title calm rising won after shelf", plan: "call . reply' .. | call+1? . skip reply' ... | ~call . sway|skip+2 . reply' .. | sway . call%+2 reply? ..", octave: 1, level: -11, arc: "78697", pan: 0.05 },
    // The trellis half full, the accordion joins the tune, an octave under.
    joined: { part: "double", of: "tune", voice: "fole", in: "rising won calm", after: 0, octave: 0, level: -21, over: { intensity: 0.5 }, pan: 0.15 },
    fife: { part: "line", voice: "pife", in: "title calm rising won shelf after", plan: "... reed .... glint . ... reed-2|~reed ..", octave: 1, level: -21, arc: "78.697.", pan: -0.3 },
    glassy: { part: "drops", voice: "glass", in: "asking shelf title", every: 23, grid: 4, notes: "c3:4 c4:4 c5:4", octave: 1, level: -27, pan: 0.25 },
  },

  cues: {
    win: { on: "now", parts: [{ voice: "lath", phrase: "c0 c1 c2 c3 c4 c5 c6!:4", level: -14, octave: 1 }, { voice: "nylon", phrase: ".:2 c0+c2:4 c1+c3+c5:6", level: -15 }, { voice: "zabumba", phrase: ".:6 -5:4", level: -17 }], duck: { by: 4, seconds: 1.2 }, next: "won" },
    win2: { on: "now", parts: [{ voice: "lath", phrase: "c3 c2 c3 c4 c5 c4 c6!:4", level: -14, octave: 1 }, { voice: "fole", phrase: ".:2 c1+c2:2 c2+c3:2 c3+c4+c5:5", level: -20, octave: 1 }, { voice: "zabumba", phrase: ".:6 -5:4", level: -17 }], duck: { by: 4, seconds: 1.2 }, next: "won" },
    win3: { on: "now", parts: [{ voice: "lath", phrase: "c0 c0 c2 c4 . c3 . c6!:4", level: -14, octave: 1 }, { voice: "viola", phrase: ".:4 c3 c4 c5 c6 c7:5", level: -16, octave: 0 }, { voice: "zabumba", phrase: "-5:3 -5:4 -5:4", level: -18 }], duck: { by: 4, seconds: 1.2 }, next: "won" },
    lose: { on: "now", parts: [{ voice: "nylon", phrase: "c4:3 c3:3 c2:2 c1:3 c0:6", level: -14 }], duck: { by: 3, seconds: 1.2 }, next: "lost" },
    lose2: { on: "now", parts: [{ voice: "fole", phrase: "c3+c4:4 c2+c3:4 c1+c2:3 c0+c2:6", level: -20 }, { voice: "beam", phrase: ".:4 c2:4 c1:3 c0:5", level: -17 }], duck: { by: 3, seconds: 1.2 }, next: "lost" },
    lose3: { on: "now", parts: [{ voice: "viola", phrase: "c2:2 c4:2 c3:3 c1:2 c2:2 c0:6", level: -17, octave: 0 }, { voice: "nylon", phrase: ".:7 c1+c3:4 c0+c2:6", level: -17 }], duck: { by: 3, seconds: 1.2 }, next: "lost" },
    shared: { on: "now", parts: [{ voice: "lath", phrase: "c1:2 c2:2 c1:2 c3:5", level: -14, octave: 1 }, { voice: "beam", phrase: ".:2 c1:2 c2:2 c0:5", level: -15 }], duck: { by: 3, seconds: 1 }, next: "shared" },
    shared2: { on: "now", parts: [{ voice: "beam", phrase: "c0:2 c2:2 c1:2 c2:5", level: -15 }, { voice: "lath", phrase: ".:2 c3:2 c2:2 c4:5", level: -14, octave: 1 }], duck: { by: 3, seconds: 1 }, next: "shared" },
    gift2: { on: "now", parts: [{ voice: "glass", phrase: "c2 c4 c3 c5 . c6 c7!:4", level: -16, octave: 1 }, { voice: "nylon", phrase: ".:4 c2+c4:3 c3+c5+c6:6", level: -16 }], duck: { by: 3, seconds: 1 } },
    gift: { on: "now", parts: [{ voice: "glass", phrase: "c0 c1 c2 c3 c4 c6!:5", level: -16, octave: 1 }, { voice: "viola", phrase: ".:5 c3+c5+c6:6", level: -17 }], duck: { by: 3, seconds: 1 } },
    dew: { on: "now", parts: [{ voice: "dew", phrase: "c3 c5 c4 c6 . c7:2", level: -14, octave: 1 }, { voice: "glass", phrase: ".:3 c5:4", level: -21, octave: 1 }] },
    tumble: { on: "now", parts: [{ voice: "beam", phrase: "9:1/2 7:1/2 8:1/2 5:1/2 6:1/2 4:1/2 3:1/2 4:1/2 2:1/2 1:1/2 0:3", level: -17 }, { voice: "lath", phrase: ".:1 7 5 . 3 2:2", level: -18, octave: 1 }, { voice: "leaf", phrase: "0:2 0:2 0", level: -22, octave: 1 }], duck: { by: 2, seconds: 0.8 } },
    tumble2: { on: "now", parts: [{ voice: "beam", phrase: "8:1/2 9:1/2 6:1/2 7:1/2 4:1/2 5:1/2 3:1/2 1:1/2 2:1/2 0:3", level: -17 }, { voice: "lath", phrase: "7 . 6 4 . 2:2", level: -18, octave: 1 }, { voice: "leaf", phrase: "0:3 0:2", level: -22, octave: 1 }], duck: { by: 2, seconds: 0.8 } },
    tumble3: { on: "now", parts: [{ voice: "beam", phrase: "7:1/2 5:1/2 9:1/2 6:1/2 4:1/2 7:1/2 2:1/2 4:1/2 1:1/2 2:1/2 0:3", level: -17 }, { voice: "lath", phrase: ".:2 5 . 7 3:1/2 4:1/2 2:2", level: -18, octave: 1 }, { voice: "leaf", phrase: "0 .:1 0:2 0", level: -22, octave: 1 }], duck: { by: 2, seconds: 0.8 } },
    soft: { on: "now", parts: [{ voice: "nylon", phrase: "c2:3 c1:6", level: -15, octave: 1 }] },
  },
  sounds: {
    land: { phrase: "0:3", voice: "lath", on: "scale", octave: 1, level: -13, body: { voice: "thud", level: -15 } },
    "their-land": { phrase: "0:3", voice: "beam", on: "scale", octave: 0, level: -14, body: { voice: "thud", level: -15 } },
    bounce: { phrase: "0", voice: "thud", on: "drum", level: -22 },
    place: { phrase: "0:4", voice: "glass", on: "scale", octave: 1, level: -14, body: { voice: "thud", level: -20 } },
    "their-place": { phrase: "0:4", voice: "beam", on: "scale", octave: 0, level: -14, body: { voice: "thud", level: -20 } },
    drop: { phrase: "0", voice: "leaf", on: "drum", level: -23 },
    aim: { phrase: "0:1", voice: "viola", on: "scale", octave: 1, level: -27, gap: 0.05 },
    pull: { phrase: "0 .:1 0? 0?", voice: "thud", on: "drum", level: -17, body: { voice: "dew", level: -14 } },
    undo: { phrase: "0:1 2:2", voice: "nylon", on: "chord", octave: 1, level: -18 },
    hint: { phrase: "2:2 4:4", voice: "glass", on: "chord", octave: 1, level: -18 },
    no: { phrase: "0", voice: "stick", on: "drum", level: -16, body: { voice: "thud", level: -16 } },
    jar: { phrase: "0:4", voice: "glass", on: "chord", octave: 2, level: -18 },
    click: { phrase: "0", voice: "stick", on: "drum", level: -14 },
  },
})

/** The score as a child's orchard has it. An id not known is the morning. */
export const orchard = (id: string): typeof SCORE => (Object.hasOwn(ORCHARDS, id) ? defineScore({ ...SCORE, ...homeOf(id as Orchard) }) : SCORE)
/** Every orchard, for the tests: each is a score of its own. */
export const ALL: readonly (typeof SCORE)[] = Object.keys(ORCHARDS).map(orchard)
