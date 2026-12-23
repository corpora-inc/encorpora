// Moonvine: a night garden that is one long string. Everything in it, tune,
// chord, bass and the child's own hand, is a harmonic of a single low note
// nobody plays: the eighth to the sixteenth, the scale a shepherd's long pipe
// has with no finger holes at all. So nothing in it can be out of tune with
// anything else, and one step of it, the eleventh, is on no piano: halfway
// between a fourth and a tritone, a note that hangs.
//
// That is the swing. A sweet release slides up the string, eight, nine, ten,
// eleven, and lets go there; the next catch answers with the twelfth, the pure
// fifth. The child leaves the question in the air and catches the answer.
//
// The beat rocks in six. That is the meadow, home. Every other place has a
// system, a pace, instruments and a form of its own, so that a child with eyes
// shut can say where Bobbin is; the hand's sounds go along, and are tuned to
// the place:
//   Dusk Meadow      harmonics 8 to 16; the pipe over a vine harp, crickets
//   Lantern Falls    the five of China by pure fifths, from its zhi; glass that
//                    runs like water in eights, drops, no drum
//   Starfall Peaks   five of a pelog of harmonics 12 to 21; bronze that
//                    interlocks slowly round a gong
//   Breezy Moor      a Dorian by pure fifths; a jig on the pipe, strummed
//                    strings, the frame drum
//   Snapdragon Dell  five equal steps; two players at one log xylophone, quick
//   Ring Canyon      Archytas' diatonic; a lute over a drone, sand, a skin drum
//   Frost Hollow     in-sen; single notes of ice, long rests, wind
//   Comet Garden     a Lydian in pure ratios; bells in five against twelve,
//                    a choir, a pulse
//   A night's garden the ryukyu five; a music box in three, very soft
// The principles are taken, no piece is; the tunes are new.
//
// For Glowvine, in place of its sound.ts. States (`Stage.state(state, level)`):
//   title                 to("title")
//   calm, streak, rush    the place's own state (below), with set({ intensity: calm 0.25, streak 0.5 + level / 2,
//                         rush 0.4 + level * 0.6, progress: metres of the level / its length })
//   danger                the same state, set({ danger: 1 }); 0 again when it is over
//   fall                  the same state, set({ intensity: 0.1, danger: 0 }): the garden thins, and grows back
//   lantern               cue("arrive"), or the place's own: "fallsArrive"; it goes to "lantern" or "fallsLantern", then "results"
//   results, end          to("results")            shelf, problem    to("shelf"), to("problem")
// Places: "dusk falls peaks moor dell canyon frost comet", and "night" for tonight's garden. In Endless, to(place) at
//   each passage. Five of them have five steps to the octave, two seven: the game fits the steps of its tune to that.
// The hand (`Stage.action`):
//   catch      sound("catch", { degree: step + (lift ? 8 : 0), weight: 0.4 + chain / 40 }); with answers > 0 also
//              sound("answer", { weight: answers / 2 })
//   release    0 sound("release")   1 sound("sweet", { weight: 0.4 + run / 10 })   2 sound("perfect", { weight: same })
//   berry      sound("berry", { degree: combo - 1 })      drop       sound("drop", { degree: index })
//   bounce     sound("bounce", { weight, degree: 0..2 })  bump       sound("bump")
//   puff, fling, hoop, draft, moonlight, help, hop, back   the sounds of those names
//   pop        sound(why): "thorn" or "mist"              pad        sound("pad", { degree: 0..1 })
//   arrive     cue("arrive"), then sound("echo", { degree }) for each of the last nine steps, one each music.beat() third
//   best       cue("best")                                milestone  sound("star", { degree: big ? 6 : 0..2 })
//   gift       cue("gift")                                soft       sound("soft", { degree: 0..2 })
//   nearly     sound("nearly"): the way to a moon drop is coming clear      now   sound("now"): let go
//   wake, doze a moon drop wakes to a full swing; is touched while it sleeps
//   friend     sound("friend", { degree: step })
//   tap        sound("tap")                               wind(speed) is the layer "breeze", by intensity

import { defineScore, meter } from "../score.ts"
import { air, drip, fm, shaken, skin, string, struck } from "../voices.ts"
import { lydian, dorian } from "../book/modes.ts"
import { JUST, PYTHAGOREAN, tuned } from "../tuning.ts"
import { archytas, fiveEqual, inSen, overtone, pelogBem, ryukyu, shift, zhi } from "../world.ts"

const LANTERNS = "lantern fallsLantern peaksLantern moorLantern dellLantern canyonLantern frostLantern cometLantern nightLantern"
const WORLDS = "dusk falls peaks moor dell canyon frost comet night"

export const SCORE = defineScore({
  id: "moonvine",
  title: "Moonvine",
  about: "A night garden on one long string, and eight more places, each in a system of its own: running glass, slow bronze, a jig, logs, a lute, ice, bells, a music box. A pipe slides up and hangs until it is caught.",
  tonic: 286,
  scale: overtone,
  // Whole numbers already, every one.
  pure: false,
  meter: meter(6, 6),
  bpm: 84,
  feel: { human: 7 },
  rush: 0.08,
  space: { seconds: 2.3, bright: 4600, before: 16, level: -8, echo: { steps: 9, back: 0.36, bright: 2400, level: -10 } },
  trim: 8,

  voices: {
    hum: air({ partials: [1, 0.8, 0.72, 0.5, 0.52, 0.34, 0.4, 0.26, 0.22, 0.18, 0.2, 0.12, 0.1], wide: 11, breath: 0.14, breathAt: [1500, 1.2], body: [[420, 4, 1], [980, 5, 1.2], [2500, 5, 0.8]], spread: 0.5, attack: 1.6, release: 2.2, bright: 12, room: 0.35 }),
    pipe: air({ partials: [1, 0.52, 0.3, 0.13, 0.09, 0.04], wide: 5, breath: 0.36, breathAt: [2500, 1.5], body: [[760, 2, 0.4]], spread: 0.22, attack: 0.07, release: 0.3, glide: 0.13, vibrato: { rate: 4.3, cents: 13, after: 0.7 }, room: 0.6, echo: 0.4 }),
    rim: air({ partials: [1, 0.1, 0.24, 0.03, 0.07], wide: 7, breath: 0.04, breathAt: [3800, 1], body: [], spread: 0.45, attack: 0.28, release: 1.3, glide: 0.2, room: 0.6, echo: 0.3 }),
    vine: string({ at: 0.42, edge: 0.28, sustain: 1.3, gut: 0.6, stiff: 0.00004, body: [[240, 3, 0.8], [520, 3, 0.4]], bright: 13, ring: true, room: 0.38, echo: 0.3 }),
    glass: struck({ rings: [[1, 1, 0.88], [2.32, 0.24, 0.6], [4.25, 0.14, 0.26], [6.63, 0.06, 0.12]], around: 640, beater: [3900, 2, 0.08], pair: 0.7, rough: 10, bright: 15, room: 0.5, echo: 0.4 }),
    chime: fm({ pairs: [{ carrier: 1, by: 3, bent: 1.6, settles: 0.25, level: 1, t60: 1.2 }, { carrier: 2, by: 5, bent: 0.8, settles: 0.1, level: 0.22, t60: 0.9 }], bright: 14, room: 0.55, echo: 0.45 }),
    root: struck({ rings: [[1, 1, 2], [2, 0.7, 1.5], [3, 0.42, 1], [4, 0.24, 0.7], [5, 0.12, 0.4]], around: 75, beater: [420, 7, 0.05], drive: 0.6, ring: false, release: 0.35, attack: 0.008, bright: 15, room: 0.1 }),
    frame: skin({ tune: 107, head: "plain", t60: 0.5, drop: 2.5, edge: 0.35, slap: [700, 7, 0.3], room: 0.22 }),
    thumb: skin({ tune: 286, head: "loaded", t60: 0.2, drop: 0.8, edge: 0.7, slap: [1700, 4, 0.3], room: 0.25 }),
    cricket: shaken({ at: 5100, q: 11, long: 0.06, seeds: 6, room: 0.3 }),
    firefly: drip({ t60: 0.3, rise: 5, splash: 0.01, room: 0.7, echo: 0.6 }),
    // The places' own.
    log: struck({ rings: [[1, 1, 0.32], [3.9, 0.28, 0.1], [9.2, 0.1, 0.04]], around: 520, beater: [2100, 3, 0.12], bright: 11, room: 0.22 }),
    bronze: struck({ rings: [[1, 1, 1.2], [2.76, 0.4, 0.8], [5.4, 0.2, 0.5], [8.9, 0.08, 0.25]], around: 430, beater: [3200, 3, 0.07], pair: 2.3, rough: 8, bright: 13, room: 0.5, echo: 0.2 }),
    gong: struck({ rings: [[1, 1, 2.6], [1.5, 0.5, 2.1], [2.02, 0.45, 1.8], [2.9, 0.22, 1.5], [4.1, 0.1, 0.8]], around: 95, beater: [260, 9, 0.05], pair: 0.8, attack: 0.02, bright: 10, room: 0.45 }),
    lute: string({ at: 0.18, edge: 0.42, sustain: 0.45, gut: 0.7, stiff: 0.00003, body: [[190, 3, 1], [410, 4, 0.6], [900, 4, 0.3]], bright: 12, room: 0.22 }),
    ice: struck({ rings: [[1, 1, 1], [2.9, 0.2, 0.55], [5.9, 0.16, 0.3], [10.4, 0.05, 0.1]], around: 980, beater: [6200, 2, 0.05], pair: 0.4, rough: 6, bright: 16, room: 0.75, echo: 0.55 }),
    tine: fm({ pairs: [{ carrier: 1, by: 7, bent: 0.5, settles: 0.05, level: 1, t60: 0.8 }, { carrier: 3, by: 1, bent: 0.3, settles: 0.1, level: 0.16, t60: 0.4 }], bright: 13, room: 0.4, echo: 0.2 }),
    sand: shaken({ at: 7400, q: 3, long: 0.09, seeds: 12, room: 0.2 }),
    breeze: air({ partials: [], wide: 0, breath: 1, breathAt: [850, 1.8], body: [], spread: 1, attack: 1.8, release: 2.4, room: 0.15 }),
    leaf: air({ partials: [], wide: 0, breath: 1, breathAt: [3100, 1.1], body: [], spread: 0.8, attack: 0.03, release: 0.3, room: 0.3 }),
  },

  motifs: {
    // The falls, in fives: down over stones.
    runs: "9:1 8:1 7:1 5:3 7:2 5:1 4:3 | 5:4 2:2 4:6",
    pool: "4:3 5:3 7:6 | 5:3 4:3 2:3 .:3",
    // The moor: a jig.
    jig: "0:1 2:1 4:1 7:2 4:1 5:1 4:1 2:1 4:3 | 3:1 4:1 5:1 4:2 2:1 1:2 2:1 0:3",
    reel: "7:2 9:1 8:1 7:1 5:1 7:3 4:3 | 5:1 4:1 3:1 4:2 2:1 0:3 .:3",
    // The dell: bounce and answer.
    hopp: "0:1 .:1 5:1 .:1 4:1 2:1 .:1 3:1 .:4 | 2:1 .:1 7:1 .:1 5:1 4:1 .:1 5:1 .:4",
    snap: "7:1 7:1 .:1 5:1 .:2 4:1 5:1 .:1 2:3 | 0:2 2:2 4:2 5:6",
    // The canyon: round one note, a step so narrow it aches, and away.
    dune: "4:3 5:1 4:1 3:1 4:6 | 3:2 2:1 1:3 0:6",
    call: "7:4 6:1 5:1 4:3 5:3 | 4:1 5:1 4:1 3:3 1:2 0:4",
    // The frost: hardly there.
    flake: "7:6 .:6 | 5:3 6:9",
    hush: "4:12 | 2:4 .:8",
    // The comets: wide leaps, and a long look back.
    arc: "0:2 4:2 7:2 11:6 | 10:3 9:3 7:6",
    tail: "9:4 8:2 6:6 | 7:3 4:3 3:6",
    // A night's garden: rocked.
    rock: "4:3 5:3 4:3 2:3 | 3:3 2:3 0:6",
    lull: "7:3 5:3 7:6 | 5:3 4:3 2:6",
    // Up the string to the eleventh, that leans on the twelfth.
    rise: "0:2 2:1 4:3 3:3 4~:3 | 5:2 4:1 2:3 1:4 .:2",
    lean: "4:3 6:3 5:2 4:1 3:3 | 4~:9 .:3",
    home: "7:2 8:1 6:3 4:3 2:3 | 1:2 2:1 0:6 .:3",
    glint: "8:1 10:1 12:4 .:6",
    // Lantern Falls: down, like water.
    spill: "8:2 7:1 6:2 5:1 4:3 2:3 | 3:5 4~:4 .:3",
    // The Peaks: two notes a bar, far apart.
    star: "4:6 8:4 7:2 | 6:6 4~:6",
    far: "6:4 5:2 3:6 | 4~:12",
    // The Moor: one breath over four bars.
    drift: "0:4 1~:2 2:4 3~:2 | 4~:7 .:1 2:2 1:2 | 3:6 2~:3 1:3 | 0:9 .:3",
  },
  sections: {
    // The numbers are 8 to 16 less eight: 8:10:12, 12:14:18 (a dark third of 7/6), 10:12:15, 9:11:13.
    garden: { chords: "[0,2,4] | [0,2,4] | [0,4,6] | [0,2,4] | [0,1,4] | [0,2,4,6] | [4,6,9] | [4,7,9]" },
    string: { chords: "[0,2,4] | [1,3,5] | [2,4,7] | [4,6,9] | [0,3,4] | [0,2,4,6]" },
    dark: { chords: "[4,6,9] | [4,6,9] | [2,4,7] | [2,4,7] | [6,9,11] | [4,6,9] | [0,3,4] | [0,2,4]" },
    water: { chords: "[2,4,7] | [0,2,4] | [4,6,9] | [0,2,4,6] | [2,4,7] | [1,3,5] | [4,7,9] | [0,2,4]" },
    glade: { chords: "[0,2] | [0,3] | [2,4] | [0,2] | [1,3] | [0,3]" },
    rill: { chords: "[0,2] | [0,2] | [1,3] | [2,4] | [0,3]" },
    bronzes: { chords: "[0,3] | [0,3] | [1,3] | [0,3] | [2,4] | [0,3] | [0,2]" },
    hill: { chords: "[0,4] | [0,4] | [6,10] | [0,4] | [3,7] | [6,10] | [0,4] | [0,4]" },
    ridge: { chords: "[2,6] | [6,10] | [3,7] | [0,4]" },
    logs: { chords: "[0,2] | [0,3] | [0,2] | [1,4] | [2,4]" },
    walls: { chords: "[0,4] | [0,4] | [0,3] | [1,4] | [0,4] | [0,4]" },
    ice: { chords: "[0,3] | [0,3] | [2,4] | [0,3]" },
    arcs: { chords: "[0,2,4] | [1,3,5] | [0,2,4] | [4,6,8] | [5,7,9] | [1,3,5] | [0,2,4,6]" },
    cradle: { chords: "[0,2] | [0,3] | [0,2] | [1,3] | [0,2]" },
    hollow: { chords: "[0,4] | [0,2,4] | [0,4,6] | [0,4]" },
    light: { chords: "[4,6,9] | [4,7,9] | [0,2,4,6] | [0,2,4]" },
  },
  states: {
    title: { form: "garden hollow", tempo: 7 / 8, fade: 2.2 },
    dusk: { form: "garden garden string garden dark", fade: 1.4, pickup: { voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:2", level: -16 } },
    falls: { form: "rill glade rill glade glade", scale: zhi, shift: shift(9, 8), tempo: 15 / 16, fade: 1.4 },
    peaks: { form: "bronzes bronzes", scale: pelogBem, shift: shift(3, 4), tempo: 3 / 4, fade: 1.8 },
    moor: { form: "hill hill ridge", scale: tuned(dorian, PYTHAGOREAN), shift: shift(7, 8), tempo: 5 / 4, fade: 1.2 },
    dell: { form: "logs logs glade", scale: fiveEqual, shift: shift(5, 4), tempo: 4 / 3, fade: 1 },
    canyon: { form: "walls walls ridge", scale: archytas, shift: shift(2, 3), fade: 1.6 },
    frost: { form: "ice ice glade", scale: inSen, shift: shift(4, 3), tempo: 2 / 3, fade: 2.4 },
    comet: { form: "arcs arcs garden", scale: tuned(lydian, JUST), shift: shift(5, 6), tempo: 9 / 8, fade: 1.6 },
    night: { form: "cradle cradle glade", scale: ryukyu, shift: shift(1, 1), tempo: 5 / 6, fade: 2 },
    // At the lantern each place keeps its own scale, for the flight's tune comes back in it.
    fallsLantern: { form: "light", scale: zhi, shift: shift(9, 8), tempo: 15 / 16, next: "results", land: "beat", fade: 0.8 },
    peaksLantern: { form: "light", scale: pelogBem, shift: shift(3, 4), tempo: 3 / 4, next: "results", land: "beat", fade: 0.8 },
    moorLantern: { form: "light", scale: tuned(dorian, PYTHAGOREAN), shift: shift(7, 8), tempo: 5 / 4, next: "results", land: "beat", fade: 0.8 },
    dellLantern: { form: "light", scale: fiveEqual, shift: shift(5, 4), tempo: 4 / 3, next: "results", land: "beat", fade: 0.8 },
    canyonLantern: { form: "light", scale: archytas, shift: shift(2, 3), next: "results", land: "beat", fade: 0.8 },
    frostLantern: { form: "light", scale: inSen, shift: shift(4, 3), tempo: 2 / 3, next: "results", land: "beat", fade: 0.8 },
    cometLantern: { form: "light", scale: tuned(lydian, JUST), shift: shift(5, 6), tempo: 9 / 8, next: "results", land: "beat", fade: 0.8 },
    nightLantern: { form: "light", scale: ryukyu, shift: shift(1, 1), tempo: 5 / 6, next: "results", land: "beat", fade: 0.8 },
    lantern: { form: "light", next: "results", land: "beat", fade: 0.8 },
    results: { form: "garden hollow", tempo: 7 / 8, fade: 1.6 },
    shelf: { form: "water hollow", tempo: 8 / 9, shift: shift(9, 8), fade: 1.4 },
    problem: { form: "hollow", tempo: 3 / 4, fade: 2.2 },
  },

  layers: {
    // The string itself, always there: its second and third harmonics, sung.
    drone: { part: "figure", voice: "hum", in: `title dusk canyon comet ${LANTERNS} results shelf problem`, phrase: "0:22 .:2 0+4:21 .:3", vary: 0, steady: true, octave: -1, level: -20, arc: "78687" },
    mist: { part: "chords", voice: "rim", in: `title dusk falls peaks moor comet night ${LANTERNS} results shelf problem`, count: 3, between: [280, 900], level: -19, arc: "7.8687.", pan: 0.1 },
    root: { part: "figure", voice: "root", in: `dusk falls dell comet ${LANTERNS} shelf`, phrase: ["c0:5 c0?:1 c1:3 c2?:3", "c0:6 .:2 c2:1 c1:3", "c0:3 .:2 c0:1 c2:5 c1?:1"], vary: 0.3, bass: true, octave: -2, level: -20, over: { intensity: 0.12 }, push: 5 },
    // The swing: low string, high string, over and back.
    vines: { part: "figure", voice: "vine", in: `title dusk ${LANTERNS} results shelf`, phrase: ["c0:2 c2:1 c3:3 c4:2 c3?:1 c2:3", "c0:3 c1:2 c3:1 c5:3 c3:2 c2?:1", "c1:2 c2:1 c4:3 .:3 c3:2 c2:1"], vary: 0.55, octave: -1, level: -14, arc: "76857.8", pan: -0.25 },
    // Seven against twelve.
    glass: { part: "figure", voice: "glass", in: "dusk shelf", phrase: "c2:2 c4:1 .:1 c3?:1 c5:2", vary: 0.5, octave: 0, level: -17, over: { intensity: 0.3 }, arc: "68.77", pan: 0.3 },
    // Three across the two, when the chain is long.
    across: { part: "figure", voice: "chime", in: "dusk", phrase: ["c3:4 c5:4 c4:4", "c4:4 c3:4 c6?:4"], vary: 0.4, octave: 0, level: -18, over: { intensity: 0.65 }, arc: "787.8", pan: -0.35 },
    frame: { part: "figure", voice: "frame", in: `dusk ${LANTERNS}`, phrase: ["4!:5 4?:1 .:3 4:2 4?:1", "4!:6 .:2 4?:1 4:3", "4!:3 .:2 4:1 4:5 4?:1"], vary: 0.35, octave: -2, level: -17, over: { intensity: 0.22 } },
    thumb: { part: "figure", voice: "thumb", in: "dusk", phrase: [".:3 0:2 0?:1 .:3 0:1 0?:1 0:1", ".:3 0:3 .:2 0?:1 0:3", ".:2 0?:1 0:3 .:3 0:2 0?:1"], vary: 0.5, level: -15, over: { intensity: 0.45 }, arc: "78697.8", pan: 0.2 },

    // Each world sings its own way.
    rise: { part: "line", voice: "pipe", in: "title dusk results", plan: "rise . lean .. | rise+2|rise? . home ... | lean% glint . ~lean+4 home' ...", fit: "free", octave: 0, level: -14, arc: "78.879", pan: 0.08 },
    spill: { part: "line", voice: "glass", in: "shelf", plan: "spill . home' .. | spill+1|spill? rise% . | ~spill+8 . spill home' ...", fit: "free", octave: 0, level: -11, arc: "787.98", pan: -0.05 },

    // Lantern Falls: water that never stops, in eights over the twelve; a slow tune on the glass rim.
    runnel: { part: "figure", voice: "glass", in: "falls", phrase: ["c3:1 c2:1 c1:1 c0:1 c2:1 c1:1 c0:1 .:1", "c4:1 c3:1 c2:1 c1:1 c3:1 c2:1 .:2"], vary: 0.4, octave: 0, level: -17, arc: "7687.8", pan: 0.25 },
    below: { part: "figure", voice: "glass", in: "falls", phrase: "c1:3 c0:2 c2:3 .:3", vary: 0.5, octave: -1, level: -18, over: { intensity: 0.35 }, arc: "787.6", pan: -0.3 },
    splash: { part: "drops", voice: "firefly", in: "falls", every: 5, grid: 1, notes: "0 2 4 5 7", octave: 1, level: -19, pan: -0.2 },
    rills: { part: "line", voice: "pipe", in: "falls", plan: "pool . runs .. | pool+1|pool? . ~runs+9 ... | runs% pool' ..", fit: "free", octave: 0, level: -15, arc: "78.87" },

    // Starfall Peaks: two rows of bronze, each in the other's gaps, round a gong.
    gong: { part: "figure", voice: "gong", in: "peaks", phrase: "0:48", vary: 0, steady: true, octave: -2, level: -17 },
    bronzeA: { part: "figure", voice: "bronze", in: "peaks", phrase: ["c0:2 c2:2 c1:2", "c0:2 c1:2 c3:2"], vary: 0.3, octave: 0, level: -17, arc: "78687", pan: -0.3 },
    bronzeB: { part: "figure", voice: "bronze", in: "peaks", phrase: [".:1 c2:2 c0:2 c1:1", ".:1 c3:2 c1:2 c2:1"], vary: 0.3, octave: 1, level: -21, over: { intensity: 0.3 }, arc: "7.86", pan: 0.3 },
    star: { part: "line", voice: "rim", in: "peaks", plan: "hush . flake .. | hush+2|hush . ~flake+8 ... | flake% hush' ..", fit: "free", octave: 0, level: -14, arc: "78.89" },

    // Breezy Moor: a jig; strings strummed long, short; the drum goes with it.
    strum: { part: "chords", voice: "vine", in: "moor", count: 3, between: [180, 520], rhythm: "0:2 0:1 0:2 0:1 0:3 0:2 0:1", strum: 22, level: -18, arc: "78687", pan: -0.2 },
    skins: { part: "figure", voice: "frame", in: "moor", phrase: ["4!:3 4?:2 4:1 4!:3 4:2 4?:1", "4!:2 4:1 4:2 4?:1 4!:3 4:1 4:1 4:1"], vary: 0.3, octave: -2, level: -15, over: { intensity: 0.2 } },
    jigs: { part: "line", voice: "pipe", in: "moor", plan: "jig jig' . reel .. | jig+2|jig? reel . ~jig+7 .. | reel% jig' ...", fit: "free", octave: 0, level: -13, arc: "78.8879", pan: 0.08 },

    // Snapdragon Dell: two at one set of logs, one in the other's rests.
    logsA: { part: "figure", voice: "log", in: "dell", phrase: ["c0:2 c2:2 c1:2 c3:2 c2:2 c1:2", "c0:2 c1:2 c3:2 c2:2 c0:2 c2:2"], vary: 0.4, octave: 0, level: -14, arc: "78687", pan: -0.25 },
    logsB: { part: "figure", voice: "log", in: "dell", phrase: ".:1 c3:2 c1:2 c4:2 c2:2 c3:2 c1:1", vary: 0.4, octave: 0, level: -16, arc: "787.8", pan: 0.25 },
    pats: { part: "figure", voice: "thumb", in: "dell", phrase: ["0!:3 0?:2 0:1 .:2 0:1 0:3", "0!:2 0:1 .:3 0!:2 0:1 0:1 0?:2"], vary: 0.4, level: -15, over: { intensity: 0.25 } },
    hopps: { part: "line", voice: "tine", in: "dell", plan: "hopp . snap .. | hopp+1|hopp? snap . | ~hopp+7 snap' ...", fit: "free", octave: 0, level: -12, arc: "78.89" },

    // Ring Canyon: a lute, sand underfoot, a drum of skin that limps.
    sands: { part: "figure", voice: "sand", in: "canyon", phrase: "0!:2 0:1 0:2 0:1", vary: 0.3, level: -24, arc: "7687", pan: 0.3 },
    doum: { part: "figure", voice: "frame", in: "canyon", phrase: ["4!:3 .:2 4:1 4!:2 4?:1 4:3", "4!:3 4?:1 .:1 4:1 4!:3 .:1 4:2"], vary: 0.3, octave: -2, level: -15, over: { intensity: 0.2 } },
    walk: { part: "figure", voice: "lute", in: "canyon", phrase: ["c0:3 c0:2 c1:1 c0:3 c1:3", "c0:3 c1:3 c0:2 c0:1 c1:3"], vary: 0.4, octave: -1, level: -17, arc: "78687", pan: -0.2 },
    dunes: { part: "line", voice: "lute", in: "canyon", plan: "dune . call .. | dune+2|dune? . ~dune+8 .. | call% dune' ...", fit: "free", octave: 1, level: -12, arc: "78.879", pan: 0.1 },
    reeds: { part: "line", voice: "pipe", in: "canyon", plan: "... call . | .... dune+7 ..", fit: "free", octave: 0, level: -19, over: { intensity: 0.4 }, arc: "7.8.", pan: -0.15 },

    // Frost Hollow: one note at a time, and the wind.
    ices: { part: "figure", voice: "ice", in: "frost", phrase: ["c2:7 c0:5 .:5", "c1:5 .:5 c3:7", ".:4 c2:8 c1:5"], vary: 0.6, octave: 0, level: -11, arc: "786.7", pan: 0.25 },
    flakes: { part: "line", voice: "ice", in: "frost", plan: "flake . hush ... | flake+1|flake . ~hush+8 .... ", fit: "free", octave: 1, level: -10, arc: "78.87", pan: -0.15 },
    gust: { part: "figure", voice: "breeze", in: "frost", phrase: "0:34 .:12", vary: 0, steady: true, level: -21, arc: "78.69" },
    sung: { part: "figure", voice: "hum", in: "frost", phrase: "0:26 .:22", vary: 0, steady: true, octave: -1, level: -18, arc: "7868" },

    // Comet Garden: bells in five against the twelve, a pulse under them, a tune that leaps.
    bellsA: { part: "figure", voice: "tine", in: "comet", phrase: "c0:1 c2:1 c4:1 c3:1 c1:1", vary: 0.35, octave: 0, level: -16, arc: "7687", pan: -0.25 },
    bellsB: { part: "figure", voice: "chime", in: "comet", phrase: "c4:3 c2:4 c5:3", vary: 0.5, octave: 0, level: -19, over: { intensity: 0.4 }, arc: "78.6", pan: 0.3 },
    pulse: { part: "figure", voice: "frame", in: "comet", phrase: "4!:3 .:3 4:3 4?:3", vary: 0.2, octave: -2, level: -16, over: { intensity: 0.2 } },
    arcs: { part: "line", voice: "pipe", in: "comet", plan: "arc . tail .. | arc+2|arc? . ~arc+9 ... | tail% arc' ..", fit: "beats", octave: 0, level: -13, arc: "78.889", pan: 0.08 },

    // A night's garden: a music box, and somebody humming.
    box: { part: "figure", voice: "tine", in: "night", phrase: ["c0:2 c2:1 c1:3 c2:2 c1:1 c3:3", "c0:3 c1:3 c3:2 c2:1 c1:3"], vary: 0.35, octave: 0, level: -17, arc: "78687", pan: 0.15 },
    rocks: { part: "line", voice: "chime", in: "night", plan: "rock . lull .. | rock+1|rock? . lull rock' ... ", fit: "free", octave: 0, level: -15, arc: "78.87", pan: -0.1 },
    hums: { part: "figure", voice: "hum", in: "night", phrase: "0:20 .:4 0+3:20 .:4", vary: 0, steady: true, octave: -1, level: -22, arc: "7867" },

    // Late in a flight, the tune is answered from across the water, two bars behind.
    canon: { part: "double", of: "rise", voice: "vine", in: "dusk", after: 24, octave: -1, level: -18, over: { progress: 0.4 }, pan: -0.3 },
    under: { part: "double", of: "rills", voice: "rim", in: "falls", after: 12, octave: 0, level: -23, over: { progress: 0.4 }, pan: 0.3 },
    peak: { part: "double", of: "star", voice: "chime", in: "peaks", after: 6, octave: 1, level: -24, over: { intensity: 0.3 }, pan: 0.3 },
    jigTwo: { part: "double", of: "jigs", voice: "vine", in: "moor", octave: -1, level: -20, over: { progress: 0.45 }, pan: -0.3 },
    hoppTwo: { part: "double", of: "hopps", voice: "log", in: "dell", after: 6, octave: 0, level: -20, over: { progress: 0.45 }, pan: 0.3 },
    comets: { part: "double", of: "arcs", voice: "chime", in: "comet", after: 9, octave: 0, level: -22, over: { progress: 0.35 }, pan: -0.3 },

    // The night.
    fireflies: { part: "drops", voice: "firefly", in: "title dusk peaks moor comet night results shelf problem", every: 17, grid: 1, notes: "0 2 3 4 6 8", octave: 1, level: -16, pan: 0.35 },
    crickets: { part: "figure", voice: "cricket", in: "title dusk night results problem", phrase: "0:2 0:2 0:3 .:22 0:2 0:3 .:19", vary: 0, steady: true, level: -22, arc: "7.86.", pan: -0.4 },
    breeze: { part: "figure", voice: "breeze", in: "dusk falls peaks moor dell canyon comet", phrase: "0:31 .:20", vary: 0, steady: true, level: -26, over: { intensity: 0.35 }, arc: "78.69" },
    think: { part: "figure", voice: "vine", in: "problem", phrase: ["c0:3 c2:3 c1?:6", "c1:6 c3:6", "c2:3 c1?:3 c0:6"], vary: 0.4, octave: 0, level: -17 },

    // Danger, low over the mist: eleven and thirteen with no twelve between, and a heart under them.
    chill: { part: "figure", voice: "rim", in: WORLDS, phrase: "3:6 5~:6", vary: 0, steady: true, octave: 0, level: -18, over: { danger: 0.4 }, pan: -0.15 },
    heart: { part: "figure", voice: "frame", in: WORLDS, phrase: "0!:2 0:4", vary: 0, steady: true, octave: -1, level: -19, over: { danger: 0.4 } },
  },

  cues: {
    // Into the light: the whole string, bottom to top, and the pipe comes to rest on sixteen.
    arrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "lantern" },
    fallsArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "fallsLantern" },
    peaksArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "peaksLantern" },
    moorArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "moorLantern" },
    dellArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "dellLantern" },
    canyonArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "canyonLantern" },
    frostArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "frostLantern" },
    cometArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "cometLantern" },
    nightArrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "nightLantern" },
    best: { on: "beat", parts: [{ voice: "vine", phrase: "0:2 2:1 4:2 6:1 8:2 9:1 10:9", level: -12, octave: 0 }, { voice: "chime", phrase: ".:6 4:3 8:9", level: -15, octave: 0 }], duck: { by: 4, seconds: 1.2 } },
    gift: { on: "now", chord: "[0,2,4]", parts: [{ voice: "chime", phrase: "0:1 2:1 4:1 6:1 8:8", level: -14 }, { voice: "firefly", phrase: ".:2 4:2 6:2 8:2 10:2", level: -19, octave: 1 }], duck: { by: 3, seconds: 0.8 } },
  },
  sounds: {
    // The signature, in its two halves: eight, nine, ten, eleven; and then twelve.
    sweet: { phrase: "0:1 1~:1 2~:1 3~:5", voice: "pipe", on: "scale", octave: 1, level: -17, body: { voice: "leaf", level: -27 } },
    perfect: { phrase: "0:1 1~:1 2~:1 3+8~:7", voice: "pipe", on: "scale", octave: 1, level: -18, body: { voice: "leaf", level: -25 }, duck: 2 },
    answer: { phrase: "3:1 4~:6", voice: "pipe", on: "scale", octave: 1, level: -17 },
    catch: { phrase: "0:4", voice: "vine", on: "scale", level: -11, body: { voice: "thumb", level: -17 } },
    release: { phrase: "0:2", voice: "leaf", on: "drum", level: -23 },
    berry: { phrase: "0", voice: "firefly", on: "smooth", octave: 1, level: -15, gap: 0.03 },
    drop: { phrase: "0:1 2:1 4:7", voice: "chime", on: "scale", octave: 1, level: -17, duck: 3 },
    bounce: { phrase: "0:1 4~:3", voice: "root", on: "scale", octave: -1, level: -16, body: { voice: "frame", level: -13 } },
    bump: { phrase: "0", voice: "frame", on: "drum", level: -16 },
    puff: { phrase: "0:3", voice: "leaf", on: "drum", level: -20 },
    fling: { phrase: "4:1 0~:1 8~:5", voice: "pipe", on: "scale", octave: 0, level: -15, body: { voice: "thumb", level: -13 } },
    hoop: { phrase: "0+4:8", voice: "glass", on: "scale", octave: 1, level: -15 },
    draft: { phrase: "0:3 2~:3 4~:5", voice: "rim", on: "scale", octave: 0, level: -15, body: { voice: "leaf", level: -21 } },
    moonlight: { phrase: "8:3 6:3 4:7", voice: "glass", on: "scale", octave: 0, level: -16 },
    // The way to a moon drop comes clear: up, and up, and there.
    nearly: { phrase: "0~:1 2~:1 3~:3", voice: "rim", on: "scale", octave: 0, level: -14 },
    now: { phrase: "4+7:5", voice: "chime", on: "scale", octave: 1, level: -12, duck: 3 },
    // A moon drop opens its eyes; touched too soon, it murmurs and sleeps on.
    wake: { phrase: "4:1 7:3", voice: "tine", on: "scale", octave: 1, level: -15 },
    doze: { phrase: "2~:2 0~:3", voice: "rim", on: "scale", octave: -1, level: -17 },
    friend: { phrase: "0:3", voice: "tine", on: "scale", octave: 1, level: -18 },
    help: { phrase: "0:2 1~:2 2~:2 4~:5", voice: "rim", on: "scale", octave: 0, level: -14 },
    hop: { phrase: "0:1 2~:2", voice: "pipe", on: "scale", octave: 0, level: -19 },
    thorn: { phrase: "6:1 3~:1 0~:4", voice: "vine", on: "scale", octave: 0, level: -15, body: { voice: "leaf", level: -18 }, duck: 4 },
    mist: { phrase: "4:2 2~:2 0~:6", voice: "rim", on: "scale", octave: 0, level: -13, body: { voice: "leaf", level: -20 }, duck: 4 },
    back: { phrase: "0:1 4:3", voice: "vine", on: "scale", octave: 0, level: -14 },
    pad: { phrase: "2:2 4:5", voice: "glass", on: "chord", octave: 0, level: -14 },
    star: { phrase: "2:6", voice: "chime", on: "chord", octave: 1, level: -15 },
    echo: { phrase: "0:5", voice: "glass", on: "scale", octave: 0, level: -14 },
    soft: { phrase: "2:2 0:6", voice: "glass", on: "chord", octave: 0, level: -17 },
    tap: { phrase: "0", voice: "thumb", on: "drum", level: -13 },
  },
})
