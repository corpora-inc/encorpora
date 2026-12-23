// What Play plays. A child who only ever taps Play sees the whole game: each
// new arena once, each new way to play once, whatever has just opened in the
// round made for it, a duel when a rival is waiting; and in between, a
// scramble in the arena played least, then one of the other ways to play,
// turn about. Made from the save alone, so the title can say what comes next.
// A choice made in Pick holds for the visit instead (game/app.ts).

import { arenaOpen, duelsOpen, LATER, type LaterId, laterFresh, modeOpen } from "./career.ts"
import { cupPlan } from "./cup.ts"
import type { Choice } from "./lineup.ts"
import type { FriendId, ModeId, SaveData } from "./save.ts"
import { ARENA_ORDER, type ArenaId, ARENAS } from "./sim/arenas.ts"
import type { Perk } from "./sim/sim.ts"

/** Where each rival asks for its duel: the place that suits it. */
export const DUEL_ARENA: Record<FriendId, ArenaId> = { gobbo: "green", fizz: "bloom", bonko: "pond", clank: "factory", zigzag: "green", gloop: "clouds", snoot: "factory", wob: "bloom" }
/** Rounds between two duels put to the child. */
const DUEL_EVERY = 5

const played = (save: SaveData, a: ArenaId) => save.arenas[a]?.r ?? 0
const turns = (save: SaveData, m: ModeId) => save.modes[m]?.r ?? 0

/** The open arena played least (never the one just played, if there is another). */
function leastArena(save: SaveData, fits: (a: ArenaId) => boolean = () => true): ArenaId {
  const open = ARENA_ORDER.filter((a) => arenaOpen(save, a) && fits(a))
  const other = open.filter((a) => a !== save.arena)
  return (other.length > 0 ? other : open).reduce((best, a) => (played(save, a) < played(save, best) ? a : best), (other[0] ?? open[0] ?? "green") as ArenaId)
}
const wet = (a: ArenaId) => ARENAS[a].edge !== "wall"
const walled = (a: ArenaId) => ARENAS[a].edge === "wall"

/** `day`: the day's key, so the daily can take its turn. Without it, it never does. */
export function suggest(save: SaveData, day?: string): Choice {
  if (save.rounds === 0) return { mode: "first", arena: "green", perk: null }
  const perk = (save.perk as Perk) ?? null
  const duel = (rival: FriendId): Choice => ({ mode: "duel", arena: DUEL_ARENA[rival], perk, rival })
  const go = (mode: ModeId): Choice => {
    if (mode === "daily") return { mode, arena: "green", perk, ...(day ? { day } : {}) }
    if (mode === "cup") return { mode, arena: cupPlan(save.cup + 1).arena, perk }
    return { mode, arena: leastArena(save, mode === "splash" ? wet : undefined), perk }
  }

  // Something just opened: the round that shows it.
  const arena = ARENA_ORDER.find((a) => arenaOpen(save, a) && played(save, a) === 0)
  if (arena) return { mode: "scramble", arena, perk }
  const later = LATER.find((l) => laterFresh(save, l.id))
  if (later) return forLater(later.id, save, duel, go)
  const mode = (["buddies", "boss", "splash", "cup"] as const).find((m) => modeOpen(save, m) && turns(save, m) === 0)
  if (mode) return go(mode)
  const daily = day !== undefined && modeOpen(save, "daily") && save.rounds >= 5
  if (daily && turns(save, "daily") === 0) return go("daily")

  // A rival is waiting for its duel, and the last one was a while ago.
  const waiting = duelsOpen(save).find((id) => save.rounds - (save.duels[id]?.at ?? 0) >= DUEL_EVERY)
  if (waiting && save.mode !== "duel") return duel(waiting)

  // Turn about: a scramble, then one of the others, the one that has had the fewest turns.
  if (save.mode !== "scramble") return go("scramble")
  const others = (["buddies", "boss", "splash", "cup"] as ModeId[]).filter((m) => modeOpen(save, m))
  if (daily && save.daily.day !== day) others.push("daily")
  if (others.length === 0) return go("scramble")
  // The cup has no end: it comes round twice as often, and more once it is most of what is left.
  const share = (m: ModeId) => turns(save, m) / (m === "cup" ? (save.rounds > 100 ? 5 : 2) : 1)
  return go(others.reduce((best, m) => (share(m) < share(best) ? m : best)))
}

function forLater(id: LaterId, save: SaveData, duel: (r: FriendId) => Choice, go: (m: ModeId) => Choice): Choice {
  if (id.startsWith("duel-")) return duel(id.slice(5) as FriendId)
  if (id === "wob2" || id === "wob3") return go("boss")
  if (id === "breezy") return { ...go("scramble"), arena: leastArena(save, walled) }
  return go("scramble")
}
