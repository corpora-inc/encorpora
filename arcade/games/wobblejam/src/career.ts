// The career: what opens when, the rivals' ranks, the rivals book, trophies,
// and the quiet difficulty. Pure: a save in, a save and its news out.

import { type Goal, goalMet, type RoundLog } from "./goals.ts"
import type { ModeId, RivalRecord, SaveData } from "./save.ts"
import { ARENA_ORDER, type ArenaId } from "./sim/arenas.ts"
import { type CastId, RIVAL_ORDER } from "./sim/cast.ts"
import { type Critter, PERKS, type Perk, placeOf, score, type State } from "./sim/sim.ts"
import { bitCount, haveKeys, ITEMS, itemKey } from "./wardrobe.ts"

// ─── What opens when ─────────────────────────────────────────────────────────

/** Rounds finished before each arena opens. */
export const ARENA_AFTER: Record<ArenaId, number> = { green: 0, bloom: 2, pond: 4, clouds: 7, factory: 10 }
/** Rounds finished before each mode opens. */
export const MODE_AFTER: Record<ModeId, number> = { scramble: 1, daily: 2, buddies: 3, boss: 6, splash: 9 }
/** Rounds finished before each rival joins. */
export const RIVAL_AFTER: Record<string, number> = { gobbo: 0, fizz: 1, bonko: 2, clank: 4, zigzag: 6, gloop: 9, snoot: 13 }
/** Stars before each perk opens. */
export const PERK_AFTER: Record<Perk, number> = { sticky: 0, zoomies: 0, bigbonk: 5, magnet: 12, quick: 22, bouncy: 34 }

/**
 * After the last arena opens (round 11), the rounds keep changing: something
 * new to meet at least every three rounds through round 30. Rounds finished
 * before each opens; the round after is the first to have it.
 */
export type LaterId =
  | "rain"
  | "trick-gobbo"
  | "night"
  | "star"
  | "trick-fizz"
  | "trick-bonko"
  | "layouts"
  | "squeeze"
  | "trick-clank"
  | "wob2"
  | "trick-zigzag"
  | "breezy"
  | "trick-gloop"
  | "trick-snoot"

export const LATER: readonly { readonly id: LaterId; readonly after: number; readonly name: string }[] = [
  { id: "rain", after: 11, name: "Jelly rain" },
  { id: "trick-gobbo", after: 12, name: "Gobbo's slurp" },
  // After 13: Snoot joins (RIVAL_AFTER).
  { id: "night", after: 14, name: "Night rounds" },
  { id: "star", after: 15, name: "The big gold jelly" },
  { id: "trick-fizz", after: 16, name: "Fizz's hop" },
  { id: "trick-bonko", after: 18, name: "Bonko's double bonk" },
  { id: "layouts", after: 19, name: "New layouts" },
  { id: "squeeze", after: 20, name: "The squeeze" },
  { id: "trick-clank", after: 21, name: "Clank's shell" },
  { id: "wob2", after: 22, name: "Big Wob gets cross" },
  { id: "trick-zigzag", after: 24, name: "Zigzag's bank shot" },
  { id: "breezy", after: 25, name: "Breezy days" },
  { id: "trick-gloop", after: 27, name: "Gloop's jam" },
  { id: "trick-snoot", after: 29, name: "Snoot's swipe" },
]

const LATER_AFTER = new Map(LATER.map((l) => [l.id, l.after]))
export const laterOpen = (save: SaveData, id: LaterId) => save.rounds >= (LATER_AFTER.get(id) ?? 99)
/** The round just after this opened: the one where it is sure to show up. */
export const laterFresh = (save: SaveData, id: LaterId) => save.rounds === LATER_AFTER.get(id)
/** A rival has learned its trick. */
export const trickOpen = (save: SaveData, id: string) => LATER_AFTER.has(`trick-${id}` as LaterId) && laterOpen(save, `trick-${id}` as LaterId)

export const arenaOpen = (save: SaveData, id: ArenaId) => save.rounds >= ARENA_AFTER[id]
export const modeOpen = (save: SaveData, id: ModeId) => save.rounds >= MODE_AFTER[id]
export const perkOpen = (save: SaveData, id: Perk) => save.rounds >= 1 && save.stars >= PERK_AFTER[id]
export const rivalsMet = (save: SaveData): CastId[] => RIVAL_ORDER.filter((id) => save.rounds >= (RIVAL_AFTER[id] ?? 99))

/** A rival's rank: it gets smarter as the child beats it. */
export function rankOf(save: SaveData, id: string): 1 | 2 | 3 {
  const beats = save.rivals[id]?.beats ?? 0
  return beats >= 10 ? 3 : beats >= 4 ? 2 : 1
}

/** Beats until the next rank, or 0 at the top. */
export function beatsToRank(save: SaveData, id: string): number {
  const beats = save.rivals[id]?.beats ?? 0
  return beats >= 10 ? 0 : beats >= 4 ? 10 - beats : 4 - beats
}

/**
 * The quiet help: 1 for a child who keeps losing, 0 at par, below 0 for a
 * child who keeps winning (then the rivals turn on the child sooner and
 * react quicker). Never a change to anyone's body.
 */
export function assistOf(save: SaveData): number {
  return Math.max(-0.45, Math.min(1, 1 - save.skill / 700))
}

/** How seasoned the child is, for goals: 0 to 4. */
export function tierOf(save: SaveData): number {
  return Math.max(0, Math.min(4, Math.floor(save.rounds / 6) + (save.skill > 650 ? 1 : 0)))
}

// ─── Trophies ────────────────────────────────────────────────────────────────

export type TrophyId =
  | "first-win"
  | "hat-trick"
  | "pinner"
  | "tall"
  | "sky-high"
  | "gold-rush"
  | "every-arena"
  | "buddies"
  | "wob"
  | "last-in"
  | "daily"
  | "book-half"
  | "book-full"
  | "smartest"
  | "comeback"
  | "stars"
  | "pip"

export const TROPHIES: readonly { readonly id: TrophyId; readonly name: string; readonly how: string }[] = [
  { id: "first-win", name: "First win", how: "Win a round" },
  { id: "hat-trick", name: "Hat trick", how: "Win 3 rounds in a row" },
  { id: "pinner", name: "Pinner", how: "Pin 10 towers" },
  { id: "tall", name: "Tall order", how: "Carry 25 at once" },
  { id: "sky-high", name: "Sky high", how: "Carry 40 at once" },
  { id: "gold-rush", name: "Gold rush", how: "Grab 20 gold jellies" },
  { id: "every-arena", name: "Globetrotter", how: "Win in every arena" },
  { id: "buddies", name: "Team jam", how: "Win a Buddies round" },
  { id: "wob", name: "Giant toppler", how: "Beat Big Wob" },
  { id: "last-in", name: "Last one in", how: "Win Splash Out" },
  { id: "daily", name: "Regular", how: "Play the daily on 3 days" },
  { id: "book-half", name: "Half a book", how: "Fill half the rivals book" },
  { id: "book-full", name: "Full book", how: "Fill the whole rivals book" },
  { id: "smartest", name: "Top rank", how: "Bring a rival to rank 3" },
  { id: "comeback", name: "Comeback", how: "Win from last at half time" },
  { id: "stars", name: "Starry", how: "Earn 60 stars" },
  { id: "pip", name: "Moonlit", how: "Beat Pip in the daily" },
]

export const trophyBit = (id: TrophyId) => 1 << TROPHIES.findIndex((t) => t.id === id)
export const hasTrophy = (save: SaveData, id: TrophyId) => (save.trophies & trophyBit(id)) !== 0

/** Stamps in the rivals book: one per rival per arena (beaten there). */
export function bookStamps(save: SaveData): number {
  let n = 0
  for (const id of RIVAL_ORDER) n += bitCount((save.book[id] ?? 0) & 0xff)
  return n
}
export const BOOK_SIZE = RIVAL_ORDER.length * ARENA_ORDER.length

// ─── Recording a round ───────────────────────────────────────────────────────

export type RoundSummary = {
  readonly mode: ModeId | "first"
  readonly arena: ArenaId
  readonly state: State
  readonly log: RoundLog
  readonly goals: readonly Goal[]
  readonly child: number
  /** The day's key, for a daily round. */
  readonly day?: string
}

export type News = {
  readonly place: number
  readonly of: number
  readonly won: boolean
  readonly score: number
  readonly goals: readonly boolean[]
  readonly stars: number
  /** Rivals finished above this round (beaten). */
  readonly beaten: readonly CastId[]
  /** New stamps in the book. */
  readonly stamps: readonly { readonly rival: CastId; readonly arena: ArenaId; readonly gold: boolean }[]
  readonly ranks: readonly { readonly rival: CastId; readonly rank: number }[]
  readonly trophies: readonly TrophyId[]
  readonly opened: readonly { readonly kind: "arena" | "mode" | "rival" | "perk" | "item" | "later"; readonly id: string }[]
  readonly dailyBest: boolean
  readonly bestScore: boolean
}

/** Keep a finished round in the save. Returns what is new, for the results card. */
export function recordRound(save: SaveData, summary: RoundSummary, owned: ReadonlySet<string> = new Set()): News {
  const { state, log, child } = summary
  const me = state.cs[child] as Critter
  const team = summary.mode === "buddies" || summary.mode === "boss" || (summary.mode === "daily" && state.cfg.mode === "buddies")
  const place = placeOf(state, child)
  const of = team ? 2 : state.cs.length
  const won = place === 1
  const mine = score(me)

  const before = {
    arenas: ARENA_ORDER.filter((a) => arenaOpen(save, a)),
    modes: (["scramble", "daily", "buddies", "boss", "splash"] as const).filter((m) => modeOpen(save, m)),
    rivals: rivalsMet(save),
    perks: PERKS.filter((p) => perkOpen(save, p)),
    items: haveKeys(save, owned),
    ranks: new Map(RIVAL_ORDER.map((r) => [r, rankOf(save, r)])),
    later: LATER.filter((l) => laterOpen(save, l.id)).map((l) => l.id),
  }

  // Goals and stars: one a goal, one a win.
  const goals = summary.goals.map((g) => goalMet(g, state, log))
  const stars = goals.filter(Boolean).length + (won ? 1 : 0)
  save.stars += stars
  save.rounds += 1
  if (won) {
    save.wins += 1
    save.streak += 1
    save.bestStreak = Math.max(save.bestStreak, save.streak)
  } else save.streak = 0

  // The quiet difficulty: up after a win, down after a loss, a little either way in between.
  if (summary.mode !== "first") {
    const last = place === of && !team
    // A win counts for less as the child gets better, so a strong child still wins about half.
    const delta = won ? Math.round(85 - 45 * (save.skill / 1000)) : last ? -55 : place === 2 && of > 3 ? -20 : -40
    save.skill = Math.max(0, Math.min(1000, save.skill + delta))
  }

  // Rivals beaten, the book, their ranks.
  const beaten: CastId[] = []
  const stamps: { rival: CastId; arena: ArenaId; gold: boolean }[] = []
  const arenaBit = ARENA_ORDER.indexOf(summary.arena)
  let nemesis = ""
  for (const c of state.cs) {
    if (c.id === child || c.cast === "you" || c.cast === "wob" || c.cast === "pip" || c.team === me.team) continue
    save.rivals[c.cast] ??= { beats: 0, lost: 0, met: 0 }
    const rec = save.rivals[c.cast] as RivalRecord
    rec.met += 1
    const beat = team ? won : placeOf(state, c.id) > place
    if (beat) {
      rec.beats += 1
      beaten.push(c.cast)
      const had = save.book[c.cast] ?? 0
      let now = had | (1 << arenaBit)
      if (won) now |= 1 << (8 + arenaBit)
      if (now !== had) {
        if ((had & (1 << arenaBit)) === 0) stamps.push({ rival: c.cast, arena: summary.arena, gold: won })
        else if (won && (had & (1 << (8 + arenaBit))) === 0) stamps.push({ rival: c.cast, arena: summary.arena, gold: true })
      }
      save.book[c.cast] = now
    } else {
      rec.lost += 1
      if (!team && placeOf(state, c.id) === 1) nemesis = c.cast
    }
  }
  save.nemesis = nemesis
  const ranks = RIVAL_ORDER.filter((r) => rankOf(save, r) > (before.ranks.get(r) ?? 1)).map((r) => ({ rival: r, rank: rankOf(save, r) }))

  // Records.
  save.arenas[summary.arena] ??= { r: 0, w: 0, best: 0 }
  const a = save.arenas[summary.arena] as { r: number; w: number; best: number }
  a.r += 1
  if (won) a.w += 1
  const bestScore = mine > a.best && summary.mode !== "first"
  a.best = Math.max(a.best, mine)
  const modeKey = summary.mode === "first" ? "scramble" : summary.mode
  save.modes[modeKey] ??= { r: 0, w: 0 }
  const m = save.modes[modeKey] as { r: number; w: number }
  m.r += 1
  if (won) m.w += 1
  const t = save.totals
  t.bonks += me.st.bonks
  t.pins += me.st.pins
  t.golds += me.st.golds
  t.steals += me.st.steals
  t.splashed += me.st.splashed
  t.best = Math.max(t.best, me.st.best)
  let dailyBest = false
  if (summary.mode === "daily" && summary.day) {
    if (save.daily.day !== summary.day) {
      save.daily.day = summary.day
      save.daily.best = 0
    }
    if (mine > save.daily.best) {
      dailyBest = save.daily.best > 0 || mine > 0
      save.daily.best = mine
    }
    if (!save.daily.days.includes(summary.day)) save.daily.days = [...save.daily.days, summary.day].sort().slice(-30)
  }
  save.sinceCrate += 1

  // Trophies.
  const got: TrophyId[] = []
  const award = (id: TrophyId, yes: boolean) => {
    if (yes && !hasTrophy(save, id)) {
      save.trophies |= trophyBit(id)
      got.push(id)
    }
  }
  award("first-win", save.wins >= 1)
  award("hat-trick", save.streak >= 3)
  award("pinner", t.pins >= 10)
  award("tall", t.best >= 25)
  award("sky-high", t.best >= 40)
  award("gold-rush", t.golds >= 20)
  award("every-arena", ARENA_ORDER.every((id) => (save.arenas[id]?.w ?? 0) > 0))
  award("buddies", won && (summary.mode === "buddies" || (summary.mode === "daily" && state.cfg.mode === "buddies")))
  award("wob", won && summary.mode === "boss")
  award("last-in", won && summary.mode === "splash")
  award("daily", save.daily.days.length >= 3)
  award("book-half", bookStamps(save) * 2 >= BOOK_SIZE)
  award("book-full", bookStamps(save) >= BOOK_SIZE)
  award("smartest", RIVAL_ORDER.some((r) => rankOf(save, r) === 3))
  award("comeback", won && log.halfPlace > 0 && log.halfPlace === log.halfOf && log.halfOf > 1)
  award("stars", save.stars >= 60)
  const pip = state.cs.find((c) => c.cast === "pip")
  award("pip", pip !== undefined && pip.team !== me.team && (team ? won : placeOf(state, pip.id) > place))

  // What opened.
  const opened: { kind: "arena" | "mode" | "rival" | "perk" | "item" | "later"; id: string }[] = []
  for (const l of LATER) if (laterOpen(save, l.id) && !before.later.includes(l.id)) opened.push({ kind: "later", id: l.id })
  for (const id of ARENA_ORDER) if (arenaOpen(save, id) && !before.arenas.includes(id)) opened.push({ kind: "arena", id })
  for (const id of ["scramble", "daily", "buddies", "boss", "splash"] as const) if (modeOpen(save, id) && !before.modes.includes(id)) opened.push({ kind: "mode", id })
  for (const id of rivalsMet(save)) if (!before.rivals.includes(id)) opened.push({ kind: "rival", id })
  for (const id of PERKS) if (perkOpen(save, id) && !before.perks.includes(id)) opened.push({ kind: "perk", id })
  const now = haveKeys(save, owned)
  for (const item of ITEMS) if (now.has(itemKey(item)) && !before.items.has(itemKey(item))) opened.push({ kind: "item", id: itemKey(item) })

  return { place, of, won, score: mine, goals, stars, beaten, stamps, ranks, trophies: got, opened, dailyBest, bestScore }
}
