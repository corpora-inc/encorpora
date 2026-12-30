// The ribbon behind the buggy: a colour for each clean landing in a row, two
// for each turn of a flip landed clean. A crash or a hard landing lets it go.
// It pays nothing and changes nothing: it is there to be grown. The bell of a
// clean landing climbs with the same row, so what is heard is seen.

export const COLOURS = ["#ff5a7a", "#ff9a3c", "#ffd23f", "#7ee05a", "#5cf2d0", "#7fa8ff", "#c08aff"] as const
/** Seconds a stretch of it stays, and how wide one colour is (m). */
const STAYS = 0.75
const WIDE = 0.13
/** Metres between two points of it, and the most it keeps. */
const APART = 0.22
const MOST = 120

type Point = { x: number; y: number; age: number }

export class Ribbon {
  /** Colours in it now, 0 to 7. */
  colours = 0
  private readonly points: Point[] = []

  /** A stunt came down: clean, or not. */
  landed(flips: number, clean: boolean): void {
    this.colours = clean ? Math.min(COLOURS.length, this.colours + Math.max(1, flips * 2)) : 0
  }

  /** It is let go, and what is left of it fades where it is. */
  drop(): void {
    this.colours = 0
  }

  /** Somewhere else at once: nothing joins the two places. */
  clear(): void {
    this.points.length = 0
  }

  /** The buggy's tail is here now. */
  update(dt: number, x: number, y: number): void {
    for (const p of this.points) p.age += dt
    while (this.points.length > 0 && ((this.points[0] as Point).age > STAYS || this.points.length > MOST)) this.points.shift()
    const last = this.points.at(-1)
    if (this.colours > 0 && (!last || Math.hypot(x - last.x, y - last.y) >= APART)) this.points.push({ x, y, age: 0 })
  }

  get length(): number {
    return this.points.length
  }

  /** Draw in a world-metre context. `colours`: how many it has, or had when it was let go. */
  private drawn = 0
  draw(ctx: CanvasRenderingContext2D): void {
    if (this.colours > 0) this.drawn = this.colours
    const n = this.points.length
    if (n < 3) return
    ctx.globalAlpha = 0.9
    for (let band = 0; band < this.drawn; band++) {
      const from = (this.drawn / 2 - band) * WIDE
      ctx.fillStyle = COLOURS[band] as string
      ctx.beginPath()
      // Along one edge to the tail end, and back along the other; it thins as it ages.
      for (let k = 0; k < n * 2; k++) {
        const i = k < n ? k : 2 * n - 1 - k
        const p = this.points[i] as Point
        const a = this.points[Math.max(0, i - 1)] as Point
        const b = this.points[Math.min(n - 1, i + 1)] as Point
        const long = Math.hypot(b.x - a.x, b.y - a.y) || 1
        const off = (k < n ? from : from - WIDE) * Math.max(0, 1 - p.age / STAYS)
        ctx.lineTo(p.x - ((b.y - a.y) / long) * off, p.y + ((b.x - a.x) / long) * off)
      }
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
}
