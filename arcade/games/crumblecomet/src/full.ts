// A save with every field away from what a new child has: a child some weeks in,
// with two walls put down half eaten. For the acceptance check
// (tools/full-save.ts) and the tests; the running game never reads it.

import { CHILDREN, Follower, playOut } from "./core/players.ts"
import { SKIES, type Sky } from "./core/bakes.ts"
import { type Left, SAVE, type SaveData, wallOf } from "./save.ts"

/** A wall some seconds in, put down as `Seam.keep` does. */
function partWay(id: string, seed: number, seconds: number, treat: 0 | 1): Left {
  const wall = wallOf(id, seed)
  if (!wall) throw new Error(`crumblecomet: no wall ${id}`)
  const round = playOut({ rows: wall.rows, sky: SKIES[wall.sky] as Sky, seed, ease: 0 }, new Follower(CHILDREN.careless, seed), seconds)
  if (round.won || round.crumbs === 0) throw new Error(`crumblecomet: ${id} is not half eaten`)
  // As after a hard minute: every count there is.
  return { id, seed, hits: round.hits, drops: round.fell, crumbs: round.crumbs, treat, bites: 4, gold: 2, twins: 1, missed: 3, working: [40, 0, 25, 0] }
}

export function fullSave(): SaveData {
  return {
    ...SAVE.empty(),
    // Every picture cleared, with one, two or three buns.
    pics: SAVE.empty().pics.map((_, i) => 1 + (i % 3)),
    walls: 118,
    buns: 260,
    caught: 52,
    since: 1,
    ease: 2,
    rests: 2,
    treats: 1,
    left: [partWay("wild-3", 77, 14, 1), partWay("boat", 4, 12, 0)],
    fresh: ["sky:frost"],
    seen: 1,
    own: ["cloud-loaf"],
    gifts: ["bird:owl"],
    cloud: "loaf",
    comet: "cherry",
    bird: "owl",
  }
}
/** What a short visit may alter: the wall it goes on with. */
export const MAY_CHANGE: readonly string[] = ["left"]
