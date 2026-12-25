// What a wall is made of, and the walls that were drawn by hand: pictures ten
// blocks wide, one letter a block. Data only.
//
//   b  biscuit       one knock
//   c  cracker       two: the first bites a corner off
//   i  sugar ice     slides away along its row, and takes with it what it meets
//   j  jam puff      one, and a sprinkle falls out of it
//   p  popping sugar one, and its neighbours feel it
//   k  layer cake    three: a layer each
//   T  a cutter      tin, with dough over it: looks like a biscuit until it is met,
//                    never breaks, and is what is left when the dough is gone
//   O  the oven      glides to and fro and gives a sprinkle for each knock; it
//                    is not part of the wall, and leaves when the wall is gone

export type Kind = "b" | "c" | "i" | "j" | "p" | "k" | "O" | "T"
export const KINDS: readonly Kind[] = ["b", "j", "c", "i", "p", "O", "k", "T"]
export const HITS: Readonly<Record<Kind, number>> = { b: 1, c: 2, i: 1, j: 1, p: 1, k: 3, O: 3, T: 2 }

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
  /** How much the baker asks for: wished-for pieces to each knock the wall takes. */
  readonly ask: number
  /** How many comets may fall before the oven cools. `null`: as many as they like. */
  readonly spare: number | null
  /** The bird that crosses this sky and lifts a comet over the wall. */
  readonly lift: boolean
  readonly oven: boolean
  /** Made walls played between one picture and the next. */
  readonly between: number
  /** The wall goes to and fro, so many units a second. */
  readonly drift?: number
  /** The round starts with two comets. */
  readonly pair?: boolean
  /** Two sprinkles fall where one did. */
  readonly feast?: boolean
  /** One wish has hardly been met before she has the next. */
  readonly eager?: boolean
  /** The bird of the lift is hardly gone before it is back. */
  readonly flock?: boolean
}

export const SKIES: readonly Sky[] = [
  { id: "morning", name: "Breakfast Sky", kinds: ["b", "j"], sprinkles: ["wide", "slow"], speed: 64, half: 13, ask: 0.20, spare: null, lift: false, oven: false, between: 0 },
  { id: "cliffs", name: "Cracker Cliffs", kinds: ["b", "j", "c"], sprinkles: ["wide", "slow", "two"], speed: 65, half: 12.5, ask: 0.22, spare: null, lift: false, oven: false, between: 1 },
  { id: "frost", name: "Sugar Frost", kinds: ["b", "j", "c", "i"], sprinkles: ["wide", "two", "slow", "sticky"], speed: 66, half: 12, ask: 0.31, spare: null, lift: false, oven: false, between: 2 },
  { id: "roads", name: "Bird Roads", kinds: ["b", "j", "i", "p"], sprinkles: ["wide", "two", "sticky", "slow"], speed: 66, half: 11.4, ask: 0.15, spare: 9, lift: true, oven: false, between: 2 },
  { id: "ovens", name: "Oven Row", kinds: ["b", "c", "i", "p"], sprinkles: ["two", "sticky", "wide", "shower"], speed: 64, half: 11.6, ask: 0.16, spare: 11, lift: false, oven: true, between: 3 },
  { id: "hills", name: "Cake Hills", kinds: ["b", "j", "c", "p", "k"], sprinkles: ["two", "shower", "wide", "sticky"], speed: 70, half: 10.8, ask: 0.145, spare: 12, lift: true, oven: false, between: 3 },
  { id: "night", name: "Night Kitchen", kinds: ["b", "j", "c", "i", "p", "k"], sprinkles: ["two", "hot", "shower", "wide"], speed: 73, half: 10.4, ask: 0.11, spare: 7, lift: false, oven: true, between: 3 },
  { id: "honey", name: "Honey Dawn", kinds: ["b", "j", "c", "i", "p", "k"], sprinkles: ["two", "hot", "sticky", "shower", "wide"], speed: 76, half: 10, ask: 0.125, spare: 8, lift: true, oven: true, between: 3 },
  // Later skies: their pictures come one at a time, by walls cleared (`from`).
  { id: "drift", name: "Drifting Sky", kinds: ["b", "j", "c", "i", "p", "k"], sprinkles: ["two", "sticky", "slow", "wide"], speed: 76, half: 9.6, ask: 0.23, spare: 7, lift: true, oven: false, between: 0, drift: 9 },
  { id: "tins", name: "Cutter Night", kinds: ["b", "j", "p", "T"], sprinkles: ["two", "wide", "sticky"], speed: 78, half: 9.4, ask: 0.21, spare: 6, lift: false, oven: false, between: 0 },
]

export type Picture = { readonly id: string; readonly name: string; readonly sky: number; readonly rows: readonly string[]; /** Walls cleared before it comes; `null`: in its turn. */ readonly from: number | null; /** One of the first cutters: as gentle as the first sky. */ readonly soft?: boolean }
const draw = (sky: number, id: string, name: string, rows: string): Picture => ({ id, name, sky, rows: rows.trim().split(/\s+/), from: null })

const MAIN: readonly Picture[] = [
  draw(0, "heart", "A heart", ".bb....bb. bbbb..bbbb bbbjbbjbbb .bbbbbbbb. ...bbbb... ....bb...."),
  draw(0, "boat", "A boat", "....b..... ....bb.... ....bjb... ....bbbb.. ....b..... bbbbbbbbbb .bbjbbjbb."),
  draw(0, "cup", "A cup", ".bbbbbb... .bbbbbbbb. .bjbbjb.b. .bbbbbbbb. ..bbbb...."),
  draw(0, "fish", "A fish", "...bbb...b .bbbbbb.bb bbjbbbbbbb .bbbbbb.bb ...bbb...b"),
  draw(0, "sun", "The sun", "....bb.... .bb.bb.bb. ..bbbbbb.. bbbjbbjbbb ..bbbbbb.. .bb.bb.bb. ....bb...."),

  draw(1, "house", "A house", "....bb.... ...cccc... ..cccccc.. .bbbbbbbb. .bjb..bjb. .bbb..bbb. .bbb..bbb."),
  draw(1, "turtle", "A turtle", "...cbbc... ..cbcbcb.. .bbcjbcbbb .bbbbbbbbb .bb....bb."),
  draw(1, "mushroom", "A mushroom", "..bbbbbb.. .bjbbbbjb. bbbbjjbbbb ...bbbb... ...bbbb... ..cccccc.."),
  draw(1, "crab", "A crab", "b.b....b.b bbcj..jcbb .b.b..b.b. .bbbbbbbb. .bbbccbbb. .b.b..b.b."),
  draw(1, "key", "A key", ".bbbb..... bb..bb.... b....bbbbb b....bbbjb bb..bb.c.c .bbbb..c.c"),

  draw(2, "flake", "A snowflake", "..iiiiii.. i...ii...i ii..ii..ii iiiijjiiii ii..ii..ii i...ii...i ..iiiiii.."),
  draw(2, "penguin", "A penguin", "...cbbc... ..bbccbb.. ..bbjjbb.. .bbiiiibb. .cbiiiibc. .bbiiiibb. ..biiiib.. ..bb..bb.."),
  draw(2, "igloo", "An igloo", "...iiii... ..iiijii.. .iiiiiiii. .ijiiiiii. iiiic..cii iiiic..cii"),
  draw(2, "mitten", "A mitten", "...bbbb... ..bbbbbb.. ..bbjbbb.. b.bbbbbb.. bbbbbbbb.. .bbbbbbb.. ..iiiiii.."),
  draw(2, "tree", "A winter tree", "....ij.... ...bbbb... ..biibbb.. ...bbbb... ..bbbiib.. .bbjbbbbb. ....cc.... ....cc...."),

  draw(3, "butterfly", "A butterfly", "..b....b.. bbb.ii.bbb bpbbiibbpb bjbbiibbjb .bbbiibbb. ..bbiibb.. .bpbiibpb. .bbb..bbb."),
  draw(3, "owl", "An owl", "b........b bbbbbbbbbb bi.ibbi.ib biiibbiiib bbbbjjbbbb .bpbbbbpb. .bbbbbbbb. ..bb..bb.."),
  draw(3, "flower", "A flower", "...bbbb... .bbpbbpbb. .bbbjjbbb. .bbpbbpbb. ...bbbb... ....ii.... .bb.ii.bb. ..bbiibb.."),
  draw(3, "kite", "A kite", "....bb.... ...bpbb... ..bbbbbb.. .bbbjjbbb. ...bbpb... ....bb.... .....i.... ....ii...."),
  draw(3, "balloon", "A balloon", "...bbbb... ..bpbbpb.. .bbbbbbbb. .bbjbbjbb. ..bbbbbb.. ...i..i... ....bb.... ....bb...."),

  draw(4, "train", "A train", "b.......... bb..bb.... .b..bb.ccc .bbbbbbcic bbbbpbbccc bbbbbbbccc .bb..bb.bb .bb..bb.bb".replace("b..........", "b.........")),
  draw(4, "castle", "A castle", "b.b....b.b bbb.bb.bbb bpb.bb.bpb bbbbbbbbbb bcbbccbbcb bbbcccccbb bbbccccbbb".replace("bbbcccccbb", "bbbccccbbb")),
  draw(4, "teapot", "A teapot", "....cc.... ..bbbbbb.. b.bbbbbbbb bbbbpbbb.b .bbbbbbb.b ..bpbbpbbb ..bbbbbb.. ...cccc..."),
  draw(4, "robot", "A robot", "....ii.... ..bbbbbb.. ..bibbib.. ..bbbbbb.. c.cccccc.c cccpccpccc ..cccccc.. ..bb..bb.."),
  draw(4, "truck", "A truck", "bbbbbb.... bbpbbb.... bbbbbbbbb. bbbpbbbiib bbbbbbbiib bbbbbbbbbb .cc...cc.. .cc...cc.."),

  draw(5, "cake", "A birthday cake", "..j.jj.j.. ..b.bb.b.. ..kkkkkk.. ..bpbbpb.. .kkkkkkkk. .bbbbbbbb. cccccccccc"),
  draw(5, "cat", "A cat", "bb......bb bbb....bbb bbbbbbbbbb bjbbbbbbjb bbbbppbbbb bbbbbbbbbb .bbkkkkbb. ..bbbbbb.."),
  draw(5, "apple", "An apple", ".....cc... ....cc.... .bbbbbbbb. bbbpbbbbbb bbbbbbbpbb bbbbkkbbbb .bbbjjbbb. ..bb..bb.."),
  draw(5, "frog", "A frog", ".bb....bb. bjjb..bjjb bbbbbbbbbb bbbbbbbbbb bkkkkkkkkb .bbbbbbbb. bb.bppb.bb".replace("bkkkkkkkkb", "bckkcckkcb")),
  draw(5, "bell", "A bell", "....cc.... ...bbbb... ..bbpbbb.. ..bbbbbb.. ..bbbpbb.. .bbbbbbbb. kkkkkkkkkk ....jj...."),

  draw(6, "moon", "The moon", "...bbbb... .bpbb..... bbbk...... bbb....... bbb....... bbbk....b. .bbpb..bb. ...bbbbb.."),
  draw(6, "rocket", "A rocket", "....bb.... ...bbbb... ...biib... ...biib... ..bbbbbb.. .kbbppbbk. .k.bbbb.k. ...j..j..."),
  draw(6, "bat", "A bat", "...b..b... b..bbbb..b bb.jbbj.bb bbbbbbbbbb bbbbkkbbbb b.bbkkbb.b b..bbbb..b ....pp...."),
  draw(6, "lantern", "A lantern", "...cccc... ....cc.... ..kkkkkk.. ..bpiipb.. ..biiiib.. ..bpiipb.. ..kkkkkk.. ....jj...."),
  draw(6, "whale", "A whale", "..iii..... ...i....b. ...b...bbb .bbbbb..b. bbbbbbbbb. bpbbbbkbb. bbbbjbbbb. .ccccccc.."),

  draw(7, "crown", "A crown", "p...pp...p b...bb...b bb.bbbb.bb bbbbbbbbbb bjbbkkbbjb bbbbbbbbbb cccccccccc"),
  draw(7, "snail", "A snail", ".kkkk..b.b kbbbbk.b.b kbccbk.bbb kbcpbk.bjb kbbbbk.bbb .kkkkbbbb. bbbbbbbbb."),
  draw(7, "dino", "A dinosaur", "bbb....... jbb....... .bb....... .bb.pppp.. .bbbbbbbb. ..bbkbbkbb ..bbbbbb.b ..cc.cc..b"),
  draw(7, "ship", "A tall ship", ".....i.... ..bbbibb.. .bbbbibbb. bbpbbibpbb .....i.... kkkkkkkkkk .bbjbbjbb. ..bbbbbb.."),
  draw(7, "comet", "The comet", "ii........ .iii...... ...iibbbb. ii..bbbbbb .iiibbjkbb ....bbkjbb ..iiibbbb."),
]
/** Seven wide, so that the wall has room to drift. */
const DRIFTERS: readonly (readonly [string, string, string])[] = [
  ["duck", "A duck", "..bbb.. ccbjb.. ..bbb.. ..bb..b .bbbbbb .bbpbbb ..bbbb."],
  ["ghost", "A ghost", ".bbbbb. bbbbbbb bjbbbjb bbbbbbb bbbpbbb bbbbbbb b.b.b.b"],
  ["umbrella", "An umbrella", "...b... .bbbbb. bbpbpbb bbbbbbb ...c... ...c... .c.c... .ccc..."],
  ["icecream", "An ice cream", "...j... ..bbb.. .bbbbb. .bpbpb. ccccccc .ccccc. ..ccc.. ...c..."],
  ["cactus", "A cactus", "..bbb.. b.bpb.. b.bbb.b bbbbb.b ..bbbbb ..bpb.. ..bbb.. .ccccc."],
  ["rabbit", "A rabbit", ".b...b. .b...b. .bb.bb. .bbbbb. .bjbjb. .bbpbb. .bbbbb. ..bbb.."],
  ["anchor", "An anchor", "..ccc.. ..c.c.. ...c... .bbjbb. ...b... b..b..b bb.b.bb .bbbbb."],
  ["bulb", "A light bulb", "..iii.. .iiiii. .iijii. .iiiii. ..iii.. ..ccc.. ..ccc.. ...c..."],
  ["tulip", "A tulip", "b..b..b bb.b.bb bbbjbbb bbbpbbb .bbbbb. ...i... ii.i.ii .iiiii."],
  ["note", "Two notes", "..bbbbb ..bbbbb ..b...b ..b...b ..b...b bbb.bbb bjb.bjb .b...b."],
]
/** The cutters, eight wide. The dough round them is laid by `dough`. */
const TINS: readonly (readonly [string, string, string])[] = [
  ["tin-ladder", "A ladder", "##....## ######## ##....## ######## ##....## ########"],
  ["tin-man", "A gingerbread man", "...##... ...##... ######## ..####.. ..####.. .##..##."],
  ["tin-bone", "A bone", "##....## ######## ######## ##....##"],
  ["tin-bolt", "A lightning bolt", "...####. ..####.. .######. ...###.. ..##.... .#......"],
  ["tin-plane", "An aeroplane", "...##... ...##... ######## ######## ...##... ..####.."],
  ["tin-sock", "A sock", "..####.. ..####.. ..####.. .#####.. ######.. #####..."],
  ["tin-hammer", "A hammer", ".####### .####### ...##... ...##... ...##... ...##..."],
  ["tin-glasses", "A pair of glasses", "###..### #.####.# #.#..#.# ###..###"],
  ["tin-flag", "A flag", "#######. ######## #######. #....... #....... #......."],
  ["tin-arrow", "An arrow", "....#... ....##.. ######## ######## ....##.. ....#..."],
]
/** Dough beside every tin and at its corners; none where the tins close it in, for no comet would reach it. */
function dough(mask: string): string[] {
  const rows = mask.split(" ")
  const tin = (x: number, y: number) => rows[y - 1]?.[x - 1] === "#"
  const high = rows.length + 2
  const open = new Set<string>()
  const go = [[0, 0]]
  for (const [x = 0, y = 0] of go) {
    if (x < 0 || y < 0 || x >= COLS || y >= high || tin(x, y) || open.has(`${x},${y}`)) continue
    open.add(`${x},${y}`)
    go.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
  }
  let n = 0
  return Array.from({ length: high }, (_, y) => Array.from({ length: COLS }, (_, x) => {
    if (tin(x, y)) return "T"
    const near = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => tin(x + a, y + b)))
    if (!near || !open.has(`${x},${y}`)) return "."
    n += 1
    return n % 13 === 5 ? "j" : n % 9 === 0 ? "p" : "b"
  }).join(""))
}
/**
 * Walls cleared before each later picture comes. The first cutters come in the
 * first days, for what is in the dough is the best thing there is to find out;
 * the wall that drifts waits for the sixtieth.
 */
const DRIFT_FROM = [60, 88, 122, 156, 206, 258, 304, 352, 426, 500]
const TIN_FROM: Readonly<Record<string, number>> = { "tin-man": 2, "tin-sock": 9, "tin-bolt": 21, "tin-plane": 40, "tin-hammer": 100, "tin-ladder": 172, "tin-glasses": 232, "tin-flag": 389, "tin-bone": 463, "tin-arrow": 538 }
/** Cutters before this many walls are soft. */
const SOFT_TO = 30
/** The rules of a soft one: the first sky's. */
export const SOFT = { speed: 64, half: 13, spare: null, ask: 0.17, sprinkles: ["wide", "slow"] } as const satisfies Partial<Sky>
export const PICTURES: readonly Picture[] = [
  ...MAIN,
  ...DRIFTERS.map(([id, name, rows], i) => ({ id, name, sky: 8, rows: rows.split(" ").map((r) => `..${r}.`), from: DRIFT_FROM[i] as number })),
  ...TINS.map(([id, name, mask]) => {
    const from = TIN_FROM[id] as number
    const soft = from < SOFT_TO
    // No popping sugar before its own sky has shown it.
    return { id, name, sky: 9, rows: soft ? dough(mask).map((r) => r.replaceAll("p", "b")) : dough(mask), from, soft }
  }),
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
  { id: "wishes", name: "Hungry Baker", from: 588, sky: { eager: true, ask: 0.24 } },
]

/** Pieces that fill the basket for a wall: more for one that takes more knocks. Ice slides off by itself, and counts for two thirds of one. */
export function basketFor(rows: readonly string[], ask: number): number {
  const knocks = [...rows.join("")].reduce((n, k) => n + (k === "." || k === "T" ? 0 : k === "i" ? 0.65 : HITS[k as Kind]), 0)
  return Math.max(3, Math.min(9, Math.round((knocks - 12) * ask)))
}

/** The biggest piece that comes away by itself. */
export const PIECE = 3
/** Pieces small enough to come away, standing free before anything was knocked: a wall with one would break its own rule from the start. */
export function freePieces(rows: readonly string[]): number {
  const seen = new Set<string>()
  const at = (x: number, y: number) => {
    const k = rows[y]?.[x] ?? "."
    return k !== "." && k !== "T"
  }
  let n = 0
  rows.forEach((row, y) => {
    ;[...row].forEach((_, x) => {
      if (!at(x, y) || seen.has(`${x},${y}`)) return
      const piece = [[x, y]]
      seen.add(`${x},${y}`)
      for (const [a = 0, b = 0] of piece) for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]] as const) if (at(c, d) && !seen.has(`${c},${d}`)) {
        seen.add(`${c},${d}`)
        piece.push([c, d])
      }
      if (piece.length <= PIECE) n += 1
    })
  })
  return n
}
