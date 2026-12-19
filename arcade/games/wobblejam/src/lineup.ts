// Who plays where: a round's config, its rivals at their ranks, their minds,
// and its goals, from the career and the child's choice.

import { arenaOpen, assistOf, modeOpen, rankOf, rivalsMet, tierOf } from "./career.ts"
import { type Goal, pickGoals } from "./goals.ts"
import type { ModeId, SaveData } from "./save.ts"
import { ARENA_ORDER, type ArenaId, ARENAS } from "./sim/arenas.ts"
import { Bot } from "./sim/bots.ts"
import { type CastId, RIVAL_ORDER } from "./sim/cast.ts"
import { hashSeed, int, pick, rand, type Stream } from "./sim/rng.ts"
import type { CritterConfig, Modifier, Mode, Perk, RoundConfig } from "./sim/sim.ts"

export type Choice = { readonly mode: ModeId | "first"; readonly arena: ArenaId; readonly perk: Perk | null; readonly day?: string }

export type Seat = { readonly id: number; readonly cast: CastId; readonly rank: number; readonly friend: boolean }

export type Lineup = {
  readonly choice: Choice
  readonly cfg: RoundConfig
  readonly seed: number
  readonly child: number
  readonly seats: readonly Seat[]
  readonly goals: readonly Goal[]
  readonly assist: number
}

export const SECONDS: Record<ModeId | "first", number> = { first: 60, scramble: 120, buddies: 120, boss: 150, splash: 150, daily: 120 }

const MODIFIERS: readonly Modifier[] = ["gold", "slick", "giant", "rain", "quick", "steady"]

/** The day's key, from a local date. */
export function dayKey(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
}

/** What Play plays: the first round, a new arena once, or the last choice. */
export function suggest(save: SaveData): Choice {
  if (save.rounds === 0) return { mode: "first", arena: "green", perk: null }
  const perk = (save.perk as Perk) ?? null
  const fresh = ARENA_ORDER.find((a) => arenaOpen(save, a) && (save.arenas[a]?.r ?? 0) === 0)
  if (fresh) return { mode: "scramble", arena: fresh, perk }
  const mode = modeOpen(save, save.mode as ModeId) && save.mode !== "daily" ? (save.mode as ModeId) : "scramble"
  const arena = arenaOpen(save, save.arena as ArenaId) ? (save.arena as ArenaId) : "green"
  return { mode, arena: mode === "splash" && ARENAS[arena].edge === "wall" ? "pond" : arena, perk }
}

/** The daily challenge's arena, mode, twist and rivals: the same for every child on a day. */
export function dailyPlan(day: string): { arena: ArenaId; mode: "scramble" | "buddies"; modifier: Modifier; rivals: CastId[] } {
  const rng: Stream = { s: hashSeed(`wobblejam-${day}`) }
  const arena = pick(rng, ARENA_ORDER)
  const mode = rand(rng) < 0.7 ? "scramble" : "buddies"
  const modifier = pick(rng, MODIFIERS)
  const pool = [...RIVAL_ORDER]
  const rivals: CastId[] = []
  while (rivals.length < 5) rivals.push(pool.splice(int(rng, pool.length), 1)[0] as CastId)
  return { arena, mode, modifier, rivals }
}

export function buildLineup(save: SaveData, choice: Choice, seed: number): Lineup {
  const rng: Stream = { s: seed ^ 0x5bd1e995 }
  const assist = choice.mode === "first" ? 1 : assistOf(save)
  const met = rivalsMet(save)
  const you: CritterConfig = { cast: "you", team: 0, perk: choice.perk, start: 0 }
  const seats: Seat[] = [{ id: 0, cast: "you", rank: 0, friend: true }]
  const critters: CritterConfig[] = [you]
  let mode: Mode = "scramble"
  let arena = choice.arena
  const modifiers: Modifier[] = []
  let hearts: number | undefined
  const add = (cast: CastId, team: number, rank: number, start = 0) => {
    seats.push({ id: critters.length, cast, rank, friend: team === 0 })
    critters.push({ cast, team, perk: null, start })
  }
  /** Rivals for a round: a rematch first, a newcomer next, then the rest at random. */
  const draw = (n: number, from: readonly CastId[]): CastId[] => {
    const pool = [...from]
    const out: CastId[] = []
    const take = (id: string) => {
      const i = pool.indexOf(id as CastId)
      if (i >= 0 && out.length < n) out.push(pool.splice(i, 1)[0] as CastId)
    }
    if (save.nemesis) take(save.nemesis)
    const newest = pool.filter((id) => (save.rivals[id]?.met ?? 0) < 2)
    if (newest.length > 0) take(newest[newest.length - 1] as CastId)
    while (out.length < n && pool.length > 0) out.push(pool.splice(int(rng, pool.length), 1)[0] as CastId)
    return out
  }

  if (choice.mode === "first") {
    mode = "first"
    arena = "green"
    add("gobbo", 1, 1)
  } else if (choice.mode === "daily") {
    const plan = dailyPlan(choice.day ?? "")
    arena = plan.arena
    modifiers.push(plan.modifier)
    if (plan.mode === "buddies") {
      mode = "buddies"
      for (const r of plan.rivals.slice(0, 2)) add(r, 0, 2)
      for (const r of plan.rivals.slice(2, 5)) add(r, 1, 2)
    } else for (const [i, r] of plan.rivals.slice(0, 4).entries()) add(r, i + 1, 2)
  } else if (choice.mode === "buddies") {
    mode = "buddies"
    const friends = Math.min(2, Math.floor((met.length - 1) / 2))
    const foes = Math.min(3, met.length - friends)
    const picked = draw(friends + foes, met)
    // Friends are the ones the child knows best; the newcomer plays against.
    for (const r of picked.slice(friends)) add(r, 1, rankOf(save, r))
    for (const r of picked.slice(0, friends)) add(r, 0, rankOf(save, r))
  } else if (choice.mode === "boss") {
    mode = "boss"
    for (const r of draw(2, met)) add(r, 0, rankOf(save, r))
    add("wob", 1, 1 + Math.floor(save.skill / 400), 50 + Math.round((save.skill / 1000) * 80))
  } else if (choice.mode === "splash") {
    mode = "splash"
    hearts = 3
    if (ARENAS[arena].edge === "wall") arena = arenaOpen(save, "clouds") && rand(rng) < 0.5 ? "clouds" : "pond"
    for (const [i, r] of draw(Math.min(4, met.length), met).entries()) add(r, i + 1, rankOf(save, r))
  } else {
    const n = Math.min(met.length, save.rounds <= 1 ? 2 : save.rounds === 2 ? 3 : save.rounds < 8 ? 4 : 5)
    for (const [i, r] of draw(n, met).entries()) add(r, i + 1, rankOf(save, r))
  }

  const cfg: RoundConfig = {
    arena,
    mode,
    seconds: SECONDS[choice.mode],
    critters,
    modifiers,
    ...(hearts !== undefined ? { hearts } : {}),
    favour: { id: 0, chance: choice.mode === "first" ? 0.85 : Math.max(0, 0.04 + 0.3 * assist) },
  }
  const against = seats.filter((s) => !s.friend && s.cast !== "wob").map((s) => s.cast)
  const goals = pickGoals({ mode, arena, critters: critters.length, against, tier: choice.mode === "first" ? 0 : tierOf(save) }, rng)
  return { choice, cfg, seed, child: 0, seats, goals, assist }
}

/** The bots for a lineup: one per seat but the child's (null there). */
export function botsFor(lineup: Lineup): (Bot | null)[] {
  return lineup.seats.map((s) => (s.id === lineup.child ? null : Bot.forRival(s.cast, s.rank, lineup.seed * 31 + s.id * 7919, lineup.child, s.friend ? 0 : lineup.assist, lineup.cfg.mode === "first")))
}
