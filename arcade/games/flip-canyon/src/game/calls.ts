// What the game calls out after a stunt. Many ways to say each thing, and none
// again until the others have been said.

const CLEAN = ["Smooth!", "Soft landing!", "Feather light!", "Like a cat!", "Both wheels!", "Butter!", "Down easy!", "Silky!", "Neat!", "On the dot!", "Gentle giant!", "Spot on!", "Cushy!", "Tidy!"]
const FLIP = ["{f}!", "What a {f}!", "Hello, {f}!", "{f}! Whee!", "Sky-high {f}!", "{f} and down!", "Big {f}!", "{f}! Yes!", "Loopy {f}!", "{f}! Again!", "Super {f}!", "Up, over, {f}!"]
const BOTH = ["{f}, landed clean!", "{f}, soft as snow!", "{f}! Both wheels!", "Clean {f}!", "{f}, right on the dot!", "{f}, like a cat!", "Silky {f}!", "{f}, then butter!", "Dream {f}!", "{f}, neat and tidy!", "Picture-book {f}!", "{f}, feather light!"]
const DONE = ["Time’s up. What a ride!", "Time’s up. Dusty wheels!", "Time’s up. Engine off.", "Time’s up. The canyon says bye!", "Time’s up. Good driving!", "Time’s up. Parked!"]

const TIMES = ["", "", "Double ", "Triple ", "Quadruple "]

/** Draws from a list in a mixed order, every line once before any again. */
export class Deck {
  private left: string[] = []
  private last = ""
  private readonly lines: readonly string[]
  private readonly random: () => number
  constructor(lines: readonly string[], random: () => number = Math.random) {
    this.lines = lines
    this.random = random
  }
  next(): string {
    if (this.left.length === 0) this.left = this.lines.filter((l) => l !== this.last)
    const [line] = this.left.splice(Math.floor(this.random() * this.left.length), 1)
    this.last = line ?? (this.lines[0] as string)
    return this.last
  }
}

export class Calls {
  private readonly clean: Deck
  private readonly flip: Deck
  private readonly both: Deck
  private readonly done: Deck
  constructor(random: () => number = Math.random) {
    this.clean = new Deck(CLEAN, random)
    this.flip = new Deck(FLIP, random)
    this.both = new Deck(BOTH, random)
    this.done = new Deck(DONE, random)
  }

  /** The call for a stunt, or `null` for a small clean landing: those are only heard. */
  stunt(stunt: { readonly flips: number; readonly back: boolean; readonly perfect: boolean; readonly air: number }): string | null {
    if (stunt.flips === 0) return stunt.air >= 1.3 ? this.clean.next() : null
    const times = TIMES[stunt.flips] ?? `${stunt.flips}× `
    const name = `${times}${stunt.back ? "backflip" : "front flip"}`
    const line = (stunt.perfect ? this.both : this.flip).next().replace("{f}", name)
    return line.charAt(0).toUpperCase() + line.slice(1)
  }

  timeUp(): string {
    return this.done.next()
  }
}
