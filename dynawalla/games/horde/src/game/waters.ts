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
  /** Once it has been cleared `CHANGES_AT` deep, it has this way as well, and says so. */
  readonly also: Rule
  readonly changes: string
  readonly cast: readonly Cast[]
  readonly guardian: string
  /** How hard its creatures press; 1 if left out. The vents have rings to keep off as well. */
  readonly press?: number
  /** The water, the light in it, and what grows on its floor: 0 to 1 each. */
  readonly deep: readonly [number, number, number]
  readonly glow: readonly [number, number, number]
}

/** A water a child knows well changes: past this depth it has a second way of its own. */
export const CHANGES_AT = 4

const c = (key: string, from: number, weight: number): Cast => ({ key, from, weight })

export const WATERS: readonly Water[] = [
  {
    id: "reef", name: "SUNNY REEF", line: "Wake them with your light", rule: "calm", also: "current", changes: "SUNNY REEF HAS A CURRENT NOW", guardian: "queen",
    cast: [c("drifter", 0, 100), c("darter", 0.5, 60), c("husk", 1.5, 26), c("splitter", 2.6, 24), c("snap", 1.1, 16)],
    deep: [0.030, 0.190, 0.260], glow: [0.16, 0.52, 0.50],
  },
  {
    id: "kelp", name: "KELP WOOD", line: "The current carries you", rule: "current", also: "treasure", changes: "TREASURE IN THE KELP WOOD NOW", guardian: "captain",
    cast: [c("drifter", 0, 40), c("sidle", 0, 80), c("ribbon", 0.8, 50), c("darter", 1.6, 40), c("splitter", 2.4, 26)],
    deep: [0.024, 0.130, 0.092], glow: [0.20, 0.50, 0.18],
  },
  {
    id: "wreck", name: "LOST SHIP", line: "Treasure lies in the sand", rule: "treasure", also: "breath", changes: "THE LOST SHIP BREATHES NOW", guardian: "inkwell",
    cast: [c("darter", 0, 70), c("mimsy", 0, 50), c("spitter", 0.9, 30), c("snap", 0.5, 34), c("sidle", 1.6, 40), c("leech", 2.6, 26)],
    deep: [0.052, 0.050, 0.088], glow: [0.40, 0.28, 0.16],
  },
  {
    id: "vents", name: "WARM VENTS", line: "Keep off the glowing rings", rule: "vents", also: "treasure", changes: "TREASURE BY THE WARM VENTS NOW", guardian: "bellows", press: 0.7,
    cast: [c("drifter", 0, 60), c("husk", 0, 50), c("prick", 0.4, 26), c("lancer", 1.4, 22), c("ribbon", 1.0, 40), c("spitter", 2.2, 24)],
    deep: [0.090, 0.032, 0.040], glow: [0.55, 0.20, 0.08],
  },
  {
    id: "ice", name: "UNDER THE ICE", line: "Everything slides here", rule: "ice", also: "current", changes: "A CURRENT UNDER THE ICE NOW", guardian: "sail",
    cast: [c("glide", 0, 40), c("drifter", 0, 60), c("leech", 0.6, 40), c("lancer", 1.8, 24), c("sidle", 1.0, 30), c("snap", 1.4, 22)],
    deep: [0.070, 0.170, 0.270], glow: [0.44, 0.62, 0.74],
  },
  {
    id: "trench", name: "THE QUIET DEEP", line: "Only your light shows the way", rule: "dark", also: "breath", changes: "THE QUIET DEEP BREATHES NOW", guardian: "oldlamp",
    cast: [c("glimmer", 0, 46), c("mimsy", 0, 50), c("drifter", 0, 50), c("glide", 1.0, 26), c("prick", 0.8, 22), c("spitter", 1.8, 26)],
    deep: [0.014, 0.018, 0.055], glow: [0.14, 0.16, 0.44],
  },
  {
    id: "moon", name: "MOON POOL", line: "The water breathes in, and out", rule: "breath", also: "vents", changes: "RINGS RISE IN THE MOON POOL NOW", guardian: "mooncalf",
    cast: [c("flutter", 0, 70), c("lop", 0, 56), c("leech", 0.8, 28), c("glide", 1.2, 24), c("mimsy", 1.8, 24)],
    deep: [0.105, 0.085, 0.190], glow: [0.62, 0.58, 0.80],
  },
]

/** The kinds that swarm, and those that guard: the pages of the book. */
export const KINDS: readonly { readonly key: string; readonly name: string; readonly many: string; readonly manner: string; readonly guards?: true }[] = [
  { key: "drifter", name: "BOBBLE", many: "BOBBLES", manner: "Bobs along. Would follow anyone." },
  { key: "darter", name: "ZIP", many: "ZIPS", manner: "Stops, thinks, zips." },
  { key: "husk", name: "PUFFER", many: "PUFFERS", manner: "Slow, round and very sure." },
  { key: "splitter", name: "SPRIG", many: "SPRIGS", manner: "Wake one and three look up." },
  { key: "sporeling", name: "SPRIGLET", many: "SPRIGLETS", manner: "Small. In a hurry about it." },
  { key: "snap", name: "SNAP", many: "SNAPS", manner: "Takes your gems and runs. Has them all still." },
  { key: "sidle", name: "SIDLE", many: "SIDLES", manner: "Never comes straight at you." },
  { key: "ribbon", name: "RIBBON", many: "RIBBONS", manner: "Swims in curls. Likes the long way." },
  { key: "mimsy", name: "BLINK", many: "BLINKS", manner: "Now here. Now nearer." },
  { key: "spitter", name: "INKLE", many: "INKLES", manner: "Keeps away, and blows ink." },
  { key: "leech", name: "TWIRL", many: "TWIRLS", manner: "Goes round and round you." },
  // The key is in children's saves, and is never shown.
  { key: "prick", name: "PINCUSHION", many: "PINCUSHIONS", manner: "Sits still. Loses its spines when woken." },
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
 * `tries` is how many dives in a row did not clear each water: after every two
 * it waits behind the others, longer each time, and then comes round again.
 */
export function nextStage(cleared: readonly number[], tries: readonly number[] = []): Stage {
  let water = 0
  let least = Number.POSITIVE_INFINITY
  WATERS.forEach((_, i) => {
    if (!isOpen(cleared, i)) return
    const lost = Math.floor((tries[i] ?? 0) / 2)
    const turn = i + (cleared[i] ?? 0) + (lost * (lost + 1)) / 2
    // Of two whose turn it is, the newer.
    if (turn > least) return
    least = turn
    water = i
  })
  return { water, depth: (cleared[water] ?? 0) + 1 }
}

type Light = readonly [number, number, number]
export type Hour = { readonly says: string; readonly deep: Light; readonly glow: Light }

/** Depths cleared in a water before each of its other hours: a place known by day is met again in another light. */
export const HOURS_AT = [7, 10, 13, 16, 19] as const
const SUNSET = { deep: [0.148, 0.058, 0.108], glow: [0.98, 0.50, 0.28] } as const
const NIGHT = { deep: [0.018, 0.028, 0.088], glow: [0.24, 0.34, 0.80] } as const
const DAWN = { deep: [0.074, 0.062, 0.122], glow: [0.74, 0.56, 0.74] } as const
const GREEN = { deep: [0.010, 0.060, 0.054], glow: [0.14, 0.66, 0.42] } as const
const GOLD = { deep: [0.120, 0.080, 0.030], glow: [0.95, 0.72, 0.25] } as const
const SILVER = { deep: [0.070, 0.086, 0.104], glow: [0.76, 0.86, 0.95] } as const
const VIOLET = { deep: [0.066, 0.026, 0.120], glow: [0.66, 0.34, 0.92] } as const
const hour = (says: string, light: { readonly deep: Light; readonly glow: Light }): Hour => ({ says, ...light })
export const HOURS: readonly (readonly Hour[])[] = [
  [hour("SUNNY REEF AT SUNSET", SUNSET), hour("SUNNY REEF BY NIGHT", NIGHT), hour("SUNNY REEF AT DAWN", DAWN), hour("SUNNY REEF ALL GOLD", GOLD), hour("SUNNY REEF IN VIOLET", VIOLET)],
  [hour("KELP WOOD AT DAWN", DAWN), hour("KELP WOOD BY NIGHT", NIGHT), hour("KELP WOOD ALL GOLD", GOLD), hour("KELP WOOD AT SUNSET", SUNSET), hour("KELP WOOD IN SILVER", SILVER)],
  [hour("LOST SHIP AT SUNSET", SUNSET), hour("LOST SHIP IN A GREEN GLOW", GREEN), hour("LOST SHIP IN SILVER", SILVER), hour("LOST SHIP BY NIGHT", NIGHT), hour("LOST SHIP ALL GOLD", GOLD)],
  [hour("WARM VENTS AT DAWN", DAWN), hour("WARM VENTS BY NIGHT", NIGHT), hour("WARM VENTS IN A GREEN GLOW", GREEN), hour("WARM VENTS IN VIOLET", VIOLET), hour("WARM VENTS IN SILVER", SILVER)],
  [hour("SUNSET OVER THE ICE", SUNSET), hour("GREEN LIGHTS OVER THE ICE", GREEN), hour("NIGHT OVER THE ICE", NIGHT), hour("VIOLET LIGHTS OVER THE ICE", VIOLET), hour("GOLD LIGHT ON THE ICE", GOLD)],
  [hour("A GREEN GLOW IN THE DEEP", GREEN), hour("A RED GLOW IN THE DEEP", SUNSET), hour("A SILVER GLOW IN THE DEEP", SILVER), hour("A GOLDEN GLOW IN THE DEEP", GOLD), hour("A VIOLET GLOW IN THE DEEP", VIOLET)],
  [hour("MOON POOL AT SUNSET", SUNSET), hour("MOON POOL IN A GREEN GLOW", GREEN), hour("MOON POOL ALL GOLD", GOLD), hour("MOON POOL BY NIGHT", NIGHT), hour("MOON POOL IN VIOLET", VIOLET)],
]

/** The light in a water at a depth: its own, and in turn with it every other hour it has shown. The newest is seen at once. */
export function lightAt(water: number, depth: number): { readonly deep: Light; readonly glow: Light } {
  const own = WATERS[water] ?? (WATERS[0] as Water)
  const hours = HOURS[water] ?? HOURS[0]!
  const shown = HOURS_AT.filter((at) => depth > at).length
  if (shown === 0) return own
  const since = depth - (HOURS_AT[shown - 1] as number) - 1
  const k = since % (shown + 1)
  return k === shown ? own : (hours[shown - 1 - k] as Hour)
}

/** How many of a water's changes a child has reached: its second way, then each other hour. */
export const waysOf = (depth: number): number => [CHANGES_AT, ...HOURS_AT].filter((at) => depth >= at).length
/** What the nth of them is called. */
export const wayOf = (water: number, n: number): string => (n <= 1 ? (WATERS[water]?.changes ?? "") : (HOURS[water]?.[n - 2]?.says ?? ""))

/**
 * A save from when one count of tries served the whole sea: the same water is
 * offered next as that game would have offered.
 */
export function triesFrom(cleared: readonly number[], tries: number): number[] {
  const open = WATERS.map((_, i) => i).filter((i) => isOpen(cleared, i)).sort((a, b) => (cleared[a] ?? 0) + a - (cleared[b] ?? 0) - b || b - a)
  const next = open[Math.floor(tries / 2) % Math.max(1, open.length)] ?? 0
  const each = WATERS.map(() => 0)
  for (let k = 0; k < 400; k++) {
    const at = nextStage(cleared, each).water
    if (at === next) break
    each[at] = (each[at] ?? 0) + 2
  }
  each[next] = (each[next] ?? 0) + (tries % 2)
  return each
}

/** How much more there is of everything at a depth. The first is 1 throughout. */
export function toughness(depth: number, water: number): { readonly hp: number; readonly harm: number; readonly crowd: number; readonly guard: number } {
  const d = depth - 1
  return { hp: 1 + 0.17 * d + 0.05 * water, harm: (1 + 0.09 * d) * (WATERS[water]?.press ?? 1), crowd: Math.min(1.8, 1 + 0.06 * d), guard: 1 + 0.32 * d + 0.12 * water }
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
  readonly also: Rule | null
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
  private readonly next: Partial<Record<Rule, number>> = {}
  private readonly rng: () => number

  constructor(rule: Rule, depth: number, rng: () => number, also: Rule | null = null) {
    this.rule = rule
    this.also = also
    this.depth = depth
    this.rng = rng
    this.angle = rng() * Math.PI * 2
  }

  has(rule: Rule): boolean {
    return this.rule === rule || this.also === rule
  }

  /** Whether it is time for a way's next thing. */
  private due(rule: Rule): boolean {
    return (this.next[rule] ?? 4) <= 0
  }

  /** How quickly the diver answers: 1 everywhere but on the ice. */
  get grip(): number {
    return this.has("ice") ? 0.3 : 1
  }

  update(dt: number, x: number, y: number): WaterEvent[] {
    const out: WaterEvent[] = []
    for (const rule of ["current", "vents", "treasure"] as const) this.next[rule] = (this.next[rule] ?? 4) - dt
    if (this.has("current")) {
      if (this.due("current")) {
        this.next.current = 7 + this.rng() * 3
        this.angle += 1.2 + this.rng() * 2.2
        out.push({ kind: "turn" })
      }
      const speed = Math.min(105, 58 + this.depth * 6)
      const k = Math.min(1, dt * 1.1)
      this.cx += (Math.cos(this.angle) * speed - this.cx) * k
      this.cy += (Math.sin(this.angle) * speed - this.cy) * k
    }
    if (this.has("vents")) {
      if (this.due("vents")) {
        this.next.vents = Math.max(2.4, 4.6 - this.depth * 0.25)
        for (let i = 0; i < 2 + Math.min(3, this.depth >> 1); i++) {
          const a = this.rng() * Math.PI * 2
          const d = 40 + this.rng() * 230
          this.vents.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, t: VENT_WARN + i * 0.18, r: 78 })
        }
      }
    }
    if (this.has("breath")) {
      const was = this.breath
      this.lung += dt
      this.breath = Math.sin((this.lung * Math.PI * 2) / 10)
      if (was <= 0 && this.breath > 0) out.push({ kind: "turn" })
    }
    if (this.has("treasure")) {
      if (this.chest === null && this.due("treasure")) {
        const a = this.rng() * Math.PI * 2
        const d = 250 + this.rng() * 120
        this.chest = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }
      }
      if (this.chest && Math.hypot(this.chest.x - x, this.chest.y - y) < 44) {
        out.push({ kind: "treasure", x: this.chest.x, y: this.chest.y })
        this.chest = null
        this.next.treasure = 16 + this.rng() * 8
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
