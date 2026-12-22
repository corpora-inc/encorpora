// The owls, and the places they play. A place brings a new owl, and some bring
// a card that does something. The order is the order they open in.

import { stream } from "../../../../parts/rng/index.ts"
import type { Mind } from "./mind.ts"
import type { Power, Table } from "./rules.ts"

export type Owl = { readonly id: string; readonly name: string; readonly mind: Mind; /** What it gives a child who beats it: the first win, the third, the sixth. */ readonly gives: readonly [string, string, string] }
export const OWLS = [
  { id: "pipkin", name: "Pipkin", mind: { notice: 0.5, care: 0.1 }, gives: ["Fluff", "Eggshell", "Button"] },
  { id: "bramble", name: "Bramble", mind: { notice: 0.58, care: 0.2 }, gives: ["Thorn", "Berry", "Leaf"] },
  { id: "dot", name: "Dot", mind: { notice: 0.64, care: 0.3 }, gives: ["Spot", "Bead", "Ladybird"] },
  { id: "marlow", name: "Marlow", mind: { notice: 0.7, care: 0.4 }, gives: ["Shell", "Knot", "Fish"] },
  { id: "tansy", name: "Tansy", mind: { notice: 0.7, care: 0.5 }, gives: ["Petal", "Seed", "Bell"] },
  { id: "hob", name: "Hob", mind: { notice: 0.75, care: 0.5 }, gives: ["Cinder", "Nail", "Kettle"] },
  { id: "quill", name: "Quill", mind: { notice: 0.8, care: 0.65 }, gives: ["Ink", "Page", "Key"] },
  { id: "sorrel", name: "Sorrel", mind: { notice: 0.8, care: 0.7 }, gives: ["Clover", "Cone", "Honey"] },
  { id: "flint", name: "Flint", mind: { notice: 0.86, care: 0.75 }, gives: ["Pebble", "Crystal", "Spark"] },
  { id: "wisp", name: "Wisp", mind: { notice: 0.88, care: 0.8 }, gives: ["Thread", "Snowflake", "Mirror"] },
  { id: "odette", name: "Odette", mind: { notice: 0.93, care: 0.9 }, gives: ["Ribbon", "Fan", "Pearl"] },
  { id: "hush", name: "Old Hush", mind: { notice: 1, care: 1 }, gives: ["Ring", "Star", "Crown"] },
] as const satisfies readonly Owl[]

export type Place = { readonly id: string; readonly name: string; readonly owls: readonly number[]; readonly powers: readonly Power[]; /** The card that is new here. */ readonly fresh: Power | null; /** Rounds played and rounds won, added: it opens at this many. */ readonly opens: number }
export const PLACES: readonly Place[] = [
  { id: "stump", name: "The Stump", owls: [0], powers: [], fresh: null, opens: 0 },
  { id: "hedge", name: "The Hedge", owls: [1], powers: ["nap"], fresh: "nap", opens: 3 },
  { id: "well", name: "The Well", owls: [2], powers: ["gift"], fresh: "gift", opens: 8 },
  { id: "jetty", name: "The Jetty", owls: [3, 0], powers: ["wind"], fresh: "wind", opens: 13 },
  { id: "meadow", name: "The Meadow", owls: [4], powers: ["echo"], fresh: "echo", opens: 18 },
  { id: "forge", name: "The Forge", owls: [5, 1], powers: ["nap", "gift"], fresh: null, opens: 24 },
  { id: "loft", name: "The Loft", owls: [6], powers: ["flock"], fresh: "flock", opens: 31 },
  { id: "hives", name: "The Hives", owls: [7, 2, 0], powers: ["wind", "nap"], fresh: null, opens: 40 },
  { id: "cave", name: "The Cave", owls: [8, 3], powers: ["flock", "gift"], fresh: null, opens: 52 },
  { id: "snow", name: "The Snowfield", owls: [9, 4], powers: ["echo", "wind"], fresh: null, opens: 66 },
  { id: "stage", name: "The Bandstand", owls: [10, 6, 5], powers: ["flock", "nap", "wind"], fresh: null, opens: 82 },
  { id: "tower", name: "The Bell Tower", owls: [11, 8, 9], powers: ["nap", "gift", "wind", "echo", "flock"], fresh: null, opens: 100 },
]

/** Who sits down, and what the cards do. */
export type Sitting = { readonly place: number; readonly owls: readonly number[]; readonly powers: readonly Power[] }
export const tableOf = (s: Sitting): Table => ({ owls: s.owls.length, powers: s.powers })
export const homeSitting = (place: number): Sitting => {
  const p = PLACES[place] as Place
  return { place, owls: p.owls, powers: p.powers }
}
/** Rounds at a place before others come to visit it. */
export const AT_HOME = 3
/**
 * The first few times a place is as it was built. After that its owner is at
 * home and anyone the child has met may be visiting, with any of the cards the
 * child knows: no two evenings are the same.
 */
export function sittingAt(place: number, played: number, open: number, seed: number): Sitting {
  if (played < AT_HOME) return homeSitting(place)
  const rng = stream(seed, "sitting")
  const known = PLACES.slice(0, open)
  const owner = (PLACES[place] as Place).owls[0] as number
  const guests = rng.shuffle([...new Set(known.map((p) => p.owls[0] as number))].filter((o) => o !== owner))
  const powers = rng.shuffle([...new Set(known.flatMap((p) => p.powers))])
  const more = Math.min(guests.length, rng.weighted([4, 4, open > 7 ? 3 : 0]))
  const cards = Math.min(powers.length, rng.weighted([1, 4, 4, open > 7 ? 2 : 0]))
  // Wind turns nothing with two.
  return { place, owls: [owner, ...guests.slice(0, more)], powers: powers.filter((p) => p !== "wind" || more > 0).slice(0, cards) }
}
