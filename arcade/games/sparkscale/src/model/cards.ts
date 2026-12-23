// Postcards: a rare visitor greeted often enough sends one from its travels.
// Four from each, a little story in four pictures (drawn in ../game/ui.ts from
// a mountain, the visitor and something it found). Nothing is saved for them:
// the greetings in the Dragon Book say which have come.

import { RARES } from "./dragons.ts"

/** Greetings that bring a visitor's first, second, third and fourth card. */
export const CARD_AT = [2, 6, 13, 24] as const

export type Prop = "bag" | "boat" | "cake" | "kite" | "snowman" | "tea" | "book" | "star" | "tent" | "drum" | "flower" | "umbrella" | "crown" | "shell" | "lantern" | "gift"

export type Card = { readonly id: string; readonly from: string; readonly n: number; readonly look: string; readonly prop: Prop; readonly text: string }

const STORIES: Readonly<Record<string, readonly (readonly [string, Prop, string])[]>> = {
  golden: [
    ["dune", "bag", "I packed nine hats. It is too windy for hats."],
    ["coral", "boat", "This boat goes in circles. I like circles."],
    ["cherry:dawn", "cake", "They made a cake as big as me. It was me-shaped!"],
    ["star:snow", "gift", "All my hats blew back. One is for you."],
  ],
  granny: [
    ["maple", "tea", "Tea on a hill. The hill had some too."],
    ["frost", "book", "I read to a glacier. It moved closer."],
    ["bamboo:dawn", "umbrella", "The rain and I are friends now."],
    ["lantern:bloom", "lantern", "I knitted a scarf for the moon. It fits!"],
  ],
  snowball: [
    ["glacier", "snowman", "I made a friend. He looks just like me."],
    ["sunflower", "flower", "It is hot here. I am mostly puddle."],
    ["frost:dawn", "kite", "The kite flew me. Best day!"],
    ["aurora:snow", "snowman", "My friend waited all year for me."],
  ],
  moon: [
    ["star", "lantern", "It was dark, so I helped."],
    ["coral:dawn", "shell", "This shell is full of sea. I listened all night."],
    ["crystal", "book", "I am learning the names of the stars."],
    ["aurora:bloom", "star", "I found the star I lost when I was small."],
  ],
  prince: [
    ["cloud", "crown", "My crown is too big. I am growing on purpose."],
    ["mushroom", "tent", "I slept in a mushroom. Very royal."],
    ["rain:dawn", "boat", "I am king of this puddle."],
    ["cherry:bloom", "crown", "The crown fits now. I gave it to a frog."],
  ],
  crystal: [
    ["crystal", "lantern", "Everything here says hello back."],
    ["glacier:dawn", "star", "I sang. The ice joined in."],
    ["lava", "tea", "Too warm to shine. Nice tea, though."],
    ["ridge:snow", "drum", "The ridge hums at night. I hum along."],
  ],
  rainbow: [
    ["rain", "umbrella", "I came for the rain. We go together."],
    ["moss:dawn", "kite", "Seven kites! One for each of me."],
    ["sunflower:bloom", "flower", "A bee thought I was a garden."],
    ["cloud:snow", "gift", "There was a pot at my other end. It was soup."],
  ],
  thunder: [
    ["crag", "drum", "I practised being quiet. BOOM. Sorry."],
    ["lava:dawn", "cake", "I blew out the candles. And the windows."],
    ["bamboo", "tent", "I told a ghost story. I scared myself."],
    ["crag:bloom", "drum", "They asked me to play at the parade!"],
  ],
}

export const CARDS: readonly Card[] = RARES.flatMap((sp) => (STORIES[sp.id] ?? []).map(([look, prop, text], n) => ({ id: `${sp.id}-${n + 1}`, from: sp.id, n, look, prop, text })))

/** Whether a card has come, by the greetings in the book. */
export const hasCard = (c: Card, book: Readonly<Record<string, number>>): boolean => (book[c.from] ?? 0) >= (CARD_AT[c.n] as number)

export const cardsOf = (book: Readonly<Record<string, number>>): Card[] => CARDS.filter((c) => hasCard(c, book))

/** The card that comes when a visitor's greetings go from `before` to `after`: the latest, if a wish stepped over more than one. */
export const cardFor = (species: string, before: number, after: number): Card | null => CARDS.filter((c) => c.from === species && before < (CARD_AT[c.n] as number) && after >= (CARD_AT[c.n] as number)).pop() ?? null
