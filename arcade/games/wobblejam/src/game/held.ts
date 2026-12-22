// A round left part-way (closed, reloaded, out of time) and come back to: the
// whole model, every rival's memory and what the goals have counted, as plain
// data in the save. Anything that does not read back as a round that can be
// stepped is dropped: the child gets a new round, never a broken one.

import { type Lineup, botsFor } from "../lineup.ts"
import { ARENAS } from "../sim/arenas.ts"
import { RIVALS } from "../sim/cast.ts"
import { restore, serialise, type State, step } from "../sim/sim.ts"
import type { Resume, Round } from "./play.ts"

export type Held = { readonly v: 1; readonly lineup: Omit<Lineup, "cfg">; readonly state: State; readonly minds: readonly unknown[]; readonly log: object; readonly met: readonly boolean[] }

/** Numbers to three decimals: a third of the size, and nothing a child could see. */
const trim = (_key: string, v: unknown) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v)

/** The save keeps at most 32 KB: a round that would crowd the career out is not kept. */
const MOST = 24_000

export function holdRound(r: Pick<Round, "lineup" | "state" | "match" | "log" | "goalsMet">): Held | null {
  if (r.state.phase === "done") return null
  const { cfg: _, ...lineup } = r.lineup
  // What was asked of the log, without its private clockwork being named here.
  const held: Held = { v: 1, lineup, state: JSON.parse(serialise(r.state)) as State, minds: r.match.sources.map((s) => s.save()), log: { ...r.log }, met: [...r.goalsMet] }
  const text = JSON.stringify(held, trim)
  return text.length > MOST ? null : (JSON.parse(text) as Held)
}

export function readHeld(data: unknown): { lineup: Lineup; resume: Resume } | null {
  try {
    const h = JSON.parse(JSON.stringify(data)) as Held
    if (h?.v !== 1) return null
    const state = restore(JSON.stringify(h.state))
    const { cfg, cs, phase } = state
    if (phase !== "play" && phase !== "count") return null
    if (!(cfg.arena in ARENAS) || cs.length < 2 || cs.length > 8 || cs.length !== cfg.critters.length || cs.length !== h.lineup.seats.length) return null
    if (cs.some((c, i) => c.id !== i || (c.cast !== "you" && !(c.cast in RIVALS)) || !Array.isArray(c.stack) || ![c.x, c.y, c.vx, c.vy, c.r, c.mass].every(Number.isFinite))) return null
    if (cs[0]?.cast !== "you" || h.lineup.child !== 0 || !Array.isArray(h.lineup.goals) || !Array.isArray(h.minds) || !(state.left > 0)) return null
    const lineup: Lineup = { ...h.lineup, cfg }
    // It must run: a copy, its rivals with their memories, for half a second.
    const copy = restore(JSON.stringify(state))
    const minds = botsFor(lineup)
    for (const [i, b] of minds.entries()) if (b && h.minds[i]) b.memory = JSON.parse(JSON.stringify(h.minds[i])) as typeof b.memory
    for (let t = 0; t < 30 && copy.phase !== "done"; t++) step(copy, minds.map((b, i) => b?.next(copy, i)))
    if (!copy.cs.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y))) return null
    return { lineup, resume: { state, minds: h.minds, log: h.log ?? {}, met: (h.met ?? []).map((x) => x === true) } }
  } catch (error) {
    console.warn("[wobblejam] a round left part-way could not be read; a new one it is", error)
    return null
  }
}
