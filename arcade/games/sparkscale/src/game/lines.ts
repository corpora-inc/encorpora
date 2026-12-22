// What the springs say. Each thing said often has a dozen ways or more, and
// none is said again until all the others have been. Short, kind, and never
// the only way to know: a picture or a sound goes with each.

const LINES = {
  goal: ["Goal!", "You did it!", "Splendid!", "Bubbly!", "That was neat!", "Pip is clapping!", "Ta-da!", "Squeaky clean!", "Lovely!", "Hooray!", "The otters cheer!", "Tip-top!", "Marvellous!"],
  goals: ["New goals!", "What next?", "Three more ideas", "Fresh goals, fresh towels", "More to try", "Pip has a new list", "A new list!", "Three little plans", "More fun ahead", "The list is full again", "Here are three more", "New things to try"],
  thanks: ["{} says thank you!", "{} loved that!", "{} bows very low", "{} does a happy dance", "{} waves goodbye", "{} feels brand new", "{} gives you a wink", "{} hums all the way home", "{} will be back!", "{} smells of flowers", "{} hugs an otter", "{} leaves a tiny note"],
  gate: ["{} is at the gate!", "Look, it's {}!", "{} came to visit", "Knock knock! {}!", "{} flew in to see you", "Someone special: {}", "{} is here!", "A surprise guest: {}", "{} is waving", "Is that {}? It is!", "{} brought a gift", "{} landed softly"],
  met: ["New in your book: {}", "A new friend: {}", "Hello, {}!", "First visit: {}", "Look who came: {}!", "{} joined your book", "Welcome, {}!", "Who's this? {}!", "A page for {}", "{} found the springs", "Say hi to {}", "New face: {}"],
  festival: ["Festival night! Tap the fireworks", "Fireworks! Catch them!", "The sky is having a party", "Boom! Tap the lights", "It's festival time!", "Look up! Fireworks!", "Party lights! Tap away", "The drums say: festival!", "Sparks in the sky!", "Catch a falling light", "A night of colours!", "Whoosh! Tap the sky"],
  wish: ["A wish is ready at the well", "The well is glowing", "Psst! The well has a wish", "A wish bubbled up", "The well is humming", "One wish, freshly made", "The well winked at you", "A wish is waiting", "Something shines in the well", "The well is full of stars", "Time to make a wish", "A warm wish is ready"],
  shut: ["Next time!", "Still snoozing!", "Not today, says the crate", "The crate rolled over", "Another crate will come", "It likes being shut", "It giggled and stayed shut", "Tightly shut!", "The lid yawned", "Shh, it's napping", "It will float back", "The crate says: later!"],
  hello: ["Welcome back!", "Hello again!", "The springs are open!", "You're here!", "The water is warm!", "Look who it is!", "Good to see you!", "The otters are waving!", "Bubbles for you!", "Pip saw you coming!", "Come on in!", "Fresh towels!"],
  rest: ["Time to rest!", "What a day!", "The lanterns are low", "Sleepy dragons", "Well washed!", "All squeaky clean", "The springs say goodnight", "Pip is yawning", "Towels away!", "A good day's washing", "Warm and cosy", "The otters are tucked in"],
} as const

export type Line = keyof typeof LINES
export const LINE_KINDS = Object.keys(LINES) as Line[]
export const linesOf = (kind: Line): readonly string[] => LINES[kind]

const bags = new Map<Line, string[]>()
const last = new Map<Line, string>()

/** A line of a kind, with `who` in it: every one is said before any is said again, and never the same twice running. */
export function say(kind: Line, who = "", random: () => number = Math.random): string {
  let bag = bags.get(kind)
  if (!bag || bag.length === 0) {
    bag = [...LINES[kind]]
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const a = bag[i] as string
      bag[i] = bag[j] as string
      bag[j] = a
    }
    if (bag[bag.length - 1] === last.get(kind)) bag.reverse()
    bags.set(kind, bag)
  }
  const line = bag.pop() as string
  last.set(kind, line)
  return line.replace("{}", who)
}
