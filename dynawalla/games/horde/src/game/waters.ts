/**
 * The arcade's sea: seven waters, each with its own creatures, its own way of
 * behaving and a guardian; and the order a child meets them in.
 *
 * A dive goes to one water at one depth. Its guardian comes partway through;
 * send it home and that depth is cleared, and the dive goes on for as long as
 * the light lasts. Waters open as depths are cleared, and every water has
 * always one more depth, tougher than the last.
 */

export type Rule = "calm" | "current" | "treasure" | "vents" | "ice" | "dark" | "breath"

export type Cast = { readonly key: string; readonly from: number; readonly weight: number }

export type Water = {
  readonly id: string
  readonly name: string
  /** One short line, the first time. */
  readonly line: string
  readonly rule: Rule
  readonly cast: readonly Cast[]
  readonly guardian: string
  /** The water, the light in it, and what grows on its floor: 0 to 1 each. */
  readonly deep: readonly [number, number, number]
  readonly glow: readonly [number, number, number]
}

const c = (key: string, from: number, weight: number): Cast => ({ key, from, weight })

export const WATERS: readonly Water[] = [
  {
    id: "reef", name: "SUNNY REEF", line: "Wake them with your light", rule: "calm", guardian: "queen",
    cast: [c("drifter", 0, 100), c("darter", 0.5, 60), c("husk", 1.5, 26), c("splitter", 2.6, 24), c("snap", 1.1, 16)],
    deep: [0.030, 0.190, 0.260], glow: [0.16, 0.52, 0.50],
  },
  {
    id: "kelp", name: "KELP WOOD", line: "The current carries you", rule: "current", guardian: "captain",
    cast: [c("drifter", 0, 40), c("sidle", 0, 80), c("ribbon", 0.8, 50), c("darter", 1.6, 40), c("splitter", 2.4, 26)],
    deep: [0.024, 0.130, 0.092], glow: [0.20, 0.50, 0.18],
  },
  {
    id: "wreck", name: "LOST SHIP", line: "Treasure lies in the sand", rule: "treasure", guardian: "inkwell",
    cast: [c("darter", 0, 70), c("mimsy", 0, 50), c("spitter", 0.9, 30), c("snap", 0.5, 34), c("sidle", 1.6, 40), c("leech", 2.6, 26)],
    deep: [0.052, 0.050, 0.088], glow: [0.40, 0.28, 0.16],
  },
  {
    id: "vents", name: "WARM VENTS", line: "Keep off the glowing rings", rule: "vents", guardian: "bellows",
    cast: [c("drifter", 0, 60), c("husk", 0, 50), c("prick", 0.4, 26), c("lancer", 1.4, 22), c("ribbon", 1.0, 40), c("spitter", 2.2, 24)],
    deep: [0.090, 0.032, 0.040], glow: [0.55, 0.20, 0.08],
  },
  {
    id: "ice", name: "UNDER THE ICE", line: "Everything slides here", rule: "ice", guardian: "sail",
    cast: [c("glide", 0, 40), c("drifter", 0, 60), c("leech", 0.6, 40), c("lancer", 1.8, 24), c("sidle", 1.0, 30), c("snap", 1.4, 22)],
    deep: [0.070, 0.170, 0.270], glow: [0.44, 0.62, 0.74],
  },
  {
    id: "trench", name: "THE QUIET DEEP", line: "Only your light shows the way", rule: "dark", guardian: "oldlamp",
    cast: [c("glimmer", 0, 46), c("mimsy", 0, 50), c("drifter", 0, 50), c("glide", 1.0, 26), c("prick", 0.8, 22), c("spitter", 1.8, 26)],
    deep: [0.014, 0.018, 0.055], glow: [0.14, 0.16, 0.44],
  },
  {
    id: "moon", name: "MOON POOL", line: "The water breathes in, and out", rule: "breath", guardian: "mooncalf",
    cast: [c("flutter", 0, 70), c("lop", 0, 56), c("leech", 0.8, 28), c("glide", 1.2, 24), c("mimsy", 1.8, 24)],
    deep: [0.105, 0.085, 0.190], glow: [0.62, 0.58, 0.80],
  },
]

/** The kinds that swarm, and those that guard: the pages of the book. */
export const KINDS: readonly { readonly key: string; readonly name: string; readonly many: string; readonly manner: string; readonly guards?: true }[] = [
  { key: "drifter", name: "BOBBLE", many: "BOBBLES", manner: "Bobs along. Would follow anyone." },
  { key: "darter", name: "ZIP", many: "ZIPS", manner: "Stops, thinks, zips." },
  { key: "husk", name: "PUFFLE", many: "PUFFLES", manner: "Slow, round and very sure." },
  { key: "splitter", name: "SPRIG", many: "SPRIGS", manner: "Wake one and three look up." },
  { key: "sporeling", name: "TWIGLET", many: "TWIGLETS", manner: "Small. In a hurry about it." },
  { key: "snap", name: "SNAP", many: "SNAPS", manner: "Takes your gems and runs. Has them all still." },
  { key: "sidle", name: "SIDLE", many: "SIDLES", manner: "Never comes straight at you." },
  { key: "ribbon", name: "RIBBON", many: "RIBBONS", manner: "Swims in curls. Likes the long way." },
  { key: "mimsy", name: "MIMSY", many: "MIMSIES", manner: "Now here. Now nearer." },
  { key: "spitter", name: "INKLE", many: "INKLES", manner: "Keeps away, and blows ink." },
  { key: "leech", name: "WHORL", many: "WHORLS", manner: "Goes round and round you." },
  { key: "prick", name: "PRICK", many: "PRICKS", manner: "Sits still. Loses its spines when woken." },
  { key: "lancer", name: "SKEWER", many: "SKEWERS", manner: "Lines up, then cannot stop." },
  { key: "glide", name: "GLIDE", many: "GLIDES", manner: "Only passing through." },
  { key: "glimmer", name: "GLIMMER", many: "GLIMMERS", manner: "A small lamp. Then a large mouth." },
  { key: "flutter", name: "FLUTTER", many: "FLUTTERS", manner: "Wings, and no plan at all." },
  { key: "lop", name: "LOP", many: "LOPS", manner: "Sits. Sits. Leaps." },
  { key: "queen", name: "QUEEN BOBBLE", many: "QUEEN BOBBLES", manner: "Brings the whole family.", guards: true },
  { key: "captain", name: "CAPTAIN SIDLE", many: "CAPTAIN SIDLES", manner: "Charges. Sideways.", guards: true },
  { key: "inkwell", name: "INKWELL", many: "INKWELLS", manner: "Throws ink in every direction.", guards: true },
  { key: "bellows", name: "BELLOWS", many: "BELLOWS", manner: "Breathes in. Give it room.", guards: true },
  { key: "sail", name: "THE GREAT SAIL", many: "GREAT SAILS", manner: "Crosses the whole sea at once.", guards: true },
  { key: "oldlamp", name: "OLD LAMP", many: "OLD LAMPS", manner: "Older than the dark. Still curious.", guards: true },
  { key: "mooncalf", name: "MOONCALF", many: "MOONCALVES", manner: "One long breath, and you are nearer.", guards: true },
  { key: "roly", name: "OLD ROLY", many: "OLD ROLIES", manner: "Rolls up tight. Always gets dizzy.", guards: true },
]

export const kindOf = (key: string) => KINDS.find((k) => k.key === key)

export type Stage = { readonly water: number; readonly depth: number }

/** Who guards a dive: the water's own, and at every other depth from the fifth, OLD ROLY. */
export const guardianOf = (stage: Stage): string => (stage.depth >= 5 && stage.depth % 2 === 1 ? "roly" : (WATERS[stage.water] ?? WATERS[0]!).guardian)

/** Depths cleared before each water opens. The last is a long way out: something for a child who stays. */
const OPENS = [0, 1, 3, 6, 10, 15, 30]
export const opensAt = (water: number): number => OPENS[water] ?? Number.POSITIVE_INFINITY

export const clearsOf = (cleared: readonly number[]): number => cleared.reduce((a, n) => a + n, 0)

export const isOpen = (cleared: readonly number[], water: number): boolean => clearsOf(cleared) >= opensAt(water)

/**
 * The dive to offer next: the newest water first, then one depth more in each
 * of the others, so places take turns and nobody is sent down one hole.
 * `tries` is how many dives in a row cleared nothing: after every two, the
 * offer moves on to another water, and comes back round in time.
 */
export function nextStage(cleared: readonly number[], tries = 0): Stage {
  const order: number[] = []
  for (let round = 0; round < 1200 && order.length < WATERS.length; round++) {
    for (let water = Math.min(round, WATERS.length - 1); water >= 0; water--) {
      if (!order.includes(water) && isOpen(cleared, water) && (cleared[water] ?? 0) < round - water + 1) order.push(water)
    }
  }
  const water = order[Math.floor(tries / 2) % Math.max(1, order.length)] ?? 0
  return { water, depth: (cleared[water] ?? 0) + 1 }
}

/** How much more there is of everything at a depth. The first is 1 throughout. */
export function toughness(depth: number, water: number): { readonly hp: number; readonly harm: number; readonly crowd: number; readonly guard: number } {
  const d = depth - 1
  return { hp: 1 + 0.17 * d + 0.05 * water, harm: 1 + 0.09 * d, crowd: Math.min(1.8, 1 + 0.06 * d), guard: 1 + 0.32 * d + 0.12 * water }
}

/* ------------------------------------------------------------ what a water does */

export type Vent = { x: number; y: number; t: number; readonly r: number }
export const VENT_WARN = 1.3

export type WaterEvent =
  | { readonly kind: "vent"; readonly x: number; readonly y: number; readonly r: number }
  | { readonly kind: "treasure"; readonly x: number; readonly y: number }
  | { readonly kind: "turn" }

/** One dive's water, moving. Pure: `game.ts` draws it and carries out what it says. */
export class Tides {
  readonly rule: Rule
  readonly depth: number
  /** The current, world units a second. */
  cx = 0
  cy = 0
  readonly vents: Vent[] = []
  /** The pool's breath: 1 drawing everything in to the diver, -1 sending it away. */
  breath = 0
  private lung = 0
  chest: { x: number; y: number } | null = null
  private angle: number
  private next = 4
  private readonly rng: () => number

  constructor(rule: Rule, depth: number, rng: () => number) {
    this.rule = rule
    this.depth = depth
    this.rng = rng
    this.angle = rng() * Math.PI * 2
  }

  /** How quickly the diver answers: 1 everywhere but on the ice. */
  get grip(): number {
    return this.rule === "ice" ? 0.3 : 1
  }

  update(dt: number, x: number, y: number): WaterEvent[] {
    const out: WaterEvent[] = []
    this.next -= dt
    if (this.rule === "current") {
      if (this.next <= 0) {
        this.next = 7 + this.rng() * 3
        this.angle += 1.2 + this.rng() * 2.2
        out.push({ kind: "turn" })
      }
      const speed = Math.min(105, 58 + this.depth * 6)
      const k = Math.min(1, dt * 1.1)
      this.cx += (Math.cos(this.angle) * speed - this.cx) * k
      this.cy += (Math.sin(this.angle) * speed - this.cy) * k
    } else if (this.rule === "vents") {
      if (this.next <= 0) {
        this.next = Math.max(2.4, 4.6 - this.depth * 0.25)
        for (let i = 0; i < 2 + Math.min(3, this.depth >> 1); i++) {
          const a = this.rng() * Math.PI * 2
          const d = 40 + this.rng() * 230
          this.vents.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, t: VENT_WARN + i * 0.18, r: 78 })
        }
      }
    } else if (this.rule === "breath") {
      const was = this.breath
      this.lung += dt
      this.breath = Math.sin((this.lung * Math.PI * 2) / 10)
      if (was <= 0 && this.breath > 0) out.push({ kind: "turn" })
    } else if (this.rule === "treasure") {
      if (this.chest === null && this.next <= 0) {
        const a = this.rng() * Math.PI * 2
        const d = 250 + this.rng() * 120
        this.chest = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }
      }
      if (this.chest && Math.hypot(this.chest.x - x, this.chest.y - y) < 44) {
        out.push({ kind: "treasure", x: this.chest.x, y: this.chest.y })
        this.chest = null
        this.next = 16 + this.rng() * 8
      }
    }
    // Rings on the floor, the water's own and a guardian's, wherever they are.
    for (let i = this.vents.length - 1; i >= 0; i--) {
      const v = this.vents[i] as Vent
      v.t -= dt
      if (v.t > 0) continue
      this.vents.splice(i, 1)
      out.push({ kind: "vent", x: v.x, y: v.y, r: v.r })
    }
    return out
  }
}
