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
/** They leaned out of the way of a throw they have seen before. */
export const LEAN = ["Same again!", "Seen that one!", "Knew it!", "That one again?", "I know that throw!", "Try another!", "Old trick!", "Again? Ha!", "Lean!", "Not twice!", "Saw it coming!", "A new one, please!"] as const
/** Two balls in the air met. */
export const CLASH = ["Crunch!", "Snow meets snow!", "Pop!", "Head-on!", "Piff-paff!", "In mid-air!", "Bopp!", "Star burst!", "Clean stopped!", "Spa-poff!", "Fizz!", "Crackle!"] as const
export const HEAP = ["Whumph!", "From above!", "Look up!", "Slide!", "Timber-snow!", "Flomp!", "Down it comes!", "Off the bough!", "Shhhh-loomp!", "Snow shower!", "Heads!", "Plomp!"] as const
export const PARCEL = ["Parcel!", "Got it!", "Off the sled!", "Extra snow!", "Special delivery!", "Bonk, a box!", "Down it tumbles!", "Knocked loose!", "Snow inside!", "Bullseye!", "Post for you!", "Jingle!"] as const

/** What each says, laughing, with snow on its head. */
export const LAUGH: Readonly<Record<RivalId, readonly string[]>> = {
  hare: ["Hee-hee-hee!", "My ears!", "Again, again!", "Ha! Quick!", "Tickles!"],
  badger: ["Ho. Ho. Ho.", "That's... cold.", "Well now!", "Right in the stripes!", "Hmm-hmm-hmm!"],
  heron: ["Awk-ha-ha!", "Down my long neck!", "Kraa-hee!", "Goodness, snow!", "Oh, very good!"],
  mole: ["Snrk-snrk!", "Can't see! Ha!", "Goggles full!", "Who? Where?", "Found me!"],
  owl: ["Hoo-hoo-hoo!", "Who did that?", "Hoo, me!", "My earmuffs!", "Hoot!"],
  fox: ["Yip-yip!", "You saw me!", "Heh! Fair.", "My tail!", "Clever!"],
  moose: ["Mwah-ha-ha!", "Snow on my antlers!", "BRRRMF!", "Splendid!", "Oh, bother! Ha!"],
  hob: ["HOM HOM HOM!", "WARM SNOW!", "HILL LIKES SNOW!", "RUMBLE-HA!", "MORE! MORE!"],
}

/** The card, by who had more when the bell rang. */
export const ENDING: Readonly<Record<Winner, readonly string[]>> = {
  1: ["You won!", "Snow champion!", "Your yard!", "What an arm!", "You did it!", "Hooray!", "The snow is yours!", "Winner!", "Top of the drift!", "Three cheers!", "Well thrown!", "A win for you!"],
  2: ["They got more!", "Good and snowy!", "What a flurry!", "Snow everywhere!", "Brr, what a round!", "All white now!", "Snowed under!", "Hot cocoa time!", "They won that one!", "Shake off the snow!", "Mittens full!", "A snowy one!"],
  3: ["Just as many!", "All square!", "Even snow!", "Same and same!", "Nobody ahead!", "A tie!", "Snow for everyone!", "Side by side!", "Level at the bell!", "Matched!", "Equal mittens!", "You and they, the same!"],
}
export const TITLES = { yards: "Yards", tree: "The tree", end: "In by the fire", built: "Up it goes!", build: "Build one", shut: "The present stays tied", shutMore: "There will be another.", open: "Yours!" } as const
export const HOW = { drag: "Pull back, let go", tap: "Or tap: a soft lob", duck: "Tap your wall: duck, and make snowballs", hold: "Hold longer: a bigger ball" } as const
export const KEYS = "Arrows aim. Space throws; hold it for a bigger ball. C ducks." as const
/** All of it, for the tests. */
export const ALL_WORDS: readonly string[] = [...HIT, ...BIG, ...DODGE, ...STRUCK, ...CLASH, ...LEAN, ...HEAP, ...PARCEL, ...Object.values(LAUGH).flat(), ...Object.values(ENDING).flat(), ...Object.values(TITLES), ...Object.values(HOW), KEYS]
