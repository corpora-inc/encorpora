// What the hedgehog says and does. Short lines, many of them, with a memory:
// a line does not come back until all of its kind have had a turn, and Burr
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
  | "show"
  | "tired"
  | "nohint"
  | "calm"
  | "stuck"
  | "lost"
  | "full"
  | "visit"
  | "revisit"
  | "swept"
  | "won"
  | "daily"
  | "leave"
  | "dug"
  | "notdug"
  | "gift"
  | "nogift"
  | "tickle"

export const LINES: Readonly<Record<Moment, readonly string[]>> = {
  hello: ["Shall we tidy up?", "Oh, a fresh pile!", "Smells like rain.", "I kept your seat warm.", "Leaves everywhere!", "Ready when you are.", "I sorted the moss.", "What a nice mess.", "Hop in!", "Look what blew in.", "Paws at the ready.", "A good day for leaves."],
  back: ["Right where we left it.", "I watched the cards.", "Nothing blew away.", "Still here. Hello!", "I only napped a bit.", "I guarded this pile.", "Not a card moved.", "I kept it warm.", "Where were we?", "Your turn, I think.", "A leaf fell. I ate it.", "I counted them twice."],
  ace: ["An acorn ace!", "First one home.", "A good start.", "I'll hold the door.", "Pile open!", "There's a small one.", "In you go.", "The littlest first.", "A seed for the pile.", "Hello, small one.", "Now it can grow.", "One to build on."],
  home: ["Tucked in.", "One more home.", "Snug.", "Patted flat.", "That goes there.", "Mm, tidy.", "Straight as a stem.", "I like that sound.", "Shuffle over, you.", "Home for tea.", "Neat as a nut.", "Down it goes.", "Soft landing.", "Warm and dry."],
  turned: ["Who's under there?", "Oh, hello you.", "Peekaboo.", "A new face!", "I wondered about that.", "Surprise!", "There you are.", "Were you asleep?", "Out you come.", "Look who it is.", "I smelled that one.", "Up and about!"],
  column: ["A clear patch!", "Room to stretch.", "I could nap there.", "Lovely bare moss.", "Space!", "Swept it.", "All the way down!", "Look, the ground!", "A spot for a king?", "Nice and airy.", "Good digging there.", "Echo! Echo!"],
  king: ["The kingfisher lands.", "A king by the water.", "Your majesty.", "Best seat taken.", "He likes it there.", "Mind his tail.", "Splash! Oh, no.", "He brought a crown.", "I bowed. Did you see?", "A perch at last.", "Room for a queen.", "He nodded at me."],
  suit: ["All thirteen!", "That pile is done!", "I'll tie a ribbon.", "Ace to king. Ahh.", "Finished one!", "Look at it. Look!", "A bow on top.", "Every one of them!", "That's a whole family.", "Shut the lid on it!", "Ribbon time!", "Snug as thirteen."],
  run: ["What a long tail!", "All in a row.", "Like ducklings.", "Longer than me!", "A proper parade.", "Where does it end?", "A caterpillar!", "Hold on, back there!", "Mind the step.", "Like stairs for mice.", "A long, long leaf.", "Follow the leader."],
  undo: ["Back we go.", "Never happened.", "Rustle, rustle.", "I saw nothing.", "Try it another way.", "Time is a leaf.", "Rewound.", "As you were.", "Paws off, then.", "Unshuffled.", "Backwards is fun.", "Let's look again."],
  around: ["Around again.", "Same cards, new look.", "Once more round.", "Flip, flap, over.", "The pile turns over.", "Round and round.", "Hello again, you.", "Over she goes.", "From the top.", "I know these ones!", "The leaves come back.", "Another stroll."],
  hint: ["Look where it glows.", "Something wiggled.", "What glows can move.", "My nose twitched.", "Which one, do you think?", "Glow, little leaves.", "You choose.", "Any of those can go.", "Where would it fit?", "What would it uncover?", "Pick, and see.", "I lit a lantern."],
  show: ["Sniff. That one.", "How about here?", "My nose says this.", "I'd try that.", "Psst. Over there.", "This smells right.", "Look where I look.", "That one, I think.", "Like this, perhaps.", "Follow my paw.", "Paw on it.", "Here to there."],
  tired: ["My paw is resting.", "Your eyes, this time.", "I'll watch. You choose.", "You know this forest now.", "Paws in my pockets.", "Surprise me."],
  nohint: ["Hmm. Let me think.", "My nose is quiet.", "I'm sniffing.", "Not sure yet.", "Hm. Leaves, leaves.", "Give me a sniff."],
  calm: ["Hm-hm-hmm.", "No rush.", "Listen, a cricket.", "I counted nine ants.", "The moss is soft.", "Take your time.", "A beetle said hello.", "I like it here.", "Was that an owl?", "Dew on my nose.", "I'm a round thinker.", "A leaf. Another leaf.", "The wind is asleep.", "I'll wait. I'm good at it."],
  stuck: ["This path ends here.", "The leaves are jammed.", "Nothing left to turn.", "A dead end. It happens.", "The pile went quiet.", "All the doors are shut.", "A wall of leaves.", "Hm. Roots everywhere.", "The path ran out.", "No way through here.", "That's a thicket.", "It's all knotted up."],
  lost: ["I've lost the scent here.", "The trail went cold.", "My nose finds no way on.", "I can't smell home.", "The path hides from me.", "Shall we try another way?"],
  full: ["No room for more steps.", "My path book is full."],
  swept: ["I swept up an old deal.", "One old deal blew away."],
  visit: ["Something different!", "Let's visit this one.", "A change of leaves.", "This one, for a change.", "Another part of the wood."],
  revisit: ["Remember this one?", "We've been here before.", "Back to this one.", "I know this corner.", "These leaves again!", "My paws remember."],
  won: ["All home!", "Every last one!", "The floor is clear!", "What a tidy forest!", "We did it!", "Look at that!", "Not a leaf left!", "Oh, that was good.", "Swept and sorted!", "All tucked in!", "Fifty-two, all snug!", "The moss can breathe.", "Ribbons all round!", "Home, the lot of them!"],
  daily: ["Today's is done!", "One for the calendar.", "Today, pressed.", "A leaf for today."],
  leave: ["I'll sweep these up.", "Next pile, then.", "Fresh leaves it is.", "Plenty more leaves.", "Off we go.", "Shuffle, shuffle."],
  dug: ["Dig, dig, dig!", "Found some!", "They were right there.", "Good digging!", "Look what I dug up!", "Mud on my nose!"],
  notdug: ["Only a worm. Hi, worm.", "Just roots down here.", "The soil is hard today.", "I found a pebble.", "A very old acorn.", "Mostly mud."],
  gift: ["Something for you!", "Look what was inside!", "I wrapped it myself.", "I tied the bow.", "Hear it rattle?", "Do you like it?"],
  nogift: ["The lid is stuck.", "It stays shut today.", "Next basket, maybe.", "I'll weave another.", "The knot won. Next time.", "I'll keep it safe."],
  tickle: ["Hee!", "Mind the prickles.", "Boop.", "That tickles.", "Hello, finger.", "Again!", "I'm working!", "Snrk.", "Not the nose!", "Prickly, aren't I?", "Hee hee hee!", "You found my ear."],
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
  hint: 0.6,
  show: 0.6,
  tired: 1,
  nohint: 1,
  calm: 1,
  stuck: 1,
  lost: 1,
  full: 1,
  visit: 1,
  revisit: 1,
  swept: 1,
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
    // `said` holds this turn through the lines and, before it, the end of the last.
    let said = this.said.get(moment) ?? []
    const late = Math.floor(lines.length * 0.4)
    if (said.length >= lines.length) said = said.slice(-late)
    const fresh = lines.map((_, i) => i).filter((i) => !said.includes(i))
    const at = this.rng.pick(fresh)
    said = [...said, at]
    this.said.set(moment, said)
    return lines[at] as string
  }
}
