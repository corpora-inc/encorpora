// Shapes a long body can draw. The one idea that makes this game its own: a
// guest at the rim wishes for a noodle shape, and the wyrm draws it by going
// that way. A shape is read from the turns along the body, the newest first:
// S straight on, A one way, B the other. Turned round, mirrored, begun at its
// other end or drawn a size larger it is the same shape.

/** What a guest does in the soup when its wish has come true. */
export type Gift = "fly" | "call" | "shake" | "ride" | "dust" | "corners" | "round" | "swoop" | "slow" | "dig"
export type Knot = {
  readonly id: string
  readonly name: string
  readonly guest: string
  /** Runs before this guest comes to the rim. */
  readonly comes: number
  readonly gift: Gift
  /** Turns from the tail to the head: how it is drawn, by a hand and in the picture. */
  readonly draw: string
  /** Every way to have made the same shape, a size or two larger too: a right shape is never refused for its size. */
  readonly forms: readonly string[]
}

const S = (n: number) => "S".repeat(n)
/** At its own size, one larger and two larger. */
const sizes = (of: (more: number) => string | readonly string[]): string[] => [0, 1, 2].flatMap(of)
/** All round a rectangle, begun anywhere. `least`: its shorter side, in steps. */
const loops = (least: number): string[] =>
  sizes((i) => sizes((j) => {
    const [w, h] = [least + i, least + j]
    const unit = `${S(w - 1)}A${S(h - 1)}A`
    return [...unit].map((_, at) => unit.repeat(4).slice(at, at + 2 * (w + h) - 2))
  }))

/**
 * In the order they come. None of the first is what a wyrm draws by going for
 * dumplings: a horseshoe or a hook came true by itself in every run, and
 * taught nothing (knots.test.ts counts it).
 */
export const KNOTS: readonly Knot[] = [
  { id: "hat", name: "Little hat", guest: "Stilt", comes: 0, gift: "fly", draw: "SBAABS", forms: ["SBAABS", "SBASABS"] },
  { id: "stairs", name: "Stairs", guest: "Honka", comes: 3, gift: "call", draw: "ABABAB", forms: ["ABABAB", "BABABA", ...[1, 2].map((n) => ["A", "B", "A", "B", "A"].join(S(n)))] },
  { id: "wave", name: "Wave", guest: "Bristle", comes: 6, gift: "shake", draw: "SAASBBS", forms: sizes((n) => `S${S(n)}AAS${S(n)}BB${S(n)}S`) },
  { id: "fence", name: "Fence", guest: "Mossback", comes: 11, gift: "ride", draw: "AABBAABB", forms: ["ABBAABBA", ...sizes((n) => `A${S(n)}AB${S(n)}BA${S(n)}AB${S(n)}B`)] },
  { id: "ring", name: "Ring", guest: "Dusta", comes: 17, gift: "dust", draw: "SASASA", forms: loops(2) },
  { id: "fold", name: "Fold", guest: "Pinchy", comes: 24, gift: "corners", draw: "SSAASSBBSS", forms: sizes((n) => `SSA${S(n)}ASSB${S(n)}BSS`) },
  { id: "flash", name: "Lightning", guest: "Dribble", comes: 33, gift: "round", draw: "SSABABSS", forms: sizes((n) => `SSA${S(n)}B${S(n)}A${S(n)}BSS`) },
  { id: "steps", name: "Wide steps", guest: "Flit", comes: 46, gift: "swoop", draw: "SASBSASBS", forms: sizes((n) => `SA${S(n + 1)}B${S(n + 1)}A${S(n + 1)}BS`) },
  { id: "bun", name: "Snail bun", guest: "Slo", comes: 62, gift: "slow", draw: "SASASAA", forms: sizes((i) => sizes((j) => `${S(i + 1)}A${S(j + 1)}A${S(i + 1)}A${S(j)}A`)) },
  { id: "hoop", name: "Big hoop", guest: "Grub", comes: 80, gift: "dig", draw: "SSASSASSAS", forms: loops(3) },
]

/** Cells of body a shape takes. */
export const cellsOf = (k: Knot): number => k.draw.length + 2
const mirror = (s: string) => s.replace(/[AB]/g, (c) => (c === "A" ? "B" : "A"))
const back = (s: string) => [...s].reverse().join("")
/** Every way to draw a shape, tail to head: as its picture has it, from its other end, begun at another corner, larger; and each in a mirror. The nearest to the picture first. */
const FORMS: readonly (readonly string[])[] = KNOTS.map((k) => [...new Set([k.draw, back(k.draw), ...k.forms, ...k.forms.map(back)].flatMap((d) => [d, mirror(d)]))].sort((a, b) => a.length - b.length))
/** Those of the picture's own size: what a path on the soup shows. */
export const formsOf = (k: number): readonly string[] => (FORMS[k] as readonly string[]).filter((f) => f.length === (KNOTS[k] as Knot).draw.length)
/** What is still to draw, from what the front of the body has drawn already, in any size: the shortest first. */
export function restsOf(k: number, moves: readonly number[]): string[] {
  const { body } = drawnOf(k, moves)
  if (body === 0) return []
  const done = back(turnsOf(moves).slice(0, body - 2))
  return (FORMS[k] as readonly string[]).filter((f) => f.startsWith(done) && f.length > done.length).map((f) => f.slice(done.length))
}
const LONGEST = Math.max(...FORMS.flat().map((f) => f.length))

/** `moves`: which way each cell of the body was entered, the head's first; 0 up, 1 right, 2 down, 3 left. */
export function turnsOf(moves: readonly number[], most = LONGEST): string {
  let out = ""
  for (let i = 0; i + 1 < moves.length && out.length < most; i++) out += ["S", "A", "X", "B"][((moves[i] as number) - (moves[i + 1] as number) + 4) % 4]
  return out
}
/** Whether the front of the body is this shape now, from either end, turned, mirrored or a size larger. */
export function isKnot(k: number, moves: readonly number[]): boolean {
  const turns = back(turnsOf(moves))
  return (FORMS[k] as readonly string[]).some((f) => turns.endsWith(f))
}
export type Drawn = { /** Of the picture. */ readonly cells: number; /** Of the body. */ readonly body: number; /** It is being drawn from the end where the picture has its head. */ readonly fromHead: boolean }
/** How much of the shape the front of the body has drawn so far: its picture fills in as the wyrm goes. */
export function drawnOf(k: number, moves: readonly number[]): Drawn {
  const { draw } = KNOTS[k] as Knot
  const forms = FORMS[k] as readonly string[]
  const turns = turnsOf(moves)
  const all = draw.length + 2
  for (let n = turns.length; n > 0; n--) {
    const done = back(turns.slice(0, n))
    // Straight on is the start of anything: it counts once a turn has been made.
    if (!/[AB]/.test(done)) break
    const form = forms.find((f) => f.startsWith(done))
    if (form === undefined) continue
    const there = back(draw)
    // A larger one fills the picture by its share.
    const cells = n === form.length ? all : Math.min(all - 1, Math.floor(((n + 2) / (form.length + 2)) * all))
    return { cells, body: n + 2, fromHead: draw !== form && draw !== mirror(form) && (there === form || there === mirror(form)) }
  }
  return { cells: 0, body: 0, fromHead: false }
}
/** The cells of a shape from its tail, for its picture. */
export function pathOf(k: number): readonly (readonly [number, number])[] {
  let [x, y, way] = [0, 0, 1]
  const out: [number, number][] = [[0, 0]]
  const go = () => {
    x += [0, 1, 0, -1][way] as number
    y += [-1, 0, 1, 0][way] as number
    out.push([x, y])
  }
  go()
  for (const t of (KNOTS[k] as Knot).draw) {
    way = (way + (t === "A" ? 1 : t === "B" ? 3 : 0)) % 4
    go()
  }
  return out
}
