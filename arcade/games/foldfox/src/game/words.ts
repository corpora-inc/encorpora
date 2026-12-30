// What the game says when something happens. Each line is one of a dozen or
// more, and is said only when it is true: a line that praises something has
// the condition beside it, and a line about paws is for an animal with paws.
// None comes back until the others that fit have been said.

import type { AnimalId } from "../wardrobe.ts"

/** What a line may be about: the run just ended, or for the end card the whole visit. */
export type Facts = {
  readonly animal: AnimalId
  readonly metres: number
  readonly stars: number
  readonly streak: number
  readonly folds: number
  readonly smashes: number
  readonly boings: number
  readonly near: number
  readonly hops: number
  readonly ducks: number
  readonly roof: number
  readonly gates: number
  /** Lands run in for the first time ever. */
  readonly newLands: number
  readonly pals: number
  readonly planes: number
}
export const noFacts = (animal: AnimalId = "fox"): Facts => ({ animal, metres: 0, stars: 0, streak: 0, folds: 0, smashes: 0, boings: 0, near: 0, hops: 0, ducks: 0, roof: 0, gates: 0, newLands: 0, pals: 0, planes: 0 })

type Line = { readonly text: string; readonly when?: (f: Facts) => boolean }
const line = (text: string, when?: (f: Facts) => boolean): Line => (when ? { text, when } : { text })

const is = (...animals: AnimalId[]) => (f: Facts) => animals.includes(f.animal)
/** The penguin, the frog and the dragon have no paws. */
const paws = is("fox", "bunny", "tiger", "bear", "raccoon")
/** A tail worth talking of. */
const tail = is("fox", "tiger", "raccoon", "dragon")

/** A few of each animal's own, for a right answer. */
const OWN_RIGHT: readonly Line[] = [
  line("Flat, then fox!", is("fox")),
  line("Fox again!", is("fox")),
  line("Flat, then frog!", is("frog")),
  line("Ribbit! Ready!", is("frog")),
  line("Ears up again!", is("bunny")),
  line("Hop back in!", is("bunny")),
  line("Bear with a bounce!", is("bear")),
  line("Big and unbent!", is("bear")),
  line("Waddle on!", is("penguin")),
  line("Flippers out!", is("penguin")),
  line("Stripes all straight!", is("tiger")),
  line("Tiger, unrolled!", is("tiger")),
  line("Mask on, off we go!", is("raccoon")),
  line("Every ring in place!", is("raccoon")),
  line("Wings unfolded!", is("dragon")),
  line("Dragon, uncrumpled!", is("dragon")),
]

const OWN_RUN: readonly Line[] = [
  line("A fox on the road!", is("fox")),
  line("A frog on the road!", is("frog")),
  line("A bunny on the road!", is("bunny")),
  line("A bear on the road!", is("bear")),
  line("A penguin on the road!", is("penguin")),
  line("A tiger on the road!", is("tiger")),
  line("A raccoon on the road!", is("raccoon")),
  line("A dragon on the road!", is("dragon")),
]

const LINES = {
  /** A right answer after a crash. */
  right: [line("Unfolded!"), line("Good as new!"), line("Smoothed out!"), line("Not a crease left!"), line("Up you spring!"), line("Fresh paper!"), line("Crisp again!"), line("Ready to run!"), line("Pop! There you are!"), line("Refolded!"), line("Paper power!"), line("On we go!"), line("Back on your paws!", paws), ...OWN_RIGHT],
  /** An answer that was not right: the run rests here. */
  wrong: [line("Next time!"), line("Worth a try!"), line("A new sheet awaits!"), line("Another run, then!"), line("That one was tricky!"), line("Plenty more paper!"), line("Thanks for trying!"), line("Shake it off!"), line("Fresh start coming!"), line("Onward to the next!"), line("The road is still there!"), line("Paper bends, never breaks!")],
  /** The gift opened: a paper plane at the start of the next run. */
  gift: [line("A paper plane start!"), line("Next run takes off!"), line("You fly first!"), line("Wings for next time!"), line("Ready for take-off!"), line("The next run has wings!"), line("Up, up, next run!"), line("A flying start!"), line("Plane packed!"), line("Next stop, the sky!"), line("Wings folded, all set!"), line("Clear for take-off!")],
  /** The gift not opened. */
  wrapped: [line("The gift stays wrapped"), line("It keeps for later"), line("Still a surprise!"), line("Saved for another day"), line("The bow holds tight"), line("Another gift will come"), line("It waits for you"), line("Wrapped a while longer"), line("Not this time, soon"), line("The ribbon won that one"), line("It will be back"), line("The paper kept its secret")],
  /** Beside the score. The first dozen are true of any run; the rest say what this one did. */
  run: [
    line("Home for a fresh fold!"),
    line("The road waits for you!"),
    line("One more run in the book!"),
    line("Smooth out and go again!"),
    line("Paper likes a breeze!"),
    line("Every run is a new road!"),
    line("The wind is still up!"),
    line("Shake off the creases!"),
    line("There is more road ahead!"),
    line("The lanterns are lit!"),
    line("Another sheet, another run!"),
    line("The stars are still out!"),
    ...OWN_RUN,
    line("You folded that!", (f) => f.folds > 0),
    line("Folded by your own hand!", (f) => f.folds > 0),
    line("What a lot of folding!", (f) => f.folds >= 3),
    line("Up over everything!", (f) => f.planes > 0),
    line("Straight through, little boat!", (f) => f.smashes > 0),
    line("Boing, boing, boing!", (f) => f.boings >= 3),
    line("That was close, and you made it!", (f) => f.near > 0),
    line("A long row of stars!", (f) => f.streak >= 12),
    line("Pockets full of stars!", (f) => f.stars >= 60),
    line("Over the hedges you went!", (f) => f.hops >= 3),
    line("Low under the arches!", (f) => f.ducks >= 3),
    line("Along the rooftops!", (f) => f.roof >= 25),
    line("Into a new land!", (f) => f.newLands > 0),
    line("From land to land to land!", (f) => f.gates >= 2),
    line("You found a pal piece!", (f) => f.pals > 0),
  ],
  /** Further than any run before. */
  furthest: [line("Your furthest yet!"), line("Further than ever!"), line("New ground!"), line("Past your old mark!"), line("Your longest road!"), line("You went further!"), line("A longer run than ever!"), line("The furthest you have run!"), line("Beyond your last mark!"), line("Your mark moves on!"), line("More road than ever!"), line("Never this far before!")],
  /** Slipping past at the last moment. */
  near: [line("Whoosh!"), line("Phew!"), line("Zip!"), line("So close!"), line("Swish!"), line("Slick!"), line("Nimble!"), line("Just!"), line("Wow!"), line("Zoom!"), line("Neat!"), line("Whew!"), line("Paper-thin!"), line("Sly fox!", is("fox"))],
  /** The host's time is up. Said of the visit. */
  end: [
    line("Time’s up. See you soon!"),
    line("Time’s up. Take a bow!"),
    line("Time’s up. The road will wait!"),
    line("Time’s up. Thanks for running!"),
    line("Time’s up. Fold up for now!"),
    line("Time’s up. The wind drops!"),
    line("Time’s up. The lanterns stay lit!"),
    line("Time’s up. Goodbye, road!"),
    line("Time’s up. Rest a while!"),
    line("Time’s up. More road next time!"),
    line("Time’s up. Wave goodbye!"),
    line("Time’s up. Back on the shelf!"),
    line("Time’s up. Rest those paws!", paws),
    line("Time’s up. Curl up that tail!", tail),
    line("Time’s up. You folded well!", (f) => f.folds > 0),
    line("Time’s up. So many stars!", (f) => f.stars >= 100),
  ],
} as const satisfies Record<string, readonly Line[]>

export type Occasion = keyof typeof LINES
export const OCCASIONS = Object.keys(LINES) as Occasion[]
/** The lines that are true of these facts. */
export const linesFor = (occasion: Occasion, facts: Facts = noFacts()): readonly string[] => (LINES[occasion] as readonly Line[]).filter((l) => l.when?.(facts) ?? true).map((l) => l.text)
/** Every line there is, for a test that reads them all. */
export const allLines = (occasion: Occasion): readonly string[] => (LINES[occasion] as readonly Line[]).map((l) => l.text)
/** Lines that say what happened, among those that fit. */
const telling = (occasion: Occasion, facts: Facts): readonly string[] => (LINES[occasion] as readonly Line[]).filter((l) => l.when !== undefined && l.when(facts)).map((l) => l.text)

/** Says a line that fits, none again until every other that fits has been said; two times in three one about what happened, when there is one unsaid. */
export function createWords(random: () => number = Math.random): (occasion: Occasion, facts?: Facts) => string {
  const said = new Map<Occasion, Set<string>>()
  const last = new Map<Occasion, string>()
  return (occasion, facts = noFacts()) => {
    const round = said.get(occasion) ?? new Set<string>()
    said.set(occasion, round)
    const fits = linesFor(occasion, facts)
    let left = fits.filter((l) => !round.has(l))
    if (left.length === 0) {
      for (const l of fits) round.delete(l)
      left = fits.filter((l) => l !== last.get(occasion))
    }
    const about = occasion === "run" ? telling(occasion, facts).filter((l) => left.includes(l)) : []
    const from = about.length > 0 && random() < 0.67 ? about : left
    const text = from[Math.floor(random() * from.length)] as string
    round.add(text)
    last.set(occasion, text)
    return text
  }
}
