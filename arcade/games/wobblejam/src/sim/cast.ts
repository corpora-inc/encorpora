// Who is in the arena. The rivals are bots, and plainly so: creatures and
// robots of the jelly world, each with a way of playing a child can read and
// come to know. Their bodies live here (the simulation reads them); how each
// one thinks is in bots.ts.

export type CastId = "you" | "gobbo" | "fizz" | "bonko" | "clank" | "zigzag" | "gloop" | "snoot" | "wob" | "pip"

export type Body = {
  /** Radius in metres. */
  readonly r: number
  /** Mass before jellies. */
  readonly mass: number
  /** Top speed, as a share of the usual. */
  readonly speed: number
  /** Share of a bonk's spill this body keeps (0: spills all it should, 0.5: half). */
  readonly grip: number
}

export type Personality = {
  /** How much loose jellies pull. */
  readonly greed: number
  /** How much a tower to topple pulls. */
  readonly aggression: number
  /** How quickly it runs from a charge or a bigger tower. */
  readonly fear: number
  /** How much jellies just spilled pull (they are up for grabs). */
  readonly scavenge: number
  /** How much a bonk received turns into a grudge. */
  readonly grudge: number
  /** How long a grudge lasts, in seconds. */
  readonly memory: number
  /** Likes to push towers onto walls and into water. */
  readonly cunning: number
  /** Charges long and hard (1) or taps quick (0). */
  readonly windup: number
  /** Answers a charge with a charge. */
  readonly counter: number
  /** Follows the tallest tower around. */
  readonly shadow: number
}

export type Rival = {
  readonly id: CastId
  readonly name: string
  /** One short line for the rivals book: how it plays. */
  readonly line: string
  readonly body: Body
  readonly mind: Personality
  /** Colours: body, belly, accent, eyes' shine. */
  readonly colors: { readonly body: string; readonly belly: string; readonly accent: string; readonly dark: string }
}

const mind = (m: Partial<Personality>): Personality => ({
  greed: 1,
  aggression: 0.5,
  fear: 0.5,
  scavenge: 0.5,
  grudge: 0.5,
  memory: 8,
  cunning: 0.3,
  windup: 0.5,
  counter: 0.2,
  shadow: 0,
  ...m,
})

const body = (b: Partial<Body>): Body => ({ r: 0.55, mass: 1, speed: 1, grip: 0, ...b })

export const RIVALS: Record<Exclude<CastId, "you">, Rival> = {
  gobbo: {
    id: "gobbo",
    name: "Gobbo",
    line: "Grabs every jelly. Never starts a fight.",
    body: body({ r: 0.6, mass: 1.15, speed: 0.92 }),
    mind: mind({ greed: 1.6, aggression: 0.12, fear: 0.6, scavenge: 0.7, grudge: 0.2, memory: 4, cunning: 0, windup: 0.3, counter: 0 }),
    colors: { body: "#b98258", belly: "#f6e2c6", accent: "#8a5a36", dark: "#4a2a14" },
  },
  fizz: {
    id: "fizz",
    name: "Fizz",
    line: "Quick and jumpy. Runs from big towers, steals spills.",
    body: body({ r: 0.5, mass: 0.85, speed: 1.12 }),
    mind: mind({ greed: 1.1, aggression: 0.25, fear: 1.5, scavenge: 1.6, grudge: 0.3, memory: 5, cunning: 0.1, windup: 0.1, counter: 0 }),
    colors: { body: "#5fe0c0", belly: "#d4fff2", accent: "#1f9f8a", dark: "#0c4a42" },
  },
  bonko: {
    id: "bonko",
    name: "Boppo",
    line: "Charges at whoever bumped him last.",
    body: body({ r: 0.6, mass: 1.25, speed: 0.98 }),
    mind: mind({ greed: 0.7, aggression: 1.4, fear: 0.15, scavenge: 0.6, grudge: 1.6, memory: 14, cunning: 0.25, windup: 1, counter: 0.3 }),
    colors: { body: "#9a6cf0", belly: "#e3d4ff", accent: "#5a32b0", dark: "#2a1660" },
  },
  clank: {
    id: "clank",
    name: "Clank",
    line: "A tidy robot. Collects, and bops back.",
    body: body({ r: 0.56, mass: 1.1 }),
    mind: mind({ greed: 1.25, aggression: 0.55, fear: 0.4, scavenge: 0.8, grudge: 0.6, memory: 6, cunning: 0.4, windup: 0.45, counter: 1 }),
    colors: { body: "#7fb2e8", belly: "#e2f0ff", accent: "#3d6fa8", dark: "#1a2f4a" },
  },
  zigzag: {
    id: "zigzag",
    name: "Zigzag",
    line: "Sneaks round the side and bops towers into walls.",
    body: body({ r: 0.52, mass: 0.95, speed: 1.08 }),
    mind: mind({ greed: 0.9, aggression: 0.9, fear: 0.7, scavenge: 1, grudge: 0.5, memory: 6, cunning: 1.5, windup: 0.6, counter: 0.5 }),
    colors: { body: "#ff8a3d", belly: "#fff0dc", accent: "#c24a12", dark: "#4a1a04" },
  },
  gloop: {
    id: "gloop",
    name: "Gloop",
    line: "Slow and sticky. Shoves towers off the edge.",
    body: body({ r: 0.68, mass: 1.6, speed: 0.82, grip: 0.4 }),
    mind: mind({ greed: 1, aggression: 0.75, fear: 0.05, scavenge: 0.4, grudge: 0.8, memory: 10, cunning: 1, windup: 0.8, counter: 0.2 }),
    colors: { body: "#86d45a", belly: "#dcf7c4", accent: "#4a9a2a", dark: "#1e4a10" },
  },
  snoot: {
    id: "snoot",
    name: "Snoot",
    line: "Follows the tallest tower. Bop Snoot, and Snoot never forgets.",
    body: body({ r: 0.54, mass: 1, speed: 1.04 }),
    mind: mind({ greed: 0.8, aggression: 0.9, fear: 0.45, scavenge: 1.4, grudge: 2, memory: 30, cunning: 0.6, windup: 0.5, counter: 0.4, shadow: 1.4 }),
    colors: { body: "#f08ab4", belly: "#ffe0ee", accent: "#b04a7a", dark: "#4a1430" },
  },
  pip: {
    id: "pip",
    name: "Pip",
    line: "A moon moth. Only out for the daily. Jellies drift to it.",
    body: body({ r: 0.5, mass: 0.9, speed: 1.06 }),
    mind: mind({ greed: 1.5, aggression: 0.5, fear: 0.9, scavenge: 1.2, grudge: 0.5, memory: 6, cunning: 0.5, windup: 0.35, counter: 0.3 }),
    colors: { body: "#c9b8ff", belly: "#f4efff", accent: "#7a5ad8", dark: "#2c1a66" },
  },
  wob: {
    id: "wob",
    name: "Big Wob",
    line: "The jelly giant. Stomps the ground to shake towers.",
    body: body({ r: 1.25, mass: 4, speed: 0.72, grip: 0.86 }),
    mind: mind({ greed: 1, aggression: 1.1, fear: 0, scavenge: 0.7, grudge: 0.8, memory: 8, cunning: 0.5, windup: 1, counter: 0 }),
    colors: { body: "#ff6f6f", belly: "#ffd6cc", accent: "#c03a4a", dark: "#4a0c18" },
  },
}

/** Rivals a child meets, in the order they join. Big Wob is the boss round's own. */
export const RIVAL_ORDER: readonly Exclude<CastId, "you" | "wob">[] = ["gobbo", "fizz", "bonko", "clank", "zigzag", "gloop", "snoot"]

/** The child's critter. In Buddies, two rivals play on the child's team. */
export const YOU_BODY: Body = body({})

export function bodyOf(cast: CastId): Body {
  return cast === "you" ? YOU_BODY : RIVALS[cast].body
}
