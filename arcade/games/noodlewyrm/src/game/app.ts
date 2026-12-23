// Noodlewyrm: the screens, and the parts wired together.
//
// Title (Play, Gardens, Looks, Guests) → a run → its card → the next garden.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Particles, Pops, type PopStyle, Shake, Squash } from "../../../../parts/fx/index.ts"
import { listen, meaning } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { cardActions, cardTitle, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, playButton, points, resultCard, Shell, syncOffer, tabs, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { Child, CHILDREN } from "../core/child.ts"
import { CELLS, type Garden, GARDENS, SIZE } from "../core/gardens.ts"
import { Guide, SHOWN } from "../core/guide.ts"
import { Patience } from "../core/patience.ts"
import { drawnOf, KNOTS } from "../core/knots.ts"
import { type Bite, type Dir, LANTERNS, LEAST, type Event as Happening, opposite, Run } from "../core/run.ts"
import { came, gardenOpen, guestsMet, isHot, nextGarden, pepperOpen, SEEN } from "../save.ts"
import { type Shelf, WARDROBE } from "../wardrobe.ts"
import { drawBit, drawBite, drawBody, drawBowl, drawClay, drawFriendHead, drawGuest, drawHand, drawHead, drawKnot, drawLantern, drawMark, drawPad, drawSoup, drawStone, drawWhirl, drawWyrm, INK, type Mark, SOUPS, type Soup } from "./art.ts"
import { Steering } from "./input.ts"
import { allTitles, goalOf, nameOf, titleOf, TITLES } from "./lines.ts"
import { type Bump, BUMPS, crossingAt, type Eat, EATS, type Lane, laneFor } from "./moods.ts"
import { type Done, type PotAnswer, Seam } from "./seam.ts"
import { Sound, stateOf } from "./sound.ts"
import { centre, type Field, lineOf, PER, playView, RIM, shifts, titleField, VEC, type View } from "./view.ts"

type Screen = "home" | "gardens" | "looks" | "guests" | "play" | "result" | "moment" | "end"
const CLOTH = { light: { ground: "#3f7f78", weave: "#4a8c84" }, dark: { ground: "#1f3d3c", weave: "#274a48" } } as const
const WAYS: Readonly<Record<string, Dir>> = { up: 0, right: 1, down: 2, left: 3 }
const NOTE: PopStyle = { font: "900 {px} ui-rounded, system-ui, sans-serif", fill: "#fff6e2", edge: INK, edgeWidth: 0.26 }
/** A run with no turn for this many steps smells the dumplings: a trail from the nearest. */
const LOST_STEPS = 16
/** How long a guest takes over the soup when its wish has come true, and its thanks at the rim. */
const CROSS_S = 2.2
const THANKS_S = 3.2

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A bowl of soup with a noodle wyrm in it", first: "home", pages: ["gardens", "looks", "guests"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("noodlewyrm needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const cloth = () => CLOTH[arcade.settings.scheme === "dark" ? "dark" : "light"]
  const calm = () => arcade.settings.reducedMotion
  const ink = () => (arcade.settings.scheme === "dark" ? "#fff0d6" : INK)
  const mark = (name: Mark, size = 24, color = ink()) => icon(size, (c, s) => drawMark(c, name, s, color))
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const fresh = new Fresh(TITLES)

  // ─── The run on the screen ────────────────────────────────────────────────

  let run: Run | null = null
  /** The run behind the title: a careful wyrm at home. */
  let demo = newDemo()
  let demoChild = new Child(CHILDREN.careful, 11)
  /** The last step, 0 to 1 of the way across the screen, and how long it takes. */
  let phase = 1
  let span = 0.4
  let grew = false
  let moved = false
  /** Eaten by the rules, and not yet by the picture. */
  let eating: { bite: Bite; what: Bite["kind"] } | null = null
  /** Places along the body, in points, where a dumpling is on its way down. */
  let bulges: number[] = []
  /** The face it makes at the last dumpling, and what is still to sound of it. */
  const eats = new Fresh<Eat>(8)
  const bumps = new Fresh<Bump>(8)
  let face: { eat: Eat; t: number } | null = null
  let sore: Bump = BUMPS[0] as Bump
  /** Rings of steam from a mouth: where, and how old. */
  let rings: { x: number; y: number; t: number }[] = []
  /** Where a wish that was nearly drawn went another way. */
  let nearly: { cell: number; t: number } | null = null
  /** The garden is shown before the wyrm sets off. */
  let ready = 0
  let quiet = 0
  let turned = 0
  let time = 0
  let thanks: { knot: number; t: number; part: number } | null = null
  /** The wyrm shakes its head, for so long still. */
  let shakes = 0
  let lane: Lane = { dx: 0, dy: 0, size: 1 }
  let wishAge = 0
  let wave = 0
  /** The way to draw what a new guest wishes for. */
  const guide = new Guide()
  /** At a turn of a path the wyrm waits for the child, a little; not for one who lets it. */
  let patience = new Patience(0, true)
  const pressed = [0, 0, 0, 0]
  const squash = new Squash(380, 0.32)
  const shake = new Shake({ most: 7, turn: 0.01, fade: 0.45 })
  const pops = new Pops()
  const bits = new Particles(
    {
      steam: { colors: ["#ffffff"], gravity: -30, drag: { x: 1.5, y: 1 }, draw: (c, b, t) => blob(c, b.r * (0.6 + t), b.color, 0.35) },
      drop: { colors: ["#fff3cf", "#ffd98a", "#ffffff"], gravity: 420, drag: { x: 1, y: 0 }, draw: (c, b) => blob(c, b.r, b.color, 1) },
      bit: { colors: ["#fff4d8", "#ffe2a0"], gravity: 380, drag: { x: 1, y: 0 }, draw: (c, b) => {
        c.rotate(b.turn)
        c.beginPath()
        c.roundRect(-b.r * 1.5, -b.r * 0.6, b.r * 3, b.r * 1.2, b.r * 0.6)
        c.fillStyle = b.color
        c.fill()
        c.strokeStyle = INK
        c.lineWidth = b.r * 0.3
        c.stroke()
      } },
      spark: { colors: ["#ffd75e", "#fff3b0", "#ffb21f"], gravity: 60, drag: { x: 2.4, y: 2 }, draw: (c, b, t) => {
        c.rotate(b.turn)
        drawBit(c, "spark", b.r * (1.2 - t * 0.5), b.color)
      } },
      bubble: { colors: ["#e6fbff", "#ffffff"], gravity: -70, drag: { x: 2, y: 1.2 }, draw: (c, b, t) => drawBit(c, "bubble", b.r * (0.8 + t * 0.7), b.color) },
      heart: { colors: ["#ef5f7c", "#ff9bb0"], gravity: -40, drag: { x: 2, y: 1.4 }, draw: (c, b) => drawBit(c, "heart", b.r, b.color) },
      note: { colors: ["#4a2318", "#8f3f24"], gravity: -50, drag: { x: 1.4, y: 1 }, draw: (c, b) => drawBit(c, "note", b.r * 1.1, b.color) },
      leaf: { colors: ["#ff8a1f", "#ffd75e", "#7cc04f", "#ef6f94"], gravity: 90, drag: { x: 2, y: 1.4 }, draw: (c, b) => {
        c.rotate(b.turn)
        c.beginPath()
        c.ellipse(0, 0, b.r * 1.5, b.r * 0.7, 0, 0, 7)
        c.fillStyle = b.color
        c.fill()
      } },
    },
    160,
  )
  function blob(c: CanvasRenderingContext2D, r: number, color: string, alpha: number): void {
    c.globalAlpha *= alpha
    c.beginPath()
    c.arc(0, 0, r, 0, 7)
    c.fillStyle = color
    c.fill()
  }

  let view: View = playView(390, 700, { top: 0, right: 0, bottom: 0, left: 0 })
  let field: Field = view.field
  let [W, H] = [390, 700]
  const px = (x: number, y: number) => ({ x: field.x + x * field.c, y: field.y + y * field.c })
  const shown = (): Run => (run && (shell.name === "play" || shell.name === "result" || shell.name === "moment" || shell.name === "end") ? run : demo)

  function newDemo(): Run {
    return new Run({ garden: GARDENS[0] as Garden, seed: Math.floor(Math.random() * 2 ** 31), pace: 1 })
  }

  // ─── Drawing ──────────────────────────────────────────────────────────────

  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    drawCloth()
    const now = shown()
    const soup = SOUPS[now.garden.id] as Soup
    g.save()
    g.translate(field.x + shake.x, field.y + shake.y)
    drawBowl(g, seam.rack.wearing("bowl"), SIZE * field.c, RIM * field.c)
    if (now === run) drawRim(now)
    g.save()
    g.beginPath()
    g.roundRect(0, 0, SIZE * field.c, SIZE * field.c, now.garden.wraps ? field.c * 0.35 : 2)
    g.clip()
    drawField(now, soup)
    g.restore()
    if (!now.garden.wraps) drawWall()
    g.restore()
    if (shell.name === "play" && run) {
      drawPads(run)
      drawWish(run)
      if (wantsHand(run)) drawTeacher(wayTo(run))
      else if (firstWish(run) && run.queue.length === 0) drawTeacher(guide.turn(run))
    }
    bits.draw(g)
    pops.draw(g, W, 6)
  }
  function drawCloth(): void {
    const c = cloth()
    g.fillStyle = c.ground
    g.fillRect(0, 0, W, H)
    g.strokeStyle = c.weave
    g.lineWidth = 7
    g.beginPath()
    for (let x = 14; x < W; x += 34) {
      g.moveTo(x, 0)
      g.lineTo(x, H)
    }
    for (let y = 14; y < H; y += 34) {
      g.moveTo(0, y)
      g.lineTo(W, y)
    }
    g.stroke()
  }
  /** Eight lanterns on the rim: the tide. When the last is lit, the soup rises. */
  function drawRim(now: Run): void {
    const c = field.c
    for (let i = 0; i < LANTERNS; i++) drawLantern(g, ((i + 0.5) / LANTERNS) * SIZE * c, -RIM * c * 0.5, Math.max(5, c * 0.27), i < now.lanterns ? 1 + (calm() ? 0 : Math.sin(time * 5 + i) * 0.05) : 0)
  }
  function drawWall(): void {
    const w = SIZE * field.c
    g.strokeStyle = INK
    g.lineWidth = field.c * 0.24
    g.strokeRect(0, 0, w, w)
    g.strokeStyle = "#f3e3bf"
    g.lineWidth = field.c * 0.1
    g.setLineDash([field.c * 0.42, field.c * 0.16])
    g.strokeRect(0, 0, w, w)
    g.setLineDash([])
  }

  function drawField(now: Run, soup: Soup): void {
    const c = field.c
    drawSoup(g, soup, SIZE, c, GARDENS.indexOf(now.garden) + 1)
    if (now.garden.drifts) drawStream(soup)
    // Under all that can be bumped into or eaten: a guest never hides a stone.
    if (now === run) drawCrossing()
    const pulse = ready > 0 && !calm() ? 1 + Math.max(0, Math.sin(time * 9)) * 0.14 : 1
    for (const s of now.garden.stones) {
      const p = centre(s)
      drawStone(g, p.x * c, p.y * c, c * 0.57 * pulse, soup)
    }
    for (const s of now.garden.whirls ?? []) {
      const p = centre(s)
      drawWhirl(g, p.x * c, p.y * c, c * 0.52 * pulse, calm() ? 0 : time)
    }
    if (soup.dark) drawNight(now)
    if (now.garden.clay) drawClay(g, seam.rack.wearing("bowl"), now.garden.clay, SIZE, c)
    if (now === run) drawPath()
    if (lost(now) || wantsHand(now)) drawTrail(now)
    if (now.friend) drawFriend(now)
    for (const b of now.bites) drawOne(b, now)
    if (eating) drawOne(eating.bite, now)
    drawWyrmIn(now)
    if (now === run) drawAfter()
    if (wave > 0) drawTide(soup)
  }
  /** The guest whose wish came true comes through the soup, under everything that lies in it, in its own manner. */
  function drawCrossing(): void {
    if (!thanks || calm()) return
    const u = (THANKS_S - thanks.t) / CROSS_S
    if (u >= 1) return
    const c = field.c
    const p = crossingAt(thanks.knot, u, lane)
    if (p.size < 0.1) return
    g.save()
    g.translate(p.x * SIZE * c, p.y * SIZE * c)
    g.rotate(p.turn)
    drawGuest(g, thanks.knot, p.size * c, time, "glad")
    g.restore()
  }
  /** Over the wyrm: rings of steam, and where a wish went another way. */
  function drawAfter(): void {
    const c = field.c
    for (const r of rings) {
      g.globalAlpha = Math.max(0, 1 - r.t) * 0.9
      g.beginPath()
      g.ellipse(r.x * c, (r.y - r.t * 1.6) * c, c * (0.3 + r.t * 0.7), c * (0.16 + r.t * 0.34), 0, 0, 7)
      g.strokeStyle = "#ffffff"
      g.lineWidth = c * 0.17 * (1.2 - r.t)
      g.stroke()
      g.globalAlpha = 1
    }
    if (nearly) {
      const p = centre(nearly.cell)
      g.beginPath()
      g.arc(p.x * c, p.y * c, c * (0.75 + (calm() ? 0 : Math.sin(time * 9) * 0.1)), 0, 7)
      g.strokeStyle = INK
      g.lineWidth = c * 0.24
      g.stroke()
      g.strokeStyle = "#ff8a1f"
      g.lineWidth = c * 0.12
      g.stroke()
    }
  }
  function drawOne(b: Bite, now: Run): void {
    const c = field.c
    const p = centre(b.cell)
    const age = Math.min(1, (now.steps - b.born + phase) / 1.2)
    const bob = calm() ? 0 : Math.sin(time * 3 + b.cell) * c * 0.04
    const up = b.kind === "hop" && !calm() ? Math.abs(Math.sin(time * 5)) * c * 0.13 : 0
    g.save()
    g.translate(p.x * c, p.y * c + bob - up)
    const s = calm() ? 1 : 0.3 + 0.7 * age + Math.sin(age * Math.PI) * 0.25
    g.scale(s, s)
    drawBite(g, b.kind, c * 0.46, calm() ? 0 : time)
    g.restore()
  }
  /** Night: dark but for the light of the wyrm, the longer the wider; a dumpling always has a glint of its own. */
  function drawNight(now: Run): void {
    const c = field.c
    for (const b of now.bites) {
      const p = centre(b.cell)
      g.globalAlpha = 0.2
      g.beginPath()
      g.arc(p.x * c, p.y * c, c * (0.95 + (calm() ? 0 : Math.sin(time * 3 + b.cell) * 0.08)), 0, 7)
      g.fillStyle = "#ffe9a0"
      g.fill()
      g.globalAlpha = 1
    }
    g.fillStyle = "#cfd8ff"
    for (let i = 0; i < 14; i++) {
      g.globalAlpha = calm() ? 0.5 : 0.35 + 0.35 * Math.sin(time * 1.6 + i * 2)
      g.beginPath()
      g.arc((((i * 37) % CELLS) % SIZE + 0.3) * c, (Math.floor(((i * 53) % CELLS) / SIZE) + 0.6) * c, c * 0.05, 0, 7)
      g.fill()
    }
    g.globalAlpha = 1
  }
  function drawStream(soup: Soup): void {
    const c = field.c
    g.strokeStyle = soup.line
    g.lineWidth = c * 0.1
    g.lineCap = "round"
    for (let y = 0; y < SIZE; y++) for (let k = 0; k < 3; k++) {
      const x = (((k * SIZE) / 3 + y * 1.7 + (calm() ? 0 : time * 0.9)) % (SIZE + 1)) - 0.5
      g.beginPath()
      g.moveTo(x * c, (y + 0.86) * c)
      g.quadraticCurveTo((x + 0.35) * c, (y + 0.74) * c, (x + 0.7) * c, (y + 0.86) * c)
      g.stroke()
    }
  }
  /** As the eye sees it, never round the edge: a hint that points away from the dumpling teaches nothing. */
  const seenFar = (a: number, b: number) => Math.abs(centre(a).x - centre(b).x) + Math.abs(centre(a).y - centre(b).y)
  /** The path of a new guest's shape: a pale noodle under the soup, with its turns as arrows. It goes as the wyrm comes along it. */
  function drawPath(): void {
    const { path, at } = guide
    if (!path || !run || run.over) return
    const c = field.c
    // From the head, so that it joins the wyrm; in stretches, where it goes round the edge.
    // For a child who has left it, it lies where it was.
    const from = centre(guide.on ? run.head : (path.cells[0] as number))
    g.lineCap = g.lineJoin = "round"
    for (const [color, wide] of [[INK, 0.4], ["#fffdf4", 0.26]] as const) {
      let last = from
      g.beginPath()
      g.moveTo(from.x * c, from.y * c)
      path.cells.forEach((cell, i) => {
        if (i < at) return
        const p = centre(cell)
        if (Math.hypot(p.x - last.x, p.y - last.y) < 1.1) g.lineTo(p.x * c, p.y * c)
        else g.moveTo(p.x * c, p.y * c)
        last = p
      })
      g.strokeStyle = color
      g.lineWidth = c * wide
      g.stroke()
    }
    path.cells.forEach((cell, i) => {
      if (i < at) return
      const p = centre(cell)
      const way = path.dirs[i + 1]
      const turns = way !== undefined && way !== path.dirs[i]
      g.save()
      g.translate(p.x * c, p.y * c)
      if (turns) {
        g.rotate((way * Math.PI) / 2)
        g.beginPath()
        g.arc(0, 0, c * 0.36, 0, 7)
        g.fillStyle = "#c2482f"
        g.fill()
        g.beginPath()
        g.moveTo(-c * 0.15, c * 0.06)
        g.lineTo(0, -c * 0.14)
        g.lineTo(c * 0.15, c * 0.06)
        g.strokeStyle = "#fffdf4"
        g.lineWidth = c * 0.12
        g.stroke()
      } else {
        g.beginPath()
        g.arc(0, 0, c * (i === path.cells.length - 1 ? 0.26 : 0.09), 0, 7)
        g.fillStyle = i === path.cells.length - 1 ? "#ff8a1f" : INK
        g.fill()
      }
      g.restore()
    })
  }
  function nearest(now: Run): Bite | null {
    return now.bites.reduce<Bite | null>((a, b) => (a && seenFar(a.cell, now.head) <= seenFar(b.cell, now.head) ? a : b), null)
  }
  /** The smell of the nearest dumpling: small rings from it toward the head. It says where, and leaves the way to the child. */
  function drawTrail(now: Run): void {
    const b = nearest(now)
    if (!b) return
    const [from, to] = [centre(b.cell), centre(now.head)]
    const [dx, dy] = [to.x - from.x, to.y - from.y]
    const n = Math.floor(Math.hypot(dx, dy) * 1.4)
    for (let i = 1; i < n; i++) {
      const u = (i + (calm() ? 0 : (time * 1.6) % 1)) / n
      g.beginPath()
      g.arc((from.x + dx * u) * field.c, (from.y + dy * u) * field.c, field.c * 0.11, 0, 7)
      g.fillStyle = "#ffffff"
      g.fill()
      g.strokeStyle = INK
      g.lineWidth = field.c * 0.05
      g.stroke()
    }
  }

  /** The friend: flat, spotted, with feelers, and drawn under: it goes below, and hurts nobody. */
  function drawFriend(now: Run): void {
    const f = now.friend
    if (!f) return
    const c = field.c
    f.body.forEach((cell, i) => {
      const k = f.body.length - 1 - i
      const p = centre(f.body[k] as number)
      g.beginPath()
      g.ellipse(p.x * c, p.y * c, c * 0.34, c * 0.28, 0, 0, 7)
      g.fillStyle = "#7d4fa3"
      g.strokeStyle = INK
      g.lineWidth = c * 0.09
      g.stroke()
      g.fill()
      g.beginPath()
      g.arc(p.x * c, p.y * c, c * 0.1, 0, 7)
      g.fillStyle = cell === f.body[0] ? "#d9b7ee" : "#f3d9ff"
      g.fill()
    })
    const p = centre(f.body[0] as number)
    g.save()
    g.translate(p.x * c, p.y * c)
    const v = VEC[f.dir]
    drawFriendHead(g, c * 0.42, v.x, v.y, calm() ? 0 : time)
    g.restore()
  }

  function drawWyrmIn(now: Run): void {
    const c = field.c
    const mine = now === run
    const t = moved ? Math.min(1, phase) : 1
    const noodle = seam.rack.wearing("noodle")
    const line = lineOf(now, t, grew)
    const lift = wave > 0 && !calm() ? Math.sin(Math.min(1, wave) * Math.PI) * -c * 0.4 : 0
    g.save()
    g.translate(0, lift)
    // Which part of the wish is on it now.
    const gilt = mine && thanks && thanks.part === 1 && thanks.t > 0.6 ? (KNOTS[thanks.knot]?.draw.length ?? 0) * PER + PER : mine && now.wish !== null ? drawnOf(now.wish, now.moves).body * PER - PER : 0
    for (const s of line.stretches) {
      // A wave goes down it from the head, for some dumplings.
      const since = face?.eat.wiggle && mine && !calm() ? face.t : null
      const wave = (i: number) => (since === null ? 0 : Math.sin((s.from + i) * 0.7 - since * 16) * 0.13 * Math.max(0, 1 - Math.abs((s.from + i) / PER - since * 14) / 4))
      drawBody(g, noodle, s.pts.map((p, i) => ({ x: (p.x + wave(i)) * c, y: (p.y + wave(i)) * c })), PER, c * 0.62, { t: time, calm: calm(), from: s.from, total: line.total, bulges, glow: SOUPS[now.garden.id]?.dark ?? false, gilt: gilt > PER * 2 ? gilt : 0 })
    }
    const dizzy = now.dizzy > 0 || now.over === "bump"
    const look = VEC[now.heading]
    const near = now.bites.some((b) => now.lands(now.head, now.dir) === b.cell) || eating !== null
    const bump = dizzy && !moved && !calm() ? Math.sin(Math.min(1, phase * 2) * Math.PI) * 0.28 : 0
    const back = VEC[now.moves[0] as Dir]
    for (const ox of shifts(line.head.x)) for (const oy of shifts(line.head.y)) {
      g.save()
      const up = mine && face?.eat.hop && !calm() ? Math.max(0, Math.sin(Math.min(1, face.t * 3.2) * Math.PI)) * 0.42 : 0
      const no = mine && shakes > 0 && !calm() ? Math.sin(shakes * 38) * 0.1 : 0
      g.translate((line.head.x + ox - back.x * bump + no) * c, (line.head.y + oy - back.y * bump - up) * c)
      g.scale(squash.x, squash.y)
      drawHead(g, noodle, seam.rack.wearing("hat"), c * 0.47, (now.dir * Math.PI) / 2 - Math.PI / 2, { lookX: look.x, lookY: look.y, mouth: near ? 0.4 + 0.6 * t : 0, mood: dizzy ? sore.eyes : mine && face && !(near && face.t > 0.3) ? face.eat.mood : (time % 4.2) < 0.13 ? "blink" : "glad", t: time })
      g.restore()
      if (dizzy) for (let k = 0; k < 3; k++) {
        const a = (calm() ? 0 : time * 5) + (k * Math.PI * 2) / 3
        g.save()
        g.translate((line.head.x + ox) * c + Math.cos(a) * c * 0.75, (line.head.y + oy - 0.55) * c + Math.sin(a) * c * 0.24)
        if (sore.orbit === "bite") drawBite(g, "plain", c * 0.22, 0)
        else drawBit(g, sore.orbit, c * 0.14, { star: "#ffd75e", spark: "#fff3b0", bubble: "#e6fbff", leaf: "#7cc04f", note: "#c2482f" }[sore.orbit])
        g.restore()
      }
    }
    g.restore()
  }
  /** The tide: the soup comes up over the bowl from below, in one wave. */
  function drawTide(soup: Soup): void {
    const w = SIZE * field.c
    const top = w * (1 - Math.min(1, wave) * 1.1)
    g.beginPath()
    g.moveTo(0, w)
    for (let i = 0; i <= 22; i++) g.lineTo((i / 22) * w, top + (calm() ? 0 : Math.sin(i * 0.9 + time * 5) * field.c * 0.25))
    g.lineTo(w, w)
    g.closePath()
    g.globalAlpha = 0.72
    g.fillStyle = soup.pool
    g.fill()
    g.globalAlpha = 1
    g.strokeStyle = "#ffffff"
    g.lineWidth = field.c * 0.14
    g.stroke()
  }

  function drawPads(now: Run): void {
    // For a guest never met, the pad for the next turn of the path on the soup is lit: how a wish is drawn.
    const call = wantsHand(now) ? wayTo(now) : now.queue.length === 0 ? guide.turn(now) : null
    view.pads.forEach((r, i) => {
      g.save()
      g.translate(r.x + r.w / 2, r.y + r.h / 2)
      const beat = call === i && !calm() ? 1 + Math.max(0, Math.sin(time * 7)) * 0.07 : 1
      g.scale(beat, beat)
      drawPad(g, r.w, i, pressed[i] as number, call === i ? 1 : 0)
      g.restore()
    })
  }
  /** Who is at the rim, and the shape they wish for, filling in as it is drawn. */
  function drawWish(now: Run): void {
    const { x, y, w, h: hh } = view.wish
    const knot = thanks ? thanks.knot : now.wish
    if (knot === null) return
    const pop = calm() ? 1 : Math.min(1, wishAge * 4) + Math.sin(Math.min(1, wishAge * 2) * Math.PI) * 0.06
    g.save()
    g.translate(x + w / 2, y + hh / 2)
    g.scale(pop, pop)
    g.beginPath()
    g.roundRect(-w / 2 + 2, -hh / 2 + 2, w - 4, hh - 4, 16)
    g.fillStyle = thanks ? "#ffe9a8" : "#fff6e2"
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 3
    g.stroke()
    const tall = hh > w * 0.8
    const r = tall ? Math.min(w * 0.24, hh * 0.21) : Math.min(hh * 0.36, w * 0.17)
    g.save()
    g.translate(tall ? 0 : -w / 2 + r * 1.35, tall ? -hh / 2 + r * 1.35 : 0)
    drawGuest(g, knot, r, calm() ? 0 : time, thanks ? "glad" : "wait")
    g.restore()
    const [kw, kh] = tall ? [w - 24, hh - r * 2.7 - 14] : [w - r * 2.8 - 12, hh - 16]
    g.translate(tall ? -kw / 2 : -w / 2 + r * 2.8, tall ? hh / 2 - kh - 10 : -kh / 2)
    const drawn = drawnOf(knot, now.moves)
    // Come true, it is drawn once more, slowly, cell by cell: this is what you did.
    const cells = (KNOTS[knot]?.draw.length ?? 0) + 2
    const again = thanks ? Math.floor(Math.min(thanks.part, (THANKS_S - thanks.t) / 1.7) * cells + 0.01) : 0
    drawKnot(g, knot, kw, kh, thanks ? (calm() ? Math.floor(thanks.part * cells + 0.01) : again) : drawn.cells, !thanks && drawn.fromHead)
    // Two guests came: a lantern each.
    if (now.spec.pairs && !thanks) for (const i of [0, 1]) drawLantern(g, kw - 10, 8 + i * 15, 5.5, now.second && i === 0 ? 1 : 0)
    g.restore()
  }

  // ─── The first lesson ─────────────────────────────────────────────────────

  const wantsHand = (now: Run) => now === run && !seam.seen(SEEN.steer) && now.eaten > 0 && !now.over && !pilot && turnNeeded(now)
  /** Nobody's wish has ever come true: this one is shown stroke by stroke. */
  const firstWish = (now: Run) => now === run && guestsMet(seam.save) === 0 && !pilot
  const lost = (now: Run) => now === run && quiet >= LOST_STEPS && !now.over
  const turnNeeded = (now: Run) => wayTo(now) !== now.heading
  /** The way to press for the nearest dumpling: for the first lesson only. */
  function wayTo(now: Run): Dir {
    const b = nearest(now)
    if (!b) return now.heading
    const h0 = now.heading
    const ways = [h0, ((h0 + 1) % 4) as Dir, ((h0 + 3) % 4) as Dir]
    const far = (d: Dir) => {
      const to = now.lands(now.head, d)
      return to === null || now.isStone(to) || now.body.includes(to) ? 99 : seenFar(to, b.cell)
    }
    return ways.reduce((a, d) => (far(d) < far(a) ? d : a))
  }
  function drawTeacher(way: Dir | null): void {
    const r = way === null ? undefined : view.pads[way]
    if (!r) return
    const dip = calm() ? 0 : Math.max(0, Math.sin(time * 7)) * 8
    g.save()
    const s = Math.max(38, r.w * 0.72)
    // All of the hand is on the screen, for the lowest pad too.
    g.translate(r.x + r.w * 0.58, Math.min(r.y + r.h * 0.6 + 8, H - s * 1.06) - dip)
    drawHand(g, s)
    g.restore()
  }

  // ─── Turning ──────────────────────────────────────────────────────────────

  function steer(d: Dir): void {
    if (!run || run.over || shell.name !== "play" || shell.sheetOpen || arcade.over) return
    pressed[d] = 1
    const due = run.queue.length === 0 ? guide.turn(run) : null
    if (patience.forgives(d, due)) {
      // Not that way: it shakes its head, and the pad to press is still lit.
      squash.hit(0.16)
      shakes = 0.5
      sound.no()
      return
    }
    const said = run.turn(d)
    if (said === "kept" || (said === "same" && due !== null)) patience.pressed(d, due, guide.path !== null)
    guide.eager = patience.trying
    if (said === "kept") {
      // The eyes, the head and a note answer now; the body follows at the next cell.
      squash.hit(0.24)
      sound.turn(d)
      ready = 0
      quiet = 0
      turned += 1
      if (turned >= 3 && !seam.seen(SEEN.steer)) seam.see(SEEN.steer)
    } else if (said === "same") {
      ready = 0
      squash.hit(-0.1)
    } else {
      squash.hit(0.1)
      sound.no()
    }
  }
  /** A tap in the soup: to the side of the wyrm it is on. */
  function tapped(x: number, y: number): void {
    if (!run) return
    const c = field.c
    if (x < field.x || y < field.y || x > field.x + SIZE * c || y > field.y + SIZE * c) return
    const head = centre(run.head)
    const [dx, dy] = [(x - field.x) / c - head.x, (y - field.y) / c - head.y]
    const first: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0
    const other: Dir = Math.abs(dx) > Math.abs(dy) ? (dy > 0 ? 2 : 0) : dx > 0 ? 1 : 3
    steer(first === opposite(run.heading) ? other : first)
  }
  const steering = new Steering(() => view.pads, steer, tapped)

  // ─── A step ───────────────────────────────────────────────────────────────

  function stepOf(now: Run): Happening[] {
    const { head } = now
    const [n, tail] = [now.length, now.body.at(-1)]
    const bites = [...now.bites]
    span = now.stepSeconds
    const events = now.step()
    moved = now.head !== head
    grew = moved && (now.length > n || now.body.at(-1) === tail)
    for (const e of events) if (e.kind === "eat") {
      const bite = bites.find((b) => b.cell === e.cell)
      if (bite) eating = { bite, what: e.what }
    }
    return events
  }
  /** The dumpling goes in as the mouth reaches it. */
  function swallow(now: Run): void {
    if (!eating) return
    const { what, bite } = eating
    eating = null
    bulges.push(0)
    if (now !== run) return
    squash.hit(-0.32)
    const eat = eats.from(EATS)
    face = { eat, t: 0 }
    sound.slurp(now.length, what !== "plain")
    const p = centre(bite.cell)
    const at = px(p.x, p.y)
    const light = eat.bits === "drop" || eat.bits === "bit"
    for (let k = bits.many(eat.n, 2); k > 0; k--) bits.add(eat.bits, at.x, at.y, (Math.random() - 0.5) * field.c * 7, -Math.random() * field.c * (light ? 6 : 4), light ? 0.45 : 0.8, field.c * (light ? 0.08 : 0.15))
    if (eat.ring && !calm()) rings.push({ x: p.x, y: p.y, t: 0 })
    if (eat.word) pops.add(eat.word, at.x, at.y - field.c, Math.max(15, field.c * 0.62), NOTE)
    const { after } = eat
    if (after) waits.after(0.26, () => sound.extra(after, now.length), "extra")
  }
  function happen(now: Run, events: readonly Happening[]): void {
    for (const e of events) {
      const cell = "cell" in e ? centre(e.cell) : centre(now.head)
      const at = px(cell.x, cell.y)
      if (e.kind === "bump") {
        sore = bumps.from(BUMPS)
        face = null
        sound.bump(now.bumps)
        shake.add(sore.shake)
        squash.hit(sore.squash)
        pops.add(sore.word, at.x, at.y - field.c * 1.1, Math.max(16, field.c * 0.72), NOTE)
        for (const lost of e.lost) {
          const p = centre(lost)
          const q = px(p.x, p.y)
          for (let k = bits.many(2, 1); k > 0; k--) bits.add("bit", q.x, q.y, (Math.random() - 0.5) * 150, -90 - Math.random() * 130, 0.8, field.c * 0.18)
        }
      } else if (e.kind === "whirl") {
        sound.whirl()
        for (let k = bits.many(6, 0); k > 0; k--) bits.add("drop", at.x, at.y, (Math.random() - 0.5) * 120, -Math.random() * 120, 0.5, field.c * 0.09)
      } else if (e.kind === "lantern") {
        if (e.n < LANTERNS) sound.lantern(e.n)
        seam.bank(now)
      } else if (e.kind === "nearly") {
        nearly = { cell: e.cell, t: 1.4 }
        sound.nearly()
        pops.add("Nearly!", at.x, at.y - field.c, Math.max(16, field.c * 0.7), NOTE)
      } else if (e.kind === "wish") {
        thanks = { knot: e.knot, t: THANKS_S, part: e.part ?? 1 }
        nearly = null
        // Its way goes clear of the stones, and of what lies there to eat: its face is seen.
        lane = laneFor(e.knot, [...now.garden.stones, ...(now.garden.whirls ?? []), ...(now.garden.clay ?? [])], [...now.bites.map((b) => b.cell), ...now.body])
        // Something to eat lands where the guest left it.
        for (const cell of e.gifts) {
          const p = px(centre(cell).x, centre(cell).y)
          for (let i = bits.many(3, 1); i > 0; i--) bits.add("spark", p.x, p.y, (Math.random() - 0.5) * 90, -Math.random() * 90, 0.9, field.c * 0.13)
        }
        wishAge = 0
        sound.wish(e.knot)
        seam.bank(now)
        const k = KNOTS[e.knot]
        pops.add(e.part ? `${k?.guest} likes it!` : `${k?.name}!`, field.x + (SIZE / 2) * field.c, field.y + field.c * 1.4, Math.min(34, W * 0.075), NOTE, { big: true })
        for (const c of now.body.slice(0, (k?.draw.length ?? 0) + 2)) {
          const p = px(centre(c).x, centre(c).y)
          for (let i = bits.many(2, 1); i > 0; i--) bits.add("leaf", p.x, p.y, (Math.random() - 0.5) * 160, -Math.random() * 170, 1.1, field.c * 0.13)
        }
      }
    }
    if (now.over) finish()
  }

  // ─── Size, quality, the loop ──────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    // A word over the soup was put there for the frame as it was.
    if (w !== W || hh !== H) pops.clear()
    ;[W, H] = [w, hh]
    view = playView(w, hh, inset)
    if (shell.name === "home") {
      const rooms = titleRooms(w, hh, inset)
      field = titleField(rooms.area)
      shell.place(rooms)
      fitWordmark(shell.el)
    } else {
      field = view.field
      shell.place(view)
    }
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    bits.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  const pilot = arcade.settings.pilot ? new Child(CHILDREN.middling, 5) : null

  function advance(now: Run, dt: number): void {
    if (now.over) return
    // A turn that waits brings the next cell sooner: the wyrm is never late for a child.
    // One turn, and only a little for a child whose wyrm is slow.
    if (now === run && phase < 1) patience.passes(dt)
    phase += (dt / span) * (now.queue.length === 1 ? (now.spec.pace >= 3 ? 1.6 : 1.3) : 1)
    if (eating && phase > 0.55) swallow(now)
    if (phase < 1) return
    if (eating) swallow(now)
    if (now === run && !pilot && patience.holds(now.queue.length === 0 && !now.ending ? guide.turn(now) : null, guide.made, dt)) {
      now.spend(patience.owed(dt))
      phase = 1
      return
    }
    phase = Math.min(0.5, phase - 1)
    const by = now === run ? pilot : demoChild
    const d = by?.press(now) ?? null
    if (d !== null) {
      if (now === run) steer(d)
      else now.turn(d)
    }
    const from = now.wish
    // Nearly is said to a child who is drawing, and to nobody else.
    const { drawing } = guide
    now.drawing = now === run && guide.close
    const events = stepOf(now).filter((e) => e.kind !== "nearly" || drawing)
    if (now === run) {
      refreshHud()
      if (now.wish !== null && now.wish !== from) wishAge = 0
      quiet += 1
      if (!now.over) sound.feel(now)
      guide.follow(now, now.wish !== null && (seam.save.knots[now.wish] ?? 0) < SHOWN ? now.wish : null)
      happen(now, events)
    }
  }
  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    update: (dt) => {
      time += dt
      wishAge += dt
      if (shell.name === "home") {
        advance(demo, dt)
        if (demo.over) {
          clearMotion()
          demo = newDemo()
          demoChild = new Child(CHILDREN.careful, demo.spec.seed)
        }
      } else if (shell.name === "play" && run) {
        if (ready > 0) ready -= dt
        else advance(run, dt)
        if (run.over === "tide") wave = Math.min(1, wave + dt / 0.9)
        if (thanks) {
          thanks.t -= dt
          if (thanks.t <= 0) {
            thanks = null
            wishAge = 0
          }
        }
      }
      bulges = bulges.map((b) => b + dt * PER * 9).filter((b) => b < shown().length * PER)
      for (let i = 0; i < 4; i++) pressed[i] = Math.max(0, (pressed[i] as number) - dt * 6)
      face = face && face.t < 1.05 ? { ...face, t: face.t + dt } : null
      nearly = nearly && nearly.t > dt ? { ...nearly, t: nearly.t - dt } : null
      rings = rings.map((r) => ({ ...r, t: r.t + dt * 1.1 })).filter((r) => r.t < 1)
      shakes = Math.max(0, shakes - dt)
      squash.update(dt, calm())
      shake.update(dt, calm())
      pops.calm = bits.calm = calm()
      pops.update(dt)
      bits.update(dt)
      // A little steam, always.
      if (!calm() && Math.random() < dt * 1.6) bits.add("steam", field.x + Math.random() * SIZE * field.c, field.y + Math.random() * SIZE * field.c, 0, -14, 2.2, field.c * 0.3)
    },
    draw,
  })
  function clearMotion(): void {
    phase = 1
    moved = grew = false
    eating = null
    bulges = []
    thanks = nearly = face = null
    rings = []
    wave = 0
    wishAge = 0
    quiet = turned = 0
    guide.follow(demo, null)
    pops.clear()
    bits.clear()
  }

  // ─── Screens ──────────────────────────────────────────────────────────────

  function showHome(): void {
    waits.cancel()
    run = null
    clearMotion()
    sound.to("title")
    const s = seam.save
    shell.show(
      "home",
      wordmark("Noodlewyrm"),
      homeFoot(playButton(shell, { art: mark("play", 28, "#fff6e2"), text: "Play", sub: (GARDENS[nextGarden(s)] as Garden).name, on: playNext }), [
        tile(shell, { id: "gardens", art: mark("gardens", 36), name: "Gardens", on: () => seam.whenLoaded(() => showGardens()) }),
        tile(shell, { id: "looks", art: mark("looks", 36), name: "Looks", on: () => seam.whenLoaded(() => showLooks()) }),
        tile(shell, { id: "guests", art: mark("guests", 36), name: "Guests", on: () => seam.whenLoaded(showGuests) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  const count = h("strong", { class: "long-now" })
  const place = h("div", { class: "hud-left" })
  /** From the title, before the save has come: the garden is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(nextGarden(seam.save)))
  const start = (garden: number) => seam.startRound(() => {
    waits.cancel()
    seam.dropOffer()
    clearMotion()
    const first = seam.save.plays[garden] === 0
    run = new Run(seam.specFor(garden, Math.floor(Math.random() * 2 ** 31)))
    seam.begin()
    seam.markBest(run)
    guide.finished = 0
    guide.tried.clear()
    guide.shown.clear()
    patience = new Patience(seam.save.unused, guestsMet(seam.save) === 0, seam.save.takes / 10)
    span = run.stepSeconds
    // What is new in a garden is shown before the wyrm sets off.
    ready = first && garden > 0 ? 1.5 : 0.35
    sound.to(stateOf(run))
    shell.hud.replaceChildren(h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 24)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title" }, mark("long", 26, "#fff6e2"), count, run.hot ? mark("pepper", 24) : null), place)))
    // The second tap of a double tap on Play is not a turn.
    shell.play("play", { settle: true })
    resize()
    refreshHud()
    pops.add(run.garden.name, field.x + (SIZE / 2) * field.c, field.y + field.c * 3, Math.min(30, W * 0.066), NOTE, { big: true })
  })
  function refreshHud(): void {
    if (!run) return
    const was = Number(count.textContent)
    if (was === run.length && place.textContent === run.garden.name) return
    // The number is the wyrm on the soup, at every step; it hops as the wyrm grows.
    if (run.steps > 0 && run.length > was) count.className = `long-now ${count.className.endsWith("up-a") ? "up-b" : "up-a"}`
    count.textContent = String(run.length)
    count.setAttribute("aria-label", `${run.length} long`)
    // The host's bar shows the time; the lanterns are the run's own.
    place.textContent = run.garden.name
  }
  /** Whether the waits were any use: the next run has fewer if not. */
  const remember = () => {
    seam.save.unused = patience.after(seam.save.unused, guide.finished > 0)
    seam.save.takes = Math.round(patience.takes * 10)
    came(seam.save, guide, run?.met ?? [], patience)
  }
  /** Leaving a run: what it gathered stays. */
  function leaveRun(): void {
    if (!run || run.over) return
    remember()
    seam.bank(run)
    seam.endRound(run.longest)
  }
  function openMenu(): void {
    if (!run || run.over || arcade.over) return
    seam.bank(run)
    const again = GARDENS.indexOf(run.garden)
    const leave = (to: () => void) => () => {
      leaveRun()
      to()
    }
    shell.openSheet(
      menuSheet(
        run.garden.name,
        shell.button("primary", { on: () => shell.closeSheet() }, mark("play", 24, "#fff6e2"), h("span", { text: "Keep going" })),
        shell.button("secondary", { on: leave(() => start(again)) }, mark("again", 24), h("span", { text: "Start again" })),
        shell.button("secondary", { on: leave(showHome) }, mark("home", 24), h("span", { text: "Home" })),
      ),
    )
  }

  let last: { done: Done; title: string; news: readonly string[] } | null = null
  /** The run is over and the soup says so: it is kept now, and the card comes when the wave has been seen. */
  function finish(): void {
    const of = run
    if (!of || arcade.over) return
    remember()
    seam.win(
      () => seam.finish(of),
      (done) => {
        sound.over(done.by)
        waits.after(calm() ? 0.5 : 1.05, () => {
          last = { done, title: titleOf(done, fresh), news: seam.takeNews(3) }
          showCard(false)
          if (pilot) waits.after(3, playNext, "pilot")
        }, "finish")
      },
    )
  }
  const lookOf = (key: string) => {
    const [shelf, id] = key.split(":") as [Shelf, string]
    return WARDROBE.find(shelf, id)
  }
  function artOf(key: string, size: number): HTMLCanvasElement {
    const [kind, id = ""] = key.split(":")
    return icon(size, (c, s) => {
      if (kind === "garden") paintGarden(c, GARDENS.find((x) => x.id === id) as Garden, s)
      else if (kind === "guest") {
        c.translate(s / 2, s / 2)
        drawGuest(c, KNOTS.findIndex((k) => k.id === id), s * 0.42, 0, "glad")
      } else if (kind === "way" && id === "pairs") for (const [i, x] of [[1, 0.3], [0, 0.7]] as const) {
        c.save()
        c.translate(s * x, s * 0.55)
        drawGuest(c, i, s * 0.27, 0, "glad")
        c.restore()
      } else if (kind === "way") drawMark(c, "pepper", s, INK)
      else paintLook(c, kind as Shelf, id, s)
    }, "icon news-art")
  }
  /** The wyrm as long as it grew, coiled: a longer run is a bigger coil. */
  function paintCoil(c: CanvasRenderingContext2D, s: number, long: number): void {
    const cells = Math.min(90, long)
    const w = Math.min(s * 0.15, s * 0.92 / (2 * Math.sqrt(cells / 2.6) + 1.4))
    const pts = Array.from({ length: cells * 2 + 1 }, (_, i) => {
      const at = cells * 2 - i
      const a = Math.sqrt(at * 1.9) * 1.55
      const r = w * 0.19 * a
      return { x: s / 2 + Math.cos(a) * r, y: s * 0.54 + Math.sin(a) * r * 0.86 }
    })
    drawBody(c, seam.rack.wearing("noodle"), pts, 2, w * 0.82, { t: 0, calm: true })
    c.translate((pts[0] as { x: number }).x, (pts[0] as { y: number }).y)
    drawHead(c, seam.rack.wearing("noodle"), seam.rack.wearing("hat"), Math.max(w * 0.72, s * 0.075), 0, { lookX: 0, lookY: 0.3, mouth: 0.5, mood: "glad", t: 0 })
  }
  function showCard(still: boolean): void {
    if (!last) return
    const { done, title, news } = last
    const next = nextGarden(seam.save)
    sound.to("shelf")
    shell.show(
      "result",
      resultCard(
        "round-card",
        [
          cardTitle(title),
          icon(132, (c, s) => paintCoil(c, s, done.long), "icon coil"),
          h("div", { class: "big-number", label: `${done.long} long`, attrs: { role: "img" } }, mark("long", 30), h("strong", { text: format(done.long) })),
          h("div", { class: "card-counts" }, tally("bite", done.eaten, "Dumplings"), done.met.length > 0 ? tally("wish", done.met.length, "Wishes") : null),
        ],
        [
          news.length > 0 ? h("div", { class: "news" }, ...news.map((key) => h("div", { class: "news-one" }, artOf(key, 52), h("span", { text: nameOf(key, (k) => lookOf(k)?.name ?? null) })))) : null,
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            next !== done.garden ? shell.button("secondary round", { label: `Again: ${(GARDENS[done.garden] as Garden).name}`, on: () => start(done.garden) }, mark("again", 24)) : null,
            shell.button("primary", { label: `Play: ${(GARDENS[next] as Garden).name}`, on: () => start(nextGarden(seam.save)) }, mark("play", 24, "#fff6e2"), icon(36, (c, s) => paintGarden(c, GARDENS[next] as Garden, s))),
          ),
        ],
        still,
      ),
    )
    refreshOffer()
  }
  const tally = (art: Mark, n: number, label: string) => h("div", { class: "badge", label: `${label}: ${n}`, attrs: { role: "img" } }, mark(art, 26, INK), h("span", { text: format(n) }))
  const refreshOffer = () => syncOffer(shell.el.querySelector(".card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openPot() }, mark("pot", 28, INK), h("span", { text: "Lift the lid" })))

  const openPot = () => {
    sound.to("problem")
    return take(seam, () => seam.openPot(), { back: () => {
      sound.to("shelf")
      refreshOffer()
    }, meant: showMoment })
  }
  function showMoment({ outcome, given: gift, secondsAdded }: PotAnswer): void {
    const good = outcome === "correct"
    sound.to("shelf")
    if (good) sound.gift()
    else sound.no()
    const art = gift ? icon(130, (c, s) => paintLook(c, gift.shelf as Shelf, gift.id, s)) : mark(good ? "looks" : "pot", 110)
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? `${gift.name}!` : good ? "Lovely soup!" : "The lid stays on", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.6, () => showCard(true))
  }

  // ─── Pages ────────────────────────────────────────────────────────────────

  function paintGarden(c: CanvasRenderingContext2D, of: Garden, s: number): void {
    const soup = SOUPS[of.id] as Soup
    const cell = s / (SIZE + 1)
    c.save()
    c.translate(cell * 0.5, cell * 0.5)
    drawBowl(c, "clay", SIZE * cell, cell * 0.5)
    c.fillStyle = soup.broth
    c.fillRect(0, 0, SIZE * cell, SIZE * cell)
    if (of.clay) drawClay(c, "clay", of.clay, SIZE, cell)
    if (!of.friend && !of.drifts) for (const x of of.stones) drawStone(c, centre(x).x * cell, centre(x).y * cell, cell * 0.8, soup)
    for (const x of of.whirls ?? []) drawWhirl(c, centre(x).x * cell, centre(x).y * cell, cell * 1.3, 0)
    const put = (x: number, y: number, r: number, paint: () => void) => {
      c.save()
      c.translate(x * cell, y * cell)
      c.scale(r, r)
      paint()
      c.restore()
    }
    // The one thing it has, large.
    if (of.clay) put(of.id === "ringpot" ? 1.9 : 5.5, of.id === "ringpot" ? 1.9 : 5.5, 1, () => (of.friend ? drawFriendHead(c, cell * 1.6, 0, 0, 0) : drawBite(c, of.hops ? "hop" : "plain", cell * (of.id === "ringpot" ? 1.5 : 2.3), 0)))
    else if (of.hops) put(of.wraps ? 5.5 : 7.8, of.wraps ? 4.6 : 3.4, 1, () => drawBite(c, "hop", cell * (of.wraps ? 3 : 2), 0))
    else if (of.friend) put(5.5, 5.5, 1, () => drawFriendHead(c, cell * 2.6, 0, 0, 0))
    else if (of.dark) put(5.5, 5.5, 1, () => {
      c.beginPath()
      c.arc(0, 0, cell * 3, 0.9, 5.4)
      c.quadraticCurveTo(cell * 0.2, 0, Math.cos(0.9) * cell * 3, Math.sin(0.9) * cell * 3)
      c.fillStyle = "#ffe9a0"
      c.fill()
    })
    else if (of.drifts) for (const y of [2.4, 5.5, 8.6]) {
      c.beginPath()
      c.moveTo(cell * 2, y * cell)
      c.bezierCurveTo(cell * 4, (y - 1.4) * cell, cell * 6.5, (y + 1.4) * cell, cell * 9, y * cell)
      c.strokeStyle = "#ffffff"
      c.lineWidth = cell * 0.8
      c.lineCap = "round"
      c.stroke()
    }
    if (!of.wraps) {
      c.strokeStyle = INK
      c.lineWidth = cell * 0.9
      c.strokeRect(0, 0, SIZE * cell, SIZE * cell)
    }
    if (of.id === "broth" || of.id === "wall") put(of.wraps ? 1.2 : 0.6, of.wraps ? 1 : 3.4, 1, () => drawWyrm(c, "udon", "none", cell * (of.wraps ? 9 : 6.4)))
    c.restore()
  }
  /** Eight gardens, and then the bowls of another shape. */
  const PAGE = 8
  let book = 0
  function showGardens(page = Math.floor(nextGarden(seam.save) / PAGE)): void {
    book = page
    const s = seam.save
    const hot = isHot(s)
    const cells = GARDENS.slice(page * PAGE, (page + 1) * PAGE).map((of, at) => {
      const i = page * PAGE + at
      const open = gardenOpen(s, i)
      const best = (hot ? s.hotBest : s.best)[i] ?? 0
      return level(
        shell,
        { cls: "garden", open, chosen: open && i === nextGarden(s), label: open ? `${of.name}${best > 0 ? `, longest ${best}` : ""}` : `${of.name}, opens after ${s.eaten < of.eats ? `${of.eats - s.eaten} more dumplings` : `${of.opens - s.runs} more runs`}`, on: () => start(i) },
        icon(92, (c, size) => paintGarden(c, of, size), "icon garden-art"),
        open ? null : h("span", { class: "garden-lock" }, mark("lock", 16, "#fff6e2")),
        h("span", { class: "garden-name", text: of.name }),
        open ? (best > 0 ? h("span", { class: "garden-best" }, mark("long", 18), h("span", { text: format(best) })) : null) : h("span", { class: "garden-best" }, mark(s.eaten < of.eats ? "bite" : "runs", 18), h("span", { text: s.eaten < of.eats ? `${s.eaten}/${of.eats}` : `${s.runs}/${of.opens}` })),
      )
    })
    const peppers = pepperOpen(s)
      ? h("div", { class: "row" }, shell.button(`secondary heat${hot ? " on" : ""}`, { label: hot ? "Peppers in: one bump ends the run" : "No peppers: a bump costs a bit of tail", attrs: { "aria-pressed": String(hot) }, on: () => {
        s.heat = hot ? "mild" : "hot"
        void seam.store()
        if (hot) sound.no()
        else sound.gift()
        shell.again(() => showGardens(book), ".heat")
      } }, mark("pepper", 26), h("span", { text: hot ? "One bump, and out" : "Add peppers" }), hot ? mark("check", 18) : null))
      : null
    sound.to("shelf")
    const pages = [0, PAGE].map((first, id) => ({ id, label: id === 0 ? "Gardens" : "Bowls of another shape", content: [icon(34, (c, size) => paintGarden(c, GARDENS[first] as Garden, size))] }))
    shell.show("gardens", topbar(tabs(shell, "books", pages, page, showGardens), close()), peppers, fill("", h("div", { class: `levels${page > 0 ? " few" : ""}` }, ...cells)))
  }

  function paintLook(c: CanvasRenderingContext2D, shelf: Shelf, id: string, s: number): void {
    if (shelf === "noodle") drawWyrm(c, id, "none", s)
    else if (shelf === "hat") {
      c.translate(s / 2, s * 0.66)
      drawHead(c, seam.rack.wearing("noodle"), id, s * 0.31, 0, { lookX: 0, lookY: 0, mouth: 0, mood: "glad", t: 0 })
    } else {
      const w = s * 0.62
      c.translate((s - w) / 2, (s - w) / 2)
      drawBowl(c, id, w, s * 0.17)
      c.fillStyle = "#f2bd57"
      c.fillRect(0, 0, w, w)
      c.translate(w / 2, w / 2)
      drawBite(c, "plain", w * 0.28, 0)
    }
  }
  const GOALS: Readonly<Record<string, readonly [Mark, string]>> = { eaten: ["bite", "dumplings"], runs: ["runs", "runs"], wishes: ["wish", "wishes"], guests: ["guests", "guests"] }
  let shelf: Shelf = "noodle"
  function showLooks(): void {
    const on = seam.rack.wearing(shelf)
    const cells = seam.rack.shop(shelf).map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const [art, what] = GOALS[item.earn ? (Object.keys(item.earn)[0] as string) : "runs"] as readonly [Mark, string]
      const card = lookCard(shell, { name: item.name, art: icon(104, (c, s) => paintLook(c, item.shelf, item.id, s), "swatch-art"), on: item.id === on, have: e.have, check: () => mark("check", 18), goal: item.earn && !e.have ? { art: mark(art, 18), have, need, what } : null, price: e.price, action: e.action, format, words: { on: "on now", wear: "put on" }, take: () => void takeLook(item.id, e.action) })
      // Five digits of five do not fit a small phone's card: thousands are said short. The label has them whole.
      const words = card.querySelector(".earn")?.querySelector("span")
      if (words) words.textContent = goalOf(have, need)
      return card
    })
    const purse = points(arcade.wallet.balance, format)
    const list = (["noodle", "hat", "bowl"] as const).map((id) => ({ id, label: { noodle: "Noodles", hat: "Toppings", bowl: "Bowls" }[id], content: [icon(34, (c, s) => paintLook(c, id, seam.rack.wearing(id) === "none" ? "leaf" : seam.rack.wearing(id), s))] }))
    sound.to("shelf")
    shell.show("looks", topbar(tabs(shell, "shelves", list, shelf, (id) => {
      shelf = id
      showLooks()
    }), close()), fill("", h("div", { class: `look-grid ${shelf}` }, ...cells)), h("div", { class: "looks-foot" }, purse, shell.button("primary looks-play", { on: playNext }, mark("play", 22, "#fff6e2"), h("span", { text: "Play" }))))
  }
  async function takeLook(id: string, action: "wear" | "buy" | null): Promise<void> {
    const on = shelf
    const got = action === "wear" ? seam.rack.wear(on, id) : action === "buy" && (await seam.rack.buy(on, id)) === "bought"
    if (arcade.over || shell.name !== "looks") return
    // Declined, nothing happened: nothing to celebrate.
    if (got) sound.gift()
    shell.again(showLooks, ".look.chosen")
  }

  /** The guests who have come, each with the shape it wishes for: a picture to draw from. */
  function showGuests(): void {
    const s = seam.save
    const cells = KNOTS.map((k, i) => {
      const n = s.knots[i] ?? 0
      const come = n > 0 || s.runs >= k.comes
      return h(
        "div",
        { class: `guest${n > 0 ? "" : " new"}`, label: come ? `${k.guest}: ${k.name}, ${n} wishes` : `A guest still to come, after ${k.comes - s.runs} more runs`, attrs: { role: "img" } },
        come ? icon(48, (c, size) => {
          c.translate(size / 2, size / 2)
          drawGuest(c, i, size * 0.42, 0, n > 0 ? "glad" : "wait")
        }, "icon guest-art") : mark("lock", 26, "#fff6e2"),
        come ? icon(48, (c, size) => drawKnot(c, i, size, size), "icon guest-art") : mark("runs", 30, "#fff6e2"),
        h("span", { class: "guest-name", text: come ? k.guest : "?" }),
        h("span", { class: "guest-count", text: n > 0 ? `×${format(n)}` : come ? "" : `${s.runs}/${k.comes}` }),
      )
    })
    sound.to("shelf")
    shell.show("guests", topbar(`Guests ${guestsMet(s)}/${KNOTS.length}`, close()), fill("", h("div", { class: "guest-grid" }, ...cells)))
  }

  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([{ art: mark("long", 26), text: "Longest", n: visit.long }, { art: mark("bite", 26), text: "Dumplings", n: visit.eaten }, { art: mark("wish", 26), text: "Wishes", n: visit.wishes }], format)
    shell.show("end", resultCard("end-card", [cardTitle("The soup is put away"), icon(110, (c, s) => paintCoil(c, s, Math.max(LEAST, visit.long)), "icon coil"), ...rows], []))
  }

  // ─── Hands ────────────────────────────────────────────────────────────────

  listen(arcade, shell.canvas, (act) => {
    if (shell.name === "play") steering.hand(act)
    else if (shell.name === "home" && act.kind === "press") playNext()
  }, { capture: false })
  shell.keys({
    playing: () => shell.name === "play",
    play: (event) => {
      const d = WAYS[meaning(event.key) ?? ""]
      if (d === undefined) return false
      // One press, one turn, however long it is held.
      if (!event.repeat) steer(d)
      return true
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered) showHome()
    },
  })

  // ─── The host ─────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "gardens") showGardens(book)
    else if (shell.name === "looks") showLooks()
    else if (shell.name === "guests") showGuests()
    else if (shell.name === "result") showCard(true)
  }
  let scheme = arcade.settings.scheme
  arcade.on("pause", () => {
    if (run && !run.over) seam.bank(run)
  })
  wireHost(arcade, seam, {
    settings: () => {
      if (scheme !== arcade.settings.scheme) redraw()
      scheme = arcade.settings.scheme
      resize()
    },
    wallet: () => {
      if (shell.name === "looks") showLooks()
    },
    problems: refreshOffer,
    timeUp: () => {
      waits.cancel()
      // A run cut short counts, and all it gathered is kept.
      if (run && !run.over && shell.name === "play") {
        remember()
        seam.cut(run)
      }
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  let said = ""
  const test = {
    relayout: () => {
      resize()
      // A word is gone with the frame it was said in: said again for its picture.
      if (said) pops.add(said, field.x + (SIZE / 2) * field.c, field.y + field.c * 4, Math.max(16, field.c * 0.7), NOTE)
      draw()
      // The pictures on the shelves are what tells one thing from another: large enough to see.
      for (const el of shell.el.querySelectorAll(".swatch-art, .garden-art, .tile > canvas")) {
        const least = el.classList.contains("swatch-art") ? 48 : 40
        const { width } = el.getBoundingClientRect()
        if (width < least) console.error(`[noodlewyrm] at ${W}x${H} a picture on ${shell.name} is ${Math.round(width)} px across, and should be ${least}`)
      }
      // What is drawn round the play, the layout tool cannot see: the words of the bar must be clear of it.
      if (shell.name !== "play") return
      const r = field.c * RIM
      const drawn = { wish: view.wish, bowl: { x: field.x - r, y: field.y - r, w: SIZE * field.c + r * 2, h: SIZE * field.c + r * 2 } }
      for (const el of shell.hud.querySelectorAll(".menu-btn, .hud-title > *, .hud-left")) {
        const b = el.getBoundingClientRect()
        for (const [name, d] of Object.entries(drawn)) if (Math.min(b.right, d.x + d.w) - Math.max(b.left, d.x) > 1 && Math.min(b.bottom, d.y + d.h) - Math.max(b.top, d.y) > 1) console.error(`[noodlewyrm] at ${W}x${H} "${el.textContent || el.className}" is over the ${name}`)
      }
    },
    touch: (): readonly Touchable[] | null => (shell.name === "play" ? view.pads.map((r, i) => ({ name: `pad ${i}`, ...r })) : null),
    run: () => run,
    view: () => view,
    /** The pad the hand is on, if it is there. */
    guide: () => guide,
    /** A wish at the rim, and the wyrm at a turn of the path: grown long enough by play. For a guest never met the turn is due; for the first ever the hand is on the pad. */
    wish: () => {
      const child = new Child(CHILDREN.careful, 2)
      if (!run) return
      for (let i = 0; !run.over && (run.wish === null || guide.turn(run) === null) && i < 200; i++) {
        const d = guide.on ? null : child.press(run)
        if (d !== null) run.turn(d)
        run.step()
        guide.follow(run, run.wish)
      }
      moved = false
      wishAge = 1
      refreshHud()
      if (run.wish === null || guide.turn(run) === null) throw new Error("no guest came to the rim: has this child played a run?")
    },
    /** The wish at the rim comes true now, and `t` seconds later: for pictures of a guest over the soup. */
    grant: (knot: number, t: number, part?: number) => {
      if (!run) return
      happen(run, [{ kind: "wish", knot, gifts: run.bites.map((b) => b.cell), ...(part ? { part } : {}) }])
      said = part ? `${KNOTS[knot]?.guest} likes it!` : `${KNOTS[knot]?.name}!`
      if (thanks) thanks.t = THANKS_S - t
      wishAge = 1
      pops.clear()
      draw()
    },
    /** A wish nearly drawn, and where it went another way. */
    nearly: () => {
      if (!run) return
      thanks = null
      happen(run, [{ kind: "nearly", knot: 0, cell: run.head }])
      said = "Nearly!"
    },
    /** Nothing more is said. */
    hush: () => {
      said = ""
    },
    /** The face after a dumpling, or the eyes after a bump. */
    face: (id: string) => {
      const eat = EATS.find((e) => e.id === id)
      const bump = BUMPS.find((b) => b.id === id)
      if (eat) face = { eat, t: 0.2 }
      if (bump && run) [sore, run.dizzy] = [bump, 2]
      draw()
    },
    /** The bar at its widest: a wyrm of three digits. */
    long: () => {
      count.textContent = "121"
    },
    /** The card at its fullest: the longest title, the longest names, every number wide. */
    fullest: () => {
      if (!last) return
      const title = allTitles().reduce((a, b) => (b.length > a.length ? b : a))
      last = { title, news: ["garden:stones", "hat:shroom", "hat:flower"], done: { ...last.done, long: 121, eaten: 118, met: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] } }
      showCard(true)
    },
    /** A visit with something in every row of its last card. */
    busy: () => {
      Object.assign(seam.visit, { long: 121, eaten: 1180, wishes: 124 })
    },
    lesson: () => (run && wantsHand(run) ? wayTo(run) : null),
    start,
    /** The run's own end, at once. */
    win: () => {
      const of = run
      if (!of) return
      let events: Happening[] = []
      const child = new Child(CHILDREN.careful, 3)
      while (!of.over) {
        const d = child.press(of)
        if (d !== null) of.turn(d)
        events = of.step()
      }
      happen(of, events.filter((e) => e.kind === "over"))
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[noodlewyrm] could not load the save", error),
  )
}
