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
// The move budget is the larger of par plus slack and the hint's moves plus
// slack (`budgetFor`), so a child who follows the hints wins, and one who
// plans wins with room to spare. `levels.test.ts` replays both lines. The
// first world has no budget at all: its pools end only when nothing fits.

import type { Goal, Setup } from "./game.ts"
import { parsePool } from "./pool.ts"
import { POOLS, shapeByName } from "./shapes.ts"
import PROOFS from "./proofs.json" with { type: "json" }


export type Look = "shallows" | "garden" | "bay" | "kelp"

export type World = { readonly name: string; readonly look: Look }

export const WORLDS: readonly World[] = [
  { name: "Sunny Shallows", look: "shallows" },
  { name: "Coral Garden", look: "garden" },
  { name: "Barnacle Bay", look: "bay" },
  { name: "Moonlit Kelp", look: "kelp" },
]

export const LEVELS_PER_WORLD = 8

type GoalDef = { readonly kind: "free" | "bloom" | "crust" | "kelp" } | { readonly kind: "score" | "lines"; readonly need: number }

export type LevelDef = {
  readonly name: string
  readonly art: readonly string[]
  readonly who?: readonly string[]
  readonly goals: readonly GoalDef[]
  readonly pool: keyof typeof POOLS
  readonly script?: readonly (readonly string[])[]
  readonly seed: number
  /** A teaching pool: no move budget, a hand to show the way. */
  readonly teach?: true
  readonly puffer?: number
}

const free = { kind: "free" } as const
const bloom = { kind: "bloom" } as const
const crust = { kind: "crust" } as const
const kelp = { kind: "kelp" } as const
const score = (need: number) => ({ kind: "score", need }) as const
const lines = (need: number) => ({ kind: "lines", need }) as const

const DEFS: readonly LevelDef[] = [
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
  },
  {
    name: "Ring Pool",
    art: ["........", ".*....*.", "........", "...##...", "...##...", "........", ".*....*.", "........"],
    goals: [bloom],
    pool: "easy",
    seed: 23,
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
    seed: 28,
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
    seed: 32,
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
    art: ["x......x", "........", "..xXXx..", "........", "........", "..xXXx..", "........", "x......x"],
    goals: [crust, score(500)],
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
    art: ["x......x", ".c....c.", "...xx...", "..*..*..", "..*..*..", "...xx...", ".c....c.", "x......x"],
    who: ["octopus", "eel", "sealion", "sculpin"],
    goals: [crust, bloom, free],
    pool: "full",
    seed: 38,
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
    seed: 43,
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
    seed: 45,
  },
  {
    name: "Glow Garden",
    art: ["~.....~.", "..*..*..", ".~....~.", "...@....", "....@...", ".~....~.", "..*..*..", ".~.....~"],
    who: ["squid", "jelly"],
    goals: [bloom, free],
    pool: "full",
    puffer: 0.15,
    seed: 46,
  },
  {
    name: "Night Bay",
    art: ["x~....~x", "........", "..xc~x..", "........", "........", "..x~cx..", "........", "x~....~x"],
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
    seed: 48,
  },
]

export type LevelRef = {
  readonly index: number
  readonly number: number
  readonly world: number
  readonly data: LevelDef
  /** The solver's moves; null if this level has no proof yet. */
  readonly par: number | null
  /** The careful player's moves, always taking the hint. */
  readonly hint: number | null
  /** Placements allowed; null in the first world and before a proof. */
  readonly budget: number | null
}

export type Proof = { moves: number[][]; score: number; hint: number }
type ProofFile = Record<string, Proof>

/** Honest slack over the solver's moves: a child is not a beam search. */
export function slackFor(moves: number): number {
  return Math.max(3, Math.ceil(moves * 0.35))
}

/** Room for a child who plans (par plus slack) and for one who follows the hints (their moves plus slack). */
export function budgetFor(world: number, par: number, hint: number): number | null {
  if (world === 0) return null
  return Math.max(par + slackFor(par), hint + Math.max(2, Math.ceil(hint * 0.15)))
}

export const LEVELS: readonly LevelRef[] = DEFS.map((data, index) => {
  const proof = (PROOFS as ProofFile)[String(index + 1)]
  const world = Math.floor(index / LEVELS_PER_WORLD)
  const par = proof ? proof.moves.length : null
  const hint = proof ? proof.hint : null
  return { index, number: index + 1, world, data, par, hint, budget: par === null || hint === null ? null : budgetFor(world, par, hint) }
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
      default:
        return { kind: g.kind, need: g.need }
    }
  })
}

/** A fresh setup of a level. `budget` overrides the level's (the solver runs without one). */
export function levelSetup(level: LevelRef, budget: number | null = level.budget): Setup {
  const board = parsePool(level.data.art, level.data.who ?? [])
  return {
    mode: "level",
    board,
    goals: goalsOf(level.data, board),
    budget,
    pool: POOLS[level.data.pool],
    seed: level.data.seed,
    script: (level.data.script ?? []).map((deal) => deal.map((name) => shapeByName(name).id)),
    gentle: level.world === 0,
    puffer: level.data.puffer ?? 0,
  }
}

/** Shells for a win: one for the win, two within half the slack, three at the solver's pace or near it. */
export function shellsFor(level: LevelRef, moves: number): 1 | 2 | 3 {
  if (level.par === null) return 3
  if (moves <= level.par + 1) return 3
  if (moves <= level.par + Math.max(2, Math.ceil(((level.budget ?? level.par * 2) - level.par) / 2))) return 2
  return 1
}
