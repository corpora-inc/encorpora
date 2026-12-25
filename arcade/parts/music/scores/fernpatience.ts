// Four Small Dances: patience on moss, with a consort hidden in the ferns.
//
// An old European house music, in the tuning such rooms had: Werckmeister's
// third temperament of 1691, where every key can be played and no two are
// alike. A minuet's slow three, walked and not danced; a small harpsichord
// that breaks its chords, a lute with its strings damped, a wooden flute,
// bowed gambas and a reed. The manner is the time's (a bass that walks, parts
// that answer, the bar regrouped in twos before a close). No piece is quoted.
//
// The one idea: each suit has a key, an instrument and a dance of its own.
//   berry     C, the purest thirds there are here (390 cents)   harpsichord
//   fern      D, the dorian on it, narrower and cooler          wooden flute
//   maple     F, open, over a drone                             damped lute
//   mushroom  A flat, whose third is a full 408: strange velvet  reed
// The long form walks through all four, so an hour at the table is a walk
// round the wood. When a suit is finished its own dance is played, once.
//
// For Fernpatience, beside or in place of its sound.ts (`Sound.score`, src/game/score.ts):
//   scene({ state, home }): to(state), for title shelf deal run nearly stuck
//     flying won problem; "end": stop(). While a suit's dance plays (beat().state
//     is berry, fern, maple or mushroom) let deal, run and nearly wait: it goes
//     on to deal by itself. won is danced once and goes on to rest, under the card.
//   set({ progress: home, intensity: 0.25 + 0.15 * (cards moved or sent home in the last 12 s) })
//     danger: not used; nobody is chased here.
//   did(action, { weight, step, voice }), as sounds:
//     home       sound(HOMES[voice], { degree: step, weight })   the ace is the key's own note, the eighth card its octave
//     lay        sound("lay", { degree: 4 - 4 * weight, weight })   more cards, lower
//     lift draw  the same, with weight                around turn no back undo click page dig tickle    by name
//     hint       { degree: turn % 3 }                 whirl   { degree: step }
//     guest      sound(flies ? "bird" : "guest", { degree: step % 5 })
//     caught(n)  sound("caught", { degree: n / 4, weight: 0.3 + n / 80 })
//   did(...), as cues:
//     suit       cue(SUITS[voice]), and its dance follows
//     win stuck good soft roll    the same name
//   Signature: a card's snap with one plucked string under it.

import { type BookMode, aeolian, dorian, ionian, lydian } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { type Scale, WERCKMEISTER } from "../tuning.ts"
import { air, shaken, skin, string, struck } from "../voices.ts"

/** The suits as the game counts them: 0 berry, 1 fern, 2 maple, 3 mushroom. */
export const SUITS = ["berry", "fern", "maple", "mushroom"] as const
export const HOMES = ["homeBerry", "homeFern", "homeMaple", "homeMushroom"] as const

/** A mode on the k-th of the twelve keys, as this one keyboard has it: moving the tonic alone would move the temperament with it, and every key would be C. */
const on = (k: number, mode: BookMode): Scale => ({
  name: `${mode.name} on ${k}, ${WERCKMEISTER.name}`,
  cents: mode.cents.map((c) => WERCKMEISTER.semitone(k + c / 100) - WERCKMEISTER.semitone(k)),
  period: 1200,
})
const key = (k: number, mode: BookMode, down = 0) => ({ scale: on(k, mode), shift: WERCKMEISTER.semitone(k) - 1200 * down })
const FERN = key(2, dorian)
const MAPLE = key(5, ionian, 1)
const MUSHROOM = key(8, lydian, 1)
const DUSK = key(9, aeolian, 1)

export const SCORE = defineScore({
  id: "four-small-dances",
  title: "Four Small Dances",
  about: "Patience on a woodland floor. A slow minuet for harpsichord, damped lute, wooden flute, gambas and a reed in Werckmeister's temperament, where each suit has a key of its own color.",
  tonic: 179.6,
  scale: on(0, ionian),
  pure: false,
  meter: meter(4, 4, 4),
  bpm: 72,
  feel: { swing: 0.54, swingUnit: 2, human: 9 },
  rush: 0.05,
  space: { seconds: 1.8, bright: 3900, before: 14, level: -8 },
  trim: 10,

  voices: {
    spinet: string({ at: 0.09, edge: 0.95, sustain: 1.5, gut: 0.2, stiff: 0.00008, body: [[290, 2, 0.6], [820, 2, 0.6], [2300, 3, 0.4]], release: 0.1, bright: 17, room: 0.35 }),
    lute: string({ at: 0.27, edge: 0.25, sustain: 0.75, gut: 1.3, stiff: 0.00003, body: [[190, 3, 0.7], [390, 3, 0.7]], ring: true, bright: 12, room: 0.32 }),
    traverso: air({ partials: [1, 0.5, 0.16, 0.1, 0.03], wide: 8, breath: 0.2, breathAt: [2100, 1.3], body: [[560, 2, 0.4]], spread: 0.2, attack: 0.085, release: 0.24, glide: 0.1, vibrato: { rate: 4.7, cents: 11, after: 0.6 }, room: 0.55 }),
    gamba: air({ partials: [1, 0.75, 0.6, 0.42, 0.34, 0.22, 0.17, 0.12, 0.09, 0.06], wide: 9, breath: 0.1, breathAt: [2200, 1.4], body: [[230, 3, 0.8], [510, 3, 0.7]], spread: 0.25, attack: 0.11, release: 0.35, bright: 14, room: 0.3 }),
    viols: air({ partials: [1, 0.66, 0.44, 0.3, 0.2, 0.13, 0.08, 0.05], wide: 20, breath: 0.14, breathAt: [2500, 1.2], body: [[400, 3, 0.6], [1050, 4, 0.5]], spread: 0.55, attack: 0.8, release: 1.4, bright: 9, room: 0.45 }),
    reed: air({ partials: [1, 0.08, 0.6, 0.07, 0.34, 0.05, 0.19, 0.03, 0.08], wide: 7, breath: 0.12, breathAt: [1900, 1.2], body: [[720, 3, 0.4]], spread: 0.18, attack: 0.05, release: 0.18, bright: 12, vibrato: { rate: 5.1, cents: 9, after: 0.5 }, room: 0.45 }),
    chime: struck({ rings: [[1, 1, 1.2], [2.74, 0.24, 0.4], [5.3, 0.1, 0.12]], around: 720, beater: [2600, 3, 0.08], rough: 12, bright: 12, room: 0.5 }),
    tabor: skin({ tune: 134.7, head: "plain", t60: 0.32, drop: 1.4, edge: 0.45, slap: [800, 6, 0.3], room: 0.22 }),
    moss: skin({ tune: 118, head: "plain", t60: 0.14, drop: 2.6, edge: 0.15, slap: [480, 9, 0.35], room: 0.12 }),
    card: shaken({ at: 3700, q: 1.1, long: 0.022, seeds: 7, room: 0.2 }),
    riffle: shaken({ at: 3300, q: 1.4, long: 0.3, seeds: 24, room: 0.22 }),
    page: air({ partials: [], wide: 0, breath: 1, breathAt: [2900, 1.3], body: [], spread: 0.7, attack: 0.04, release: 0.2, room: 0.25 }),
    wood: air({ partials: [], wide: 0, breath: 1, breathAt: [800, 1.9], body: [[1700, 3, 0.5]], spread: 1, attack: 3.4, release: 5, room: 0.15 }),
  },

  motifs: {
    bow: "4:4 2:2 3:2 4:4 | 5:6 4:2 2:4",
    curtsy: "3:4 1:2 2:2 3:4 | 2*:6 1:2 0:4",
    stepping: "7:2 6:2 5:4 4:4 | 3:2 2:2 1*:8",
    hop: "0:2 2:2 1:2 3:2 2:2 4:2 | 5:4 7*:8",
    sigh: "5:8 4~:4 | 3:8 2~:4",
    glint: "9:2 7:2 8*:8",
  },
  sections: {
    berry: { chords: "0 | 4/-1 | 5/-2 | 3/-4 | 0/2 | 1^7 | 4sus/-3 | 4/-3" },
    berries: { chords: "0/2 | 3 | 1^6 | 4/-3 | 5/-2 | 3/-4 | 4^7/-3 | 0" },
    fern: { chords: "0 | 3/0 | 0 | 6/-1 | 2 | 3/-4 | 4/-3 | 0", ...FERN },
    maple: { chords: "0 | 3/0 | 0 | 4/0 | 5 | 1^7 | 4sus | 4^7/-1", ...MAPLE },
    mushroom: { chords: "0^7 | 1/0 | 0^7 | 1/0 | 5^7 | 2 | 1^7 | 4sus", ...MUSHROOM },
    dusk: { chords: "0 | 3/0 | 6/-1 | 2 | 5/-2 | 3/-4 | 4sus/-3 | 4/-3", ...DUSK },
    feast: { chords: "0 | 3/0 | 4/-1 | 0 | 5/-2 | 1^6 | 4^7/-3 | 0" },
    close: { chords: "3 | 0/2 | 4sus/-3 | 0" },
  },
  states: {
    title: { form: "berry fern", tempo: 15 / 16, fade: 2.2 },
    deal: { form: "berry berries fern maple berry mushroom dusk", fade: 2 },
    shelf: { form: "maple berries", fade: 1.4 },
    run: { form: "berries maple", tempo: 10 / 9, fade: 1.4 },
    nearly: { form: "dusk", tempo: 15 / 16, fade: 2 },
    stuck: { form: "close dusk", tempo: 8 / 9, land: "beat", fade: 2 },
    flying: { form: "feast", tempo: 5 / 4, land: "beat", fade: 1 },
    won: { form: "feast", tempo: 6 / 5, land: "beat", next: "rest", fade: 0.8 },
    rest: { form: "berries maple", tempo: 15 / 16, fade: 2 },
    problem: { form: "maple", tempo: 8 / 9, land: "beat", fade: 2.2 },
    berry: { form: "berries", tempo: 9 / 8, land: "beat", next: "deal", fade: 1 },
    fern: { form: "fern", tempo: 9 / 8, land: "beat", next: "deal", fade: 1 },
    maple: { form: "maple", tempo: 9 / 8, land: "beat", next: "deal", fade: 1 },
    mushroom: { form: "mushroom", tempo: 9 / 8, land: "beat", next: "deal", fade: 1 },
  },

  layers: {
    wood: { part: "figure", voice: "wood", in: "title deal shelf nearly stuck rest problem", phrase: ".:7 0:17 .:11", vary: 0, steady: true, level: -30, arc: "78697" },
    viols: { part: "chords", voice: "viols", in: "title deal run nearly stuck flying won rest problem mushroom", count: 3, between: [170, 560], level: -20, arc: "76785" },
    gamba: { part: "figure", voice: "gamba", in: "deal shelf run flying won rest berry fern maple mushroom", phrase: ["c0:8 c0?:4", "c0:4 c1:4 c2:4", "c0:12", "c0:4 .:4 c2:4"], vary: 0.3, bass: true, octave: -1, level: -22, over: { intensity: 0.08 }, arc: "7678", push: 6 },
    spinet: { part: "figure", voice: "spinet", in: "title deal shelf run flying won rest berry fern maple mushroom", phrase: ["c0:2 c1:2 c2:2 c3:2 c2?:2 c1:2", "c0+c2:4 c3:2 c2:2 c1:2 c2?:2", "c0:2 c2:2 c1:2 c3:2 c2:2 c4?:2", "c0+c1:4 c2+c3:4 c1+c2?:4"], vary: 0.5, level: -16.5, arc: "76.7867", pan: -0.2 },
    // The bar in twos against its threes: eight steps under twelve, as such dances turn before a close.
    hemiola: { part: "figure", voice: "lute", in: "deal run flying won", phrase: "c1:3 c3?:1 c2:4", vary: 0.45, level: -19, over: { intensity: 0.45 }, arc: "7.867", pan: 0.24 },
    flute: { part: "line", voice: "traverso", in: "title deal run nearly rest fern won", plan: "bow . curtsy' .. | bow+1? . stepping . curtsy' ... | sigh . ~hop . hop|bow%+4 curtsy' .. ", octave: 1, level: -19, arc: "7869.78", pan: 0.1 },
    // Past a third of the cards home, the lute follows the flute at a bar.
    follows: { part: "double", of: "flute", voice: "lute", in: "deal run fern", after: 12, octave: -1, level: -18, over: { progress: 0.33 }, pan: -0.28 },
    lute: { part: "line", voice: "lute", in: "deal shelf maple stuck run", plan: "... hop . ... curtsy+2 .. | ... stepping|glint .. sigh-1 ...", octave: 1, level: -15, arc: "78.697", pan: -0.12 },
    reed: { part: "line", voice: "reed", in: "deal mushroom flying", sections: "mushroom feast", plan: "bow-1 . sigh ~bow . curtsy'", octave: 0, level: -21, pan: 0.2 },
    keys: { part: "line", voice: "spinet", in: "berry flying won", plan: "hop stepping|bow+2? hop+1? curtsy'", octave: 1, level: -18, pan: 0.12 },
    drone: { part: "figure", voice: "reed", in: "maple run", sections: "maple", phrase: "0+4:12", vary: 0, steady: true, octave: -1, level: -29, pan: -0.1 },
    tabor: { part: "figure", voice: "tabor", in: "run flying won berry fern maple mushroom", phrase: ["-3!:4 -3?:2 -3?:2 -3:4", "-3!:6 -3?:2 -3:2 -3?:2", "-3:4 -3:4 -3?:4"], vary: 0.4, octave: 0, level: -24, arc: "787", pan: 0.08 },
    chimes: { part: "drops", voice: "chime", in: "title nearly stuck problem shelf rest", every: 17, grid: 4, notes: "c2:4 c3:4 c4:4", octave: 1, level: -20, pan: 0.28 },
    still: { part: "drops", voice: "lute", in: "nearly stuck problem", every: 9, grid: 4, notes: "c1:4 c2:4 c3:4 c0:4", octave: 0, level: -12, pan: -0.2 },
  },

  cues: {
    berry: { on: "now", parts: [{ voice: "spinet", phrase: "0 1 2 3 4 5 6 7!:5", level: -15, octave: 1 }, { voice: "page", phrase: "0:4", level: -31 }], duck: { by: 3, seconds: 1 }, next: "berry" },
    fern: { on: "now", parts: [{ voice: "traverso", phrase: "4 5 4 2 4:2 7*!:6", level: -15, octave: 1 }, { voice: "page", phrase: "0:4", level: -31 }], duck: { by: 3, seconds: 1 }, next: "fern" },
    maple: { on: "now", parts: [{ voice: "lute", phrase: "0 2 4 7 4 7 9 11!:5", level: -11, octave: 1 }, { voice: "page", phrase: "0:4", level: -31 }], duck: { by: 3, seconds: 1 }, next: "maple" },
    mushroom: { on: "now", parts: [{ voice: "reed", phrase: "0:2 2 4 6:2 7!:6", level: -17, octave: 1 }, { voice: "page", phrase: "0:4", level: -31 }], duck: { by: 3, seconds: 1 }, next: "mushroom" },
    win: { on: "beat", chord: "0", parts: [{ voice: "spinet", phrase: "0 1 2 3 4 5 6 7 8 9 11 14!:7", level: -16, octave: 0 }, { voice: "traverso", phrase: ".:4 7:2 8:2 9:2 11*!:8", level: -17, octave: 1 }, { voice: "lute", phrase: ".:8 c0+c2:3 c3+c4+c6:7", level: -13 }, { voice: "tabor", phrase: ".:11 -3!:4", level: -19 }], duck: { by: 4, seconds: 1.6 }, next: "won" },
    stuck: { on: "now", parts: [{ voice: "lute", phrase: "c4:3 c3:3 c2:3 c1:7", level: -14, octave: 0 }], duck: { by: 2, seconds: 1.2 }, next: "stuck" },
    good: { on: "now", parts: [{ voice: "lute", phrase: "c0 c1 c2 c3:4", level: -12, octave: 1 }, { voice: "chime", phrase: ".:3 c4 c5 c6:5", level: -17, octave: 1 }], duck: { by: 3, seconds: 0.9 } },
    soft: { on: "now", parts: [{ voice: "lute", phrase: "c2:3 c1:6", level: -14, octave: 1 }] },
    // Burr tucks in, and rolls: the cards go by, and the tabor runs under them.
    roll: { on: "now", parts: [{ voice: "tabor", phrase: "-3? -3? -3 -3? -3 -3 -3! -3 -3 -3! -3 -3!:3", level: -18 }, { voice: "spinet", phrase: "0 2 1 3 2 4 3 5 4 6 5 7!:4", level: -19, octave: 1 }], duck: { by: 3, seconds: 1.4 } },
  },
  sounds: {
    lift: { phrase: "0", voice: "card", on: "drum", level: -18 },
    lay: { phrase: "0:2", voice: "lute", on: "chord", octave: 0, level: -14, body: { voice: "card", level: -13 } },
    draw: { phrase: "0", voice: "card", on: "drum", level: -16, body: { voice: "moss", level: -23 } },
    around: { phrase: "0:3", voice: "riffle", on: "drum", level: -20, body: { voice: "moss", level: -20 } },
    turn: { phrase: "4:1", voice: "lute", on: "chord", octave: 1, level: -21, body: { voice: "card", level: -17 } },
    homeBerry: { phrase: "0:4", voice: "spinet", on: "scale", octave: 1, level: -15, body: { voice: "card", level: -18 } },
    homeFern: { phrase: "0:3", voice: "traverso", on: "scale", octave: 1, level: -14, body: { voice: "card", level: -18 } },
    homeMaple: { phrase: "0:4", voice: "lute", on: "scale", octave: 1, level: -11, body: { voice: "card", level: -18 } },
    homeMushroom: { phrase: "0:3", voice: "reed", on: "scale", octave: 0, level: -16, body: { voice: "card", level: -18 } },
    no: { phrase: "0 0?", voice: "moss", on: "drum", level: -17 },
    back: { phrase: "0", voice: "moss", on: "drum", level: -19, body: { voice: "card", level: -21 } },
    undo: { phrase: "1:1 0:2", voice: "lute", on: "chord", octave: 1, level: -17, body: { voice: "card", level: -22 } },
    hint: { phrase: "2:2 4:4", voice: "chime", on: "chord", octave: 1, level: -18 },
    tickle: { phrase: "7 8:1", voice: "reed", on: "smooth", octave: 1, level: -23, gap: 0.12 },
    whirl: { phrase: "0:2", voice: "chime", on: "chord", octave: 1, level: -24, gap: 0.05 },
    guest: { phrase: "0:1 2:2", voice: "reed", on: "chord", octave: 1, level: -21 },
    bird: { phrase: "2:1 4:1", voice: "traverso", on: "chord", octave: 2, level: -21 },
    caught: { phrase: "0", voice: "lute", on: "scale", octave: 1, level: -18, body: { voice: "card", level: -17 }, gap: 0.03 },
    dig: { phrase: "0:2 0?:2 0:2", voice: "moss", on: "drum", level: -15, body: { voice: "riffle", level: -23 } },
    click: { phrase: "0", voice: "moss", on: "drum", level: -21 },
    page: { phrase: "0:1", voice: "page", on: "drum", level: -26 },
  },
})
