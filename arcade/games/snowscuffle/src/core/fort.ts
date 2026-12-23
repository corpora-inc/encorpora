// The fort behind the child, built between rounds from the snow that rounds
// bring. A child picks each piece from two. It is theirs to look at: nothing
// here makes anyone stronger.

export type PieceId = "bank" | "flag" | "tower" | "teeth" | "lamp" | "window" | "berries" | "ice" | "slide" | "bell" | "vane" | "arch" | "owlbox" | "stocking" | "drum" | "ladder" | "candles" | "wreath" | "spire" | "star"
export const PIECES: readonly { readonly id: PieceId; readonly name: string; /** What must stand first. */ readonly on?: PieceId }[] = [
  { id: "bank", name: "Back wall" },
  { id: "flag", name: "Flag" },
  { id: "tower", name: "Tower" },
  { id: "teeth", name: "Battlements", on: "bank" },
  { id: "lamp", name: "Lantern", on: "bank" },
  { id: "window", name: "Window", on: "tower" },
  { id: "berries", name: "Berry garland" },
  { id: "ice", name: "Icicles", on: "tower" },
  { id: "bell", name: "Bell", on: "tower" },
  { id: "slide", name: "Slide", on: "tower" },
  { id: "stocking", name: "Stocking", on: "bank" },
  { id: "vane", name: "Windmill" },
  { id: "arch", name: "Snowball posts" },
  { id: "owlbox", name: "Robin's box", on: "tower" },
  { id: "drum", name: "Second tower", on: "tower" },
  { id: "ladder", name: "Ladder", on: "tower" },
  { id: "candles", name: "Candles", on: "bank" },
  { id: "wreath", name: "Wreath", on: "tower" },
  { id: "spire", name: "Spire", on: "tower" },
  { id: "star", name: "Star", on: "spire" },
]
/** Snow for the n-th piece, in all: early ones come quickly, the last after months. */
export const snowFor = (n: number): number => Math.round(5 + n * 17 + n * n * 3.1 + n * n * n * 0.14)
/** Pieces that the snow gathered so far is enough for. */
export function piecesDue(snow: number): number {
  let n = 0
  while (n < PIECES.length && snow >= snowFor(n)) n += 1
  return n
}
/** The two to choose from next; one at the very end; none when all stand. */
export const choicesFor = (built: readonly string[]): PieceId[] => PIECES.filter((p) => !built.includes(p.id) && (p.on === undefined || built.includes(p.on))).slice(0, 2).map((p) => p.id)
