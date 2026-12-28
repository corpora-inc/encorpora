// Tictoad: the screens, and the parts wired together.
//
// Title (Play, Ponds, Pebbles, Looks) → a game → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease, Particles, Spring, Squash } from "../../../../parts/fx/index.ts"
import { Grace, listen, meaning, type Way } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { cardActions, cardTitle, clockText, closeButton, collection, endRows, fill, fitWordmark, h, homeFoot, howTo, icon, level, lookCard, menuSheet, momentCard, playButton, playRooms, points, type Rect, resultCard, type Rooms, Shell, syncOffer, tabs, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { type Board, cellAt, placeOf } from "../core/board.ts"
import { factsOf } from "../core/facts.ts"
import { GUESTS, guestsAt, type GuestId } from "../core/guests.ts"
import { PEBBLES, pebbleBit } from "../core/pebbles.ts"
import { childMove, FLIES, MOON, MOTHS, POND_COUNT, pondAt, PondGame } from "../core/ponds.ts"
import { adviser, CHILDREN, hintFor } from "../core/toad.ts"
import { fliesAt, lostTo, mothsAt, pebbleCount, playPond, pondOpen, totalFlies } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { type BloomId, drawBloom, drawDragonfly, drawEyesOn, drawGuest, drawHand, drawHat, drawLantern, drawMark, drawMoth, drawPad, drawPebble, drawReeds, drawShade, drawSnail, drawToad, drawTongue, drawWater, eyesOf, type HatId, INK, LOOKS, type Mark, type Mood, mouthOf, type PondLook } from "./art.ts"
import { type BasketAnswer, type Look, type Result, Seam, type Shelf } from "./seam.ts"
import { Sound } from "./sound.ts"
import { lessonFor, paintBoard, paintLesson } from "./lesson.ts"
import { LEAST, type Spot, Table } from "./table.ts"
import { CARDS, factText, HELLO, type Moment, TITLES, VOICES, WORDS } from "./words.ts"

type Screen = "home" | "ponds" | "pebbles" | "looks" | "play" | "result" | "moment" | "end"

/** Seconds the tongue takes to the pad, and back. */
const OUT = 0.2
/** With reduced motion it does not travel: it is there, and stays to be seen. */
const OUT_STILL = 0.55
/** A bright toad hides what it wants after this many seconds. */
const TELLS = 2.6
/** From this level on a toad is bright. */
const BRIGHT = 6
const BACK = 0.16
/** Bits of `save.seen` from here: the toad at each pond has said its hello. */
const HELLO_BIT = 1

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A pond, a toad, and lily pads in rows", first: "home", pages: ["ponds", "pebbles", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("tictoad needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const dark = () => arcade.settings.scheme === "dark"
  const ink = () => (dark() ? "#f5f1dc" : INK)
  const calm = () => arcade.settings.reducedMotion
  const mark = (name: Mark, size = 24, color = ink()) => icon(size, (c, s) => drawMark(c, name, s, color))
  const lantern = (n: number, moths: number, w: number, hh: number, half = false) => {
    // Not `icon`: that is a square, and would hang out of whatever holds it.
    const el = h("canvas", { class: "lantern", attrs: { width: String(w * 2), height: String(hh * 2), "aria-hidden": "true" } })
    const c = el.getContext("2d")
    if (c) {
      c.scale(2, 2)
      drawLantern(c, w, hh, n, half, moths, "#ffb703", dark() ? "#5b6f68" : "#b9c4a8", ink())
    }
    return h("span", { class: "lantern-box", label: `${n} of ${FLIES} fireflies${moths > 0 ? `, ${moths} of ${MOTHS} silver moths` : ""}`, attrs: { role: "img" } }, el)
  }
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const fresh = new Fresh(60)
  /** For tools/layout.ts: every line the longest there is, so that no screen fits by luck. */
  let wordy = false
  const longest = (list: readonly string[]) => list.reduce((a, b) => (b.length > a.length ? b : a), "")
  const oneOf = (list: readonly string[]) => (wordy ? longest(list) : fresh.from(list))

  // ─── The world ─────────────────────────────────────────────────────────────

  let match: PondGame | null = null
  let table = new Table(pondAt(0).rules)
  let rooms: Rooms = titleRooms(390, 844, { top: 0, right: 0, bottom: 0, left: 0 })
  let frame = { w: 390, h: 844 }
  let toad = { x: 0, y: 0, r: 60 }
  let time = 0
  let focus = 4
  /** Presses before this are ones already on their way. */
  let deaf = 0
  /** A pad pressed while the toad's tongue was still out: played as it lands. */
  const early = new Grace<string>(0.4)
  /** Seconds since the last move, on the child's turn. */
  let idle = 0
  type Tongue = { readonly cell: number; t: number; /** The board till it lands. */ readonly before: Board }
  let tongue: Tongue | null = null
  /** On its way home, with nothing on it: the child may already play. */
  let tongueBack: Tongue | null = null
  let mood: Mood = "calm"
  /** The toad does not think before this. */
  let wakes = 0
  /** Winning rows, and how much of them is drawn. */
  let rows: { readonly lines: readonly (readonly number[])[]; /** Of whole boards, not pads. */ readonly boards: boolean; t: number; told: number } | null = null
  /** The picture of a new rule, while it is up. */
  let lesson: ((dt: number) => void) | null = null
  /** A somersault: 0 to 1. With reduced motion a headstand, held for so many seconds. */
  let spin = 1
  let stand = 0
  /** The toad on a card that has learned its trick: painted by the loop while it turns. */
  let onCard: { readonly paint: (spin: number, stand: boolean) => void; spin: number; stand: number } | null = null
  let hints = 0
  /** Something that has just sunk. */
  let sunk: { readonly cell: number; readonly side: 1 | 2; t: number } | null = null
  let looking: { readonly x: number; readonly y: number } | null = null

  const gaze = { x: new Spring(0, 90, 0.8), y: new Spring(0, 90, 0.8) }
  const hop = new Squash(260, 0.35)
  const lean = new Spring(0, 70, 0.7)
  const lens = new Spring(0, 260, 0.75)
  const pads = Array.from({ length: 81 }, () => ({ squash: new Squash(380, 0.32), grow: 0, /** A blossom on its way down to the pad: 1 to 0. */ drop: 0 }))
  const spray = new Particles(
    {
      drop: {
        colors: ["#eafcff", "#bfeef2", "#ffffff"],
        gravity: 620,
        drag: { x: 0.6, y: 0 },
        draw: (c, b) => {
          c.beginPath()
          c.arc(0, 0, b.r, 0, Math.PI * 2)
          c.fillStyle = b.color
          c.fill()
        },
      },
      petal: {
        colors: ["#ffd1e0", "#fff0b8", "#ffb3cd"],
        gravity: 120,
        drag: { x: 0.9, y: 0.7 },
        draw: (c, b) => {
          c.rotate(b.turn)
          c.beginPath()
          c.ellipse(0, 0, b.r * 1.7, b.r * 0.8, 0, 0, Math.PI * 2)
          c.fillStyle = b.color
          c.fill()
        },
      },
    },
    160,
  )

  /** Where Play goes: the game left in the middle, or the next. */
  const onward = () => (seam.save.left[0]?.pond === seam.save.pond ? seam.save.pond : playPond(seam.save))
  const pond = () => match?.pond ?? onward()
  const look = (): PondLook => LOOKS[pond()] as PondLook
  const bloom = () => seam.rack.wearing("bloom") as BloomId
  const splash = (x: number, y: number, r: number, kind: "drop" | "petal" = "drop", n = 9) => {
    for (let k = spray.many(n, 3); k > 0; k--) spray.add(kind, x + (Math.random() - 0.5) * r, y, (Math.random() - 0.5) * r * 5, -r * (1.6 + Math.random() * 3), 0.6 + Math.random() * 0.3, r * (0.05 + Math.random() * 0.06))
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    drawWater(g, frame.w, frame.h, look(), calm() ? 3 : time, dark())
    drawVisitor()
    if (match) drawBoard(match)
    else drawTitle()
    drawSitter()
    const out = tongue ?? tongueBack
    if (out && match) {
      const spot = table.at(out.cell, true)
      const share = calm() ? 1 : out === tongue ? ease.out(Math.min(1, out.t / OUT)) : 1 - ease.inOut(Math.min(1, out.t / BACK))
      const from = { x: toad.x, y: toad.y + toad.r * mouthOf(pond()) }
      const x = from.x + (spot.x - from.x) * share
      const y = from.y + (spot.y - from.y) * share
      drawTongue(g, from.x, from.y, x, y, toad.r)
      if (out === tongue) {
        g.save()
        g.translate(x, y)
        drawSnail(g, spot.s * 0.3, time)
        g.restore()
      }
    }
    drawTell()
    spray.draw(g)
    drawPointer()
  }

  /** Whoever is passing: the newest first, then by turns, behind the pads. */
  function drawVisitor(): void {
    const all = guestsAt(seam.save.games)
    if (all.length === 0) return
    const n = Math.floor(time / 13)
    const id = all[(all.length - 1 + n * 5) % all.length] as GuestId
    const r = Math.max(24, Math.min(46, frame.w * 0.07))
    const share = calm() ? 0.86 : (time % 13) / 11
    if (share > 1) return
    // Never behind the pond's name and how many make a row: it comes out of the mist beside them, or passes under them.
    const beside = match !== null && rooms.wide
    const from = beside ? rooms.area.x + r * 0.6 : -r * 1.4
    const x = from + (frame.w + r * 1.4 - from) * share
    const top = match && !beside ? rooms.bar.y + rooms.bar.h + r * 1.2 : frame.h * 0.16
    g.save()
    if (beside) g.globalAlpha = Math.max(0, Math.min(1, (x - from) / (r * 2)))
    g.translate(x, top + frame.h * 0.6 * ((n * 0.618) % 1) + (calm() ? 0 : Math.sin(time * 1.7) * 5))
    drawGuest(g, id, r, calm() ? 0 : time)
    g.restore()
  }

  /** The toad: it breathes, blinks, leans to what it wants, and has its own habit. */
  function drawSitter(): void {
    const who = pond()
    const t = calm() ? 0 : time
    const doze = who === 0 && mood === "calm" && t % 11 > 8
    const blink = !calm() && (doze || time % 3.7 < 0.13 || time % 9.1 < 0.12)
    g.save()
    g.translate(toad.x, toad.y)
    // Dollop nods, Skitter jigs, Glub bobs, Thistle bristles, Moonwart sways.
    if (who === 0 && doze) g.rotate(Math.sin(t * 1.5) * 0.05)
    if (who === 1) g.translate(0, -Math.max(0, Math.sin(t * 7)) * toad.r * 0.05)
    if (who === 2) g.translate(0, Math.sin(t * 1.6) * toad.r * 0.05)
    if (who === 5 && t % 6 < 0.5) g.translate(Math.sin(t * 50) * toad.r * 0.02, 0)
    if (who === 7) g.rotate(Math.sin(t * 0.8) * 0.05)
    g.rotate(lean.value)
    // Its shadow stays on the ground while it is over.
    const over = spin < 1 || stand > 0
    if (over) drawShade(g, who, toad.r)
    tumble(g, who, toad.r, spin, stand > 0)
    g.scale(hop.x, hop.y)
    const breath = calm() ? 0.5 : 0.5 + 0.5 * Math.sin(time * (mood === "think" ? 5 : who === 3 || who === 4 ? 1.2 : 2.1))
    drawToad(g, who, toad.r, { gazeX: gaze.x.value, gazeY: gaze.y.value, lids: blink ? 0 : 1, mood, breath, tongue: tongue !== null || tongueBack !== null, aloft: over }, seam.rack.wearing("hat") as HatId)
    g.restore()
  }

  /** The trick a full lantern teaches: over in the air, or, with reduced motion, standing on its head. */
  function tumble(c: CanvasRenderingContext2D, who: number, r: number, turn: number, still: boolean): void {
    if (still) {
      const { top } = eyesOf(who)
      c.translate(0, -r * top * 0.94)
      c.rotate(Math.PI)
    } else if (turn < 1 && rooms.wide) {
      // Under its bubble there is no room to jump: over about its own middle.
      const middle = (r * eyesOf(who).top) / 2.4
      c.translate(0, -middle)
      c.rotate(ease.inOut(turn) * Math.PI * 2 * (who % 2 === 0 ? 1 : -1))
      c.translate(0, middle)
    } else if (turn < 1) {
      c.translate(0, -r * (0.6 + Math.sin(turn * Math.PI) * 0.9))
      c.rotate(ease.inOut(turn) * Math.PI * 2 * (who % 2 === 0 ? 1 : -1))
      c.translate(0, r * 0.6)
    }
  }
  function doTrick(): void {
    if (calm()) stand = 1.4
    else if (spin >= 1) spin = 0
  }

  /**
   * The pads the toad wants, on the child's turn: where it could finish a row
   * next. A sleepy toad cannot take its eyes off them; a bright one looks, and
   * then looks away, so watching is worth more than waiting.
   */
  function wants(): readonly number[] {
    if (!match || match.board.winner !== 0 || match.board.turn !== 1 || tongue || idle < 0.35) return []
    if (match.level >= BRIGHT && idle > TELLS) return []
    const b = match.board
    return b.threats(2).filter((c) => b.can(c))
  }
  /** Bubbles run from the toad to the pad, and its eyes shine in the water there. */
  function drawTell(): void {
    for (const cell of wants()) {
      const at = table.at(cell)
      const t = calm() ? 1 : Math.min(1, (idle - 0.35) / 0.5)
      const [fx, fy] = [toad.x, toad.y - toad.r]
      if (t < 1)
        for (let i = 0; i < 6; i++) {
          const k = t - i * 0.07
          if (k <= 0) continue
          g.beginPath()
          g.arc(fx + (at.x - fx) * k, fy + (at.y - fy) * k, 6 - i * 0.7, 0, Math.PI * 2)
          g.fillStyle = "rgba(255, 233, 163, 0.85)"
          g.fill()
        }
      else {
        g.save()
        g.translate(at.x, at.y + at.s * (cell === match?.board.fly ? 0.3 : 0.05))
        drawEyesOn(g, Math.max(36, at.s), !calm() && time % 2.9 < 0.12 ? 0.1 : 1)
        g.restore()
      }
    }
  }

  function drawTitle(): void {
    // Three pads before the toad, and a row that makes itself.
    const { area } = rooms
    const s = Math.min(area.w / 3.3, area.h * 0.42, 150)
    const beat = calm() ? 3.5 : (time % 6) / 1.1
    for (let i = 0; i < 3; i++) {
      g.save()
      g.translate(area.x + area.w / 2 + (i - 1) * s * 1.06, area.y + area.h - s * 0.52 + (calm() ? 0 : Math.sin(time * 1.3 + i) * 3))
      drawPad(g, s * 0.44, look(), i * 1.9 + 0.6, 0)
      const open = Math.max(0, Math.min(1, (beat - i - 0.3) * 3)) * Math.max(0, Math.min(1, (5.2 - beat) * 3))
      if (open > 0.02) drawBloom(g, bloom(), s * 0.34 * ease.over(open), open)
      g.restore()
    }
  }

  /** What the pads show: the board, but not what is still on the toad's tongue. */
  const onShow = (m: PondGame): Board => tongue?.before ?? m.board
  function drawCell(m: PondGame, cell: number, flat: boolean): void {
    const b = onShow(m)
    const { x, y, s } = table.at(cell, flat)
    const what = b.cells[cell]
    const pad = pads[cell] as (typeof pads)[number]
    const p = placeOf(m.board.rules, cell)
    g.save()
    g.translate(x, y + (calm() ? 0 : Math.sin(time * 1.4 + p.x * 1.1 + p.y * 0.7) * s * 0.018))
    if (what === 3) {
      drawReeds(g, s * 0.42, calm() ? 0 : time)
      g.restore()
      return
    }
    g.scale(pad.squash.x, pad.squash.y)
    const mine = b.turn === 1 && tongue === null && b.can(cell)
    drawPad(g, s * 0.45, look(), p.x * 2.1 + p.y * 1.3, mine ? 0.65 + (calm() ? 0 : 0.25 * Math.sin(time * 3)) : 0)
    if (what === 2 && cell === b.last && b.winner === 0) {
      // Where the toad has just been, for a child who looked away.
      for (const [color, wide] of [[INK, 0.1], ["#f3d4ff", 0.055]] as const) {
        g.beginPath()
        g.arc(0, 0, s * 0.455, 0, Math.PI * 2)
        g.strokeStyle = color
        g.lineWidth = Math.max(3, s * wide)
        g.stroke()
      }
    }
    // What sinks next leans and fades: it can be seen before it happens.
    const going = b.winner === 0 && (cell === b.sinking(1) || cell === b.sinking(2))
    if (going) {
      g.globalAlpha *= 0.5
      g.translate(0, s * 0.07)
      g.rotate(0.25)
    }
    if (what === 1) {
      g.save()
      g.translate(0, -s * 0.5 * pad.drop)
      drawBloom(g, bloom(), s * 0.38 * ease.over(pad.grow) * (1 + 0.3 * pad.drop), pad.grow)
      g.restore()
    }
    else if (what === 2) drawSnail(g, s * 0.32 * ease.over(pad.grow), calm() ? 0 : time)
    if (sunk?.cell === cell && what === 0) {
      g.globalAlpha *= 1 - sunk.t
      g.translate(0, s * 0.3 * sunk.t)
      if (sunk.side === 1) drawBloom(g, bloom(), s * 0.38 * (1 - sunk.t), 1)
      else drawSnail(g, s * 0.32 * (1 - sunk.t), 0)
    }
    if (cell === b.fly) {
      if (!calm()) g.translate(Math.sin(time * 2.3) * s * 0.05, Math.cos(time * 1.9) * s * 0.06)
      drawDragonfly(g, s * 0.36, time, calm())
    }
    if (cell === focus && b.turn === 1 && document.documentElement.hasAttribute("data-keys")) {
      g.beginPath()
      g.arc(0, 0, s * 0.485, 0, Math.PI * 2)
      g.strokeStyle = "#ffffff"
      g.lineWidth = 5
      g.stroke()
      g.strokeStyle = INK
      g.lineWidth = 2
      g.stroke()
    }
    g.restore()
  }

  function drawBoard(m: PondGame): void {
    const b = onShow(m)
    if (!b.rules.nine) for (let i = 0; i < b.cells.length; i++) drawCell(m, i, true)
    else {
      for (let k = 0; k < 9; k++) {
        const r = table.board(k)
        const whose = b.boards[k]
        const open = b.winner === 0 && whose === 0 && (b.target < 0 || b.target === k)
        g.beginPath()
        g.roundRect(r.x + r.w * 0.02, r.y + r.w * 0.02, r.w * 0.96, r.w * 0.96, r.w * 0.16)
        g.fillStyle = open ? "rgba(255, 255, 235, 0.3)" : "rgba(0, 20, 30, 0.22)"
        g.fill()
        if (open) {
          g.strokeStyle = "#fff8d6"
          g.lineWidth = 3
          g.stroke()
        }
        g.save()
        if (whose !== 0) g.globalAlpha = 0.35
        for (let c = 0; c < 9; c++) drawCell(m, k * 9 + c, true)
        g.restore()
        if (whose === 1 || whose === 2) {
          g.save()
          g.translate(r.x + r.w / 2, r.y + r.h / 2)
          if (whose === 1) drawBloom(g, bloom(), r.w * 0.42, 1)
          else drawSnail(g, r.w * 0.36, calm() ? 0 : time)
          g.restore()
        }
      }
      if (table.lens >= 0) {
        const r = table.lensRect()
        const from = table.board(table.lens)
        const t = Math.max(0, lens.value)
        const at = { x: from.x + (r.x - from.x) * t, y: from.y + (r.y - from.y) * t, w: from.w + (r.w - from.w) * t }
        g.fillStyle = "rgba(0, 20, 30, 0.45)"
        g.fillRect(0, 0, frame.w, frame.h)
        g.save()
        g.translate(at.x, at.y)
        g.scale(at.w / r.w, at.w / r.w)
        g.translate(-r.x, -r.y)
        g.beginPath()
        g.roundRect(r.x, r.y, r.w, r.h, r.w * 0.1)
        g.fillStyle = look().water
        g.fill()
        g.strokeStyle = "#fff8d6"
        g.lineWidth = 4
        g.stroke()
        for (let c = 0; c < 9; c++) drawCell(m, table.lens * 9 + c, false)
        g.restore()
      }
    }
    if (!rows) return
    for (const line of rows.lines) drawRow(line, Math.min(1, rows.t / 0.5), b.winner)
    // The stem runs under what it joins.
    for (const cell of new Set(rows.lines.flat())) {
      const { x, y, s } = rowAt(cell)
      const { squash } = pads[cell] as (typeof pads)[number]
      g.save()
      g.translate(x, y)
      g.scale(squash.x, squash.y)
      if (b.winner === 1) drawBloom(g, bloom(), s * 0.38, 1)
      else drawSnail(g, s * 0.32, calm() ? 0 : time)
      g.restore()
    }
  }
  /** A pad of the row that won; or a whole board, where the row is of boards. */
  const rowAt = (i: number): Spot => {
    if (!rows?.boards) return table.at(i, true)
    const r = table.board(i)
    return { x: r.x + r.w / 2, y: r.y + r.h / 2, s: r.w }
  }
  /** The row that won: a stem through its pads. */
  function drawRow(line: readonly number[], share: number, winner: number): void {
    const a = rowAt(line[0] as number)
    const z = rowAt(line.at(-1) as number)
    const [dx, dy] = [z.x - a.x, z.y - a.y]
    const long = Math.hypot(dx, dy) || 1
    const [ux, uy] = [(dx / long) * a.s * 0.34, (dy / long) * a.s * 0.34]
    g.lineCap = "round"
    for (const [color, wide] of [[INK, 0.17], [winner === 1 ? "#ffe45c" : "#d9b8f5", 0.1]] as const) {
      g.beginPath()
      g.moveTo(a.x - ux, a.y - uy)
      g.lineTo(a.x - ux + (dx + ux * 2) * share, a.y - uy + (dy + uy * 2) * share)
      g.strokeStyle = color
      g.lineWidth = a.s * wide
      g.stroke()
    }
  }

  /**
   * Whether the hand shows a pad now. It teaches the first game; after that it
   * comes only for a child who keeps losing here, after a long think, twice in a
   * game, and shows a pad that is sound and not the answer.
   */
  function shown(): number {
    if (!match || match.board.turn !== 1 || match.board.winner !== 0 || tongue || shell.name !== "play" || shell.sheetOpen) return -1
    if (hint?.board === match.board) return hint.cell ?? -1
    const s = seam.save
    const first = s.games === 0
    if (!first && (hints >= 2 || lostTo(s, match.pond) < 2)) return -1
    if (idle < (first ? (match.board.count < 2 ? 0.9 : 3) : 9)) return -1
    hint = { board: match.board, cell: hintFor(match.board, first) }
    if (hint.cell !== null) hints += 1
    return hint.cell ?? -1
  }
  let hint: { readonly board: Board; readonly cell: number | null } | null = null
  function drawPointer(): void {
    const cell = shown()
    if (cell < 0) return
    const board = match?.board.rules.nine ? Math.floor(cell / 9) : -1
    // Where a board is chosen first, the hand shows the board.
    const r = board >= 0 && table.tight && table.lens !== board ? table.board(board) : null
    const at = r ? { x: r.x + r.w / 2, y: r.y + r.h / 2, s: r.w * 0.6 } : table.at(cell)
    const s = Math.max(40, Math.min(78, at.s * 0.8))
    g.save()
    g.translate(at.x, at.y + (calm() ? 0 : Math.abs(Math.sin(time * 3.4)) * s * 0.28))
    drawHand(g, s)
    g.restore()
  }

  // ─── A turn ────────────────────────────────────────────────────────────────

  const bubble = h("div", { class: "bubble", attrs: { "aria-live": "polite" } })
  function say(line: string): void {
    bubble.textContent = line
    bubble.className = "bubble on"
  }
  /** The toad's own way of saying it, or one they all have. */
  const lines = (moment: Moment): readonly string[] => [...WORDS[moment], ...(moment === "won" || moment === "lost" ? (VOICES[pond()]?.[moment] ?? []) : moment.startsWith("start") ? (VOICES[pond()]?.start ?? []) : [])]
  const speak = (moment: Moment) => say(oneOf(lines(moment)))
  const up = (cell: number) => {
    const at = table.at(cell, true)
    return { up: 1 - (at.y - table.box.y) / table.box.h, pan: ((at.x - table.box.x) / table.box.w - 0.5) * 0.7 }
  }

  /** Something has landed on a pad. */
  function settles(cell: number, side: 1 | 2): void {
    const at = table.at(cell, side === 2)
    pads[cell]?.squash.hit(0.34)
    splash(at.x, at.y + at.s * 0.3, at.s * 0.5)
  }
  /** The board has changed by a move of `side`: seen, heard and kept, now. */
  function moved(m: PondGame, cell: number, side: 1 | 2, sinks: number): void {
    const b = m.board
    const pad = pads[cell] as (typeof pads)[number]
    pad.grow = calm() ? 1 : 0.3
    if (side === 1 && !calm()) {
      // The pad rises to meet the blossom in the same frame, and takes its weight a moment later (`settles`).
      pad.drop = 1
      pad.squash.hit(-0.16)
    } else settles(cell, side)
    const { up: high, pan } = up(cell)
    if (side === 1) sound.place(high, pan)
    else sound.snail(high, pan)
    if (sinks >= 0) {
      sunk = { cell: sinks, side, t: 0 }
      sound.sink()
    }
    idle = 0
    const filled = b.count / Math.max(6, b.rules.nine ? 45 : b.rules.sinks ? 14 : b.cells.length)
    sound.feel(Math.min(1, filled), b.threats(1).length + b.threats(2).length > 0)
    if (b.winner !== 0) {
      finish(m)
      return
    }
    seam.keep(m)
    if (b.count === 2 && b.fly >= 0) {
      // The dragonfly has come.
      sound.fly()
      pads[b.fly]?.squash.hit(0.3)
    }
  }

  function press(cell: number): void {
    const m = match
    if (!m || shell.sheetOpen || m.board.winner !== 0) return
    if (m.board.turn !== 1 || tongue || time < deaf || !m.board.can(cell)) {
      // Not now, or not there: the pad dips, and nothing is taken.
      pads[cell]?.squash.hit(0.12)
      if (m.board.turn === 1 && !tongue && !m.board.can(cell)) sound.no()
      // The toad's move can be seen by now, so this is an answer to it.
      if (m.board.turn === 1 && tongue && m.board.can(cell)) {
        early.clear()
        early.press(String(cell))
      }
      return
    }
    const wanted = m.board.finishes(cell, 2)
    const again = cell === m.board.fly
    const sinks = m.board.sinking(1)
    m.match.play(cell)
    focus = cell
    moved(m, cell, 1, sinks)
    if (m.board.winner !== 0) return
    if (again) {
      sound.fly()
      speak("again")
      mood = "gasp"
      childsTurn(m)
      return
    }
    if (wanted && m.board.threats(2).length === 0) {
      speak("blocked")
      mood = "gasp"
      hop.hit(0.12)
    }
    toadsTurn(m, wanted ? 0.5 : 0)
  }

  function childsTurn(m: PondGame): void {
    idle = 0
    const b = m.board
    if (table.tight) openLens(b.target)
    if (b.target >= 0 && !b.can(focus)) focus = b.target * 9 + 4
    if (pilot) waits.after(0.7, () => pilot(m), "pilot")
    const next = b.legal().find((cell) => early.has(String(cell)))
    early.clear()
    if (next !== undefined) press(next)
  }
  function openLens(board: number): void {
    if (table.lens === board) return
    table.lens = board
    if (calm()) lens.jump(board >= 0 ? 1 : 0)
    else {
      lens.jump(0)
      lens.goal = board >= 0 ? 1 : 0
    }
    // What was pressed for the picture before is not meant for this one.
    if (board >= 0) deaf = time + 0.35
  }

  /** It looks about while it thinks (`tick` in the loop), and its tongue sets the snail down. `late`: a moment first. */
  function toadsTurn(m: PondGame, late = 0): void {
    if (table.tight) openLens(-1)
    wakes = time + late
    const legal = m.board.legal()
    const glance = (k: number) => {
      looking = table.at(legal[(m.seed + k * 5 + m.board.count * 7) % legal.length] as number, true)
    }
    waits.after(late, () => {
      // One that has been seen through stays wide-eyed: it has lost its thread, and it shows.
      mood = m.board.startled > 0 ? "gasp" : "think"
      glance(1)
    }, "glance1")
    waits.after(late + 0.3, () => glance(2), "glance2")
  }
  /** Its mind is made up: the match has the move, and the pads show it when the tongue lands. */
  function reaches(m: PondGame, before: Board, cell: number): void {
    waits.cancel("glance2")
    looking = table.at(cell, true)
    hop.hit(-0.14)
    tongue = { cell, t: 0, before }
    seam.keep(m)
  }
  function lands(m: PondGame, { cell, before }: Tongue): void {
    tongue = null
    mood = "calm"
    looking = null
    moved(m, cell, 2, before.sinking(2))
    if (m.board.winner !== 0) return
    if (cell === before.fly) {
      sound.fly()
      speak("mineAgain")
      toadsTurn(m, 0.35)
    } else childsTurn(m)
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    frame = { w, h: hh }
    rooms = (match ? playRooms : titleRooms)(w, hh, inset)
    if (match) {
      table.fit(rooms.area)
      // A window that has grown needs no lens.
      if (!table.tight) table.lens = -1
      else if (table.lens < 0 && match.board.winner === 0 && match.board.turn === 1 && !tongue && match.board.target >= 0) {
        table.lens = match.board.target
        lens.jump(1)
      }
      const { strip } = rooms
      const eyes = eyesOf(match.pond)
      // Beside the board the bubble stands on the toad's head: over its eyes, however tall it is, and under the bar.
      const head = eyes.top + 0.3
      const bar = hh < 460 ? 110 : 190
      const r = rooms.wide ? Math.min(strip.w * 0.42, strip.h * 0.2, 110, (strip.h - bar - 50) / head) : Math.min(strip.h * 0.68, strip.w * 0.21)
      toad = { x: strip.x + r * 1.1, y: strip.y + strip.h - r * 0.22, r }
      shell.root.style.setProperty("--toad", `${Math.ceil(r * (rooms.wide ? head : 2.3))}px`)
    } else {
      const { area } = rooms
      const r = Math.min(area.w * 0.3, area.h * 0.34, 190)
      toad = { x: area.x + area.w / 2, y: area.y + area.h * 0.53, r }
    }
    shell.place(rooms)
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    spray.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  const pilot = arcade.settings.pilot
    ? (m: PondGame) => {
        if (match === m && m.board.turn === 1 && m.board.winner === 0) {
          deaf = 0
          press(childMove(m, CHILDREN.middling))
        }
      }
    : null

  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play" && !lesson,
    covered: () => shell.covered,
    update: (dt) => {
      time += dt
      if (lesson) {
        lesson(dt)
        return
      }
      idle += dt
      early.update(dt)
      spin = Math.min(1, spin + dt / 0.75)
      stand = Math.max(0, stand - dt)
      if (onCard && (onCard.spin < 1 || onCard.stand > 0)) {
        onCard.spin = Math.min(1, onCard.spin + dt / 0.75)
        onCard.stand = Math.max(0, onCard.stand - dt)
        onCard.paint(onCard.spin, onCard.stand > 0)
      }
      if (tongueBack) {
        tongueBack.t += dt
        if (tongueBack.t >= BACK) tongueBack = null
      }
      if (tongue && match) {
        tongue.t += dt
        if (tongue.t >= (calm() ? OUT_STILL : OUT)) {
          if (!calm()) tongueBack = { ...tongue, t: 0 }
          lands(match, tongue)
        }
      } else if (match && shell.name === "play" && time >= wakes) {
        const before = match.board
        const cell = match.match.tick(dt, 3)
        if (cell !== null) reaches(match, before, cell)
      }
      if (rows) {
        rows.t += dt
        const told = Math.floor(rows.t / 0.13)
        const line = rows.lines[0] ?? []
        while (rows.told < Math.min(told, line.length)) {
          const cell = line[rows.told] as number
          pads[cell]?.squash.hit(-0.3)
          if (match?.board.winner === 1) {
            sound.row(rows.told)
            const at = rowAt(cell)
            splash(at.x, at.y, Math.min(60, at.s * 0.5), "petal", 7)
          }
          rows.told += 1
        }
      }
      if (sunk) {
        sunk.t += dt * 2.2
        if (sunk.t >= 1) sunk = null
      }
      watch()
      for (const [cell, pad] of pads.entries()) {
        pad.grow = Math.min(1, pad.grow + dt * 5)
        if (pad.drop > 0) {
          pad.drop = Math.max(0, pad.drop - dt / 0.09)
          if (pad.drop === 0) settles(cell, 1)
        }
        pad.squash.update(dt, calm())
      }
      hop.update(dt, calm())
      lean.update(dt, calm())
      lens.update(dt, calm())
      gaze.x.update(dt, calm())
      gaze.y.update(dt, calm())
      spray.calm = calm()
      spray.update(dt)
    },
    draw,
  })

  /** Where the toad's eyes are. On the child's turn they rest on the pad it wants: that is how it is beaten. */
  function watch(): void {
    let at = looking
    if (match && match.board.winner === 0 && match.board.turn === 1 && !tongue) {
      const want = wants()[0]
      at = want === undefined ? null : table.at(want)
      if (idle > 0.7) mood = want === undefined ? "calm" : "want"
    }
    if (!match && !calm()) at = { x: toad.x + Math.sin(time * 0.7) * 200, y: toad.y + 120 + Math.cos(time * 0.9) * 120 }
    const dx = at ? at.x - toad.x : 0
    const dy = at ? at.y - (toad.y - toad.r) : 0
    const far = Math.max(toad.r, Math.hypot(dx, dy))
    gaze.x.goal = (dx / far) * 1.0
    gaze.y.goal = (dy / far) * 1.0
    lean.goal = at && match ? Math.max(-0.16, Math.min(0.16, (dx / Math.max(1, frame.w)) * 0.32)) : 0
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  function clear(): void {
    waits.cancel()
    early.clear()
    match = null
    tongue = null
    tongueBack = null
    rows = null
    sunk = null
    looking = null
    mood = "calm"
    lesson = null
    onCard = null
    spin = 1
    stand = 0
    hint = null
    hints = 0
    lens.jump(0)
    spray.clear()
  }
  function showHome(): void {
    clear()
    sound.to("title")
    const s = seam.save
    const at = seam.isLoaded ? onward() : 0
    shell.show(
      "home",
      wordmark("Tictoad"),
      homeFoot(playButton(shell, { art: mark("play", 28, "#fffbe6"), text: "Play", sub: pondAt(at).name, on: playNext }), [
        tile(shell, { id: "ponds", art: mark("pond", 34), name: "Ponds", sub: totalFlies(s) > 0 ? `${totalFlies(s)} fireflies` : null, on: () => seam.whenLoaded(showPonds) }),
        tile(shell, { id: "pebbles", art: mark("pebble", 34), name: "Finds", sub: s.pebbles > 0 ? `${pebbleCount(s) + guestsAt(s.games).length} of ${PEBBLES.length + GUESTS.length}` : null, on: () => seam.whenLoaded(() => showFinds("pebbles")) }),
        tile(shell, { id: "looks", art: mark("bloom", 34), name: "Looks", on: () => seam.whenLoaded(() => showLooks("bloom")) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  const left = h("div", { class: "hud-left" })
  /** From the title, before the save has come: the pond is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(onward()))
  const start = (i: number) => seam.startRound(() => {
    clear()
    seam.dropOffer()
    const m = seam.open(i, Math.floor(Math.random() * 2 ** 31))
    match = m
    table = new Table(m.board.rules)
    focus = m.board.rules.nine ? 40 : cellAt(m.board.rules, Math.floor(m.board.rules.size / 2), Math.floor(m.board.rules.size / 2))
    for (const pad of pads) {
      pad.grow = 1
      pad.drop = 0
    }
    const { name } = pondAt(i)
    shell.hud.replaceChildren(
      h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: name }), left), h("span", { class: "goal", label: `${m.board.rules.need} in a row`, attrs: { role: "img" } }, ...Array.from({ length: m.board.rules.need }, () => bloomIcon(22)))),
      h("div", { class: "strip" }, bubble),
    )
    // A double tap on Play is one press: the second does not set a blossom down.
    shell.play("play", { settle: true })
    resize()
    refreshHud()
    sound.to("play")
    sound.feel(0, false)
    const bit = HELLO_BIT << i
    const met = seam.seen(bit)
    const strange = seam.newMoon(m) || (!met && i > 0)
    seam.see(bit)
    const begin = () => {
      if (!met) say(HELLO[i] as string)
      else speak(m.board.rules.sinks ? "startSinks" : m.board.rules.need === 4 ? "startFour" : "start")
      sound.croak(i)
      hop.hit(-0.2)
      if (m.board.turn === 2) toadsTurn(m, 0.7)
      else childsTurn(m)
    }
    if (strange && !pilot) teach(m, begin)
    else begin()
  })
  /** What is new on this board, a board at a time: nothing slides, so with reduced motion it is the same picture, slower. */
  function teach(m: PondGame, begin: () => void): void {
    const what = lessonFor(m.board.rules)
    const how = howTo({ w: 220, h: 220, seconds: what.seconds * (calm() ? 1.8 : 1), label: HELLO[m.pond] as string, stills: [0.3, 0.6, 0.99], calm: false, paint: (c, t) => paintLesson(c, what, LOOKS[m.pond] as PondLook, 220, t) })
    lesson = how.update
    const sheet = menuSheet(pondAt(m.pond).name, how.el, shell.button("primary", { on: () => shell.closeSheet() }, mark("play", 24, "#fffbe6"), h("span", { text: CARDS.lesson })))
    sheet.classList.add("lesson")
    shell.openSheet(sheet, () => {
      lesson = null
      if (match === m && !arcade.over) begin()
    })
  }
  function refreshHud(): void {
    if (!match) return
    // The host's bar shows the time; a host that does not, gets it here.
    const clock = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : ` · ${clockText(arcade.clock.remaining)}`
    // The run has a line of its own: beside the clock it ran over the pads of a phone.
    const run = match.pond === MOON && seam.save.run > 0 ? h("div", { text: `Run ${seam.save.run}, best ${seam.save.best}` }) : null
    left.replaceChildren(h("div", { text: `${pondAt(match.pond).toad}${clock}` }), ...(run ? [run] : []))
  }
  function openMenu(): void {
    const m = match
    if (!m || m.board.winner !== 0 || arcade.over) return
    const leave = (to: () => void) => () => {
      seam.endRound(0)
      to()
    }
    shell.openSheet(
      menuSheet(
        pondAt(m.pond).name,
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        // A run of games not lost is played out: starting again would keep it, whatever the toad had made.
        m.pond === MOON && seam.save.run > 0 ? null : shell.button("secondary", { on: leave(() => {
          seam.drop(m.pond)
          start(m.pond)
        }) }, h("span", { text: "Start again" })),
        // The game waits as it is.
        shell.button("secondary", { on: leave(showHome) }, h("span", { text: "Home" })),
      ),
    )
  }

  let last: { readonly result: Result; readonly title: string; readonly game: PondGame; readonly fact: string; /** This way of winning, for the first time at this pond. */ readonly firstHere: boolean; news: readonly string[] | null } | null = null
  /** The row is made, and the pads say so: it is kept now, and the card comes when the row has been seen. */
  function finish(m: PondGame): void {
    if (arcade.over) return
    waits.cancel()
    seam.win(
      () => seam.finish(m),
      (result) => {
        const { winner } = result
        const what = winner === 1 ? "won" : winner === 2 ? "lost" : "shared"
        const { sinks, nine } = m.board.rules
        const why = winner !== 3 || nine ? lines(what) : sinks ? WORDS.long : [...WORDS.shared, ...WORDS.full]
        last = { result, title: oneOf(TITLES[what]), game: m, ...told(m, result), news: null }
        const big = m.board.boardRow()
        rows = { lines: winner === 3 ? [] : big ? [big] : m.board.wins(), boards: big !== null, t: 0, told: 0 }
        table.lens = -1
        mood = winner === 1 ? "glad" : winner === 2 ? "proud" : "calm"
        looking = null
        hop.hit(-0.25)
        say(oneOf(why))
        sound.over(winner)
        refreshHud()
        // A toad whose lantern is full does its trick for whoever beat it, on the row, before any card.
        if (winner === 1 && result.flies >= FLIES) waits.after(0.45, doTrick, "trick")
        waits.after(winner === 3 ? 1.1 : 1.6, () => {
          showCard(false)
          if (pilot) waits.after(3, playNext, "pilot")
        }, "card")
      },
    )
  }

  /** What the card says of this game: how it was won, a way new to this pond first; or what the child did in it. */
  function told(m: PondGame, r: Result): { fact: string; firstHere: boolean } {
    const names = (ids: readonly string[]) => PEBBLES.filter((p) => ids.includes(p.id)).map((p) => p.name)
    if (r.waysHere.length > 0) return { fact: oneOf(names(r.waysHere)), firstHere: true }
    return { fact: oneOf(r.winner === 1 ? names(r.ways) : factsOf(m).map(factText)), firstHere: false }
  }
  /** The toad that learned it, on the card: it does its trick there, by itself once and then for every tap. */
  function trickButton(who: number): HTMLElement {
    const paint = (c: CanvasRenderingContext2D, s: number, turn: number, still: boolean) => {
      c.save()
      // Over about its own middle: a card has no room to jump.
      const r = s * 0.37
      const seat = s / 2 + (r * eyesOf(who).top) / 2.4
      c.save()
      c.translate(s / 2, seat)
      drawShade(c, who, r)
      c.restore()
      c.translate(s / 2, s / 2)
      c.rotate(still ? Math.PI : ease.inOut(turn) * Math.PI * 2)
      c.translate(0, (r * eyesOf(who).top) / 2.4)
      drawToad(c, who, r, { gazeX: 0, gazeY: 0, lids: 1, mood: "glad", breath: 0.5, tongue: false, aloft: true }, "none")
      c.restore()
    }
    const art = icon(64, (c, s) => paint(c, s, 1, false))
    const c = art.getContext("2d")
    const mine = { paint: (turn: number, still: boolean) => {
      c?.clearRect(0, 0, 64, 64)
      if (c) paint(c, 64, turn, still)
    }, spin: 1, stand: 0 }
    onCard = mine
    const go = () => {
      if (calm()) mine.stand = 1.4
      else if (mine.spin >= 1) mine.spin = 0
    }
    waits.after(0.9, go, "trick")
    return shell.button("new-thing trick", { on: () => {
      sound.croak(who)
      go()
    } }, art, h("span", { text: `${CARDS.trick} ${pondAt(who).toad}` }))
  }
  /** Something new, as a picture with its name. */
  function newThing(key: string): HTMLElement | null {
    const one = (art: HTMLElement, text: string) => h("div", { class: "new-thing" }, art, h("span", { text }))
    const [kind, a = "", b2 = ""] = key.split(":")
    if (kind === "pond") return one(pondIcon(Number(a), 46), pondAt(Number(a)).name)
    if (kind === "trick") return trickButton(Number(a))
    if (kind === "pebble") return one(icon(46, (c, s) => drawPebble(c, a, s, true)), PEBBLES.find((p) => p.id === a)?.name ?? "")
    if (kind === "guest") return one(guestIcon(a as GuestId, 46), GUESTS.find((x) => x.id === a)?.name ?? "")
    const item = kind === "look" ? WARDROBE.find(a as Shelf, b2) : null
    return item && one(lookArt(item, 46), item.name)
  }
  /** `shade`: only its dark shape, for one that has not come yet. */
  const guestIcon = (id: GuestId, size: number, cls = "icon", shade = false) => icon(size, (c, s) => {
    c.save()
    c.translate(s / 2, s * 0.55)
    drawGuest(c, id, s * 0.38, 0.2)
    c.restore()
    if (!shade) return
    c.globalCompositeOperation = "source-in"
    c.fillStyle = dark() ? "#4a675c" : "#93ab98"
    c.fillRect(0, 0, s, s)
  }, cls)
  function showCard(still: boolean): void {
    if (!last) return
    const { result: r, title, game, fact, firstHere } = last
    onCard = null
    const on = playPond(seam.save)
    // What this card has room for is told; the rest waits for the next one, or the next visit.
    if (last.news === null) {
      const small = Math.min(frame.w, frame.h) < 460
      last.news = seam.save.news.slice(0, (small ? 2 : 3) - (r.newMoth ? 1 : 0))
      seam.told(last.news)
    }
    const things = [
      r.newMoth ? h("div", { class: "new-thing" }, icon(46, (c, s) => {
        c.translate(s / 2, s / 2)
        drawMoth(c, s * 0.42)
      }), h("span", { text: CARDS.moth })) : null,
      ...last.news.map(newThing),
    ].filter((x) => x !== null)
    shell.show(
      "result",
      resultCard(
        `round-card ${r.winner === 1 ? "won" : r.winner === 2 ? "lost" : "even"}`,
        [
          cardTitle(title),
          // The board as it ended, for the card lies over it, and one thing that was so in this game.
          h("div", { class: "ending" }, icon(72, (c, s) => paintBoard(c, game.board, LOOKS[game.pond] as PondLook, s, bloom()), "board-art"), h("div", { class: "ending-words" }, h("div", { class: "fact", text: fact }), firstHere ? h("div", { class: "first-here", text: CARDS.firstHere }) : null)),
          h("div", { class: `lantern-row${(r.newFly || r.newMoth || r.half) && !still ? " fresh" : ""}` }, lantern(r.flies, r.moths, 168, 34, r.half)), r.half && r.flies < FLIES ? h("div", { class: "half", text: CARDS.half }) : null,
          things.length > 0 ? h("div", { class: "news" }, ...things) : null,
        ],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            on === r.pond ? null : shell.button("secondary round", { label: `Play again at ${pondAt(r.pond).name}`, on: () => start(r.pond) }, mark("pond", 24)),
            shell.button("primary", { on: () => start(on) }, h("span", { text: on === r.pond ? "Again" : "Next pond" })),
          ),
        ],
        still,
      ),
    )
    refreshOffer()
  }
  const refreshOffer = () => syncOffer(shell.el.querySelector(".card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openBasket() }, mark("basket", 28, INK), h("span", { text: CARDS.basket })))

  const openBasket = () => {
    sound.to("problem")
    return take(seam, () => seam.openBasket(), {
      back: () => {
        sound.to("play")
        refreshOffer()
      },
      meant: showMoment,
    })
  }
  function showMoment({ outcome, given: gift, secondsAdded }: BasketAnswer): void {
    sound.to("play")
    const good = outcome === "correct"
    if (good) sound.gift()
    const art = gift ? lookArt(gift, 124) : mark(good ? "cup" : "basket", 104)
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? `${gift.name}!` : good ? CARDS.noLook : CARDS.shut, sub: good ? null : CARDS.another, art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.7, () => showCard(true))
  }

  const bloomIcon = (size: number) => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    drawBloom(c, bloom(), s * 0.48, 1)
  })
  /** A pond, small: its pads as they lie. */
  const pondIcon = (i: number, size: number) => icon(size, (c, s) => {
    const { rules } = pondAt(i)
    const lookOf = LOOKS[i] as PondLook
    c.beginPath()
    c.roundRect(0, 0, s, s, s * 0.24)
    c.fillStyle = lookOf.water
    c.fill()
    const n = rules.nine ? 9 : rules.size
    const step = (s * 0.88) / n
    for (let k = 0; k < n * n; k++) {
      c.save()
      const [x, y] = [k % n, Math.floor(k / n)]
      const gap = rules.nine ? (Math.floor(x / 3) - 1) * s * 0.02 : 0
      const down = rules.nine ? (Math.floor(y / 3) - 1) * s * 0.02 : 0
      c.translate(s * 0.06 + (x + 0.5) * step + gap, s * 0.06 + (y + 0.5) * step + down)
      if (i === MOON && x === 1 && y === 1) {
        c.translate(-step / 2, -step / 2)
        drawMark(c, "cup", step, "#ffe9a3")
      } else if (rules.reeds && k % 7 === 3) drawReeds(c, step * 0.45, 0)
      else drawPad(c, step * 0.42, lookOf, x + y, 0)
      if (rules.sinks && (k === 0 || k === 4)) {
        c.globalAlpha = k === 0 ? 0.45 : 1
        drawBloom(c, "water", step * 0.36, 1)
      }
      if (rules.dragonfly && k === (n === 3 ? 4 : 12)) drawDragonfly(c, step * 0.6, 0, true)
      c.restore()
    }
  }, "pond-art")

  function showPonds(): void {
    sound.to("shelf")
    const s = seam.save
    const next = playPond(s)
    const cells = Array.from({ length: POND_COUNT }, (_, i) => {
      const p = pondAt(i)
      const open = pondOpen(s, i)
      const n = fliesAt(s, i)
      return level(
        shell,
        { cls: "pond", open, chosen: open && i === next, label: open ? `${p.name}${p.rules.nine ? `, ${CARDS.long}` : ""}, with ${p.toad}: ${n} of ${FLIES} fireflies` : `${p.name}: opens with ${p.opens} fireflies`, on: () => start(i) },
        pondIcon(i, 64),
        h("span", { class: "pond-name", text: p.name }, p.rules.nine ? mark("clock", 15) : null),
        open ? lantern(n, mothsAt(s, i), 92, 20, (s.shares[i] ?? 0) % 2 === 1) : h("span", { class: "pond-lock" }, mark("lock", 16), h("span", { text: `${totalFlies(s)}/${p.opens}` }), mark("firefly", 16)),
      )
    })
    shell.show("ponds", topbar("Ponds", close()), fill("", h("div", { class: "levels" }, ...cells)))
  }

  let onFinds: "pebbles" | "visitors" = "pebbles"
  function showFinds(tab: "pebbles" | "visitors"): void {
    sound.to("shelf")
    onFinds = tab
    const s = seam.save
    const here = guestsAt(s.games)
    const found = (cls: string, label: string, art: HTMLElement) => h("span", { class: cls, label, attrs: { role: "img" } }, art)
    const pebbles = PEBBLES.map((p) => {
      const has = (s.pebbles & pebbleBit(p.id)) !== 0
      return found(`pebble${has ? "" : " not-yet"}`, has ? p.name : `Not found yet: ${p.name}`, icon(96, (c, size) => drawPebble(c, p.id, size, has), "leaf-art"))
    })
    const guests = GUESTS.map((v) => (here.includes(v.id) ? found("pebble", v.name, guestIcon(v.id, 96, "leaf-art")) : found("pebble not-yet", "Someone who has not come yet", guestIcon(v.id, 96, "leaf-art", true))))
    const shelves = tabs<"pebbles" | "visitors">(shell, "", [{ id: "pebbles", label: "Pebbles", content: [mark("pebble", 24), h("span", { text: `${pebbleCount(s)}/${PEBBLES.length}` })] }, { id: "visitors", label: "Visitors", content: [icon(26, (c, size) => {
      c.translate(size / 2, size * 0.6)
      drawGuest(c, "duck", size * 0.42, 0)
    }), h("span", { text: `${here.length}/${GUESTS.length}` })] }], tab, showFinds)
    shell.show("pebbles", topbar(shelves, close()), fill(tab, collection(tab === "pebbles" ? pebbles : guests)))
  }

  function lookArt(item: Look, size: number): HTMLElement {
    return icon(size, (c, s) => {
      c.translate(s / 2, s / 2)
      if (item.shelf === "bloom") drawBloom(c, item.id as BloomId, s * 0.46, 1)
      else if (item.id === "none") {
        c.translate(0, s * 0.42)
        drawToad(c, 0, s * 0.42, { gazeX: 0, gazeY: 0, lids: 1, mood: "calm", breath: 0.5, tongue: false }, "none")
      } else {
        c.translate(0, s * 0.16)
        drawHat(c, item.id as HatId, s * 0.34)
      }
    }, "swatch-art")
  }
  function showLooks(shelf: Shelf): void {
    sound.to("shelf")
    const wearing = seam.rack.wearing(shelf)
    const marks = { wins: "row", fireflies: "firefly", games: "game", pebbles: "pebble" } as const
    const cells = seam.rack.shop(shelf).map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const what = item.earn ? (Object.keys(item.earn)[0] as keyof typeof marks) : "wins"
      const goal = item.earn && !e.have ? { art: mark(marks[what], 18), have, need, what } : null
      return lookCard(shell, { name: item.name, art: lookArt(item, 104), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal, price: e.price, action: e.action, format, words: { on: "worn now", wear: "wear it" }, take: () => void takeLook(shelf, item.id, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    const shelves = tabs<Shelf>(shell, "", [{ id: "bloom", label: "Flowers", content: [mark("bloom", 24)] }, { id: "hat", label: "Hats for the toads", content: [mark("hat", 24)] }], shelf, showLooks)
    onShelf = shelf
    shell.show("looks", topbar(shelves, close()), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: "look-grid" }, ...cells)))
  }
  let onShelf: Shelf = "bloom"
  async function takeLook(shelf: Shelf, id: string, action: "wear" | "buy" | null): Promise<void> {
    if (action === "wear") seam.rack.wear(shelf, id)
    else if (action === "buy") await seam.rack.buy(shelf, id)
    if (arcade.over || shell.name !== "looks") return
    sound.press()
    shell.again(() => showLooks(shelf), ".look.chosen")
  }

  function showEnd(): void {
    const { visit } = seam
    const rowsOf = endRows([{ art: mark("game", 26), text: visit.games === 1 ? "Game" : "Games", n: visit.games }, { art: mark("row", 26), text: visit.wins === 1 ? "Row" : "Rows", n: visit.wins }, { art: mark("firefly", 26), text: "New fireflies", n: visit.flies }, { art: mark("pebble", 26), text: "New pebbles", n: visit.pebbles }], format)
    shell.show("end", resultCard("end-card", [cardTitle(CARDS.end), ...rowsOf], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  function touch(x: number, y: number): void {
    const m = match
    if (!m) return
    if (Math.abs(x - toad.x) < toad.r && y > toad.y - toad.r * eyesOf(m.pond).top && !tongue) {
      // Poke the toad: it hops and says so.
      hop.hit(-0.3)
      sound.croak(m.pond)
      if (fliesAt(seam.save, m.pond) >= FLIES) doTrick()
      return
    }
    const on = table.under(x, y)
    if (!on) return
    if ("cell" in on) press(on.cell)
    else if (m.board.turn === 1 && !tongue && m.board.boards[on.board] === 0 && (m.board.target < 0 || m.board.target === on.board)) {
      sound.step()
      openLens(on.board)
    } else if (m.board.turn === 1) sound.no()
  }
  listen(arcade, shell.canvas, (act) => {
    if (act.kind !== "press") return
    if (shell.name === "home") playNext()
    else if (shell.name === "play") touch(act.x, act.y)
  })
  const MOVE: Readonly<Record<Way, readonly [number, number]>> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
  shell.keys({
    playing: () => shell.name === "play",
    play: ({ key }) => {
      const what = meaning(key)
      if (what === null || what === "back" || !match) return false
      if (what === "go") press(focus)
      else {
        const { rules } = match.board
        const n = table.across
        const [dx, dy] = MOVE[what]
        const at = placeOf(rules, focus)
        // On nine boards the arrows stay where a blossom may go.
        const { target } = match.board
        const [x0, y0, span] = rules.nine && target >= 0 ? [(target % 3) * 3, Math.floor(target / 3) * 3, 3] : [0, 0, n]
        focus = cellAt(rules, x0 + ((at.x - x0 + dx + span * 3) % span), y0 + ((at.y - y0 + dy + span * 3) % span))
        // The lens goes where the keys go.
        if (table.tight && match.board.turn === 1 && !tongue) {
          table.lens = Math.floor(focus / 9)
          lens.jump(1)
        }
        sound.step()
      }
      return true
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered) showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "ponds") showPonds()
    else if (shell.name === "pebbles") showFinds(onFinds)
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
      // The game in hand is kept already, after its last move.
      seam.endRound(0)
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => {
      const m = match
      if (!m || shell.name !== "play") return null
      const square = (name: string, r: Rect) => ({ name, ...r })
      if (table.tight && table.lens < 0) return m.board.boards.map((_, i) => square("a board", table.board(i)))
      const cells = table.tight ? Array.from({ length: 9 }, (_, c) => table.lens * 9 + c) : m.board.cells.map((_, c) => c)
      return cells.map((c) => {
        const { x, y, s } = table.at(c)
        return square("a pad", { x: x - s / 2, y: y - s / 2, w: s, h: s })
      })
    },
    start,
    at: (cell: number) => table.at(cell),
    state: () => (match ? { pond: match.pond, turn: match.board.turn, winner: match.board.winner, moves: [...match.match.moves], legal: match.board.legal(), busy: tongue !== null, lens: table.lens, lesson: lesson !== null, wants: wants(), hint: shown() } : null),
    least: LEAST,
    /** Where the toad's eyes are drawn, and what covers them: the bubble may not (tools/layout.ts looks at every size). */
    eyes: () => {
      const { top, foot, out } = eyesOf(pond())
      return { x: toad.x - toad.r * out, y: toad.y - toad.r * top, w: toad.r * out * 2, h: toad.r * (top - foot) }
    },
    trick: () => ({ spin, stand, card: onCard && { spin: onCard.spin, stand: onCard.stand } }),
    press,
    /** From now on every line said is the longest; and one is said now, of all this toad may say in play. */
    wordy: () => {
      wordy = true
      if (match) say(longest([...(["start", "startSinks", "startFour", "blocked", "again", "mineAgain", "won", "lost"] as const).flatMap(lines), ...(seam.save.run > 0 && match.pond === MOON ? [] : [HELLO[match.pond] as string])]))
    },
    /** The child wins this game, against a toad who looks away. */
    win: () => {
      const m = match
      if (!m) return
      waits.cancel()
      tongue = null
      let b = m.board
      const moves = [...m.match.moves]
      for (;;) {
        const now = b
        const good = () => {
          const mind = adviser(now)
          mind.think(Number.POSITIVE_INFINITY)
          return mind.decide()
        }
        const cell = b.turn === 1 ? (b.legal().find((c) => now.finishes(c, 1)) ?? good()) : (b.legal().find((c) => !now.finishes(c, 2) && !now.finishes(c, 1) && c !== now.fly) ?? (b.legal()[0] as number))
        b = b.after(cell)
        if (b.winner !== 0) {
          const ready = PondGame.from(m.pond, m.first, 0, { ...m.match.data(), moves })
          if (!ready) throw new Error("tictoad: the game to be won cannot be played")
          match = ready
          deaf = 0
          press(cell)
          return
        }
        moves.push(cell)
      }
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[tictoad] could not load the save", error),
  )
}
