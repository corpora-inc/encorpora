// Pixelpond: the screens, and the parts wired together.
//
// Title (Play, Book, Strangers, Pads) → a pond → who was in it → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease, Particles, Squash } from "../../../../parts/fx/index.ts"
import { cellAt, centerOf, cellRect, type GridAct, GridHands, gridMarks, gridTouch, sayCell } from "../../../../parts/grid/index.ts"
import { listen, TAP_PX } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh } from "../../../../parts/rng/index.ts"
import { type Granted, take, wireHost } from "../../../../parts/seam/index.ts"
import { cardActions, cardSaid, cardTitle, clockText, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, playButton, playRooms, points, type Rect, resultCard, Shell, syncOffer, tabs, tile, titleRooms, topbar, turnButton, wordmark } from "../../../../parts/shell/index.ts"
import { cellsOf, clueOf, cluesOf, type Line, linesOf, totalOf, veilOf } from "../core/logic.ts"
import { facing, FIRST, kindsOf, LARGE, MIDDLE, type Picture, PICTURES, SMALL, TWO } from "../core/pictures.ts"
import { type PondId, pondAt, PONDS } from "../core/ponds.ts"
import { type Cell, EMPTY, type Hint, isPad, LILY, OTHER, PEBBLE, pictureFor, type Round, STILL } from "../core/round.ts"
import { readWild, WILD_SIZES } from "../core/wild.ts"
import { friendCount, metCount, PAIRED, PEBBLED, playId, RINGED, SHOWN, SHOWN_AGAIN, SLEEPY, strangerId, TAUGHT } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { type Clear, shoreShare, drawAsleep, drawCreature, drawFirefly, drawHand, drawMark, drawPad, drawPebble, drawPond, drawStill, type Mark, PAD_EDGE, type PadId, PALETTE } from "./art.ts"
import { company, GATHERINGS, gathered, progress, Troupe } from "./gather.ts"
import { ENTRANCES, type Entrance, EXITS, type Exit, type LineForm, Manners, SINKS } from "./manners.ts"
import { type Gift, Seam, type Won } from "./seam.ts"
import { Sound } from "./sound.ts"
import { inLane, laneHolds, titlePlan } from "./title.ts"
import { asideOf, clueAt, layTable, loupeAt, numberAt, type Table, readRoom } from "./table.ts"
import { said } from "./words.ts"

type Screen = "home" | "book" | "strangers" | "looks" | "together" | "play" | "result" | "moment" | "end"
/** `other`: the second kind of pad. */
type Tool = "pad" | "other" | "pebble"
/** What one square is doing. */
type Bed = { readonly squash: Squash; /** 0 to 1 as a pad opens. */ grow: number; /** 1 to 0 as a pad goes under, */ sink: number; /** and which way it goes (`SINKS`). */ how: number; readonly turn: number }
/** One touch, from press to lift: a run is planted along one line, and a slip ends it. */
type Stroke = { first: number; axis: Line["axis"] | null; does: Tool | "lift" | null; ended: boolean; changed: boolean }
const newStroke = (): Stroke => ({ first: -1, axis: null, does: null, ended: false, changed: false })

const INK = "#eef3ea"
/** From the last pad to the card. */
const REVEAL = 3.4
/** The least a square may be for Play to lead there. */
export const LEAST = 20

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A pond at night", first: "home", pages: ["book", "strangers", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("pixelpond needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const calm = () => arcade.settings.reducedMotion
  const mark = (name: Mark, size = 24, color = INK) => icon(size, (c, s) => drawMark(c, name, s, color))
  const flies = (n: number, size: number, dozed = false, woke = false, stirs = 0) => h("span", { class: "flies", label: `${n} of 3 fireflies${stirs > 0 ? ", one stirring" : ""}`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    drawFirefly(c, s * 0.42, i < n ? 1 : i === n ? stirs * 0.6 : 0, 0.6, 0.98)
  }, `icon fly${i < n ? (woke && i === n - 1 ? " woke" : " lit") : dozed && i === n ? " dozed" : stirs > 0 && i === n ? " stirs" : ""}`)))
  const creatureArt = (p: Picture, size: number, cls = "icon creature") => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    drawCreature(c, p, s * 0.92, 0, { bend: 0 })
  }, cls)
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const lines = new Fresh()
  const marks = gridMarks({ ink: "#ffffff", edge: "#10202e" })

  // ─── The board ─────────────────────────────────────────────────────────────

  let round: Round | null = null
  let table: Table | null = null
  let beds: Bed[] = []
  let tool: Tool = "pad"
  let stroke = newStroke()
  /** The keys are moving the cursor. */
  let keyed = false
  let hint: Hint | null = null
  /** How much of it is told: its line, then its square. After that it points there again: the planting is the child's. */
  let told: 0 | 1 | 2 = 0
  /** What a pebble is for, shown until the child has put one down. */
  let pebbling: Hint | null = null
  let searched = false
  /** A number was touched: its line is lit for a moment. */
  let pointed: { readonly line: Line; left: number } | null = null
  /** On squares smaller than a finger a stroke is laid out first, and planted where it is lifted. */
  let reach: { readonly from: number; to: number; /** Begun by sliding from a first touch: back where it began, it is only a look. */ readonly slid: boolean } | null = null
  /** Where a finger came down on such a board, until it is seen to slide or lifts. */
  let down: { readonly cell: number; readonly x: number; readonly y: number } | null = null
  let finger = false
  /** The square a first touch has already sounded for. */
  let sounded = -1
  /** What the hand shows in the first two ponds, and a line lit for a child who has long done nothing in the next few. */
  let lesson: Hint | null = null
  let nudge: Hint | null = null
  let still = 0
  let busy = 0
  let time = 0
  /** Seconds since the last pad, or -1. */
  let reveal = -1
  let pond: PondId = "reed"
  let frame = { w: 1, h: 1 }
  let stage: Rect = { x: 0, y: 0, w: 1, h: 1 }
  /** Where the bar is read: the shore keeps out of it. */
  let clear: Clear = { top: 0, left: 0 }
  /** Lines just finished: their light fades. */
  const glows = new Map<string, number>()
  const manners = new Manners()
  /** How this one comes up and goes home. */
  let manner: { readonly entrance: Entrance; readonly exit: Exit } = { entrance: "swell", exit: "glide" }
  const keyOf = (l: Line) => `${l.axis}${l.at}`

  const bits = new Particles(
    {
      bubble: {
        colors: ["#dff6ff"],
        gravity: -70,
        drag: { x: 2, y: 0.8 },
        draw: (c, b, t) => {
          c.beginPath()
          c.arc(0, 0, b.r * (0.6 + t * 0.6), 0, Math.PI * 2)
          c.strokeStyle = b.color
          c.lineWidth = 1.6
          c.stroke()
        },
      },
      drop: {
        colors: ["#bfeaf0", "#e9fbf4"],
        gravity: 420,
        drag: { x: 0.6, y: 0 },
        draw: (c, b) => {
          c.beginPath()
          c.arc(0, 0, b.r, 0, Math.PI * 2)
          c.fillStyle = b.color
          c.fill()
        },
      },
      spark: {
        colors: ["#ffe27c", "#fff3bd"],
        gravity: -16,
        drag: { x: 1.4, y: 1.4 },
        draw: (c, b, t) => {
          c.beginPath()
          c.arc(0, 0, b.r * (1 - t * 0.5), 0, Math.PI * 2)
          c.fillStyle = b.color
          c.fill()
        },
      },
    },
    160,
  )

  const here = () => pondAt(friendCount(seam.save), seam.save.rounds)
  const live = () => round !== null && !round.done && shell.name === "play" && !shell.sheetOpen
  const hands = new GridHands({
    grid: () => (table as Table).grid,
    live,
    // Every square may be tried. What the water does then is the game's to say.
    allowed: () => true,
    on: "stroke",
    tell: (act: GridAct) => {
      if (act.kind === "act") {
        if (finger && !keyed && table?.grid.tight) reach ??= { from: act.cell, to: act.cell, slid: false }
        else touch(act.cell, tool)
      }
      else if (act.kind === "look") {
        // A mouse that only passes over is silent.
        if (act.asks) {
          if (sounded !== act.cell) sound.lift(panOf(act.cell))
          sounded = act.cell
        }
        else if (keyed) sound.step(act.cell)
        describe(act.cell)
      }
    },
  })
  function describe(cell: number): void {
    if (!round || !table) return
    const words = { [EMPTY]: "", [LILY]: "a pad", [PEBBLE]: "a pebble", [STILL]: "open water", [OTHER]: "a blossom" }
    const clue = (l: Line) => {
      const { clues } = round as Round
      const veil = (round as Round).lineDone(l) ? null : veilOf(clues, l)
      if (veil === "asleep") return "asleep"
      if (veil === "ring") return `${totalOf(clueOf(clues, l))} in all`
      return clueOf(clues, l).map((x) => (x < 0 ? `${-x} blossom` : String(x))).join(" ") || "0"
    }
    const [row, col] = [Math.floor(cell / round.n), cell % round.n]
    shell.canvas.setAttribute("aria-label", `${sayCell(table.grid, cell, words[round.cells[cell] ?? EMPTY])}. Row ${clue({ axis: "row", at: row })}. Column ${clue({ axis: "col", at: col })}.`)
  }
  /** What each kind of pad looks like: the one the child has chosen, and one that no eye takes for it. */
  const padId = (kind: 1 | 2): PadId => {
    const worn = seam.rack.wearing("pad") as PadId
    return kind === 1 ? worn : worn === "lotus" || worn === "ember" ? "lily" : "lotus"
  }
  const padIn = (c: Cell | undefined): PadId => padId(c === OTHER ? 2 : 1)
  const kindAt = (cell: number): 1 | 2 => (round?.answer[cell] === 2 ? 2 : 1)
  /** The tool for what a hint shows. */
  const toolFor = (h: Hint): Tool => (h.kind === "still" ? "pebble" : kindAt(h.cell) === 2 ? "other" : "pad")
  const panOf = (cell: number) => (round ? ((cell % round.n) / (round.n - 1) - 0.5) * 0.7 : 0)
  /** Pads side by side through this square: along the stroke, or the longer way. */
  function runAt(cell: number, axis: Line["axis"] | null): number {
    const r = round as Round
    const along = (way: Line["axis"]) => {
      const step = way === "row" ? 1 : r.n
      const k = way === "row" ? cell % r.n : Math.floor(cell / r.n)
      let n = 1
      for (let i = 1; i <= k && r.cells[cell - i * step] === r.cells[cell]; i++) n += 1
      for (let i = 1; i < r.n - k && r.cells[cell + i * step] === r.cells[cell]; i++) n += 1
      return n
    }
    return axis ? along(axis) : Math.max(along("row"), along("col"))
  }
  const splash = (cell: number, kind: "bubble" | "drop" | "spark", n: number) => {
    if (!table) return
    const { x, y } = centerOf(table.grid, cell)
    const s = table.grid.cw
    for (let i = bits.many(n, Math.ceil(n / 4)); i > 0; i--) bits.add(kind, x + (Math.random() - 0.5) * s * 0.5, y + (Math.random() - 0.5) * s * 0.3, (Math.random() - 0.5) * s * 3, (kind === "drop" ? -1.6 - Math.random() * 1.6 : -Math.random()) * s, 0.45 + Math.random() * 0.4, s * (0.03 + Math.random() * 0.04))
  }

  function touch(cell: number, how: Tool): void {
    const r = round
    if (!r || !live() || stroke.ended) return
    const first = stroke.first < 0
    if (first) stroke.first = cell
    else {
      // A run lies along one line: a finger that strays from it plants nothing beside it.
      const row = Math.floor(cell / r.n) === Math.floor(stroke.first / r.n)
      const col = cell % r.n === stroke.first % r.n
      stroke.axis ??= row ? "row" : col ? "col" : null
      if (stroke.axis === null || (stroke.axis === "row" ? !row : !col)) return
    }
    still = 0
    nudge = pebbling = null
    const was = r.cells[cell]
    stroke.does ??= was === PEBBLE ? "lift" : how
    const bed = beds[cell] as Bed
    if (stroke.does === "pad" || stroke.does === "other") {
      const out = r.plant(cell, stroke.does === "other" ? 2 : 1)
      if (out.kind === "pad") planted(cell, out.lines)
      else if (out.kind === "slip") {
        stroke.ended = stroke.changed = true
        // The other kind comes up in its place, or open water does.
        if (isPad(r.cells[cell])) bed.grow = 0
        else {
          bed.sink = 1
          bed.how = manners.sink()
        }
        for (const d of out.lines) glows.set(keyOf(d.line), 1)
        sound.slip(panOf(cell))
        gulp(cell)
        // Twice in a row, or nearly: here is a line that can be worked out.
        if (r.astray > 1 && !hint && !lesson) light(r)
        if (r.done) finish()
        refreshHud()
      } else if (first) nothing(cell)
    } else if ((stroke.does === "lift") === (was === PEBBLE)) {
      const out = r.pebble(cell)
      if (out.kind === "none") {
        if (first) nothing(cell)
        return
      }
      stroke.changed = true
      seam.see(PEBBLED)
      bed.squash.hit(0.3)
      if (out.kind === "pebble") sound.pebble(panOf(cell))
      else sound.lift(panOf(cell))
      refreshHud()
    }
    look()
    follow(r)
    refreshHud()
    describe(cell)
  }
  function nothing(cell: number): void {
    beds[cell]?.squash.hit(0.12)
    sound.none()
  }
  function planted(cell: number, done: readonly { readonly line: Line; readonly stilled: readonly number[] }[]): void {
    const bed = beds[cell] as Bed
    stroke.changed = true
    bed.grow = 0
    bed.squash.hit(0.42)
    busy = Math.min(1, busy + 0.16)
    sound.pad(runAt(cell, stroke.axis), panOf(cell))
    splash(cell, "drop", 6)
    for (const d of done) {
      glows.set(keyOf(d.line), 1)
      sound.line(d.line.at)
      answer(d.line, manners.line(), cell)
    }
    if (round?.done) finish()
  }
  let gulps = 0
  /** What comes up where a pad went down: a few bubbles, one large one and its small ones, or a ring of drops. */
  function gulp(cell: number): void {
    gulps += 1 + Math.floor(Math.random() * 2)
    if (gulps % 3 === 0) splash(cell, "bubble", 5 + Math.floor(Math.random() * 5))
    else if (gulps % 3 === 1 && table) {
      const { x, y } = centerOf(table.grid, cell)
      bits.add("bubble", x, y, 0, -table.grid.cw * 0.5, 0.9, table.grid.cw * 0.13)
      splash(cell, "bubble", 3)
    } else {
      splash(cell, "drop", 5)
      splash(cell, "bubble", 2)
    }
  }
  /** A line is finished, and answers in its own way. Its number is struck through whichever it is. */
  function answer(line: Line, form: LineForm, at: number): void {
    const r = round
    if (!r) return
    const pads = cellsOf(r.n, line).filter((i) => isPad(r.cells[i]))
    const ends = [pads[0], pads[pads.length - 1]] as [number, number]
    const each = (gap: number, tell: (cell: number) => void) => {
      if (calm()) return
      for (const [k, cell] of pads.entries()) waits.after(0.03 + k * gap, () => {
        if (round === r) tell(cell)
      }, `line ${keyOf(line)} ${k}`)
    }
    if (form === "glow") splash(at, "spark", 4)
    else if (form === "runner") each(0.05, (cell) => splash(cell, "spark", 1))
    else if (form === "bow") each(0.07, (cell) => beds[cell]?.squash.hit(0.34))
    else if (form === "ends") for (const cell of ends) splash(cell, "spark", 3)
    else each(0.03, (cell) => splash(cell, "drop", 2))
  }
  /** The finger is up: what it did is kept. */
  function lifted(): void {
    if (stroke.changed && !stroke.ended && (stroke.does === "pad" || stroke.does === "other")) round?.strokeWell()
    if (stroke.changed && round) seam.keep(round)
    stroke = newStroke()
  }

  /** The hint is about the board as it is now. What the child has done of it is gone from it. */
  function follow(r: Round): void {
    if (!hint) return
    const now = r.still(hint)
    hint = told === 2 && now?.cell !== hint.cell ? null : now
    if (!hint) told = 0
  }
  /** A line lit for a child who did not ask. */
  function light(r: Round): void {
    const next = r.hint()
    // That a pebble lies wrong is told only to one who asks.
    if (!next || next.kind === "lift") return
    nudge = next
    r.looked()
  }
  /** What the first ponds show, worked out again after everything that changes. */
  function look(): void {
    const veils = new Set(round?.clues.veils?.values())
    const taught = !round || (round.two ? seam.seen(PAIRED) : veils.size > 0 ? (!veils.has("asleep") || seam.seen(SLEEPY)) && (!veils.has("ring") || seam.seen(RINGED)) : round.n > 3 || seam.seen(TAUGHT))
    const next = round && !round.done && !taught ? round.hint() : null
    // One stroke at a time: what is of one kind, side by side.
    const step = next?.line.axis === "col" ? (round?.n ?? 1) : 1
    const along = next?.found.findIndex((c, i) => c !== next.cell + i * step || kindAt(c) !== kindAt(next.cell)) ?? -1
    lesson = next && { ...next, found: along < 0 ? next.found : next.found.slice(0, along) }
    if (lesson && round?.looks === 0) round.looked()
  }
  function askHint(): void {
    const r = round
    if (!r || !live()) return
    still = 0
    nudge = pebbling = null
    stroke = newStroke()
    if (!hint) {
      hint = r.hint()
      if (!hint) return
      told = 1
      r.looked()
      sound.hint()
    } else if (told === 1) {
      told = 2
      r.shown(hint)
      sound.hint()
    } else if (hint.kind === "still") {
      // Open water is something to know, not a move: it is told, and there is something else to ask about.
      const asked = hint
      hint = null
      told = 0
      if (r.take(asked).kind !== "none") {
        beds[asked.cell]?.squash.hit(0.3)
        sound.lift(panOf(asked.cell))
      }
    } else {
      beds[hint.cell]?.squash.hit(0.3)
      sound.hint()
    }
    seam.keep(r)
    refreshHud()
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  const colors = () => PALETTE[pond]
  const rounded = (x: number, y: number, w: number, hh: number, r: number) => {
    g.beginPath()
    g.roundRect(x, y, w, hh, r)
  }

  function drawBoard(): void {
    if (!round || !table) return
    const r = round
    const { grid, font } = table
    const { box, cw } = grid
    const p = colors()
    const fade = reveal < 0 ? 1 : Math.max(0, 1 - Math.max(0, reveal - 0.35) / 0.5)
    const shown = lesson ?? hint ?? nudge ?? pebbling
    const line = pointed?.line ?? shown?.line
    g.globalAlpha = fade
    // The line to look at: a band under its squares and its number.
    if (line && reveal < 0) {
      const { axis, at } = line
      const out = font * 0.4 + table[axis === "row" ? "across" : "down"] * Math.max(1, shownClue(r, line).length)
      g.fillStyle = p.light
      g.globalAlpha = 0.2 + (calm() ? 0.06 : 0.06 * Math.sin(time * 4))
      if (axis === "row") rounded(box.x - out, box.y + at * cw + 1, box.w + out + 3, cw - 2, cw * 0.24)
      else rounded(box.x + at * cw + 1, box.y - out, cw - 2, box.h + out + 3, cw * 0.24)
      g.fill()
      g.globalAlpha = fade
    }
    beds.forEach((bed, i) => {
      const c = cellRect(grid, i, Math.max(1, cw * 0.035))
      const { x, y } = centerOf(grid, i)
      g.fillStyle = p.bed
      rounded(c.x, c.y, c.w, c.h, cw * 0.2)
      g.fill()
      const was = r.cells[i]
      g.save()
      g.translate(x, y)
      if (isPad(was) && reveal < 0.75) {
        const size = calm() ? 1 : ease.over(bed.grow, 1.4)
        g.scale(bed.squash.x * size, bed.squash.y * size)
        if (reveal >= 0) g.globalAlpha = fade * Math.max(0, 1 - reveal / 0.75)
        const bob = calm() ? 0 : Math.sin(time * 1.3 + i * 1.7) * 0.05
        drawPad(g, padIn(was), cw * 0.43, bed.turn + bob)
      } else if (was === PEBBLE) {
        g.scale(bed.squash.x, bed.squash.y)
        if (hint?.kind === "lift" && told === 2 && hint.cell === i && !calm()) g.rotate(Math.sin(time * 9) * 0.16)
        drawPebble(g, cw * 0.56)
      } else if (was === STILL) {
        g.globalAlpha = fade * 0.5 * (1 - bed.sink)
        drawStill(g, cw * 0.42, p.ink)
        g.globalAlpha = fade
        if (bed.sink > 0) {
          const at = (SINKS[bed.how] as (typeof SINKS)[number])(1 - bed.sink)
          g.globalAlpha = fade * Math.min(1, bed.sink * 1.6)
          g.translate(at.x * cw, at.y * cw)
          g.rotate(at.turn)
          g.scale(at.wide, at.tall)
          drawPad(g, padId(1), cw * 0.43, bed.turn)
        }
      }
      g.restore()
    })
    g.globalAlpha = fade
    // Every five squares (four of eight) a wider gap to count from.
    if (r.n > 5) {
      const every = r.n === 8 ? 4 : 5
      g.fillStyle = p.light
      g.globalAlpha = fade * 0.6
      const w = Math.max(2, cw * 0.06)
      for (let k = every; k < r.n; k += every) {
        g.fillRect(box.x + k * cw - w / 2, box.y, w, box.h)
        g.fillRect(box.x, box.y + k * cw - w / 2, box.w, w)
      }
      g.globalAlpha = fade
    }
    drawClues(r, table, line ?? null, fade)
    if (shown && reveal < 0) drawShown(r, shown)
    if (reach) drawReach(r, table)
    else if (reveal < 0 && hands.shown) {
      if (hands.chosen !== null) {
        marks.chosen(g, grid, hands.chosen, calm() ? 0 : time)
        drawLoupe(hands.chosen)
      } else marks.cursor(g, grid, hands.cursor)
    }
    g.globalAlpha = 1
  }

  /** What stands beside a line: its runs, or while it is veiled one thing. */
  const shownClue = (r: Round, line: Line): readonly number[] => {
    const clue = clueOf(r.clues, line)
    return veilOf(r.clues, line) === null || r.lineDone(line) ? clue : [totalOf(clue)]
  }
  function drawClues(r: Round, t: Table, look: Line | null, fade: number): void {
    const p = colors()
    g.textAlign = "center"
    g.textBaseline = "middle"
    for (const line of linesOf(r.n)) {
      const clue = shownClue(r, line)
      const done = r.lineDone(line)
      const veil = done ? null : veilOf(r.clues, line)
      const lit = look?.axis === line.axis && look.at === line.at
      const glow = glows.get(keyOf(line)) ?? 0
      const pop = calm() ? 1 : 1 + glow * 0.35 + (lit ? 0.12 + 0.05 * Math.sin(time * 4) : 0)
      g.font = `800 ${t.font * pop}px ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif`
      const numbers = clue.length > 0 ? clue : [0]
      numbers.forEach((n, k) => {
        const { x, y } = clueAt(t, line, k, numbers.length)
        g.globalAlpha = fade * (done ? 0.42 + glow * 0.58 : 1)
        g.fillStyle = lit || glow > 0 ? p.light : p.ink
        if (veil === "asleep") {
          // It wakes when its line is finished.
          g.save()
          g.translate(x, y)
          drawAsleep(g, t.font * 0.5 * pop, lit ? p.light : p.ink)
          g.restore()
          return
        }
        if (veil === "ring") {
          g.strokeStyle = p.light
          g.lineWidth = Math.max(1.6, t.font * 0.11)
          g.beginPath()
          g.arc(x, y, t.font * 0.6, 0, Math.PI * 2)
          g.stroke()
          g.save()
          g.translate(x, y)
          g.scale(n > 9 ? 0.72 : 0.84, n > 9 ? 0.72 : 0.84)
          g.fillText(String(n), 0, t.font * 0.04)
          g.restore()
          return
        }
        if (n < 0) {
          // The second kind stands on a blossom of its own: a shape, not only a color.
          g.save()
          g.translate(x, y)
          g.fillStyle = PAD_EDGE[padId(2)]
          g.beginPath()
          for (let k = 0; k < 6; k++) g.ellipse(Math.cos(k * 1.047) * t.font * 0.29, Math.sin(k * 1.047) * t.font * 0.29, t.font * 0.24, t.font * 0.24, 0, 0, Math.PI * 2)
          g.fill()
          g.beginPath()
          g.ellipse(0, 0, t.font * (n < -9 ? 0.6 : 0.36), t.font * 0.4, 0, 0, Math.PI * 2)
          g.fill()
          g.restore()
          g.fillStyle = "#12222e"
        }
        g.fillText(String(Math.abs(n)), x, y + t.font * 0.04)
      })
      if (!done || clue.length === 0) continue
      // Finished is a stroke through it as well as a paler number.
      const a = clueAt(t, line, 0, numbers.length)
      const b = clueAt(t, line, numbers.length - 1, numbers.length)
      g.globalAlpha = fade * 0.75
      g.strokeStyle = p.light
      g.lineWidth = Math.max(1.6, t.font * 0.1)
      g.lineCap = "round"
      g.beginPath()
      if (line.axis === "row") {
        g.moveTo(a.x - t.font * 0.36, a.y)
        g.lineTo(b.x + t.font * 0.36, b.y)
      } else {
        g.moveTo(a.x, a.y - t.font * 0.44)
        g.lineTo(b.x, b.y + t.font * 0.44)
      }
      g.stroke()
    }
    g.globalAlpha = fade
  }

  /** What a hint proves, counted out: 1, 2, 3, as many as the number says. In a first pond a hand goes along them. */
  function drawShown(r: Round, shown: Hint): void {
    if (!table) return
    const { grid, font } = table
    const cw = grid.cw
    const hand = (x: number, y: number, press: 0 | 1) => {
      g.save()
      g.translate(x + cw * 0.08, y + cw * 0.12)
      // On small squares a small hand: it points at one, and hides none of the next.
      drawHand(g, cw < 32 ? cw * 1.3 : Math.max(48, cw * 0.72), press)
      g.restore()
    }
    if (shown.kind === "lift") {
      if (told < 2) return
      const { x, y } = centerOf(grid, shown.cell)
      hand(x, y, 1)
      return
    }
    const cells = shown === lesson ? shown.found : shown === hint && told < 2 ? [] : shown === nudge ? [] : [shown.cell]
    const per = 0.38
    const long = cells.length * per + 1.1
    const t = calm() ? long : time % long
    cells.forEach((cell, k) => {
      const up = Math.max(0, Math.min(1, (t - k * per) / 0.2))
      if (up === 0) return
      const { x, y } = centerOf(grid, cell)
      g.save()
      g.translate(x, y)
      g.scale(up, up)
      if (shown === pebbling) {
        g.globalAlpha = 0.7
        drawPebble(g, cw * 0.56)
        g.restore()
        return
      }
      if (shown.kind === "still") {
        drawStill(g, cw * 0.6, colors().light)
        g.restore()
        return
      }
      g.globalAlpha = 0.5
      drawPad(g, padId(kindAt(cell)), cw * 0.4, 0.4)
      g.restore()
      if (cells.length < 2) return
      // The pads already in the run are counted too.
      const before = r.cells.filter((c, i) => c === (kindAt(cell) === 2 ? OTHER : LILY) && i < cell && (shown.line.axis === "row" ? Math.floor(i / r.n) : i % r.n) === shown.line.at).length
      g.fillStyle = "#12222e"
      g.font = `800 ${Math.max(font, cw * 0.4)}px ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif`
      g.fillText(String(before + k + 1), x, y)
    })
    // For the pebble the hand waits until its button has been chosen: until then the button beckons.
    const asked = shown === hint && shown.kind === "pad" && tool === toolFor(shown)
    if (!(asked || (shown === lesson && (r.n === 3 || tool === toolFor(shown))) || (shown === pebbling && tool === "pebble")) || cells.length === 0) return
    const at = Math.max(0, Math.min(cells.length - 1, calm() ? 0 : t / per - 0.4))
    const from = centerOf(grid, cells[Math.floor(at)] as number)
    const to = centerOf(grid, cells[Math.ceil(at)] as number)
    const k = at % 1
    hand(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, t > long - 0.4 && !calm() ? 0 : 1)
  }

  /** The squares from where a stroke began to where the finger is, along one line. */
  function reached(r: Round): number[] {
    if (!reach) return []
    const { from, to } = reach
    const step = Math.floor(from / r.n) === Math.floor(to / r.n) ? 1 : r.n
    return Array.from({ length: Math.abs(to - from) / step + 1 }, (_, i) => from + i * step * Math.sign(to - from))
  }
  /** What will be planted when the finger lifts, and how many that makes, where no hand and no number is. */
  function drawReach(r: Round, t: Table): void {
    const { grid } = t
    const cw = grid.cw
    const cells = reached(r)
    const lifts = r.cells[cells[0] as number] === PEBBLE
    for (const cell of cells) {
      const c = cellRect(grid, cell, 1.5)
      const { x, y } = centerOf(grid, cell)
      if (r.cells[cell] === EMPTY && !lifts) {
        g.save()
        g.translate(x, y)
        g.globalAlpha = 0.75
        if (tool === "pebble") drawPebble(g, cw * 0.56)
        else drawPad(g, padId(tool === "other" ? 2 : 1), cw * 0.4, 0.4)
        g.restore()
      }
      g.strokeStyle = "#ffffff"
      g.lineWidth = 2
      rounded(c.x, c.y, c.w, c.h, cw * 0.2)
      g.stroke()
    }
    const at = asideOf(t, r.clues, stage)
    g.fillStyle = "#10202e"
    g.strokeStyle = colors().light
    g.lineWidth = 2.5
    g.beginPath()
    g.arc(at.x, at.y, at.r - 2, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.fillStyle = "#ffffff"
    g.font = `800 ${at.r * 1.1}px ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif`
    g.fillText(String(cells.length), at.x, at.y + 1)
  }
  /** On a phone's larger boards a square is smaller than a finger: the chosen one is shown again, large, clear of the hand. */
  function drawLoupe(cell: number): void {
    if (!round || !table) return
    const r = round
    const s = 26
    const wide = s * 3 + 8
    const { x, y } = loupeAt(table, r.n, cell, wide)
    g.save()
    g.fillStyle = "#10202e"
    rounded(x - wide / 2, y - wide / 2, wide, wide, 16)
    g.fill()
    g.lineWidth = 2.5
    g.strokeStyle = colors().light
    g.stroke()
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const [col, row] = [(cell % r.n) + dx, Math.floor(cell / r.n) + dy]
        if (col < 0 || row < 0 || col >= r.n || row >= r.n) continue
        const was = r.cells[row * r.n + col]
        g.save()
        g.translate(x + dx * s, y + dy * s)
        g.fillStyle = colors().bed
        rounded(-s / 2 + 1, -s / 2 + 1, s - 2, s - 2, 6)
        g.fill()
        if (isPad(was)) drawPad(g, padIn(was), s * 0.42, 0.4)
        else if (was === PEBBLE) drawPebble(g, s * 0.56)
        else if (was === STILL) drawStill(g, s * 0.4, colors().ink)
        if (dx === 0 && dy === 0) {
          g.strokeStyle = "#ffffff"
          g.lineWidth = 2.5
          rounded(-s / 2 + 1, -s / 2 + 1, s - 2, s - 2, 6)
          g.stroke()
        }
        g.restore()
      }
    g.restore()
  }

  /** The pads go, and what they were hiding opens its eyes and swims away. */
  function drawReveal(): void {
    if (!round || !table || reveal < 0) return
    const { box } = table.grid
    const t = reveal
    const away = calm() ? 0 : Math.max(0, Math.min(1, (t - 2) / 1.35))
    const come = Math.min(1, t / 0.7)
    const way = facing(round.picture)
    const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2]
    const back = manner.exit === "sidle" || manner.exit === "flick" ? -way : way
    const room = { way, off: (back > 0 ? frame.w - cx : cx) + box.w * 0.62, up: cy + box.h * 0.62, down: frame.h - cy + box.h * 0.62, size: box.w }
    const at = calm() ? null : away > 0 ? EXITS[manner.exit](away, room) : ENTRANCES[manner.entrance](come, room)
    g.save()
    g.globalAlpha = at ? at.alpha : come
    g.translate(cx + (at?.x ?? 0), cy + (at?.y ?? 0))
    if (at) {
      g.rotate(at.turn)
      g.scale(at.wide, at.tall)
      if (away > 0 && away < 0.9 && wake < t) {
        // What it leaves on the water.
        wake = t + 0.07
        const kind = manner.exit === "paddle" || manner.exit === "glide" || manner.exit === "hop" ? "drop" : manner.exit === "spiral" || manner.exit === "zigzag" ? "spark" : "bubble"
        bits.add(kind, cx + at.x + (Math.random() - 0.5) * box.w * 0.4, cy + at.y + box.h * 0.3 * at.tall, (Math.random() - 0.5) * 50, kind === "drop" ? -70 : -12, 0.7, 3 + Math.random() * 4)
      }
    }
    drawCreature(g, round.picture, box.w, time, { bend: calm() ? 0 : Math.max(0, Math.min(1, (t - 0.9) * 2)), shut: t < 0.8 || (t > 1.05 && t < 1.17) || (manner.exit === "sink" && away > 0.52 && away < 0.6) })
    g.restore()
  }

  /** Behind the title and the cards: friends already met go by, and a stranger's eyes. */
  type Swimmer = { readonly picture: Picture; readonly y: number; readonly speed: number; readonly size: number; readonly from: number }
  let swimmers: Swimmer[] = []
  function gather(): void {
    const met = [...seam.save.friends.slice(0, 5).flatMap((id) => pictureFor(id) ?? []), ...PICTURES.filter((p) => (seam.save.met[p.id] ?? 0) > 0)]
    const off = seam.save.rounds * 3
    const some = met.length <= 4 ? met : Array.from({ length: 4 }, (_, i) => met[(off + i * 5) % met.length] as Picture).filter((p, i, all) => all.indexOf(p) === i)
    swimmers = some.map((picture, i) => ({ picture, y: 0.24 + ((i * 0.377 + 0.1) % 0.62), speed: 13 + ((i * 7) % 11), size: 58 + picture.rows.length * 5, from: i * 0.31 }))
  }
  function drawFriends(): void {
    const t = calm() ? 6 : time
    const { w, h: hh } = frame
    if (shell.name === "home") {
      const { lanes } = titlePlan(stage, swimmers.length > 0)
      const all: readonly (Picture | null)[] = [...swimmers.map((s) => s.picture), ...new Array<null>(Math.min(8, seam.save.koi)).fill(null)]
      lanes.forEach((lane, l) => {
        const here = all.filter((_, i) => i % lanes.length === l).slice(0, laneHolds(stage, lane))
        here.forEach((one, i) => {
          const { x, alpha } = inLane(stage, lane, i, here.length, t)
          g.save()
          g.globalAlpha = alpha * 0.82
          g.translate(x, lane.y + Math.sin(t * 0.9 + i * 2.3) * 4)
          if (one) {
            g.scale(facing(one) * lane.way, 1)
            drawCreature(g, one, lane.size * (one.rows.length > 5 ? 1 : 0.84), t * 0.7 + i, { bend: calm() ? 0 : 0.8, shut: (t + i * 2.2) % 4.3 < 0.13 })
          } else {
            g.scale(lane.way, 1)
            g.translate(-13, -13)
            drawMark(g, "koi", 26, INK)
          }
          g.restore()
        })
      })
      return
    }
    for (const s of swimmers) {
      const span = w + s.size * 2
      const x = ((s.from * span + t * s.speed) % span) - s.size
      g.save()
      g.translate(x, s.y * hh + Math.sin(t * 0.6 + s.from * 9) * 10)
      g.scale(facing(s.picture), 1)
      drawCreature(g, s.picture, s.size, t * 0.7, { bend: calm() ? 0 : 0.8, shut: (t + s.from * 7) % 4.3 < 0.13 })
      g.restore()
    }
    for (let i = 0; i < Math.min(8, seam.save.koi); i++) {
      const a = t * (0.16 + i * 0.013) + i * 2.4
      g.save()
      g.translate(w * (0.5 + 0.42 * Math.cos(a)), hh * (0.5 + 0.36 * Math.sin(a * 1.3)))
      g.rotate(Math.atan2(Math.cos(a * 1.3) * hh * 0.47, -Math.sin(a) * w * 0.42))
      g.scale(-1, 1)
      g.translate(-15, -15)
      drawMark(g, "koi", 30, INK)
      g.restore()
    }
  }
  /** The title's own picture: five pads that bob, and two eyes between them that watch. */
  function drawTitle(): void {
    const t = calm() ? 1 : time
    const { x: cx, y: cy, s } = titlePlan(stage, swimmers.length > 0)
    const wearing = seam.rack.wearing("pad") as PadId
    for (const [i, [dx, dy]] of ([[-1.5, 0.35], [-0.72, -0.85], [0.8, -0.75], [1.55, 0.3], [0.05, 0.98]] as const).entries()) {
      const next = calm() ? 0 : Math.max(0, Math.sin(t * 1.4 - i * 1.25)) ** 8
      g.save()
      g.translate(cx + dx * s, cy + dy * s + Math.sin(t * 1.1 + i * 2) * 4)
      g.scale(1 + next * 0.12, 1 - next * 0.1)
      drawPad(g, wearing, s * 0.46, i * 1.3 + Math.sin(t * 0.5 + i) * 0.12)
      g.restore()
    }
    // Someone, up to the eyes in it.
    const open = t % 3.7 >= 0.14
    const peep = Math.sin(t * 0.5) * s * 0.1
    const sink = calm() ? 0 : Math.max(0, Math.sin(t * 0.37)) ** 6 * s * 0.12
    g.save()
    g.translate(cx + peep, cy + s * 0.2)
    g.fillStyle = "#5bbf8a"
    g.beginPath()
    g.ellipse(0, 0, s * 0.56, s * 0.36 - sink, 0, Math.PI, Math.PI * 2)
    g.closePath()
    g.fill()
    for (const side of [-1, 1]) {
      const [ex, ey] = [side * s * 0.27, -s * 0.31 + sink]
      g.fillStyle = "#5bbf8a"
      g.beginPath()
      g.arc(ex, ey, s * 0.21, 0, Math.PI * 2)
      g.fill()
      if (open) {
        g.fillStyle = "#f7fbff"
        g.beginPath()
        g.arc(ex, ey, s * 0.155, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "#13202e"
        g.beginPath()
        g.arc(ex + Math.sin(t * 0.5 + 0.6) * s * 0.05, ey + s * 0.02, s * 0.08, 0, Math.PI * 2)
        g.fill()
      } else {
        g.strokeStyle = "#13202e"
        g.lineWidth = s * 0.045
        g.lineCap = "round"
        g.beginPath()
        g.arc(ex, ey - s * 0.03, s * 0.12, 0.3, Math.PI - 0.3)
        g.stroke()
      }
    }
    g.strokeStyle = colors().moon
    g.lineCap = "round"
    for (const [wide, k] of [[0.74, 0.7], [0.98, 0.35]] as const) {
      g.globalAlpha = k
      g.lineWidth = s * 0.035
      g.beginPath()
      g.ellipse(0, s * 0.01, s * wide, s * wide * 0.17, 0, 0.12, Math.PI - 0.12)
      g.stroke()
    }
    g.restore()
  }

  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    drawPond(g, frame.w, frame.h, pond, calm() ? 2 : time, clear)
    // Fireflies keep to the edges, and behind the board.
    for (let i = 0; i < 6; i++) {
      const t = calm() ? i : time * 0.22 + i * 1.9
      const y = clear.top + (0.52 + 0.43 * Math.sin(t)) * (frame.h - clear.top)
      const x = i % 2 ? 0.965 + 0.025 * Math.sin(t * 2.1) : 0.035 + 0.025 * Math.sin(t * 2.3)
      // Beside a number a small light would read as part of it.
      const seen = shoreShare(clear, clear.left + x * (frame.w - clear.left), y)
      if (seen === 0) continue
      g.save()
      g.globalAlpha = seen
      // The meter's own three are not to be taken for these.
      g.translate(clear.left + x * (frame.w - clear.left), y)
      drawFirefly(g, 5, 0.55 + 0.45 * Math.sin(t * 5 + i), Math.sin(time * 40))
      g.restore()
    }
    if (shell.name === "play") {
      drawBoard()
      drawReveal()
    } else if (shell.name === "together") drawTogether()
    else {
      drawFriends()
      if (shell.name === "home") drawTitle()
    }
    bits.draw(g)
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    frame = { w, h: hh }
    const rooms = (shell.name === "home" ? titleRooms : playRooms)(w, hh, inset)
    stage = rooms.area
    if (round && stage.w > 60 && stage.h > 60) table = layTable(round.clues, stage)
    clear = shell.name !== "play" ? { top: 0, left: 0 } : rooms.wide ? { top: 0, left: rooms.bar.x + rooms.bar.w } : { top: rooms.bar.y + rooms.bar.h, left: 0 }
    if (table && round) clear = { ...clear, board: readRoom(table, round.clues) }
    shell.place(rooms)
    fitWordmark(shell.el)
    gatherIn()
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: false, onPixels: resize, onEffects: (share) => {
    bits.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`): it follows the hint, and now and then guesses. */
  const { pilot } = arcade.settings
  let act = 0

  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    always: (dt) => {
      time += dt
    },
    update: (dt) => {
      still += dt
      if (pointed) {
        pointed.left -= dt
        if (pointed.left <= 0) pointed = null
      }
      if (round && live() && round.n > 3 && !hint && !nudge && !lesson) {
        if (still > 11 && seam.save.rounds < 8) light(round)
        else if (still > 6 && !searched && !pebbling && seam.save.rounds > 2 && !seam.seen(PEBBLED) && !seam.seen(SHOWN_AGAIN)) {
          // Twice in all, and once in a pond. It is about the tool, and not counted as help; after that its button only beckons.
          searched = true
          pebbling = round.water()
          if (pebbling) {
            round.tipped = 1
            seam.see(seam.seen(SHOWN) ? SHOWN_AGAIN : SHOWN)
          }
        }
      }
      busy = Math.max(0, busy - dt * 0.12)
      if (reveal >= 0) reveal += dt
      for (const bed of beds) {
        bed.squash.update(dt, calm())
        bed.grow = Math.min(1, bed.grow + dt * 5)
        bed.sink = calm() ? 0 : Math.max(0, bed.sink - dt * 1.5)
      }
      for (const [key, v] of glows) if (v - dt * 1.2 <= 0) glows.delete(key)
      else glows.set(key, v - dt * 1.2)
      bits.calm = calm()
      bits.update(dt)
      if (shell.name === "together" && troupe && !calm()) for (const i of troupe.update(dt)) if (cast[i]?.met) sound.friend(i)
      if (!round || shell.name !== "play") return
      sound.feel(round.share, busy, round.asleep)
      showTime()
      if (!pilot || !live()) return
      act += dt
      if (act < 0.55) return
      act = 0
      const next = round.hint()
      if (!next) return
      stroke = newStroke()
      touch(next.cell, toolFor(next))
      lifted()
    },
    draw,
  })

  // ─── Screens ───────────────────────────────────────────────────────────────

  function showHome(): void {
    waits.cancel()
    leave()
    pond = here().id
    sound.place(pond)
    gather()
    sound.to("title")
    const kept = seam.save.open.some((k) => k.aside === 0)
    shell.show(
      "home",
      wordmark("Pixelpond"),
      homeFoot(playButton(shell, { art: mark("play", 30, "#10202e"), text: "Play", sub: kept ? "Go on" : here().name, on: playNext }), [
        tile(shell, { id: "book", art: mark("book", 34), name: "Book", sub: metCount(seam.save) > 0 ? `${metCount(seam.save)} of ${PICTURES.length}` : null, on: () => seam.whenLoaded(() => showBook("small")) }),
        tile(shell, { id: "strangers", art: mark("stranger", 34), name: "Strangers", on: () => seam.whenLoaded(showStrangers) }),
        tile(shell, { id: "swim", art: mark("together", 34), name: "Together", on: () => seam.whenLoaded(() => showTogether(latest())) }),
        tile(shell, { id: "looks", art: mark("pad", 34), name: "Pads", on: () => seam.whenLoaded(showLooks) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  const hudLeft = h("div", { class: "hud-left" })
  const hudFlies = h("div", { class: "hud-flies" })
  const strip = h("div", { class: "strip" })
  /** From the title, before the save has come: the pond is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(playId(seam.save, fits)))
  /** Its squares can be read and touched in this frame. */
  const fits = (id: string): boolean => {
    const picture = pictureFor(id)
    if (!picture) return false
    return layTable(cluesOf(picture.rows.length, kindsOf(picture)), playRooms(frame.w, frame.h, shell.insets()).area).grid.cw >= LEAST
  }
  const start = (id: string) => seam.startRound(() => {
    waits.cancel()
    leave()
    seam.dropOffer()
    round = seam.round(id)
    pond = here().id
    sound.place(pond)
    beds = round.cells.map((_, i) => ({ squash: new Squash(380, 0.32), grow: 1, sink: 0, how: 0, turn: (i * 2.399) % 6.28 }))
    tool = "pad"
    stroke = newStroke()
    hint = nudge = pebbling = null
    searched = false
    told = 0
    pointed = reach = down = null
    sounded = -1
    glows.clear()
    bits.clear()
    hands.letGo()
    hands.cursor = 0
    still = busy = act = 0
    reveal = -1
    look()
    shell.hud.replaceChildren(h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 24)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: here().name }), hudLeft), hudFlies), strip)
    sound.to("play")
    shell.canvas.setAttribute("aria-label", `A pond of ${round.n} by ${round.n}. Arrows move, Space plants, X puts a pebble, H is a hint.`)
    // A second tap meant for Play would plant something.
    shell.play("play", { settle: true })
    layTools(round)
    refreshHud()
    resize()
  })
  /** The host's bar shows the time; a host that does not, gets it here. */
  function showTime(): void {
    const left = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
    if (hudLeft.textContent !== left) hudLeft.textContent = left
  }
  let lit = 0
  /** How near the sleeper is to waking, as it is shown. */
  let stirring = 0
  function refreshHud(): void {
    if (!round) return
    showTime()
    const { stirs } = round
    if (lit !== round.glow) {
      const [wakes, dozes] = [lit > 0 && lit < round.glow, lit > round.glow]
      hudFlies.replaceChildren(flies(round.glow, 34, dozes, wakes, stirs))
      if (wakes) sound.wake()
      else if (dozes) sound.doze()
    } else if (stirs !== stirring) {
      // Each proof finished shows: a wing, a little light.
      hudFlies.replaceChildren(flies(round.glow, 34, false, false, stirs))
      if (stirs > stirring) sound.stir(stirs)
    }
    lit = round.glow
    stirring = stirs
    // The buttons stay, so the focus does: only what they say changes.
    for (const [t, button] of [["pad", tools?.pad], ["other", tools?.other], ["pebble", tools?.pebble]] as const) {
      button?.classList.toggle("on", tool === t)
      button?.setAttribute("aria-pressed", String(tool === t))
      // In the first pond of two kinds, the one that is wanted now.
      const wanted = lesson ?? (told === 2 && hint?.kind === "pad" ? hint : null)
      button?.classList.toggle("beckon", wanted ? tool !== t && toolFor(wanted) === t : t === "pebble" && tool !== t && !seam.seen(PEBBLED) && seam.save.rounds > 2)
    }
    tools?.hint.classList.toggle("on", told > 0)
    tools?.hint.setAttribute("aria-label", ["Hint: where to look", "Show me the square", hint?.kind === "still" ? "Let the water go still" : "Point to it again"][told] as string)
  }
  let tools: { readonly pad: HTMLButtonElement; readonly other: HTMLButtonElement | null; readonly pebble: HTMLButtonElement; readonly hint: HTMLButtonElement } | null = null
  /** The first two ponds are planted and nothing else: no tools to choose from yet. */
  function layTools(r: Round): void {
    lit = stirring = 0
    if (r.n === 3) {
      tools = null
      strip.replaceChildren()
      return
    }
    const pick = (t: Tool, label: string, art: HTMLElement) => shell.button(`tool ${t}`, { label, on: () => choose(t) }, art)
    tools = { pad: pick("pad", "Plant pads", padArt(padId(1), 36, "icon")), other: r.two ? pick("other", "Plant the other kind", padArt(padId(2), 36, "icon")) : null, pebble: pick("pebble", "Pebble: not here", mark("pebble", 36)), hint: shell.button("tool hint", { quiet: true, on: askHint }, mark("hint", 36)) }
    strip.className = `strip${r.two ? " four" : ""}`
    strip.replaceChildren(...[tools.pad, tools.other, tools.pebble, tools.hint].filter((b) => b !== null))
  }
  function choose(t: Tool): void {
    tool = t
    refreshHud()
    shell.canvas.focus({ preventScroll: true })
  }
  /** The pond is left: what was done in it is kept, and its round is over. */
  function leave(): void {
    if (round && !round.done) {
      seam.keep(round)
      seam.endRound(0)
    }
    round = null
    table = null
    beds = []
    lesson = hint = nudge = pebbling = null
    told = 0
    pointed = reach = null
    reveal = -1
  }
  function openMenu(): void {
    if (!round || round.done || arcade.over) return
    hands.letGo()
    reach = null
    lifted()
    shell.openSheet(
      menuSheet(
        "Pixelpond",
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        round.n > 3 ? shell.button("secondary", { on: another }, mark("stranger", 24), h("span", { text: "Someone else" })) : null,
        shell.button("secondary", { on: showHome }, mark("home", 22), h("span", { text: "Home" })),
      ),
    )
  }

  /** A child who is tired of this one meets a stranger no larger; this one waits, and Play leaves it alone until it is chosen again. */
  function another(): void {
    if (!round) return
    const { n } = round
    seam.putAside(round)
    seam.endRound(0)
    round = null
    start(strangerId(seam.save, n > 8 ? 8 : 5))
  }

  let wake = 0
  let last: { readonly won: Won; readonly picture: Picture; readonly line: string; readonly news: readonly string[] } | null = null
  /** The picture is whole and the pond says so: it is kept now, and the card comes when the creature has gone by. */
  function finish(): void {
    const done = round
    if (!done || arcade.over || reveal >= 0) return
    reveal = 0
    hint = lesson = nudge = pebbling = null
    told = 0
    pointed = reach = null
    hands.letGo()
    manner = manners.reveal(done.picture)
    wake = 0
    if (done.picture.id === (FIRST[FIRST.length - 1] as Picture).id) seam.see(TAUGHT)
    seam.win(
      () => seam.finish(done),
      (won) => {
        const line = lines.from(said(done, won.first))
        sound.win()
        if (table) for (let i = 0; i < done.n; i++) splash(i * done.n + ((i * 3) % done.n), "spark", 3)
        waits.after(REVEAL, () => {
          last = { won, picture: done.picture, line, news: seam.tellNews(2) }
          gather()
          showCard(false)
          if (pilot) waits.after(3, playNext, "pilot")
        }, "finish")
      },
    )
  }
  const newsRow = (key: string): HTMLElement | null => {
    const [kind, id] = key.split(":") as [string, string]
    if (kind === "pond") {
      const p = PONDS.find((x) => x.id === id)
      return p ? h("div", { class: "news" }, icon(34, (c, s) => pondArt(c, s, p.id)), h("span", { text: p.name })) : null
    }
    if (kind === "swim") {
      const what = GATHERINGS.find((x) => x.id === id)
      return what ? h("div", { class: "news" }, mark("together", 30), h("span", { text: what.name })) : null
    }
    const look = WARDROBE.find("pad", id)
    return look ? h("div", { class: "news" }, padArt(id as PadId, 34, "icon"), h("span", { text: look.name })) : null
  }
  const pondArt = (c: CanvasRenderingContext2D, s: number, id: PondId) => {
    const p = PALETTE[id]
    c.fillStyle = p.near
    c.beginPath()
    c.arc(s / 2, s / 2, s * 0.46, 0, 7)
    c.fill()
    c.fillStyle = p.moon
    c.beginPath()
    c.arc(s * 0.38, s * 0.36, s * 0.13, 0, 7)
    c.fill()
    c.translate(s * 0.55, s * 0.66)
    drawStill(c, s * 0.5, p.light)
  }
  function showCard(again: boolean): void {
    if (!last) return
    round = null
    const { won, picture, line, news } = last
    if (!again) sound.to("play")
    shell.show(
      "result",
      resultCard(
        "met-card",
        [creatureArt(picture, 132, "icon creature big"), cardTitle(picture.name), flies(won.glow, 40), cardSaid(line)],
        [
          news.length > 0 ? h("div", { class: "news-row" }, ...news.map(newsRow)) : null,
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 26)),
            shell.button("primary", { on: playNext }, mark("play", 22, "#10202e"), h("span", { text: "Next" })),
          ),
        ],
        again,
      ),
    )
    resize()
    refreshOffer()
    if (!again) for (let i = 0; i < won.glow; i++) waits.after(0.25 + i * 0.22, () => sound.tick(i), `fly${i}`)
  }
  const refreshOffer = () => syncOffer(shell.name === "result" ? shell.el.querySelector(".card-side") : null, seam.onOffer, () => shell.button("offer", { on: () => void openBasket() }, mark("basket", 28, "#10202e"), h("span", { text: "Open the basket" })))

  function openBasket(): Promise<void> {
    sound.to("problem")
    return take(seam, () => seam.openBasket(), {
      back: () => {
        sound.to("play")
        refreshOffer()
      },
      meant: showMoment,
    })
  }
  function showMoment({ outcome, given, secondsAdded }: Granted<Gift | null>): void {
    const good = outcome === "correct"
    sound.to("play")
    if (good) sound.gift()
    else sound.soft()
    const look = given?.look
    const art = look ? padArt(look.id as PadId, 128, "icon") : mark(good ? "koi" : "basket", 112)
    shell.moment("moment", (skip) => momentCard({ good, word: look ? look.name : good ? "A koi for your pond" : "The basket floats on", sub: good ? null : "It will come by again.", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.8, () => showCard(true))
  }

  // ─── Pages ─────────────────────────────────────────────────────────────────

  const PAGES = { small: [...FIRST, ...SMALL], middle: MIDDLE, large: LARGE, two: TWO } as const
  type Page = keyof typeof PAGES | "friends"
  let page: Page = "small"
  function showBook(which: Page): void {
    leave()
    page = which
    sound.to("shelf")
    const { met } = seam.save
    const pictures = which === "friends" ? seam.save.friends.slice(0, 14).flatMap((id) => pictureFor(id) ?? []) : PAGES[which]
    const cells = pictures.map((p) => {
      // A stranger once met is a friend, however it went.
      const best = which === "friends" ? 3 : (met[p.id] ?? 0)
      return level(shell, { cls: "leafing", open: best > 0, chosen: false, label: best > 0 ? `${p.name}${which === "friends" ? "" : `, ${best} of 3 fireflies`}. Play again` : "Not met yet", on: () => start(p.id) }, best > 0 ? creatureArt(p, 90) : icon(60, (c, s) => {
        c.globalAlpha = 0.5
        drawMark(c, "stranger", s, "#8fa2b8")
      }, "icon ask"), best > 0 && which !== "friends" ? flies(best, 16) : null)
    })
    const n = { small: 5, middle: 8, large: 10, two: 0 }
    shell.show("book", topbar(tabs<Page>(shell, "sizes", [...(Object.keys(PAGES) as (keyof typeof PAGES)[]).map((id) => ({ id, ...(id === "two" ? { label: "Two kinds of pad", content: [padArt(padId(1), 20, "icon"), padArt(padId(2), 20, "icon")] } : { label: `${n[id]} by ${n[id]}`, content: [sizeArt(n[id], 24), String(n[id])] }) })), ...(seam.save.friends.length > 0 ? [{ id: "friends" as const, label: "Strangers met", content: [mark("stranger", 28)] }] : [])], which, showBook), close()), fill("", h("div", { class: `leaves n${which === "friends" ? 14 : cells.length}` }, ...cells)))
  }
  /** A size, drawn as a few of its squares. */
  const sizeArt = (n: number, size: number) => icon(size, (c, s) => {
    const k = n === 5 ? 2 : n === 8 ? 3 : 4
    const w = s / k
    for (let i = 0; i < k * k; i++) {
      c.fillStyle = (i * 5) % 3 ? "#8ad66e" : "#3b6a78"
      c.beginPath()
      c.roundRect((i % k) * w + 1, Math.floor(i / k) * w + 1, w - 2, w - 2, w * 0.25)
      c.fill()
    }
  })
  /** Creatures nobody has drawn: a new one, whatever the size. */
  function showStrangers(): void {
    leave()
    sound.to("shelf")
    const next = WILD_SIZES.map((n) => {
      const id = strangerId(seam.save, n)
      const begun = seam.save.open.some((k) => k.id === id)
      return level(shell, { cls: "size", open: true, chosen: begun, label: `A stranger, ${n} by ${n}${begun ? ", begun" : ""}`, on: () => start(id) }, sizeArt(n, 64), h("strong", { text: `${n} × ${n}` }))
    })
    shell.show("strangers", topbar("Strangers", close()), fill("", h("div", { class: "sizes-grid" }, ...next)))
  }

  // ─── Friends together ──────────────────────────────────────────────────────

  let troupe: Troupe | null = null
  let cast: { readonly picture: Picture; readonly met: boolean }[] = []
  let gathering = 0
  let ready = false
  let visits = 0
  /** Where the troupe is: under the bar, over the bottom edge. */
  const ground = (): Rect => {
    const inset = shell.insets()
    return { x: inset.left + 6, y: inset.top + 74, w: frame.w - inset.left - inset.right - 12, h: frame.h - inset.top - inset.bottom - 90 }
  }
  /** The gathering that came last, or the first there will be. */
  const latest = () => Math.max(0, GATHERINGS.findLastIndex((x) => gathered(seam.save).includes(x)))
  function showTogether(i: number): void {
    leave()
    gathering = (i + GATHERINGS.length) % GATHERINGS.length
    const what = GATHERINGS[gathering] as (typeof GATHERINGS)[number]
    const [have, need] = progress(seam.save, what)
    ready = have >= need
    visits += 1
    cast = company(seam.save, what, visits).flatMap((id) => {
      const picture = pictureFor(id)
      return picture ? [{ picture, met: readWild(id) !== null || (seam.save.met[id] ?? 0) > 0 }] : []
    })
    sound.to("shelf")
    const turn = (by: 1 | -1) => showTogether(gathering + by)
    const name = shell.button("swim-name", { quiet: true, label: `${what.name}${ready ? "" : `: ${have} of ${need} friends met`}`, attrs: { "data-main": "" }, on: () => stir(frame.w / 2, frame.h / 2) }, h("span", { text: ready ? what.name : "Who will come?" }), ready ? null : h("small", { text: `${have} of ${need}` }))
    shell.show("together", h("div", { class: "topbar" }, turnButton(shell, -1, mark("left", 22), turn), name, turnButton(shell, 1, mark("right", 22), turn), close()))
    resize()
  }
  function gatherIn(): void {
    const what = GATHERINGS[gathering]
    if (shell.name !== "together" || !what || cast.length === 0) {
      troupe = null
      return
    }
    const { w, h: hh } = ground()
    // Before they have all come, those who have wait in a row.
    if (w > 80 && hh > 80) troupe = new Troupe(ready ? what.act : "sing", cast.length, w, hh)
  }
  /** A touch: one leaps with its note, and the others follow in their own way. */
  function stir(x: number, y: number): void {
    if (!troupe) return
    const { x: gx, y: gy } = ground()
    const i = troupe.touch(x - gx, y - gy)
    sound.friend(i)
    const at = troupe.places[i]
    if (at) for (let k = bits.many(8, 2); k > 0; k--) bits.add("drop", gx + at.x + (Math.random() - 0.5) * troupe.size * 0.6, gy + at.y + troupe.size * 0.3, (Math.random() - 0.5) * 160, -90 - Math.random() * 130, 0.7, 2 + Math.random() * 3)
  }
  function drawTogether(): void {
    if (!troupe) return
    const { x, y } = ground()
    const t = calm() ? 1 : time
    const { size } = troupe
    troupe.places.forEach((at, i) => {
      const one = cast[i]
      if (!one) return
      g.save()
      g.translate(x + at.x, y + at.y)
      g.strokeStyle = colors().moon
      g.globalAlpha = 0.35 * (1 - at.hop * 0.7)
      g.lineWidth = 2
      g.beginPath()
      g.ellipse(0, size * 0.44, size * (0.42 + at.hop * 0.12), size * 0.08, 0, 0, Math.PI * 2)
      g.stroke()
      g.globalAlpha = 1
      g.translate(0, -at.hop * size * 0.42)
      g.rotate(at.turn)
      g.scale(at.way * facing(one.picture), 1)
      drawCreature(g, one.picture, size * 0.86, t + i, { bend: calm() ? 0 : 0.5, ...(one.met ? { shut: (t + i * 1.7) % 4.1 < 0.13 } : { shade: colors().reeds }) })
      g.restore()
    })
  }

  const padArt = (id: PadId, size: number, cls = "swatch-art") => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    drawPad(c, id, s * 0.42, 0.35)
  }, cls)
  function showLooks(): void {
    leave()
    sound.to("shelf")
    const wearing = seam.rack.wearing("pad")
    const cells = seam.rack.shop("pad").map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const byGlow = item.earn !== null && "glow" in item.earn
      const goal = item.earn && !e.have ? { art: byGlow ? mark("hint", 20) : mark("creature", 20), have, need, what: byGlow ? "fireflies" : "friends" } : null
      return lookCard(shell, { name: item.name, art: padArt(item.id as PadId, 104), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal, price: e.price, action: e.action, format, words: { on: "planted now", wear: "plant it" }, take: () => void takeLook(item.id, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    shell.show("looks", topbar("Pads", close()), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: "look-grid" }, ...cells)))
  }
  async function takeLook(id: string, action: "wear" | "buy" | null): Promise<void> {
    if (action === "wear") seam.rack.wear("pad", id)
    else if (action === "buy") await seam.rack.buy("pad", id)
    if (arcade.over || shell.name !== "looks") return
    sound.pad(3, 0)
    shell.again(showLooks, ".look.chosen")
  }

  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([{ art: mark("creature", 28), text: "Friends found", n: visit.met }, { art: mark("again", 28), text: "Friends seen again", n: visit.again }, { art: mark("hint", 28), text: "Fireflies", n: visit.glow }], format)
    shell.show("end", resultCard("end-card", [cardTitle("Good night, pond"), ...rows], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  listen(arcade, shell.canvas, (a) => {
    if (shell.name === "home") {
      if (a.kind === "press") playNext()
      return
    }
    if (shell.name === "together") {
      if (a.kind === "press") stir(a.x, a.y)
      return
    }
    if (shell.name !== "play" || !table) return
    if (reveal >= 0) {
      if (a.kind === "press") waits.hurry("finish", 0.1, REVEAL - 1)
      return
    }
    if (a.kind === "press" && !reach) {
      finger = a.by === "touch"
      sounded = -1
      lifted()
      // A finger on a number counts with it: its line lights, and nothing is planted.
      const line = numberAt(table.grid, a.x, a.y)
      if (line) {
        pointed = { line, left: 2.5 }
        still = 0
        sound.step(line.at)
        return
      }
    }
    // A finger that slides along a line from its first touch lays the stroke out at once: the lift still allows a change of mind.
    if (a.kind === "press") down = finger && table.grid.tight && !reach ? { cell: cellAt(table.grid, a.x, a.y), x: a.x, y: a.y } : null
    else if (a.kind === "move" && down && !reach && round && down.cell >= 0) {
      const over = cellAt(table.grid, a.x, a.y, 1e4)
      const same = Math.floor(over / round.n) === Math.floor(down.cell / round.n) || over % round.n === down.cell % round.n
      if (over !== down.cell && same && Math.hypot(a.x - down.x, a.y - down.y) > TAP_PX) {
        reach = { from: down.cell, to: down.cell, slid: true }
        hands.letGo()
      }
    }
    if (reach && round && (a.kind === "move" || a.kind === "release")) {
      const over = cellAt(table.grid, a.x, a.y, 1e4)
      const [dc, dr] = [(over % round.n) - (reach.from % round.n), Math.floor(over / round.n) - Math.floor(reach.from / round.n)]
      const to = reach.from + (Math.abs(dc) >= Math.abs(dr) ? dc : dr * round.n)
      if (to !== reach.to) sound.step(to)
      reach.to = to
    }
    if (!reach?.slid) hands.hand(a)
    if (a.kind !== "release" && a.kind !== "cancel") return
    down = null
    if (reach && round && a.kind === "release" && !(reach.slid && reach.to === reach.from)) {
      const cells = reached(round)
      reach = null
      for (const cell of cells) touch(cell, tool)
    }
    reach = null
    lifted()
  })
  shell.keys({
    playing: () => shell.name === "play",
    play: (event) => {
      if (reveal >= 0 || !table) return false
      const key = event.key.toLowerCase()
      if (key === "h") {
        if (round && round.n > 3) askHint()
        return true
      }
      lifted()
      if (key === "x" || key === "p" || (key === "c" && round?.two)) {
        if (hands.shown) touch(hands.cursor, key === "c" ? "other" : "pebble")
        else hands.key({ key: "Enter", repeat: false })
        lifted()
        return true
      }
      keyed = true
      const used = hands.key(event)
      keyed = false
      lifted()
      return used
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered || shell.name === "together") showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  wireHost(arcade, seam, {
    settings: resize,
    wallet: () => {
      if (shell.name === "looks") showLooks()
    },
    save: () => {
      if (shell.name === "home") showHome()
      else if (shell.name === "looks") showLooks()
      else if (shell.name === "book") showBook(page)
      else if (shell.name === "strangers") showStrangers()
    },
    problems: refreshOffer,
    timeUp: () => {
      waits.cancel()
      // A pond half planted is kept as it is, and waits.
      leave()
      // So is all else this visit has, whether or not a pad was planted.
      if (seam.isLoaded) void seam.store()
      showEnd()
      draw()
    },
  })

  let fingerAt: number | null = null
  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => (shell.name === "play" && table ? gridTouch(table.grid, "a square") : null),
    start,
    /** The card of a creature, a line and news of the script's choosing: the longest there are. */
    card: (id: string, line: string, news: readonly string[]) => {
      const picture = pictureFor(id)
      if (!picture) throw new Error(`no creature is called ${id}`)
      last = { won: { glow: 3, first: true }, picture, line, news }
      showCard(false)
    },
    state: () => ({ stirs: round?.stirs ?? 0, asleep: round?.asleep ?? 0, manner: reveal >= 0 ? `${manner.entrance} ${manner.exit}` : "", glow: round?.glow ?? 0, two: round?.two ?? false, tool, troupe: troupe?.places.map((p) => ({ ...p })) ?? null, told, shows: pebbling?.cell ?? null, lesson: lesson?.found ?? null, lit: (hint ?? nudge)?.line ?? pointed?.line ?? null, looks: round?.looks ?? 0, leans: round?.leans ?? 0, cells: round?.cells.join("") ?? "", id: round?.picture.id ?? "", hint: round?.hint() ?? null, box: table?.grid.box ?? null, tight: table?.grid.tight ?? false }),
    /** The shore of another pond, for its picture. */
    shore: (id: PondId) => {
      pond = id
      draw()
    },
    /** A finger on the pond itself, through these squares, and up again or not. */
    finger: (cells: readonly number[], up: boolean) => {
      if (!table || !round) return
      const { box, cw } = table.grid
      const { n } = round
      const at = (cell: number) => ({ clientX: box.x + ((cell % n) + 0.5) * cw, clientY: box.y + (Math.floor(cell / n) + 0.5) * cw })
      const send = (type: string, cell: number) => shell.canvas.dispatchEvent(new PointerEvent(type, { ...at(cell), pointerId: 1, pointerType: "touch", button: 0, buttons: type === "pointerup" ? 0 : 1, bubbles: true }))
      for (const cell of cells) {
        send(fingerAt === null ? "pointerdown" : "pointermove", cell)
        fingerAt = cell
      }
      if (!up || fingerAt === null) return
      send("pointerup", fingerAt)
      fingerAt = null
    },
    /** Guesses until a firefly sleeps. */
    doze: () => {
      const r = round
      if (r) for (const [i, on] of r.answer.entries()) if (!on && r.glow === 3) test.plant(i)
    },
    /** What the numbers prove, planted a pad at a time, until the meter shows this. */
    until: (cls: string) => {
      for (let k = 0; k < 90 && round && !round.done && !hudFlies.querySelector(`.${cls}`); k++) {
        const next = round.hint()
        if (!next) return
        if (next.kind === "still") round.take(next)
        else test.plant(next.cell)
      }
    },
    /** One square, as a stroke of its own. */
    plant: (cell: number) => {
      stroke = newStroke()
      touch(cell, "pad")
      lifted()
    },
    win: () => {
      while (round && !round.done) {
        const next = round.hint()
        if (!next) break
        stroke = newStroke()
        touch(next.cell, toolFor(next))
        lifted()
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
    (error: unknown) => console.error("[pixelpond] could not load the save", error),
  )
}
