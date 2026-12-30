/**
 * The swarm. Nine archetypes, each separated on THREE axes at once — shape,
 * colour and motion — so a child reads the threat at a glance and a
 * colour-blind child reads it just as fast.
 */

export const BEHAVIOUR = {
  CHASE: 0,
  DART: 1,
  KEEP: 2,
  CHARGE: 3,
  ORBIT: 4,
  SPLIT: 5,
  WARDEN: 6,
  // The arcade's own, from here: see `waters.ts` for who lives where.
  SIDLE: 7,
  WEAVE: 8,
  PASS: 9,
  MINE: 10,
  BLINK: 11,
  THIEF: 12,
  GUARD: 13,
  FLUTTER: 14,
  HOP: 15,
} as const

export type EnemyDef = {
  key: string
  name: string
  hp: number
  speed: number
  radius: number
  /** Contact damage per second while overlapping the player. */
  dps: number
  xp: number
  shape: number
  col: [number, number, number]
  behaviour: number
  /** Minutes into the run before this can spawn. */
  from: number
  /** Relative spawn weight once unlocked. */
  weight: number
  /** Multiplier on the knockback it takes. */
  massInv: number
  spin: number
  elite?: boolean
  /** A guardian's way of fighting: an index into `waters.ts`'s waters. */
  guard?: number
}

import { SHAPE } from "../gfx/renderer.ts"

/** The way of fighting of the one that rolls shut: see `game.ts`, `roll`. */
export const ROLY = 7

export const ENEMIES: EnemyDef[] = [
  {
    key: "drifter", name: "DRIFTER",
    hp: 10, speed: 46, radius: 15, dps: 9, xp: 1,
    shape: SHAPE.CHITIN, col: [0.16, 0.86, 0.98], behaviour: BEHAVIOUR.CHASE,
    from: 0, weight: 100, massInv: 1, spin: 0.4,
  },
  {
    key: "darter", name: "DARTER",
    hp: 7, speed: 104, radius: 11, dps: 7, xp: 1,
    shape: SHAPE.DART, col: [1.0, 0.24, 0.70], behaviour: BEHAVIOUR.DART,
    from: 0.7, weight: 72, massInv: 1.4, spin: 0,
  },
  {
    key: "husk", name: "HUSK",
    hp: 58, speed: 30, radius: 26, dps: 16, xp: 4,
    shape: SHAPE.CHITIN, col: [0.60, 0.34, 1.0], behaviour: BEHAVIOUR.CHASE,
    from: 2.0, weight: 34, massInv: 0.35, spin: 0.18,
  },
  {
    key: "spitter", name: "SPITTER",
    hp: 20, speed: 40, radius: 15, dps: 6, xp: 3,
    shape: SHAPE.RING, col: [0.55, 1.0, 0.34], behaviour: BEHAVIOUR.KEEP,
    from: 3.2, weight: 30, massInv: 1.1, spin: 1.1,
  },
  {
    key: "splitter", name: "SPLITTER",
    hp: 30, speed: 52, radius: 20, dps: 11, xp: 3,
    shape: SHAPE.SHARD, col: [0.86, 1.0, 0.28], behaviour: BEHAVIOUR.SPLIT,
    from: 4.6, weight: 30, massInv: 0.8, spin: 1.9,
  },
  {
    key: "sporeling", name: "SPORE",
    hp: 5, speed: 118, radius: 8, dps: 5, xp: 1,
    shape: SHAPE.DISC, col: [0.74, 1.0, 0.58], behaviour: BEHAVIOUR.CHASE,
    from: 99, weight: 0, massInv: 1.8, spin: 0,
  },
  {
    key: "lancer", name: "LANCER",
    hp: 42, speed: 66, radius: 17, dps: 22, xp: 5,
    shape: SHAPE.SHARD, col: [1.0, 0.42, 0.14], behaviour: BEHAVIOUR.CHARGE,
    from: 6.0, weight: 26, massInv: 0.6, spin: 0,
  },
  {
    key: "leech", name: "LEECH",
    hp: 26, speed: 88, radius: 13, dps: 9, xp: 2,
    shape: SHAPE.GEM, col: [0.30, 1.0, 0.86], behaviour: BEHAVIOUR.ORBIT,
    from: 7.5, weight: 26, massInv: 1.2, spin: 2.4,
  },
  {
    key: "warden", name: "WARDEN",
    hp: 620, speed: 38, radius: 46, dps: 30, xp: 60,
    shape: SHAPE.CHITIN, col: [1.0, 0.80, 0.30], behaviour: BEHAVIOUR.WARDEN,
    from: 99, weight: 0, massInv: 0.08, spin: 0.5, elite: true,
  },

  /* ---- the arcade's: `from` never comes, so Dynawalla's director never draws one ---- */
  arcadeOnly("sidle", 24, 74, 16, 12, 2, [1.0, 0.46, 0.34], BEHAVIOUR.SIDLE, 0.9),
  arcadeOnly("ribbon", 34, 78, 17, 12, 3, [0.42, 0.86, 0.46], BEHAVIOUR.WEAVE, 0.8),
  arcadeOnly("glide", 30, 170, 22, 16, 3, [0.46, 0.62, 1.0], BEHAVIOUR.PASS, 0.4),
  arcadeOnly("prick", 40, 14, 17, 18, 3, [0.70, 0.42, 0.95], BEHAVIOUR.MINE, 0.3),
  arcadeOnly("mimsy", 32, 50, 17, 12, 3, [1.0, 0.56, 0.72], BEHAVIOUR.BLINK, 0.9),
  arcadeOnly("glimmer", 46, 40, 19, 18, 4, [0.36, 0.58, 0.72], BEHAVIOUR.CHARGE, 0.5),
  arcadeOnly("flutter", 22, 96, 16, 9, 2, [0.72, 0.74, 1.0], BEHAVIOUR.FLUTTER, 1.2),
  arcadeOnly("lop", 38, 300, 17, 14, 3, [0.96, 0.90, 0.86], BEHAVIOUR.HOP, 0.6),
  arcadeOnly("snap", 18, 118, 13, 5, 2, [1.0, 0.70, 0.40], BEHAVIOUR.THIEF, 1.3),
  guardian("queen", 0, [0.30, 0.86, 1.0]),
  guardian("captain", 1, [1.0, 0.48, 0.32]),
  // It keeps its distance and never stops throwing, so it is reached less: less life.
  { ...guardian("inkwell", 2, [0.78, 0.50, 1.0]), hp: 170 },
  // Its rings once wore it down as well. They no longer do, so it has less life.
  { ...guardian("bellows", 3, [1.0, 0.72, 0.30]), hp: 160 },
  guardian("sail", 4, [0.62, 0.84, 1.0]),
  guardian("oldlamp", 5, [0.34, 0.66, 0.62]),
  guardian("mooncalf", 6, [0.70, 0.76, 0.88]),
  // Less life than the rest: it can be reached only a third of the time.
  { ...guardian("roly", ROLY, [0.80, 0.62, 0.90]), hp: 60 },
]

function arcadeOnly(
  key: string, hp: number, speed: number, radius: number, dps: number, xp: number,
  col: [number, number, number], behaviour: number, massInv: number,
): EnemyDef {
  return {
    key, name: key.toUpperCase(), hp, speed, radius, dps, xp, shape: SHAPE.CHITIN, col, behaviour,
    from: Number.POSITIVE_INFINITY, weight: 0, massInv, spin: 0,
  }
}

function guardian(key: string, guard: number, col: [number, number, number]): EnemyDef {
  return { ...arcadeOnly(key, 230, 42, 48, 24, 40, col, BEHAVIOUR.GUARD, 0.06), elite: true, guard }
}

export const E_INDEX: Record<string, number> = Object.fromEntries(ENEMIES.map((e, i) => [e.key, i]))

/**
 * The escalation curve. Health and speed climb, but health climbs much faster
 * than speed — a horde that outruns the player at minute 15 is unplayable,
 * a horde that takes four hits instead of one is *the power fantasy working*.
 */
export function hpScale(minutes: number): number {
  return 1 + minutes * 0.42 + minutes * minutes * 0.030
}

export function speedScale(minutes: number): number {
  return Math.min(1.55, 1 + minutes * 0.021)
}

/** Enemies alive the director aims for, at a given minute. */
export function targetPopulation(minutes: number, cap: number): number {
  const t = 26 + minutes * 30 + minutes * minutes * 2.4
  return Math.min(cap, Math.floor(t))
}
