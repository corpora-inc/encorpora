// A simulated career: a child who plays a session a day, with no points and no
// problems, through the game's real save, missions and rules. The tests hold
// what it finds; `npm run career` prints it.

import type { Arcade, Json } from "../../../kit/src/index.ts"
import { BIOME_NAMES } from "./biomes.ts"
import { Seam } from "./game/seam.ts"
import { type Care, createChild } from "./sim/child.ts"
import { World } from "./sim/world.ts"

/** About a six-minute visit: runs of half a minute to a minute, and the looking about between. */
export const RUNS_A_SESSION = 5

/** A host with no wallet and no problems, that keeps saves. */
function plainArcade(): Arcade {
  let kept: { data: Json; revision: number } | null = null
  return {
    game: "foldfox",
    settings: { sound: false, reducedMotion: false, scheme: "light", locale: "en", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: false },
    avatar: null,
    clock: { remaining: null, rate: 1, grace: false },
    paused: false,
    over: false,
    on: () => () => {},
    round: { begin: () => {}, end: () => {} },
    problems: { available: false, remaining: null, ask: async () => ({ outcome: "unavailable", secondsAdded: 0 }) },
    wallet: { balance: null, price: () => null, owned: [], ownedKnown: false, spend: async () => ({ ok: false, code: "unavailable" }), award: async () => ({ ok: false, code: "unavailable" }) },
    saves: {
      available: true,
      load: async () => ({ ok: true, save: kept }),
      store: async (data) => {
        kept = { data, revision: (kept?.revision ?? 0) + 1 }
        return { ok: true, revision: kept.revision }
      },
    },
    report: () => {},
    rooms: { scopes: [], join: async () => null },
    end: () => {},
    loop: () => () => {},
    audio: () => null,
  } as Arcade
}

export type RunNote = { readonly session: number; readonly metres: number; readonly seconds: number; readonly score: number; readonly land: number; readonly gates: number; readonly missions: number }
export type Career = {
  /** What each session brought that was never there before. */
  readonly news: { session: number; what: string }[]
  readonly runs: RunNote[]
  readonly seam: Seam
}

export async function career(care: Care, sessions: number, seed = 1): Promise<Career> {
  const arcade = plainArcade()
  const news: Career["news"] = []
  const runs: RunNote[] = []
  const met = new Set<string>()
  let seam = new Seam(arcade, { seed: () => seed })
  const note = (session: number, what: string) => {
    if (met.has(what)) return
    met.add(what)
    news.push({ session, what })
  }
  let n = seed * 1000
  for (let session = 1; session <= sessions; session++) {
    // Each visit is a new page: only the save comes along.
    seam = new Seam(arcade, { seed: () => ++n })
    await seam.load()
    for (let i = 0; i < RUNS_A_SESSION; i++) {
      for (const m of seam.save.missions) note(session, `goal: ${m.k}`)
      const start = seam.startRun()
      if (!start) break
      const world = new World({ ...start })
      const child = createChild(world, care, start.seed)
      let t = 0
      while (world.status === "running" && t < 600) {
        child.step(1 / 60)
        world.update(1 / 60)
        t += 1 / 60
        for (const e of world.drain()) {
          if (e.type === "biome") note(session, `land: ${BIOME_NAMES[e.index]}`)
          else if (e.type === "folded") note(session, `shape: ${e.form}`)
          else if (e.type === "power") note(session, `power-up: ${e.kind}`)
          else if (e.type === "taught") seam.learned(e.move)
        }
        if (Math.round(t * 60) % 15 === 0) seam.liveMissions(world)
      }
      note(session, `land: ${BIOME_NAMES[start.startLand]}`)
      const result = seam.finishRun(world, "crash")
      for (const p of result.unlocked) note(session, `${p.shelf}: ${p.name}`)
      runs.push({ session, metres: result.distance, seconds: t, score: result.score, land: start.startLand, gates: world.counts.gates, missions: result.completed.length })
      await seam.settled()
    }
  }
  return { news, runs, seam }
}
