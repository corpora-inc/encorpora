// What the rivals say: short, in character, about what just happened, and
// never about how well the child plays. `Talk` deals each list like a deck,
// so a line does not come back until the rest have been heard.

import type { BotId } from "./bots.ts"
import type { Match } from "./match.ts"
import type { Side } from "./rules.ts"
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
    hello: ["Quack! Is it my turn?", "I like the wobbly pads.", "Splash, splash, hello!", "My feet are already wet!", "Hello! I brought my feet.", "Is this pad taken? Quack!", "I practised my splash!", "Can we play all day?", "Bubbles first, then frogs!", "I fluffed up just for you!", "Ready, steady, waddle!", "Look, the pond is awake!"],
    nice: ["Plop! There it goes.", "Ooh, a big hop!", "That one likes swimming.", "Wheee, over the top!", "Up and over! Quack!", "Can you do that again?", "Splish! He's all wet!", "Your frog has springs!", "He waved as he went by!", "I felt the drips!", "Hoppity! I like that.", "Now he can swim with me!"],
    wow: ["Hop hop! Again!", "I lost count!", "Boing! And boing!", "They flew like dragonflies!", "My tail feathers fell off!", "Quack quack quack quack!", "I need to sit down. Splash.", "That was a whole parade!", "Did they plan that?", "Who taught them to fly?", "I forgot how to blink!", "Even the reeds clapped!"],
    mine: ["Oh! Did I do that?", "Quack! I hopped!", "Sorry, was that yours?", "Hop! That was me! Me!", "I went over! I went OVER!", "Was that my foot?", "Oops-a-hop!", "Look what my toad did!", "He just jumped by himself!", "Quack! Sorry! Quack!", "That tickled my tummy!", "I'll dry your frog with a wing."],
    crownYou: ["Shiny hat!", "Ooh, can I hold it?", "It sparkles like water!", "It's bigger than my head!", "Do crowns float?", "A royal frog! I'll bow."],
    crownMe: ["I got a hat!", "Look, look, a crown!", "Does it fit my frog?", "Do I look taller?", "It keeps slipping off!", "King of the puddle!"],
    lost: ["Yay, you! Now let's swim.", "That was splashy!", "Quack-quack-hooray!", "My toads want bubbles now!", "You did it! Belly flop time!", "That was my best day!", "I'll tell my mum about you!"],
    won: ["Oh! Is it over? Again?", "Quack? I think I won.", "What a lovely puddle that was!", "Did I win? How? Quack?", "Let's do it all again!", "Ooh! Who wants to paddle?"],
    draw: ["Same same! Let's paddle.", "We both get a biscuit.", "Shall we share the pond?", "We match! Like socks!", "Both of us did it!", "Halfsies!"],
  },
  dozer: {
    hello: ["Mmm? Oh. Hello. Yawn.", "No hurry. Never any hurry.", "I packed a pillow.", "Wake me when it's my go.", "I set out yesterday to be here.", "Is it morning? Oh good.", "Let me fluff my shell.", "One move, then a snooze.", "I'm awake. Mostly.", "Off we go. Gently, now.", "Mmm. Nice soft pads.", "I dreamed about this game."],
    nice: ["Hm? Something splashed.", "My frog needed a bath.", "I saw that. Slowly.", "Oh. There was one there.", "There he goes. Bye-bye.", "A splash. How soothing.", "He'll sleep well tonight.", "Oh. That was quick of you.", "I was about to notice that.", "Mmm. Refreshing.", "My toad says it's warm in.", "Hop. I felt that in my shell."],
    wow: ["That woke me right up.", "So many splashes...", "I blinked. What happened?", "Now that was quick.", "My nightcap flew off!", "Was that thunder?", "I may need a second nap.", "All that in one go? Goodness.", "My eyes went on ahead of me.", "I'll remember that in my sleep.", "Nobody told me it was a race.", "I'm wide awake now. Oh dear."],
    mine: ["I hopped. I need a rest.", "Zoom. Snail zoom.", "That took all my puff.", "Fast, for me.", "There. Now I'll lie down.", "Even snails hop. Slowly.", "I'd been planning that for ages.", "Phew. What a gallop.", "Mind your frog, he's dripping.", "Whoosh. As we snails say.", "That was my hop for the week.", "Did anyone see? I was fast."],
    crownYou: ["A crown. Good for napping?", "Very shiny. Very bright.", "Mind the crown when you nap.", "Ooh. Use it as a pillow.", "How bright. Pass my eye mask.", "A crown already? I blinked."],
    crownMe: ["A crown! And a nap.", "I got here in the end.", "Slow and shiny.", "It took me all day. Lovely.", "It fits over my nightcap.", "A king-size bed at last."],
    lost: ["Well hopped. Goodnight.", "A lovely game. Yawn.", "You woke the whole pond.", "I dreamed you'd do that.", "You win. I'll dream of it.", "Beautifully done. Zzz.", "I must have dozed off!"],
    won: ["Oh. I finished first? Me?", "Slow wins sometimes.", "Don't tell the hares.", "Did I? I must be dreaming.", "What a surprise. For us both.", "Another? After a small nap."],
    draw: ["Even. Perfect nap weather.", "Let's all have a snooze.", "A tie. How restful.", "Nobody hurried. Perfect.", "A draw. Let's yawn on it.", "Even as a flat pillow."],
  },
  zizz: {
    hello: ["Zip! Ready? Go go go!", "Race you to the bank!", "Bzz! I'm already moving!", "Quick quick quick!", "You're here! Finally! Go!", "I did six laps already!", "Wings warm! Frogs ready!", "Blink and I'm gone!", "Bzz bzz! Which way? That way!", "First hop's the best hop!", "No brakes on this one!", "Hurry! I mean, hello!"],
    nice: ["Whoosh! Nice air!", "Zing, right over!", "Speedy!", "I felt the breeze!", "Up! Over! Splash! Yes!", "Turbo frog!", "You took the fast lane!", "Clean through the gap!", "He never saw you coming!", "Straight over the top!", "That had some buzz in it!", "Quick feet! Quick feet!"],
    wow: ["Zip and zip! Wow!", "Faster than my wings!", "That was a loop-the-loop!", "Do it in slow motion!", "My eyes can't keep up!", "You broke the hop limit!", "Whee! Loop! Loop! Loop!", "I got dizzy just watching!", "Four wings and I can't do that!", "That frog has a motor!", "Rewind! Rewind! Zip!", "Faster! No, wait, wow!"],
    mine: ["Zoom! Over I go!", "Bzzt! Coming through!", "Can't stop, hopping!", "Zip! Next!", "Beep beep! Over the top!", "Vroom! Sorry! Vroom!", "Too fast to stop!", "I took the short cut!", "Zzzip! And away!", "Up and gone!", "Look out below!", "That's how we buzz!"],
    crownYou: ["Whoosh, right to the bank!", "Crown! Now it turns too!", "Fast frog, that one!", "You found the finish line!", "Gold! For speed!", "A flying start for that frog!"],
    crownMe: ["All the way! Zip!", "Crown! Full speed back!", "Told you I'd race!", "Crown! Didn't even slow down!", "Bzz! Gold on my wings!", "I'd know that finish anywhere!"],
    lost: ["What a race! Again!", "Zoom, you got there!", "My wings are tired!", "Too quick for me!", "You left me in the breeze!", "You were a blur! Bzz!", "First place! That's you!"],
    won: ["Zip! Rematch? Rematch!", "Buzz buzz! One more lap!", "My wings are humming!", "I never even landed!", "Whew! What a sprint!", "Go again before I cool down?"],
    draw: ["A tie! Race again?", "Same time! Bzz!", "Neck and neck!", "Dead heat! Bzz!", "Two winners, one ribbon!", "Side by side at the line!"],
  },
  nibble: {
    hello: ["I brought snacks. For me.", "Frogs? I'd rather have reeds.", "Is that crumb yours?", "Let's play before lunch.", "I packed a lunch. And a lunch.", "These pads smell like salad.", "Shall we play for crumbs?", "I'm only here for the reeds.", "Mmm. What's that you're eating?", "One game, then elevenses.", "I tidied up. I ate it all.", "My whiskers say it's snack time."],
    nice: ["Hey, I was saving that!", "Munch. Fair's fair.", "One less at my table.", "You were hungry too!", "You took the cherry off the top!", "Down in one gulp!", "That toad was a biscuit!", "Crunch! Good hop!", "Someone has an appetite!", "Fine, but I get the crust.", "You've left crumbs in the water.", "Was that toad crunchy?"],
    wow: ["That was a whole meal!", "Leave some for me!", "A hop with seconds!", "My cheeks fell open!", "That's a five-star feast!", "More than a mouthful!", "I dropped my reed!", "Starter AND pudding!", "My tummy did a flip!", "Save me a spoonful!", "I'd need a bib for that!", "What a banquet!"],
    mine: ["Nom! Yes please.", "Can't leave a snack.", "Just a nibble.", "Tasty hop!", "Pop! Like a berry.", "That one was going spare.", "I followed my nose.", "Finders munchers!", "Crisp. Very crisp.", "I only meant to sniff it.", "A light bite between meals.", "Your frog says it's soup in there."],
    crownYou: ["Is that crown edible?", "Looks like a cheese ring.", "Fancy hat for dinner!", "Ooh, a jam tart! No? A crown?", "I'd trade you a carrot for it.", "Gold leaf! My favourite salad."],
    crownMe: ["A crown! Is it cake?", "Dinner in a crown. Posh.", "I'll keep crumbs in it.", "Now I'm the big cheese!", "A bowl! I mean, a crown!", "It holds six berries. I checked."],
    lost: ["You had the best bites!", "Well munched!", "Have a reed, you earned it.", "I'm full. Of admiration.", "Compliments to the hopper!", "Top marks from the chef!", "You win! Let's eat to that!"],
    won: ["Burp. Pardon me. Again?", "I found a crumb!", "Seconds?", "I'll share the prize. It's peas.", "Tasty game! One more bite?", "Phew. I've earned a pudding."],
    draw: ["Let's split the last reed.", "Half each. Fair.", "Even plates!", "Two spoons, one bowl.", "We'll cut the cake in half.", "Nobody goes home hungry."],
  },
  mossback: {
    hello: ["This bank is mine. Come try.", "I sat here before the reeds.", "Slow feet, thick shell.", "Mind the moss, please.", "I've swept the bank for you.", "My shell and I are ready.", "Wipe your feet, young frogs.", "I built this wall in the spring.", "Come in slowly. I'll wait.", "A fine day to stand still.", "The moss likes visitors.", "Knock first. Then hop."],
    nice: ["Hm. A crack in my wall.", "The bank felt that.", "Good footwork.", "I shall patch that.", "You found the loose stone.", "That's one brick out.", "I heard that through my shell.", "Neatly stepped.", "There goes my gatepost.", "You've been studying walls.", "A tidy bit of climbing.", "I'll grow moss over that gap."],
    wow: ["You cleared my garden path!", "My shell is rattling!", "Straight through the wall!", "I've not seen that in years.", "That took out the whole hedge!", "My flower fell off!", "I shall need a bigger wall!", "I had to pull my head in!", "Even the stones moved over!", "You came in by the roof!", "A hundred years, and never that!", "My garden! My lovely garden!"],
    mine: ["Step on my bank? Hop.", "The wall hops back.", "Patience pays.", "Off my moss, thank you.", "That path is closed today.", "I've stood here for just that.", "Slow and over.", "You leaned on the wrong wall.", "Mind the step. Ah. Too late.", "The gate swings both ways.", "Old legs still hop.", "A stone rolls when it's ready."],
    crownYou: ["You got past me. Well, well.", "Someone found the gate.", "A crown on my own bank!", "I see the wall has a door.", "Welcome to my bank, Your Majesty.", "You climbed it. Well done, frog."],
    crownMe: ["I walked all that way.", "Took me ages. Worth it.", "Moss and gold. Handsome.", "I'll plant it. See if it grows.", "I set off last Tuesday for this.", "A crown on moss. Very smart."],
    lost: ["My bank is yours today.", "Even old walls open.", "I'll tell the reeds of this.", "Solid hopping, friend.", "I'll build it higher. Come back.", "You knew just where to push.", "The bank is glad of the company."],
    won: ["The bank held. This time.", "Come knock again.", "Old shells know old tricks.", "Still standing. Shall we again?", "The moss sends its thanks.", "I shall sweep up. Then again?"],
    draw: ["Neither wall fell.", "A fair, firm draw.", "Let's sit in the sun.", "Two walls, one garden.", "We both stood firm.", "Good stones, good neighbours."],
  },
  tumble: {
    hello: ["Watch my paws. Or don't!", "I have a trick. Or five.", "Catch! Oh wait, wrong game.", "Slide in, water's lovely!", "Roll up, roll up!", "For my first trick: hello!", "Is that a frog behind your ear?", "I juggle better than I play.", "Pick a pad, any pad!", "Tonight only: me!", "I've been rehearsing. Badly.", "Drum roll, please! Thank you."],
    nice: ["Ha! Was that bait? Maybe!", "Ooh, you took it!", "Are you sure about that one?", "Splash! Love it.", "You saw through that one!", "Who told you how it's done?", "The frog vanishes! Splash!", "Hey, that was MY big finish!", "A hop right up my sleeve!", "Smooth! Were there wires?", "You'd do well in a circus!", "I nearly dropped my hat!"],
    wow: ["I'm stealing that trick!", "Encore! Encore!", "Did you see that? You did!", "Somersault of the day!", "Stop the show! Stop the show!", "They'll want your autograph!", "I threw my hat in the air!", "No net! They did it with no net!", "That's going in my act!", "Somersaults! And a dry landing!", "The crowd goes wild! That's me!", "How? No, don't tell me. How?"],
    mine: ["Ta-da!", "Nothing up my sleeve!", "Tricky-tricky!", "And over we tumble!", "Hey presto! Wet frog!", "Look over there! Hop!", "The old switcheroo!", "I never do that one twice.", "Abracadabra-hop!", "It's all in the whiskers.", "And the frog goes... there!", "Mind the puddle, folks!"],
    crownYou: ["Now THAT is showbiz!", "Crown trick! Good one!", "Take a bow, frog!", "A star is born! Ribbit!", "Lights! Crown! Action!", "Give that frog a dressing room!"],
    crownMe: ["And for my next trick...", "Pulled it out of a hat!", "Roll the drums!", "Behold! The great Toadini!", "I'd like to thank my hat.", "Is this thing on? My crown?"],
    lost: ["You out-tricked the otter!", "Bravo! Bravo! Bravo!", "I tumbled into that one!", "Teach me that someday!", "You stole the show!", "Curtain down! What a finish!", "I bow. Lower. Splash."],
    won: ["Want to see how I did it?", "Trick of the tail! Again?", "Even I gasped!", "Same time tomorrow? Or now?", "I fooled even myself!", "And that's the matinee! Encore?"],
    draw: ["We fooled each other!", "Mirror trick! A tie!", "Both bow. Ready?", "A double act! I knew it!", "We both pulled out rabbits!", "Share the bow with me!"],
  },
  duskwing: {
    hello: ["The pond is quiet. Begin.", "Whooo moves first?", "I saw you coming at noon.", "The moon is watching too.", "Hoo. The stars are out for this.", "Softly now. The reeds sleep.", "I have been awake for you.", "Good evening, small hopper.", "My eyes are open. Both of them.", "A night for long thoughts.", "Hoo goes there? Ah. You.", "The moths and I are ready."],
    nice: ["I heard that feather-soft.", "Hoo. A clean hop.", "Yes. I wondered about that.", "The dark has eyes. So do you.", "Hoo. I turned my head too late.", "Quiet, and quick. Very owl.", "You see in the dark as well.", "That one fell like a star.", "A small splash at midnight.", "Hoo. The shadow moved.", "I had wondered who would find it.", "Well spotted, night eyes."],
    wow: ["Hoo! Even the moon blinked.", "I did not see that. I!", "A hop worth losing sleep for.", "My head turned right around.", "Hoo hoo hoo! Forgive me. Hoo!", "The stars came down to look!", "I dropped a feather!", "My eyes have never been so big.", "The whole night heard that!", "I must write that on the moon.", "Even the bats stopped!", "I shall tell the other owls."],
    mine: ["Silent wings.", "I waited for that one.", "Hoo. As the night goes.", "One shadow fewer.", "A hush, and then a hop.", "I saw it by starlight.", "Hoo. It was the hour for it.", "Down from the dark.", "My wings make no sound.", "The night has long legs.", "Patience has feathers.", "One less light on the water."],
    crownYou: ["A crown by moonlight.", "It shines. I must squint.", "Wise frog, that one.", "A little moon of its own.", "Hoo. Gold, even at night.", "The stars make room for it."],
    crownMe: ["Now I see both ways.", "A crown for the night watch.", "Hoo. It suits the dark.", "A lantern for my head.", "Now the dark has a king.", "Hoo. I shall sleep in it. By day."],
    lost: ["Dawn already. Well hopped.", "You saw further than I.", "Hoo. I'll think of this all day.", "The night is yours.", "Hoo. The dawn chorus is for you.", "You flew where I could not.", "I will be up all night over that."],
    won: ["The night is long. Again?", "Hoo. I shall hoot of this one.", "I'd watch that game twice.", "The dark was kind to me. Again?", "Hoo. You lit up the whole pond.", "The stars are still out. Again?"],
    draw: ["Dusk and dawn. Even.", "Neither blinked.", "Hoo. A balanced night.", "Half moon. Half each.", "Hoo. Night and day agree.", "Two owls on one branch."],
  },
  moonfin: {
    hello: ["The water remembers you.", "I was here before the pads.", "Drop a pebble. We begin.", "Rings within rings.", "See the gold ripple? That is me.", "Slowly. The water is listening.", "I have kept your place.", "Rain began this pond. So did I.", "Come. The deep is clear today.", "A leaf falls. It is your turn.", "The lilies told me you were near.", "I have all the time there is."],
    nice: ["A ripple.", "The pond moves for you.", "So. The current turns.", "I felt that at the bottom.", "A small light, sinking.", "The lilies lean your way.", "I swam aside for that.", "The water smiles.", "Yes. That is how rain moves.", "A pebble, well thrown.", "The bottom of the pond hums.", "One circle, going out."],
    wow: ["That made waves.", "In a hundred years, thrice.", "The deep applauds.", "Even stones looked up.", "The moon fell in to see.", "All my scales stood up.", "I have waited so long for that.", "A waterfall, going upward!", "The oldest stone laughed.", "The river stopped to look.", "Every lily opened at once.", "I felt the sea move."],
    mine: ["The water takes a turn.", "Still water, sudden tail.", "A ripple of my own.", "So the river bends.", "The deep breathes in.", "A shadow passes under.", "So the rain comes down.", "The current had one more turn.", "I rise. I am gone again.", "Water finds the way.", "Slow fin, sudden wave.", "The pond closes over it."],
    crownYou: ["The moon in your hair.", "Gold floats today.", "A second sun on the pond.", "The sun comes to swim.", "Your frog wears the morning.", "A light I can see from below."],
    crownMe: ["An old crown, worn again.", "It was under a stone.", "The moon returns my hat.", "It has been a hundred winters.", "The water gives it back.", "Heavy, and very old. Like me."],
    lost: ["I will tell this to the river.", "The pond has a new song.", "Swim proudly, small legend.", "At last. A wonder.", "The lilies will bow to you.", "I have learned something. At last.", "You are the rain and the river."],
    won: ["The tide goes out, and in.", "Come back with the moon.", "Good water, good game.", "Listen. The pond asks again.", "You made the deep water move.", "The moon will wait. So will I."],
    draw: ["Two rings, meeting.", "The water is level.", "The scales of the pond are even.", "The river meets itself.", "Two moons on one water.", "Still. And still. And even."],
  },
}

/** What is so on the pond when a line is said. */
export type Facts = {
  /** Frogs or toads hopped in the turn just made. */
  readonly hops: number
  /** The child makes the first move of a game just begun. */
  readonly begins: boolean
  /** Whoever is crowned now is the first of either side. */
  readonly firstCrown: boolean
  /** It ended with every frog of the loser's hopped. */
  readonly cleared: boolean
  /** One frog, or none, was between the two, and as good as. */
  readonly close: boolean
  /** Close, and the winner had a single frog left. */
  readonly last: boolean
}
export const NO_FACTS: Facts = { hops: 1, begins: false, firstCrown: false, cleared: false, close: false, last: false }

/** Lines that claim something, each with what must be so. No other list may claim it. */
export const CLAIMS: readonly { readonly bot: BotId; readonly moment: Moment; readonly when: keyof Facts | "three"; readonly lines: readonly string[] }[] = [
  { bot: "dabble", moment: "wow", when: "three", lines: ["Hop hop hop! Again!", "Boing, boing, boing!"] },
  { bot: "dozer", moment: "hello", when: "begins", lines: ["You start. I'll catch up."] },
  { bot: "zizz", moment: "wow", when: "three", lines: ["Zip-zip-zip! Wow!"] },
  { bot: "zizz", moment: "crownYou", when: "firstCrown", lines: ["You beat me to the bank!"] },
  { bot: "zizz", moment: "crownMe", when: "firstCrown", lines: ["First to the bank! Zip!"] },
  { bot: "nibble", moment: "wow", when: "three", lines: ["A three-course hop!", "Starter, main AND pudding!"] },
  { bot: "nibble", moment: "lost", when: "cleared", lines: ["You finished every last bite!", "You licked the plate clean!"] },
  { bot: "nibble", moment: "won", when: "cleared", lines: ["I found the last crumb!"] },
  { bot: "tumble", moment: "wow", when: "three", lines: ["Triple somersault, dry landing!"] },
  { bot: "dabble", moment: "won", when: "close", lines: ["You nearly had me! Splash!", "Quack! That was SO close!"] },
  { bot: "dabble", moment: "won", when: "last", lines: ["One more hop and you had me!"] },
  { bot: "dozer", moment: "won", when: "close", lines: ["Close. I nearly woke up.", "By the tip of my shell.", "That was near. I felt it."] },
  { bot: "zizz", moment: "won", when: "close", lines: ["Photo finish! Again?", "That was close by a wing!", "By a whisker! And I have none!"] },
  { bot: "nibble", moment: "won", when: "close", lines: ["By one bite! One bite!", "Close! My tummy did a flip!"] },
  { bot: "nibble", moment: "won", when: "last", lines: ["Close! I was down to crumbs.", "You almost had my last crust."] },
  { bot: "mossback", moment: "won", when: "close", lines: ["The moss held on. Only just.", "You had me rocking there."] },
  { bot: "mossback", moment: "won", when: "last", lines: ["One more push and it falls."] },
  { bot: "tumble", moment: "won", when: "close", lines: ["I nearly dropped that one!", "Phew! No net, that time!", "So close! I forgot my trick!"] },
  { bot: "duskwing", moment: "won", when: "close", lines: ["Hoo. That was a near thing.", "A feather between us.", "You were one star away."] },
  { bot: "moonfin", moment: "won", when: "close", lines: ["A ripple between us.", "The water was nearly yours.", "So near. The deep held still."] },
]
export const holds = (when: keyof Facts | "three", f: Facts): boolean => (when === "three" ? f.hops >= 3 : when === "hops" ? f.hops > 0 : f[when])

/** What is so of a game as it stands, the last move just made. */
export function factsOf(match: Match): Facts {
  const last = match.log[match.log.length - 1]
  const { over, rules } = match
  const loser: Side = over?.winner === 1 ? -1 : 1
  // Frogs left count only where they decide it.
  const close = over !== null && over.winner !== 0 && rules.goal === "last" && Math.abs(match.frogs(1) - match.frogs(-1)) <= 1 && Math.abs(match.strength(1) - match.strength(-1)) <= 1.5
  return {
    hops: last?.caps.length ?? 0,
    begins: match.log.length === 0 && match.turn === 1,
    firstCrown: match.crownsMade === 1,
    cleared: over?.why === "cleared" && rules.goal === "last" && match.frogs(loser) === 0,
    close,
    last: close && match.frogs(over?.winner === 1 ? 1 : -1) === 1,
  }
}

/** Notices in play, beside the pond and never over it (`placeToast`). A pond's rule and a bend's turn are told in the same place. */
export const NOTICES = {
  repeat: "Same pond again! Once more is a tie.",
  quiet: "Only crowns are moving. Soon it is a tie.",
  must: "A hop must be taken!",
  friend: "A crowned friend comes along!",
  fewer: "First crown wins. Fewer toads this time!",
  minute: "Nearly time to go!",
  last: "Last hops!",
} as const

/** On a turned pond the rival counts, so what wins is said again at every hop: of the child's frogs still to lose, and of its own. */
export const turnedLine = (left: number, whose: "yours" | "mine"): string =>
  whose === "yours" ? (left === 1 ? "One left! Lose it and win!" : `${left} left! Lose them all!`) : left === 1 ? "Hooray! Only one left for me!" : `Hooray! ${left} left for me!`

export class Talk {
  private readonly decks = new Map<string, string[]>()
  private readonly last = new Map<string, string>()
  private readonly rng: Rng

  constructor(rng: Rng) {
    this.rng = rng
  }

  /** A line that is true: of those that claim something, only what the facts bear out. */
  say(bot: BotId, moment: Moment, facts: Facts = NO_FACTS): string {
    const claims = CLAIMS.filter((c) => c.bot === bot && c.moment === moment && holds(c.when, facts)).flatMap((c) => c.lines)
    // A close game is worth saying so.
    if (moment === "won" && facts.close) return this.deal(`${bot} close`, CLAIMS.filter((c) => c.bot === bot && c.moment === moment && (c.when === "close" || c.when === "last") && holds(c.when, facts)).flatMap((c) => c.lines))
    return this.deal(`${bot} ${moment}`, [...LINES[bot][moment], ...claims])
  }

  /** Hello, another every game for a dozen games: told by how many have been played, for each visit begins its decks anew. */
  hello(bot: BotId, games: number, facts: Facts = NO_FACTS): string {
    const list = [...LINES[bot].hello, ...CLAIMS.filter((c) => c.bot === bot && c.moment === "hello" && holds(c.when, facts)).flatMap((c) => c.lines)]
    // The one that claims something takes its turn first.
    return (games % 7 === 0 && list.length > 12 ? list[12] : list[(games * 5) % 12]) as string
  }

  /** The next from any list, dealt like a deck: never the same twice running. A list may change between: what is no longer in it is passed over. */
  deal(key: string, list: readonly string[]): string {
    const can = new Set(list)
    let deck = this.decks.get(key)?.filter((x) => can.has(x))
    if (!deck || deck.length === 0) {
      deck = this.rng.shuffle([...list])
      if (deck.length > 1 && deck[deck.length - 1] === this.last.get(key)) deck.reverse()
    }
    const line = deck.pop() as string
    this.decks.set(key, deck)
    this.last.set(key, line)
    return line
  }
}

/** Words over the water when a hop goes on, by how many it took. */
export const HOPS: Record<2 | 3 | 4 | 5, readonly string[]> = {
  2: ["Double hop!", "Hop, hop!", "Two at once!", "Skip-skip!", "Splish, splash!", "Hop and a hop!", "Over and over!", "Two wet toads!", "Plip! Plop!", "Bouncy bouncy!", "There and there!", "Double splash!"],
  3: ["Triple hop!", "Hop, skip, jump!", "Three in a row!", "Splash parade!", "What a leap!", "Three-toad tango!", "Boing! Boing! Boing!", "Up, up and over!", "One, two, THREE!", "Lily express!", "The pond's gone wild!", "Hat-trick hopper!"],
  4: ["Four! Four!", "Mega hop!", "Pond-shaker!", "Leap of legend!", "Flying frog!", "Splashquake!", "Four in a row!", "Unstoppa-hop!"],
  5: ["HOPTASTIC!", "The whole pond!", "Frog of the year!", "RIBBIT ROCKET!", "The great leap!", "Hop of the century!"],
}

/** The words on the card when a game is won, or is not. */
export const WON: readonly string[] = ["The pond is yours!", "Croak of triumph!", "Hop hop hooray!", "Lily legend!", "What a splash!", "Ribbit royalty!", "Top of the pads!", "The frogs are singing!", "Hooray for the hoppers!", "Pads of glory!", "The reeds are cheering!", "Hip hip hop-ray!"]
export const LOST: readonly string[] = ["Good game!", "That was fun!", "Splashy one!", "The pond says encore!", "Hop back in!", "The lilies want another!", "Dry off, hop on!", "That was a good one!", "Shake off the drips!", "The frogs want more!", "Well hopped, everyone!", "A game to croak about!"]
export const DREW: readonly string[] = ["Even pond!", "A tie on the tide!", "Shake wet hands!", "Level water!", "Same splash, both sides!", "Half the pond each!", "Nobody takes the pond home!", "Friends all round!"]
export const SOLVED: readonly string[] = ["Solved!", "Just so!", "Clever hops!", "Plip, plop, done!", "Neat as a newt!", "Toad-ally right!", "Smooth water!", "That's the one!", "Every hop in place!", "The owl is nodding!", "Clear as spring water!", "Solved, with a splash!"]
/** Only when the lamp was never lit. */
export const SOLVED_ALONE: readonly string[] = ["You saw it!", "Sharp eyes!", "All by yourself!"]
export const AWAY: readonly string[] = ["It slipped away. Look again!", "The reeds got in the way!", "Another pad, maybe?", "The rival wriggled out!", "Ooh! Try a different hop.", "Hop back. What else is there?", "That one floats off. Again?", "The toad found a gap!", "Not that pad. Which one?", "Shake it off. Look again.", "It wriggled free this time!", "Hm! There's a better hop."]
