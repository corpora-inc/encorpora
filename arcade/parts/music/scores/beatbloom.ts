// Five Beds: the ground a child's own tune grows in. In every other score here
// the engine makes the tune. In this one the child does, and the score leaves
// the middle empty for it: a drone, a slow bass, a hand drum or two, and now
// and then something far away. A bed has tunes of its own only while the
// child's is short: whoever sings in it (a reed, a flute, a call, a refrain)
// falls silent as the bed fills (`WHILE_BARE`), and stands under the child's
// octave or over it, never in it. And under a full bed each keeps one quiet
// voice that is its own (`ONCE_FULL`): the weave, the two hands, a low flute, a
// reed that glows, a murmur that comes back. The game lays the child's notes on this
// score's own grid (arcade/games/beatbloom/src/game/sequencer.ts), one step to
// a column of the bed, so nothing here swings and nothing here is quick.
//
// Each bed is a different answer to "which notes are friends?", and the same
// five rows of flowers can be heard in all of them:
//
//   Meadow      harmonics 8 9 10 12 14 of one string: every pair locks
//   Bronze      a slendro of sevens and fifths: five wide steps, near equal and not
//   Monsoon     the five of raga Hamsadhwani in ratios, seven beats, rupak
//   Lanterns    maqam Bayati: 1 4 5 7 and the second above them, 150 cents up, between
//   Echo Cave   harmonics 6 to 11 over their own ground
//
// And each is a different way to make music, not one music in five tunings:
//
//   Meadow      a walk: a bass that strolls, and a weave in eleven over it
//   Bronze      a cycle a gong closes: a slow core, a low flute, and two small
//               hands that interlock, neither of them a tune alone
//   Monsoon     it opens without a drum, a flute thinking over four strings;
//               then the beat comes; then the strings are struck fast like rain
//   Lanterns    a refrain that comes back between verses, and a reed and a
//               zither telling one tune each in its own way over a lute
//   Echo Cave   a call, and it comes back twice, farther off each time; then
//               nothing but breath and drips until the next
//
// What is taken is how each tradition chooses its notes and counts its time,
// never a piece. The tunes on the titles are ours. The two harmonic beds and
// the slendro are a composer's tunings, not measured ones.
//
// The game says:
//   to("title" | "play" | "slow" | "quick" | "problem")   the can: three waters
//   choose("ground", "first" | "second" | "none")   what is under it: one of
//                       the bed's two, or neither, only the drone
//   set({ intensity })  how full the bed is
//   sound("one" | "two" | "three", { degree: row })       a flower, in one of
//                       the bed's three instruments; "low" "high" "dry" its drums
//   sound("pull" | "wet" | "wind" | "leaf" | "tap" | "step" | "turn")
//   cue("open" | "dance" | "good" | "soft")

import { dadra, gnawa, type Groove, keherwa, malfuf, rupak } from "../book/grooves.ts"
import { maqamBayati } from "../book/modes.ts"
import { defineScore, type Layer, type Meter, meter, type ScoreSpec, type Section, type Space } from "../score.ts"
import { asWritten, harmonics, ratios, type Scale } from "../tuning.ts"
import { air, drip, fm, type Patch, shaken, skin, string, struck } from "../voices.ts"

type State = "title" | "play" | "slow" | "quick" | "problem"
type Hand = "one" | "two" | "three" | "low" | "high" | "dry" | "pull" | "wet" | "wind" | "leaf" | "tap" | "step" | "turn"
type Cue = "open" | "dance" | "good" | "soft"
type Voice = "one" | "two" | "three" | "low" | "high" | "dry" | "bed" | "bass" | "pipe" | "glint" | "drop"
export type BedScore = ScoreSpec<State, Cue, Hand, Voice>

type Ground = { readonly groove: Groove; readonly low: string; readonly high: string; /** A third lane, on the dry one. */ readonly dry?: string }
type Bed = {
  readonly id: string
  readonly title: string
  readonly about: string
  readonly tonic: number
  readonly scale: Scale
  readonly meter: Meter
  readonly bpm: number
  readonly space: Space
  /** Octaves the child's rows stand above the tonic. */
  readonly up: number
  readonly voices: Readonly<Record<Voice, Patch>>
  readonly motifs: Readonly<Record<string, string>>
  readonly sections: Readonly<Record<string, Section>>
  /** The sections of each state, in order. At the child's three speeds the music may go another way. */
  readonly forms: Readonly<Record<State, string>>
  /** The bed's own band. The grounds are added to it. */
  readonly layers: Readonly<Record<string, Layer<Voice>>>
  readonly grounds: readonly [Ground, Ground]
  /** The sections the drums are in, if not all. */
  readonly drums?: string
  readonly trim?: number
}

/** `intensity` is how full the bed is (the game's sound.ts): five flowers or so, and the tunes of the bed itself stop. */
const WHILE_BARE = { intensity: 0.38 }
const ONCE_FULL = { intensity: 0.4 }
const PLAYS = "play slow quick"
const EVERY = `title ${PLAYS} problem`

function bed(b: Bed): BedScore {
  const under = (g: Ground, name: "first" | "second") => ({
    part: "groove" as const,
    groove: g.groove,
    in: PLAYS,
    kit: { [g.low]: { voice: "low" as const }, [g.high]: { voice: "high" as const, from: 0.15, level: -4 }, ...(g.dry ? { [g.dry]: { voice: "dry" as const, from: 0.3, level: -5 } } : {}) },
    fills: true,
    level: -20,
    only: `ground:${name}`,
    ...(b.drums ? { sections: b.drums } : {}),
  })
  return defineScore<State, Cue, Hand, Voice>({
    id: b.id,
    title: b.title,
    about: b.about,
    tonic: b.tonic,
    scale: b.scale,
    pure: false,
    meter: b.meter,
    bpm: b.bpm,
    // The child's notes are on the line. The band stays close to it.
    feel: { human: 4 },
    space: b.space,
    trim: b.trim ?? 10,
    voices: b.voices,
    motifs: b.motifs,
    sections: b.sections,
    states: {
      title: { form: b.forms.title, fade: 1.2 },
      play: { form: b.forms.play, fade: 1 },
      slow: { form: b.forms.slow, tempo: 3 / 4, fade: 1 },
      quick: { form: b.forms.quick, tempo: 4 / 3, fade: 1 },
      problem: { form: b.forms.problem, tempo: 3 / 4, fade: 2 },
    },
    choices: { ground: ["first", "second", "none"] },
    layers: { ...b.layers, first: under(b.grounds[0], "first"), second: under(b.grounds[1], "second") },
    cues: {
      // Something new has come up.
      open: { on: "beat", parts: [{ voice: "glint", phrase: "0:1 2:1 4:1 5:1 7!:4", level: -12, octave: b.up }, { voice: "bass", phrase: "c0:8", level: -15, octave: -1 }], duck: { by: 3, seconds: 1.2 } },
      // The dancer has found a new dance.
      dance: { on: "beat", parts: [{ voice: "pipe", phrase: "0:1 1:1 2:1 4!:3", level: -13, octave: b.up }, { voice: "low", phrase: "0:2 0:1 0:3", level: -14 }], duck: { by: 3, seconds: 1 } },
      good: { on: "now", parts: [{ voice: "glint", phrase: "0:1 2:1 4:1 7:4", level: -12, octave: b.up }], duck: { by: 3, seconds: 1 } },
      soft: { on: "now", parts: [{ voice: "pipe", phrase: "2:2 0:4", level: -17, octave: b.up }] },
    },
    sounds: {
      // A flower. No gap: two planted in one stroke are two notes.
      one: { phrase: "0:2", voice: "one", on: "scale", octave: b.up, level: -10, gap: 0 },
      two: { phrase: "0:2", voice: "two", on: "scale", octave: b.up, level: -10, gap: 0 },
      three: { phrase: "0:2", voice: "three", on: "scale", octave: b.up, level: -11, gap: 0 },
      low: { phrase: "0", voice: "low", on: "drum", level: -9, gap: 0 },
      high: { phrase: "0", voice: "high", on: "drum", level: -11, gap: 0 },
      dry: { phrase: "0", voice: "dry", on: "drum", level: -14, gap: 0 },
      pull: { phrase: "0:1", voice: "drop", on: "drum", level: -19 },
      wet: { phrase: "0:1 0:1 0:1", voice: "drop", on: "drum", level: -15 },
      wind: { phrase: "0:1 2~:1 4~:3", voice: "pipe", on: "scale", octave: b.up, level: -17 },
      leaf: { phrase: "0 0", voice: "dry", on: "drum", level: -15 },
      tap: { phrase: "0:1", voice: "glint", on: "chord", octave: b.up, level: -19 },
      step: { phrase: "0:1", voice: "dry", on: "drum", level: -25 },
      turn: { phrase: "0:1 1:1", voice: "glint", on: "chord", octave: b.up, level: -18 },
    },
  })
}

const wet = (rise: number, splash: number) => drip({ t60: 0.14, rise, splash, room: 0.3 })

/** Maqsum as it is usually given: dum tek . tek dum . tek . The book's has its strokes elsewhere, and is being checked. */
const lantern: Groove = {
  id: "maqsum-lantern", name: "Maqsum", origin: "Egypt and the Levant", time: "4/4", beats: 4, div: 2, bpm: 110,
  lanes: [{ role: "doumbek", key: true, hits: [100, 0, 0, 0, 92, 0, 0, 0] }, { role: "doumbek-tek", key: false, hits: [0, 70, 0, 66, 0, 0, 72, 0] }],
}

export const MEADOW = bed({
  id: "bed-meadow",
  title: "Five Beds: Meadow",
  about: "A bed for a child's own tune: five notes of one long string, 8 9 10 12 14, so that whatever is planted locks with whatever is there. Clay marimba, plucked grass, dew.",
  tonic: 174.2,
  scale: ratios("Harmonics 8 9 10 12 14", [[1, 1], [9, 8], [5, 4], [3, 2], [7, 4]]),
  meter: meter(2, 2, 2, 2),
  bpm: 92,
  up: 1,
  space: { seconds: 1.1, bright: 5200, before: 8, level: -12 },
  voices: {
    one: struck({ rings: [[1, 1, 0.9], [3.93, 0.24, 0.2], [9.2, 0.07, 0.06]], around: 420, beater: [1700, 4, 0.12], body: [[380, 2, 0.4]], bright: 13, room: 0.22 }),
    two: string({ at: 0.27, edge: 0.4, sustain: 1.1, gut: 0.7, stiff: 0.00007, body: [[210, 3, 0.7], [520, 2, 0.4]], bright: 12, ring: true, room: 0.24 }),
    three: air({ partials: [1, 0.3, 0.12, 0.06], wide: 5, breath: 0.2, breathAt: [2300, 1.4], body: [[800, 2, 0.4]], spread: 0.15, attack: 0.02, release: 0.22, room: 0.4 }),
    low: skin({ tune: 87.1, head: "plain", t60: 0.4, drop: 3, edge: 0.15, slap: [600, 6, 0.2], room: 0.12 }),
    high: skin({ tune: 261.3, head: "plain", t60: 0.16, drop: 1.4, edge: 0.6, slap: [2100, 4, 0.5], room: 0.2 }),
    dry: shaken({ at: 5200, q: 1.4, long: 0.06, seeds: 24, room: 0.14 }),
    bed: air({ partials: [1, 0.4, 0.22, 0.1, 0.06], wide: 14, breath: 0.12, breathAt: [700, 1.3], body: [[320, 2, 0.6]], spread: 0.45, attack: 1.2, release: 1.6, bright: 7, room: 0.35 }),
    bass: string({ at: 0.32, edge: 0.25, sustain: 1.5, gut: 0.9, stiff: 0.00003, body: [[120, 3, 0.8], [260, 2, 0.5]], ring: false, release: 0.2, bright: 12, room: 0.1 }),
    pipe: air({ partials: [1, 0.16, 0.2, 0.05], wide: 5, breath: 0.26, breathAt: [2100, 1.5], body: [[720, 2, 0.4]], spread: 0.2, attack: 0.05, release: 0.3, glide: 0.1, vibrato: { rate: 5.2, cents: 10, after: 0.4 }, room: 0.55 }),
    glint: struck({ rings: [[1, 1, 0.7], [2.94, 0.2, 0.22], [5.6, 0.07, 0.08]], around: 1100, beater: [3600, 2, 0.1], bright: 10, room: 0.45 }),
    drop: wet(0.7, 0.35),
  },
  motifs: { call: "2:2 4:3 3:1 1:2 | 2:3 0:5", other: "0:1 1:1 2:2 1:2 3:2 | 2:4 .:4", reply: "4:2 2:2 1:2 0:2 | 0:8" },
  sections: { home: { chords: "[0,2,3] | [0,1,3] | [0,2,4] | [0,2,3]" }, away: { chords: "[3,0,1] | [3,1,4] | [0,2,4] | [3,0,2]" } },
  forms: { title: "home away", play: "home home away", slow: "home away", quick: "home away home", problem: "away" },
  layers: {
    ground: { part: "chords", voice: "bed", in: EVERY, count: 2, between: [122, 279], level: -25 },
    walk: { part: "figure", voice: "bass", in: `title ${PLAYS}`, phrase: ["c0:3 .:1 c1?:2 c0:2", "c0:4 .:2 c0?:2", "c0:3 c0?:1 .:2 c1:2"], vary: 0.6, bass: true, octave: -1, level: -18, arc: "78687" },
    // The title has a tune of its own. In play that place is the child's.
    tune: { part: "line", voice: "one", in: "title", plan: "call . other . | ~call+1 .. reply . | other-1 . call' .. reply ..", octave: 1, level: -15 },
    // Eleven steps against the bed's eight: it never sits under the child's tune twice the same way.
    weave: { part: "figure", voice: "two", in: PLAYS, phrase: ["c0:2 .:3 c2?:2 .:1 c1:3", "c1:3 .:2 c0:2 c2?:4", ".:2 c2:3 c0?:2 .:2 c3:2"], vary: 0.65, level: -28, arc: "7.678", pan: 0.15 },
    dew: { part: "drops", voice: "glint", in: EVERY, every: 19, grid: 1, notes: "5 7 8 6 9", octave: 1, level: -31, pan: 0.25, arc: "67.578.6" },
  },
  grounds: [
    { groove: { id: "bed-walk", name: "Barefoot", origin: "ours", time: "4/4", beats: 4, div: 2, bpm: 92, lanes: [{ role: "thud", key: true, hits: [92, 0, 0, 0, 84, 0, 0, 54] }, { role: "pat", key: false, hits: [0, 0, 74, 0, 0, 0, 78, 0] }, { role: "seed", key: false, hits: [54, 40, 60, 40, 54, 40, 60, 46] }] }, low: "thud", high: "pat", dry: "seed" },
    { groove: keherwa, low: "tabla-bass", high: "tabla" },
  ],
})

export const BRONZE = bed({
  id: "bed-bronze",
  title: "Five Beds: Bronze",
  about: "The same bed in metal and mist. A slendro of sevens and fifths, five wide steps, near to equal and not quite, with paired keys that shimmer and a low kettle that closes the round.",
  tonic: 131.6,
  scale: ratios("Slendro of sevens", [[1, 1], [8, 7], [21, 16], [3, 2], [12, 7]]),
  meter: meter(4, 4),
  bpm: 43,
  up: 1,
  space: { seconds: 1.9, bright: 4300, before: 12, level: -10 },
  voices: {
    one: struck({ rings: [[1, 1, 1.9], [2.73, 0.26, 0.6], [5.3, 0.13, 0.26]], around: 380, beater: [1900, 4, 0.12], pair: 3, rough: 24, ring: false, release: 0.4, bright: 11, room: 0.32 }),
    two: struck({ rings: [[1, 1, 1.3], [1.52, 0.4, 0.8], [2.44, 0.22, 0.4], [3.9, 0.1, 0.2]], around: 360, beater: [800, 6, 0.12], pair: 2.1, rough: 20, ring: false, release: 0.35, bright: 10, room: 0.34 }),
    three: string({ at: 0.13, edge: 0.65, sustain: 1.2, gut: 0.2, stiff: 0.00018, body: [[430, 2, 0.6], [1100, 2, 0.4]], bright: 11, ring: true, room: 0.32 }),
    low: struck({ rings: [[1, 1, 1.7], [1.5, 0.3, 0.9], [2.03, 0.25, 0.7], [2.9, 0.1, 0.4]], around: 98.7, fixed: 98.7, beater: [340, 9, 0.12], drive: 0.4, room: 0.3 }),
    high: skin({ tune: 197.4, head: "loaded", t60: 0.24, drop: 1.2, edge: 0.45, slap: [1300, 5, 0.4], room: 0.24 }),
    dry: struck({ rings: [[1, 1, 0.12], [1.41, 0.7, 0.09], [2.2, 0.4, 0.05]], around: 1900, fixed: 1900, beater: [4200, 2, 0.3], room: 0.25 }),
    bed: air({ partials: [1, 0.25, 0.32, 0.06, 0.1], wide: 9, breath: 0.1, breathAt: [600, 1.2], body: [[260, 2, 0.6]], spread: 0.5, attack: 1.8, release: 2.2, bright: 6, room: 0.45 }),
    bass: struck({ rings: [[1, 1, 2.6], [2.01, 0.2, 1.2], [2.72, 0.14, 0.6]], around: 70, beater: [420, 9, 0.1], pair: 1.4, drive: 0.45, ring: false, release: 0.6, bright: 14, room: 0.25 }),
    pipe: air({ partials: [1, 0.08, 0.14, 0.03], wide: 6, breath: 0.34, breathAt: [1700, 1.2], body: [[600, 2, 0.4]], spread: 0.2, attack: 0.08, release: 0.4, glide: 0.15, vibrato: { rate: 4.6, cents: 16, after: 0.5 }, room: 0.6 }),
    glint: struck({ rings: [[1, 1, 0.9], [2.76, 0.3, 0.3], [5.4, 0.14, 0.12]], around: 1050, beater: [3300, 2, 0.12], pair: 3.6, rough: 26, bright: 11, room: 0.5 }),
    drop: wet(0.5, 0.25),
  },
  motifs: { call: "0:2 2:2 3:2 2:2 | 4:4 3:4", other: "4:2 3:2 1:2 3:2 | 2:4 .:4", reply: "3:2 2:2 1:2 2:2 | 0:8", mist: "3:6 4:2 | 2:8" },
  sections: { still: { chords: "[0,2,3] | [0,2,3] | [0,3,4] | [0,2,3]" }, wave: { chords: "[2,4,0] | [2,3,0] | [3,0,1] | [2,0,3]" }, seat: { chords: "[3,0,1] | [0,1,3]" } },
  forms: { title: "still seat", play: "still wave seat", slow: "still seat", quick: "wave seat still seat", problem: "still" },
  layers: {
    // One stroke closes every four rounds, and everything leans toward it.
    gong: { part: "figure", voice: "bass", in: EVERY, phrase: "0:32", vary: 0, steady: true, octave: -1, level: -17 },
    kettle: { part: "figure", voice: "bass", in: `title ${PLAYS}`, phrase: [".:4 3:4 .:4 2:4", ".:4 2:4 .:4 3:4", ".:4 3:8 0?:4"], vary: 0.3, level: -21 },
    mist: { part: "chords", voice: "bed", in: EVERY, count: 2, between: [130, 290], level: -28, arc: "7687" },
    // The core: a tune so slow that it is a floor.
    core: { part: "figure", voice: "two", in: PLAYS, phrase: ["0:4 2:4 3:4 2:4", "4:4 3:4 2:4 1:4", "3:4 2:4 4:4 0:4"], vary: 0.3, level: -25, arc: "78786" },
    // Two hands at half a step: where one rests the other strikes. Alone neither is a tune.
    left: { part: "figure", voice: "glint", in: PLAYS, phrase: ["/0.5 0 . 2 0 . 2 . 3 0 . 2 . 3 . 2 .", "/0.5 2 . 3 2 . 3 . 4 2 . 3 . 4 . 3 ."], vary: 0.35, level: -34, over: { intensity: 0.22 }, pan: -0.35, arc: "78.678" },
    right: { part: "figure", voice: "glint", in: PLAYS, phrase: ["/0.5 . 3 . . 4 . 3 . . 3 . 4 . 3 . 4", "/0.5 . 4 . . 5 . 4 . . 4 . 5 . 4 . 5"], vary: 0.35, level: -34, over: { intensity: 0.22 }, pan: 0.35, arc: "78.678" },
    flute: { part: "line", voice: "pipe", in: PLAYS, plan: "mist ... .. | ~mist+1 .... . | mist-1 ... ...", octave: 1, level: -30, fit: "free", pan: -0.1, under: WHILE_BARE },
    tune: { part: "line", voice: "one", in: "title", plan: "call .. other . | reply .. ~call .. ", octave: 1, level: -16 },
    // The small one leads the large: each note twice, and early.
    leader: { part: "double", of: "tune", voice: "glint", in: "title", twice: true, octave: 1, level: -27, pan: 0.2 },
  },
  grounds: [
    { groove: { id: "bed-kettle", name: "Kettles", origin: "ours, after how a gong cycle is counted", time: "4/4", beats: 4, div: 2, bpm: 86, lanes: [{ role: "gong", key: true, hits: [90, 0, 0, 0, 0, 0, 0, 0] }, { role: "hand", key: false, hits: [0, 0, 64, 0, 70, 0, 60, 74] }, { role: "clack", key: false, hits: [0, 58, 0, 58, 0, 58, 0, 58] }] }, low: "gong", high: "hand", dry: "clack" },
    { groove: malfuf, low: "doumbek", high: "doumbek-tek" },
  ],
})

export const MONSOON = bed({
  id: "bed-monsoon",
  title: "Five Beds: Monsoon",
  about: "Seven steps to the round, three and two and two. The five notes of raga Hamsadhwani in their ratios over a string drone: glad ones, with a leading note that leans home.",
  tonic: 147.3,
  scale: ratios("Hamsadhwani, in ratios", [[1, 1], [9, 8], [5, 4], [3, 2], [15, 8]]),
  meter: meter(3, 2, 2),
  bpm: 64,
  up: 1,
  space: { seconds: 1.3, bright: 4800, before: 9, level: -11 },
  voices: {
    one: string({ at: 0.11, edge: 0.6, sustain: 1.9, gut: 0.25, stiff: 0.00006, body: [[240, 3, 0.7], [620, 2, 0.5]], buzz: 0.4, bright: 13, ring: false, release: 0.35, room: 0.25 }),
    two: air({ partials: [1, 0.22, 0.14, 0.05], wide: 4, breath: 0.3, breathAt: [1900, 1.3], body: [[680, 2, 0.5]], spread: 0.15, attack: 0.03, release: 0.25, room: 0.42 }),
    three: string({ at: 0.06, edge: 0.8, sustain: 1, gut: 0.1, stiff: 0.00022, body: [[700, 2, 0.6], [1700, 2, 0.4]], bright: 12, ring: true, room: 0.34 }),
    low: skin({ tune: 73.65, head: "loaded", t60: 0.5, drop: 4, edge: 0.12, slap: [420, 8, 0.2], room: 0.14 }),
    high: skin({ tune: 294.6, head: "loaded", t60: 0.4, drop: 0.3, edge: 0.65, slap: [2300, 3, 0.4], room: 0.2 }),
    dry: shaken({ at: 6900, q: 3, long: 0.12, seeds: 9, room: 0.24 }),
    bed: string({ at: 0.09, edge: 0.5, sustain: 4, gut: 0.2, stiff: 0.00002, body: [[200, 3, 0.7]], buzz: 0.6, bright: 14, ring: true, room: 0.3 }),
    bass: string({ at: 0.28, edge: 0.3, sustain: 1.8, gut: 0.7, stiff: 0.00003, body: [[140, 3, 0.8], [330, 2, 0.5]], buzz: 0.2, ring: false, release: 0.3, bright: 12, room: 0.14 }),
    pipe: air({ partials: [1, 0.3, 0.1, 0.05], wide: 5, breath: 0.24, breathAt: [2000, 1.4], body: [[560, 2, 0.5]], spread: 0.2, attack: 0.06, release: 0.35, glide: 0.18, vibrato: { rate: 5, cents: 18, after: 0.45 }, room: 0.55 }),
    glint: struck({ rings: [[1, 1, 0.8], [2.4, 0.34, 0.3], [4.6, 0.14, 0.12]], around: 1180, beater: [3900, 2, 0.1], bright: 10, room: 0.45 }),
    drop: wet(0.9, 0.55),
  },
  motifs: { call: "2:3 3:2 4:2 | 5:3 3:4", other: "0:1 1:1 2:1 3:2 2:2 | 1:3 .:4", reply: "4:3 3:2 1:2 | 0:7", glide: "4:2 3~:5 | 1:3 0~:4", long: "0:5 1:2 | 2:7 | 4:5 3:2 | 2:7", rise: "3:7 | 4:3 5:4 | 5:7 | 3:7" },
  sections: { alap: { chords: "[0,3] | [0,3] | [0,2,3] | [0,3]" }, gat: { chords: "[0,3] | [0,2,3] | [3,0] | [0,3]" }, rain: { chords: "[3,0] | [3,1] | [0,3] | [3,0,1]" } },
  forms: { title: "alap gat", play: "alap gat gat rain gat rain", slow: "alap gat alap rain", quick: "gat rain rain", problem: "alap" },
  drums: "gat rain",
  layers: {
    // Four strings, one after another, all day long, and never on the beat's own corners.
    strings: { part: "figure", voice: "bed", in: EVERY, phrase: "/1.75 -2 0 0 -5", vary: 0, steady: true, level: -26 },
    // Before the drum there is only the first of each round, so that the light still has a floor.
    sam: { part: "groove", groove: { id: "bed-sam", name: "The first of seven", origin: "ours", time: "7/8", beats: 7, div: 1, bpm: 192, lanes: [{ role: "sam", key: true, hits: [80, 0, 0, 0, 0, 0, 0] }] }, in: PLAYS, sections: "alap", kit: { sam: { voice: "low" } }, fills: false, level: -23 },
    flute: { part: "line", voice: "pipe", in: `title ${PLAYS}`, sections: "alap", plan: "long rise | ~long+1 . rise-1", octave: 1, level: -24, fit: "free", under: WHILE_BARE },
    // Under the thinking the low string is touched now and then, never twice the same way.
    low: { part: "figure", voice: "bass", in: PLAYS, sections: "alap", phrase: ["0:7", ".:3 3:4", "0:4 2?:3", ".:5 -2:2", "0:2 .:3 0?:2", ".:2 0:2 2?:3", "0:1 .:4 1:2"], vary: 0.95, octave: -1, level: -25 },
    reply: { part: "line", voice: "pipe", in: PLAYS, sections: "gat", plan: ".. glide ... | reply .. . glide", octave: 1, level: -28, pan: -0.15, under: WHILE_BARE },
    // When the child sings the flute goes down, and thinks on by itself.
    under: { part: "figure", voice: "two", in: PLAYS, phrase: ["4:5 3:2", ".:3 2:4", "1:2 0:5", "0:7", ".:5 3?:2"], vary: 0.6, level: -33, over: ONCE_FULL, pan: -0.15 },
    lute: { part: "figure", voice: "bass", in: `title ${PLAYS}`, sections: "gat rain", phrase: ["c0:3 .:2 c1?:2", "c0:3 c1?:4", "c0:2 .:3 c0?:2", "c0:5 c0?:2", "c0:2 .:1 c1:2 c0:2", "c0:3 .:3 c1?:1", "c0:1 .:2 c1:1 .:1 c0:1 c1?:1", "c0:3 c0?:1 .:1 c-1:2"], vary: 0.95, bass: true, octave: -1, level: -18 },
    // The high strings struck again and again, three two two, as it pours.
    pour: { part: "figure", voice: "glint", in: PLAYS, sections: "rain", phrase: ["0! 0? 0? 3 0? 3 0?", "0! 0? 3? 0 0? 4 0?", "3! 0? 0? 0 0? 3 0?", "0! 0? 0? 4 0? 0 3?"], vary: 0.6, octave: 2, level: -31, pan: 0.2 },
    tune: { part: "line", voice: "one", in: "title", sections: "gat", plan: "call . reply . | other . ~call .", octave: 1, level: -16 },
    drops: { part: "drops", voice: "drop", in: EVERY, every: 7, grid: 1, notes: "5 7 8", octave: 1, level: -31, pan: -0.25, arc: "7686.68" },
  },
  grounds: [
    { groove: rupak, low: "tabla-bass", high: "tabla" },
    { groove: { id: "bed-rain", name: "Rain on a tin roof", origin: "ours", time: "7/8", beats: 7, div: 1, bpm: 192, lanes: [{ role: "thud", key: true, hits: [90, 0, 0, 78, 0, 82, 0] }, { role: "pat", key: false, hits: [0, 0, 66, 0, 70, 0, 74] }, { role: "rain", key: false, hits: [44, 60, 44, 60, 44, 60, 52] }] }, low: "thud", high: "pat", dry: "rain" },
  ],
})

export const LANTERNS = bed({
  id: "bed-lanterns",
  title: "Five Beds: Lanterns",
  about: "An evening bed. Five notes of maqam Bayati in their own cents: the highest stands between the cracks of a piano, and home is warmer for it. Lute, zither, reed, a goblet drum.",
  tonic: 160.9,
  scale: asWritten(maqamBayati),
  meter: meter(2, 2, 2, 2),
  bpm: 100,
  up: 1,
  space: { seconds: 1.2, bright: 5000, before: 8, level: -11 },
  voices: {
    one: string({ at: 0.18, edge: 0.55, sustain: 1.3, gut: 0.75, stiff: 0.00006, body: [[150, 3, 0.7], [340, 3, 0.7], [720, 2, 0.4]], ring: false, release: 0.25, bright: 14, room: 0.2 }),
    two: string({ at: 0.08, edge: 0.8, sustain: 1.5, gut: 0.25, stiff: 0.00014, body: [[520, 2, 0.7], [1350, 3, 0.4]], ring: true, bright: 11, room: 0.34 }),
    three: air({ partials: [1, 0.45, 0.6, 0.35, 0.3, 0.16, 0.1], wide: 8, breath: 0.16, breathAt: [2100, 1.2], body: [[620, 3, 0.6], [1400, 3, 0.6]], spread: 0.2, attack: 0.03, release: 0.18, bright: 9, room: 0.36 }),
    low: skin({ tune: 80.45, head: "plain", t60: 0.38, drop: 2.4, edge: 0.1, slap: [500, 6, 0.25], room: 0.14 }),
    high: skin({ tune: 482.7, head: "plain", t60: 0.12, drop: 0.6, edge: 0.85, slap: [2900, 4, 0.6], room: 0.22 }),
    dry: shaken({ at: 7600, q: 2.2, long: 0.09, seeds: 14, room: 0.22 }),
    bed: air({ partials: [1, 0.55, 0.4, 0.3, 0.18, 0.12], wide: 10, breath: 0.08, breathAt: [850, 1.2], body: [[240, 3, 0.7], [620, 2, 0.4]], spread: 0.4, attack: 1, release: 1.3, bright: 8, room: 0.3 }),
    bass: string({ at: 0.3, edge: 0.3, sustain: 1.2, gut: 0.9, stiff: 0.00004, body: [[110, 3, 0.8], [250, 2, 0.6]], ring: false, release: 0.18, bright: 13, room: 0.1 }),
    pipe: air({ partials: [1, 0.2, 0.3, 0.1, 0.08], wide: 6, breath: 0.4, breathAt: [2500, 1.1], body: [[740, 2, 0.5]], spread: 0.2, attack: 0.06, release: 0.3, glide: 0.14, vibrato: { rate: 5.4, cents: 20, after: 0.4 }, room: 0.5 }),
    glint: struck({ rings: [[1, 1, 0.6], [2.6, 0.28, 0.2], [4.9, 0.1, 0.08]], around: 1290, beater: [4100, 2, 0.12], bright: 10, room: 0.42 }),
    drop: wet(0.6, 0.3),
  },
  motifs: { call: "0:2 1:1 2:1 3:4 | 2:2 1:2 0:4", other: "4:3 3:1 2:2 3:2 | 1:4 .:4", reply: "3:1 2:1 1:2 2:1 1:1 0:2 | 0:8", verse: "3:3 4:1 3:2 2:2 | 3:6 .:2", turn: "5:2 4:1 3:1 4:4 | 3:2 2:2 1:4", refrain: "0:1 2:1 3:2 2:1 1:1 0:2" },
  sections: { verse: { chords: "[0,3] | [0,3] | [0,4] | [0,3]" }, refrain: { chords: "[0,3] | [0,3]" }, high: { chords: "[3,6] | [3,0] | [6,3] | [3,0]" }, lamp: { chords: "[3,0] | [6,3] | [4,0] | [0,3]" } },
  forms: { title: "verse refrain", play: "verse refrain high refrain lamp refrain", slow: "verse refrain high refrain", quick: "refrain high refrain lamp", problem: "verse" },
  layers: {
    drone: { part: "chords", voice: "bed", in: EVERY, count: 2, between: [112, 257], level: -27 },
    // The lute carries the ground alone: a turn that is busy where the drum rests.
    lute: { part: "figure", voice: "bass", in: `title ${PLAYS} problem`, phrase: ["c0:1 .:1 c1:1 c0:1 .:1 c1:1 c2?:1 .:1", "c0:2 c1:1 c2:1 c1:2 c0:2", "c0:1 c0?:1 .:1 c1:1 c2:2 c1:2", "c0:3 c1:1 .:1 c2:1 c1:1 c0:1", "c0:1 .:2 c0:1 c1:1 c2:1 c1?:1 c0?:1", "c0:1 c1?:1 c2:1 .:1 c1:1 c0:1 .:1 c-1?:1", "c0:2 .:1 c2:1 c1:1 .:1 c0:1 c1?:1"], vary: 0.95, octave: -1, level: -20 },
    // One tune in the verses, told by two: the reed says it, and the zither says it after its own fashion, a little behind.
    reed: { part: "line", voice: "pipe", in: PLAYS, sections: "verse high lamp", plan: "verse . . | turn . . | ~verse+1 . . | reply . .", octave: 0, level: -26, fit: "free", pan: -0.2, under: WHILE_BARE },
    zither: { part: "double", of: "reed", voice: "two", in: PLAYS, sections: "verse high lamp", after: 0.5, twice: true, level: -32, pan: 0.25, under: WHILE_BARE },
    // And the refrain, always itself: the lamps are lit again.
    refrain: { part: "line", voice: "glint", in: PLAYS, sections: "refrain", plan: "refrain ~refrain | refrain refrain%+5 | refrain-1 refrain", octave: 2, level: -30, under: WHILE_BARE },
    // What is left of the reed when the child sings: the glow of it, low down.
    ember: { part: "figure", voice: "three", in: PLAYS, phrase: ["0:6 .:2", "-1:3 0:5", ".:4 1?:2 0:2", "0:3 .:2 -2:3", "2:4 1:2 0:2"], vary: 0.6, level: -32, over: ONCE_FULL, pan: -0.2 },
    // Moths at the lamps.
    moths: { part: "drops", voice: "glint", in: `title ${PLAYS}`, every: 9, grid: 1, notes: "8 10 9 13 12", octave: 1, level: -35, pan: 0.3, arc: "6786" },
    tune: { part: "line", voice: "one", in: "title", plan: "call . other . | reply .. ~call .", octave: 1, level: -16 },
  },
  grounds: [
    { groove: lantern, low: "doumbek", high: "doumbek-tek" },
    { groove: { id: "bed-moths", name: "Moths", origin: "ours", time: "8/8", beats: 8, div: 1, bpm: 200, lanes: [{ role: "thud", key: true, hits: [94, 0, 0, 80, 0, 0, 84, 0] }, { role: "pat", key: false, hits: [0, 0, 60, 0, 0, 72, 0, 64] }, { role: "wing", key: false, hits: [40, 58, 40, 58, 40, 58, 40, 58] }] }, low: "thud", high: "pat", dry: "wing" },
  ],
})

export const CAVE = bed({
  id: "bed-cave",
  trim: 8.5,
  title: "Five Beds: Echo Cave",
  about: "Six steps to the round, far underground. Harmonics 6 to 11 of one string over their own ground, on glass, stone and a singing pipe: the notes a cave would choose.",
  tonic: 118.9,
  scale: harmonics(6),
  meter: meter(3, 3),
  bpm: 60,
  up: 1,
  space: { seconds: 2.6, bright: 3600, before: 18, level: -8 },
  voices: {
    one: fm({ pairs: [{ carrier: 1, by: 3, bent: 0.5, settles: 0.12, level: 1, t60: 1.5 }, { carrier: 2, by: 5, bent: 0.3, settles: 0.06, level: 0.2, t60: 0.6 }], bright: 12, room: 0.45 }),
    two: struck({ rings: [[1, 1, 0.5], [2.2, 0.3, 0.2], [4.1, 0.14, 0.08]], around: 330, beater: [1500, 5, 0.22], body: [[500, 2, 0.4]], bright: 13, room: 0.45 }),
    three: air({ partials: [1, 0.7, 0.2, 0.3, 0.08], wide: 7, breath: 0.1, breathAt: [900, 1.2], body: [[480, 3, 0.7], [1000, 2, 0.5]], spread: 0.3, attack: 0.05, release: 0.35, bright: 8, room: 0.5 }),
    low: skin({ tune: 59.45, head: "plain", t60: 0.7, drop: 5, edge: 0.1, slap: [300, 10, 0.2], room: 0.35 }),
    high: struck({ rings: [[1, 1, 0.14], [1.7, 0.6, 0.1], [2.9, 0.3, 0.05]], around: 713.4, fixed: 713.4, beater: [2200, 3, 0.3], room: 0.45 }),
    dry: drip({ t60: 0.09, rise: 0.4, splash: 0.7, room: 0.5 }),
    bed: air({ partials: [1, 0.5, 0.34, 0.24, 0.16, 0.12, 0.08], wide: 6, breath: 0.08, breathAt: [500, 1.2], body: [[180, 3, 0.8], [420, 2, 0.4]], spread: 0.5, attack: 1.6, release: 2.4, bright: 9, room: 0.5 }),
    bass: air({ partials: [1, 0.6, 0.4, 0.2, 0.1], wide: 4, breath: 0.05, breathAt: [300, 1.2], body: [[120, 3, 0.8]], spread: 0.1, attack: 0.06, release: 0.4, bright: 10, room: 0.3 }),
    pipe: air({ partials: [1, 0.1, 0.06, 0.03], wide: 4, breath: 0.3, breathAt: [2600, 1.6], body: [[900, 2, 0.4]], spread: 0.2, attack: 0.07, release: 0.5, glide: 0.2, vibrato: { rate: 4.2, cents: 9, after: 0.5 }, room: 0.7 }),
    glint: struck({ rings: [[1, 1, 1.2], [2.71, 0.16, 0.4], [5.1, 0.05, 0.12]], around: 980, beater: [2900, 2, 0.06], bright: 9, room: 0.6 }),
    drop: wet(1.1, 0.5),
  },
  motifs: { call: "0:2 2:1 4:3 | 3:2 2:4", other: "4:1 3:1 2:1 1:3 | 2:3 .:3", reply: "3:2 1:1 2:3 | 0:6", hoo: "4:1 2:2 .:3", low: "2:1 0:3 .:2", asks: "2:1 3:1 5:2 .:2" },
  sections: { mouth: { chords: "[0,2,4] | [0,2,3] | [0,3,4] | [0,2,4]" }, deep: { chords: "[0,4] | [0,4] | [2,4,0] | [0,4]" }, still: { chords: "[0,2] | [0,2] | [0,3]" } },
  forms: { title: "mouth deep", play: "mouth deep still deep", slow: "deep still", quick: "mouth deep mouth still", problem: "still" },
  layers: {
    // The cave breathes: in for five, and out.
    breath: { part: "chords", voice: "bed", in: EVERY, count: 2, between: [84, 190], rhythm: "0:5 .:1", level: -24 },
    // Something large, a long way under, that turns over now and then.
    under: { part: "figure", voice: "bass", in: `title ${PLAYS}`, phrase: ["0:9 .:15", "0:6 .:6 -1:6 .:12", ".:3 1:6 .:9 0:6", "0:12 -2?:6 .:6"], vary: 0.45, octave: -1, level: -21 },
    // A call; and it comes back from the near wall, and from the far one; and then nobody says anything.
    call: { part: "line", voice: "pipe", in: PLAYS, plan: "hoo ... .. | asks .... . | low ... ..", octave: 1, level: -24, fit: "free", under: WHILE_BARE },
    near: { part: "double", of: "call", voice: "pipe", in: PLAYS, after: 3, level: -30, pan: -0.45, under: WHILE_BARE },
    distant: { part: "double", of: "call", voice: "glint", in: PLAYS, after: 7, level: -35, pan: 0.45, under: WHILE_BARE },
    // Under a full bed the call is a murmur, and it comes back all the same.
    murmur: { part: "figure", voice: "three", in: PLAYS, phrase: ["4:1 2:2 .:9", "2:2 0:4 .:6", ".:6 1:2 0:3 .:1", "0:3 -1:3 .:6"], vary: 0.4, level: -33, over: ONCE_FULL, pan: -0.3 },
    back: { part: "double", of: "murmur", voice: "pipe", in: PLAYS, after: 5, level: -37, over: ONCE_FULL, pan: 0.4 },
    drips: { part: "drops", voice: "drop", in: EVERY, every: 5, grid: 1, notes: "5 8 6 9", octave: 1, level: -28, pan: 0.3 },
    tune: { part: "line", voice: "one", in: "title", plan: "call .. other .. | reply ... ~call ..", octave: 1, level: -16 },
  },
  grounds: [
    { groove: gnawa, low: "djembe", high: "djembe-slap", dry: "castanets" },
    { groove: dadra, low: "tabla-bass", high: "tabla" },
  ],
})

export const ALL: readonly BedScore[] = [MEADOW, BRONZE, MONSOON, LANTERNS, CAVE]
export const SCORE = MEADOW
