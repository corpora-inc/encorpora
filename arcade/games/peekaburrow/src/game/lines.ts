// What Nod and the friends say. Short, warm, never about how well the child
// did in a way that could sting, and never the same line twice in a while.

import { Fresh } from "../../../../parts/rng/index.ts"
import type { Turned } from "../core/game.ts"

export type Moment = "hello" | "back" | "match" | "streak" | "late" | "near" | "slip" | "met" | "same" | "swap" | "gust" | "dark" | "yawn" | "last" | "full" | "tired" | "idle" | "rose" | "errand"

const NOD: Record<Moment, readonly string[]> = {
  hello: ["Knock, knock…", "Mm? Visitors?", "Who is in today?", "I will just… rest here.", "Lovely hill, this.", "Mind the step.", "So many doors!", "Morning. Or is it?", "Do knock. They like it.", "Shh. Listen at that one."],
  back: ["I kept your spot warm.", "Look again. I forgot too.", "Good morning again!", "Where were we?", "Everyone waited for you.", "A fresh look for you.", "Back! They’re waving.", "Same doors. New day."],
  match: ["Home sweet home!", "In they go.", "Room for all.", "That’s them!", "Kettle’s on.", "Good neighbors.", "Knew each other at once.", "A happy door.", "Snug.", "Look at them.", "They brought cake.", "Boxes all moved.", "A fine pair.", "Welcome in!", "That makes a home.", "New curtains already."],
  streak: ["Another!", "And again!", "You hear them, don’t you?", "Whoosh!", "Look at you go.", "The whole street’s moving!", "I’m wide awake now.", "Don’t stop there!", "How do you do that?", "Bravo!", "The hill is humming.", "Three doors ahead of me.", "You’ve been here before!"],
  late: ["They were waiting for you.", "There you are!", "Found at last.", "Worth the walk.", "Ah, that door.", "Together again.", "I’d nearly given up. Not you.", "So that’s where.", "The long way round. Pretty.", "They had the tea ready.", "Nobody minds the wait.", "Oh, clever door."],
  near: ["New faces.", "Now we know two more.", "Hello, and hello.", "Good to meet you both.", "Remember that one.", "Oh, who’s that?", "Nice slippers.", "Just looking.", "Noted.", "Not twins. Friends, though.", "Pleased to meet you.", "Hm! Keep that in a pocket.", "Somebody waved.", "A nice hallway, that one."],
  slip: ["They moved in my head too.", "Happens to me daily.", "One door over, maybe?", "Tricky hill.", "All doors look sleepy.", "Hm. Where was it…", "I’d have said the same.", "Someone’s giggling in there.", "Close. I think. Zzz.", "They’ll wait.", "That door again! Hello.", "I dreamt it was there.", "Left, I thought. Or not.", "Even doors forget."],
  // Each of these is so of the turn it is said after (`afterMiss`), and what it advises is the way on: lines.test.ts.
  met: ["We’ve met those.", "Old friends! Try a new door?", "They said hello already.", "New doors like a knock too.", "Somebody else is waiting.", "I know them. Who else is in?", "Round we go. Another door?", "Try one we haven’t met.", "There’s a door over there…", "Who haven’t we met yet?", "Some door’s had no knock yet.", "Still at home, I see. Who’s new?"],
  same: ["Same doors. Same faces.", "Those again! Try a new door?", "Those, together again.", "Back already? They’re flattered.", "Still not twins. A new door?", "They haven’t changed, you know.", "We did those. Who’s new?", "Same knock, same slippers.", "Them again! Somebody else?", "Together again. Not twins.", "I’ve seen this bit. New door?", "They waved last time too."],
  swap: ["Are those doors walking?", "Feet! It has feet!", "Off for a stroll.", "Now that’s not fair on me.", "Watch their feet.", "Swapping gardens.", "Better view there.", "Mind the flowers!", "Left foot, right foot.", "Who taught doors to walk?", "Good morning, door. Off out?", "They like the exercise."],
  gust: ["Brr! Draft!", "Hold your hats!", "Whoo!", "Doors, please!", "The wind’s peeking.", "That woke me.", "Quick, look!", "My blanket!", "Someone left a hill open.", "Peek while it lasts!", "Whoosh. Hello, all.", "That tickled."],
  dark: ["Who blew that out?", "Dark in there.", "Two eyes. Hello?", "Save the candles.", "Shh, night-time.", "The lamp’s asleep too.", "I like it dim.", "Blink. Blink.", "Who was it, now?", "Cozy, isn’t it?", "A good dark for napping.", "Hold on to that face."],
  yawn: ["Yaaawn…", "Aaah-wuff!", "Pardon me!", "Big one.", "Mm. Back to sleep.", "Oh! That was all of them.", "Hoo-aaah.", "Did I do that?", "Excuse my draft.", "Best one today.", "Did you see them jump?", "There. Now I can sleep."],
  last: ["Just the last ones left.", "Nearly full!", "One more family.", "Almost everyone’s home.", "One door short of a party.", "Only one bell left to ring.", "Somebody’s nearly home.", "Two doors. Who, I wonder?"],
  full: ["Everyone’s home!", "Listen to them all!", "The whole hill’s lit!", "Look at that. All of them.", "Lamps on, everybody!", "What a hill!", "Now it’s a street.", "Music! Somebody dance.", "I’m up! I’m up. Hooray!", "Goodness. A party.", "Every window warm.", "Wave back! They’re waving."],
  tired: ["Still napping…", "Five more minutes.", "Zzz… later…", "Not yet. Dreaming.", "Mm… cheese…", "Shh. A good bit’s coming.", "A few more knocks first.", "Mmf. Pillow.", "I yawned it all out."],
  idle: ["Zzz…", "Take your time.", "I’m in no hurry.", "Any door at all.", "Listen… someone’s humming.", "Tap one. I’ll watch. Zzz.", "There’s no hurry on a hill.", "I count sheep. One. Zzz.", "Listen for the slippers.", "Clouds are nice today."],
  rose: ["They’ve built on!", "Look at that house now!", "The village is growing!", "Did you see their roof?", "New window! Fancy.", "Hammering. Lovely sound.", "They do like you.", "A bit more house!"],
  errand: ["A flower for the village!", "Errand done!", "That’s one planted.", "Dig, plop, pat. A flower.", "One more bloom!", "The bees will be pleased.", "Pinned to the errand board.", "That’s a job well dug."],
}

export type FriendMoment = "start" | "mine" | "theirs" | "miss" | "missYou" | "won" | "wonClose" | "lost" | "tied"
const COMMON: Record<FriendMoment, readonly string[]> = {
  start: ["Shall we?", "Nice hill, this.", "Hello, hello!", "Which door, which door…", "I brought biscuits.", "Lovely doors.", "After you, or after me?", "I’m all warmed up."],
  mine: ["Ooh, got them!", "In they go!", "That’s a pair!", "Lucky knock.", "Yes!", "There they are!", "Listening helped.", "Hooray, a pair!"],
  theirs: ["Nice one!", "Oh, well found!", "I was looking for those.", "They like you.", "Good ears!", "Oh, sharp eyes!", "I nearly had those.", "Hooray for them!"],
  miss: ["Hm, no.", "Not them.", "Your turn!", "Oh, bother.", "Thought so. No.", "Nobody I know.", "Wrong slippers.", "Close the door, brr.", "Over to you!"],
  missYou: ["My go!", "Thank you, noted.", "Ooh, let me.", "I saw that one.", "Ooh, thank you.", "Now, where was that…", "My turn to knock.", "I’ll take a peek."],
  won: ["Good game! Cake?", "Lovely game. Again?", "Come back soon!", "That was fun. More?", "I like this hill.", "Let’s go round again!", "You made me think.", "Same time tomorrow?"],
  /** Won by a pair or two: one pair the other way, and it is a tie or the child's. */
  wonClose: ["That was close. Again?", "Phew. You had me there.", "So close! Cake?", "One pair the other way!", "My heart’s still thumping.", "A hair’s breadth. Tea?", "You nearly had me."],
  lost: ["You found so many!", "Wonderful! Again?", "I’ll practice. Well played!", "Hip hip hooray for you!", "How do you hold them all?", "I’ll tell everyone at tea.", "That was a treat to watch."],
  tied: ["Tea for both!", "Shake on it!", "Snap! Same.", "Half a cake each!", "Even as two socks.", "Nobody lost a thing."],
}
const OWN: Record<string, Partial<Record<FriendMoment, readonly string[]>>> = {
  dabble: { miss: ["Oops! Hee hee!", "Was that a door?", "I forgot what I was doing!", "Puddles are easier.", "Quack! No."], mine: ["Did I do that?!", "A pair! By accident!", "Quack-a-doo!"], theirs: ["Ooh, I saw those! Maybe!", "Wheee!", "How did you know?"], won: ["I won? I WON? How?", "Even I’m surprised!"] },
  velvet: { miss: ["Next door, I meant.", "Is it this one? No.", "I left my glasses home.", "Blurry, very blurry."], mine: ["By smell, that one.", "Digging pays."], start: ["Point me at the hill.", "I’ll feel my way."] },
  nibble: { miss: ["Quick quick quick—no!", "Too fast!", "Next, next!", "Eek, wrong."], mine: ["Zip! Mine!", "Fast paws!", "Snap!"], missYou: ["Quick, my go!", "Me me me!"] },
  bumble: { miss: ["Hmmm. No.", "Take it slow.", "Never mind. Honey?", "Oh well."], mine: ["Slow and sure.", "Mmm. There.", "Told you. Slowly."], start: ["No rush. Honey?", "Sit, sit."] },
  clover: { miss: ["I heard wrong.", "Ears down.", "Hm! Not her cousin."], mine: ["I heard them giggle.", "All ears!", "That’s my cousin!"], theirs: ["Good ears you’ve got.", "You heard it too!"] },
  russet: { miss: ["Just as I planned.", "I’ll keep that to myself.", "Interesting…", "A small detour."], mine: ["Naturally.", "Clever, no?", "As expected."], theirs: ["Hm! Sharp.", "You’re watching me.", "Well, well."], missYou: ["Thank you kindly.", "How generous."] },
  moonwit: { miss: ["A considered choice.", "Patience.", "The night is long."], mine: ["Indeed.", "Third door, as I recall.", "It was so.", "Whoo else?"], theirs: ["Most wise.", "Remarkable.", "I approve."], lost: ["In all my years… well done!", "Teach me that."] },
}

/** What a miss alone calls for: a new door only when that is the way on, and "the same" only when they are. */
export const afterMiss = (t: Turned): "met" | "same" | "slip" | "near" => t.again ?? (t.slip ? "slip" : "near")

/** Picks a line, never one of the last few said. */
export class Lines {
  private readonly fresh = new Fresh()
  nod(moment: Moment): string {
    return this.fresh.from(NOD[moment])
  }
  /** For the layout walk: a card says the longest of what it might, so whether it fits is no matter of chance. */
  longest = false
  private card(list: readonly string[]): string {
    return this.longest ? list.reduce((a, b) => (b.length > a.length ? b : a)) : this.fresh.from(list)
  }
  /** Over the card of a full hill. */
  title(): string {
    return this.card(TITLES)
  }
  gold(): string {
    return this.card(GOLD)
  }
  /** Over the card of a match. */
  match(result: "won" | "lost" | "tied"): string {
    return this.card({ won: WON, lost: LOST, tied: TIED }[result])
  }
  /** What a friend says on the card after a match. */
  onCard(who: string, moment: FriendMoment): string {
    return this.card([...(OWN[who]?.[moment] ?? []), ...COMMON[moment]])
  }
  loved(who: string): string {
    return this.fresh.from(LOVED).replace("{who}", who.replace(/^The/, "the")).replace(/^t/, "T")
  }
  placed(what: string): string {
    return this.fresh.from(PLACED).replace("{what}", what)
  }
  friend(who: string, moment: FriendMoment): string {
    return this.fresh.from([...(OWN[who]?.[moment] ?? []), ...COMMON[moment]])
  }
}
const TITLES = ["All home!", "What a day!", "Every door found!", "Full house!", "Sweet dreams, hill!", "Kettles on!", "Everyone’s in!", "Slippers on!", "Room for everybody!", "A hill of friends!", "Lights in every window!", "Tea for the whole hill!", "Nobody left outside!", "Knock, knock, all found!"]
/** Over golden daisies: every petal kept, Nod left asleep, and no pair shown by the wind. Each is so of every such hill. */
const GOLD = ["Not a petal out of place!", "Golden, every one!", "Nod slept right through.", "Not one petal fell!", "Pure gold.", "The bees came to look.", "Nine petals, three times!", "Every petal, every door!", "He never even stirred.", "Three small suns!", "Shh. He’s still asleep.", "That’s what gold looks like."]
/** Over a match won, after the first; lost; and tied. Each is so of any such match. */
const WON = ["You found more!", "What a match!", "More of the flags are yours!", "Well found!", "Your half is the big half!", "A fine day for you!", "You knew those doors!", "Hats off to you!", "Sharp ears today!", "Look at all your homes!", "You had this hill!", "Three cheers for you!"]
const LOST = ["Good match!", "What a hill that was!", "Everybody’s home!", "Tea for everyone!", "Nobody left outside!", "Well knocked!", "A full hill! Thank you!", "Shake on it!", "That was a good one!", "Lamps on, everybody!", "Every door found!", "A hill for two!"]
const TIED = ["A tie!", "Same for both!", "Level!", "As many as each other!", "Half a hill each!", "Even as two socks!"]
/** What is said when something is set out in a garden. */
const LOVED = ["{who} love it!", "Just what {who} wanted!", "{who} cannot stop smiling.", "Look at {who} go!", "How did you know?"]
const PLACED = ["{what}. Very nice.", "{what}! Just here.", "{what}. Thank you!", "{what}? Why not!", "{what}. It suits the place."]
/** The lines that say what doors these were, for the test that holds them to it. */
export const AGAIN = { met: NOD.met, same: NOD.same }
export const ALL_LINES: readonly string[] = [...TITLES, ...GOLD, ...WON, ...LOST, ...TIED, ...Object.values(NOD).flat(), ...Object.values(COMMON).flat(), ...Object.values(OWN).flatMap((o) => Object.values(o).flat())]
