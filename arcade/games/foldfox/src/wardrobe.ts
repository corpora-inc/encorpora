// The wardrobe: which paper animal runs, what paper it is folded from, the
// trail it leaves, and the paper pal that keeps it company. Every piece is
// earned by play; where the host keeps a wallet, its points open one sooner.
// Pals are only found: a piece of one lies on a risky line in each land.

import type { Form } from "./sim/track.ts"

export type Shelf = "animals" | "papers" | "trails" | "pals"

/** How play earns a piece: runs run, as a surprise (its place in their order), fold rank, stars ever grabbed, metres ever run, sheets ever folded, or pal pieces found. */
export type Earn = { readonly runs: number } | { readonly surprise: number } | { readonly rank: number } | { readonly stars: number } | { readonly total: number } | { readonly folds: number } | { readonly pals: number }

export type Piece = {
  readonly id: string
  readonly shelf: Shelf
  readonly name: string
  /** The host's sku; null for what every child starts with. */
  readonly sku: string | null
  readonly earn: Earn | null
}

export type AnimalId = "fox" | "frog" | "bunny" | "penguin" | "tiger" | "dragon" | "bear" | "raccoon"
export type PaperId = "own" | "sky" | "mint" | "dots" | "stripes" | "washi" | "news" | "night" | "gold" | "map" | "marble" | "leaf" | "rainbow" | "galaxy" | "comic" | "picnic" | "waves" | "aurora" | "pebbles" | "window" | "tartan" | "dunes" | "berries" | "zigzag"
export type TrailId = "none" | "confetti" | "petals" | "sparkle" | "ribbon" | "leaves" | "bubbles" | "comet" | "snow"
export type PalId = "none" | "butterfly" | "bird" | "fish" | "owl" | "whale" | "bee" | "jelly" | "dragonlet" | "kit"

export const ANIMALS: readonly (Piece & { readonly id: AnimalId })[] = [
  { id: "fox", shelf: "animals", name: "Fox", sku: null, earn: null },
  { id: "frog", shelf: "animals", name: "Frog", sku: "animal-frog", earn: { rank: 1 } },
  { id: "bunny", shelf: "animals", name: "Bunny", sku: "animal-bunny", earn: { rank: 3 } },
  { id: "bear", shelf: "animals", name: "Bear", sku: "animal-bear", earn: { rank: 6 } },
  { id: "penguin", shelf: "animals", name: "Penguin", sku: "animal-penguin", earn: { rank: 10 } },
  { id: "tiger", shelf: "animals", name: "Tiger", sku: "animal-tiger", earn: { rank: 15 } },
  { id: "raccoon", shelf: "animals", name: "Raccoon", sku: "animal-raccoon", earn: { rank: 22 } },
  { id: "dragon", shelf: "animals", name: "Dragon", sku: "animal-dragon", earn: { rank: 28 } },
]

export const PAPERS: readonly (Piece & { readonly id: PaperId })[] = [
  { id: "own", shelf: "papers", name: "Classic", sku: null, earn: null },
  { id: "sky", shelf: "papers", name: "Sky", sku: "paper-sky", earn: { stars: 120 } },
  { id: "mint", shelf: "papers", name: "Mint", sku: "paper-mint", earn: { stars: 500 } },
  { id: "dots", shelf: "papers", name: "Dots", sku: "paper-dots", earn: { runs: 13 } },
  { id: "stripes", shelf: "papers", name: "Stripes", sku: "paper-stripes", earn: { runs: 18 } },
  { id: "washi", shelf: "papers", name: "Blossom", sku: "paper-washi", earn: { runs: 23 } },
  { id: "news", shelf: "papers", name: "Newsprint", sku: "paper-news", earn: { runs: 28 } },
  { id: "leaf", shelf: "papers", name: "Leaf", sku: "paper-leaf", earn: { runs: 33 } },
  { id: "map", shelf: "papers", name: "Old map", sku: "paper-map", earn: { runs: 38 } },
  { id: "night", shelf: "papers", name: "Night", sku: "paper-night", earn: { runs: 43 } },
  { id: "marble", shelf: "papers", name: "Marble", sku: "paper-marble", earn: { runs: 48 } },
  { id: "comic", shelf: "papers", name: "Comic", sku: "paper-comic", earn: { runs: 104 } },
  { id: "rainbow", shelf: "papers", name: "Rainbow", sku: "paper-rainbow", earn: { runs: 140 } },
  { id: "gold", shelf: "papers", name: "Gold", sku: "paper-gold", earn: { runs: 195 } },
  { id: "galaxy", shelf: "papers", name: "Galaxy", sku: "paper-galaxy", earn: { runs: 240 } },
  // The last nine are surprises: each comes when a while has brought nothing new, and none is sold.
  { id: "picnic", shelf: "papers", name: "Picnic", sku: null, earn: { surprise: 1 } },
  { id: "waves", shelf: "papers", name: "Waves", sku: null, earn: { surprise: 2 } },
  { id: "aurora", shelf: "papers", name: "Aurora", sku: null, earn: { surprise: 3 } },
  { id: "pebbles", shelf: "papers", name: "Pebbles", sku: null, earn: { surprise: 4 } },
  { id: "window", shelf: "papers", name: "Window", sku: null, earn: { surprise: 5 } },
  { id: "tartan", shelf: "papers", name: "Tartan", sku: null, earn: { surprise: 6 } },
  { id: "dunes", shelf: "papers", name: "Dunes", sku: null, earn: { surprise: 7 } },
  { id: "berries", shelf: "papers", name: "Berries", sku: null, earn: { surprise: 8 } },
  { id: "zigzag", shelf: "papers", name: "Zigzag", sku: null, earn: { surprise: 9 } },
]

export const TRAILS: readonly (Piece & { readonly id: TrailId })[] = [
  { id: "none", shelf: "trails", name: "None", sku: null, earn: null },
  { id: "confetti", shelf: "trails", name: "Confetti", sku: "trail-confetti", earn: { folds: 5 } },
  { id: "petals", shelf: "trails", name: "Petals", sku: "trail-petals", earn: { folds: 20 } },
  { id: "leaves", shelf: "trails", name: "Leaves", sku: "trail-leaves", earn: { folds: 45 } },
  { id: "sparkle", shelf: "trails", name: "Sparkle", sku: "trail-sparkle", earn: { folds: 80 } },
  { id: "bubbles", shelf: "trails", name: "Bubbles", sku: "trail-bubbles", earn: { folds: 125 } },
  { id: "comet", shelf: "trails", name: "Comet", sku: "trail-comet", earn: { folds: 180 } },
  { id: "ribbon", shelf: "trails", name: "Ribbon", sku: "trail-ribbon", earn: { folds: 250 } },
  { id: "snow", shelf: "trails", name: "Snowflakes", sku: "trail-snow", earn: { folds: 480 } },
]

export const PALS: readonly (Piece & { readonly id: PalId })[] = [
  { id: "none", shelf: "pals", name: "None", sku: null, earn: null },
  { id: "butterfly", shelf: "pals", name: "Butterfly", sku: null, earn: { pals: 3 } },
  { id: "bird", shelf: "pals", name: "Songbird", sku: null, earn: { pals: 10 } },
  { id: "bee", shelf: "pals", name: "Bumblebee", sku: null, earn: { pals: 22 } },
  { id: "fish", shelf: "pals", name: "Sky fish", sku: null, earn: { pals: 40 } },
  { id: "owl", shelf: "pals", name: "Owl", sku: null, earn: { pals: 65 } },
  { id: "jelly", shelf: "pals", name: "Jellyfish", sku: null, earn: { pals: 95 } },
  { id: "whale", shelf: "pals", name: "Whale", sku: null, earn: { pals: 130 } },
  { id: "dragonlet", shelf: "pals", name: "Little dragon", sku: null, earn: { pals: 170 } },
  { id: "kit", shelf: "pals", name: "Fox kit", sku: null, earn: { pals: 460 } },
]

/** Lands beyond the first five, by index: each joins the road after this many metres ever run. */
export const LANDS_AT: readonly { readonly land: number; readonly total: number }[] = [
  { land: 5, total: 15_000 },
  { land: 6, total: 45_000 },
  { land: 7, total: 90_000 },
]

/** The shapes a sheet may fold into, each after this many folds. */
export const FORMS_AT: readonly { readonly form: Form; readonly folds: number }[] = [
  { form: "plane", folds: 0 },
  { form: "boat", folds: 2 },
  { form: "hopper", folds: 8 },
]

/** The lands on the road, in order. */
export const landsAt = (total: number): number[] => [0, 1, 2, 3, 4, ...LANDS_AT.filter((l) => total >= l.total).map((l) => l.land)]
export const formsAt = (folds: number): Form[] => FORMS_AT.filter((f) => folds >= f.folds).map((f) => f.form)

export const SHELVES: Record<Shelf, readonly Piece[]> = { animals: ANIMALS, papers: PAPERS, trails: TRAILS, pals: PALS }

/** A piece's name in a save: ids repeat between shelves. */
export const keyOf = (p: Piece): string => `${p.shelf}:${p.id}`

export const ALL_PIECES: readonly Piece[] = [...ANIMALS, ...PAPERS, ...TRAILS, ...PALS]

/** Pal pieces it takes to fold the next pal, from how many are found; null when every pal is folded. */
export function nextPal(found: number): { readonly pal: (typeof PALS)[number]; readonly need: number; readonly from: number } | null {
  let from = 0
  for (const pal of PALS) {
    if (pal.earn === null || !("pals" in pal.earn)) continue
    if (found < pal.earn.pals) return { pal, need: pal.earn.pals, from }
    from = pal.earn.pals
  }
  return null
}

/**
 * What play earned under the first version's terms. A child who had a piece
 * keeps it, whatever the terms are now.
 */
export function earnedBefore(old: { readonly rank: number; readonly stars: number; readonly far: number; readonly pals: number }): string[] {
  const table: readonly [string, number, number][] = [
    ["animals:frog", old.rank, 2],
    ["animals:bunny", old.rank, 4],
    ["animals:penguin", old.rank, 7],
    ["animals:tiger", old.rank, 10],
    ["animals:dragon", old.rank, 15],
    ["papers:sky", old.stars, 150],
    ["papers:mint", old.stars, 400],
    ["papers:dots", old.stars, 800],
    ["papers:stripes", old.stars, 1300],
    ["papers:washi", old.stars, 2000],
    ["papers:news", old.stars, 2800],
    ["papers:night", old.stars, 4000],
    ["papers:gold", old.stars, 6000],
    ["trails:confetti", old.far, 500],
    ["trails:petals", old.far, 1000],
    ["trails:sparkle", old.far, 2000],
    ["trails:ribbon", old.far, 3500],
    ["pals:butterfly", old.pals, 3],
    ["pals:bird", old.pals, 8],
    ["pals:fish", old.pals, 15],
    ["pals:owl", old.pals, 24],
    ["pals:whale", old.pals, 35],
  ]
  return table.filter(([, have, need]) => have >= need).map(([key]) => key)
}

// ─── Surprises: something new when nothing else is ───────────────────────────

const SURPRISES: readonly Piece[] = PAPERS.filter((p) => p.earn !== null && "surprise" in p.earn)

/** Runs in a row that find nothing new before each surprise... */
const QUIET: readonly number[] = [5, 10, 15, 25, 30, 35, 40, 40, 40]
/** ...or seconds of running, if they come first: a child whose runs are long has few of them in a visit. */
const QUIET_SECONDS: readonly number[] = [180, 300, 600, 900, 1200, 1200, 1500, 1500, 1800]

/** The next surprise for a child with these. */
export const nextSurprise = (has: (p: Piece) => boolean): Piece | null => SURPRISES.find((p) => !has(p)) ?? null

/** Whether it is time for this one: `runs` in a row, `seconds` long together, have found nothing new. */
export function surpriseIsDue(piece: Piece, runs: number, seconds: number): boolean {
  const i = SURPRISES.indexOf(piece)
  return runs >= (QUIET[i] ?? Number.POSITIVE_INFINITY) || seconds >= (QUIET_SECONDS[i] ?? Number.POSITIVE_INFINITY)
}

/** Every sku the game sells, as in game.json. */
export const SKUS: readonly string[] = ALL_PIECES.flatMap((p) => (p.sku ? [p.sku] : []))

// ─── Prizes: everything play opens, by one name each ─────────────────────────

export type Prize = { readonly kind: "piece"; readonly key: string; readonly piece: Piece } | { readonly kind: "land"; readonly key: string; readonly land: number } | { readonly kind: "form"; readonly key: string; readonly form: Form }

const PRIZES: ReadonlyMap<string, Prize> = new Map<string, Prize>([
  ...ALL_PIECES.filter((p) => p.earn !== null).map((piece): [string, Prize] => [keyOf(piece), { kind: "piece", key: keyOf(piece), piece }]),
  ...LANDS_AT.map(({ land }): [string, Prize] => [`land:${land}`, { kind: "land", key: `land:${land}`, land }]),
  ...FORMS_AT.filter((f) => f.folds > 0).map(({ form }): [string, Prize] => [`form:${form}`, { kind: "form", key: `form:${form}`, form }]),
])
export const PRIZE_KEYS: ReadonlySet<string> = new Set(PRIZES.keys())
export const prizeOf = (key: string): Prize | null => PRIZES.get(key) ?? null

/** Every prize this much play has opened. */
export function prizesAt(p: Progress): string[] {
  return [
    ...ALL_PIECES.filter((x) => x.earn !== null && earned(x.earn, p)).map(keyOf),
    ...LANDS_AT.filter((l) => p.total >= l.total).map((l) => `land:${l.land}`),
    ...FORMS_AT.filter((f) => f.folds > 0 && p.folds >= f.folds).map((f) => `form:${f.form}`),
  ]
}

/** Each shelf's bit in a save's `chose`. */
export const SHELF_BIT: Record<Shelf, number> = { animals: 1, papers: 2, trails: 4, pals: 8 }

export type Progress = { readonly runs: number; readonly rank: number; readonly stars: number; readonly total: number; readonly folds: number; readonly pals: number }

export function earned(earn: Earn | null, p: Progress): boolean {
  if (earn === null) return true
  // Given by the run that finds nothing else new (`Seam.surprise`), and kept by name.
  if ("surprise" in earn) return false
  if ("runs" in earn) return p.runs >= earn.runs
  if ("rank" in earn) return p.rank >= earn.rank
  if ("stars" in earn) return p.stars >= earn.stars
  if ("pals" in earn) return p.pals >= earn.pals
  if ("folds" in earn) return p.folds >= earn.folds
  return p.total >= earn.total
}

/** Each animal's own colours: body, belly, accent. */
export const ANIMAL_COLORS: Record<AnimalId, readonly [string, string, string]> = {
  fox: ["#ff8a3d", "#fff4e6", "#3b2a2a"],
  frog: ["#5cc95a", "#e6ffd1", "#2f5e2a"],
  bunny: ["#f4eef6", "#ffd1e0", "#8a6a86"],
  penguin: ["#2f3d5c", "#ffffff", "#ffb03b"],
  tiger: ["#ffa632", "#fff1dd", "#2a1d1a"],
  dragon: ["#2fbfa5", "#ffe58a", "#1d4f5c"],
  bear: ["#a8714a", "#f3dcc0", "#4a2e20"],
  raccoon: ["#8d93a6", "#f4f5fa", "#2c2f3f"],
}
