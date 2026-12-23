// Beatbloom: the screens, and the parts wired together.
//
// Title (Play, Pots, Dancers) → a bed, for as long as the child likes. There
// is no end to one and nothing to lose, so there is no results card: every
// flower is in the save as the finger lifts.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Particles, Squash } from "../../../../parts/fx/index.ts"
import { cellAt, cellRect, centerOf, type Grid, GridHands, gridMarks, gridTouch, sayCell } from "../../../../parts/grid/index.ts"
import { listen, meaning } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { cardTitle, clockText, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, momentCard, playButton, playRooms, resultCard, Shell, syncOffer, tile, titleRooms, topbar, turnButton, wordmark } from "../../../../parts/shell/index.ts"
import { BEDS, bedOf, COLS, DRUMS, flowers, has, isBare, type Kind, move, type Pot, put, rake, ROWS, rowsIn, rowsOf, Stroke } from "../core/bed.ts"
import { type Dance, DANCES, danced, danceOf, example, wishOf } from "../core/dance.ts"
import { nearness, nextOf, type Thing } from "../core/grow.ts"
import { windOf } from "../core/winds.ts"
import { dancesOf } from "../save.ts"
import { block, drawDancer, drawDrum, drawFlower, drawMark, drawPetal, drawPlace, lookOf, type Mark, poseOf } from "./art.ts"
import { cellFor, type Plot, plot, squareAt } from "./layout.ts"
import { type PacketAnswer, Seam } from "./seam.ts"
import { type Growing, guestSings, VERSE, windIn } from "./sequencer.ts"
import { BedSound } from "./sound.ts"

type Screen = "home" | "pots" | "friends" | "play" | "moment" | "end"
/** Bits of `save.seen`. */
const SHOWN = 1
/** Pots on a page. */
const PAGE = 6
/** Seconds the pilot stays at a bed: about a round (`roundSeconds` in game.json). */
const PILOT_STAYS = 105

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new BedSound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A bed of flowers that sings", first: "home", pages: ["pots", "friends"], waits, sounds: { press: () => sound.press(), step: () => sound.nudge() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("beatbloom needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const dark = () => arcade.settings.scheme === "dark"
  const calm = () => arcade.settings.reducedMotion
  const ink = () => (dark() ? "#fdf3dc" : "#3b2433")
  const bedNow = () => seam.pot?.bed ?? 0
  const look = (bed = bedNow()) => lookOf(bed, dark())
  const mark = (name: Mark, size = 24, color = ink(), bed = bedNow()) => icon(size, (c, s) => drawMark(c, name, s, color, look(bed)))
  const usingKeys = () => document.documentElement.hasAttribute("data-keys")

  // ─── What moves ────────────────────────────────────────────────────────────

  let time = 0
  /** Where the light is: columns into the round, and which round. Kept here when nothing sounds. */
  let light = { col: 0, turn: 0 }
  let lastCol = -1
  let lastTurn = 0
  /** Beats since the start, for whoever dances. */
  let beats = 0
  let showing: Kind = "tune"
  let place: Plot | null = null
  const jump: Readonly<Record<Kind, readonly Squash[]>> = { tune: Array.from({ length: COLS * ROWS }, () => new Squash(300, 0.3)), drums: Array.from({ length: COLS * DRUMS }, () => new Squash(300, 0.3)) }
  const squash = (kind: Kind, col: number, row: number) => jump[kind][col * rowsOf(kind) + row] as Squash
  const cheer = new Squash(120, 0.25)
  let dance: Dance | null = null
  /** A dance is shown a while before the dancer dreams of another. */
  let since = 0
  /** Something has come up: its sign, over the dancer's head. */
  let news: { readonly thing: Thing; left: number } | null = null
  /** A dance just found: its sign. */
  let found: { readonly dance: Dance; left: number } | null = null
  const bits = new Particles(
    {
      petal: {
        colors: ["#ffffff"],
        gravity: 120,
        drag: { x: 1.6, y: 1.2 },
        draw: (c, b) => {
          c.beginPath()
          c.ellipse(0, 0, b.r, b.r * 0.55, 0.6, 0, Math.PI * 2)
          c.fillStyle = b.color
          c.fill()
        },
      },
    },
    140,
  )
  const burst = (x: number, y: number, r: number, n: number) => {
    for (let k = bits.many(n, 2); k > 0; k--) bits.add("petal", x, y, (Math.random() - 0.5) * r * 7, -Math.random() * r * 6, 0.7, r * (0.1 + Math.random() * 0.08))
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  let active: Kind = "tune"
  let stroke = new Stroke()
  const marks = gridMarks({ ink: "#ffffff", edge: "#1d1220" })
  const gridOf = (kind: Kind): Grid | null => place?.beds[kind] ?? null
  const here = (): Grid => (gridOf(active) ?? place?.beds.tune ?? place?.beds.drums) as Grid
  const hands = new GridHands({
    grid: here,
    live: () => shell.name === "play" && seam.pot !== null,
    allowed: () => true,
    // Along the whole stroke, each square once: a finger drawn across the bed plants a run.
    on: "stroke",
    tell: (act) => {
      if (act.kind === "act") touch(act.cell)
      if ((act.kind === "act" || act.kind === "look") && usingKeys()) say(act.cell)
      if (act.kind === "look" && usingKeys()) sound.nudge()
    },
  })
  const say = (cell: number) => {
    const { pot } = seam
    if (!pot || !place) return
    const { col, row } = squareAt(here(), place.tall, cell)
    shell.canvas.setAttribute("aria-label", sayCell(here(), cell, has(pot[active], col, row) ? "a flower" : "empty"))
  }

  function touch(cell: number): void {
    const { pot } = seam
    if (!pot || !place) return
    const grid = here()
    const { col, row } = squareAt(grid, place.tall, cell)
    if (!stroke.at(pot[active], active, col, row)) {
      // It is felt at once; whether it is a tap is known when the finger lifts.
      squash(active, col, row).hit(0.16)
      return
    }
    put(pot[active], col, row, true)
    pulled = []
    // The flower first and then its note: the band reads the bed.
    sound.plant(active, col, row, pot.seed)
    squash(active, col, row).hit(-0.5)
    const { x, y } = centerOf(grid, cell)
    burst(x, y, Math.min(grid.cw, grid.ch) * 0.4, 5)
    // Two of the child's own: it knows how.
    if (flowers(pot.tune, COLS) + flowers(pot.drums, COLS) > 3) seam.see(SHOWN)
    changed()
  }
  /** Flowers pulled since the last one was planted, for the rake to bring back one by one. */
  let pulled: { readonly kind: Kind; readonly col: number; readonly row: number }[] = []
  /** The finger, or the key, has lifted: a flower that was tapped is pulled. */
  function lifted(): void {
    const { pot } = seam
    const tapped = stroke.lift()
    if (!tapped || !pot || shell.name !== "play") return
    const { kind, col, row } = tapped
    if (!put(pot[kind], col, row, false)) return
    pulled.push(tapped)
    sound.pull(kind, col, row)
    const grid = gridOf(kind)
    if (grid && place) {
      const { x, y } = centerOf(grid, cellFor(grid, place.tall, col, row))
      burst(x, y, Math.min(grid.cw, grid.ch) * 0.4, 3)
    }
    changed()
  }
  /** No finger is down as far as the bed knows. Whenever the screen changes: what was down then belongs to the screen before. */
  function letGo(): void {
    hands.letGo()
    holder = null
    stroke = new Stroke()
  }
  /** Something about the pot is different. */
  function changed(): void {
    const { pot } = seam
    if (!pot) return
    const { cols } = bedOf(pot.bed)
    const next = danceOf(pot.tune, pot.drums, cols)
    if (next !== dance) {
      dance = next
      since = 0
    }
    sound.grow(pot, Math.min(1, (flowers(pot.tune, cols) + flowers(pot.drums, cols)) / (cols * 2)), seam.song)
    syncRake()
  }

  /** The light has come to a column. */
  function reach(col: number): void {
    const { pot } = seam
    if (!pot || shell.name !== "play") return
    for (const kind of ["tune", "drums"] as const) for (const row of rowsIn(pot[kind][col] ?? 0)) squash(kind, col, row).hit(-0.34)
    if (bedOf(pot.bed).beats.includes(col)) cheer.hit(0.07)
  }
  /** It has crossed the whole bed. */
  function crossed(): void {
    if (shell.name !== "play" || arcade.over) return
    const { thing, dance: first } = seam.round()
    // The round just over was the guest's.
    if (light.turn % VERSE === 0 && lastTurn % VERSE === VERSE - 1 && seam.sang()) {
      cheer.hit(-0.3)
      sound.dance()
      const at = place?.stage
      if (at) burst(at.x + at.w * 0.7, at.y + at.h * 0.5, 24, 14)
    }
    const stage = place?.stage
    if (first) {
      found = { dance: first, left: 2.6 }
      cheer.hit(-0.35)
      sound.dance()
      if (stage) burst(stage.x + stage.w / 2, stage.y + stage.h * 0.5, 22, 12)
    }
    if (thing) {
      news = { thing, left: 3.4 }
      sound.open()
      if (stage) burst(stage.x + stage.w / 2, stage.y + stage.h * 0.5, 26, 16)
      drawTools()
    }
  }
  function moveLight(dt: number): void {
    const { pot } = seam
    const { cols, beats: on } = bedOf(bedNow())
    const heard = sound.light()
    if (heard) light = { col: heard.col, turn: heard.turn }
    else {
      // Sound off, or not begun: the garden keeps time by itself, as fast as it would sound.
      light.col += dt / sound.step(bedNow(), pot?.water ?? 1)
      if (light.col >= cols) light = { col: light.col % cols, turn: light.turn + 1 }
    }
    const col = Math.min(cols - 1, Math.floor(light.col))
    const at = on.findLastIndex((b) => b <= col)
    const from = on[at] ?? 0
    beats = light.turn * on.length + at + (light.col - from) / ((on[at + 1] ?? cols) - from)
    if (col === lastCol) return
    if (col < lastCol) crossed()
    lastCol = col
    lastTurn = light.turn
    reach(col)
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    const [w, hh] = [shell.canvas.width / scale, shell.canvas.height / scale]
    const l = look()
    drawPlace(g, l, bedNow(), w, hh, calm() ? 0 : time)
    if (shell.name === "play") drawPlay(l)
    else drawTitle(l)
    bits.draw(g)
  }
  let titleArea = { x: 0, y: 0, w: 300, h: 300 }
  /** The dancer among its flowers. It dances to what the child left in the last pot. */
  function drawTitle(l: ReturnType<typeof look>): void {
    const { x, y, w, h: hh } = titleArea
    const s = Math.min(w * 0.62, hh * 0.72)
    const [cx, floor] = [x + w / 2, y + hh * 0.86]
    const row = (n: number, up: number, r: number, from: number) => {
      for (let i = 0; i < n; i++) {
        const fx = x + (w * (i + 0.5)) / n
        const sway = calm() ? 0 : Math.sin(time * 1.6 + i * 1.3 + from) * 0.09
        g.save()
        g.translate(fx, floor + up)
        g.rotate(sway)
        g.strokeStyle = l.leaf
        g.lineWidth = r * 0.22
        g.beginPath()
        g.moveTo(0, r * 1.8)
        g.lineTo(0, 0)
        g.stroke()
        g.translate(0, -r * 0.3)
        drawFlower(g, l, i % 3, (i * 2 + from) % 5, r)
        g.restore()
      }
    }
    // A mound of their own, wherever the frame puts the hills behind.
    g.fillStyle = l.near
    g.beginPath()
    g.ellipse(cx, floor + s * 0.62, Math.max(w * 0.72, s * 1.1), s * 0.74, 0, 0, Math.PI * 2)
    g.fill()
    row(5, -s * 0.12, s * 0.09, 1)
    const as = seam.pot ? danceOf(seam.pot.tune, seam.pot.drums, bedOf(bedNow()).cols) : "sway"
    g.save()
    g.translate(cx, floor)
    drawDancer(g, bedNow(), s, poseOf(as === null ? "sway" : as, beats, calm(), bedNow()))
    g.restore()
    row(6, s * 0.16, s * 0.12, 0)
  }

  function drawPlay(l: ReturnType<typeof look>): void {
    const { pot } = seam
    if (!pot || !place) return
    for (const kind of ["drums", "tune"] as const) {
      const grid = place.beds[kind]
      if (grid) drawBed(l, pot, kind, grid)
    }
    drawStage(l, pot)
    if (hands.shown && usingKeys()) marks.cursor(g, here(), hands.cursor)
    // Squares less than a finger: the first touch only chooses, and shows it.
    if (hands.chosen !== null) marks.chosen(g, here(), hands.chosen, calm() ? 0 : time)
    if (!seam.seen(SHOWN)) drawHand(pot)
  }

  function drawBed(l: ReturnType<typeof look>, pot: Pot, kind: Kind, grid: Grid): void {
    const { tall } = place as Plot
    const { cols, beats: on } = bedOf(pot.bed)
    const { box } = grid
    const unit = Math.min(grid.cw, grid.ch)
    block(g, box.x - 7, box.y - 7, box.w + 14, box.h + 18, 18, l.edge)
    const lit = Math.min(cols - 1, Math.floor(light.col))
    for (let cell = 0; cell < grid.cols * grid.rows; cell++) {
      const { col } = squareAt(grid, tall, cell)
      const r = cellRect(grid, cell, Math.max(1.5, unit * 0.035))
      block(g, r.x, r.y, r.w, r.h, unit * 0.2, on.includes(col) ? l.beat : l.soil)
    }
    // The light: a whole column at once, and a sun that runs along the edge.
    g.save()
    g.globalAlpha = 0.3
    const first = cellRect(grid, cellFor(grid, tall, lit, tall ? 0 : grid.rows - 1), 1)
    block(g, first.x, first.y, tall ? box.w - 2 : first.w, tall ? first.h : box.h - 2, unit * 0.2, l.light)
    g.restore()
    const along = calm() ? lit + 0.5 : Math.min(cols, light.col + 0.02)
    const [sx, sy] = tall ? [box.x - 2, box.y + along * grid.ch] : [box.x + along * grid.cw, box.y - 2]
    g.fillStyle = l.light
    g.beginPath()
    g.arc(sx, sy, Math.max(5, unit * 0.12), 0, Math.PI * 2)
    g.fill()

    const r = unit * 0.38
    for (let col = 0; col < cols; col++)
      for (const row of rowsIn(pot[kind][col] ?? 0)) {
        const { x, y } = centerOf(grid, cellFor(grid, tall, col, row))
        const q = squash(kind, col, row)
        g.save()
        g.translate(x, y)
        // Struck, it opens: bigger all round, so that it reads at arm's length.
        const open = calm() ? (col === lit ? 1.12 : 1) : q.y
        g.scale(open, open)
        if (kind === "tune") drawFlower(g, l, pot.seed, row, r)
        else drawDrum(g, l, row, r)
        g.restore()
      }
    if (kind === "tune") drawWind(l, pot, grid, cols)
  }
  /** What the wind plays, where it plays it: the child sees the tune turned over, or behind itself. */
  function drawWind(l: ReturnType<typeof look>, pot: Pot, grid: Grid, cols: number): void {
    const { tall } = place as Plot
    const unit = Math.min(grid.cw, grid.ch)
    const { song } = seam
    const g0: Growing = { ...pot, guest: song }
    // In the guest's round its own tune lies on the bed, as small flowers from where it came.
    if (song && guestSings(g0, light.turn)) {
      for (let col = 0; col < cols; col++)
        for (const row of rowsIn(song[col] ?? 0)) {
          const { x, y } = centerOf(grid, cellFor(grid, tall, col, row))
          const near = Math.max(0, 1 - Math.abs(light.col - col - 0.4) / 1.2)
          g.save()
          g.globalAlpha = 0.75 + 0.25 * near
          // Beside the child's own flower, or in the middle of an empty square.
          const both = has(pot.tune, col, row)
          g.translate(x + (both ? grid.cw * 0.3 : 0), y - (both ? grid.ch * 0.2 : 0))
          drawFlower(g, look(seam.save.guest - 1), (pot.seed + 2) % 3, row, unit * (0.23 + 0.09 * near))
          g.restore()
        }
    }
    for (const p of windIn(g0, cols, light.turn)) {
      const late = light.col - p.at
      // Off the top of the bed is an octave on: it is drawn at the edge.
      const row = Math.max(-0.35, Math.min(ROWS - 0.65, p.row))
      const [u, v] = [(p.at + 0.5) * (tall ? grid.ch : grid.cw), (row + 0.5) * (tall ? grid.cw : grid.ch)]
      const [x, y] = tall ? [grid.box.x + v, grid.box.y + u] : [grid.box.x + u, grid.box.y + grid.box.h - v]
      // The whole shape is there for the round, and each petal wakes as the light comes to it.
      const near = Math.max(0, late < 0 ? 1 + late / 1.2 : 1 - late / 0.9)
      g.save()
      g.globalAlpha = 0.42 + 0.58 * near
      g.translate(x, y - (calm() ? 0 : Math.sin(near * Math.PI * 0.5) * unit * 0.12))
      drawPetal(g, l, unit * (0.34 + 0.14 * near), calm() ? 0.5 : 0.5 + near * 0.9)
      g.restore()
    }
  }

  const dreaming = () => {
    const wish = wishOf(dancesOf(seam.save, bedNow()))
    return wish && wish !== dance && since > 7 && since % 18 < 10 ? wish : null
  }
  function drawStage(l: ReturnType<typeof look>, pot: Pot): void {
    const { stage } = place as Plot
    if (stage.h < 30) return
    const guest = seam.save.guest > 0 && seam.save.guest - 1 !== pot.bed ? seam.save.guest - 1 : null
    const dream = news || found ? null : dreaming()
    const beside = Boolean(news || found || dream)
    // The thought goes beside it on a low stage, and over it on a high one.
    const over = stage.h > stage.w * 0.95
    const s = Math.min(stage.h * (over && beside ? 0.5 : 0.75), stage.w * (beside && !over ? 0.44 : guest === null ? 0.7 : 0.42), 250)
    const floor = stage.y + stage.h - 6
    const cx = stage.x + stage.w * (beside && !over ? 0.27 : guest === null ? 0.5 : 0.32)
    const pose = poseOf(dance, beats, calm(), pot.bed)
    const stand = (who: number, x: number, size: number) => {
      g.save()
      g.translate(x, floor)
      g.scale(cheer.x, cheer.y)
      drawDancer(g, who, size, who === pot.bed ? pose : poseOf(dance, beats, calm(), who))
      g.restore()
    }
    if (guest !== null && !(beside && !over)) stand(guest, stage.x + stage.w * 0.72, s * (seam.song && light.turn % VERSE === VERSE - 1 ? 0.98 : 0.8))
    stand(pot.bed, cx, s)
    // How near the next thing is: a sprout that gets taller, at the dancer's feet.
    const tall = nearness(seam.save.grown)
    if (tall < 1 && seam.hasMore) {
      const size = Math.min(40, stage.h * 0.36) * (0.5 + 0.6 * tall)
      g.save()
      g.translate(stage.x + stage.w * 0.06 - size / 2 + 6, floor - size * 0.9)
      drawMark(g, "sprout", size, ink(), l)
      g.restore()
    }
    if (!beside) return
    const b = over ? Math.min(stage.w * 0.72, stage.h * 0.36, 140) : Math.min(stage.h * 0.8, stage.w * 0.46, 120)
    // Just over its head, however high the stage; a hop has room under it.
    const [bx, by] = over ? [stage.x + (stage.w - b) / 2, Math.max(stage.y + 4, floor - s * 1.3 - b * 1.2)] : [stage.x + stage.w * 0.52, stage.y + 6]
    block(g, bx, by, b, b, b * 0.24, dark() ? "#fff6e4" : "#fffdf6")
    for (const [k, r] of [[0, 0.08], [1, 0.05]] as const) {
      g.fillStyle = "#fffdf6"
      g.beginPath()
      if (over) g.arc(bx + b * (0.45 - k * 0.03), by + b * (1.07 + k * 0.12), b * r, 0, Math.PI * 2)
      else g.arc(bx - b * (0.08 + k * 0.12), by + b * (0.7 + k * 0.06), b * r, 0, Math.PI * 2)
      g.fill()
    }
    g.save()
    g.translate(bx, by)
    if (news) paintThing(g, news.thing, b)
    else if (found) {
      g.translate(b * 0.16, b * 0.16)
      drawMark(g, `dance-${found.dance}`, b * 0.68, "#d8344a", l)
    } else if (dream) paintDream(g, dream, pot.bed, b)
    g.restore()
  }
  /** A dance, and under it a bed that brings it. */
  function paintDream(c: CanvasRenderingContext2D, wish: Dance, bed: number, b: number): void {
    const { cols } = bedOf(bed)
    const as = example(wish, cols)
    const drums = as.drums.some((n) => n > 0)
    c.save()
    c.translate(b * 0.32, b * 0.05)
    drawMark(c, `dance-${wish}`, b * 0.36, "#8b5a78", look(bed))
    c.restore()
    // The picture lies as the bed does: time across, or time down.
    const tall = place?.tall ?? false
    const rows = drums ? DRUMS : ROWS
    const [across, down] = tall ? [rows, cols] : [cols, rows]
    const cell = Math.min((b * 0.84) / across, (b * 0.52) / down)
    const [x0, y0] = [(b - cell * across) / 2, b * 0.43 + (b * 0.52 - cell * down) / 2]
    for (let col = 0; col < cols; col++)
      for (let row = 0; row < rows; row++) {
        const [x, y] = tall ? [x0 + row * cell, y0 + col * cell] : [x0 + col * cell, y0 + (rows - 1 - row) * cell]
        const on = has(drums ? as.drums : as.tune, col, row)
        block(c, x + cell * 0.08, y + cell * 0.08, cell * 0.84, cell * 0.84, cell * 0.3, on ? "#d8344a" : "#e6d8cc")
      }
  }
  /** What has come up, as it looks on its tool. */
  function paintThing(c: CanvasRenderingContext2D, t: Thing, b: number): void {
    c.save()
    const bed = t.kind === "wind" ? bedNow() : t.bed
    if (t.kind === "bed") {
      c.beginPath()
      c.roundRect(b * 0.1, b * 0.1, b * 0.8, b * 0.8, b * 0.2)
      c.clip()
      drawPlace(c, look(bed), bed, b, b, 0)
      c.translate(b * 0.5, b * 0.88)
      drawDancer(c, bed, b * 0.62, poseOf("hop", 0, true))
    } else if (t.kind === "guest") {
      c.translate(b * 0.5, b * 0.92)
      drawDancer(c, bed, b * 0.8, poseOf("hop", 0, true))
    } else if (t.kind === "seed") {
      c.translate(b * 0.5, b * 0.5)
      drawFlower(c, look(bed), t.n, 2, b * 0.34)
    } else {
      c.translate(b * 0.16, b * 0.16)
      drawMark(c, t.kind === "wind" ? `wind-${t.wind}` : `ground${t.n as 0 | 1}`, b * 0.68, "#5a3049", look(bed))
    }
    c.restore()
  }
  /** The first time: a finger, over a square that would sound well next. */
  function drawHand(pot: Pot): void {
    const grid = place?.beds.tune
    if (!grid || !place) return
    const cols = [2, 6, 1, 5, 3, 7]
    const col = cols.find((c) => pot.tune[c] === 0)
    if (col === undefined) return
    const { x, y } = centerOf(grid, cellFor(grid, place.tall, col, (col + 1) % ROWS))
    const push = calm() ? 0 : Math.max(0, Math.sin(time * 3.4))
    g.strokeStyle = look().light
    g.lineWidth = 3
    g.beginPath()
    g.arc(x, y, Math.min(grid.cw, grid.ch) * (0.24 + 0.2 * push), 0, Math.PI * 2)
    g.stroke()
    const s = Math.max(44, grid.ch * 0.8)
    g.save()
    g.translate(x - s * 0.5, y - s * 0.04 + (1 - push) * s * 0.22)
    drawMark(g, "hand", s, ink(), look())
    g.restore()
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    const rooms = (shell.name === "play" ? playRooms : titleRooms)(w, hh, inset)
    titleArea = rooms.area
    shell.place(rooms)
    if (shell.name === "play") {
      const was = place
      place = plot(rooms, bedOf(bedNow()).cols, showing, toolCount)
      const both = Boolean(place.beds.tune && place.beds.drums)
      if (!both) active = showing
      flip.hidden = both
      if (was?.tall !== place.tall || Boolean(was?.beds.tune && was.beds.drums) !== both) {
        hands.letGo()
        hands.cursor = 0
      }
      hands.cursor = Math.min(hands.cursor, here().cols * here().rows - 1)
    } else fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: () => resize(), onEffects: (share) => {
    bits.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  let nextPilot = 1
  /** It has been at this bed so long. */
  let piloted = 0
  const pilot = (dt: number) => {
    piloted += dt
    // A bed has no end, but a child has: it goes home, and comes back to this pot or to a new one.
    if (piloted > PILOT_STAYS) return leave()
    nextPilot -= dt
    if (nextPilot > 0) return
    nextPilot = 0.7 + Math.random()
    if (Math.random() < 0.06 && !flip.hidden) return flip.click()
    active = place?.beds.tune && place.beds.drums ? (Math.random() < 0.3 ? "drums" : "tune") : showing
    stroke = new Stroke()
    touch(Math.floor(Math.random() * here().cols * here().rows))
    lifted()
    if (Math.random() < 0.15) shell.hud.querySelectorAll<HTMLButtonElement>(".tool")[Math.floor(Math.random() * toolCount)]?.click()
  }

  runLoop(arcade, {
    waits,
    governor,
    held: () => false,
    covered: () => shell.covered,
    update: (dt) => {
      time += dt
      since += dt
      sound.update()
      if (shell.name === "play" || shell.name === "home") moveLight(dt)
      if (arcade.settings.pilot && shell.name === "play") pilot(dt)
      // The host's bar shows the time; a host that does not, gets it here.
      const left = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
      if (clock.textContent !== left) clock.textContent = left
      if (news) news.left -= dt
      if (news && news.left <= 0) news = null
      // It waits its turn: one sign at a time over the dancer's head.
      if (found && !news) found.left -= dt
      if (found && found.left <= 0) found = null
      for (const list of [jump.tune, jump.drums]) for (const s of list) s.update(dt, calm())
      cheer.update(dt, calm())
      // A dream of drums, while only the flowers are up: the way to the drums beckons.
      flip.classList.toggle("fresh", shell.name === "play" && showing === "tune" && !news && !found && dreaming() === "stomp")
      bits.calm = calm()
      bits.update(dt)
    },
    draw,
  })

  // ─── The title ─────────────────────────────────────────────────────────────

  function showHome(): void {
    waits.cancel()
    seam.dropOffer()
    const has = seam.save.pots.length > 0
    shell.show(
      "home",
      wordmark("Beatbloom"),
      homeFoot(playButton(shell, { art: mark("play", 28, "#ffffff"), text: "Play", sub: bedOf(bedNow()).name, on: () => start() }), [
        ...(has ? [tile(shell, { id: "pots", art: mark("pots", 44), name: "Pots", on: () => seam.whenLoaded(() => showPots(0)) })] : []),
        ...(has ? [tile(shell, { id: "friends", art: mark("friends", 44), name: "Dancers", on: () => seam.whenLoaded(showFriends) })] : []),
      ]),
    )
    sound.to(bedNow(), "title")
    sound.grow(null, 0.3)
    resize()
    if (arcade.settings.pilot) waits.after(1.5, () => start(seam.save.pots.length > 0 && Math.random() < 0.5 ? "new" : undefined, bedNow()), "pilot")
  }

  // ─── A bed ─────────────────────────────────────────────────────────────────

  const flip = shell.button("round-btn flip", { label: "The other bed", quiet: true, on: () => show(showing === "tune" ? "drums" : "tune") })
  const strip = h("div", { class: "strip" })
  const clock = h("div", { class: "hud-left" })
  let toolCount = 2

  /** Into a pot: the last one, or the one asked for, or one made for it. From the title it waits for the save. */
  const start = (which: number | "new" | undefined = undefined, bed = 0) => seam.startRound(() => {
    waits.cancel()
    letGo()
    pulled = []
    if (which !== "new" || !seam.potNew(bed)) seam.goTo(which === "new" ? undefined : which)
    showing = active = "tune"
    news = found = null
    piloted = 0
    before = total()
    lastCol = -1
    light = { col: 0, turn: 0 }
    since = 0
    shell.hud.replaceChildren(h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Home", on: leave }, mark("home", 26)), h("div", { class: "hud-mid" }, clock), flip), strip)
    // The second tap of a double tap does not reach a tune the child has kept.
    shell.play("play", { settle: true })
    enter()
    // Which pot it is, and a first one, are kept though nothing is planted.
    keep()
  })
  /** The pot's bed, as it is now: its band, its tools, its place. */
  function enter(): void {
    const { pot } = seam
    if (!pot) return
    sound.to(pot.bed, "play", pot.water)
    dance = danceOf(pot.tune, pot.drums, bedOf(pot.bed).cols)
    drawTools()
    changed()
  }
  function leave(): void {
    letGo()
    keep()
    seam.endRound(score())
    showHome()
  }
  const total = () => seam.visit.dances + seam.visit.things + seam.visit.duets
  /** What had been found in this visit when the round began. */
  let before = 0
  /** What was found in this round. A full bed is not worth more than a sparse one. */
  const score = () => total() - before
  const keep = () => {
    if (seam.pot) void seam.store()
  }
  function show(kind: Kind): void {
    showing = active = kind
    hands.letGo()
    sound.turn()
    resize()
    paintFlip()
  }
  /** The button shows the bed it goes to. */
  const paintFlip = () => flip.replaceChildren(mark(showing === "tune" ? "drums" : "flowers", 34))

  /** The shed: only what there is a choice of. Each shows what is chosen; a tap goes to the next, or to the new one. */
  function drawTools(): void {
    const { pot, shed } = seam
    if (!pot) return
    const focus = document.activeElement?.className ?? ""
    const { bed } = pot
    const fresh = (kind: string, list: readonly (string | number)[]) => list.some((x) => seam.isFresh(`${kind}:${x}`))
    const tool = (id: string, label: string, art: HTMLElement, isNew: boolean, on: () => void) => shell.button(`tool ${id}${isNew ? " fresh" : ""}`, { label, quiet: true, on: () => {
      on()
      keep()
      drawTools()
      changed()
    } }, art, isNew ? h("i", { class: "bud", attrs: { "aria-hidden": "true" } }) : null)
    const seeds = shed.seeds(bed)
    const grounds = shed.grounds(bed)
    const all = [
      seeds.length > 1 && tool("seed", `Flower ${pot.seed + 1}`, icon(38, (c, s) => {
        c.translate(s / 2, s / 2)
        drawFlower(c, look(), pot.seed, 2, s * 0.42)
      }), fresh("seed", seeds.map((n) => `${bed}:${n}`)), () => {
        pot.seed = nextOf(seeds, pot.seed, (n) => seam.isFresh(`seed:${bed}:${n}`))
        seam.tried(`seed:${bed}:${pot.seed}`)
        changed()
        sound.taste(pot.seed)
      }),
      tool("ground", ["Drums", "Other drums", "No drums"][pot.ground] as string, mark(`ground${pot.ground as 0 | 1 | 2}`, 38), fresh("ground", grounds.map((n) => `${bed}:${n}`)), () => {
        pot.ground = nextOf(grounds, pot.ground, (n) => seam.isFresh(`ground:${bed}:${n}`))
        seam.tried(`ground:${bed}:${pot.ground}`)
        sound.leaf()
      }),
      tool("can", ["Slow", "Middling", "Quick"][pot.water] as string, mark(`can${pot.water as 0 | 1 | 2}`, 38), false, () => {
        pot.water = (pot.water + 1) % 3
        sound.water()
        sound.to(bed, "play", pot.water)
      }),
      shed.winds.length > 1 && tool("wind", windOf(pot.wind).name, mark(`wind-${pot.wind}`, 38), fresh("wind", shed.winds), () => {
        pot.wind = nextOf(shed.winds, pot.wind, (w) => seam.isFresh(`wind:${w}`))
        seam.tried(`wind:${pot.wind}`)
        sound.wind(shed.winds.indexOf(pot.wind))
      }),
      shed.beds.length > 1 && tool("place", bedOf(bed).name, placeArt(bed, 40), shed.beds.some((b) => b !== bed && seam.isFreshBed(b)), () => {
        move(pot, nextOf(shed.beds, bed, (b) => seam.isFreshBed(b)))
        seam.tried(`bed:${pot.bed}`)
        lastCol = -1
        light = { col: 0, turn: 0 }
        sound.to(pot.bed, "play", pot.water)
        sound.turn()
      }),
      tool("rake", "Rake", mark("rake", 38), false, () => {
        const back = pulled.pop()
        if (back) {
          put(pot[back.kind], back.col, back.row, true)
          sound.plant(back.kind, back.col, back.row, pot.seed)
          squash(back.kind, back.col, back.row).hit(-0.5)
        } else if (rake(pot)) sound.rake()
      }),
    ].filter((x): x is HTMLButtonElement => x !== false)
    strip.replaceChildren(...all)
    sound.ahead(nextOf(shed.beds, bed, (b) => seam.isFreshBed(b)))
    toolCount = all.length
    if (focus.startsWith("tool ")) strip.querySelector<HTMLElement>(`.${focus.split(" ")[1]}`)?.focus({ preventScroll: true })
    syncRake()
    paintFlip()
    if (shell.name === "play") resize()
  }
  const placeArt = (bed: number, size: number) => icon(size, (c, s) => {
    c.beginPath()
    c.roundRect(0, 0, s, s, s * 0.26)
    c.clip()
    drawPlace(c, look(bed), bed, s, s, 0)
    c.translate(s * 0.5, s * 0.96)
    drawDancer(c, bed, s * 0.74, poseOf("hop", 0, true))
  })
  let rakeAs = ""
  /** After a flower is pulled, or on a bare bed that was raked, the rake brings it back. */
  function syncRake(): void {
    const { pot } = seam
    const button = strip.querySelector<HTMLElement>(".rake")
    if (!pot || !button) return
    const as = pulled.length > 0 || (isBare(pot) && pot.raked.length > 0) ? "back" : "rake"
    const key = `${as}:${pot.bed}:${dark()}`
    if (key === rakeAs && button.dataset["as"] === as) return
    rakeAs = key
    button.dataset["as"] = as
    button.setAttribute("aria-label", as === "back" ? "Bring it back" : "Rake")
    button.replaceChildren(mark(as, 38))
  }

  // ─── Pots ──────────────────────────────────────────────────────────────────

  /** A pot with its tune in it, as the bed would show it lying across. */
  const potArt = (pot: Pot, size: number) => icon(size, (c, s) => {
    const l = look(pot.bed)
    c.save()
    c.beginPath()
    c.roundRect(0, 0, s, s * 0.7, s * 0.1)
    c.clip()
    drawPlace(c, l, pot.bed, s, s * 0.7, 0)
    c.restore()
    const { cols } = bedOf(pot.bed)
    const cell = Math.min((s * 0.9) / cols, (s * 0.6) / ROWS)
    const [x0, y0] = [(s - cell * cols) / 2, s * 0.05]
    for (let col = 0; col < cols; col++)
      for (let row = 0; row < ROWS; row++) {
        const on = has(pot.tune, col, row)
        block(c, x0 + col * cell + cell * 0.06, y0 + (ROWS - 1 - row) * cell + cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.3, on ? (l.petals[row] as string) : l.soil)
      }
    c.translate(s * 0.5, s)
    drawDancer(c, pot.bed, s * 0.3, poseOf(danceOf(pot.tune, pot.drums, cols), 0.4, true))
  }, "pot-art")
  let page = 0
  function showPots(at = page): void {
    const list = seam.save.pots
    const cells: HTMLElement[] = list.map((pot, i) => shell.button(`pot${i === 0 ? " chosen" : ""}`, { label: `Pot ${i + 1}: ${bedOf(pot.bed).name}, ${flowers(pot.tune, COLS)} flowers`, on: () => start(pot.id) }, potArt(pot, 104)))
    if (seam.canPot) cells.unshift(shell.button("pot new", { label: "A new pot", on: () => start("new", bedNow()) }, mark("new", 84)))
    const pages = Math.max(1, Math.ceil(cells.length / PAGE))
    page = ((at % pages) + pages) % pages
    const turn = (by: 1 | -1) => showPots(page + by)
    shell.show("pots", topbar("Pots", closeButton(shell, mark("close", 22), showHome)), fill("", h("div", { class: "pot-grid" }, ...cells.slice(page * PAGE, page * PAGE + PAGE))), h("div", { class: "shelf-foot" }, pages > 1 ? turnButton(shell, -1, mark("prev", 24), turn) : null, h("div", { class: "packet-side" }), pages > 1 ? turnButton(shell, 1, mark("next", 24), turn) : null))
    sound.to(bedNow(), "title")
    refreshOffer()
  }
  const refreshOffer = () => {
    if (shell.name === "pots") syncOffer(shell.el.querySelector(".packet-side"), seam.packetWaits(), () => shell.button("offer", { label: "Open a seed packet", on: () => void openPacket() }, mark("packet", 40), h("span", { text: "Seeds" })))
  }
  const openPacket = () => {
    sound.to(bedNow(), "problem")
    return take(seam, () => seam.openPacket(), { back: () => {
      sound.to(bedNow(), "title")
      refreshOffer()
    }, meant: showMoment })
  }
  function showMoment({ outcome, given, secondsAdded }: PacketAnswer): void {
    const good = outcome === "correct"
    sound.to(bedNow(), "title")
    if (good) sound.good()
    else sound.soft()
    const art = given ? icon(150, (c, s) => paintThing(c, given, s)) : mark("packet", 120)
    shell.moment("moment", (skip) => momentCard({ good, word: given ? "It grew!" : "The seeds sleep on", art, secondsAdded, clock: () => mark("clock", 18), skip }), 2, () => showPots())
  }

  // ─── Dancers ───────────────────────────────────────────────────────────────

  function showFriends(): void {
    const { beds, guests } = seam.shed
    const cards = BEDS.map((b, i) => {
      const [met, may] = [beds.includes(i), guests.includes(i)]
      const got = dancesOf(seam.save, i)
      const along = seam.save.guest - 1 === i
      const n = DANCES.filter((d) => danced(got, d)).length
      const portrait = icon(92, (c, s) => {
        c.beginPath()
        c.roundRect(0, 0, s, s, s * 0.2)
        c.clip()
        drawPlace(c, look(i), i, s, s, 0)
        if (!met) {
          c.fillStyle = "rgba(30, 18, 36, 0.62)"
          c.fillRect(0, 0, s, s)
          c.translate(s * 0.32, s * 0.36)
          drawMark(c, "lock", s * 0.38, "#fff6e4", look(i))
          return
        }
        c.translate(s * 0.5, s * 0.94)
        drawDancer(c, i, s * 0.8, poseOf("hop", 0, true))
      }, "portrait")
      const steps = h("span", { class: "steps" }, ...DANCES.map((d) => (danced(got, d) ? mark(`dance-${d}`, 22, dark() ? "#ffd98a" : "#b3283f") : h("i", { class: "not-yet" }))), ...(may ? BEDS.flatMap((_, at) => (((seam.heardIn(at) >> i) & 1) === 1 ? [placeArt(at, 22)] : [])) : []))
      return shell.button(`friend${along ? " along" : ""}${may && seam.isFresh(`guest:${i}`) ? " fresh" : ""}`, { label: met ? `${b.dancer}: ${n} of ${DANCES.length} dances${along ? ", comes along" : ""}` : "Someone not met yet", disabled: !may, on: () => {
        seam.save.guest = along ? 0 : i + 1
        seam.tried(`guest:${i}`)
        void seam.store()
        shell.again(showFriends, `.friend:nth-child(${i + 1})`)
      } }, portrait, h("span", { class: "friend-side" }, h("span", { class: "friend-name", text: met ? b.dancer : "?" }), steps))
    })
    shell.show("friends", topbar("Dancers", closeButton(shell, mark("close", 22), showHome)), fill("", h("div", { class: "friend-grid" }, ...cards)))
  }

  function showEnd(): void {
    letGo()
    const { visit } = seam
    const rows = endRows([{ art: mark("flowers", 30), text: "Tunes", n: visit.tunes.size }, { art: mark("friends", 30), text: "New dances", n: visit.dances }, { art: mark("friends", 30), text: "New duets", n: visit.duets }, { art: mark("sprout", 30), text: "Came up", n: visit.things }].filter((r) => r.n > 0), format)
    shell.show("end", resultCard("end-card", [icon(130, (c, s) => {
      c.translate(s / 2, s * 0.96)
      drawDancer(c, bedNow(), s * 0.9, poseOf(null, 0, true))
    }), cardTitle(arcade.saves.available ? "Your garden is kept" : "Good night, garden")], rows))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  /** The finger that has the bed. */
  let holder: number | null = null
  const under = (x: number, y: number): Kind | null => {
    for (const kind of ["tune", "drums"] as const) {
      const grid = gridOf(kind)
      if (grid && cellAt(grid, x, y, 8) >= 0) return kind
    }
    return null
  }
  listen(arcade, shell.canvas, (act) => {
    if (shell.name === "home") {
      if (act.kind === "press") start()
      return
    }
    if (shell.name !== "play" || !place) return
    if (act.kind === "press") {
      if (holder === null) {
        stroke = new Stroke()
        active = under(act.x, act.y) ?? active
      }
      if (hands.hand(act)) holder = act.id
      const { stage } = place
      if (under(act.x, act.y) === null && act.x > stage.x && act.x < stage.x + stage.w && act.y > stage.y && act.y < stage.y + stage.h) greet()
      return
    }
    if (act.kind === "hover") active = under(act.x, act.y) ?? active
    hands.hand(act)
    if ((act.kind === "release" || act.kind === "cancel") && act.id === holder) {
      holder = null
      if (act.kind === "release") lifted()
      keep()
    }
  }, { capture: true })
  /** The dancer is touched: it hops, dreams aloud, and somebody else may come. */
  function greet(): void {
    cheer.hit(0.4)
    since = 7.5
    seam.nextGuest()
    changed()
    sound.press()
  }
  /** An arrow over the edge of one bed goes to the other, across the notes and never along the time. */
  function overTheEdge(key: string): boolean {
    if (!place || !hands.shown) return false
    const way = meaning(key)
    const { row, col } = squareAt(here(), place.tall, hands.cursor)
    const [lower, higher] = place.tall ? ["left", "right"] : ["down", "up"]
    const to: Kind | null = active === "tune" && row === 0 && way === lower ? "drums" : active === "drums" && row === DRUMS - 1 && way === higher ? "tune" : null
    if (!to) return false
    if (gridOf(to)) active = to
    else show(to)
    hands.cursor = cellFor(here(), place.tall, col, to === "drums" ? DRUMS - 1 : 0)
    hands.shown = true
    sound.nudge()
    say(hands.cursor)
    return true
  }
  shell.keys({
    playing: () => shell.name === "play",
    play: (event) => {
      const n = Number(event.key)
      if (event.key !== " " && n >= 1 && n <= toolCount) {
        strip.querySelectorAll<HTMLButtonElement>(".tool")[n - 1]?.click()
        return true
      }
      if (overTheEdge(event.key)) return true
      stroke = new Stroke()
      const used = hands.key(event)
      if (used && meaning(event.key) === "go") {
        lifted()
        keep()
      }
      return used
    },
    back: () => {
      if (shell.name === "play") leave()
      else if (shell.covered) showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "pots") showPots()
    else if (shell.name === "friends") showFriends()
    else if (shell.name === "play") {
      drawTools()
      shell.hud.querySelector(".menu-btn")?.replaceChildren(mark("home", 26))
    }
  }
  let scheme = arcade.settings.scheme
  wireHost(arcade, seam, {
    settings: () => {
      if (scheme !== arcade.settings.scheme) redraw()
      scheme = arcade.settings.scheme
      resize()
    },
    wallet: () => {},
    problems: refreshOffer,
    timeUp: () => {
      waits.cancel()
      seam.endRound(score())
      keep()
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => (shell.name === "play" && place ? [place.beds.tune, place.beds.drums].flatMap((b) => (b ? gridTouch(b, "a square") : [])) : null),
    /** Where a square is on the screen. */
    square: (kind: Kind, col: number, row: number) => {
      const grid = gridOf(kind)
      return grid && place ? centerOf(grid, cellFor(grid, place.tall, col, row)) : null
    },
    plot: () => place,
    dream: () => {
      since = 8
    },
    news: (thing: Thing) => {
      news = { thing, left: 3 }
    },
    /** A visit in which some of everything was found: the end card at its fullest. */
    visited: () => {
      const { visit } = seam
      for (let id = 0; id < 12; id++) visit.tunes.add(id)
      visit.dances = visit.things = visit.duets = 24
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[beatbloom] could not load the save", error),
  )
}
