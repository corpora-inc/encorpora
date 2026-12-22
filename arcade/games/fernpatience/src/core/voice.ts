// What the hedgehog says and does. Short lines, many of them, with a memory:
// a line does not come back until most of its kind have had a turn, and Burr
// does not chatter. None of them judges.

import type { Rng } from "./rng.ts"

export type Moment =
  | "hello"
  | "back"
  | "ace"
  | "home"
  | "turned"
  | "column"
  | "king"
  | "suit"
  | "run"
  | "undo"
  | "around"
  | "hint"
  | "nohint"
  | "calm"
  | "stuck"
  | "won"
  | "daily"
  | "leave"
  | "dug"
  | "notdug"
  | "gift"
  | "nogift"
  | "tickle"

export const LINES: Readonly<Record<Moment, readonly string[]>> = {
  hello: ["Shall we tidy up?", "Oh, a fresh pile!", "Smells like rain.", "I kept your seat warm.", "Leaves everywhere!", "Ready when you are.", "I sorted the moss.", "What a nice mess.", "Hop in!"],
  back: ["Right where we left it.", "I watched the cards.", "Nothing blew away.", "Still here. Hello!", "I only napped a bit.", "I guarded this pile."],
  ace: ["An acorn ace!", "First one home.", "A good start.", "I'll hold the door.", "Pile open!", "There's a small one.", "In you go."],
  home: ["Tucked in.", "One more home.", "Snug.", "Patted flat.", "That goes there.", "Mm, tidy.", "Straight as a stem.", "I like that sound.", "Shuffle over, you."],
  turned: ["Who's under there?", "Oh, hello you.", "Peekaboo.", "A new face!", "I wondered about that.", "Surprise!", "There you are."],
  column: ["A clear patch!", "Room to stretch.", "I could nap there.", "Lovely bare moss.", "Space!", "Swept it."],
  king: ["The kingfisher lands.", "A king by the water.", "Your majesty.", "Best seat taken.", "He likes it there."],
  suit: ["All thirteen!", "That pile is done!", "I'll tie a ribbon.", "Ace to king. Ahh.", "Finished one!", "Look at it. Look!"],
  run: ["What a long tail!", "All in a row.", "Like ducklings.", "Longer than me!", "A proper parade."],
  undo: ["Back we go.", "Never happened.", "Rustle, rustle.", "I saw nothing.", "Try it another way.", "Time is a leaf.", "Rewound."],
  around: ["Around again.", "Same cards, new look.", "Once more round.", "Flip, flap, over.", "The pile turns over."],
  hint: ["Sniff. That one.", "How about here?", "My nose says this.", "I'd try that.", "Psst. Over there.", "Something wiggled."],
  nohint: ["Hmm. Let me think.", "My nose is quiet.", "I'm sniffing.", "Not sure yet."],
  calm: ["Hm-hm-hmm.", "No rush.", "Listen, a cricket.", "I counted nine ants.", "The moss is soft.", "Take your time.", "A beetle said hello.", "I like it here.", "Was that an owl?", "Dew on my nose.", "I'm a round thinker."],
  stuck: ["This path ends here.", "The leaves are jammed.", "Nothing left to turn.", "A dead end. It happens.", "The pile went quiet."],
  won: ["All home!", "Every last one!", "The floor is clear!", "What a tidy forest!", "We did it!", "Look at that!", "Not a leaf left!", "Oh, that was good."],
  daily: ["Today's is done!", "One for the calendar.", "Today, pressed.", "See you tomorrow?"],
  leave: ["I'll sweep these up.", "Next pile, then.", "Fresh leaves it is.", "Plenty more leaves.", "Off we go."],
  dug: ["Dig, dig, dig!", "Found some!", "They were right there.", "Good digging!"],
  notdug: ["Only a worm. Hi, worm.", "Just roots down here.", "The soil is hard today.", "I found a pebble."],
  gift: ["Something for you!", "Look what was inside!", "I wrapped it myself."],
  nogift: ["The lid is stuck.", "It stays shut today.", "Next basket, maybe."],
  tickle: ["Hee!", "Mind the prickles.", "Boop.", "That tickles.", "Hello, finger.", "Again!", "I'm working!", "Snrk."],
}

/** How keenly each moment wants a line: 1 always speaks, less now and then. */
const KEEN: Readonly<Record<Moment, number>> = {
  hello: 1,
  back: 1,
  ace: 0.6,
  home: 0.12,
  turned: 0.2,
  column: 0.7,
  king: 0.5,
  suit: 1,
  run: 0.7,
  undo: 0.18,
  around: 0.3,
  hint: 0.5,
  nohint: 1,
  calm: 1,
  stuck: 1,
  won: 1,
  daily: 1,
  leave: 1,
  dug: 1,
  notdug: 1,
  gift: 1,
  nogift: 1,
  tickle: 1,
}

/** Seconds of quiet after a line, before a lesser one. */
const QUIET = 7

export class Voice {
  private readonly rng: Rng
  private readonly said = new Map<Moment, number[]>()
  private quiet = 0

  constructor(rng: Rng) {
    this.rng = rng
  }

  /** Time passes only while play does. */
  update(dt: number): void {
    this.quiet = Math.max(0, this.quiet - dt)
  }

  /** A line for the moment, or null when Burr keeps quiet. */
  say(moment: Moment): string | null {
    const keen = KEEN[moment]
    if (keen < 1 && (this.quiet > 0 || this.rng.next() > keen)) return null
    this.quiet = QUIET
    return this.pick(moment)
  }

  /** A line for certain. */
  pick(moment: Moment): string {
    const lines = LINES[moment]
    const said = this.said.get(moment) ?? []
    const fresh = lines.map((_, i) => i).filter((i) => !said.includes(i))
    const at = this.rng.pick(fresh)
    said.push(at)
    // Most of the kind must have a turn before one comes back.
    while (said.length > Math.ceil(lines.length * 0.7)) said.shift()
    this.said.set(moment, said)
    return lines[at] as string
  }
}
