// What the tide leaves in the cove: a treasure each time enough friends have
// been freed, counted over everything a child has ever played. They come to a
// child who plays badly as surely as to one who plays well.

export type TreasureKey =
  | "castle" | "ball" | "bucket" | "boat" | "parasol"
  | "arch" | "mirror" | "harp" | "teapot" | "swing"
  | "anchor" | "barrel" | "wheel" | "chest" | "bell"
  | "lantern" | "crystal" | "telescope" | "submarine" | "lighthouse"

export type Treasure = {
  readonly key: TreasureKey
  readonly name: string
  /** The band of the cove it stands in: 0 to 3, from the shallows down. */
  readonly world: number
  /** Friends freed, all told, when it washes in. */
  readonly at: number
}

const DEFS: readonly (readonly [TreasureKey, string, number])[] = [
  ["castle", "Sand castle", 0],
  ["mirror", "Mermaid's mirror", 1],
  ["anchor", "Old anchor", 2],
  ["lantern", "Glow lantern", 3],
  ["ball", "Beach ball", 0],
  ["harp", "Shell harp", 1],
  ["barrel", "Lost barrel", 2],
  ["crystal", "Moon crystal", 3],
  ["bucket", "Bucket and spade", 0],
  ["arch", "Coral arch", 1],
  ["wheel", "Ship's wheel", 2],
  ["telescope", "Brass telescope", 3],
  ["boat", "Paper boat", 0],
  ["teapot", "Sunken teapot", 1],
  ["chest", "Treasure chest", 2],
  ["submarine", "Tiny submarine", 3],
  ["parasol", "Striped parasol", 0],
  ["swing", "Kelp swing", 1],
  ["bell", "Ship's bell", 2],
  ["lighthouse", "Little lighthouse", 3],
]

/** The first soon, each a little further than the last. */
export const treasureAt = (n: number): number => Math.round(10 + n * 7 + n * n * 1.5)

export const TREASURES: readonly Treasure[] = DEFS.map(([key, name, world], i) => ({ key, name, world, at: treasureAt(i) }))

/** The treasures in the cove after so many friends freed. */
export const treasuresAt = (freed: number): readonly Treasure[] => TREASURES.filter((t) => freed >= t.at)
