// Tictoad: the screens, and the parts wired together.
//
// Title (Play, Ponds, Pebbles, Looks) → a game → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease, Particles, Spring, Squash } from "../../../../parts/fx/index.ts"
import { listen, meaning, type Way } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { badge, cardActions, cardSaid, cardTitle, clockText, closeButton, collection, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, playButton, playRooms, points, type Rect, resultCard, type Rooms, Shell, syncOffer, tabs, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { type Board, cellAt, placeOf } from "../core/board.ts"
import { PEBBLES, pebbleBit } from "../core/pebbles.ts"
import { childMove, FLIES, MOON, MOTHS, POND_COUNT, pondAt, PondGame } from "../core/ponds.ts"
import { adviser, CHILDREN } from "../core/toad.ts"
import { fliesAt, lostTo, mothsAt, pebbleCount, playPond, pondOpen, totalFlies } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { type BloomId, drawBloom, drawDragonfly, drawHand, drawHat, drawLantern, drawMark, drawMoth, drawPad, drawPebble, drawReeds, drawSnail, drawToad, drawTongue, drawWater, type HatId, INK, LOOKS, type Mark, type Mood, MOUTH, type PondLook } from "./art.ts"
import { type BasketAnswer, type Look, type Result, Seam, type Shelf } from "./seam.ts"
import { Sound } from "./sound.ts"
import { LEAST, Table } from "./table.ts"
import { HELLO, type Moment, TITLES, WORDS } from "./words.ts"

type Screen = "home" | "ponds" | "pebbles" | "looks" | "play" | "result" | "moment" | "end"

/** Seconds the tongue takes to the pad, and back. */
const OUT = 0.2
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
  const lantern = (n: number, moths: number, w: number, hh: number) => {
    const el = icon(w, (c) => drawLantern(c, w, hh, n, moths, "#ffb703", dark() ? "#5b6f68" : "#b9c4a8", ink()), "lantern")
    return h("span", { class: "lantern-box", label: `${n} of ${FLIES} fireflies${moths > 0 ? `, ${moths} of ${MOTHS} silver moths` : ""}`, attrs: { role: "img" } }, el)
  }
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const fresh = new Fresh(60)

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
  let rows: { readonly lines: readonly (readonly number[])[]; t: number; told: number } | null = null
  /** Something that has just sunk. */
  let sunk: { readonly cell: number; readonly side: 1 | 2; t: number } | null = null
  let looking: { readonly x: number; readonly y: number } | null = null

  const gaze = { x: new Spring(0, 90, 0.8), y: new Spring(0, 90, 0.8) }
  const hop = new Squash(260, 0.35)
  const lens = new Spring(0, 260, 0.75)
  const pads = Array.from({ length: 81 }, () => ({ squash: new Squash(380, 0.32), grow: 0 }))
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
  const onward = () => seam.save.game?.pond ?? playPond(seam.save)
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
    if (match) drawBoard(match)
    else drawTitle()
    drawSitter()
    const out = tongue ?? tongueBack
    if (out && match) {
      const spot = table.at(out.cell, true)
      const share = out === tongue ? ease.out(Math.min(1, out.t / OUT)) : 1 - ease.inOut(Math.min(1, out.t / BACK))
      const from = { x: toad.x, y: toad.y + toad.r * MOUTH.y }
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
    spray.draw(g)
    drawPointer()
  }

  /** The toad: it breathes, blinks, and looks at what it wants. */
  function drawSitter(): void {
    const blink = !calm() && (time % 3.7 < 0.13 || time % 9.1 < 0.12)
    g.save()
    g.translate(toad.x, toad.y)
    g.scale(hop.x, hop.y)
    const breath = calm() ? 0.5 : 0.5 + 0.5 * Math.sin(time * (mood === "think" ? 5 : 2.1))
    drawToad(g, toad.r, look(), { gazeX: gaze.x.value, gazeY: gaze.y.value, lids: blink ? 0 : 1, mood, breath, tongue: tongue !== null || tongueBack !== null }, seam.rack.wearing("hat") as HatId)
    g.restore()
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
    // What sinks next leans and fades: it can be seen before it happens.
    const going = b.winner === 0 && (cell === b.sinking(1) || cell === b.sinking(2))
    if (going) {
      g.globalAlpha *= 0.5
      g.translate(0, s * 0.07)
      g.rotate(0.25)
    }
    if (what === 1) drawBloom(g, bloom(), s * 0.38 * ease.over(pad.grow), pad.grow)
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
      const { x, y, s } = table.at(cell, true)
      const { squash } = pads[cell] as (typeof pads)[number]
      g.save()
      g.translate(x, y)
      g.scale(squash.x, squash.y)
      if (b.winner === 1) drawBloom(g, bloom(), s * 0.38, 1)
      else drawSnail(g, s * 0.32, calm() ? 0 : time)
      g.restore()
    }
  }
  /** The row that won: a stem through its pads. */
  function drawRow(line: readonly number[], share: number, winner: number): void {
    const a = table.at(line[0] as number, true)
    const z = table.at(line.at(-1) as number, true)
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

  /** Whether the hand shows a pad now: the first game of all, then for a child who waits at the first pond, or loses. */
  function shown(): number {
    if (!match || match.board.turn !== 1 || match.board.winner !== 0 || tongue || shell.name !== "play") return -1
    const s = seam.save
    const lost = lostTo(s, match.pond)
    const wait = s.games === 0 && match.board.count < 2 ? 0.9 : match.pond === 0 && s.wins[0] === 0 ? 3 : lost >= 2 ? 6 : 12
    if (idle < wait) return -1
    if (hint?.board === match.board) return hint.cell
    // Asked once for each turn; the loop does the thinking.
    match.match.askHint(adviser)
    const cell = match.match.hinted()
    if (cell !== null) hint = { board: match.board, cell }
    return cell ?? -1
  }
  let hint: { readonly board: Board; readonly cell: number } | null = null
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
  const speak = (moment: Moment) => say(fresh.from(WORDS[moment]))
  const up = (cell: number) => {
    const at = table.at(cell, true)
    return { up: 1 - (at.y - table.box.y) / table.box.h, pan: ((at.x - table.box.x) / table.box.w - 0.5) * 0.7 }
  }

  /** The board has changed by a move of `side`: seen, heard and kept, now. */
  function moved(m: PondGame, cell: number, side: 1 | 2, sinks: number): void {
    const b = m.board
    const pad = pads[cell] as (typeof pads)[number]
    const at = table.at(cell, side === 2)
    pad.grow = calm() ? 1 : 0.3
    pad.squash.hit(0.34)
    splash(at.x, at.y + at.s * 0.3, at.s * 0.5)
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
    if (b.winner !== 0) finish(m)
    else seam.keep(m)
  }

  function press(cell: number): void {
    const m = match
    if (!m || shell.sheetOpen || m.board.winner !== 0) return
    if (m.board.turn !== 1 || tongue || time < deaf || !m.board.can(cell)) {
      // Not now, or not there: the pad dips, and nothing is taken.
      pads[cell]?.squash.hit(0.12)
      if (m.board.turn === 1 && !tongue) sound.no()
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
    if (wanted) {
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
      mood = "think"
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
    if (calm()) lands(m, tongue)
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
      const { strip } = rooms
      const r = rooms.wide ? Math.min(strip.w * 0.42, strip.h * 0.2, 110) : Math.min(strip.h * 0.68, strip.w * 0.21)
      toad = { x: strip.x + r * 1.1, y: strip.y + strip.h - r * 0.22, r }
      shell.root.style.setProperty("--toad", `${Math.round(r * (rooms.wide ? 1.95 : 2.3))}px`)
    } else {
      const { area } = rooms
      const r = Math.min(area.w * 0.3, area.h * 0.36, 190)
      toad = { x: area.x + area.w / 2, y: area.y + area.h * 0.62, r }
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
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    update: (dt) => {
      time += dt
      idle += dt
      if (tongueBack) {
        tongueBack.t += dt
        if (tongueBack.t >= BACK) tongueBack = null
      }
      if (tongue && match) {
        tongue.t += dt
        if (tongue.t >= OUT) {
          tongueBack = { ...tongue, t: 0 }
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
            const at = table.at(cell, true)
            splash(at.x, at.y, at.s * 0.5, "petal", 7)
          }
          rows.told += 1
        }
      }
      if (sunk) {
        sunk.t += dt * 2.2
        if (sunk.t >= 1) sunk = null
      }
      watch()
      for (const pad of pads) {
        pad.grow = Math.min(1, pad.grow + dt * 5)
        pad.squash.update(dt, calm())
      }
      hop.update(dt, calm())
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
      const want = match.board.threats(2).find((c) => match?.board.can(c))
      at = want === undefined ? null : table.at(want, true)
      if (idle > 0.7) mood = want === undefined ? "calm" : "want"
    }
    if (!match && !calm()) at = { x: toad.x + Math.sin(time * 0.7) * 200, y: toad.y + 120 + Math.cos(time * 0.9) * 120 }
    const dx = at ? at.x - toad.x : 0
    const dy = at ? at.y - (toad.y - toad.r) : 0
    const far = Math.max(toad.r, Math.hypot(dx, dy))
    gaze.x.goal = (dx / far) * 1.0
    gaze.y.goal = (dy / far) * 1.0
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  function clear(): void {
    waits.cancel()
    match = null
    tongue = null
    tongueBack = null
    rows = null
    sunk = null
    looking = null
    mood = "calm"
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
        tile(shell, { id: "pebbles", art: mark("pebble", 34), name: "Pebbles", sub: s.pebbles > 0 ? `${pebbleCount(s)} of ${PEBBLES.length}` : null, on: () => seam.whenLoaded(showPebbles) }),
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
    for (const pad of pads) pad.grow = 1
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
    if (seam.seen(bit)) speak(m.board.rules.need === 4 ? "startFour" : "start")
    else {
      say(HELLO[i] as string)
      seam.see(bit)
    }
    sound.croak()
    hop.hit(-0.2)
    if (m.board.turn === 2) toadsTurn(m, 0.7)
    else childsTurn(m)
  })
  function refreshHud(): void {
    if (!match) return
    // The host's bar shows the time; a host that does not, gets it here.
    const clock = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : ` · ${clockText(arcade.clock.remaining)}`
    left.textContent = `${pondAt(match.pond).toad}${match.pond === MOON && seam.save.run > 0 ? ` · ${seam.save.run} in a row not lost` : ""}${clock}`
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
        shell.button("secondary", { on: leave(() => {
          seam.drop()
          start(m.pond)
        }) }, h("span", { text: "Start again" })),
        // The game waits as it is.
        shell.button("secondary", { on: leave(showHome) }, h("span", { text: "Home" })),
      ),
    )
  }

  let last: { readonly result: Result; readonly title: string; readonly said: string } | null = null
  /** The row is made, and the pads say so: it is kept now, and the card comes when the row has been seen. */
  function finish(m: PondGame): void {
    if (arcade.over) return
    waits.cancel()
    seam.win(
      () => seam.finish(m),
      (result) => {
        const { winner } = result
        const what = winner === 1 ? "won" : winner === 2 ? "lost" : "shared"
        const full = winner === 3 && !m.board.rules.sinks && !m.board.rules.nine
        last = { result, title: fresh.from(TITLES[what]), said: fresh.from(full ? [...WORDS.shared, ...WORDS.full] : WORDS[what]) }
        rows = { lines: winner === 3 ? [] : m.board.wins(), t: 0, told: 0 }
        table.lens = -1
        mood = winner === 1 ? "glad" : winner === 2 ? "proud" : "calm"
        looking = null
        hop.hit(-0.25)
        say(last.said)
        sound.over(winner)
        refreshHud()
        waits.after(winner === 3 ? 1.1 : 1.6, () => {
          showCard(false)
          if (pilot) waits.after(3, playNext, "pilot")
        }, "card")
      },
    )
  }

  /** What is new, each as a picture with its name. */
  function news(r: Result): HTMLElement[] {
    const one = (art: HTMLElement, text: string) => h("div", { class: "new-thing" }, art, h("span", { text }))
    return [
      ...(r.opened === null ? [] : [one(pondIcon(r.opened, 46), pondAt(r.opened).name)]),
      ...(r.newMoth ? [one(icon(46, (c, s) => {
        c.translate(s / 2, s / 2)
        drawMoth(c, s * 0.42)
      }), "Silver moth")] : []),
      ...r.pebbles.map((p) => one(icon(46, (c, s) => drawPebble(c, p, s, true)), "Pebble")),
      ...r.looks.map((l) => one(lookArt(l, 46), l.name)),
    ].slice(0, 4)
  }
  function showCard(still: boolean): void {
    if (!last) return
    const { result: r, title, said } = last
    const next = playPond(seam.save)
    const on = r.opened ?? (r.winner === 1 && r.flies >= FLIES ? next : r.pond)
    const things = news(r)
    shell.show(
      "result",
      resultCard(
        `round-card ${r.winner === 1 ? "won" : r.winner === 2 ? "lost" : "even"}`,
        [cardTitle(title), cardSaid(`“${said}”`), h("div", { class: `lantern-row${(r.newFly || r.newMoth) && !still ? " fresh" : ""}` }, lantern(r.flies, r.moths, 168, 34)), things.length > 0 ? h("div", { class: "news" }, ...things) : null],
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
  const refreshOffer = () => syncOffer(shell.el.querySelector(".round-card .card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openBasket() }, mark("basket", 28, INK), h("span", { text: "Open the basket" })))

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
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? `${gift.name}!` : good ? "Splash!" : "The basket stays shut", sub: good ? null : "It will wait for you.", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.7, () => showCard(true))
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
        { cls: "pond", open, chosen: open && i === next, label: open ? `${p.name}, with ${p.toad}: ${n} of ${FLIES} fireflies` : `${p.name}: opens with ${p.opens} fireflies`, on: () => start(i) },
        pondIcon(i, 64),
        h("span", { class: "pond-name", text: p.name }),
        open ? lantern(n, mothsAt(s, i), 92, 20) : h("span", { class: "pond-lock" }, mark("lock", 16), h("span", { text: `${totalFlies(s)}/${p.opens}` }), mark("firefly", 16)),
      )
    })
    shell.show("ponds", topbar("Ponds", close()), fill("", h("div", { class: "levels" }, ...cells)))
  }

  function showPebbles(): void {
    sound.to("shelf")
    const s = seam.save
    const all = PEBBLES.map((p) => {
      const found = (s.pebbles & pebbleBit(p.id)) !== 0
      return h("span", { class: `pebble${found ? "" : " not-yet"}`, label: found ? p.name : `Not found yet: ${p.name}`, attrs: { role: "img" } }, icon(96, (c, size) => drawPebble(c, p.id, size, found), "leaf-art"))
    })
    shell.show("pebbles", topbar("Pebbles", close()), h("div", { class: "row" }, badge(mark("pebble", 20), `${pebbleCount(s)}/${PEBBLES.length}`, "Pebbles")), fill("", collection(all)))
  }

  function lookArt(item: Look, size: number): HTMLElement {
    return icon(size, (c, s) => {
      c.translate(s / 2, s / 2)
      if (item.shelf === "bloom") drawBloom(c, item.id as BloomId, s * 0.46, 1)
      else if (item.id === "none") {
        c.translate(0, s * 0.42)
        drawToad(c, s * 0.42, LOOKS[0] as PondLook, { gazeX: 0, gazeY: 0, lids: 1, mood: "calm", breath: 0.5, tongue: false }, "none")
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
    shell.show("end", resultCard("end-card", [cardTitle("The toads wave"), ...rowsOf], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  function touch(x: number, y: number): void {
    const m = match
    if (!m) return
    if (Math.abs(x - toad.x) < toad.r && y > toad.y - toad.r * 1.3 && !tongue) {
      // Poke the toad: it hops and says so.
      hop.hit(-0.3)
      sound.croak()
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
        focus = cellAt(rules, (at.x + dx + n) % n, (at.y + dy + n) % n)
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
    else if (shell.name === "pebbles") showPebbles()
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
    state: () => (match ? { pond: match.pond, turn: match.board.turn, winner: match.board.winner, moves: [...match.match.moves], legal: match.board.legal(), busy: tongue !== null, lens: table.lens } : null),
    least: LEAST,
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
