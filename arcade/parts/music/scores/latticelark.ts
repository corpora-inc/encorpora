// First Light: a garden before sunrise, and a puzzle that lets the sun up.
//
// Hindustani in its bones: one tonic that never moves, a tanpura under all of
// it, and melody where other music has chords. The scale is the dawn scale
// Bhairav in its shruti (16/15 and 8/5, a hair over the tonic and the fifth).
// The cycle is rupak, seven beats as 3 + 2 + 2, and its first beat is the empty
// one: the deep drum is silent just where other music puts its weight. A flute
// wanders outside time; a sitar answers inside it. No composition is quoted;
// the tunes are new.
//
// The one idea: solving is sunrise. With one square left the second step rises
// from 16/15 to 9/8; when the last goes in the sixth rises too, 8/5 to 5/3, and
// the same tunes are in full daylight. They stay there until the next puzzle.
//
// Each garden is another dawn: a home, a pace and a scale of its own out of the
// ten thaats, chosen so that the same thing happens in all of them. One note
// rises with one square left, and one more when the last goes in: Khamaj to
// Bilawal to Kalyan, Bhairavi to Asavari to Kafi. garden(id) gives the score as
// a garden has it.
//
// For Latticelark, beside its sound.ts (`sound.score.listen`, src/game/score.ts):
//   Moods. Each is a state of the same name: to(mood), for title shelf lesson
//     thinking nearly last hint tangled won card problem hatched asleep. "end": stop().
//     hatched and asleep are played once and go on to card by themselves.
//   Levels. set({ progress: squares filled / squares, intensity: numbers put in
//     over the last 30 s / 8 }). In won and hatched give
//     both as 1. danger is not used: nothing here can be lost.
//   Acts, as sounds, all with the act's own weight where it has one:
//     put        sound("put", { degree: digit - 1, weight })   1 is the tonic, 8 its octave, always
//     roll       sound("roll", { degree: digit - 1 })          clash     sound("clash", { degree: digit - 1 })
//     erase      sound("erase", { degree: digit - 1 })         number    sound("number", { degree: digit - 1 })
//     undo redo  sound("undo" | "redo", { degree: digit - 1 })
//     bloom      sound("bloom", { degree: count - 1, weight: count / 3 })
//     pencil     sound(on ? "pencil" : "rub")                  no        sound("no")
//     choose look why yours click crack    the sound of the same name; look and why with { degree: turn % 3 }
//   Acts, as cues: start good asleep visitor   cue(the same name); the egg opening cue("hatched"); the last square cue("won"), or, on a board done together, cue("together")
//   sing, in place of `chirp`: for each note, when it comes, sound(bird, { degree: rung(bird, note.step), weight: 0.6 })
//     where bird is the id of the one worn and rung is below: each bird has five
//     notes of its own out of the raga, and every tune still ends on the tonic.
//     Give `beat` as one step of the score, 0.25 s (a finished tune: 0.25, or 0.5 when it is short).
//     Signature: that song, a note longer for each row, column and box.

import { thaatAsavari, thaatBhairav, thaatBhairavi, thaatBilawal, thaatKafi, thaatKalyan, thaatKhamaj, thaatMarwa, thaatPurvi } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { inShruti, ratios } from "../tuning.ts"
import { air, shaken, skin, string, struck } from "../voices.ts"

/** The five steps of the scale each bird sings. */
export const BIRDS: Readonly<Record<string, readonly number[]>> = {
  lark: [0, 2, 3, 4, 6],
  wren: [0, 1, 3, 4, 6],
  finch: [0, 2, 4, 5, 6],
  kingfisher: [0, 2, 3, 5, 6],
  owl: [0, 1, 3, 4, 5],
  hummingbird: [0, 1, 2, 4, 6],
  nightingale: [0, 1, 2, 3, 5],
  sunbird: [0, 1, 2, 4, 5],
}
/** A step of a puzzle's tune (five to the octave) as a degree of the scale (seven to it). */
export const rung = (bird: string, step: number): number => (((BIRDS[bird] ?? BIRDS["lark"]) as readonly number[])[((step % 5) + 5) % 5] as number) + 7 * Math.floor(step / 5)

/** One note of the night has gone: the second step is 9/8. The ear knows it as Nat Bhairav. */
const halfLight = ratios("Bhairav with a natural second", [[1, 1], [9, 8], [5, 4], [4, 3], [3, 2], [8, 5], [15, 8]])
const daylight = inShruti(thaatBilawal)

export const SCORE = defineScore({
  id: "first-light",
  title: "First Light",
  about: "A quiet puzzle in a garden at dawn. The scale Bhairav in its shruti over a tanpura, seven beats whose first is empty, flute, sitar, soft tabla and birds; solving it lets two notes rise into daylight.",
  tonic: 142.4,
  scale: inShruti(thaatBhairav),
  pure: false,
  meter: meter(4, 4, 4, 4, 4, 4, 4),
  bpm: 60,
  feel: { human: 8 },
  rush: 0.06,
  space: { seconds: 2.3, bright: 4600, before: 22, level: -8, echo: { steps: 3, back: 0.28, bright: 2300, level: -12 } },
  trim: 12,

  voices: {
    tanpura: string({ at: 0.12, edge: 1, sustain: 4.2, gut: 0.05, stiff: 0.00002, buzz: 0.6, body: [[330, 1.5, 1.6], [760, 2, 2.4], [1500, 2, 2]], ring: true, bright: 34, room: 0.3 }),
    reeds: air({ partials: [1, 0.62, 0.5, 0.3, 0.24, 0.15, 0.12, 0.08, 0.05], wide: 11, breath: 0.12, breathAt: [2600, 1.2], body: [[420, 3, 0.8], [900, 4, 0.6]], spread: 0.5, attack: 2.2, release: 2.6, bright: 9, room: 0.35 }),
    bansuri: air({ partials: [1, 0.42, 0.13, 0.07, 0.02], wide: 7, breath: 0.24, breathAt: [2700, 1.3], body: [[700, 2, 0.5]], spread: 0.2, attack: 0.16, release: 0.45, glide: 0.34, vibrato: { rate: 4.3, cents: 18, after: 0.7 }, room: 0.6, echo: 0.3 }),
    sitar: string({ at: 0.09, edge: 0.75, sustain: 1.9, gut: 0.2, stiff: 0.00012, buzz: 0.16, body: [[260, 3, 0.6], [780, 3, 0.8], [2100, 4, 0.5]], ring: true, bright: 15, glide: 0.14, room: 0.35, echo: 0.2 }),
    veena: string({ at: 0.14, edge: 0.7, sustain: 2.4, gut: 0.3, stiff: 0.00009, body: [[170, 2, 0.8], [480, 3, 0.6]], release: 0.4, bright: 12, room: 0.25 }),
    mandal: string({ at: 0.16, edge: 0.9, sustain: 2.6, gut: 0.16, stiff: 0.00022, body: [[1200, 2, 0.5], [3100, 3, 0.5]], ring: true, bright: 13, room: 0.55, echo: 0.3 }),
    tin: skin({ tune: 284.8, head: "loaded", t60: 0.75, drop: 0.15, edge: 0.55, slap: [2400, 3, 0.22], room: 0.28 }),
    na: skin({ tune: 284.8, head: "loaded", t60: 0.3, drop: 0.2, edge: 0.95, slap: [3300, 2.5, 0.42], room: 0.25 }),
    bayan: skin({ tune: 106.8, head: "loaded", t60: 0.85, drop: 3.2, edge: 0.42, slap: [420, 7, 0.14], room: 0.18 }),
    whistle: air({ partials: [1, 0.2, 0.05], wide: 5, breath: 0.09, breathAt: [4200, 1], body: [], spread: 0.12, attack: 0.018, release: 0.16, vibrato: { rate: 7, cents: 10, after: 0.1 }, room: 0.55, echo: 0.45 }),
    warble: air({ partials: [1, 0.1, 0.12], wide: 6, breath: 0.12, breathAt: [4800, 1], body: [], spread: 0.12, attack: 0.012, release: 0.12, vibrato: { rate: 19, cents: 34, after: 0.02 }, room: 0.55, echo: 0.45 }),
    petal: air({ partials: [], wide: 0, breath: 1, breathAt: [2500, 1.5], body: [], spread: 0.9, attack: 0.09, release: 0.75, room: 0.35 }),
    breeze: air({ partials: [], wide: 0, breath: 1, breathAt: [1300, 1.7], body: [[2400, 2, 0.4]], spread: 1, attack: 3.2, release: 4.8, room: 0.15 }),
    paper: shaken({ at: 3900, q: 1.3, long: 0.075, seeds: 16, room: 0.12 }),
    twig: struck({ rings: [[1, 1, 0.09], [2.57, 0.45, 0.05], [4.3, 0.2, 0.03]], around: 712, fixed: 712, beater: [2300, 2.5, 0.35], room: 0.2 }),
  },

  motifs: {
    // The flute's, outside the beat: how a day comes.
    wake: ".:4 0:6 1~:4 2~:6 1~:8 | 1:4 0~:16 .:8",
    rise: "2:4 3~:4 5~:8 4~:12 | 3:4 4~:2 3~:2 2~:6 1~:14",
    high: "4:4 5~:4 6~:4 7~:16 | 7:6 8*:4 7~:6 6~:4 5~:8",
    settle: "7:4 6~:4 5~:8 4~:6 3~:6 | 2:4 1~:8 0~:16",
    // The sitar's, in time. None of them begins on the one: it is left empty.
    gat: ".:4 2:2 3:2 4:4 5:6 4:2 3:4 2:2 1:2",
    turn: "4:2 5:2 7:4 6:2 5:2 4:8 3?:2 2:2 3:4",
    upper: ".:4 5:2 5?:2 7:4 7:8 8*:4 7:4",
    home: ".:4 4:2 3:2 2:4 1:8 0:8",
    run: "0 1 2 3 4 5 6 7 6 5 4 3 4:2 5 4 3 2 3:2 2 1 0:6",
    call: ".:9 7:1 9:1 8~:3 .:4 9:1 7:2 .:7",
  },
  sections: {
    low: { chords: "[0,4] | [0,4] | [0,3] | [0,4]" },
    mid: { chords: "[0,4] | [0,3] | [0,3] | [0,4]" },
    upper: { chords: "[0,6] | [0,6] | [0,4] | [0,4]" },
    evening: { chords: "[0,3] | [0,3] | [0,4] | [0,3]" },
    day: { chords: "[0,4] | [0,2,4] | [0,3] | [0,4]" },
    dawn: { chords: "[0,4] | [0,2,4]" },
    dusk: { chords: "[0,3] | [0,4]" },
  },
  states: {
    title: { form: "low upper", tempo: 14 / 15, fade: 2.5 },
    thinking: { form: "low mid low upper mid evening", fade: 2.6 },
    lesson: { form: "mid low", fade: 2 },
    nearly: { form: "upper mid", land: "beat", fade: 1.6 },
    last: { form: "upper", scale: halfLight, tempo: 15 / 14, land: "beat", fade: 1.4, pickup: { voice: "mandal", phrase: "0 1 2 3 4 5 6 7", level: -22 } },
    hint: { form: "evening", tempo: 14 / 15, land: "beat", fade: 2 },
    tangled: { form: "evening low", tempo: 7 / 8, land: "beat", fade: 2.2 },
    won: { form: "day", scale: daylight, tempo: 6 / 5, land: "beat", fade: 0.9 },
    card: { form: "day dusk", scale: daylight, fade: 1.6 },
    shelf: { form: "mid evening", tempo: 16 / 15, fade: 1.4 },
    problem: { form: "low", tempo: 7 / 8, land: "beat", fade: 2.4 },
    hatched: { form: "dawn", scale: daylight, tempo: 6 / 5, land: "beat", next: "card", fade: 0.9 },
    asleep: { form: "dusk", scale: daylight, tempo: 7 / 8, land: "beat", next: "card", fade: 1.4 },
  },

  layers: {
    // Four strings in twenty-three steps under a bar of twenty-eight: they meet the one every twenty-third bar.
    tanpura: { part: "figure", voice: "tanpura", in: "title thinking lesson nearly last hint tangled won card shelf problem hatched asleep", phrase: "c-1:5 0:5 0:5 -7:8", vary: 0, steady: true, level: -19, pan: -0.12 },
    reeds: { part: "chords", voice: "reeds", in: "title thinking lesson nearly last hint tangled won card shelf problem hatched asleep", count: 3, between: [135, 440], level: -25, arc: "7675867", pan: 0.1 },
    breeze: { part: "figure", voice: "breeze", in: "title thinking lesson hint tangled card shelf problem", phrase: ".:9 0:19 .:13", vary: 0, steady: true, level: -33, arc: "78596" },
    flute: { part: "line", voice: "bansuri", in: "title thinking lesson tangled card asleep", plan: "wake . rise|rise? .. high . settle .. | wake? .. rise+1 . settle ... | high? . settle .. ", fit: "free", octave: 1, level: -20, arc: "78697.8", pan: 0.14 },
    sitar: { part: "line", voice: "sitar", in: "thinking nearly last won card shelf hatched", plan: ". gat gat? turn . gat upper home .. | gat|turn upper? . run|turn home' ... | gat+1 gat home' ..", fit: "free", octave: 1, level: -14.5, over: { intensity: 0.22 }, arc: "7867.", pan: -0.16 },
    // Past the half, the flute takes up what the sitar has said, a bar behind it.
    answer: { part: "double", of: "sitar", voice: "bansuri", in: "thinking last won", after: 28, octave: 0, level: -25, over: { progress: 0.5 }, pan: 0.28 },
    low: { part: "figure", voice: "veena", in: "thinking nearly last won card shelf hatched", phrase: [".:12 c0:8 c-1:6 c0?:2", ".:12 c0:4 1:4 0:8", ".:12 c-1:8 0:8"], vary: 0.3, level: -20, over: { intensity: 0.3 }, arc: "778.6", push: 5 },
    tin: { part: "figure", voice: "tin", in: "thinking nearly last won card shelf hatched", phrase: ["0:4 0:8 0:8 0:8", "0:4 0:2 0?:6 0:8 0:3 0?:5", "0:3 0?:1 0:8 0:6 0?:2 0:8"], vary: 0.4, octave: 1, level: -20, over: { intensity: 0.3 }, arc: "7868767", pan: 0.16 },
    na: { part: "figure", voice: "na", in: "thinking nearly last won card shelf hatched", phrase: [".:8 0:8 0:8 0:2 0?:2", ".:8 0:2 0?:6 0:8 0?:1 0?:1 0:2", ".:6 0?:2 0:7 0?:1 0:8 0:4"], vary: 0.4, octave: 1, level: -23, over: { intensity: 0.3 }, arc: "7868767", pan: 0.16 },
    bayan: { part: "figure", voice: "bayan", in: "thinking nearly last won card hatched", phrase: [".:12 4:8 4:6 4?:2", ".:12 4:4 .:2 4?:2 4:8", ".:12 4:7 4?:1 4:8"], vary: 0.25, octave: -1, level: -18, over: { intensity: 0.38 }, arc: "7867", push: 4 },
    // The quick hand: eleven steps against the twenty-eight.
    laggi: { part: "figure", voice: "na", in: "nearly last won", phrase: "0? . 0 0? . 0? . 0 . 0? .", vary: 0.6, octave: 1, level: -28, over: { intensity: 0.4 }, pan: -0.2 },
    jhala: { part: "figure", voice: "sitar", in: "last won", phrase: ["7 7? . 7 7? . 7 .", "7 . 7? 7 . 7? 7 7?"], vary: 0.4, octave: 1, level: -25, over: { progress: 0.6 }, pan: -0.3 },
    harp: { part: "figure", voice: "mandal", in: "title shelf card won hatched", phrase: ".:12 0 1 2 3 4 5 6 7:9 .:34", vary: 0, steady: true, octave: 0, level: -24, arc: "78.6", pan: 0.3 },
    bells: { part: "drops", voice: "mandal", in: "lesson hint problem tangled", every: 19, grid: 4, notes: "0:4 2:4 4:4 7:4", octave: 1, level: -24, pan: 0.25 },
    birds: { part: "line", voice: "whistle", in: "title thinking card shelf", plan: ".. call ... call+2 . .... ~call .. <call+1 .....", fit: "free", octave: 2, level: -28, arc: "7698.", pan: 0.4 },
    wrens: { part: "drops", voice: "warble", in: "title thinking lesson card shelf won", every: 41, grid: 1, notes: "4:1 7:1 9:1 11:2", octave: 2, level: -29, pan: -0.42 },
  },

  cues: {
    start: { on: "now", parts: [{ voice: "mandal", phrase: "0 2 3 4 6 7:6", level: -17, octave: 1 }], duck: { by: 2, seconds: 0.8 } },
    won: { on: "now", chord: "[0,2,4]", parts: [{ voice: "mandal", phrase: "0 1 2 3 4 5 6 7 8 9 11:1 14!:8", level: -17 }, { voice: "sitar", phrase: ".:3 c0+c1:4 c2+c3:4 c3!:8", level: -19 }, { voice: "bayan", phrase: ".:11 4:4", level: -13, octave: -1 }, { voice: "petal", phrase: "0:8", level: -30 }], duck: { by: 4, seconds: 1.6 } },
    // Two of them: the flute and the sitar say the end of it by turns, and the sun comes up without a trumpet.
    together: { on: "now", chord: "[0,2,4]", parts: [{ voice: "bansuri", phrase: "4:3 3:1 2:4 .:8 0:8", level: -17, octave: 1 }, { voice: "sitar", phrase: ".:8 2:3 1:1 0:4 0:8", level: -18, octave: 1 }, { voice: "petal", phrase: ".:16 0:6", level: -31 }], duck: { by: 3, seconds: 1.4 } },
    good: { on: "now", parts: [{ voice: "sitar", phrase: "0 2 4 7:5", level: -15, octave: 1 }, { voice: "mandal", phrase: ".:4 9 11:4", level: -20, octave: 1 }], duck: { by: 3, seconds: 0.9 } },
    hatched: { on: "beat", chord: "[0,2,4]", parts: [{ voice: "mandal", phrase: "0 2 4 7 9 11 14!:9", level: -15, octave: 0 }, { voice: "bansuri", phrase: ".:4 7:2 8~:2 9~:8", level: -17, octave: 1 }, { voice: "petal", phrase: "0:6", level: -30 }], duck: { by: 4, seconds: 1.6 }, next: "hatched" },
    asleep: { on: "now", parts: [{ voice: "veena", phrase: "4:3 3:3 2:8", level: -15 }], duck: { by: 2, seconds: 0.9 }, next: "asleep" },
    visitor: { on: "now", parts: [{ voice: "twig", phrase: "0:1 0:3", level: -20, octave: 2 }, { voice: "mandal", phrase: ".:4 4:2 6:1 7:5", level: -18, octave: 1 }, { voice: "warble", phrase: ".:7 11 9 11:2", level: -26, octave: 2 }] },
  },
  sounds: {
    put: { phrase: "0:4", voice: "sitar", on: "scale", octave: 1, level: -13, body: { voice: "twig", level: -20 } },
    roll: { phrase: "0:2", voice: "mandal", on: "scale", octave: 1, level: -20 },
    clash: { phrase: "0:1 1?:2", voice: "veena", on: "scale", level: -16, body: { voice: "twig", level: -20 } },
    erase: { phrase: "0:1", voice: "veena", on: "scale", octave: 1, level: -20, body: { voice: "petal", level: -26 } },
    undo: { phrase: "1:1 0:2", voice: "veena", on: "scale", octave: 1, level: -17 },
    redo: { phrase: "-1:1 0:2", voice: "veena", on: "scale", octave: 1, level: -17 },
    pencil: { phrase: "0", voice: "paper", on: "drum", level: -20 },
    rub: { phrase: "0 0", voice: "paper", on: "drum", level: -21 },
    choose: { phrase: "0", voice: "twig", on: "drum", level: -27 },
    click: { phrase: "0", voice: "tin", on: "drum", level: -22 },
    no: { phrase: "0", voice: "bayan", on: "drum", level: -18 },
    bloom: { phrase: "0:1 2:1 4:5", voice: "mandal", on: "scale", octave: 1, level: -17, body: { voice: "petal", level: -24 }, duck: 2 },
    number: { phrase: "0 2 4 7:4", voice: "mandal", on: "scale", octave: 1, level: -19 },
    look: { phrase: "4:1 7:4", voice: "mandal", on: "scale", octave: 1, level: -18 },
    why: { phrase: "2 4 7:4", voice: "mandal", on: "scale", octave: 1, level: -18 },
    // Handed over: a step up, and left there, as a question is.
    yours: { phrase: "4:1 6:1 8:4", voice: "veena", on: "scale", octave: 1, level: -15, body: { voice: "twig", level: -26 } },
    crack: { phrase: "0:2 0?", voice: "twig", on: "drum", level: -16, body: { voice: "paper", level: -17 } },
    lark: { phrase: "0:1", voice: "whistle", on: "scale", octave: 2, level: -17 },
    wren: { phrase: "0:1", voice: "warble", on: "scale", octave: 2, level: -19 },
    finch: { phrase: "0:1", voice: "warble", on: "scale", octave: 2, level: -18, body: { voice: "paper", level: -34 } },
    kingfisher: { phrase: "0:1", voice: "whistle", on: "scale", octave: 2, level: -18, body: { voice: "twig", level: -30 } },
    owl: { phrase: "0:2", voice: "bansuri", on: "scale", octave: 1, level: -16 },
    hummingbird: { phrase: "0:1 1?:1", voice: "warble", on: "scale", octave: 2, level: -20 },
    nightingale: { phrase: "0:2", voice: "whistle", on: "scale", octave: 2, level: -17 },
    sunbird: { phrase: "0:2", voice: "bansuri", on: "scale", octave: 2, level: -17 },
  },
})

/** A garden's home, its pace, and its three lights: before, with one square left, and when it is solved. */
const GARDENS = {
  morning: { tonic: 142.4, bpm: 60, night: SCORE.scale, half: halfLight, day: daylight },
  orchard: { tonic: 159.4, bpm: 64, night: inShruti(thaatKafi), half: inShruti(thaatKhamaj), day: inShruti(thaatBilawal) },
  glasshouse: { tonic: 168.7, bpm: 58, night: inShruti(thaatKhamaj), half: inShruti(thaatBilawal), day: inShruti(thaatKalyan) },
  frost: { tonic: 134.6, bpm: 54, night: inShruti(thaatAsavari), half: inShruti(thaatKafi), day: inShruti(thaatKhamaj) },
  lantern: { tonic: 127.1, bpm: 62, night: inShruti(thaatPurvi), half: inShruti(thaatMarwa), day: inShruti(thaatKalyan) },
  rose: { tonic: 150.9, bpm: 56, night: inShruti(thaatBhairavi), half: inShruti(thaatAsavari), day: inShruti(thaatKafi) },
} as const
type Garden = keyof typeof GARDENS

const inGarden = (id: Garden): typeof SCORE => {
  const { tonic, bpm, night, half, day } = GARDENS[id]
  const up = tonic / SCORE.tonic
  // The drums and the twig are tuned to the home note, and move with it.
  const { tin, na, bayan, twig } = SCORE.voices
  const states = Object.fromEntries(Object.entries(SCORE.states).map(([k, s]) => [k, "scale" in s && s.scale === halfLight ? { ...s, scale: half } : "scale" in s && s.scale === daylight ? { ...s, scale: day } : s])) as typeof SCORE.states
  return defineScore({
    ...SCORE,
    tonic,
    bpm,
    scale: night,
    states,
    voices: { ...SCORE.voices, tin: { ...tin, tune: tin.tune * up }, na: { ...na, tune: na.tune * up }, bayan: { ...bayan, tune: bayan.tune * up }, twig: { ...twig, tune: twig.tune * up } },
  })
}
/** The score as a child's garden has it. An id not known is the morning. */
export const garden = (id: string): typeof SCORE => (Object.hasOwn(GARDENS, id) && id !== "morning" ? inGarden(id as Garden) : SCORE)
/** Every garden, for the tests: each is a score of its own. */
export const ALL: readonly (typeof SCORE)[] = Object.keys(GARDENS).map(garden)
