// The Jelly Nine: a brass band that has had too much pudding. Nine to the bar
// as 2+2+2+3, so the dance trips on its last beat every time and catches itself.
//
// Quarter-comma meantone, the tuning of old organs and of the first
// concertinas: its thirds are pure (5/4) and each fifth is a quarter of a comma
// narrow, so every held chord wobbles, slowly, by itself. No chord is retuned
// here: the wobble is the point. Spelled wrongly, the same tuning gives thirds
// near 7/6 and 9/7, and those are the bent brass of the Factory and of the rush.
// From the karsilama, the nine-beat dance of Thrace and Anatolia, it takes the
// long last beat and how a drum walks to it; the tunes are new.
//
// Each arena has its own key, mode and player at the front:
//   green    Lydian, home          a clarinet
//   bloom    Mixolydian, up 5/4    rubber strings, bouncing
//   pond     Dorian, down 8/9      a glass harmonica on the ice, clarinet under it
//   clouds   Lydian, up 4/3        concertina and glass, hardly any drum
//   factory  tilted (76 cents), up 9/8, quicker    tuba and tin
//
// For Wobblejam, in place of its sound.ts. The seam there is `ScoreSeam`: the
// names here are its names.
//   mood({ state, arena })
//     title, shelf, count, rush, bubble, offer, won, lost, friend, end    to(state)
//     calm      to(arena); set({ intensity: 0.35, danger: 0, progress: 0 })
//     lead      to(arena); set({ intensity: 0.6, danger: 0, progress: 1 })
//     tense     to(arena); set({ intensity: 0.75, danger: 0.4 })
//     danger    set({ danger: 1 }) and stay in the arena: a wind-up is shorter than a bar
//     offer     before a problem is asked too; won or lost begins with its cue
//   act({ name, weight, pitch, mine })
//     cues      pin, soon-rain, soon-star, soon-squeeze, big-gold, cross, stomp, rush, bell, win, good, soft: cue(name)
//     the rest  sound(name, { degree: Math.round(pitch * (name === "grab" ? 14 : 4)), weight }), and sound("far", ...) when !mine
//               for grab, wind-up, dash, wobble and back
//     a gold jelly (grab at weight 1)   sound("gold", { degree: Math.round(pitch * 4) })
//     a round lost                      cue("lost"); a friend won: cue("friend")
//   startMusic, resumeMusic, quicken, stopMusic, hush, tick     nothing: `to` does it

import type { Groove } from "../book/grooves.ts"
import { dorian, ionian, lydian, mixolydian, phrygianDominant } from "../book/modes.ts"
import { defineScore, meter } from "../score.ts"
import { MEANTONE, tuned } from "../tuning.ts"
import { air, drip, shaken, skin, string, struck } from "../voices.ts"
import { shift } from "../world.ts"

/** Ours, after the karsilama's walk: low, high, low, and a last beat of three that stumbles. */
const lopsided: Groove = {
  id: "lopsided-nine", name: "Lopsided nine", origin: "after the karsilama", time: "9/8", beats: 9, div: 2, bpm: 138,
  lanes: [
    { role: "tin", key: true, hits: [90, 0, 0, 0, 62, 0, 0, 0, 76, 0, 0, 0, 84, 0, 0, 0, 58, 0] },
    { role: "tub", key: false, hits: [96, 0, 0, 0, 0, 0, 0, 0, 88, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    { role: "clap", key: false, hits: [0, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0, 0, 92, 0, 0, 0, 70, 0] },
    { role: "brush", key: false, hits: [0, 0, 60, 0, 0, 0, 62, 0, 0, 0, 60, 34, 0, 0, 62, 0, 0, 40] },
  ],
}
/** The same nine for a floor with no weight on it: the long beat first felt, then heard. */
const floating: Groove = {
  id: "floating-nine", name: "Floating nine", origin: "after the karsilama", time: "9/8", beats: 9, div: 2, bpm: 120,
  lanes: [
    { role: "tin", key: true, hits: [66, 0, 0, 0, 0, 0, 0, 0, 48, 0, 0, 0, 72, 0, 0, 0, 0, 0] },
    { role: "brush", key: false, hits: [0, 0, 0, 0, 60, 0, 0, 0, 0, 0, 44, 0, 0, 0, 58, 0, 66, 0] },
    { role: "tub", key: false, hits: [70, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 62, 0, 0, 0, 0, 0] },
  ],
}

export const SCORE = defineScore({
  id: "jelly-nine",
  problem: "offer",
  title: "The Jelly Nine",
  about: "A wobbling band for a bonking game. Quarter-comma meantone, a lopsided dance in nine, tuba, rubber strings, clarinet, concertina and slapstick; a key, a mode and a front player for each arena.",
  tonic: 226.4,
  scale: tuned(lydian, MEANTONE),
  pure: false,
  meter: meter(4, 4, 4, 6),
  bpm: 138,
  feel: { human: 5 },
  rush: 0.05,
  space: { seconds: 0.9, bright: 5600, before: 7, level: -12, echo: { steps: 6, back: 0.22, bright: 2600, level: -14 } },
  trim: 11.5,

  voices: {
    tuba: air({ partials: [0.8, 1, 0.82, 0.6, 0.42, 0.28, 0.18, 0.11, 0.07, 0.04], wide: 5, breath: 0.05, breathAt: [500, 1.2], body: [[190, 2, 0.6], [420, 3, 0.5]], spread: 0.08, attack: 0.022, release: 0.09, glide: 0.11, bright: 13, room: 0.12 }),
    clarinet: air({ partials: [1, 0.05, 0.62, 0.07, 0.36, 0.08, 0.2, 0.07, 0.12, 0.05, 0.07, 0.03, 0.04], wide: 4, breath: 0.07, breathAt: [2600, 1.2], body: [[1150, 2, 0.4]], spread: 0.15, attack: 0.018, release: 0.08, glide: 0.1, vibrato: { rate: 5.6, cents: 13, after: 0.35 }, bright: 15, room: 0.3, echo: 0.2 }),
    rubber: string({ at: 0.43, edge: 0.22, sustain: 0.85, gut: 0.95, stiff: 0.00002, body: [[260, 3, 1], [610, 3, 0.5]], ring: false, release: 0.1, bright: 11, vibrato: { rate: 9.5, cents: 24, after: 0.05 }, room: 0.18 }),
    squeeze: air({ partials: [1, 0.78, 0.7, 0.4, 0.46, 0.24, 0.26, 0.14, 0.12, 0.08, 0.06], wide: 4, breath: 0.03, breathAt: [3200, 1], body: [[700, 2, 0.5], [1800, 3, 0.4]], spread: 0.35, attack: 0.03, release: 0.07, bright: 9, room: 0.22 }),
    glass: struck({ rings: [[1, 1, 1.5], [2.32, 0.16, 0.5], [4.25, 0.12, 0.22], [6.63, 0.05, 0.1]], around: 700, beater: [2400, 6, 0.05], rough: 12, attack: 0.012, bright: 16, room: 0.45, echo: 0.35 }),
    tub: skin({ tune: 56.6, head: "plain", t60: 0.4, drop: 8, edge: 0.12, slap: [1100, 5, 0.45] }),
    clap: struck({ rings: [[1, 1, 0.05], [1.47, 0.8, 0.04], [2.09, 0.6, 0.03]], around: 1130, fixed: 1132, beater: [1900, 9, 0.9], room: 0.22 }),
    brush: shaken({ at: 4300, q: 0.9, long: 0.05, seeds: 22, room: 0.06 }),
    tin: struck({ rings: [[1, 1, 0.2], [1.48, 0.5, 0.13], [2.61, 0.3, 0.08], [3.9, 0.16, 0.05]], around: 905.6, fixed: 905.6, beater: [3600, 2, 0.16], room: 0.14 }),
    boing: skin({ tune: 226.4, head: "loaded", t60: 0.62, drop: 17, edge: 0.34, slap: [700, 6, 0.35], vibrato: { rate: 11, cents: 70, after: 0.05 }, room: 0.2 }),
    squelch: drip({ t60: 0.13, rise: 13, splash: 0.16, room: 0.12 }),
    puff: air({ partials: [], wide: 0, breath: 1, breathAt: [1300, 1.1], body: [], spread: 0.6, attack: 0.012, release: 0.2, room: 0.12 }),
    crowd: air({ partials: [1, 0.8, 0.55, 0.36, 0.24, 0.16, 0.1, 0.07], wide: 38, breath: 0.25, breathAt: [1600, 1.2], body: [[420, 4, 1.2], [900, 4, 0.7]], spread: 0.6, attack: 0.06, release: 0.3, glide: 0.4, bright: 9, room: 0.35 }),
  },

  motifs: {
    // A leap of a fifth, then down through the Lydian fourth and a stop on the wrong foot.
    jam: "0:4 4:4 2:2 3:2 4:6 | 5:4 4:2 2:2 3:4 1:6",
    trot: "6:2 5:2 4:2 5:2 3:4 4:3 2:3 | 1:2 2:2 3:2 1:2 2:4 .:6",
    home: "7:4 6:2 4:2 5:2 3:2 4:6 | 2:4 1:2 3:2 2:2 1:2 0:6",
    hiccup: "4!:1 .:3 4:1 .:3 5*!:1 .:3 2:2 1:2 0:2",
    glint: "7:3 9:3 8:3 7:9",
    drift: "4:8 5:4 6~:6 | 5:4 4~:8 2:6",
    grumble: "0:2 0?:2 1:4 0:4 3:3 1:3 | 0:2 0?:2 -1:4 1:4 0:6",
  },
  sections: {
    picnic: { chords: "0 | 1/0 | 0 | 4 | 0 | 1/0 | 5 | 1" },
    strut: { chords: "5 | 1 | 4 | 0 | 5 | 1 | 4sus | 4" },
    tiptoe: { chords: "0o | 1/0 | 2 | 5 | 0o | 1/0 | 1^7 | 4sus" },
    // Mushrooms: down a step and back, as a bounce is.
    bounce: { chords: "0 | -1 | 3 | 0 | 0 | -1 | 4^7 | 3" },
    cap: { chords: "3 | 0/2 | -1 | 3 | 1 | 4^7 | -1 | 4sus" },
    // Ice.
    slide: { chords: "0^7 | 3 | 0^7 | -1 | 0^7 | 3 | 4^7 | 3/0" },
    thin: { chords: "2 | -1 | 3^7 | 0 | 2 | -1 | 1^7 | 4sus" },
    sky: { chords: "0^9 | 1/0 | 0^9 | 1/0 | 2^7 | 5^7 | 1 | 4sus" },
    higher: { chords: "4 | 5^7 | 1 | 0/2 | 4 | 5^7 | 1 | 1/0" },
    // The bent thirds: a chord on a step of 76 cents.
    press: { chords: "0 | 0 | 1/0 | 0 | 0 | -1 | 1 | 0" },
    belt: { chords: "3 | 0 | -1 | 0 | 3 | 1 | -1 | 1/0" },
    dash: { chords: "0 | 1/0 | 4 | 1 | 5 | 1 | 4 | 4^7" },
    ready: { chords: "4sus | 4^7" },
    cheer: { chords: "3 | 4 | 0 | 5 | 3 | 4^7 | 0 | 0" },
    sigh: { chords: "3^7 | 2^7 | 1^7 | 4sus | 3^7 | 0/2 | 1^7 | 0" },
    pals: { chords: "0 | 2^7 | 3 | 4sus | 5 | 2 | 3 | 4" },
  },
  states: {
    title: { form: "picnic tiptoe", tempo: 8 / 9, fade: 1 },
    green: { form: "picnic picnic strut picnic tiptoe strut", fade: 0.7 },
    bloom: { form: "bounce bounce cap bounce cap", scale: tuned(mixolydian, MEANTONE), shift: shift(5, 4), fade: 0.7 },
    pond: { form: "slide thin slide slide thin", scale: tuned(dorian, MEANTONE), shift: shift(8, 9), tempo: 15 / 16, fade: 0.9 },
    clouds: { form: "sky sky higher sky higher", shift: shift(4, 3), tempo: 8 / 9, fade: 1 },
    factory: { form: "press press belt press belt belt", scale: tuned(phrygianDominant, MEANTONE), shift: shift(9, 8), tempo: 16 / 15, fade: 0.6 },
    rush: { form: "dash dash strut", tempo: 9 / 8, shift: shift(9, 8), land: "beat", fade: 0.3, pickup: { voice: "clap", phrase: "0? 0? 0 0 0! 0!", level: -14 } },
    shelf: { form: "tiptoe strut", tempo: 5 / 6, fade: 1.2 },
    count: { form: "ready", land: "beat", fade: 0.4 },
    bubble: { form: "sky tiptoe", tempo: 5 / 6, fade: 1.2 },
    offer: { form: "tiptoe pals", scale: tuned(ionian, MEANTONE), tempo: 3 / 4, fade: 2 },
    won: { form: "cheer picnic", scale: tuned(ionian, MEANTONE), land: "beat", fade: 0.5 },
    lost: { form: "sigh", scale: tuned(ionian, MEANTONE), tempo: 5 / 6, land: "beat", fade: 0.8 },
    friend: { form: "pals cheer", scale: tuned(ionian, MEANTONE), tempo: 15 / 16, land: "beat", fade: 0.6 },
    end: { form: "sigh pals", scale: tuned(ionian, MEANTONE), tempo: 3 / 4, fade: 1.6 },
  },

  layers: {
    drums: {
      part: "groove", in: "green bloom factory rush won friend", groove: lopsided, fills: true, level: -10, arc: "7876897",
      kit: { tin: { voice: "tin", level: -13, step: 14 }, tub: { voice: "tub", from: 0.1, level: -2, step: -14 }, clap: { voice: "clap", from: 0.4, level: -9 }, brush: { voice: "brush", from: 0.45, level: -8 } },
    },
    light: { part: "groove", in: "title pond clouds shelf bubble lost", groove: floating, fills: false, level: -15, arc: "78.76", kit: { tin: { voice: "tin", level: -11, step: 14 }, brush: { voice: "brush", level: -6 }, tub: { voice: "tub", from: 0.3, level: -1, step: -14 } } },
    ticks: { part: "figure", voice: "tin", in: "count", phrase: "14:4 14?:4 14:4 14:3 14?:3", vary: 0, steady: true, level: -27 },
    clank: { part: "figure", voice: "clap", in: "factory", phrase: ["14:2 .:5 14?:2 .:1", "14:2 .:3 14?:1 .:4"], vary: 0.3, level: -23, over: { intensity: 0.3 }, pan: 0.3 },

    // The tuba walks 1, 5, 1, and trips up to the next chord.
    tuba: { part: "figure", voice: "tuba", in: "title green bloom shelf won friend", phrase: ["c0:3 .:1 c-1:3 .:1 c0:3 .:1 c-1:2 .:1 c0?:2 .:1", "c0:3 .:1 c-1:3 .:1 c0:2 c0?:1 .:1 c1:3 c-1:3", "c0:3 .:1 c-2:3 .:1 c-1:3 .:1 c0:4 .:2"], vary: 0.2, bass: true, octave: -1, push: 5, level: -14, arc: "78769.8" },
    skate: { part: "figure", voice: "tuba", in: "pond clouds bubble", phrase: ["c0:7 .:5 c-1:5 .:1", "c0:11 .:1 c-1~:5 .:1"], vary: 0.2, bass: true, octave: -1, push: 6, level: -17 },
    stamp: { part: "figure", voice: "tuba", in: "factory rush", phrase: ["c0!:2 .:1 c0?:1 c0:2 .:2 c0!:2 .:2 c-1:2 c0?:1 c-1:2 .:1", "c0!:2 .:2 c-1:2 .:1 c-1?:1 c0!:2 .:2 c0:2 c-1:2 c1:2"], vary: 0.25, bass: true, octave: -1, level: -13 },
    // The band's off beats: the squeeze between the steps.
    chug: { part: "chords", voice: "squeeze", in: "green bloom factory rush won friend", count: 3, between: [215, 560], rhythm: ".:2 0:1 .:1 .:2 0:1 .:1 .:2 0:1 .:1 .:2 0:1 .:1 0?:1 .:1", level: -16, over: { intensity: 0.28 }, arc: "7.8697" },
    pad: { part: "chords", voice: "squeeze", in: "title clouds pond shelf bubble offer lost end count", count: 3, between: [190, 520], level: -23, arc: "7867687" },
    // Seven against eighteen: it meets the bar again every seventh.
    elastic: { part: "figure", voice: "rubber", in: "title green pond factory rush shelf won friend count", phrase: "c2:2 c3:1 c4:2 c3?:2", vary: 0.45, level: -17, arc: "76.5.78", pan: -0.25 },
    slack: { part: "figure", voice: "rubber", in: "bubble offer lost end", phrase: ["c0:4 c2:4 c3:4 c1?:6", "c0:4 c1:4 c3:4 c4?:3 c2:3"], vary: 0.5, level: -16, arc: "76867", pan: -0.15 },

    reed: { part: "line", voice: "clarinet", in: "title green shelf won", plan: "jam . trot home' .. | hiccup hiccup jam+2 . ~trot+2 home' ... | jam% glint .. trot%|hiccup home'", octave: 1, level: -14, arc: "78768.8", pan: 0.1 },
    hop: { part: "line", voice: "rubber", in: "bloom", plan: "hiccup . jam hiccup+2 | . trot+2 .. ~jam+4 home' . | hiccup+4 hiccup+2 . trot home' ..", octave: 1, level: -9, arc: "78.7868", pan: 0.08 },
    ice: { part: "line", voice: "glass", in: "pond clouds bubble", plan: "drift .. glint . | jam*2 .. ~drift+2 . home' .. | trot . drift+2|glint+2 ...", octave: 1, level: -13, arc: "7876.8", pan: 0.12 },
    under: { part: "line", voice: "clarinet", in: "pond clouds", plan: ".... jam ... drift . ... ~trot+1 .. home' ..", octave: 0, level: -18, over: { intensity: 0.3 }, arc: "7.86.", pan: -0.2 },
    gears: { part: "line", voice: "tuba", in: "factory", plan: "grumble . grumble+2|grumble hiccup .. | ~grumble+3 . trot-2 grumble' ..", octave: 0, level: -15, arc: "78.79" },
    whistle: { part: "line", voice: "clarinet", in: "factory rush", plan: "... jam . trot+2 .. home' | . hiccup+4 hiccup+2 ~jam+4 .. home'", octave: 1, level: -14, arc: "7887.", pan: 0.15 },
    // The child leads: the tune gets a second player, a bar behind, and the round is a round.
    chase: { part: "double", of: "reed", voice: "squeeze", in: "green", after: 18, octave: -1, level: -18, over: { progress: 0.5 }, pan: -0.3 },
    crowing: { part: "double", of: "hop", voice: "clarinet", in: "bloom", octave: 0, level: -19, over: { progress: 0.5 }, pan: -0.25 },
    // Close, and late: a trill that leans on the chord from above.
    itch: { part: "figure", voice: "squeeze", in: "green bloom pond clouds factory rush", phrase: "c3:1 c4:1 c3:1 .:1 c4:1 c3:1 .:4", vary: 0.3, octave: 1, level: -24, over: { danger: 0.35 }, pan: 0.3 },
    // Someone is winding up at the child.
    lurk: { part: "figure", voice: "rubber", in: "green bloom pond clouds factory", phrase: "c0 c0 . c0 c1 . c0 c0 . c1 c0 . c2 c1 . c2 c3! .", vary: 0.2, octave: -1, level: -16, over: { danger: 0.7 } },
    chimes: { part: "drops", voice: "glass", in: "title clouds bubble offer friend end", every: 26, grid: 2, notes: "c3 c4 c5 c6", octave: 1, level: -19, pan: -0.3 },
    bubbles: { part: "drops", voice: "squelch", in: "title green pond bubble offer shelf", every: 30, grid: 1, notes: "c2 c3 c4 c5", octave: 1, level: -24, pan: 0.35 },
    thought: { part: "line", voice: "clarinet", in: "offer end lost", plan: ".. drift .... glint-3 ... ~drift+1 ...", octave: 0, level: -20, arc: "787" },
  },

  cues: {
    // The signature, at its largest: a boing that falls an octave and more and stops on the chord's root.
    pin: { on: "now", parts: [{ voice: "boing", phrase: "c0!:6", level: -7 }, { voice: "tub", phrase: "0!:2", level: -8, octave: -2 }, { voice: "clap", phrase: "14!:1", level: -13 }, { voice: "crowd", phrase: ".:2 c3:2 c2~:6", level: -19 }], duck: { by: 4, seconds: 0.5 } },
    cross: { on: "now", parts: [{ voice: "tuba", phrase: "c0!:3 c0:2 c-1~:7", level: -9, octave: -1 }, { voice: "tub", phrase: "0!:2 0:2 0?:2", level: -11, octave: -2 }], duck: { by: 3, seconds: 0.8 } },
    stomp: { on: "now", parts: [{ voice: "tub", phrase: "0!:4", level: -6, octave: -2 }, { voice: "tuba", phrase: "c0!:4", level: -12, octave: -1 }, { voice: "puff", phrase: "0:3", level: -20 }], duck: { by: 3, seconds: 0.4 } },
    "soon-star": { on: "now", parts: [{ voice: "glass", phrase: "c0:2 c1:2 c2:2 c3!:8", level: -13, octave: 1 }], duck: { by: 2, seconds: 0.8 } },
    // The big gold jelly, caught: the call of its fall climbs on to the top, with the band behind it.
    "big-gold": { on: "now", parts: [{ voice: "glass", phrase: "c1:1 c2:1 c3:1 c4:1 c6!:8", level: -10, octave: 1 }, { voice: "squeeze", phrase: ".:4 c0+c2+c4:8", level: -17 }, { voice: "crowd", phrase: ".:4 c3:8", level: -20 }], duck: { by: 4, seconds: 0.7 } },
    "soon-rain": { on: "now", parts: [{ voice: "squelch", phrase: "c5:1 c3:1 c4:2 c6:1 c2:1 c5:2 c3:1 c4:1 c1:2", level: -17, octave: 1 }] },
    "soon-squeeze": { on: "now", parts: [{ voice: "squeeze", phrase: "c0:3 c1~:3 c2~:3 c3~:7", level: -16 }] },
    rush: { on: "now", parts: [{ voice: "clarinet", phrase: "c0:1 c1:1 c2:1 c3:1 c4!:5", level: -13, octave: 1 }, { voice: "tin", phrase: "14:2 14:2 14!:2", level: -20 }], duck: { by: 3, seconds: 0.5 }, next: "rush" },
    bell: { on: "now", parts: [{ voice: "tin", phrase: "14!:3 14:3 14!:6", level: -10 }, { voice: "glass", phrase: "c3+c5!:6 c3+c5:12", level: -12, octave: 1 }], duck: { by: 6, seconds: 1.4 } },
    win: { on: "beat", chord: "0", parts: [{ voice: "clarinet", phrase: "c0:2 c1:2 c2:2 c1:2 c2:2 c3:2 c4!:12", level: -11, octave: 1 }, { voice: "squeeze", phrase: ".:4 c0+c2:2 .:2 c1+c3:2 .:2 c2+c3+c4:12", level: -14 }, { voice: "tuba", phrase: "c0!:3 .:1 c-1:3 .:1 c0:3 .:1 c0!:10", level: -12, octave: -1 }, { voice: "clap", phrase: ".:12 14!:4 14:3 14!:3", level: -14 }], duck: { by: 7, seconds: 1.7 }, next: "won" },
    friend: { on: "beat", chord: "0", parts: [{ voice: "clarinet", phrase: "c0:2 c1:2 c2:2 c4:2 c3:2 c2:2 c4!:12", level: -12, octave: 1 }, { voice: "rubber", phrase: "c2:2 c3:2 c4:2 c6:2 c5:2 c4:2 c7:12", level: -10 }, { voice: "crowd", phrase: ".:8 c2+c4:14", level: -20 }], duck: { by: 6, seconds: 1.7 }, next: "friend" },
    // A shrug, not a joke at the child: down by step and a soft landing.
    lost: { on: "beat", parts: [{ voice: "clarinet", phrase: "c3:4 c2:4 c1:4 c0:10", level: -14 }, { voice: "tuba", phrase: ".:12 c0:8", level: -15, octave: -1 }], duck: { by: 5, seconds: 1.4 }, next: "lost" },
    good: { on: "now", chord: "0", parts: [{ voice: "glass", phrase: "c1:2 c2:2 c3:2 c5!:8", level: -12, octave: 1 }, { voice: "squeeze", phrase: ".:4 c0+c1+c2:10", level: -19 }], duck: { by: 4, seconds: 0.8 } },
    soft: { on: "now", parts: [{ voice: "rubber", phrase: "c2:4 c1:10", level: -14 }] },
  },
  sounds: {
    grab: { phrase: "0:1", voice: "squelch", on: "smooth", octave: 0, level: -11, gap: 0.03 },
    gold: { phrase: "0:1 2:1 4:4", voice: "glass", on: "chord", octave: 1, level: -13, body: { voice: "squelch", level: -15 }, duck: 2 },
    far: { phrase: "0:1", voice: "squelch", on: "smooth", level: -23, gap: 0.12 },
    "wind-up": { phrase: "0:1 1:1 2:1 3:1", voice: "rubber", on: "smooth", level: -15, gap: 0.15 },
    dash: { phrase: "0:1", voice: "puff", on: "drum", level: -16, gap: 0.06 },
    bonk: { phrase: "0:3", voice: "boing", on: "chord", level: -10, body: { voice: "tub", level: -9 }, gap: 0.05, duck: 2 },
    block: { phrase: "0:2", voice: "tin", on: "chord", octave: 2, level: -14, body: { voice: "clap", level: -16 }, gap: 0.1 },
    clash: { phrase: "0:2", voice: "rubber", on: "chord", level: -13, body: { voice: "clap", level: -14 }, gap: 0.1 },
    shrug: { phrase: "0:3", voice: "tuba", on: "chord", octave: -1, level: -13, gap: 0.1 },
    wobble: { phrase: "2:1 1:1 0:1", voice: "rubber", on: "smooth", octave: 1, level: -13, gap: 0.1 },
    splash: { phrase: "0:3", voice: "puff", on: "drum", level: -13, body: { voice: "squelch", level: -12 } },
    fall: { phrase: "4:1 3:1 2:1 1:1 0:3", voice: "clarinet", on: "smooth", octave: 1, level: -18 },
    puff: { phrase: "0:2", voice: "puff", on: "drum", level: -15, gap: 0.1 },
    back: { phrase: "0:1 2:2", voice: "squelch", on: "chord", level: -12 },
    hop: { phrase: "0:1 1:1", voice: "squelch", on: "chord", octave: 1, level: -17, gap: 0.08 },
    bank: { phrase: "1:1 0:1", voice: "tin", on: "chord", octave: 1, level: -19, gap: 0.08 },
    bump: { phrase: "0:2", voice: "boing", on: "chord", octave: 0, level: -15, gap: 0.08 },
    jam: { phrase: "0:1", voice: "squelch", on: "chord", octave: -1, level: -12, body: { voice: "puff", level: -20 }, gap: 0.1 },
    whomp: { phrase: "0:1", voice: "tub", on: "drum", level: -12, body: { voice: "clap", level: -20 }, gap: 0.12 },
    "wind-soon": { phrase: "0:10", voice: "puff", on: "drum", level: -27 },
    wind: { phrase: "0:18", voice: "puff", on: "drum", level: -22 },
    "spoon-turns": { phrase: "0:1 0:1 0:1 0:1", voice: "clap", on: "drum", level: -24 },
    land: { phrase: "0:1", voice: "tub", on: "chord", octave: -1, level: -20, gap: 0.09 },
    count: { phrase: "0:2", voice: "rubber", on: "chord", level: -10, body: { voice: "clap", level: -17 } },
    go: { phrase: "0:1 2:4", voice: "clarinet", on: "chord", level: -12, body: { voice: "clap", level: -12 } },
    goal: { phrase: "0:4", voice: "glass", on: "chord", octave: 1, level: -11, body: { voice: "tin", level: -23 } },
    stamp: { phrase: "0:1", voice: "tub", on: "drum", level: -10, body: { voice: "clap", level: -16 } },
    tap: { phrase: "0:1", voice: "squelch", on: "smooth", octave: 1, level: -16 },
  },
})
