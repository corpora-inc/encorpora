// What the rivals say: short, in character, about what just happened, and
// never about how well the child plays. `Talk` deals each list like a deck,
// so a line does not come back until the rest have been heard.

import type { BotId } from "./bots.ts"
import type { Rng } from "./rng.ts"

export type Moment =
  | "hello"
  /** The child hopped one. */
  | "nice"
  /** The child hopped two or more. */
  | "wow"
  /** The rival hopped. */
  | "mine"
  | "crownYou"
  | "crownMe"
  /** The child won. */
  | "lost"
  /** The rival won. */
  | "won"
  | "draw"

export const LINES: Record<BotId, Record<Moment, readonly string[]>> = {
  dabble: {
    hello: ["Quack! Is it my turn?", "I like the wobbly pads.", "Splash, splash, hello!", "My feet are already wet!"],
    nice: ["Plop! There it goes.", "Ooh, a big hop!", "That one likes swimming.", "Wheee, over the top!"],
    wow: ["Hop hop hop! Again!", "I lost count!", "Boing, boing, boing!", "They flew like dragonflies!"],
    mine: ["Oh! Did I do that?", "Quack! I hopped!", "Sorry, was that yours?", "My first hop today!"],
    crownYou: ["Shiny hat!", "Ooh, can I hold it?", "It sparkles like water!"],
    crownMe: ["I got a hat!", "Look, look, a crown!", "Does it fit my frog?"],
    lost: ["Yay, you! Now let's swim.", "That was splashy!", "Quack-quack-hooray!", "All my frogs are bathing!"],
    won: ["Oh! Is it over? Again?", "Quack? I think I won.", "Beginner's puddle!"],
    draw: ["Same same! Let's paddle.", "We both get a biscuit.", "Nobody sank!"],
  },
  dozer: {
    hello: ["Mmm? Oh. Hello. Yawn.", "No hurry. Never any hurry.", "I packed a pillow.", "Wake me when it's my go."],
    nice: ["Hm? Something splashed.", "My frog needed a bath.", "I saw that. Slowly.", "Oh. There was one there."],
    wow: ["That woke me right up.", "So many splashes...", "I blinked. What happened?", "Now that was quick."],
    mine: ["I hopped. I need a rest.", "Zoom. Snail zoom.", "That took all my puff.", "Fast, for me."],
    crownYou: ["A crown. Good for napping?", "Very shiny. Very bright.", "Mind the crown when you nap."],
    crownMe: ["A crown! And a nap.", "I got here in the end.", "Slow and shiny."],
    lost: ["Well hopped. Goodnight.", "A lovely game. Yawn.", "You woke the whole pond.", "I dreamed you'd do that."],
    won: ["Oh. I finished first? Me?", "Slow wins sometimes.", "Don't tell the hares."],
    draw: ["Even. Perfect nap weather.", "Let's both lie down.", "A tie. How restful."],
  },
  zizz: {
    hello: ["Zip! Ready? Go go go!", "Race you to the bank!", "Bzz! I'm already moving!", "Quick quick quick!"],
    nice: ["Whoosh! Nice air!", "Zing, right over!", "Speedy!", "I felt the breeze!"],
    wow: ["Zip-zip-zip! Wow!", "Faster than my wings!", "That was a loop-the-loop!", "Do it in slow motion!"],
    mine: ["Zoom! Over I go!", "Bzzt! Coming through!", "Can't stop, hopping!", "Zip! Next!"],
    crownYou: ["You beat me to the bank!", "Crown! Now it turns too!", "Fast frog, that one!"],
    crownMe: ["First to the bank! Zip!", "Crown! Full speed back!", "Told you I'd race!"],
    lost: ["What a race! Again!", "Zoom, you got there!", "My wings are tired!", "Too quick for me!"],
    won: ["Zip! Rematch? Rematch!", "Photo finish! Again?", "That was close by a wing!"],
    draw: ["A tie! Race again?", "Same time! Bzz!", "Neck and neck!"],
  },
  nibble: {
    hello: ["I brought snacks. For me.", "Frogs? I'd rather have reeds.", "Is that crumb yours?", "Let's play before lunch."],
    nice: ["Hey, I was saving that!", "Munch. Fair's fair.", "One less at my table.", "You were hungry too!"],
    wow: ["That was a whole meal!", "Leave some for me!", "A three-course hop!", "My cheeks fell open!"],
    mine: ["Nom! Yes please.", "Can't leave a snack.", "Just a nibble.", "Tasty hop!"],
    crownYou: ["Is that crown edible?", "Looks like a cheese ring.", "Fancy hat for dinner!"],
    crownMe: ["A crown! Is it cake?", "Dinner in a crown. Posh.", "I'll keep crumbs in it."],
    lost: ["You ate up the whole pond!", "Well munched!", "Have a reed, you earned it.", "I'm full. Of admiration."],
    won: ["Burp. Pardon me. Again?", "I found the last crumb!", "Seconds?"],
    draw: ["Let's split the last reed.", "Half each. Fair.", "Even plates!"],
  },
  mossback: {
    hello: ["This bank is mine. Come try.", "I sat here before the reeds.", "Slow feet, thick shell.", "Mind the moss, please."],
    nice: ["Hm. A crack in my wall.", "The bank felt that.", "Good footwork.", "I shall patch that."],
    wow: ["You cleared my garden path!", "My shell is rattling!", "Straight through the wall!", "I've not seen that in years."],
    mine: ["Step on my bank? Hop.", "The wall hops back.", "Patience pays.", "Off my moss, thank you."],
    crownYou: ["You got past me. Well, well.", "Someone found the gate.", "A crown on my own bank!"],
    crownMe: ["I walked all that way.", "Took me ages. Worth it.", "Moss and gold. Handsome."],
    lost: ["My bank is yours today.", "Even old walls open.", "I'll tell the reeds of this.", "Solid hopping, friend."],
    won: ["The bank held. This time.", "Come knock again.", "Old shells know old tricks."],
    draw: ["Neither wall fell.", "A fair, firm draw.", "Let's sit in the sun."],
  },
  tumble: {
    hello: ["Watch my paws. Or don't!", "I have a trick. Or five.", "Catch! Oh wait, wrong game.", "Slide in, water's lovely!"],
    nice: ["Ha! Was that bait? Maybe!", "Ooh, you took it!", "Are you sure about that one?", "Splash! Love it."],
    wow: ["I'm stealing that trick!", "Encore! Encore!", "Did you see that? You did!", "Somersault of the day!"],
    mine: ["Ta-da!", "Nothing up my sleeve!", "Tricky-tricky!", "And over we tumble!"],
    crownYou: ["Now THAT is showbiz!", "Crown trick! Good one!", "Take a bow, frog!"],
    crownMe: ["And for my next trick...", "Pulled it out of a hat!", "Roll the drums!"],
    lost: ["You out-tricked the otter!", "Bravo! Bravo! Bravo!", "I tumbled into that one!", "Teach me that someday!"],
    won: ["Want to see how I did it?", "Trick of the tail! Again?", "Even I gasped!"],
    draw: ["We fooled each other!", "Mirror trick! A tie!", "Both bow. Ready?"],
  },
  duskwing: {
    hello: ["The pond is quiet. Begin.", "Whooo moves first?", "I saw you coming at noon.", "The moon is watching too."],
    nice: ["I heard that feather-soft.", "Hoo. A clean hop.", "Yes. I wondered about that.", "The dark has eyes. So do you."],
    wow: ["Hoo! Even the moon blinked.", "I did not see that. I!", "A hop worth losing sleep for.", "My head turned right around."],
    mine: ["Silent wings.", "I waited for that one.", "Hoo. As the night goes.", "One shadow fewer."],
    crownYou: ["A crown by moonlight.", "It shines. I must squint.", "Wise frog, that one."],
    crownMe: ["Now I see both ways.", "A crown for the night watch.", "Hoo. It suits the dark."],
    lost: ["Dawn already. Well hopped.", "You saw further than I.", "Hoo. I'll think of this all day.", "The night is yours."],
    won: ["The night is long. Again?", "Hoo. That was a near thing.", "I'd watch that game twice."],
    draw: ["Dusk and dawn. Even.", "Neither blinked.", "Hoo. A balanced night."],
  },
  moonfin: {
    hello: ["The water remembers you.", "I was here before the pads.", "Drop a pebble. We begin.", "Rings within rings."],
    nice: ["A ripple.", "The pond moves for you.", "So. The current turns.", "I felt that at the bottom."],
    wow: ["That made waves.", "In a hundred years, thrice.", "The deep applauds.", "Even stones looked up."],
    mine: ["The water takes a turn.", "Still water, sudden tail.", "A ripple of my own.", "So the river bends."],
    crownYou: ["The moon in your hair.", "Gold floats today.", "A second sun on the pond."],
    crownMe: ["An old crown, worn again.", "It was under a stone.", "The moon returns my hat."],
    lost: ["I will tell this to the river.", "The pond has a new song.", "Swim proudly, small legend.", "At last. A wonder."],
    won: ["The tide goes out, and in.", "Come back with the moon.", "Good water, good game."],
    draw: ["Two rings, meeting.", "The water is level.", "Neither rose nor sank."],
  },
}

export class Talk {
  private readonly decks = new Map<string, string[]>()
  private readonly last = new Map<string, string>()
  private readonly rng: Rng

  constructor(rng: Rng) {
    this.rng = rng
  }

  say(bot: BotId, moment: Moment): string {
    return this.deal(`${bot} ${moment}`, LINES[bot][moment])
  }

  /** The next from any list, dealt like a deck: never the same twice running. */
  deal(key: string, list: readonly string[]): string {
    let deck = this.decks.get(key)
    if (!deck || deck.length === 0) {
      deck = this.rng.shuffle([...list])
      if (deck.length > 1 && deck[deck.length - 1] === this.last.get(key)) deck.reverse()
      this.decks.set(key, deck)
    }
    const line = deck.pop() as string
    this.last.set(key, line)
    return line
  }
}

/** Words over the water when a hop goes on, by how many it took. */
export const HOPS: Record<2 | 3 | 4 | 5, readonly string[]> = {
  2: ["Double hop!", "Hop, hop!", "Two at once!", "Skip-skip!", "Splish, splash!"],
  3: ["Triple hop!", "Hop, skip, jump!", "Three in a row!", "Splash parade!", "What a leap!"],
  4: ["Four! Four!", "Mega hop!", "Pond-shaker!", "Leap of legend!"],
  5: ["HOPTASTIC!", "The whole pond!", "Frog of the year!"],
}

/** The words on the card when a game is won, or is not. */
export const WON: readonly string[] = ["The pond is yours!", "Croak of triumph!", "Hop hop hooray!", "Lily legend!", "What a splash!", "Ribbit royalty!", "Top of the pads!", "The frogs are singing!"]
export const LOST: readonly string[] = ["Good game!", "What a match!", "Splashy one!", "The pond says encore!", "So many hops!", "That was close to the reeds!", "Dry off, hop on!"]
export const DREW: readonly string[] = ["Even pond!", "A tie on the tide!", "Shake wet hands!", "Level water!"]
export const SOLVED: readonly string[] = ["Solved!", "Just so!", "Clever hops!", "Plip, plop, done!", "Neat as a newt!", "You saw it!", "Toad-ally right!", "Smooth water!"]
export const AWAY: readonly string[] = ["It slipped away. Look again!", "So close to the reeds!", "Another pad, maybe?", "The rival wriggled out!", "Ooh! Try a different hop.", "Nearly! What else is there?"]
