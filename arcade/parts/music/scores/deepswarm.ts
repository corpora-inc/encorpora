// The Three-Fold Sea: water with no octaves in it. This is Bohlen and Pierce's
// scale, found in the 1970s and 80s, where a tune comes home at three times the pitch
// and not at twice, and a chord is 3:5:7. To an ear raised on octaves it is
// calm, plainly in tune, and from nowhere on land.
//
// Such chords only lock if the instruments agree, so every pitched one here
// has odd overtones and no even ones, as a clarinet or a stopped pipe has:
// 3, 5, 7, 9. Four chords share it out, each pure and each holding a note of
// the last: 3:5:7 on 1/1 and on 9/7, 5:7:9 on 1/1 and on 25/21. A fifth, on 5/3,
// is 14 cents out of true, and is kept for the trench.
//
// Time is seven, 2+2+3, with a pipe going round in five across it. The crowd is
// the band: a heartbeat with a few creatures, then ticks, toms, a bass that
// runs, and at a full screen the pulse is twice as thick at the same tempo.
//
// For Deepswarm: listen with `Audio.listen` (`horde/src/core/score.ts`), and
// take away `buildPad`, `setIntensity` and `duck`.
//   state     to(state): the states here have the seam's own names. A level's
//             cards come every 7 to 10 s: for a card up less than 2 s stay in
//             play, where cue("level") makes room; past that, to("cards").
//   set({ intensity: crowd (Facts.crowd, to 1), danger: 1 - life, progress: water / 5 })
//             deeper water: less glass, more weight under it
//   acts, with `weight` passed on, and degree:
//     hit      sound("hit")                          wake     sound("wake", { degree: pitch * 8 })
//     gem      sound("gem", { degree: pitch * 11 })  card     sound("card", { degree: which card })
//     hurt     sound("hurt", { degree: pitch * 3 })  shot     sound("shot", { degree: any })
//     tide     sound("ping"): the signature; leave its degree at 0
//     vent     sound("vent")      turn   sound("turn")      press  sound("press", { degree: any })
//     treasure sound("treasure")  wish   sound("wish")      seal-holds  sound("holds")
//     level    cue("level")       sun    cue("sun")         burst  cue("burst")
//     seal-opens cue("opens")     guardian-comes cue("guardian")   guardian-home cue("home")
//     fall     cue("fall")        revive cue("revive")
//   with no act of their own: tick() sound("tick"); dive() cue("dive"); coreOpen() and
//   riftOpen() cue("core"); answerRight() sound("right"); answerWrong() sound("holds");
//   chime() sound("wish"); cleared() cue("cleared")
//   "any": count up from 0 to 4 and round, so that no two running are alike.

import { defineScore, meter } from "../score.ts"
import { air, drip, shaken, skin, struck } from "../voices.ts"
import { bohlenPierce, shift } from "../world.ts"

export const SCORE = defineScore({
  id: "three-fold-sea",
  title: "The Three-Fold Sea",
  about: "A bright fish and a waking swarm. Bohlen-Pierce, where three takes the octave's place, on hollow instruments with only odd overtones, in seven, with a pulse that thickens as the sea fills.",
  tonic: 172.3,
  scale: bohlenPierce,
  pure: false,
  meter: meter(2, 2, 3),
  bpm: 132,
  feel: { human: 4 },
  rush: 0.05,
  space: { seconds: 2.4, bright: 3800, before: 22, level: -8, echo: { steps: 3, back: 0.38, bright: 2200, level: -10 } },
  trim: 9,

  voices: {
    bass: struck({ rings: [[1, 1, 1.3], [3, 0.95, 0.9], [5, 0.6, 0.6], [7, 0.34, 0.36], [9, 0.16, 0.22]], around: 58, beater: [480, 6, 0.08], drive: 0.6, ring: false, release: 0.14, attack: 0.004, bright: 20, room: 0.06 }),
    pipe: struck({ rings: [[1, 1, 0.7], [3, 0.36, 0.34], [5.02, 0.2, 0.2], [7.05, 0.08, 0.1]], around: 340, beater: [1300, 4, 0.12], rough: 10, body: [[520, 2, 0.5]], bright: 13, room: 0.25, echo: 0.2 }),
    glass: struck({ rings: [[1, 1, 1.9], [3, 0.16, 0.9], [5, 0.2, 0.5], [9, 0.07, 0.2]], around: 620, beater: [3600, 2, 0.08], pair: 0.8, rough: 6, bright: 12, room: 0.5, echo: 0.35 }),
    ping: struck({ rings: [[1, 1, 2.2], [3, 0.07, 0.8], [5, 0.03, 0.3]], around: 520, beater: [1800, 3, 0.03], attack: 0.006, bright: 12, room: 0.9, echo: 0.55 }),
    reed: air({ partials: [1, 0.03, 0.55, 0.03, 0.34, 0.02, 0.2, 0.01, 0.12, 0, 0.06], wide: 7, breath: 0.14, breathAt: [1900, 1.2], body: [[700, 2, 0.4]], spread: 0.3, attack: 0.07, release: 0.3, glide: 0.12, bright: 11, vibrato: { rate: 4.4, cents: 14, after: 0.5 }, room: 0.5, echo: 0.3 }),
    murk: air({ partials: [1, 0, 0.6, 0, 0.36, 0, 0.24, 0, 0.12, 0, 0.06], wide: 24, breath: 0.2, breathAt: [800, 1.6], body: [[300, 3, 0.8], [900, 3, 0.5]], spread: 0.6, attack: 1.2, release: 1.8, bright: 11, room: 0.4 }),
    maw: air({ partials: [1, 0.05, 0.85, 0.04, 0.7, 0.03, 0.5, 0.02, 0.36, 0, 0.24, 0, 0.14], wide: 15, breath: 0.12, breathAt: [500, 1.4], body: [[260, 3, 1], [610, 3, 0.8]], spread: 0.4, attack: 0.12, release: 0.5, glide: 0.5, bright: 14, room: 0.4 }),
    water: air({ partials: [], wide: 0, breath: 1, breathAt: [520, 2], body: [], spread: 1, attack: 3, release: 4.5, room: 0.1 }),
    rush: air({ partials: [], wide: 0, breath: 1, breathAt: [1300, 1.5], body: [], spread: 0.9, attack: 0.05, release: 0.5, room: 0.3 }),
    heart: skin({ tune: 57.4, head: "plain", t60: 0.45, drop: 7, edge: 0.05, slap: [900, 5, 0.35] }),
    tom: skin({ tune: 172.3, head: "loaded", t60: 0.32, drop: 2.5, edge: 0.35, slap: [1200, 4, 0.25], room: 0.2 }),
    clank: struck({ rings: [[1, 1, 0.16], [2.33, 0.6, 0.11], [3.9, 0.4, 0.07], [5.8, 0.2, 0.04]], around: 861, fixed: 861.5, beater: [3000, 2, 0.25], room: 0.3 }),
    sand: shaken({ at: 6200, q: 1.1, long: 0.05, seeds: 16, room: 0.1 }),
    bubble: drip({ t60: 0.17, rise: 10, splash: 0.03, room: 0.5, echo: 0.4 }),
  },

  motifs: {
    call: "0:2 4:2 7:3 | 6:2 5:2 4:3",
    drift: "4:4 5:3 | 6:2 5:2 3:3 | 2:7",
    reply: "7:2 5:2 4:3 | 2:4 0:3",
    glint: "9 7 8 .:1 7:3",
    low: "4:7 | 2:4 0~:3 | 0:7",
    hunt: "0 0? 1 0 .:1 2 1",
  },
  // Each 3:5:7 or 5:7:9, and each keeps a note of the one before. The first and
  // the fifth bar hold 1/1 and 5/3, for the sonar.
  sections: {
    shoal: { chords: "[0,4,7] | [0,4,7] | [1,4,6] | [1,4,6] | [0,4,7] | [0,4,7] | [0,3,5] | [2,6,9]" },
    current: { chords: "[0,4,7] | [2,6,9] | [2,6,9] | [1,4,6] | [4,7,9] | [0,3,5] | [0,3,5] | [2,6,9]" },
    trench: { chords: "[0,4,7] | [0,3,5] | [0,4,7] | [4,8,11] | [0,4,7] | [4,8,11] | [2,6,9] | [2,6,9]" },
    circling: { chords: "[0,3,5] | [0,3,5] | [1,4,6] | [0,3,5] | [0,3,5] | [2,6,9] | [1,4,6] | [1,4,6]/0" },
    light: { chords: "[2,6,9] | [2,6,9] | [0,4,7] | [0,4,7]" },
    ashore: { chords: "[2,6,9] | [1,4,6] | [0,4,7] | [0,4,7]" },
    sinking: { chords: "[1,4,6] | [0,3,5] | [0,4,7] | [0,4,7]" },
  },
  states: {
    title: { form: "shoal trench", tempo: 6 / 7, fade: 2.2 },
    calm: { form: "shoal current shoal trench", land: "beat", fade: 1.2 },
    rising: { form: "current shoal current trench", land: "beat", fade: 0.9 },
    danger: { form: "circling", tempo: 15 / 14, shift: shift(25, 21), land: "beat", fade: 0.5, pickup: { voice: "tom", phrase: "0? 0 0!", level: -14 } },
    guardian: { form: "circling trench", shift: shift(7, 9), fade: 0.8, pickup: { voice: "tom", phrase: "0? 0? 0 0 0! 0! 0!", level: -12 } },
    core: { form: "light", tempo: 9 / 10, land: "beat", fade: 1.2 },
    cards: { form: "shoal", tempo: 6 / 7, land: "beat", fade: 0.8 },
    problem: { form: "shoal", tempo: 5 / 7, fade: 2 },
    shelf: { form: "trench shoal", tempo: 6 / 7, fade: 1.4 },
    fallen: { form: "sinking", tempo: 5 / 7, next: "surfaced", land: "beat", fade: 1.2 },
    revived: { form: "light", next: "calm", land: "beat", fade: 0.6 },
    cleared: { form: "ashore", next: "calm", land: "beat", fade: 0.7 },
    surfaced: { form: "ashore shoal", tempo: 6 / 7, fade: 1.4 },
  },

  layers: {
    water: { part: "figure", voice: "water", in: "title calm rising danger guardian core cards problem shelf fallen revived cleared surfaced", phrase: "0:23 .:17 0:19 .:18", vary: 0, steady: true, level: -26, arc: "78697" },
    // The sonar, and its echo a pure 5/3 higher.
    sonar: { part: "figure", voice: "ping", in: "title calm rising shelf surfaced", phrase: "0:56", vary: 0, steady: true, octave: 1, level: -17, arc: "79.78", pan: -0.1 },
    echo: { part: "figure", voice: "ping", in: "title calm rising shelf surfaced", phrase: ".:4 4:52", vary: 0, steady: true, octave: 1, level: -24, arc: "79.78", pan: 0.35 },
    murk: { part: "chords", voice: "murk", in: "title calm rising guardian core cards problem shelf fallen revived cleared surfaced", count: 3, between: [120, 560], level: -20, arc: "7867986" },
    heart: { part: "figure", voice: "heart", in: "calm rising danger guardian revived cleared", phrase: ["0:4 0:3", "0:4 0:2 0?:1"], vary: 0.15, octave: -1, level: -17, over: { intensity: 0.08 } },
    bass: { part: "figure", voice: "bass", in: "calm guardian cleared revived surfaced", phrase: ["c0:3 c0?:1 c1:3", "c0:4 c2?:1 c1:2", "c0:2 c0?:2 c0:2 c1?:1"], vary: 0.3, bass: true, octave: -1, level: -19, over: { intensity: 0.15 }, arc: "78789.7" },
    runner: { part: "figure", voice: "bass", in: "rising danger", phrase: ["c0! c0? c1 c0 c0! c1 c0?", "c0! c1? c0 c0? c0! c0 c1"], vary: 0.4, bass: true, octave: -1, level: -20, over: { intensity: 0.35 } },
    // Five against seven.
    pipe: { part: "figure", voice: "pipe", in: "title calm rising guardian cleared", phrase: "c1:1 c3:1 c2:1 .:1 c4?:1", vary: 0.5, level: -15, arc: "786.8", pan: 0.24 },
    pipe2: { part: "figure", voice: "pipe", in: "rising guardian danger", phrase: ".:1 c4:1 .:1 c3:1 c5?:1 .:1 c2:1 c4:1 .:1", vary: 0.5, level: -17, over: { intensity: 0.4 }, arc: "78796", pan: -0.26 },
    tune: { part: "line", voice: "glass", in: "title calm rising shelf surfaced cleared", plan: "call .. drift . | call+2|<call reply' ... | ~drift+4 . call%|glint reply' ....", level: -13, arc: "787.98", pan: -0.05 },
    reed: { part: "line", voice: "reed", in: "calm rising cleared", plan: "... drift+2 .. reply|call+4 .... ~call+7 . reply' ...", level: -18, over: { intensity: 0.4 }, arc: "78.97", pan: 0.12 },
    canon: { part: "double", of: "tune", voice: "pipe", in: "calm rising", after: 7, level: -20, over: { intensity: 0.6 }, pan: 0.3 },
    toms: { part: "figure", voice: "tom", in: "calm rising guardian danger", phrase: [".:2 1? 1 .:1 1 1?", ".:3 1 .:1 1 1", ".:2 1 .:2 1! 1?"], vary: 0.4, level: -17, over: { intensity: 0.35 }, pan: -0.15 },
    sand: { part: "figure", voice: "sand", in: "calm rising danger guardian", phrase: "1? 1 1? 1 1? 1 1", vary: 0.3, level: -25, over: { intensity: 0.25 }, push: -3, pan: 0.2 },
    // A full sea: the same time, cut twice as fine.
    fine: { part: "figure", voice: "sand", in: "rising guardian", phrase: ".:1/2 1:1/2 .:1 .:1/2 1:1/2 .:1/2 1?:1/2 .:1 .:1/2 1:1/2 1?:1/2 1:1/2", vary: 0.2, level: -26, over: { intensity: 0.7 }, pan: -0.22 },
    clank: { part: "figure", voice: "clank", in: "rising guardian", phrase: ".:4 1:7 .:3 1:5 .:2", vary: 0.1, steady: true, level: -23, over: { intensity: 0.55 }, pan: 0.32 },
    // The guardian: something large breathes in the dark, and the sea is lower by 9/7.
    maw: { part: "line", voice: "maw", in: "guardian", plan: "low . low+2|~low+4 ..", octave: -1, level: -15 },
    horn: { part: "chords", voice: "maw", in: "guardian", count: 3, between: [170, 620], rhythm: "0!:2 .:5 | .:4 0:3", level: -20, over: { intensity: 0.4 }, arc: "78.8" },
    // Little light left: the middle goes, and one thin thing circles.
    thread: { part: "line", voice: "reed", in: "danger", plan: "hunt hunt+1|hunt+3 . <hunt hunt+4 .", level: -15 },
    beacon: { part: "figure", voice: "ping", in: "danger", phrase: "c2:3 .:4 c1:4 .:3", vary: 0.2, octave: 1, level: -21, over: { danger: 0.6 }, pan: 0.15 },
    shine: { part: "figure", voice: "glass", in: "core revived cleared", phrase: ["c1 c2 c3 c4 c3 c2 c4", "c2 c4 c3 c5 c4 c3 c2"], vary: 0.6, level: -17, pan: 0.2 },
    still: { part: "figure", voice: "glass", in: "cards problem fallen", phrase: ["c0:4 c2:3", "c1:4 c3:3", "c2:4 c1?:3"], vary: 0.5, level: -18, arc: "7869", pan: -0.15 },
    // Sunlit water has glass and bubbles; the deep has a floor that hums.
    bubbles: { part: "drops", voice: "bubble", in: "title calm rising core cards problem shelf surfaced", every: 15, grid: 1, notes: "c2 c3 c4 c5", level: -20, pan: 0.3 },
    sunlit: { part: "drops", voice: "glass", in: "calm rising", every: 17, grid: 1, notes: "c4:2 c5:2 c6:2", level: -22, under: { progress: 0.45 }, pan: -0.3 },
    floor: { part: "figure", voice: "maw", in: "calm rising shelf", phrase: "c0:28", vary: 0, steady: true, bass: true, octave: -1, level: -25, over: { progress: 0.55 }, arc: "7.86." },
  },

  cues: {
    dive: { on: "now", parts: [{ voice: "rush", phrase: "0:4", level: -21 }, { voice: "ping", phrase: ".:1 0:8", level: -12, octave: 1 }, { voice: "ping", phrase: ".:5 4:9", level: -18, octave: 1 }], duck: { by: 3, seconds: 0.8 } },
    level: { on: "now", parts: [{ voice: "glass", phrase: "c1:1/2 c2:1/2 c3:1/2 c4:1/2 c5:4", level: -14 }], duck: { by: 5, seconds: 1 } },
    sun: { on: "now", parts: [{ voice: "maw", phrase: "c0:2 c1~:2 c3~:5", level: -14 }, { voice: "glass", phrase: ".:2 c2:1 c3:1 c4:1 c5:4", level: -13 }, { voice: "rush", phrase: "0:3", level: -23 }], duck: { by: 4, seconds: 1 } },
    burst: { on: "now", parts: [{ voice: "bass", phrase: "c0!:7", level: -10, octave: -1 }, { voice: "rush", phrase: "0:2", level: -16 }, { voice: "ping", phrase: ".:1 c4:5", level: -18 }], duck: { by: 5, seconds: 0.8 } },
    core: { on: "now", parts: [{ voice: "murk", phrase: "c0+c1+c2:9", level: -17 }, { voice: "glass", phrase: ".:2 c1:1 c2:1 c3:1 c4:5", level: -16 }], duck: { by: 5, seconds: 1.4 } },
    opens: { on: "now", parts: [{ voice: "pipe", phrase: "c0:1/2 c1:1/2 c2:1/2 c3:1/2 c4:1/2 c5:1/2 c4:3", level: -12 }, { voice: "glass", phrase: ".:3 c3+c5:6", level: -14 }], duck: { by: 5, seconds: 1.2 } },
    guardian: { on: "beat", parts: [{ voice: "maw", phrase: "4:4 0~:7", level: -11, octave: -1 }, { voice: "heart", phrase: "0!:4 0!:3", level: -11, octave: -1 }], duck: { by: 5, seconds: 1.6 }, next: "guardian" },
    home: { on: "beat", parts: [{ voice: "maw", phrase: "0:2 4~:9", level: -14, octave: -1 }, { voice: "glass", phrase: ".:2 c2:1 c3:1 c4:1 c5:6", level: -12 }, { voice: "heart", phrase: "0!:2", level: -10, octave: -1 }], duck: { by: 5, seconds: 1.4 } },
    cleared: { on: "beat", chord: "[2,6,9]", parts: [{ voice: "glass", phrase: "c0:1 c1:1 c2:1 c3:1 c4:1 c5:6", level: -13 }, { voice: "reed", phrase: "c1+c2:4 c2+c3:7", level: -19 }], duck: { by: 4, seconds: 1.4 }, next: "cleared" },
    fall: { on: "now", chord: "[0,4,7]", parts: [{ voice: "glass", phrase: "c4:1 c3:1 c2:2 c1:3 c0:7", level: -14 }, { voice: "bass", phrase: "c0:9", level: -15, octave: -1 }], duck: { by: 6, seconds: 1.4 }, next: "fallen" },
    revive: { on: "now", chord: "[0,4,7]", parts: [{ voice: "rush", phrase: "0:4", level: -20 }, { voice: "glass", phrase: "c0 c1 c2 c3 c4 c5:6", level: -12 }, { voice: "murk", phrase: "c0+c1+c2:8", level: -17 }], duck: { by: 4, seconds: 1.2 }, next: "revived" },
  },
  sounds: {
    // The signature. From 1/1 the second is 5/3 above it exactly.
    ping: { phrase: "0:3 4:6", voice: "ping", on: "scale", octave: 1, level: -14, duck: 2, gap: 0.4 },
    // Hundreds a minute: hardly there, and never one on another.
    hit: { phrase: "0", voice: "sand", on: "drum", level: -21, gap: 0.05 },
    wake: { phrase: "0", voice: "bubble", on: "scale", level: -19, body: { voice: "tom", level: -26 }, gap: 0.045 },
    gem: { phrase: "0", voice: "pipe", on: "scale", octave: 1, level: -18, gap: 0.045 },
    card: { phrase: "0:1 2:3", voice: "pipe", on: "chord", level: -14, body: { voice: "clank", level: -23 } },
    hurt: { phrase: "0:2", voice: "bass", on: "chord", level: -12, body: { voice: "tom", level: -14 }, duck: 3, gap: 0.18 },
    shot: { phrase: "2:1/2 0:1", voice: "pipe", on: "chord", level: -19, body: { voice: "rush", level: -30 }, gap: 0.09 },
    vent: { phrase: "0:2", voice: "bass", on: "chord", octave: -1, level: -17, body: { voice: "rush", level: -20 }, gap: 0.12 },
    turn: { phrase: "0:4", voice: "rush", on: "drum", level: -26, gap: 0.5 },
    treasure: { phrase: "0:1 1:1 2:1 4:3", voice: "glass", on: "chord", level: -14, body: { voice: "clank", level: -20 }, duck: 2 },
    wish: { phrase: "3:1 4:1 6:4", voice: "glass", on: "chord", level: -15 },
    holds: { phrase: "1:2 0:5", voice: "pipe", on: "chord", octave: -1, level: -14, body: { voice: "heart", level: -19 } },
    right: { phrase: "0:1 1:1 2:1 3:1 5:5", voice: "glass", on: "chord", level: -14, duck: 3 },
    tick: { phrase: "0", voice: "clank", on: "drum", level: -27, gap: 0.05 },
    press: { phrase: "0", voice: "bubble", on: "chord", octave: 1, level: -17, gap: 0.04 },
  },
})
