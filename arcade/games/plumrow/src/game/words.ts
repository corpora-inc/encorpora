// What the animals say. Each has its own lines for the moments that matter,
// and shares the rest in its own way. A line said is not said again until the
// others have had their turn. Nothing here ever judges the child's play: an
// animal that wins talks about the game, or about itself.

import type { AnimalId } from "../core/animals.ts"
import { CLOSE, FLOOR, LONG, QUICK, SLANTS, type Tale, TRAP, type When } from "./tale.ts"

export type Moment =
  | "hello" // a game begins
  | "again" // another game with the same animal
  | "back" // a game kept from last time goes on
  | "ready" // the child has one place to win
  | "two" // the child has two places to win
  | "blocked" // the child stopped a row
  | "stopped" // the animal stopped a row
  | "near" // the animal has a place to win
  | "undo"
  | "wait" // the child is taking a while
  | "pull"
  | "dew"
  | "won" // the animal won
  | "lost" // the child won
  | "shared"
  | "second" // a second chance

type Lines = Partial<Record<Moment, readonly string[]>>

const OWN: Readonly<Record<AnimalId, Lines>> = {
  nodkin: {
    hello: ["Mm? Oh. A game. Lovely.", "I was only resting my eyes.", "Wake me when it's my turn.", "Is it plum time already?"],
    again: ["Again? I just got comfy.", "One more, then a nap.", "Five more minutes. Then plums."],
    back: ["Oh, you're back. I dozed off here."],
    ready: ["Did something move?", "Hm? What are you looking at?", "I feel like I'm forgetting something."],
    two: ["Was I meant to be watching those?", "Oh, two of them. That's cozy."],
    near: ["I think I had a plan. It was warm.", "Three of mine! Or am I seeing double?"],
    stopped: ["Oh! I was looking after all.", "My paw did that by itself."],
    won: ["Oh, a row! That woke me up.", "Did I dream that row?", "Goodness. Was that me?"],
    lost: ["Four! You did it while I yawned.", "I'll dream about that one.", "Lovely row. Goodnight.", "Zzz… oh! Well played."],
    wait: ["Take your time. I'm fine here.", "Zzz…"],
  },
  pipwick: {
    hello: ["Hello hello! Where will you land?", "I saw you coming from up there!", "Ready? I'm ready. I was ready first!", "Pip pip! Let's play!"],
    again: ["Again! Again!", "Same branch, new game!", "I was hoping you'd say that!"],
    back: ["You're back! I kept your branch!"],
    ready: ["Ooh, that's a nice spot. Is it yours?", "Wait, wait, what's that one doing?"],
    two: ["Which one do I sit on?", "I've only got two feet!"],
    near: ["I'm next to you, and next to me!", "Look, look, look! Three!"],
    stopped: ["My perch now!", "Hop! Got there first."],
    won: ["I just kept landing near you!", "Four! I'm going to sing about it!", "It worked! Following you worked!"],
    lost: ["What a row! Sing it with me!", "You flew right past me!", "Next time I'll land somewhere else.", "Chirp! That was beautiful!"],
    wait: ["Any branch will do!", "I'll hum while you think. Hmm hm hmm."],
  },
  mumble: {
    hello: ["Ah. Company. Where's the ground?", "I know my rows. The flat ones.", "Mind the molehill. It's my chair.", "I can smell plums from here."],
    again: ["Down we dig again.", "Let me polish these first.", "Once more, from the bottom."],
    back: ["Ah, those footsteps. It's you again."],
    ready: ["Something smells like three.", "Is that a row, or a smudge?"],
    two: ["I can hear trouble. In stereo.", "Two tunnels at once? Goodness."],
    near: ["I've dug a nice little row here.", "Three deep. Splendid earth."],
    stopped: ["I felt that one coming.", "Somebody filled in my tunnel."],
    won: ["I won? Read it to me again.", "Low and steady, that's my way.", "Four! I counted them by paw."],
    lost: ["Sideways AND up? My poor glasses.", "Oh, it slants! They always slant.", "A fine row. I'll take your word for it.", "Never saw it. Truly."],
    wait: ["Good soil takes time.", "I've waited longer for a turnip."],
  },
  bristlenub: {
    hello: ["Nothing gets past me. Hello.", "I've checked the fence twice.", "Careful of the prickles.", "I brought a leaf. It's lucky."],
    again: ["Back to my post.", "The fence is mended. Go on.", "I counted my prickles. All here."],
    back: ["I guarded it while you were out."],
    ready: ["I see that. I see everything.", "Halt! Who goes there?"],
    two: ["I can't guard two gates!", "Oh, thistles. There are two."],
    near: ["I wasn't even attacking!", "That one built itself."],
    stopped: ["Not through this gate.", "Closed for the evening.", "That's what prickles are for."],
    won: ["The best attack is a good fence.", "I only meant to stand there.", "Safe and sound. And four in a row."],
    lost: ["Right over the fence! Bravo.", "I'll need a taller hedge.", "You found the gap. I'll mend it.", "That got past every prickle."],
    wait: ["I'll keep watch while you think.", "No rush. I'm rolled up nicely."],
  },
  thumpkin: {
    hello: ["Ready steady GO!", "Bet I can get four before you blink!", "My foot is already thumping!", "I ran here. Twice."],
    again: ["Faster this time!", "Round and round we go!", "I didn't even sit down!"],
    back: ["There you are! I ran laps!"],
    ready: ["Whoa whoa whoa!", "Hey, that's my move!"],
    two: ["Two at once?! I can't run both ways!", "Oh, hop."],
    near: ["Thump thump thump! One more!", "Nearly there nearly there!"],
    stopped: ["Leapt right in!", "Skid! Got it!"],
    won: ["Finish line! Best race all day.", "Phew! I nearly tripped on the last one.", "Four! Want to run it back?"],
    lost: ["You were faster! My ears are spinning.", "Zoom! Straight past me!", "What a finish!", "I need a carrot and a rematch."],
    wait: ["I'll do a lap while you think.", "Thump… thump… thump…"],
  },
  hazelnip: {
    hello: ["I've hidden something in the middle.", "Careful, I count my fruit.", "Hello. My cheeks are full. Excuse me.", "One for now, three for winter."],
    again: ["I kept your seat warm.", "Same tree? Same tree.", "I've stored up some new ideas."],
    back: ["Nobody touched a thing. I counted."],
    ready: ["Hm. I was saving that place.", "Hands off my acorns."],
    two: ["I only have one acorn for two gaps.", "You've been gathering, too."],
    near: ["I put three away for later.", "It's nearly winter for this row."],
    stopped: ["I had one saved for that.", "Into the winter store."],
    won: ["Patience and acorns. That is the trick.", "Saved the best one till last.", "Four, all put away."],
    lost: ["You found my hiding place!", "I'll bury that memory somewhere.", "That's going in my diary.", "Nibbles! What a neat row."],
    wait: ["I'll just count these again.", "Think. I've got snacks."],
  },
  brockle: {
    hello: ["Evening. Pull up a stump.", "There's no hurry in an orchard.", "I like the quiet places near the top.", "Let's see how it fills up."],
    again: ["Another? The kettle's still warm.", "Slowly does it."],
    back: ["Right where we left it."],
    ready: ["Mm. I counted that one.", "That's a good plum you've placed."],
    two: ["Well now. That's proper farming.", "I count two. That's one too many."],
    near: ["It'll be ripe in a while.", "That space up there is mine, I think."],
    stopped: ["Thought you might.", "Steady on."],
    won: ["It all filled up just so.", "Every place gets its plum at last.", "Good long game, that."],
    lost: ["Well I'll be. What a row.", "You out-waited a badger.", "I'll take my hat off to that.", "Fine work. Fine work."],
    wait: ["Take the whole evening.", "Good thinking sounds like this."],
  },
  russetail: {
    hello: ["Why, hello. I've been expecting you.", "Watch my paws. Or don't.", "Every fence has a gap.", "Shall we be clever together?"],
    again: ["Oh, I do like a challenge.", "New tricks, same fox."],
    back: ["I didn't move a thing. Promise."],
    ready: ["Clever. I see it.", "Now what might that be for?"],
    two: ["Two traps? That's MY trick!", "Oh, you ARE good."],
    near: ["Look over here. Not there. Here.", "Do mind that corner."],
    stopped: ["I left that door open on purpose.", "Almost, almost."],
    won: ["One paw here, one paw there. Voilà.", "It was behind you the whole time.", "You nearly had my tail."],
    lost: ["Outfoxed! Me! Marvelous.", "Teach me that one.", "I'll be thinking of that all night.", "Take a bow. No, really."],
    wait: ["I can wait. I'm very good at it.", "Mm, yes, think about it."],
  },
  hoolow: {
    hello: ["Whooo is it? Ah. You.", "I have watched this trellis grow.", "The night is long. So is my patience.", "Sit. The stars are out."],
    again: ["The moon has moved. We may begin.", "Once more, then. Whooo first?"],
    back: ["The plums waited. So did I."],
    ready: ["I heard that plum land.", "Ah. There is the thread."],
    two: ["Two… In a hundred autumns, seldom.", "Whooo taught you that?"],
    near: ["This was written ten plums ago.", "Listen. It is almost over."],
    stopped: ["As the wind foretold.", "I was there before you were."],
    won: ["You lasted long into the night.", "Few see so far. Look again.", "A good game sounds like wings."],
    lost: ["The owl… bows.", "I shall remember this a hundred autumns.", "Tonight the stars are yours.", "I shall tell the moon about this."],
    wait: ["Stillness is a move, too.", "I have all night. I always do."],
  },
}

/** Anybody's lines. */
const ANY: Record<Moment, readonly string[]> = {
  hello: ["Nice day for plums.", "You first, or me?", "I saved you the good side.", "The branches are full today.", "Mind the ladder!", "Pick a place, any place.", "Shall we?", "Smells like jam already.", "Let's fill it up."],
  again: ["All swept up. Ready?", "I hoped you would stay.", "Here come the plums!", "There's always room for more.", "Round we go.", "The ladder's still up.", "The basket's full again.", "Again? Again!", "Shake the branches!", "Fresh trellis, fresh start."],
  back: ["Now, where were we?", "All just as you left it.", "On we go, then.", "I saved your place."],
  ready: ["Oh! Look at that.", "Hmm. That's a good place.", "I'd better look closely.", "What are those doing together?", "My, that's tidy.", "You're up to something.", "Is it warm, or is it me?", "I see a little gap there.", "That's coming along nicely.", "Well, well, well.", "Hm! I felt a breeze."],
  two: ["Oh dear, oh dear.", "Both at once!", "Now that's a pickle.", "This way? No, that way!", "I need more paws.", "Which one? WHICH one?", "Oh, that's crafty.", "Next time I'll bring a friend.", "They're everywhere!", "Left and right at once?", "Somebody planned that."],
  blocked: ["Oh! You saw it.", "I wanted that place!", "Good eyes.", "So close!", "You were watching!", "Rats. I mean, no offense to rats.", "Nicely stopped.", "And I'd told nobody!", "Right on top of it!", "That was my best spot.", "Snug as a cork.", "Oh, you don't miss much."],
  stopped: ["Mine now.", "Excuse me, just squeezing in.", "Plop!", "I'll just sit here.", "Pardon me, coming through.", "This place is taken.", "I had a feeling.", "Tucked right in.", "There. Cozy.", "Just in time!", "Shuffle over, please."],
  near: ["Ooh. Ooh!", "I like how this is going.", "Don't look up there.", "Oh, this is exciting.", "Is that mine? It is!", "Look at them all lined up.", "One little gap left.", "My tummy's fluttering.", "Shh. I'm counting.", "They do look nice together.", "I can nearly taste the jam."],
  undo: ["Whoops, back up it goes.", "That never happened.", "Up, up, up.", "I saw nothing.", "Plums can fly?"],
  wait: ["Whenever you like.", "Lovely breeze.", "I'm not going anywhere.", "Hum de dum."],
  pull: ["Hey! They all moved!", "Rumble, rumble.", "Careful under there!", "Everything's shuffled!"],
  dew: ["Ooh, shiny.", "That one's mine too, you know.", "Sparkly!"],
  won: ["That made my day.", "I'll put these in a pie.", "You kept me guessing.", "What fun that was.", "I had to look twice.", "The plums liked me today.", "Ooh, a whole row!", "That was a close one.", "What a game!", "Want another go?", "Jam for tea!", "My row! Look, look!", "I'm as surprised as you are.", "I shall tell my cousins."],
  lost: ["Hooray for you!", "What a row!", "You did it!", "I didn't see that coming.", "That one goes in the cellar.", "Look at it bloom!", "Oh, well picked!", "The whole orchard saw that.", "Petals everywhere!", "I'm beaten, and I don't mind a bit.", "Show me how that went again.", "Your row! Listen to it hum.", "Now that is a row."],
  shared: ["Not a place left! Let's share.", "Nobody wins, everybody has jam.", "Full to the top! Well, well.", "A whole trellis, and not one row. Wow."],
  second: ["Shake the branch! Let's see…", "Look, they're coming back out!", "Go on, then. Let's try that bit again."],
}

/** Lines that claim something about the game that has ended, and when it is so. */
export const ONLY_WHEN: Readonly<Record<string, When>> = {
  "Low and steady, that's my way.": FLOOR,
  "Sideways AND up? My poor glasses.": SLANTS,
  "Oh, it slants! They always slant.": SLANTS,
  "Phew! I nearly tripped on the last one.": CLOSE,
  "You were faster! My ears are spinning.": QUICK,
  "It all filled up just so.": LONG,
  "Every place gets its plum at last.": LONG,
  "Good long game, that.": LONG,
  "You out-waited a badger.": LONG,
  "One paw here, one paw there. Voilà.": TRAP,
  "You nearly had my tail.": CLOSE,
  "You lasted long into the night.": LONG,
  "That was a close one.": CLOSE,
}

const COUNTS = /\b(three|four)\b/i

/** Said in quick succession, or many lines apart: never the same one soon. */
export class Words {
  private readonly said = new Map<string, number>()
  private count = 0
  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  /**
   * `n` is how many make a row: a line that counts to four is not said where it
   * takes five. `tale` is the game that has ended: with none, nothing is claimed of it.
   */
  say(who: AnimalId, moment: Moment, n = 4, tale: Tale | null = null): string {
    const fits = (line: string) => {
      const when = ONLY_WHEN[line]
      return (n === 4 || !COUNTS.test(line)) && (!when || (tale !== null && when(tale)))
    }
    const own = (OWN[who][moment] ?? []).filter(fits)
    // Its own lines twice as likely as anybody's.
    const all = [...own, ...own, ...ANY[moment].filter(fits)]
    const oldest = (line: string) => this.said.get(line) ?? -1
    const waiting = all.filter((line) => oldest(line) < 0)
    let line: string
    if (waiting.length > 0) line = waiting[Math.floor(this.random() * waiting.length)] as string
    else {
      // All said: one of the older half, so it does not run in the same order either.
      const sorted = [...new Set(all)].sort((a, b) => oldest(a) - oldest(b))
      line = sorted[Math.floor(this.random() * Math.max(1, Math.floor(sorted.length / 2)))] as string
    }
    this.count += 1
    this.said.set(line, this.count)
    return line
  }
}

/** Every line there is: for the tests. */
export const ALL_LINES: readonly string[] = [...new Set([...Object.values(OWN).flatMap((o) => Object.values(o).flat()), ...Object.values(ANY).flat()])]
