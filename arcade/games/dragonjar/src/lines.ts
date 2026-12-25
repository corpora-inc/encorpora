// What the game says. Every moment that comes often has many ways of being
// said, and none is said again until the others have been. Short, light, and
// never a grade: the jar is full, the child has not failed.

/** The moments, and their lines. */
export const LINES = {
  /** Merges set off by one drop; how many follows (`chainCall`). */
  chain: ["Chain", "Pop pop pop", "Boing", "Off they go", "Tumble", "One more", "What a wobble", "Splendid", "Bubbling", "Rumble", "Look at that", "All together", "Whoosh"],
  /** A long chain. */
  bigChain: ["Avalanche", "Marvelous", "The whole jar", "Dragon-sized", "Unstoppable", "Fireworks", "Thunderous", "Glorious", "Oh my scales", "Jar magic", "Wonderful", "Hooray"],
  /** Drops in a row that each made a merge; the count follows. */
  streak: ["Streak", "On a roll", "Rolling", "Smooth", "Like clockwork", "Steady paws", "Humming", "Keep it rolling", "Neat", "In the groove", "Tip-top", "Sparkling"],
  /** Drops in a row that each landed on their own twin; the count follows. */
  match: ["Match", "Twins", "Snug", "Right on", "Bullseye", "Spot on", "Hello again", "Just so", "Cozy", "Plop", "Perfect fit", "Nose to nose"],
  /** The jar filled to its line. */
  full: ["The jar is full!", "Full to the brim!", "No room for a crumb!", "What a crowd!", "Everyone's in!", "Snug in there!", "Packed to the top!", "A very full house!", "Squish!", "All aboard!", "That's a jarful!", "Cozy, isn't it?"],
  /** A problem did not go the child's way: nothing lost. */
  soft: ["Another time!", "Maybe next time!", "Onward!", "No matter!", "Back to the jars!", "The jar's still here!", "On we go!", "Plenty more jars!", "Never mind!", "There'll be more!", "Off we go!", "Not today!"],
  swept: ["Swept clean!", "Room again!", "Whoosh, tidy!", "All clear up top!", "Fresh air!", "Space to play!", "Spick and span!", "Off they float!", "Lots of room!", "Shiny and clear!", "Up and away!", "Good as new!"],
  gift: ["A gift!", "Surprise!", "For you!", "Ta-da!", "Look inside!", "Something new!", "Unwrapped!", "Ooh, a present!", "All yours!", "Tied with a bow!", "Treasure!", "A little something!"],
  magic: ["Magic for next time!", "A power to go!", "Tucked in your sleeve!", "Magic in your pocket!", "Saved for your next jar!", "A spell for later!", "Sparkles for later!", "Next jar starts magic!", "Kept in the parasol!", "Ready when you are!", "A trick to start with!", "Bottled magic!"],
  /** Play time is over. */
  bye: ["Lovely jars!", "See you soon!", "Good night, critters!", "Lids on!", "The dragons say bye!", "Until next time!", "What a visit!", "Bye for now!", "The shelf is quiet!", "Sleep well, dragons!", "Wave to the frogs!", "Come back soon!"],
  /** The same, with a jar left in the middle. */
  byeKept: ["Lovely jar!", "Sleep tight, jar!", "The jar will wait!", "Everyone's napping!", "Kept just as it is!", "All tucked in!", "Shh, they're asleep!", "Your jar is safe!", "It stays right here!", "Snug till next time!", "Not a drop will move!", "The jar's all yours!"],
  /** Grace: play time is nearly over. */
  keep: ["Your jar will keep", "The jar stays yours", "It'll be here", "Safe on the shelf", "Kept for you", "The jar will wait", "Nobody will move", "Lid on, all snug", "It stays as it is", "Yours next time too", "They'll nap till then", "No need to rush"],
  nest: ["The nest's egg!", "The egg is here!", "Someone's inside!", "It's warm enough!", "Shh, it's moving!", "An egg from the nest!", "Tap tap, says the egg!", "It wants a rainbow!", "Did it just wobble?", "Warm as toast!", "Listen, a heartbeat!", "An egg moved in!"],
  back: ["Welcome back!", "Just as you left it!", "Here we are again!", "Everyone's here!", "Where were we?", "Still snug!", "All here!", "Your jar!", "They saved your spot!", "Nobody moved!", "Lid off!", "Good to see you!"],
  /** Magic has brought a power: what it does, in a word or three. */
  pop: ["Pop!", "A popping star!", "Whisk, one gone!", "Prickly star!", "One pop to spend!", "Make one vanish!", "Pow!", "Starry pop!", "Snap!", "A spiky star!", "Pop goes one!", "Burst one!"],
  rainbow: ["Rainbow!", "Any twin you like!", "A twin for anyone!", "All the colors!", "Rainbow ball!", "It matches all!", "Every color!", "A magic twin!", "Swirly rainbow!", "Paint a pair!", "Wild twin!", "Rainbow time!"],
  shrink: ["Shrink!", "A shrinking potion!", "Make one small!", "Teeny tiny!", "One size down!", "Sip and shrink!", "Smaller, please!", "Drink me!", "Itty bitty!", "Potion's ready!", "Squeak size!", "Less is more!"],
} as const

/** What is called for a chain, lucky or aimed: a word, and under it the chain's true length, as the goals count it. What it was multiplied by stands on the points alone. */
export const chainCall = (word: string, chain: number): { readonly text: string; readonly more: string } => ({ text: `${word}!`, more: `${chain} in a chain` })

/** The same for drops in a row, each in the words its goal is written in: a streak (each made a merge) is not a row of matches (each landed on its twin). */
export const rowCall = (what: "streak" | "match", n: number): string => (what === "streak" ? `streak of ${n}` : `${n} matches in a row`)

export type Moment = keyof typeof LINES

/** The goodbye's words for the best score of the visit: a best only when it is one. */
export const byeScore = (visit: { readonly best: number; readonly record: number }): string => (visit.record > 0 && visit.record >= visit.best ? "New best!" : "This time")

/** Says each moment's lines in a shuffled order, all of them before any comes again. */
export class Speaker {
  private readonly bags = new Map<Moment, string[]>()
  private readonly last = new Map<Moment, string>()
  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  say(moment: Moment): string {
    let bag = this.bags.get(moment)
    if (!bag || bag.length === 0) {
      bag = [...LINES[moment]]
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1))
        ;[bag[i], bag[j]] = [bag[j] as string, bag[i] as string]
      }
      // The first of a new round is not the last of the old one (lines are taken from the end).
      if (bag.at(-1) === this.last.get(moment)) bag.unshift(bag.pop() as string)
      this.bags.set(moment, bag)
    }
    const line = bag.pop() as string
    this.last.set(moment, line)
    return line
  }
}
