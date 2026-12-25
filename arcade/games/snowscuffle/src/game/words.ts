// Every word a child sees. What comes often comes in many forms. A line is
// chosen by what happened, never by hope: each list says when it is true.

import type { RivalId } from "../core/rivals.ts"
import type { Winner } from "../core/sim.ts"

/** A ball met somebody: a noise is always true. */
export const HIT = ["Poof!", "Fwump!", "Piff!", "Splosh!", "Flumph!", "Whump!", "Paff!", "Fuff!", "Plap!", "Thwuff!", "Pow-der!", "Flopf!", "Bimff!", "Shloof!"] as const
/** It was the biggest ball. */
export const BIG = ["KA-FLUMPH!", "FWOOOMP!", "AVALANCHE!", "BA-DOOF!", "SNOWSLIDE!", "KER-FWUMP!", "WHOOOMF!", "FLOOMPH!", "THE BIG ONE!", "FLUMPADUMP!", "SKA-FOOF!", "GA-FLOOM!"] as const
/** The child was down, and one went over that would have hit. */
export const DODGE = ["Whoosh!", "Over you!", "Missed!", "Zwip!", "Swoosh!", "Right over!", "Fwip!", "Ducked it!", "Nothing but air!", "Whizz!", "Safe and snug!", "Not a flake!"] as const
/** The child was hit. */
export const STRUCK = ["Brrr!", "Snowed!", "Oof, cold!", "Ha! Snow!", "Down the neck!", "Shake it off!", "Achoo!", "Snow hat!", "Chilly!", "Eep!", "Frosty nose!", "All white!"] as const
/** Two in a row came down where nobody was: they heard it, and keep their heads down. */
export const QUIET = ["Heads down!", "Shh, wait...", "Stay low!", "Not yet!", "Thump! Hide!", "Down, down!", "Who's up? Not me!", "Tee-hee, missed!", "Keep low!", "Wait for it...", "Nobody here!", "Peep later!"] as const
/** Nothing has been thrown at them for a while. */
export const COAX = ["Yoo-hoo!", "Over here!", "I'm up!", "Look, no wall!", "Coo-ee!", "Throw one!", "Bet you can!", "Here I am!", "Hello over there!", "My turn to be hit!", "Ready!", "Come on, a big one!"] as const
/** Two balls in the air met. */
export const CLASH = ["Crunch!", "Snow meets snow!", "Pop!", "Head-on!", "Piff-paff!", "In mid-air!", "Bopp!", "Star burst!", "Clean stopped!", "Spa-poff!", "Fizz!", "Crackle!"] as const
export const HEAP = ["Whumph!", "From above!", "Look up!", "Slide!", "Timber-snow!", "Flomp!", "Down it comes!", "Off the bough!", "Shhhh-loomp!", "Snow shower!", "Heads!", "Plomp!"] as const
export const PARCEL = ["Parcel!", "Got it!", "Off the sled!", "Extra snow!", "Special delivery!", "Bonk, a box!", "Down it tumbles!", "Knocked loose!", "Snow inside!", "Bullseye!", "Post for you!", "Jingle!"] as const

/** What each says, laughing, with snow on its head. */
export const LAUGH: Readonly<Record<RivalId, readonly string[]>> = {
  hare: ["Hee-hee-hee!", "My ears!", "Again, again!", "Ha! Quick!", "Tickles!", "Hop! Too late!", "Whiskers! Snow!", "Boing... oh!", "Tee-hee, cold!", "Right on the nose!", "Carrot-cold!", "I hopped into it!"],
  badger: ["Ho. Ho. Ho.", "That's... cold.", "Well now!", "Right in the stripes!", "Hmm-hmm-hmm!", "Oh. Snow.", "My good cap!", "Brr. Splendid.", "I felt that.", "Slow, am I? Ha!", "Harrumph! Ha!", "White stripes now!"],
  heron: ["Awk-ha-ha!", "Down my long neck!", "Kraa-hee!", "Goodness, snow!", "Oh, very good!", "All the way down!", "My scarf! Kraa!", "On the beak!", "Such a shot!", "I say! Ha!", "Snow at this height!", "Kree-hee-hee!"],
  mole: ["Snrk-snrk!", "Can't see! Ha!", "Goggles full!", "Who? Where?", "Found me!", "Snort! Snow!", "Dug myself in!", "Is it dark? Ha!", "My tunnel!", "Snuffle-hee!", "Back to digging!", "Wipers, please!"],
  owl: ["Hoo-hoo-hoo!", "Who did that?", "Hoo, me!", "My earmuffs!", "Hoot!", "Whoo-whee!", "Feathers full!", "Twit-ha-hoo!", "Who? You!", "That woke me!", "Hoo-ray for you!", "Ruffled! Ha!"],
  fox: ["Yip-yip!", "You saw me!", "Heh! Fair.", "My tail!", "Clever!", "Yip! Cold!", "Outfoxed!", "Sharp eyes!", "No fooling you!", "Yow-hee!", "I nearly hid!", "Sly shot!"],
  moose: ["Mwah-ha-ha!", "Snow on my antlers!", "BRRRMF!", "Splendid!", "Oh, bother! Ha!", "Hat-rack full!", "Mmmf! Snow!", "Big target! Ha!", "MWOOO-hoo!", "Grand! Quite grand!", "Down the antlers!", "Ho, my nose!"],
  hob: ["HOM HOM HOM!", "WARM SNOW!", "HILL LIKES SNOW!", "RUMBLE-HA!", "MORE! MORE!", "HOB IS TALLER NOW!", "GOOD SNOW!", "TICKLE HILL!", "HOB HAS A HAT!", "BOOM! HA!", "SNOW ON SNOW!", "HOM! COLD NOSE!"],
}

/** The child's row is full: the whole of it, before the bell. */
export const FULL = ["A full row!", "Every last one!", "Row filled!", "The whole row!", "Full to the end!", "All of them!", "Not a gap left!", "Brim-full!", "A row of snow!", "Filled it up!", "Right to the end!", "Top to toe!"] as const
/** The card, by who had more when the bell rang, or when they had filled their row; 3 is as many each. */
export const ENDING: Readonly<Record<Winner, readonly string[]>> = {
  1: ["You won!", "Snow champion!", "Your yard!", "What an arm!", "You did it!", "Hooray!", "The snow is yours!", "Winner!", "Top of the drift!", "Three cheers!", "Well thrown!", "A win for you!"],
  2: ["They got more!", "Good and snowy!", "What a flurry!", "Snow everywhere!", "Brr, what a round!", "All white now!", "Snowed under!", "Hot cocoa time!", "They won that one!", "Shake off the snow!", "Mittens full!", "A snowy one!"],
  3: ["Just as many!", "All square!", "Even snow!", "Same and same!", "Nobody ahead!", "A tie!", "Snow for everyone!", "Side by side!", "Level at the bell!", "Matched!", "Equal mittens!", "You and they, the same!"],
}
export const TITLES = { yards: "Yards", tree: "The tree", end: "In by the fire", built: "Up it goes!", build: "Build one", shut: "The present stays tied", shutMore: "There will be another.", open: "Yours!" } as const
export const HOW = { drag: "Pull back, let go", tap: "Or tap: a soft lob", duck: "Tap your wall: duck, and make snowballs", hold: "Hold longer: a bigger ball" } as const
export const KEYS = "Left and right pick a wall. Space throws; hold it for a bigger ball. C ducks." as const
/** All of it, for the tests. */
export const ALL_WORDS: readonly string[] = [...HIT, ...BIG, ...DODGE, ...STRUCK, ...CLASH, ...QUIET, ...FULL, ...COAX, ...HEAP, ...PARCEL, ...Object.values(LAUGH).flat(), ...Object.values(ENDING).flat(), ...Object.values(TITLES), ...Object.values(HOW), KEYS]
