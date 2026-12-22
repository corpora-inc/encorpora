// Shapes a long body can draw. The one idea that makes this game its own: a
// guest at the rim wishes for a noodle shape, and the wyrm draws it by going
// that way. A shape is read from the turns along the body, the newest first:
// S straight on, A one way, B the other. Turned round, mirrored or begun
// at its other end it is the same shape.

export type Knot = {
  readonly id: string
  readonly name: string
  readonly guest: string
  /** Runs before this guest comes to the rim. */
  readonly comes: number
  /** Turns from the tail to the head: how it is drawn, by a hand and in the picture. */
  readonly draw: string
  /** Other ways to have made the same shape. */
  readonly also?: readonly string[]
}

const rounds = (unit: string, turns: number): string[] => [...unit].map((_, i) => unit.repeat(9).slice(i, i + turns))

export const KNOTS: readonly Knot[] = [
  { id: "shoe", name: "Horseshoe", guest: "Stilt", comes: 1, draw: "SAAS" },
  { id: "hook", name: "Hook", guest: "Honka", comes: 3, draw: "SSSAAS" },
  { id: "stairs", name: "Stairs", guest: "Bristle", comes: 6, draw: "ABABAB", also: ["BABABA"] },
  { id: "bowl", name: "Bowl", guest: "Mossback", comes: 11, draw: "SSASSASS" },
  { id: "ring", name: "Ring", guest: "Dusta", comes: 17, draw: "SASASA", also: rounds("SA", 6) },
  { id: "fold", name: "Fold", guest: "Pinchy", comes: 24, draw: "SSAASSBBSS" },
  { id: "fence", name: "Fence", guest: "Dribble", comes: 33, draw: "AABBAABB", also: ["ABBAABBA"] },
  { id: "steps", name: "Wide steps", guest: "Flit", comes: 46, draw: "SASBSASBS" },
  { id: "bun", name: "Snail bun", guest: "Slo", comes: 62, draw: "SASASAA" },
  { id: "hoop", name: "Big hoop", guest: "Grub", comes: 80, draw: "SSASSASSAS", also: rounds("SSA", 10) },
]

/** Cells of body a shape takes. */
export const cellsOf = (k: Knot): number => k.draw.length + 2
const mirror = (s: string) => s.replace(/[AB]/g, (c) => (c === "A" ? "B" : "A"))
const back = (s: string) => [...s].reverse().join("")
/** Every way to draw a shape, tail to head: as its picture has it, from its other end, begun at another corner; and each in a mirror. */
const FORMS: readonly (readonly string[])[] = KNOTS.map((k) => [...new Set([k.draw, back(k.draw), ...(k.also ?? []), ...(k.also ?? []).map(back)].flatMap((d) => [d, mirror(d)]))])
export const formsOf = (k: number): readonly string[] => FORMS[k] as readonly string[]

/** `moves`: which way each cell of the body was entered, the head's first; 0 up, 1 right, 2 down, 3 left. */
export function turnsOf(moves: readonly number[], most = 12): string {
  let out = ""
  for (let i = 0; i + 1 < moves.length && out.length < most; i++) out += ["S", "A", "X", "B"][((moves[i] as number) - (moves[i + 1] as number) + 4) % 4]
  return out
}
/** Whether the front of the body is this shape now, from either end, turned or mirrored. */
export function isKnot(k: number, moves: readonly number[]): boolean {
  const n = (KNOTS[k] as Knot).draw.length
  const turns = back(turnsOf(moves, n))
  return turns.length === n && formsOf(k).includes(turns)
}
export type Drawn = { readonly cells: number; /** It is being drawn from the end where the picture has its head. */ readonly fromHead: boolean }
/** How much of the shape the front of the body has drawn so far: its picture fills in as the wyrm goes. */
export function drawnOf(k: number, moves: readonly number[]): Drawn {
  const { draw } = KNOTS[k] as Knot
  const turns = turnsOf(moves, draw.length)
  for (let n = turns.length; n > 0; n--) {
    const done = back(turns.slice(0, n))
    // Straight on is the start of anything: it counts once a turn has been made.
    if (!/[AB]/.test(done)) return { cells: 0, fromHead: false }
    const form = formsOf(k).find((f) => f.startsWith(done))
    if (form !== undefined) {
      const there = back(draw)
      return { cells: n + 2, fromHead: draw !== form && draw !== mirror(form) && (there === form || there === mirror(form)) }
    }
  }
  return { cells: 0, fromHead: false }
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
