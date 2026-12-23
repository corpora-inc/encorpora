// Flipfinch: the screens, and the parts wired together.
//
// Title (Play, Gardens, Feathers, Looks) → a match → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease, Particles } from "../../../../parts/fx/index.ts"
import { centerOf, colOf, fitGrid, type Grid, type GridAct, GridHands, gridMarks, gridTouch, rowOf, sayCell } from "../../../../parts/grid/index.ts"
import { listen } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh } from "../../../../parts/rng/index.ts"
import { Search } from "../../../../parts/search/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { badge, cardActions, cardSaid, cardTitle, clockText, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, playButton, playRooms, points, resultCard, Shell, syncOffer, tabs, tile, titleRooms, topbar, turnButton, wordmark } from "../../../../parts/shell/index.ts"
import { otherSide, type Side } from "../../../../parts/turns/index.ts"
import { birdOf, deal, emptyLeft, gardenName, place, riddleAgain, riddleAnswer, RIDDLES, riddleShut, riddleTurns, rulesOf, type State, turning } from "../core/board.ts"
import { type Feat, FEATS } from "../core/feats.ts"
import { canHint, childMove, type Hint, hintFor, hintsIn, hintsLeft, hintsNear, hintsOpen, type RivalId, rivalOf, RIVALS } from "../core/rivals.ts"
import { isOpen, RIDDLE_STOP, riddleRound, riddlesMet, stopAt, stopsWon, TOUR } from "../core/tour.ts"
import { featsFound, GOLD } from "../save.ts"
import { type Shelf, WARDROBE } from "../wardrobe.ts"
import { COATS, type CoatId, drawFinch, drawRival, KINDS, LINE, type Mood } from "./birds.ts"
import { drawDeed, drawStood } from "./deeds.ts"
import { Flock, turnPose } from "./flock.ts"
import { handFrom } from "./hand.ts"
import { EVEN, LOST, SOLVED, WON } from "./lines.ts"
import { drawMark, type Mark } from "./marks.ts"
import { BITS, type GardenLook, type LatticeId, paintGarden, paintLattice, SKIES } from "./scene.ts"
import { type BasketAnswer, type Ended, Seam, type Table } from "./seam.ts"
import { FOUND, lineOf, RIDDLE, type Said } from "./voices.ts"
import { Sound } from "./sound.ts"

type Screen = "home" | "map" | "feathers" | "looks" | "play" | "result" | "moment" | "end"
/** Bits of `save.seen`. */
const LEARNED = 1
const TOUCHED_TWICE = 2
const TO_A_PAGE = 8
const CREAM = "#fff6df"
/** Milliseconds of a frame a bird may think for. */
const THINK_MS = 5
const SHELVES: readonly { readonly id: Shelf; readonly mark: Mark; readonly name: string }[] = [
  { id: "coat", mark: "coat", name: "Finch" },
  { id: "lattice", mark: "lattice", name: "Tower" },
  { id: "garden", mark: "garden", name: "Sky" },
]

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = Sound.of(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A tower of niches with finches in them", first: "home", pages: ["map", "feathers", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.aim(2) } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("flipfinch needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const calm = () => arcade.settings.reducedMotion
  const night = () => arcade.settings.scheme === "dark"
  const ink = () => (night() ? CREAM : LINE)
  const mark = (name: Mark, size = 24, color = ink()) => icon(size, (c, s) => drawMark(c, name, s, color))
  /** Pictures that breathe on the pages, where the canvas behind is not drawn. */
  let alive: { readonly canvas: HTMLCanvasElement; readonly paint: () => void }[] = []
  let breath = 0
  function living(size: number, paint: (c: CanvasRenderingContext2D, s: number, t: number) => void, cls?: string): HTMLCanvasElement {
    const canvas = icon(size, (c, s) => paint(c, s, 0.6), cls)
    const c = canvas.getContext("2d")
    if (c) alive.push({ canvas, paint: () => {
      c.setTransform(2, 0, 0, 2, 0, 0)
      c.clearRect(0, 0, size, size)
      c.save()
      paint(c, size, breath)
      c.restore()
    } })
    return canvas
  }
  function breathe(dt: number): void {
    breath += dt
    if (!shell.covered || calm()) return
    alive = alive.filter((a) => a.canvas.isConnected)
    for (const a of alive) a.paint()
  }
  /** Your finch as it sits and looks about: it hops, sings a little and blinks. */
  const perched = (c: CanvasRenderingContext2D, of: typeof COATS[CoatId], r: number, t: number) => {
    const hop = Math.max(0, Math.sin(t * 2.6)) ** 6
    c.translate(0, -hop * r * 0.16)
    drawFinch(c, true, of, "pud", r, { wing: hop * 0.5, sing: t % 4.4 < 0.8 ? 0.5 + 0.5 * Math.sin(t * 16) : 0, blink: t % 3.1 < 0.13 ? 1 : 0 })
  }
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const coat = () => COATS[seam.rack.wearing("coat") as CoatId]
  const garden = () => seam.rack.wearing("garden") as GardenLook
  const lattice = () => seam.rack.wearing("lattice") as LatticeId
  const fresh = new Fresh()
  const finchArt = (size: number, of = coat()) => icon(size, (c, s) => {
    c.translate(s / 2, s * 0.54)
    drawFinch(c, true, of, "pud", s * 0.42)
  })
  const theirArt = (size: number, who: RivalId) => icon(size, (c, s) => {
    c.translate(s / 2, s * 0.54)
    drawFinch(c, false, coat(), who, s * 0.42)
  })
  const rivalArt = (who: RivalId, size: number, mood: Mood = "calm") => icon(size, (c, s) => drawRival(c, who, s, mood, 1), "rival-art")
  const featherArt = (i: number, size: number) => icon(size, (c, s) => {
    const n = seam.save.feats[i] ?? 0
    const hues = ["#e2562b", "#1f8f96", "#d5365a", "#5f8f2c", "#8a57c2", "#2f6fb0"]
    // What it is for, to be seen before it is found; the feather itself, over its corner, once it is.
    drawDeed(c, FEATS[i] as Feat, s, coat())
    if (n === 0) return
    c.translate(s * 0.5, s * 0.5)
    c.beginPath()
    c.arc(s * 0.3, s * 0.3, s * 0.195, 0, 7)
    c.fillStyle = CREAM
    c.fill()
    c.strokeStyle = LINE
    c.lineWidth = s * 0.03
    c.stroke()
    c.translate(s * 0.16, s * 0.16)
    drawMark(c, "feather", s * 0.28, n >= GOLD ? "#d9a21e" : (hues[i % hues.length] as string), LINE)
  }, "feather-art")

  // ─── The table: a match, and what is seen of it ────────────────────────────

  let table: Table | null = null
  let ended: Ended | null = null
  /** On the title two flocks play by themselves. */
  let show: State = deal("sill", 5)
  let shows = 5
  let showWait = 1.2
  let time = 0
  /** Seconds since the child last did something. */
  let still = 0
  /** The places a hint lights. */
  let hint: readonly number[] = []
  let advice: Hint | null = null
  let mood: Mood = "calm"
  let grid: Grid = { cols: 4, rows: 4, box: { x: 0, y: 0, w: 4, h: 4 }, cw: 1, ch: 1, outer: { x: 0, y: 0, w: 4, h: 4 }, tight: false }
  /** A lattice taller than it is wide lies down in a wide frame: columns for rows. */
  let lying = false
  let boardText = ""
  let size = { w: 1, h: 1 }

  const state = (): State => (table ? table.match.state : show)
  /** From a cell of the drawn grid to one of the board, and back. */
  const toBoard = (cell: number) => (lying ? colOf(grid, cell) * state().board.w + rowOf(grid, cell) : cell)
  const toGrid = (cell: number) => (lying ? (cell % state().board.w) * grid.cols + Math.floor(cell / state().board.w) : cell)
  const mySide = (): Side => table?.match.side ?? 0
  const theirsNow = () => (table ? table.of.rival : "crumb")
  /** Where a bird is, -1 left to 1 right. */
  const panOf = (cell: number) => (colOf(grid, toGrid(cell)) / Math.max(1, grid.cols - 1)) * 2 - 1
  const rowUp = (cell: number) => grid.rows - 1 - rowOf(grid, toGrid(cell))
  const inPlay = () => table !== null && shell.name === "play"

  const bits = new Particles(BITS, 150)
  const flock = new Flock({
    landed: (cell, side) => {
      if (inPlay()) sound.land(rowUp(cell), side === mySide(), panOf(cell))
    },
    turned: (cell, n, side) => {
      const mine = side === mySide()
      if (inPlay()) sound.turn(n, mine, panOf(cell))
      const { x, y } = centerOf(grid, toGrid(cell))
      for (let k = bits.many(2, 0); k > 0; k--) bits.add("feather", x, y, (Math.random() - 0.5) * grid.cw * 3, -Math.random() * grid.cw * 2, 0.8, grid.cw * 0.09).color = mine ? coat().wing : KINDS[theirsNow()].breast
    },
  })
  flock.set(show)

  /**
   * A riddle after its first landing. "found": it was the one, and the rest is
   * played for the child to see, both sides. "missed": it was not; the other
   * bird answers, and then both go back and the place is shut.
   */
  let riddled: "found" | "missed" | null = null
  const myTurn = () => table?.match.mine === true && !flock.busy && riddled === null
  const hands = new GridHands({
    grid: () => grid,
    live: () => inPlay() && myTurn() && !shell.sheetOpen,
    allowed: (cell) => state().moves.includes(toBoard(cell)),
    stops: (cell) => state().board.perches.includes(toBoard(cell)),
    // A bird to put down: it may slide to the right perch first.
    on: "lift",
    tell: onGrid,
  })
  function onGrid(act: GridAct): void {
    if (act.kind === "look") {
      still = 0
      const cell = toBoard(act.cell)
      if (state().moves.includes(cell)) {
        sound.aim(rowUp(cell))
        for (const c of turning(state(), cell).turned) flock.nudge(c, 0.12)
      }
      const v = state().cells[cell]
      const what = v === birdOf(mySide()) ? "your finch" : v === birdOf(otherSide(mySide())) ? "their finch" : v === 3 ? "no perch" : state().moves.includes(cell) ? `you can land here and turn ${turning(state(), cell).turned.length}` : "empty"
      shell.canvas.setAttribute("aria-label", sayCell(grid, act.cell, what))
      if (act.asks) twice = cell
    } else if (act.kind === "act") move(toBoard(act.cell))
    else if (act.kind === "no") {
      still = 0
      const cell = toBoard(act.cell)
      const bird = flock.perches[cell]?.bird ?? 0
      if (bird > 0) {
        // Any bird answers a touch.
        flock.nudge(cell, 0.3)
        sound.turn(rowUp(cell), bird === birdOf(mySide()), panOf(cell))
      } else {
        sound.no()
        asked = 0.7
      }
    }
  }
  /** A small niche was touched and asks for a second touch: which. */
  let twice: number | null = null
  /** A touch where nobody can land: the places that are open show themselves. */
  let asked = 0
  /** Asked before there is a hint to give: for so long each open place says how many would turn. */
  let counting = 0

  function move(cell: number): void {
    if (!table || !myTurn() || !table.match.play(cell)) return
    if (twice === cell) seam.see(TOUCHED_TWICE)
    twice = null
    seam.see(LEARNED)
    played(table)
  }
  /** A bird of either side has been put down. */
  function played(at: Table): void {
    const { match } = at
    const s = match.state
    const deed = s.last
    if (!deed) return
    hint = []
    counting = 0
    still = 0
    hands.letGo()
    flock.play(deed, calm())
    const mine = deed.side === match.side
    mood = mine && deed.turned.length >= 3 ? "low" : !mine && deed.turned.length >= 2 ? "glad" : "calm"
    waits.after(1.6, () => {
      mood = "calm"
    }, "mood")
    if (at.stop === RIDDLE_STOP && riddled === null) {
      riddled = match.moves[0] === riddleAnswer(match.seed) ? "found" : "missed"
      if (riddled === "found") {
        // Solved, and stored, before anything is shown of it.
        seam.win(() => seam.solve(at), () => {
          opened = OPENED
          sound.gift()
          const { rival } = at.of
          say(FOUND[rival][(seam.save.met[RIVALS.findIndex((r) => r.id === rival)] ?? 0) % 2] as string)
        })
      }
    }
    seam.keep(at)
    if (match.over !== null) {
      finish(at)
      return
    }
    if (riddled !== null) return
    const n = deed.turned.length
    const kept = s.board.safe[deed.at] === true
    if (s.passed) {
      sound.skip()
      skipped = { mine: !mine, left: 1.9 }
      speak(mine ? "stuck" : "again")
    } else if (mine && kept) speak("kept")
    else if (n >= 3) speak(mine ? "turned" : "took", n)
    sound.going(1 - emptyLeft(s) / s.board.perches.length, (s.counts[match.side] - s.counts[otherSide(match.side)]) / Math.max(1, s.counts[0] + s.counts[1]))
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  const marks = gridMarks({ ink: LINE, edge: CREAM })
  /** The garden and the lattice, painted once for this size, this board and these looks. */
  const plate = document.createElement("canvas")
  let painted = ""
  function backdrop(scale: number): void {
    const { board } = state()
    const key = [size.w, size.h, scale, garden(), lattice(), board.text, lying, grid.cw.toFixed(2), grid.box.x.toFixed(1), grid.box.y.toFixed(1)].join()
    if (key === painted) return
    painted = key
    plate.width = shell.canvas.width
    plate.height = shell.canvas.height
    const c = plate.getContext("2d")
    if (!c) return
    c.setTransform(scale, 0, 0, scale, 0, 0)
    paintGarden(c, size.w, size.h, garden())
    paintLattice(c, grid, (cell) => board.perches.includes(toBoard(cell)), (cell) => board.nest[toBoard(cell)] === true, lattice())
  }
  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    backdrop(scale)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(plate, 0, 0)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    const s = state()
    const r = grid.cw * 0.4
    const me = birdOf(mySide())
    const who = theirsNow()
    const open = myTurn() && inPlay()
    const looked = hands.shown || hands.chosen !== null ? toBoard(hands.chosen ?? hands.cursor) : -1
    if (open) {
      const swell = calm() ? 1 : 1 + 0.09 * Math.sin(time * 4) + (asked > 0 ? 0.35 * Math.sin((asked / 0.7) * Math.PI) : 0)
      for (const cell of s.moves) {
        const at = centerOf(grid, toGrid(cell))
        if (hint.includes(cell)) light(at.x, at.y)
        if (cell === looked) continue
        // Where a finch of yours may land: a small one waits there, in a ring.
        g.beginPath()
        g.arc(at.x, at.y, r * (counting > 0 ? 0.76 : 0.62) * swell, 0, 7)
        g.fillStyle = CREAM
        g.fill()
        g.strokeStyle = LINE
        g.lineWidth = Math.max(1.5, r * 0.09)
        g.stroke()
        g.save()
        g.translate(at.x, at.y)
        if (counting > 0) {
          const turns = table?.stop !== RIDDLE_STOP || riddleTurns(table.match.seed)
          // Dark, as their birds are: it is theirs that are counted.
          if (!turns) {
            g.beginPath()
            g.arc(0, 0, r * 0.7 * swell, 0, 7)
            g.fillStyle = KINDS[who].body
            g.fill()
          }
          g.fillStyle = turns ? LINE : CREAM
          g.font = `800 ${Math.round(r * 1.1)}px "Trebuchet MS", sans-serif`
          g.textAlign = "center"
          g.textBaseline = "middle"
          g.fillText(String(turns ? turning(s, cell).turned.length : answers(s, cell)), 0, r * 0.06)
        }
        // A riddle asks: which one?
        else if (table?.stop === RIDDLE_STOP) question(r * 0.42 * swell)
        else drawFinch(g, true, coat(), who, r * 0.42 * swell)
        g.restore()
      }
      if (looked >= 0 && s.moves.includes(looked)) preview(s, looked, r)
      if (table?.stop === RIDDLE_STOP && table.match.moves.length === 0) for (const cell of riddleShut(table.match.seed)) {
        const at = centerOf(grid, toGrid(cell))
        boards(at.x - r * 0.92, at.y - r * 0.1, r * 1.84)
      }
    }
    for (const [cell, p] of flock.perches.entries()) {
      if (p.bird === 0) continue
      const at = centerOf(grid, toGrid(cell))
      const pose = turnPose(p.turn, calm())
      const chirp = (time * 0.7 + cell * 0.37) % 5
      g.save()
      if (p.fall === 0) {
        g.beginPath()
        g.ellipse(at.x, at.y + r * 0.78, r * (0.72 - pose.up * 0.3), r * 0.2, 0, 0, 7)
        g.fillStyle = "rgba(25,14,8,0.32)"
        g.fill()
      }
      g.translate(at.x, at.y - pose.up * r * 1.1 - ease.in(p.fall) * grid.cw * 0.9)
      g.scale(pose.wide * p.squash.x * (1 + p.fall * 0.25), p.squash.y * (1 + p.fall * 0.25))
      drawFinch(g, p.bird === me, coat(), who, r, { wing: Math.max(pose.wing, p.fall), sing: pose.up > 0.3 || (ended && p.bird === me && ended.how !== "lost") ? 0.5 + 0.5 * Math.sin(time * 16 + cell) : 0, blink: !calm() && chirp < 0.12 ? 1 : 0 })
      g.restore()
    }
    if (inPlay()) {
      const keys = document.documentElement.hasAttribute("data-keys")
      if (hands.chosen !== null) marks.chosen(g, grid, hands.chosen, calm() ? 0 : time)
      else if (hands.shown && keys) marks.cursor(g, grid, hands.cursor)
      if (open) for (const cell of hint) hintMark(cell, r)
      if (last !== null && !flock.busy) lastMark(last, r)
      lesson(s, open)
      skipMark()
      posedMark()
    }
    bits.draw(g)
  }
  /** How many places the other side would have to go. */
  const answers = (s: State, cell: number): number => {
    const t = place(s, cell)
    return t.turn === s.turn ? 0 : t.moves.length
  }
  function question(r: number): void {
    g.strokeStyle = "#a83a10"
    g.lineWidth = r * 0.36
    g.lineCap = g.lineJoin = "round"
    g.beginPath()
    g.arc(0, -r * 0.35, r * 0.5, -Math.PI, Math.PI * 0.35)
    g.lineTo(0, r * 0.4)
    g.stroke()
    g.beginPath()
    g.arc(0, r * 0.95, r * 0.22, 0, 7)
    g.fillStyle = "#a83a10"
    g.fill()
  }
  /** The niche of a place a hint shows, full of light: seen from afar, and without color. */
  function light(x: number, y: number): void {
    const w = grid.cw * 0.47
    g.beginPath()
    g.roundRect(x - w, y - w, w * 2, w * 2, w * 0.3)
    g.fillStyle = "#fff3a6"
    g.fill()
    g.strokeStyle = LINE
    g.lineWidth = Math.max(2, grid.cw * 0.05)
    g.stroke()
  }
  /** Two boards across a niche: nobody lands here now. */
  function boards(x: number, y: number, w: number): void {
    for (const dy of [0, 0.3]) {
      g.beginPath()
      g.roundRect(x, y + w * dy, w, w * 0.17, w * 0.045)
      g.fillStyle = "#b9743f"
      g.fill()
      g.strokeStyle = LINE
      g.lineWidth = Math.max(1.5, w * 0.034)
      g.stroke()
      g.fillStyle = LINE
      for (const dx of [0.07, 0.89]) {
        g.beginPath()
        g.arc(x + w * dx, y + w * (dy + 0.085), w * 0.02, 0, 7)
        g.fill()
      }
    }
  }
  /** A riddle has just been set: how long its picture stays. */
  let posed = 0
  const POSED = 2.8
  /** Its answer has just been found: the door with the egg stands open. */
  let opened = 0
  const OPENED = 1.8
  /** What a riddle asks, with no words: three doors, and behind one of them an egg. */
  function posedMark(): void {
    if (posed <= 0 && (opened <= 0 || flock.busy)) return
    const { box } = grid
    const s = Math.min(box.w, box.h) * 0.36
    const [x, y] = [box.x + box.w / 2, box.y + box.h / 2]
    panel(x, y, s)
    const open = opened > 0 || POSED - posed > 0.8
    for (const i of [-1, 0, 1]) {
      const at = x + i * s * 0.7
      g.beginPath()
      g.roundRect(at - s * 0.29, y - s * 0.44, s * 0.58, s * 0.88, [s * 0.29, s * 0.29, s * 0.04, s * 0.04])
      g.fillStyle = i === 0 && open ? "#ffd24a" : "#d9a878"
      g.fill()
      g.strokeStyle = LINE
      g.lineWidth = Math.max(1.5, s * 0.04)
      g.stroke()
      g.save()
      g.translate(at, y + s * 0.02)
      if (i === 0 && open) {
        g.beginPath()
        g.ellipse(0, s * 0.1, s * 0.17, s * 0.23, 0, 0, 7)
        g.fillStyle = "#ffffff"
        g.fill()
        g.stroke()
      } else question(s * 0.24)
      g.restore()
    }
  }
  function panel(x: number, y: number, s: number): void {
    g.beginPath()
    g.roundRect(x - s * 1.15, y - s * 0.68, s * 2.3, s * 1.36, s * 0.2)
    g.fillStyle = CREAM
    g.fill()
    g.strokeStyle = LINE
    g.lineWidth = Math.max(2, s * 0.045)
    g.stroke()
  }
  let last: number | null = null
  /** A side has nowhere to land and is passed over: whose, and how long the picture of it stays. */
  let skipped: { mine: boolean; left: number } | null = null
  /** Said with a picture, on the tower: this bird's niche is bricked up; that one hops twice. */
  function skipMark(): void {
    if (!skipped || flock.busy) return
    const { box } = grid
    const s = Math.min(box.w, box.h) * 0.36
    const [x, y] = [box.x + box.w / 2, box.y + box.h / 2]
    const finch = (dx: number, dy: number, mine: boolean, blink: number, wing: number) => {
      g.save()
      g.translate(x + dx, y + dy)
      drawFinch(g, mine, coat(), theirsNow(), s * 0.36, { wing, sing: 0, blink })
      g.restore()
    }
    panel(x, y, s)
    finch(-s * 0.58, s * 0.06, skipped.mine, 1, 0)
    // Asleep behind two boards: this one waits.
    boards(x - s * 1.02, y + s * 0.13, s * 0.88)
    const hop = calm() ? 0 : Math.abs(Math.sin((1.9 - skipped.left) * 5))
    finch(s * 0.55, s * 0.12 - hop * s * 0.24, !skipped.mine, 0, hop * 0.8)
    // Two footprints: twice.
    g.fillStyle = LINE
    for (const dx of [0.4, 0.7]) {
      g.beginPath()
      g.ellipse(x + s * dx, y + s * 0.54, s * 0.09, s * 0.035, 0, 0, 7)
      g.fill()
    }
  }
  /** A place worth looking at, one of a few: rays about it, which no other mark has. */
  function hintMark(cell: number, r: number): void {
    const { x, y } = centerOf(grid, toGrid(cell))
    const out = calm() ? 0 : 0.06 * Math.sin(time * 5)
    g.lineCap = "round"
    for (const [color, wide] of [[LINE, 0.34], [CREAM, 0.24], ["#e2362b", 0.13]] as const) {
      g.strokeStyle = color
      g.lineWidth = r * wide
      for (let i = 0; i < 8; i++) {
        const a = i * 0.7854 + 0.39
        g.beginPath()
        g.moveTo(x + Math.cos(a) * r * (0.86 + out), y + Math.sin(a) * r * (0.86 + out))
        g.lineTo(x + Math.cos(a) * r * (1.14 + out), y + Math.sin(a) * r * (1.14 + out))
        g.stroke()
      }
    }
  }
  /** The perch last landed on: a small notch at its foot. */
  function lastMark(cell: number, r: number): void {
    const { x, y } = centerOf(grid, toGrid(cell))
    g.beginPath()
    g.moveTo(x - r * 0.3, y + r * 1.16)
    g.lineTo(x + r * 0.3, y + r * 1.16)
    g.lineTo(x, y + r * 0.86)
    g.closePath()
    g.fillStyle = CREAM
    g.fill()
    g.strokeStyle = LINE
    g.lineWidth = 1.4
    g.stroke()
  }
  /** Before it is done: the finch where it would land, and a line to everyone who would turn. */
  function preview(s: State, cell: number, r: number): void {
    const from = centerOf(grid, toGrid(cell))
    g.save()
    g.lineCap = "round"
    for (const [color, wide] of [[LINE, 0.3], [CREAM, 0.16]] as const) {
      g.strokeStyle = color
      g.lineWidth = r * wide
      for (const c of turning(s, cell).turned) {
        const to = centerOf(grid, toGrid(c))
        g.beginPath()
        g.moveTo(from.x, from.y)
        g.lineTo(to.x, to.y)
        g.stroke()
      }
    }
    g.translate(from.x, from.y - r * 0.18)
    g.globalAlpha = 0.85
    drawFinch(g, true, coat(), theirsNow(), r * 1.04, { wing: calm() ? 0.4 : 0.4 + 0.25 * Math.sin(time * 14), sing: 0, blink: 0 })
    g.restore()
  }
  /** The first match of all: a hand shows a landing that turns someone, until the child has made one. */
  function lesson(s: State, open: boolean): void {
    // Niches smaller than a finger want a second touch: the hand shows it, there, until it has been done once.
    if (open && hands.chosen !== null && !seam.seen(TOUCHED_TWICE) && still > 0.35 && s.moves.includes(toBoard(hands.chosen))) {
      hand(toBoard(hands.chosen))
      return
    }
    if (!open || hands.chosen !== null || seam.seen(LEARNED) || still < 0.7 || s.moves.length === 0) return
    const best = [...s.moves].sort((a, b) => turning(s, b).turned.length - turning(s, a).turned.length)[0] as number
    if (!hands.shown) preview(s, best, grid.cw * 0.4)
    hand(best)
  }
  function hand(cell: number): void {
    const from = toGrid(cell)
    const lines = turning(state(), cell).turned.map((c) => Math.atan2(rowOf(grid, toGrid(c)) - rowOf(grid, from), colOf(grid, toGrid(c)) - colOf(grid, from)))
    const { x, y } = centerOf(grid, toGrid(cell))
    const down = calm() ? 0 : Math.max(0, Math.sin(time * 3.2)) * grid.cw * 0.16
    const u = Math.max(30, grid.cw * 0.62) / 24
    g.save()
    // From the side away from the lines, so that whoever turns is still seen.
    const way = handFrom(lines, { x, y }, u * 24, size)
    const off = 6 * u + down
    g.translate(x + Math.cos(way) * off, y + Math.sin(way) * off)
    g.rotate(way - Math.PI / 2)
    g.scale(u, u)
    g.lineJoin = "round"
    g.beginPath()
    g.roundRect(-2.6, -2, 5.2, 14, 2.6)
    g.roundRect(-5.5, 7, 13.5, 11, 4.5)
    g.strokeStyle = LINE
    g.lineWidth = 3.4
    g.stroke()
    g.fillStyle = CREAM
    g.fill()
    g.restore()
  }

  // ─── The bird across the lattice ───────────────────────────────────────────

  const face = h("canvas", { class: "face", attrs: { width: "176", height: "176", "aria-hidden": "true" } })
  const bubble = h("div", { class: "bubble", attrs: { "aria-live": "polite" } })
  const pen = face.getContext("2d")
  function drawFace(): void {
    if (!pen || !table) return
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, 176, 176)
    drawRival(pen, table.of.rival, 176, mood === "calm" && (table.match.hinting || (table.match.theirs && !flock.busy)) ? "think" : mood, calm() ? 1 : time)
  }
  function say(line: string): void {
    if (!table) return
    bubble.textContent = line
    bubble.classList.toggle("on", true)
    sound.speak(table.of.rival)
    waits.after(3.2, () => bubble.classList.toggle("on", false), "said")
  }

  /** Of each kind of thing a bird says, once in a match: it is company, and not a commentary. */
  const spoken = new Set<Said>()
  function speak(what: Said, n = 0): void {
    if (!table || spoken.has(what)) return
    spoken.add(what)
    const { rival } = table.of
    say(lineOf(rival, what, seam.save.met[RIVALS.findIndex((r) => r.id === rival)] ?? 0).replaceAll("{n}", String(n)))
  }
  const hush = () => bubble.classList.toggle("on", false)

  const mineN = h("strong", { class: "n" })
  const theirsN = h("strong", { class: "n" })
  const lean = h("i")
  const mineBox = h("div", { class: "count mine" })
  const theirsBox = h("div", { class: "count theirs" })
  const clock = h("div", { class: "hud-left" })
  let counted = ""
  /** How many hints are left: a dot each. */
  const pips = h("span", { class: "pips" })
  function refreshHud(): void {
    if (!table) return
    const seen = flock.count()
    const me = mySide()
    const [a, b] = [seen[me], seen[otherSide(me)]]
    const mine = table.match.mine
    // The host's bar shows the time; a host that does not, gets it here.
    const left = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
    const key = `${a} ${b} ${mine} ${left} ${table.match.canUndo} ${table.match.hinting} ${flock.busy}`
    if (key === counted) return
    counted = key
    mineN.textContent = String(a)
    theirsN.textContent = String(b)
    lean.style.width = `${Math.round((100 * a) / Math.max(1, a + b))}%`
    mineBox.classList.toggle("turn", mine)
    theirsBox.classList.toggle("turn", table.match.theirs)
    clock.textContent = left
    undoBtn.disabled = !table.match.canUndo || ended !== null
    const { match } = table
    // A riddle has one answer: a hint would be it. There, and before a hint can be counted out, the button counts birds.
    const riddle = table.stop === RIDDLE_STOP
    // Nothing is lost in one, so there is nothing to take back.
    if (riddle) undoBtn.disabled = true
    const more = riddle ? 0 : hintsLeft(match.state, match.hints)
    const ready = more > 0 && hintsOpen(match.state)
    // The lamp fills as the tower does, and is full when there is a hint.
    hintBtn.style.setProperty("--fill", `${Math.round(100 * (more > 0 ? hintsNear(match.state) : 0))}%`)
    hintBtn.classList.toggle("waiting", more > 0 && !ready)
    hintBtn.classList.toggle("ready", ready)
    hintBtn.setAttribute("aria-label", ready ? "Show me good places" : riddle && !riddleTurns(match.seed) ? "Show how many places they would have" : "Show how many would turn")
    hintBtn.disabled = !myTurn() || match.hinting
    pips.replaceChildren(...Array.from({ length: riddle ? 0 : hintsIn(match.state) }, (_, i) => h("i", { class: i < more ? "on" : "" })))
  }
  const undoBtn = shell.button("round-btn undo", { label: "Take it back", quiet: true, on: undo })
  const hintBtn = shell.button("round-btn hint", { label: "Show me good places", quiet: true, on: askHint })
  function undo(): void {
    if (!table || ended || arcade.over || table.stop === RIDDLE_STOP || table.match.undo() === 0) return
    sound.undo()
    flock.back(table.match.state)
    // What was said was about a landing that is no more.
    hush()
    hint = []
    counting = 0
    skipped = null
    last = table.match.state.last?.at ?? null
    hands.letGo()
    if (table.match.canUndo) seam.keep(table)
    else seam.leave(table)
    refreshHud()
  }
  function askHint(): void {
    if (!table || !myTurn() || arcade.over) return
    if (table.stop === RIDDLE_STOP || !canHint(table.match.state, table.match.hints)) {
      // Nothing is spent: what anyone can count, counted.
      counting = 5
      sound.aim(3)
      return
    }
    const { garden: at } = table.of
    table.match.askHint((s) => {
      advice = hintFor(at, s)
      return advice
    })
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    size = { w, h: hh }
    const title = shell.name !== "play" && table === null
    const rooms = (title ? titleRooms : playRooms)(w, hh, inset)
    const { board } = state()
    const stood = Math.min(toBoard(hands.cursor), board.w * board.h - 1)
    const was = boardText
    boardText = board.text
    lying = board.h > board.w && rooms.area.w > rooms.area.h
    grid = fitGrid({ cols: lying ? board.h : board.w, rows: lying ? board.w : board.h, area: rooms.area, frame: title ? 6 : 1, most: title ? 92 : 116 })
    // The same cell, however the tower lies; on another tower, the first niche.
    hands.cursor = toGrid(was === board.text ? stood : (board.perches[0] ?? 0))
    shell.place(rooms)
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    bits.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  const pilot = arcade.settings.pilot
  let gust = 0

  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    always: breathe,
    update: (dt) => {
      time += dt
      still += dt
      asked = Math.max(0, asked - dt)
      counting = Math.max(0, counting - dt)
      posed = Math.max(0, posed - dt)
      if (!flock.busy) opened = Math.max(0, opened - dt)
      flock.update(dt, calm())
      bits.calm = calm()
      bits.update(dt)
      const sky = SKIES[garden()]
      gust -= dt
      if (gust <= 0 && !calm()) {
        gust = sky.each * (0.6 + Math.random() * 0.8)
        const rain = sky.weather === "drop"
        if (bits.many(4, 0) > 0) bits.add(sky.weather, Math.random() * size.w, sky.weather === "glow" ? size.h * (0.3 + Math.random() * 0.6) : -8, rain ? -20 : (Math.random() - 0.3) * 26, rain ? 260 : 22, rain ? 1.6 : 9, rain ? 3 : 2.5 + Math.random() * 2.5)
      }
      if (!table) showOff(dt)
      else if (shell.name === "play") playOn(table, dt)
    },
    draw,
    late: () => {
      if (shell.name !== "play") return
      refreshHud()
      drawFace()
    },
  })
  let since = 0
  let finisher: Search<State, number> | null = null
  /** A riddle once a place has been tried. True: nothing more this frame. */
  function riddleOn(at: Table, dt: number): boolean {
    const { match } = at
    if (flock.busy || opened > 0) {
      since = 0
      return false
    }
    since += dt
    if (riddled === "found") {
      if (!match.mine) return false
      // The child's own birds, as the answer meant them to go.
      finisher ??= new Search(rulesOf("riddle"), match.state, { depth: 20, nodes: 60_000, margin: 0 })
      if (!finisher.think(THINK_MS) || since < 0.4) return true
      const best = finisher.scores[0]
      finisher = null
      if (best && match.play(best.move)) played(at)
      return true
    }
    // The other bird has answered, or had nowhere to go: seen, and then undone.
    if (match.moves.length < 2 && !match.mine) return false
    if (since < 1) return true
    table = seam.sit(RIDDLE_STOP, riddleAgain(match.seed, match.moves[0]), at.round)
    riddled = null
    last = null
    skipped = null
    still = 0
    counted = ""
    hands.letGo()
    flock.back(table.match.state)
    sound.undo()
    return true
  }
  function playOn(at: Table, dt: number): void {
    const { match } = at
    if (ended || arcade.over) return
    last = flock.busy ? null : (match.state.last?.at ?? null)
    if (skipped && !flock.busy) {
      skipped.left -= dt
      if (skipped.left <= 0) skipped = null
    }
    if (riddled !== null && riddleOn(at, dt)) return
    // While the birds are still turning the other may think, but no time passes for it.
    const m = match.tick(flock.busy || skipped?.mine || opened > 0 ? 0 : riddled === "found" ? dt * 1.8 : dt, match.hinting ? THINK_MS * 2 : THINK_MS)
    if (m !== null) {
      played(at)
      return
    }
    if (match.hinted() !== null && advice) {
      hint = advice.places()
      advice = null
      if (hint.length === 0) {
        // It could not be counted out: nothing is shown, and nothing is spent.
        match.hints -= 1
        counting = 5
      }
      // One that has been given is counted, whatever happens next.
      seam.keep(at)
      sound.hint()
    }
    if (pilot && myTurn() && still > 0.9) move(childMove("careless", at.of.garden, match.state, match.seed, match.moves.length))
  }
  function showOff(dt: number): void {
    showWait -= flock.busy ? 0 : dt
    if (showWait > 0 || shell.name !== "home") return
    if (show.moves.length === 0) {
      shows += 1
      show = deal(shows % 2 === 0 ? "cradle" : "sill", shows)
      flock.set(show)
      showWait = 1.4
      return
    }
    show = place(show, childMove("careless", "sill", show, shows, show.moves.length + emptyLeft(show)))
    if (show.last) flock.play(show.last, calm())
    showWait = 1
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const leaveTable = () => {
    if (table) {
      const counts = table.match.state.counts
      seam.endRound(counts[table.match.side])
    }
    table = null
    ended = null
    hands.letGo()
  }
  function showHome(): void {
    waits.cancel()
    const wasTable = table !== null
    leaveTable()
    if (wasTable) flock.set(show)
    sound.to("title")
    const next = stopAt(seam.next, seam.save.wilds, seam.save.games, seam.save.won)
    const won = stopsWon(seam.save.won)
    const found = featsFound(seam.save)
    shell.show(
      "home",
      wordmark("Flipfinch"),
      homeFoot(playButton(shell, { art: rivalArt(next.rival, 52), text: "Play", sub: `${rivalOf(next.rival).name}, ${gardenName(next.garden)}`, on: playNext }), [
        tile(shell, { id: "map", art: mark("map", 34), name: "Towers", sub: won > 0 ? `${won} won` : null, on: () => seam.whenLoaded(() => showMap(null)) }),
        tile(shell, { id: "feathers", art: mark("feather", 34), name: "Feathers", sub: seam.newFeathers.length > 0 ? `${seam.newFeathers.length} new` : found > 0 ? `${found} of ${FEATS.length}` : null, on: () => seam.whenLoaded(() => {
          newly = seam.newFeathers
          showFeathers(null)
          seam.seenFeathers()
        }) }),
        tile(shell, { id: "looks", art: finchArt(34), name: "Looks", on: () => seam.whenLoaded(() => showLooks("coat")) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  /** From the title, before the save has come: the stop is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(seam.next))
  const start = (stop: number, round?: number, seed?: number) => seam.startRound(() => {
    waits.cancel()
    leaveTable()
    seam.dropOffer()
    const at = seam.sit(stop, seed, round)
    table = at
    ended = null
    hint = []
    advice = null
    spoken.clear()
    skipped = null
    counting = 0
    riddled = null
    opened = 0
    finisher = null
    posed = at.stop === RIDDLE_STOP && at.match.moves.length === 0 ? POSED : 0
    twice = null
    still = 0
    mood = "calm"
    counted = ""
    last = null
    flock.set(at.match.state)
    undoBtn.replaceChildren(mark("undo", 24))
    hintBtn.replaceChildren(mark("hint", 26), pips)
    mineBox.replaceChildren(finchArt(34), mineN)
    theirsBox.replaceChildren(theirArt(34, at.of.rival), theirsN)
    bubble.classList.toggle("on", false)
    shell.hud.replaceChildren(
      h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "score" }, mineBox, h("span", { class: "lean" }, lean), theirsBox), clock),
      h("div", { class: "strip" }, face, bubble, h("div", { class: "helps" }, hintBtn, undoBtn)),
    )
    shell.play("play")
    sound.to("play")
    sound.going(0.1, 0)
    resize()
    refreshHud()
    drawFace()
    if (at.stop === RIDDLE_STOP) say(RIDDLE[at.of.rival])
    else speak("hello")
  })
  function openMenu(): void {
    if (!table || ended || arcade.over) return
    const { stop, of, round } = table
    hands.letGo()
    shell.openSheet(
      menuSheet(
        gardenName(of.garden),
        h("div", { class: "menu-who" }, rivalArt(of.rival, 72), h("span", { text: stop === RIDDLE_STOP ? `${rivalOf(of.rival).name} asks: one landing wins. Which?` : `${rivalOf(of.rival).name} the ${rivalOf(of.rival).kind} ${rivalOf(of.rival).manner}.` })),
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        shell.button("secondary", { on: () => {
          if (table) seam.giveUp(table)
          leaveTable()
          start(stop, stop === RIDDLE_STOP ? round : undefined)
        } }, h("span", { text: "Start again" })),
        shell.button("secondary", { on: showHome }, h("span", { text: "Home" })),
      ),
    )
  }

  /** The last bird is down: it is kept now, and the card comes when every bird has turned. */
  function finish(at: Table): void {
    if (arcade.over) return
    seam.win(
      () => (riddled === "found" ? seam.riddleOver(at) : seam.finish(at)),
      (what) => {
        ended = what
        const settle = () => {
          if (flock.busy) {
            waits.after(0.1, settle, "finish")
            return
          }
          mood = what.how === "won" ? "low" : "glad"
          sound.ended(what.how)
          flock.perches.forEach((p, c) => {
            if (p.bird === birdOf(at.match.side) && what.how !== "lost") flock.nudge(c, -0.35)
          })
          waits.after(1.3, () => {
            news = seam.takeNews(what.how === "won" && at.stop !== RIDDLE_STOP ? 3 : 2, what)
            title = fresh.from(at.stop === RIDDLE_STOP ? SOLVED : what.how === "won" ? WON : what.how === "lost" ? LOST : EVEN)
            showCard(false)
            if (pilot) waits.after(3, playNext, "pilot")
          }, "finish")
        }
        settle()
      },
    )
  }
  let news: readonly string[] = []
  let title = ""
  function newsRow(key: string): HTMLElement {
    const [kind, id] = key.split(":") as [string, string]
    const feat = FEATS.findIndex((f) => f.id === id)
    const row = (art: HTMLElement, name: string, what: string) => h("div", { class: "news" }, art, h("span", {}, h("strong", { text: name }), h("em", { text: what })))
    if (kind === "bird") return row(rivalArt(id as RivalId, 44), rivalOf(id as RivalId).name, "a new bird to meet")
    if (kind === "place") return row(plan(id as Parameters<typeof gardenName>[0], 38), gardenName(id as Parameters<typeof gardenName>[0]), "a new tower")
    if (kind === "feat") return row(featherArt(feat, 44), FEATS[feat]?.name ?? "", FEATS[feat]?.say ?? "")
    if (kind === "gold") return row(featherArt(feat, 44), FEATS[feat]?.name ?? "", "is gold now")
    return row(lookArt(kind as Shelf, id, 44, "icon"), WARDROBE.find(kind as Shelf, id)?.name ?? "", "a new look")
  }
  function showCard(again: boolean): void {
    if (!ended) return
    const { how, mine, theirs, table: at } = ended
    const next = seam.next
    // A riddle is the same one again, with every place open.
    const same = () => (at.stop === RIDDLE_STOP ? start(at.stop, at.round, at.match.seed % RIDDLES.length) : start(at.stop))
    const { told } = ended
    shell.show(
      "result",
      resultCard(
        `match-card ${how}`,
        [
          cardTitle(title),
          h("div", { class: "tally", label: `You ${mine}, ${rivalOf(at.of.rival).name} ${theirs}`, attrs: { role: "img" } }, finchArt(54), h("strong", { text: String(mine) }), h("span", { class: "dash" }), h("strong", { text: String(theirs) }), rivalArt(at.of.rival, 62, how === "won" ? "low" : "glad")),
          how === "won" ? eggs(ended.marks, 34) : null,
          // What the child did in it, where the card has room: always, if it was not won.
          told && news.length < 3 ? h("div", { class: "news told-row" }, icon(44, (c, s) => drawStood(c, told.at, at.match.side, s, coat(), at.of.rival)), h("strong", { text: `You ${told.say}` })) : null,
          ...news.map(newsRow),
        ],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            // Won: on, or this one again. Lost: this one again, or another.
            how === "won" ? shell.button("secondary round", { label: "Play this one again", on: same }, mark("again", 24)) : next === at.stop ? null : shell.button("secondary round", { label: "Another tower", on: () => start(next) }, mark("map", 24)),
            shell.button("primary", { on: how === "won" ? () => start(next) : same }, h("span", { text: how === "won" ? "Next" : "Again" })),
          ),
        ],
        again,
      ),
    )
    refreshOffer()
  }
  const refreshOffer = () => syncOffer(shell.el.querySelector(".match-card .card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openBasket() }, mark("basket", 30, LINE), h("span", { text: "Open the basket" })))
  async function openBasket(): Promise<void> {
    const back = sound.ask()
    await take(seam, () => seam.openBasket(), { back: refreshOffer, meant: showMoment })
    back()
  }
  function showMoment({ outcome, given: gift, secondsAdded }: BasketAnswer): void {
    const good = outcome === "correct"
    if (good) sound.gift()
    else sound.soft()
    const art = gift ? lookArt(gift.shelf, gift.id, 130, "icon") : good ? finchArt(120) : mark("basket", 110)
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? `${gift.name}!` : good ? "They sing for you!" : "The basket stays shut", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.7, () => showCard(true))
  }

  /** A tower in small: its shape, its bricked-up places and its nests, for a child who does not read its name. */
  const plan = (id: Parameters<typeof gardenName>[0], size: number) => icon(size, (c, s) => {
    const { board } = deal(id, 1)
    const d = s / Math.max(board.w, board.h)
    c.translate((s - d * board.w) / 2, (s - d * board.h) / 2)
    c.fillStyle = "#a9552c"
    c.fillRect(0, 0, d * board.w, d * board.h)
    for (const cell of board.perches) {
      c.fillStyle = board.nest[cell] ? "#ffd24a" : "#fbe6c8"
      c.fillRect((cell % board.w) * d + d * 0.12, Math.floor(cell / board.w) * d + d * 0.12, d * 0.76, d * 0.76)
    }
  }, "plan")
  /** What a win came to: an egg for winning, one for no help, one for winning by a quarter of the tower. */
  const eggs = (n: number, size: number) => h("span", { class: "eggs", label: `${n} of 3 eggs`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => icon(size, (c, s) => {
    c.beginPath()
    c.ellipse(s / 2, s * 0.54, s * 0.32, s * 0.41, 0, 0, 7)
    c.fillStyle = i < n ? "#ffe9a8" : "rgba(40,24,16,0.22)"
    c.fill()
    c.strokeStyle = LINE
    c.lineWidth = s * 0.08
    c.stroke()
  })))
  function showMap(page: number | null): void {
    const { save } = seam
    const next = seam.next
    const pages = Math.ceil((TOUR.length + 2) / TO_A_PAGE)
    const p = page === null ? Math.floor(next / TO_A_PAGE) : (page + pages) % pages
    sound.to("shelf")
    const cells = Array.from({ length: Math.min(TO_A_PAGE, TOUR.length + 2 - p * TO_A_PAGE) }, (_, k) => {
      const i = p * TO_A_PAGE + k
      const wild = i === TOUR.length
      const riddle = i === RIDDLE_STOP
      // Of the riddles that have been set, the first not answered yet; or the last.
      const met = riddlesMet(save.games)
      const first = save.riddles.findIndex((x, k) => k < met && x === 0)
      const round = riddle ? riddleRound(first >= 0 ? first : Math.max(0, met - 1)) : save.games
      const of = stopAt(i, save.wilds, round, save.won)
      const open = riddle ? met > 0 || i === next : wild ? stopsWon(save.won) >= TOUR.length : isOpen(save.won, i)
      const n = save.won[i] ?? 0
      const said = riddle ? "Riddles" : `${wild ? "Any bird" : rivalOf(of.rival).name}, ${wild ? "always another tower" : gardenName(of.garden)}`
      return level(
        shell,
        { cls: `stop${n > 0 ? " won" : ""}`, open, chosen: open && i === next, label: open ? `${said}${n > 0 ? `, won, ${n} of 3 eggs` : seam.isGoing(i) ? ", left half way" : ""}` : `${said}, locked`, on: () => start(i, riddle && i !== next ? round : undefined) },
        open ? (i === next ? living(58, (c, s, t) => drawRival(c, of.rival, s, "calm", t), "rival-art") : rivalArt(of.rival, 58)) : mark("lock", 26),
        h("span", { class: "stop-name" }, wild || riddle ? null : plan(of.garden, 20), h("span", { text: riddle ? `Riddles ${save.riddles.filter((x) => x > 0).length}/${RIDDLES.length}` : gardenName(of.garden) })),
        n > 0 ? h("span", { class: "stop-mark" }, eggs(n, 15)) : seam.isGoing(i) ? h("span", { class: "stop-mark half" }, mark("again", 18, LINE)) : null,
      )
    })
    shell.show(
      "map",
      topbar("Towers", close()),
      h("div", { class: "page-head" }, turnButton(shell, -1, h("span", { class: "arrow", text: "‹" }), (by) => showMap(p + by)), h("div", { class: "page-title" }, badge(mark("wins", 20), `${stopsWon(save.won)}/${TOUR.length}`, "Towers won")), turnButton(shell, 1, h("span", { class: "arrow", text: "›" }), (by) => showMap(p + by))),
      fill("", h("div", { class: "levels" }, ...cells)),
    )
  }

  /** Found since this page was last seen: it stands out until the page is left. */
  let newly: readonly string[] = []
  function showFeathers(on: number | null): void {
    const { save } = seam
    sound.to("shelf")
    const told = on === null ? null : FEATS[on]
    const n = on === null ? 0 : (save.feats[on] ?? 0)
    shell.show(
      "feathers",
      topbar("Feathers", close()),
      h("div", { class: "told" }, living(40, (c, s, t) => {
        c.translate(s / 2, s * 0.58)
        perched(c, coat(), s * 0.4, t)
      }), h("div", {}, told ? h("strong", { text: told.name }) : null, h("span", { text: told ? (n >= GOLD ? `Gold: ${told.say}` : n > 0 ? `You ${told.say}. ${n} of ${GOLD} to gold` : `Not found yet: ${told.say}`) : `${featsFound(save)} of ${FEATS.length} found` }))),
      fill("", h("div", { class: "pages feathers-grid" }, ...FEATS.map((f, i) => {
        const has = (save.feats[i] ?? 0) > 0
        return shell.button(`leaf${has ? "" : " blank"}${newly.includes(f.id) ? " newly" : ""}${i === on ? " chosen" : ""}`, { label: `${f.name}: ${newly.includes(f.id) ? "new, " : has ? "" : "not found yet, "}${f.say}`, on: () => shell.again(() => showFeathers(i), ".leaf.chosen") }, featherArt(i, 56))
      }))),
    )
  }

  /** On its shelf a look is as large as its card has room for (`swatch-art`); anywhere else, `s` (`icon`). */
  const lookArt = (shelf: Shelf, id: string, s: number, cls: "swatch-art" | "icon" = "swatch-art", on = false) => (on ? living : icon)(s, (c: CanvasRenderingContext2D, n: number, t = 0.6) => {
    if (shelf === "coat") {
      c.translate(n / 2, n * 0.55)
      perched(c, COATS[id as CoatId], n * 0.42, t)
      return
    }
    c.beginPath()
    c.roundRect(0, 0, n, n, n * 0.12)
    c.clip()
    if (shelf === "garden") paintGarden(c, n, n, id as GardenLook)
    else {
      c.fillStyle = "#e9d9bb"
      c.fillRect(0, 0, n, n)
      paintLattice(c, fitGrid({ cols: 2, rows: 2, area: { x: 0, y: 0, w: n, h: n }, frame: n * 0.06, most: n }), () => true, () => false, id as LatticeId)
    }
    if (!on) return
    // The one that is on has the finch in it.
    c.translate(n * 0.28, n * 0.76)
    perched(c, coat(), n * 0.17, t)
  }, cls)
  function showLooks(shelf: Shelf): void {
    sound.to("shelf")
    const wearing = seam.rack.wearing(shelf)
    const cells = seam.rack.shop(shelf).map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const by = Object.keys(item.earn ?? {})[0] ?? ""
      const art: Mark = by === "feathers" || by === "golds" ? "feather" : by === "wins" ? "wins" : by === "stops" ? "map" : "lattice"
      const what = { wins: "matches won", games: "matches played", stops: "towers won", feathers: "feathers found", golds: "gold feathers" }[by] ?? ""
      return lookCard(shell, { name: item.name, art: lookArt(shelf, item.id, 104, "swatch-art", item.id === wearing), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal: item.earn && !e.have ? { art: icon(18, (c, s) => drawMark(c, art, s, ink(), by === "golds" ? "#d9a21e" : undefined)), have, need, what } : null, price: e.price, action: e.action, format, words: { on: "on now", wear: "put it on" }, take: () => void takeLook(shelf, item.id, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    shell.show("looks", topbar(tabs<Shelf>(shell, "named", SHELVES.map((s) => ({ id: s.id, content: [mark(s.mark, 20), h("span", { text: s.name })] })), shelf, showLooks), close()), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: "look-grid" }, ...cells)))
    shelfUp = shelf
  }
  let shelfUp: Shelf = "coat"
  async function takeLook(shelf: Shelf, id: string, action: "wear" | "buy" | null): Promise<void> {
    if (action === "wear") seam.rack.wear(shelf, id)
    else if (action === "buy") await seam.rack.buy(shelf, id)
    if (arcade.over || shell.name !== "looks") return
    sound.turn(4, true, 0)
    shell.again(() => showLooks(shelf), ".look.chosen")
  }

  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([{ art: mark("lattice", 26), text: visit.games === 1 ? "Match" : "Matches", n: visit.games }, { art: mark("wins", 26), text: "Won", n: visit.wins }, { art: mark("feather", 26), text: "New feathers", n: visit.feathers }], format)
    shell.show("end", resultCard("end-card", [cardTitle("The finches rest"), finchArt(84), ...rows, seam.save.going.length > 0 ? cardSaid("Your match will be here.") : null], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  listen(arcade, shell.canvas, (act) => {
    if (shell.name === "home") {
      if (act.kind === "press") playNext()
      return
    }
    if (shell.name !== "play") return
    // The picture of a passed turn is in front: a touch puts it away, and does nothing under it.
    if (posed > 0 || (skipped && !flock.busy)) {
      if (act.kind === "press") {
        skipped = null
        posed = 0
      }
      return
    }
    if (!hands.hand(act) && act.kind === "press") flock.hurry()
  })
  shell.keys({
    playing: () => shell.name === "play",
    play: (event, onButton) => {
      const { key } = event
      if ((posed > 0 || (skipped && !flock.busy)) && key !== "Escape") {
        skipped = null
        posed = 0
        return true
      }
      if (key === "h" || key === "H") askHint()
      else if (key === "u" || key === "U" || key === "Backspace") undo()
      else if (onButton && (key === " " || key === "Enter")) return false
      else return hands.key(event)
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
    else if (shell.name === "map") showMap(null)
    else if (shell.name === "feathers") showFeathers(null)
    else if (shell.name === "looks") showLooks(shelfUp)
    else if (shell.name === "result") showCard(true)
    else if (shell.name === "play") {
      undoBtn.replaceChildren(mark("undo", 24))
      hintBtn.replaceChildren(mark("hint", 26), pips)
      shell.hud.querySelector(".menu-btn")?.replaceChildren(mark("menu", 22))
    }
  }
  let scheme = arcade.settings.scheme
  wireHost(arcade, seam, {
    settings: () => {
      if (scheme !== arcade.settings.scheme) redraw()
      scheme = arcade.settings.scheme
      resize()
    },
    wallet: () => {
      if (shell.name === "looks") showLooks(shelfUp)
    },
    problems: refreshOffer,
    timeUp: () => {
      waits.cancel()
      // Kept after every move: it is there tomorrow.
      if (table) seam.keep(table)
      seam.endRound(table?.match.state.counts[mySide()] ?? 0)
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => (shell.name === "play" ? gridTouch(grid, "a perch") : null),
    start,
    grid: () => grid,
    /** The niche the keys are at, and whether a landing would be heard now. */
    at: () => toBoard(hands.cursor),
    ready: () => myTurn() && posed <= 0,
    /** The match as it stands, and moves for the child made by a simulated one. */
    match: () => table?.match ?? null,
    move: () => {
      if (table && myTurn()) move(childMove("careful", table.of.garden, state(), 1, table.match.moves.length))
    },
    say,
    /** The card and the end as full as they come, on a table that has been played: the longest words there are, and room for no more. */
    fullest: (how: "won" | "lost") => {
      if (!table) return
      ended = { how, mine: how === "won" ? 44 : 20, theirs: how === "won" ? 20 : 44, marks: 3, told: { kind: "ways", say: "turned birds 8 ways at once", at: table.match.state }, news: [], table }
      const byLength = (list: readonly string[]) => [...list].sort((a, b) => b.length - a.length)
      const wordy = [...FEATS].sort((a, b) => b.say.length - a.say.length).slice(0, 3).map((f) => `feat:${f.id}`)
      // Won: three feathers, the most words. Lost: what the child did, a tower and a look, each with its picture.
      news = how === "won" ? wordy : ["place:rose", "lattice:ebony"]
      title = byLength(how === "won" ? WON : LOST)[0] as string
      Object.assign(seam.visit, { games: 24, wins: 12, feathers: 13 })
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
    (error: unknown) => console.error("[flipfinch] could not load the save", error),
  )
}
