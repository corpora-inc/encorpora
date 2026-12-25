// What is called out over a run. Many ways to say each thing, none said again
// until the others have been, and a good release is not called every time.

export const CALLS = {
  sweet: ["Sweet!", "Whee!", "Wheee!", "So smooth!", "Up you go!", "Zoom!", "Swish!", "Ooh!", "Lovely!", "Woosh!", "Like a bird!", "Sky high!", "Floaty!", "What a swing!"],
  perfect: ["Perfect!", "Just so!", "Wow!", "Dazzling!", "Pure glow!", "Moonward!", "Star swing!", "Oh, beautiful!", "Magic!", "Right on the note!", "Silky!", "Shining!"],
  drop: ["Moon drop!", "Got it!", "Hello, moon!", "Shiny!", "Twinkle!", "A bit of moon!", "Caught it!", "Ooh, moonlight!", "Sleepy moon!", "Moon hug!", "Bright one!", "In the pocket!"],
  fling: ["Snap!", "Boing!", "Off you go!", "Flung!", "Wahoo!", "Snapped up!", "Dragon ride!", "Yahoo!", "Chomp!", "Hop on!", "Ptoo!", "Big throw!"],
  hoop: ["Through!", "Ring!", "Golden!", "Threaded it!", "Hoopla!", "Ding!", "Bright way!", "Loop!", "Round one!", "Shimmer!", "Right through!", "Glowing!"],
  back: ["Up again!", "Here we go!", "And hop!", "Ready!", "Soft landing!", "Once more!", "Fluff is fine!", "Hello again!", "Shake it off!", "Off we go!", "Back on the pad!", "Ta-da!"],
  help: ["A mushroom grew!", "The garden helps!", "Something soft!", "A friend popped up!", "Look, a cap!", "Bounce here!", "A springy one!", "Pop! A mushroom!", "Fresh red cap!", "Soft spot!", "Grown for you!", "A bouncy cushion!"],
  sleep: ["Shh, it sleeps!", "The bramble nods off!", "All clear!", "Sleepy thorns!", "Goodnight, thorns!", "It curls up!", "Snooze!", "No more prickles!", "The way is soft!", "Bramble bedtime!", "Yawn!", "It lets you by!"],
} as const

export type CallKind = keyof typeof CALLS

export class Caller {
  private readonly left = new Map<CallKind, string[]>()
  private last = ""
  private readonly rand: () => number

  constructor(rand: () => number = Math.random) {
    this.rand = rand
  }

  say(kind: CallKind): string {
    let left = this.left.get(kind)
    if (!left || left.length === 0) {
      left = [...CALLS[kind]]
      this.left.set(kind, left)
    }
    let i = Math.floor(this.rand() * left.length)
    if (left[i] === this.last && left.length > 1) i = (i + 1) % left.length
    this.last = left.splice(i, 1)[0] as string
    return this.last
  }
}

/** The end card's line: only for something flown. */
export function endLine(v: { readonly finished: number; readonly drops: number; readonly berries: number; readonly best: number }): string | null {
  if (v.finished + v.drops + v.berries + v.best === 0) return null
  return ["Lovely swinging!", "What a flight!", "Bobbin loved that!", "Sleep well, Bobbin!", "So many glows!", "See you at the lantern!"][(v.finished + v.drops + v.berries) % 6] as string
}
