/**
 * Play, told to a band. The arcade hands the game one (`PlayHost.band`), and
 * then everything heard is the band's: the score's states, its flourishes, and
 * the sound of every action, in the key and the time of the moment. Under
 * Dynawalla there is none, and `Audio` makes its own sounds as it always has.
 */
import type { ScoreAct, ScoreEvent } from "./score.ts"

export type Band = {
  to(state: string): unknown
  set(levels: { readonly intensity?: number; readonly danger?: number; readonly progress?: number }): void
  cue(name: string): void
  sound(name: string, how?: { readonly degree?: number; readonly weight?: number }): void
  stop(): void
}

/** Acts the score answers with a flourish. */
export const CUES: Partial<Record<ScoreAct, string>> = {
  dive: "dive", level: "level", sun: "sun", burst: "burst", core: "core", "seal-opens": "opens",
  "guardian-comes": "guardian", "guardian-home": "home", cleared: "cleared", fall: "fall", revive: "revive",
}

/** Acts it answers with a sound: its name, and how far up `pitch` climbs; no reach is a step taken in turn. */
export const SOUNDS: Partial<Record<ScoreAct, readonly [name: string, reach?: number]>> = {
  hit: ["hit"], wake: ["wake", 8], gem: ["gem", 11], card: ["card"], hurt: ["hurt", 3], shot: ["shot"],
  tide: ["ping", 0], vent: ["vent"], turn: ["turn", 0], press: ["press"], treasure: ["treasure"], wish: ["wish"],
  "seal-holds": ["holds"], tick: ["tick"], chime: ["wish"], right: ["right"],
}

/** Steps an act with no pitch of its own climbs, round and round: no two running are alike. */
const ROUND = 5

export function answer(band: Band): (event: ScoreEvent) => void {
  const turns = new Map<ScoreAct, number>()
  return (event) => {
    if (event.kind === "state") {
      band.to(event.state)
      return
    }
    const cue = CUES[event.act]
    if (cue) {
      band.cue(cue)
      return
    }
    const [name, reach] = SOUNDS[event.act] ?? []
    if (name === undefined) return
    let degree: number
    if (reach === undefined) {
      degree = turns.get(event.act) ?? 0
      turns.set(event.act, (degree + 1) % ROUND)
    } else degree = Math.round(event.pitch * reach)
    band.sound(name, { degree, weight: event.weight })
  }
}
