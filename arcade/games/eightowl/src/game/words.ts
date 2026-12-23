// What the owls say, short, and never needed: everything a word tells is also
// a picture or a move. Each list has the moment that makes it true, and none
// comes again until the others have been.

import { Fresh } from "../../../../parts/rng/index.ts"

export const WORDS = {
  /** An owl laid an eight. */
  eight: ["Hoo knew?", "Wide awake!", "Any one I like!", "Eyes open!", "Look, an owl!", "Hello, cousin!", "My favorite!", "Night eyes!", "Hoo hoo!", "This one, please!", "A new one now!", "I pick this!"],
  /** An owl took a card. */
  take: ["One for me.", "Hmm!", "One more.", "Into the wing.", "Let me see...", "Not yet!", "Up you come.", "Oh, a card.", "Another one.", "Hello, you.", "I'll have this.", "Tuck it in."],
  /** It took one, and finds that it had one that fitted. */
  missed: ["Oh! I had one!", "Silly me!", "There it was!", "I missed it!", "Hoops!", "I didn't look!", "Under my wing!", "Oh, that one!", "Peeked too late!", "It was right here!", "Next time!", "Dear me!"],
  /** An owl has one card. */
  last: ["Just one!", "One left!", "Only one!", "Look, one!", "One to go!", "One in my wing!", "One, hoo!", "Last one!", "Nearly there!", "One feather light!", "One and no more!", "Just this one!"],
  /** The child has one card. */
  yours: ["You have one!", "One card!", "Ooh, one!", "One in your wing!", "Look at you!", "Only one left!", "One to go!", "You're close!", "Hoo, one!", "Just one there!", "I see one!", "Nearly out!"],
  /** A card made this owl doze. */
  nap: ["Zzz...", "Mm... sleepy.", "Just a wink.", "Five... more...", "Yawn!", "Goodnight.", "Soft pillow.", "Eyes shut.", "Snore.", "Dreaming...", "So cozy.", "Hush now."],
  /** This owl was given two. */
  gift: ["Two? Thank you!", "Oh! Two!", "Two for me!", "How kind!", "What a pair!", "Two more!", "Presents!", "Heavy!", "A pair!", "Well, well!", "One, two!", "Oof, two!"],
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
  ["Little ones first!", "A tiny one!", "Small as me!"],
  ["Owls out, now!", "Can't wait!", "Why keep it?"],
  ["Red for me!", "Mushrooms, please!", "I love spots!"],
  ["Moonlight...", "Moons, always.", "By the moon."],
  ["Soft as down!", "Feathers, please!", "Light as air!"],
  ["Big ones first!", "Heavy one down!", "Clear the shelf!"],
  ["Same again, please.", "Let it stay.", "Why change it?"],
  ["Acorns! Yum!", "Nutty!", "One for winter!"],
  ["I can wait...", "Not yet, not yet.", "All in good time."],
  ["Change, change!", "Something new!", "Blow it about!"],
  ["Watch this!", "Ta-da!", "A little show!"],
  ["Hush.", "Just so.", "Hmm. Yes."],
]

/** On the card, by what happened. */
export const TITLES = {
  won: ["First out!", "Empty wing!", "All played!", "Hoo-ray!", "You flew!", "Every card down!", "Light as a feather!", "Out first!", "Not one left!", "Wing clear!", "That's the lot!", "Nothing to hold!"],
  lost: ["Good game!", "One more?", "Nice cards!", "What a round!", "Another go?", "Cards all round!", "Shuffle again?", "Round we go!", "Fun table!", "Deal again?", "The owls hoot!", "Next round?"],
  /** Nobody could move, and somebody held the fewest. */
  fewest: ["Fewest cards!", "Nobody can move!", "Count them up!", "All stuck!"],
  draw: ["All square!", "A tie!", "Shared!", "Side by side!"],
} as const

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
  title(result: keyof typeof TITLES): string {
    return this.from(`title ${result}`, TITLES[result])
  }
}
