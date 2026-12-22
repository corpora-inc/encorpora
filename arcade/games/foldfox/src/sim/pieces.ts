// The hand-made pieces the track is built from. Each teaches or tests one
// idea; the generator strings them together by difficulty, mirrored at random.
//
// A piece is rows, one per line: `dz  left  centre  right`. dz is metres at
// 12 m/s; the generator stretches it as the run speeds up, a little less than
// the speed grows, so the same piece asks for quicker hands later. A cell is
// `.` or tokens joined by `+`:
//
//   h      a hedge: jump it
//   a      an arch: slide under it
//   w      a wall: go round it
//   c      a cart rolling towards you: go round it
//   bN     a block N metres long, no ramp: reached only from a block's top before it
//   rN     a block N metres long with a ramp at the front
//   sN     a line of N stars
//   j      stars over the jump (on a hedge's cell)
//   u      stars low, under the slide (on an arch's cell)
//   t      stars along a block's top (on a block's cell)
//   i      a power-up, if one is due
//
// `track.test.ts` proves every piece can be run from every lane, at the slowest
// and fastest speeds of its tiers, and whole generated tracks over many seeds.

import type { Move } from "./physics.ts"

export type Piece = {
  readonly id: string
  /** Difficulty tiers it may appear in, inclusive. */
  readonly tiers: readonly [number, number]
  readonly weight: number
  readonly rows: string
  /** A teaching piece: the move its obstacles ask for. */
  readonly teach?: Move
}

export const TIERS = 5

/** The tier at a distance: kind at the start, thrilling later. */
export function tierAt(run: number, ease = 0): number {
  const distance = run * (1 - 0.5 * ease)
  if (distance < 260) return 0
  if (distance < 720) return 1
  if (distance < 1400) return 2
  if (distance < 2400) return 3
  return 4
}

export const PIECES: readonly Piece[] = [
  // ─── Tier 0: one idea at a time ───────────────────────────────────────────
  { id: "hop-row", tiers: [0, 1], weight: 3, teach: "jump", rows: "0  h  h+j  h" },
  { id: "duck-row", tiers: [0, 1], weight: 3, teach: "slide", rows: "0  a  a+u  a" },
  { id: "side-step", tiers: [0, 1], weight: 3, teach: "lane", rows: "-16  .  .  s5\n0  w  w  ." },
  { id: "ramp-up", tiers: [0, 2], weight: 2, teach: "ramp", rows: "0  w  r34+t  w" },
  { id: "star-zig", tiers: [0, 1], weight: 2, rows: "0  s4  .  .\n12  .  s4  .\n24  .  .  s4" },
  { id: "lone-hops", tiers: [0, 1], weight: 2, rows: "0  h+j  .  .\n14  .  .  h+j" },
  { id: "centre-wall", tiers: [0, 2], weight: 2, rows: "-8  s4  .  s4\n0  .  w  ." },
  { id: "hop-or-duck", tiers: [0, 2], weight: 2, rows: "0  h+j  i  a+u" },

  // ─── Tier 1: two ideas in a row ───────────────────────────────────────────
  { id: "hop-duck", tiers: [1, 3], weight: 3, rows: "0  h  h+j  h\n15  a  a+u  a" },
  { id: "duck-hop", tiers: [1, 3], weight: 3, rows: "0  a+u  a  a\n15  h  h  h+j" },
  { id: "zig", tiers: [1, 3], weight: 3, rows: "0  w  w  s3\n16  s3  w  w" },
  { id: "pick-one", tiers: [1, 3], weight: 2, rows: "0  h+j  a+u  w" },
  { id: "two-ramps", tiers: [1, 3], weight: 2, rows: "0  r36+t  s6  r36+t" },
  { id: "stagger", tiers: [1, 3], weight: 2, rows: "0  h  .  .\n11  .  h+j  .\n22  .  .  h" },
  { id: "double-hop", tiers: [1, 3], weight: 2, rows: "0  h  h+j  h\n14  h  h+j  h" },
  { id: "roof-walls", tiers: [1, 3], weight: 2, rows: "0  w  r40+t+i  .\n20  .  .  h+j" },

  // ─── Tier 2: carts and rooftops ───────────────────────────────────────────
  { id: "cart", tiers: [2, 4], weight: 3, rows: "-10  .  s5  .\n0  c  .  ." },
  { id: "two-carts", tiers: [2, 4], weight: 2, rows: "-12  .  s6  .\n0  c  .  c" },
  { id: "cart-wall", tiers: [2, 4], weight: 2, rows: "0  c  s3  .\n15  .  w  w" },
  { id: "climb", tiers: [2, 4], weight: 2, rows: "0  r30+t  s4  .\n14  .  .  h+j" },
  { id: "ramp-hedges", tiers: [2, 4], weight: 2, rows: "0  r42+t  h  h\n20  .  h+j  h" },
  { id: "tunnel", tiers: [2, 4], weight: 2, rows: "0  a  a+u  a\n9  a  a+u  a" },
  { id: "slalom", tiers: [2, 4], weight: 2, rows: "0  w  s3  w\n15  s3  w  .\n30  w  s3  w" },
  { id: "cross", tiers: [2, 4], weight: 2, rows: "0  h+j  a  h\n15  a  h+j  a+u" },
  { id: "rooftops", tiers: [2, 4], weight: 2, rows: "0  r26+t  .  .\n26.8  b26+t+i  .  .\n12  .  w  ." },

  // ─── Tier 3: quick hands ──────────────────────────────────────────────────
  { id: "hop-duck-dodge", tiers: [3, 4], weight: 3, rows: "0  h  h+j  h\n13  a  a+u  a\n27  w  s3  w" },
  { id: "cart-slalom", tiers: [3, 4], weight: 2, rows: "0  c  s3  .\n13  .  s3  c\n26  c  s3  ." },
  { id: "roof-maze", tiers: [3, 4], weight: 2, rows: "0  r52+t  h  a\n18  .  a  h\n36  .  h+j  a+u" },
  { id: "every-way", tiers: [3, 4], weight: 2, rows: "0  w  h+j  a\n15  a+u  w  h\n30  h  a  w" },
  { id: "cart-pair", tiers: [3, 4], weight: 2, rows: "0  c  c  s3\n18  s3  c  c" },
  { id: "quick-zig", tiers: [3, 4], weight: 2, rows: "0  w  w  .\n12  .  w  w\n24  w  w  ." },
  { id: "duck-hop-duck", tiers: [3, 4], weight: 2, rows: "0  a  a+u  a\n12  h  h+j  h\n25  a  a+u  a" },

  // ─── Tier 4: everything ───────────────────────────────────────────────────
  { id: "storm", tiers: [4, 4], weight: 2, rows: "0  h  w  a\n12  w  a+u  h\n24  a  h+j  w\n36  .  w  ." },
  { id: "roof-carts", tiers: [4, 4], weight: 2, rows: "0  r44+t+i  c  .\n20  .  .  c" },
  { id: "long-tunnel", tiers: [4, 4], weight: 2, rows: "0  a  a+u  a\n8  a  a+u  a\n17  h  h+j  h" },
  { id: "weave", tiers: [3, 4], weight: 2, rows: "0  h  w  h+j\n13  w  h+j  w\n26  h+j  w  h" },
  { id: "chute", tiers: [3, 4], weight: 2, rows: "0  w  s4  w\n10  w  .  w\n20  w  h+j  w\n34  a  .  a" },
  { id: "skyline", tiers: [3, 4], weight: 2, rows: "0  r34+t  r34+t+i  r34+t\n40  a  a+u  a" },
  { id: "cart-hops", tiers: [3, 4], weight: 2, rows: "0  c  h+j  h\n18  h  h  c" },
  { id: "arch-gates", tiers: [4, 4], weight: 2, rows: "0  a+u  w  a\n12  w  a+u  w\n24  a  w  a+u" },
  { id: "roof-hop", tiers: [4, 4], weight: 2, rows: "0  r46+t  w  w\n22  .  h+j  .\n34  .  .  c" },
]

// ─── Reading a piece ─────────────────────────────────────────────────────────

export type Cell = {
  readonly obstacle: { readonly kind: "hedge" | "arch" | "wall" | "cart" | "block"; readonly len: number; readonly ramp: number } | null
  readonly stars: { readonly kind: "line"; readonly count: number } | { readonly kind: "arc" | "low" | "top" } | null
  readonly item: boolean
}

export type Row = { readonly dz: number; readonly cells: readonly [Cell, Cell, Cell] }

/** Ramp length at the front of an `r` block, metres at 12 m/s. */
export const RAMP = 7

const LEN = { hedge: 0.8, arch: 0.6, wall: 1.6, cart: 2.4 } as const

function readCell(text: string, where: string): Cell {
  let obstacle: Cell["obstacle"] = null
  let stars: Cell["stars"] = null
  let item = false
  if (text === ".") return { obstacle, stars, item }
  for (const token of text.split("+")) {
    const n = Number(token.slice(1))
    const set = (o: NonNullable<Cell["obstacle"]>) => {
      if (obstacle) throw new Error(`${where}: two obstacles in one cell`)
      obstacle = o
    }
    if (token === "h") set({ kind: "hedge", len: LEN.hedge, ramp: 0 })
    else if (token === "a") set({ kind: "arch", len: LEN.arch, ramp: 0 })
    else if (token === "w") set({ kind: "wall", len: LEN.wall, ramp: 0 })
    else if (token === "c") set({ kind: "cart", len: LEN.cart, ramp: 0 })
    else if (token[0] === "b" && n > 0) set({ kind: "block", len: n, ramp: 0 })
    else if (token[0] === "r" && n > RAMP) set({ kind: "block", len: n, ramp: RAMP })
    else if (token[0] === "s" && n > 0) stars = { kind: "line", count: n }
    else if (token === "j") stars = { kind: "arc" }
    else if (token === "u") stars = { kind: "low" }
    else if (token === "t") stars = { kind: "top" }
    else if (token === "i") item = true
    else throw new Error(`${where}: unknown token "${token}"`)
  }
  return { obstacle, stars, item }
}

export function readPiece(piece: Piece): Row[] {
  const rows: Row[] = []
  for (const [i, line] of piece.rows.split("\n").entries()) {
    const parts = line.trim().split(/\s+/)
    const where = `piece ${piece.id}, row ${i + 1}`
    if (parts.length !== 4) throw new Error(`${where}: want dz and three cells`)
    const dz = Number(parts[0])
    if (!Number.isFinite(dz)) throw new Error(`${where}: dz is not a number`)
    rows.push({ dz, cells: [readCell(parts[1] as string, where), readCell(parts[2] as string, where), readCell(parts[3] as string, where)] })
  }
  return rows
}
