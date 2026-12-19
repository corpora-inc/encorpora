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
}

type Def = readonly [string, string, Plan, string, string, string]

const WORLD_DEFS: readonly (readonly Def[])[] = [
  [
    ["crab", "Crab", "crab", "#ff6f5e", "#ffb199", "#ffe2d2"],
    ["star", "Sea star", "star", "#ffa53d", "#ffd27a", "#fff0c4"],
    ["snail", "Sea snail", "snail", "#c98bff", "#ffd9a8", "#fff2e0"],
    ["goby", "Goby", "fish", "#6fd6ff", "#e6fbff", "#2a7fd4"],
    ["shrimp", "Shrimp", "shrimp", "#ff8fa8", "#ffd0da", "#ffffff"],
    ["hatchling", "Turtle hatchling", "turtle", "#59c98a", "#b9f0c7", "#2f8a5a"],
  ],
  [
    ["seahorse", "Seahorse", "seahorse", "#ffcf4a", "#fff0a8", "#e88a1c"],
    ["slug", "Sea slug", "slug", "#8a6bff", "#ffd14a", "#ff6fb5"],
    ["puffer", "Pufferfish", "puffer", "#ffd86b", "#fff6d8", "#c9902a"],
    ["blenny", "Blenny", "fish", "#ffb36b", "#fff0d8", "#d4542a"],
    ["urchin", "Urchin", "urchin", "#7a5cd6", "#b8a6ff", "#e6dcff"],
    ["manta", "Manta", "ray", "#2f4f8f", "#e6efff", "#7fb0ff"],
  ],
  [
    ["octopus", "Octopus", "octopus", "#ff7a4f", "#ffc0a0", "#fff0e6"],
    ["clam", "Giant clam", "clam", "#5fc7c0", "#b8fff5", "#2c6fa8"],
    ["eel", "Garden eel", "eel", "#f2f0e6", "#ffffff", "#2a2a3a"],
    ["lobster", "Lobster", "crab", "#3f7fd6", "#9cc6ff", "#e8f2ff"],
    ["sealion", "Sea lion pup", "pup", "#c9a77d", "#f2e2c8", "#6b5136"],
    ["sculpin", "Sculpin", "fish", "#9bd65a", "#e8ffc4", "#4f8a2a"],
  ],
  [
    ["otter", "Otter pup", "pup", "#a8774f", "#e9cfae", "#5b3a24"],
    ["jelly", "Moon jelly", "jelly", "#cfd8ff", "#f4e6ff", "#a88cff"],
    ["lantern", "Lanternfish", "fish", "#3b4a8c", "#8fa8ff", "#7affd8"],
    ["angler", "Anglerfish", "fish", "#5a4a7a", "#9a86c4", "#ffe27a"],
    ["squid", "Glow squid", "octopus", "#ff7ac8", "#ffd0ec", "#7afcff"],
    ["narwhal", "Narwhal calf", "whale", "#8fa8c8", "#e6eef8", "#fff6d8"],
  ],
]

export const SPECIES: readonly Species[] = WORLD_DEFS.flatMap((defs, world) =>
  defs.map(([key, name, plan, a, b, c], i) => ({ id: world * 6 + i, key, name, world, plan, colors: [a, b, c] as const })),
)

export const speciesByKey = (key: string): Species => {
  const s = SPECIES.find((x) => x.key === key)
  if (!s) throw new Error(`tidebloom: no sea friend called ${key}`)
  return s
}

/** How often each world's friends wash in outside the levels: the deep ones rarely. */
export const WILD_WEIGHT: readonly number[] = [6, 4, 2, 1]
