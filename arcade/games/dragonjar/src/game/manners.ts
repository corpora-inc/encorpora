// How creatures behave: what a new one does as it pops into being, and what one
// at rest does when it thinks nobody is looking. A dozen of the first, and
// two of its own for each kind, so a jar left alone is never the same twice.

import type { FaceState } from "./creatures.ts"

export type Manner = {
  readonly name: string
  readonly seconds: number
  /** Its face, `k` from 0 to 1 through it. What it leaves out stays as it was. */
  face(k: number): Partial<FaceState>
  /** Leaning, in radians, and stretching (above 0 taller, below 0 flatter). */
  lean?(k: number): number
  stretch?(k: number): number
}

const wave = (k: number, times: number) => Math.sin(k * Math.PI * 2 * times)
const swell = (k: number) => Math.sin(k * Math.PI)

/** Just made: how it takes the news. */
export const ARRIVALS: readonly Manner[] = [
  { name: "grin", seconds: 0.8, face: () => ({ mood: "grin" }) },
  { name: "laugh", seconds: 0.9, face: () => ({ mood: "grin", blink: 1 }), stretch: (k) => wave(k, 3) * 0.05 },
  { name: "wow", seconds: 0.8, face: () => ({ mood: "oh", wide: true }) },
  { name: "wink", seconds: 0.8, face: (k) => ({ mood: "grin", wink: k > 0.25 && k < 0.8 ? 1 : 0 }) },
  { name: "other wink", seconds: 0.8, face: (k) => ({ mood: "smirk", wink: k > 0.25 && k < 0.8 ? -1 : 0 }) },
  { name: "tongue", seconds: 0.9, face: () => ({ mood: "tongue" }), lean: (k) => swell(k) * 0.12 },
  { name: "dizzy", seconds: 1.1, face: (k) => ({ mood: "oh", lookX: wave(k, 3), lookY: Math.cos(k * Math.PI * 6) }) },
  { name: "bow", seconds: 0.9, face: () => ({ mood: "happy", blink: 1 }), lean: (k) => swell(k) * 0.35 },
  { name: "wiggle", seconds: 0.8, face: () => ({ mood: "grin" }), lean: (k) => wave(k, 3) * 0.16 * (1 - k) },
  { name: "stretch", seconds: 0.9, face: () => ({ mood: "oh", blink: 1 }), stretch: (k) => swell(k) * 0.14 },
  { name: "shy", seconds: 1, face: (k) => ({ mood: "happy", lookX: -0.8, lookY: 0.9, blink: k < 0.3 ? 1 : 0 }) },
  { name: "proud", seconds: 0.9, face: () => ({ mood: "smirk", blink: 1 }), stretch: (k) => swell(k) * 0.08, lean: (k) => -swell(k) * 0.1 },
  { name: "peek", seconds: 1, face: (k) => ({ mood: "happy", lookX: k < 0.5 ? -1 : 1, lookY: 0, wide: true }) },
]

const look = (name: string, x: number, y: number): Manner => ({ name, seconds: 1.1, face: () => ({ lookX: x, lookY: y }) })
const yawn: Manner = { name: "yawn", seconds: 1.6, face: (k) => (k > 0.2 && k < 0.8 ? { mood: "oh", blink: 1 } : {}), stretch: (k) => swell(k) * 0.09 }
const nap: Manner = { name: "nap", seconds: 3.6, face: () => ({ blink: 1, mood: "happy" }), stretch: (k) => wave(k, 2) * 0.035 }
const sway: Manner = { name: "sway", seconds: 1.8, face: () => ({ mood: "happy" }), lean: (k) => wave(k, 2) * 0.1 }
const giggle: Manner = { name: "giggle", seconds: 1, face: () => ({ mood: "grin", blink: 1 }), stretch: (k) => wave(k, 4) * 0.04 }
const tongue: Manner = { name: "tongue", seconds: 1, face: () => ({ mood: "tongue" }) }
const wink: Manner = { name: "wink", seconds: 0.9, face: (k) => ({ wink: k > 0.3 && k < 0.7 ? 1 : 0, mood: "smirk" }) }
const sneeze: Manner = { name: "sneeze", seconds: 1.2, face: (k) => (k < 0.6 ? { blink: 0.5, mood: "worried" } : { blink: 1, mood: "oh" }), stretch: (k) => (k < 0.6 ? k * 0.16 : -0.12 * (1 - k) * 2.5) }
const nod: Manner = { name: "nod", seconds: 1.1, face: (k) => ({ lookY: wave(k, 2), lookX: 0 }), stretch: (k) => wave(k, 2) * 0.04 }
const puff: Manner = { name: "puff", seconds: 1.3, face: () => ({ mood: "smirk", wide: true }), stretch: (k) => -swell(k) * 0.1 }

/** At rest: each kind's own two, by tier. A Drip giggles, a Bean naps, a Wyrmling puffs itself up. */
export const HABITS: readonly (readonly [Manner, Manner])[] = [
  [giggle, look("look up", 0, -1)],
  [sway, wink],
  [sneeze, yawn],
  [nap, look("look left", -1, 0.1)],
  [tongue, nod],
  [look("look right", 1, 0.1), giggle],
  [puff, sway],
  [yawn, wink],
  [puff, tongue],
  [nod, look("look down", 0, 1)],
]
