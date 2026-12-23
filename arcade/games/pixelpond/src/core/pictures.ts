// The creatures of the pond, drawn for this game as squares. `#` and `o` are
// its two colors, `e` an eye; all three are lily pads until the picture is
// done. `pictures.test.ts` proves every one of them: one answer, reached by
// logic alone.

import type { Kind, Veil } from "./logic.ts"

export type Picture = {
  readonly id: string
  readonly name: string
  readonly colors: readonly [string, string]
  readonly rows: readonly string[]
  /** Its two colors are two kinds of pad, and its numbers say which. */
  readonly two?: true
  /** Lines whose number is asleep, or stands in a ring: by `veilKey`. Strangers only. */
  readonly veils?: ReadonlyMap<string, Veil>
}
const p = (id: string, name: string, main: string, second: string, drawn: string): Picture => ({ id, name, colors: [main, second], rows: drawn.trim().split(/\s+/) })

/** Two small ones that teach: every line of them can be read at once. */
export const FIRST: readonly Picture[] = [
  p("spark", "Water star", "#ffd27a", "#fff3c4", ".#. #e# .#."),
  p("shell", "Water sprite", "#f3a6b8", "#ffd9de", "#.# e#e .o."),
]

export const SMALL: readonly Picture[] = [
  p("minnow", "Minnow", "#7fd3e6", "#d8f6ff", "..##. #.#e# ##### #.### ..oo."),
  p("frog", "Frog", "#7ccf6b", "#e6f5b0", "e...e ##### #ooo# .###. ##.##"),
  p("dragonfly", "Dragonfly", "#5b7be0", "#bfe6f5", "o.#.o oo#oo ..#.. .o#o. ..e.."),
  p("snail", "Snail", "#c98d5e", "#f0c98a", ".oo.e oo#o# o#.o# .oo## ####."),
  p("crab", "Mitten crab", "#e8734f", "#ffc09a", "#...# #e.e# .###. ##### #.#.#"),
  p("moth", "Marsh moth", "#c7b2ea", "#f5e8c8", "##.## #o#o# .e#e. #o#o# ##.##"),
  p("beetle", "Diving beetle", "#3f8f8a", "#e2b65a", "e.#.e ##### .o#o. ##### .o.o."),
  p("turtle", "Turtle", "#6fae5a", "#a98a4e", "..oo. .oooo ooooo ####e #..#."),
  p("tadpole", "Tadpole", "#5a6b8c", "#93a7c9", "###.. #e##. ####. .###. ...##"),
  p("jelly", "Lake jellyfish", "#e9a7e0", "#fbdcf6", ".###. #e#e# ooooo #.#.# #.#.#"),
  p("swan", "Swan", "#cfd6e4", "#8a93ab", "o#... e#... .#.## .#### .###."),
  p("clam", "Clam", "#b7a4c9", "#efe3f6", ".#### ###.. ##e.. ooo.. .oooo"),
  p("duckling", "Duckling", "#ffd24d", "#ff9d3c", ".##.. oe#.. .##.# .#### ..##."),
  p("shrimp", "Glass shrimp", "#ffb3a0", "#ffe3d6", "#.#.. .e##. ..### ...## .ooo."),
]

export const MIDDLE: readonly Picture[] = [
  p("treefrog", "Tree frog", "#5fc27a", "#f6e58a", ".ee..ee. .##..##. ######## #oooooo# ######## .######. ##.##.## ##....##"),
  p("koi", "Koi", "#f47a48", "#fff1e2", "..##.... ..####.. #..oo##. ##.oo##e .####### ##.oo##. #.####.. ..##...."),
  p("darter", "Red darter", "#e2574c", "#cfeaf2", "...ee... oo.##.oo .oo##oo. ...##... .oo##oo. oo.##.oo ...##... ....#..."),
  p("crayfish", "Crayfish", "#d8553f", "#ffb58a", "##....## ##.##.## .#e##e#. ..####.. .######. ..#oo#.. .######. ..#..#.."),
  p("pondturtle", "Pond turtle", "#79b356", "#8d7040", "..oooo.. .oo##oo. oo#oo#oo oooooo## o#oo#o#e oooooo## .##..##. .##..##."),
  p("ramshorn", "Ramshorn snail", "#d99a6c", "#a7603f", "..oooo.. .oo##oo. .o#oo#o. .o#o##oe .oo#oo## ..oooo## .######. #######."),
  p("luna", "Moon moth", "#b8e6c8", "#fff7c9", "#.#..#.# ##.##.## ###ee### #o#oo#o# .##oo##. ..#oo#.. .##..##. .#....#."),
  p("stickle", "Stickleback", "#5fb7b0", "#f58f7a", "..#.#.#. ..#####. #.#####. #######e ######## #.ooooo. ...ooo.. ....#..."),
  p("toad", "Toad", "#a08a4c", "#dcc98a", "..#..#.. .e####e. .######. ##oooo## ##oooo## .######. ###..### ##....##"),
  p("vole", "Water vole", "#a77c55", "#ecd2ae", "..#..... .####... #e#####. ######## oo###### ..#####. ..#..#.# .....###"),
  p("catfish", "Catfish", "#6f86a8", "#d6e2ee", "..###... #..####. ##.##### ######e# ######## ##.ooooo #...ooo. ....#..."),
  p("newt", "Newt", "#e39a3b", "#7a5a9b", "..e##e.. ..####.. ######## #..oo..# ..#oo#.. .######. .#.##.#. ....###."),
  p("duck", "Mallard", "#3f9d74", "#c9a27a", "..###... .#e##... oo###... ..###..# ..oooooo .ooooooo .oooooo. ..oooo.."),
  p("grebe", "Grebe", "#7d5f86", "#f2c46a", "##.##... .###.... oe##.... .###.... ..##..## ..###### ..#####. ...###.."),
]

export const LARGE: readonly Picture[] = [
  p("otter", "Otter", "#9a6b4b", "#e9cba6", ".##....##. .########. .#e####e#. ###oooo### ##oo##oo## .#oooooo#. ..######.. .########. ##.####.## ##.####.##"),
  p("axolotl", "Axolotl", "#f7a9c4", "#e0628f", "o.o....o.o oo.####.oo .o######o. oo#e##e#oo ..######.. o.##oo##.o ..######.. .########. ..######.. ....##...."),
  p("emperor", "Emperor dragonfly", "#4b86d9", "#c5eef5", "....ee.... ooo.##.ooo .ooo##ooo. ....##.... .ooo##ooo. ooo.##.ooo ....##.... ....##.... ....##.... ....##...."),
  p("beaver", "Beaver", "#8a5a3c", "#d9b48c", "...##.##.. ..######.. ..#e##e#.. ..######.. ..##oo##.. .###oo###. ########## ##oooooo## .########. .##.##.##."),
  p("oldturtle", "Old turtle", "#6fa85d", "#937447", "...oooo... ..oo##oo.. .oo#oo#oo. oo#oooo#oo ooo####ooo ooooooooo# .oooooooo# .########e ##..##..## ##..##..##"),
  p("carp", "Moon carp", "#e9e4f7", "#8f7fe0", "....###... ...#####.. #.######.. ##.oo##e#. .##ooo#### ##.oo####. #.######.. ...#####.. ....##.... ...##....."),
  p("pike", "Pike", "#7fa04a", "#e8edb2", "##........ ##..##.... ########.. ########## #######e## ##ooooo### ##oooooooo #...ooo... #...##.... #...##...."),
  p("heron", "Night heron", "#8fa3c8", "#f2f5fb", "..###..... oo#e#..... ...##..... ...##..... ...###.... ...######. ...######o ....####.o .....#.#.. ....##.##."),
  p("kingcrab", "Lantern crab", "#ef6f56", "#ffd27a", "##......## ##......## .#.e..e.#. .#.#..#.#. .########. ..#oooo#.. ########## ..######.. .##.##.##. .#..##..#."),
  p("mandarin", "Mandarin duck", "#e58a3a", "#5a7fd0", "..####.... .oo####... oo#e###... .######... ..###...## .oooo..### .ooo###### .ooo#####. ..#######. ...####..."),
]

const both = (...args: Parameters<typeof p>): Picture => ({ ...p(...args), two: true })
/** Planted with two kinds of pad. */
export const TWO: readonly Picture[] = [
  both("ladybird", "Ladybird", "#e4503f", "#3a4358", "e.o.e ##o## o#o#o ##o## .#o#."),
  both("firefly", "Big firefly", "#7a5a3c", "#ffd866", ".e#e. ##### .###. .ooo. .ooo."),
  both("bee", "Water bee", "#ffc93c", "#4b3b52", "##.## .#e#. .ooo. .###. .ooo."),
  both("kingfisher", "Kingfisher", "#2f8fd6", "#f58f3c", "..###... .##e#... oo####.. ..oo###. ..ooo### ..oooo## ...oo..# ...o...."),
  both("tigerkoi", "Tiger koi", "#fff1e2", "#f0653a", "...##... ..o##o.. #.oo#oo. ##o##o#e ##o##o## #.oo#oo. ..o##o.. ...##..."),
  both("paintedfrog", "Painted frog", "#57b56a", "#ffd34f", ".ee..ee. ######## #oo##oo# ######## .#oooo#. ##oooo## #.#..#.# ##....##"),
  both("salamander", "Fire salamander", "#4a4460", "#ffb52e", "..#oo#.. ..e##e.. ##o##o## ..#oo#.. ..o##o.. ###oo### ...##... ...oo#.."),
  both("terrapin", "Painted terrapin", "#4f9a63", "#e06a4a", "..####.. .#oo#oo. .oo##oo. ##o##o## ##oooo#e .oo##o## .##..##. .oo..oo."),
  both("crested", "Crested grebe", "#6b4a63", "#f29a4a", "oo.oo... .ooo.... #e##.... .###.... ..##..#. ..#####. .oooooo. ..oooo.."),
  both("harlequin", "Harlequin duck", "#4a6fa5", "#f4f1ea", "...####... ..#oo###.. .##e##o#.. ##.####... ...oooo.## ..######## .##oo##oo# .#oooo###. ..######.. ...oooo..."),
  both("mantis", "Moon mantis", "#6fd08c", "#c9f7b8", "e#......#e ##.####.## .########. ..##oo##.. ...#oo#... ..##oo##.. .###oo###. ##..oo..## #...oo...# ....oo...."),
  both("dragonkoi", "Dragon koi", "#d94f4f", "#ffd98a", "..#....#.. ..##..##.. ..######.. .#e####e#. .##oooo##. ###oooo### #.#oooo#.# ..#oooo#.. ooo####ooo oo..##..oo"),
]

/** All of them. */
export const PICTURES: readonly Picture[] = [...FIRST, ...SMALL, ...MIDDLE, ...LARGE, ...TWO]
export const pictureOf = (id: string): Picture | null => PICTURES.find((x) => x.id === id) ?? null
/** What grows in each square. */
export const kindsOf = (p: Pick<Picture, "rows" | "two">): Kind[] => p.rows.flatMap((r) => [...r].map((c): Kind => (c === "." ? 0 : p.two && c === "o" ? 2 : 1)))
/** Which way it looks, by its eyes: -1 left, 1 right. One that looks straight at you goes right. */
export function facing(p: Picture): 1 | -1 {
  const n = p.rows.length
  const eyes = p.rows.flatMap((r) => [...r].flatMap((c, x) => (c === "e" ? [x - (n - 1) / 2] : [])))
  return eyes.reduce((a, b) => a + b, 0) < -0.4 ? -1 : 1
}
