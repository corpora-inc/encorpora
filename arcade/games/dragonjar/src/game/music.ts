// The score, playing: "The Egg and the Gong" (arcade/parts/music/scores/dragonjar.ts),
// a night market inside a glass jar. Play says what is happening to `Score`;
// this passes it on in the score's own words. What the hand does sounds in the
// maqam of the moment, and a chain climbs it step by step.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/dragonjar.ts"
import type { Act, Listener } from "./score.ts"

type State = keyof typeof SCORE.states & string
type Cue = keyof typeof SCORE.cues & string
type Effect = keyof typeof SCORE.sounds & string
/** What this file asks of the engine. */
export type Band = Pick<Music<State, Cue, Effect>, "to" | "set" | "cue" | "sound" | "stop">

/** Acts the score answers with a flourish, and those it answers with a sound. */
const CUES: Partial<Record<Act, Cue>> = { trick: "trick", "new-kind": "kind", roar: "roar", sweep: "sweep", overflow: "overflow" }
const SOUNDS: Partial<Record<Act, Effect>> = {
  drop: "drop",
  land: "land",
  merge: "merge",
  spark: "spark",
  match: "match",
  streak: "streak",
  "power-ready": "ready",
  power: "power",
  fizzle: "fizzle",
  bumper: "bumper",
  "gust-warn": "breath",
  gust: "gust",
  "shake-warn": "rattle",
  shake: "shake",
  crack: "crack",
  star: "star",
  warn: "warn",
  good: "good",
  soft: "soft",
  press: "press",
}
/** Steps an act with no pitch of its own climbs, round and round, so that no two running are alike. */
const ROUND = 5

/** Hears play, and has the band answer. */
export function answer(band: Band): Listener {
  const turns = new Map<Act, number>()
  return {
    state(state) {
      // Play time is over: the last of it dies away, and nothing begins again.
      if (state === "bye") band.stop()
      else band.to(state)
    },
    feel(levels) {
      band.set({ danger: levels.tension, intensity: levels.intensity, progress: levels.progress })
    },
    act(act, weight, step) {
      const cue = CUES[act]
      if (cue) {
        band.cue(cue)
        return
      }
      const name = SOUNDS[act]
      if (!name) return
      let degree = step
      if (degree === null) {
        degree = turns.get(act) ?? 0
        turns.set(act, (degree + 1) % ROUND)
      }
      band.sound(name, { degree, weight })
    },
  }
}

/** The band for this visit. */
export const bandOf = (arcade: Arcade) => Music.of(arcade, SCORE)
