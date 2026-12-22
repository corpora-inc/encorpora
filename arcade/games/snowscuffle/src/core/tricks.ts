// Baubles for the tree: things a child did, each true of the round it was won
// in. `earned` is asked when a round ends.

import type { Happening, Scuffle } from "./sim.ts"

/** What a round has shown so far, kept as it goes. */
export class Tally {
  long = 0
  hiding = 0
  clashes = 0
  parcels = 0
  boughs = 0
  crumbled = 0
  big = 0
  /** The most hits from one ball. */
  most = 0
  bestStreak = 0
  windy = 0
  far = 0
  /** Behind by three or more at some time. */
  behind = false
  /** Hits before a rival had hit once. */
  struck = false
  private last = { time: -1, n: 0 }
  see(list: readonly Happening[], s: Scuffle): void {
    for (const h of list) {
      if (h.kind === "clash") this.clashes += 1
      else if (h.kind === "parcel") this.parcels += 1
      else if (h.kind === "crumble") this.crumbled += 1
      else if (h.kind === "struck") this.struck = true
      else if (h.kind === "hit") {
        if (h.how === "bough") this.boughs += 1
        if (h.long) this.long += 1
        if (h.hiding && h.how !== "bough") this.hiding += 1
        if (h.size === 3 && h.how !== "bough") this.big += 1
        if (h.far > 85 && h.how === "ball") this.far += 1
        if (Math.abs(s.wind) > 9 && h.how === "ball") this.windy += 1
        this.last = this.last.time === s.time ? { time: s.time, n: this.last.n + 1 } : { time: s.time, n: 1 }
        this.most = Math.max(this.most, this.last.n)
      }
    }
    if (s.against - s.score >= 3) this.behind = true
    this.bestStreak = Math.max(this.bestStreak, s.streak)
  }
}

export type Trick = { readonly id: string; readonly name: string; readonly did: (t: Tally, s: Scuffle) => boolean }
export const TRICKS: readonly Trick[] = [
  { id: "first", name: "A round won", did: (_, s) => s.over === 1 },
  { id: "duck", name: "Three ducked", did: (_, s) => s.dodges >= 3 },
  { id: "row", name: "Four hits in a row", did: (t) => t.bestStreak >= 4 },
  { id: "big", name: "A big one lands", did: (t) => t.big >= 1 },
  { id: "far", name: "Hit on the hilltop", did: (t) => t.far >= 1 },
  { id: "clash", name: "Two balls meet", did: (t) => t.clashes >= 1 },
  { id: "bough", name: "Snow off the bough", did: (t) => t.boughs >= 1 },
  { id: "wind", name: "Hit through the wind", did: (t) => t.windy >= 1 },
  { id: "parcel", name: "Parcel off the sled", did: (t) => t.parcels >= 1 },
  { id: "wall", name: "A wall down", did: (t) => t.crumbled >= 1 },
  { id: "hide", name: "Hit behind the wall", did: (t) => t.hiding >= 1 },
  { id: "long", name: "The long, long lob", did: (t) => t.long >= 1 },
  { id: "clean", name: "Won without a flake", did: (t, s) => s.over === 1 && !t.struck },
  { id: "back", name: "Three behind, then won", did: (t, s) => s.over === 1 && t.behind },
  { id: "two", name: "Two with one ball", did: (t) => t.most >= 2 },
  { id: "ten", name: "Eight ducked", did: (_, s) => s.dodges >= 8 },
]
export const trickBit = (id: string): number => 1 << TRICKS.findIndex((t) => t.id === id)
export const tricksIn = (bits: number): string[] => TRICKS.filter((t) => (bits & trickBit(t.id)) !== 0).map((t) => t.id)
export const earned = (t: Tally, s: Scuffle): string[] => TRICKS.filter((k) => k.did(t, s)).map((k) => k.id)
