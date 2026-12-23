// What the game says, in many forms: a line is not said again until all the
// others of its kind have been. Short, warm, and never about the child being
// good or bad. A child who cannot read loses nothing: each comes with a
// picture and a sound.

export const WORDS = {
  /** Two lines at once. */
  double: ["Double!", "Two at once!", "Splash splash!", "Twin waves!", "Double dip!", "Both of them!", "Two by two!", "Criss-cross!", "Side by side!", "Double splash!", "Two for one!", "What a pair!"],
  /** A row and a column made a sea star. */
  star: ["Sea star!", "Starburst!", "Across and down!", "Both ways!", "A star is born!", "Twinkle, splash!", "Row and column!", "Shine, little star!", "Starfish splash!", "Five shiny arms!", "Wish on a sea star!", "Hello, sea star!"],
  /** Three. */
  triple: ["Triple!", "Three at once!", "Splish splash splosh!", "Triple tide!", "Three cheers!", "One, two, three!", "Three in one!", "Big splash!", "Triple dip!", "All three!", "Whoosh!", "Three waves!"],
  /** Four and more. */
  huge: ["Tidal wave!", "The whole sea!", "Kaboosh!", "Ocean roar!", "Giant splash!", "What a wave!", "Sea storm!", "Whale of a splash!", "Mega splash!", "Waves everywhere!", "Splashtacular!", "Woooosh!"],
  /** The swell at its highest. */
  crest: ["Top swell!", "Riding high!", "Highest wave!", "Up on the crest!", "Surf's up!", "Sky-high swell!", "Wave rider!", "Big swell!", "Up, up, up!", "Over the top!", "Mighty swell!", "Rolling along!"],
  /** Nothing fit, and the sea helps. */
  tide: ["The tide!", "Here comes the sea!", "Whoosh, more room!", "The sea helps!", "In rolls the tide!", "A helping wave!", "Make some room!", "Wave to the rescue!", "Splash, all clear!", "The sea says hello!", "Water's coming in!", "Room to play!"],
  /** A wave called by a problem solved. */
  wave: ["Here comes a wave!", "You called it!", "The sea heard you!", "A wave, just for you!", "Listen… whoosh!", "In comes the sea!", "Wave ahoy!", "It's coming!", "Hold on, splash!", "The tide turns!", "Up it comes!", "One big wave!"],
  /** A gift from the clam. */
  gift: ["A gift!", "Look inside!", "Ta-da!", "Surprise!", "For you!", "Something shiny!", "Open wide!", "A clam's treasure!", "Fresh from the sea!", "What's this?", "Ooh!", "It opened!"],
  /** A wave that did not come: calm water, and a friend resting. */
  rest: ["Next time!", "The sea is resting.", "All calm now.", "Quiet water.", "The waves are napping.", "Time to float!", "Another day!", "Sleepy sea.", "Hush, little waves.", "The tide is out.", "See you soon!", "Drift and dream."],
  /** A problem missed: the clam stays shut. */
  later: ["Next time!", "The clam is napping.", "Shh, still asleep.", "Another day!", "Not just yet.", "It'll keep.", "Maybe later!", "Still snug inside.", "The sea can wait.", "Sleepy clam!", "It's in no hurry.", "See you soon!"],
  /** A pool won. */
  won: ["All clear!", "Everyone's awake!", "Hooray!", "Splash!", "The pool is happy!", "Off they swim!", "Lovely waves!", "Sparkling!", "What a pool!", "Bubbles for all!", "Wide awake!", "Home to the cove!", "Fins up!", "The sea says thanks!", "Splish, splash, done!", "Waves hello!", "Hip hip hooray!", "Ripples and rainbows!", "The water's dancing!"],
  /** An endless run over. */
  run: ["What a swim!", "Good long swim!", "Swim, swam, swum!", "Splashing run!", "Time for a rest!", "What a ride!", "Waves and waves!", "Back to shore!", "Sandy toes!", "Salty hair!", "A sea of splashes!", "Ahoy, land!", "Dry land again!", "Towel time!", "Bye for now, sea!", "Out you hop!"],
  /** An endless pool with no place for a piece. */
  full: ["No room!", "Out of room!", "Nowhere to land!", "A tight spot!", "Bump! No space.", "Stuck like a limpet!", "Boop! No way in.", "What a squeeze!", "No landing spot!", "No more room!", "Can't squeeze in!", "The pool says no!", "None of these fit!", "Too snug for these!", "These are too big!", "This one won't fit!", "Where would it go?", "No gap this shape!", "What a full pool!", "Packed in tight!", "Snug as a clam!", "Chock-a-block!", "Squeezed in!", "Not a gap left!", "Full to the brim!", "Wall to wall!"],
} as const

export type WordKind = keyof typeof WORDS

/** What is so when a line is said. What is left out is not so. */
export type Facts = {
  /** Two lines: a row and a column; or two next to each other. */
  readonly cross?: boolean
  readonly beside?: boolean
  /** Friends freed in this pool; and whether any still sleep. */
  readonly friends?: number
  readonly asleep?: number
  /** Tiles left in the pool, open cells, and the share filled. */
  readonly tiles?: number
  readonly open?: number
  readonly filled?: number
  /** Pieces left in the tray. */
  readonly pieces?: number
  /** Of the whole run. */
  readonly moves?: number
  readonly lines?: number
}

const freed = (f: Facts) => (f.friends ?? 0) > 0
const crowded = (f: Facts) => (f.filled ?? 0) >= 0.7
const several = (f: Facts) => (f.pieces ?? 0) > 1
const single = (f: Facts) => f.pieces === 1
const packed = (f: Facts) => f.open === 0
/** The lines that are not always true, and when they are. Any other is true whenever its kind is said. */
export const WHEN: Readonly<Record<string, (f: Facts) => boolean>> = {
  "Criss-cross!": (f) => f.cross === true,
  "Side by side!": (f) => f.beside === true,
  "All clear!": (f) => f.tiles === 0,
  "Everyone's awake!": (f) => freed(f) && f.asleep === 0,
  "Wide awake!": freed,
  "Off they swim!": (f) => (f.friends ?? 0) > 1,
  "Home to the cove!": freed,
  "Fins up!": freed,
  "Good long swim!": (f) => (f.moves ?? 0) >= 60,
  "Splashing run!": (f) => (f.lines ?? 0) >= 3,
  "Waves and waves!": (f) => (f.lines ?? 0) >= 6,
  "A sea of splashes!": (f) => (f.lines ?? 0) >= 15,
  "None of these fit!": several,
  "Too snug for these!": several,
  "These are too big!": several,
  "This one won't fit!": single,
  "Where would it go?": single,
  "No gap this shape!": single,
  "What a full pool!": crowded,
  "Packed in tight!": crowded,
  "Snug as a clam!": crowded,
  "Chock-a-block!": crowded,
  "Squeezed in!": crowded,
  "Not a gap left!": packed,
  "Full to the brim!": packed,
  "Wall to wall!": packed,
}

/** Says each true line of a kind once before any comes again, and never the same twice running. One that is not true now waits its turn. */
export class Words {
  private readonly bags = new Map<WordKind, string[]>()
  private readonly last = new Map<WordKind, string>()
  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  say(kind: WordKind, facts: Facts = {}): string {
    const now = (line: string) => WHEN[line]?.(facts) ?? true
    let bag = this.bags.get(kind) ?? []
    if (!bag.some(now)) {
      const fresh: string[] = WORDS[kind].filter((line) => !bag.includes(line))
      for (let i = fresh.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1))
        ;[fresh[i], fresh[j]] = [fresh[j] as string, fresh[i] as string]
      }
      if (fresh.findLast(now) === this.last.get(kind)) fresh.reverse()
      // Those still waiting to be true come first when they are.
      bag = [...fresh, ...bag]
      this.bags.set(kind, bag)
    }
    const line = bag.findLast(now) as string
    bag.splice(bag.lastIndexOf(line), 1)
    this.last.set(kind, line)
    return line
  }
}
