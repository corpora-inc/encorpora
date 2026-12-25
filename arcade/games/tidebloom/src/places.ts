// Low Water (`arcade/parts/music/scores/tidepool.ts`), told in ten places. The
// sea, the harmony and the hand's sounds are the same everywhere. What changes
// from place to place is who has the tune, how it goes, and one thing under it
// that belongs there: a bell on a wreck, ice ringing, two marimbas in the kelp.

import type { ScoreSpec } from "../../../parts/music/score.ts"
import { defineScore } from "../../../parts/music/score.ts"
import { SCORE as BASE } from "../../../parts/music/scores/tidepool.ts"
import { air, struck } from "../../../parts/music/voices.ts"
import type { Look } from "./core/levels.ts"

const voices = {
  ...BASE.voices,
  /** A reed pipe, close and warm. */
  pipe: air({ partials: [1, 0.42, 0.2, 0.09, 0.04], wide: 7, breath: 0.12, breathAt: [2600, 1.2], body: [[620, 2, 0.6]], spread: 0.2, attack: 0.07, release: 0.35, vibrato: { rate: 4.6, cents: 9, after: 0.5 }, room: 0.45, echo: 0.2 }),
  /** A ship's bell under water. */
  bell: struck({ rings: [[0.5, 0.35, 3], [1, 1, 2.4], [1.2, 0.4, 1.8], [2, 0.4, 1.2], [2.74, 0.22, 0.7]], around: 300, beater: [1500, 3, 0.06], bright: 16, room: 0.7, echo: 0.3 }),
  /** A far horn. */
  horn: air({ partials: [1, 0.7, 0.45, 0.24, 0.12, 0.06], wide: 6, breath: 0.06, breathAt: [1400, 1], body: [[380, 2, 0.8]], spread: 0.25, attack: 0.16, release: 0.7, room: 0.75, echo: 0.35 }),
  /** Driftwood, struck. */
  wood: struck({ rings: [[1, 1, 0.5], [2.76, 0.45, 0.16], [5.4, 0.2, 0.06]], around: 330, beater: [1800, 4, 0.2], rough: 10, bright: 14, room: 0.3 }),
  /** Ice, rubbed with a wet finger. */
  ice: air({ partials: [1, 0.05, 0.12], wide: 5, breath: 0.02, breathAt: [5200, 1], body: [], spread: 0.5, attack: 0.28, release: 1.6, room: 0.8, echo: 0.4 }),
}
type Voice = keyof typeof voices
type Layers = ScoreSpec<string, string, string, Voice>["layers"]
type LineOf = { voice: Voice; plan: string; octave?: number; level: number }

/** Each place's tune, and its own thing under it. */
const PLACES: Record<Look, { tune: LineOf | null; /** What the score has under the tune that is not heard here. */ without?: readonly string[]; own: Layers }> = {
  // As the score has it: glass tines.
  shallows: { tune: null, own: {} },
  garden: {
    tune: { voice: "harp", plan: "reply .. call | glint . reply' .. | tide+2 . reply%+4 ...", octave: 1, level: -12 },
    without: ["marimba", "whale"],
    own: { buds: { part: "drops", voice: "marimba", in: "title play", every: 9, grid: 2, notes: "c3 c4 c5", octave: 1, level: -19, pan: 0.3 } },
  },
  bay: {
    tune: { voice: "marimba", plan: "tide . call .. | tide+2 . reply .. | ~tide . call' ...", octave: 1, level: -11 },
    without: ["harp", "whale"],
    own: { claws: { part: "figure", voice: "shell", in: "title play", phrase: ["0:3 0:3 0:2 .:4", "0:2 .:4 0:3 0:3"], vary: 0.3, level: -25, arc: "86.87", pan: -0.3 } },
  },
  kelp: {
    tune: { voice: "pipe", plan: "call-2 ... reply-2 ... | glint-3 ... tide-2 ....", octave: 1, level: -16 },
    without: ["harp", "marimba", "drops"],
    own: { night: { part: "figure", voice: "ice", in: "title play", phrase: ["c0:12", "c2:12", "c1:12"], vary: 0.2, level: -21, pan: -0.25 }, stars: { part: "drops", voice: "tine", in: "title play", every: 13, grid: 2, notes: "c4:4 c5:4 c6:4", octave: 1, level: -20, pan: 0.3 } },
  },
  sunset: {
    tune: { voice: "pipe", plan: "call . reply .. | call+2 . tide' .. | reply+2 . call' ...", octave: 1, level: -13 },
    without: ["harp", "whale", "drops", "marimba"],
    own: { evening: { part: "figure", voice: "harp", in: "title play", phrase: "c0:3 c1:3 c2:6", vary: 0.2, octave: 0, level: -17, arc: "7876", pan: 0.25 } },
  },
  wreck: {
    tune: { voice: "bell", plan: "glint-3 .. tide-2 ... | reply-3 ... call-3 ...", octave: 0, level: -15 },
    without: ["harp", "marimba"],
    own: { hull: { part: "figure", voice: "bell", in: "title play", phrase: ["c0:8 c2:16", "c0:24"], vary: 0.2, octave: 0, level: -20, pan: 0.25 }, creak: { part: "figure", voice: "tock", in: "title play", phrase: [".:4 0:2 0:6", ".:8 0:4"], vary: 0.3, level: -20, arc: "7.86.", pan: -0.35 } },
  },
  ice: {
    tune: { voice: "ice", plan: "glint . call .. | glint+2 .. reply ... | call%+4 . glint ...", octave: 2, level: -17 },
    without: ["harp", "marimba", "whale"],
    own: { floe: { part: "figure", voice: "ice", in: "title play", phrase: ["c0+c2:24", "c1+c3:24"], vary: 0.2, octave: 1, level: -22, pan: 0.2 }, chimes: { part: "drops", voice: "tine", in: "title play", every: 7, grid: 1, notes: "c5 c6 c7 c8", octave: 1, level: -21, pan: -0.3 } },
  },
  trench: {
    tune: { voice: "whale", plan: "call-3 .... reply-3 ....", octave: 0, level: -14 },
    without: ["harp", "marimba"],
    own: { dark: { part: "figure", voice: "harp", in: "title play", phrase: "c0:6 c2:6 c1:12", vary: 0.3, octave: -1, level: -17, pan: -0.2 }, deep: { part: "figure", voice: "bell", in: "title play", phrase: "c0:48", vary: 0, steady: true, octave: -1, level: -18 } },
  },
  forest: {
    tune: { voice: "wood", plan: "call . reply . | tide+2 tide . call' . | reply . glint-2 ..", octave: 1, level: -12 },
    without: ["harp", "whale"],
    own: { hands: { part: "figure", voice: "wood", in: "title play", phrase: ".:1 c2:1 .:1 c3:1 c4:1 .:1 c2:1 .:1 c3:1 .:3", vary: 0.4, octave: 0, level: -18, pan: -0.3 } },
  },
  open: {
    tune: { voice: "horn", plan: "call .. reply | tide' .. call+2 .. | reply ...", octave: 0, level: -12 },
    without: ["marimba", "drops", "harp"],
    own: { answer: { part: "line", voice: "whale", in: "title play", plan: "... reply .... glint-3 ....", octave: 1, level: -17, pan: 0.3 } },
  },
}
/** Who hurries when the pool is tight, and in which octave. */
const HURRY: Record<Look, readonly [Voice, number]> = {
  shallows: ["marimba", 1],
  garden: ["harp", 1],
  bay: ["marimba", 0],
  kelp: ["harp", 0],
  sunset: ["tine", 0],
  wreck: ["bell", 1],
  ice: ["tine", 1],
  trench: ["bell", 0],
  forest: ["wood", 1],
  open: ["wood", 0],
}
/** Who is heard in the hush before a problem. */
const HUSH: Record<Look, readonly [Voice, number]> = {
  shallows: ["tine", 1],
  garden: ["harp", 1],
  bay: ["marimba", 1],
  kelp: ["pipe", 0],
  sunset: ["pipe", 1],
  wreck: ["bell", 0],
  ice: ["ice", 1],
  trench: ["whale", 0],
  forest: ["wood", 0],
  open: ["horn", 0],
}
export const LOOKS = Object.keys(PLACES) as Look[]

const base = BASE.layers as Layers
const layers: Record<string, Layers[string]> = {}
for (const [name, layer] of Object.entries(base)) {
  // The tune, and the canon that follows it, belong to the first place.
  if (name === "tune" || name === "canon") layers[name] = { ...layer, only: "place:shallows" }
  else if (name === "marimba") {
    // Under pressure it goes on in the first place only: the others press on with what is theirs, and `second` hurries each on a voice of its own.
    for (const look of LOOKS) if (!PLACES[look].without?.includes(name)) layers[`${name} in ${look}`] = { ...layer, in: look === "shallows" ? layer.in : "play", only: `place:${look}` }
  } else if (name === "glass" || name === "drops") {
    // The hush before a problem: a few far notes, on the voice that is this place's own. Out of the hush the drops are as they were.
    for (const look of LOOKS) {
      const only = `place:${look}`
      if (name === "glass") layers[`${name} in ${look}`] = { ...layer, voice: HUSH[look][0], octave: HUSH[look][1], only } as Layers[string]
      else if (!PLACES[look].without?.includes(name)) layers[`${name} in ${look}`] = { ...layer, in: "title play cove ebb", only }
    }
  } else if (name === "second") {
    for (const look of LOOKS) layers[`${name} in ${look}`] = { ...layer, voice: HURRY[look][0], octave: HURRY[look][1], only: `place:${look}` } as Layers[string]
  } else if (!LOOKS.some((look) => PLACES[look].without?.includes(name))) layers[name] = layer
  else for (const look of LOOKS) if (!PLACES[look].without?.includes(name)) layers[`${name} in ${look}`] = { ...layer, only: `place:${look}` }
}
for (const look of LOOKS) {
  const { tune, own } = PLACES[look]
  const only = `place:${look}`
  // The pool tight: the place keeps its tune and what goes under it, softer, and the score's own hurry goes over them.
  const line = tune ?? (base["tune"] as LineOf)
  layers[`tune pressed in ${look}`] = { part: "line", in: "rising", arc: "78768.798", pan: 0.08, voice: line.voice, plan: line.plan, octave: line.octave ?? 0, level: line.level - 2, only }
  if (tune) layers[`tune in ${look}`] = { part: "line", in: "title play cove win", arc: "78768.798", pan: 0.08, ...tune, only }
  for (const [name, layer] of Object.entries(own)) {
    layers[name] = { ...layer, only }
    layers[`${name} hushed`] = { ...layer, in: "problem", level: layer.level - 4, only }
    layers[`${name} pressed`] = { ...layer, in: "rising", level: layer.level - 2, only }
  }
}

const { layers: _, voices: _v, ...rest } = BASE
export const SCORE = defineScore({ ...rest, voices, layers, choices: { place: LOOKS } })

/** The score as it begins in one place: to render and to measure. */
export const inPlace = (look: Look) => ({ ...SCORE, choices: { place: [look, ...LOOKS.filter((l) => l !== look)] } })
/** All ten, as `parts/music/bin/render.ts --which` takes them. */
export const ALL = LOOKS.map(inPlace)
