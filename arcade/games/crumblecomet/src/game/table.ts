// The play, drawn: the sky, the wall, the comet, the baker and the bits that
// fly. It is told what happened (`tell`) and answers on the same frame.

import { type PopStyle, Particles, Pops, Shake, Squash } from "../../../../parts/fx/index.ts"
import { Bag, Rng } from "../../../../parts/rng/index.ts"
import type { Rect } from "../../../../parts/shell/index.ts"
import { BIRD_Y, type Block, CELL_H, CLOUD_Y, FETCH, H, LASTS, LASTING, R, type Round, TOP, type Told, W, WIDEST } from "../core/round.ts"
import { type Act, CATCHES, DROPS, RALLIES, WISTFUL } from "./acts.ts"
import { CRUMB, drawBaker, drawBird, drawBlock, drawComet, drawHeart, drawSprinkle, type G, INK, TAIL, TALL } from "./art.ts"
import { drawSky } from "./skies.ts"

export type Wearing = { readonly cloud: string; readonly comet: string; readonly bird: string }
const POP: PopStyle = { font: "900 {px} ui-rounded, 'SF Pro Rounded', system-ui, sans-serif", fill: "#fff6df", edge: INK, edgeWidth: 0.2 }
/** The sky is drawn to here: the hat, the baker to her chin, and a little under her. */
export const VIEW = 123
/** The same on a phone on its side, where a finger needs the room and there is no strip under the play. */
const VIEW_SHORT = 127
/** Blocks of one rally that make her take notice. */
const RALLY = 5
type Shape = "crumb" | "dust" | "star" | "chip"
/** How a block bursts: how many bits, how far out, how high, how big a ring, and a second kind of bit. */
export const BURSTS: readonly (readonly [number, number, number, number, Shape])[] = [
  [11, 60, 10, 4.5, "crumb"], [7, 90, 4, 6, "dust"], [14, 36, 34, 3, "crumb"], [9, 70, 18, 5, "star"], [6, 110, 0, 7, "chip"], [16, 50, 0, 4, "dust"],
  [8, 24, 46, 2.5, "chip"], [12, 84, 22, 5.5, "crumb"], [10, 44, -14, 6.5, "dust"], [7, 60, 40, 4, "star"], [13, 100, 10, 3.5, "chip"], [9, 30, 24, 8, "star"],
]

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
  /** The ring round her wish, on its way to where the wish is now. */
  private ring: { x: number; y: number; w: number } | null = null
  /** A heart let fall: the wish it was round went to a comet with no shine. */
  private lost: { x: number; y: number; t: number } | null = null
  private shone = false
  private pecked: { x: number; y: number; t: number } | null = null
  private doing: { act: Act; t: number; long: number } | null = null
  private leaves: { x: number; a: number; t: number } | null = null
  private readonly bags = { drop: new Bag(DROPS, new Rng(11)), catch: new Bag(CATCHES, new Rng(12)), rally: new Bag(RALLIES, new Rng(13)), burst: new Bag(BURSTS, new Rng(14)) }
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
      chip: { colors: ["#fff"], gravity: 190, drag: { x: 0.4, y: 0.1 }, draw: (g, b) => {
        g.rotate(b.turn)
        g.fillStyle = b.color
        g.fillRect(-b.r * 1.7, -b.r * 0.5, b.r * 3.4, b.r)
      } },
      dust: { colors: ["#fff"], gravity: -14, drag: { x: 3, y: 3 }, draw: (g, b, t) => {
        g.globalAlpha *= 0.6
        g.beginPath()
        g.arc(0, 0, b.r * (0.8 + t * 1.6), 0, Math.PI * 2)
        g.fillStyle = b.color
        g.fill()
      } },
      star: { colors: ["#fff"], gravity: 60, drag: { x: 1.2, y: 1 }, draw: (g, b, t) => {
        g.rotate(b.turn)
        g.beginPath()
        for (let i = 0; i < 8; i++) g.lineTo(Math.cos((i / 8) * Math.PI * 2) * b.r * (i % 2 ? 0.5 : 1.8 - t), Math.sin((i / 8) * Math.PI * 2) * b.r * (i % 2 ? 0.5 : 1.8 - t))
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
    const tall = h < 460 ? VIEW_SHORT : VIEW
    this.s = Math.min(area.w / W, area.h / tall)
    this.x = area.x + (area.w - W * this.s) / 2
    this.y = area.y + (area.h - tall * this.s) / 2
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
    this.glad = 0
    this.doing = null
    this.leaves = null
    this.ring = this.lost = null
    this.shone = false
  }

  private crumbs(b: Block, x: number, y: number, n: number): void {
    const colors = CRUMB[b.kind]
    for (let k = this.bits.many(n, 3); k > 0; k--) {
      const bit = this.bits.add("crumb", x + (Math.random() - 0.5) * b.w * 0.7, y + (Math.random() - 0.5) * b.h * 0.6, (Math.random() - 0.5) * 60, -10 - Math.random() * 38, 0.5 + Math.random() * 0.4, 0.5 + Math.random() * 0.8)
      bit.color = colors[k % 2] as string
    }
  }
  /** She does it at once, whatever she was doing. */
  private act(from: keyof Omit<Table["bags"], "burst">, long = 1): void {
    this.doing = { act: this.bags[from].draw(), t: 0, long }
  }
  tell(e: Told): void {
    switch (e.t) {
      case "break": {
        const [x, y] = [e.block.x + e.block.w / 2, e.block.y + e.block.h / 2]
        const [n, wide, up, ring, shape] = this.bags.burst.draw()
        const colors = CRUMB[e.block.kind]
        for (let k = this.bits.many(n, 3); k > 0; k--) this.bits.add(k % 2 ? "crumb" : shape, x + (Math.random() - 0.5) * 7, y + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * wide, -up - Math.random() * 28, 0.45 + Math.random() * 0.45, 0.5 + Math.random() * 0.8).color = colors[k % 2] as string
        this.bits.add("ring", x, y, 0, 0, 0.28, ring)
        if (e.chain === RALLY) this.act("rally", 1.3)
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
        if (e.first) this.crumbs(e.block, e.block.x + e.block.w / 2, e.block.y + e.block.h / 2, 9)
        this.bumps.set(e.block.i, 1)
        break
      case "slide":
        this.bumps.set(e.block.i, 1)
        break
      case "cloud":
        this.hat.hit(0.42)
        this.bits.add("ring", e.x, CLOUD_Y, 0, 0, 0.25, 3)
        this.leaves = { x: e.x, a: e.at * WIDEST, t: 0 }
        break
      case "met":
        for (let k = this.bits.many(14, 4); k > 0; k--) this.bits.add("star", e.x, e.y, (Math.random() - 0.5) * 90, -10 - Math.random() * 40, 0.6 + Math.random() * 0.4, 0.9 + Math.random()).color = "#ffe07a"
        this.bits.add("ring", e.x, e.y, 0, 0, 0.45, 11)
        break
      case "spoiled":
        // She sees it go, and looks up after the next.
        this.lost = { x: e.x, y: e.y, t: 0 }
        this.doing = { act: WISTFUL, t: 0, long: 1 }
        break
      case "full":
        this.act("rally", 1.6)
        this.shake.add(0.3)
        for (let k = this.bits.many(22, 5); k > 0; k--) this.bits.add("star", e.x, CLOUD_Y - 1, (Math.random() - 0.5) * 120, -30 - Math.random() * 60, 0.7 + Math.random() * 0.4, 0.9 + Math.random()).color = ["#ffe07a", "#fffbe8"][k % 2] as string
        break
      case "toss":
        this.hat.hit(-0.35)
        this.bits.add("ring", e.x, CLOUD_Y, 0, 0, 0.3, 5)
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
        this.act("catch")
        this.bits.add("ring", e.x, CLOUD_Y, 0, 0, 0.45, 8)
        break
      case "bite":
        this.glad = 0.8
        this.hat.hit(0.15)
        if (!this.doing || this.doing.t > 0.4) this.act("catch")
        this.crumbs(e.block, e.x, CLOUD_Y - 1, 8)
        if (e.gold) {
          this.bits.add("ring", e.x, CLOUD_Y - 2, 0, 0, 0.4, 7)
          this.pops.add("+1", e.x, CLOUD_Y - 6, 6, POP, { key: "gold" })
        }
        break
      case "fell":
        this.act("drop", e.twin ? 0.7 : 1.1)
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
    if (this.doing) {
      this.doing.t += dt / this.doing.long
      if (this.doing.t >= 1) this.doing = null
    }
    if (this.leaves) {
      this.leaves.t += dt * 1.7
      if (this.leaves.t >= 1) this.leaves = null
    }
    this.wallAt.t += dt * 5
    if (this.lost) {
      this.lost.t += dt * 1.2
      if (this.lost.t >= 1) this.lost = null
    }
    this.follow(dt, round)
    if (this.pecked) {
      this.pecked.t += dt
      if (this.pecked.t > 1) this.pecked = null
    }
    this.trail = (round?.comets ?? []).map((c, i) => (c.how === "fly" ? [{ x: c.x, y: c.y }, ...(this.trail[i] ?? [])].slice(0, 13) : []))
  }

  /** The ring goes over to a new wish where it can be seen going; and when the comet's gold is spent, it falls off it. */
  private follow(dt: number, round: Round | null): void {
    const list = round?.wish.filter((b) => b.alive) ?? []
    if (list.length === 0) this.ring = null
    else {
      const x = Math.min(...list.map((b) => b.x))
      const to = { x, y: (list[0] as Block).y, w: Math.max(...list.map((b) => b.x + b.w)) - x }
      const k = this.ring && !this.calm ? 1 - Math.exp(-dt * 9) : 1
      const at = this.ring ?? to
      this.ring = { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k, w: at.w + (to.w - at.w) * k }
    }
    const c = round?.comets.find((o) => o.shines) ?? null
    if (this.shone && !c) {
      const at = round?.comets.find((o) => o.how === "fly")
      if (at) for (let k = this.bits.many(8, 3); k > 0; k--) this.bits.add("star", at.x, at.y, (Math.random() - 0.5) * 34, 6 + Math.random() * 20, 0.5 + Math.random() * 0.3, 0.7 + Math.random() * 0.5).color = "#ffe07a"
    }
    this.shone = c !== null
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
      // When the last biscuit is gone, whatever tin was never met shows itself.
      drawBlock(g, b.kind, b.kind === "T" && round.won ? 1 : b.hits, b.i, t)
      g.restore()
    }
    if (round.bird) this.flying(g, wear.bird === "heron" ? "swift" : "heron", round.bird.x, BIRD_Y, round.bird.way)
    this.wished(g, round)
    if (more.aim) this.landing(g, round)
    // Which way it went off the hat, for as long as it takes to see it.
    if (this.leaves) this.dots(g, this.leaves.x, CLOUD_Y - R, this.leaves.a, 7, 0.9 * (1 - this.leaves.t), 0)
    for (const l of round.loose) {
      g.save()
      g.translate(l.x, l.y)
      if (l.gold) this.halo(g, 7.5)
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
    for (const o of round.tossed) {
      if (o.wait > 0) continue
      g.save()
      g.translate(o.x, o.y)
      this.halo(g, 6)
      g.rotate(this.calm ? 0 : o.y * 0.13)
      g.scale(0.8, 0.8 * TALL)
      drawBlock(g, o.kind, 1, o.i, t)
      g.restore()
    }
    // It had one block, and is away with it.
    if (this.pecked) this.flying(g, wear.bird, this.pecked.x + this.pecked.t * 60, this.pecked.y - 3 - this.pecked.t * 34, 1)
    round.comets.forEach((c, i) => {
      if (c.how === "fetch") {
        const k = Math.min(1, c.t / FETCH)
        const [x, y, hangs] = handOver(wear.bird, k, c.x, round.cloud, this.calm)
        this.flying(g, wear.bird, x, y, round.cloud >= c.x ? 1 : -1)
        this.comet(g, wear.comet, x, y + hangs, false, [])
        return
      }
      if (c.how === "lift") this.flying(g, wear.bird === "heron" ? "swift" : "heron", c.x, c.y - 6, 1)
      if (c.how === "ride" && !round.over) {
        // Which way it will go: it rolls, and the line with it.
        this.dots(g, c.x, c.y, c.at * WIDEST, 6, 0.95, this.calm ? 0 : (t * 5) % 3.6)
      }
      if (c.shines && c.how === "fly") this.halo(g, 5.4, c.x, c.y)
      this.comet(g, wear.comet, c.x, c.y, round.for.hot > 0, this.trail[i] ?? [])
    })
    this.bits.draw(g)
    if (more.hand) this.hand(g, round)
    this.lasting(g, round)
    this.pops.draw(g, W, 0)
    g.restore()
    g.globalAlpha = 1
  }

  private dots(g: G, x: number, y: number, a: number, n: number, alpha: number, on: number): void {
    g.fillStyle = "#fffbe8"
    for (let k = 1; k <= n; k++) {
      const far = 3.5 + k * 3.6 + on
      g.globalAlpha = Math.max(0, alpha * (1 - k / (n + 1.5)))
      g.beginPath()
      g.arc(x + Math.sin(a) * far, y - Math.cos(a) * far, 0.8, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
  }
  /** The baker's gold: round what she wishes for, the comet that can bring it, and the piece on its way. */
  private halo(g: G, r: number, x = 0, y = 0): void {
    const was = g.globalAlpha
    g.strokeStyle = "#ffe07a"
    g.lineWidth = 0.9
    g.lineCap = "round"
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + (this.calm ? 0 : this.time * 1.5)
      g.beginPath()
      g.moveTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72)
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      g.stroke()
    }
    g.globalAlpha = was
  }
  /**
   * What she wishes for: a ring round it, and a heart. The ring is gold with
   * rays while a comet shines that can bring it, just as the comet is; when
   * the shine is spent, both are plain.
   */
  private wished(g: G, round: Round): void {
    if (this.lost) {
      const { x, y, t } = this.lost
      g.save()
      g.globalAlpha = 1 - t * t
      g.translate(x + (this.calm ? 0 : Math.sin(t * 9) * 2), y + 4 + t * t * 34)
      g.rotate(this.calm ? 0 : Math.sin(t * 9) * 0.4)
      drawHeart(g, 0, 0, 1.15, true)
      g.restore()
    }
    if (!this.ring) return
    const lit = round.comets.some((c) => c.shines || (c.how === "ride" && round.tended))
    const beat = this.calm || !lit ? 0.3 : 0.5 + 0.5 * Math.sin(this.time * 4)
    const out = 0.5 + beat * 0.7
    // Whole at the sides of the sky, too.
    const left = Math.max(1.1, this.ring.x - out)
    const right = Math.min(W - 1.1, this.ring.x + this.ring.w + out)
    const top = this.ring.y - out
    const tall = CELL_H + out * 2
    if (lit && !this.calm) {
      g.strokeStyle = "#ffe07a"
      g.lineWidth = 0.8
      g.lineCap = "round"
      for (const [k, x] of [left + 3, (left + right) / 2, right - 3].entries()) {
        g.beginPath()
        g.moveTo(x + (k - 1) * 0.6, top - 1.6)
        g.lineTo(x + (k - 1) * 1.6, top - 3.2 - beat)
        g.stroke()
      }
    }
    g.beginPath()
    g.roundRect(left, top, right - left, tall, 3)
    g.strokeStyle = INK
    g.lineWidth = 2.1
    g.stroke()
    g.strokeStyle = lit ? "#ffe07a" : "#cdb9b0"
    g.lineWidth = 1.2
    g.stroke()
    drawHeart(g, (left + right) / 2, top + tall + 1.9, lit ? 1 + beat * 0.18 : 0.85, !lit)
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
    drawBaker(g, wear.cloud, round.half, { gazeX: dx / far, gazeY: dy / far, blink: !this.calm && this.time % 3.7 < 0.13, mood: this.glad > 0 ? "glad" : "calm", act: this.doing ? { act: this.doing.act, at: this.doing.t } : null, calm: this.calm, sticky: round.for.sticky > 0, t: this.time })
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
  /** The hand, for a child who has not moved yet: beside her face, whole, and going along as she glides (`Round.glide`). */
  private hand(g: G, round: Round): void {
    const x = round.cloud
    g.save()
    g.translate(x + 12.5, CLOUD_Y + 8.2)
    g.scale(0.86, 0.86)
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
    for (const what of LASTING) {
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

/** How each bird brings the comet back: where the bird is, `k` of the way, and how far under it the comet hangs. */
export function handOver(bird: string, k: number, from: number, to: number, calm: boolean): readonly [number, number, number] {
  const e = k * k * (3 - 2 * k)
  const [low, high] = [H + 6, CLOUD_Y - R - 5]
  const x = from + (to - from) * e
  const y = low + (high - low) * e
  const arc = Math.sin(k * Math.PI)
  if (calm) return [x, y - arc * 8, 5]
  switch (bird) {
    case "owl":
      // Out of the side, without a sound, and flat along the top.
      return [to + (from < to ? -1 : 1) * 46 * (1 - e), high - 10 * (1 - k), 5]
    case "puffin":
      // Straight up like a cork, and down to her.
      return [from + (to - from) * k ** 3, low + (high - low) * Math.min(1, k * 2.2) - Math.max(0, Math.sin((k - 0.3) * 4.4)) * 12, 5]
    case "heron":
      // High over, in one slow bow.
      return [x, y - arc * 34, 5]
    case "pelican":
      // Low, with it in the bill, and tosses it the last of the way.
      return [x + (from < to ? -12 : 12) * e, y + arc * 5, k < 0.6 ? 0 : 5 - Math.sin(((k - 0.6) / 0.4) * Math.PI) * 13]
    case "swift":
      // Once round the loop.
      return [x + Math.sin(k * Math.PI * 2) * 17, y - (1 - Math.cos(k * Math.PI * 2)) * 11, 5]
    case "hoopoe":
      // Three hops on nothing.
      return [x, y - Math.abs(Math.sin(k * Math.PI * 3)) * 11, 5]
    default:
      // The wren: this way, that way.
      return [x + Math.sin(k * Math.PI * 5) * 10 * (1 - k), y - arc * 8, 5]
  }
}
