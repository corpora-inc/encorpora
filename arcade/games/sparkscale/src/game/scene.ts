// The living place: dragons fly in sooty, queue, soak, get scrubbed, rinsed,
// fluffed and shined by otters, and fly off sparkling; geysers fill and
// burst; dragon friends doze in their nests. The model (../model/state.ts)
// decides what is earned; the scene shows it honestly: the queue forms in
// front of the slowest station, each station's speed comes from its crew, and
// the pearls a leaving dragon shows are what the place earned since the last.

import { COMMONS, commonsAt, friendship, guestsOf, SPECIES, type Species, sparkling, speciesById } from "../model/dragons.ts"
import { GEYSERS, STATIONS } from "../model/economy.ts"
import { short } from "../model/numbers.ts"
import { SCRUBS, SLEEPER_AT, starsUp } from "../model/places.ts"
import { awake, loosePart, type Rates, SMOOTH_ENOUGH, type State } from "../model/state.ts"
import { found, nextWing, roofSeats, WINGS } from "../model/wings.ts"
import { paintBalloon, paintCrateBox } from "./crate.ts"
import { Deal, type Exit, EXITS, MANNERS, type Reaction, REACTION_SECONDS, reactionPose, REACTIONS, SPLASHES } from "./reactions.ts"
import { PIP_SHAPE, reachOf, shapeOf } from "./shapes.ts"
import * as spots from "./spots.ts"
import { type Eave, type Rect, drawBathhouse, drawCliff, drawGarden, drawSky } from "./backdrop.ts"
import { type DragonLook, drawDragon, type Mood, star } from "./dragon.ts"
import { drawGardenGround, drawPoolGuests, paintFlag, paintShut, paintSite, SITE_BOX, type SiteMode } from "./garden.ts"
import { drawOtter } from "./otter.ts"
import { Particles } from "./particles.ts"
import { glow, mix, pearl, soot as sootPuff, withAlpha } from "./sprites.ts"
import { animStation, deckRadius, guestSpot, paintStationBack, paintStationFront, STATION_BOX } from "./stations.ts"
import { paintSleeper, paletteOf, SLEEPER_SPOTS } from "./looks.ts"
import { crewTier, LANTERNS, type Palette, PIPS, RAINBOW, stationTier, TIER_TRIM, wingTier } from "./theme.ts"

export type { Rect }

export type Hit =
  | { kind: "station"; index: number }
  | { kind: "geyser"; index: number }
  | { kind: "nest"; index: number }
  | { kind: "visitor" }
  | { kind: "crate" }
  | { kind: "pip" }
  | { kind: "wing"; index: number }
  | { kind: "firework"; index: number }
  | { kind: "sleeper" }
  | { kind: "ground" }

/** Whether two hits are the same thing. */
export const sameHit = (a: Hit, b: Hit): boolean => a.kind === b.kind && ("index" in a ? a.index : 0) === ("index" in b ? b.index : 0)

export type Target = { area: number; index: number } | null

export type SceneInput = {
  state: State
  rates: Rates
  look: string
  roof: string
  lantern: string
  pip: string
  /** Rooms in the nest cliff. */
  rooms: number
  /** An empty nest is worth a look: a friend would bring a new way to help. */
  nestCalls: boolean
  /** Whether the crate may show (a problem could open it). */
  crate: boolean
  /** The best purchase now: a bouncing arrow over it. */
  arrow: Target
  /** A ring that says "tap here", for the first steps. */
  teach: Target
  selected: Target
  /** What the keyboard points at now, or null. */
  cursor: Hit | null
  calm: boolean
}

type DState = "fly" | "walk" | "queue" | "serve" | "leave"

type VD = {
  id: number
  sp: Species
  x: number
  y: number
  tx: number
  ty: number
  state: DState
  goal: "queue" | "serve" | "exit"
  station: number
  timer: number
  dur: number
  soot: number
  mood: Mood
  f: number
  t: number
  shine: number
  vx: number
  vy: number
  /** Its place in its station's line (0 is next), or -1. */
  qk: number
  /** How it is taking a splash, and for how long so far; whether it has answered in its own kind's way yet. */
  react: Reaction | null
  reactT: number
  answered: boolean
  /** How it takes off. */
  exit: Exit
}

/** A pointing hand `h` high, the tip of its finger at (x, y), leaning in from below on the right; with less than `room` for it below, from the right. */
function drawHand(g: CanvasRenderingContext2D, x: number, y: number, h: number, room: number): void {
  g.save()
  g.translate(x, y)
  g.rotate(room > h * 1.15 ? -0.42 : -1.35)
  g.scale(h / 100, h / 100)
  g.lineJoin = "round"
  g.fillStyle = "#fff4e0"
  g.strokeStyle = "#4a2a1a"
  g.lineWidth = 6
  g.beginPath()
  // Up the finger and down it, over three folded ones, round the palm to the thumb.
  g.moveTo(-9, 56)
  g.lineTo(-9, 9)
  g.arc(0, 9, 9, Math.PI, 0)
  g.lineTo(9, 40)
  g.arc(17, 41, 8, Math.PI, 0)
  g.arc(33, 45, 8, Math.PI, 0)
  g.arc(48, 51, 7, Math.PI, 0)
  g.lineTo(55, 74)
  g.quadraticCurveTo(54, 100, 28, 100)
  g.lineTo(14, 100)
  g.quadraticCurveTo(0, 100, -9, 84)
  g.lineTo(-25, 60)
  g.quadraticCurveTo(-29, 50, -20, 48)
  g.quadraticCurveTo(-14, 48, -9, 56)
  g.closePath()
  g.stroke()
  g.fill()
  g.lineWidth = 3
  for (const [fx, fy] of [[25, 45], [41, 49]] as const) {
    g.beginPath()
    g.moveTo(fx, fy)
    g.lineTo(fx, fy + 13)
    g.stroke()
  }
  g.restore()
}

/** A firework to catch in a festival night: it rises, blooms, and hangs a while. */
type Firework = { live: boolean; x: number; y: number; ty: number; age: number; color: string; cool: number }

/** A dragon shown big over the place for a moment: a wish come true, a kind that sparkles now. */
type Moment = { sp: Species | null; life: number }

/** Dragons in a line drawn at most; the rest wait behind a pennant. */
const QUEUE_SHOWN = 4

const FIREWORK_COLORS = ["#ff6b8a", "#ffe36b", "#6bc8ff", "#9ff0a0", "#c9a8ff", "#ffb36b"] as const

const FW_RISE = 0.9
const FW_HANG = 4.5

/** Where the shown otters stand round a station, in units of its size: two behind, one in front. */
const CREW_SPOTS = [
  [-0.4, -0.06],
  [0.42, -0.08],
  [-0.32, 0.12],
] as const

const NONE: readonly DragonLook[] = []

const GOLD_LOOK: DragonLook = { body: "#f2c03a", belly: "#fff0a0", wing: "#d4a020", horn: "#fff6d0", feature: "gem" }

const byY = (a: VD, b: VD): number => a.y - b.y

/** Stations drawn back to front: the higher row first. */
const WIDE_ORDER = [1, 3, 0, 2, 4] as const
const TALL_ORDER = [0, 1, 2, 3, 4] as const

/** A canvas to paint once and copy each frame. */
function offscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  const g = c.getContext("2d")
  if (!g) throw new Error("sparkscale needs a 2D canvas")
  return [c, g]
}

type Popup = { x: number; y: number; text: string; life: number; max: number; big: boolean; color: string }

/** Soot left after each station: the line washes a dragon clean. */
const SOOT_AFTER = [0.55, 0.25, 0.08, 0.03, 0]

const STATION_BASE = 1.5

export class Scene {
  readonly particles = new Particles()
  rect: Rect = { x: 0, y: 0, w: 1, h: 1 }
  /** The whole canvas, CSS px. */
  full = { w: 1, h: 1 }
  dpr = 1
  /** Which area is shown: 0 baths, 1 geysers, 2 nests; the camera eases there. */
  area = 0
  camera = 0
  time = 0

  private dragons: VD[] = []
  private nextId = 1
  private queues: number[][] = [[], [], [], [], []]
  private occupant: (number | null)[] = [null, null, null, null, null]
  private spawnIn = 0.5
  private popups: Popup[] = []
  private pending = 0
  private sinceExit = 0
  private bumped: number[] = [0, 0, 0, 0, 0]
  private geyserBump: number[] = [0, 0, 0]
  private bursting: number[] = [0, 0, 0]
  private pipCheer = 0
  /** How Pip is glad this time. */
  private pipWay: Reaction = "hop"
  private pipCount = 0
  private readonly reactions = new Deal(REACTIONS, Date.now(), "splash")
  private readonly pipWays = new Deal(REACTIONS, Date.now(), "pip")
  private readonly exits = new Deal(EXITS, Date.now(), "exit")
  private readonly splashes = new Deal(SPLASHES, Date.now(), "water")
  /** What the last splash got, for the tests in the page. */
  lastReaction: Reaction | null = null
  private visitorPop = 0
  private drift: { x: number; y: number; v: number; s: number; p: number }[] = []
  private flock: { x: number; y: number; v: number; s: number; sp: Species }[] = []
  private caches = new Map<string, HTMLCanvasElement>()
  private seats: Eave = { x0: 0, x1: 0, y: 0 }
  private eaves: Eave[] = []
  private drawList: VD[] = []
  private fireworks: Firework[] = [0, 1, 2].map(() => ({ live: false, x: 0, y: 0, ty: 0, age: 0, color: "#ffffff", cool: 0 }))
  private skyBurstIn = 0
  private wingBump: number[] = WINGS.map(() => 0)
  private moment: Moment = { sp: null, life: 0 }
  /** Kinds that sparkle now, and their statues; looked at once a second. */
  private sparkSet = new Set<string>()
  private statues: Species[] = []
  private sparkCheck = 0
  /** The line that is longest now: where the Kitchen's chef walks. */
  private slowQ = 0
  /** Kinds met, for the Gift Shop's shelves. */
  private met: Species[] = []
  private readonly isSparkling = (sp: Species): boolean => this.sparkSet.has(sp.id)
  private lastInput: SceneInput | null = null
  /** The governor's share of the busy bits (ambient drift, flocks). */
  effects = 1
  /** Called when a clean dragon flies off (a chime). */
  onLeave: () => void = () => {}

  // ─── Layout ──────────────────────────────────────────────────────────────

  setRect(rect: Rect, full: { w: number; h: number }, dpr: number): void {
    this.rect = rect
    this.full = full
    this.dpr = dpr
    this.caches.clear()
    // Dragons keep their place in the line; their spots move with the layout.
    for (const d of this.dragons) {
      if (d.state === "serve") {
        const p = this.stationPos(d.station)
        d.x = d.tx = p.x
        d.y = d.ty = p.y
      }
    }
    this.retarget(true)
  }

  private get wide(): boolean {
    return spots.isWide(this.rect)
  }

  /** The size of a station: everything else in the baths is measured from it. */
  get stationSize(): number {
    return spots.stationSize(this.rect)
  }

  get dragonSize(): number {
    return this.stationSize * 0.46
  }

  /** Where the deck begins, under the bathhouse. */
  private get deckTop(): number {
    return spots.deckTop(this.rect)
  }

  /**
   * Where station i stands (its floor), in the baths' own coordinates. Wide:
   * a zigzag along the deck. Tall: an S down the whole deck, from the gate at
   * the top left to the way out at the bottom.
   */
  stationPos(i: number): { x: number; y: number } {
    const r = this.rect
    if (this.wide) return { x: r.x + r.w * (0.13 + i * 0.185), y: r.y + r.h * (i % 2 === 0 ? 0.91 : 0.66) }
    return { x: r.x + r.w * (i % 2 === 0 ? 0.3 : 0.72), y: r.y + r.h * (0.42 + i * 0.123) }
  }

  /** Where the dragons for station i come from: the gate, or the station before. */
  private queueFrom(i: number): { x: number; y: number } {
    return i === 0 ? this.gate() : this.stationPos(i - 1)
  }

  /** Which way the line flows at station i: 1 rightward, -1 leftward. */
  private flowDir(i: number): number {
    return this.stationPos(i).x >= this.queueFrom(i).x ? 1 : -1
  }

  /** Where the k-th dragon waits for station i: back along the path, a little smaller and higher further back. */
  private queueSpot(i: number, k: number): { x: number; y: number } {
    const p = this.stationPos(i)
    const from = this.queueFrom(i)
    const dx = from.x - p.x
    const dy = from.y - p.y
    const d = Math.hypot(dx, dy) || 1
    const s = this.dragonSize
    const first = this.stationSize * 0.52
    const step = Math.max(s * 0.3, Math.min(s * 0.5, (d * 0.82 - first) / QUEUE_SHOWN))
    const kk = Math.min(k, QUEUE_SHOWN)
    const along = first + kk * step
    return { x: p.x + (dx / d) * along, y: p.y + (dy / d) * along - kk * s * 0.06 + (kk % 2) * s * 0.04 }
  }

  /** How big a dragon in line is drawn: smaller further back. */
  private queueScale(k: number): number {
    return 1 - Math.min(k, QUEUE_SHOWN) * 0.06
  }

  private gate(): { x: number; y: number } {
    const r = this.rect
    return this.wide ? { x: r.x + r.w * 0.03, y: r.y + r.h * 0.62 } : { x: r.x + r.w * 0.07, y: r.y + r.h * 0.34 }
  }

  private exit(last: number): { x: number; y: number } {
    const p = this.stationPos(last)
    return { x: p.x + this.flowDir(last) * this.stationSize * 0.72, y: p.y }
  }

  geyserPos(i: number): { x: number; y: number; s: number } {
    const r = this.rect
    const s = this.wide ? Math.min(r.w * 0.2, r.h * 0.34) : Math.min(r.w * 0.28, r.h * 0.26)
    return { x: r.x + r.w * (0.2 + i * 0.3), y: r.y + r.h * (this.wide ? 0.82 : 0.8) - (i === 1 ? r.h * 0.05 : 0), s }
  }

  /** Nest spots shown: six, or nine once there are more rooms. */
  nestSlots(rooms: number): number {
    return rooms > 6 ? 9 : 6
  }

  nestPos(i: number, slots = 6): { x: number; y: number; s: number } {
    const r = this.rect
    const rows = slots / 3
    const top = r.y + r.h * (rows === 3 ? 0.36 : 0.5)
    const step = (r.y + r.h * 0.92 - top) / rows
    const s = Math.min(this.wide ? r.w * 0.16 : r.w * 0.26, step * 1.05)
    const col = i % 3
    const row = Math.floor(i / 3)
    return { x: r.x + r.w * (0.2 + col * 0.3), y: top + step * (row + 0.35) + (col === 1 ? -s * 0.12 : 0), s }
  }

  private visitorPos(): { x: number; y: number } {
    const r = this.rect
    return this.wide ? { x: r.x + r.w * 0.06, y: r.y + r.h * 0.5 } : { x: r.x + r.w * 0.11, y: r.y + r.h * 0.54 }
  }

  private cratePos(): { x: number; y: number; s: number } {
    const r = this.rect
    const s = this.stationSize * 0.42
    return this.wide ? { x: r.x + r.w * 0.95, y: r.y + r.h * 0.56, s } : { x: r.x + r.w * 0.89, y: r.y + r.h * 0.37, s }
  }

  /** How far the bathhouse has grown. */
  private get grand(): number {
    return Math.min(10, this.lastInput?.state.mountain ?? 0)
  }

  /** Where toasts stand, clear of Pip. */
  get toastY(): number {
    return spots.toastSpot(this.rect, this.grand)
  }

  /** What the layout tool measures in the baths: Pip and the smallest numbers drawn. */
  drawn(): { pip: { top: number; bottom: number; left: number; right: number; reach: number }; label: number; rect: Rect } {
    const p = this.pipPos()
    const s = spots.pipSize(this.rect)
    return { pip: { top: p.y - s * spots.PIP_TALL, bottom: p.y, left: p.x - s * 0.45, right: p.x + s * 0.45, reach: spots.pipReach(this.rect) * 2 }, label: spots.labelPx(this.stationSize), rect: this.rect }
  }

  private pipPos(): { x: number; y: number } {
    return spots.pipSpot(this.rect, this.grand)
  }

  /** The offset an area is drawn at now (it slides in from the side). */
  private areaOffset(area: number): number {
    return (area - this.camera) * this.full.w
  }

  // ─── What the app calls ──────────────────────────────────────────────────

  /** Empty the place: a new mountain, or a save loaded. */
  reset(): void {
    this.dragons = []
    this.queues = [[], [], [], [], []]
    this.occupant = [null, null, null, null, null]
    this.popups = []
    this.flock = []
    for (const f of this.fireworks) f.live = false
    this.moment.life = 0
    this.sparkCheck = 0
    this.pending = 0
    this.spawnIn = 0.3
    this.caches.clear()
    this.particles.clear()
  }

  setArea(area: number, instant = false): void {
    this.area = area
    if (instant) this.camera = area
  }

  /** Pearls earned this step: shown when the next dragon leaves. */
  income(pearls: number): void {
    if (pearls > 0) this.pending += pearls
  }

  /** A tap washes the dragon at a station: a scrub nearer clean, a wriggle, suds. Without a station named, the first one that waits for a hand. */
  washTap(at = -1): boolean {
    for (let i = 0; i < 5; i++) {
      if (at >= 0 && i !== at) continue
      const id = this.occupant[i]
      const d = id === null ? undefined : this.dragons.find((x) => x.id === id)
      const handed = (this.lastInput?.state.run.ot[i] ?? 0) <= 0
      if (d && d.state === "serve" && (at >= 0 || handed)) {
        d.timer += d.dur * 0.25 + 0.001
        // The first splash it answers as its kind does; after that, any way at all.
        const own = MANNERS[d.sp.id]
        d.react = !d.answered && own ? this.reactions.take(own) : this.reactions.next()
        d.answered = true
        d.reactT = 0
        this.lastReaction = d.react
        const p = this.stationPos(i)
        this.reactionFx(d.react, p.x, p.y - this.dragonSize * 0.5, d.f, i)
        if (d.soot > 0.3) this.particles.add("soot", p.x, p.y - this.stationSize * 0.4, 0, -this.stationSize * 0.6, 0.8, this.stationSize * 0.3)
        return true
      }
    }
    return false
  }

  /** What flies when a dragon takes a splash in its way, from its middle at (x, y). */
  private reactionFx(what: Reaction, x: number, y: number, f: number, station: number): void {
    const S = this.stationSize
    const P = this.particles
    const snoutX = x + f * S * 0.16
    const snoutY = y - S * 0.14
    /** A spray one way: `n` drops, along and up. */
    const spray = (n: number, vx: number, vy: number, kind: "drop" | "bubble" = "drop") => {
      for (let k = 0; k < n; k++) P.add(kind, x, y, vx * S * (0.6 + Math.random() * 0.8), vy * S * (0.6 + Math.random() * 0.8), 0.8, S * (kind === "drop" ? 0.09 : 0.15), "#bff6ff")
    }
    switch (what) {
      case "sneeze":
        for (let k = 0; k < 9; k++) P.add("bubble", snoutX, snoutY, f * S * (1 + Math.random() * 1.6), (Math.random() - 0.6) * S, 0.9, S * (0.07 + Math.random() * 0.12))
        break
      case "shake":
        spray(8, 2.2, -1.2)
        spray(8, -2.2, -1.2)
        // The otters get wet, and hop.
        this.bumped[station] = 1
        break
      case "duck":
        P.add("ring", x, y + S * 0.2, 0, 0, 0.7, S * 0.5, "#ffffff")
        for (let k = 0; k < 5; k++) P.add("bubble", x + (Math.random() - 0.5) * S * 0.2, y, 0, -S * (0.2 + Math.random() * 0.4), 1.2, S * 0.12)
        break
      case "giggle":
        P.burst("heart", x, y - S * 0.2, 4, S * 0.9, S * 0.16, "#ff7aa0")
        break
      case "splashback":
        spray(12, f * -1.1, -2.6)
        this.bumped[station] = 1
        break
      case "spin":
        P.add("ring", x, y, 0, 0, 0.5, S * 0.45, "#bff6ff")
        spray(6, 1.5, -0.6)
        spray(6, -1.5, -0.6)
        break
      case "hiccup":
        P.add("bubble", snoutX, snoutY, f * S * 0.1, -S * 0.35, 1.6, S * 0.34)
        break
      case "puff":
        for (let k = 0; k < 3; k++) P.add("steam", snoutX, snoutY, f * S * (0.4 + k * 0.25), -S * 0.3, 1.1, S * 0.22)
        break
      case "flap":
        P.burst("steam", x, y, 3, S * 0.9, S * 0.3)
        spray(7, 0.6, 1.2)
        break
      case "hop":
        P.add("ring", x, y + S * 0.22, 0, 0, 0.4, S * 0.4, "#ffffff")
        P.burst("sparkle", x, y, 5, S * 1.1, S * 0.16, "#fff3a0")
        break
      case "suds":
        P.burst("bubble", x, y - S * 0.2, 9, S * 0.6, S * 0.14)
        break
      case "shiver":
        for (let k = 0; k < 6; k++) P.add("sparkle", x + (Math.random() - 0.5) * S * 0.5, y - Math.random() * S * 0.3, 0, S * 0.2, 0.7, S * 0.12, "#dff6ff")
        break
      case "yawn":
        P.add("bubble", snoutX, snoutY, f * S * 0.25, -S * 0.12, 1.8, S * 0.22)
        P.add("bubble", snoutX, snoutY, f * S * 0.35, -S * 0.3, 1.4, S * 0.12)
        break
      case "sway":
        P.burst("confetti", x, y - S * 0.2, 7, S * 0.9, S * 0.08, "#ffd0e8")
        break
      case "somersault":
        spray(9, 0.9, -2)
        P.add("ring", x, y, 0, 0, 0.6, S * 0.5, "#fff3a0")
        break
      default:
        P.burst("bubble", x, y, 5, S * 0.9, S * 0.16)
        P.burst("drop", x, y, 4, S * 1.5, S * 0.08, "#bff6ff")
    }
  }

  /** A splash where the child tapped: the water jumps a different way each time. */
  splash(x: number, y: number): void {
    const s = this.stationSize
    const P = this.particles
    const drop = (vx: number, vy: number, life = 0.6) => P.add("drop", x, y, vx * s, vy * s, life, s * 0.09, "#bff6ff")
    const ring = (size: number, life = 0.45) => P.add("ring", x, y, 0, 0, life, s * size, "#ffffff")
    switch (this.splashes.next()) {
      case "crown":
        for (let k = 0; k < 8; k++) drop(Math.cos((k / 7) * Math.PI) * 1.4, -1.9)
        ring(0.35)
        break
      case "bubbles":
        P.burst("bubble", x, y, 7, s * 0.8, s * 0.14)
        ring(0.25)
        break
      case "arc": {
        const f = Math.random() < 0.5 ? -1 : 1
        for (let k = 0; k < 7; k++) drop(f * (0.5 + k * 0.22), -2.1 + k * 0.12, 0.8)
        ring(0.3)
        break
      }
      case "rings":
        ring(0.2, 0.4)
        ring(0.38, 0.6)
        ring(0.56, 0.8)
        break
      case "fountain":
        for (let k = 0; k < 9; k++) drop((Math.random() - 0.5) * 0.4, -1.6 - k * 0.2, 0.9)
        break
      case "patter":
        P.burst("drop", x, y, 9, s * 1.8, s * 0.09, "#bff6ff", 0.6)
        ring(0.35)
        break
    }
  }

  /** An otter hired just where the dragons were waiting: the whole line perks up. */
  lineHurries(station: number): void {
    const s = this.dragonSize
    for (const d of this.dragons) {
      if (d.state !== "queue" || d.station !== station) continue
      d.react = "hop"
      d.reactT = -0.09 * Math.max(0, d.qk)
      d.mood = "happy"
      this.particles.burst("heart", d.x, d.y - s, 2, s * 1.2, s * 0.26, "#ff7aa0")
    }
  }

  bought(kind: "level" | "otter" | "open" | "geyser", index: number): void {
    const s = this.stationSize
    if (kind === "geyser") {
      const p = this.geyserPos(index)
      this.geyserBump[index] = 1
      this.particles.burst("sparkle", p.x + this.areaOffset(1), p.y - p.s * 0.3, 10, p.s * 1.4, p.s * 0.22, "#fff3a0")
      return
    }
    const p = this.stationPos(index)
    this.bumped[index] = 1
    const color = kind === "otter" ? "#ffd9a8" : kind === "open" ? "#ffe36a" : "#bff6ff"
    this.particles.burst("sparkle", p.x, p.y - s * 0.4, kind === "open" ? 24 : 10, s * (kind === "open" ? 2.2 : 1.4), s * 0.2, color)
    if (kind === "open") this.particles.burst("confetti", p.x, p.y - s * 0.6, 26, s * 2.4, s * 0.1, RAINBOW[index % 6] as string, 1.4)
  }

  burst(index: number, pearls: number): void {
    const p = this.geyserPos(index)
    const ox = this.areaOffset(1)
    this.bursting[index] = 1.6
    if (this.onArea(1)) {
      this.particles.burst("drop", p.x + ox, p.y - p.s * 0.6, 26, p.s * 3, p.s * 0.1, "#bff6ff", 1.1)
      this.particles.burst("steam", p.x + ox, p.y - p.s * 0.8, 6, p.s * 0.8, p.s * 0.9, "#ffffff", 1.6)
      this.particles.add("ring", p.x + ox, p.y - p.s * 0.1, 0, 0, 0.7, p.s * 0.9, "#ffffff")
      this.pop(p.x + ox, p.y - p.s * 1.6, `+${short(pearls)}`, true, "#fff6c8")
    }
    // The rush: a flock flies to the baths.
    const look = this.lastInput?.state.mountain ?? 0
    const pool = commonsAt(look)
    for (let i = 0; i < Math.round(5 * this.effects); i++) {
      this.flock.push({ x: this.rect.x - Math.random() * this.rect.w * 0.4, y: this.rect.y + this.rect.h * (0.08 + Math.random() * 0.25), v: this.rect.w * (0.25 + Math.random() * 0.15), s: this.dragonSize * (0.35 + Math.random() * 0.2), sp: pool[i % pool.length] as Species })
    }
  }

  /** A garden place opened or levelled up. */
  wingBought(index: number): void {
    const p = this.sitePos(index)
    const ox = this.areaOffset(3)
    this.wingBump[index] = 1
    const lv = this.lastInput?.state.run.wl[index] ?? 0
    this.particles.burst("sparkle", p.x + ox, p.y - p.s * 0.4, lv <= 1 ? 24 : 10, p.s * (lv <= 1 ? 2.2 : 1.4), p.s * 0.2, "#fff3a0")
    if (lv <= 1) this.particles.burst("confetti", p.x + ox, p.y - p.s * 0.6, 26, p.s * 2.4, p.s * 0.08, RAINBOW[index % 6] as string, 1.4)
    this.sparkCheck = 0
  }

  /** A firework caught in a festival night: it pops in sparks and shows the pearls. */
  fireworkCaught(index: number, pearls: number): void {
    const f = this.fireworks[index]
    if (!f) return
    const s = this.dragonSize
    this.particles.burst("spark", f.x, f.y, 30, s * 4, s * 0.22, f.color, 1.2)
    this.particles.burst("sparkle", f.x, f.y, 10, s * 2.5, s * 0.4, "#fff3a0", 1)
    this.particles.add("ring", f.x, f.y, 0, 0, 0.5, s * 1.2, "#ffffff")
    if (pearls > 0) this.pop(f.x, f.y - s * 0.6, `+${short(pearls)}`, true, "#fff6c8")
    f.live = false
    f.cool = 0.5
  }

  /** A wish made at the well: a shower of sparkles there, and the kind it made sparkle, if any. */
  wished(species: string | null): void {
    const s = this.dragonSize
    const w = WINGS.findIndex((d) => d.kind === "well")
    const at = this.onArea(3) && w >= 0 ? this.sitePos(w) : null
    const x = at ? at.x + this.areaOffset(3) : this.rect.x + this.rect.w / 2
    const y = at ? at.y - at.s * 0.4 : this.rect.y + this.rect.h * 0.45
    this.particles.burst("sparkle", x, y, 26, s * 3.5, s * 0.4, "#fff3a0", 1.4)
    this.particles.burst("spark", x, y, 16, s * 3, s * 0.18, "#c9a8ff", 1.2)
    if (species) this.sparkled(species)
  }

  /** A kind sparkles now: it shows big over the place for a moment, and a statue goes up. */
  sparkled(species: string): void {
    const sp = speciesById(species)
    if (!sp) return
    this.moment.sp = sp
    this.moment.life = 2.6
    this.sparkCheck = 0
    const s = this.dragonSize
    const x = this.rect.x + this.rect.w / 2
    const y = this.rect.y + this.rect.h * 0.42
    this.particles.burst("sparkle", x, y, 22, s * 3, s * 0.4, "#fff3a0", 1.4)
    this.particles.burst("confetti", x, y, 18, s * 3, s * 0.12, "#ffd23a", 1.4)
  }

  /** A festival night began: a volley in the sky. */
  festivalStarted(): void {
    for (let k = 0; k < 5; k++) this.skyBurst()
    this.skyBurstIn = 0.3
  }

  cheerPip(): void {
    this.pipCheer = 1.2
    this.pipWay = this.pipWays.next()
    this.pipCount += 1
    const p = this.pipPos()
    const s = this.dragonSize
    const way = this.pipCount % 4
    if (way === 0) this.particles.burst("heart", p.x, p.y - s * 0.8, 5, s * 1.5, s * 0.35, "#ff7aa0")
    else if (way === 1) this.particles.burst("sparkle", p.x, p.y - s * 0.8, 9, s * 1.8, s * 0.35, "#fff3a0")
    else if (way === 2) this.particles.burst("bubble", p.x, p.y - s * 0.8, 8, s * 1.4, s * 0.3)
    else this.particles.burst("confetti", p.x, p.y - s * 0.8, 12, s * 2, s * 0.14, "#ffd23a", 1.2)
  }

  greeted(): void {
    const p = this.visitorPos()
    this.visitorPop = 1
    this.particles.burst("sparkle", p.x, p.y - this.dragonSize * 0.6, 22, this.dragonSize * 3, this.dragonSize * 0.4, "#fff3a0", 1.2)
    this.particles.burst("heart", p.x, p.y - this.dragonSize * 0.8, 8, this.dragonSize * 2.5, this.dragonSize * 0.4, "#ff7aa0", 1.2)
  }

  /** Pearls showering out of an opened crate. */
  crateOpened(pearls: number): void {
    const p = this.cratePos()
    this.particles.burst("pearl", p.x, p.y - p.s, 24, p.s * 6, p.s * 0.5, "#ffffff", 1.4)
    this.particles.burst("confetti", p.x, p.y - p.s, 20, p.s * 5, p.s * 0.25, "#ffd23a", 1.4)
    this.pop(p.x, p.y - p.s * 2.4, `+${short(pearls)}`, true, "#fff6c8")
  }

  pop(x: number, y: number, text: string, big = false, color = "#ffffff"): void {
    if (this.popups.length > 14) this.popups.shift()
    // Clear of the ones already rising: above any it would land on.
    const S = this.stationSize
    const size = S * (big ? 0.26 : 0.17)
    const wide = (t: string, px: number) => px * (1.3 + t.length * 0.62)
    for (let tries = 0; tries < 6; tries++) {
      const on = this.popups.find((p) => {
        const px = S * (p.big ? 0.26 : 0.17)
        return Math.abs(p.x - x) < (wide(p.text, px) + wide(text, size)) / 2 && Math.abs(p.y - y) < (px + size) * 0.6
      })
      if (!on) break
      y = on.y - (S * (on.big ? 0.26 : 0.17) + size) * 0.62
    }
    this.popups.push({ x, y, text, life: big ? 1.8 : 1.2, max: big ? 1.8 : 1.2, big, color })
  }

  /** Fill the line at once: the stress load, and a returning child's busy place. */
  fill(state: State): void {
    const open = state.run.lv.filter((lv) => lv > 0).length
    for (let i = 0; i < open; i++) {
      const sp = this.pickSpecies(state)
      const p = this.stationPos(i)
      const d = this.makeDragon(sp, p.x, p.y)
      d.state = "serve"
      d.station = i
      d.dur = 1.5
      d.timer = Math.random() * 1.2
      d.soot = i === 0 ? 1 : (SOOT_AFTER[i - 1] as number)
      this.occupant[i] = d.id
      for (let k = 0; k < (i === 0 ? 3 : 1); k++) {
        const q = this.queueSpot(i, k)
        const w = this.makeDragon(this.pickSpecies(state), q.x, q.y)
        w.state = "queue"
        w.goal = "queue"
        w.station = i
        w.soot = i === 0 ? 1 : (SOOT_AFTER[i - 1] as number)
        w.qk = k
        ;(this.queues[i] as number[]).push(w.id)
      }
    }
    // The garden and the sky: fireworks up if a festival is on.
    if (state.festival > 0 && state.fireworks > 0) for (let k = 0; k < Math.min(this.fireworks.length, state.fireworks); k++) this.launch(k, Math.random() * 0.8)
    this.sparkCheck = 0
  }

  // ─── Moving on ───────────────────────────────────────────────────────────

  private pickSpecies(state: State): Species {
    const pool = commonsAt(state.mountain)
    let total = 0
    for (const s of pool) total += s.weight
    let r = Math.random() * total
    for (const s of pool) {
      r -= s.weight
      if (r <= 0) return s
    }
    return (pool[0] ?? COMMONS[0]) as Species
  }

  private makeDragon(sp: Species, x: number, y: number): VD {
    const d: VD = { id: this.nextId++, sp, x, y, tx: x, ty: y, state: "walk", goal: "queue", station: 0, timer: 0, dur: 1, soot: 1, mood: "wait", f: 1, t: Math.random() * 10, shine: 0, vx: 0, vy: 0, qk: -1, react: null, reactT: 0, answered: false, exit: this.exits.next() }
    this.dragons.push(d)
    return d
  }

  private openCount(state: State): number {
    let n = 0
    while (n < 5 && (state.run.lv[n] as number) > 0) n++
    return n
  }

  /** Point every waiting dragon at its spot in its line. */
  private retarget(snap = false): void {
    for (let i = 0; i < 5; i++) {
      const q = this.queues[i] as number[]
      for (let k = 0; k < q.length; k++) {
        const d = this.dragons.find((x) => x.id === q[k])
        if (!d) continue
        const spot = this.queueSpot(i, k)
        d.qk = k
        d.tx = spot.x
        d.ty = spot.y
        if (snap || d.state === "queue") {
          if (snap) {
            d.x = spot.x
            d.y = spot.y
          } else d.state = "walk"
          d.goal = "queue"
        }
      }
    }
  }

  update(dt: number, input: SceneInput): void {
    this.lastInput = input
    this.time += dt
    const ease = input.calm ? 1 : Math.min(1, dt * 7)
    this.camera += (this.area - this.camera) * ease
    if (Math.abs(this.area - this.camera) < 0.002) this.camera = this.area
    const state = input.state
    const rt = input.rates
    const r = state.run
    const s = this.dragonSize
    const speed = (1 + r.hurry * 0.8) * (r.rush > 0 ? 1.3 : 1)
    const open = this.openCount(state)
    const maxD = 18

    // Service time at each station, from its crew against the line's speed.
    const durs: number[] = []
    for (let i = 0; i < 5; i++) {
      const cap = rt.caps[i] ?? 0
      durs.push(cap <= 0 ? 1 : Math.max(0.6, Math.min(3, STATION_BASE * (rt.flow / cap) ** 0.7)) / speed)
    }
    let slowestDur = 0.6
    for (let i = 0; i < open; i++) slowestDur = Math.max(slowestDur, durs[i] as number)

    // Arrivals: a little faster than the slowest station, so its line shows.
    this.spawnIn -= dt * (r.rush > 0 ? 1.4 : 1)
    const firstQueue = (this.queues[0] as number[]).length
    if (this.spawnIn <= 0 && open > 0 && firstQueue < 3 && this.dragons.length < maxD) {
      this.spawnIn = rt.flow > 0 ? slowestDur * 0.9 : 2.2
      const sp = this.pickSpecies(state)
      const gate = this.gate()
      const d = this.makeDragon(sp, gate.x - this.rect.w * 0.25, this.rect.y - s * 1.5)
      d.state = "fly"
      d.goal = "queue"
      d.station = 0
      d.tx = gate.x
      d.ty = gate.y
    }

    // Each station takes the next in its line when free.
    for (let i = 0; i < open; i++) {
      const q = this.queues[i] as number[]
      if (this.occupant[i] !== null || q.length === 0) continue
      const head = this.dragons.find((x) => x.id === q[0])
      if (head?.state !== "queue") continue
      q.shift()
      head.qk = -1
      this.occupant[i] = head.id
      const p = this.stationPos(i)
      head.tx = p.x
      head.ty = p.y
      head.state = "walk"
      head.goal = "serve"
      head.station = i
      this.retarget()
    }

    for (let k = this.dragons.length - 1; k >= 0; k--) {
      const d = this.dragons[k] as VD
      d.t += dt
      d.shine = Math.max(0, d.shine - dt * 0.6)
      if (d.react) {
        d.reactT += dt
        if (d.reactT >= REACTION_SECONDS) d.react = null
      }
      if (this.sparkSet.has(d.sp.id) && !(d.state === "queue" && d.qk >= QUEUE_SHOWN) && Math.random() < dt * 1.2 * this.effects && this.onArea(0)) {
        this.particles.add("sparkle", d.x + (Math.random() - 0.5) * s * 0.6, d.y - s * (0.3 + Math.random() * 0.6), 0, -s * 0.3, 0.6, s * 0.22, "#fff3a0")
      }
      switch (d.state) {
        case "fly": {
          const dx = d.tx - d.x
          const dy = d.ty - d.y
          const dist = Math.hypot(dx, dy)
          const v = s * 4.5
          d.f = dx >= 0 ? 1 : -1
          if (dist < v * dt + 1) {
            d.x = d.tx
            d.y = d.ty
            this.joinQueue(d, 0)
            this.particles.add("ring", d.x, d.y, 0, 0, 0.4, s * 0.5, "#ffffff")
          } else {
            d.x += (dx / dist) * v * dt
            d.y += (dy / dist) * v * dt
          }
          break
        }
        case "walk": {
          const dx = d.tx - d.x
          const dy = d.ty - d.y
          const dist = Math.hypot(dx, dy)
          const v = s * 2.6 * speed
          if (Math.abs(dx) > 1) d.f = dx >= 0 ? 1 : -1
          if (dist < v * dt + 0.5) {
            d.x = d.tx
            d.y = d.ty
            if (d.goal === "queue") {
              d.state = "queue"
              d.mood = "wait"
            } else if (d.goal === "serve") {
              d.state = "serve"
              d.timer = 0
              d.dur = durs[d.station] as number
              d.mood = "calm"
              d.f = this.flowDir(d.station)
            } else {
              d.state = "leave"
              d.mood = "happy"
              d.vx = this.flowDir(d.station) * s * 2.2
              d.vy = -s * 4.2
              d.f = d.vx >= 0 ? 1 : -1
              this.leaving(d)
            }
          } else {
            d.x += (dx / dist) * v * dt
            d.y += (dy / dist) * v * dt
          }
          break
        }
        case "serve": {
          const i = d.station
          const manual = (r.ot[i] ?? 0) <= 0
          d.dur = durs[i] as number
          if (!manual) d.timer += dt
          const k2 = Math.min(1, d.timer / d.dur)
          const from = i === 0 ? 1 : (SOOT_AFTER[i - 1] as number)
          d.soot = from + ((SOOT_AFTER[i] as number) - from) * k2
          this.stationFx(i, dt, manual)
          if (d.timer >= d.dur) {
            this.occupant[i] = null
            if (i === 4) d.shine = 1.4
            if (i + 1 < open) this.joinQueue(d, i + 1)
            else {
              const ex = this.exit(i)
              d.tx = ex.x
              d.ty = ex.y
              d.state = "walk"
              d.goal = "exit"
              d.mood = "happy"
            }
          }
          break
        }
        case "leave": {
          d.vy -= s * 2 * dt
          this.steer(d, dt, s)
          d.x += d.vx * dt
          d.y += d.vy * dt
          if (d.y < this.rect.y - s * 3 || d.x < -s * 3 || d.x > this.full.w + s * 3) this.dragons.splice(k, 1)
          break
        }
        case "queue":
          break
      }
    }

    // Bumps and bursts settle.
    for (let i = 0; i < 5; i++) this.bumped[i] = Math.max(0, (this.bumped[i] as number) - dt * 3)
    for (let i = 0; i < 3; i++) {
      this.geyserBump[i] = Math.max(0, (this.geyserBump[i] as number) - dt * 3)
      this.bursting[i] = Math.max(0, (this.bursting[i] as number) - dt)
    }
    for (let i = 0; i < this.wingBump.length; i++) this.wingBump[i] = Math.max(0, (this.wingBump[i] as number) - dt * 3)
    this.moment.life = Math.max(0, this.moment.life - dt)
    this.updateGarden(dt, state)
    this.pipCheer = Math.max(0, this.pipCheer - dt)
    this.visitorPop = Math.max(0, this.visitorPop - dt * 2)
    this.sinceExit += dt
    // With nobody leaving for a while (a long line), show the pearls anyway.
    if (this.sinceExit > 4 && this.pending > 0 && rt.flow > 0 && this.onArea(0)) {
      const p = this.stationPos(Math.max(0, open - 1))
      this.pop(p.x, p.y - this.stationSize * 1.1, `+${short(this.pending)}`)
      this.pending = 0
      this.sinceExit = 0
    }
    for (const p of this.popups) {
      p.life -= dt
      // All at one speed, so none catches another up.
      p.y -= dt * this.stationSize * 0.55
    }
    this.popups = this.popups.filter((p) => p.life > 0)
    for (const f of this.flock) f.x += f.v * dt
    this.flock = this.flock.filter((f) => f.x < this.full.w + f.s * 4)
    this.updateDrift(dt, paletteOf(input.look))
    this.particles.update(dt)
  }

  /** Where garden place i stands (its floor) and its size, in the garden's own coordinates. */
  sitePos(i: number): { x: number; y: number; s: number } {
    const r = this.rect
    if (this.wide) {
      const s = Math.min(r.w * 0.17, r.h * 0.3)
      if (i < 5) return { x: r.x + r.w * (0.1 + i * 0.2), y: r.y + r.h * 0.62, s }
      return { x: r.x + r.w * (0.2 + (i - 5) * 0.2), y: r.y + r.h * 0.93, s }
    }
    const s = Math.min(r.w * 0.3, r.h * 0.2)
    const row = Math.floor(i / 3)
    const col = row === 1 ? 2 - (i % 3) : i % 3
    return { x: r.x + r.w * (0.18 + col * 0.32), y: r.y + r.h * (0.46 + row * 0.235), s }
  }

  /** The top of the garden's lawn. */
  private get lawnTop(): number {
    return this.rect.y + this.rect.h * (this.wide ? 0.36 : 0.25)
  }

  /** Sparkling kinds, statues, the busiest line, festival nights and fireworks. */
  private updateGarden(dt: number, state: State): void {
    this.sparkCheck -= dt
    if (this.sparkCheck <= 0) {
      this.sparkCheck = 1
      this.sparkSet.clear()
      this.statues.length = 0
      this.met.length = 0
      for (const sp of SPECIES) {
        const visits = state.book[sp.id] ?? 0
        if (visits > 0) this.met.push(sp)
        if (sparkling(sp, visits)) {
          this.sparkSet.add(sp.id)
          this.statues.push(sp)
        }
      }
    }
    let best = 0
    for (let i = 1; i < 5; i++) if ((this.queues[i] as number[]).length > (this.queues[best] as number[]).length) best = i
    this.slowQ = best
    const fest = state.festival > 0
    if (fest) {
      this.skyBurstIn -= dt
      if (this.skyBurstIn <= 0) {
        this.skyBurstIn = (0.45 + Math.random() * 0.6) / Math.max(0.35, this.effects)
        this.skyBurst()
      }
    }
    const want = fest ? Math.min(this.fireworks.length, state.fireworks) : 0
    let live = 0
    for (const f of this.fireworks) if (f.live) live++
    const ds = this.dragonSize
    for (let k = 0; k < this.fireworks.length; k++) {
      const f = this.fireworks[k] as Firework
      if (!f.live) {
        f.cool -= dt
        if (live < want && f.cool <= 0) {
          this.launch(k, 0)
          live++
        }
        continue
      }
      if (!fest || live > want) {
        f.live = false
        live--
        continue
      }
      const before = f.age
      f.age += dt
      if (f.age < 0) continue
      const y0 = this.rect.y + this.rect.h
      const k2 = Math.min(1, f.age / FW_RISE)
      f.y = y0 + (f.ty - y0) * (1 - (1 - k2) * (1 - k2))
      if (before < FW_RISE && f.age >= FW_RISE) {
        this.particles.burst("spark", f.x, f.y, Math.round(22 * this.effects) + 6, ds * 3.2, ds * 0.18, f.color, 1.3)
        this.particles.add("ring", f.x, f.y, 0, 0, 0.5, ds * 1.4, f.color)
      } else if (f.age < FW_RISE && Math.random() < dt * 30 * this.effects) this.particles.add("spark", f.x, f.y + ds * 0.2, (Math.random() - 0.5) * ds, ds * 0.5, 0.35, ds * 0.1, "#ffe8b0")
      if (f.age > FW_RISE + FW_HANG) {
        // Not caught: it fizzles, and another goes up a moment later.
        this.particles.burst("spark", f.x, f.y, 8, ds * 1.2, ds * 0.12, f.color, 0.8)
        f.live = false
        f.cool = 0.4
        live--
      }
    }
  }

  /** Send firework k up, after `delay` seconds. */
  private launch(k: number, delay: number): void {
    const f = this.fireworks[k]
    if (!f) return
    const r = this.rect
    f.live = true
    f.age = -delay
    f.x = r.x + r.w * (0.2 + 0.3 * k + (Math.random() - 0.5) * 0.14)
    f.ty = r.y + r.h * (0.1 + Math.random() * 0.2)
    f.y = r.y + r.h
    f.color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)] as string
  }

  /** A firework that is only for looking at, high in the sky. */
  private skyBurst(): void {
    const r = this.rect
    const ds = this.dragonSize
    const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)] as string
    const x = r.x + r.w * (0.08 + Math.random() * 0.84)
    const y = r.y + r.h * (0.04 + Math.random() * 0.18)
    this.particles.burst("spark", x, y, Math.round(14 * this.effects) + 4, ds * 2.2, ds * 0.13, color, 1.1)
  }

  private joinQueue(d: VD, i: number): void {
    const q = this.queues[i] as number[]
    q.push(d.id)
    d.station = i
    const spot = this.queueSpot(i, q.length - 1)
    d.qk = q.length - 1
    d.tx = spot.x
    d.ty = spot.y
    d.state = "walk"
    d.goal = "queue"
    d.mood = "wait"
  }

  /** A clean dragon's own way up and away. */
  private steer(d: VD, dt: number, s: number): void {
    const t = d.t
    const out = d.vx >= 0 ? 1 : -1
    switch (d.exit) {
      case "loop":
        d.x += Math.cos(t * 7) * s * 5 * dt
        break
      case "swoop":
        d.y += Math.sin(t * 5) * s * 3 * dt
        break
      case "spin":
        d.f = Math.sin(t * 9) >= 0 ? 1 : -1
        break
      case "bounce":
        d.y += Math.abs(Math.sin(t * 6)) * s * 4 * dt
        break
      case "zigzag":
        d.x += (Math.sin(t * 5) >= 0 ? 1 : -1) * s * 3.4 * dt
        d.f = Math.sin(t * 5) * out >= -0.4 ? out : -out
        break
      case "backwards":
        // Waving to the otters all the way.
        d.f = -out
        break
      case "corkscrew":
        d.x += Math.cos(t * 11) * s * 4 * dt
        d.f = Math.cos(t * 11) >= 0 ? 1 : -1
        break
      case "low":
        // Along the deck first, then up.
        d.vy += s * 2.6 * dt
        d.x += out * s * 1.6 * dt
        if (d.vy > -s * 1.2) d.vy = -s * 1.2
        break
      case "rocket":
        d.vy -= s * 9 * dt
        break
      case "wave":
        d.x += Math.sin(t * 3) * s * 2 * dt
        d.y += Math.cos(t * 6) * s * 2 * dt
        break
      default:
        break
    }
  }

  private leaving(d: VD): void {
    const s = this.dragonSize
    if (!this.onArea(0)) return
    this.onLeave()
    d.reactT = 0
    d.react = null
    const with4 = EXITS.indexOf(d.exit) % 4
    if (with4 === 0) this.particles.burst("heart", d.x, d.y - s, 3, s * 1.6, s * 0.3, "#ff7aa0", 1)
    else if (with4 === 1) this.particles.burst("bubble", d.x, d.y - s, 6, s * 1.8, s * 0.3)
    else if (with4 === 2) this.particles.burst("confetti", d.x, d.y - s, 7, s * 2, s * 0.16, d.sp.belly, 1)
    else this.particles.add("ring", d.x, d.y - s * 0.5, 0, 0, 0.5, s * 0.8, "#fff3a0")
    this.particles.burst("sparkle", d.x, d.y - s * 0.6, 4, s * 1.6, s * 0.3, "#fff3a0", 0.8)
    if (this.pending > 0) {
      this.pop(d.x, d.y - s * 1.4, `+${short(this.pending)}`)
      this.particles.add("pearl", d.x, d.y - s, 0, -s * 3, 0.6, s * 0.35)
    }
    this.pending = 0
    this.sinceExit = 0
  }

  private onArea(area: number): boolean {
    return Math.abs(this.camera - area) < 0.5
  }

  private stationFx(i: number, dt: number, manual: boolean): void {
    if (!this.onArea(0)) return
    const p = this.stationPos(i)
    const S = this.stationSize
    const rate = (manual ? 0.3 : 1) * this.effects
    if (Math.random() > dt * 8 * rate) return
    switch (i) {
      case 0:
        this.particles.add("soot", p.x + (Math.random() - 0.5) * S * 0.3, p.y - S * 0.45, (Math.random() - 0.5) * 10, -S * 0.5, 1.2, S * 0.3)
        break
      case 1:
        this.particles.add("bubble", p.x + (Math.random() - 0.5) * S * 0.6, p.y - S * (0.2 + Math.random() * 0.4), (Math.random() - 0.5) * 20, -S * 0.4, 1.2, S * (0.08 + Math.random() * 0.1))
        break
      case 2:
        this.particles.add("drop", p.x + (Math.random() - 0.3) * S * 0.4, p.y - S * 0.3, (Math.random() - 0.5) * S, -S * 0.3, 0.5, S * 0.07, "#bff6ff")
        break
      case 3:
        this.particles.add("steam", p.x - S * 0.2, p.y - S * 0.35, S * 1.2, -S * 0.1, 0.5, S * 0.18)
        break
      case 4:
        this.particles.add("sparkle", p.x + (Math.random() - 0.5) * S * 0.5, p.y - S * (0.2 + Math.random() * 0.5), 0, -S * 0.2, 0.7, S * 0.16, "#fff3a0")
        break
    }
  }

  private updateDrift(dt: number, pal: Palette): void {
    const want = Math.round(22 * this.effects)
    while (this.drift.length < want) this.drift.push({ x: Math.random() * this.full.w, y: Math.random() * this.full.h, v: 0.5 + Math.random(), s: 0.6 + Math.random(), p: Math.random() * 6 })
    if (this.drift.length > want) this.drift.length = want
    const h = this.full.h
    for (const d of this.drift) {
      d.p += dt
      if (pal.drift === "embers") {
        d.y -= d.v * h * 0.03 * dt
        d.x += Math.sin(d.p) * 8 * dt
      } else if (pal.drift === "snow" || pal.drift === "petals") {
        d.y += d.v * h * 0.04 * dt
        d.x += Math.sin(d.p * 1.3) * 14 * dt
      } else {
        d.x += Math.sin(d.p * 0.7) * 10 * dt
        d.y += Math.cos(d.p * 0.5) * 6 * dt
      }
      if (d.y < -10) d.y = h + 10
      if (d.y > h + 10) d.y = -10
      if (d.x < -10) d.x = this.full.w + 10
      if (d.x > this.full.w + 10) d.x = -10
    }
  }

  // ─── Drawing ─────────────────────────────────────────────────────────────

  private cached(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
    let c = this.caches.get(key)
    if (!c) {
      // Tiers and sizes change over a long game: start again rather than grow without end.
      if (this.caches.size > 160) this.caches.clear()
      c = make()
      this.caches.set(key, c)
    }
    return c
  }

  draw(g: CanvasRenderingContext2D, input: SceneInput): void {
    const dpr = this.dpr
    const pal = paletteOf(input.look)
    const W = this.full.w
    const H = this.full.h
    g.setTransform(1, 0, 0, 1, 0, 0)
    const flags = input.state.mountain
    g.drawImage(this.cached(`sky:${input.look}:${flags}:${input.state.moon}`, () => drawSky(pal, W * dpr, H * dpr, flags, input.look, starsUp(flags, input.state.moon))), 0, 0)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.drawDrift(g, pal)
    for (let a = 0; a < 4; a++) {
      const off = this.areaOffset(a)
      if (Math.abs(off) >= W) continue
      g.save()
      g.translate(off, 0)
      if (a === 0) this.drawBaths(g, input, pal)
      else if (a === 1) this.drawGeysers(g, input, pal)
      else if (a === 2) this.drawNests(g, input, pal)
      else this.drawGardenArea(g, input, pal)
      g.restore()
    }
    // Flock of a rush, over everything.
    for (const f of this.flock) drawDragon(g, f.x, f.y, f.s, f.sp, { f: 1, t: this.time + f.x * 0.01, mood: "happy", soot: 0.8, flap: 1, shine: 0, squash: 1 })
    this.drawFireworks(g)
    if (input.cursor) this.drawCursor(g, input.cursor)
    this.particles.draw(g)
    this.drawMoment(g)
    this.drawPopups(g)
  }

  /** Fireworks to catch: a rising spark, then a big bloom that hangs and pulses. */
  private drawFireworks(g: CanvasRenderingContext2D): void {
    const ds = this.dragonSize
    const t = this.time
    for (const f of this.fireworks) {
      if (!f.live || f.age < 0) continue
      if (f.age < FW_RISE) {
        g.strokeStyle = withAlpha("#ffe8b0", 0.6)
        g.lineWidth = Math.max(1.5, ds * 0.05)
        g.beginPath()
        g.moveTo(f.x, f.y)
        g.lineTo(f.x, f.y + ds * 0.7)
        g.stroke()
        g.drawImage(glow("#fff3c0"), f.x - ds * 0.4, f.y - ds * 0.4, ds * 0.8, ds * 0.8)
        continue
      }
      const k = f.age - FW_RISE
      const fade = Math.min(1, (FW_HANG - k) / 0.8)
      const pulse = 1 + Math.sin(t * 6 + f.x) * 0.08
      const R = ds * 0.95 * pulse * Math.min(1, 0.4 + k * 3)
      g.globalAlpha = Math.max(0, fade)
      g.drawImage(glow(f.color), f.x - R * 1.6, f.y - R * 1.6, R * 3.2, R * 3.2)
      g.strokeStyle = f.color
      g.lineWidth = Math.max(2, ds * 0.07)
      g.lineCap = "round"
      g.beginPath()
      const spin = t * 0.8
      for (let a = 0; a < 10; a++) {
        const ang = spin + (a * Math.PI) / 5
        g.moveTo(f.x + Math.cos(ang) * R * 0.35, f.y + Math.sin(ang) * R * 0.35)
        g.lineTo(f.x + Math.cos(ang) * R, f.y + Math.sin(ang) * R)
      }
      g.stroke()
      star(g, f.x, f.y, R * 0.36, "#ffffff")
      // A ring that says "tap me".
      const ring = (t * 1.3 + f.x * 0.01) % 1
      g.globalAlpha = Math.max(0, fade) * (1 - ring) * 0.8
      g.strokeStyle = "#ffffff"
      g.lineWidth = Math.max(1.5, ds * 0.04)
      g.beginPath()
      g.arc(f.x, f.y, R * (0.9 + ring * 0.6), 0, Math.PI * 2)
      g.stroke()
      g.globalAlpha = 1
    }
  }

  /** A kind that sparkles now (or a wish come true), big over the place for a moment. */
  private drawMoment(g: CanvasRenderingContext2D): void {
    const m = this.moment
    if (m.life <= 0 || !m.sp) return
    const ds = this.dragonSize
    const k = m.life / 2.6
    const x = this.rect.x + this.rect.w / 2
    const y = this.rect.y + this.rect.h * 0.5 - (1 - k) * ds * 1.2
    const s = ds * 1.9
    g.globalAlpha = Math.min(1, k * 3)
    g.drawImage(glow("#fff3a0"), x - s * 1.2, y - s * 1.7, s * 2.4, s * 2.4)
    drawDragon(g, x, y, s, m.sp, { f: 1, t: this.time, mood: "wow", soot: 0, flap: 1, shine: 1, squash: 1 })
    g.globalAlpha = 1
  }

  private drawDrift(g: CanvasRenderingContext2D, pal: Palette): void {
    for (const d of this.drift) {
      const a = 0.35 + Math.sin(d.p * 2) * 0.25
      switch (pal.drift) {
        case "embers":
          g.fillStyle = withAlpha("#ffb35c", a)
          g.fillRect(d.x, d.y, 2 * d.s, 2 * d.s)
          break
        case "snow":
          g.fillStyle = withAlpha("#ffffff", 0.7)
          g.beginPath()
          g.arc(d.x, d.y, 1.6 * d.s, 0, Math.PI * 2)
          g.fill()
          break
        case "fireflies":
          g.globalAlpha = Math.max(0, a)
          g.drawImage(glow("#e8ff8a"), d.x - 6 * d.s, d.y - 6 * d.s, 12 * d.s, 12 * d.s)
          g.globalAlpha = 1
          break
        case "petals":
          g.fillStyle = withAlpha("#ffc0d8", 0.8)
          g.beginPath()
          g.ellipse(d.x, d.y, 3 * d.s, 1.6 * d.s, d.p, 0, Math.PI * 2)
          g.fill()
          break
        case "stars":
          g.globalAlpha = Math.max(0, a)
          star(g, d.x, d.y, 2.5 * d.s, "#fff6c8")
          g.globalAlpha = 1
          break
      }
    }
  }

  private drawBaths(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const r = this.rect
    const state = input.state
    const S = this.stationSize
    const dpr = this.dpr
    const top = r.y + r.h * 0.02
    const deckTop = this.deckTop
    // The bathhouse grows with the springs: floors, wings, a pagoda, gold.
    const grand = Math.min(10, state.mountain)
    const key = `bath:${input.look}:${input.roof}:${grand}:${r.x}:${r.w}x${r.h}`
    const house = this.cached(key, () => {
      const out = drawBathhouse(pal, input.roof, this.full.w * dpr, this.full.h * dpr, top * dpr, deckTop * dpr, deckTop * dpr, grand, r.x * dpr, (r.x + r.w) * dpr, input.look, (r.y + r.h) * dpr)
      this.seats = { x0: out.seats.x0 / dpr, x1: out.seats.x1 / dpr, y: out.seats.y / dpr }
      this.eaves = out.eaves.map((e) => ({ x0: e.x0 / dpr, x1: e.x1 / dpr, y: e.y / dpr }))
      return out.canvas
    })
    g.drawImage(house, 0, 0, this.full.w, this.full.h)
    for (let k = 0; k < this.eaves.length; k++) {
      const e = this.eaves[k] as Eave
      this.drawLanterns(g, input, e.x0, e.x1, e.y + S * 0.03, k === 0 ? 1 : 0.75)
    }
    this.drawRoofSeats(g, state)
    this.drawPip(g, input)

    const open = this.openCount(state)
    // The path, from the gate past every station.
    g.strokeStyle = withAlpha(pal.deckDark, 0.5)
    g.lineWidth = S * 0.18
    g.lineCap = "round"
    g.lineJoin = "round"
    g.beginPath()
    const gate = this.gate()
    let px = gate.x
    let py = gate.y + S * 0.05
    g.moveTo(px, py)
    for (let i = 0; i < 5; i++) {
      const p = this.stationPos(i)
      const mx = (px + p.x) / 2
      const my = (py + p.y + S * 0.05) / 2
      g.quadraticCurveTo(px, py, mx, my)
      px = p.x
      py = p.y + S * 0.05
    }
    const out = this.exit(4)
    g.quadraticCurveTo(px, py, out.x, out.y + S * 0.05)
    g.stroke()
    // The line runs smoothly: water-lights run along the path with it, more the smoother.
    if (input.rates.smooth >= SMOOTH_ENOUGH) {
      g.strokeStyle = withAlpha("#fff0a8", 0.25 + 0.5 * Math.min(1, input.rates.smooth - 1))
      g.lineWidth = Math.max(2, S * 0.045)
      g.setLineDash([0.1, S * 0.2])
      g.lineDashOffset = input.calm ? 0 : -this.time * S * 0.5
      g.stroke()
      g.setLineDash([])
      g.lineDashOffset = 0
    }

    // Stations back to front.
    const order = this.wide ? WIDE_ORDER : TALL_ORDER
    for (const i of order) this.drawStation(g, i, input, pal, i < open)

    // Dragons not at a station, nearest last; a line shows its first few, the rest wait behind a pennant.
    const list = this.drawList
    list.length = 0
    for (const d of this.dragons) {
      if (d.state === "serve") continue
      if (d.state === "queue" && d.qk >= QUEUE_SHOWN) continue
      list.push(d)
    }
    list.sort(byY)
    const ds = this.dragonSize
    const tea = (state.run.wl[0] ?? 0) > 0
    const t = this.time
    for (const d of list) {
      const flying = d.state === "fly" || d.state === "leave"
      const inLine = d.goal === "queue" && d.qk >= 0 && !flying
      const size = inLine ? ds * this.queueScale(d.qk) : ds
      const shine = this.sparkSet.has(d.sp.id) ? Math.max(d.shine, 0.45 + Math.sin(t * 3 + d.id) * 0.2) : d.shine
      const glad = d.react && d.reactT > 0 && !input.calm ? reactionPose(d.react, d.reactT / REACTION_SECONDS) : null
      const turn = d.state === "leave" && d.exit === "somersault" && !input.calm ? -d.t * 7 * d.f : 0
      drawDragon(g, d.x, d.y + (glad ? glad.dy * size : 0), size, d.sp, { f: d.f, t: d.t, mood: glad ? glad.mood : d.mood, soot: d.soot, flap: flying ? 1 : 0, shine, squash: (glad?.squash ?? 1) * (d.state === "walk" ? 1 + Math.sin(d.t * 14) * 0.03 : 1), turn })
      if (tea && d.state === "queue") this.drawTeaCup(g, d.x + d.f * size * 0.3, d.y - size * 0.3, size, d.t)
    }
    for (let i = 0; i < open; i++) this.drawSign(g, i, input, pal)
    for (let i = 0; i < open; i++) {
      const p = this.stationPos(i)
      const crew = state.run.ot[i] as number
      if (crew > 0) this.drawCrewBadge(g, p.x + S * 0.34, p.y + S * 0.2, S, crew)
    }
    for (let i = 0; i < 5; i++) {
      const n = (this.queues[i] as number[]).length - QUEUE_SHOWN
      if (n > 0) this.drawPennant(g, i, n)
    }
    if ((state.run.wl[3] ?? 0) > 0 && open > 0) this.drawChef(g)

    // A special visitor at the gate.
    if (state.visitor) {
      const sp = speciesById(state.visitor.species)
      if (sp) {
        const p = this.visitorPos()
        const bob = Math.sin(this.time * 2.2) * ds * 0.06
        g.globalAlpha = 0.75 + Math.sin(this.time * 3) * 0.2
        g.drawImage(glow("#fff3a0"), p.x - ds * 1.2, p.y - ds * 1.8 + bob, ds * 2.4, ds * 2.4)
        g.globalAlpha = 1
        // Every few seconds, its own little habit.
        const k = (this.time % 4) / REACTION_SECONDS
        const own = MANNERS[sp.id]
        const m = own && k < 1 && !input.calm ? reactionPose(own, k) : null
        const vs = ds * 1.15
        drawDragon(g, p.x + (m?.dx ?? 0) * vs, p.y + bob + (m?.dy ?? 0) * vs, vs, sp, { f: m?.back ? -1 : 1, t: this.time, mood: m?.mood ?? "wow", soot: 0, flap: Math.max(0.6, m?.flap ?? 0), shine: 0.6, squash: m?.squash ?? 1, turn: m?.turn ?? 0, suds: m?.suds ?? 0 })
        this.drawBubble(g, p.x + ds * 0.55, p.y - ds * 1.55 + bob, ds * 0.32)
        if (Math.random() < 0.08 * this.effects && this.onArea(0)) this.particles.add("sparkle", p.x + (Math.random() - 0.5) * ds, p.y - ds * Math.random() * 1.2, 0, -ds * 0.4, 0.7, ds * 0.25, "#fff3a0")
      }
    }
    // A crate on the dock.
    if (input.crate && state.crate) this.drawCrate(g)

    this.drawMarks(g, input, 0, (i) => {
      const p = this.stationPos(i)
      const high = stationTier(state.run.lv[i] ?? 0) >= 4
      return { x: p.x, y: p.y - S * (high ? 1.32 : 1.05), s: S }
    })
  }

  /** Clean dragons sitting on the Roof Garden's rail along the hall's ridge, waving now and then. */
  private drawRoofSeats(g: CanvasRenderingContext2D, state: State): void {
    const n = Math.min(8, roofSeats(state.run.wl[2] ?? 0))
    if (n <= 0) return
    const pool = commonsAt(state.mountain)
    const s = this.dragonSize * 0.55
    // Pip has the near end of the ridge.
    const x0 = Math.max(this.seats.x0, this.pipPos().x + spots.pipSize(this.rect) * 0.8)
    const span = this.seats.x1 - x0
    const t = this.time
    for (let k = 0; k < n; k++) {
      const x = x0 + (span * (k + 0.5)) / n
      const sp = pool[(k * 3) % pool.length] as Species
      const wave = Math.sin(t * 0.9 + k * 1.9) > 0.82
      const f = k % 2 ? -1 : 1
      const shine = this.sparkSet.has(sp.id) ? 0.5 : 0
      if (wave) {
        drawDragon(g, x, this.seats.y - s * 0.02, s, sp, { f, t: t + k, mood: "happy", soot: 0, flap: 0.6, shine, squash: 1 })
        continue
      }
      // Sitting still: a picture painted once, so a full rail costs little.
      const pic = this.cached(`seat:${sp.id}:${f}:${shine}:${Math.round(s)}`, () => {
        const [c, cg] = offscreen(s * 2 * this.dpr, s * 2 * this.dpr)
        cg.scale(this.dpr, this.dpr)
        drawDragon(cg, s, s * 1.5, s * Math.min(1, 1.45 / reachOf(shapeOf(sp.id)).up), sp, { f, t: 0.3, mood: "calm", soot: 0, flap: 0, shine, squash: 1 })
        return c
      })
      g.drawImage(pic, x - s, this.seats.y - s * 0.02 - s * 1.5, s * 2, s * 2)
    }
  }

  /** A cup of tea from the Tea House, held by a dragon in line. */
  private drawTeaCup(g: CanvasRenderingContext2D, x: number, y: number, s: number, t: number): void {
    const c = s * 0.13
    g.fillStyle = "#fff8ee"
    g.beginPath()
    g.moveTo(x - c, y - c * 0.5)
    g.lineTo(x + c, y - c * 0.5)
    g.lineTo(x + c * 0.7, y + c * 0.6)
    g.lineTo(x - c * 0.7, y + c * 0.6)
    g.closePath()
    g.fill()
    g.fillStyle = "#8fbf5a"
    g.fillRect(x - c * 0.85, y - c * 0.55, c * 1.7, c * 0.25)
    g.strokeStyle = withAlpha("#ffffff", 0.55)
    g.lineWidth = Math.max(1, s * 0.025)
    const w = Math.sin(t * 3) * c * 0.4
    g.beginPath()
    g.moveTo(x, y - c * 0.8)
    g.quadraticCurveTo(x + w + c * 0.5, y - c * 1.5, x - w, y - c * 2.3)
    g.stroke()
  }

  /** A pennant at the back of a long line: how many more wait. */
  private drawPennant(g: CanvasRenderingContext2D, i: number, n: number): void {
    const p = this.queueSpot(i, QUEUE_SHOWN)
    const S = this.stationSize
    const h = S * 0.5
    const px = spots.labelPx(S)
    const fw = Math.max(S * 0.3, px * 2.5)
    const fh = Math.max(S * 0.17, px * 1.5)
    g.fillStyle = "#6a4028"
    g.fillRect(p.x - S * 0.012, p.y - h, S * 0.024, h)
    g.fillStyle = "#ffcf5a"
    g.beginPath()
    g.moveTo(p.x + S * 0.012, p.y - h)
    g.lineTo(p.x + fw, p.y - h + fh / 2)
    g.lineTo(p.x + S * 0.012, p.y - h + fh)
    g.closePath()
    g.fill()
    g.fillStyle = "#4a2a1a"
    g.font = `900 ${px}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText(`+${n}`, p.x + fw * 0.4, p.y - h + fh / 2)
  }

  /** The Kitchen's chef, walking the longest line with a tray of dumplings. */
  private drawChef(g: CanvasRenderingContext2D): void {
    const i = this.slowQ
    const len = Math.min(QUEUE_SHOWN, (this.queues[i] as number[]).length)
    const a = this.queueSpot(i, 0)
    const b = this.queueSpot(i, Math.max(1, len - 1))
    const ds = this.dragonSize
    const k = (Math.sin(this.time * 0.6) + 1) / 2
    const x = a.x + (b.x - a.x) * k
    const y = a.y + (b.y - a.y) * k + ds * 0.32
    const s = this.stationSize * 0.3
    const f = Math.cos(this.time * 0.6) >= 0 ? (b.x >= a.x ? 1 : -1) : b.x >= a.x ? -1 : 1
    drawOtter(g, x, y, s, { f, t: this.time, working: false, towel: "#ffffff", cheer: 0 })
    // The tray over its head, with dumplings.
    const ty = y - s * 0.92
    g.fillStyle = "#c98a4a"
    g.beginPath()
    g.ellipse(x, ty, s * 0.3, s * 0.07, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#fff4e0"
    for (let d = 0; d < 3; d++) {
      g.beginPath()
      g.ellipse(x + (d - 1) * s * 0.16, ty - s * 0.06, s * 0.08, s * 0.065, 0, Math.PI, 0)
      g.fill()
    }
  }

  private drawLanterns(g: CanvasRenderingContext2D, input: SceneInput, x0: number, x1: number, y: number, scale = 1): void {
    const look = LANTERNS[input.lantern] ?? (LANTERNS["paper"] as (typeof LANTERNS)[string])
    const S = this.stationSize * scale
    const n = Math.max(2, Math.round((x1 - x0) / (S * 0.6)))
    g.strokeStyle = "rgba(40,24,20,0.6)"
    g.lineWidth = Math.max(1, S * 0.015)
    g.beginPath()
    g.moveTo(x0, y)
    g.quadraticCurveTo((x0 + x1) / 2, y + S * 0.18, x1, y)
    g.stroke()
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const x = x0 + (x1 - x0) * t
      const yy = y + S * 0.18 * 2 * t * (1 - t) + S * 0.08
      const sway = Math.sin(this.time * 1.5 + i) * 0.08
      const r = S * 0.09
      const color = look.kind === "rainbow" ? (RAINBOW[i % 6] as string) : look.body
      g.save()
      g.translate(x, yy)
      g.rotate(sway)
      g.globalAlpha = 0.55 + Math.sin(this.time * 2 + i * 1.7) * 0.15
      g.drawImage(glow(look.glow), -r * 3, -r * 3, r * 6, r * 6)
      g.globalAlpha = 1
      if (look.kind === "star") star(g, 0, r * 0.3, r * 1.2, color)
      else if (look.kind === "crystal") {
        g.fillStyle = color
        g.beginPath()
        g.moveTo(0, -r)
        g.lineTo(r * 0.8, r * 0.3)
        g.lineTo(0, r * 1.4)
        g.lineTo(-r * 0.8, r * 0.3)
        g.closePath()
        g.fill()
      } else if (look.kind === "jar") {
        g.fillStyle = withAlpha(color, 0.7)
        g.fillRect(-r * 0.7, -r * 0.6, r * 1.4, r * 1.8)
        g.fillStyle = "#e8ff8a"
        g.beginPath()
        g.arc(Math.sin(this.time * 3 + i) * r * 0.3, r * 0.2, r * 0.25, 0, Math.PI * 2)
        g.fill()
      } else {
        g.fillStyle = color
        g.beginPath()
        g.ellipse(0, r * 0.3, r * 0.8, r, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "rgba(60,20,10,0.6)"
        g.fillRect(-r * 0.5, -r * 0.75, r, r * 0.2)
        g.fillRect(-r * 0.5, r * 1.2, r, r * 0.2)
      }
      g.restore()
    }
  }

  private drawPip(g: CanvasRenderingContext2D, input: SceneInput): void {
    const look = PIPS[input.pip] ?? (PIPS["teal"] as (typeof PIPS)[string])
    const p = this.pipPos()
    const s = spots.pipSize(this.rect)
    const glad = this.pipCheer > 0
    const m = glad ? reactionPose(this.pipWay, 1 - this.pipCheer / 1.2) : null
    const moves = m && !input.calm ? m : null
    const face = Math.sin(this.time * 0.25)
    const f = (face > 0 ? 1 : -1) * (moves?.back ? -1 : 1)
    const wave = Math.sin(this.time * 0.6) > 0.9
    // The leaps stay under the goals.
    const dy = Math.max(-0.3, moves?.dy ?? 0)
    drawDragon(
      g,
      p.x + (moves?.dx ?? 0) * s * f,
      p.y + s * 0.05 + dy * s,
      s,
      { body: look.body, belly: look.belly, wing: look.wing, horn: "#fff6e0", feature: input.pip === "galaxy" ? "stars" : input.pip === "gold" ? "gem" : "fin", shape: PIP_SHAPE },
      { f, t: this.time, mood: m ? (m.mood === "calm" ? "happy" : m.mood) : wave ? "happy" : "calm", soot: 0, flap: glad ? 1 : 0, shine: 0, squash: moves?.squash ?? 1, turn: moves?.turn ?? 0, suds: m?.suds ?? 0 },
    )
  }

  private drawStation(g: CanvasRenderingContext2D, i: number, input: SceneInput, pal: Palette, open: boolean): void {
    const p = this.stationPos(i)
    const S = this.stationSize
    const state = input.state
    const lv = state.run.lv[i] as number
    if (!open) {
      // Not open yet: a dashed spot; the next one has a sign with a plus.
      const next = i === this.openCount(state)
      g.strokeStyle = withAlpha("#ffffff", next ? 0.55 : 0.25)
      g.setLineDash([S * 0.06, S * 0.05])
      g.lineWidth = Math.max(1, S * 0.025)
      g.beginPath()
      g.ellipse(p.x, p.y - S * 0.05, S * 0.42, S * 0.15, 0, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([])
      if (next) {
        g.fillStyle = withAlpha("#ffffff", 0.25 + 0.1 * Math.sin(this.time * 3))
        g.beginPath()
        g.ellipse(p.x, p.y - S * 0.05, S * 0.42, S * 0.15, 0, 0, Math.PI * 2)
        g.fill()
        this.drawPlusSign(g, p.x, p.y, S, pal)
      }
      return
    }
    const bump = 1 + (this.bumped[i] as number) * 0.08
    const tier = stationTier(lv)
    const crew = state.run.ot[i] as number
    const ct = crewTier(crew)
    const B = STATION_BOX
    const bw = (B.right - B.left) * S * bump
    const bh = (B.bottom - B.top) * S * bump
    const bx = p.x + B.left * S * bump
    const by = p.y + B.top * S * bump
    g.drawImage(this.stationLayer(i, tier, ct, pal, input.roof, false), bx, by, bw, bh)

    const id = this.occupant[i]
    let d: VD | undefined
    if (id !== null) {
      for (const x of this.dragons) {
        if (x.id === id && x.state === "serve") {
          d = x
          break
        }
      }
    }
    const ds = this.dragonSize
    const busy = d !== undefined
    const working = busy && crew > 0
    const t = this.time
    // At most three otters; the badge says how many there are.
    const shown = crew <= 0 ? 0 : crew < 3 ? 1 : crew < 10 ? 2 : 3
    const towel = TIER_TRIM[tier] as string
    this.drawCrew(g, i, p.x, p.y, S, shown, false, working, towel)
    const flowing = busy || crew > 0
    const over = i === 1 || i === 2
    if (!over) animStation(g, i, tier, S, p.x, p.y, t, working, busy, flowing)
    if (d) {
      const gs = guestSpot(i, tier)
      this.drawServed(g, d, p.x + gs.x * S, p.y + gs.y * S, ds, input)
    }
    if (over) animStation(g, i, tier, S, p.x, p.y, t, working, busy, flowing)
    g.drawImage(this.stationLayer(i, tier, ct, pal, input.roof, true), bx, by, bw, bh)
    this.drawCrew(g, i, p.x, p.y, S, shown, true, working, towel)
    if (i === 0 && Math.random() < (0.05 + tier * 0.025) * this.effects && this.onArea(0)) {
      this.particles.add("steam", p.x + (Math.random() - 0.5) * S * 0.5, p.y - S * 0.15, (Math.random() - 0.5) * 8, -S * 0.35, 1.8, S * (0.3 + tier * 0.03))
    }
    if (input.selected && input.selected.area === 0 && input.selected.index === i) {
      const { rx, ry } = deckRadius(tier)
      g.strokeStyle = withAlpha("#ffffff", 0.7 + Math.sin(t * 5) * 0.2)
      g.lineWidth = Math.max(2, S * 0.025)
      g.beginPath()
      g.ellipse(p.x, p.y, S * (rx + 0.04), S * (ry + 0.02), 0, 0, Math.PI * 2)
      g.stroke()
    }
  }

  /** A station's sign: its level, in the tier's colours. Drawn over the line, so it can always be read. */
  private drawSign(g: CanvasRenderingContext2D, i: number, input: SceneInput, pal: Palette): void {
    const p = this.stationPos(i)
    const S = this.stationSize
    const lv = input.state.run.lv[i] as number
    const towel = TIER_TRIM[stationTier(lv)] as string
    // On the side the line does not come from, so it never stands before a waiting dragon's face.
    const px = spots.labelPx(S)
    const text = String(lv)
    g.font = `900 ${px}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
    const w = Math.max(S * 0.24, g.measureText(text).width + px * 0.9)
    const hgt = Math.max(S * 0.14, px * 1.4)
    const r = this.rect
    const sx = Math.max(r.x + w / 2 + 2, Math.min(r.x + r.w - w / 2 - 2, p.x + this.flowDir(i) * S * 0.44))
    const sy = p.y - S * 0.6
    g.fillStyle = pal.deckDark
    g.fillRect(sx - S * 0.01, sy, S * 0.02, S * 0.25)
    g.fillStyle = "#fff4e0"
    g.strokeStyle = towel
    g.lineWidth = Math.max(1.5, S * 0.025)
    g.beginPath()
    g.roundRect(sx - w / 2, sy - hgt * 0.7, w, hgt, hgt * 0.28)
    g.fill()
    g.stroke()
    g.fillStyle = "#4a2a1a"
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText(text, sx, sy - hgt * 0.18)
  }

  /** The still parts of a station at a tier, painted once: behind the guest, or in front. */
  private stationLayer(i: number, tier: number, ct: number, pal: Palette, roof: string, front: boolean): HTMLCanvasElement {
    const S = this.stationSize
    const key = `st:${i}:${tier}:${front ? "f" : `b${ct}`}:${pal.deck}:${roof}`
    return this.cached(key, () => {
      const B = STATION_BOX
      const [c, g] = offscreen((B.right - B.left) * S * this.dpr, (B.bottom - B.top) * S * this.dpr)
      g.scale(this.dpr, this.dpr)
      g.translate(-B.left * S, -B.top * S)
      if (front) paintStationFront(g, i, tier, S, pal, roof)
      else paintStationBack(g, i, tier, ct, S, pal, roof)
      return c
    })
  }

  private drawCrew(g: CanvasRenderingContext2D, i: number, x: number, y: number, S: number, shown: number, front: boolean, working: boolean, towel: string): void {
    for (let k = 0; k < shown; k++) {
      const spot = CREW_SPOTS[k] as readonly [number, number]
      if (spot[1] > 0 !== front) continue
      drawOtter(g, x + spot[0] * S, y + spot[1] * S, S * 0.34, { f: spot[0] < 0 ? 1 : -1, t: this.time + k * 0.7 + i, working, towel, cheer: this.bumped[i] as number })
    }
  }

  /** A little badge with an otter's face and the crew's size. */
  private drawCrewBadge(g: CanvasRenderingContext2D, x: number, y: number, S: number, crew: number): void {
    const px = spots.labelPx(S)
    const h = px * 1.45
    const text = String(crew)
    g.font = `900 ${px}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
    const w = h * 1.15 + g.measureText(text).width
    g.fillStyle = "rgba(42,20,40,0.78)"
    g.beginPath()
    g.roundRect(x - h * 0.5, y - h / 2, w, h, h / 2)
    g.fill()
    g.fillStyle = "#8a5a3c"
    g.beginPath()
    g.arc(x, y, h * 0.36, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#f2dcc0"
    g.beginPath()
    g.ellipse(x + h * 0.06, y + h * 0.08, h * 0.22, h * 0.16, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#fff6e0"
    g.textAlign = "left"
    g.textBaseline = "middle"
    g.fillText(text, x + h * 0.5, y + h * 0.04)
  }

  /** A signpost with a plus: something to build here. */
  private drawPlusSign(g: CanvasRenderingContext2D, x: number, y: number, S: number, pal: Palette): void {
    g.fillStyle = pal.deckDark
    g.fillRect(x - S * 0.02, y - S * 0.45, S * 0.04, S * 0.4)
    g.fillStyle = "#fff4e0"
    g.beginPath()
    g.roundRect(x - S * 0.14, y - S * 0.62, S * 0.28, S * 0.2, S * 0.04)
    g.fill()
    g.fillStyle = "#e8604a"
    g.fillRect(x - S * 0.07, y - S * 0.53, S * 0.14, S * 0.03)
    g.fillRect(x - S * 0.015, y - S * 0.59, S * 0.03, S * 0.14)
  }

  private drawServed(g: CanvasRenderingContext2D, d: VD, x: number, y: number, s: number, input: SceneInput): void {
    const shine = this.sparkSet.has(d.sp.id) ? Math.max(d.shine, 0.45 + Math.sin(this.time * 3 + d.id) * 0.2) : d.shine
    const m = d.react ? reactionPose(d.react, Math.max(0, d.reactT) / REACTION_SECONDS) : null
    // With motion turned down it answers with its face, not its feet.
    const moves = m && !input.calm ? m : null
    const flap = d.station === 3 && (input.state.run.ot[3] ?? 0) > 0 ? 0.6 : 0
    drawDragon(g, x + (moves?.dx ?? 0) * s * d.f, y + (moves?.dy ?? 0) * s, s, d.sp, {
      f: moves?.back ? -d.f : d.f,
      t: d.t,
      mood: m ? m.mood : d.station === 4 || d.station === 0 ? "happy" : "calm",
      soot: d.soot,
      flap: Math.max(flap, moves?.flap ?? 0),
      shine,
      squash: (1 + Math.sin(d.t * 6) * 0.02) * (moves?.squash ?? 1),
      turn: moves?.turn ?? 0,
      suds: m?.suds ?? 0,
    })
  }

  private drawBubble(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    g.fillStyle = "#fff4e0"
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.moveTo(x - r * 0.5, y + r * 0.7)
    g.lineTo(x - r * 0.9, y + r * 1.3)
    g.lineTo(x - r * 0.1, y + r * 0.85)
    g.fill()
    g.fillStyle = "#e8604a"
    g.fillRect(x - r * 0.12, y - r * 0.6, r * 0.24, r * 0.75)
    g.beginPath()
    g.arc(x, y + r * 0.45, r * 0.14, 0, Math.PI * 2)
    g.fill()
  }

  private drawCrate(g: CanvasRenderingContext2D): void {
    const c = this.cratePos()
    const t = this.time
    const sway = Math.sin(t * 2) * 0.06
    g.save()
    g.translate(c.x, c.y)
    // The balloon it floated in on.
    paintBalloon(g, c.s, c.s * 2.2 - Math.sin(t * 1.5) * c.s * 0.05)
    g.rotate(sway)
    g.globalAlpha = 0.5 + Math.sin(t * 4) * 0.2
    g.drawImage(glow("#fff3a0"), -c.s * 1.4, -c.s * 1.8, c.s * 2.8, c.s * 2.8)
    g.globalAlpha = 1
    paintCrateBox(g, c.s, "waiting", t)
    g.restore()
  }

  private drawGeysers(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const r = this.rect
    const groundTop = r.y + r.h * (this.wide ? 0.62 : 0.58)
    if (input.state.mountain >= SLEEPER_AT) this.drawSleeper(g, input, pal)
    else this.drawSnore(g, input, pal)
    const key = `garden:${input.look}:${r.w}x${r.h}`
    g.drawImage(
      this.cached(key, () => drawGarden(pal, this.full.w * this.dpr, this.full.h * this.dpr, groundTop * this.dpr)),
      0,
      0,
      this.full.w,
      this.full.h,
    )
    const state = input.state
    const t = this.time
    const colors = [
      ["#5ae0d0", "#2aa8a0"],
      ["#ffb05a", "#d0702a"],
      ["#c9a0ff", "#8a5ad0"],
    ] as const
    for (let i = 0; i < 3; i++) {
      const p = this.geyserPos(i)
      const lv = state.run.gl[i] as number
      const built = lv > 0
      const fill = state.run.gf[i] as number
      const [c1, c2] = colors[i] as readonly [string, string]
      const bump = 1 + (this.geyserBump[i] as number) * 0.08
      g.save()
      g.translate(p.x, p.y)
      g.scale(bump, bump)
      // The rock mound.
      g.fillStyle = built ? pal.stoneDark : withAlpha(pal.stoneDark, 0.4)
      g.beginPath()
      g.ellipse(0, 0, p.s * 0.55, p.s * 0.2, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = built ? mix(pal.stone, "#ffffff", 0.1) : withAlpha(pal.stone, 0.4)
      g.beginPath()
      g.moveTo(-p.s * 0.5, 0)
      g.quadraticCurveTo(-p.s * 0.35, -p.s * 0.32, -p.s * 0.14, -p.s * 0.3)
      g.lineTo(p.s * 0.14, -p.s * 0.3)
      g.quadraticCurveTo(p.s * 0.35, -p.s * 0.32, p.s * 0.5, 0)
      g.closePath()
      g.fill()
      if (!built) {
        g.strokeStyle = withAlpha("#ffffff", 0.4)
        g.setLineDash([p.s * 0.05, p.s * 0.04])
        g.lineWidth = Math.max(1, p.s * 0.02)
        g.beginPath()
        g.ellipse(0, -p.s * 0.3, p.s * 0.16, p.s * 0.06, 0, 0, Math.PI * 2)
        g.stroke()
        g.setLineDash([])
        g.restore()
        continue
      }
      // The pool at the top, rising as it fills.
      g.fillStyle = c2
      g.beginPath()
      g.ellipse(0, -p.s * 0.3, p.s * 0.16, p.s * 0.06, 0, 0, Math.PI * 2)
      g.fill()
      const hump = fill * p.s * 0.12
      g.fillStyle = c1
      g.beginPath()
      g.ellipse(0, -p.s * 0.3 - hump * 0.5, p.s * 0.14, p.s * 0.05 + hump * 0.5, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
      // Bubbles grow as it nears bursting.
      if (Math.random() < dtChance(fill) * this.effects && this.onArea(1)) this.particles.add("bubble", p.x + this.areaOffset(1) + (Math.random() - 0.5) * p.s * 0.2, p.y - p.s * 0.35, 0, -p.s * (0.4 + fill), 0.8, p.s * 0.08)
      if (Math.random() < 0.05 * this.effects && this.onArea(1)) this.particles.add("steam", p.x + this.areaOffset(1), p.y - p.s * 0.4, (Math.random() - 0.5) * 6, -p.s * 0.4, 1.6, p.s * 0.3)
      // A fill ring around it.
      g.strokeStyle = withAlpha("#ffffff", 0.25)
      g.lineWidth = Math.max(2, p.s * 0.035)
      g.beginPath()
      g.arc(p.x, p.y + p.s * 0.28, p.s * 0.11, 0, Math.PI * 2)
      g.stroke()
      g.strokeStyle = c1
      g.beginPath()
      g.arc(p.x, p.y + p.s * 0.28, p.s * 0.11, -Math.PI / 2, -Math.PI / 2 + fill * Math.PI * 2)
      g.stroke()
      // The burst: a column of water and steam with a rainbow.
      const b = this.bursting[i] as number
      if (b > 0) {
        const k = Math.min(1, b / 1.6)
        const hgt = p.s * 2.4 * Math.sin(Math.min(1, (1.6 - b) * 3) * Math.PI * 0.5) * (0.4 + k * 0.6)
        const grad = g.createLinearGradient(0, p.y - p.s * 0.3 - hgt, 0, p.y - p.s * 0.3)
        grad.addColorStop(0, withAlpha("#ffffff", 0))
        grad.addColorStop(0.3, withAlpha("#e8fbff", 0.85 * k))
        grad.addColorStop(1, withAlpha(c1, 0.9 * k))
        g.fillStyle = grad
        g.beginPath()
        g.moveTo(p.x - p.s * 0.08, p.y - p.s * 0.3)
        g.quadraticCurveTo(p.x - p.s * 0.2, p.y - p.s * 0.3 - hgt * 0.6, p.x - p.s * 0.12, p.y - p.s * 0.3 - hgt)
        g.lineTo(p.x + p.s * 0.12, p.y - p.s * 0.3 - hgt)
        g.quadraticCurveTo(p.x + p.s * 0.2, p.y - p.s * 0.3 - hgt * 0.6, p.x + p.s * 0.08, p.y - p.s * 0.3)
        g.closePath()
        g.fill()
        g.globalAlpha = 0.35 * k
        for (let c = 0; c < 6; c++) {
          g.strokeStyle = RAINBOW[c] as string
          g.lineWidth = p.s * 0.035
          g.beginPath()
          g.arc(p.x + p.s * 0.6, p.y - p.s * 0.2, p.s * (0.8 - c * 0.035), Math.PI * 1.05, Math.PI * 1.75)
          g.stroke()
        }
        g.globalAlpha = 1
      }
    }
    // Geysers that have not been built yet show nothing to tap but their spot; the first is pointed at in the panel.
    this.drawMarks(g, input, 1, (i) => {
      const p = this.geyserPos(i)
      return { x: p.x, y: p.y - p.s * 0.75, s: p.s }
    })
    void t
  }

  private drawNests(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const r = this.rect
    const key = `cliff:${input.look}:${r.w}x${r.h}`
    g.drawImage(
      this.cached(key, () => drawCliff(pal, this.full.w * this.dpr, this.full.h * this.dpr, (r.y + r.h * 0.22) * this.dpr)),
      0,
      0,
      this.full.w,
      this.full.h,
    )
    const state = input.state
    const t = this.time
    const slots = this.nestSlots(input.rooms)
    for (let i = 0; i < slots; i++) {
      const p = this.nestPos(i, slots)
      const usable = i < input.rooms
      // The ledge.
      g.fillStyle = withAlpha(pal.stoneDark, usable ? 1 : 0.45)
      g.beginPath()
      g.ellipse(p.x, p.y + p.s * 0.08, p.s * 0.55, p.s * 0.14, 0, 0, Math.PI * 2)
      g.fill()
      if (!usable) {
        g.strokeStyle = withAlpha("#ffffff", 0.25)
        g.setLineDash([p.s * 0.05, p.s * 0.04])
        g.lineWidth = Math.max(1, p.s * 0.02)
        g.beginPath()
        g.ellipse(p.x, p.y - p.s * 0.02, p.s * 0.36, p.s * 0.13, 0, 0, Math.PI * 2)
        g.stroke()
        g.setLineDash([])
        continue
      }
      // The woven nest.
      g.fillStyle = "#a8783e"
      g.beginPath()
      g.ellipse(p.x, p.y - p.s * 0.02, p.s * 0.42, p.s * 0.16, 0, 0, Math.PI * 2)
      g.fill()
      const id = state.nests[i] ?? ""
      const sp = id ? speciesById(id) : null
      if (sp) {
        const k = friendship(sp, state.book[id] ?? 0)
        g.globalAlpha = 0.35 + Math.sin(t * 1.5 + i) * 0.1
        g.drawImage(glow(sp.belly), p.x - p.s * 0.6, p.y - p.s * 0.9, p.s * 1.2, p.s * 1.2)
        g.globalAlpha = 1
        drawDragon(g, p.x, p.y - p.s * 0.04, p.s * 0.62, sp, { f: i % 2 ? -1 : 1, t: t + i, mood: Math.sin(t * 0.4 + i * 2) > 0.6 ? "happy" : "sleep", soot: 0, flap: 0, shine: 0, squash: 1 + Math.sin(t * 1.6 + i) * 0.03 })
        // Little hearts for friendship.
        const hearts = Math.min(5, Math.max(1, Math.ceil((k + 1) / 2)))
        for (let h = 0; h < hearts; h++) {
          g.fillStyle = "#ff7aa0"
          g.beginPath()
          g.arc(p.x - p.s * 0.2 + h * p.s * 0.1, p.y + p.s * 0.2, p.s * 0.035, 0, Math.PI * 2)
          g.fill()
        }
        if (Math.random() < 0.01 * this.effects && this.onArea(2)) this.particles.add("heart", p.x, p.y - p.s * 0.5, 0, -p.s * 0.4, 1.2, p.s * 0.2, "#ff9ac0")
      } else {
        g.fillStyle = mix("#a8783e", "#000000", 0.3)
        g.beginPath()
        g.ellipse(p.x, p.y - p.s * 0.06, p.s * 0.3, p.s * 0.09, 0, 0, Math.PI * 2)
        g.fill()
        if (input.nestCalls) {
          g.globalAlpha = 0.6 + Math.sin(t * 2.4) * 0.25
          g.drawImage(glow("#fff3a0"), p.x - p.s * 0.6, p.y - p.s * 0.75, p.s * 1.2, p.s * 1.2)
          g.globalAlpha = 1
        }
        g.fillStyle = withAlpha("#fff4e0", 0.75 + Math.sin(t * 3 + i) * 0.2)
        g.fillRect(p.x - p.s * 0.1, p.y - p.s * 0.29, p.s * 0.2, p.s * 0.05)
        g.fillRect(p.x - p.s * 0.025, p.y - p.s * 0.37, p.s * 0.05, p.s * 0.21)
      }
      // Twigs on the rim.
      g.strokeStyle = "#7a5228"
      g.lineWidth = Math.max(1, p.s * 0.025)
      g.beginPath()
      g.ellipse(p.x, p.y, p.s * 0.42, p.s * 0.16, 0, 0, Math.PI)
      g.stroke()
      if (input.selected && input.selected.area === 2 && input.selected.index === i) {
        g.strokeStyle = withAlpha("#ffffff", 0.7 + Math.sin(t * 5) * 0.2)
        g.lineWidth = Math.max(2, p.s * 0.03)
        g.beginPath()
        g.ellipse(p.x, p.y + p.s * 0.02, p.s * 0.52, p.s * 0.2, 0, 0, Math.PI * 2)
        g.stroke()
      }
    }
    this.drawMarks(g, input, 2, (i) => {
      const p = this.nestPos(i, slots)
      return { x: p.x, y: p.y - p.s * 0.7, s: p.s }
    })
  }

  /** The garden: a place for every wing found, the next one's outline, and statues of the kinds that sparkle. */
  private drawGardenArea(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const r = this.rect
    const state = input.state
    const dpr = this.dpr
    const top = this.lawnTop
    const key = `lawn:${input.look}:${r.x}:${r.w}x${r.h}`
    g.drawImage(
      this.cached(key, () => {
        const spots = WINGS.map((_, i) => {
          const p = this.sitePos(i)
          return { x: p.x * dpr, y: p.y * dpr }
        })
        return drawGardenGround(pal, this.full.w * dpr, this.full.h * dpr, top * dpr, spots, this.sitePos(0).s * dpr)
      }),
      0,
      0,
      this.full.w,
      this.full.h,
    )
    this.drawStatues(g, top)
    const next = nextWing(state.mountain)
    const t = this.time
    const ox = this.areaOffset(3)
    const here = this.onArea(3)
    for (let i = 0; i < WINGS.length; i++) {
      const def = WINGS[i] as (typeof WINGS)[number]
      const p = this.sitePos(i)
      const s = p.s
      const lv = state.run.wl[i] ?? 0
      const isFound = found(def, state.mountain)
      if (!isFound && def !== next) {
        // A plot for later.
        g.strokeStyle = withAlpha("#ffffff", 0.18)
        g.setLineDash([s * 0.05, s * 0.05])
        g.lineWidth = Math.max(1, s * 0.015)
        g.beginPath()
        g.ellipse(p.x, p.y, s * 0.42, s * 0.11, 0, 0, Math.PI * 2)
        g.stroke()
        g.setLineDash([])
        continue
      }
      const mode: SiteMode = !isFound ? "ghost" : lv <= 0 ? "shut" : "open"
      const tier = mode === "open" ? wingTier(lv) : 0
      const bump = 1 + (this.wingBump[i] as number) * 0.08
      const B = SITE_BOX
      if (mode === "ghost") g.globalAlpha = 0.5
      g.drawImage(this.siteBitmap(def.id, tier, mode, s, pal), p.x + B.left * s * bump, p.y + B.top * s * bump, (B.right - B.left) * s * bump, (B.bottom - B.top) * s * bump)
      g.globalAlpha = 1
      if (mode === "ghost") {
        g.save()
        g.translate(p.x + s * 0.28, p.y)
        paintFlag(g, s * 0.9)
        g.restore()
        continue
      }
      if (mode === "shut") {
        g.fillStyle = withAlpha("#ffffff", 0.18 + 0.08 * Math.sin(t * 3 + i))
        g.beginPath()
        g.ellipse(p.x, p.y, s * 0.44, s * 0.12, 0, 0, Math.PI * 2)
        g.fill()
        this.drawPlusSign(g, p.x + s * 0.3, p.y + s * 0.04, s * 0.9, pal)
      } else this.drawSiteLive(g, def.id, def.kind, p.x, p.y, s, tier, state, ox, here)
      if (input.selected && input.selected.area === 3 && input.selected.index === i) {
        g.strokeStyle = withAlpha("#ffffff", 0.7 + Math.sin(t * 5) * 0.2)
        g.lineWidth = Math.max(2, s * 0.025)
        g.beginPath()
        g.ellipse(p.x, p.y, s * 0.56, s * 0.16, 0, 0, Math.PI * 2)
        g.stroke()
      }
    }
    this.drawMarks(g, input, 3, (i) => {
      const p = this.sitePos(i)
      return { x: p.x, y: p.y - p.s * 1.0, s: p.s }
    })
  }

  /** A garden place's still picture at a tier: open, shuttered and dim, or a faint outline. */
  private siteBitmap(id: string, tier: number, mode: SiteMode, s: number, pal: Palette): HTMLCanvasElement {
    const plush = id === "shop" && mode === "open" ? this.met.length : 0
    const key = `site:${id}:${tier}:${mode}:${pal.deck}:${plush}`
    return this.cached(key, () => {
      const B = SITE_BOX
      const [c, g] = offscreen((B.right - B.left) * s * this.dpr, (B.bottom - B.top) * s * this.dpr)
      g.scale(this.dpr, this.dpr)
      g.translate(-B.left * s, -B.top * s)
      paintSite(g, id, tier, s, pal, plush > 0 ? this.met : NONE)
      if (mode !== "open") {
        g.globalCompositeOperation = "source-atop"
        g.fillStyle = mode === "ghost" ? withAlpha(mix(pal.near, "#000000", 0.2), 0.94) : "rgba(28,18,44,0.5)"
        g.fillRect(B.left * s, B.top * s, (B.right - B.left) * s, (B.bottom - B.top) * s)
        g.globalCompositeOperation = "source-over"
      }
      if (mode === "shut") paintShut(g, s, pal)
      return c
    })
  }

  /** What moves at an open garden place: guests in the pools, steam, smoke, a chef, a drummer, the well's glow. */
  private drawSiteLive(g: CanvasRenderingContext2D, id: string, kind: string, x: number, y: number, s: number, tier: number, state: State, ox: number, here: boolean): void {
    const t = this.time
    const fx = this.effects
    switch (kind) {
      case "tea":
        if (here && Math.random() < 0.05 * fx) this.particles.add("steam", x - s * 0.05 + ox, y - s * 0.1, (Math.random() - 0.5) * 6, -s * 0.25, 1.4, s * 0.12)
        break
      case "pool": {
        const n = Math.min(3, 1 + tier)
        drawPoolGuests(g, id, x, y, s, tier, guestsOf(id), n, t, this.isSparkling)
        if (here && Math.random() < 0.04 * fx) {
          const k = id === "mud" ? "bubble" : id === "star" ? "sparkle" : "steam"
          this.particles.add(k, x + (Math.random() - 0.5) * s * 0.5 + ox, y - s * 0.08, 0, -s * 0.2, 0.9, s * (k === "steam" ? 0.2 : 0.08), "#fff6c8")
        }
        break
      }
      case "roof": {
        const pool = commonsAt(state.mountain)
        const w = s * (0.7 + tier * 0.03)
        const ds = s * 0.24
        for (let k = 0; k < 2; k++) {
          const sp = pool[(k * 2 + 1) % pool.length] as Species
          const wave = Math.sin(t * 1.1 + k * 2.3) > 0.75
          drawDragon(g, x + (k === 0 ? -w * 0.2 : w * 0.22), y - s * 0.38, ds, sp, { f: k ? -1 : 1, t: t + k, mood: wave ? "happy" : "calm", soot: 0, flap: wave ? 0.6 : 0, shine: this.sparkSet.has(sp.id) ? 0.5 : 0, squash: 1 })
        }
        break
      }
      case "kitchen": {
        const w = s * (0.6 + tier * 0.03)
        drawOtter(g, x - w * 0.33, y + s * 0.02, s * 0.28, { f: 1, t, working: true, towel: "#ffffff", cheer: 0 })
        if (here && Math.random() < 0.06 * fx) this.particles.add("steam", x + w * 0.22 + s * 0.04 + ox, y - s * 0.74, s * 0.05, -s * 0.3, 1.6, s * 0.18)
        break
      }
      case "festival": {
        if (state.festival > 0) {
          g.globalAlpha = 0.45 + Math.sin(t * 6) * 0.15
          g.drawImage(glow("#ffcf7a"), x - s * 0.6, y - s * 1.0, s * 1.2, s * 1.0)
          g.globalAlpha = 1
          drawOtter(g, x + s * 0.2, y - s * 0.16, s * 0.26, { f: -1, t, working: true, towel: "#ff6b6b", cheer: 0.5 })
          if (here && Math.random() < 0.1 * fx) this.particles.add("confetti", x + (Math.random() - 0.5) * s * 0.7 + ox, y - s * 0.8, (Math.random() - 0.5) * s, -s * 0.5, 1.2, s * 0.05, FIREWORK_COLORS[Math.floor(Math.random() * 6)] as string)
        }
        break
      }
      case "well": {
        const wish = state.wish
        const a = wish ? 0.75 + Math.sin(t * 4) * 0.25 : 0.18 + Math.sin(t * 1.5) * 0.06
        g.globalAlpha = Math.max(0, a)
        g.drawImage(glow(wish ? "#fff3a0" : "#c9a8ff"), x - s * 0.6, y - s * 0.75, s * 1.2, s * 1.0)
        if (wish) {
          // Light rising from the water.
          g.fillStyle = withAlpha("#fff6c8", 0.35 + Math.sin(t * 4) * 0.15)
          g.beginPath()
          g.moveTo(x - s * 0.16, y - s * 0.16)
          g.lineTo(x - s * 0.06, y - s * 0.9)
          g.lineTo(x + s * 0.06, y - s * 0.9)
          g.lineTo(x + s * 0.16, y - s * 0.16)
          g.closePath()
          g.fill()
        }
        g.globalAlpha = 1
        if (wish && here && Math.random() < 0.15 * fx) this.particles.add("sparkle", x + (Math.random() - 0.5) * s * 0.4 + ox, y - s * 0.2, 0, -s * 0.5, 0.9, s * 0.12, "#fff3a0")
        break
      }
      default:
        break
    }
    if (tier >= 4 && here && Math.random() < 0.03 * fx) this.particles.add("sparkle", x + (Math.random() - 0.5) * s + ox, y - s * Math.random() * 0.9, 0, -s * 0.15, 0.8, s * 0.1, "#fff3a0")
  }

  /** A gold statue on a pedestal for every kind that sparkles, along the hedge. */
  private drawStatues(g: CanvasRenderingContext2D, top: number): void {
    const n = this.statues.length
    if (n === 0) return
    const r = this.rect
    const ss = Math.min(this.wide ? r.h * 0.085 : r.w * 0.075, 32)
    const per = Math.max(1, Math.floor((r.w * 0.92) / (ss * 1.25)))
    for (let k = 0; k < n; k++) {
      const sp = this.statues[k] as Species
      const row = Math.floor(k / per)
      const inRow = Math.min(per, n - row * per)
      const col = k % per
      const x = r.x + r.w / 2 + (col - (inRow - 1) / 2) * ss * 1.25
      const y = top - ss * 0.1 + row * ss * 0.55
      g.fillStyle = "#b8a898"
      g.fillRect(x - ss * 0.36, y - ss * 0.18, ss * 0.72, ss * 0.2)
      g.fillStyle = "#d8ccc0"
      g.fillRect(x - ss * 0.42, y - ss * 0.24, ss * 0.84, ss * 0.07)
      g.drawImage(this.statueBitmap(sp, ss), x - ss, y - ss * 1.62, ss * 2, ss * 1.4)
    }
  }

  private statueBitmap(sp: Species, ss: number): HTMLCanvasElement {
    return this.cached(`statue:${sp.feature}:${sp.id}`, () => {
      const [c, g] = offscreen(ss * 2 * this.dpr, ss * 1.4 * this.dpr)
      g.scale(this.dpr, this.dpr)
      const tall = Math.min(1, 1.3 / reachOf(shapeOf(sp.id)).up)
      drawDragon(g, ss, ss * 1.34, ss * tall, { ...GOLD_LOOK, feature: sp.feature, id: sp.id }, { f: 1, t: 0.4, mood: "happy", soot: 0, flap: 0, shine: 0.5, squash: 1 })
      return c
    })
  }

  /** The arrow over the best purchase, and the "tap here" ring for the first steps. */
  private sleeperAt(): { x: number; y: number; s: number } {
    const r = this.rect
    const s = Math.min(r.w * 0.47, r.h * 0.55)
    return { x: r.x + r.w * 0.5, y: r.y + r.h * (this.wide ? 0.62 : 0.57), s }
  }

  /** Where the Sleeper's loose soot is, or null. */
  private sootSpot(state: State): { x: number; y: number; s: number } | null {
    const part = loosePart(state)
    const spot = SLEEPER_SPOTS[part]
    if (!spot) return null
    const a = this.sleeperAt()
    return { x: a.x + spot[0] * a.s, y: a.y + spot[1] * a.s, s: a.s * 0.3 }
  }

  /** The Great Sleeper across the ridge; its loose soot bubbles, and wears away as it is scrubbed. */
  private drawSleeper(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const a = this.sleeperAt()
    const st = input.state
    const up = awake(st)
    paintSleeper(g, a.x, a.y, a.s * 2, st.great, input.calm ? 0 : Math.sin(this.time * (up ? 1.4 : 0.8)), pal)
    if (!up && Math.random() < 0.02 * this.effects && this.onArea(1)) this.particles.add("bubble", a.x + a.s * 0.95, a.y - a.s * 0.12, a.s * 0.05, -a.s * 0.12, 2.4, a.s * 0.14)
    const p = this.sootSpot(st)
    if (!p) return
    const left = 1 - st.scrub / SCRUBS
    g.globalAlpha = 0.5 + left * 0.4
    for (let k = 0; k < 6; k++) {
      const q = k * 1.05
      g.drawImage(sootPuff(), p.x + Math.cos(q) * p.s * 0.28 * left - p.s * 0.35, p.y + Math.sin(q) * p.s * 0.18 * left - p.s * 0.35, p.s * 0.7, p.s * 0.7)
    }
    g.globalAlpha = 1
    // A ring that says "scrub here", filling as it comes clean.
    g.lineWidth = Math.max(2, p.s * 0.06)
    g.strokeStyle = "rgba(255,255,255,0.35)"
    g.beginPath()
    g.arc(p.x, p.y, p.s * 0.5, 0, Math.PI * 2)
    g.stroke()
    g.strokeStyle = "#ffe36a"
    g.beginPath()
    g.arc(p.x, p.y, p.s * 0.5, -Math.PI / 2, -Math.PI / 2 + (st.scrub / SCRUBS) * Math.PI * 2)
    g.stroke()
  }

  /** Long before the Sleeper shows itself: behind the geysers one hill breathes, and now and then it snores a bubble. */
  private drawSnore(g: CanvasRenderingContext2D, input: SceneInput, pal: Palette): void {
    const a = this.sleeperAt()
    const breath = input.calm ? 0.5 : (Math.sin(this.time * 0.8) + 1) / 2
    const x = a.x + a.s * 0.42
    const h = a.s * (0.34 + breath * 0.07)
    g.fillStyle = mix(pal.mid, pal.near, 0.35)
    g.beginPath()
    g.ellipse(x, a.y + a.s * 0.12, a.s * 0.62, h, 0, 0, Math.PI * 2)
    g.fill()
    // Three bumps down it, that could be stones.
    g.beginPath()
    for (const [dx, up] of [
      [-0.28, 0.86],
      [-0.08, 0.98],
      [0.12, 0.96],
    ] as const) {
      const bx = x + a.s * dx
      const by = a.y + a.s * 0.12 - h * up
      g.moveTo(bx - a.s * 0.07, by + a.s * 0.05)
      g.lineTo(bx, by - a.s * 0.07)
      g.lineTo(bx + a.s * 0.07, by + a.s * 0.05)
    }
    g.fill()
    // One z at a time, as it breathes out.
    const k = (this.time % 9) / 3
    if (k >= 1) return
    const px = Math.round(a.s * (0.1 + k * 0.1))
    g.globalAlpha = Math.sin(k * Math.PI) * 0.85
    g.fillStyle = "#e8ecff"
    g.font = `900 ${px}px ui-rounded, system-ui, sans-serif`
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText("z", x - a.s * (0.5 + k * 0.1), a.y - h * 0.6 - k * a.s * 0.3)
    g.globalAlpha = 1
  }

  /** The Sleeper splashed: suds, and when a part comes clean a shower; when it wakes, all the sky. */
  scrubbed(clean: boolean, woke: boolean, x: number, y: number): void {
    const s = this.dragonSize
    this.particles.burst("bubble", x, y, clean ? 24 : 6, s * 2.4, s * 0.35)
    this.particles.burst("drop", x, y, 6, s * 2.4, s * 0.12, "#bff6ff")
    if (clean) {
      this.particles.burst("sparkle", x, y, 26, s * 4, s * 0.45, "#fff3a0", 1.4)
      this.particles.add("ring", x, y, 0, 0, 0.8, s * 2.4, "#ffffff")
    }
    if (woke) for (let k = 0; k < 7; k++) this.skyBurst()
  }

  /** What the keyboard can point at on the area shown, in reading order, and where each is. */
  targets(): { hit: Hit; x: number; y: number }[] {
    const st = this.lastInput?.state
    if (!st) return []
    const out: { hit: Hit; x: number; y: number }[] = []
    if (st.festival > 0) for (const [index, f] of this.fireworks.entries()) if (f.live && f.age >= 0) out.push({ hit: { kind: "firework", index }, x: f.x, y: f.y })
    if (this.area === 0) {
      if (st.visitor) out.push({ hit: { kind: "visitor" }, x: this.visitorPos().x, y: this.visitorPos().y - this.dragonSize * 0.6 })
      if (st.crate && this.lastInput?.crate) out.push({ hit: { kind: "crate" }, x: this.cratePos().x, y: this.cratePos().y - this.cratePos().s })
      for (let index = 0; index <= Math.min(4, this.openCount(st)); index++) {
        const p = this.stationPos(index)
        out.push({ hit: { kind: "station", index }, x: p.x, y: p.y - this.stationSize * 0.3 })
      }
      const p = this.pipPos()
      out.push({ hit: { kind: "pip" }, x: p.x, y: p.y - this.dragonSize * 0.4 })
    } else if (this.area === 1) {
      const p = this.sootSpot(st)
      if (p) out.push({ hit: { kind: "sleeper" }, x: p.x, y: p.y })
      for (let index = 0; index < 3; index++) {
        const q = this.geyserPos(index)
        out.push({ hit: { kind: "geyser", index }, x: q.x, y: q.y - q.s * 0.2 })
      }
    } else if (this.area === 2) {
      const slots = this.nestSlots(this.lastInput?.rooms ?? 0)
      for (let index = 0; index < (this.lastInput?.rooms ?? 0); index++) {
        const p = this.nestPos(index, slots)
        out.push({ hit: { kind: "nest", index }, x: p.x, y: p.y - p.s * 0.2 })
      }
    } else {
      WINGS.forEach((w, index) => {
        if (!found(w, st.mountain)) return
        const p = this.sitePos(index)
        out.push({ hit: { kind: "wing", index }, x: p.x, y: p.y - p.s * 0.3 })
      })
    }
    return out
  }

  /** The keyboard's ring. */
  private drawCursor(g: CanvasRenderingContext2D, cursor: Hit): void {
    const at = this.targets().find((t) => sameHit(t.hit, cursor))
    if (!at) return
    const R = this.stationSize * 0.42
    for (const [w, c] of [
      [6, "#1c1430"],
      [3, "#4fd8ff"],
    ] as const) {
      g.lineWidth = w
      g.strokeStyle = c
      g.beginPath()
      g.arc(at.x, at.y, R, 0, Math.PI * 2)
      g.stroke()
    }
  }

  private drawMarks(g: CanvasRenderingContext2D, input: SceneInput, area: number, at: (i: number) => { x: number; y: number; s: number }): void {
    const t = this.time
    if (input.arrow && input.arrow.area === area) {
      const p = at(input.arrow.index)
      const bounce = input.calm ? 0 : Math.abs(Math.sin(t * 4)) * p.s * 0.08
      const a = p.s * 0.13
      g.fillStyle = "#ffe36a"
      g.strokeStyle = "#7a3a1a"
      g.lineWidth = Math.max(1.5, a * 0.18)
      g.beginPath()
      g.moveTo(p.x, p.y + a - bounce)
      g.lineTo(p.x - a, p.y - bounce)
      g.lineTo(p.x - a * 0.4, p.y - bounce)
      g.lineTo(p.x - a * 0.4, p.y - a * 1.1 - bounce)
      g.lineTo(p.x + a * 0.4, p.y - a * 1.1 - bounce)
      g.lineTo(p.x + a * 0.4, p.y - bounce)
      g.lineTo(p.x + a, p.y - bounce)
      g.closePath()
      g.fill()
      g.stroke()
    }
    if (input.teach && input.teach.area === area) {
      const p = at(input.teach.index)
      const k = (t * 1.2) % 1
      const y = p.y + p.s * 0.75
      g.strokeStyle = withAlpha("#ffffff", input.calm ? 0.9 : 1 - k)
      g.lineWidth = Math.max(4, p.s * 0.05)
      g.beginPath()
      g.arc(p.x, y, p.s * (input.calm ? 0.45 : 0.2 + k * 0.4), 0, Math.PI * 2)
      g.stroke()
      // A hand as large as the pool, its finger on the water, pressing.
      const press = input.calm ? 0 : Math.max(0, Math.sin(t * 5))
      drawHand(g, p.x + p.s * 0.04 * press, y - p.s * 0.02 + p.s * 0.12 * press, Math.max(58, p.s * 0.8), this.rect.y + this.rect.h - y)
    }
  }

  private drawPopups(g: CanvasRenderingContext2D): void {
    g.textAlign = "center"
    g.textBaseline = "middle"
    for (const p of this.popups) {
      const k = p.life / p.max
      const size = Math.round(this.stationSize * (p.big ? 0.26 : 0.17))
      g.globalAlpha = Math.min(1, k * 2.5)
      g.font = `900 ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`
      const w = g.measureText(p.text).width
      // Whole on the screen, however near the edge it happens.
      const x = Math.max(this.rect.x + w / 2 + size * 1.2, Math.min(this.rect.x + this.rect.w - w / 2 - size * 0.4, p.x))
      g.drawImage(pearl(), x - w / 2 - size * 1.05, p.y - size * 0.5, size, size)
      g.lineWidth = Math.max(2, size * 0.18)
      g.strokeStyle = "rgba(42,20,40,0.85)"
      g.strokeText(p.text, x + size * 0.1, p.y)
      g.fillStyle = p.color
      g.fillText(p.text, x + size * 0.1, p.y)
    }
    g.globalAlpha = 1
  }

  // ─── Taps ────────────────────────────────────────────────────────────────

  /** What is at (x, y) in the area on screen. */
  hit(x: number, y: number): Hit {
    const r = this.rect
    // A firework to catch comes before anything else, on any area.
    const st = this.lastInput?.state
    if (st && st.festival > 0 && st.fireworks > 0) {
      const reach = Math.max(30, this.dragonSize * 1.3)
      for (let k = 0; k < this.fireworks.length; k++) {
        const f = this.fireworks[k] as Firework
        if (f.live && f.age >= 0 && Math.hypot(x - f.x, y - f.y) < reach) return { kind: "firework", index: k }
      }
    }
    if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return { kind: "ground" }
    const state = this.lastInput?.state
    if (this.area === 0) {
      const S = this.stationSize
      const v = this.visitorPos()
      const ds = this.dragonSize
      if (state?.visitor && Math.hypot(x - v.x, y - (v.y - ds * 0.6)) < ds * 1.1) return { kind: "visitor" }
      const c = this.cratePos()
      if (state?.crate && this.lastInput?.crate && Math.abs(x - c.x) < c.s * 1.1 && y > c.y - c.s * 2.8 && y < c.y + c.s * 0.4) return { kind: "crate" }
      const pp = this.pipPos()
      const reach = spots.pipReach(r)
      if (Math.abs(x - pp.x) < reach && Math.abs(y - (pp.y - ds * 0.4)) < reach) return { kind: "pip" }
      for (let i = 0; i < 5; i++) {
        const p = this.stationPos(i)
        if (Math.abs(x - p.x) < S * 0.55 && y > p.y - S * 0.95 && y < p.y + S * 0.25) return { kind: "station", index: i }
      }
    } else if (this.area === 1) {
      const soot = state ? this.sootSpot(state) : null
      if (soot && Math.hypot(x - soot.x, y - soot.y) < Math.max(30, soot.s * 0.6)) return { kind: "sleeper" }
      for (let i = 0; i < 3; i++) {
        const p = this.geyserPos(i)
        if (Math.abs(x - p.x) < p.s * 0.6 && y > p.y - p.s * 0.9 && y < p.y + p.s * 0.45) return { kind: "geyser", index: i }
      }
    } else if (this.area === 3) {
      const m = state?.mountain ?? 0
      for (let i = 0; i < WINGS.length; i++) {
        if (!found(WINGS[i] as (typeof WINGS)[number], m)) continue
        const p = this.sitePos(i)
        if (Math.abs(x - p.x) < p.s * 0.56 && y > p.y - p.s * 0.95 && y < p.y + p.s * 0.22) return { kind: "wing", index: i }
      }
    } else {
      const slots = this.nestSlots(this.lastInput?.rooms ?? 0)
      for (let i = 0; i < slots; i++) {
        const p = this.nestPos(i, slots)
        if (Math.abs(x - p.x) < p.s * 0.55 && y > p.y - p.s * 0.7 && y < p.y + p.s * 0.3) return { kind: "nest", index: i }
      }
    }
    return { kind: "ground" }
  }

  /** How many dragons are on screen (for the stress check and tests). */
  get dragonCount(): number {
    return this.dragons.length
  }
}

function dtChance(fill: number): number {
  return 0.03 + fill * fill * 0.25
}

export const STATION_NAMES = STATIONS.map((s) => s.name)
export const GEYSER_NAMES = GEYSERS.map((g) => g.name)
export type { DragonLook }
