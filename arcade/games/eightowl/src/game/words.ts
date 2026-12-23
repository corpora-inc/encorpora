// What the owls say, short, and never needed: everything a word tells is also
// a picture or a move. Each list has the moment that makes it true, and none
// comes again until the others have been.

import { Fresh } from "../../../../parts/rng/index.ts"
import type { Deed, Wish } from "../core/deeds.ts"

export const WORDS = {
  /** An owl laid an eight. */
  eight: ["Hoo knew?", "Wide awake!", "Any one I like!", "Eyes open!", "Look, an owl!", "Hello, cousin!", "My favorite!", "Night eyes!", "Hoo hoo!", "This one, please!", "I choose!", "I pick this!"],
  /** An owl took a card. */
  take: ["One for me.", "Hmm!", "One more.", "Into the wing.", "Let me see...", "Not yet!", "Up you come.", "Oh, a card.", "Another one.", "Hello, you.", "I'll have this.", "Tuck it in."],
  /** It took one, and finds that it had one that fitted. */
  missed: ["Oh! I had one!", "Silly me!", "There it was!", "I missed it!", "Hoops!", "I didn't look!", "Under my wing!", "Oh, that one!", "Peeked too late!", "It was right here!", "Next time!", "Dear me!"],
  /** It had something that goes, and takes one all the same: it is waiting for its own kind. */
  wait: ["I'll wait.", "Not for me.", "Not my kind.", "Patience...", "I want another.", "Hmm, not that.", "Later, maybe.", "I know what I like.", "Something else...", "I'll hold on.", "Not today.", "Picky? Me?"],
  /** A snowball came its way. */
  ball: ["Brr!", "Splat!", "Snow on my beak!", "Ooh, cold!", "Got me!", "Snowy!", "Right on the head!", "Chilly!", "Poof!", "Wet feathers!", "Good throw!", "Snow!"],
  /** Its wish came true. */
  granted: ["My wish!", "Just what I asked!", "You did it for me!", "Oh, thank you!", "Wish come true!", "Hoo-ray, my wish!", "That was it!", "How did you know?", "Exactly that!", "You remembered!", "Oh, lovely!", "Gold for you!"],
  /** An owl has one card. */
  last: ["Just one!", "One left!", "Only one!", "Look, one!", "One to go!", "One in my wing!", "One, hoo!", "Last one!", "Nearly there!", "One feather light!", "One and no more!", "Just this one!"],
  /** The child has one card. */
  yours: ["You have one!", "One card!", "Ooh, one!", "One in your wing!", "Look at you!", "Only one left!", "One to go!", "You're close!", "Hoo, one!", "Just one there!", "I see one!", "Nearly out!"],
  /** A card made this owl doze. */
  nap: ["Zzz...", "Mm... sleepy.", "Just a wink.", "Five... more...", "Yawn!", "Goodnight.", "Soft pillow.", "Eyes shut.", "Snore.", "Dreaming...", "So cozy.", "Hush now."],
  /** This owl was given two. */
  gift: ["Two? Thank you!", "Oh! Two!", "Two for me!", "How kind!", "Two at a time!", "Two more!", "Presents!", "Heavy!", "Both for me?", "Well, well!", "One, two!", "Oof, two!"],
  /** The child won: said by an owl who was there. */
  lost: ["Well played!", "You were first!", "Your wing is empty!", "Hoo-ray for you!", "What a round!", "You did it!", "I was still holding!", "Out you go!", "Again, please!", "Not a card left!", "You flew!", "First to finish!"],
  /** This owl won. */
  won: ["All gone!", "Empty wing!", "No cards for me!", "Good game!", "Hoo, me!", "My turn to win!", "Play again?", "I like this game!", "That was fun!", "What fun cards!", "Down they went!", "One more round?"],
  /** Tickled. */
  tickle: ["Hee!", "Hoo!", "That tickles!", "Hello!", "Hoot!", "Hi there!", "Fluffy!", "Oh!", "Boop!", "Hoo-hoo!", "Whee!", "Peek!"],
} as const
export type Moment = keyof typeof WORDS

/** What each owl says now and then as it lays a card its own way: a clue to its habit, for a child who listens. By owl, as in `places.ts`. */
export const MANNERS: readonly (readonly string[])[] = [
  ["Little ones first!", "A tiny one!", "Small as me!", "Four or fewer!", "Itty bitty!", "Little is best!", "A wee one!", "Not too big!", "Teeny!", "Just my size!", "A little one, hop!", "Easy to carry!"],
  ["Two, four, six!", "Evens for me!", "Pairs of pips!", "An even one!", "Even steven!", "Two by two!", "I like it even!", "Even goes down!", "Nice and even!", "Pip pip, even!", "It splits in two!", "Half and half!"],
  ["Red for me!", "Mushrooms, please!", "I love spots!", "Red caps up!", "Spots, spots, spots!", "Mushroom time!", "A mushroom, hop!", "Red and round!", "Hats with dots!", "Mushrooms on top!", "Dotty for dots!", "My kind of hat!"],
  ["Moonlight...", "Moons, always.", "By the moon.", "Night and stars.", "Bright moon...", "Hello, moon.", "The moon is up.", "Moon on the water.", "Slow as the moon.", "A moon, of course.", "Silver, please.", "Tide and moon."],
  ["Soft as down!", "Feathers, please!", "Light as air!", "Float, feather!", "Tickly feathers!", "Feather by feather!", "Drift down!", "A feather falls!", "Whoosh, feather!", "So light!", "Feathers forever!", "Down it floats!"],
  ["Big ones first!", "Heavy one down!", "Clear the shelf!", "A great big one!", "Mind your toes!", "Clang! A big one!", "Thud!", "A real weight!", "Room for a big one!", "That one was heavy!", "Big and bold!", "Bang it down!"],
  ["Same again, please.", "Let it stay.", "Why change it?", "This one is nice.", "Keep it so.", "No need to change.", "As it was.", "The same will do.", "Stay a while.", "Let us stay here.", "Steady now.", "I like it here."],
  ["Acorns! Yum!", "Nutty!", "One for winter!", "Crunch, crunch!", "Acorn by acorn!", "Into the cup!", "Acorns, always!", "A good acorn!", "Tuck in an acorn!", "Oak tree treats!", "Nuts about these!", "Roll, little acorn!"],
  ["Same number!", "Twins!", "A matching one!", "Number for number!", "Like for like!", "Snap goes the twin!", "Two of a kind!", "It has a twin!", "The number again!", "Match and match!", "Echo in the cave!", "A mirror number!"],
  ["Change, change!", "Something new!", "Blow it about!", "Not that one again!", "Round we turn!", "A new wind!", "Off we go again!", "Swap it over!", "Never the same!", "Whirl it round!", "New one, please!", "Away with the old!"],
  ["Watch this!", "Ta-da!", "A little show!", "Curtain up!", "My best trick!", "And now... this!", "Drum roll!", "Look here!", "A trick for you!", "Spotlight, please!", "Abracadabra!", "See what it does!"],
  ["Hush.", "Just so.", "Hmm. Yes.", "As I thought.", "Quietly now.", "There.", "So be it.", "In good time.", "Softly.", "The bell knows.", "Mm-hm.", "Down it goes."],
]

/** On the card, by what happened. */
export const TITLES = {
  won: ["First out!", "Empty wing!", "All played!", "Hoo-ray!", "You flew!", "Every card down!", "Light as a feather!", "Out first!", "Not one left!", "Wing clear!", "That's the lot!", "Nothing to hold!"],
  lost: ["Good game!", "One more?", "Nice cards!", "What a round!", "Another go?", "Cards all round!", "Shuffle again?", "Round we go!", "Fun table!", "Deal again?", "The owls hoot!", "Next round?"],
  /** Nobody could move, and somebody held the fewest. */
  fewest: ["Fewest cards!", "Nobody can move!", "Count them up!", "All stuck!"],
  draw: ["All square!", "A tie!", "Shared!", "Side by side!"],
} as const

const COUNTS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"]
/** What the child did, beside its picture. `N`: how many, as a word. Each is true of the deed it stands under. */
export const DEEDS: Readonly<Record<Deed["is"], readonly string[]>> = {
  many: ["N at once!", "N in one go!", "N cards, one move!", "N down together!"],
  owl: ["An owl to finish!", "Out on an eight!", "The eight went last!", "Out with an owl!"],
  back: ["All N cards, gone!", "Back from N cards!", "From N to none!"],
  snow: ["Splat! A snowball!", "You threw a snowball!", "A snowy surprise!"],
  sent: ["Two cards for an owl!", "A parcel, sent!", "An owl got two!"],
  nap: ["You sent one to sleep!", "An owl dozed off!", "Shh! One is napping!"],
  none: ["You took no cards!", "Not one card taken!", "No extra cards!"],
  change: ["N times a new suit!", "Turned it N times!", "Changed it N times!"],
  woke: ["You woke an owl!", "The eight woke up!", "Hoo! Eyes open!"],
  one: ["First to one card!", "Down to one, first!", "First with one left!"],
  laid: ["N cards laid!", "N cards down!", "You laid N!", "N left your wing!"],
}
/** More than twelve is not counted in words. */
export const deedLine = (line: string, n: number): string => {
  const count = COUNTS[n] ?? "Many"
  return line.replace(/\bN\b/, line.startsWith("N ") ? count : count.toLowerCase())
}
const ONE: Readonly<Record<string, string>> = { small: "a little one", even: "an even one", big: "a big one", show: "a trick" }
const SUIT_WORDS = [["a moon", "moons"], ["an acorn", "acorns"], ["a feather", "feathers"], ["a mushroom", "mushrooms"]] as const
/** What an owl asks for, in words: its thought shows the same. */
export function wishLine(wish: Wish): string {
  if (wish.is === "eight") return "Keep an eight for last?"
  const { is } = wish.kind
  if (wish.is === "end") return `Finish on ${wish.kind.is === "suit" ? SUIT_WORDS[wish.kind.suit]?.[0] : ONE[is]}?`
  if (wish.kind.is === "suit") return `Three ${SUIT_WORDS[wish.kind.suit]?.[1]}, one by one?`
  return is === "steady" ? "Same suit, three turns?" : "New suit, three turns?"
}

export class Voice {
  private readonly fresh = new Map<string, Fresh>()
  private from(key: string, list: readonly string[]): string {
    const had = this.fresh.get(key) ?? new Fresh(list.length - 1)
    this.fresh.set(key, had)
    return had.from(list)
  }
  say(moment: Moment): string {
    return this.from(moment, WORDS[moment])
  }
  manner(owl: number): string {
    return this.from(`manner ${owl}`, MANNERS[owl] ?? WORDS.tickle)
  }
  deed(deed: Deed): string {
    return deedLine(this.from(`deed ${deed.is}`, DEEDS[deed.is]), "n" in deed ? deed.n : 0)
  }
  title(result: keyof typeof TITLES): string {
    return this.from(`title ${result}`, TITLES[result])
  }
}
