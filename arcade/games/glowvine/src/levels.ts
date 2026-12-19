// The hand-built levels: three worlds of five. Each world brings in one new
// thing at a time, and the first levels teach with the shape of the course,
// never with words: a mushroom under every gap until a child has the rhythm,
// then fewer.
//
// Coordinates are metres, y up, the mist at y = 0. A level starts on the
// perch at (0, 6). Each level's runs are proven by tools/solve.ts (and replayed
// by levels.test.ts): one that finishes, one that takes all three moon drops.

import type { Look } from "./game/theme.ts"
import type { AnchorSpec, BerrySpec, LevelData, ThornSpec } from "./sim/world.ts"

export type WorldData = { readonly id: string; readonly name: string; readonly look: Look; readonly levels: readonly LevelData[] }

// ─── A level as beats along the way ──────────────────────────────────────────
//
// Each beat is placed from the last bloom (the cursor): a bloom `gap` metres
// on; a cap, a bramble, berries, a moon drop or a perch a little before or
// after it. The cursor moves only with blooms (and `skip`).

type Beat =
  /** A bloom `gap` on, at height `y`: still, a puff, or drifting (reach x, reach y, period s, phase 0..1). */
  | readonly ["bloom", number, number]
  | readonly ["puff", number, number]
  | readonly ["drift", number, number, number, number, number, number?]
  /** Move the cursor on with no bloom (a cap carries Bobbin over). */
  | readonly ["skip", number]
  /** From the cursor: a cap (dx, y, rx), a bramble ball (dx, y, r), a bar (dx, y, r, dx2, y2), a moving ball. */
  | readonly ["cap", number, number, number]
  | readonly ["thorn", number, number, number]
  | readonly ["bar", number, number, number, number, number]
  | readonly ["spin", number, number, number, number, number, number]
  /** Berries from (dx1, y1) to (dx2, y2), lifted in the middle, n of them. */
  | readonly ["berries", number, number, number, number, number, number]
  | readonly ["drop", number, number]
  | readonly ["perch", number, number]

function course(name: string, beats: readonly Beat[], finishGap = 6): LevelData {
  let x = 0
  const anchors: AnchorSpec[] = []
  const caps: number[][] = []
  const thorns: ThornSpec[] = []
  const berries: BerrySpec[] = []
  const drops: [number, number][] = []
  const perches: [number, number][] = [[0, 6]]
  for (const b of beats) {
    switch (b[0]) {
      case "bloom":
        x += b[1]
        anchors.push([x, b[2]])
        break
      case "puff":
        x += b[1]
        anchors.push([x, b[2], "puff"])
        break
      case "drift":
        x += b[1]
        anchors.push([x, b[2], "drift", b[3], b[4], b[5], b[6] ?? 0])
        break
      case "skip":
        x += b[1]
        break
      case "cap":
        caps.push([x + b[1], b[2], b[3]])
        break
      case "thorn":
        thorns.push([x + b[1], b[2], b[3]])
        break
      case "bar":
        thorns.push([x + b[1], b[2], b[3], x + b[4], b[5]])
        break
      case "spin":
        thorns.push([x + b[1], b[2], b[3], "drift", b[4], b[5], b[6]])
        break
      case "berries":
        berries.push(["arc", x + b[1], b[2], x + b[3], b[4], b[5], b[6]])
        break
      case "drop":
        drops.push([x + b[1], b[2]])
        break
      case "perch":
        perches.push([x + b[1], b[2]])
        break
    }
  }
  const last = anchors.at(-1)
  return { name, anchors, caps, thorns, berries, drops, perches, finish: [x + finishGap, (last?.[1] ?? 12) - 2] }
}

/** A swing from the cursor to a bloom `gap` on: berries on the flight, the usual line. */
const flight = (gap: number, n = 4, low = 7.5, lift = 1.6): Beat => ["berries", 2.5, low, gap - 2.5, low, lift, n]

export const WORLDS: readonly WorldData[] = [
  {
    id: "meadow",
    name: "Dusk Meadow",
    look: "meadow",
    levels: [
      // Hold, swing, let go, fly, hold again. A cap under every gap: a miss bounces back up.
      course("First Swing", [
        ["bloom", 5, 12],
        ["cap", 4, 2.4, 2.6],
        flight(8),
        ["bloom", 8, 12.5],
        ["cap", 4, 2.4, 2.6],
        flight(8),
        ["bloom", 8, 12],
        ["drop", 4, 15.5],
        ["cap", 4, 2.4, 2.6],
        flight(8),
        ["bloom", 8, 12.5],
        ["cap", 4, 2.4, 2.6],
        ["drop", 4, 5],
        flight(8),
        ["bloom", 8, 12],
        ["cap", 4, 2.4, 2.6],
        flight(8),
        ["bloom", 8, 12.5],
        ["cap", 4, 2.4, 2.6],
        flight(8),
        ["bloom", 8, 12],
        ["drop", 5, 14],
      ]),
      // Caps carry Bobbin where no bloom does.
      course("Bouncy Caps", [
        ["bloom", 5, 12],
        ["cap", 4, 2.2, 2.4],
        flight(8),
        ["bloom", 8, 12],
        ["cap", 8, 3, 3],
        ["berries", 8, 7.5, 8, 12.5, 0, 4],
        ["drop", 8, 14.5],
        ["skip", 16],
        ["bloom", 0, 12.5],
        flight(8),
        ["bloom", 8, 12],
        ["drop", 4, 5],
        ["cap", 4, 2.2, 2.4],
        ["cap", 8, 3.4, 3],
        ["berries", 8, 8, 8, 13, 0, 4],
        ["skip", 16],
        ["bloom", 0, 12.5],
        ["perch", -4, 7],
        flight(8),
        ["bloom", 8, 12],
        ["cap", 8, 3, 3],
        ["drop", 8, 15],
        ["skip", 16],
        ["bloom", 0, 12.5],
        flight(8),
        ["bloom", 8, 12],
        ["cap", -4, 2.2, 2.4],
      ]),
      // Further apart: let go on the rise and fly.
      course("Long Reach", [
        ["bloom", 5, 12],
        flight(9),
        ["bloom", 9, 13],
        ["cap", 5, 2, 2.4],
        flight(10, 5),
        ["bloom", 10, 12],
        ["drop", 5, 16.5],
        flight(10, 5),
        ["bloom", 10, 13.5],
        ["perch", 0, 7],
        flight(10, 5),
        ["bloom", 10, 12.5],
        ["cap", 5, 2, 2.4],
        ["drop", 5, 4.5],
        flight(10, 5),
        ["bloom", 10, 13],
        flight(10, 5),
        ["bloom", 10, 12],
        ["cap", 5, 2, 2.4],
        flight(10, 5),
        ["bloom", 10, 13],
        ["drop", 4, 17],
        flight(10, 5),
        ["bloom", 10, 12],
      ]),
      // Up and down: dip for the low berries, climb for the moon drops.
      course("Berry Hills", [
        ["bloom", 5, 12],
        ["bloom", 8, 14],
        ["berries", 2, 6, 6, 6, -0.8, 4],
        ["cap", 4, 2.4, 2.2],
        ["bloom", 8, 11],
        ["berries", 2, 15, 6, 16, 1, 4],
        ["drop", 4, 18],
        ["bloom", 8, 15],
        ["berries", 2, 6, 6, 6, -0.8, 4],
        ["cap", 4, 2.4, 2.2],
        ["bloom", 8, 11],
        ["perch", 0, 6],
        ["drop", 4, 4],
        ["bloom", 8, 14],
        flight(9, 5, 9),
        ["cap", 4.5, 2.4, 2.4],
        ["bloom", 9, 12],
        ["bloom", 8, 15],
        ["berries", 2, 6.5, 6, 6.5, -0.8, 4],
        ["drop", -4, 17.5],
        ["cap", 4, 2.4, 2.2],
        ["bloom", 8, 12],
        ["bloom", 8, 14.5],
        flight(8, 4, 9),
        ["bloom", 8, 11.5],
      ]),
      // A puff holds for a moment, then blows away: catch, swing, let go.
      course("Puff Puffs", [
        ["bloom", 5, 12],
        flight(8),
        ["puff", 8, 12.5],
        ["cap", 0, 2.2, 2.4],
        flight(8),
        ["bloom", 8, 12],
        flight(8),
        ["puff", 8, 12.5],
        ["drop", 4, 16.5],
        ["cap", 4, 2.2, 2.6],
        flight(8),
        ["puff", 8, 13],
        flight(8),
        ["bloom", 8, 12],
        ["perch", -4, 7],
        flight(8),
        ["puff", 8, 12.5],
        ["drop", 4, 16],
        flight(8),
        ["puff", 8, 12.5],
        ["cap", 4, 2.2, 2.6],
        ["drop", 4, 4.5],
        flight(8),
        ["puff", 8, 12],
        flight(8),
        ["bloom", 8, 12.5],
      ]),
    ],
  },
  {
    id: "falls",
    name: "Lantern Falls",
    look: "falls",
    levels: [
      // Blooms that drift: catch them where they are.
      course("Drifting Lights", [
        ["bloom", 5, 12],
        flight(9, 5),
        ["drift", 9, 12.5, 0, 2, 3],
        ["cap", 4.5, 2.2, 2.4],
        flight(9, 5),
        ["bloom", 9, 12],
        ["drop", 4.5, 16],
        flight(9, 5),
        ["drift", 9, 12.5, 2.5, 0, 3.5],
        ["cap", 4.5, 2.2, 2.4],
        flight(9, 5),
        ["bloom", 9, 12.5],
        ["perch", 0, 7],
        ["drop", 4.5, 4.5],
        flight(9, 5),
        ["drift", 9, 13, 0, 2.5, 3.2, 0.5],
        ["cap", 4.5, 2.2, 2.4],
        flight(9, 5),
        ["drift", 9, 12.5, 2, 0, 3, 0.25],
        flight(9, 5),
        ["bloom", 9, 12],
        ["drop", 4, 16.5],
      ]),
      // Brambles under the low line: swing high.
      course("Bramble Ball", [
        ["bloom", 5, 12],
        ["cap", 4, 2.2, 2.2],
        flight(8),
        ["bloom", 8, 12.5],
        ["thorn", 4, 3.5, 1],
        flight(8),
        ["bloom", 8, 12],
        ["thorn", 4, 3, 1.1],
        ["drop", 4, 6.5],
        flight(8),
        ["bloom", 8, 13],
        ["thorn", 4.5, 3.5, 1.1],
        ["thorn", 4.5, 17.5, 1],
        ["drop", 4.5, 14.5],
        ["bloom", 9, 12],
        ["perch", 0, 7],
        ["cap", 4, 2.2, 2.4],
        flight(8),
        ["bloom", 8, 13],
        ["thorn", 4, 3, 1.1],
        flight(8),
        ["bloom", 8, 12.5],
        ["thorn", 4, 4, 1],
        ["drop", 4, 7.5],
        ["bloom", 8, 12],
        ["thorn", 4, 3.5, 1],
        ["thorn", 4, 17, 1],
        flight(8),
        ["bloom", 8, 12.5],
      ]),
      // Blooms going round: catch one on its way up.
      course("Round and Round", [
        ["bloom", 5, 12],
        flight(9, 5),
        ["drift", 9, 12.5, 1.8, 1.8, 3.2],
        ["cap", 5, 2.2, 2.4],
        ["drop", 5, 15.5],
        ["drift", 10, 13, 1.8, 1.8, 3.2, 0.5],
        ["thorn", 5, 3.5, 1],
        ["berries", 2, 9, 8, 9, 1, 5],
        ["bloom", 10, 12.5],
        ["perch", 0, 7],
        flight(9, 5),
        ["drift", 9, 13, 2.2, 1.6, 3.6],
        ["drop", 4.5, 16],
        ["cap", 5, 2.2, 2.4],
        ["drift", 10, 12.5, 2.2, 1.6, 3.6, 0.5],
        ["thorn", 4.5, 3.5, 1],
        ["drop", 4.5, 7],
        ["bloom", 9, 12],
        flight(9, 5),
        ["drift", 9, 13, 2, 2, 3],
        ["thorn", 4.5, 3.5, 1],
        ["bloom", 9, 12.5],
      ]),
      // Everything so far, in the hush of the falls.
      course("Hush Falls", [
        ["bloom", 5, 12],
        flight(8),
        ["puff", 8, 13],
        ["cap", 4, 2.2, 2.3],
        flight(8),
        ["bloom", 8, 12.5],
        ["thorn", 4.5, 3.5, 1],
        ["drop", 4.5, 6.5],
        flight(9, 5),
        ["drift", 9, 13, 0, 2, 3],
        ["thorn", 4.5, 3.5, 1],
        ["puff", 9, 12.5],
        ["cap", 4, 2.2, 2.4],
        ["drop", 4, 16.5],
        ["bloom", 8, 12],
        ["perch", 0, 7],
        flight(9, 5),
        ["drift", 9, 13, 2, 0, 3],
        ["thorn", 4.5, 3.5, 1],
        ["puff", 9, 12.5],
        ["thorn", 4.5, 3.5, 1],
        ["drop", 4.5, 6.5],
        ["bloom", 8, 12],
        ["cap", 4, 2.2, 2.3],
        flight(8),
        ["puff", 8, 12.5],
        flight(8),
        ["bloom", 8, 12],
      ]),
      // The long run home, two perches on the way.
      course("Lantern Run", [
        ["bloom", 5, 12],
        flight(9, 5),
        ["bloom", 9, 13],
        ["thorn", 4.5, 3.5, 1],
        ["drift", 9, 12, 0, 2, 2.8],
        ["thorn", 4.5, 3.5, 1],
        ["drop", 4.5, 6.5],
        ["bloom", 9, 13],
        ["perch", 0, 7],
        ["cap", 4.5, 2.2, 2.4],
        flight(9, 5),
        ["puff", 9, 12.5],
        ["thorn", 4.5, 3.5, 1],
        ["bloom", 9, 13],
        ["thorn", 4.5, 17.5, 1],
        ["drop", 4.5, 14.5],
        ["drift", 9, 12.5, 2, 1.5, 3],
        ["thorn", 4.5, 3.5, 1],
        ["bloom", 9, 13],
        ["perch", 0, 7],
        ["cap", 4.5, 2.2, 2.4],
        flight(9, 5),
        ["puff", 9, 12.5],
        ["thorn", 4.5, 3.5, 1],
        ["drop", 4.5, 6.5],
        ["bloom", 9, 12.5],
        ["thorn", 4.5, 3.5, 1],
        flight(9, 5),
        ["bloom", 9, 12],
      ]),
    ],
  },
  {
    id: "peaks",
    name: "Starfall Peaks",
    look: "peaks",
    levels: [
      // Stairs up into the stars, thorny bars below.
      course("Starlight Steps", [
        ["bloom", 5, 12],
        ["bloom", 8, 14],
        ["cap", 4, 2.2, 2.4],
        ["berries", 2, 11, 6, 13, 1.2, 4],
        ["bloom", 8, 16],
        ["drop", 4, 20],
        ["bar", 4, 4, 0.9, 12, 4],
        ["bloom", 8, 14],
        ["bloom", 8, 12],
        ["perch", 0, 7],
        ["drop", 4, 5],
        ["bloom", 8, 14],
        ["cap", 4, 2.2, 2.4],
        ["berries", 2, 11, 6, 13, 1.2, 4],
        ["bloom", 8, 16],
        ["bar", 4, 4, 0.9, 11, 4],
        ["bloom", 8, 17],
        ["drop", 4, 20.5],
        ["bloom", 8, 15],
        ["bloom", 8, 13],
        ["bar", 4, 4, 0.9, 10, 4],
        flight(8, 4, 9),
        ["bloom", 8, 12],
      ]),
      // Gates of thorns, top and bottom: fly through the middle.
      course("Thorn Gate", [
        ["bloom", 5, 12],
        flight(9, 5, 9.5, 1),
        ["bloom", 9, 12.5],
        ["bar", 4.5, 2, 0.8, 4.5, 4.5],
        ["bar", 4.5, 15.5, 0.8, 4.5, 19],
        ["bloom", 9, 12],
        ["bar", 4.5, 2, 0.8, 4.5, 5],
        ["drop", 4.5, 7.5],
        ["bloom", 9, 12.5],
        ["bar", 4.5, 2, 0.8, 4.5, 4.5],
        ["bar", 4.5, 15, 0.8, 4.5, 19],
        ["bloom", 9, 12],
        ["perch", 0, 7],
        ["cap", 4.5, 2.2, 2.4],
        ["drop", 4.5, 16],
        ["bloom", 9, 12.5],
        ["bar", 4.5, 2, 0.8, 4.5, 5],
        ["drop", 4.5, 7.5],
        ["bloom", 9, 12],
        ["bar", 4.5, 2, 0.8, 4.5, 4.5],
        ["bar", 4.5, 15.5, 0.8, 4.5, 19],
        flight(9, 5, 9.5, 1),
        ["bloom", 9, 12.5],
        ["bar", 4.5, 2, 0.8, 4.5, 4.5],
        ["bar", 4.5, 15.5, 0.8, 4.5, 19],
        ["bloom", 9, 12],
      ]),
      // Puffs that climb: never stop.
      course("Puff Ladder", [
        ["bloom", 5, 12],
        ["puff", 7, 13.5],
        ["cap", 3.5, 2.2, 2.4],
        ["puff", 7, 15],
        ["puff", 7, 16.5],
        ["berries", -12, 11, -2, 14, 2, 7],
        ["drop", 4, 20],
        ["thorn", 4, 4, 1],
        ["bloom", 8, 15],
        ["perch", 0, 8],
        ["puff", 8, 13.5],
        ["bar", -4, 19.5, 0.9, 0, 19.5],
        ["cap", 4, 2.2, 2.4],
        ["puff", 8, 15],
        ["berries", -10, 11, 0, 14, 2, 7],
        ["bloom", 8, 16.5],
        ["drop", 4, 21],
        ["thorn", 4, 4, 1],
        ["bloom", 8, 14],
        ["drop", 4, 6],
        ["puff", 8, 12.5],
        ["cap", 4, 2.2, 2.4],
        ["puff", 8, 13.5],
        flight(8, 4, 9.5),
        ["bloom", 8, 12],
      ]),
      // Drifting, puffing, spinning: the garden in the sky.
      course("Sky Garden", [
        ["bloom", 5, 12],
        flight(9, 5),
        ["drift", 9, 13, 0, 2, 3],
        ["spin", 4.5, 4, 1, 0, 1.5, 2.5],
        ["bloom", 9, 13],
        ["cap", 4.5, 2.2, 2.4],
        ["drop", 4.5, 17.5],
        ["drift", 9, 13.5, 2, 1.5, 3.2],
        ["bar", 4.5, 4, 0.9, 7, 4],
        ["bloom", 9, 13],
        ["perch", 0, 7.5],
        ["thorn", 4.5, 17.5, 1],
        ["puff", 9, 13],
        ["spin", 4, 3.5, 1, 1.5, 0, 2.2],
        ["drop", 4, 7],
        ["bloom", 8, 14],
        ["cap", 4.5, 2.2, 2.4],
        ["drift", 9, 13, 0, 2.5, 2.6],
        ["thorn", 4.5, 4, 1],
        ["bloom", 9, 13],
        ["perch", 0, 7.5],
        ["bar", 4.5, 3.5, 0.9, 7, 3.5],
        ["drop", 4.5, 17.5],
        ["drift", 9, 13.5, 2.2, 0, 3],
        ["spin", 4.5, 4, 1, 0, 1.5, 2.4],
        ["bloom", 9, 12.5],
      ]),
      // The longest glow: all of it, three perches.
      course("The Long Glow", [
        ["bloom", 5, 12],
        flight(9, 5),
        ["bloom", 9, 13],
        ["thorn", 4.5, 4, 1],
        ["puff", 9, 14],
        ["bar", 4.5, 4, 0.9, 7, 4],
        ["bloom", 9, 15],
        ["cap", 4.5, 2.2, 2.4],
        ["drop", 4.5, 18],
        ["drift", 9, 13, 0, 2, 3],
        ["spin", 4.5, 4, 1, 0, 1.5, 2.5],
        ["bloom", 9, 14],
        ["perch", 0, 8],
        ["thorn", 4.5, 18, 1],
        ["drift", 9, 12.5, 2, 1.5, 3.4],
        ["bar", 4.5, 4, 0.9, 7, 4],
        ["bloom", 9, 14],
        ["cap", 4.5, 2.2, 2.4],
        ["puff", 9, 15],
        ["thorn", 4.5, 4, 1],
        ["drop", 4.5, 7],
        ["bloom", 9, 14],
        ["perch", 0, 8],
        ["spin", 4.5, 4, 1, 1.5, 0, 2.3],
        ["drift", 9, 12.5, 2.4, 0, 3],
        ["thorn", 4.5, 18, 1],
        ["bloom", 9, 13],
        ["cap", 4.5, 2.2, 2.4],
        ["puff", 9, 14],
        ["thorn", 4.5, 4, 1],
        ["drop", 4.5, 7.5],
        ["bloom", 9, 13],
        flight(9, 5),
        ["bloom", 9, 12.5],
      ]),
    ],
  },
]

export type LevelRef = {
  /** 0-based across all worlds. */
  readonly index: number
  /** 1-based, for people. */
  readonly number: number
  readonly world: number
  readonly worldData: WorldData
  readonly data: LevelData
}

export const LEVELS_PER_WORLD = 5

export const LEVELS: readonly LevelRef[] = WORLDS.flatMap((worldData, world) =>
  worldData.levels.map((data, i) => {
    const index = world * LEVELS_PER_WORLD + i
    return { index, number: index + 1, world, worldData, data }
  }),
)
