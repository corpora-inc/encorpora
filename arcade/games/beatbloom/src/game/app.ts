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
import { Bag, Fresh, Rng } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { cardTitle, clockText, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, momentCard, playButton, playRooms, resultCard, Shell, syncOffer, tile, titleRooms, topbar, turnButton, wordmark } from "../../../../parts/shell/index.ts"
import { BEDS, bedOf, COLS, DRUMS, flowers, has, hasBack, type Kind, move, newPot, type Pot, put, ROWS, rowsIn, rowsOf, Stroke, type Tune, unpack } from "../core/bed.ts"
import { type Dance, danced, danceOf, dancesFor, example, wishOf } from "../core/dance.ts"
import { BEATS, chordsOf } from "../core/harmony.ts"
import { hatAt, hatsFor, wearerOf } from "../core/hats.ts"
import { mothAt, mothTune } from "../core/moths.ts"
import { nearness, nextOf, type Thing } from "../core/grow.ts"
import { windOf } from "../core/winds.ts"
import { dancesOf } from "../save.ts"
import { block, dugEarth, drawDancer, drawDrum, drawFlower, drawHat, drawMark, drawMoth, drawPetal, drawPlace, drawPotShape, EYES, GESTURES, lookOf, type Mark, poseOf, UPRIGHT, withGesture } from "./art.ts"
import { DANCE_NAMES, DRUM_NAMES, GREW, ROW_NAMES, SLEEP } from "./lines.ts"
import { cellFor, type Plot, plot, squareAt } from "./layout.ts"
import { type PacketAnswer, Seam } from "./seam.ts"
import { type Growing, guestSings, VERSE, windIn } from "./sequencer.ts"
import { BedSound } from "./sound.ts"

type Screen = "home" | "pots" | "friends" | "dancer" | "moths" | "moth" | "play" | "moment" | "end"
/** Bits of `save.seen`. */
const SHOWN = 1
const ASKED = 2
/** Pots on a page. */
const PAGE = 6
/** Seconds the pilot stays at a bed: about a round (`roundSeconds` in game.json). */
const PILOT_STAYS = 105

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new BedSound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A bed of flowers that sings", first: "home", pages: ["pots", "friends", "dancer", "moths", "moth"], waits, sounds: { press: () => sound.press(), step: () => sound.nudge() } })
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
  /** A dancer, in the hat it has on. */
  const dancer = (c: CanvasRenderingContext2D, who: number, size: number, pose: ReturnType<typeof poseOf>) => {
    const n = seam.hatOn(who)
    drawDancer(c, who, size, pose, n < 0 ? null : hatAt(n))
  }
  /** In a hat it is taller, and is drawn so much smaller where there is little room over it. */
  const hatRoom = (who: number) => (seam.hatOn(who) < 0 ? 1 : 0.84)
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
  /** What is told over the dancer's head: something has come up, a chord or a groove is new, a raking of long ago goes to the basket. */
  type News = Thing | { readonly kind: "blown"; readonly tune: string } | { readonly kind: "gone"; readonly text: string } | { readonly kind: "shelved"; readonly pot: Pot } | { readonly kind: "chord"; readonly bits: number } | { readonly kind: "beat"; readonly n: number }
  let news: { readonly thing: News; left: number } | null = null
  /** What waits its turn. */
  let waiting: News[] = []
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
  const chance = new Rng(Math.floor(Math.random() * 2 ** 31))
  /** Up like a fountain, out like a ring, off on the wind to either side. */
  const throws = new Bag<(r: number, i: number, n: number) => readonly [number, number]>([
    (r) => [(Math.random() - 0.5) * r * 7, -Math.random() * r * 6],
    (r, i, n) => [Math.cos((i / n) * Math.PI * 2) * r * 3.4, Math.sin((i / n) * Math.PI * 2) * r * 3.4],
    (r) => [r * (2 + Math.random() * 4), -r * (1 + Math.random() * 3)],
    (r) => [-r * (2 + Math.random() * 4), -r * (1 + Math.random() * 3)],
  ], chance)
  const burst = (x: number, y: number, r: number, n: number) => {
    const way = throws.draw()
    const many = bits.many(n, 2)
    for (let k = 0; k < many; k++) {
      const [vx, vy] = way(r, k, many)
      bits.add("petal", x, y, vx, vy, 0.7, r * (0.1 + Math.random() * 0.08))
    }
  }
  /** A small thing the dancer does when something is planted: one of many, none again until the others have been. */
  const gestures = new Bag(Array.from({ length: GESTURES }, (_, i) => i), chance)
  const gesture = { which: 0, k: 1 }
  const react = () => {
    if (gesture.k < 0.5) return
    gesture.which = gestures.draw()
    gesture.k = 0
  }
  const lines = new Fresh(20)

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
    shell.canvas.setAttribute("aria-label", sayCell(here(), cell, has(pot[active], col, row) ? (active === "tune" ? "a flower" : (DRUM_NAMES[row] as string)) : "empty"))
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
    // It may be under news just now: it is held all the same.
    const dream = asked > 0 || holding > 0 ? dreaming() : null
    if (dream?.kind === active && has(dream.squares, col, row)) holding = 45
    put(pot[active], col, row, true)
    pulled = []
    // The flower first and then its note: the band reads the bed.
    sound.plant(active, col, row, pot.seed)
    squash(active, col, row).hit(-0.5)
    const { x, y } = centerOf(grid, cell)
    burst(x, y, Math.min(grid.cw, grid.ch) * 0.4, 5)
    react()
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
  const danceNow = (pot: Pot) => danceOf(pot.tune, pot.drums, pot.bed, dancesOf(seam.save, pot.bed))
  /** Something about the pot is different. */
  function changed(): void {
    const { pot } = seam
    if (!pot) return
    const { cols } = bedOf(pot.bed)
    const next = danceNow(pot)
    if (next !== dance) {
      // A dream is not broken off while it is being planted.
      if (!dreaming()) since = 0
      dance = next
    }
    sound.grow(pot, Math.min(1, (flowers(pot.tune, cols) + flowers(pot.drums, cols)) / (cols * 2)), seam.song)
    syncBack()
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
    const wished = seam.asksForMoth ? seam.dreamed : -1
    const { things, dance: first, chord, beat, listened } = seam.round()
    sound.motif(seam.pot)
    // The round just over was the guest's.
    if (light.turn % VERSE === 0 && lastTurn % VERSE === VERSE - 1 && seam.sang()) {
      cheer.hit(-0.3)
      sound.dance()
      const at = place?.stage
      if (at) burst(at.x + at.w * 0.7, at.y + at.h * 0.5, 24, 14)
    }
    const stage = place?.stage
    // Heard out: the sprout has had a drink of it.
    if (listened) {
      react()
      if (sprout) burst(sprout.x, sprout.y, 12, 6)
    }
    if (first) {
      dance = first
      since = 0
      found = { dance: first, left: 2.6 }
      cheer.hit(-0.35)
      sound.dance()
      if (stage) burst(stage.x + stage.w / 2, stage.y + stage.h * 0.5, 22, 12)
    }
    const { pot } = seam
    if (chord !== null && pot) {
      // The column that rang, wherever it stands, and its sign unless there is much to tell already.
      const grid = gridOf("tune")
      const col = pot.tune.indexOf(chord)
      if (grid && place) for (const row of rowsIn(chord)) {
        const { x, y } = centerOf(grid, cellFor(grid, place.tall, col, row))
        squash("tune", col, row).hit(-0.6)
        burst(x, y, Math.min(grid.cw, grid.ch) * 0.4, 6)
      }
      if (waiting.length < 2) waiting = [...waiting, { kind: "chord", bits: chord }]
      cheer.hit(-0.2)
    }
    if (beat !== null) {
      waiting = [...waiting, { kind: "beat", n: beat }]
      sound.dance()
      cheer.hit(-0.3)
    }
    // Made: the dream need be held no longer. A moth that comes because the garden has grown is not the one it asked for.
    if (first || things.some((t) => t.kind === "moth" && t.n === wished)) holding = 0
    if (things.length > 0) {
      waiting = [...waiting, ...things]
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
    const as = seam.pot ? danceNow(seam.pot) : "sway"
    g.save()
    g.translate(cx, floor)
    dancer(g, bedNow(), s * hatRoom(bedNow()), poseOf(as === null ? "sway" : as, beats, calm(), bedNow()))
    g.restore()
    row(6, s * 0.16, s * 0.12, 0)
    drawMoths({ x, y, w, h: hh * 0.6 })
  }

  /** The last few to come are about, over the dancer's head. */
  function drawMoths(sky: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): void {
    if (sky.h < 40) return
    const here = seam.moths
    for (let k = 0; k < Math.min(3, here.length); k++) {
      const t = calm() ? 0 : time * (0.5 + k * 0.13)
      const s = Math.max(16, Math.min(34, sky.w * 0.12))
      g.save()
      g.translate(sky.x + sky.w * (0.5 + 0.42 * Math.sin(t + k * 2.1)), sky.y + sky.h * (0.24 + 0.16 * Math.sin(t * 1.7 + k)))
      g.rotate(0.3 * Math.cos(t + k * 2.1))
      drawMoth(g, mothAt(here[k] as number), s, calm() ? 1 : 0.55 + 0.45 * Math.sin(time * 9 + k * 2))
      g.restore()
    }
  }
  function drawPlay(l: ReturnType<typeof look>): void {
    const { pot } = seam
    if (!pot || !place) return
    for (const kind of ["drums", "tune"] as const) {
      const grid = place.beds[kind]
      if (grid) drawBed(l, pot, kind, grid)
    }
    drawMoths(place.stage)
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
    const dream = onBed()
    const mine = dream?.kind === kind ? dream : null
    if (mine) {
      for (let col = 0; col < cols; col++)
        for (const row of rowsIn(mine.squares[col] ?? 0)) {
          if (has(pot[kind], col, row)) continue
          // To be planted: a broken line, as round something to cut out, and the ghost of what goes there. The rim the light gives is whole.
          const at = cellRect(grid, cellFor(grid, tall, col, row), Math.max(4, unit * 0.11))
          g.save()
          g.setLineDash([unit * 0.13, unit * 0.1])
          g.lineCap = "round"
          g.strokeStyle = "#ffffff"
          g.lineWidth = Math.max(2, unit * 0.05)
          g.beginPath()
          g.roundRect(at.x, at.y, at.w, at.h, unit * 0.18)
          g.stroke()
          g.restore()
          g.save()
          g.globalAlpha = 0.5
          g.translate(at.x + at.w / 2, at.y + at.h / 2)
          if (kind === "tune") drawFlower(g, l, pot.seed, row, r * 0.8)
          else drawDrum(g, l, row, r * 0.8)
          g.restore()
        }
    }
    for (let col = 0; col < cols; col++)
      for (const row of rowsIn(pot[kind][col] ?? 0)) {
        const { x, y } = centerOf(grid, cellFor(grid, tall, col, row))
        const q = squash(kind, col, row)
        // It stands in dug earth, dark enough for every petal; struck, the earth has a rim of light.
        const at = cellRect(grid, cellFor(grid, tall, col, row), Math.max(2, unit * 0.05))
        const rim = col === lit ? Math.max(2, unit * 0.05) : 0
        if (rim > 0) block(g, at.x, at.y, at.w, at.h, unit * 0.2, l.light)
        block(g, at.x + rim, at.y + rim, at.w - rim * 2, at.h - rim * 2, unit * 0.17, dugEarth(l))
        g.save()
        g.translate(x, y)
        // Asked, the dancer shows what is not in its dream too: it is only faint there.
        if (mine && !has(mine.squares, col, row)) g.globalAlpha = 0.3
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

  /** What the dancer would have in the bed: the squares of a dance, or of the tune of the next moth. */
  type Dream = { readonly dance: Dance | null; readonly moth: number; readonly kind: Kind; readonly squares: Tune }
  /** It was asked, by a touch: it dreams on for so long, and shows it on the bed. Only then: the bed is the child's. */
  let asked = 0
  /** And has stood there for so long. */
  let seenFor = 0
  /** Some of what was asked for is planted: it holds still so long after each flower of it, until it is made or raked. */
  let holding = 0
  const dreaming = (): Dream | null => {
    if (asked <= 0 && holding <= 0 && !(since > 7 && since % 18 < 10)) return null
    const wish = wishOf(dancesOf(seam.save, bedNow()), bedNow())
    if (wish === null) return { dance: null, moth: seam.dreamed, kind: "tune", squares: mothTune(seam.dreamed) }
    if (wish === dance) return null
    const as = example(wish, bedNow())
    return { dance: wish, moth: 0, kind: as.kind, squares: as[as.kind] }
  }
  /** What is shown of it: nothing while there is news. */
  const shownDream = () => (news || found || waiting.length > 0 ? null : dreaming())
  /** What of it stands on the bed itself. */
  const onBed = () => (asked > 0 || holding > 0 ? shownDream() : null)
  /** Where the sprout's leaves are, for what falls on them. */
  let sprout: { readonly x: number; readonly y: number } | null = null
  function drawStage(l: ReturnType<typeof look>, pot: Pot): void {
    const { stage, tall: upright } = place as Plot
    sprout = null
    if (stage.h < 30) return
    const guest = seam.save.guest > 0 && seam.save.guest - 1 !== pot.bed ? seam.save.guest - 1 : null
    const dream = shownDream()
    const beside = Boolean(news || found || dream)
    // The thought goes beside it on a low stage, and over it on a high one.
    const over = stage.h > stage.w * 0.95
    const s = Math.min(stage.h * (over && beside ? 0.5 : 0.75), stage.w * (beside && !over ? 0.44 : guest === null ? 0.7 : 0.42), 250)
    // Upright, it stands on the edge of the bed.
    const floor = stage.y + stage.h - (upright ? -2 : 6)
    const cx = stage.x + stage.w * (beside && !over ? 0.27 : guest === null ? 0.5 : 0.32)
    const pose = poseOf(dance, beats, calm(), pot.bed)
    const stand = (who: number, x: number, size: number) => {
      g.save()
      g.translate(x, floor)
      g.scale(cheer.x, cheer.y)
      dancer(g, who, size * hatRoom(who), who === pot.bed ? (calm() ? pose : withGesture(pose, gesture.which, gesture.k)) : poseOf(dance, beats, calm(), who))
      g.restore()
    }
    if (guest !== null && !(beside && !over)) stand(guest, stage.x + stage.w * 0.72, s * (seam.song && light.turn % VERSE === VERSE - 1 ? 0.98 : 0.8))
    stand(pot.bed, cx, s)
    // How near the next thing is: a sprout that gets taller, at the dancer's feet.
    const tall = nearness(seam.save.grown)
    if (tall < 1) {
      const size = Math.max(30, Math.min(56, stage.h * 0.5)) * (0.7 + 0.4 * tall)
      // In earth of its own, at the dancer's feet.
      const x = Math.max(stage.x + size * 0.45, cx - s * 0.46 - size * 0.4)
      g.fillStyle = l.edge
      g.beginPath()
      g.ellipse(x, floor, size * 0.42, size * 0.16, 0, Math.PI, Math.PI * 2)
      g.fill()
      g.save()
      g.translate(x - size / 2, floor - size * 0.98)
      drawMark(g, "sprout", size, ink(), l)
      g.restore()
      sprout = { x, y: floor - size * 0.6 }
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
    if (news?.thing.kind === "gone") paintGone(g, news.thing.text, b)
    else if (news?.thing.kind === "shelved") paintShelved(g, news.thing.pot, b)
    else if (news?.thing.kind === "blown") paintBlown(g, news.thing.tune, pot, b)
    else if (news?.thing.kind === "chord") paintChord(g, news.thing.bits, pot.bed, b)
    else if (news?.thing.kind === "beat") paintBeat(g, news.thing.n, pot.bed, b)
    else if (news) paintThing(g, news.thing, b)
    else if (found) {
      g.translate(b * 0.16, b * 0.16)
      drawMark(g, `dance-${found.dance}`, b * 0.68, "#d8344a", l)
    } else if (dream) paintDream(g, dream, pot, b)
    g.restore()
    // The first dreams of all: a finger on the dancer. It is how to ask.
    if (dream && !news && !found && !seam.seen(ASKED)) {
      const size = Math.max(40, s * 0.5)
      const push = calm() ? 0 : Math.max(0, Math.sin(time * 3.4))
      g.save()
      g.translate(cx - size * 0.3, floor - s * 0.42 + (1 - push) * size * 0.2)
      drawMark(g, "hand", size, ink(), l)
      g.restore()
    }
  }
  /** Its sign, and whether it is of flowers or of drums. The squares are shown on the bed itself (`drawBed`). */
  function paintDream(c: CanvasRenderingContext2D, dream: Dream, pot: Pot, b: number): void {
    const l = look(pot.bed)
    c.save()
    if (dream.dance) {
      c.translate(b * 0.1, b * 0.08)
      drawMark(c, `dance-${dream.dance}`, b * 0.62, "#8b5a78", l)
    } else {
      c.translate(b * 0.42, b * 0.42)
      drawMoth(c, mothAt(dream.moth), b * 0.7, calm() ? 1 : 0.6 + 0.4 * Math.sin(time * 5))
    }
    c.restore()
    c.save()
    c.translate(b * 0.76, b * 0.76)
    if (dream.kind === "tune") drawFlower(c, l, pot.seed, 0, b * 0.17)
    else drawDrum(c, l, 0, b * 0.17)
    c.restore()
  }
  /** Two flowers or three, one over the other as they stand in the bed, and how they ring. */
  function paintChord(c: CanvasRenderingContext2D, bits: number, bed: number, b: number, small = false): void {
    const rows = rowsIn(bits)
    const l = look(bed)
    // On a small square the flowers have all of it.
    const step = small ? (b * 0.98) / rows.length : (b * 0.86) / Math.max(2.4, rows.length)
    // On earth, as in the bed: the white one too can be seen on paper.
    const wide = small ? 0.62 : 0.42
    block(c, b * (0.5 - wide / 2), b * 0.5 - (rows.length * step) / 2, b * wide, rows.length * step, b * 0.1, l.edge)
    for (const [i, row] of rows.entries()) {
      c.save()
      c.translate(b * 0.5, b * 0.5 + ((rows.length - 1) / 2 - i) * step)
      drawFlower(c, l, 0, row, small ? Math.min(step * 0.5, b * 0.24) : step * 0.42)
      c.restore()
    }
    if (small) return
    c.strokeStyle = "#8b5a78"
    c.lineWidth = b * 0.045
    for (const d of [-1, 1]) for (const k of [0.3, 0.42]) {
      c.beginPath()
      c.arc(b * 0.5, b * 0.5, b * k, d < 0 ? Math.PI - 0.55 : -0.55, d < 0 ? Math.PI + 0.55 : 0.55)
      c.stroke()
    }
  }
  /** Which drums make the groove; and one that is said twice, twice. */
  function paintBeat(c: CanvasRenderingContext2D, n: number, bed: number, b: number): void {
    const l = look(bed)
    const drums = [[0, 1], [0, 2], [1, 2], [0, 1, 2], [0, 1, 0, 1]][n] as readonly number[]
    const wide = b * 0.86
    const two = n === 4
    block(c, b * 0.05, b * (two ? 0.05 : 0.2), b * 0.9, b * (two ? 0.9 : 0.6), b * 0.12, l.edge)
    for (const [i, row] of drums.entries()) {
      const [at, of] = two ? [i % 2, 2] : [i, drums.length]
      c.save()
      c.translate((b - wide) / 2 + (wide * (at + 0.5)) / of, b * (two ? (i < 2 ? 0.28 : 0.72) : 0.5))
      drawDrum(c, l, row, Math.min((wide / of) * 0.42, b * (two ? 0.2 : 0.3)))
      c.restore()
    }
  }
  /** A raking of long ago, going off on the wind into the basket. */
  function paintBlown(c: CanvasRenderingContext2D, was: string, pot: Pot, b: number): void {
    const { tune } = unpack(was)
    const l = look(pot.bed)
    const gone = news ? 1 - news.left / 3.4 : 0
    for (let col = 0; col < COLS; col++)
      for (const row of rowsIn(tune[col] ?? 0)) {
        const off = calm() ? 0 : Math.max(0, gone * 1.6 - col * 0.07)
        c.save()
        c.globalAlpha = 1
        c.translate(b * (0.12 + col * 0.09 + (0.68 - col * 0.09) * Math.min(1, off)), b * (0.56 - row * 0.1 - Math.sin(Math.min(1, off) * Math.PI) * 0.16 + (0.2 + row * 0.1) * Math.min(1, off)))
        drawFlower(c, l, pot.seed, row, b * 0.06)
        c.restore()
      }
    c.save()
    c.translate(b * 0.62, b * 0.6)
    drawMark(c, "basket", b * 0.36, "#8b5a78", l)
    c.restore()
  }
  /** The oldest in the basket goes up and away: there is no room for more than so many. */
  function paintGone(c: CanvasRenderingContext2D, text: string, b: number): void {
    const { tune } = unpack(text.slice(1))
    const l = look(Number(text[0]))
    const k = calm() ? 0.35 : news ? 1 - news.left / 3.4 : 0
    c.save()
    c.translate(b * 0.08, b * 0.56)
    drawMark(c, "basket", b * 0.4, "#8b5a78", l)
    c.restore()
    for (let col = 0; col < COLS; col++)
      for (const row of rowsIn(tune[col] ?? 0)) {
        const off = Math.max(0, Math.min(1, k * 1.7 - col * 0.07))
        c.save()
        c.globalAlpha = off < 0.7 ? 1 : (1 - off) / 0.3
        c.translate(b * (0.26 + off * (0.2 + col * 0.06)), b * (0.6 - off * (0.42 + row * 0.03)))
        drawFlower(c, l, 0, row, b * 0.055)
        c.restore()
      }
  }
  /** The pot played longest ago goes down to the cellar by itself: there it is, whole. */
  function paintShelved(c: CanvasRenderingContext2D, pot: Pot, b: number): void {
    const k = calm() ? 0.5 : news ? Math.min(1, (1 - news.left / 3.4) * 1.5) : 0
    c.save()
    c.translate(b * 0.5, b * (0.52 + k * 0.2))
    dancer(c, pot.bed, b * 0.3, UPRIGHT)
    drawPotShape(c, 0, b * 0.12, b * 0.3, "#c9683f", "#a34f30")
    c.restore()
    c.save()
    c.translate(b * 0.2, b * 0.36)
    drawMark(c, "crate", b * 0.6, "#8b5a78", look(pot.bed))
    c.restore()
  }
  /** What has come up, as it looks on its tool. */
  function paintThing(c: CanvasRenderingContext2D, t: Thing, b: number): void {
    c.save()
    if (t.kind === "moth") {
      c.translate(b * 0.5, b * 0.52)
      drawMoth(c, mothAt(t.n), b * 0.86)
      c.restore()
      return
    }
    if (t.kind === "hat") {
      const who = wearerOf(t.n)
      c.translate(b * 0.5, b * 0.95)
      drawDancer(c, who, b * 0.66, UPRIGHT, hatAt(t.n))
      c.restore()
      return
    }
    const bed = t.kind === "wind" ? bedNow() : t.bed
    if (t.kind === "bed") {
      c.beginPath()
      c.roundRect(b * 0.1, b * 0.1, b * 0.8, b * 0.8, b * 0.2)
      c.clip()
      drawPlace(c, look(bed), bed, b, b, 0)
      c.translate(b * 0.5, b * 0.88)
      dancer(c, bed, b * 0.62, poseOf("hop", 0, true))
    } else if (t.kind === "guest") {
      c.translate(b * 0.5, b * 0.92)
      dancer(c, bed, b * 0.8, poseOf("hop", 0, true))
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
      const { stage } = place
      dancerButton.hidden = stage.h < 44 || stage.w < 44
      for (const [side, n] of [["left", stage.x + 8], ["top", stage.y], ["width", stage.w - 16], ["height", stage.h]] as const) dancerButton.style.setProperty(side, `${n}px`)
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
      if (shell.name === "dancer" || shell.name === "moth") live?.(dt)
      gesture.k = Math.min(1, gesture.k + dt / 0.6)
      if (arcade.settings.pilot && shell.name === "play") pilot(dt)
      // The host's bar shows the time; a host that does not, gets it here.
      const left = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
      if (clock.textContent !== left) clock.textContent = left
      if (news) news.left -= dt
      if (news && news.left <= 0) news = null
      if (!news) {
        const [thing, ...rest] = waiting
        if (thing) news = { thing, left: 3.4 }
        waiting = rest
      }
      // Its time runs while it is there to be seen, and not under news.
      if (onBed()) {
        seenFor += dt
        asked = Math.max(0, asked - dt)
        holding = Math.max(0, holding - dt)
      }
      // It waits its turn: one sign at a time over the dancer's head.
      if (found && !news) found.left -= dt
      if (found && found.left <= 0) found = null
      for (const list of [jump.tune, jump.drums]) for (const s of list) s.update(dt, calm())
      cheer.update(dt, calm())
      // A dream of the bed that is not up: the way to it beckons.
      const dream = shell.name === "play" ? shownDream() : null
      flip.classList.toggle("fresh", dream !== null && !flip.hidden && dream.kind !== showing)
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
        ...(has ? [tile(shell, { id: "pots", art: seam.pot ? potArt(seam.pot, 170) : mark("pots", 44), name: "Pots", on: () => seam.whenLoaded(() => showPots(0, "shelf")) })] : []),
        ...(has ? [tile(shell, { id: "friends", art: icon(170, paintFriends), name: "Dancers", on: () => seam.whenLoaded(showFriends) })] : []),
        ...(seam.moths.length > 0 ? [tile(shell, { id: "moths", art: icon(170, (c, s) => {
          c.translate(s / 2, s / 2)
          drawMoth(c, mothAt(seam.moths[0] ?? 0), s * 0.94)
        }), name: "Moths", on: () => seam.whenLoaded(() => showMoths(0)) })] : []),
      ]),
    )
    sound.to(bedNow(), "title")
    sound.motif(seam.pot)
    sound.grow(null, 0.3)
    resize()
    if (arcade.settings.pilot) waits.after(1.5, () => start(seam.save.pots.length > 0 && Math.random() < 0.5 ? "new" : undefined, bedNow()), "pilot")
  }

  /** Everybody met so far, up to three in front and the rest behind them. */
  function paintFriends(c: CanvasRenderingContext2D, s: number): void {
    const met = seam.shed.beds
    const spots = met.length === 1 ? [[0.5, 0.94, 0.86]] : met.length === 2 ? [[0.3, 0.92, 0.66], [0.7, 0.94, 0.66]] : [[0.24, 0.95, 0.52], [0.76, 0.95, 0.52], [0.5, 0.97, 0.56], [0.33, 0.56, 0.46], [0.69, 0.56, 0.46]]
    for (const i of [3, 4, 0, 1, 2]) {
      const [who, spot] = [met[i], spots[i]]
      if (who === undefined || !spot) continue
      c.save()
      c.translate((spot[0] as number) * s, (spot[1] as number) * s)
      dancer(c, who, (spot[2] as number) * s, poseOf("hop", 0, true, who))
      c.restore()
    }
  }

  // ─── A bed ─────────────────────────────────────────────────────────────────

  const flip = shell.button("round-btn flip", { label: "The other bed", quiet: true, on: () => show(showing === "tune" ? "drums" : "tune") })
  const strip = h("div", { class: "strip" })
  /** A raking goes to the basket, at once; and then, if one had to leave that, which. */
  const tellRaked = (left: string | null, gone: string | null) => {
    if (left) news = { thing: { kind: "blown", tune: left }, left: 3.4 }
    if (gone) waiting = [{ kind: "gone", text: gone }, ...waiting]
  }
  /** The way back: each flower pulled, then each raking, the last first. It stands apart from the rake, which only ever clears. */
  const backButton = shell.button("round-btn way-back", { label: "Bring it back", quiet: true, on: () => {
    const { pot } = seam
    const last = pulled.pop()
    if (last && pot) {
      put(pot[last.kind], last.col, last.row, true)
      sound.plant(last.kind, last.col, last.row, pot.seed)
      squash(last.kind, last.col, last.row).hit(-0.5)
    } else {
      const { did, left, gone } = seam.back()
      if (did) sound.leaf()
      tellRaked(left, gone)
    }
    keep()
    changed()
  } })
  /** For the keys: a finger touches the dancer itself, on the canvas. */
  const dancerButton = shell.button("dancer-spot", { label: "The dancer", quiet: true, on: () => greet() })
  const clock = h("div", { class: "hud-left" })
  let toolCount = 2

  /** Into a pot: the last one, or the one asked for, or one made for it. From the title it waits for the save. */
  const start = (which: number | "new" | undefined = undefined, bed = 0, from: Parameters<Seam["potNew"]>[1] = null) => seam.startRound(() => {
    waits.cancel()
    letGo()
    pulled = []
    if (which !== "new" || !seam.potNew(bed, from)) seam.goTo(which === "new" ? undefined : which)
    showing = active = "tune"
    news = found = null
    waiting = []
    asked = holding = 0
    piloted = 0
    before = total()
    lastCol = -1
    light = { col: 0, turn: 0 }
    since = 0
    shell.hud.replaceChildren(h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Home", on: leave }, mark("home", 26)), backButton, h("div", { class: "hud-mid" }, clock), flip), strip, dancerButton)
    // The second tap of a double tap does not reach a tune the child has kept.
    backButton.replaceChildren(mark("back", 32))
    shell.play("play", { settle: true })
    enter()
    // A pot more on the shelf, and one has gone down for it.
    if (seam.shelved) waiting = [{ kind: "shelved", pot: seam.shelved }]
    seam.shelved = null
    // Which pot it is, and a first one, are kept though nothing is planted.
    keep()
  })
  /** The pot's bed, as it is now: its band, its tools, its place. */
  function enter(): void {
    const { pot } = seam
    if (!pot) return
    sound.to(pot.bed, "play", pot.water)
    dance = danceNow(pot)
    sound.motif(pot)
    drawTools()
    changed()
  }
  function leave(): void {
    letGo()
    keep()
    seam.endRound(score())
    showHome()
  }
  const total = () => seam.visit.dances + seam.visit.things + seam.visit.duets + seam.visit.moths + seam.visit.hats + seam.visit.chords + seam.visit.beats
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
      tool("ground", ["The mole drums", "Two moles drum", "The mole sleeps"][pot.ground] as string, mark(`ground${pot.ground as 0 | 1 | 2}`, 38), fresh("ground", grounds.map((n) => `${bed}:${n}`)), () => {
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
        asked = holding = 0
        move(pot, nextOf(shed.beds, bed, (b) => seam.isFreshBed(b)))
        seam.tried(`bed:${pot.bed}`)
        lastCol = -1
        light = { col: 0, turn: 0 }
        sound.to(pot.bed, "play", pot.water)
        sound.turn()
      }),
      tool("rake", "Rake", mark("rake", 38), false, () => {
        const { did, left, gone } = seam.rake()
        if (!did) return
        pulled = []
        asked = holding = 0
        sound.rake()
        tellRaked(left, gone)
      }),
    ].filter((x): x is HTMLButtonElement => x !== false)
    strip.replaceChildren(...all)
    sound.ahead(nextOf(shed.beds, bed, (b) => seam.isFreshBed(b)))
    toolCount = all.length
    if (focus.startsWith("tool ")) strip.querySelector<HTMLElement>(`.${focus.split(" ")[1]}`)?.focus({ preventScroll: true })
    syncBack()
    paintFlip()
    if (shell.name === "play") resize()
  }
  const placeArt = (bed: number, size: number) => icon(size, (c, s) => {
    c.beginPath()
    c.roundRect(0, 0, s, s, s * 0.26)
    c.clip()
    drawPlace(c, look(bed), bed, s, s, 0)
    c.translate(s * 0.5, s * 0.96)
    dancer(c, bed, s * 0.74, poseOf("hop", 0, true))
  })
  function syncBack(): void {
    const { pot } = seam
    backButton.hidden = !pot || (pulled.length === 0 && !hasBack(pot))
  }

  // ─── Pots ──────────────────────────────────────────────────────────────────

  /** A pot: its tune, as the bed would show it lying across, and its dancer looking out. */
  const potArt = (pot: Pot, size: number) => icon(size, (c, s) => {
    const l = look(pot.bed)
    c.save()
    c.beginPath()
    c.roundRect(0, 0, s, s, s * 0.1)
    c.clip()
    drawPlace(c, l, pot.bed, s, s, 0)
    const { cols } = bedOf(pot.bed)
    const cell = Math.min((s * 0.92) / cols, (s * 0.54) / ROWS)
    const [x0, y0] = [(s - cell * cols) / 2, s * 0.04]
    block(c, x0 - s * 0.02, y0 - s * 0.02, cell * cols + s * 0.04, cell * ROWS + s * 0.04, s * 0.04, l.edge)
    for (let col = 0; col < cols; col++)
      for (let row = 0; row < ROWS; row++) {
        const [x, y] = [x0 + col * cell, y0 + (ROWS - 1 - row) * cell]
        block(c, x + cell * 0.05, y + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.24, l.soil)
        if (!has(pot.tune, col, row)) continue
        c.save()
        c.translate(x + cell / 2, y + cell / 2)
        drawFlower(c, l, pot.seed, row, cell * 0.46)
        c.restore()
      }
    c.save()
    // Standing up in its pot, whatever its height, with its eyes over the rim.
    c.translate(s * 0.5, s * (0.585 + (EYES[pot.bed] ?? 0.6) * 0.42))
    dancer(c, pot.bed, s * 0.42, UPRIGHT)
    c.restore()
    drawPotShape(c, s * 0.5, s * 1.02, s * 0.44, "#c9683f", "#a34f30")
    c.restore()
  }, "pot-art")
  let page = 0
  /** What the page of pots is for: to play one, to put some away, or to fetch one back. */
  let shelf: "shelf" | "tidy" | "cellar" | "compost" | "basket" = "shelf"
  function showPots(at = page, how = shelf): void {
    seam.settle()
    if (how === "basket" && seam.save.blown.length > 0) {
      showBasket(at)
      return
    }
    // Nothing to put away, or nothing there: the shelf.
    shelf = (how === "tidy" && seam.shelf.length < 2) || how === "basket" || ((how === "cellar" || how === "compost") && seam.cellar.length + seam.composted.length + seam.save.blown.length === 0) ? "shelf" : how
    const below = shelf === "cellar" || shelf === "compost"
    const going = shelf === "tidy" || shelf === "compost"
    const list = below ? seam.cellar : seam.shelf
    const does = shelf === "tidy" ? "put it away" : shelf === "compost" ? "compost it" : shelf === "cellar" ? "bring it back" : "play it"
    const cells: HTMLElement[] = list.map((pot, i) => shell.button(`pot${i === 0 && shelf === "shelf" ? " chosen" : ""}${going ? " going" : ""}`, { label: `Pot ${i + 1}: ${bedOf(pot.bed).name}, ${flowers(pot.tune, COLS)} flowers: ${does}`, on: () => {
      if (!going) return start(pot.id)
      if (shelf === "tidy") seam.putAway(pot.id)
      else seam.compost(pot.id)
      showPots(page)
    } }, potArt(pot, 170), going ? mark(shelf === "tidy" ? "putAway" : "compost", 34) : null))
    // The way back stands first, as long as the game is open.
    if (shelf === "compost" && seam.composted.length > 0) cells.unshift(shell.button("pot undo", { label: "Bring back the pot composted last", on: () => {
      seam.uncompost()
      showPots(page)
    } }, mark("back", 84)))
    // Old rakings stand first in the cellar, in their basket.
    if (shelf === "cellar" && seam.save.blown.length > 0) cells.unshift(shell.button("pot basket", { label: `Tunes raked long ago: ${seam.save.blown.length}`, on: () => showPots(0, "basket") }, mark("basket", 84)))
    if (shelf === "shelf") cells.unshift(seam.canPot ? shell.button("pot new", { label: "A new pot", on: () => start("new", bedNow()) }, mark("new", 84)) : shell.button("pot full", { label: "The garden is full: compost a pot to make room", on: () => showPots(0, "compost") }, mark("full", 84), mark("compost", 34)))
    const pages = Math.max(1, Math.ceil(cells.length / PAGE))
    page = ((at % pages) + pages) % pages
    const turn = (by: 1 | -1) => showPots(page + by)
    const to = (which: typeof shelf) => showPots(0, shelf === which ? "shelf" : which)
    const top = h("div", { class: "pots-top" }, h("div", { class: "bar-title", text: shelf === "tidy" ? "Put away" : shelf === "compost" ? "Compost" : below ? "Cellar" : "Pots" }),
      !below && seam.shelf.length > 1 ? shell.button(`round-btn tidy${shelf === "tidy" ? " on" : ""}`, { label: shelf === "tidy" ? "Done putting away" : "Put pots away", on: () => shell.again(() => to("tidy"), ".tidy") }, mark("putAway", 32)) : null,
      below ? shell.button(`round-btn compost${shelf === "compost" ? " on" : ""}`, { label: shelf === "compost" ? "Done composting" : "Compost pots", on: () => shell.again(() => showPots(0, shelf === "compost" ? "cellar" : "compost"), ".compost") }, mark("compost", 32)) : null,
      shelf !== "tidy" && (below || seam.cellar.length + seam.save.blown.length > 0) ? shell.button(`round-btn cellar${shelf === "cellar" ? " on" : ""}`, { label: below ? "Back to the shelf" : "Pots put away", on: () => shell.again(() => (below ? showPots(0, "shelf") : to("cellar")), ".cellar") }, mark("cellar", 32)) : null)
    shell.show("pots", topbar(top, closeButton(shell, mark("close", 22), showHome)), fill("", h("div", { class: "pot-grid" }, ...cells.slice(page * PAGE, page * PAGE + PAGE))), h("div", { class: "shelf-foot" }, pages > 1 ? turnButton(shell, -1, mark("prev", 24), turn) : null, h("div", { class: "packet-side" }), pages > 1 ? turnButton(shell, 1, mark("next", 24), turn) : null))
    sound.to(bedNow(), "title")
    refreshOffer()
  }
  /** Tunes too old for their pots' way back: a tap plants one in a pot of its own. */
  function showBasket(at: number): void {
    shelf = "basket"
    const list = seam.save.blown
    const pages = Math.max(1, Math.ceil(list.length / PAGE))
    page = ((at % pages) + pages) % pages
    const turn = (by: 1 | -1) => showBasket(page + by)
    const cells = list.slice(page * PAGE, page * PAGE + PAGE).map((text) => {
      const pot = { ...newPot(0, Number(text[0])), ...unpack(text.slice(1)) }
      return shell.button("pot", { label: `A tune raked long ago: ${bedOf(pot.bed).name}, ${flowers(pot.tune, COLS)} flowers: plant it in a pot`, on: () => {
        const got = seam.fetch(text)
        if (got) start(got.id)
        else showPots(0, "compost")
      } }, potArt(pot, 170))
    })
    shell.show("pots", topbar(h("div", { class: "pots-top" }, h("div", { class: "bar-title", text: "Basket" })), closeButton(shell, mark("close", 22), () => showPots(0, "cellar"))), fill("", h("div", { class: "pot-grid" }, ...cells)), h("div", { class: "shelf-foot" }, pages > 1 ? turnButton(shell, -1, mark("prev", 24), turn) : null, pages > 1 ? turnButton(shell, 1, mark("next", 24), turn) : null))
    sound.to(bedNow(), "title")
  }
  const refreshOffer = () => {
    if (shell.name === "pots" && shelf === "shelf") syncOffer(shell.el.querySelector(".packet-side"), seam.packetWaits(), () => shell.button("offer", { label: "Open a seed packet", on: () => void openPacket() }, mark("packet", 40), h("span", { text: "Seeds" })))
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
    sound.motif(seam.pot)
    if (good) sound.good()
    else sound.soft()
    const art = given ? icon(150, (c, s) => paintThing(c, given, s)) : mark("packet", 120)
    shell.moment("moment", (skip) => momentCard({ good, word: lines.from(given ? GREW : SLEEP), art, secondsAdded, clock: () => mark("clock", 18), skip }), 2, () => showPots(0, "shelf"))
  }

  // ─── Dancers ───────────────────────────────────────────────────────────────

  const portraitOf = (i: number, met: boolean, size: number) => icon(size, (c, s) => {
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
    dancer(c, i, s * 0.8 * hatRoom(i), poseOf("hop", 0, true, i))
  }, "portrait")
  function showFriends(): void {
    const { beds, guests } = seam.shed
    const cards = BEDS.map((b, i) => {
      const met = beds.includes(i)
      const all = dancesFor(i)
      const got = dancesOf(seam.save, i)
      const n = all.filter((d) => danced(got, d)).length
      const along = seam.save.guest - 1 === i
      return shell.button(`friend${along ? " along" : ""}${guests.includes(i) && seam.isFresh(`guest:${i}`) ? " fresh" : ""}`, { label: met ? `${b.dancer}: ${n} of ${all.length} dances${along ? ", comes along" : ""}` : "Someone not met yet", disabled: !met, on: () => showDancer(i) },
        portraitOf(i, met, 160), h("span", { class: "friend-side" }, h("span", { class: "friend-name", text: met ? b.dancer : "?" }), h("span", { class: "steps" }, ...(met ? all.map((d) => h("i", { class: danced(got, d) ? "yes" : "" })) : []))))
    })
    shell.show("friends", topbar("Dancers", closeButton(shell, mark("close", 22), showHome)), fill("", h("div", { class: "friend-grid" }, ...cards)))
  }
  /** Draws the dancer on its own page, a moment on. */
  let live: ((dt: number) => void) | null = null
  /** One dancer, dancing: each dance it has found is there to be seen again. */
  function showDancer(who: number, shown: Dance = "sway", side: "dances" | "sounds" = "dances"): void {
    const { dancer: called } = bedOf(who)
    const got = dancesOf(seam.save, who)
    const may = seam.shed.guests.includes(who)
    const along = seam.save.guest - 1 === who
    seam.tried(`guest:${who}`)
    const size = 200
    let t = 0
    const canvas = icon(size, () => {}, "live")
    const c = canvas.getContext("2d")
    live = (dt) => {
      t += dt * 1.7
      if (!c) return
      c.save()
      c.beginPath()
      c.roundRect(0, 0, size, size, size * 0.14)
      c.clip()
      drawPlace(c, look(who), who, size, size, calm() ? 0 : t)
      c.translate(size * 0.5, size * 0.9)
      dancer(c, who, size * 0.6, poseOf(shown, t, calm(), who))
      c.restore()
    }
    live(0)
    const steps = dancesFor(who).map((d) => danced(got, d)
      ? shell.button(`step${d === shown ? " on" : ""}`, { label: DANCE_NAMES[d], on: () => shell.again(() => showDancer(who, d, side), ".step.on") }, mark(`dance-${d}`, 34, dark() ? "#ffd98a" : "#b3283f"))
      : h("span", { class: "step not-yet", label: "A dance not found yet", attrs: { role: "img" } }))
    /** What has rung in this bed, and what has been drummed: a tap says a chord again. */
    const sounds = [
      ...chordsOf(who).map((bits) => seam.hasChord(who, bits)
        ? shell.button("step", { label: `The ${rowsIn(bits).map((r) => ROW_NAMES[r]).join(" and the ")} flower together`, quiet: true, on: () => {
          sound.to(who, "title")
          sound.recite([bits, 0, 0, 0, 0, 0, 0, 0], who)
        } }, icon(43, (p, s) => paintChord(p, bits, who, s, true)))
        : h("span", { class: "step not-yet", label: "A chord not heard yet", attrs: { role: "img" } })),
      ...BEATS.map((name, n) => seam.hasBeat(who, n)
        ? h("span", { class: "step", label: `A groove: ${name}`, attrs: { role: "img" } }, icon(40, (p, s) => paintBeat(p, n, who, s)))
        : h("span", { class: "step not-yet", label: "A groove not drummed yet", attrs: { role: "img" } })),
    ]
    const hats = hatsFor(who, seam.save.grown)
    const sang = BEDS.flatMap((_, at) => (((seam.heardIn(at) >> who) & 1) === 1 ? [placeArt(at, 40)] : []))
    shell.show("dancer", topbar(called, closeButton(shell, mark("close", 22), showFriends)), fill("", h("div", { class: "one-dancer" },
      h("div", { class: "one-stage" }, canvas, h("div", { class: "one-does" },
        hats.length > 0 ? shell.button("come hat", { label: `Another hat: ${called} has ${hats.length}`, on: () => {
          // The next one, and after the last a bare head.
          const own = [...hats, -1]
          seam.wear(who, own[(own.indexOf(seam.hatOn(who)) + 1) % own.length] as number)
          shell.again(() => showDancer(who, shown, side), ".hat")
        } }, icon(34, (p, s) => {
          // On dark, whatever its cloth and whatever the button's own color.
          block(p, 0, 0, s, s, s * 0.28, look(who).edge)
          p.translate(s * 0.5, s * 0.82)
          drawHat(p, hatAt(hats[0] as number), s * 0.62)
        })) : null,
        may ? shell.button(`come along-with${along ? " on" : ""}`, { label: along ? `${called} comes along to other beds: stay home` : `Bring ${called} along to other beds`, on: () => {
          seam.save.guest = along ? 0 : who + 1
          void seam.store()
          shell.again(() => showDancer(who, shown, side), ".along-with")
        } }, mark(along ? "home" : "friends", 30), h("span", { text: along ? "Stay home" : "Come along" })) : null,
        shell.button("come other-side", { label: side === "dances" ? "What rings in this bed" : "The dances", on: () => shell.again(() => showDancer(who, shown, side === "dances" ? "sounds" : "dances"), ".other-side") }, mark(side === "dances" ? "chord" : "dance-spin", 32)))),
      side === "dances"
        ? h("div", { class: "one-side" }, h("div", { class: "step-grid" }, ...steps), sang.length > 0 ? h("div", { class: "sang", label: `Has sung in ${sang.length} other beds`, attrs: { role: "img" } }, ...sang) : null)
        : h("div", { class: "one-side" }, h("div", { class: "step-grid sounds" }, ...sounds)))))
  }

  let mothPage = 0
  /** Every moth that has come, the last first: tap one to hear what it sings. */
  function showMoths(at = mothPage): void {
    const list = seam.moths
    const pages = Math.max(1, Math.ceil(list.length / PAGE))
    mothPage = ((at % pages) + pages) % pages
    const cells = list.slice(mothPage * PAGE, mothPage * PAGE + PAGE).map(mothAt).map((m) => shell.button("moth-card", { label: m.name, quiet: true, on: () => {
      showMoth(m.n)
      sound.recite(mothTune(m.n), bedNow())
    } }, icon(130, (c, s) => {
      c.translate(s / 2, s / 2)
      drawMoth(c, m, s * 0.94)
    }), h("span", { class: "moth-name", text: m.name })))
    const turn = (by: 1 | -1) => showMoths(mothPage + by)
    shell.show("moths", topbar("Moths", closeButton(shell, mark("close", 22), showHome)), fill("", h("div", { class: "moth-grid" }, ...cells)), h("div", { class: "shelf-foot" }, pages > 1 ? turnButton(shell, -1, mark("prev", 24), turn) : null, pages > 1 ? turnButton(shell, 1, mark("next", 24), turn) : null))
  }
  /** One moth, and its tune: to be heard, or planted in a pot of its own and gone on with. */
  function showMoth(n: number): void {
    const m = mothAt(n)
    const tune = mothTune(n)
    const size = 200
    let t = 0
    const canvas = icon(size, () => {}, "live")
    const c = canvas.getContext("2d")
    live = (dt) => {
      t += dt
      if (!c) return
      c.save()
      c.beginPath()
      c.roundRect(0, 0, size, size, size * 0.14)
      c.clip()
      drawPlace(c, look(), bedNow(), size, size, calm() ? 0 : t)
      c.translate(size * (0.5 + (calm() ? 0 : 0.06 * Math.sin(t * 1.1))), size * (0.5 + (calm() ? 0 : 0.05 * Math.sin(t * 1.9))))
      drawMoth(c, m, size * 0.74, calm() ? 1 : 0.7 + 0.3 * Math.sin(t * 6))
      c.restore()
    }
    live(0)
    const picture = icon(150, (p, s) => {
      const l = look()
      const cell = s / COLS
      p.translate(0, (s - cell * ROWS) / 2)
      for (let col = 0; col < COLS; col++)
        for (let row = 0; row < ROWS; row++) {
          block(p, (col + 0.05) * cell, (ROWS - 1 - row + 0.05) * cell, cell * 0.9, cell * 0.9, cell * 0.24, l.soil)
          if (!has(tune, col, row)) continue
          p.save()
          p.translate((col + 0.5) * cell, (ROWS - row - 0.5) * cell)
          drawFlower(p, l, 0, row, cell * 0.44)
          p.restore()
        }
    }, "moth-tune")
    shell.show("moth", topbar(m.name, closeButton(shell, mark("close", 22), () => showMoths())), fill("", h("div", { class: "one-dancer" },
      h("div", { class: "one-stage" }, canvas),
      h("div", { class: "one-side" }, shell.button("hear", { label: "Hear its tune", quiet: true, on: () => sound.recite(tune, bedNow()) }, picture),
        shell.button("come", { label: "Plant its tune in a new pot", on: () => (seam.canPot ? start("new", bedNow(), { tune }) : showPots(0, "shelf")) }, mark("new", 30), h("span", { text: "Plant it" }))))))
  }

  function showEnd(): void {
    letGo()
    const { visit, pot } = seam
    const rows = endRows([{ art: mark("friends", 30), text: "New dances", n: visit.dances }, { art: mark("duet", 30), text: "New duets", n: visit.duets }, { art: mark("chord", 30), text: "New chords", n: visit.chords }, { art: mark("groove", 30), text: "New grooves", n: visit.beats }, { art: mark("sprout", 30), text: "Came up", n: visit.things }, { art: mark("moths", 30), text: "New moths", n: visit.moths }, { art: mark("hat", 30), text: "New hats", n: visit.hats }].filter((r) => r.n > 0), format)
    const title = cardTitle("Good night, garden")
    // The child's own tune, and who danced to it.
    shell.show("end", resultCard("end-card", [pot ? potArt(pot, 170) : mark("friends", 130), title], rows))
    // Said once it is so.
    void seam.isKept().then((kept) => {
      if (kept) title.textContent = "Your garden is kept"
    })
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
      if (under(act.x, act.y) === null && act.x > stage.x && act.x < stage.x + stage.w && act.y > stage.y && act.y < stage.y + stage.h) {
        const beside = seam.save.guest > 0 && seam.save.guest - 1 !== bedNow() && !news && !found && !shownDream()
        if (beside && act.x > stage.x + stage.w * 0.55) visitor()
        else greet()
      }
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
  /** The guest is touched: it goes, and the next one comes, or nobody. */
  function visitor(): void {
    cheer.hit(0.4)
    seam.nextGuest()
    changed()
    sound.press()
  }
  /** The dancer is touched: it hops, and dreams aloud. Whoever is beside it stays. */
  function greet(): void {
    cheer.hit(0.4)
    react()
    seam.see(ASKED)
    // Asked again, it puts its dream down, and the bed is as it was; but not by the second tap of two, nor before the dream has been seen.
    if (asked > 0 || holding > 0) {
      if (seenFor > 1) asked = holding = since = 0
    } else {
      since = 7.5
      asked = 24
      seenFor = 0
    }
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
      if (event.key === "0") {
        greet()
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
      else if (shell.name === "dancer") showFriends()
      else if (shell.name === "moth") showMoths()
      else if (shell.covered) showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "pots") showPots()
    else if (shell.name === "moths" || shell.name === "moth") showMoths()
    else if (shell.name === "friends" || shell.name === "dancer") showFriends()
    else if (shell.name === "play") {
      drawTools()
      shell.hud.querySelector(".menu-btn")?.replaceChildren(mark("home", 26))
      backButton.replaceChildren(mark("back", 32))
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
    /** Whether the way to the other bed beckons, and what is dreamed of. */
    telling: () => news?.thing.kind ?? null,
    rings: () => (onBed()?.squares ?? []).reduce((n, bits) => n + rowsIn(bits).length, 0),
    beckons: () => ({ flip: flip.className.includes("fresh"), wish: dreaming()?.dance ?? null, showing }),
    /** A card after a problem, with the longest there is to say on it. */
    longest: () => {
      const word = shell.el.querySelector(".moment-word")
      if (word) word.textContent = [...GREW, ...SLEEP].reduce((a, b) => (b.length > a.length ? b : a))
    },
    dream: (isAsked = false) => {
      since = 8
      asked = isAsked ? 24 : 0
    },
    news: (thing: Thing) => {
      news = { thing, left: 3 }
    },
    /** A visit in which some of everything was found: the end card at its fullest. */
    visited: () => {
      const { visit } = seam
      visit.dances = visit.things = visit.duets = visit.moths = visit.hats = visit.chords = visit.beats = 24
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
