// The ponds: places to play in, each opened by the creatures met so far. How
// each looks is in game/art.ts.

export type PondId = "reed" | "plum" | "ice" | "lantern" | "deep" | "dawn"
export type Pond = { readonly id: PondId; readonly name: string; /** Creatures met before it opens. */ readonly from: number }
export const PONDS: readonly Pond[] = [
  { id: "reed", name: "Reed Pond", from: 0 },
  { id: "plum", name: "Plum Pool", from: 6 },
  { id: "ice", name: "First Ice", from: 19 },
  { id: "lantern", name: "Lantern Water", from: 38 },
  { id: "deep", name: "The Deep End", from: 62 },
  { id: "dawn", name: "Nearly Dawn", from: 98 },
]
export const opened = (friends: number): readonly Pond[] => PONDS.filter((p) => friends >= p.from)
/** Where the next one is played: a pond just opened for three in a row, then round all of them. */
export function pondAt(friends: number, rounds = friends): Pond {
  const open = opened(friends)
  const last = open[open.length - 1] as Pond
  return friends - last.from < 3 ? last : (open[rounds % open.length] as Pond)
}
