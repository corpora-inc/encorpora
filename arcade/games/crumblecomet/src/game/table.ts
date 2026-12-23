// The play, drawn: the sky, the wall, the comet, the baker and the bits that
// fly. It is told what happened (`tell`) and answers on the same frame.

import { type PopStyle, Particles, Pops, Shake, Squash } from "../../../../parts/fx/index.ts"
import type { Rect } from "../../../../parts/shell/index.ts"
import { BIRD_Y, type Block, CLOUD_Y, FETCH, H, LASTS, R, type Round, TOP, type Told, W, WIDEST } from "../core/round.ts"
import { CRUMB, drawBaker, drawBird, drawBlock, drawComet, drawSprinkle, FLIGHT, type G, INK, TAIL, TALL } from "./art.ts"
import { drawSky } from "./skies.ts"

export type Wearing = { readonly cloud: string; readonly comet: string; readonly bird: string }
const POP: PopStyle = { font: "900 {px} ui-rounded, 'SF Pro Rounded', system-ui, sans-serif", fill: "#fff6df", edge: INK, edgeWidth: 0.2 }
const TIMED = ["wide", "slow", "sticky", "hot"] as const

export class Table {
  /** Where the play is, and pixels to a unit. */
  x = 0
  y = 0
  s = 3
  w = 320
  h = 568
  time = 0
  calm = false
  private readonly hat = new Squash(300, 0.24)
  private readonly shake = new Shake({ most: 7, turn: 0.006, fade: 0.5 })
  private bumps = new Map<number, number>()
  private trail: { x: number; y: number }[][] = []
  private glad = 0
  private right = false
  private pecked: { x: number; y: number; t: number } | null = null
  private oh = 0
  private wallAt = { side: 0, t: 1 }
  readonly bits = new Particles(
    {
      crumb: { colors: ["#fff"], gravity: 150, drag: { x: 0.8, y: 0.2 }, draw: (g, b) => {
        g.rotate(b.turn)
        g.beginPath()
        g.moveTo(-b.r, -b.r * 0.5)
        g.lineTo(b.r * 0.4, -b.r)
        g.lineTo(b.r, b.r * 0.4)
        g.lineTo(-b.r * 0.3, b.r)
        g.closePath()
        g.fillStyle = b.color
        g.fill()
      } },
      ring: { colors: ["#fffbe8"], gravity: 0, drag: { x: 0, y: 0 }, draw: (g, b, t) => {
        g.beginPath()
        g.arc(0, 0, b.r * (0.4 + t * 1.6), 0, Math.PI * 2)
        g.strokeStyle = b.color
        g.lineWidth = 1.3 * (1 - t)
        g.stroke()
      } },
    },
    220,
  )
  readonly pops = new Pops()

  place(area: Rect, w: number, h: number): void {
    this.w = w
    this.h = h
    this.s = Math.min(area.w / W, area.h / H)
    this.x = area.x + (area.w - W * this.s) / 2
    this.y = area.y + (area.h - H * this.s) / 2
  }
  /** From the screen to the sky. */
  toSky(x: number): number {
    return (x - this.x) / this.s
  }
  reset(): void {
    this.bumps.clear()
    this.bits.clear()
    this.pops.clear()
    this.trail = []
    this.pecked = null
    this.glad = this.oh = 0
  }

  private crumbs(b: Block, x: number, y: number, n: number): void {
    const colors = CRUMB[b.kind]
    for (let k = this.bits.many(n, 3); k > 0; k--) {
      const bit = this.bits.add("crumb", x + (Math.random() - 0.5) * b.w * 0.7, y + (Math.random() - 0.5) * b.h * 0.6, (Math.random() - 0.5) * 60, -10 - Math.random() * 38, 0.5 + Math.random() * 0.4, 0.5 + Math.random() * 0.8)
      bit.color = colors[k % 2] as string
    }
  }
  tell(e: Told): void {
    switch (e.t) {
      case "break": {
        const [x, y] = [e.block.x + e.block.w / 2, e.block.y + e.block.h / 2]
        this.crumbs(e.block, x, y, 11)
        this.bits.add("ring", x, y, 0, 0, 0.28, 4.5)
        if (e.block.kind === "p" || e.block.kind === "O") this.shake.add(0.35)
        if (e.chain >= 3) this.pops.add(`${e.chain}`, x, y, 5 + Math.min(4, e.chain * 0.3), POP, { key: "chain" })
        this.glad = 0.5
        break
      }
      case "crack":
        this.bumps.set(e.block.i, 1)
        this.crumbs(e.block, e.block.x + e.block.w / 2, e.block.y + e.block.h, 5)
        break
      case "ting":
      case "slide":
        this.bumps.set(e.block.i, 1)
        break
      case "cloud":
        this.hat.hit(0.42)
        this.bits.add("ring", e.x, CLOUD_Y, 0, 0, 0.25, 3)
        break
      case "throw":
        this.hat.hit(-0.3)
        break
      case "wall":
        this.wallAt = { side: e.y <= R ? 0 : e.x < W / 2 ? -1 : 1, t: 0 }
        break
      case "caught":
        this.glad = 1
        this.hat.hit(0.2)
        this.bits.add("ring", e.x, CLOUD_Y, 0, 0, 0.45, 8)
        break
      case "bite":
        this.glad = 0.8
        this.hat.hit(0.15)
        this.crumbs(e.block, e.x, CLOUD_Y - 1, 8)
        break
      case "fell":
        this.oh = e.twin ? 0.5 : 0.9
        this.bits.add("ring", e.x, H - 1, 0, 0, 0.4, e.twin ? 4 : 7)
        break
      case "peck":
        this.pecked = { x: e.x, y: e.y, t: 0 }
        break
      case "won":
        this.glad = 3
        for (let k = this.bits.many(60, 6); k > 0; k--) this.bits.add("crumb", Math.random() * W, TOP + Math.random() * 30, (Math.random() - 0.5) * 50, -20 - Math.random() * 40, 1 + Math.random() * 0.5, 0.8 + Math.random()).color = ["#eeb25c", "#ff8fc0", "#a9e3f5", "#fff6df"][k % 4] as string
        break
      default:
    }
  }

  update(dt: number, round: Round | null): void {
    if (!this.calm) this.time += dt
    this.hat.update(dt, this.calm)
    this.shake.update(dt, this.calm)
    for (const [i, v] of this.bumps) {
      if (v - dt * 5 <= 0) this.bumps.delete(i)
      else this.bumps.set(i, v - dt * 5)
    }
    this.bits.calm = this.pops.calm = this.calm
    this.bits.update(dt)
    this.pops.update(dt)
    this.glad = Math.max(0, this.glad - dt)
    this.oh = Math.max(0, this.oh - dt)
    this.wallAt.t += dt * 5
    if (this.pecked) {
      this.pecked.t += dt
      if (this.pecked.t > 1) this.pecked = null
    }
    this.trail = (round?.comets ?? []).map((c, i) => (c.how === "fly" ? [{ x: c.x, y: c.y }, ...(this.trail[i] ?? [])].slice(0, 13) : []))
  }

  draw(g: G, sky: number, round: Round | null, wear: Wearing, more: { readonly hand: boolean; readonly aim: boolean }): void {
    drawSky(g, sky, this.w, this.h, this.time)
    if (!round) return
    g.save()
    g.translate(this.x + this.shake.x, this.y + this.shake.y)
    g.scale(this.s, this.s)
    this.edges(g)
    const t = this.time
    for (const b of round.blocks) {
      if (!b.alive) continue
      const bump = this.calm ? 0 : (this.bumps.get(b.i) ?? 0)
      g.save()
      g.translate(b.x + b.w / 2, b.y + b.h / 2 - bump * 1.1)
      if (bump > 0) {
        g.rotate(Math.sin(bump * 14) * 0.1 * bump)
        g.scale(1 + bump * 0.1, 1 - bump * 0.12)
      }
      if (b.kind === "i" && b.vx !== 0) {
        g.fillStyle = "rgba(230,251,255,0.5)"
        for (let k = 1; k < 4; k++) g.fillRect(-Math.sign(b.vx) * (4 + k * 2.4) - 0.8, -1.5 + k * 0.6, 1.6, 0.6)
      }
      if (b.kind !== "O") g.scale(1, TALL)
      drawBlock(g, b.kind, b.hits, b.i, t)
      g.restore()
    }
    if (round.bird) this.flying(g, wear.bird === "heron" ? "swift" : "heron", round.bird.x, BIRD_Y, round.bird.way)
    if (more.aim) this.landing(g, round)
    for (const l of round.loose) {
      g.save()
      g.translate(l.x, l.y)
      if (!this.calm) g.rotate(Math.sin(l.y * 0.12 + l.block.i) * 0.5)
      g.scale(1, TALL)
      drawBlock(g, l.block.kind, 1, l.block.i, t)
      g.restore()
    }
    for (const d of round.drops) {
      g.save()
      g.translate(d.x + (this.calm ? 0 : Math.sin(t * 3 + d.x) * 0.7), d.y)
      drawSprinkle(g, d.what, t)
      g.restore()
    }
    this.baker(g, round, wear)
    // It had one block, and is away with it.
    if (this.pecked) this.flying(g, wear.bird, this.pecked.x + this.pecked.t * 60, this.pecked.y - 3 - this.pecked.t * 34, 1)
    round.comets.forEach((c, i) => {
      if (c.how === "fetch") {
        // Up beside the hat and over it, the way this bird flies.
        const f = FLIGHT[wear.bird] ?? { sway: 2, sag: 0 }
        const k = Math.min(1, c.t / FETCH)
        const e = k * k * (3 - 2 * k)
        const x = c.x + (round.cloud - c.x) * e + (this.calm ? 0 : Math.sin(k * Math.PI * 2) * f.sway)
        const y = H + 6 + (CLOUD_Y - R - 5 - H - 6) * e - Math.sin(k * Math.PI) * 8 + f.sag * Math.sin(k * Math.PI)
        this.flying(g, wear.bird, x, y, round.cloud >= c.x ? 1 : -1)
        this.comet(g, wear.comet, x, y + 5, false, [])
        return
      }
      if (c.how === "lift") this.flying(g, wear.bird === "heron" ? "swift" : "heron", c.x, c.y - 6, 1)
      if (c.how === "ride" && !round.over) {
        // Which way it will go.
        const a = c.at * WIDEST
        g.fillStyle = "#fffbe8"
        for (let k = 1; k <= 5; k++) {
          const far = 3.5 + k * 3.6 + (this.calm ? 0 : ((t * 5) % 3.6))
          g.globalAlpha = 0.85 - k * 0.13
          g.beginPath()
          g.arc(c.x + Math.sin(a) * far, c.y - Math.cos(a) * far, 0.75, 0, Math.PI * 2)
          g.fill()
        }
        g.globalAlpha = 1
      }
      this.comet(g, wear.comet, c.x, c.y, round.for.hot > 0, this.trail[i] ?? [])
    })
    this.bits.draw(g)
    if (more.hand) this.hand(g, round)
    this.lasting(g, round)
    this.pops.draw(g, W, 0)
    g.restore()
    g.globalAlpha = 1
  }

  /** Two sticks of rock and a bar: where the comet turns back. They light where it did. */
  private edges(g: G): void {
    g.fillStyle = "rgba(24,12,30,0.17)"
    g.fillRect(0, 0, W, H)
    const lit = this.wallAt.t < 1 ? 1 - this.wallAt.t : 0
    const bar = (side: number, x: number, y: number, w: number, h: number) => {
      g.fillStyle = "#fff1dc"
      g.fillRect(x, y, w, h)
      g.fillStyle = side === this.wallAt.side && lit > 0 ? "#ffe07a" : "#e58aa8"
      const long = Math.max(w, h)
      for (let k = 0; k < long; k += 6) g.fillRect(x + (w > h ? k : 0), y + (h > w ? k : 0), w > h ? 3 : w, h > w ? 3 : h)
    }
    bar(-1, -1.3, -1.3, 1.3, H + 1.3)
    bar(1, W, -1.3, 1.3, H + 1.3)
    bar(0, 0, -1.3, W, 1.3)
  }
  private comet(g: G, id: string, x: number, y: number, hot: boolean, trail: readonly { x: number; y: number }[]): void {
    const [pale, main] = TAIL[id] ?? (TAIL["spark"] as readonly [string, string])
    if (!this.calm) trail.forEach((p, k) => {
      if (k === 0) return
      g.globalAlpha = 0.5 * (1 - k / trail.length)
      g.beginPath()
      g.arc(p.x, p.y, R * 1.15 * (1 - k / (trail.length + 3)), 0, Math.PI * 2)
      g.fillStyle = hot ? "#ff7a3a" : k % 2 ? pale : main
      g.fill()
    })
    g.globalAlpha = 0.3
    g.beginPath()
    g.arc(x, y, R * 2, 0, Math.PI * 2)
    g.fillStyle = pale
    g.fill()
    g.globalAlpha = 1
    g.save()
    g.translate(x, y)
    drawComet(g, id, R * 1.12, this.time * 3, hot)
    g.restore()
  }
  private flying(g: G, id: string, x: number, y: number, way: number): void {
    g.save()
    g.translate(x, y)
    g.scale(way * 1.15, 1.15)
    drawBird(g, id, this.time)
    g.restore()
  }
  private baker(g: G, round: Round, wear: Wearing): void {
    const c = round.comets.find((o) => o.how === "fly") ?? round.comets[0]
    const [dx, dy] = c ? [c.x - round.cloud, c.y - CLOUD_Y - 10] : [0, -1]
    const far = Math.max(1, Math.hypot(dx, dy))
    g.save()
    g.translate(round.cloud, CLOUD_Y + (this.calm ? 0 : Math.sin(this.time * 2.3) * 0.25))
    g.scale(1, this.hat.y)
    drawBaker(g, wear.cloud, round.half, { gazeX: dx / far, gazeY: dy / far, blink: !this.calm && this.time % 3.7 < 0.13, mood: this.oh > 0 ? "oh" : this.glad > 0 ? "glad" : "calm", sticky: round.for.sticky > 0, t: this.time })
    g.restore()
  }
  /** Where it will come down, for a child who is learning to be there. */
  private landing(g: G, round: Round): void {
    for (const c of round.comets) {
      if (c.how !== "fly" || c.vy <= 0 || c.y > CLOUD_Y - R) continue
      const span = W - 2 * R
      const run = c.x + (c.vx * (CLOUD_Y - R - c.y)) / c.vy - R
      const at = ((run % (2 * span)) + 2 * span) % (2 * span)
      const x = R + (at > span ? 2 * span - at : at)
      const near = Math.max(0, 1 - (CLOUD_Y - c.y) / 100)
      g.globalAlpha = 0.25 + near * 0.5
      g.strokeStyle = "#fffbe8"
      g.lineWidth = 0.7
      g.beginPath()
      g.ellipse(x, CLOUD_Y + 1, 6.5 - near * 3, 1.7 - near * 0.6, 0, 0, Math.PI * 2)
      g.stroke()
      g.globalAlpha = 1
    }
  }
  /** The hand, for a child who has not moved yet: to and fro under the baker, with her going along. */
  private hand(g: G, round: Round): void {
    const x = round.cloud
    g.save()
    g.translate(x + 7.5, CLOUD_Y + 9.5)
    g.beginPath()
    g.moveTo(-1.2, 0)
    g.quadraticCurveTo(0, -1.6, 1.2, 0)
    g.lineTo(1.2, 4)
    g.quadraticCurveTo(5.4, 4, 5, 7)
    g.quadraticCurveTo(4.6, 11, 1.4, 11)
    g.quadraticCurveTo(-1.6, 11, -3.4, 7)
    g.quadraticCurveTo(-3.6, 5.6, -1.2, 6.4)
    g.closePath()
    g.fillStyle = "#ffffff"
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 0.8
    g.stroke()
    g.restore()
    g.strokeStyle = "#fffbe8"
    g.lineWidth = 1.2
    g.lineCap = "round"
    for (const s of [-1, 1]) {
      const at = x + s * (round.half + 6)
      g.beginPath()
      g.moveTo(at - s * 1.6, CLOUD_Y + 1)
      g.lineTo(at + s * 1.2, CLOUD_Y + 3.6)
      g.lineTo(at - s * 1.6, CLOUD_Y + 6.2)
      g.stroke()
    }
  }
  /** What is working now, and for how much longer: a ring that empties. */
  private lasting(g: G, round: Round): void {
    // On the side the baker is not.
    if (round.cloud < 34) this.right = true
    else if (round.cloud > 66) this.right = false
    let x = 6
    for (const what of TIMED) {
      const left = round.for[what] / LASTS[what]
      if (left <= 0) continue
      g.save()
      g.translate(this.right ? W - x : x, H - 6)
      g.scale(0.95, 0.95)
      drawSprinkle(g, what, this.time)
      g.beginPath()
      g.arc(0, 0, 4.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, left))
      g.strokeStyle = "#ffe07a"
      g.lineWidth = 1.2
      g.stroke()
      g.restore()
      x += 12
    }
  }
}
