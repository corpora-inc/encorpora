// The hand-made pools: four worlds of eight. Each world brings in one new
// thing and then mixes it with the old:
//
//   Sunny Shallows   friends asleep in the sand; rows, then columns, then two
//                    lines at once, then rocks, then the swell.
//   Coral Garden     coral buds to bloom, and pools of every shape.
//   Barnacle Bay     crusts that take one clear or two, pearls, friends
//                    asleep under crusts.
//   Moonlit Kelp     kelp that blocks a cell until a clear beside it cuts it,
//                    and the puffer, which sweeps a patch clean.
//
// Every level is proven twice over, in `proofs.json` (`tools/solve.ts`):
//
//   par    the beam solver's winning line: three shells for matching it.
//   hint   how many moves the careful player takes, who always plays the
//          hint's move. Following the hints always wins.
//
// In these four the three-shell line is the larger of par plus slack and the
// hint's moves plus slack (`budgetFor`), so a child who follows the hints has
// all three, and one who plans has room to spare. `levels.test.ts` replays
// both lines.
//
// Past them lies the open sea: six more places of eight, made and proven by
// `tools/sea.ts` and kept in `sea.json`. There the line is set by the par
// alone (`seaBudget`): the hints always finish a pool, but its third shell
// often asks for more than they see.

import type { Goal, Setup } from "./game.ts"
import { parsePool } from "./pool.ts"
import { POOLS, shapeByName } from "./shapes.ts"
import SEA from "./sea.json" with { type: "json" }
import PROOFS from "./proofs.json" with { type: "json" }


export type Look = "shallows" | "garden" | "bay" | "kelp" | "sunset" | "wreck" | "ice" | "trench" | "forest" | "open"

export type World = { readonly name: string; readonly look: Look }

export const WORLDS: readonly World[] = [
  { name: "Sunny Shallows", look: "shallows" },
  { name: "Coral Garden", look: "garden" },
  { name: "Barnacle Bay", look: "bay" },
  { name: "Moonlit Kelp", look: "kelp" },
  { name: "Sunset Reef", look: "sunset" },
  { name: "Shipwreck Sound", look: "wreck" },
  { name: "Icy Inlet", look: "ice" },
  { name: "Pearl Trench", look: "trench" },
  { name: "Puffer Forest", look: "forest" },
  { name: "Whale Road", look: "open" },
]

/** The worlds drawn by hand; the rest are the open sea. */
export const HAND_WORLDS = 4

export const LEVELS_PER_WORLD = 8

type GoalDef = { readonly kind: "free" | "bloom" | "crust" | "kelp" | "pearl" } | { readonly kind: "score" | "lines"; readonly need: number }

export type LevelDef = {
  readonly name: string
  readonly art: readonly string[]
  readonly who?: readonly string[]
  readonly goals: readonly GoalDef[]
  readonly pool: keyof typeof POOLS
  readonly script?: readonly (readonly string[])[]
  readonly seed: number
  /** A teaching pool: a hand shows the way when the child waits. */
  readonly teach?: true
  readonly puffer?: number
  /** Moves added to the three-shell line where a child who has the idea needs them (tools/players.ts). */
  readonly room?: number
  /** An open-sea pool: always the same deal, and its line set by the par. */
  readonly fixed?: true
}

const free = { kind: "free" } as const
const bloom = { kind: "bloom" } as const
const crust = { kind: "crust" } as const
const kelp = { kind: "kelp" } as const
const score = (need: number) => ({ kind: "score", need }) as const
const lines = (need: number) => ({ kind: "lines", need }) as const

const HAND: readonly LevelDef[] = [
  // ─── Sunny Shallows ───────────────────────────────────────────────────────
  {
    name: "First Splash",
    art: ["......", "......", "......", "11@.11", "......", "......"],
    who: ["crab"],
    goals: [free],
    pool: "tiny",
    script: [["twin-h", "twin-h", "stick-h"]],
    seed: 11,
    teach: true,
  },
  {
    name: "Two Sleepers",
    art: ["......", "1111.@", "......", "......", "@..111", "......"],
    who: ["star", "snail"],
    goals: [free],
    pool: "tiny",
    script: [["twin-h", "stick-h", "nook-a"]],
    seed: 12,
    teach: true,
  },
  {
    name: "Up and Down",
    art: [".1..2.", ".1..2.", ".@..2.", "....@.", ".1..2.", ".1..2."],
    who: ["goby", "shrimp"],
    goals: [free],
    pool: "tiny",
    script: [["twin-v", "pebble", "stick-h"]],
    seed: 13,
    teach: true,
  },
  {
    name: "A Full Tray",
    art: [".......", "...@...", ".......", "333.333", ".......", ".@...@.", "......."],
    who: ["hatchling", "crab", "star"],
    goals: [free],
    pool: "tiny",
    script: [["pebble", "stick-h", "twin-v"]],
    seed: 14,
  },
  {
    name: "Double Splash",
    art: ["...@...", ".......", "11..111", "1$..1$1", ".......", ".......", "......."],
    who: ["hatchling", "crab", "star"],
    goals: [free],
    pool: "tiny",
    script: [["block", "twin-h", "stick-v"]],
    seed: 15,
  },
  {
    name: "Stepping Stones",
    art: ["#.....#", ".......", "..@....", "...#...", "....@..", ".......", "#.....#"],
    who: ["snail", "goby"],
    goals: [free],
    pool: "tiny",
    seed: 16,
  },
  {
    name: "Make Waves",
    art: ["........", "........", "........", "1111.111", "222.2222", "........", "........", "........"],
    goals: [score(160)],
    pool: "easy",
    seed: 17,
  },
  {
    name: "Shallows Party",
    art: ["........", ".@....@.", "........", "...33...", "...33...", "........", ".@....@.", "........"],
    who: ["crab", "star", "shrimp", "hatchling"],
    goals: [free],
    pool: "easy",
    seed: 18,
  },

  // ─── Coral Garden ─────────────────────────────────────────────────────────
  {
    name: "First Bloom",
    art: ["#.....#", ".......", "..*.*..", ".......", "..*.*..", ".......", "#.....#"],
    goals: [bloom],
    pool: "easy",
    script: [["stick-h", "stick-h", "twin-h"]],
    seed: 21,
  },
  {
    name: "Heart Reef",
    art: ["#..##..#", ".*....*.", "........", "...@....", "#......#", "##.*..##", "###..###"],
    who: ["seahorse"],
    goals: [bloom, free],
    pool: "easy",
    seed: 22,
    room: 3,
  },
  {
    name: "Ring Pool",
    art: ["........", ".*....*.", "........", "...##...", "...##...", "........", ".*....*.", "........"],
    goals: [bloom],
    pool: "easy",
    seed: 23,
    room: 3,
  },
  {
    name: "Coral Steps",
    art: ["....####", "..*.####", "......##", ".@....##", "........", "..*.....", "......*.", "........"],
    who: ["slug"],
    goals: [bloom, free],
    pool: "easy",
    seed: 24,
  },
  {
    name: "Garden Gate",
    art: ["#......#", "#.1%11.#", "#......#", "#.*..*.#", "#......#", "#.1%11.#", "#......#", "########"],
    goals: [bloom],
    pool: "easy",
    seed: 25,
  },
  {
    name: "Twin Pools",
    art: ["...#....", ".*.#..@.", "...#....", "........", "........", "...#....", ".@.#..*.", "...#...."],
    who: ["blenny", "urchin"],
    goals: [bloom, free],
    pool: "full",
    seed: 26,
  },
  {
    name: "Swell Garden",
    art: ["##....##", "#......#", "........", "...**...", "...**...", "........", "#......#", "##....##"],
    goals: [bloom, score(500)],
    pool: "full",
    seed: 27,
  },
  {
    name: "Coral Crown",
    art: ["#.#..#.#", "........", ".*..*.@.", "........", "..@..*..", "........", ".*.@..*.", "........"],
    who: ["puffer", "manta", "seahorse"],
    goals: [bloom, free],
    pool: "full",
    seed: 2925,
  },

  // ─── Barnacle Bay ─────────────────────────────────────────────────────────
  {
    name: "Crusty Rocks",
    art: ["........", "........", "xxx..xxx", "........", "........", "x......x", "x......x", "........"],
    goals: [crust],
    pool: "easy",
    script: [["twin-h", "stick-v", "twin-v"]],
    seed: 31,
  },
  {
    name: "Hard Shells",
    art: ["........", "...XX...", "........", "........", "XX....XX", "........", "...XX...", "........"],
    goals: [crust],
    pool: "easy",
    seed: 3552,
  },
  {
    name: "Pearl Beds",
    art: ["........", ".o.xx.o.", "........", "..x..x..", "..x..x..", "........", ".o.xx.o.", "........"],
    goals: [crust],
    pool: "full",
    seed: 33,
  },
  {
    name: "Under the Crust",
    art: ["........", ".c....c.", "........", "...XX...", "...XX...", "........", ".c....c.", "........"],
    who: ["octopus", "clam", "eel", "lobster"],
    goals: [free],
    pool: "full",
    seed: 34,
  },
  {
    name: "Barnacle Wall",
    art: ["...X....", "...X..@.", "...X....", "...X....", "...X....", "...X....", ".@.X....", "...X...."],
    who: ["sealion", "sculpin"],
    goals: [crust, free],
    pool: "full",
    seed: 35,
  },
  {
    name: "Busy Bay",
    art: ["........", "........", "..xXXx..", "........", "........", "..xXXx..", "........", "........"],
    goals: [crust, score(350)],
    pool: "full",
    seed: 36,
  },
  {
    name: "Tide Lines",
    art: ["#......#", "........", "...xx...", "..x..x..", "..x..x..", "...xx...", "........", "#......#"],
    goals: [lines(10)],
    pool: "full",
    seed: 37,
  },
  {
    name: "Bay Party",
    art: ["........", ".c....c.", "...xx...", "..*..*..", "..*..*..", "...xx...", ".c....c.", "........"],
    who: ["octopus", "eel", "sealion", "sculpin"],
    goals: [crust, bloom, free],
    pool: "full",
    seed: 4082,
  },

  // ─── Moonlit Kelp ─────────────────────────────────────────────────────────
  {
    name: "Kelp Knots",
    art: ["........", "........", "...~~...", "........", "........", "...~~...", "........", "........"],
    goals: [kelp],
    pool: "easy",
    seed: 41,
  },
  {
    name: "Puffer Pals",
    art: ["........", ".~~.....", ".~@.....", "........", "........", ".....@~.", ".....~~.", "........"],
    who: ["otter", "jelly"],
    goals: [free, kelp],
    pool: "easy",
    script: [["puffer", "stick-h", "twin-v"]],
    puffer: 0.25,
    seed: 42,
  },
  {
    name: "Kelp Maze",
    art: ["~......~", ".~....~.", "........", "...@@...", "........", "........", ".~....~.", "~......~"],
    who: ["lantern", "angler"],
    goals: [free, kelp],
    pool: "full",
    puffer: 0.15,
    seed: 4506,
  },
  {
    name: "Moon Pool",
    art: ["##....##", "#..~~..#", "..*..*..", ".~....~.", ".~....~.", "..*..*..", "#..~~..#", "##....##"],
    goals: [bloom, kelp],
    pool: "full",
    puffer: 0.15,
    seed: 44,
  },
  {
    name: "Deep Lines",
    art: ["........", ".~.~~.~.", "........", "........", "........", "........", ".~.~~.~.", "........"],
    goals: [lines(10), kelp],
    pool: "full",
    puffer: 0.1,
    seed: 4799,
  },
  {
    name: "Glow Garden",
    art: ["~.....~.", "..*..*..", ".~....~.", "...@....", "....@...", ".~....~.", "..*..*..", ".~.....~"],
    who: ["squid", "jelly"],
    goals: [bloom, free],
    pool: "full",
    puffer: 0.15,
    seed: 46,
    room: 3,
  },
  {
    name: "Night Bay",
    art: [".~....~.", "........", "..xc~x..", "........", "........", "..x~cx..", "........", ".~....~."],
    who: ["otter", "narwhal"],
    goals: [crust, kelp, free],
    pool: "full",
    puffer: 0.15,
    seed: 47,
  },
  {
    name: "Moonrise",
    art: ["#~.@..~#", "~..X...~", "..*..*..", ".X.~~.X.", ".c.~~.@.", "..*..*..", "~...X..~", "#~....~#"],
    who: ["narwhal", "lantern", "angler"],
    goals: [free, bloom, crust, kelp],
    pool: "full",
    puffer: 0.15,
    seed: 5192,
  },
]

const DEFS: readonly LevelDef[] = [...HAND, ...(SEA as unknown as readonly LevelDef[])]

export type LevelRef = {
  readonly index: number
  readonly number: number
  readonly world: number
  readonly data: LevelDef
  /** The solver's moves; null if this level has no proof yet. */
  readonly par: number | null
  /** The careful player's moves, always taking the hint. */
  readonly hint: number | null
  /** The three-shell line (placements); null before a proof. It never ends a level. */
  readonly budget: number | null
}

export type Proof = { moves: number[][]; score: number; hint: number }
type ProofFile = Record<string, Proof>

/** Honest slack over the solver's moves: a child is not a beam search. */
export function slackFor(moves: number): number {
  return Math.max(3, Math.ceil(moves * 0.35))
}

/** The three-shell line: room for a child who plans (par plus slack) and one who follows the hints. */
export function budgetFor(par: number, hint: number, room = 0): number {
  return Math.max(par + slackFor(par), hint + Math.max(2, Math.ceil(hint * 0.15))) + room
}

/** The open sea's three-shell line: the par and a little, whatever the hints would take. */
export function seaBudget(par: number): number {
  return par + Math.max(3, Math.ceil(par * 0.3))
}

/** The two-shell line: half as much again over the three-shell line. */
export function twoLine(three: number): number {
  return three + Math.max(4, Math.ceil(three * 0.5))
}

/** Shells for moves against the lines; each tide that had to come in costs one, never the last. */
export function shellsByLines(three: number, moves: number, tides: number): 1 | 2 | 3 {
  const byMoves = moves <= three ? 3 : moves <= twoLine(three) ? 2 : 1
  return Math.max(1, byMoves - tides) as 1 | 2 | 3
}

export const LEVELS: readonly LevelRef[] = DEFS.map((data, index) => {
  const proof = (PROOFS as ProofFile)[String(index + 1)]
  const world = Math.floor(index / LEVELS_PER_WORLD)
  const par = proof ? proof.moves.length : null
  const hint = proof ? proof.hint : null
  return { index, number: index + 1, world, data, par, hint, budget: par === null || hint === null ? null : data.fixed ? seaBudget(par) : budgetFor(par, hint, data.room) }
})

export function goalsOf(data: LevelDef, board: ReturnType<typeof parsePool>): Goal[] {
  return data.goals.map((g) => {
    switch (g.kind) {
      case "free":
        return { kind: "free", need: board.count(1) }
      case "bloom":
        return { kind: "bloom", need: board.count(2) }
      case "crust":
        return { kind: "crust", need: board.crusts() }
      case "kelp":
        return { kind: "kelp", need: board.kelpCells() }
      case "pearl":
        return { kind: "pearl", need: board.count(3) }
      default:
        return { kind: g.kind, need: g.need }
    }
  })
}

/** The sea's hand comes when one shell is all that is left to win; the pieces that can finish a few moves sooner, but never while three shells, or the hint's own way through, still can be had. */
function reliefFor(budget: number, hint: number): { relief: number; finishers: number } {
  const relief = Math.max(twoLine(budget), hint) + 1
  return { relief, finishers: Math.max(budget + 1, hint, relief - 6) }
}

/** The shells in reach now, and how many moves more keep the last of them: null when it is the one that never goes. */
export function atStake(three: number, moves: number, tides: number): { readonly shells: 1 | 2 | 3; readonly left: number | null } {
  const shells = shellsByLines(three, moves + 1, tides)
  if (shells === 1) return { shells, left: null }
  let left = 1
  while (shellsByLines(three, moves + left + 1, tides) === shells) left += 1
  return { shells, left }
}

/** A fresh setup of a level. `budget` overrides the level's (the solver runs without one). */
export function levelSetup(level: LevelRef, budget: number | null = level.budget): Setup {
  const board = parsePool(level.data.art, level.data.who ?? [])
  return {
    mode: "level",
    board,
    goals: goalsOf(level.data, board),
    budget,
    ...(budget === null || level.hint === null ? {} : reliefFor(budget, level.hint)),
    pool: POOLS[level.data.pool],
    seed: level.data.seed,
    script: (level.data.script ?? []).map((deal) => deal.map((name) => shapeByName(name).id)),
    gentle: level.world === 0,
    puffer: level.data.puffer ?? 0,
  }
}

/** Shells for a win: one for finishing at all, two near the line, three within it with no tide. */
export function shellsFor(level: LevelRef, moves: number, tides = 0): 1 | 2 | 3 {
  if (level.budget === null) return Math.max(1, 3 - tides) as 1 | 2 | 3
  return shellsByLines(level.budget, moves, tides)
}
