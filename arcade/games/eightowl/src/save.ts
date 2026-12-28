// What is kept from one visit to the next (arcade/parts/save).

import { stream } from "../../../parts/rng/index.ts"
import { choice, defineSave, flags, kept, keys, readInt, readObject, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { losses, type MatchData, readMatch } from "../../../parts/turns/index.ts"
import { type Wish, WISHES } from "./core/deeds.ts"
import { AT_HOME, OWLS, PLACES, type Sitting, sittingAt } from "./core/places.ts"
import { type Move, POWER_LIST, type Power, WAYS } from "./core/rules.ts"

/** An owl has a wish for each thing it gives. */
export const GILT_MOST = 3
/** A round put down: who sat there, and every move. */
export type Going = { readonly sitting: Sitting; readonly match: MatchData<Move> }
export const GOING = kept<Going>({
  // One for each place: looking in on another loses nothing.
  max: PLACES.length,
  same: (a, b) => a.sitting.place === b.sitting.place,
  read: (v) => {
    const o = readObject(v)
    const s = readObject(o?.["sitting"])
    const match = readMatch<Move>(o?.["match"])
    if (!s || !match || !Array.isArray(s["owls"]) || !Array.isArray(s["powers"])) return null
    const owls = s["owls"].map((x) => readInt(x, OWLS.length - 1))
    if (owls.length < 1 || owls.length > 3) return null
    return { sitting: { place: readInt(s["place"], PLACES.length - 1), owls, powers: POWER_LIST.filter((p: Power) => (s["powers"] as unknown[]).includes(p)), ways: WAYS.filter((w) => Array.isArray(s["ways"]) && s["ways"].includes(w)) }, match }
  },
})

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** Rounds played and rounds won, by place. */
    played: tallies(PLACES.length, 1e6),
    won: tallies(PLACES.length, 1e6),
    /** Wins with each owl at the table: what it has given. */
    beat: tallies(OWLS.length, 1e6),
    /** Wishes granted to each owl: its keepsakes that have turned to gold. */
    gilt: tallies(OWLS.length, GILT_MOST),
    /** Rounds since anything new was found. */
    dry: tally(99),
    /** Losses not yet won back, by place: the owls there ease (arcade/parts/turns). */
    lost: losses(PLACES.map((p) => p.id)),
    /** Rounds since a nest box was last opened (the seam's `keepRests`). */
    rests: tally(99),
    /** What is new and has not been shown on a card yet: "place:3", "keep:0-1", "gilt:0-1", "back:moss". */
    news: keys(),
    /** What the last card told of the child's round, so that the next, today or tomorrow, tells something else. */
    told: choice("nothing"),
    going: GOING,
    seen: flags(),
    own: keys(),
    gifts: keys(),
    back: choice("rings"),
    lamp: choice("candle"),
  },
})
export type SaveData = SaveOf<typeof SAVE>

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
export const roundsOf = (s: SaveData): number => sum(s.played)
export const winsOf = (s: SaveData): number => sum(s.won)
/** Every round counts, and a win counts twice: a child who loses gets everywhere too. */
export const trail = (s: SaveData): number => roundsOf(s) + winsOf(s)
export const placesOpen = (s: SaveData): number => PLACES.filter((p) => trail(s) >= p.opens).length

/** The way to the next place: which, and how far, 0 to 1; `null` once all are open. A lost round is a step too. */
export function wayOn(s: SaveData, trailed = trail(s)): { readonly place: number; readonly far: number } | null {
  const place = PLACES.findIndex((p) => p.opens > trailed)
  if (place < 0) return null
  const [from, to] = [PLACES[place - 1]?.opens ?? 0, (PLACES[place] as (typeof PLACES)[number]).opens]
  return { place, far: (trailed - from) / (to - from) }
}

/** Wins over an owl for each thing it gives. */
export const KEEP_AT = [1, 3, 6] as const
export const keepsOf = (s: SaveData, owl: number): number => KEEP_AT.filter((n) => (s.beat[owl] ?? 0) >= n).length
/** What an owl asks for at its own table: nothing until it has given all it has, nor after its last wish. */
export const wishAt = (s: SaveData, { owls }: Sitting): Wish | null => {
  const owl = owls[0] as number
  return keepsOf(s, owl) < KEEP_AT.length ? null : (WISHES[owl]?.[s.gilt[owl] ?? 0] ?? null)
}
/** After so many rounds with nothing new an owl gives a gold keepsake unasked: about seven sessions. */
export const DRY_MOST = 21
/** The owl that would give one: whoever keeps the table if it has a wish left, else the first that has. `null`: every keepsake there is, is gold, or none is complete yet. */
export function giver(s: SaveData, { owls }: Sitting): number | null {
  const may = (o: number) => keepsOf(s, o) >= KEEP_AT.length && (s.gilt[o] ?? 0) < GILT_MOST
  if (may(owls[0] as number)) return owls[0] as number
  const other = OWLS.findIndex((_, o) => may(o))
  return other < 0 ? null : other
}
export const giltKeys = (s: SaveData): string[] => OWLS.flatMap((_, o) => Array.from({ length: s.gilt[o] ?? 0 }, (_, k) => `${o}-${k}`))
export const keepKeys = (s: SaveData): string[] => OWLS.flatMap((_, o) => Array.from({ length: keepsOf(s, o) }, (_, k) => `${o}-${k}`))

/** Where Play goes: the newest place until it is known, then anywhere, and never twice running. */
export function nextPlace(s: SaveData): number {
  const open = placesOpen(s)
  for (let i = open - 1; i >= 0; i--) if ((s.played[i] ?? 0) < (i === open - 1 ? AT_HOME : 1)) return i
  // Everywhere once, in an order of its own, before anywhere again.
  const rounds = roundsOf(s)
  if (open < 3) return rounds % open
  const lap = (n: number) => stream(n, "tour").shuffle(Array.from({ length: open }, (_, i) => i))
  const n = Math.floor(rounds / open)
  const now = lap(n)
  if (n > 0 && now[0] === lap(n - 1).at(-1)) now.push(now.shift() as number)
  return now[rounds % open] as number
}
export const nextSitting = (s: SaveData, place: number, seed: number): Sitting => sittingAt(place, s.played[place] ?? 0, placesOpen(s), seed)
