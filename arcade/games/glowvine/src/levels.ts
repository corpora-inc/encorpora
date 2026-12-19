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

// ─── Passages ────────────────────────────────────────────────────────────────
//
// A level is a journey of passages: a calm stretch to find the rhythm, a
// tricky passage, a lily pad to breathe on (and come back to after a fall),
// another passage, and a finish that climbs and glides into the lantern's
// light. The moon drops are detours: off the easy line, high or low, where
// taking one is a choice.

type Opts = { readonly gap?: number; readonly caps?: boolean; readonly berries?: boolean }

/** `n` blooms on the easy line, heights taken in turn from `ys`. */
function calm(n: number, ys: readonly number[] = [12, 12.5], o: Opts = {}): Beat[] {
  const gap = o.gap ?? 8.5
  const out: Beat[] = []
  for (let i = 0; i < n; i++) {
    if (o.berries !== false) out.push(flight(gap))
    if (o.caps) out.push(["cap", gap / 2, 2.4, 2.6])
    out.push(["bloom", gap, ys[i % ys.length] as number])
  }
  return out
}

/** A lily pad mid-gap, then the bloom a hop from it: the place Bobbin comes back to. */
function pad(): Beat[] {
  return [["perch", 4, 7], ["berries", 5, 9.5, 8, 11, 0.6, 3], ["bloom", 9, 12.5]]
}

/** A cap where a bloom would be: the bounce carries Bobbin over. */
function capHop(y = 3, rx = 3): Beat[] {
  return [["cap", 8, y, rx], ["berries", 8, y + 4.5, 8, y + 9.5, 0, 4], ["skip", 16], ["bloom", 0, 12.5]]
}

/** Detour: a moon drop high over the next gap, for a big swing and a late release. */
function dropHigh(gap = 9, y = 16): Beat[] {
  return [["drop", gap / 2, y], ["bloom", gap, 12.5]]
}

/** Detour: a moon drop low in the next gap, over a cap that bounces Bobbin back up. */
function dropLow(gap = 9, y = 4.5): Beat[] {
  return [["drop", gap / 2, y], ["cap", gap / 2, 1.8, 2.4], ["bloom", gap, 12]]
}

/** Detour: a moon drop between two brambles low in the gap: a dip through a narrow way. */
function dropBetween(gap = 10): Beat[] {
  return [["thorn", gap / 2 - 2.6, 4, 0.9], ["thorn", gap / 2 + 2.6, 4, 0.9], ["drop", gap / 2, 5.5], ["cap", gap / 2, 1.6, 2.2], ["bloom", gap, 12.5]]
}

/** Detour: a high branch. A bloom above the line that only a high flight catches, a drop above it, and back down. */
function dropBranch(): Beat[] {
  return [["bloom", 8.5, 12], ["bloom", 3, 17.5], ["drop", 3.5, 20.5], ["berries", 1, 19, 6, 19, 0.8, 3], ["bloom", 6.5, 13]]
}

function puffs(n: number, ys: readonly number[] = [12.5, 13], caps = false): Beat[] {
  const out: Beat[] = []
  for (let i = 0; i < n; i++) {
    out.push(flight(8))
    if (caps) out.push(["cap", 4, 2.2, 2.4])
    out.push(["puff", 8, ys[i % ys.length] as number])
  }
  return out
}

/** Drifting blooms: up and down, side to side, or round. */
function drifts(n: number, ax: number, ay: number, period = 3.2, caps = false): Beat[] {
  const out: Beat[] = []
  for (let i = 0; i < n; i++) {
    out.push(flight(9, 5))
    if (caps) out.push(["cap", 4.5, 2.2, 2.4])
    out.push(["drift", 9, 12.5 + (i % 2) * 0.5, ax, ay, period, (i * 0.37) % 1])
  }
  return out
}

/** Brambles low under each gap: a flight that sags too far pops. */
function brambles(n: number, high = false): Beat[] {
  const out: Beat[] = []
  for (let i = 0; i < n; i++) {
    out.push(["thorn", 4.5, 3.5 + (i % 2) * 0.6, 1])
    if (high && i % 2 === 1) out.push(["thorn", 4.5, 17.5, 1])
    out.push(flight(9, 4, 8.5, 1))
    out.push(["bloom", 9, 12.5 - (i % 2) * 0.5])
  }
  return out
}

/** Thorn gates: a bar from below and a bar from above each gap; fly through between `low` and `high`. */
function gates(n: number, low = 5, high = 18): Beat[] {
  const out: Beat[] = []
  for (let i = 0; i < n; i++) {
    const lift = (i % 2) * 0.5
    out.push(["bar", 4.5, 1.5, 0.8, 4.5, low + lift])
    out.push(["bar", 4.5, high + lift, 0.8, 4.5, 23])
    out.push(flight(9, 4, 9.5, 1))
    out.push(["bloom", 9, 12.5 - lift])
  }
  return out
}

/** Blooms that climb by `step` each (down when negative). */
function stairs(n: number, from: number, step: number, gap = 8): Beat[] {
  const out: Beat[] = []
  for (let i = 1; i <= n; i++) {
    out.push(["berries", 2, from + (i - 1) * step - 3.5, gap - 2, from + i * step - 3.5, 1, 3])
    out.push(["bloom", gap, from + i * step])
  }
  return out
}

/** Bramble balls that move under the line. */
function spinners(n: number): Beat[] {
  const out: Beat[] = []
  for (let i = 0; i < n; i++) {
    out.push(["spin", 4.5, 4, 1, i % 2 === 0 ? 0 : 1.6, i % 2 === 0 ? 1.6 : 0, 2.4 + (i % 3) * 0.2])
    out.push(flight(9, 4, 9, 1))
    out.push(["bloom", 9, 12.5])
  }
  return out
}

/** The finish: up two blooms and a long glide under an arch of berries into the lantern's light. */
function finale(top = 15): Beat[] {
  return [["bloom", 8.5, top - 2], ["bloom", 8.5, top], ["berries", 3, top - 2, 11, top - 4, 2, 7]]
}

const FINISH_GAP = 12

export const WORLDS: readonly WorldData[] = [
  {
    id: "meadow",
    name: "Dusk Meadow",
    look: "meadow",
    levels: [
      // Hold, swing, let go, fly, hold again. A cap under every gap: a miss bounces back up.
      course(
        "First Swing",
        [
          ...calm(6, [12, 12.5], { caps: true }),
          ...dropHigh(9, 15.5),
          ["cap", -4.5, 2.4, 2.6],
          ...calm(3, [12.5, 12], { caps: true }),
          ...pad(),
          ...calm(4, [12, 12.5, 13], { caps: true }),
          ...dropLow(9, 5),
          ...calm(4, [12.5, 12], { caps: true }),
          ...calm(4, [12.5, 13, 12], { caps: true }),
          ...pad(),
          ...calm(3, [12, 12.5], { caps: true }),
          ...calm(2, [12.5, 12]),
          ...pad(),
          ...calm(3, [12, 12.5], { caps: true }),
          ...dropHigh(9, 16),
          ["cap", -4.5, 2.4, 2.6],
          ...calm(2, [12.5]),
          ...finale(14),
        ],
        FINISH_GAP,
      ),
      // Caps carry Bobbin where no bloom does.
      course(
        "Bouncy Caps",
        [
          ...calm(4, [12, 12.5], { caps: true }),
          ...capHop(),
          ...calm(2),
          ...capHop(3.4),
          ...dropHigh(9, 15.5),
          ...pad(),
          ...calm(3, [12.5, 13]),
          ...capHop(2.8),
          ...capHop(3.2),
          ...dropLow(9, 5),
          ...pad(),
          ...capHop(3.4),
          ...calm(3, [12.5, 12], { caps: true }),
          ...capHop(2.8),
          ...pad(),
          ...calm(2, [12, 12.5], { caps: true }),
          ...capHop(3),
          ...calm(2),
          ["drop", -12, 16],
          ...calm(2, [12.5, 12], { caps: true }),
          ...finale(14),
        ],
        FINISH_GAP,
      ),
      // Further apart: let go on the rise and fly.
      course(
        "Long Reach",
        [
          ...calm(4, [12, 13], { gap: 9 }),
          ...calm(3, [12.5, 13.5], { gap: 10 }),
          ...dropHigh(10, 16.5),
          ...pad(),
          ...calm(3, [13, 12], { gap: 10, caps: true }),
          ...calm(3, [12.5, 13.5], { gap: 10.5 }),
          ...dropLow(10, 4.5),
          ...pad(),
          ...calm(4, [12.5, 13.5, 12.5, 13], { gap: 10.5 }),
          ...calm(2, [12, 13], { gap: 9 }),
          ...pad(),
          ...calm(4, [12, 13], { gap: 10 }),
          ...dropBranch(),
          ...calm(2, [12.5], { gap: 10 }),
          ...finale(15),
        ],
        FINISH_GAP,
      ),
      // Up and down: dip for the low berries, climb for the moon drops.
      course(
        "Berry Hills",
        [
          ...calm(3),
          ...stairs(3, 12, 1.2),
          ...dropHigh(9, 19),
          ...stairs(3, 12.5, -0.6),
          ["berries", 2, 6, 7, 6, -0.8, 5],
          ...calm(2, [11.5, 12]),
          ...pad(),
          ...stairs(3, 12.5, 1.3),
          ...stairs(3, 16.4, -1.3),
          ...dropLow(9, 4.5),
          ...pad(),
          ...stairs(3, 12, 1.4),
          ...stairs(3, 16.2, -1.4),
          ...calm(2, [12, 13]),
          ...pad(),
          ...calm(3, [12, 14, 12]),
          ...dropBranch(),
          ...stairs(2, 13, -0.5),
          ...finale(15),
        ],
        FINISH_GAP,
      ),
      // A puff holds for a moment, then blows away: catch, swing, let go.
      course(
        "Puff Puffs",
        [
          ...calm(3),
          ...puffs(3, [12.5, 13], true),
          ...calm(1),
          ...dropHigh(9, 16),
          ...pad(),
          ...puffs(4, [12.5, 13, 12.5, 13.5]),
          ...calm(1),
          ...dropLow(9, 5),
          ...pad(),
          ...puffs(3, [13, 12.5, 13.5], true),
          ...calm(2),
          ...puffs(2, [13, 12.5]),
          ...pad(),
          ...calm(1),
          ...puffs(3, [13, 12.5]),
          ...dropBranch(),
          ...puffs(2, [12.5]),
          ...finale(14),
        ],
        FINISH_GAP,
      ),
    ],
  },
  {
    id: "falls",
    name: "Lantern Falls",
    look: "falls",
    levels: [
      // Blooms that drift: catch them where they are.
      course(
        "Drifting Lights",
        [
          ...calm(3),
          ...drifts(3, 0, 2, 3, true),
          ...calm(1),
          ...dropHigh(9, 16),
          ...pad(),
          ...drifts(3, 2.5, 0, 3.5),
          ...calm(1),
          ...dropLow(9, 5),
          ...pad(),
          ...drifts(3, 2, 0, 3.4, true),
          ...calm(1),
          ...drifts(3, 0, 2, 2.8),
          ...pad(),
          ...drifts(4, 0, 2.5, 3.2),
          ...dropBranch(),
          ...drifts(2, 2, 0, 3),
          ...finale(14.5),
        ],
        FINISH_GAP,
      ),
      // Brambles under the low line: swing high.
      course(
        "Bramble Ball",
        [
          ...calm(3, [12, 12.5], { caps: true }),
          ...brambles(4),
          ...dropBetween(),
          ...pad(),
          ...calm(2),
          ...brambles(4, true),
          ...dropHigh(9, 15.5),
          ...pad(),
          ...brambles(3),
          ...capHop(3),
          ...brambles(3, true),
          ...pad(),
          ...brambles(3),
          ...calm(1),
          ...dropBetween(),
          ...brambles(2, true),
          ...finale(14),
        ],
        FINISH_GAP,
      ),
      // Blooms going round: catch one on its way up.
      course(
        "Round and Round",
        [
          ...calm(3),
          ...drifts(3, 1.8, 1.8, 3.2, true),
          ...dropHigh(9, 15.5),
          ...pad(),
          ...drifts(4, 2.2, 1.6, 3.6),
          ...brambles(2),
          ...dropLow(9, 5),
          ...pad(),
          ...drifts(3, 2, 2, 3.4),
          ...brambles(2),
          ...drifts(2, 1.8, 1.8, 3),
          ...pad(),
          ...drifts(3, 2, 2, 3),
          ...dropBranch(),
          ...drifts(2, 1.8, 1.8, 3.4),
          ...finale(14.5),
        ],
        FINISH_GAP,
      ),
      // Everything so far, in the hush of the falls.
      course(
        "Hush Falls",
        [
          ...calm(2),
          ...puffs(2, [13, 12.5]),
          ...brambles(2),
          ...drifts(2, 0, 2, 3),
          ...dropBetween(),
          ...pad(),
          ...capHop(3),
          ...puffs(2, [12.5, 13]),
          ...drifts(2, 2, 0, 3),
          ...brambles(2, true),
          ...dropHigh(9, 15.5),
          ...pad(),
          ...drifts(2, 2, 1.5, 3.2),
          ...puffs(2, [13, 12.5]),
          ...brambles(2),
          ...pad(),
          ...calm(1),
          ...stairs(3, 12.5, 1),
          ...dropBranch(),
          ...brambles(2),
          ...puffs(2, [12.5]),
          ...finale(14.5),
        ],
        FINISH_GAP,
      ),
      // The long run home, three pads on the way.
      course(
        "Lantern Run",
        [
          ...calm(3, [12, 13], { gap: 9 }),
          ...brambles(3),
          ...drifts(2, 0, 2, 2.8),
          ...dropHigh(9, 16),
          ...pad(),
          ...puffs(3, [12.5, 13]),
          ...brambles(2, true),
          ...dropBetween(),
          ...pad(),
          ...drifts(3, 2, 1.5, 3),
          ...capHop(3),
          ...brambles(2),
          ...pad(),
          ...brambles(2),
          ...drifts(2, 0, 2.2, 3),
          ...puffs(2, [13, 12.5]),
          ...pad(),
          ...calm(2, [12.5, 13.5], { gap: 10 }),
          ...dropBranch(),
          ...puffs(2, [12.5]),
          ...finale(15),
        ],
        FINISH_GAP,
      ),
    ],
  },
  {
    id: "peaks",
    name: "Starfall Peaks",
    look: "peaks",
    levels: [
      // Stairs up into the stars, thorny bars below.
      course(
        "Starlight Steps",
        [
          ...calm(2),
          ...stairs(4, 12, 1),
          ["bar", -12, 4, 0.9, 0, 4],
          ...dropHigh(9, 19.5),
          ...stairs(4, 13, -0.5),
          ...pad(),
          ...stairs(4, 12.5, 1.1),
          ["bar", -14, 4, 0.9, 0, 4],
          ...stairs(4, 16.9, -1.1),
          ...dropLow(9, 4.5),
          ...pad(),
          ...stairs(3, 12.5, 1.3),
          ...stairs(3, 16.4, -1.3),
          ...calm(2),
          ...pad(),
          ...stairs(3, 12, 1.2),
          ...dropBranch(),
          ...stairs(2, 13, 0.8),
          ...finale(16),
        ],
        FINISH_GAP,
      ),
      // Gates of thorns, top and bottom: fly through the middle.
      course(
        "Thorn Gate",
        [
          ...calm(3),
          ...gates(3, 4.5, 18.5),
          ...calm(1),
          ...dropHigh(9, 15),
          ...pad(),
          ...gates(4, 5, 18),
          ...dropBetween(),
          ...pad(),
          ...gates(3, 5, 18),
          ...calm(2),
          ...gates(2, 5, 18.5),
          ...pad(),
          ...calm(1),
          ...gates(2, 4.5, 18.5),
          ["drop", -4.5, 13.5],
          ...calm(1),
          ...gates(2, 4.5, 18.5),
          ...finale(14),
        ],
        FINISH_GAP,
      ),
      // Puffs that climb: never stop.
      course(
        "Puff Ladder",
        [
          ...calm(2),
          ...puffs(2, [13, 14.5], true),
          ...puffs(2, [16, 14.5]),
          ["drop", -4, 19.5],
          ...calm(2, [13, 12.5]),
          ...pad(),
          ...puffs(4, [13.5, 15, 16.5, 15]),
          ...brambles(2),
          ...dropLow(9, 5),
          ...pad(),
          ...puffs(4, [13, 14.5, 16, 14.5]),
          ...calm(2, [13, 12.5]),
          ...pad(),
          ...puffs(3, [13, 14.5, 13]),
          ...dropBranch(),
          ...puffs(3, [13, 14, 13]),
          ...finale(15),
        ],
        FINISH_GAP,
      ),
      // Drifting, puffing, spinning: the garden in the sky.
      course(
        "Sky Garden",
        [
          ...calm(2),
          ...spinners(2),
          ...drifts(2, 0, 2, 3),
          ...dropHigh(9, 17),
          ...pad(),
          ...puffs(2, [13, 13.5]),
          ...spinners(3),
          ...drifts(2, 2, 1.5, 3.2),
          ...dropBetween(),
          ...pad(),
          ...spinners(2),
          ...puffs(2, [13, 13.5]),
          ...drifts(2, 0, 2.2, 3),
          ...pad(),
          ...gates(2, 5.5, 17.5),
          ...drifts(2, 2.2, 0, 3),
          ...spinners(2),
          ...dropBranch(),
          ...puffs(2, [13]),
          ...finale(15),
        ],
        FINISH_GAP,
      ),
      // The longest glow: everything, three pads.
      course(
        "The Long Glow",
        [
          ...calm(3, [12, 13], { gap: 9 }),
          ...brambles(2),
          ...puffs(2, [13, 14]),
          ...dropHigh(9, 17),
          ...pad(),
          ...drifts(3, 2, 1.5, 3.4),
          ...spinners(2),
          ...gates(2, 5.5, 17.5),
          ...pad(),
          ...stairs(3, 12.5, 1.2),
          ...stairs(3, 16.1, -1.2),
          ...dropBetween(),
          ...pad(),
          ...spinners(2),
          ...drifts(2, 2, 0, 3),
          ...gates(2, 5.5, 18),
          ...pad(),
          ...puffs(3, [13, 14, 13]),
          ...brambles(2, true),
          ...dropBranch(),
          ...drifts(2, 0, 2, 3),
          ...finale(16),
        ],
        FINISH_GAP,
      ),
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
