// Every word a child sees often, in many forms, dealt like cards: none comes
// back until the rest of its pile has been seen. Kind, short, true: what a
// line says is decided by what happened (`resultLine`), never by the pile.

import type { News } from "../career.ts"
import { type FriendId, FRIEND_ORDER } from "../save.ts"
import { RIVALS } from "../sim/cast.ts"

export const PILES = {
  bonk: ["BOPPITY!", "BOP!", "SPROING!", "BADUMP!", "WHAP!", "BIFF!", "THWUP!", "BLOP!", "PLONK!", "BUMP!", "THUNK!", "WHUMP!", "THWACK!", "FLOMP!"],
  bigBonk: ["KA-BOP!", "BA-BLOOSH!", "KER-WHAP!", "KER-SPLOOP!", "BOPAROO!", "WHA-BAM!", "KER-SPLOING!", "KA-BLOOP!", "WIBBLE-WHAM!", "JELLY-QUAKE!", "KA-BOINGO!", "WHOPPER!"],
  pin: ["PINNED!", "SQUISHED!", "FLAT AS JAM!", "STUCK!", "SANDWICHED!", "SQUASHED!", "WEDGED!", "NAILED IT!", "SPLAT-PINNED!", "PRESSED!", "SMOOSHED!", "PANCAKED!"],
  clash: ["CLONK!", "KNOCK!", "NOGGINS!", "BOP-BOP!", "TIE!", "OOF OOF!", "HEADS!", "CLACK!", "DOUBLE BUMP!", "SNAP!", "BOING BOING!", "KLUNK!"],
  topple: ["Wobble!", "Whoa!", "Too fast!", "Steady!", "Teeter!", "Oopsie!", "Wibble!", "Tippy!", "Leany!", "Slither!", "Easy!", "Jiggle!"],
  splash: ["SPLASH!", "BLOOSH!", "KER-SPLASH!", "PLOP!", "GLUG!", "SPLISH!", "DUNK!", "BLUB!", "CANNONBALL!", "SPLOSH!", "PLUNK!", "BRRR!"],
  fall: ["WHOOSH!", "WHEEE!", "WHISK!", "WHOOPS!", "FLOOF!", "ZOOP!", "DOWN!", "BYE-BYE!", "FWOOSH!", "PUFF!", "AIRY!", "FLOP!"],
  // Big Wob (or one just back in its bubble) after a knock too small to spill him: taken aback, never mocking, and saying what would do it.
  shrug: ["Ooh!", "Whoa there!", "Strong paws!", "Felt that!", "Nearly!", "Hm?", "Almost!", "Bigger!", "Wind up more!", "Hold it longer!", "Not yet!", "What was that?"],
  puff: ["Puff!", "Fwoo!", "Whoo!", "Pffff!", "Blow!", "Hooo!", "Fwip!", "Phew!", "Breeze!", "Wheeze!", "Huff!", "Gust!"],
  rush: ["Gold rush!", "Last stretch!", "Gold's falling!", "Grab the gold!", "Final jam!", "Quick, gold!", "Golden finish!", "All that glitters!", "Shiny time!", "Going for gold!", "Bell's coming!", "Gold everywhere!"],
  rain: ["Jelly rain!", "Look up!", "It's raining jelly!", "Jelly shower!", "Here they come!", "Trays out!", "Splat weather!", "Jelly drizzle!", "Wobbly weather!", "Sky's full!", "Downpour!", "Catch them!"],
  star: ["Big gold jelly!", "A big one!", "Golden giant!", "Worth five!", "Watch the light!", "Race for it!", "The big gold!", "Here comes gold!", "One huge jelly!", "Golden drop!", "Who'll get it?", "Shining bright!"],
  squeeze: ["Squeeze!", "Budge up!", "Closing in!", "Getting cosy!", "Shuffle in!", "Tight fit!", "Snug!", "Smaller now!", "Mind the fence!", "Huddle up!", "Less room!", "Cosy corner!"],
  wind: ["Wind!", "Hold on!", "Here it blows!", "Gusty!", "Swirly!", "Hold your tower!", "A big breath!", "Lean in!", "Whistling wind!", "Breezy!", "Brace!", "Whoosh coming!"],
  stomp: ["STOMP!", "BOOM!", "THUD!", "WHAM!", "KA-THUMP!", "BA-DOOM!", "QUAKE!", "RUMBLE!", "KER-THUD!", "GABOOM!", "STAMP!", "KABLAM!"],
  whomp: ["WHOMP!", "SPOONED!", "WHACK!", "SWISH!", "SWOOP!", "STIRRED!", "SWIPE!", "SCOOPED!", "THWOP!", "SWAT!", "FLUMP!", "SPOON!"],
  hop: ["Hop!", "Boing!", "Hup!", "Over!", "Skip!", "Leap!", "Up!", "Spring!", "Missed me!", "Jump!", "Hoppity!", "Zip!"],
  again: ["Again!", "Once more!", "And again!", "Two!", "Encore!", "Round two!", "Another!", "More!", "Seconds!", "One-two!", "Double!", "Repeat!"],
  bank: ["Zing!", "Ping!", "Ricochet!", "Bounce!", "Off the wall!", "Pinball!", "Zwip!", "Zag!", "Tzing!", "Glance!", "Round we go!", "Whizz!"],
  jam: ["SPLAT!", "SPLODGE!", "SQUELCH!", "STICKY!", "GLOP!", "SMEAR!", "JAMMED!", "BLORP!", "SPLURT!", "GOOEY!", "SQUISH!", "GLOOP!"],
  bubble: ["Bubble time!", "Float on!", "Up you float!", "You're a bubble!", "Bubble up!", "Puff at them!", "Drift and puff!", "Afloat!", "Bubble power!", "Blow them about!", "Light as air!", "Now you can puff!"],
  bell: ["Ding!", "The bell!", "Ding ding!", "Jingle-jangle!", "All stop!", "Trays down!", "Bing-bang-bell!", "Ring-a-ding!", "Round over!", "That's the bell!", "Clang-a-lang!", "Time to count!"],
  bigGold: ["GOT IT!", "GOLDEN!", "MINE!", "JACKPOT!", "KER-CHING!", "BIG GOLD!", "SHINY!", "WHAT A CATCH!", "SOLID GOLD!", "GOLD!", "CAUGHT!", "GLEAMING!"],
  clang: ["CLANG!", "DING!", "TWANG!", "CLUNK!", "TONNNG!", "KLANG!", "BLOCKED!", "BADANG!", "PLINK!", "SHELL!", "CLINK!", "GONG!"],
  go: ["Go!", "Jam on!", "Wobble!", "Stack!", "Off we go!", "Jelly time!", "Ready, jam!", "Get stacking!", "Here we go!", "Wobble on!", "Trays up!", "Grab!"],
  won: ["You won!", "Top tower!", "Tallest of all!", "What a tower!", "Jelly champ!", "Winner!", "You did it!", "Tower power!", "First place!", "Wobbly winner!", "Best in the bowl!", "On top!"],
  wonTeam: ["Your team won!", "Team jam!", "What a team!", "You all won!", "Better together!", "Team tower!", "High paws!", "Team winners!", "Buddies win!", "Jam squad!", "Three cheers!", "Great teamwork!"],
  wonWob: ["Big Wob is beaten!", "You beat the giant!", "Taller than Wob!", "Giant toppled!", "Wob went wobble!", "Too tall for Wob!", "You out-wobbled Wob!", "Wob tips his tray!", "Giant win!", "Down came Wob!", "A giant of a win!", "Wob says wow!"],
  wonSplash: ["Last one on!", "Still standing!", "Nobody left but you!", "Last paws standing!", "You outlasted all!", "All alone up here!", "All in but you!", "One left: you!", "They all fell!", "You stayed on!", "The last of them all!", "Only you!"],
  // First with others still on, or level with the next and first by bonks: nothing about who fell, or who is taller.
  wonFirst: ["You won!", "Winner!", "First place!", "You did it!", "You came first!", "First at the bell!", "The win is yours!", "Champion paws!", "Number one!", "You take it!", "A win for you!", "Hooray for you!"],
  tie: ["A tie!", "Dead level!", "Same height!", "Even towers!", "All square!", "Just the same!", "Neck and neck!", "Side by side!", "Level at the bell!", "A perfect tie!", "Matched!", "Equal jellies!"],
  // Level with first in a round of places: the bonks decide, and the line says so.
  level: ["Bopping decided it!", "Down to the bopping!", "More bopping took it!", "Bopping won it!", "Jelly for jelly!", "Not a jelly in it!", "Just as tall!", "As tall as the top!", "Level with the top!", "As high as first!", "All even at the bell!", "Level at the top!"],
  hair: ["Just a jelly short!", "By a whisker!", "One jelly!", "One tiny jelly!", "So, so close!", "By a crumb!", "A single jelly!", "By a wobble!", "Photo finish!", "One jelly in it!", "By a hair!", "That close!"],
  closeSplash: ["So close!", "Nearly!", "So near!", "Almost had it!", "What a finish!", "Ooh, close one!", "Near thing!", "Just one ahead!", "Only one beat you!", "Second to one!", "One place away!", "Next to the top!"],
  close: ["So close!", "Nearly!", "Not far off!", "Almost had it!", "Very near!", "What a finish!", "So near!", "Right up there!", "Close behind!", "Ooh, close one!", "Down to the bell!", "Near thing!"],
  // Said whatever the child did, even nothing: so of the round, never of how it was played.
  lost: ["What a round!", "That was wobbly!", "What a jumble!", "Jelly everywhere!", "Splendid mess!", "Wobbly times!", "What a wobble!", "That's the round!", "All a-wobble!", "Jam on everything!", "What a tumble!", "Such a scramble!"],
  saved: ["Tower saved!", "All back on!", "Every jelly back!", "Good as new!", "Tray's full again!", "Not one lost!", "The whole tower!", "Stacked again!", "Phew, all there!", "Rescued!", "Back on the tray!", "Tower's back!"],
  backIn: ["Back in!", "You're back!", "One more heart!", "In you hop!", "Up again!", "Back you go!", "Dried off!", "Ready again!", "Hop hop!", "Not done yet!", "Here you are!", "Welcome back!"],
  notYet: ["Next time!", "On we go!", "Back to it!", "Never mind!", "Off we go!", "Onward!", "Let's play!", "Here we go!", "Jam on!", "Good try!", "And on!", "Carry on!"],
  gift: ["A gift!", "Ooh, a gift!", "For you!", "Look what's inside!", "Something new!", "Surprise!", "Ta-da!", "Open sesame!", "A treat!", "Lucky crate!", "Just your size!", "Fancy!"],
} as const
export type Pile = keyof typeof PILES

/** Deals a pile's lines in a shuffled order, and never the last one first after a reshuffle. */
export class Dealer {
  private readonly left = new Map<Pile, string[]>()
  private readonly last = new Map<Pile, string>()
  private seed: number
  constructor(seed = Date.now()) {
    this.seed = seed >>> 0 || 1
  }
  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  /** The layout check's: always the longest, so what fits then fits always. */
  longest = false
  /** The longest of everything called out big over a round. */
  longestCall(): string {
    return (["go", "rush", "rain", "star", "squeeze", "wind", "bubble", "bell"] as const).flatMap((p): readonly string[] => PILES[p]).reduce((a, b) => (b.length > a.length ? b : a))
  }
  draw(pile: Pile): string {
    if (this.longest) return [...PILES[pile]].sort((a, b) => b.length - a.length)[0] as string
    let left = this.left.get(pile)
    if (!left || left.length === 0) {
      left = [...PILES[pile]]
      for (let i = left.length - 1; i > 0; i--) {
        const j = Math.floor(this.rand() * (i + 1))
        ;[left[i], left[j]] = [left[j] as string, left[i] as string]
      }
      if (left[left.length - 1] === this.last.get(pile)) left.reverse()
      this.left.set(pile, left)
    }
    const line = left.pop() as string
    this.last.set(pile, line)
    return line
  }
}

/** The game's one dealer: what was said last round still counts this round. */
export const words = new Dealer()

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`)

/** Near enough to call close: within a sixth of the winner, or two jellies. */
export const isClose = (mine: number, rival: number) => rival - mine <= Math.max(2, rival / 6)

export type ResultLine = { readonly pile: Pile | null; readonly place: string | null; readonly friend: FriendId | null }

/**
 * What a result card may say, from what happened: the pile its title is drawn
 * from, and the place beside it (every round with places says the true one).
 * `alone`: everyone else is out of Splash Out.
 */
export function resultLine(news: Pick<News, "won" | "place" | "of" | "mine" | "rival" | "friend">, mode: "scramble" | "buddies" | "boss" | "splash" | "first", alone = false): ResultLine {
  const place = mode === "buddies" || mode === "boss" || news.of <= 2 ? null : ordinal(news.place)
  if (news.friend) return { pile: null, place: null, friend: news.friend }
  if (news.won) {
    const first = mode === "splash" ? !alone : news.mine <= news.rival
    return { pile: first ? "wonFirst" : mode === "buddies" ? "wonTeam" : mode === "boss" ? "wonWob" : mode === "splash" ? "wonSplash" : "won", place, friend: null }
  }
  // In Splash Out jellies do not decide: second place is the close one.
  if (mode === "splash") return { pile: news.place === 2 ? "closeSplash" : "lost", place, friend: null }
  return { pile: news.rival === news.mine ? (mode === "buddies" || mode === "boss" ? "tie" : "level") : news.rival - news.mine === 1 ? "hair" : isClose(news.mine, news.rival) ? "close" : "lost", place, friend: null }
}

export const friendLine = (id: FriendId) => `${RIVALS[id].name} is your friend!`
export const FRIENDS = FRIEND_ORDER
