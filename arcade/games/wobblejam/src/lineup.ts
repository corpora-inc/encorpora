// Who plays where: a round's config, its rivals at their ranks, their minds,
// and its goals, from the career and the child's choice.

import { arenaOpen, assistOf, isFriend, type LaterId, laterFresh, laterOpen, rankOf, rivalsMet, tierOf, trickOpen, twistsOpen } from "./career.ts"
import { cupPlan } from "./cup.ts"
import { type Goal, pickGoals } from "./goals.ts"
import type { FriendId, ModeId, SaveData } from "./save.ts"
import { ARENA_ORDER, type ArenaId, ARENAS, type Layout } from "./sim/arenas.ts"
import { Bot } from "./sim/bots.ts"
import { type CastId, RIVAL_ORDER } from "./sim/cast.ts"
import { hashSeed, int, pick, rand, range, type Stream } from "./sim/rng.ts"
import type { CritterConfig, Happening, Modifier, Mode, Perk, RoundConfig } from "./sim/sim.ts"

export type Choice = { readonly mode: ModeId | "first"; readonly arena: ArenaId; readonly perk: Perk | null; readonly day?: string; /** A duel's rival. */ readonly rival?: FriendId }

export type Seat = { readonly id: number; readonly cast: CastId; readonly rank: number; readonly friend: boolean; readonly trick?: boolean; readonly golden?: boolean }

export type Lineup = {
  readonly choice: Choice
  readonly cfg: RoundConfig
  readonly seed: number
  readonly child: number
  readonly seats: readonly Seat[]
  readonly goals: readonly Goal[]
  readonly assist: number
}

export const SECONDS: Record<ModeId | "first", number> = { first: 60, scramble: 120, buddies: 120, boss: 150, splash: 150, daily: 120, duel: 75, cup: 120 }

const MODIFIERS: readonly Modifier[] = ["gold", "slick", "giant", "rain", "quick", "steady"]

/** The day's key, from a local date. */
export function dayKey(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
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
  // Pip, the moon moth, comes to nothing but the daily: on about half the days, for everyone.
  if (rand(rng) < 0.5) rivals[mode === "buddies" ? 4 : 3] = "pip"
  return { arena, mode, modifier, rivals }
}

/** Two of these at once make neither. */
const SIZES: readonly Modifier[] = ["giant", "tiny"]

export function buildLineup(save: SaveData, choice: Choice, seed: number): Lineup {
  const rng: Stream = { s: seed ^ 0x5bd1e995 }
  // Before a first real win (the lesson round aside), the quiet help is at its fullest.
  const early = choice.mode !== "first" && save.rounds <= 4 && save.wins <= 1
  // A duel or a rung lost before comes back a little kinder.
  const tries = choice.mode === "duel" ? (save.duels[choice.rival ?? ""]?.t ?? 0) : choice.mode === "cup" ? save.cupTry : 0
  const assist = choice.mode === "first" || early ? 1 : Math.min(1, assistOf(save) + (choice.mode === "duel" ? 0.35 : 0.2) * tries)
  const met = rivalsMet(save)
  const you: CritterConfig = { cast: "you", team: 0, perk: choice.perk, start: choice.mode === "duel" ? Math.min(12, tries * 3) : 0, ghost: true }
  const seats: Seat[] = [{ id: 0, cast: "you", rank: 0, friend: true }]
  const critters: CritterConfig[] = [you]
  let mode: Mode = "scramble"
  let arena = choice.arena
  const modifiers: Modifier[] = []
  let hearts: number | undefined
  let wob2 = false
  let layout: Layout = 0
  let night = false
  /** A later thing: sure to show in the round just after it opens, then now and then. */
  const roll = (id: LaterId, chance: number) => laterOpen(save, id) && (laterFresh(save, id) || rand(rng) < chance)
  const add = (cast: CastId, team: number, rankNow: number, startWith = 0, inGold = false) => {
    let [rank, start, gold] = [rankNow, startWith, inGold]
    // A rival that has learned its trick uses it (Pip's own is a pull on jellies).
    const trick = choice.mode !== "first" && trickOpen(save, cast)
    // A golden rival: at its smartest, all in gold, with gold on its tray for whoever bonks it.
    const golden = choice.mode === "scramble" && team !== 0 && roll(`golden-${cast}`, 0.2)
    if (golden) {
      rank = 3
      start = 3
      gold = true
    }
    seats.push({ id: critters.length, cast, rank, friend: team === 0, ...(trick ? { trick } : {}), ...(golden ? { golden } : {}) })
    critters.push({ cast, team, perk: cast === "pip" ? "magnet" : null, start, ...(trick ? { trick } : {}), ...(gold ? { gold } : {}) })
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
    // A rival that has just learned its trick comes to show it.
    const showing = pool.find((id) => laterFresh(save, `trick-${id}` as LaterId) || laterFresh(save, `golden-${id}`))
    if (showing) take(showing)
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
  } else if (choice.mode === "duel") {
    // One rival alone, at its smartest the first time; each try after that it is a little less so,
    // and the child starts with a few jellies (above).
    const rival = choice.rival ?? "gobbo"
    if (rival === "wob") {
      add("wob", 1, Math.max(1, 3 - tries), 24)
      wob2 = false
    } else add(rival, 1, Math.max(1, 3 - tries))
  } else if (choice.mode === "cup") {
    const plan = cupPlan(save.cup + 1)
    arena = plan.arena
    mode = plan.mode
    modifiers.push(...plan.modifiers)
    layout = plan.layout
    night = plan.night
    if (mode === "boss") {
      for (const r of draw(2, met)) add(r, 0, plan.rank)
      add("wob", 1, plan.rank, 40 + Math.min(60, plan.rung * 2))
      wob2 = true
    } else {
      if (mode === "splash") hearts = 3
      for (const [i, r] of draw(Math.min(plan.rivals, met.length), met).entries()) add(r, i + 1, plan.rank)
    }
  } else if (choice.mode === "buddies") {
    mode = "buddies"
    const friends = Math.min(2, Math.floor((met.length - 1) / 2))
    const foes = Math.min(3, met.length - friends)
    const drawn = draw(friends + foes, met)
    // Those the child has made friends with come over to its side first.
    const picked = [...drawn.filter((r) => isFriend(save, r)), ...drawn.filter((r) => !isFriend(save, r))]
    // Friends are the ones the child knows best; the newcomer plays against.
    for (const r of picked.slice(friends)) add(r, 1, rankOf(save, r))
    for (const r of picked.slice(0, friends)) add(r, 0, rankOf(save, r))
  } else if (choice.mode === "boss") {
    mode = "boss"
    for (const r of draw(2, met)) add(r, 0, rankOf(save, r))
    const tower = 62 + Math.round((save.skill / 1000) * 80)
    // The golden tower: a third as many jellies, each worth three, and every bonk that lands takes gold.
    const gold = roll("wob3", 0.4)
    add("wob", 1, 1 + Math.floor(save.skill / 400), gold ? Math.round((tower * 1.25) / 3) : tower, gold)
    wob2 = laterOpen(save, "wob2")
  } else if (choice.mode === "splash") {
    mode = "splash"
    hearts = 3
    if (ARENAS[arena].edge === "wall") arena = arenaOpen(save, "clouds") && rand(rng) < 0.5 ? "clouds" : "pond"
    for (const [i, r] of draw(Math.min(4, met.length), met).entries()) add(r, i + 1, rankOf(save, r))
  } else {
    // Until a first real win, a smaller field.
    // Two rivals fewer for a child who keeps losing: a smaller field is a kinder one, and looks like any other.
    const fewer = save.rounds >= 5 ? Math.round(Math.max(0, assist) * 2.4) : 0
    const n = Math.min(met.length, roll("full", 0.15) ? 7 : save.rounds <= 1 || early ? 2 : save.rounds === 2 ? 3 : Math.max(2, (save.rounds < 8 ? 4 : 5) - fewer))
    for (const [i, r] of draw(n, met).entries()) add(r, i + 1, rankOf(save, r))
  }

  // What changes a round after round 11: a happening or two, a layout, night, a breeze.
  const seconds = SECONDS[choice.mode]
  const happenings: Happening[] = []
  let head = false
  if (choice.mode !== "first" && choice.mode !== "daily" && choice.mode !== "duel" && choice.mode !== "cup") {
    if (roll("rain", 0.4)) happenings.push({ kind: "rain", at: Math.round(range(rng, 25, seconds * 0.45)) })
    if (roll("shower", 0.12)) for (const at of [0.35, 0.5, 0.65]) happenings.push({ kind: "star", at: Math.round(seconds * at) })
    else if (roll("star", 0.4)) happenings.push({ kind: "star", at: Math.round(range(rng, seconds * 0.5, seconds - 36)) })
    if (mode !== "splash" && roll("squeeze", 0.35)) happenings.push({ kind: "squeeze", at: seconds - 30 })
    happenings.sort((a, b) => a.at - b.at)
    if (laterFresh(save, "layouts3")) layout = 2
    else if (roll("layouts", 0.4)) layout = laterOpen(save, "layouts3") && rand(rng) < 0.5 ? 2 : 1
    night = roll("night", 0.25)
    if (ARENAS[arena].edge === "wall" && !ARENAS[arena].wind && roll("breezy", 0.25)) modifiers.push("breezy")
    // A twist: the newest in the round it opens, then any of them now and then; late on, two at once.
    const open = twistsOpen(save)
    const newest = open.find((t) => laterFresh(save, `twist-${t}`))
    if (newest) modifiers.push(newest)
    else if (open.length > 0 && (laterFresh(save, "pairs") || rand(rng) < 0.35)) {
      const first = pick(rng, open)
      modifiers.push(first)
      if (roll("pairs", 0.3)) modifiers.push(pick(rng, open.filter((t) => t !== first && !(SIZES.includes(t) && SIZES.includes(first)))))
    }
    // A head start: everyone begins with ten on the tray.
    head = (mode === "scramble" || mode === "buddies") && roll("head", 0.15)
  }
  const cfg: RoundConfig = {
    arena,
    mode,
    seconds,
    critters: head ? critters.map((c) => ({ ...c, start: c.gold ? 4 : 10 })) : critters,
    modifiers,
    ...(hearts !== undefined ? { hearts } : {}),
    favour: { ...(early || choice.mode === "first" ? { always: true } : {}), id: 0, chance: choice.mode === "first" ? 0.85 : early ? 0.5 : Math.max(0, 0.04 + 0.3 * assist), grip: Math.max(0, assist) * (mode === "splash" ? 0.75 : 0.45) },
    ...(happenings.length > 0 ? { happenings } : {}),
    ...(layout ? { layout } : {}),
    ...(night ? { night } : {}),
    ...(wob2 ? { wob2 } : {}),
  }
  const against = seats.filter((s) => !s.friend && s.cast !== "wob").map((s) => s.cast)
  const goals = pickGoals({ mode, arena, critters: critters.length, against, tier: choice.mode === "first" ? 0 : choice.mode === "duel" ? Math.min(1, tierOf(save)) : tierOf(save), star: happenings.some((h) => h.kind === "star") }, rng)
  return { choice, cfg, seed, child: 0, seats, goals, assist }
}

/** The bots for a lineup: one per seat but the child's (null there). */
export function botsFor(lineup: Lineup): (Bot | null)[] {
  return lineup.seats.map((s) =>
    s.id === lineup.child ? null : Bot.forRival(s.cast, s.rank, lineup.seed * 31 + s.id * 7919, lineup.child, s.friend ? 0 : lineup.assist, lineup.cfg.mode === "first", s.trick === true),
  )
}
