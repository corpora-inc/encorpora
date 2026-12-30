/**
 * Children who play without a child: the acceptance check's pilot (a middling
 * one), and the three the arcade's measurements are made with. Each looks
 * about every so often, sees only so far, and is only so sure of where to go.
 */
export type Care = { readonly every: number; readonly flee: number; readonly want: number; readonly wander: number; readonly sees: number; readonly chooses: boolean }

export const CHILDREN: Readonly<Record<"careless" | "middling" | "careful", Care>> = {
  careless: { every: 0.6, flee: 0.45, want: 1, wander: 0.8, sees: 110, chooses: false },
  middling: { every: 0.3, flee: 1.3, want: 0.7, wander: 0.25, sees: 180, chooses: false },
  careful: { every: 0.1, flee: 2.2, want: 0.5, wander: 0.05, sees: 240, chooses: true },
}

export type Thing = { readonly x: number; readonly y: number; readonly r: number }

export class Pilot {
  x = 0
  y = 0
  private next = 0
  readonly care: Care
  private readonly rng: () => number

  constructor(rng: () => number, care: Care = CHILDREN.middling) {
    this.rng = rng
    this.care = care
  }

  /** Decide again when it is time. `dangers` and `wants` are relative to the diver. */
  steer(dt: number, look: () => { readonly dangers: readonly Thing[]; readonly want: Thing | null }): void {
    this.next -= dt
    if (this.next > 0) return
    const c = this.care
    this.next = c.every * (0.7 + this.rng() * 0.6)
    const { dangers, want } = look()
    let x = 0
    let y = 0
    for (const t of dangers) {
      const d = Math.hypot(t.x, t.y) || 1
      const far = c.sees + t.r
      if (d >= far) continue
      const w = c.flee * (1 - d / far)
      x -= (t.x / d) * w
      y -= (t.y / d) * w
    }
    if (want) {
      const d = Math.hypot(want.x, want.y) || 1
      x += (want.x / d) * c.want
      y += (want.y / d) * c.want
    }
    const a = this.rng() * Math.PI * 2
    x += Math.cos(a) * c.wander
    y += Math.sin(a) * c.wander
    const m = Math.hypot(x, y)
    this.x = m > 0.05 ? x / m : 0
    this.y = m > 0.05 ? y / m : 0
  }

  /** Which card. A careful child takes new lights first, then more light. */
  choose(cards: readonly { readonly kind: string; readonly id: string }[]): number {
    if (!this.care.chooses) return Math.floor(this.rng() * cards.length)
    const worth = (c: { kind: string; id: string }) => (c.kind === "weapon-new" ? 5 : c.id === "rest" ? 4 : c.kind === "weapon-up" || c.id === "p-dmg" || c.id === "p-rate" ? 3 : 1)
    let best = 0
    cards.forEach((c, i) => { if (worth(c) > worth(cards[best]!)) best = i })
    return best
  }
}
