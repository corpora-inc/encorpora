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
// The beat rocks in six. The glass goes round in seven steps against the
// twelve of the bar. Each world stands on another harmonic of the first one:
// the ninth, the twelfth, the fourteenth. The system is the overtone row as
// long flutes of the Carpathians and the steppe use it; the tunes are new.
//
// For Glowvine, in place of its sound.ts. States (`Stage.state(state, level)`):
//   title                 to("title")
//   calm, streak, rush    the world's own state (below), with set({ intensity: calm 0.25, streak 0.5 + level / 2,
//                         rush 0.4 + level * 0.6, progress: metres of the level / its length })
//   danger                the same state, set({ danger: 1 }); 0 again when it is over
//   fall                  the same state, set({ intensity: 0.1, danger: 0 }): the garden thins, and grows back
//   lantern               cue("arrive"); it goes to "lantern", then "results"
//   results, end          to("results")            shelf, problem    to("shelf"), to("problem")
// Worlds: 1 Dusk Meadow, 5 Snapdragon Dell "dusk"; 2 Lantern Falls, 6 Ring Canyon "falls";
//   3 Starfall Peaks, 7 Frost Hollow "peaks"; 4 Breezy Moor, 8 Comet Garden "moor". In Endless, to(world) at each passage.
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
//   tap        sound("tap")                               wind(speed) is the layer "breeze", by intensity

import { defineScore, meter } from "../score.ts"
import { air, drip, fm, shaken, skin, string, struck } from "../voices.ts"
import { overtone, shift } from "../world.ts"

const WORLDS = "dusk falls peaks moor"

export const SCORE = defineScore({
  id: "moonvine",
  title: "Moonvine",
  about: "A night garden on one long string. Harmonics 8 to 16 over a sung drone, rocking in six; an overtone pipe, glass in sevens, fireflies, and an eleventh harmonic that hangs until it is caught.",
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
    vine: string({ at: 0.42, edge: 0.28, sustain: 1.5, gut: 0.6, stiff: 0.00004, body: [[240, 3, 0.8], [520, 3, 0.4]], bright: 13, ring: true, room: 0.38, echo: 0.3 }),
    glass: struck({ rings: [[1, 1, 1.2], [2.32, 0.24, 0.6], [4.25, 0.14, 0.26], [6.63, 0.06, 0.12]], around: 640, beater: [3900, 2, 0.08], pair: 0.7, rough: 10, bright: 15, room: 0.5, echo: 0.4 }),
    chime: fm({ pairs: [{ carrier: 1, by: 3, bent: 1.6, settles: 0.25, level: 1, t60: 2.2 }, { carrier: 2, by: 5, bent: 0.8, settles: 0.1, level: 0.22, t60: 0.9 }], bright: 14, room: 0.55, echo: 0.45 }),
    root: struck({ rings: [[1, 1, 2], [2, 0.7, 1.5], [3, 0.42, 1], [4, 0.24, 0.7], [5, 0.12, 0.4]], around: 75, beater: [420, 7, 0.05], drive: 0.6, ring: false, release: 0.35, attack: 0.008, bright: 15, room: 0.1 }),
    frame: skin({ tune: 107, head: "plain", t60: 0.5, drop: 2.5, edge: 0.35, slap: [700, 7, 0.3], room: 0.22 }),
    thumb: skin({ tune: 286, head: "loaded", t60: 0.2, drop: 0.8, edge: 0.7, slap: [1700, 4, 0.3], room: 0.25 }),
    cricket: shaken({ at: 5100, q: 11, long: 0.06, seeds: 6, room: 0.3 }),
    firefly: drip({ t60: 0.3, rise: 5, splash: 0.01, room: 0.7, echo: 0.6 }),
    breeze: air({ partials: [], wide: 0, breath: 1, breathAt: [850, 1.8], body: [], spread: 1, attack: 1.8, release: 2.4, room: 0.15 }),
    leaf: air({ partials: [], wide: 0, breath: 1, breathAt: [3100, 1.1], body: [], spread: 0.8, attack: 0.03, release: 0.3, room: 0.3 }),
  },

  motifs: {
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
    hollow: { chords: "[0,4] | [0,2,4] | [0,4,6] | [0,4]" },
    light: { chords: "[4,6,9] | [4,7,9] | [0,2,4,6] | [0,2,4]" },
  },
  states: {
    title: { form: "garden hollow", tempo: 7 / 8, fade: 2.2 },
    dusk: { form: "garden garden string garden dark", fade: 1.4, pickup: { voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:2", level: -16 } },
    falls: { form: "water water garden water string", shift: shift(9, 8), fade: 1.4 },
    peaks: { form: "dark dark string dark water", shift: shift(3, 4), fade: 1.8 },
    moor: { form: "string garden string water", shift: shift(7, 8), fade: 1.6 },
    lantern: { form: "light", next: "results", land: "beat", fade: 0.8 },
    results: { form: "garden hollow", tempo: 7 / 8, fade: 1.6 },
    shelf: { form: "water hollow", tempo: 8 / 9, shift: shift(9, 8), fade: 1.4 },
    problem: { form: "hollow", tempo: 3 / 4, fade: 2.2 },
  },

  layers: {
    // The string itself, always there: its second and third harmonics, sung.
    drone: { part: "figure", voice: "hum", in: `title ${WORLDS} lantern results shelf problem`, phrase: "0:22 .:2 0+4:21 .:3", vary: 0, steady: true, octave: -1, level: -20, arc: "78687" },
    mist: { part: "chords", voice: "rim", in: `title ${WORLDS} lantern results shelf problem`, count: 3, between: [280, 900], level: -19, arc: "7.8687.", pan: 0.1 },
    root: { part: "figure", voice: "root", in: `${WORLDS} lantern shelf`, phrase: ["c0:5 c0?:1 c1:3 c2?:3", "c0:6 .:2 c2:1 c1:3", "c0:3 .:2 c0:1 c2:5 c1?:1"], vary: 0.3, bass: true, octave: -2, level: -20, over: { intensity: 0.12 }, push: 5 },
    // The swing: low string, high string, over and back.
    vines: { part: "figure", voice: "vine", in: `title ${WORLDS} lantern results shelf`, phrase: ["c0:2 c2:1 c3:3 c4:2 c3?:1 c2:3", "c0:3 c1:2 c3:1 c5:3 c3:2 c2?:1", "c1:2 c2:1 c4:3 .:3 c3:2 c2:1"], vary: 0.55, octave: -1, level: -14, arc: "76857.8", pan: -0.25 },
    // Seven against twelve.
    glass: { part: "figure", voice: "glass", in: `${WORLDS} shelf`, phrase: "c2:2 c4:1 .:1 c3?:1 c5:2", vary: 0.5, octave: 0, level: -17, over: { intensity: 0.3 }, arc: "68.77", pan: 0.3 },
    // Three across the two, when the chain is long.
    across: { part: "figure", voice: "chime", in: WORLDS, phrase: ["c3:4 c5:4 c4:4", "c4:4 c3:4 c6?:4"], vary: 0.4, octave: 0, level: -18, over: { intensity: 0.65 }, arc: "787.8", pan: -0.35 },
    frame: { part: "figure", voice: "frame", in: `${WORLDS} lantern`, phrase: ["4!:5 4?:1 .:3 4:2 4?:1", "4!:6 .:2 4?:1 4:3", "4!:3 .:2 4:1 4:5 4?:1"], vary: 0.35, octave: -2, level: -17, over: { intensity: 0.22 } },
    thumb: { part: "figure", voice: "thumb", in: WORLDS, phrase: [".:3 0:2 0?:1 .:3 0:1 0?:1 0:1", ".:3 0:3 .:2 0?:1 0:3", ".:2 0?:1 0:3 .:3 0:2 0?:1"], vary: 0.5, level: -15, over: { intensity: 0.45 }, arc: "78697.8", pan: 0.2 },

    // Each world sings its own way.
    rise: { part: "line", voice: "pipe", in: "title dusk results", plan: "rise . lean .. | rise+2|rise? . home ... | lean% glint . ~lean+4 home' ...", fit: "free", octave: 0, level: -14, arc: "78.879", pan: 0.08 },
    spill: { part: "line", voice: "glass", in: "falls shelf", plan: "spill . home' .. | spill+1|spill? rise% . | ~spill+8 . spill home' ...", fit: "free", octave: 0, level: -11, arc: "787.98", pan: -0.05 },
    star: { part: "line", voice: "rim", in: "peaks", plan: "star . far .. | star+2|star . ~star+8 ... | far+1 home' ..", fit: "free", octave: 0, level: -14, arc: "78.89" },
    drift: { part: "line", voice: "pipe", in: "moor", plan: "drift .. lean . | drift+2 ... | ~lean+6 . home' ...", fit: "free", octave: 0, level: -14, arc: "787.8" },
    // Late in a flight, the tune is answered from across the water, two bars behind.
    canon: { part: "double", of: "rise", voice: "vine", in: "dusk", after: 24, octave: -1, level: -18, over: { progress: 0.4 }, pan: -0.3 },
    under: { part: "double", of: "spill", voice: "rim", in: "falls", after: 12, octave: 0, level: -22, over: { progress: 0.4 }, pan: 0.3 },
    peak: { part: "double", of: "star", voice: "chime", in: "peaks", after: 6, octave: 1, level: -23, over: { intensity: 0.3 }, pan: 0.3 },
    moor: { part: "double", of: "drift", voice: "chime", in: "moor", after: 18, octave: 0, level: -22, over: { intensity: 0.3 }, pan: -0.3 },

    // The night.
    fireflies: { part: "drops", voice: "firefly", in: `title ${WORLDS} results shelf problem`, every: 17, grid: 1, notes: "0 2 3 4 6 8", octave: 1, level: -16, pan: 0.35 },
    crickets: { part: "figure", voice: "cricket", in: `title dusk falls moor results problem`, phrase: "0:2 0:2 0:3 .:22 0:2 0:3 .:19", vary: 0, steady: true, level: -22, arc: "7.86.", pan: -0.4 },
    breeze: { part: "figure", voice: "breeze", in: `${WORLDS}`, phrase: "0:31 .:20", vary: 0, steady: true, level: -26, over: { intensity: 0.35 }, arc: "78.69" },
    think: { part: "figure", voice: "vine", in: "problem", phrase: ["c0:3 c2:3 c1?:6", "c1:6 c3:6", "c2:3 c1?:3 c0:6"], vary: 0.4, octave: 0, level: -17 },

    // Danger, low over the mist: eleven and thirteen with no twelve between, and a heart under them.
    chill: { part: "figure", voice: "rim", in: WORLDS, phrase: "3:6 5~:6", vary: 0, steady: true, octave: 0, level: -18, over: { danger: 0.4 }, pan: -0.15 },
    heart: { part: "figure", voice: "frame", in: WORLDS, phrase: "0!:2 0:4", vary: 0, steady: true, octave: -1, level: -19, over: { danger: 0.4 } },
  },

  cues: {
    // Into the light: the whole string, bottom to top, and the pipe comes to rest on sixteen.
    arrive: { on: "beat", chord: "[0,2,4,6]", parts: [{ voice: "vine", phrase: "0:1 1:1 2:1 3:1 4:1 5:1 6:1 7:1 8:10", level: -12 }, { voice: "pipe", phrase: ".:3 3:3 4~:6 8~:9", level: -14 }, { voice: "glass", phrase: ".:8 c4+c6:10", level: -15 }], duck: { by: 5, seconds: 1.5 }, next: "lantern" },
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
