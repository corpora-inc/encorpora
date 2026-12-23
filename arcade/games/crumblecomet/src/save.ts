// What is kept from one visit to the next (arcade/parts/save).

import { choice, defineSave, flags, keys, kept, readInt, readObject, type SaveOf, tallies, tally } from "../../../parts/save/index.ts"
import { type Kind, PICTURES, pictureAt, SKIES, type Turn, TURNS } from "./core/bakes.ts"
import { LASTING } from "./core/round.ts"
import { wild } from "./core/wild.ts"

/** A wall put down half eaten. */
export type Left = { readonly id: string; readonly seed: number; readonly hits: string; readonly drops: number; readonly crumbs: number; /** 1: it was started with a treat, and starts with it again. */ readonly treat: number; readonly bites: number; readonly gold: number; readonly twins: number; readonly missed: number; /** Tenths of a second left of each lasting sprinkle (`LASTING`). */ readonly working: readonly number[] }

export const SAVE = defineSave({
  version: 1,
  fields: {
    /** The most buns for each picture, 0 to 3: 0 is one not yet cleared. */
    pics: tallies(PICTURES.length, 3),
    /** Walls cleared, pictures and made ones. */
    walls: tally(),
    /** Every bun baked, again and again. */
    buns: tally(),
    /** Loose pieces caught on the hat. */
    caught: tally(),
    /** Made walls since the last picture. */
    since: tally(9),
    /** How much gentler the comet is, for a child who has had a hard time. */
    ease: tally(4),
    /** Rounds since the oven was last opened (the seam's `keepRests`). */
    rests: tally(99),
    /** Walls that will start with a treat. */
    treats: tally(9),
    left: kept<Left>({
      max: 4,
      same: (a, b) => a.id === b.id,
      read: (v) => {
        const o = readObject(v)
        if (!o || typeof o["id"] !== "string" || typeof o["hits"] !== "string" || !/^[0-3]{1,90}$/.test(o["hits"]) || !wallOf(o["id"], 0)) return null
        return { id: o["id"], seed: readInt(o["seed"], 2 ** 32 - 1), hits: o["hits"], drops: readInt(o["drops"], 999), crumbs: readInt(o["crumbs"], 9999), treat: readInt(o["treat"], 1), bites: readInt(o["bites"], 999), gold: readInt(o["gold"], 999), twins: readInt(o["twins"], 999), missed: readInt(o["missed"], 999), working: LASTING.map((_, i) => readInt(Array.isArray(o["working"]) ? o["working"][i] : 0, 200)) }
      },
    }),
    /** Won, and not yet shown on a card. */
    fresh: keys(40),
    /** What has been shown once: bit 1 the hand. */
    seen: flags(),
    own: keys(),
    gifts: keys(),
    cloud: choice("puff"),
    comet: choice("spark"),
    bird: choice("wren"),
  },
})
export type SaveData = SaveOf<typeof SAVE>
export const HAND = 1

// ─── Which wall ──────────────────────────────────────────────────────────────

export type Wall = { readonly id: string; readonly name: string; readonly seed: number; readonly sky: number; readonly rows: readonly string[]; /** Its place among the pictures, or `null`: made from the seed. */ readonly picture: number | null; /** The one rule changed, if any. */ readonly turn: Turn | null }

export function wallOf(id: string, seed: number): Wall | null {
  const pic = pictureAt(id)
  if (pic) return { id, name: pic.name, seed, sky: pic.sky, rows: pic.rows, picture: PICTURES.indexOf(pic), turn: null }
  const m = /^wild-([0-7])(?:-([a-z]+))?$/.exec(id)
  if (!m) return null
  const sky = Number(m[1])
  const turn = TURNS.find((t) => t.id === m[2]) ?? null
  if (m[2] && !turn) return null
  const rows = wild(seed, sky)
  const lay = turn?.lay
  return { id, name: turn?.name ?? (SKIES[sky] as (typeof SKIES)[number]).name, seed, sky, rows: lay ? rows.map((row, y) => [...row].map((k, x) => (k === "." ? k : lay(k as Kind, x, y))).join("")) : rows, picture: null, turn }
}

export const picsDone = (s: SaveData): number => s.pics.filter((n) => n > 0).length
const LAST = 7
/** The next picture in its turn; -1 when all of those are done. */
export const nextMain = (s: SaveData): number => PICTURES.findIndex((p, i) => p.from === null && s.pics[i] === 0)
const due = (s: SaveData, i: number): boolean => s.walls >= (PICTURES[i]?.from ?? Number.POSITIVE_INFINITY)
/** Whether a picture can be played now. */
export const picOpen = (s: SaveData, i: number): boolean => (s.pics[i] ?? 0) > 0 || due(s, i) || i === nextMain(s)
/** The sky a child has come to. */
export function skyOf(s: SaveData): number {
  const next = nextMain(s)
  return next < 0 ? LAST : (PICTURES[next] as (typeof PICTURES)[number]).sky
}
export const skyOpen = (s: SaveData, sky: number): boolean => (sky <= LAST ? sky <= skyOf(s) : PICTURES.some((p, i) => p.sky === sky && due(s, i)))

/** The changed rule for the next made wall: a new one at once, and after that each third wall has one, in turn. */
function turnFor(s: SaveData): string {
  const had = TURNS.filter((t) => s.walls >= t.from)
  const last = had.at(-1)
  if (!last) return ""
  if (s.fresh.includes(`turn:${last.id}`) || s.walls - last.from < 2) return `-${last.id}`
  return s.walls % 3 === 0 ? `-${(had[Math.floor(s.walls / 3) % had.length] as Turn).id}` : ""
}

/** What Play leads to: the wall put down last; else the next picture, with made walls between; and when all are done, made walls for good, with a picture that is short of a bun now and then. */
export function nextWall(s: SaveData, seed: number): Wall {
  for (const left of s.left) {
    const wall = wallOf(left.id, left.seed)
    if (wall) return wall
  }
  const later = PICTURES.findIndex((_, i) => s.pics[i] === 0 && due(s, i))
  if (later >= 0) return wallOf((PICTURES[later] as (typeof PICTURES)[number]).id, seed) as Wall
  const next = nextMain(s)
  if (next >= 0) {
    const pic = PICTURES[next] as (typeof PICTURES)[number]
    // The first picture of a sky comes at once: it is what is new.
    const first = PICTURES.findIndex((p) => p.sky === pic.sky) === next
    if (first || s.since >= (SKIES[pic.sky] as (typeof SKIES)[number]).between) return wallOf(pic.id, seed) as Wall
    return wallOf(`wild-${pic.sky}${turnFor(s)}`, seed) as Wall
  }
  const shorts = s.pics.flatMap((n, i) => (n > 0 && n < 3 ? [i] : []))
  // Round them all before one comes again.
  const short = shorts[Math.floor(s.walls / 4) % Math.max(1, shorts.length)]
  if (s.since >= 3 && short !== undefined) return wallOf((PICTURES[short] as (typeof PICTURES)[number]).id, seed) as Wall
  // The skies with everything in them, in turn.
  return wallOf(`wild-${3 + (s.walls % 5)}${turnFor(s)}`, seed) as Wall
}
/** A cutter whose shape is not out yet: nobody says what it is. */
export const isSecret = (s: SaveData, w: Wall): boolean => w.sky === 9 && w.picture !== null && !s.pics[w.picture]
/** What the baker plays on the title: the wall that Play leads to; for a secret one, some wall of biscuits. */
export function titleWall(s: SaveData, seed: number): Wall {
  const next = nextWall(s, seed)
  return isSecret(s, next) ? (wallOf("wild-0", seed) as Wall) : next
}
/** Past the last picture the comet goes on getting quicker and the cloud smaller, a very little for each wall. */
export const pushOf = (s: SaveData): number => (nextMain(s) >= 0 ? 0 : Math.min(1, Math.max(0, s.walls - 90) / 160))
