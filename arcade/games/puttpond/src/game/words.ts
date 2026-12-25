// What is said when the acorn drops: true of what was done, and not said again
// until the others of its kind have been. No line names an amount.

import { Fresh } from "../../../../parts/rng/index.ts"

export type Moment = "ace" | "par" | "over" | "long" | "nudged"
export const LINES: Readonly<Record<Moment, readonly string[]>> = {
  ace: ["In one!", "What a shot!", "One tap!", "One was enough!", "Just like that!", "Tee to cup!", "One roll!", "Plop, in one!", "One and done!", "In it goes, just one!", "One stroke!", "All in one roll!"],
  par: ["Lovely roll!", "Neatly in!", "Tidy!", "In you go!", "What a line!", "Well aimed!", "Smooth!", "Clean as dew!", "Just so!", "Good hands!", "Right in the cup!", "Snug!"],
  over: ["Plop!", "Home!", "In it goes!", "There!", "Down it drops!", "Got it!", "Into the cup!", "Tucked in!", "Rattle, rattle, in!", "Found the cup!", "That's in!", "Safe and round!"],
  long: ["You kept at it!", "It got there!", "A long way round!", "A grand tour!", "The scenic way!", "All the way round!", "Patience did it!", "Still rolling, and in!", "A real walk!", "Rolled right home!", "You stayed with it!", "What a journey!"],
  nudged: ["In, together!", "Teamwork!", "You two did it!", "A shared one!", "Snail and you!", "Both of you!", "Carried, then in!", "A good pair!", "With a friend!", "Side by side!", "Down it goes, you two!", "Thanks, snail!"],
}
export const momentOf = (strokes: number, par: number, nudged: boolean, long: boolean): Moment => (nudged ? "nudged" : strokes === 1 ? "ace" : strokes <= par ? "par" : long ? "long" : "over")

/** On the round's card, by the blooms of its holes. */
export const TITLES: Readonly<Record<"all" | "most" | "some", readonly string[]>> = {
  all: ["Every blossom!", "Not one lost!", "All in bloom!", "All of them!", "A full garden!", "Petals everywhere!", "Bloom after bloom!", "Each one open!", "A whole bouquet!", "Nothing but petals!", "Blossoms all the way!", "The lot of them!"],
  most: ["A fine round!", "Nicely round!", "Well rolled!", "Good going!", "Plenty of petals!", "A sunny round!", "Round and merry!", "A bright bunch!", "The snail is humming!", "A lovely walk!", "That rolled well!", "Petals to spare!"],
  some: ["Round you went!", "All in!", "Safe in the cup!", "Home again!", "Every cup found!", "To the very end!", "Another walk done!", "The snail waves!", "Rolled all the way!", "Out in the garden!", "Good company!", "Grass on the acorn!"],
}
export const titleOf = (blooms: readonly number[]): keyof typeof TITLES => {
  const lost = blooms.reduce((a, c) => a + 3 - c, 0)
  return lost === 0 ? "all" : lost <= blooms.length ? "most" : "some"
}

export class Words {
  private readonly said = new Map<string, Fresh>()
  private one(key: string, list: readonly string[]): string {
    const fresh = this.said.get(key) ?? new Fresh(list.length - 1)
    this.said.set(key, fresh)
    return fresh.from(list)
  }
  hole(what: Moment): string {
    return this.one(what, LINES[what])
  }
  round(blooms: readonly number[]): string {
    const key = titleOf(blooms)
    return this.one(key, TITLES[key])
  }
}
