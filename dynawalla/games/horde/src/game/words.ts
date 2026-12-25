/** What the arcade says, many ways each: a line comes back only when the rest have been said. */

export const LINES = {
  fell: [
    "UP FOR AIR", "A GOOD DEEP DIVE", "TIME FOR A BREATH", "THE TIDE HAS YOU", "BACK TO THE BOAT", "WHAT A CROWD",
    "THEY LIKED YOUR LIGHT", "FLOATING UP", "A REST ON THE SAND", "SALTY AND SMILING", "THAT WAS DEEP", "THE SEA SAYS HELLO",
  ],
  surfaced: [
    "TIME TO SURFACE", "UP TO THE SUN", "HOME WITH THE TIDE", "TOWELS ARE READY", "THE GULLS SAY HELLO", "LAND AHEAD",
    "A FINE LAST LIGHT", "UP, UP AND OUT", "THE BOAT IS HERE", "SEE YOU, SEA", "DRY FEET AGAIN", "STARS ARE OUT",
  ],
  goodbye: [
    "WHAT A DIVE", "THEY ARE ALL AWAKE", "THE WATER GLOWS", "LOOK AT THAT LIGHT", "THE SEA IS SINGING", "EVERY GEM COMES HOME",
    "BRIGHT AS NOON", "THEY WAVE GOODBYE", "THE DARK IS SMALLER", "THAT WAS LOVELY", "SAFE WATER", "ONE LAST SPARKLE",
  ],
  sun: [
    "SHINE", "BRIGHT", "GOLDEN", "BLAZE", "SUNNY", "GLEAM", "DAZZLE", "NOON", "RADIANT", "AGLOW", "SPARKLE", "FULL SUN",
  ],
  tide: [
    "HERE COMES A CROWD", "A TIDE", "SCHOOL IS OUT", "A WHOLE SHOAL", "THEY HEARD YOU", "BUSY WATER", "ROOM FOR MORE",
    "A PARADE", "EVERYONE AT ONCE", "RUSH HOUR", "THE NEIGHBOURS", "A STAMPEDE",
  ],
  home: [
    "GOING HOME", "FAST ASLEEP", "ALL SMILES", "HOME IN TIME FOR TEA", "WAVES GOODBYE", "OFF TO BED", "A NEW FRIEND",
    "MUCH BETTER NOW", "GLOWS ALL THE WAY DOWN", "SAYS THANK YOU", "BOWS, AND GOES", "SWIMS AWAY PROUD",
  ],
  treasure: [
    "TREASURE", "FINDERS KEEPERS", "SHINY", "A CHEST OF LIGHT", "GOLD, AND A SOCK", "X MARKED IT", "HEAVY AND HAPPY", "SOMEBODY'S LUNCH BOX",
    "SPARKLES INSIDE", "WHO LEFT THIS HERE", "RATTLES NICELY", "JUST WHAT YOU NEEDED",
  ],
  clear: [
    "THIS DEPTH IS CLEAR", "THE WATER IS YOURS", "ALL IS BRIGHT DOWN HERE", "LIGHTS ON, EVERYONE", "THE SEA TAKES A BOW", "EVERY LAMP IS LIT",
    "DEEPER WATERS CALL", "THE FISH ARE CHEERING", "GLOWING, TOP TO BOTTOM", "EVERYBODY SAW THAT", "WHAT A LIGHT", "SMOOTH AS A PEARL",
  ],
  granted: [
    "WISH GRANTED", "THE STAR HEARD YOU", "JUST AS YOU WISHED", "WISHES DO COME TRUE", "THAT WAS THE ONE", "THE SEA SAID YES",
    "WISHED AND DONE", "A WISH COMES HOME", "THE SHELL WAS RIGHT", "MAKE ANOTHER", "PING, SAYS THE WISH", "SO IT IS",
  ],
  opening: [
    "DOWN WE GO", "SPLASH", "LIGHTS ON", "INTO THE BLUE", "DEEP BREATH", "HERE WE GO", "ANCHORS UP", "FINS READY",
    "FOLLOW THE BUBBLES", "IN WITH A SPLASH", "THE SEA IS WAITING", "MIND THE FISH",
  ],
} as const

export type Moment = keyof typeof LINES

export class Words {
  private readonly left = new Map<Moment, string[]>()
  private readonly last = new Map<Moment, string>()
  private readonly rng: () => number

  constructor(rng: () => number) {
    this.rng = rng
  }

  say(moment: Moment): string {
    let bag = this.left.get(moment)
    if (!bag || bag.length === 0) {
      bag = [...LINES[moment]]
      this.left.set(moment, bag)
    }
    let at = Math.floor(this.rng() * bag.length)
    // The first of a new round is never the last of the old one.
    if (bag[at] === this.last.get(moment)) at = (at + 1) % bag.length
    const line = bag.splice(at, 1)[0] as string
    this.last.set(moment, line)
    return line
  }
}
