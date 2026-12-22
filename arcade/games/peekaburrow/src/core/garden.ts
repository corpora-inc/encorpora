// What there is to do in the village. Flowers planted bring things to set out: each
// family's garden has room for two, and each family has one thing it loves,
// which the line about them hints at. And every day a few of them are out of
// doors, doing something.

import { ATTIC, FOLK, type Folk, PANTRY } from "./pictures.ts"
import { hashSeed, Rng } from "../../../../parts/rng/index.ts"

/** In the order they come. */
export const THINGS = ["bench", "birdbath", "swing", "signpost", "beehive", "letterbox", "stools", "pond", "leafpile", "campfire", "easel", "washing", "scarecrow", "picnic", "slide", "barrel", "boat", "windmill", "wheelbarrow", "well", "rosearch", "hammock", "tent", "telescope", "seesaw", "sundial", "trampoline", "bridge", "bandstand", "target", "oven", "snowman", "piano", "hatstand", "flowercart", "lighthouse", "sandcastle", "nod", "greenhouse", "balloon", "igloo", "bigteapot", "carousel", "fountain", "moongate", "rocket", "clocktower", "bigwheel"] as const
export type Thing = (typeof THINGS)[number]

/** How each is said, with its article. */
const SAID: Record<Thing, string> = { bench: "A bench", birdbath: "A birdbath", swing: "A swing", beehive: "A beehive", letterbox: "A letterbox", pond: "A pond", leafpile: "A pile of leaves", easel: "An easel", washing: "A washing line", scarecrow: "A scarecrow", picnic: "A picnic", barrel: "A rain barrel", boat: "A small boat", windmill: "A windmill", wheelbarrow: "A wheelbarrow", rosearch: "A rose arch", hammock: "A hammock", telescope: "A telescope", seesaw: "A seesaw", sundial: "A sundial", bridge: "A bridge", bandstand: "A bandstand", oven: "A bread oven", snowman: "A snowman", lighthouse: "A lighthouse", nod: "A statue of Nod", balloon: "A balloon", fountain: "A fountain", signpost: "A signpost", stools: "Toadstool seats", campfire: "A campfire", slide: "A slide", well: "A wishing well", tent: "A tent", trampoline: "A trampoline", target: "A target", piano: "A piano", flowercart: "A flower cart", sandcastle: "A sandcastle", greenhouse: "A greenhouse", igloo: "An igloo", carousel: "A carousel", rocket: "A rocket", bigwheel: "A big wheel", hatstand: "A hat stand", bigteapot: "A very big teapot", moongate: "A moon gate", clocktower: "A clock tower" }
export const thingName = (i: number) => SAID[THINGS[i] as Thing]

export const LOVES: Record<Folk, Thing> = {
  mole: "wheelbarrow",
  rabbit: "letterbox",
  hedgehog: "leafpile",
  fox: "bandstand",
  badger: "sundial",
  mouse: "picnic",
  frog: "pond",
  owl: "telescope",
  squirrel: "swing",
  bear: "beehive",
  duckling: "boat",
  skunk: "rosearch",
  raccoon: "oven",
  turtle: "bench",
  bat: "washing",
  beaver: "bridge",
  robin: "birdbath",
  newt: "barrel",
  ladybird: "easel",
  lamb: "hammock",
}
export const loves = (family: number, thing: number) => LOVES[FOLK[family] as Folk] === THINGS[thing]

/** What stands beside the lantern walk, and how many pairs along it: each is reached once, by the longest walk so far. */
export const LANDMARKS: readonly { readonly at: number; readonly thing: Thing; readonly name: string }[] = [
  { at: 5, thing: "signpost", name: "The Crooked Signpost" },
  { at: 12, thing: "well", name: "The Wishing Well" },
  { at: 22, thing: "bridge", name: "The Low Bridge" },
  { at: 34, thing: "windmill", name: "The Windmill" },
  { at: 48, thing: "campfire", name: "The Owls’ Campfire" },
  { at: 64, thing: "bandstand", name: "The Bandstand" },
  { at: 82, thing: "greenhouse", name: "The Glass House" },
  { at: 102, thing: "clocktower", name: "The Slow Clock" },
  { at: 125, thing: "lighthouse", name: "The Lighthouse" },
  { at: 150, thing: "moongate", name: "The Moon Gate" },
  { at: 180, thing: "carousel", name: "The Night Carousel" },
  { at: 215, thing: "balloon", name: "The Balloon Field" },
  { at: 255, thing: "bigwheel", name: "The Big Wheel" },
  { at: 300, thing: "rocket", name: "The End of the Road" },
]
/** Those passed for the first time by a walk that had come `was` pairs at best, and now `pairs`. */
export const landmarksBetween = (was: number, pairs: number) => LANDMARKS.filter((l) => l.at > was && l.at <= pairs)

/** Flowers planted between things, and before the first. */
export const FIRST_THING = 2
export const THING_EVERY = 8
export const thingsFor = (flowers: number) => (flowers < FIRST_THING ? 0 : Math.min(THINGS.length, 1 + Math.floor((flowers - FIRST_THING) / THING_EVERY)))
/** Flowers until the next thing; `null` when all have come. */
export function flowersToThing(flowers: number): number | null {
  const have = thingsFor(flowers)
  return have >= THINGS.length ? null : FIRST_THING + have * THING_EVERY - flowers
}

// ─── The gardens ─────────────────────────────────────────────────────────────

/** Two places to a family, one after the other; 0 is empty, else the thing's number and one. */
export const PLACES = 2
export const emptyGarden = (): number[] => FOLK.flatMap(() => new Array<number>(PLACES).fill(0))
export const gardenOf = (garden: readonly number[], family: number): (number | null)[] => Array.from({ length: PLACES }, (_, k) => ((garden[family * PLACES + k] ?? 0) > 0 ? (garden[family * PLACES + k] as number) - 1 : null))
/** Whose garden a thing stands in. */
export function whereIs(garden: readonly number[], thing: number): number | null {
  const at = garden.indexOf(thing + 1)
  return at < 0 ? null : Math.floor(at / PLACES)
}
/** Set a thing out in a garden, wherever it stood before; or, if it stands there, take it in. The new garden. */
export function setOut(garden: readonly number[], family: number, thing: number): number[] {
  const out = garden.map((n) => (n === thing + 1 ? 0 : n))
  if (whereIs(garden, thing) === family) return out
  const first = family * PLACES
  const room = out.slice(first, first + PLACES).indexOf(0)
  // A full garden: the older thing makes way, and the other moves up.
  if (room >= 0) out[first + room] = thing + 1
  else {
    for (let k = 0; k < PLACES - 1; k++) out[first + k] = out[first + k + 1] as number
    out[first + PLACES - 1] = thing + 1
  }
  return out
}
export const isLoved = (garden: readonly number[], family: number) => gardenOf(garden, family).some((t) => t !== null && loves(family, t))
export const lovedCount = (garden: readonly number[]) => FOLK.filter((_, i) => isLoved(garden, i)).length

// ─── The day ─────────────────────────────────────────────────────────────────

export type Doing = { readonly prop: string; readonly say: string }
/** Things done out of doors, with something from the pantry or the attic. */
export const DOINGS: readonly Doing[] = [
  { prop: "kite", say: "Out flying a kite" },
  { prop: "drum", say: "Drumming up a parade" },
  { prop: "umbrella", say: "Sure it will rain" },
  { prop: "boat", say: "Off to sail a boat" },
  { prop: "book", say: "Reading to the flowers" },
  { prop: "horn", say: "Practicing one loud note" },
  { prop: "pie", say: "Cooling a pie" },
  { prop: "pumpkin", say: "Weighing a pumpkin" },
  { prop: "honey", say: "Sharing the honey" },
  { prop: "balloon", say: "Holding on tight" },
  { prop: "ball", say: "Looking for someone to play" },
  { prop: "teapot", say: "Pouring tea for everyone" },
  { prop: "key", say: "Wondering what it opens" },
  { prop: "bell", say: "Ringing in the afternoon" },
  { prop: "strawberry", say: "Guarding one strawberry" },
  { prop: "lamp", say: "Ready for the dark" },
  { prop: "top", say: "Trying for a longer spin" },
  { prop: "bread", say: "Feeding whoever comes by" },
  { prop: "crown", say: "King of the hill today" },
  { prop: "cupcake", say: "It is somebody’s birthday" },
  { prop: "star", say: "Found this. Is it yours?" },
  { prop: "carrot", say: "Won first prize with this" },
  { prop: "candle", say: "Waiting for a wish" },
  { prop: "mitten", say: "Has one. Needs two." },
]
export const propKnown = (prop: string) => (ATTIC as readonly string[]).includes(prop) || (PANTRY as readonly string[]).includes(prop)

/** Who is out of doors on this date, and doing what: a fifth of those who have moved in, four at the most. */
export function outToday(date: string, village: readonly number[]): Map<number, Doing> {
  const home = village.flatMap((n, i) => (n > 0 ? [i] : []))
  const rng = new Rng(hashSeed(`out ${date}`))
  const out = new Map<number, Doing>()
  // Each family has its place in the day's order whoever has moved in, so no one runs back in as others arrive.
  const order = FOLK.map((_, i) => ({ i, k: rng.next(), d: rng.int(DOINGS.length) })).sort((a, b) => a.k - b.k)
  const used = new Set<number>()
  for (const { i, d } of order) {
    if (out.size >= Math.min(4, Math.ceil(home.length / 4)) || !home.includes(i) || used.has(d)) continue
    used.add(d)
    out.set(i, DOINGS[d] as Doing)
  }
  return out
}
