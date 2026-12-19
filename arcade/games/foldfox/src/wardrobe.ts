// The wardrobe: which paper animal runs, what paper it is folded from, and the
// trail it leaves. Every piece is earned by play; where the host keeps a
// wallet, its points open one sooner.

export type Shelf = "animals" | "papers" | "trails"

/** How play earns a piece: fold rank, stars ever grabbed, or the furthest run. */
export type Earn = { readonly rank: number } | { readonly stars: number } | { readonly far: number }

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

export const SHELVES: Record<Shelf, readonly Piece[]> = { animals: ANIMALS, papers: PAPERS, trails: TRAILS }

export const ALL_PIECES: readonly Piece[] = [...ANIMALS, ...PAPERS, ...TRAILS]

/** Every sku the game sells, as in game.json. */
export const SKUS: readonly string[] = ALL_PIECES.flatMap((p) => (p.sku ? [p.sku] : []))

export type Progress = { readonly rank: number; readonly stars: number; readonly far: number }

export function earned(earn: Earn | null, p: Progress): boolean {
  if (earn === null) return true
  if ("rank" in earn) return p.rank >= earn.rank
  if ("stars" in earn) return p.stars >= earn.stars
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
