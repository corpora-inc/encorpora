// What the game says when something happens. Each line is one of a dozen or
// more, and none comes back until the others have been said.

const LINES = {
  /** A right answer after a crash. */
  right: ["Unfolded!", "Good as new!", "Smoothed out!", "Back on your paws!", "Not a crease left!", "Up you spring!", "Fresh paper!", "Crisp again!", "Ready to run!", "Flat, then fox!", "Pop! There you are!", "Refolded!", "Paper power!", "On we go!"],
  /** An answer that was not right: the run rests here. */
  wrong: ["Next time!", "Worth a try!", "A new sheet awaits!", "Another run, then!", "That one was tricky!", "Fold and try again!", "Plenty more paper!", "Good try!", "Shake it off!", "Fresh start coming!", "Onward to the next!", "Still a fine run!", "Paper bends, never breaks!"],
  /** The gift opened: a paper plane at the start of the next run. */
  gift: ["A paper plane start!", "Next run takes off!", "You fly first!", "Wings for next time!", "Ready for take-off!", "The next run has wings!", "Up, up, next run!", "A flying start!", "Plane packed!", "Next stop, the sky!", "Wings folded, all set!", "Clear for take-off!"],
  /** The gift not opened. */
  wrapped: ["The gift stays wrapped", "It keeps for later", "Still a surprise!", "Saved for another day", "The bow holds tight", "Another gift will come", "It waits for you", "Good try! It keeps", "Wrapped a while longer", "Not this time, soon", "The ribbon won that one", "It will be back"],
  /** Beside the score. */
  run: ["Lovely running!", "Swift paws!", "What a dash!", "Crisp corners!", "Neatly folded!", "You flew along!", "That was fun!", "Paws of paper!", "Off like a breeze!", "Smooth moves!", "Look at you go!", "A fine fold!", "Light as a leaf!", "Tail in the wind!", "Zig, zag, zoom!", "Quick as a crease!"],
  best: ["Your best yet!", "A new best!", "Nobody ran that before!", "Top of the stack!", "Your finest fold!", "Best of the bunch!", "A record run!", "Higher than ever!", "Look at that number!", "That beats them all!", "Paper gold!", "Star runner!"],
  /** Slipping past at the last moment. */
  near: ["Whoosh!", "Phew!", "Zip!", "So close!", "Swish!", "Slick!", "Nimble!", "Just!", "Wow!", "Zoom!", "Neat!", "Whew!", "Sly fox!", "Paper-thin!"],
  /** The host's time is up. */
  end: ["Time’s up. Great running!", "Time’s up. What a run!", "Time’s up. Paws up!", "Time’s up. Lovely folding!", "Time’s up. See you soon!", "Time’s up. Take a bow!", "Time’s up. Rest those paws!", "Time’s up. That was fun!", "Time’s up. Neatly done!", "Time’s up. Swift work!", "Time’s up. The road will wait!", "Time’s up. Crisp as can be!"],
} as const

export type Occasion = keyof typeof LINES
export const OCCASIONS = Object.keys(LINES) as Occasion[]
export const linesFor = (occasion: Occasion): readonly string[] => LINES[occasion]

/** Lines drawn without repeating until every one has been said, nor twice running where the bag is refilled. */
export function createWords(random: () => number = Math.random): (occasion: Occasion) => string {
  const bags = new Map<Occasion, string[]>()
  const last = new Map<Occasion, string>()
  return (occasion) => {
    let bag = bags.get(occasion) ?? []
    if (bag.length === 0) {
      bag = [...LINES[occasion]]
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[bag[i], bag[j]] = [bag[j] as string, bag[i] as string]
      }
      if (bag[bag.length - 1] === last.get(occasion)) bag.reverse()
    }
    const line = bag.pop() as string
    bags.set(occasion, bag)
    last.set(occasion, line)
    return line
  }
}
