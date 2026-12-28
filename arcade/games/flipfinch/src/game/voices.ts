// What each bird says, in its own way: Pud thinks every tower is a pond, Crumb
// counts supper, Quill hardly speaks. A dozen of each, so that none comes back
// within a dozen matches with that bird (`lineOf`). Each kind stands with what
// must be true for it. Nothing here names time or points, and nothing judges
// the child.

import type { RivalId } from "../core/rivals.ts"

export type Voice = {
  /** As it sits down. */
  readonly hello: readonly string[]
  /** The child turned {n}, three or more. */
  readonly turned: readonly string[]
  /** The bird turned {n}, three or more. */
  readonly took: readonly string[]
  /** The child has a bird where nobody can turn it. */
  readonly kept: readonly string[]
  /** The bird has nowhere to land: the child goes again. */
  readonly stuck: readonly string[]
  /** The child has nowhere to land: the bird goes again. */
  readonly again: readonly string[]
}
export type Said = keyof Voice

export const VOICES: Readonly<Record<RivalId, Voice>> = {
  pud: {
    hello: ["Splash! Hello!", "Is this the pond?", "I like it here. And here!", "Quack! You came!", "I brought my feet!", "Where is the water?", "Is it a bath day?", "I walked here! Both feet!", "Hello, big wall!", "My mama is a boat. I think.", "I can almost fly!", "Do these holes have fish?"],
    turned: ["{n}! Do it again!", "Whoosh! {n} splashes!", "{n} went flippy!", "Quack! {n}!", "Ooh, {n} dizzy ducks!", "{n}? I can count to that!", "Hee hee! {n} tumbles!", "They went plop! {n} plops!", "{n}! My feet are clapping!", "Wait, those {n} were mine?", "{n} wet feathers!", "{n} at once! Like puddles!"],
    took: ["I did {n}? By accident!", "Oops! {n}!", "{n} came with me! Why?", "{n} ducklings! Follow me!", "Splish! {n}!", "I sat down and {n} turned!", "Quack quack! That's {n}!", "{n}! Is that a lot?", "Look, Mama! {n}!", "I tripped on {n} birds!", "All {n} want a swim!", "{n}! I meant to do one."],
    kept: ["That spot is dry. You keep it.", "I can't paddle there!", "Snug as a duck!", "I pushed. It won't budge!", "That one has good boots.", "Your bird found a nice rock.", "No splashing that one!", "It is stuck like mud. Good!", "That bird can nap now.", "Can I sit there too? No?", "Your finch dropped anchor!", "That one floats for ever."],
    stuck: ["No puddle for me! You go!", "I'll wiggle. You go again!", "My feet fit nowhere! Go on!", "All full! Your turn again!", "I'll blow bubbles. Go again!", "Nowhere to plop! You go!", "I looked twice. You go!", "Quack? No room. Go again!", "I'll hop on the spot. You go!", "You go! I'll watch the clouds.", "No pond for Pud! Go again!", "I am a very still duck. Go!"],
    again: ["Me again? Splash!", "You wait, I waddle!", "Is it still me? Quack!", "Two goes! Two feet!", "No perch for you? I'll go!", "I go again. Paddle paddle!", "Hold my bubble!", "One more plop for me!", "You sit. I splash!", "Again! I like again!", "My go! Then you!", "Duck, duck... duck again!"],
  },
  crumb: {
    hello: ["Mine, mine, all mine!", "I can fit so many!", "Crumbs? Birds? Both!", "Quick, quick, quick!", "Did anyone say snack?", "I had lunch. I want lunch.", "Is that toast? No? Fine.", "More is more!", "I counted twelve. I want all.", "Room for one more crumb!", "Hop, hop, gobble!", "I smell biscuits!"],
    turned: ["Hey! My {n} snacks!", "{n}? That was my supper!", "You took {n}! I had plans!", "{n} gone? I licked those!", "Put back {n}! Please?", "{n}! What a big bite!", "There go {n} crumbs!", "{n}! Were you hungry too?", "I was saving those {n}!", "{n} at one go! Teach me!", "My tummy counted {n}!", "Ooh! {n}! With butter?"],
    took: ["{n}! Yum, yum, yum!", "{n} for my pocket!", "I'll have those {n}!", "{n} with jam on!", "Gobble! {n}!", "Who wants {n}? I do!", "{n}! And no crumbs left!", "Second helping! {n}!", "{n} is a good lunch.", "Come to Crumb! All {n}!", "A plate of {n}, please!", "Nibble nibble {n}!"],
    kept: ["That one is glued on!", "Hmph. Too tough to chew.", "I can't nibble that one!", "That bun won't come loose!", "You locked the cupboard!", "I tugged it. Nope!", "That is your crumb for good.", "It's stuck like toffee!", "No bites out of that one!", "Lid on tight, that one.", "I wanted that crust!", "That one is off my menu!"],
    stuck: ["Nothing on my plate! You go!", "Empty cupboard! Go again!", "No crumbs for Crumb! You go!", "I'll chew my toe. Go again!", "Kitchen shut! Your turn!", "Not one bite! Go again!", "My plate is bare. You go!", "Fine! I'll eat a leaf. Go!", "My beak is bored. You go!", "No seat at the table! You go!", "I'll sniff about. You go!", "Tummy says wait. Go again!"],
    again: ["Second helping! Me again!", "You wait, I munch!", "More for me? Oh yes!", "I go again! Extra gravy!", "Two scoops for Crumb!", "No seat for you? I'll go!", "Still my turn! Still hungry!", "One more bite!", "Pass the birds! My go!", "Hold my biscuit!", "Me again! Crunch!", "Dessert! My turn!"],
  },
  wicket: {
    hello: ["Corners! I love corners.", "Watch my tail go!", "Race you to the edge.", "Up and down, up and down.", "Ready? Tail up!", "First to a corner!", "I ran all the way here.", "My tail is early. I am not.", "On your marks!", "Zip! Hello! Zip!", "I never stand still. See?", "Lap one!"],
    turned: ["{n}! Did you run up?", "Zoom! {n}!", "{n} in one lap!", "My tail missed all {n}!", "{n}! That was a sprint!", "{n}! Even my tail stopped.", "Whoa, {n} at a gallop!", "{n} passed me!", "You flew past {n}!", "{n}! Who was the starter?", "Flag up! {n}!", "Slow down! {n}?"],
    took: ["Zip! {n}!", "{n} on the way past!", "Tail flick! {n}!", "{n} at full tilt!", "I ran by and {n} turned!", "{n}! And still running!", "Dash! {n}!", "Whisk! {n} of them!", "{n} round the bend!", "Try to catch these {n}!", "{n}! New lap record!", "Hop, skip, {n}!"],
    kept: ["You got there first!", "Ooh, I was racing for that!", "That one crossed the line.", "Parked for good!", "My tail can't sweep that one.", "Nobody laps that bird.", "Brakes on, that one!", "That is a finishing post!", "I skidded right past it!", "It won't move? Not a wag?", "That bird has a front seat.", "Pole place! It's yours."],
    stuck: ["Track closed! You go!", "I'm at a red light. Go!", "No road! Go again!", "Pit stop for me. You go!", "Flat tyre! Go again!", "I'll run on the spot. You go!", "Road works! Your turn!", "My tail says pass. You go!", "Boxed in! Go again!", "You go! I'll stretch.", "No lane for me! Go on!", "I'll wave the flag. Go!"],
    again: ["Extra lap! Me again!", "You rest, I run!", "Still my lap!", "Green light! I go again!", "No lane for you? Zip, me!", "Twice round for me!", "Hop aside! My go again!", "Tail's still going! So am I!", "Me again! Vroom!", "One more dash!", "I'm not even puffed! My go!", "Back in a wag! My turn!"],
  },
  rosehip: {
    hello: ["So many places to sit!", "Room for everyone.", "Hello, hello, neighbor.", "I keep my doors open.", "Come in, come in!", "I swept every step!", "The kettle is on.", "Have you met the wall?", "I sing at the gate at six.", "Mind the mat!", "What a lovely street!", "I know everybody here."],
    turned: ["{n} new neighbors for you!", "Oh! {n} moved next door!", "{n}! I'll bake a cake!", "{n} went visiting!", "Wave to those {n} for me!", "{n} all at once? A party!", "I'll miss those {n}!", "{n}! Do they like tea?", "{n} packed their bags!", "My street is {n} short!", "{n}! They looked happy!", "Off go {n}. Write to me!"],
    took: ["{n} came for tea!", "Welcome, all {n}!", "{n} more chairs, please!", "Come in, you {n}!", "{n} at my door!", "I waved and {n} came!", "{n} guests! Wipe your feet!", "My house is {n} louder!", "{n}! Pull up a perch!", "{n} for the choir!", "Hello, hello... {n} hellos!", "{n}! I'll fetch more cups!"],
    kept: ["That one has its own key.", "A home for good. How nice!", "I'll knit it a doormat.", "It has put up curtains!", "That bird is not moving out.", "Settled! I'll bring a plant.", "Its name is on the door.", "Nobody will turn that one.", "It pays no rent there!", "I knocked. It's staying.", "Oh, a house with a view!", "A very good address."],
    stuck: ["Every door is shut! You go!", "I'll water the pots. You go!", "Nobody's home! Go again!", "I'll wait on the step. You go!", "After you, neighbor!", "No room at the inn! You go!", "I rang. No answer. You go!", "My gate is stuck. Go again!", "I'll chat to the wall. You go!", "The street is full! You go!", "I'll hum. You go again!", "You first! And you second!"],
    again: ["I'll just pop in again!", "No chair for you? I'll go!", "Me again! Only me!", "Wait on the porch, dear one!", "One more visit!", "I forgot my hat! Me again!", "I'll hold the door. My go!", "Two calls today! My turn!", "Back again! Did you miss me?", "Knock knock! Still me!", "Just next door! My go!", "I'll be quick! My turn!"],
  },
  bossun: {
    hello: ["What I have, I keep.", "Ooh. Shiny posts.", "Everything in its place.", "Hands off my corners.", "Captain Bossun, at your service.", "I own forty-one buttons.", "Do not touch the spoon.", "Is that ring real gold?", "I have a list. You are on it.", "Polish your beak, please.", "My nest has a lock.", "I collect towers. This one."],
    turned: ["My {n}! From the good shelf!", "{n}? I had labels on those!", "I want a receipt for {n}!", "{n}! Straight off my shelf!", "I shall write that down. {n}!", "{n}! And I dusted them!", "Guards! {n} are leaving!", "{n} gone from the glass case!", "Not my best {n}!", "{n}! My list is all blots!", "{n}! They were in a row!", "I counted twice. {n}. Hmf!"],
    took: ["{n} for the collection!", "{n}. Polished. Mine.", "Shelf them! All {n}!", "I'll take {n}. Wrap them.", "{n}! They match my spoon!", "Tick, tick... {n} ticks!", "{n} more for the glass case!", "Ha! {n}! Fetch a ladder!", "{n}, sorted by size!", "Such shine! {n}!", "Lock up those {n}!", "{n}! I need a bigger nest!"],
    kept: ["That one is nailed down.", "Hmf. A very good lock.", "I had a label ready for it!", "Not for sale? Not for a spoon?", "It is yours. In ink.", "I shall cross it off my list.", "Bolted! Fine work, that bolt.", "I offered it a button. No.", "That one is in your vault.", "My ladder will not reach it.", "Even I can't pocket that one.", "Stamped, sealed, yours."],
    stuck: ["I am... counting. You go.", "The museum is shut. Go again.", "I choose to wait. Your turn.", "No shelf for me! Go again!", "I'll polish a spoon. You go.", "Closed for dusting! You go!", "My key fits nothing! Go on!", "Hmf! Go again, then.", "A captain can wait. You go!", "I dropped a button. You go!", "All shelves full! You go!", "I meant to do that. Go again."],
    again: ["Mine again. As it should be.", "I have a ticket for two goes.", "No shelf for you? I'll go.", "Stand behind the rope. My go!", "One more for the case!", "Page two of my list! My go!", "Captain's turn. Again.", "Do not touch. Me again!", "I go twice. It's on the list.", "Another turn! How shiny!", "Hold this spoon. My go!", "The tour goes on! My turn!"],
  },
  tansy: {
    hello: ["No hurry, dear.", "I only want a few.", "Let me settle in.", "Slowly, slowly.", "I'll just fluff my skirts.", "Have you eaten, pet?", "Is there a cushion?", "I'm knitting. Do go on.", "Oof! My knees. Hello, dear.", "In my day it was all straw.", "I've six eggs and a cold.", "Wrap up warm, chick."],
    turned: ["{n}, dear! Mind the wool!", "My, my. {n}!", "{n}! I dropped a stitch!", "Goodness, {n}! Sit down, dear.", "{n} chicks out of the nest!", "Cluck! {n}!", "{n}! I'll need my glasses.", "There go {n}. Scarves on!", "{n}? You ate your oats!", "{n}! It gave me hiccups.", "Well, butter me! {n}!", "{n}! In my day it was two."],
    took: ["Just {n}, dear.", "{n}. Under the wing with you.", "Come to Gran, all {n}.", "{n}! I only sat down!", "{n} more to knit for.", "Oh! I sat on {n}.", "Tuck in, you {n}.", "{n} warm ones. Lovely.", "Cluck cluck, {n} chicks!", "{n}! And I wasn't looking!", "One, two... {n}. Bless them.", "{n} for the henhouse."],
    kept: ["Warm as an egg, that one.", "Tucked in tight, dear.", "That one's hatched for good.", "I'd not shift it, pet.", "Good straw under that one.", "Like my old armchair, that.", "It's got its slippers on.", "That one is staying for soup.", "Sewn on! Good thread, too.", "I sat on it. It didn't mind.", "Nobody turns that one, pet.", "Cosy! I'd have liked that."],
    stuck: ["I'll have a sit. You go, dear.", "My knees say no. Go again.", "I'll finish this row. You go.", "No straw for me. Go on, pet.", "You go again. I'll knit.", "I'll rest my eyes. Go again.", "Full house, dear! You go.", "Go on, chick. I'm comfy.", "I'll stir the soup. You go.", "Not a perch for Gran. You go!", "Cluck. Nothing. Go again.", "I'd only be in the way. Go!"],
    again: ["Me again, dear. Bear with me.", "Hold my wool, pet. My go.", "Sit, dear. Gran goes again.", "One more stitch. My turn.", "No perch for you? I'll go.", "Another little shuffle. Mine.", "I'm up now. May as well!", "Wait there, chick. My go.", "Still me, dear. Still slow.", "Two rows in one go! Mine!", "Have a biscuit. My turn again.", "Up I get. Again. Oof!"],
  },
  quill: {
    hello: ["...", "I have been standing here a while.", "Still water. Good.", "I see a long way.", "Shh. Fish.", "One leg today.", "You brought the sun. Good.", "I spoke yesterday, too.", "Hm.", "The wall is quiet. Good.", "I was a reed. Now I am not.", "Rain by evening."],
    turned: ["{n}.", "{n}. Hm.", "{n} ripples.", "I blinked. {n}?", "{n}. The water saw it.", "{n}. I moved my foot.", "Hm. {n}. Hm.", "{n} rings on the pond.", "...{n}?", "{n}. I will think of it.", "A wind. {n} leaves.", "{n}. I nearly spoke."],
    took: ["{n}. Quietly.", "{n}. They came.", "...{n}.", "I waited. {n}.", "One step. {n}.", "{n}. Like fish.", "{n}. No splash.", "Still. Still. {n}.", "{n}. It was time.", "The reeds bent. {n}.", "Hm. {n}. Good.", "{n}. Shh."],
    kept: ["A stone in the river.", "It has roots.", "Hm. Deep, that one.", "The water goes round it.", "That one stands like me.", "I looked. It stays.", "...yes.", "Even wind won't turn it.", "It has found its leg.", "A long winter could not.", "Still. For good.", "I would have stood there."],
    stuck: ["I wait. You go.", "No reed for me. Go.", "I was going to stand anyway.", "...you.", "Other leg. You go.", "Go again. I am a post.", "The pond is full. You go.", "Nothing moves me. Go.", "You. And you again.", "Hm. No. Go on.", "I listen. You go.", "Go. I'll watch the fish."],
    again: ["Again. Me.", "You wait. It is nice.", "One more step.", "No reed for you. I go.", "...me.", "The river has two bends.", "I go. Quietly.", "Stand. I will move.", "Twice. Rare.", "Hm. Mine again.", "Still my wind.", "Rest a leg. I go."],
  },
  soot: {
    hello: ["I like a door shut.", "Every perch has a story.", "Shall we?", "I hoped you would come.", "Good evening. Always evening.", "I have nine keys. Guess which.", "Who's there? Oh. It's you!", "The tower told me your step.", "Mind the shadow. It's mine.", "I knew you'd knock.", "Creak... that was only me.", "Tonight: a door. Or two."],
    turned: ["{n}! The candles went out!", "Curses! {n}! Lovely curses!", "{n} slipped my locks!", "A plot! With {n} in it!", "{n}! Gasp! I do gasps well.", "{n} vanish! Take a bow!", "Who left {n} doors open?", "{n}! Thunder, please!", "My cape! My {n}!", "{n}! The plot thickens!", "{n} ghosts, all giggling!", "Foiled! {n} times foiled!"],
    took: ["{n} doors go click!", "Behold! {n}!", "{n}, into the shadows!", "Swish! {n}! That was my cape.", "{n}! Cue the owl!", "Creak, creak... {n}!", "{n} join the night choir!", "I turned a key and {n} came.", "Boo! {n}!", "{n}! Dun dun DUN!", "Now you see {n}. Now mine!", "{n}! Even the moon clapped!"],
    kept: ["A lock with no key!", "Drat! No secret passage there!", "I tried all nine keys. No!", "That one laughs at shadows.", "It bolted the door on ME!", "My cape won't cover that one.", "No spell turns that bird!", "It said boo to me! ME!", "That tower is haunted. By you.", "Sealed for a thousand nights!", "Hist! That one never sleeps.", "Curtain down. It's yours."],
    stuck: ["Locked in my own trap! Go!", "The doors! All shut! You go!", "I shall brood. Go again!", "Who hid my keys? You go!", "My cape is caught! Go again!", "I'll haunt this corner. You go!", "A twist! You go again!", "Trapped! How grand! You go!", "No way out! Your turn!", "I'll hum spookily. You go!", "Exit the raven. Go again!", "Shut out! By you! Go on!"],
    again: ["Click. That was your door.", "Me again! Ha ha HA! Ahem.", "The raven returns! My go!", "All your doors are shut. I go!", "Act two! Still me!", "Wait in the hall. My turn!", "Another key turns! Mine!", "You blinked! Me again!", "The shadow moves twice!", "Encore! My go!", "No way in? Then I go!", "Hush... it's still my turn."],
  },
}
/** A riddle is set: one landing here wins, if it is followed up. */
export const RIDDLE: Readonly<Record<RivalId, string>> = {
  pud: "One spot wins! I forgot which!",
  crumb: "One crumb is the best. Where?",
  wicket: "One way over the line. Go!",
  rosehip: "One door is the way home.",
  bossun: "One key fits. I hid it well.",
  tansy: "One stitch holds it all, dear.",
  quill: "One stone. Then across.",
  soot: "One door leads out. Only one!",
}

/** The place has been found: the one landing that wins. */
export const FOUND: Readonly<Record<RivalId, readonly [string, string]>> = {
  pud: ["Quack! That's the spot!", "You found it! Splash!"],
  crumb: ["That's the very crumb!", "You found it! It was mine!"],
  wicket: ["Over the line! That's it!", "Found! My tail says so!"],
  rosehip: ["That's the door! Come in!", "You found the way home!"],
  bossun: ["Hmf! That is the key.", "Found. I hid it so well!"],
  tansy: ["That's the stitch, dear!", "You found it. Cocoa?"],
  quill: ["Yes. That stone.", "Found. Hm!"],
  soot: ["The door! It opens! Creak!", "You found it! Curses! Bravo!"],
}

const DOZEN = 12
/** Which of the dozen: the `met`th match with this bird has its own, and each kind begins somewhere else. */
export const lineOf = (who: RivalId, what: Said, met: number): string => {
  const list = VOICES[who][what]
  const from = ["hello", "turned", "took", "kept", "stuck", "again"].indexOf(what) * 5
  return list[(((met + from) % DOZEN) + DOZEN) % DOZEN] as string
}
export const EVERY_VOICE: readonly string[] = [...Object.values(VOICES).flatMap((v) => Object.values(v).flat()), ...Object.values(RIDDLE), ...Object.values(FOUND).flat()]
