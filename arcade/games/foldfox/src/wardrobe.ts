// The wardrobe: which paper animal runs, what paper it is folded from, the
// trail it leaves, and the paper pal that keeps it company. Every piece is
// earned by play; where the host keeps a wallet, its points open one sooner.
// Pals are only found: a piece of one lies on a risky line in each land.

export type Shelf = "animals" | "papers" | "trails" | "pals"

/** How play earns a piece: fold rank, stars ever grabbed, the furthest run, or pal pieces found. */
export type Earn = { readonly rank: number } | { readonly stars: number } | { readonly far: number } | { readonly pals: number }

export type Piece = {
  readonly id: string
  readonly shelf: Shelf
  readonly name: string
  /** The host's sku; null for what every child starts with. */
  readonly sku: string | null
  readonly earn: Earn | null
}

export type AnimalId = "fox" | "frog" | "bunny" | "penguin" | "tiger" | "dragon"
export type PaperId = "own" | "sky" | "mint" | "dots" | "stripes" | "washi" | "news" | "night" | "gold"
export type TrailId = "none" | "confetti" | "petals" | "sparkle" | "ribbon"
export type PalId = "none" | "butterfly" | "bird" | "fish" | "owl" | "whale"

export const ANIMALS: readonly (Piece & { readonly id: AnimalId })[] = [
  { id: "fox", shelf: "animals", name: "Fox", sku: null, earn: null },
  { id: "frog", shelf: "animals", name: "Frog", sku: "animal-frog", earn: { rank: 2 } },
  { id: "bunny", shelf: "animals", name: "Bunny", sku: "animal-bunny", earn: { rank: 4 } },
  { id: "penguin", shelf: "animals", name: "Penguin", sku: "animal-penguin", earn: { rank: 7 } },
  { id: "tiger", shelf: "animals", name: "Tiger", sku: "animal-tiger", earn: { rank: 10 } },
  { id: "dragon", shelf: "animals", name: "Dragon", sku: "animal-dragon", earn: { rank: 15 } },
]

export const PAPERS: readonly (Piece & { readonly id: PaperId })[] = [
  { id: "own", shelf: "papers", name: "Classic", sku: null, earn: null },
  { id: "sky", shelf: "papers", name: "Sky", sku: "paper-sky", earn: { stars: 150 } },
  { id: "mint", shelf: "papers", name: "Mint", sku: "paper-mint", earn: { stars: 400 } },
  { id: "dots", shelf: "papers", name: "Dots", sku: "paper-dots", earn: { stars: 800 } },
  { id: "stripes", shelf: "papers", name: "Stripes", sku: "paper-stripes", earn: { stars: 1300 } },
  { id: "washi", shelf: "papers", name: "Blossom", sku: "paper-washi", earn: { stars: 2000 } },
  { id: "news", shelf: "papers", name: "Newsprint", sku: "paper-news", earn: { stars: 2800 } },
  { id: "night", shelf: "papers", name: "Night", sku: "paper-night", earn: { stars: 4000 } },
  { id: "gold", shelf: "papers", name: "Gold", sku: "paper-gold", earn: { stars: 6000 } },
]

export const TRAILS: readonly (Piece & { readonly id: TrailId })[] = [
  { id: "none", shelf: "trails", name: "None", sku: null, earn: null },
  { id: "confetti", shelf: "trails", name: "Confetti", sku: "trail-confetti", earn: { far: 500 } },
  { id: "petals", shelf: "trails", name: "Petals", sku: "trail-petals", earn: { far: 1000 } },
  { id: "sparkle", shelf: "trails", name: "Sparkle", sku: "trail-sparkle", earn: { far: 2000 } },
  { id: "ribbon", shelf: "trails", name: "Ribbon", sku: "trail-ribbon", earn: { far: 3500 } },
]

export const PALS: readonly (Piece & { readonly id: PalId })[] = [
  { id: "none", shelf: "pals", name: "None", sku: null, earn: null },
  { id: "butterfly", shelf: "pals", name: "Butterfly", sku: null, earn: { pals: 3 } },
  { id: "bird", shelf: "pals", name: "Songbird", sku: null, earn: { pals: 8 } },
  { id: "fish", shelf: "pals", name: "Sky fish", sku: null, earn: { pals: 15 } },
  { id: "owl", shelf: "pals", name: "Owl", sku: null, earn: { pals: 24 } },
  { id: "whale", shelf: "pals", name: "Whale", sku: null, earn: { pals: 35 } },
]

export const SHELVES: Record<Shelf, readonly Piece[]> = { animals: ANIMALS, papers: PAPERS, trails: TRAILS, pals: PALS }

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

/** Every sku the game sells, as in game.json. */
export const SKUS: readonly string[] = ALL_PIECES.flatMap((p) => (p.sku ? [p.sku] : []))

export type Progress = { readonly rank: number; readonly stars: number; readonly far: number; readonly pals: number }

export function earned(earn: Earn | null, p: Progress): boolean {
  if (earn === null) return true
  if ("rank" in earn) return p.rank >= earn.rank
  if ("stars" in earn) return p.stars >= earn.stars
  if ("pals" in earn) return p.pals >= earn.pals
  return p.far >= earn.far
}

/** Each animal's own colours: body, belly, accent. */
export const ANIMAL_COLORS: Record<AnimalId, readonly [string, string, string]> = {
  fox: ["#ff8a3d", "#fff4e6", "#3b2a2a"],
  frog: ["#5cc95a", "#e6ffd1", "#2f5e2a"],
  bunny: ["#f4eef6", "#ffd1e0", "#8a6a86"],
  penguin: ["#2f3d5c", "#ffffff", "#ffb03b"],
  tiger: ["#ffa632", "#fff1dd", "#2a1d1a"],
  dragon: ["#2fbfa5", "#ffe58a", "#1d4f5c"],
}
