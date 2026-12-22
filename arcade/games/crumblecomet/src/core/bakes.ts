// What a wall is made of, and the walls that were drawn by hand: pictures ten
// blocks wide, one letter a block. Data only.
//
//   b  biscuit       one knock
//   c  cracker       two: the first bites a corner off
//   i  sugar ice     slides away along its row, and takes with it what it meets
//   j  jam puff      one, and a sprinkle falls out of it
//   p  popping sugar one, and its neighbours feel it
//   k  layer cake    three: a layer each
//   O  the oven      glides to and fro and gives a sprinkle for each knock; it
//                    is not part of the wall, and leaves when the wall is gone

export type Kind = "b" | "c" | "i" | "j" | "p" | "k" | "O"
export const KINDS: readonly Kind[] = ["b", "j", "c", "i", "p", "O", "k"]
export const HITS: Readonly<Record<Kind, number>> = { b: 1, c: 2, i: 1, j: 1, p: 1, k: 3, O: 3 }

/** What falls out of a puff, and what it does to the comet or the cloud. */
export type Sprinkle = "wide" | "slow" | "two" | "sticky" | "shower" | "hot"

export const COLS = 10
export const ROWS = 8

export type Sky = {
  readonly id: string
  readonly name: string
  /** The kinds a made wall here may use. The last is the new one. */
  readonly kinds: readonly Kind[]
  readonly sprinkles: readonly Sprinkle[]
  /** How quick the comet is, in units a second. The sky is 100 wide. */
  readonly speed: number
  /** Half of the cloud's width. */
  readonly half: number
  /** How many comets may fall before the oven cools. `null`: as many as they like. */
  readonly spare: number | null
  /** The bird that crosses this sky and lifts a comet over the wall. */
  readonly lift: boolean
  readonly oven: boolean
  /** Made walls played between one picture and the next. */
  readonly between: number
  /** The round starts with two comets. */
  readonly pair?: boolean
  /** Two sprinkles fall where one did. */
  readonly feast?: boolean
  /** The bird of the lift is hardly gone before it is back. */
  readonly flock?: boolean
}

export const SKIES: readonly Sky[] = [
  { id: "morning", name: "Breakfast Sky", kinds: ["b", "j"], sprinkles: ["wide", "slow"], speed: 58, half: 13, spare: null, lift: false, oven: false, between: 0 },
  { id: "cliffs", name: "Cracker Cliffs", kinds: ["b", "j", "c"], sprinkles: ["wide", "slow", "two"], speed: 61, half: 12.5, spare: null, lift: false, oven: false, between: 1 },
  { id: "frost", name: "Sugar Frost", kinds: ["b", "j", "c", "i"], sprinkles: ["wide", "two", "slow", "sticky"], speed: 61, half: 11.5, spare: null, lift: false, oven: false, between: 2 },
  { id: "roads", name: "Bird Roads", kinds: ["b", "j", "i", "p"], sprinkles: ["wide", "two", "sticky", "slow"], speed: 62, half: 11.2, spare: 6, lift: true, oven: false, between: 2 },
  { id: "ovens", name: "Oven Row", kinds: ["b", "c", "i", "p"], sprinkles: ["two", "sticky", "wide", "shower"], speed: 65, half: 11, spare: 6, lift: false, oven: true, between: 3 },
  { id: "hills", name: "Cake Hills", kinds: ["b", "j", "c", "p", "k"], sprinkles: ["two", "shower", "wide", "sticky"], speed: 67, half: 10.6, spare: 5, lift: true, oven: false, between: 3 },
  { id: "night", name: "Night Kitchen", kinds: ["b", "j", "c", "i", "p", "k"], sprinkles: ["two", "hot", "shower", "wide"], speed: 68, half: 10.3, spare: 5, lift: false, oven: true, between: 3 },
  { id: "honey", name: "Honey Dawn", kinds: ["b", "j", "c", "i", "p", "k"], sprinkles: ["two", "hot", "sticky", "shower", "wide"], speed: 70, half: 10, spare: 5, lift: true, oven: true, between: 3 },
]

export type Picture = { readonly id: string; readonly name: string; readonly sky: number; readonly rows: readonly string[] }
const draw = (sky: number, id: string, name: string, rows: string): Picture => ({ id, name, sky, rows: rows.trim().split(/\s+/) })

export const PICTURES: readonly Picture[] = [
  draw(0, "heart", "A heart", ".bb....bb. bbbb..bbbb bbbjbbjbbb .bbbbbbbb. ..bbbbbb.. ....bb...."),
  draw(0, "boat", "A boat", "....b..... ....bb.... ....bjb... ....bbbb.. ....b..... bbbbbbbbbb .bbjbbjbb."),
  draw(0, "cup", "A cup", "..b..b.... ...b..b... bbbbbbbb.. bbjbbjbbbb bbbbbbbb.b bbbbbbbbbb .bbbbbb..."),
  draw(0, "fish", "A fish", "...bbbb..b .bbbbbbbbb bb.bbjbbbb bbbbbbbbbb .bbbjbbbbb ...bbbb..b"),
  draw(0, "sun", "The sun", "b...bb...b .b.bbbb.b. ..bjbbjb.. bbbbbbbbbb ..bbbbbb.. .b.bbbb.b. b...bb...b"),

  draw(1, "house", "A house", "....cc.... ...cccc... ..cccccc.. .bbbbbbbb. .bjbbbbjb. .bbb..bbb. .bbb..bbb."),
  draw(1, "turtle", "A turtle", "...cccc... ..cbcbcb.. .cbcjcbcbb .cccccccbb .bb....bb. .bb....bb."),
  draw(1, "mushroom", "A mushroom", "...cccc... .cjcccccc. cccccjcccc cccccccccc ...bbbb... ...bbbb... ..bbbbbb.."),
  draw(1, "crab", "A crab", "cc......cc c.b....b.c cc.b..b.cc .bbbbbbbb. .bjbbbbjb. .bbbbbbbb. b..b..b..b"),
  draw(1, "key", "A key", ".ccc...... c...c..... c...cbbbbb c...cbbjbb c...c..b.b .ccc...b.b"),

  draw(2, "flake", "A snowflake", "i...ii...i .i..ii..i. ..ijiiji.. iiiibbiiii ..ijiiji.. .i..ii..i. i...ii...i"),
  draw(2, "penguin", "A penguin", "...cccc... ..cbccbc.. ..ccjjcc.. .cciiiicc. .cciiiicc. .cciiiicc. ..ciiiic.. ..bb..bb.."),
  draw(2, "igloo", "An igloo", "...iiii... ..iiijii.. .iiiiiiii. .ijiiiiii. iiiic..cii iiiic..cii"),
  draw(2, "mitten", "A mitten", "...bbbb... ...bbbbb.. .b.bbjbb.. .bbbbbbb.. .bbbbbbb.. ..bbbbbb.. ...iiiii.. ...ccccc.."),
  draw(2, "tree", "A winter tree", "....ij.... ...bbbb... ..biibbb.. ...bbbb... ..bbbiib.. .bbjbbbbb. ....cc.... ....cc...."),

  draw(3, "butterfly", "A butterfly", "bb..bb..bb bpb.bb.bpb bbbbbbbbbb .bjbbbbjb. ..bbbbbb.. .bpbbbbpb. .bb.bb.bb."),
  draw(3, "owl", "An owl", "b........b bbbbbbbbbb bi.ibbi.ib biiibbiiib bbbbjjbbbb .bpbbbbpb. .bbbbbbbb. ..bb..bb.."),
  draw(3, "flower", "A flower", "...bbbb... .bbpbbpbb. .bbbjjbbb. .bbpbbpbb. ...bbbb... ....ii.... .bb.ii.bb. ..bbiibb.."),
  draw(3, "kite", "A kite", "....bb.... ...bpbb... ..bbbbpb.. .bbbjjbbb. ..bpbbbb.. ...bbbb... ....bb.... .....i.i.."),
  draw(3, "balloon", "A balloon", "...bbbb... ..bpbbpb.. .bbbbbbbb. .bbjbbjbb. ..bbbbbb.. ...i..i... ....bb.... ....bb...."),

  draw(4, "train", "A train", "b.......... bb..bb.... .b..bb.ccc .bbbbbbcic bbbbpbbccc bbbbbbbccc .bb..bb.bb .bb..bb.bb".replace("b..........", "b.........")),
  draw(4, "castle", "A castle", "b.b....b.b bbb.bb.bbb bpb.bb.bpb bbbbbbbbbb bcbbccbbcb bbbcccccbb bbbccccbbb".replace("bbbcccccbb", "bbbccccbbb")),
  draw(4, "teapot", "A teapot", "....cc.... ..bbbbbb.. b.bbbbbbbb bbbbpbbb.b .bbbbbbb.b ..bpbbpbbb ..bbbbbb.. ...cccc..."),
  draw(4, "robot", "A robot", "....ii.... ..bbbbbb.. ..bibbib.. ..bbbbbb.. c.cccccc.c cccpccpccc ..cccccc.. ..bb..bb.."),
  draw(4, "truck", "A truck", "bbbbbb.... bbpbbb.... bbbbbbbbb. bbbpbbbiib bbbbbbbiib bbbbbbbbbb .cc...cc.. .cc...cc.."),

  draw(5, "cake", "A birthday cake", "..j.jj.j.. ..b.bb.b.. ..kkkkkk.. ..bpbbpb.. .kkkkkkkk. .bbbbbbbb. cccccccccc"),
  draw(5, "cat", "A cat", "bb......bb bbb....bbb bbbbbbbbbb bjbbbbbbjb bbbbppbbbb bbbbbbbbbb .bbkkkkbb. ..bbbbbb.."),
  draw(5, "apple", "An apple", ".....cc... ....c..... .bbbbbbbb. bbbpbbbbbb bbbbbbbpbb bbbbkkbbbb .bbbjjbbb. ..bb..bb.."),
  draw(5, "frog", "A frog", ".bb....bb. bjjb..bjjb bbbbbbbbbb bbbbbbbbbb bkkkkkkkkb .bbbbbbbb. bb.bppb.bb".replace("bkkkkkkkkb", "bckkcckkcb")),
  draw(5, "bell", "A bell", "....cc.... ...bbbb... ..bbpbbb.. ..bbbbbb.. ..bbbpbb.. .bbbbbbbb. kkkkkkkkkk ....jj...."),

  draw(6, "moon", "The moon", "...bbbb... .bbbb..... bbbk....p. bbb....... bbb....p.. bbbk....j. .bbbb...b. ...bbbbb.."),
  draw(6, "rocket", "A rocket", "....bb.... ...bbbb... ...biib... ...biib... ..bbbbbb.. .kbbppbbk. .k.bbbb.k. ...j..j..."),
  draw(6, "bat", "A bat", "...b..b... b..bbbb..b bb.bjjb.bb bbbbbbbbbb bpbbbbbbpb b.b.kk.b.b ....kk...."),
  draw(6, "lantern", "A lantern", "...cccc... ....cc.... ..kkkkkk.. ..bpiipb.. ..biiiib.. ..bpiipb.. ..kkkkkk.. ....jj...."),
  draw(6, "whale", "A whale", "..i.i..... ...i....b. ...b...bbb .bbbbb..b. bbbbbbbbb. bpbbbbkbb. bbbbjbbbb. .ccccccc.."),

  draw(7, "crown", "A crown", "p...pp...p b...bb...b bb.bbbb.bb bbbbbbbbbb bjbbkkbbjb bbbbbbbbbb cccccccccc"),
  draw(7, "snail", "A snail", ".kkkk..b.b kbbbbk.b.b kbccbk.bbb kbcpbk.bjb kbbbbk.bbb .kkkkbbbb. bbbbbbbbb."),
  draw(7, "dino", "A dinosaur", "......bbb. ......bjbb ......bbbb .p.p.bbb.. bbkbkbbb.. bbbbbbbb.. .cc..cc... .cc..cc..."),
  draw(7, "ship", "A tall ship", "...b...b.. ..bb..bb.. .bpb.bpb.. bbbbbbbb.. ...i...i.. kkkkkkkkkk .bbjbbjbb. ..bbbbbb.."),
  draw(7, "comet", "The comet", "......bbbb .....bbbbb p.i.bbjkbb ..i.bbkkbb i.ii.bbbbb .p.i..bbb. i..i.p....".replace("p.i.bbjkbb", "p.i.bjkbbb").replace("..i.bbkkbb", "..i.bbkjbb")),
]
export const pictureAt = (id: string): Picture | null => PICTURES.find((p) => p.id === id) ?? null

// ─── Turns: made walls with one rule changed ─────────────────────────────────

export type Turn = { readonly id: string; readonly name: string; /** Walls cleared before it comes. */ readonly from: number; readonly sky: Partial<Sky>; readonly lay?: (kind: Kind, x: number, y: number) => Kind }
export const TURNS: readonly Turn[] = [
  { id: "pair", name: "Twin Comets", from: 44, sky: { pair: true } },
  { id: "rink", name: "Skating Rink", from: 74, sky: {}, lay: (k) => (k === "b" ? "i" : k) },
  { id: "feast", name: "Sprinkle Feast", from: 104, sky: { feast: true, oven: true } },
  { id: "flock", name: "Busy Birds", from: 146, sky: { lift: true, flock: true } },
  { id: "pop", name: "Popping Night", from: 180, sky: {}, lay: (k, x, y) => (k === "b" && (x + y) % 2 === 0 ? "p" : k) },
  { id: "tower", name: "Layer on Layer", from: 218, sky: { feast: true }, lay: (k, _x, y) => (k === "b" && y === 0 ? "k" : k) },
]
