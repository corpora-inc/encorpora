// The career: what opens when, the rivals' ranks, the rivals book, trophies,
// and the quiet difficulty. Pure: a save in, a save and its news out.

import { type Goal, goalMet, type RoundLog } from "./goals.ts"
import { CUP_PENNANT, pennants } from "./cup.ts"
import { FRIEND_ORDER, type FriendId, type ModeId, type RivalRecord, type SaveData } from "./save.ts"
import { ARENA_ORDER, type ArenaId } from "./sim/arenas.ts"
import { type CastId, RIVAL_ORDER, RIVALS } from "./sim/cast.ts"
import { type Critter, PERKS, type Perk, placeOf, score, type State, teamScores } from "./sim/sim.ts"
import { bitCount, haveKeys, ITEMS, itemKey } from "./wardrobe.ts"

// ─── What opens when ─────────────────────────────────────────────────────────

/** Rounds finished before each arena opens. */
export const ARENA_AFTER: Record<ArenaId, number> = { green: 0, bloom: 2, pond: 4, clouds: 7, factory: 10 }
/** Rounds finished before each mode opens. */
export const MODE_AFTER: Record<ModeId, number> = { scramble: 1, daily: 2, buddies: 3, boss: 6, splash: 9, duel: 30, cup: 51 }
/** Rounds finished before each rival joins. */
export const RIVAL_AFTER: Record<string, number> = { gobbo: 0, fizz: 1, bonko: 2, clank: 4, zigzag: 6, gloop: 9, snoot: 13 }
/** Stars before each perk opens. */
export const PERK_AFTER: Record<Perk, number> = { sticky: 0, zoomies: 0, bigbonk: 5, magnet: 12, quick: 22, bouncy: 34 }

/**
 * After the last arena opens (round 11), the rounds keep changing: something
 * new to meet at least every three rounds through round 100. Rounds finished
 * before each opens; the round after is the first to have it. To round 30 the
 * rivals learn tricks and the rounds get happenings; from round 31 each rival
 * in turn asks for a duel, and between the duels come twists, new layouts and
 * the Jam Cup, which has no end.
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
  | `duel-${FriendId}`
  | `twist-${TwistId}`
  | `golden-${string}`
  | "layouts3"
  | "head"
  | "wob3"
  | "full"
  | "shower"
  | "pairs"

/** Twists that come to ordinary rounds one by one. */
export type TwistId = "giant" | "moon" | "slick" | "quick" | "rain" | "tiny" | "gold" | "steady"

const GOLDEN_AFTER = [96, 104, 112, 122, 134, 148, 164]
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
  { id: "duel-gobbo", after: 30, name: "Gobbo's duel" },
  { id: "twist-giant", after: 33, name: "Giants" },
  { id: "duel-fizz", after: 36, name: "Fizz's duel" },
  { id: "layouts3", after: 39, name: "Third layouts" },
  { id: "duel-bonko", after: 42, name: "Bonko's duel" },
  { id: "twist-moon", after: 45, name: "Moon day" },
  { id: "duel-clank", after: 48, name: "Clank's duel" },
  // After 51: the Jam Cup (MODE_AFTER).
  { id: "duel-zigzag", after: 54, name: "Zigzag's duel" },
  { id: "twist-slick", after: 57, name: "Slippery day" },
  { id: "duel-gloop", after: 60, name: "Gloop's duel" },
  { id: "head", after: 63, name: "Head start" },
  { id: "duel-snoot", after: 66, name: "Snoot's duel" },
  { id: "wob3", after: 69, name: "Big Wob's gold tower" },
  { id: "twist-quick", after: 72, name: "Quick bonks" },
  { id: "full", after: 75, name: "Full house" },
  { id: "twist-rain", after: 78, name: "Jelly storm" },
  { id: "shower", after: 81, name: "Gold shower" },
  { id: "twist-gold", after: 84, name: "Gold rain" },
  { id: "duel-wob", after: 87, name: "Big Wob's duel" },
  { id: "twist-tiny", after: 90, name: "Tiny day" },
  { id: "pairs", after: 93, name: "Two twists at once" },
  { id: "twist-steady", after: 99, name: "Steady towers" },
  // And a golden day for each rival in turn, further and further apart.
  ...RIVAL_ORDER.map((id, i) => ({ id: `golden-${id}` as const, after: GOLDEN_AFTER[i] ?? 999, name: `Golden ${RIVALS[id].name}` })),
]

/** The twists open to this child, oldest first. */
export const twistsOpen = (save: SaveData): TwistId[] => LATER.filter((l) => l.id.startsWith("twist-") && laterOpen(save, l.id)).map((l) => l.id.slice(6) as TwistId)

// ─── Friends ─────────────────────────────────────────────────────────────────

export const isFriend = (save: SaveData, id: string) => (save.friends & (1 << (FRIEND_ORDER as readonly string[]).indexOf(id))) !== 0 && (FRIEND_ORDER as readonly string[]).includes(id)
export const friendCount = (save: SaveData) => bitCount(save.friends)
/** Rivals whose duel is open and not yet won. */
export const duelsOpen = (save: SaveData): FriendId[] => FRIEND_ORDER.filter((id) => laterOpen(save, `duel-${id}`) && !isFriend(save, id))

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

/** Beats that bring a rival to its second and third rank: slowly, so that getting better pays. */
const RANK_2 = 7
const RANK_3 = 25
/** A rival's rank: it gets smarter as the child beats it. */
export function rankOf(save: SaveData, id: string): 1 | 2 | 3 {
  const beats = save.rivals[id]?.beats ?? 0
  return beats >= RANK_3 ? 3 : beats >= RANK_2 ? 2 : 1
}

/** Beats until the next rank, or 0 at the top. */
export function beatsToRank(save: SaveData, id: string): number {
  const beats = save.rivals[id]?.beats ?? 0
  return beats >= RANK_3 ? 0 : beats >= RANK_2 ? RANK_3 - beats : RANK_2 - beats
}

/**
 * The quiet help: 1 for a child who keeps losing, 0 at par, below 0 for a
 * child who keeps winning (then the rivals turn on the child sooner and
 * react quicker). Never a change to anyone's body.
 */
export function assistOf(save: SaveData): number {
  return Math.max(-0.2, Math.min(1, 1 - save.skill / 700))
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
  | "friend"
  | "friends"
  | "cup"

export const TROPHIES: readonly { readonly id: TrophyId; readonly name: string; readonly how: string }[] = [
  { id: "first-win", name: "First win", how: "Win a round" },
  { id: "hat-trick", name: "Hat trick", how: "Win 3 rounds in a row" },
  { id: "pinner", name: "Pinner", how: "Pin 10 towers" },
  { id: "tall", name: "Tall order", how: "Carry 25 at once" },
  { id: "sky-high", name: "Sky high", how: "Carry 75 at once" },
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
  { id: "friend", name: "New friend", how: "Win a rival's duel" },
  { id: "friends", name: "Friends with all", how: "Win every duel" },
  { id: "cup", name: "Cup hero", how: "Win 9 Jam Cup rounds" },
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
  /** The rival who became a friend this round. */
  readonly friend: FriendId | null
  /** A new pennant from the Jam Cup: its number, or 0. */
  readonly pennant: number
  /** How near it was: the best other score (or Big Wob's, or the other team's) beside the child's. */
  readonly rival: number
  readonly mine: number
  /** Level with the other side at the bell: no win, and a star all the same. */
  readonly tied: boolean
  readonly dailyBest: boolean
  readonly bestScore: boolean
}

/** Rounds lost without a bonk bring the quiet difficulty no lower than this. */
const UNTRIED = 250

/** In `seen`: the child has heard that duels and the cup are there (bits 1 and 2 are the first round's hints). */
const TOLD_LATE = 4

/** Modes in the order they open (a duel is announced by its rival, not as a mode). */
const MODES_IN_ORDER = ["scramble", "daily", "buddies", "boss", "splash", "cup"] as const

/** The best score against the child: a rival's, Big Wob's or the other team's; and the child's side's own. */
function gapOf(state: State, me: Critter): { rival: number; mine: number } {
  if (state.cfg.mode === "buddies") {
    let rival = 0
    let mine = 0
    for (const [team, s] of teamScores(state)) {
      if (team === me.team) mine = s
      else rival = Math.max(rival, s)
    }
    return { rival, mine }
  }
  const foes = state.cs.filter((c) => c.team !== me.team && (state.cfg.mode !== "boss" || c.boss))
  return { rival: foes.reduce((n, c) => Math.max(n, score(c)), 0), mine: score(me) }
}

/** Keep a finished round in the save. Returns what is new, for the results card. */
export function recordRound(save: SaveData, summary: RoundSummary, owned: ReadonlySet<string> = new Set()): News {
  const { state, log, child } = summary
  const me = state.cs[child] as Critter
  const team = state.cfg.mode === "buddies" || state.cfg.mode === "boss"
  const place = placeOf(state, child)
  const of = team ? 2 : state.cs.length
  const won = place === 1
  const mine = score(me)

  const before = {
    arenas: ARENA_ORDER.filter((a) => arenaOpen(save, a)),
    modes: MODES_IN_ORDER.filter((m) => modeOpen(save, m)),
    rivals: rivalsMet(save),
    perks: PERKS.filter((p) => perkOpen(save, p)),
    items: haveKeys(save, owned),
    ranks: new Map(RIVAL_ORDER.map((r) => [r, rankOf(save, r)])),
    later: LATER.filter((l) => laterOpen(save, l.id)).map((l) => l.id),
  }

  // Goals and stars: one a goal, one a win, and one for a tie with the other side.
  const gap = gapOf(state, me)
  const tied = team && !won && gap.mine === gap.rival
  const goals = summary.goals.map((g) => goalMet(g, state, log))
  const stars = goals.filter(Boolean).length + (won || tied ? 1 : 0)
  save.stars += stars
  save.rounds += 1
  if (won) {
    save.wins += 1
    save.streak += 1
    save.bestStreak = Math.max(save.bestStreak, save.streak)
  } else save.streak = 0

  // The quiet difficulty: up after a win, down after a loss, a little either way in between.
  if (summary.mode !== "first" && summary.mode !== "duel") {
    const last = place === of && !team
    // A win counts for less as the child gets better, so a strong child still wins about half.
    const delta = tied ? 0 : won ? Math.round(60 - 35 * (save.skill / 1000)) : last ? -75 : place === 2 && of > 3 ? -35 : -58
    // Easier rivals are for a child who tries the bonk. One who lost without landing any needs the button shown (app.ts), not less to do.
    const least = me.st.bonks > 0 ? 0 : Math.min(save.skill, UNTRIED)
    save.skill = Math.max(least, Math.min(1000, save.skill + delta))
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
  // The lesson is made for a tall tower: records start after it.
  if (summary.mode !== "first") t.best = Math.max(t.best, me.st.best)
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

  // A duel: won, a friend for good; lost, the rival waits and the next is a little kinder.
  let friend: FriendId | null = null
  if (summary.mode === "duel") {
    const foe = state.cs.find((c) => c.id !== child)?.cast as FriendId | undefined
    if (foe && (FRIEND_ORDER as readonly string[]).includes(foe)) {
      if (won && !isFriend(save, foe)) {
        save.friends |= 1 << FRIEND_ORDER.indexOf(foe)
        friend = foe
      } else if (!won) save.duels[foe] = { t: (save.duels[foe]?.t ?? 0) + 1, at: save.rounds }
    }
  }
  // The Jam Cup: a rung up, or the same rung again.
  let pennant = 0
  if (summary.mode === "cup") {
    if (won) {
      save.cup += 1
      save.cupTry = 0
      if (save.cup % CUP_PENNANT === 0) pennant = pennants(save)
    } else save.cupTry += 1
  }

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
  award("sky-high", t.best >= 75)
  award("gold-rush", t.golds >= 20)
  award("every-arena", ARENA_ORDER.every((id) => (save.arenas[id]?.w ?? 0) > 0))
  award("buddies", won && state.cfg.mode === "buddies")
  award("wob", won && state.cfg.mode === "boss")
  award("last-in", won && state.cfg.mode === "splash")
  award("daily", save.daily.days.length >= 3)
  award("book-half", bookStamps(save) * 2 >= BOOK_SIZE)
  award("book-full", bookStamps(save) >= BOOK_SIZE)
  award("smartest", RIVAL_ORDER.some((r) => rankOf(save, r) === 3))
  award("comeback", won && log.halfPlace > 0 && log.halfPlace === log.halfOf && log.halfOf > 1)
  award("stars", save.stars >= 60)
  const pip = state.cs.find((c) => c.cast === "pip")
  award("friend", friendCount(save) >= 1)
  award("friends", friendCount(save) >= FRIEND_ORDER.length)
  award("cup", save.cup >= 9)
  award("pip", pip !== undefined && pip.team !== me.team && (team ? won : placeOf(state, pip.id) > place))

  // What opened.
  const opened: { kind: "arena" | "mode" | "rival" | "perk" | "item" | "later"; id: string }[] = []
  for (const l of LATER) if (laterOpen(save, l.id) && !before.later.includes(l.id)) opened.push({ kind: "later", id: l.id })
  for (const id of ARENA_ORDER) if (arenaOpen(save, id) && !before.arenas.includes(id)) opened.push({ kind: "arena", id })
  for (const id of MODES_IN_ORDER) if (modeOpen(save, id) && !before.modes.includes(id)) opened.push({ kind: "mode", id })
  for (const id of rivalsMet(save)) if (!before.rivals.includes(id)) opened.push({ kind: "rival", id })
  for (const id of PERKS) if (perkOpen(save, id) && !before.perks.includes(id)) opened.push({ kind: "perk", id })
  // A save from before friends and the cup, already past where they open: told once, on its next card.
  if (laterOpen(save, "duel-gobbo") && (save.seen & TOLD_LATE) === 0) {
    save.seen |= TOLD_LATE
    const waiting = duelsOpen(save)[0]
    if (waiting && !opened.some((o) => o.id.startsWith("duel-"))) opened.unshift({ kind: "later", id: `duel-${waiting}` })
    if (before.modes.includes("cup") && save.cup === 0) opened.unshift({ kind: "mode", id: "cup" })
  }
  const now = haveKeys(save, owned)
  for (const item of ITEMS) if (now.has(itemKey(item)) && !before.items.has(itemKey(item))) opened.push({ kind: "item", id: itemKey(item) })

  return { place, of, won, score: mine, goals, stars, beaten, stamps, ranks, trophies: got, opened, dailyBest, bestScore, friend, pennant, tied, ...gap }
}
