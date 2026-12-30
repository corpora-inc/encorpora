// A small canvas for Node: enough of one to see the birds and the visitors as
// shapes, in a test, without a browser. It fills and strokes paths, flat
// colours only (a gradient is its first colour that can be seen), one sample a
// pixel. Not used by the game.

type M = readonly [number, number, number, number, number, number]
type Pt = readonly [number, number]
const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const at = (m: M, x: number, y: number): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]

type Op = readonly [string, ...number[]]
/** The letters of an SVG path this game uses: M L H V C Q Z. */
function parse(d: string): Op[] {
  const ops: Op[] = []
  const words = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []
  const size: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 }
  let letter = ""
  for (let i = 0; i < words.length; ) {
    if (/[a-zA-Z]/.test(words[i] as string)) letter = words[i++] as string
    const n = size[letter]
    if (n === undefined) throw new Error(`raster: no ${letter} in "${d}"`)
    ops.push([letter, ...words.slice(i, i + n).map(Number)])
    i += n
    if (letter === "M") letter = "L"
    if (n === 0 && i < words.length && !/[a-zA-Z]/.test(words[i] as string)) throw new Error(`raster: after Z in "${d}"`)
  }
  return ops
}
export class FakePath2D {
  readonly ops: Op[]
  constructor(d = "") {
    this.ops = parse(d)
  }
}

export class Raster {
  readonly w: number
  readonly h: number
  /** Four bytes a pixel. */
  readonly px: Uint8Array
  fillStyle: unknown = "#000"
  strokeStyle: unknown = "#000"
  lineWidth = 1
  globalAlpha = 1
  lineCap = "butt"
  lineJoin = "miter"
  private m: M = [1, 0, 0, 1, 0, 0]
  private readonly stack: { m: M; fill: unknown; stroke: unknown; line: number; alpha: number; clip: Uint8Array | null }[] = []
  private subs: Pt[][] = []
  private clipped: Uint8Array | null = null

  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.px = new Uint8Array(w * h * 4)
  }
  save(): void {
    this.stack.push({ m: this.m, fill: this.fillStyle, stroke: this.strokeStyle, line: this.lineWidth, alpha: this.globalAlpha, clip: this.clipped })
  }
  restore(): void {
    const s = this.stack.pop()
    if (!s) return
    this.m = s.m
    this.fillStyle = s.fill
    this.strokeStyle = s.stroke
    this.lineWidth = s.line
    this.globalAlpha = s.alpha
    this.clipped = s.clip
  }
  translate(x: number, y: number): void {
    this.m = mul(this.m, [1, 0, 0, 1, x, y])
  }
  scale(x: number, y: number): void {
    this.m = mul(this.m, [x, 0, 0, y, 0, 0])
  }
  rotate(a: number): void {
    this.m = mul(this.m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0])
  }
  createLinearGradient() {
    return this.gradient()
  }
  createRadialGradient() {
    return this.gradient()
  }
  private gradient() {
    const g = { color: "", addColorStop: (_: number, c: string) => (g.color ||= c) }
    return g
  }
  // Paths. The last point is kept in the path's own space.
  private pen: Pt = [0, 0]
  beginPath(): void {
    this.subs = []
  }
  moveTo(x: number, y: number): void {
    this.subs.push([at(this.m, x, y)])
    this.pen = [x, y]
  }
  lineTo(x: number, y: number): void {
    if (this.subs.length === 0) this.moveTo(x, y)
    this.subs[this.subs.length - 1]?.push(at(this.m, x, y))
    this.pen = [x, y]
  }
  private curve(f: (t: number) => Pt, n = 14): void {
    for (let i = 1; i <= n; i++) this.lineTo(...f(i / n))
  }
  quadraticCurveTo(a: number, b: number, x: number, y: number): void {
    const [p, q] = this.pen
    this.curve((t) => [(1 - t) ** 2 * p + 2 * (1 - t) * t * a + t * t * x, (1 - t) ** 2 * q + 2 * (1 - t) * t * b + t * t * y])
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void {
    const [p, q] = this.pen
    this.curve((t) => [(1 - t) ** 3 * p + 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * c + t ** 3 * x, (1 - t) ** 3 * q + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * d + t ** 3 * y])
  }
  ellipse(x: number, y: number, a: number, b: number, turn: number, from: number, to: number): void {
    const p = (t: number): Pt => {
      const k = from + (to - from) * t
      const u = Math.cos(k) * a
      const v = Math.sin(k) * b
      return [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)]
    }
    const first = p(0)
    if (this.subs.length === 0 || to - from >= 6.28) this.moveTo(...first)
    else this.lineTo(...first)
    this.curve(p, 36)
  }
  arc(x: number, y: number, r: number, from: number, to: number): void {
    this.ellipse(x, y, r, r, 0, from, to)
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.moveTo(x, y)
    this.lineTo(x + w, y)
    this.lineTo(x + w, y + h)
    this.lineTo(x, y + h)
    this.closePath()
  }
  closePath(): void {
    const s = this.subs[this.subs.length - 1]
    if (s?.[0]) s.push(s[0])
  }
  private use(path?: FakePath2D): void {
    if (!path) return
    this.beginPath()
    for (const [k, ...n] of path.ops) {
      const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = n
      if (k === "M") this.moveTo(a, b)
      else if (k === "L") this.lineTo(a, b)
      else if (k === "H") this.lineTo(a, this.pen[1])
      else if (k === "V") this.lineTo(this.pen[0], a)
      else if (k === "Q") this.quadraticCurveTo(a, b, c, d)
      else if (k === "C") this.bezierCurveTo(a, b, c, d, e, f)
      else this.closePath()
    }
  }
  private inside(): Uint8Array {
    const hit = new Uint8Array(this.w * this.h)
    for (let y = 0; y < this.h; y++) {
      const Y = y + 0.5
      const cross: [number, number][] = []
      for (const s of this.subs) {
        for (let i = 0; i < s.length; i++) {
          const [x0, y0] = s[i] as Pt
          const [x1, y1] = s[(i + 1) % s.length] as Pt
          if (y0 <= Y === y1 <= Y) continue
          cross.push([x0 + ((Y - y0) / (y1 - y0)) * (x1 - x0), y1 > y0 ? 1 : -1])
        }
      }
      cross.sort((a, b) => a[0] - b[0])
      let wind = 0
      for (let i = 0; i + 1 < cross.length; i++) {
        wind += (cross[i] as [number, number])[1]
        if (wind === 0) continue
        const to = Math.min(this.w - 0.5, (cross[i + 1] as [number, number])[0])
        for (let x = Math.max(0, Math.ceil((cross[i] as [number, number])[0] - 0.5)); x + 0.5 <= to; x++) hit[y * this.w + x] = 1
      }
    }
    return hit
  }
  private paint(hit: Uint8Array, style: unknown): void {
    const text = typeof style === "string" ? style : ((style as { color?: string } | null)?.color ?? "#000")
    let r = 0
    let g = 0
    let b = 0
    let a = this.globalAlpha
    const rgba = /^rgba?\(([^)]*)\)/.exec(text)
    if (rgba) {
      const n = (rgba[1] as string).split(",").map(Number)
      ;[r, g, b] = [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0]
      a *= n[3] ?? 1
    } else {
      const hex = text.length === 4 ? [...text.slice(1)].map((c) => c + c).join("") : text.slice(1)
      ;[r, g, b] = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
      if (hex.length === 8) a *= Number.parseInt(hex.slice(6), 16) / 255
    }
    for (let i = 0; i < hit.length; i++) {
      if (!hit[i] || (this.clipped && !this.clipped[i])) continue
      const under = (this.px[i * 4 + 3] as number) / 255
      const over = a + under * (1 - a)
      if (over <= 0) continue
      for (const [k, v] of [r, g, b].entries()) this.px[i * 4 + k] = Math.round((v * a + (this.px[i * 4 + k] as number) * under * (1 - a)) / over)
      this.px[i * 4 + 3] = Math.round(over * 255)
    }
  }
  fill(path?: FakePath2D): void {
    this.use(path)
    this.paint(this.inside(), this.fillStyle)
  }
  clip(): void {
    const hit = this.inside()
    const was = this.clipped
    this.clipped = was ? hit.map((v, i) => (v && was[i] ? 1 : 0)) : hit
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    this.beginPath()
    this.rect(x, y, w, h)
    this.fill()
  }
  stroke(path?: FakePath2D): void {
    this.use(path)
    const r = (this.lineWidth * Math.sqrt(Math.abs(this.m[0] * this.m[3] - this.m[1] * this.m[2]))) / 2
    const hit = new Uint8Array(this.w * this.h)
    for (const s of this.subs) {
      for (let i = 0; i + 1 < s.length; i++) {
        const [x0, y0] = s[i] as Pt
        const [x1, y1] = s[i + 1] as Pt
        const long = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1e-9
        for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - r)); y <= Math.min(this.h - 1, Math.max(y0, y1) + r); y++) {
          for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - r)); x <= Math.min(this.w - 1, Math.max(x0, x1) + r); x++) {
            const t = Math.max(0, Math.min(1, ((x + 0.5 - x0) * (x1 - x0) + (y + 0.5 - y0) * (y1 - y0)) / long))
            if (Math.hypot(x + 0.5 - x0 - t * (x1 - x0), y + 0.5 - y0 - t * (y1 - y0)) <= Math.max(0.5, r)) hit[y * this.w + x] = 1
          }
        }
      }
    }
    this.paint(hit, this.strokeStyle)
  }
}
