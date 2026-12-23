// The sea friends who sleep under the sand. Free one and it joins your cove.
// Six live in each world's levels; endless and the daily pool can wash in any
// of them, the deep ones rarely.

export type Plan =
  | "crab"
  | "star"
  | "snail"
  | "fish"
  | "shrimp"
  | "turtle"
  | "seahorse"
  | "pup"
  | "slug"
  | "urchin"
  | "octopus"
  | "puffer"
  | "clam"
  | "eel"
  | "jelly"
  | "ray"
  | "whale"

export type Species = {
  readonly id: number
  readonly key: string
  readonly name: string
  readonly world: number
  readonly plan: Plan
  /** Body, belly or second colour, accent. */
  readonly colors: readonly [string, string, string]
  /** The shimmering form: found only deep in endless, rarely. */
  readonly glow?: true
  /** One true thing about it, for the cove. */
  readonly fact: string
}

type Def = readonly [string, string, Plan, string, string, string, string]

const WORLD_DEFS: readonly (readonly Def[])[] = [
  [
    ["crab", "Crab", "crab", "#ff6f5e", "#ffb199", "#ffe2d2", "Crabs walk sideways."],
    ["star", "Sea star", "star", "#ffa53d", "#ffd27a", "#fff0c4", "A sea star can grow back a lost arm."],
    ["snail", "Sea snail", "snail", "#c98bff", "#ffd9a8", "#fff2e0", "A sea snail carries its house on its back."],
    ["goby", "Goby", "fish", "#6fd6ff", "#e6fbff", "#2a7fd4", "Some gobies share a burrow with a shrimp."],
    ["shrimp", "Shrimp", "shrimp", "#ff8fa8", "#ffd0da", "#ffffff", "Some shrimp clean other fish."],
    ["hatchling", "Turtle hatchling", "turtle", "#59c98a", "#b9f0c7", "#2f8a5a", "Hatchlings dig out of the sand and race to the sea."],
  ],
  [
    ["seahorse", "Seahorse", "seahorse", "#ffcf4a", "#fff0a8", "#e88a1c", "Seahorse dads carry the babies."],
    ["slug", "Sea slug", "slug", "#8a6bff", "#ffd14a", "#ff6fb5", "Bright sea slugs say: do not eat me!"],
    ["puffer", "Pufferfish", "puffer", "#ffd86b", "#fff6d8", "#c9902a", "A puffer gulps water to puff up like a ball."],
    ["blenny", "Blenny", "fish", "#ffb36b", "#fff0d8", "#d4542a", "Blennies peek out of little holes in rocks."],
    ["urchin", "Urchin", "urchin", "#7a5cd6", "#b8a6ff", "#e6dcff", "An urchin walks on hundreds of tiny tube feet."],
    ["manta", "Manta", "ray", "#2f4f8f", "#e6efff", "#7fb0ff", "A manta can be wider than a car."],
  ],
  [
    ["octopus", "Octopus", "octopus", "#ff7a4f", "#ffc0a0", "#fff0e6", "An octopus has three hearts."],
    ["clam", "Giant clam", "clam", "#5fc7c0", "#b8fff5", "#2c6fa8", "A giant clam can live for 100 years."],
    ["eel", "Garden eel", "eel", "#f2f0e6", "#ffffff", "#2a2a3a", "Garden eels sway together like grass."],
    ["lobster", "Lobster", "crab", "#3f7fd6", "#9cc6ff", "#e8f2ff", "A lobster can grow back a lost claw."],
    ["sealion", "Sea lion pup", "pup", "#c9a77d", "#f2e2c8", "#6b5136", "A sea lion pup knows its mom by her call."],
    ["sculpin", "Sculpin", "fish", "#9bd65a", "#e8ffc4", "#4f8a2a", "A sculpin can change colour to hide."],
  ],
  [
    ["otter", "Otter pup", "pup", "#a8774f", "#e9cfae", "#5b3a24", "Sea otters hold paws while they sleep."],
    ["jelly", "Moon jelly", "jelly", "#cfd8ff", "#f4e6ff", "#a88cff", "A moon jelly has no brain and no bones."],
    ["lantern", "Lanternfish", "fish", "#3b4a8c", "#8fa8ff", "#7affd8", "Lanternfish make their own light."],
    ["angler", "Anglerfish", "fish", "#5a4a7a", "#9a86c4", "#ffe27a", "An anglerfish has a glowing lure on its head."],
    ["squid", "Glow squid", "octopus", "#ff7ac8", "#ffd0ec", "#7afcff", "Some squid glow so they cast no shadow."],
    ["narwhal", "Narwhal calf", "whale", "#8fa8c8", "#e6eef8", "#fff6d8", "A narwhal's tusk is a very long tooth."],
  ],
]

export const SPECIES: readonly Species[] = WORLD_DEFS.flatMap((defs, world) =>
  defs.map(([key, name, plan, a, b, c, fact], i) => ({ id: world * 6 + i, key, name, world, plan, colors: [a, b, c] as const, fact })),
)

/** A friend id at or above this is the shimmering form of friend (id - GLOW). */
export const GLOW = 32

const GLOWS: readonly Species[] = SPECIES.map((sp) => ({ ...sp, id: sp.id + GLOW, name: `Shimmering ${sp.name.toLowerCase()}`, glow: true }))

/** A friend by id: one of the 24, or a shimmering one. */
export function friendOf(id: number): Species | undefined {
  return id >= GLOW ? GLOWS[id - GLOW] : SPECIES[id]
}

/** The friend a shimmering one is a form of. */
export const baseOf = (id: number): number => (id >= GLOW ? id - GLOW : id)

/** The endless score from which a friend may be shimmering, and the share of the day's friends that are. */
export const GLOW_FROM = 500
export const DAILY_GLOW = 0.07

/** Endless: how often a friend that washes in is a shimmering one. None early; rarely, then less rarely, deeper in. */
export function glowChance(score: number): number {
  if (score < GLOW_FROM) return 0
  return Math.min(0.2, 0.04 + ((score - GLOW_FROM) / 9500) * 0.16)
}

export const speciesByKey = (key: string): Species => {
  const s = SPECIES.find((x) => x.key === key)
  if (!s) throw new Error(`tidebloom: no sea friend called ${key}`)
  return s
}

/** How often each world's friends wash in outside the levels: the deep ones rarely. */
export const WILD_WEIGHT: readonly number[] = [6, 4, 2, 1]
