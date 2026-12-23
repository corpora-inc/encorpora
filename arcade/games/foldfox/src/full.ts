// A full save: every field away from what a new child has, for the check's
// `reload` and for this game's own test that nothing is lost.

import { emptySave, type SaveData } from "./save.ts"

/** What one short visit may change in any way: the missions, how runs have gone lately, the land a run begins in, prizes shown and looked at, a gift used. */
export const MAY_CHANGE: readonly string[] = ["missions", "typ", "ease", "from", "tell", "fresh", "heads", "quietRuns", "quietSteps"]

export function fullSave(): SaveData {
  return {
    ...emptySave(),
    best: 48_210,
    far: 1622,
    stars: 9120,
    runs: 97,
    rank: 9,
    done: 28,
    ms: 41,
    missions: [
      { k: "distance", t: 700, p: 0, d: false, r: 3, h: 512 },
      { k: "folds", t: 7, p: 4, d: false },
      { k: "roof", t: 60, p: 0, d: false },
    ],
    look: { a: "bear", p: "map", t: "leaves", l: "bee" },
    own: ["trail-comet", "animal-tiger"],
    heads: 2,
    learned: 7,
    planes: 31,
    biome: 6,
    pals: 26,
    quietRuns: 2,
    quietSteps: 65,
    total: 41_300,
    folds: 88,
    typ: 466,
    ease: 0.25,
    seen: 0b111111,
    from: 3,
    got: ["animals:frog", "papers:sky", "pals:butterfly", "trails:confetti", "form:boat", "animals:bunny", "papers:mint", "form:hopper", "pals:bird", "trails:petals", "animals:bear", "papers:dots", "papers:stripes", "papers:washi", "papers:news", "papers:leaf", "papers:map", "papers:night", "papers:marble", "pals:bee", "trails:leaves", "land:5", "trails:sparkle"],
    tell: ["trails:sparkle"],
    fresh: ["pals:bee", "trails:sparkle"],
    chose: 15,
  }
}
