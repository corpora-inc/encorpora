// The owls, and the places they play. A place brings a new owl, and some bring
// a card that does something or a way to play. The order is the order they open in.

import { stream } from "../../../../parts/rng/index.ts"
import type { Mind } from "./mind.ts"
import { HOUSE, isHouse, type Power, type Table, WAYS, type Way } from "./rules.ts"

export type Owl = { readonly id: string; readonly name: string; readonly mind: Mind; /** What it gives a child who beats it: the first win, the third, the sixth. */ readonly gives: readonly [string, string, string] }
export const OWLS = [
  { id: "pipkin", name: "Pipkin", mind: { notice: 0.3, care: 0.2, waits: 0.62, habit: { is: "small" }, tempo: 0.8 }, gives: ["Fluff", "Eggshell", "Button"] },
  { id: "bramble", name: "Bramble", mind: { notice: 0.55, care: 0.05, waits: 0.55, habit: { is: "even" }, tempo: 0.7 }, gives: ["Thorn", "Berry", "Leaf"] },
  { id: "dot", name: "Dot", mind: { notice: 0.55, care: 0.2, waits: 0.14, habit: { is: "suit", suit: 3 }, tempo: 0.9 }, gives: ["Spot", "Bead", "Ladybird"] },
  { id: "marlow", name: "Marlow", mind: { notice: 0.6, care: 0.3, waits: 0.14, habit: { is: "suit", suit: 0 }, tempo: 1.3 }, gives: ["Shell", "Knot", "Fish"] },
  { id: "tansy", name: "Tansy", mind: { notice: 0.7, care: 0.45, waits: 0.14, habit: { is: "suit", suit: 2 }, tempo: 1 }, gives: ["Petal", "Seed", "Bell"] },
  { id: "hob", name: "Hob", mind: { notice: 0.95, care: 0.65, waits: 0.7, habit: { is: "big" }, tempo: 1.15 }, gives: ["Cinder", "Nail", "Kettle"] },
  { id: "quill", name: "Quill", mind: { notice: 0.8, care: 0.65, waits: 0.1, habit: { is: "steady" }, tempo: 1.35 }, gives: ["Ink", "Page", "Key"] },
  { id: "sorrel", name: "Sorrel", mind: { notice: 0.85, care: 0.75, waits: 0.16, habit: { is: "suit", suit: 1 }, tempo: 1.1 }, gives: ["Clover", "Cone", "Honey"] },
  { id: "flint", name: "Flint", mind: { notice: 1, care: 0.9, waits: 0.3, habit: { is: "twin" }, tempo: 1 }, gives: ["Pebble", "Crystal", "Spark"] },
  { id: "wisp", name: "Wisp", mind: { notice: 0.95, care: 0.9, waits: 0.12, habit: { is: "restless" }, tempo: 0.75 }, gives: ["Thread", "Snowflake", "Mirror"] },
  { id: "odette", name: "Odette", mind: { notice: 1, care: 1, waits: 0.6, habit: { is: "show" }, tempo: 0.9 }, gives: ["Ribbon", "Fan", "Pearl"] },
  { id: "hush", name: "Old Hush", mind: { notice: 1, care: 1, habit: { is: "plain" }, tempo: 1.5 }, gives: ["Ring", "Star", "Crown"] },
] as const satisfies readonly Owl[]

export type Place = { readonly id: string; readonly name: string; readonly owls: readonly number[]; readonly powers: readonly Power[]; readonly ways: readonly Way[]; /** What is new here: a card that does something, or a way to play. */ readonly fresh: Power | Way | null; /** Rounds played and rounds won, added: it opens at this many. */ readonly opens: number; /** The most steps its owls ease for a child who keeps losing: few where they are easy already, or thinking would come to nothing. */ readonly eases: number }
export const PLACES: readonly Place[] = [
  { id: "stump", name: "The Stump", owls: [0], powers: [], ways: ["open"], fresh: "open", opens: 0, eases: 1 },
  { id: "hedge", name: "The Hedge", owls: [1], powers: [], ways: ["open", "pairs"], fresh: "pairs", opens: 3, eases: 1 },
  { id: "well", name: "The Well", owls: [2], powers: ["gift"], ways: ["open", "pairs"], fresh: "gift", opens: 8, eases: 1 },
  { id: "jetty", name: "The Jetty", owls: [3, 0], powers: ["wind"], ways: ["open", "pairs"], fresh: "wind", opens: 13, eases: 2 },
  { id: "meadow", name: "The Meadow", owls: [4], powers: ["flock"], ways: ["open", "pairs"], fresh: "flock", opens: 18, eases: 4 },
  { id: "forge", name: "The Forge", owls: [5, 1], powers: ["nap"], ways: ["open", "pairs"], fresh: "nap", opens: 24, eases: 4 },
  { id: "loft", name: "The Loft", owls: [6], powers: ["flock", "gift"], ways: ["open", "pairs"], fresh: null, opens: 31, eases: 6 },
  { id: "hives", name: "The Hives", owls: [7, 2, 0], powers: ["echo"], ways: ["open", "pairs"], fresh: "echo", opens: 40, eases: 6 },
  { id: "cave", name: "The Cave", owls: [8, 3], powers: ["nap"], ways: ["open", "pairs", "steps"], fresh: "steps", opens: 52, eases: 6 },
  { id: "snow", name: "The Snowfield", owls: [9, 4], powers: ["echo", "wind"], ways: ["open", "pairs", "ball"], fresh: "ball", opens: 66, eases: 6 },
  { id: "stage", name: "The Bandstand", owls: [10, 6], powers: ["flock", "nap", "gift"], ways: ["open", "pairs", "light"], fresh: "light", opens: 82, eases: 4 },
  { id: "tower", name: "The Bell Tower", owls: [11, 8, 9], powers: ["nap", "gift", "wind", "echo", "flock"], ways: ["open", "pairs", "bell"], fresh: "bell", opens: 100, eases: 6 },
]

/** Who sits down, and what the cards do. */
export type Sitting = { readonly place: number; readonly owls: readonly number[]; readonly powers: readonly Power[]; readonly ways: readonly Way[] }
export const tableOf = (s: Sitting): Table => ({ owls: s.owls.length, powers: s.powers, ways: s.ways })
export const homeSitting = (place: number): Sitting => {
  const p = PLACES[place] as Place
  return { place, owls: p.owls, powers: p.powers, ways: p.ways }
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
  // With two, the wind turns nothing, and a nap is only another way to go again.
  const at = powers.filter((p) => more > 0 || (p !== "wind" && p !== "nap")).slice(0, cards)
  // A way to play, once known, is how the owls play. A house's own rule stays with its house, and now and then another borrows one.
  const mine = (PLACES[place] as Place).ways.find(isHouse) ?? null
  const lent = HOUSE.filter((w) => known.some((p) => p.ways.includes(w)))
  const house = mine ?? (lent.length > 0 && rng.chance(0.4) ? rng.pick(lent) : null)
  return { place, owls: [owner, ...guests.slice(0, more)], powers: at, ways: WAYS.filter((w) => w === house || (!isHouse(w) && known.some((p) => p.ways.includes(w)))) }
}
