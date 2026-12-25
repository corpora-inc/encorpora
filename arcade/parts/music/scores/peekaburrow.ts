// Under the Hill: somebody is home. Every fourth bar three knocks come up from
// under the ground, long, long, short, and wait for an answer. The tune
// knocks too: it begins on one note, three times.
//
// The scale is seven equal steps of 171 cents, close to what many balafons and
// the timbila of Mozambique are tuned to. It has no major and no minor, and no
// key is unlike another: a chord slid along it is the same chord somewhere
// else, as a child finds when the doors trade places. The rhythm is highlife,
// from Ghana: a bell that comes first and alone, two hand drums and a shaker
// round it, and a guitar picked by thumb and finger. From these come the
// tuning, the bell and how the parts lock; the tunes are new.
//
// It is a game of remembering, so it starts nearly bare and every home filled
// brings a player in: bass, bell, second balafon, drums. By the last pair but
// one the whole village plays. At the last pair, and with one lantern left, it
// thins to the ground's own heartbeat.
//
// Each of the twenty folk is a drum, with its own voice, pitch and rhythm, the
// same behind both of its doors: an ear can remember what an eye forgot.
//
// For Peekaburrow, in place of its sound.ts. Mood (`Sound.listen`, mood.ts):
//   title, end            to("title")
//   shelf, moment         to("shelf")
//   calm, last, danger    the world's own state (below), with set({ intensity: 0.2 + run * 0.15, progress: full,
//                         danger: calm 0, last 0.5, danger 0.9 })
//   friend                to("friend"), same levels
//   party                 to("party"); at the last cheer cue("home")
//   won, lost             cue("win"), cue("rest"); each plays once and goes to "shelf"
//   dark                  cue("rest")
//   problem               to("problem")
// Worlds (`mood.world`), each its own: meadow "down", bramble "bank", ridge "breezy", hollow, terrace, moor, fell and crest by
// those names; any by moonlight, "night".
// Doors:
//   knock(along, light) sound("knock", { degree: along * 5, weight: light ? 0.3 : 0.6 })
//   nudge, shut         sound("nudge"), sound("shut")
//   peek(pic)           folk and hats: sound(FOLK[familyOf(pic)]); a hat adds sound("mark", { degree: b + 2 })
//                       other sets: sound(pic.set, { degree: a * 2 }) and sound("mark", { degree: b + 3 });
//                       pantry and attic: sound(pic.set, { degree: pic.i % 9 }) and sound("mark", { degree: (pic.i * 5) % 11 })
//   lookOut(pic, along) sound("knock", { degree: along * 5, weight: 0.15 }), then peek
// A turn:
//   match(found, n, run) sound("match", { degree: (found - 1) % 7, weight: 0.5 + run / 10 }) and cue("below")
//   walk, wind, yawn, dim    the sounds of those names
//   home(way)           how it moves: hop, skip, tumble, wave, hang, ride, roll; or what it goes by: ringing, drumming, rocket
//   miss(along, slip)   sound(slip ? "slip" : "miss", { degree: along * 4 })
//   puff, light(i)      sound("dark"), sound("light", { degree: i })
// Cards:
//   cheer(i, n, pic)    sound("cheer", { degree: i % 8 }), and peek(pic) on every other; the last is cue("home")
//   daisy(i)            sound("daisy", { degree: i })      gold      cue("gold")
//   good, hello         cue("good"), cue("hello")          soft      sound("soft", { degree: 0..2 })
//   click, step         sound("tap"), sound("step")

import { highlife } from "../book/grooves.ts"
import { defineScore, meter } from "../score.ts"
import { air, shaken, skin, string, struck } from "../voices.ts"
import { sevenEqual } from "../world.ts"

const WORLDS = "down bank breezy hollow terrace moor fell crest night"
const PLAY = `${WORLDS} friend`
/** A key change here is only a walk along the keys: this many of the seven equal steps. */
const along = (steps: number) => (steps * 1200) / 7

export const SCORE = defineScore({
  id: "under-the-hill",
  title: "Under the Hill",
  about: "A hillside of doors, and someone home. Seven equal steps with no major and no minor, a highlife bell, balafon and thumb piano, a drum for each animal, and three knocks from under the ground.",
  tonic: 199.4,
  scale: sevenEqual,
  pure: false,
  meter: meter(4, 4, 4, 4),
  bpm: 96,
  feel: { swing: 0.54, human: 7 },
  rush: 0.05,
  space: { seconds: 1.2, bright: 4800, before: 9, level: -10, echo: { steps: 6, back: 0.25, bright: 2200, level: -14 } },
  trim: 10.5,

  voices: {
    balafon: struck({ rings: [[1, 1, 0.5], [2.88, 0.3, 0.15], [5.84, 0.15, 0.06], [9.3, 0.05, 0.03]], around: 300, beater: [1150, 3.5, 0.14], rough: 28, rattle: 0.26, body: [[210, 2, 0.6], [560, 2, 0.4]], bright: 17, room: 0.18 }),
    thumb: struck({ rings: [[1, 1, 1.25], [2.03, 0.1, 0.5], [6.1, 0.14, 0.2], [10.4, 0.05, 0.08]], around: 380, beater: [2600, 2, 0.12], rough: 18, rattle: 0.1, body: [[310, 3, 0.7]], bright: 12, room: 0.3, echo: 0.3 }),
    guitar: string({ at: 0.27, edge: 0.48, sustain: 1.4, gut: 0.5, stiff: 0.00008, body: [[140, 3, 0.6], [290, 3, 0.6], [1250, 2, 0.25]], bright: 13, ring: false, release: 0.2, room: 0.24 }),
    // A box with three iron tongues: the bass of a village with no bass.
    box: struck({ rings: [[1, 1, 0.8], [2, 0.6, 0.55], [3.02, 0.4, 0.34], [5.9, 0.14, 0.12]], around: 90, beater: [600, 5, 0.12], drive: 0.5, body: [[190, 2, 0.5]], ring: false, release: 0.14, bright: 14, room: 0.08 }),
    gourd: air({ partials: [1, 0.16, 0.2, 0.05, 0.04], wide: 6, breath: 0.3, breathAt: [1700, 1.4], body: [[520, 2, 0.5]], spread: 0.2, attack: 0.08, release: 0.25, glide: 0.12, vibrato: { rate: 4.7, cents: 15, after: 0.5 }, room: 0.45, echo: 0.3 }),
    earth: air({ partials: [1, 0.6, 0.34, 0.24, 0.12, 0.1, 0.05], wide: 18, breath: 0.12, breathAt: [600, 1.2], body: [[260, 3, 0.7]], spread: 0.5, attack: 1.3, release: 1.9, bright: 8, room: 0.3 }),
    // The signature: knuckles on the underside of the ground.
    below: struck({ rings: [[1, 1, 0.2], [1.68, 0.8, 0.13], [2.71, 0.5, 0.09], [4.1, 0.2, 0.05]], around: 140, beater: [620, 6, 0.6], drive: 0.7, body: [[230, 2, 0.8]], room: 0.55 }),
    door: struck({ rings: [[1, 1, 0.12], [1.93, 0.55, 0.07], [3.2, 0.36, 0.04]], around: 210, beater: [1500, 3, 0.4], body: [[330, 2, 0.7]], room: 0.28 }),
    hinge: shaken({ at: 880, q: 8, long: 0.17, seeds: 17, room: 0.2 }),
    bell: struck({ rings: [[1, 1, 0.24], [1.47, 0.5, 0.18], [2.66, 0.3, 0.1], [3.9, 0.16, 0.06]], around: 797, fixed: 797.6, beater: [3000, 2, 0.12], room: 0.2 }),
    seeds: shaken({ at: 4700, q: 1.1, long: 0.075, seeds: 24, room: 0.08 }),
    // The animals' five drums: a squeezed one that talks, a big one, a clay pot, a small tight one, a hollow log.
    talking: skin({ tune: 199.4, head: "loaded", t60: 0.42, drop: 1.5, edge: 0.35, slap: [1400, 4, 0.35], glide: 0.12, room: 0.18 }),
    big: skin({ tune: 99.7, head: "plain", t60: 0.55, drop: 4, edge: 0.25, slap: [800, 6, 0.5], glide: 0.14, room: 0.16 }),
    pot: skin({ tune: 150, head: "loaded", t60: 0.4, drop: 7, edge: 0.1, slap: [2400, 3, 0.2], glide: 0.12, room: 0.3 }),
    tight: skin({ tune: 398.8, head: "plain", t60: 0.16, drop: 1, edge: 0.8, slap: [2700, 3, 0.45], glide: 0.06, room: 0.18 }),
    log: struck({ rings: [[1, 1, 0.22], [2.21, 0.35, 0.1], [3.7, 0.2, 0.05]], around: 420, beater: [1500, 3, 0.25], rough: 20, body: [[480, 2, 0.6]], room: 0.22 }),
    petal: air({ partials: [], wide: 0, breath: 1, breathAt: [2100, 1.2], body: [], spread: 0.8, attack: 0.05, release: 0.35, room: 0.2 }),
  },

  motifs: {
    // Three knocks, and a head put out.
    call: "4:2 4:2 4:3 6:1 5:2 4:2 2:4 | 3:3 2:3 1:2 2:2 .:6",
    who: "0:2 1:2 2:2 3:2 4:4 .:4 | 4:2 3:2 2:2 1:2 2:6 .:2",
    home: "7:3 6:3 4:2 5:2 4:2 2:4 | 3:2 2:1 1:3 .:2 0:6 .:2",
    glint: "9:1 7:1 .:1 11:5 .:8",
    // Bramble Bank: the same small step from two doors; twins.
    twins: "2:3 .:1 2:2 3:2 4:3 .:1 2:4 | 1:3 .:1 1:2 2:2 3:3 .:1 1:4",
    // Breezy Ridge: blown along.
    blown: "7:3 8:1 7:2 5:2 4:4 .:4 | 5:3 6:1 5:2 3:2 2:4 .:4",
    // Lantern Hollow: a light carried from door to door.
    wick: "2:4 3:2 4:6 .:4 | 3:4 1:2 2:6 .:4",
    // Triplet Terrace: three, and three, and three.
    three: "0:2 2:2 4:2 7:4 .:6 | 6:2 4:2 2:2 1:4 .:6",
    // Muddle Moor: the same four steps, and never in the same order.
    muddle: "3:2 1:2 4:2 2:4 .:6 | 1:2 4:2 2:2 3:4 .:6",
    // Shadow Fell: a shape, and its shadow a step below.
    shade: "4:4 3~:4 6:6 .:2 | 3:4 2~:4 5:6 .:2",
    // Kite Crest: up, and up, and held there.
    loft: "4:2 7:2 9:6 8:2 7:4 | 8:2 7:2 5:4 .:8",
    // By night: slow, and far between.
    moon: "4:6 3~:2 4:8 | 2:6 1~:2 0:8",
    owl: "7:4 .:2 5~:6 .:4 | .:16",
  },
  sections: {
    green: { chords: "0 | 3 | 0 | 4 | 0 | 3 | 4 | 0" },
    lane: { chords: "3 | 0 | 1 | 4 | 3 | 0 | 4sus | 4" },
    burrow: { chords: "5 | 5 | 3 | 0 | 1 | 5 | 4 | 4sus" },
    warm: { chords: "0^6 | 3^6" },
    still: { chords: "0o | 3 | 0^6 | 4sus" },
    feast: { chords: "0 | 3 | 4 | 0" },
    dusk: { chords: "3 | 1 | 4sus | 0" },
  },
  states: {
    title: { form: "green warm warm", tempo: 7 / 8, fade: 1.4 },
    down: { form: "green green lane green burrow", fade: 1.2 },
    bank: { form: "burrow lane burrow green", shift: along(2), fade: 1.2 },
    breezy: { form: "lane green lane burrow", shift: along(-3), tempo: 15 / 14, fade: 1.2 },
    hollow: { form: "still burrow green burrow", shift: along(3), tempo: 9 / 10, fade: 1.6 },
    terrace: { form: "green lane green lane", shift: along(-2), tempo: 21 / 20, fade: 1.2 },
    moor: { form: "lane burrow dusk green", shift: along(-4), fade: 1.2 },
    fell: { form: "dusk still burrow still", shift: along(-5), tempo: 7 / 8, fade: 1.8 },
    crest: { form: "green lane feast lane", shift: along(4), tempo: 10 / 9, fade: 1.2 },
    night: { form: "burrow still green still", shift: along(1), tempo: 6 / 7, fade: 2 },
    friend: { form: "lane green", shift: along(-1), fade: 1 },
    party: { form: "feast feast green", tempo: 8 / 7, land: "beat", fade: 0.6, pickup: { voice: "tight", phrase: "0? 0 0 0!", level: -14 } },
    won: { form: "feast", tempo: 8 / 7, next: "shelf", land: "beat", fade: 0.7 },
    lost: { form: "dusk", tempo: 6 / 7, next: "shelf", fade: 1 },
    shelf: { form: "warm green lane", tempo: 7 / 8, fade: 1.4 },
    problem: { form: "still", tempo: 3 / 4, fade: 2.2 },
  },

  layers: {
    // Three knocks, every fourth bar, and the ground is quiet between. Steady, so a child can knock back.
    knocks: { part: "figure", voice: "below", in: `title ${PLAY} shelf party`, phrase: ".:48 4:3 4:3 4!:10", vary: 0, steady: true, octave: -1, level: -14 },
    earth: { part: "chords", voice: "earth", in: `title ${PLAY} party won lost shelf problem`, count: 3, between: [190, 520], level: -20, arc: "78687" },
    // The thumb piano thinks aloud: always there, never busy.
    thinking: { part: "figure", voice: "thumb", in: `title ${PLAY} party won shelf`, phrase: ["c0:3 c2:3 c1:2 c3:4 c2?:4", "c2:3 c1:3 c3:2 .:2 c2:2 c0:4", "c0:4 .:2 c3:2 c2:3 c4:1 c1?:4"], vary: 0.55, octave: 0, level: -15, arc: "76857", pan: 0.2 },
    // Homes filled bring the players in.
    box: { part: "figure", voice: "box", in: `${PLAY} party won shelf`, phrase: ["c0:4 .:2 c0?:2 c2:3 .:1 c1:4", "c0:6 c2:2 .:2 c2:2 c0:4", "c0:3 c0:3 c2:4 .:2 c1:4"], vary: 0.3, bass: true, octave: -1, level: -18, over: { progress: 0.12 }, push: 4 },
    village: {
      part: "groove",
      in: PLAY,
      groove: highlife,
      fills: false,
      level: -9,
      over: { progress: 0.3 },
      arc: "7876.87",
      pan: -0.1,
      kit: { agogo: { voice: "bell", level: -7 }, "conga-lo": { voice: "big", from: 0.15, level: -4, step: -7 }, "conga-hi": { voice: "talking", from: 0.35, level: -6, step: 4 }, shaker: { voice: "seeds", from: 0.2, level: -2 } },
    },
    feast: { part: "groove", in: "party won", groove: highlife, fills: true, level: -9, pan: -0.1, kit: { agogo: { voice: "bell", level: -10 }, "conga-lo": { voice: "big", level: -4, step: -7 }, "conga-hi": { voice: "talking", level: -5, step: 4 }, shaker: { voice: "seeds", level: -8 } } },
    right: { part: "figure", voice: "balafon", in: `${PLAY} party won`, phrase: ["c3 . c4 . . c3 c2 . c3 . . c4 . . c2 .", "c4 . . c3 c2 . c3 . . . c4 c5 . . c3 ."], vary: 0.6, octave: 0, level: -14, over: { progress: 0.45 }, arc: "78697", pan: 0.3 },
    left: { part: "figure", voice: "balafon", in: `${PLAY} party won`, phrase: [". c1 . . c0 . . c2 . c1 . . c0 . . .", ". . c1 . . c0 . . c2 . . c1 . . c0? ."], vary: 0.5, octave: 0, level: -14, over: { progress: 0.6 }, arc: "7869.78", pan: -0.3 },
    // Thumb and finger, in twelve against the sixteen.
    guitar: { part: "figure", voice: "guitar", in: `${PLAY} party won shelf`, phrase: "c0:2 c3:1 c2:2 c4:1 c1:2 c3:1 c2?:3", vary: 0.5, octave: 0, level: -17, over: { intensity: 0.4 }, arc: "78.76", pan: -0.22 },
    tight: { part: "figure", voice: "tight", in: `${PLAY} party won`, phrase: [".:6 0:2 .:3 0?:1 0:2 .:2", ".:3 0:3 .:4 0:1 0?:1 0:4"], vary: 0.4, octave: 1, level: -14, over: { intensity: 0.6 }, arc: "787.8", pan: 0.15 },

    // Each world's tune.
    call: { part: "line", voice: "balafon", in: "title down party won friend", plan: "call .. call+1|call? . who home' ... | ~call+7 .. call%|glint who+2 home' .... | call . <who home'", octave: 1, level: -11, arc: "787.8798", pan: 0.05 },
    twins: { part: "line", voice: "balafon", in: "bank", plan: "twins ... twins+2|twins? . home' ... | ~twins+5 .. who home' ....", octave: 1, level: -12, arc: "78.879" },
    twin: { part: "double", of: "twins", voice: "thumb", in: "bank", after: 8, octave: 0, level: -19, pan: 0.35 },
    blown: { part: "line", voice: "gourd", in: "breezy shelf", plan: "blown ... blown+1|blown? .. home' .. | ~blown+9 . who+2 ....", octave: 1, level: -17, arc: "78.98", pan: -0.05 },
    wick: { part: "line", voice: "thumb", in: "hollow", plan: "wick ... wick+2|wick? . home' ... | ~wick+6 .. owl who ....", octave: 1, level: -14, arc: "78.879", pan: 0.1 },
    three: { part: "line", voice: "guitar", in: "terrace", plan: "three .. three+1|three? . home' ... | ~three+7 . who+2 ....", octave: 1, level: -13, arc: "787.98", pan: 0.08 },
    muddle: { part: "line", voice: "balafon", in: "moor", plan: "muddle ... <muddle+1 . home' .. | ~muddle+5 .. muddle ...", octave: 0, level: -12, arc: "78.879", pan: -0.05 },
    muddled: { part: "double", of: "muddle", voice: "guitar", in: "moor", after: 6, octave: 1, level: -20, pan: 0.35 },
    shade: { part: "line", voice: "gourd", in: "fell", plan: "shade ... shade-1 .. | ~shade+6 ... who|shade? ....", octave: 0, level: -16, arc: "787.8", pan: -0.1 },
    shadow: { part: "double", of: "shade", voice: "thumb", in: "fell", after: 12, octave: 0, level: -20, pan: 0.35 },
    loft: { part: "line", voice: "gourd", in: "crest", plan: "loft .. loft+2|loft? . home' .. | ~loft+9 . blown+2 ....", octave: 1, level: -17, arc: "78.98", pan: -0.05 },
    moon: { part: "line", voice: "gourd", in: "night", plan: "moon ... owl .. | moon+2 .. ~moon+4 .... owl|glint ..", octave: 1, level: -17, arc: "787.8", pan: 0.1 },
    // The whole village knows the tune by the end.
    also: { part: "double", of: "call", voice: "thumb", in: "down party won friend", octave: 0, level: -18, over: { progress: 0.55 }, pan: 0.25 },
    far: { part: "line", voice: "gourd", in: "down bank", plan: "..... glint-4 ... who+4 ...... ~who+7 ..", octave: 0, level: -20, over: { progress: 0.35 }, arc: "8.79.", pan: -0.25 },

    // One lantern, one pair: the ground's own heart, and a door that may or may not have moved.
    heart: { part: "figure", voice: "below", in: PLAY, phrase: "0:3 0?:13", vary: 0, steady: true, octave: -1, level: -17, over: { danger: 0.4 } },
    creak: { part: "drops", voice: "hinge", in: PLAY, every: 30, grid: 4, notes: "0", level: -21, over: { danger: 0.4 }, pan: 0.35 },
    breath: { part: "figure", voice: "petal", in: "breezy crest fell night problem", phrase: "0:7 .:33", vary: 0, steady: true, level: -30, arc: "78.6" },
    ponder: { part: "figure", voice: "thumb", in: "problem lost", phrase: ["c0:6 c2:4 c1:6", "c1:6 c3:10", "c2:4 c0:12"], vary: 0.4, octave: 0, level: -16 },
    pot: { part: "drops", voice: "pot", in: "title shelf hollow night friend", every: 21, grid: 2, notes: "0 0 2 4", octave: 0, level: -21, pan: -0.3 },
  },

  cues: {
    // The ground answers a pair moving in, once the tune has had its say.
    below: { on: "beat", parts: [{ voice: "below", phrase: ".:4 4:3 4:3 4!:4", level: -12, octave: -1 }] },
    // Everyone is home: the knocks are answered.
    home: { on: "beat", chord: "0", parts: [{ voice: "below", phrase: "4:3 4:3 4!:2", level: -12, octave: -1 }, { voice: "balafon", phrase: ".:8 0+2:1 2+4:1 4+7:2 4+7:2 7+9!:6", level: -12 }, { voice: "thumb", phrase: ".:8 7 9 11 14:8", level: -13 }], duck: { by: 4, seconds: 1.6 } },
    win: { on: "beat", chord: "0", parts: [{ voice: "balafon", phrase: "4:2 4:2 4:2 6:1 7:1 9!:8", level: -12 }, { voice: "big", phrase: "0:3 0:3 0:2 0!:8", level: -16, octave: -1 }, { voice: "guitar", phrase: ".:8 0+4:1 .:1 2+7:6", level: -14 }], duck: { by: 4, seconds: 1.3 }, next: "won" },
    gold: { on: "now", parts: [{ voice: "thumb", phrase: "c3 c4 c5 c6 c7:2 c9:6", level: -12 }, { voice: "bell", phrase: "0:3 0:3 0:4", level: -21, octave: 2 }], duck: { by: 3, seconds: 0.9 } },
    rest: { on: "beat", parts: [{ voice: "thumb", phrase: "4:3 3:3 2:2 0:8", level: -13 }], duck: { by: 3, seconds: 1.2 }, next: "lost" },
    good: { on: "now", chord: "0", parts: [{ voice: "thumb", phrase: "0 2 4 7:2 9:6", level: -12 }, { voice: "door", phrase: "0:3 0:3 0", level: -16 }], duck: { by: 3, seconds: 0.7 } },
    hello: { on: "beat", parts: [{ voice: "door", phrase: "0:3 1:3 4:2", level: -7 }, { voice: "thumb", phrase: ".:8 c0 c2 c4:6", level: -11 }], duck: { by: 2, seconds: 0.8 } },
  },
  sounds: {
    knock: { phrase: "0", voice: "door", on: "scale", level: -13, body: { voice: "hinge", level: -23 } },
    nudge: { phrase: "0 0", voice: "door", on: "scale", octave: 0, level: -17 },
    shut: { phrase: "0", voice: "door", on: "scale", octave: -1, level: -12 },

    // The folk. Short words, each its own drum, pitch and rhythm.
    mole: { phrase: "0:2 2~:2", voice: "talking", on: "scale", octave: 0, level: -14 },
    rabbit: { phrase: "4 6", voice: "tight", on: "scale", octave: 0, level: -14 },
    hedgehog: { phrase: "2 1 0", voice: "log", on: "scale", octave: 1, level: -15 },
    fox: { phrase: "0:1 4~:3", voice: "talking", on: "scale", octave: 0, level: -14 },
    badger: { phrase: "2:2 0:2", voice: "big", on: "scale", octave: -1, level: -14 },
    mouse: { phrase: "0 0 2", voice: "tight", on: "scale", octave: 1, level: -13 },
    frog: { phrase: "0:2 4~:2", voice: "pot", on: "scale", octave: -1, level: -14 },
    owl: { phrase: "4:3 2~:4", voice: "pot", on: "scale", octave: 0, level: -12 },
    squirrel: { phrase: "6 4 5 3", voice: "log", on: "scale", octave: 1, level: -16 },
    bear: { phrase: "0:4", voice: "big", on: "scale", octave: -1, level: -12 },
    duckling: { phrase: "6:1 3~:1 6:1 3~:1", voice: "talking", on: "scale", octave: 0, level: -15 },
    skunk: { phrase: "1:3 3:2", voice: "log", on: "scale", octave: 0, level: -14 },
    raccoon: { phrase: "0 .:1 0 2", voice: "log", on: "scale", octave: 0, level: -14 },
    turtle: { phrase: "3:4 4~:4", voice: "big", on: "scale", octave: -1, level: -13 },
    bat: { phrase: "6 3 1", voice: "tight", on: "scale", octave: 0, level: -15 },
    beaver: { phrase: "0:2 0 0", voice: "big", on: "scale", octave: 0, level: -15 },
    robin: { phrase: "3 5 7", voice: "tight", on: "scale", octave: 0, level: -15 },
    newt: { phrase: "0:1 3~:1 6~:2", voice: "pot", on: "scale", octave: 0, level: -14 },
    ladybird: { phrase: "4:3 4:1", voice: "tight", on: "scale", octave: 0, level: -12 },
    lamb: { phrase: "5:1 4~:4", voice: "talking", on: "scale", octave: 0, level: -14 },

    // Things: what each is made of, and with it `mark`, twice, for what is on it.
    pantry: { phrase: "0:2", voice: "pot", on: "scale", octave: 0, level: -14 },
    attic: { phrase: "0:3", voice: "bell", on: "scale", octave: 1, level: -18 },
    snails: { phrase: "0:2 1~:4", voice: "gourd", on: "scale", octave: 0, level: -19 },
    moths: { phrase: "0? 1 0? 1", voice: "seeds", on: "scale", octave: 1, level: -19 },
    socks: { phrase: "0:2", voice: "guitar", on: "scale", octave: 0, level: -13 },
    caps: { phrase: "0:3", voice: "pot", on: "scale", octave: -1, level: -14 },
    tea: { phrase: "0:3", voice: "thumb", on: "scale", octave: 1, level: -15 },
    moods: { phrase: "0:2 1~:3", voice: "talking", on: "scale", octave: 0, level: -14 },
    kites: { phrase: "0:4", voice: "gourd", on: "scale", octave: 1, level: -18, body: { voice: "petal", level: -24 } },
    mark: { phrase: "0?:2 0:3", voice: "log", on: "scale", octave: 0, level: -16 },

    // A pair moves in: the tune's own knock, a step further along for each home, and the ground answers.
    match: { phrase: "0:1 0:1 0:2 2:2 4:4", voice: "balafon", on: "smooth", octave: 1, level: -13, duck: 2 },
    // The ways home: how each moves, or what it goes by.
    hop: { phrase: "0:1 4~:2", voice: "talking", on: "chord", octave: 0, level: -17 },
    skip: { phrase: "0:1 2~:2 0:1 4~:2", voice: "talking", on: "chord", octave: 0, level: -17 },
    tumble: { phrase: "4 3 2 1 0:2", voice: "log", on: "chord", octave: 1, level: -17 },
    wave: { phrase: "2:1 4:1 2:1 4:3", voice: "thumb", on: "chord", octave: 0, level: -17 },
    hang: { phrase: "4:3 2~:5", voice: "gourd", on: "chord", octave: 0, level: -20, body: { voice: "petal", level: -26 } },
    ride: { phrase: "0:2 2~:2 4~:4", voice: "gourd", on: "chord", octave: 1, level: -20 },
    roll: { phrase: "0 1 0 1 0 1", voice: "pot", on: "chord", octave: 0, level: -18 },
    ringing: { phrase: "0:2 0:2 0:4", voice: "bell", on: "chord", octave: 1, level: -19 },
    drumming: { phrase: "0:2 0 0 2:3", voice: "tight", on: "chord", octave: 0, level: -16 },
    rocket: { phrase: "0:1 2~:1 4~:1 7~:5", voice: "gourd", on: "chord", octave: 1, level: -19, body: { voice: "petal", level: -20 } },
    miss: { phrase: "0:2 1:3", voice: "thumb", on: "scale", octave: 0, level: -15 },
    slip: { phrase: "2:2 0:4", voice: "thumb", on: "scale", octave: 0, level: -15, body: { voice: "petal", level: -26 } },
    dark: { phrase: "4:2 0~:5", voice: "gourd", on: "scale", octave: 0, level: -18, body: { voice: "petal", level: -18 } },
    light: { phrase: "0:1 2:1 4:5", voice: "thumb", on: "chord", octave: 1, level: -17 },
    walk: { phrase: "0 3 0 3 0 3", voice: "log", on: "scale", octave: 0, level: -15 },
    wind: { phrase: "0:4 0:7", voice: "petal", on: "drum", level: -23 },
    yawn: { phrase: "6:2 4~:3 0~:7", voice: "gourd", on: "scale", octave: 0, level: -17 },
    dim: { phrase: "0:2", voice: "petal", on: "drum", level: -23 },
    cheer: { phrase: "0:2 2:3", voice: "balafon", on: "chord", octave: 0, level: -12 },
    daisy: { phrase: "2:1 4:5", voice: "thumb", on: "chord", octave: 1, level: -15 },
    soft: { phrase: "2:2 0:5", voice: "thumb", on: "chord", octave: 0, level: -14 },
    tap: { phrase: "0", voice: "log", on: "chord", octave: 1, level: -18 },
    step: { phrase: "0", voice: "door", on: "chord", octave: 1, level: -19 },
  },
})
