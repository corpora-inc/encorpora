// Snowscuffle: the screens, and the yard wired to the hand.
//
// Title (Play, Yards, The tree, Looks) → a round → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease, Particles, Pops, type PopStyle, Shake } from "../../../../parts/fx/index.ts"
import { listen, meaning, TAP_PX } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { FixedStep, Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { cardActions, cardTitle, clockText, closeButton, collection, endRows, fill, fitWordmark, h, homeFoot, howTo, icon, isShort, level, lookCard, menuSheet, momentCard, playButton, playRooms, points, resultCard, Shell, syncOffer, tabs, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { PIECES, type PieceId } from "../core/fort.ts"
import { KIDS, Player } from "../core/kids.ts"
import type { RivalId } from "../core/rivals.ts"
import { ALLY, armed, BELL_S, BOUGH, CHILD_X, GIVE, type Happening, HAND, PILE, RADIUS, RIDGE_Y, Scuffle, type Setup, type Size, sizeOf, SPOTS, type V, wallOf } from "../core/sim.ts"
import { Tally, TRICKS, trickBit } from "../core/tricks.ts"
import { YARD_COUNT, YARDS } from "../core/yards.ts"
import { front, playYard, toBuild, trickCount, winsToGo, yardOpen } from "../save.ts"
import { type Measure, type Shelf, WARDROBE } from "../wardrobe.ts"
import { dotsFor, drawnAt, fromPull, isLit, isOwn, isPush, keyStand, keyThrow, OWN, pullFor, toYard, viewOf } from "./aim.ts"
import { type BallId, blob, drawChild, drawHat, drawRival, type G, type HatId, INK, type Pose, REST, type ShapeId } from "./creatures.ts"
import { drawBauble, drawHand, drawMark, type Mark } from "./marks.ts"
import { at, CLOSE, drawBehind, drawBough, drawFort, drawFront, drawGround, drawSled, drawSock, drawWall, FORT, lantern, lightOf, type View } from "./scene.ts"
import { type Look, type ParcelAnswer, type Result, Seam } from "./seam.ts"
import { Sound } from "./sound.ts"
import { BIG, CLASH, DODGE, ENDING, FULL, HEAP, COAX, HIT, HOW, KEYS, LAUGH, PARCEL, QUIET, STRUCK, TITLES } from "./words.ts"

type Screen = "home" | "yards" | "tree" | "looks" | "play" | "result" | "moment" | "end"
type Scene = Setup & { readonly dusk: boolean; readonly snowing: boolean }

/** What a child has been shown, a bit each. */
const SHOWN = { throwing: 1, ducking: 2, sock: 4, sled: 8, bough: 16, packing: 32 } as const

const FONT = '800 {px} "Trebuchet MS", "Avenir Next", system-ui, sans-serif'
const POP: PopStyle = { font: FONT, fill: "#ffffff", edge: INK, edgeWidth: 0.24 }
const SOFT: PopStyle = { font: FONT, fill: "#ffe9a8", edge: INK, edgeWidth: 0.24 }

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A snowy yard: your creature on the left, its friends on the right", first: "home", pages: ["yards", "tree", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("snowscuffle needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const night = () => arcade.settings.scheme === "dark"
  const ink = () => (night() ? "#eef3ff" : INK)
  const calm = () => arcade.settings.reducedMotion
  const mark = (name: Mark, size = 24, color = ink()) => icon(size, (c, s) => drawMark(c, name, s, color))
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const fresh = new Fresh(40)

  // ─── The round ─────────────────────────────────────────────────────────────

  let view: View = { k: 3, x: 12, y: 300, w: 320, h: 568 }
  let frame = { w: 320, h: 568 }
  let scene: Scene | null = null
  let round: Scuffle | null = null
  let tally = new Tally()
  let yard = 0
  let time = 0
  const steps = new FixedStep(60)
  const shake = new Shake({ most: 7, turn: 0.01, fade: 0.4 })
  const pops = new Pops()
  /** The arm, for the drawing: how long since it let go. */
  let threw = 9
  const rivalThrew: number[] = []
  let allyThrew = 9
  /** The mittens are shaken: nothing in them. */
  let empty = 0
  /** C is down. */
  let keyDuck = false
  /** What the finger is doing. `aim`: the throw it would make. */
  type Pull = { readonly id: number; how: "aim" | "duck"; aim: V | null; x: number; y: number; x0: number; y0: number; size: Size; push: boolean | null }
  let pull: Pull | null = null
  /** The stand the keys are set to, once one was used, and how much higher; and whether Space is down. */
  let keys: { at: number; up: number; down: boolean } | null = null
  /** What the game aims, playing itself. */
  let piloted: V | null = null
  const keyed = (s: Scuffle): V | null => piloted ?? (keys ? keyThrow(s, keys) : null)
  /** A teaching hand: which, and how long it has been up. */
  let hint: { what: "throwing" | "ducking" | "packing"; t: number } | null = null
  /** Something new in the yard, ringed for a moment. */
  let look: { what: "sock" | "sled" | "bough"; t: number } | null = null
  const pilotKid = arcade.settings.pilot ? KIDS.careless : null
  let pilot: Player | null = null

  type Bits = "puff" | "flake" | "spark"
  const bits = new Particles<Bits>(
    {
      puff: { colors: ["#ffffff", "#e9f2fc", "#d3e4f6"], gravity: 120, drag: { x: 1.6, y: 1.2 }, draw: (c, b, t) => {
        c.beginPath()
        c.arc(0, 0, b.r * (1 - t * 0.4), 0, 7)
        c.fillStyle = b.color
        c.fill()
      } },
      flake: { colors: ["#ffffff"], gravity: 0, drag: { x: 0, y: 0 }, draw: (c, b) => {
        c.beginPath()
        c.arc(0, 0, b.r, 0, 7)
        c.fillStyle = b.color
        c.fill()
      } },
      spark: { colors: ["#ffd34d", "#ffffff", "#8fd0f2"], gravity: 60, drag: { x: 1, y: 1 }, draw: (c, b, t) => {
        c.rotate(b.turn)
        c.beginPath()
        for (let i = 0; i < 8; i++) c.lineTo(Math.cos(i * 0.785) * b.r * (i % 2 ? 0.35 : 1) * (1 - t), Math.sin(i * 0.785) * b.r * (i % 2 ? 0.35 : 1) * (1 - t))
        c.closePath()
        c.fillStyle = b.color
        c.fill()
      } },
    },
    260,
  )
  const px = (x: number) => view.x + x * view.k
  const py = (y: number) => view.y - y * view.k
  const pan = (x: number) => (x - 50) / 90
  function burst(x: number, y: number, size: number, n = 12): void {
    const s = view.k * (3 + size * 2.4)
    for (let i = bits.many(n + size * 5, 5); i > 0; i--) {
      const a = Math.random() * 6.28
      const v = s * (2 + Math.random() * 4)
      bits.add("puff", px(x), py(y), Math.cos(a) * v, Math.sin(a) * v - s * 2, 0.35 + Math.random() * 0.35, view.k * (0.5 + Math.random() * 0.4 * size))
    }
  }
  const say = (list: readonly string[], x: number, y: number, size: number, style = POP, key = "") => pops.add(fresh.from(list), px(x), py(y), Math.max(15, view.k * size), style, { key })

  /** What one of them says: over its head, ears and all, never across its face. */
  function over(list: readonly string[], s: Scuffle, i: number): void {
    const r = s.rivals[i]
    if (r) say(list, SPOTS[r.spot].x, SPOTS[r.spot].y + HIGH[r.kind.id] * drawnAt(view.k) + 3, 4.2, SOFT, `says${i}`)
  }
  function happened(list: readonly Happening[], s: Scuffle): void {
    tally.see(list, s)
    for (const e of list) {
      switch (e.kind) {
        case "throw":
          sound.throw(e.size, e.who < 0)
          if (e.who === -2) allyThrew = 0
          else if (e.who < 0) {
            threw = 0
            if (hint?.what === "throwing") hint = null
            seam.see(SHOWN.throwing)
            if (e.size > 1) seam.see(SHOWN.packing)
          } else rivalThrew[e.who] = 0
          break
        case "winding":
          sound.windup(pan(SPOTS[(s.rivals[e.who] as Scuffle["rivals"][number]).spot].x))
          break
        case "hit": {
          const who = (s.rivals[e.who] as Scuffle["rivals"][number]).kind.id
          sound.hit(s.score, e.size, pan(e.x))
          seam.bank(s)
          burst(e.x, e.y, e.size, 16)
          if (e.size === 3) shake.add(0.5)
          // To the side the ball came from.
          say(e.how === "bough" ? HEAP : e.size === 3 ? BIG : HIT, e.x - 15, e.y + 5, e.size === 3 ? 7 : 5.6, POP, "hit")
          waits.after(0.55, () => {
            if (round === s) over(LAUGH[who], s, e.who)
          }, `laugh${e.who}`)
          scored()
          break
        }
        case "struck":
          sound.struck()
          burst(CHILD_X, 13, 2, 20)
          shake.add(0.45)
          say(STRUCK, CHILD_X + 4, 26, 5.4, SOFT, "me")
          // The aim is still in the hand; only the packed snow is gone.
          scored()
          break
        case "puff":
          sound.puff(e.size, pan(e.x))
          burst(e.x, e.y, e.size, 6)
          break
        case "quiet":
        case "coax":
          over(e.kind === "quiet" ? QUIET : COAX, s, e.who)
          break
        case "empty":
          sound.duck()
          empty = 0.4
          break
        case "opens":
          sound.clash()
          burst(e.x, e.y, 1, 8)
          break
        case "clash":
          sound.clash()
          burst(e.x, e.y, 2, 14)
          say(CLASH, e.x, e.y + 4, 5.4)
          break
        case "dodge":
          sound.dodge()
          say(DODGE, CHILD_X + 5, 22, 5, SOFT, "me")
          break
        case "crumble":
          shake.add(0.3)
          break
        case "parcel":
          sound.parcel()
          seam.bank(s)
          for (let i = bits.many(14, 4); i > 0; i--) bits.add("spark", px(e.x), py(e.y), (Math.random() - 0.5) * view.k * 40, -Math.random() * view.k * 26, 0.8, view.k * 1.5)
          say(PARCEL, e.x, e.y + 5, 5.6)
          break
        case "bough":
          sound.fall()
          break
        case "sled":
          sound.sled()
          if (!seam.seen(SHOWN.sled)) look = { what: "sled", t: 0 }
          seam.see(SHOWN.sled)
          break
        case "over":
          finish()
          break
        default:
      }
    }
  }
  /** The first time something is thrown at them, a hand shows the wall. */
  function coach(s: Scuffle): void {
    if (hint || pilot || pull || !seam.seen(SHOWN.throwing)) return
    if (!seam.seen(SHOWN.ducking)) {
      // As it leaves the hand over there: that is when to go down.
      if (s.balls.some((b) => !b.mine)) hint = { what: "ducking", t: 0 }
    } else if (!packShown && yard > 0 && s.time > (s.setup.split ? 1 : 5) && s.balls.length === 0 && (s.setup.split === true ? seam.save.rounds[yard] === 0 : !seam.seen(SHOWN.packing))) {
      // Once a round, from the second yard on, till a bigger ball has been thrown.
      packShown = true
      hint = { what: "packing", t: 0 }
    }
  }
  let packShown = false

  // ─── Drawing ───────────────────────────────────────────────────────────────

  const shape = () => seam.rack.wearing("shape") as ShapeId
  const hat = () => seam.rack.wearing("hat") as HatId
  const blinks = (k: number) => (time * 0.9 + k * 1.7) % 4 < 0.13

  function drawBall(x: number, y: number, r: number, id: BallId, turn: number): void {
    g.save()
    g.translate(px(x), py(y))
    g.rotate(turn)
    g.scale(view.k, view.k)
    if (id === "comet") blob(g, "#8fd0f2", () => {
      g.moveTo(0, -r)
      g.lineTo(-r * 2.6, 0)
      g.lineTo(0, r)
      g.closePath()
    }, 0.4)
    if (id === "feather") for (const s of [-1, 1]) blob(g, "#dff0fb", () => g.ellipse(-r * 0.9, s * r * 0.8, r * 1.1, r * 0.4, s * 0.5, 0, 7), 0.4)
    blob(g, id === "berry" ? "#ffe3e6" : "#ffffff", () => g.arc(0, 0, r, 0, 7), 0.7)
    if (id === "berry") for (const [a, b] of [[-0.4, -0.3], [0.4, 0.1], [-0.1, 0.5]] as const) blob(g, "#d5324a", () => g.arc(a * r, b * r, r * 0.22, 0, 7), 0.3)
    else if (id === "glitter") for (const [a, b] of [[-0.4, -0.3], [0.4, 0.1], [-0.1, 0.5]] as const) blob(g, "#ffd34d", () => g.rect(a * r - r * 0.14, b * r - r * 0.14, r * 0.28, r * 0.28), 0)
    g.restore()
  }
  /** Dots, big to small, each with an edge so they show on snow and on sky. */
  function drawDots(s: Scuffle, v: V, size: Size): void {
    const ways = s.paths(v, size)
    // By lantern it is the light that hides them, and nothing else.
    const share = scene && !scene.dark ? dotsFor(scene.level) : 1
    for (const [n, way] of ways.entries()) drawWay(s, way, n > 0 || ways.length > 1 ? 1 : share, ways.length > 1 && n > 0 ? 1 : size, ways.length === 1 || n > 0)
  }
  function drawWay(s: Scuffle, way: readonly V[], share: number, size: Size, ends: boolean): void {
    const last = Math.floor(way.length * share)
    for (let i = 5; i < last; i += 5) {
      const p = way[i] as V
      if (!isLit(s, p)) continue
      const r = view.k * (1.15 - (0.55 * i) / way.length)
      g.beginPath()
      g.arc(px(p.x), py(p.y), Math.max(2, r), 0, 7)
      g.fillStyle = "#ffffff"
      g.fill()
      g.strokeStyle = INK
      g.lineWidth = 1.4
      g.stroke()
    }
    const end = way[way.length - 1]
    if (share < 1 || !end || !ends || !isLit(s, end)) return
    g.beginPath()
    g.ellipse(px(end.x), py(end.y), view.k * (RADIUS[size] + 1.6), view.k * 1.6, 0, 0, 7)
    g.strokeStyle = INK
    g.lineWidth = 3.4
    g.stroke()
    g.strokeStyle = "#ffd34d"
    g.lineWidth = 1.8
    g.stroke()
  }
  const HIGH: Readonly<Record<RivalId, number>> = { hare: 27, badger: 18, heron: 23, mole: 13, owl: 18.6, fox: 19.4, moose: 24, hob: 31 }

  /** Where the fort stands in a round: whole in the frame, clear of the child, and of a friend on this side. */
  const fortAt = (c: Scene) => ({ x: c.ally ? 24 : 14, y: 27, k: 0.4 })
  function drawRound(s: Scuffle, c: Scene): void {
    const light = lightOf(yard, c.dusk)
    const big = drawnAt(view.k)
    drawBehind(g, view, { yard, dusk: c.dusk, t: time, wind: s.wind, through: Math.min(1, s.time / BELL_S), sled: c.sled })
    // The fort stands on a hill of its own behind, small: the child is what is looked for here.
    const f = fortAt(c)
    if (seam.save.fort.length > 0) {
      const top = f.x + ((FORT.left + FORT.right) / 2) * f.k
      g.beginPath()
      g.moveTo(px(top - 26), py(-1))
      g.bezierCurveTo(px(top - 14), py(0), px(top - 15), py(f.y + 0.5), px(top - 8), py(f.y + 0.5))
      g.lineTo(px(top + 8), py(f.y + 0.5))
      g.bezierCurveTo(px(top + 14), py(f.y + 0.5), px(top + 11), py(0), px(top + 19), py(-1))
      g.closePath()
      g.fillStyle = light.mid
      g.fill()
      g.strokeStyle = light.side
      g.lineWidth = view.k * 0.5
      g.stroke()
      at(g, view, f.x, f.y, () => drawFort(g, seam.save.fort, time, s.wind, light), f.k)
    }
    if (s.sled) at(g, view, s.sled.x, RIDGE_Y, () => drawSled(g, time, s.sled?.parcel ?? false))
    if (c.bough) drawBough(g, view, s.snow, s.heap?.y ?? null)
    // The rivals stand behind the ground they hide in.
    s.rivals.forEach((r, i) => {
      const spot = SPOTS[r.spot]
      const wound = armed(r) ? Math.min(1, (1 - r.left / r.whole) * 1.7) : 0
      const pose: Pose = { back: calm() ? Math.round(wound) : ease.out(wound), after: (rivalThrew[i] ?? 9) < 0.3 ? 1 : 0, snowy: r.doing === "snowy" ? Math.min(1, r.left * 2) : 0, t: time + i * 1.3, ball: armed(r) ? RADIUS[r.kind.size] : 0, look: -1, blink: blinks(i) }
      const sink = (1 - r.up) * (HIGH[r.kind.id] - (r.kind.id === "hare" || r.kind.id === "moose" || r.kind.id === "hob" ? 13 : 7))
      at(g, view, spot.x, spot.y - sink * big, () => drawRival(g, r.kind.id, pose), big)
    })
    drawGround(g, view, light)
    s.rivals.forEach((r, i) => {
      const b = wallOf(r)
      const spot = SPOTS[r.spot]
      at(g, view, spot.x - 1, spot.y, () => {
        drawWall(g, 15, b.h, light)
        if (c.dusk) lantern(g, -6, -b.h, time + i)
      })
      if (armed(r)) warn(spot.x - 9, spot.y + 19 + (r.kind.tall - 12) * 1.4)
    })
    if (c.weather !== "still") at(g, view, 39, 0, () => drawSock(g, s.wind, time, (s.next?.in ?? 9) < 1.4))
    // The friend on this side, turned the other way.
    if (c.ally) at(g, view, ALLY.x, ALLY.y, () => {
      g.scale(-0.8, 0.8)
      drawRival(g, c.ally as RivalId, { ...REST, t: time, look: -1, blink: blinks(5), after: allyThrew < 0.3 ? 1 : 0, back: allyThrew >= 0.3 ? 0.7 : 0, ball: allyThrew >= 0.3 ? 1.7 : 0 })
    }, big)
    // Up on a block of its own, so that both can be seen.
    if (c.ally) at(g, view, ALLY.x, 0, () => drawWall(g, 9, ALLY.y + 3, light))
    // The child: the arm goes back as far as the pull.
    const aim = pull?.how === "aim" ? pull.aim : keys?.down ? keyed(s) : null
    const size = sizeOf(s.packed)
    const back = s.packing ? (aim ? 0.35 + 0.65 * Math.min(1, Math.hypot(aim.x, aim.y) / 90) : 0.3) : 0
    const crouch = 1 - s.up
    // Down behind the wall till only the ears show, and not below it: the snow in front hides what is under its foot.
    g.save()
    g.beginPath()
    g.rect(-50, -50, view.w + 100, py(0) + 50)
    g.clip()
    at(g, view, CHILD_X + Math.sin(empty * 40) * empty * 2, -crouch * (18 * big - 11.5), () => drawChild(g, shape(), hat(), { back, after: threw < 0.22 ? 1 : 0, snowy: Math.min(1, s.snowy * 2), t: time, ball: s.packing && s.pile >= 1 ? RADIUS[size] * (1 + 0.08 * Math.sin(time * 9)) : 0, look: 1, blink: blinks(7) }), big)
    g.restore()
    at(g, view, 15.5, 0, () => {
      drawWall(g, 15, 9, light)
      if (c.dusk) lantern(g, 6, -9, time)
    })
    at(g, view, 15.5, 0, () => drawFront(g, seam.save.fort))
    // Snowballs ready: whole ones, and the outline of what is still to be made.
    for (let i = 0; i < PILE.most; i++) {
      const part = Math.max(0, Math.min(1, s.pile - i))
      const x = px(1.6 + i * 5)
      const y = py(-4.2)
      const r = view.k * 1.9
      g.beginPath()
      g.arc(x, y, r, 0, 7)
      g.fillStyle = "rgba(60,90,140,0.22)"
      g.fill()
      if (part > 0) blob(g, "#ffffff", () => g.arc(x, y + r * (1 - part), r * part, 0, 7), part >= 1 ? view.k * 0.6 : 0)
    }
    // One is coming, and the child is up: an arrow says down.
    if (s.up > 0.6 && s.over === null && s.balls.some((b) => !b.mine)) down(CHILD_X, 23 * big)
    for (const b of s.balls) {
      const r = RADIUS[b.size]
      drawBall(b.x, b.y, r, b.mine ? (seam.rack.wearing("ball") as BallId) : "plain", Math.atan2(-b.vy, b.vx))
      // Over the top of the frame: a mark says where it is.
      if (py(b.y) < 0) {
        g.beginPath()
        g.moveTo(px(b.x), 4)
        g.lineTo(px(b.x) - 7, 15)
        g.lineTo(px(b.x) + 7, 15)
        g.closePath()
        g.fillStyle = "#ffffff"
        g.fill()
        g.strokeStyle = INK
        g.lineWidth = 2
        g.stroke()
      }
    }
    // No snow in hand, no dots.
    if (s.packing && aim && s.pile >= 1 && s.over === null) drawDots(s, pilot ? aim : given(s, aim, pull ? GIVE.pull : GIVE.keys), size)
    else if (keys && !keys.down && !s.ducking && s.pile >= 1 && s.over === null) drawDots(s, given(s, keyThrow(s, keys), GIVE.keys), 1)
    if (look) {
      const [x, y, r] = look.what === "sock" ? [42, 18, 10] : look.what === "bough" ? [SPOTS[1].x, SPOTS[1].y + BOUGH.up, 9] : [s.sled?.x ?? -50, RIDGE_Y + 5, 10]
      g.beginPath()
      g.arc(px(x), py(y), view.k * (r + Math.sin(time * 6)), 0, 7)
      g.setLineDash?.([7, 6])
      g.strokeStyle = INK
      g.lineWidth = 4
      g.stroke()
      g.strokeStyle = "#ffd34d"
      g.lineWidth = 2.2
      g.stroke()
      g.setLineDash?.([])
    }
    if (hint && s.over === null) drawHint(s, hint)
  }
  /** Get down: an arrow over the child, bobbing. */
  function down(x: number, y: number): void {
    const bob = calm() ? 0 : Math.sin(time * 13) * 3
    const [X, Y] = [px(x), py(y) - 12 + bob]
    g.beginPath()
    for (const [i, [a, b]] of ([[-4, -13], [4, -13], [4, -3], [11, -3], [0, 9], [-11, -3], [-4, -3]] as const).entries()) if (i === 0) g.moveTo(X + a, Y + b)
    else g.lineTo(X + a, Y + b)
    g.closePath()
    g.lineJoin = "round"
    g.strokeStyle = INK
    g.lineWidth = 5
    g.stroke()
    g.fillStyle = "#ff8a3d"
    g.fill()
  }
  /** An arm is back: three strokes over it, for who cannot tell by the arm. */
  function warn(x: number, y: number): void {
    const p = calm() ? 1 : 1 + Math.sin(time * 14) * 0.14
    g.beginPath()
    for (const a of [-0.5, 0, 0.5]) {
      g.moveTo(px(x) + Math.sin(a) * 5 * p, py(y) - Math.cos(a) * 5 * p)
      g.lineTo(px(x) + Math.sin(a) * 13 * p, py(y) - Math.cos(a) * 13 * p)
    }
    g.lineCap = "round"
    g.strokeStyle = INK
    g.lineWidth = 6
    g.stroke()
    g.strokeStyle = "#ff8a3d"
    g.lineWidth = 3
    g.stroke()
  }
  /** A key to press, for a child who plays by keys. */
  function drawKey(x: number, y: number, size: number, name: string): void {
    const r = size * 0.36
    blob(g, "#9dbbdd", () => g.roundRect(x - r, y - r + 5, r * 2, r * 2, 8), 2)
    blob(g, "#ffffff", () => g.roundRect(x - r, y - r, r * 2, r * 2, 8), 2)
    g.font = FONT.replace("{px}", `${Math.round(r * 1.2)}px`)
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillStyle = INK
    g.fillText(name, x, y + 1)
  }
  function drawHint(s: Scuffle, now: NonNullable<typeof hint>): void {
    const size = Math.max(40, view.k * 13)
    if (now.what === "ducking") {
      const k = (now.t * 1.4) % 1
      if (document.documentElement.hasAttribute("data-keys")) drawKey(px(18), py(6) + (k < 0.5 ? 4 : 0), size, "C")
      else drawHand(g, px(18), py(2) + (k < 0.5 ? 0 : -8), size, k < 0.5)
      return
    }
    if (now.what === "packing") {
      // The hand stays down, and the ball grows.
      const grown = calm() ? 1 : Math.min(1, ((now.t / 2.2) % 1) * 1.5)
      const r = view.k * (RADIUS[1] + (RADIUS[3] - RADIUS[1]) * grown) * 1.5
      blob(g, "#ffffff", () => g.arc(px(40), py(2) - r - size * 0.3, r, 0, 7), 2)
      drawHand(g, px(40), py(1), size, true)
      return
    }
    // Down in the yard, back, and let go: with the dots it would make.
    const k = (now.t / 2.6) % 1
    const target = s.rivals[0]
    if (!target) return
    const b = SPOTS[target.spot]
    const v = { x: (b.x - HAND.x) / 1.2 - s.wind * 0.6, y: (b.y + 12 - HAND.y) / 1.2 + 36 }
    const most = pullFor(frame.w, frame.h)
    const pulled = calm() ? 1 : ease.inOut(Math.max(0, Math.min(1, (k - 0.15) / 0.45)))
    const x = px(43) - (v.x / 94) * most * pulled
    const y = py(4) + (v.y / 94) * most * pulled
    if (k > 0.2 && k < 0.8) drawDots(s, { x: v.x * pulled, y: v.y * pulled }, 1)
    if (k < 0.92) drawHand(g, x, y, size, k > 0.1 && k < 0.78)
  }

  /** The title, and behind the cards: the child at home by its fort, and somebody over the wall. */
  function drawHome(): void {
    const s = seam.save
    const place = Math.min(YARD_COUNT - 1, s.yard)
    const dusk = night()
    const light = lightOf(place, dusk)
    const v = view
    drawBehind(g, v, { yard: place, dusk, t: time, wind: 4, through: 0.12, sled: false })
    const peek = (time * 0.22) % 1
    const who = (s.met[Math.floor(time * 0.22) % Math.max(1, s.met.length)] ?? "hare") as RivalId
    const up = calm() ? 1 : ease.inOut(Math.min(1, Math.sin(peek * Math.PI) * 2.2))
    at(g, v, 34, -(1 - up) * 26, () => drawRival(g, who, { ...REST, t: time, look: -1, blink: blinks(1), back: peek > 0.4 && peek < 0.62 ? 1 : 0, ball: peek > 0.4 && peek < 0.62 ? 2 : 0 }))
    // One lawn here: the banks are out in the yards.
    g.fillStyle = light.snow
    g.fillRect(0, v.y, v.w, v.h - v.y)
    g.fillStyle = light.side
    g.fillRect(0, v.y, v.w, Math.max(1.5, v.k * 0.5))
    at(g, v, 34, 0, () => drawWall(g, 16, 9, light))
    at(g, v, 5.5, 0, () => drawFort(g, s.fort, time, 4, light), 0.72)
    at(g, v, 11, 0, () => drawChild(g, shape(), hat(), { ...REST, t: time, look: 1, blink: blinks(3), ball: 2.2, back: 0.5 + Math.sin(time * 1.6) * 0.12 }))
    at(g, v, 19.5, 0, () => {
      drawWall(g, 8, 7, light)
      if (dusk) lantern(g, 2, -7, time)
    })
  }

  let falling = 0
  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    g.save()
    if (round && scene && shell.name !== "home") {
      g.translate(shake.x, shake.y)
      drawRound(round, scene)
    } else drawHome()
    bits.draw(g)
    g.restore()
    if (shell.name === "play") pops.draw(g, frame.w, 60)
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    frame = { w, h: hh }
    if (shell.name === "home" || !round) {
      const rooms = titleRooms(w, hh, inset)
      const { area } = rooms
      const k = Math.min(area.w / 66, area.h / 48)
      view = { k, x: area.x + area.w / 2 - 12 * k, y: area.y + area.h - 3 * k, w, h: hh }
      shell.place(rooms)
    } else {
      const rooms = playRooms(w, hh, inset)
      view = viewOf(rooms.wide ? rooms.area : { ...rooms.area, h: rooms.area.h + rooms.strip.h }, w, hh)
      shell.place(rooms)
    }
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    bits.budget = share
  } })

  /** On the title, and under the cards, snow comes down. */
  function snowfall(dt: number): void {
    const on = !round || (scene?.snowing ?? false) || shell.name === "home"
    if (!on || calm()) return
    falling += dt * bits.budget * Math.min(26, frame.w / 26)
    const wind = round ? round.wind * view.k * 1.6 : 8
    for (; falling > 1; falling -= 1) bits.add("flake", Math.random() * frame.w * 1.4 - frame.w * 0.2, -6, wind + (Math.random() - 0.5) * 16, 38 + Math.random() * 50, 7, 1.2 + Math.random() * 2)
  }
  let how: ReturnType<typeof howTo> | null = null
  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play" && how === null,
    covered: () => shell.covered,
    update: (dt) => {
      time += dt
      if (shell.sheetOpen) {
        how?.update(dt)
        return
      }
      if (round && shell.name === "play") {
        const s = round
        steps.run(dt, () => {
          if (s.over !== null) return
          const aimed = pilot?.update(s) ?? null
          if (pilot) {
            piloted = aimed
            keys = aimed ? { at: 0, up: 0, down: true } : null
          }
          if (pull?.how === "duck" || keyDuck) s.stay()
          if (s.packing && !pilot) {
            const size = sizeOf(s.packed)
            if (pull && size > pull.size) sound.pack(size)
            if (pull) pull.size = size
          }
          happened(s.step(), s)
        })
        coach(s)
        if (hint) {
          hint.t += dt
          // Down once, or the lesson is long over.
          if (hint.what === "ducking" && (s.ducking || hint.t > 5)) {
            if (s.ducking) seam.see(SHOWN.ducking)
            hint = null
          } else if (hint.what === "packing" && (pull || hint.t > 4.4)) hint = null
        } else if (!pilot && s.over === null && !seam.seen(SHOWN.throwing) && !pull && s.time > 0.6) hint = { what: "throwing", t: 0 }
        if (hint?.what === "throwing" && pull) hint = null
        if (look) {
          look.t += dt
          if (look.t > 3.2) look = null
        }
        sound.feel((s.score + s.against) / (2 * s.setup.goal), s.balls.length > 0)
        threw += dt
        allyThrew += dt
        empty = Math.max(0, empty - dt)
        clock()
        for (let i = 0; i < s.rivals.length; i++) rivalThrew[i] = (rivalThrew[i] ?? 9) + dt
      }
      snowfall(dt)
      shake.update(dt, calm())
      bits.calm = pops.calm = calm()
      bits.update(dt)
      pops.update(dt)
    },
    draw,
  })

  // ─── Screens ───────────────────────────────────────────────────────────────

  function clear(): void {
    waits.cancel()
    pull = null
    keys = piloted = null
    hint = null
    look = null
    how = null
    pops.clear()
    bits.clear()
    steps.clear()
  }
  function showHome(): void {
    clear()
    round = null
    scene = null
    pilot = null
    sound.to("title")
    const s = seam.save
    const n = playYard(s)
    shell.show(
      "home",
      wordmark("Snowscuffle"),
      homeFoot(playButton(shell, { art: mark("play", 32, "#ffffff"), text: "Play", sub: (YARDS[n] as { name: string }).name, on: playNext }), [
        tile(shell, { id: "yards", art: mark("yards", 34), name: "Yards", sub: front(s) > 0 ? `${front(s) + 1} of ${YARD_COUNT}` : null, on: () => seam.whenLoaded(showYards) }),
        tile(shell, { id: "tree", art: mark("tree", 34), name: "Tree", sub: s.tricks > 0 ? `${trickCount(s)} of ${TRICKS.length}` : null, on: () => seam.whenLoaded(showTree) }),
        tile(shell, { id: "looks", art: mark("looks", 34), name: "Looks", on: () => seam.whenLoaded(() => showLooks("shape")) }),
      ]),
    )
    resize()
    if (pilotKid) waits.after(1.5, playNext, "pilot")
  }

  /** From the title, before the save has come: the yard is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(playYard(seam.save)))
  const mine = h("div", { class: "pips mine" })
  const theirs = h("div", { class: "pips theirs" })
  const left = h("div", { class: "hud-left" })
  const start = (i: number, seed = Math.floor(Math.random() * 2 ** 31)) => seam.startRound(() => {
    clear()
    seam.dropOffer()
    yard = i
    scene = seam.open(i, seed)
    round = new Scuffle(scene)
    tally = new Tally()
    packShown = false
    rivalThrew.length = 0
    threw = 9
    pilot = pilotKid ? new Player(pilotKid, seed) : null
    shell.hud.replaceChildren(h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "hud-mid" }, mine, theirs), left))
    shell.play("play")
    resize()
    scored()
    sound.to("play")
    if (scene.weather !== "still" && !seam.seen(SHOWN.sock)) {
      look = { what: "sock", t: 0 }
      seam.see(SHOWN.sock)
    } else if (scene.bough && !seam.seen(SHOWN.bough)) {
      look = { what: "bough", t: 0 }
      seam.see(SHOWN.bough)
    }
  })
  /** The host's bar shows the time; a host that does not, gets it here. */
  function clock(): void {
    const text = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
    if (left.textContent !== text) left.textContent = text
  }
  /** A row to fill: a place for each hit it takes, and as much of it full as there are. */
  const shown = new Map<HTMLElement, number>()
  const track = (n: number, of: number, more: boolean): HTMLElement => {
    const el = h("i", { class: more ? "track more" : "track" }, h("i", { class: "full" }))
    el.style.setProperty("--n", String(n))
    el.style.setProperty("--of", String(of))
    return el
  }
  /** Hits so far: a row for the child's and one for theirs, and the number. */
  function scored(): void {
    const s = round
    if (!s) return
    const row = (el: HTMLElement, n: number, art: Mark, who: string) => {
      el.setAttribute("role", "img")
      el.setAttribute("aria-label", `${who}: ${n} of ${s.setup.goal}`)
      el.replaceChildren(mark(art, 20, INK), track(n, s.setup.goal, n > (shown.get(el) ?? 0)), h("b", { text: String(n) }), h("small", { text: `/${s.setup.goal}` }))
      shown.set(el, n)
    }
    row(mine, s.score, "ball", "You")
    row(theirs, s.against, "mitt", "They")
    clock()
    if (s.over === null && Math.max(s.score, s.against) >= s.setup.goal - 1) sound.to("close")
  }
  function openMenu(): void {
    if (!round || round.over !== null || arcade.over || shell.name !== "play") return
    pull = null
    if (keys) keys.down = false
    round.drop()
    const s = round
    const leave = (to: () => void) => () => {
      seam.leave(s)
      to()
    }
    const lesson = howTo({ w: 230, h: 120, seconds: 5, label: `${HOW.drag}. ${HOW.tap}. ${HOW.duck}. ${HOW.hold}.`, stills: [0.28, 0.45, 0.82], calm: calm(), paint: paintLesson })
    how = lesson
    shell.openSheet(
      menuSheet(
        (YARDS[yard] as { name: string }).name,
        lesson.el,
        isShort(frame.h) || !document.documentElement.hasAttribute("data-keys") ? null : h("div", { class: "said-keys", text: KEYS }),
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        shell.button("secondary", { on: leave(() => start(yard)) }, h("span", { text: "Start again" })),
        shell.button("secondary", { on: leave(showHome) }, h("span", { text: "Home" })),
      ),
      () => {
        how = null
      },
    )
  }
  /** Pull, let go, a hit; then a ball comes, and down behind the wall. */
  function paintLesson(c: G, t: number): void {
    const v: View = { k: 2, x: 12, y: 96, w: 230, h: 120 }
    const light = lightOf(0, false)
    c.fillStyle = "#a9d2f2"
    c.fillRect(0, 0, 230, 120)
    c.fillStyle = light.snow
    c.fillRect(0, 96, 230, 24)
    const throwing = t < 0.56
    const flown = throwing ? Math.max(0, Math.min(1, (t - 0.34) / 0.18)) : Math.max(0, Math.min(1, (t - 0.68) / 0.24))
    const pulled = throwing ? Math.min(1, t / 0.28) : 0
    const down = !throwing && t > 0.76 && t < 0.98
    at(c, v, 88, 0, () => drawRival(c, "hare", { ...REST, t, look: -1, snowy: throwing && t > 0.51 ? 1 : 0, back: !throwing && t < 0.68 ? 1 : 0, ball: !throwing && t < 0.68 ? 2 : 0 }))
    at(c, v, 87, 0, () => drawWall(c, 15, 8, light))
    at(c, v, 13, down ? -11 : 0, () => drawChild(c, shape(), hat(), { ...REST, t, look: 1, back: throwing && t < 0.34 ? pulled : 0, ball: throwing && t < 0.34 ? 2 : 0 }))
    c.fillStyle = light.snow
    c.fillRect(0, 96, 60, 24)
    at(c, v, 15.5, 0, () => drawWall(c, 15, 9, light))
    const path = (k: number): [number, number] => [15 + k * 72, 17 - k * 4 + Math.sin(k * Math.PI) * 24]
    if (throwing && t > 0.1 && t < 0.34) for (let k = 0.1; k < 1; k += 0.1) {
      const [x, y] = path(k * pulled)
      blob(c, "#ffffff", () => c.arc(v.x + x * 2, v.y - y * 2, 2.4, 0, 7), 1)
    }
    if (flown > 0 && flown < 1) {
      const [x, y] = path(throwing ? flown : 1 - flown)
      blob(c, "#ffffff", () => c.arc(v.x + x * 2, v.y - (y + (throwing ? 0 : flown * 5)) * 2, 4.4, 0, 7), 1.4)
    }
    if (throwing && t < 0.36) drawHand(c, v.x + 84 - pulled * 40, v.y - 4 + pulled * 14, 26, t < 0.33)
    else if (!throwing && t > 0.72) drawHand(c, v.x + 34, v.y + 2, 26, down)
  }

  /** The bell: it is kept now, and the card comes when the last puff has settled. */
  let last: Result | null = null
  function finish(): void {
    const s = round
    if (!s || arcade.over) return
    pull = null
    hint = null
    const done = tally
    seam.win(
      () => seam.finish(yard, s, done),
      (result) => {
        last = result
        sound.bell()
        waits.after(0.9, () => {
          sound.over(result.winner)
          title = fresh.from(result.full ? FULL : ENDING[result.winner])
          showCard(false)
          if (pilotKid) waits.after(3, playNext, "pilot")
        }, "finish")
      },
    )
  }
  let title = ""
  let built: PieceId | null = null

  /** A piece of the fort by itself, on what it stands on. */
  const pieceArt = (id: PieceId, size: number) => icon(size, (c, s) => {
    const p = PIECES.find((x) => x.id === id)
    const under = p?.on === undefined ? [] : p.on === "spire" ? ["tower", "spire"] : [p.on]
    const [x, y, round] = CLOSE[id]
    c.save()
    c.translate(s / 2, s / 2)
    c.scale(s / round, s / round)
    c.translate(-x, -y)
    if (id === "arch" || id === "berries") {
      drawWall(c, 13, 9, lightOf(0, false))
      drawFront(c, [id])
    } else drawFort(c, [...under, id], 0.4, 4, lightOf(0, false))
    c.restore()
  }, "piece-art")
  const lookArt = (shelf: Shelf, id: string, size: number) => icon(size, (c, s) => {
    c.save()
    if (id === "none") {
      c.globalAlpha = 0.5
      drawMark(c, "close", s, INK)
    } else if (shelf === "shape") {
      c.translate(s * 0.5, s * 0.93)
      c.scale(s / 23, s / 23)
      drawChild(c, id as ShapeId, "none", { ...REST, look: 1 })
    } else if (shelf === "hat") {
      c.translate(s * 0.5, s * 0.74)
      c.scale(s / 13, s / 13)
      drawHat(c, id as HatId, 0)
    } else {
      c.translate(s * 0.55, s * 0.5)
      c.scale(s / 15, s / 15)
      ballArt(c, id as BallId, 4.4)
    }
    c.restore()
  }, "swatch-art")
  const ballArt = (c: G, id: BallId, r: number) => {
    if (id === "comet") blob(c, "#8fd0f2", () => {
      c.moveTo(0, -r)
      c.lineTo(-r * 1.8, 0)
      c.lineTo(0, r)
      c.closePath()
    }, 0.4)
    if (id === "feather") for (const s of [-1, 1]) blob(c, "#dff0fb", () => c.ellipse(-r * 0.9, s * r * 0.8, r * 0.9, r * 0.36, s * 0.5, 0, 7), 0.4)
    blob(c, id === "berry" ? "#ffe3e6" : "#ffffff", () => c.arc(0, 0, r, 0, 7), 0.6)
    const dots = [[-0.4, -0.3], [0.4, 0.1], [-0.1, 0.5]] as const
    if (id === "berry") for (const [a, b] of dots) blob(c, "#d5324a", () => c.arc(a * r, b * r, r * 0.2, 0, 7), 0.3)
    if (id === "glitter") for (const [a, b] of dots) blob(c, "#e8b23c", () => c.rect(a * r - r * 0.12, b * r - r * 0.12, r * 0.24, r * 0.24), 0)
  }
  const faceArt = (id: RivalId, size: number) => icon(size, (c, s) => {
    c.translate(s / 2, s * 0.96)
    c.scale(s / 28, s / 28)
    drawRival(c, id, { ...REST, look: -1 })
  })
  const yardArt = (i: number, size: number) => icon(size, (c, s) => {
    const y = YARDS[i] as (typeof YARDS)[number]
    const v: View = { k: s / 60, x: -s * 0.12, y: s * 0.86, w: s, h: s }
    drawBehind(c, v, { yard: i, dusk: y.dusk, t: 0.6, wind: 4, through: 0.2, sled: false })
    c.fillStyle = lightOf(i, y.dusk).snow
    c.fillRect(0, s * 0.72, s, s)
  }, "yard-art")

  /** What a thing in the news looks like, and is called. */
  function newThing(key: string): HTMLElement | null {
    const [kind, a, b] = key.split(":") as [string, string?, string?]
    const show = (art: HTMLElement, name: string) => h("div", { class: "new-thing" }, art, h("span", { text: name }))
    if (kind === "yard") {
      const y = YARDS[Number(a)]
      return y ? show(yardArt(Number(a), 64), y.name) : null
    }
    if (kind === "trick") {
      const i = TRICKS.findIndex((t) => t.id === a)
      return i < 0 ? null : show(icon(64, (c, s) => drawBauble(c, i, a as string, s)), (TRICKS[i] as { name: string }).name)
    }
    if (kind === "look" && a && b) {
      const item = WARDROBE.find(a as Shelf, b)
      return item ? show(lookArt(a as Shelf, b, 64), item.name) : null
    }
    return null
  }
  let shownNews: readonly HTMLElement[] = []
  function showCard(still: boolean): void {
    if (!last) return
    const { winner, score, against } = last
    const choices = toBuild(seam.save)
    if (!still) {
      built = null
      // Yards first: where Play leads. What there is no room for waits for the next card.
      const order = ["yard", "trick", "look"]
      const list = [...seam.save.news].sort((a, b) => order.indexOf(a.split(":")[0] as string) - order.indexOf(b.split(":")[0] as string)).slice(0, choices.length > 0 ? 2 : 3)
      shownNews = list.map(newThing).filter((x): x is HTMLElement => x !== null)
      seam.told(list)
    }
    const next = playYard(seam.save)
    const build = choices.length > 0
      ? h("div", { class: "build" }, h("div", { class: "build-title" }, mark("brick", 20), h("span", { text: TITLES.build })), h("div", { class: "build-row" }, ...choices.map((id) => shell.button("piece", { quiet: true, on: () => {
        if (!seam.build(id)) return
        built = id
        sound.build()
        shell.again(() => showCard(true), "button.primary")
      } }, pieceArt(id, 60), h("span", { text: (PIECES.find((p) => p.id === id) as { name: string }).name })))))
      : built ? h("div", { class: "build done" }, h("div", { class: "build-title", text: TITLES.built }), pieceArt(built, 60)) : null
    const faces = (round?.rivals ?? []).map((r) => faceArt(r.kind.id, 34))
    const go = winsToGo(seam.save)
    shell.show(
      "result",
      resultCard(
        `round-card ${["", "won", "lost", "tied"][winner]}`,
        [
          cardTitle(title),
          h("div", { class: "count", label: `You ${score} of ${round?.setup.goal ?? score}, they ${against}`, attrs: { role: "img" } }, icon(38, (c, s) => {
            c.translate(s / 2, s * 0.96)
            c.scale(s / 24, s / 24)
            drawChild(c, shape(), hat(), { ...REST, look: 1 })
          }), h("b", { text: String(score) }), h("small", { text: `/${round?.setup.goal ?? score}` }), h("i", {}), h("b", { text: String(against) }), ...faces),
          shownNews.length > 0 ? h("div", { class: "news" }, ...shownNews) : null,
          build,
        ],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            next !== yard ? shell.button("secondary round", { label: "Play here again", on: () => start(yard) }, mark("again", 24)) : null,
            shell.button("primary", { on: () => start(playYard(seam.save)) }, h("span", { text: next === yard ? "Again!" : (YARDS[next] as { name: string }).name })),
          ),
          // How near the next yard is: a flag for each win still wanted.
          go > 0 && next === front(seam.save) ? h("div", { class: "to-go", label: `Wins to the next yard: ${go}`, attrs: { role: "img" } }, ...Array.from({ length: (YARDS[next] as { wins: number }).wins }, (_, i, wins = (YARDS[next] as { wins: number }).wins) => mark("win", 20, i < wins - go ? "#2f8f6b" : night() ? "#8c98b8" : "#a9b6cc"))) : null,
        ],
        still,
      ),
    )
    refreshOffer()
  }
  const refreshOffer = () => syncOffer(shell.el.querySelector(".card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openParcel() }, mark("parcel", 28, INK), h("span", { text: "Open a present" })))
  const openParcel = () => {
    sound.to("problem")
    return take(seam, () => seam.openParcel(), { back: () => {
      sound.to("shelf")
      refreshOffer()
    }, meant: showMoment })
  }
  function showMoment({ outcome, given: gift, secondsAdded }: ParcelAnswer): void {
    const good = outcome === "correct"
    if (good) sound.gift()
    sound.to("shelf")
    const art = gift ? lookArt(gift.shelf, gift.id, 130) : mark("parcel", 110)
    if (gift) seam.told([`look:${seam.key(gift)}`])
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? gift.name : good ? TITLES.open : TITLES.shut, sub: good ? null : TITLES.shutMore, art, secondsAdded, clock: () => mark("clock", 18), skip }), good ? 1.8 : 2.4, () => showCard(true))
  }

  function showYards(): void {
    sound.to("shelf")
    const s = seam.save
    const next = playYard(s)
    const cells = YARDS.map((y, i) => {
      const open = yardOpen(s, i)
      const wins = Math.min(y.wins, s.wins[i] ?? 0)
      return level(shell, { cls: "yard", open, chosen: open && i === next, label: open ? `${y.name}, ${s.wins[i] ?? 0} won` : `${y.name}, locked`, on: () => start(i) }, yardArt(i, 90), h("span", { class: "yard-name", text: open ? y.name : "" }), open ? h("span", { class: "flags" }, ...Array.from({ length: y.wins }, (_, k) => h("i", { class: k < wins ? "on" : "" }))) : mark("lock", 20))
    })
    shell.show("yards", topbar(TITLES.yards, close()), fill("", h("div", { class: "yards-grid" }, ...cells)))
  }
  function showTree(): void {
    sound.to("shelf")
    const s = seam.save
    const leaves = TRICKS.map((t, i) => ((s.tricks & trickBit(t.id)) !== 0 ? h("span", { class: "bauble", label: t.name, attrs: { role: "img" } }, icon(80, (c, z) => drawBauble(c, i, t.id, z), "leaf-art"), h("small", { text: t.name })) : null))
    shell.show("tree", topbar(TITLES.tree, close()), fill("on-tree", collection(leaves)))
  }
  const NEED: Readonly<Record<Measure, Mark>> = { wins: "win", hits: "ball", rounds: "round", tricks: "bauble", pieces: "brick" }
  let onShelf: Shelf = "shape"
  function showLooks(shelf: Shelf): void {
    sound.to("shelf")
    onShelf = shelf
    const wearing = seam.rack.wearing(shelf)
    const cells = seam.rack.shop(shelf).map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const what = (item.earn ? Object.keys(item.earn)[0] : "wins") as Measure
      return lookCard(shell, { name: item.name, art: lookArt(shelf, item.id, 104), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal: item.earn && !e.have ? { art: mark(NEED[what], 18), have, need, what } : null, price: e.price, action: e.action, format, words: { on: "on now", wear: "put it on" }, take: () => void takeLook(shelf, item, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    const shelves = tabs<Shelf>(shell, "", [{ id: "shape", label: "Snow creatures", content: [mark("shape", 24)] }, { id: "hat", label: "Hats", content: [mark("hat", 24)] }, { id: "ball", label: "Snowballs", content: [mark("ball", 24)] }], shelf, showLooks)
    shell.show("looks", topbar(shelves, close()), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: "look-grid" }, ...cells)))
  }
  async function takeLook(shelf: Shelf, item: Look, action: "wear" | "buy" | null): Promise<void> {
    const got = action === "wear" ? seam.rack.wear(shelf, item.id) : action === "buy" && (await seam.rack.buy(shelf, item.id)) === "bought"
    if (arcade.over || shell.name !== "looks") return
    if (got) sound.build()
    shell.again(() => showLooks(shelf), ".look.chosen")
  }
  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([{ art: mark("ball", 26), text: visit.hits === 1 ? "Hit" : "Hits", n: visit.hits }, { art: mark("win", 26), text: visit.wins === 1 ? "Win" : "Wins", n: visit.wins }, { art: mark("brick", 26), text: "Built", n: visit.pieces }, { art: mark("round", 26), text: visit.rounds === 1 ? "Round" : "Rounds", n: visit.rounds }], format)
    shell.show("end", resultCard("end-card", [cardTitle(TITLES.end), ...rows], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  listen(arcade, shell.canvas, (act) => {
    if (shell.name === "home") {
      if (act.kind === "press") playNext()
      return
    }
    const s = round
    if (!s || shell.name !== "play" || shell.sheetOpen || s.over !== null || pilot) return
    if (act.kind === "press") {
      keys = null
      const p = toYard(view, act.x, act.y)
      // The other thumb may duck; it may not steal an aim.
      if (pull?.how === "aim" && !isOwn(p)) return
      pull = { id: act.id, how: isOwn(p) ? "duck" : "aim", aim: null, x: act.x, y: act.y, x0: act.x, y0: act.y, size: 1, push: null }
      if (pull.how === "duck") {
        s.duck()
        sound.duck()
      } else {
        s.pack()
        sound.pack(1)
      }
      return
    }
    if (!pull || !("id" in act) || act.id !== pull.id) return
    if (act.kind === "move") {
      pull.x = act.x
      pull.y = act.y
      const far = Math.hypot(act.dx, act.dy)
      if (pull.how === "duck") {
        if (far <= TAP_PX) return
        // It was the start of a throw: up again.
        pull.how = "aim"
        s.pack()
      }
      // Back where it began: no aim; let go there and it is a tap.
      if (far > TAP_PX) pull.push ??= isPush(act.dx, act.dy)
      pull.aim = far > TAP_PX ? fromPull(act.dx, act.dy, pullFor(frame.w, frame.h), pull.push ?? false) : null
    } else if (act.kind === "release") {
      const was = pull
      pull = null
      if (was.how === "duck") return
      const far = Math.hypot(act.dx, act.dy)
      if (far > TAP_PX) s.hurl(given(s, fromPull(act.dx, act.dy, pullFor(frame.w, frame.h), was.push ?? isPush(act.dx, act.dy))))
      // A tap near somebody is a tap on them.
      else s.toss(toYard(view, act.x, act.y), Math.max(GIVE.tap, 22 / view.k))
    } else if (act.kind === "cancel") {
      pull = null
      s.drop()
    }
  }, { capture: true })
  /** What is let go is what the dots showed: an aim that passes by somebody goes to them. */
  const given = (s: Scuffle, v: V, give: number = GIVE.pull): V => s.bend(v, give)
  function keyLift(): void {
    if (!keys?.down) return
    keys.down = false
    const s = round
    if (!s || shell.name !== "play" || shell.sheetOpen || s.over !== null) return
    s.hurl(given(s, keyThrow(s, keys), GIVE.keys))
  }
  window.addEventListener("keyup", (event) => {
    if (meaning(event.key) === "go") keyLift()
    if (["c", "x"].includes(event.key.toLowerCase())) keyDuck = false
  })
  // A key held as the host stops the game is let go of there: nothing flies when it comes back.
  arcade.on("pause", () => {
    if (keys) keys.down = false
    keyDuck = false
    round?.drop()
  })
  shell.keys({
    playing: () => shell.name === "play",
    play: (event) => {
      const s = round
      if (!s || s.over !== null || pilot) return false
      if (["c", "x"].includes(event.key.toLowerCase())) {
        if (keys) keys.down = false
        keyDuck = true
        s.duck()
        sound.duck()
        return true
      }
      const what = meaning(event.key)
      if (what === null || what === "back") return false
      // The first key shows where a throw would go, before anything is thrown.
      if (!keys) {
        keys = { at: keyStand(s), up: 0, down: false }
        if (what !== "go") return true
      }
      if (what === "go") {
        keys.down = true
        s.pack()
        sound.pack(1)
        return true
      }
      // Left and right go from wall to wall, a press each; up and down a little higher or lower.
      if (what === "right" || what === "left") {
        if (!event.repeat) Object.assign(keys, { at: Math.max(0, Math.min(2, keys.at + (what === "right" ? 1 : -1))), up: 0 })
      } else keys.up = Math.max(-40, Math.min(40, keys.up + (what === "up" ? 2 : -2)))
      return true
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered || shell.name === "result") showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "yards") showYards()
    else if (shell.name === "tree") showTree()
    else if (shell.name === "looks") showLooks(onShelf)
    else if (shell.name === "result") showCard(true)
  }
  let scheme = arcade.settings.scheme
  wireHost(arcade, seam, {
    settings: () => {
      if (scheme !== arcade.settings.scheme) redraw()
      scheme = arcade.settings.scheme
      resize()
    },
    wallet: () => {
      if (shell.name === "looks") showLooks(onShelf)
    },
    problems: refreshOffer,
    timeUp: () => {
      waits.cancel()
      // A round cut short still counts for every hit in it.
      if (round) seam.leave(round)
      pull = null
      keys = null
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the stills: what is drawn to be touched, and ways to far places. */
  let whole = false
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => {
      if (shell.name !== "play" || !round) return null
      const half = Math.max(22, view.k * 8)
      if (whole && scene) {
        // The fort, all of it, as if all of it stood: not to be touched, but in the frame.
        const f = fortAt(scene)
        return [{ name: "the fort", x: px(f.x + FORT.left * f.k), y: py(f.y + FORT.top * f.k), w: (FORT.right - FORT.left) * f.k * view.k, h: FORT.top * f.k * view.k }]
      }
      return [{ name: "your wall", x: Math.max(0, px(-4)), y: py(OWN.up), w: px(OWN.right) - Math.max(0, px(-4)), h: OWN.up * view.k }, ...round.rivals.map((r) => ({ name: r.kind.name, x: px(SPOTS[r.spot].x) - half, y: py(SPOTS[r.spot].y + r.kind.tall) - half, w: half * 2, h: half * 2 }))]
    },
    start,
    /** Whether `touch` tells of the fort instead. */
    fort: (on: boolean) => {
      whole = on
    },
    /** Hits enough, and the bell. */
    win: () => {
      const s = round
      if (!s || s.over !== null) return
      s.score = s.setup.goal
      happened(s.step(), s)
    },
    view: () => view,
    /** The lesson that is up, if one is. */
    hint: () => hint?.what ?? null,
    round: () => round,
    /** Three friends of your choosing, from the lawn to the hilltop, and one hit wanted on each side: the fullest the yard gets. */
    crowd: (kinds: readonly [RivalId, RivalId, RivalId]) => {
      if (!scene) return
      scene = { ...scene, rivals: kinds.map((kind, spot) => ({ kind, spot: spot as 0 | 1 | 2 })) }
      round = new Scuffle(scene)
      round.score = round.against = scene.goal - 1
      scored()
    },
    /** The card that is up, with this ending and these words. */
    card: (winner: Result["winner"], words: string) => {
      if (!last || shell.name !== "result") return
      last = { ...last, winner }
      title = words
      showCard(true)
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[snowscuffle] could not load the save", error),
  )
}
