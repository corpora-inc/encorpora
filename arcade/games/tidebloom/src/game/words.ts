// What the game says, in many forms: a line is not said again until all the
// others of its kind have been. Short, warm, and never about the child being
// good or bad. A child who cannot read loses nothing: each comes with a
// picture and a sound.

export const WORDS = {
  /** Two lines at once. */
  double: ["Double!", "Two at once!", "Splash splash!", "Twin waves!", "Double dip!", "Both of them!", "Two by two!", "Criss-cross!", "Side by side!", "Double splash!", "Two for one!", "What a pair!"],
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
  won: ["All clear!", "Everyone's awake!", "Hooray!", "Splash!", "The pool is happy!", "Off they swim!", "Lovely waves!", "Sparkling!", "What a pool!", "Bubbles for all!", "Wide awake!", "Home to the cove!", "Fins up!", "The sea says thanks!"],
  /** An endless run over. */
  run: ["What a swim!", "Good long swim!", "Swim, swam, swum!", "Splashing run!", "Time for a rest!", "What a ride!", "Waves and waves!", "Back to shore!", "That was fun!", "Salty hair!", "A sea of splashes!", "Ahoy, land!"],
  /** An endless pool full. */
  full: ["No room!", "Full to the brim!", "What a full pool!", "Packed in tight!", "Snug as a clam!", "Not a gap left!", "The pool is full!", "Wall to wall!", "Chock-a-block!", "Squeezed in!", "All filled up!", "Up to the top!"],
} as const

export type WordKind = keyof typeof WORDS

/** Says each line of a kind once before any comes again, and never the same twice running. */
export class Words {
  private readonly bags = new Map<WordKind, string[]>()
  private readonly last = new Map<WordKind, string>()
  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  say(kind: WordKind): string {
    let bag = this.bags.get(kind)
    if (!bag || bag.length === 0) {
      bag = [...WORDS[kind]]
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1))
        ;[bag[i], bag[j]] = [bag[j] as string, bag[i] as string]
      }
      if (bag.at(-1) === this.last.get(kind)) bag.reverse()
      this.bags.set(kind, bag)
    }
    const line = bag.pop() as string
    this.last.set(kind, line)
    return line
  }
}
