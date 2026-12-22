// What Nod and the friends say. Short, warm, never about how well the child
// did in a way that could sting, and never the same line twice in a while.

export type Moment = "hello" | "match" | "streak" | "late" | "near" | "slip" | "swap" | "gust" | "dark" | "yawn" | "last" | "tired" | "idle" | "rose" | "errand"

const NOD: Record<Moment, readonly string[]> = {
  hello: ["Knock, knock…", "Mm? Visitors?", "Who is in today?", "I will just… rest here.", "Lovely hill, this.", "Mind the step.", "So many doors!", "Morning. Or is it?", "Do knock. They like it.", "I kept your spot warm.", "Shh. Listen at that one."],
  match: ["Home sweet home!", "In they go.", "Room for all.", "That’s them!", "Kettle’s on.", "Good neighbors.", "Knew each other at once.", "A happy door.", "Snug.", "Look at them.", "They brought cake.", "Boxes all moved.", "A fine pair.", "Welcome in!", "That makes a home.", "New curtains already."],
  streak: ["Another!", "And again!", "You hear them, don’t you?", "Whoosh!", "Look at you go.", "The whole street’s moving!", "I’m wide awake now.", "Don’t stop there!", "How do you do that?", "Bravo!", "The hill is humming."],
  late: ["They were waiting for you.", "There you are!", "Found at last.", "Worth the walk.", "Ah, that door.", "Together again.", "I’d nearly given up. Not you."],
  near: ["New faces.", "Now we know two more.", "Hello, and hello.", "Good to meet you both.", "Remember that one.", "Oh, who’s that?", "Nice slippers.", "Just looking.", "Noted.", "Not twins. Friends, though."],
  slip: ["They moved in my head too.", "Happens to me daily.", "One door over, maybe?", "Tricky hill.", "All doors look sleepy.", "Hm. Where was it…", "I’d have said the same.", "Someone’s giggling in there.", "Close. I think. Zzz.", "They’ll wait."],
  swap: ["Are those doors walking?", "Feet! It has feet!", "Off for a stroll.", "Now that’s not fair on me.", "Watch their feet.", "Swapping gardens.", "Better view there."],
  gust: ["Brr! Draft!", "Hold your hats!", "Whoo!", "Doors, please!", "The wind’s peeking.", "That woke me.", "Quick, look!"],
  dark: ["Who blew that out?", "Dark in there.", "Two eyes. Hello?", "Save the candles.", "Shh, night-time."],
  yawn: ["Yaaawn…", "Aaah-wuff!", "Pardon me!", "Big one.", "Mm. Back to sleep."],
  last: ["Just the last ones left.", "Nearly full!", "One more family.", "Almost everyone’s home."],
  tired: ["Still napping…", "Five more minutes.", "Zzz… later…", "Not yet. Dreaming.", "Mm… cheese…"],
  idle: ["Zzz…", "Take your time.", "I’m in no hurry.", "Any door at all.", "Listen… someone’s humming.", "Tap one. I’ll watch. Zzz."],
  rose: ["They’ve built on!", "Look at that house now!", "The village is growing!", "Did you see their roof?"],
  errand: ["A flower for the village!", "Errand done!", "That’s one planted."],
}

export type FriendMoment = "start" | "mine" | "theirs" | "miss" | "missYou" | "won" | "wonClose" | "lost" | "tied"
const COMMON: Record<FriendMoment, readonly string[]> = {
  start: ["Shall we?", "Nice hill, this.", "Hello, hello!", "Which door, which door…", "I brought biscuits."],
  mine: ["Ooh, got them!", "In they go!", "That’s a pair!", "Lucky knock.", "Yes!"],
  theirs: ["Nice one!", "Oh, well found!", "I was looking for those.", "They like you.", "Good ears!"],
  miss: ["Hm, no.", "Not them.", "Your turn!", "Oh, bother.", "Thought so. No."],
  missYou: ["My go!", "Thank you, noted.", "Ooh, let me.", "I saw that one."],
  won: ["Good game! Cake?", "Lovely game. Again?", "Come back soon!", "That was fun. More?", "I like this hill."],
  /** Won by a pair or two. */
  wonClose: ["That was close. Again?", "Phew. You had me there.", "So close! Cake?"],
  lost: ["You found so many!", "Wonderful! Again?", "I’ll practice. Well played!"],
  tied: ["Tea for both!", "Shake paws!", "Snap! Same."],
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

/** Picks a line, never one of the last few said. */
export class Lines {
  private readonly said: string[] = []
  private from(list: readonly string[]): string {
    const fresh = list.filter((l) => !this.said.includes(l))
    // All said lately: one of the longest unsaid.
    const pool = fresh.length > 0 ? fresh : [...list].sort((a, b) => this.said.lastIndexOf(a) - this.said.lastIndexOf(b)).slice(0, Math.ceil(list.length / 3))
    const line = pool[Math.floor(Math.random() * pool.length)] as string
    this.said.push(line)
    while (this.said.length > 26) this.said.shift()
    return line
  }
  nod(moment: Moment): string {
    return this.from(NOD[moment])
  }
  loved(who: string): string {
    return this.from(LOVED).replace("{who}", who.replace(/^The/, "the")).replace(/^t/, "T")
  }
  placed(what: string): string {
    return this.from(PLACED).replace("{what}", what)
  }
  friend(who: string, moment: FriendMoment): string {
    return this.from([...(OWN[who]?.[moment] ?? []), ...COMMON[moment]])
  }
}
/** What is said when something is set out in a garden. */
const LOVED = ["{who} love it!", "Just what {who} wanted!", "{who} cannot stop smiling.", "Look at {who} go!", "How did you know?"]
const PLACED = ["{what}. Very nice.", "{what}! Just here.", "{what}. Thank you!", "{what}? Why not!", "{what}. It suits the place."]
export const ALL_LINES: readonly string[] = [...Object.values(NOD).flat(), ...Object.values(COMMON).flat(), ...Object.values(OWN).flatMap((o) => Object.values(o).flat())]
