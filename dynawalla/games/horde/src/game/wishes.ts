/** One small wish a dive: something to look for, in place of only lasting. */
import { kindOf, type Stage, WATERS } from "./waters.ts"

export type WishKind = "kind" | "gems" | "cores" | "level" | "weapons" | "burst" | "guardian" | "unhurt"
export type Wish = { readonly kind: WishKind; readonly key: string; readonly goal: number; readonly says: string }

/** What a dive has done so far, for its wish. */
export type Doings = {
  readonly lit: Readonly<Record<string, number>>
  readonly gems: number
  readonly cores: number
  readonly level: number
  readonly weapons: number
  readonly bestBurst: number
  readonly cleared: boolean
  readonly bestUnhurt: number
}

const KINDS: readonly WishKind[] = ["kind", "gems", "cores", "level", "weapons", "burst", "guardian", "unhurt"]

/** `last` is the kind of the dive before: never the same twice running. */
export function makeWish(stage: Stage, granted: number, last: WishKind | null, rng: () => number): Wish {
  const from = KINDS.filter((k) => k !== last)
  const kind = from[Math.floor(rng() * from.length)] as WishKind
  const more = Math.min(4, Math.floor(granted / 8))
  switch (kind) {
    case "kind": {
      const early = (WATERS[stage.water] ?? WATERS[0]!).cast.filter((c) => c.from < 1)
      const cast = early[Math.floor(rng() * early.length)] ?? early[0]!
      const goal = Math.round((cast.weight >= 60 ? 40 : 15) * (1 + 0.25 * more))
      return { kind, key: cast.key, goal, says: `WAKE ${goal} ${kindOf(cast.key)?.many ?? ""}` }
    }
    case "gems": { const goal = 90 + 30 * more; return { kind, key: "", goal, says: `GATHER ${goal} GEMS` } }
    case "cores": { const goal = 2 + (more > 2 ? 1 : 0); return { kind, key: "", goal, says: `CATCH ${goal} SUNS` } }
    case "level": { const goal = 6 + more; return { kind, key: "", goal, says: `REACH LEVEL ${goal}` } }
    case "weapons": { const goal = 3 + (more > 1 ? 1 : 0); return { kind, key: "", goal, says: `CARRY ${goal} LIGHTS` } }
    case "burst": { const goal = 12 + 3 * more; return { kind, key: "", goal, says: `WAKE ${goal} AT ONCE` } }
    case "guardian": return { kind, key: "", goal: 1, says: "SEND THE GUARDIAN HOME" }
    case "unhurt": { const goal = 40 + 10 * more; return { kind, key: "", goal, says: `WAKE ${goal} UNTOUCHED` } }
  }
}

export function wishAt(w: Wish, d: Doings): number {
  const n = {
    kind: d.lit[w.key] ?? 0, gems: d.gems, cores: d.cores, level: d.level, weapons: d.weapons,
    burst: d.bestBurst, guardian: d.cleared ? 1 : 0, unhurt: d.bestUnhurt,
  }[w.kind]
  return Math.min(w.goal, n)
}
