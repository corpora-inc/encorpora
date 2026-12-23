// What the game calls out. Many ways to say each thing, none again until the
// others have been said, and none that says more than is so.

import { Bag, Rng } from "../../../../parts/rng/index.ts"

const CLEAN = ["Smooth!", "Soft landing!", "Feather light!", "Like a cat!", "Both wheels!", "Butter!", "Down easy!", "Silky!", "Neat!", "On the dot!", "Gentle giant!", "Spot on!", "Cushy!", "Tidy!"]
const FLIP = ["{f}!", "What a {f}!", "Hello, {f}!", "{f}! Whee!", "Sky-high {f}!", "{f} and down!", "Big {f}!", "{f}! Yes!", "Loopy {f}!", "{f}! Again!", "Super {f}!", "Up, over, {f}!"]
const BOTH = ["{f}, landed clean!", "{f}, soft as snow!", "{f}! Both wheels!", "Clean {f}!", "{f}, right on the dot!", "{f}, like a cat!", "Silky {f}!", "{f}, then butter!", "Dream {f}!", "{f}, neat and tidy!", "Picture-book {f}!", "{f}, feather light!"]
/** At a flag: the way back is from here now. */
export const FLAG = ["Checkpoint", "Flag up!", "Got the flag!", "Back to here now", "New starting spot", "Flag is yours", "Up it goes!", "This far is safe", "Flag number {n}", "Green flag!", "From here on", "Wave to the flag"]
/** The bar goes up. */
export const OPEN = ["Open!", "Up goes the bar!", "Come on through!", "Way clear!", "Gate’s open!", "After you!", "Bar’s up!", "Through you go!", "The road is yours!", "Beep beep, open!", "Wide open!", "Green light!"]
/** Time up, for a child who reached a flag at the end of a level in this visit. */
export const RODE = ["What a ride!", "Dusty wheels!", "The canyon says bye!", "The flags wave bye!", "Engine off. Good rolling!", "Good and dusty!", "Wheels up!", "The road will wait!", "See you on the road!", "Boots off, feet up!", "The buggy naps now!", "Tracks all over the canyon!"]
/** Time up, whatever happened before: nothing is said of the driving. */
export const PARKED = ["Parked!", "Engine off.", "The road will wait.", "The canyon says bye!", "The buggy naps now.", "Shh. Cooling down.", "See you on the road!", "Wheels at rest.", "Lights off.", "Night night, buggy.", "All quiet now.", "Sweet dreams, engine."]
/** And these, only while a run is kept at a flag. */
export const KEPT = ["Your place is kept.", "The flag will wait."]

const TIMES = ["", "", "Double ", "Triple ", "Quadruple "]

export class Calls {
  private readonly clean: Bag<string>
  private readonly flip: Bag<string>
  private readonly both: Bag<string>
  private readonly flags: Bag<string>
  private readonly gates: Bag<string>
  private readonly rode: Bag<string>
  private readonly parked: Bag<string>
  private readonly kept: Bag<string>
  constructor(seed: number = Math.floor(Math.random() * 2 ** 32)) {
    const rng = new Rng(seed)
    this.clean = new Bag(CLEAN, rng)
    this.flip = new Bag(FLIP, rng)
    this.both = new Bag(BOTH, rng)
    this.flags = new Bag(FLAG, rng)
    this.gates = new Bag(OPEN, rng)
    this.rode = new Bag(RODE, rng)
    this.parked = new Bag(PARKED, rng)
    this.kept = new Bag([...PARKED, ...KEPT], rng)
  }

  /** The call for a stunt, or `null` for a small clean landing: those are only heard. */
  stunt(stunt: { readonly flips: number; readonly back: boolean; readonly perfect: boolean; readonly air: number }): string | null {
    if (stunt.flips === 0) return stunt.air >= 1.3 ? this.clean.draw() : null
    const times = TIMES[stunt.flips] ?? `${stunt.flips}× `
    const name = `${times}${stunt.back ? "backflip" : "front flip"}`
    const line = (stunt.perfect ? this.both : this.flip).draw().replace("{f}", name)
    return line.charAt(0).toUpperCase() + line.slice(1)
  }

  /** Flag number `n` of this road, from 1. */
  flag(n: number): string {
    return this.flags.draw().replace("{n}", String(n))
  }

  open(): string {
    return this.gates.draw()
  }

  /** `finished`: how many levels this visit; `kept`: a run stands at a flag for next time. */
  timeUp(finished: number, kept: boolean): string {
    return (finished > 0 ? this.rode : kept ? this.kept : this.parked).draw()
  }
}
