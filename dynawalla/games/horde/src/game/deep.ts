/**
 * What a child gathers over many dives: depths cleared, creatures woken,
 * wishes granted, and what those open (waters, divers, trails). Everything
 * open is worked out from the counts, so two devices merge by taking the
 * larger of each, and nothing can be lost.
 *
 * It sits inside `Progress` as `deep`. A save from before it has none, and
 * reads as a child who has cleared nothing yet, with every number they had.
 */
import { clearsOf, isOpen, triesFrom, wayOf, waysOf, KINDS, WATERS } from "./waters.ts"

export type DiverId = "lumi" | "shelly" | "nib" | "tusk" | "otto" | "curl" | "pip" | "mam"

export type Diver = {
  readonly id: DiverId
  readonly name: string
  readonly line: string
  /** Depths cleared before it joins. */
  readonly at: number
  readonly life: number
  readonly speed: number
  readonly pull: number
  readonly luck: number
  readonly wide: number
  /** What only this one does: `slide` away when bumped, or a `pup` that swims behind and wakes what it touches. */
  readonly does?: "slide" | "pup"
}

const plain = { life: 0, speed: 0, pull: 0, luck: 0, wide: 0 }

/** Each is good at one thing and gives up another: a different dive, not a better one. */
export const DIVERS: readonly Diver[] = [
  { ...plain, id: "lumi", name: "LUMI", line: "Steady and bright", at: 0 },
  { ...plain, id: "shelly", name: "SHELLY", line: "Tough, never rushes", at: 2, life: 40, speed: -12 },
  { ...plain, id: "nib", name: "NIB", line: "Gems come to him", at: 5, pull: 60, life: -15 },
  { ...plain, id: "tusk", name: "TUSK", line: "Luck swims along with him", at: 9, luck: 12, pull: -30 },
  { ...plain, id: "otto", name: "OTTO", line: "Long arms, wide light", at: 14, wide: 20, speed: -8 },
  { ...plain, id: "curl", name: "CURL", line: "Quick as a wink", at: 21, speed: 16, life: -25 },
  { ...plain, id: "pip", name: "PIP", line: "Bump him and off he slides", at: 32, does: "slide", wide: -15 },
  { ...plain, id: "mam", name: "MAM", line: "Never without her little one", at: 40, does: "pup", speed: -10, life: -10 },
]

export type Trail = { readonly id: string; readonly name: string; readonly at: number; readonly col: readonly [number, number, number]; /** Little ones of these, instead of light: a key of `LOOKS`. */ readonly of?: string }

/** The light a diver leaves behind, by wishes granted. */
export const TRAILS: readonly Trail[] = [
  { id: "bubbles", name: "BUBBLES", at: 0, col: [0.40, 0.85, 1.0] },
  { id: "mint", name: "MINT", at: 1, col: [0.35, 1.0, 0.70] },
  { id: "coral", name: "CORAL", at: 3, col: [1.0, 0.45, 0.40] },
  { id: "bobbles", name: "BOBBLES", at: 5, col: [0.30, 0.86, 1.0], of: "drifter" },
  { id: "lemon", name: "LEMON", at: 7, col: [1.0, 0.92, 0.30] },
  { id: "shells", name: "SHELLS", at: 9, col: [0.30, 1.0, 0.86], of: "leech" },
  { id: "violet", name: "VIOLET", at: 11, col: [0.70, 0.45, 1.0] },
  { id: "rose", name: "ROSE", at: 13, col: [1.0, 0.45, 0.75] },
  { id: "flutters", name: "FLUTTERS", at: 15, col: [0.72, 0.74, 1.0], of: "flutter" },
  { id: "ember", name: "EMBER", at: 18, col: [1.0, 0.55, 0.15] },
  { id: "frost", name: "FROST", at: 21, col: [0.80, 0.95, 1.0] },
  { id: "zips", name: "ZIPS", at: 24, col: [1.0, 0.36, 0.72], of: "darter" },
  { id: "moss", name: "MOSS", at: 27, col: [0.55, 0.85, 0.25] },
  { id: "ruby", name: "RUBY", at: 31, col: [1.0, 0.18, 0.32] },
  { id: "crabs", name: "SIDLES", at: 36, col: [1.0, 0.46, 0.34], of: "sidle" },
  { id: "pearl", name: "PEARL", at: 43, col: [1.0, 0.96, 0.88] },
  { id: "rainbow", name: "RAINBOW", at: 53, col: [1.0, 1.0, 1.0] },
  { id: "petals", name: "PETALS", at: 66, col: [1.0, 0.62, 0.80], of: "flower" },
  { id: "urchins", name: "URCHINS", at: 82, col: [0.70, 0.42, 0.95], of: "prick" },
  { id: "starfish", name: "STARFISH", at: 100, col: [1.0, 0.72, 0.36], of: "splitter" },
  { id: "parties", name: "PARTY HATS", at: 122, col: [0.45, 0.85, 1.0], of: "party" },
  { id: "bows", name: "BOWS", at: 148, col: [0.62, 0.78, 1.0], of: "bow" },
  { id: "calves", name: "MOONCALVES", at: 176, col: [0.70, 0.76, 0.88], of: "mooncalf" },
  { id: "crowns", name: "CROWNS", at: 210, col: [1.0, 0.80, 0.25], of: "crown" },
  { id: "toppers", name: "TOP HATS", at: 245, col: [0.55, 0.45, 0.80], of: "topper" },
]

export type Hat = { readonly id: string; readonly name: string; readonly at: number }

/** Something to wear, by lanterns lit in the whole book. */
export const HATS: readonly Hat[] = [
  { id: "jelly-hat", name: "JELLY BONNET", at: 16 },
  { id: "bow", name: "BOW", at: 24 },
  { id: "flower", name: "FLOWER", at: 32 },
  { id: "shrimp-hat", name: "A SHRIMP, WAVING", at: 38 },
  { id: "party", name: "PARTY HAT", at: 46 },
  { id: "starfish-hat", name: "ONE STARFISH", at: 52 },
  { id: "propeller", name: "PROPELLER CAP", at: 58 },
  { id: "crab-hat", name: "A CRAB, JUST SITTING", at: 64 },
  { id: "topper", name: "TOP HAT", at: 69 },
  { id: "pirate", name: "PIRATE HAT", at: 74 },
  { id: "whorl-hat", name: "SOMEBODY'S SHELL", at: 80 },
  { id: "wizard", name: "WIZARD HAT", at: 90 },
  { id: "crown", name: "CROWN", at: 104 },
  { id: "halo", name: "RING OF LIGHT", at: 138 },
]

/** How many of one kind lights each of its lanterns in the book. */
export const LAMPS = 8
const LANTERNS = [1, 60, 250, 700, 1600, 3200, 6000, 10_000]
const RARE = [1, 20, 80, 220, 500, 1000, 1900, 3400]
const GUARDS = [1, 3, 6, 10, 16, 24, 35, 50]
const COMMON = new Set(["drifter", "darter", "sidle", "sporeling"])

export function lanternsAt(key: string): readonly number[] {
  if (KINDS.find((k) => k.key === key)?.guards) return GUARDS
  return COMMON.has(key) ? LANTERNS : RARE
}

export const lanterns = (key: string, lit: number): number => lanternsAt(key).filter((n) => lit >= n).length

export type Deep = {
  readonly v: 1
  /** The deepest cleared in each water. */
  readonly cleared: readonly number[]
  /** How many of each kind were ever woken. */
  readonly lit: Readonly<Record<string, number>>
  readonly wishes: number
  readonly diver: DiverId
  readonly trail: string
  /** What the diver wears: a hat's id, or nothing. */
  readonly hat: string
  /** How often a diver or a trail was chosen: of two saves, the one chosen in more often knows best. */
  readonly picks: number
  /** In each water, dives in a row that were short or lost: what `mercy` reads. */
  readonly short: readonly number[]
  /** In each water, dives in a row that did not clear it: what `nextStage` reads. */
  readonly tries: readonly number[]
  /** In each water, how many of its changes (`waysOf`) the child has been told of in words. */
  readonly ways: readonly number[]
  /** What each page held when it was last opened: a dot says there is more. */
  readonly seen: Seen
}

export type Seen = { readonly map: number; readonly divers: number; readonly hats: number; readonly book: number }

/** What each page holds now. */
export const pagesOf = (d: Deep): Seen => ({
  map: WATERS.reduce((n, _, i) => n + (isOpen(d.cleared, i) ? 1 : 0) + waysOf(d.cleared[i] ?? 0), 0),
  divers: divers(d).length + trails(d).length,
  hats: hats(d).length,
  book: lampsLit(d),
})

/** The wishes each trail took before there were hats, and waters that change. */
const OLD_TRAILS = [0, 1, 4, 9, 16, 25, 36, 50, 66, 84, 104, 126]
/** A save from before pages were remembered: everything it could have shown was seen; what has come to the game since was not. */
function seenBefore(d: Deep): Seen {
  const now = pagesOf(d)
  return { map: WATERS.filter((_, i) => isOpen(d.cleared, i)).length, divers: divers(d).length + OLD_TRAILS.filter((at) => d.wishes >= at).length, hats: 0, book: now.book }
}

export const freshDeep = (): Deep => ({ v: 1, cleared: WATERS.map(() => 0), lit: {}, wishes: 0, diver: "lumi", trail: "bubbles", hat: "", picks: 0, short: WATERS.map(() => 0), tries: WATERS.map(() => 0), ways: WATERS.map(() => 0), seen: { map: 1, divers: 2, hats: 0, book: 0 } })

const whole = (v: unknown, max: number): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0)

/** One number for each water. A save from when there was one for the whole sea gives it to them all. */
const each = (v: unknown, max: number): number[] => WATERS.map((_, i) => whole(Array.isArray(v) ? v[i] : v, max))

export function readDeep(data: unknown): Deep {
  const fresh = freshDeep()
  if (typeof data !== "object" || data === null) return fresh
  const d = data as Record<string, unknown>
  const cleared = Array.isArray(d["cleared"]) ? (d["cleared"] as unknown[]) : []
  const lit = (typeof d["lit"] === "object" && d["lit"] !== null ? d["lit"] : {}) as Record<string, unknown>
  const read: Deep = {
    v: 1,
    cleared: WATERS.map((_, i) => whole(cleared[i], 999)),
    lit: Object.fromEntries(KINDS.map((k) => [k.key, whole(lit[k.key], 1e8)] as const).filter(([, n]) => n > 0)),
    wishes: whole(d["wishes"], 1e6),
    diver: "lumi",
    trail: "bubbles",
    hat: "",
    picks: whole(d["picks"], 1e9),
    short: each(d["short"], 99),
    tries: Array.isArray(d["tries"]) ? each(d["tries"], 999) : triesFrom(WATERS.map((_, i) => whole(cleared[i], 999)), whole(d["tries"], 999)),
    ways: WATERS.map((_, i) => Math.min(waysOf(whole(cleared[i], 999)), whole((d["ways"] as unknown[] | undefined)?.[i], 99))),
    seen: fresh.seen,
  }
  const seen = d["seen"] as Record<string, unknown> | undefined
  const known: Deep = {
    ...read,
    seen: typeof seen === "object" && seen !== null
      ? { map: whole(seen["map"], 1e4), divers: whole(seen["divers"], 1e4), hats: whole(seen["hats"], 1e4), book: whole(seen["book"], 1e4) }
      : seenBefore(read),
  }
  return chosen(known, d["diver"], d["trail"], d["hat"])
}

/** Keep a choice only if it is open. */
function chosen(d: Deep, diver: unknown, trail: unknown, hat: unknown): Deep {
  return {
    ...d,
    diver: divers(d).find((x) => x.id === diver)?.id ?? "lumi",
    trail: trails(d).find((x) => x.id === trail)?.id ?? "bubbles",
    hat: hats(d).find((x) => x.id === hat)?.id ?? "",
  }
}

/** Two devices: the larger of every count, and the later choices; `mine` when they are as late. */
export function mergeDeep(mine: Deep, theirs: Deep): Deep {
  const keys = new Set([...Object.keys(mine.lit), ...Object.keys(theirs.lit)])
  // Not a dive yet here (a page was opened before the save arrived): how gentle the sea is and whose turn it is are theirs.
  const untouched = Object.keys(mine.lit).length === 0 && clearsOf(mine.cleared) === 0
  const { short, tries } = untouched ? theirs : mine
  const merged: Deep = {
    ...mine,
    short,
    tries,
    cleared: WATERS.map((_, i) => Math.max(mine.cleared[i] ?? 0, theirs.cleared[i] ?? 0)),
    lit: Object.fromEntries([...keys].map((k) => [k, Math.max(mine.lit[k] ?? 0, theirs.lit[k] ?? 0)])),
    wishes: Math.max(mine.wishes, theirs.wishes),
    ways: WATERS.map((_, i) => Math.max(mine.ways[i] ?? 0, theirs.ways[i] ?? 0)),
    seen: {
      map: Math.max(mine.seen.map, theirs.seen.map), divers: Math.max(mine.seen.divers, theirs.seen.divers),
      hats: Math.max(mine.seen.hats, theirs.seen.hats), book: Math.max(mine.seen.book, theirs.seen.book),
    },
  }
  const choice = theirs.picks > mine.picks ? theirs : mine
  return chosen({ ...merged, picks: choice.picks }, choice.diver, choice.trail, choice.hat)
}

export const divers = (d: Deep): readonly Diver[] => DIVERS.filter((x) => clearsOf(d.cleared) >= x.at)
export const trails = (d: Deep): readonly Trail[] => TRAILS.filter((x) => d.wishes >= x.at)

export const lampsLit = (d: Deep): number => KINDS.reduce((n, k) => n + lanterns(k.key, d.lit[k.key] ?? 0), 0)
export const hats = (d: Deep): readonly Hat[] => {
  const lit = lampsLit(d)
  return HATS.filter((x) => lit >= x.at)
}

export type News = { readonly kind: "creature" | "guardian" | "depth" | "water" | "diver" | "trail" | "lantern" | "hat" | "manner" | "light" | "wish" | "best"; readonly id: string; readonly says: string }

/** One line about each creature, not one for every lantern: who was met, or the brightest lantern lit. */
export function joinNews(news: readonly News[]): News[] {
  const about = (n: News) => (n.kind === "creature" || n.kind === "guardian" ? n.id : n.kind === "lantern" ? (n.id.split(":")[0] as string) : null)
  const met = new Set(news.filter((n) => n.kind === "creature" || n.kind === "guardian").map((n) => n.id))
  return news.filter((n, i) => {
    if (n.kind !== "lantern") return true
    const who = about(n) as string
    return !met.has(who) && !news.slice(i + 1).some((m) => m.kind === "lantern" && about(m) === who)
  })
}

/** Best first: what opens something, then what is worn, then who was met. */
const RANK: readonly News["kind"][] = ["water", "diver", "light", "manner", "hat", "trail", "wish", "guardian", "creature", "lantern", "best", "depth"]

/**
 * All a dive brought, on that dive's own card: the best of it in words, as many
 * as there is room for, and every other thing as a small picture. Nothing waits
 * for another card. That the depth is clear is said on the card's first line.
 */
export function onCard(news: readonly News[], room: number): { readonly lines: News[]; readonly more: News[] } {
  const all = joinNews(news).filter((n) => n.kind !== "depth").sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind))
  return { lines: all.slice(0, room), more: all.slice(room) }
}

export type Dive = {
  readonly water: number
  readonly depth: number
  readonly seconds: number
  readonly cleared: boolean
  readonly wish: boolean
  /** The guardian was there, and the child fell before it was sent home. */
  readonly lost?: boolean
  readonly lit: Readonly<Record<string, number>>
}

/** Under this many seconds a dive was short; `mercy` counts them in a row. */
const SHORT = 75

/** A dive is over: count it, and say what is new, the best first. */
export function recordDive(d: Deep, dive: Dive): { readonly deep: Deep; readonly news: readonly News[] } {
  const lit: Record<string, number> = { ...d.lit }
  for (const [k, n] of Object.entries(dive.lit)) if (n > 0) lit[k] = (lit[k] ?? 0) + n
  const here = (all: readonly number[], to: (n: number) => number) => all.map((n, i) => (i === dive.water ? to(n) : n))
  const next: Deep = {
    ...d,
    lit,
    cleared: d.cleared.map((n, i) => (i === dive.water && dive.cleared ? Math.max(n, dive.depth) : n)),
    wishes: d.wishes + (dive.wish ? 1 : 0),
    tries: here(d.tries, (n) => (dive.cleared ? 0 : n + 1)),
    short: here(d.short, (n) => (dive.cleared ? 0 : dive.lost || dive.seconds < SHORT ? n + 1 : dive.seconds >= SHORT * 2 ? 0 : n)),
  }
  const news: News[] = []
  WATERS.forEach((w, i) => {
    if (isOpen(next.cleared, i) && !isOpen(d.cleared, i)) news.push({ kind: "water", id: w.id, says: `${w.name} IS OPEN` })
  })
  for (const x of divers(next)) if (!divers(d).includes(x)) news.push({ kind: "diver", id: x.id, says: `${x.name} WANTS TO DIVE` })
  WATERS.forEach((w, i) => {
    if ((next.cleared[i] ?? 0) > (d.cleared[i] ?? 0)) news.push({ kind: "depth", id: `${w.id}:${next.cleared[i]}`, says: `${w.name}, DEPTH ${next.cleared[i]}: CLEARED` })
  })
  WATERS.forEach((w, i) => {
    for (let n = waysOf(d.cleared[i] ?? 0) + 1; n <= waysOf(next.cleared[i] ?? 0); n++) news.push({ kind: "manner", id: w.id, says: wayOf(i, n) })
  })
  for (const x of hats(next)) if (!hats(d).includes(x)) news.push({ kind: "hat", id: x.id, says: `NEW TO WEAR: ${x.name}` })
  for (const x of trails(next)) if (!trails(d).includes(x)) news.push({ kind: "trail", id: x.id, says: `NEW TRAIL: ${x.name}` })
  for (const k of KINDS) {
    const was = lanterns(k.key, d.lit[k.key] ?? 0)
    const now = lanterns(k.key, next.lit[k.key] ?? 0)
    if (was === 0 && now > 0) news.push({ kind: k.guards ? "guardian" : "creature", id: k.key, says: `YOU MET ${k.name}` })
    for (let n = Math.max(2, was + 1); n <= now; n++) news.push({ kind: "lantern", id: `${k.key}:${n}`, says: `${k.name}: LANTERN ${n}` })
  }
  return { deep: next, news }
}

export type Mercy = { readonly harm: number; readonly pace: number; readonly guard: number }

/**
 * After two short dives in a water, or two lost to its guardian, that water is
 * quietly gentler: less harm, a swarm that grows more slowly, and then a
 * guardian who is sooner sent home. It says nothing about it. Its depth
 * cleared, or a long dive there with no guardian lost to, puts it back; a dive
 * between the two changes nothing, and nor does a dive anywhere else.
 */
export function mercy(d: Deep | undefined, water: number): Mercy {
  const many = Math.max(0, (d?.short[water] ?? 0) - 1)
  const step = Math.min(3, many)
  return { harm: 1 - 0.18 * step, pace: 1 - 0.12 * step, guard: 1 - 0.12 * Math.min(5, many) }
}
