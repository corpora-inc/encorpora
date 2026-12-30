// Paper Road: a paper fox running, and the road is folded as it goes. The tune
// leaps up, falls over the wide gap in the scale (from its seventh to its
// fourth) and turns back: a crease. Every land folds it another way.
//
// The scale is Okinawa's, in pure fifths (1/1 81/64 4/3 3/2 243/128): two wide
// thirds, two steps as narrow as a sheet's edge. What is taken from there is
// how the music works, no song of it: a three-stringed lute that never stops
// picking, tuned in fourths and fifths, so the harmony is open strings and
// every third is in the tune; a flute that plays the same line in its own way;
// three slats of wood in one hand, off the beat. The tunes are new.
//
// That is the Meadow, and home. Each of the other seven lands is a sheet of
// its own: a system, a home note, a leading instrument, a ground and a
// tune that no other has, so that a child knows where they are with their eyes
// shut. What goes through them all is the crease on every eighth beat.
//
//   0 Meadow          ryukyu            1/1  lute, barrel and slats, a zither in ten
//   1 Lantern Lane    miyako-bushi      9/8  zither alone in a street, the watchman's two clacks
//   2 Folded Sea      yo                3/4  flute, long pulls on a low lute, a swell
//   3 Snowfold Peaks  hirajoshi         4/3  bamboo and beads, no drum
//   4 Starfold Night  harmonics 8 to 15 2/3  tines that turn in six and in ten, a slow heart
//   5 Cherry Canyon   after harmonics, a third between major and minor   5/6  thumb keys, a dance in three, three and two
//   6 Coral Deep      just slendro      8/9  two rows of bells, each in the other's gaps, and a gong
//   7 Cloud Kingdom   Lydian, Vallotti  5/4  two flutes, one a bar behind; a skip in twelve
//
// The pace is the road's, not the land's: 120 beats a minute at a walk, and a
// fifth quicker at full speed, so that it never falls while the fox runs
// faster. A quiet land takes that beat in long notes, and more of them come in
// with the speed. Folding, and each folded shape, keep the land's own scale.
//
// At danger the closest two steps are rubbed; nothing gets louder.
//
// For Foldfox, in place of its sound.ts. States (`report`):
//   title                    to("title")
//   lesson, fold             to("fold-" + land): the world holds its breath
//   calm, rising, danger     the land's own state (below), with
//                            set({ intensity: speed 0..1, danger: tension, progress: metres in this land / 400 })
//   flight, boat, hopper     to("flight-" + land), "boat-", "hopper-"; then the land again. The wind of flying(on) is in "flight"
//   loss                     cue("crash"); it goes to "loss", then "problem"
//   choice, end              to("problem"), as when a problem is open
//   countdown                to("problem") with sound("count", { degree: 3 - left }), and to(land) at the last
//   win                      cue("win"), once through, then "results"
//   results, shelf           to("results"), to("shelf")
// Lands (`setLand`), in order: "meadow", "lantern", "sea", "snow", "stars", "canyon", "coral", "cloud". biome() is cue("gate"), then to(land).
// Moves:
//   jump(lift)   sound("jump", { degree }): the next note of the land's own tune, so that jumps play it; lift adds to it. land(hard)  sound("land", { weight: hard ? 1 : 0.4 })
//   slide        sound("slide")                              lane(dir)   sound("lane", { degree: dir < 0 ? 0 : 2, pan: dir * 0.4 })
//   star(streak) sound("star", { degree: starStep(streak) }); each tenth, also sound("ten", { degree: starStep(streak) })
//   crease(step) sound("fold", { degree: step * 2 })         folded(form) cue("plane"), cue("boat"), cue("hopper")
//   sheet        cue("sheet")                                wobble      sound("wobble")
//   smash        sound("smash", { degree: 0..3 })            boing       sound("boing", { degree: 0..3 })
//   near         sound("near", { degree: 0..3 })             bump        sound("bump")
//   warn(left)   sound("warn", { degree: 4 - left * 2 })     powerEnd    sound("powerEnd", { degree: 0..2 })
//   power, pal, guard, mission, rank, unlock, gift           the cues of those names
//   gentle       sound("gentle", { degree: 0..2 })           teach(up)   sound(up ? "teachUp" : "teachDown")
//   click        sound("tap")

import { lydian } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { type Scale, tuned, VALLOTTI } from "../tuning.ts"
import { air, fm, shaken, skin, string, struck } from "../voices.ts"
import { hirajoshi, mbira, miyakoBushi, overtone, ryukyu, shift, slendro, yo } from "../world.ts"

type Land = "meadow" | "lantern" | "sea" | "snow" | "stars" | "canyon" | "coral" | "cloud"
type Shape = "fold" | "flight" | "boat" | "hopper"
type Ground = Of & { readonly fade: number; readonly tempo?: number; readonly land?: "beat" }
type Of = { readonly scale: Scale; readonly shift: number; readonly form: string }

/** Each land's scale, home note, and the grounds its harmony stands on. */
const LAND: Readonly<Record<Land, Of>> = {
  meadow: { scale: ryukyu, shift: 0, form: "meadow meadow ridge meadow lane" },
  lantern: { scale: miyakoBushi, shift: shift(9, 8), form: "street street alley street" },
  sea: { scale: yo, shift: shift(3, 4), form: "swell swell deep" },
  snow: { scale: hirajoshi, shift: shift(4, 3), form: "ice thaw ice ice thaw" },
  stars: { scale: overtone, shift: shift(2, 3), form: "night far night far far" },
  canyon: { scale: mbira, shift: shift(5, 6), form: "feast feast round feast round" },
  coral: { scale: slendro, shift: shift(8, 9), form: "reef trench reef" },
  cloud: { scale: tuned(lydian, VALLOTTI), shift: shift(5, 4), form: "high higher high high higher" },
}
const NAMES = Object.keys(LAND) as readonly Land[]
const LANDS = NAMES.join(" ")
/** A folded shape's state in every land: "boat-sea". */
const every = (shape: Shape) => NAMES.map((land) => `${shape}-${land}`).join(" ")
const FOLD = every("fold")
const FLIGHT = every("flight")
const BOAT = every("boat")
const HOPPER = every("hopper")
const RUN = `${LANDS} ${BOAT} ${HOPPER}`

const land = (name: Land, fade: number): Ground => ({ ...LAND[name], fade })
/** The shapes take the scale, the home note and the harmony of the land they are folded in. */
const inEvery = <S extends Shape>(shape: S, how: Pick<Ground, "tempo" | "fade">): Record<`${S}-${Land}`, Ground> =>
  Object.fromEntries(NAMES.map((name) => [`${shape}-${name}`, { ...LAND[name], ...how, land: "beat" }])) as Record<`${S}-${Land}`, Ground>

export const SCORE = defineScore({
  id: "paper-road",
  title: "Paper Road",
  about: "A paper fox on the run through eight lands, each with a tuning, a pace, a tune and players of its own. At home the five steps of Okinawa in pure fifths, a picked lute over open strings, wooden clappers; and everywhere paper: brushed, creased, and folded on the beat.",
  tonic: 252,
  scale: ryukyu,
  pure: false,
  meter: meter(4, 4, 4, 4),
  bpm: 120,
  feel: { swing: 0.53, human: 4 },
  rush: 0.2,
  space: { seconds: 0.9, bright: 6800, before: 5, level: -11, echo: { steps: 3, back: 0.26, bright: 3400, level: -13 } },
  trim: 11.5,

  voices: {
    lute: string({ at: 0.13, edge: 0.66, sustain: 0.95, gut: 0.85, stiff: 0.00009, body: [[310, 3, 1], [760, 3, 0.7], [1650, 2, 0.4]], bright: 15, ring: false, release: 0.14, room: 0.2 }),
    damped: string({ at: 0.09, edge: 0.45, sustain: 0.22, gut: 1.2, stiff: 0.00009, body: [[330, 3, 1], [820, 3, 0.6]], bright: 9, ring: true, room: 0.12 }),
    zither: string({ at: 0.21, edge: 0.82, sustain: 2.3, gut: 0.28, stiff: 0.0002, body: [[270, 2, 0.6], [1150, 2, 0.35]], bright: 17, ring: true, room: 0.35, echo: 0.3 }),
    bass: struck({ rings: [[1, 1, 0.9], [2, 0.66, 0.62], [3, 0.44, 0.4], [4.02, 0.24, 0.24], [5.05, 0.1, 0.14]], around: 95, beater: [820, 4, 0.12], drive: 0.55, ring: false, release: 0.1, bright: 15, room: 0.06 }),
    bamboo: struck({ rings: [[1, 1, 0.36], [2.78, 0.3, 0.12], [5.32, 0.15, 0.05]], around: 520, beater: [2100, 2.5, 0.2], rough: 26, body: [[690, 2, 0.6]], bright: 10, room: 0.24, echo: 0.2 }),
    flute: air({ partials: [1, 0.44, 0.17, 0.1, 0.03], wide: 6, breath: 0.3, breathAt: [3300, 1.2], body: [[1100, 2, 0.4]], spread: 0.2, attack: 0.05, release: 0.16, glide: 0.09, vibrato: { rate: 5.6, cents: 17, after: 0.4 }, room: 0.45, echo: 0.35 }),
    sheet: air({ partials: [1, 0.24, 0.5, 0.14, 0.3, 0.09, 0.16, 0.05, 0.08], wide: 15, breath: 0.24, breathAt: [4200, 1.2], body: [[640, 3, 0.6]], spread: 0.55, attack: 0.7, release: 1.1, bright: 9, room: 0.35 }),
    wind: air({ partials: [], wide: 0, breath: 1, breathAt: [1300, 1.5], body: [], spread: 1, attack: 0.9, release: 0.9, room: 0.1 }),
    whisk: air({ partials: [], wide: 0, breath: 1, breathAt: [2600, 0.9], body: [], spread: 0.7, attack: 0.02, release: 0.13, room: 0.12 }),
    barrel: skin({ tune: 94.5, head: "plain", t60: 0.42, drop: 5, edge: 0.2, slap: [1000, 5, 0.55], room: 0.1 }),
    hand: skin({ tune: 336, head: "plain", t60: 0.17, drop: 1.4, edge: 0.72, slap: [2300, 4, 0.5], room: 0.16 }),
    slats: struck({ rings: [[1, 1, 0.07], [2.43, 0.55, 0.045], [4.2, 0.3, 0.025]], around: 1008, fixed: 1008, beater: [3000, 2, 0.32], room: 0.2 }),
    brush: shaken({ at: 5400, q: 0.8, long: 0.09, seeds: 40, room: 0.08 }),
    // The signature: a sheet creased. A crackle too short to be a hiss.
    crease: shaken({ at: 3300, q: 1.1, long: 0.032, seeds: 13, room: 0.22 }),
    crumple: shaken({ at: 2500, q: 1.7, long: 0.42, seeds: 30, room: 0.2 }),
    // The lands' own: tines for the night, thumb keys with a rattle for the canyon, bells for the deep.
    tine: fm({ pairs: [{ carrier: 1, by: 4, bent: 0.9, settles: 0.12, level: 1, t60: 1.5 }, { carrier: 2, by: 7, bent: 0.4, settles: 0.06, level: 0.14, t60: 0.6 }], bright: 13, room: 0.55, echo: 0.45 }),
    thumb: struck({ rings: [[1, 1, 0.42], [5.4, 0.16, 0.08], [10.3, 0.06, 0.03]], around: 420, beater: [1700, 3, 0.16], rough: 18, body: [[380, 3, 0.8]], bright: 11, room: 0.14 }),
    bell: struck({ rings: [[1, 1, 1], [2.76, 0.36, 0.55], [5.4, 0.14, 0.3]], around: 440, beater: [3300, 3, 0.06], pair: 1.9, rough: 8, bright: 12, room: 0.45, echo: 0.2 }),
    bead: struck({ rings: [[1, 1, 0.7], [2.71, 0.2, 0.26], [5.15, 0.12, 0.12]], around: 900, beater: [4600, 2, 0.1], pair: 1.3, rough: 12, bright: 12, room: 0.4, echo: 0.3 }),
  },

  motifs: {
    // The crease: up, over the gap, and back.
    call: "3!:3 5:1 4:2 2:2 3:3 .:1 1:4 | 2:2 1:1 2:1 3:3 0:5 .:4",
    path: "0:2 1:2 2:2 3:2 4:3 5:1 3:4 | 2:3 1:1 2:2 3:2 1:4 .:4",
    home: "6:3 5:1 4:2 3:2 5:4 .:4 | 3:2 2:2 1:3 2:1 0:6 .:2",
    glint: "8:2 7:1 8:1 5:12",
    // Lantern Lane: one note called along the street.
    lamp: "5:2 5:2 4:2 5:2 7:4 6:2 5:2 | 4:3 3:1 2:2 3:2 4:4 .:4",
    wick: "3:4 4:2 5:2 3:3 2:1 1:4 | 2:4 1:2 .:2 0:8",
    // The sea: long pulls.
    oar: "0:6 3~:2 2:6 1:2 | 2:4 3:4 1:8",
    gull: "7*:3 6~:1 5:4 8:6 7~:2 | 6:4 5:4 3~:8",
    // Snow: single flakes, with air between.
    flake: "8:2 .:1 7:2 .:3 5:2 .:6 | 6:2 .:1 5:2 .:3 3:2 .:6 | 4:4 5:4 3:4 .:4 | 2:4 3:4 1:8",
    drift: "1:4 2:4 4:6 3:2 | 2:4 1:4 0:8",
    // The night: a wide fall down one string's harmonics, and a long look.
    orbit: "8:12 6:4 | 6:4 4:12 | 5:8 4:8 | 2:16",
    comet: "4:4 6:4 9:8 | 8:16 | 7:8 6:8 | 4:16",
    // The canyon: three, three and two.
    whirl: "4:2 2:1 4:3 7:2 6:1 4:3 2:2 3:2 | 4:3 3:3 2:2 0:4 .:4",
    stamp: "0:3 0:3 4:2 3:3 2:3 .:2 | 6:3 4:3 3:2 2:2 1:2 0:4",
    // The deep: fronds that lean and come back.
    frond: "4:6 3:2 4:8 | 5:8 3:8 | 2:6 3:2 1:8 | 0:16",
    fish: "7:4 5:4 7:8 | 8:12 .:4 | 5:4 4:4 3:8 | 2:16",
    // The clouds: a skip, and a hang in the air on the raised fourth.
    float: "4:6 3:2 4:4 7:4 | 6:6 4:2 3:8",
    skip: "0:3 2:1 4:3 6:1 8:8 | 7:3 6:1 4:4 2:8",
  },
  sections: {
    meadow: { chords: "[0,3] | [0,3] | [2,5] | [0,1,3] | [0,3] | [1,3,4] | [2,5] | [3,5,7]" },
    ridge: { chords: "[2,5] | [2,5,6] | [1,4] | [0,1,3] | [2,5] | [3,5,7] | [1,3,4] | [3,5,7]" },
    lane: { chords: "[1,3,4] | [1,3,4] | [2,5,6] | [0,3] | [1,3,4] | [2,5] | [3,5,7] | [0,1,3]" },
    tide: { chords: "[2,5] | [2,5] | [0,3] | [0,3] | [2,5,6] | [1,4] | [3,5,7] | [0,3]" },
    // Each land's own ground, in its own steps: wherever two are three to two apart, there it stands.
    street: { chords: "[0,3] | [0,3] | [1,4] | [0,3] | [2,5] | [2,5] | [1,4,6] | [0,3,5]" },
    alley: { chords: "[2,5] | [1,4] | [2,5,7] | [0,3] | [1,4] | [1,4,6] | [2,5] | [3,5,8]" },
    swell: { chords: "[2,5] | [2,5] | [0,3] | [0,3] | [1,4] | [1,4] | [2,5,7] | [0,3]" },
    deep: { chords: "[1,4] | [2,5] | [1,4,6] | [0,3] | [2,5] | [1,4] | [0,3,5] | [0,3]" },
    ice: { chords: "[0,3] | [0,3] | [4,7] | [4,7] | [1,3] | [0,3,5] | [2,4] | [0,3]" },
    thaw: { chords: "[2,4,7] | [2,4] | [0,3] | [1,3,6] | [4,7] | [2,4] | [1,3] | [0,3]" },
    night: { chords: "[0,4,6] | [0,4,6] | [0,2,4,6] | [0,4,9] | [1,4,6] | [0,4,6] | [2,4,6,9] | [0,2,4]" },
    far: { chords: "[1,4,6,9] | [0,4,6] | [1,3,4] | [0,2,4,6]" },
    feast: { chords: "[0,4] | [3,7] | [0,4] | [6,10] | [0,2,4] | [3,7] | [4,8] | [0,4]" },
    round: { chords: "[3,7] | [6,10] | [3,7,9] | [0,4] | [6,10] | [3,7] | [4,8] | [4,8,11]" },
    reef: { chords: "[0,2,5] | [0,2] | [4,7] | [2,5] | [0,2,5] | [4,7] | [2,5,7] | [0,2,5]" },
    trench: { chords: "[2,5] | [4,7] | [4,7,9] | [0,2]" },
    high: { chords: "[0,2,4] | [1,3,5] | [0,2,4,6] | [1,3,5] | [4,6,8] | [1,3,5] | [2,4,6] | [0,2,4]" },
    higher: { chords: "[5,7,9] | [1,3,5,7] | [4,6,8] | [0,2,4,6]" },
    held: { chords: "[3,5,7] | [2,5] | [3,5,7] | [0,2,3]" },
    sky: { chords: "[2,5,6] | [0,1,3] | [3,5,7] | [1,3,4]" },
    spring: { chords: "[0,3] | [2,5] | [0,3] | [3,5,7]" },
    arrive: { chords: "[2,5,6] | [3,5,7] | [0,1,3] | [0,3]" },
    unfold: { chords: "[1,4] | [2,5] | [0,3]" },
  },
  states: {
    title: { form: "meadow meadow ridge", tempo: 4 / 5, fade: 1.4 },
    meadow: { ...land("meadow", 0.7), pickup: { voice: "hand", phrase: "0? 0 0 0!", level: -13 } },
    lantern: land("lantern", 0.7),
    sea: land("sea", 0.9),
    snow: land("snow", 0.9),
    stars: land("stars", 1.2),
    canyon: land("canyon", 0.6),
    coral: land("coral", 1),
    cloud: land("cloud", 0.9),
    ...inEvery("fold", { tempo: 3 / 4, fade: 0.5 }),
    ...inEvery("flight", { fade: 0.5 }),
    ...inEvery("boat", { fade: 0.5 }),
    ...inEvery("hopper", { fade: 0.4 }),
    loss: { form: "unfold", tempo: 2 / 3, next: "problem", land: "beat", fade: 0.5 },
    problem: { form: "held meadow", tempo: 2 / 3, fade: 1.5 },
    win: { form: "arrive", next: "results", land: "beat", fade: 0.5 },
    results: { form: "meadow lane", tempo: 4 / 5, fade: 1.2 },
    shelf: { form: "lane tide", tempo: 3 / 4, shift: shift(9, 8), fade: 1.2 },
  },

  layers: {
    // The ground at home: drums, wood, paper. One comes in at a time as the run quickens.
    barrel: { part: "figure", voice: "barrel", in: `meadow ${BOAT} win`, phrase: ["3!:6 3?:2 .:4 3:4", "3!:6 3:2 .:2 3?:2 3:4", "3!:4 .:4 3:3 3?:1 .:4"], vary: 0.3, octave: -2, level: -14 },
    hop: { part: "figure", voice: "barrel", in: HOPPER, phrase: "3!:3 3:5 3!:3 3:3 3?:2", vary: 0.3, octave: -2, level: -14 },
    slats: { part: "figure", voice: "slats", in: `meadow ${BOAT} ${HOPPER} win`, phrase: [".:2 0:1 .:3 0:1 .:1 .:2 0:1 0?:1 .:2 0:2", ".:2 0:1 .:3 0:1 0?:1 .:2 0:1 .:3 0?:1 0:1"], vary: 0.3, octave: 2, level: -16, over: { intensity: 0.15 }, pan: 0.3, push: -2 },
    brush: { part: "figure", voice: "brush", in: `meadow canyon ${BOAT} ${HOPPER} win`, phrase: ".:2 0:2 .:2 0!:1 0?:1", vary: 0.3, level: -21, over: { intensity: 0.3 }, arc: "78697", pan: -0.25, push: -3 },
    hands: { part: "figure", voice: "hand", in: "meadow", phrase: [".:4 2:2 2?:1 2:1 .:3 2?:1 2!:2 2:1 2?:1", ".:4 2:3 2?:1 .:2 2:1 2:1 2!:4"], vary: 0.4, level: -13, over: { intensity: 0.5 }, arc: "7869.87", pan: 0.15 },
    // The crease in the music: the fourth beat of every other bar, and it is steady, so a child can jump on it.
    crease: { part: "figure", voice: "crease", in: `title ${RUN} results shelf`, phrase: ".:28 0!:4", vary: 0, steady: true, level: -16, pan: 0.1 },
    bass: { part: "figure", voice: "bass", in: "meadow win", phrase: ["c0:3 .:1 c0?:2 c1:2 c0:3 .:1 c1:2 c0?:2", "c0:4 .:2 c0:2 .:2 c1:2 c2:2 c1:2", "c0:3 c0:3 c1:2 c0:4 .:2 c1?:2"], vary: 0.25, bass: true, octave: -1, level: -15, push: 3 },
    leap: { part: "figure", voice: "bass", in: HOPPER, phrase: "c0!:2 .:1 c2:2 .:3 c0:2 .:1 c2:2 c1:3", vary: 0.3, bass: true, octave: -1, level: -14 },
    rock: { part: "figure", voice: "bass", in: BOAT, phrase: "c0:5 .:1 c1:4 .:2", vary: 0.2, bass: true, octave: -1, level: -14 },
    // The lute's right hand: low string, high string, never quite the same.
    picking: { part: "figure", voice: "lute", in: `meadow ${BOAT} ${HOPPER} win`, phrase: ["c0 . c1 c2? . c1 . . c0 . c1 c2? . . c2 .", "c0 . c2 . . c1 . . c0 c1? . c2 . . c3 .", "c0 . c1 . c2 . . c3 . c1? . . c2 . c1? ."], vary: 0.6, octave: -1, level: -13, arc: "76875", pan: -0.2 },
    // Ten against sixteen, high up.
    zither: { part: "figure", voice: "zither", in: `meadow ${BOAT} ${HOPPER} ${FLIGHT} results shelf`, phrase: "c2:1 c3:1 .:2 c4?:1 c5:2 c3:1 .:2", vary: 0.5, level: -17, over: { intensity: 0.35 }, arc: "78.6.87", pan: 0.32 },

    // Lantern Lane: two clacks a long way off, one low string, and the street between them.
    watch: { part: "figure", voice: "slats", in: "lantern", phrase: "0!:4 0:4 .:24", vary: 0, steady: true, octave: 2, level: -11, pan: 0.35 },
    doorstep: { part: "figure", voice: "bass", in: "lantern", phrase: ["c0:6 .:2 c1:6 .:2", "c0:8 c0?:4 c1:4"], vary: 0.25, bass: true, octave: -1, level: -14 },
    strings: { part: "figure", voice: "zither", in: "lantern", phrase: ["c0:2 c1:2 c2:2 .:2 c1:2 c3:2 .:4", ".:2 c1:2 c0:2 c2:2 .:2 c2?:2 c1:4"], vary: 0.5, octave: -1, level: -14, arc: "78697", pan: -0.25 },
    footfall: { part: "figure", voice: "hand", in: "lantern", phrase: [".:6 2:2 .:6 2?:1 2:1", ".:6 2:1 2?:1 .:4 2:4"], vary: 0.4, level: -10, over: { intensity: 0.4 }, pan: 0.15 },
    // The Folded Sea: pull, and let it run.
    pull: { part: "figure", voice: "barrel", in: "sea", phrase: ["3!:24 3?:8", "3!:20 3?:4 3?:8"], vary: 0.2, octave: -2, level: -13 },
    keel: { part: "figure", voice: "bass", in: "sea", phrase: "c0:14 .:2 c1:12 .:4", vary: 0.2, bass: true, octave: 0, level: -15 },
    rope: { part: "figure", voice: "lute", in: "sea", phrase: ["c0:4 c1:2 c2:6 .:4", "c0:4 c2:2 c1:4 .:2 c2?:4"], vary: 0.5, octave: 0, level: -11, arc: "76875", pan: -0.25 },
    swell: { part: "figure", voice: "wind", in: "sea", phrase: "0:18 .:14", vary: 0, steady: true, level: -25 },
    // Snow: no drum at all.
    still: { part: "figure", voice: "bamboo", in: "snow", phrase: ["c0:12 .:4 c1?:8 .:8", "c0:16 c1:8 .:8"], vary: 0.3, octave: -1, level: -9, pan: -0.2 },
    glitter: { part: "figure", voice: "bead", in: "snow", phrase: "c3?:2 .:3 c4?:2 .:3", vary: 0.5, octave: 0, level: -11, over: { intensity: 0.25 }, arc: "78.6.87", pan: 0.3 },
    // The night: tines in six and in ten, over a heart.
    heart: { part: "figure", voice: "barrel", in: "stars", phrase: "3!:6 3?:26", vary: 0.1, octave: -2, level: -15 },
    turning: { part: "figure", voice: "tine", in: "stars", phrase: "c0:2 c1:2 c2:2 c3:2 c2:2 c1:2", vary: 0.4, octave: 0, level: -18, arc: "78687", pan: -0.3 },
    wheeling: { part: "figure", voice: "tine", in: "stars", phrase: "c3:1 c4:1 c5:1 c4:1 .:1", vary: 0.5, octave: 0, level: -15, over: { intensity: 0.35 }, arc: "7.86.78", pan: 0.32 },
    root: { part: "figure", voice: "bass", in: "stars", phrase: "0:28 .:4", vary: 0.1, octave: 0, level: -15 },
    // Cherry Canyon: three, three, two; the hands, the keys and the low drum each put it somewhere else.
    stomp: { part: "figure", voice: "barrel", in: "canyon", phrase: ["3!:3 3?:3 3:2 3!:3 3?:3 3?:2", "3!:3 3:3 3?:2 .:3 3:3 3!:2"], vary: 0.3, octave: -2, level: -16 },
    clap: { part: "figure", voice: "hand", in: "canyon", phrase: [".:3 2:1 2?:2 2!:2 .:3 2:1 2:2 2!:1 2?:1", ".:3 2:3 2!:2 .:1 2?:1 2?:1 2:3 2!:2"], vary: 0.4, level: -13, pan: 0.2 },
    keys: { part: "figure", voice: "thumb", in: "canyon", phrase: ["c0 c2 c1 c0 c2 c1 c3 c1", "c0 c1 c2 c0 c3 c1 c2 ."], vary: 0.5, octave: 0, level: -15, arc: "78768", pan: -0.28 },
    floor: { part: "figure", voice: "bass", in: "canyon", phrase: ["c0:3 c1:3 c0:2 c0:3 c2:3 c1:2", "c0:3 .:3 c1:2 c0:3 c1:3 c2?:2"], vary: 0.3, bass: true, octave: -1, level: -17, push: 3 },
    // Coral Deep: two rows of bells, each in the other's gaps, and a gong every four bars.
    gong: { part: "figure", voice: "bell", in: "coral", phrase: "0!:32 2:32", vary: 0, steady: true, octave: -2, level: -14 },
    row: { part: "figure", voice: "bell", in: "coral", phrase: ["c1:4 c2:4 c1:4 c3:4", "c2:4 c1:4 c2:4 c3:4"], vary: 0.4, octave: 0, level: -12, arc: "78687", pan: -0.35 },
    gaps: { part: "figure", voice: "bell", in: "coral", phrase: [".:2 c2:4 c3:4 c2:4 c4:2", ".:2 c3:4 c2:4 c4:4 c2:2"], vary: 0.4, octave: 0, level: -12, over: { intensity: 0.25 }, arc: "7868.77", pan: 0.35 },
    seabed: { part: "figure", voice: "bass", in: "coral", phrase: "c0:24 .:8", vary: 0.15, bass: true, octave: 0, level: -15 },
    // The clouds: a skip in twelve across the sixteen, and nothing heavy under it.
    bounce: { part: "figure", voice: "bass", in: "cloud", phrase: "c0:3 .:3 c1:3 c2:3", vary: 0.3, bass: true, octave: 0, level: -13 },
    pat: { part: "figure", voice: "hand", in: "cloud", phrase: ".:3 2:2 2?:1 .:3 2:3", vary: 0.4, level: -9, over: { intensity: 0.3 }, pan: 0.2 },
    harp: { part: "figure", voice: "zither", in: "cloud", phrase: ["c0:1 c1:1 c2:1 c3:3 .:6", "c1:1 c2:1 c3:1 c4:3 .:6"], vary: 0.5, octave: 0, level: -17, arc: "78697", pan: -0.3 },

    // What the speed brings to the quiet lands: the same beat, cut finer.
    hurry: { part: "figure", voice: "zither", in: "lantern sea", phrase: ["c1:1 c2:1 .:2 c3:1 c2:1 .:2", "c2:1 c3:1 .:2 c1:1 c2:1 .:2"], vary: 0.5, level: -17, over: { intensity: 0.45 }, arc: "78697", pan: 0.3 },
    flurry: { part: "figure", voice: "bamboo", in: "snow", phrase: ["c2?:1 c3:1 .:2 c1?:1 c2:1 .:2", ".:2 c3:1 c2?:1 .:2 c2:1 c1?:1"], vary: 0.5, level: -17, over: { intensity: 0.45 }, arc: "78687", pan: 0.25 },
    shoal: { part: "figure", voice: "bell", in: "coral", phrase: ["c3:1 . c4:1 . c3:1 c2:1 . .", "c2:1 . c3:1 c4:1 . . c3:1 ."], vary: 0.5, octave: 0, level: -17, over: { intensity: 0.45 }, arc: "7868.7", pan: 0.15 },

    // Each land has its own tune, on its own instrument.
    call: { part: "line", voice: "lute", in: "title meadow results", plan: "call .. call+1|call? . path home' .. | ~call+3 . call%+2|glint path+1 home' ... | call . <path home'?", fit: "free", level: -11, arc: "787.8798" },
    lamp: { part: "line", voice: "zither", in: "lantern shelf", plan: "lamp . wick' .. | lamp+1|lamp? . lamp-1 wick' ... | ~lamp+5 .. lamp% wick'", fit: "free", level: -11, arc: "78.8797" },
    oar: { part: "line", voice: "flute", in: `sea ${BOAT}`, plan: "oar . gull .. | oar+1|oar? gull-2 ... | ~gull+6 . oar' ..", fit: "free", octave: 1, level: -12, arc: "787.89" },
    oars: { part: "double", of: "oar", voice: "zither", in: "sea", after: 2, octave: -1, level: -17, pan: -0.2 },
    flake: { part: "line", voice: "bamboo", in: "snow", plan: "flake . drift' .. | flake-1|flake? . ~flake drift+1 ... | flake% drift drift' .", fit: "free", level: -8, arc: "78.8987" },
    flakes: { part: "double", of: "flake", voice: "bead", in: "snow", after: 6, octave: 1, level: -15, over: { progress: 0.35 }, pan: 0.35 },
    orbit: { part: "line", voice: "tine", in: "stars", plan: "orbit . comet .. | orbit+2|orbit? . comet-1 ... | ~orbit+8 . comet% .", fit: "free", octave: 1, level: -9, arc: "787.8", pan: 0.1 },
    whirl: { part: "line", voice: "thumb", in: "canyon", plan: "whirl . stamp . | whirl+2|whirl? stamp' .. | ~stamp+7 . whirl% stamp'", fit: "free", octave: 1, level: -11, arc: "788.79" },
    frond: { part: "line", voice: "bell", in: "coral", plan: "frond .. fish . | frond+1|frond? ... | ~fish+5 . frond' ..", fit: "free", octave: 0, level: -11, arc: "787.8" },
    float: { part: "line", voice: "flute", in: "cloud", plan: "float . skip . | float+2|float? .. skip' . | ~float+7 . skip% ..", fit: "free", octave: 0, level: -14, arc: "78.879", pan: -0.2 },
    behind: { part: "double", of: "float", voice: "flute", in: "cloud", after: 16, octave: 0, level: -18, pan: 0.35 },
    // The flute has its own say in the tune when the run is quick, and carries it in the air.
    flute: { part: "line", voice: "flute", in: "meadow win", plan: "... home . path+2 .... | .. ~call+4 . wick' ... | gull-1 .....", fit: "free", octave: 1, level: -17, over: { intensity: 0.45 }, arc: "8.79.", pan: 0.18 },
    soar: { part: "line", voice: "flute", in: FLIGHT, plan: "gull . home+2 . | call*2 . gull+1' .", fit: "free", octave: 1, level: -13, pan: 0.1 },

    // Danger: the lute damped, its two nearest steps rubbed, three against four; and the drum's other hand.
    rub: { part: "figure", voice: "damped", in: "meadow sea snow canyon coral cloud", phrase: "1!:1 2:1 .:1 1:2 .:1", vary: 0.3, octave: 0, level: -14, over: { danger: 0.45 }, pan: 0.25 },
    rubLow: { part: "figure", voice: "damped", in: "lantern stars", phrase: "0!:1 1:1 .:1 0:2 .:1", vary: 0.3, octave: 0, level: -14, over: { danger: 0.45 }, pan: 0.25 },
    chase: { part: "figure", voice: "barrel", in: "meadow lantern sea canyon cloud", phrase: ".:2 3:1 3:1 .:3 3?:1 .:2", vary: 0.3, octave: -2, level: -19, over: { danger: 0.65 } },

    // Stillness: paper held up to the light.
    sheet: { part: "chords", voice: "sheet", in: `title ${FOLD} ${FLIGHT} problem loss win results shelf snow stars cloud`, count: 3, between: [230, 640], level: -18, arc: "78768" },
    thought: { part: "figure", voice: "zither", in: `${FOLD} problem loss`, phrase: ["c0:4 c2:4 c3?:2 c1:6", "c1:4 c3:6 c2?:2 c0:4", "c0:6 c1:2 c4:8"], vary: 0.4, level: -13, arc: "787.8" },
    wind: { part: "figure", voice: "wind", in: FLIGHT, phrase: "0:26 .:6", vary: 0, steady: true, level: -25 },
    drops: { part: "drops", voice: "bead", in: `title ${FOLD} problem ${FLIGHT} shelf`, every: 20, grid: 2, notes: "c2:2 c3:2 c4:2 c5:2", octave: 0, level: -20, pan: 0.3 },
  },

  cues: {
    sheet: { on: "now", parts: [{ voice: "brush", phrase: "0 0 0 0", level: -17 }, { voice: "zither", phrase: "4:2 2:6", level: -13 }], duck: { by: 4, seconds: 0.6 } },
    // The fold springs open on the beat: the crease, then the shape's own call.
    plane: { on: "beat", parts: [{ voice: "crease", phrase: "0!", level: -9 }, { voice: "zither", phrase: "0 2 3 5 7 8 10:6", level: -11 }], duck: { by: 3, seconds: 0.8 } },
    boat: { on: "beat", parts: [{ voice: "crease", phrase: "0!", level: -9 }, { voice: "zither", phrase: "5:3 3:1 4:2 2:2 0+3:8", level: -11 }], duck: { by: 3, seconds: 0.8 } },
    hopper: { on: "beat", parts: [{ voice: "crease", phrase: "0!", level: -9 }, { voice: "bamboo", phrase: "0:1 5:2 3:1 8:2 5:1 10:4", level: -10 }], duck: { by: 3, seconds: 0.8 } },
    power: { on: "now", parts: [{ voice: "zither", phrase: "c0 c1 c2 c3 c4 c5:4", level: -12 }, { voice: "crease", phrase: "0", level: -14 }], duck: { by: 2, seconds: 0.5 } },
    pal: { on: "now", parts: [{ voice: "bead", phrase: "0 3 5 7 8 10:5", level: -13 }, { voice: "flute", phrase: ".:5 8*:7", level: -17, octave: 0 }], duck: { by: 3, seconds: 0.9 } },
    guard: { on: "now", parts: [{ voice: "bamboo", phrase: "c2+c3!:4", level: -11 }, { voice: "crumple", phrase: "0", level: -14 }], duck: { by: 3, seconds: 0.4 } },
    gate: { on: "beat", parts: [{ voice: "zither", phrase: "c0+c2:2 c1+c3:2 c2+c4:8", level: -14 }, { voice: "brush", phrase: "0 0 0 0", level: -20 }], duck: { by: 2, seconds: 0.6 } },
    mission: { on: "beat", parts: [{ voice: "lute", phrase: "0:2 2:1 3:1 5!:5", level: -10 }, { voice: "slats", phrase: ".:4 0 0 0!", level: -18, octave: 2 }], duck: { by: 3, seconds: 0.8 } },
    rank: { on: "beat", parts: [{ voice: "lute", phrase: "0:2 3:2 5:1 4:1 5:2 7:2 8!:6", level: -9 }, { voice: "hand", phrase: "2:2 2:2 2 2 2:2 2:2 2!:2", level: -13 }, { voice: "zither", phrase: ".:10 c2+c4:6", level: -13 }], duck: { by: 4, seconds: 1.4 } },
    unlock: { on: "beat", parts: [{ voice: "crease", phrase: "0! .:3 0 .:3 0!", level: -11 }, { voice: "bead", phrase: ".:1 3:2 5:2 4:2 8:6", level: -12 }], duck: { by: 3, seconds: 1 } },
    gift: { on: "now", chord: "[0,3]", parts: [{ voice: "zither", phrase: "0 1 2 3 5 6 7 8:6", level: -12 }, { voice: "brush", phrase: "0 0? 0 0? 0", level: -20 }], duck: { by: 3, seconds: 0.8 } },
    win: { on: "beat", chord: "[0,3]", parts: [{ voice: "lute", phrase: "3:2 5:1 4:1 2:2 3:2 5+8!:8", level: -11 }, { voice: "bamboo", phrase: ".:8 c2 c3 c4 c5 c6:4", level: -14 }, { voice: "barrel", phrase: "3:4 3:2 3:2 3!:8", level: -14, octave: -2 }, { voice: "crease", phrase: ".:8 0!", level: -11 }], duck: { by: 5, seconds: 1.4 }, next: "win" },
    // Crumpled, never scolded: the tune's own crease, upside down, falling into the paper.
    crash: { on: "now", parts: [{ voice: "crumple", phrase: "0:3 0?", level: -12 }, { voice: "lute", phrase: ".:1 5:1 4:1 2:2 1:2 0:6", level: -13 }, { voice: "barrel", phrase: "3", level: -14, octave: -2 }], duck: { by: 7, seconds: 0.8 }, next: "loss" },
  },
  sounds: {
    // A note of the land's tune, and one that leaps on from it.
    jump: { phrase: "0:1 2:2", voice: "lute", on: "scale", level: -17, body: { voice: "whisk", level: -21 } },
    land: { phrase: "0", voice: "barrel", on: "drum", level: -13, body: { voice: "brush", level: -23 }, gap: 0.05 },
    slide: { phrase: "0:3", voice: "whisk", on: "drum", level: -21, body: { voice: "crumple", level: -23 } },
    // In the air: down through the paper, quicker and lighter than a slide on the road.
    dive: { phrase: "2:1 0~:2", voice: "flute", on: "chord", level: -21, body: { voice: "whisk", level: -18 } },
    lane: { phrase: "0:2", voice: "bamboo", on: "chord", level: -21, body: { voice: "crease", level: -13 } },
    star: { phrase: "0:2", voice: "bead", on: "scale", octave: 1, level: -15, gap: 0.03 },
    ten: { phrase: "2:2 4:4", voice: "bead", on: "chord", octave: 1, level: -17 },
    fold: { phrase: "2:4", voice: "zither", on: "scale", level: -15, body: { voice: "crease", level: -8 }, lean: 20, duck: 2 },
    wobble: { phrase: "0 0", voice: "brush", on: "drum", level: -19 },
    smash: { phrase: "0:2 2:2", voice: "bamboo", on: "chord", level: -16, body: { voice: "crumple", level: -14 }, duck: 2 },
    boing: { phrase: "0:1 5~:1 8~:3", voice: "lute", on: "scale", level: -15, body: { voice: "hand", level: -14 } },
    near: { phrase: "2:1 3~:3", voice: "flute", on: "chord", octave: 1, level: -20, body: { voice: "whisk", level: -17 } },
    bump: { phrase: "0", voice: "hand", on: "drum", level: -12, body: { voice: "crease", level: -16 } },
    warn: { phrase: "0", voice: "slats", on: "scale", octave: 1, level: -18 },
    powerEnd: { phrase: "3:1 1:3", voice: "zither", on: "chord", level: -16 },
    count: { phrase: "0:3", voice: "bamboo", on: "chord", octave: 1, level: -14, body: { voice: "slats", level: -15 } },
    gentle: { phrase: "2:2 0:5", voice: "zither", on: "chord", level: -15 },
    teachUp: { phrase: "0:2 2:4", voice: "bamboo", on: "chord", octave: 1, level: -15 },
    teachDown: { phrase: "2:2 0:4", voice: "bamboo", on: "chord", octave: 1, level: -15 },
    tap: { phrase: "0", voice: "crease", on: "drum", level: -15 },
  },
})
