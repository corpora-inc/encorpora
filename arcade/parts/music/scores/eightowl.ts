// Round the Rafters: owls passing one tune about in the dark, a note each.
//
// The tuning is Ptolemy's even diatonic, the string cut at 12, 11, 10 and 9:
// four steps each a little wider than the last, and a third that is neither
// bright nor sad. The bar is ten, as three, two, three and two (the shape of
// jhaptal, turned round), so nobody's turn is quite as long as the last. The
// manner is a hocket: no pipe has the tune. Each owl holds one or two notes of
// it and waits for the others, as pipers do who share a scale between them.
// What is taken is the principle; no piece is quoted. Away from the table, on the
// title and the shelves, a psaltery tells the whole of it, once in a while.
//
// The one idea: a pipe for each player. Two at the table and two pipes trade;
// a third and a fourth come in as owls sit down, and nothing else brings one
// in. It is the game: my turn, yours, hers, and the tune is what goes round.
//
// For Eightowl (`Sound`, src/game/sound.ts): `intensity` is how many play
// (0.3 for two, 0.5 for three, 0.75 for four), and only that. As hands empty,
// `progress` brings the roof beam, and one card left is `danger`: the wings,
// and the state `close`. The child's own card is a harp that nobody else has.

import { defineScore, meter } from "../score.ts"
import { air, shaken, skin, string, struck } from "../voices.ts"
import { ptolemyEven, shift } from "../world.ts"

export const SCORE = defineScore({
  id: "round-the-rafters",
  title: "Round the Rafters",
  about: "Owls passing one tune about in the dark, a note each: hollow pipes in hocket over a plucked bass and a ten of three, two, three, two, in Ptolemy's even diatonic.",
  tonic: 244.3,
  scale: ptolemyEven,
  pure: false,
  meter: meter(3, 2, 3, 2),
  bpm: 74,
  feel: { human: 8 },
  rush: 0.05,
  space: { seconds: 1.7, bright: 3300, before: 16, level: -9 },
  trim: 12,

  voices: {
    // An owl: a stopped pipe, almost all fundamental, with the air heard first.
    hoot: air({ partials: [1, 0.05, 0.2, 0.02, 0.05], wide: 6, breath: 0.3, breathAt: [900, 1.5], body: [[420, 2, 0.6]], spread: 0.15, attack: 0.055, release: 0.2, glide: 0.09, room: 0.5 }),
    pipe: air({ partials: [1, 0.14, 0.3, 0.05, 0.1, 0.03], wide: 8, breath: 0.24, breathAt: [1600, 1.5], body: [[700, 2, 0.5]], spread: 0.18, attack: 0.045, release: 0.18, glide: 0.08, vibrato: { rate: 4.4, cents: 9, after: 0.5 }, room: 0.5 }),
    gut: string({ at: 0.24, edge: 0.3, sustain: 1.1, gut: 1, stiff: 0.00004, body: [[150, 3, 0.8], [330, 2, 0.6]], buzz: 0.05, bright: 10, ring: true, room: 0.16 }),
    psaltery: string({ at: 0.13, edge: 0.7, sustain: 1.7, gut: 0.35, stiff: 0.0001, body: [[310, 2, 0.6], [980, 2, 0.5]], ring: true, bright: 14, room: 0.36 }),
    // The child's, and only the child's: a small harp of gut, plucked near the middle.
    harp: string({ at: 0.38, edge: 0.55, sustain: 1.3, gut: 0.7, stiff: 0.00003, body: [[260, 2, 0.6], [620, 3, 0.7], [1500, 2, 0.4]], ring: true, bright: 15, room: 0.3 }),
    rafters: air({ partials: [1, 0.55, 0.3, 0.2, 0.1, 0.06], wide: 18, breath: 0.2, breathAt: [640, 1.4], body: [[350, 3, 0.6]], spread: 0.5, attack: 1.2, release: 1.8, bright: 7, room: 0.4 }),
    beam: struck({ rings: [[1, 1, 0.3], [2.6, 0.2, 0.1], [4.9, 0.1, 0.04]], around: 420, beater: [1500, 3, 0.16], rough: 20, body: [[300, 2, 0.5]], bright: 12, room: 0.26 }),
    bell: struck({ rings: [[1, 1, 1.7], [2.02, 0.3, 0.9], [2.74, 0.22, 0.5], [5.2, 0.08, 0.15]], around: 640, beater: [2400, 3, 0.07], rough: 10, bright: 12, room: 0.55 }),
    drum: skin({ tune: 122.2, head: "plain", t60: 0.34, drop: 1.7, edge: 0.3, slap: [720, 6, 0.25], room: 0.2 }),
    wing: shaken({ at: 2100, q: 0.9, long: 0.13, seeds: 16, room: 0.25 }),
    card: shaken({ at: 3300, q: 1.2, long: 0.024, seeds: 8, room: 0.18 }),
    riffle: shaken({ at: 2900, q: 1.3, long: 0.32, seeds: 26, room: 0.22 }),
    night: air({ partials: [], wide: 0, breath: 1, breathAt: [620, 1.7], body: [[1500, 3, 0.5]], spread: 1, attack: 3, release: 4.5, room: 0.15 }),
  },

  motifs: {
    who: "4:3 2:2 3:5 | 1:3 2:2 0:5",
    round: "0:2 1:1 2:2 4:3 3:2 | 2:3 1:2 2:5",
    reply: "5:3 4:2 2:3 1:2 | 0:10",
    // The same three, dealt out by the place in the bar: the first owl has its first and sixth steps, the second its third, fourth
    // and ninth, and so on round the table. So whatever each one chooses, no two of them ever strike together.
    whoA: "4:2 .:3 3:2 .:3 | 1:2 .:3 0:2 .:3",
    whoA2: "4:2 .:3 3:1 5?:1 .:3 | 1:1 .:4 0:2 .:3",
    whoA3: "4:1 .:4 3:2 .:3 | 1?:2 .:3 0:1 2?:1 .:3",
    whoA4: "4:2 .:3 3:1 2?:1 .:3 | 1:2 .:4 0:2 .:2",
    whoA5: "4?:1 .:5 3:2 .:2 | 1:2 .:3 0:2 .:3",
    roundA: "0:2 .:3 4:2 .:3 | 2:2 .:3 2:2 .:3",
    roundA2: "0:1 .:4 4:1 6?:1 .:3 | 2:2 .:3 2:1 0?:1 .:3",
    roundA3: "0:2 .:4 4:2 .:2 | 2?:1 .:4 2:2 .:3",
    roundA4: "0?:2 .:3 4:1 5?:1 .:3 | 2:1 .:5 2:2 .:2",
    replyA: "5:2 .:3 2:2 .:3 | 0:2 .:8",
    replyA2: "5:2 .:3 2:1 3?:1 .:3 | 0:2 .:4 4?:2 .:2",
    replyA3: "5:1 .:5 2:2 .:2 | 0:2 .:3 2?:1 1?:1 .:3",
    replyA4: "5?:2 .:3 2:2 .:3 | 0:2 .:3 0?:2 .:3",
    tradeA1: "2:2 .:3 1?:1 3:2 .:2 | 2?:2 .:3 3:1 1?:1 .:3",
    tradeA2: "4:2 .:3 2:2 .:3 | .:5 1:1 2?:1 .:3",
    tradeA3: ".:5 3:2 .:3 | 1:2 .:3 2?:2 .:3",
    tradeA4: "0:2 .:3 2?:1 4:1 .:3 | 3:2 .:3 2:2 .:3",
    tradeA5: "5?:2 .:3 4:2 .:3 | 2:2 .:4 1?:1 .:3",
    tradeA6: "3:1 .:5 5?:1 .:3 | 4?:2 .:3 3:1 2?:1 .:3",
    whoB: ".:3 2:2 .:5 | .:3 2:2 .:5",
    whoB2: ".:2 1?:1 2:2 .:3 4?:1 .:1 | .:3 2:2 .:3 1?:2",
    whoB3: ".:3 2:1 .:4 3?:2 | .:2 3?:1 2:2 .:5",
    whoB4: ".:2 3?:1 2:2 .:5 | .:3 2:2 .:3 4?:1 .:1",
    whoB5: ".:3 2:2 .:3 1?:1 .:1 | .:2 1?:1 2:1 .:4 0?:2",
    roundB: ".:2 1:1 2:2 .:3 3:2 | .:3 1:2 .:5",
    roundB2: ".:2 1:1 2:1 .:4 3:1 .:1 | .:2 2?:1 1:2 .:3 3?:1 .:1",
    roundB3: ".:2 1:1 2:2 .:3 3:1 .:1 | .:3 1:1 .:4 4?:2",
    roundB4: ".:2 1?:1 2:2 .:3 3:2 | .:2 0?:1 1:2 .:5",
    replyB: ".:3 4:2 .:3 1:2 | .:8 2?:2",
    replyB2: ".:2 5?:1 4:2 .:3 1:2 | .:3 2?:2 .:3 4?:1 .:1",
    replyB3: ".:3 4:1 .:4 1:1 .:1 | .:2 3?:1 2?:2 .:5",
    replyB4: ".:2 3?:1 4:2 .:3 1:2 | .:8 4?:1 .:1",
    tradeB1: ".:2 3:1 1?:1 .:4 2:2 | .:3 4:2 .:3 3?:1 .:1",
    tradeB2: ".:3 2:2 .:3 4?:1 .:1 | .:2 3?:1 2:2 .:3 1:2",
    tradeB3: ".:2 5:1 .:5 3:1 .:1 | .:3 1:2 .:3 2?:1 .:1",
    tradeB4: ".:8 2:2 | .:2 4:1 3?:1 .:4 0:2",
    tradeB5: ".:3 4?:1 .:4 1:2 | .:3 2:2 .:3 5?:2",
    tradeB6: ".:2 2?:1 4:2 .:3 3?:1 .:1 | .:2 1:1 .:5 4:2",
    answer1: ".:4 5:1 .:2 4?:1 .:2 | .:4 2:1 .:2 3?:1 .:2",
    answer2: ".:7 3:1 .:2 | .:4 5?:1 .:2 1:1 .:2",
    answer3: ".:4 4?:1 .:2 2:1 .:2 | .:7 5:1 .:2",
    answer4: ".:4 1:1 .:2 3?:1 .:2 | .:4 4:1 .:2 2?:1 .:2",
    answer5: ".:4 3:1 .:2 5?:1 .:2 | .:7 4:1 .:2",
    answer6: ".:7 1?:1 .:2 | .:4 3:1 .:2 2:1 .:2",
    echo1: ".:1 4?:1 .:7 5:1 | .:1 3:1 .:7 1?:1",
    echo2: ".:9 4:1 | .:1 5?:1 .:7 2:1",
    echo3: ".:1 2:1 .:7 3?:1 | .:9 5:1",
    echo4: ".:1 5?:1 .:7 1:1 | .:1 4:1 .:7 3?:1",
    echo5: ".:1 3:1 .:7 2?:1 | .:1 1?:1 .:7 4:1",
    echo6: ".:9 3:1 | .:1 2:1 .:7 5?:1",
    glint: "7:3 6:2 4~:5",
  },
  sections: {
    perch: { chords: "0 | 3/0 | 6/-1 | 0" },
    beams: { chords: "3 | 0/2 | 5/-2 | 4sus/-3" },
    loft: { chords: "0 | 1/-1 | 3/-2 | 4sus/-3", shift: shift(4, 3) },
    owlet: { chords: "5/-2 | 3/-2 | 6/-1 | 4sus/-3" },
    home: { chords: "3 | 0" },
  },
  states: {
    title: { form: "perch owlet", tempo: 7 / 8, fade: 2 },
    play: { form: "perch beams perch loft owlet beams", fade: 1.6 },
    close: { form: "owlet beams", tempo: 10 / 9, land: "beat", fade: 1.2 },
    shelf: { form: "beams perch", tempo: 15 / 16, fade: 1.4 },
    problem: { form: "owlet perch", tempo: 7 / 8, fade: 2.4 },
    win: { form: "home", tempo: 9 / 8, land: "beat", next: "shelf", fade: 0.8 },
    loss: { form: "home", tempo: 7 / 8, next: "shelf", fade: 1.2 },
  },

  layers: {
    night: { part: "figure", voice: "night", in: "title play close shelf problem", phrase: ".:4 0:11 .:7", vary: 0, steady: true, level: -31, arc: "78697" },
    rafters: { part: "chords", voice: "rafters", in: "title play close shelf problem win loss", count: 3, between: [160, 480], level: -22, arc: "76785" },
    bass: { part: "figure", voice: "gut", in: "title play close shelf win", phrase: ["c0:5 c0?:3 c2:2", "c0:3 .:2 c2:3 c1?:2", "c0:8 c2?:2", "c0:3 c1?:2 c2:5"], vary: 0.35, bass: true, octave: -1, level: -15, arc: "78687", push: 5 },
    // The hocket, and the whole of it: a pipe for each at the table, and no pipe that is nobody's. The first two share the tune;
    // between its lines they trade, each choosing afresh from six forms with notes that may be left out, and the third and the
    // fourth answer from forms of their own, shorter and softer than the tune, in plans of other lengths, so that nothing comes round the same.
    first: { part: "line", voice: "hoot", in: "play close win", plan: "whoA|whoA2|whoA3|whoA4|whoA5 tradeA1|tradeA2|tradeA3|tradeA4|tradeA5|tradeA6|tradeA1+1|tradeA2+1|tradeA3+1|tradeA4+1|tradeA5+1|tradeA6+1|tradeA1-1|tradeA2-1|tradeA3-1|tradeA4-1|tradeA5-1|tradeA6-1 roundA|roundA2|roundA3|roundA4 tradeA1|tradeA2|tradeA3|tradeA4|tradeA5|tradeA6|tradeA1+1|tradeA2+1|tradeA3+1|tradeA4+1|tradeA5+1|tradeA6+1|tradeA1-1|tradeA2-1|tradeA3-1|tradeA4-1|tradeA5-1|tradeA6-1 tradeA1|tradeA2|tradeA3|tradeA4|tradeA5|tradeA6|tradeA1+1|tradeA2+1|tradeA3+1|tradeA4+1|tradeA5+1|tradeA6+1|tradeA1-1|tradeA2-1|tradeA3-1|tradeA4-1|tradeA5-1|tradeA6-1 whoA+1|whoA2+1|whoA3+1|whoA4+1|whoA5+1 tradeA1|tradeA2|tradeA3|tradeA4|tradeA5|tradeA6|tradeA1+1|tradeA2+1|tradeA3+1|tradeA4+1|tradeA5+1|tradeA6+1|tradeA1-1|tradeA2-1|tradeA3-1|tradeA4-1|tradeA5-1|tradeA6-1 replyA|replyA2|replyA3|replyA4 tradeA1|tradeA2|tradeA3|tradeA4|tradeA5|tradeA6|tradeA1+1|tradeA2+1|tradeA3+1|tradeA4+1|tradeA5+1|tradeA6+1|tradeA1-1|tradeA2-1|tradeA3-1|tradeA4-1|tradeA5-1|tradeA6-1 roundA+2|roundA2+2|roundA3+2|roundA4+2 tradeA1|tradeA2|tradeA3|tradeA4|tradeA5|tradeA6|tradeA1+1|tradeA2+1|tradeA3+1|tradeA4+1|tradeA5+1|tradeA6+1|tradeA1-1|tradeA2-1|tradeA3-1|tradeA4-1|tradeA5-1|tradeA6-1", octave: 1, level: -18, arc: "787678", pan: -0.24 },
    second: { part: "line", voice: "pipe", in: "play close win", plan: "whoB|whoB2|whoB3|whoB4|whoB5 tradeB1|tradeB2|tradeB3|tradeB4|tradeB5|tradeB6|tradeB1+1|tradeB2+1|tradeB3+1|tradeB4+1|tradeB5+1|tradeB6+1|tradeB1-1|tradeB2-1|tradeB3-1|tradeB4-1|tradeB5-1|tradeB6-1 roundB|roundB2|roundB3|roundB4 tradeB1|tradeB2|tradeB3|tradeB4|tradeB5|tradeB6|tradeB1+1|tradeB2+1|tradeB3+1|tradeB4+1|tradeB5+1|tradeB6+1|tradeB1-1|tradeB2-1|tradeB3-1|tradeB4-1|tradeB5-1|tradeB6-1 tradeB1|tradeB2|tradeB3|tradeB4|tradeB5|tradeB6|tradeB1+1|tradeB2+1|tradeB3+1|tradeB4+1|tradeB5+1|tradeB6+1|tradeB1-1|tradeB2-1|tradeB3-1|tradeB4-1|tradeB5-1|tradeB6-1 whoB+1|whoB2+1|whoB3+1|whoB4+1|whoB5+1 tradeB1|tradeB2|tradeB3|tradeB4|tradeB5|tradeB6|tradeB1+1|tradeB2+1|tradeB3+1|tradeB4+1|tradeB5+1|tradeB6+1|tradeB1-1|tradeB2-1|tradeB3-1|tradeB4-1|tradeB5-1|tradeB6-1 replyB|replyB2|replyB3|replyB4 tradeB1|tradeB2|tradeB3|tradeB4|tradeB5|tradeB6|tradeB1+1|tradeB2+1|tradeB3+1|tradeB4+1|tradeB5+1|tradeB6+1|tradeB1-1|tradeB2-1|tradeB3-1|tradeB4-1|tradeB5-1|tradeB6-1 roundB+2|roundB2+2|roundB3+2|roundB4+2 tradeB1|tradeB2|tradeB3|tradeB4|tradeB5|tradeB6|tradeB1+1|tradeB2+1|tradeB3+1|tradeB4+1|tradeB5+1|tradeB6+1|tradeB1-1|tradeB2-1|tradeB3-1|tradeB4-1|tradeB5-1|tradeB6-1", octave: 1, level: -18, arc: "787678", pan: 0.24 },
    third: { part: "line", voice: "pipe", in: "play close", plan: "answer1|answer2|answer3|answer4|answer5|answer6 answer1+1|answer2+1|answer3+1|answer4+1|answer5+1|answer6+1 . answer1|answer2|answer3|answer4|answer5|answer6 answer1-1|answer2-1|answer3-1|answer4-1|answer5-1|answer6-1 .. answer1+2|answer2+2|answer3+2|answer4+2|answer5+2|answer6+2", octave: 1, level: -20, over: { intensity: 0.4 }, arc: "78767", pan: -0.1 },
    fourth: { part: "line", voice: "hoot", in: "play close", plan: "echo1|echo2|echo3|echo4|echo5|echo6 . echo1+1|echo2+1|echo3+1|echo4+1|echo5+1|echo6+1 echo1|echo2|echo3|echo4|echo5|echo6 . echo1-1|echo2-1|echo3-1|echo4-1|echo5-1|echo6-1", octave: 1, level: -20, over: { intensity: 0.65 }, arc: "7876", pan: 0.12 },
    strings: { part: "figure", voice: "psaltery", in: "play close shelf", phrase: ["c1:3 c3:2 c2:3 c4?:2", "c2:2 c4:3 c3:3 c1?:2", "c0:3 c2:2 c4:5"], vary: 0.5, octave: 0, level: -20, arc: "6.7857", pan: 0.16 },
    tune: { part: "line", voice: "psaltery", in: "title shelf", plan: "who .. round .. | ~who+1 ... reply .. | round|glint . who' ... reply ...", octave: 1, level: -17, arc: "787.8.7", pan: -0.08 },
    beam: { part: "figure", voice: "beam", in: "play close win", phrase: "2:3 .:4 1?:2 .:4", vary: 0.3, level: -25, over: { progress: 0.3 }, arc: "7.86", pan: 0.3 },
    drum: { part: "figure", voice: "drum", in: "play close win", phrase: ["0:3 0?:2 0:3 0?:2", "0:5 0:3 0?:2", "0:3 .:2 0?:1 0:4"], vary: 0.4, level: -21, over: { intensity: 0.22 }, arc: "7876." },
    wings: { part: "figure", voice: "wing", in: "close win", phrase: "0?:2 0:1 0?:2", vary: 0.35, level: -27, over: { danger: 0.2 }, push: -4 },
    far: { part: "drops", voice: "hoot", in: "title shelf problem loss", every: 21, grid: 5, notes: "2:4 0:5 4:4", octave: 0, level: -22, pan: 0.3 },
    glints: { part: "drops", voice: "bell", in: "title play problem", every: 27, grid: 1, notes: "7 9 11", octave: 0, level: -27, pan: -0.28 },
  },

  cues: {
    win: { on: "now", parts: [{ voice: "psaltery", phrase: "0 1 2 3 4 5 6 7!:6", level: -12, octave: 1 }, { voice: "hoot", phrase: ".:3 4:2 .:1 7!:7", level: -14 }, { voice: "bell", phrase: ".:7 7:6", level: -18, octave: 1 }, { voice: "drum", phrase: "0:3 0:2 0:2 0!:4", level: -16 }], duck: { by: 4, seconds: 1.6 }, next: "win" },
    lost: { on: "now", parts: [{ voice: "hoot", phrase: "2:3 1:2 0:6", level: -15 }, { voice: "gut", phrase: ".:5 0:6", level: -13 }], duck: { by: 3, seconds: 1.4 }, next: "loss" },
    // The owl on the card opens its eyes: hoo, hoo-hoo.
    owl: { on: "now", parts: [{ voice: "hoot", phrase: "4:2 .:1 4?:1 2:4", level: -12 }, { voice: "wing", phrase: "0 0? 0?", level: -21 }], duck: { by: 3, seconds: 1 } },
    gift: { on: "now", parts: [{ voice: "psaltery", phrase: "0 2 4 6 7!:5", level: -13, octave: 1 }, { voice: "bell", phrase: ".:4 9:5", level: -19, octave: 1 }], duck: { by: 3, seconds: 1 } },
    // What an owl wished for: the reply, passed between two of them, and a bell for the gold.
    wish: { on: "now", parts: [{ voice: "hoot", phrase: "5:1 .:1 4:1 .:1 7!:4", level: -14 }, { voice: "pipe", phrase: ".:1 2:1 .:1 5:1 .:4", level: -15 }, { voice: "bell", phrase: ".:4 7:4", level: -18, octave: 1 }], duck: { by: 3, seconds: 1 } },
    soft: { on: "now", parts: [{ voice: "gut", phrase: "2:2 0:5", level: -14 }] },
  },
  sounds: {
    lift: { phrase: "0", voice: "card", on: "drum", level: -17 },
    // A card laid: a slap of paper and a string, higher for a higher number.
    lay: { phrase: "0:3", voice: "harp", on: "scale", octave: 0, level: -11, body: { voice: "card", level: -19 } },
    // It comes to rest: the slap of paper on wood, when it lands and not before.
    land: { phrase: "0", voice: "card", on: "drum", level: -12, gap: 0.05, body: { voice: "drum", level: -25 } },
    // A snowball: a soft rush of air and a thump.
    ball: { phrase: "0:2 0:3", voice: "wing", on: "drum", level: -15, body: { voice: "drum", level: -18 } },
    // Two of a number, or three: the string answered an octave up, once more.
    mates: { phrase: "0:1 7:3", voice: "harp", on: "scale", octave: 0, level: -12, body: { voice: "card", level: -13 } },
    owls: { phrase: "0:2", voice: "beam", on: "scale", octave: 0, level: -12, body: { voice: "card", level: -19 } },
    take: { phrase: "0:2", voice: "gut", on: "chord", octave: 0, level: -15, body: { voice: "card", level: -14 } },
    named: { phrase: "0:1 2:4", voice: "bell", on: "scale", octave: 1, level: -16 },
    nap: { phrase: "4~:3 2~:2 0~:5", voice: "hoot", on: "scale", level: -16 },
    echo: { phrase: "2:1 2:1 4:3", voice: "pipe", on: "chord", octave: 1, level: -17 },
    wind: { phrase: "0:3", voice: "riffle", on: "drum", level: -15, body: { voice: "wing", level: -16 } },
    flock: { phrase: "0 1 2 4:3", voice: "psaltery", on: "scale", octave: 1, level: -13, body: { voice: "wing", level: -14 } },
    // An owl holds back: a breath up, and the note that should follow does not.
    waits: { phrase: "1:1 2~:2", voice: "hoot", on: "smooth", level: -19, gap: 0.2 },
    // A card tapped early goes back into the wing.
    back: { phrase: "2:1 0:2", voice: "gut", on: "chord", octave: 0, level: -19, body: { voice: "card", level: -19 } },
    last: { phrase: "4:2 5:3", voice: "bell", on: "chord", octave: 1, level: -17 },
    deal: { phrase: "0", voice: "card", on: "drum", level: -20, gap: 0.03 },
    shuffle: { phrase: "0:4", voice: "riffle", on: "drum", level: -17 },
    no: { phrase: "0:1 0?:1", voice: "drum", on: "drum", level: -18 },
    hint: { phrase: "2:2 4:3", voice: "bell", on: "chord", octave: 1, level: -19 },
    tickle: { phrase: "4:1 5:2", voice: "hoot", on: "smooth", level: -18, gap: 0.15 },
    tap: { phrase: "0", voice: "beam", on: "chord", octave: 1, level: -20 },
    step: { phrase: "0", voice: "card", on: "drum", level: -22 },
  },
})
