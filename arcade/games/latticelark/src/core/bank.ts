// The puzzles that ship. `tools/bank.ts` makes and proves them; the game
// deals one by scrambling it (`scramble.ts`), which takes well under a
// millisecond, so no device ever waits for a puzzle and no frame is held up.

import data from "./bank.json" with { type: "json" }
import { PATTERNS, type Pattern, SIZES, type Size } from "./shape.ts"
import type { Tier } from "./teach.ts"

/** A kind of puzzle: its size, pattern and strength. */
export type Kind = { readonly size: Size; readonly pattern: Pattern; readonly tier: Tier }

export type BankData = {
  /** Patch layouts by size. */
  readonly patches: Readonly<Record<string, readonly string[]>>
  /** By kind: puzzles packed, joined with spaces. A patch puzzle starts with its layout's number and a colon. */
  readonly puzzles: Readonly<Record<string, string>>
}

export const kindKey = (k: Kind): string => `${k.size}-${k.pattern}-${k.tier}`

/** Givens as text, a run of n empty squares as the nth letter: "5bc7" is 5, two empty, three empty, 7. */
export function pack(grid: ArrayLike<number>): string {
  let out = ""
  let run = 0
  const flush = () => {
    while (run > 0) {
      const k = Math.min(26, run)
      out += String.fromCharCode(96 + k)
      run -= k
    }
  }
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i] as number
    if (v === 0) run++
    else {
      flush()
      out += v
    }
  }
  flush()
  return out
}

export function unpack(text: string): number[] {
  const out: number[] = []
  for (const ch of text) {
    const code = ch.charCodeAt(0)
    if (code >= 97) for (let i = 96; i < code; i++) out.push(0)
    else out.push(code - 48)
  }
  return out
}

const bank = data as BankData
const split = new Map<string, string[]>()

export function entries(kind: Kind): readonly string[] {
  const key = kindKey(kind)
  let list = split.get(key)
  if (!list) {
    list = (bank.puzzles[key] ?? "").split(" ").filter(Boolean)
    split.set(key, list)
  }
  return list
}

export type Base = { readonly givens: number[]; readonly regions: string }

export function readEntry(kind: Kind, entry: string): Base {
  if (kind.pattern !== "patch") return { givens: unpack(entry), regions: "" }
  const [layout, puzzle] = entry.split(":") as [string, string]
  return { givens: unpack(puzzle), regions: bank.patches[String(kind.size)]?.[Number(layout)] as string }
}

/** Every kind there are puzzles for, smallest and gentlest first. */
export const KINDS: readonly Kind[] = SIZES.flatMap((size) => PATTERNS.flatMap((pattern) => ([1, 2, 3, 4, 5] as const).map((tier) => ({ size, pattern, tier })))).filter((k) => kindKey(k) in bank.puzzles)

export const tiersOf = (size: Size, pattern: Pattern): Tier[] => KINDS.filter((k) => k.size === size && k.pattern === pattern).map((k) => k.tier)
