// Red Rock Reel: a string band in a buggy. The brushes run like a train, the
// bass walks root and fifth, and the faster the wheels turn the more of the
// band is on board.
//
// Pythagorean: every step is made of pure fifths (3/2), as a fiddle is tuned.
// So the fifths and fourths stand open and still, wide as the canyon, and the
// thirds (81/64) are too bright to rest on; the tunes run over them and land on
// a fifth. Nothing is retuned. Under it a jaw harp plays its one low note and
// sweeps the overtones over it, in ten against the sixteen of the bar.
//
// Each world is a turn of the same chain of fifths:
//   play     Mixolydian, home            fiddle and banjo
//   frost    Dorian, up 9/8              a whistler, bells, the brushes on snow
//   moon     Lydian, up 4/3, slower      a steel guitar that never quite lets go of a note
//   wild     Mixolydian, up 32/27        all of them, and a reel
//
// For Flip Canyon, in place of its one-shots in sound.ts. The seam there is
// `Score`: the names here are its names.
//   state("title" | "shelf" | "problem" | "results" | "over")   to(state)
//   state("play")        to(the world's: "play" in the canyon, "frost", "moon"; "wild" in a wild canyon)
//   drive(speed, air, boosting)
//     set({ intensity: 0.15 + 0.85 * speed, eased over a second; danger: 1 from a boost until 3 s after it;
//           progress: how far along the track }); in the air hold intensity where it was
//   action(name, weight)
//     flip               cue("flip"), cue("flip-front") for a front flip, cue("flip-big") for two turns or more
//     perfect            sound("perfect", { degree: clean landings in a row - 1, weight })
//     finish, crash, chest    cue(name); finish goes on to "results" by itself
//     stars(count)       sound("star", { degree: i }) for each, as it lights
//     jump-land, respawn, spring, boost, plank, checkpoint, latch, choose   sound(name, { weight, degree })
//                        degree for checkpoint: which one it is, 0 to 3 and round again; else 0
//   the engine, tyres and wind go on as they are, at a third of their level, into music.desk()?.effects;
//   the engine's idle at 75.5 Hz (half the tonic) puts it in key

import { countryTrain, halfTime } from "../book/grooves.ts"
import { dorian, lydian, mixolydian } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { PYTHAGOREAN, tuned } from "../tuning.ts"
import { air, shaken, skin, string, struck } from "../voices.ts"
import { shift } from "../world.ts"

export const SCORE = defineScore({
  id: "red-rock-reel",
  title: "Red Rock Reel",
  about: "A string band at speed. Pythagorean Mixolydian on a train beat, flat-top, banjo roll, fiddle, jaw harp and steel; open fifths, a mode for each world, and a string slid up to the fifth for every flip.",
  tonic: 150.9,
  scale: tuned(mixolydian, PYTHAGOREAN),
  pure: false,
  meter: meter(4, 4, 4, 4),
  bpm: 116,
  feel: { swing: 0.53, human: 6 },
  rush: 0.1,
  space: { seconds: 1.5, bright: 5200, before: 24, level: -13, echo: { steps: 3, back: 0.26, bright: 2400, level: -12 } },
  trim: 5.5,

  voices: {
    flattop: string({ at: 0.17, edge: 0.78, sustain: 2.1, gut: 0.3, stiff: 0.00016, body: [[104, 3, 0.8], [208, 3, 0.7], [410, 2, 0.4]], ring: false, release: 0.16, bright: 17, room: 0.16 }),
    banjo: string({ at: 0.075, edge: 0.9, sustain: 0.62, gut: 0.62, stiff: 0.00022, body: [[540, 3, 1.3], [1020, 3, 0.9]], ring: true, bright: 15, room: 0.12 }),
    fiddle: air({ partials: [1, 0.72, 0.6, 0.42, 0.38, 0.26, 0.24, 0.16, 0.13, 0.11, 0.08, 0.06, 0.05], wide: 7, breath: 0.09, breathAt: [3300, 1.2], body: [[290, 4, 0.7], [470, 4, 0.8], [2500, 2, 0.7]], spread: 0.18, attack: 0.045, release: 0.12, glide: 0.075, vibrato: { rate: 5.9, cents: 17, after: 0.28 }, bright: 14, room: 0.28, echo: 0.12 }),
    jaw: string({ at: 0.05, edge: 1, sustain: 0.75, gut: 0.16, stiff: 0, buzz: 0.16, body: [[880, 4, 1.8], [1650, 5, 1.4], [2600, 5, 0.7]], ring: false, release: 0.12, room: 0.1 }),
    bass: struck({ rings: [[1, 1, 0.9], [2, 0.72, 0.7], [3, 0.44, 0.45], [4, 0.24, 0.3], [5, 0.1, 0.18]], around: 72, beater: [900, 6, 0.1], drive: 0.5, ring: false, release: 0.09, bright: 17, room: 0.05 }),
    // A bar of steel on the string: it arrives late and stays long.
    steel: string({ at: 0.26, edge: 0.55, sustain: 3.6, gut: 0.17, stiff: 0, body: [[330, 2, 0.4]], ring: false, release: 0.35, glide: 0.24, vibrato: { rate: 5.1, cents: 19, after: 0.4 }, bright: 15, room: 0.34, echo: 0.25 }),
    pedal: air({ partials: [1, 0.5, 0.26, 0.2, 0.1, 0.07, 0.04], wide: 9, breath: 0.02, breathAt: [1500, 1], body: [[380, 2, 0.4]], spread: 0.5, attack: 0.55, release: 1.1, glide: 0.5, bright: 8, room: 0.35 }),
    whistle: air({ partials: [1, 0.07, 0.03], wide: 6, breath: 0.24, breathAt: [2500, 1], body: [], spread: 0.2, attack: 0.05, release: 0.16, glide: 0.12, vibrato: { rate: 5.3, cents: 24, after: 0.3 }, room: 0.5, echo: 0.3 }),
    // The dinner triangle's cousin: a bar of iron on a string.
    iron: struck({ rings: [[1, 1, 1.4], [2.74, 0.36, 0.6], [5.38, 0.22, 0.25], [8.9, 0.08, 0.1]], around: 860, beater: [4400, 2, 0.1], rough: 10, pair: 1.3, bright: 18, room: 0.35 }),
    brush: shaken({ at: 2900, q: 0.6, long: 0.055, seeds: 34, room: 0.06 }),
    snare: skin({ tune: 226.4, head: "plain", t60: 0.13, drop: 1.5, edge: 0.7, slap: [2500, 14, 1.1], room: 0.12 }),
    kick: skin({ tune: 75.45, head: "plain", t60: 0.3, drop: 7, edge: 0.06, slap: [1500, 4, 0.4] }),
    wood: struck({ rings: [[1, 1, 0.09], [2.52, 0.45, 0.05], [4.3, 0.2, 0.03]], around: 452.7, fixed: 452.7, beater: [1700, 4, 0.35], room: 0.16 }),
    dust: air({ partials: [], wide: 0, breath: 1, breathAt: [1900, 1.3], body: [], spread: 0.7, attack: 0.02, release: 0.3, room: 0.1 }),
  },

  motifs: {
    // Up the open strings, over the top, and down past the flat seventh.
    ride: "0:2 2:2 4:4 6:2 5:2 4:4 | 7:4 6:2 4:2 5:2 3:2 2:2 0:2",
    spur: "4:3 5:3 4:2 2:4 .:4 | 3:3 4:3 2:2 1:4 .:4",
    camp: "7:2 6:2 4:4 3:2 2:2 1:4 | 2:2 1:2 -1:4 0:8",
    reel: "4 5 4 2 0 2 4 5 7:2 6 5 4:2 2:2",
    lope: "0:6 4~:2 6:8 | 5:6 3:2 4:8",
    float: "0:4 4~:12 | 6:4 5~:4 4~:8",
    glint: "7:2 9:2 11:4 8:8",
  },
  sections: {
    road: { chords: "0o | 0o | 3 | 0o | 0o | -1 | 3 | 0o" },
    mesa: { chords: "0 | -1 | 3 | 0o | 5 | 3 | -1 | -1/0" },
    rim: { chords: "3 | 3o | 0 | 0o | -1 | 3 | 4sus | 4o" },
    snow: { chords: "0o | -1 | 3 | 0o | 2 | -1 | 0^7 | 4o" },
    pass: { chords: "2 | 3 | 0o | -1 | 2 | 3 | 4sus | 4o" },
    crater: { chords: "0^9 | 0^9 | 1/0 | 1/0 | 4 | 0/2 | 1 | 4sus" },
    earthrise: { chords: "5^7 | 2^7 | 1 | 0o | 5^7 | 4 | 1/0 | 4o" },
    porch: { chords: "0o | 3/0 | 0o | -1 | 0o | 3 | 5^7 | 4sus" },
    flag: { chords: "3 | -1 | 0 | 0o" },
    dusk: { chords: "3^6 | 0o | -1 | 3^6 | 5^7 | 3 | 4sus | 0o" },
  },
  states: {
    title: { form: "porch road", tempo: 8 / 9, fade: 1.2 },
    play: { form: "road road mesa road rim mesa", fade: 0.7 },
    frost: { form: "snow snow pass snow pass", scale: tuned(dorian, PYTHAGOREAN), shift: shift(9, 8), tempo: 15 / 16, fade: 0.9 },
    moon: { form: "crater crater earthrise crater earthrise", scale: tuned(lydian, PYTHAGOREAN), shift: shift(4, 3), tempo: 27 / 32, fade: 1.3 },
    wild: { form: "road rim mesa rim", shift: shift(32, 27), tempo: 17 / 16, fade: 0.7 },
    shelf: { form: "porch dusk", tempo: 8 / 9, fade: 1 },
    problem: { form: "dusk porch", tempo: 3 / 4, fade: 2 },
    results: { form: "flag porch", tempo: 15 / 16, land: "beat", fade: 0.7 },
    over: { form: "dusk", tempo: 3 / 4, fade: 1.6 },
  },

  layers: {
    train: {
      part: "groove", in: "play frost wild", groove: countryTrain, fills: true, level: -11, arc: "787689778",
      kit: { snare: { voice: "brush", level: -4 }, kick: { voice: "kick", from: 0.2, level: 0, step: -7 }, rim: { voice: "snare", from: 0.45, level: -3 } },
    },
    lowGravity: { part: "groove", in: "moon", groove: halfTime, fills: false, level: -14, arc: "78.76", kit: { snare: { voice: "wood", level: -4, step: 11 }, kick: { voice: "kick", from: 0.25, level: 1, step: -7 }, "closed-hat": { voice: "brush", from: 0.35, level: -5 } } },
    porchFoot: { part: "groove", in: "title shelf results", groove: countryTrain, fills: false, level: -17, arc: "7.876", kit: { snare: { voice: "brush", level: -2 }, kick: { voice: "kick", level: 0, step: -7 } } },

    bass: { part: "figure", voice: "bass", in: "title play wild results shelf", phrase: ["c0:4 .:4 c-1:4 .:4", "c0:4 .:2 c0?:2 c-1:4 .:4", "c0:4 .:4 c-1:4 c-1?:2 c1:2"], vary: 0.2, bass: true, octave: -1, level: -14, arc: "78769.8" },
    snowBass: { part: "figure", voice: "bass", in: "frost moon", phrase: ["c0:7 .:3 c0:4 .:2", "c0:6 .:6 c0?:2 c1:2"], vary: 0.2, bass: true, octave: -1, push: 5, level: -14 },
    // Boom, chuck: the chuck.
    chuck: { part: "chords", voice: "flattop", in: "play wild title results", count: 4, between: [140, 440], rhythm: ".:4 0:2 0?:1 .:1 .:4 0:2 .:1 0?:1", strum: 9, level: -14, over: { intensity: 0.22 }, arc: "7867.98", pan: -0.22 },
    // Three, three, two: the roll. It gets on at a trot.
    roll: { part: "figure", voice: "banjo", in: "play wild", phrase: ["c2 c4 c5 c3 c4 c5 c2? c5", "c5 c3 c4 c5 c3 c4 c2 c3?", "c3 c4 c6 c3 c4 c6 c5? c4"], vary: 0.5, level: -16, over: { intensity: 0.5 }, arc: "78697.8", pan: 0.26 },
    pick: { part: "figure", voice: "banjo", in: "frost title shelf", phrase: ["c2:2 c4:1 c3:2 c5:1 c4:2", "c3:3 c5:3 c4:2"], vary: 0.5, level: -17, arc: "7.86578", pan: 0.24 },
    slow: { part: "figure", voice: "flattop", in: "problem over shelf", phrase: ["c0:2 c2:2 c3:2 c4:2 c3:2 c2?:2 c1:4", "c0:4 c2:2 c4:2 c3:4 c1?:4", "c0:2 c1:2 c2:4 c4:2 c3:2 c2:4"], vary: 0.5, level: -14, arc: "78677", pan: -0.12 },
    jaw: { part: "figure", voice: "jaw", in: "play wild frost results", phrase: "0!:3 0?:2 0:2 .:3", vary: 0.3, octave: -1, level: -16, over: { intensity: 0.35 }, arc: "7.76.8", pan: 0.1 },
    pad: { part: "chords", voice: "pedal", in: "title frost moon problem over shelf results", count: 3, between: [170, 480], level: -22, arc: "78677" },

    fiddle: { part: "line", voice: "fiddle", in: "play wild", plan: "ride . spur camp' .. | spur+2 . ride% camp' ... | ~ride+4 . reel reel+2|reel camp' .. | lope .. glint .", octave: 1, level: -14, arc: "78768.9", pan: 0.08 },
    porch: { part: "line", voice: "flattop", in: "title results shelf", plan: "lope . camp' .. | spur . spur+2 . camp' ... | ride .. glint . camp'", octave: 1, level: -11, arc: "78678", pan: 0.05 },
    tune: { part: "line", voice: "whistle", in: "frost", plan: "lope . spur+2 .. camp' . | ~spur+4 . ride .. | glint . lope+2 . camp' ...", octave: 1, level: -14, arc: "7876.8", pan: 0.1 },
    drift: { part: "line", voice: "steel", in: "moon", plan: "float . lope .. | float+2 .. ~float+4 . lope' ... | glint . float .", octave: 1, level: -11, arc: "78787.8", pan: 0.08 },
    hum: { part: "line", voice: "steel", in: "problem over", plan: ".. float .... lope-2' .... float-1 ...", octave: 0, level: -17, arc: "787" },
    // Past the half way flag a second player takes the tune up, lower.
    twin: { part: "double", of: "fiddle", voice: "flattop", in: "play wild", octave: -1, level: -14, over: { progress: 0.5 }, pan: -0.28 },
    echo: { part: "double", of: "tune", voice: "iron", in: "frost", after: 8, octave: 0, level: -21, over: { intensity: 0.4 }, pan: -0.3 },
    // A boost: everyone stands up and saws.
    hoedown: { part: "figure", voice: "fiddle", in: "play frost wild moon", phrase: ["c2+c3 c2? c3 c2 c4+c3 c3? c4 c3", "c3+c4 c3 c4 c5 c4+c5 c4? c3 c4"], vary: 0.4, octave: 0, level: -17, over: { danger: 0.5 }, pan: -0.15 },
    drumHead: { part: "figure", voice: "wood", in: "play frost wild", phrase: "7:3 7:3 7?:2", vary: 0.2, level: -21, over: { danger: 0.5 }, pan: 0.3 },
    stars: { part: "drops", voice: "iron", in: "moon frost problem over", every: 24, grid: 2, notes: "c2 c3 c4 c5", octave: 1, level: -23, pan: 0.32 },
  },

  cues: {
    // The signature: a string slid up, landing on the key's fifth whatever the band is playing.
    flip: { on: "now", chord: "0o", parts: [{ voice: "steel", phrase: "c0?:1 c1~!:6", level: -9, octave: 1 }], duck: { by: 2, seconds: 0.4 } },
    "flip-front": { on: "now", chord: "0o", parts: [{ voice: "steel", phrase: "c2?:1 c1~!:6", level: -9, octave: 1 }], duck: { by: 2, seconds: 0.4 } },
    "flip-big": { on: "now", chord: "0o", parts: [{ voice: "steel", phrase: "c0?:1 c1~:3 c2:1 c3~!:7", level: -8, octave: 1 }, { voice: "iron", phrase: ".:5 c3:4", level: -16, octave: 1 }], duck: { by: 3, seconds: 0.8 } },
    crash: { on: "now", parts: [{ voice: "kick", phrase: "0!:2", level: -8, octave: -1 }, { voice: "flattop", phrase: "c4+c3!:1 c2+c1:1 c0:4", level: -10 }, { voice: "dust", phrase: "0:4", level: -17 }], duck: { by: 5, seconds: 0.6 } },
    finish: { on: "beat", chord: "0", parts: [{ voice: "fiddle", phrase: "c0:1 c1:1 c2:1 c3:1 c4:2 c3:2 c5!:12", level: -11, octave: 1 }, { voice: "banjo", phrase: "c3 c4 c5 c3 c4 c5 c6 c7 c8:8", level: -12 }, { voice: "flattop", phrase: "c0+c1+c2:4 c0+c1+c2+c3:4 c0+c2+c3+c4!:12", level: -11 }, { voice: "bass", phrase: "c0:4 c-1:4 c0!:12", level: -12, octave: -1 }], duck: { by: 7, seconds: 1.5 }, next: "results" },
    chest: { on: "now", chord: "0", parts: [{ voice: "banjo", phrase: "c1 c2 c3 c4 c5 c6 c7:4", level: -11, octave: 0 }, { voice: "iron", phrase: ".:6 c4:4 c6!:8", level: -13, octave: 1 }], duck: { by: 4, seconds: 0.9 } },
  },
  sounds: {
    perfect: { phrase: "0:4", voice: "iron", on: "smooth", octave: 2, level: -12, duck: 2 },
    "jump-land": { phrase: "0:2", voice: "bass", on: "chord", octave: -1, level: -12, body: { voice: "kick", level: -7 }, gap: 0.05 },
    respawn: { phrase: "0?:1 2~:4", voice: "steel", on: "chord", octave: 0, level: -13 },
    spring: { phrase: "0:1 1:1 2:1 3:3", voice: "banjo", on: "chord", octave: 1, level: -11, body: { voice: "jaw", level: -12 } },
    boost: { phrase: "0?:1 2~:5", voice: "fiddle", on: "chord", octave: 1, level: -13, body: { voice: "dust", level: -17 }, duck: 2 },
    plank: { phrase: "0:1", voice: "wood", on: "drum", level: -11, body: { voice: "snare", level: -20 }, gap: 0.05 },
    checkpoint: { phrase: "0:2 2:5", voice: "iron", on: "chord", octave: 2, level: -14 },
    star: { phrase: "0:4", voice: "iron", on: "chord", octave: 2, level: -11, body: { voice: "wood", level: -20 } },
    latch: { phrase: "0:1 0?:1", voice: "wood", on: "drum", level: -14 },
    choose: { phrase: "0:1", voice: "flattop", on: "smooth", octave: 1, level: -14, body: { voice: "wood", level: -22 } },
  },
})
