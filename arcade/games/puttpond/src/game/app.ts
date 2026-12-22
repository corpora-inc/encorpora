// Puttpond: the screens, and the parts wired together.
//
// Title (the snail's garden: Play, Gardens, Today, Shelf, Plants) → a round of
// three holes → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease, Particles, Pops, Squash } from "../../../../parts/fx/index.ts"
import { listen, meaning } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { FixedStep, Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { dayKey, Rng } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { cardActions, cardTitle, type Child, clockText, closeButton, collection, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, pager, playButton, playRooms, points, type Rect, resultCard, Shell, syncOffer, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { GARDENS, gardenName, gardenOf, holeAt, holeOf, NINE, type Played, ROUND } from "../core/gardens.ts"
import { advise, beside, CHILDREN, childShot, NUDGE_AFTER, straight } from "../core/mind.ts"
import { PLANTS, plantsAfter } from "../core/plants.ts"
import { foresee, FULL, gateShut, type Happening, HZ, R, Roll, type Shot, type Spot, size } from "../core/sim.ts"
import { gardensOpen, leftAt } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { type AcornId, dot, drawAcorn, drawBanks, drawBloom, drawCap, drawCup, drawFlag, drawFrog, drawGate, drawGround, drawLanding, drawLily, drawMark, drawPlant, drawOffer, drawPost, drawShell, drawSmall, drawSnail, drawWater, INK, isNight, type Mark, type ShellId, themeOf } from "./art.ts"
import { type BasketAnswer, Seam } from "./seam.ts"
import { Sound } from "./sound.ts"
import { courseAngle, fitHole, longPull, pulled, swing, toCourse, toScreen, upright, type View } from "./table.ts"
import { momentOf, Words } from "./words.ts"

type Screen = "home" | "gardens" | "looks" | "plants" | "play" | "result" | "moment" | "end"
type Playing = Played & { /** On the way; -1 is the day's. */ readonly n: number; readonly day: string; readonly garden: number; at: Spot; strokes: number; hops: number; nudged: boolean; before: readonly number[]; done: boolean }
type Aim = { shot: Shot; readonly by: "pull" | "hold" | "keys" }

const POP = { font: "900 {px} ui-rounded, system-ui, sans-serif", fill: "#fff6dc", edge: INK, edgeWidth: 0.24 } as const
const LOOKS_A_PAGE = 6
const PLANTS_A_PAGE = 12

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A garden with an acorn to roll into a cup", first: "home", pages: ["gardens", "looks", "plants"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("puttpond needs a 2D canvas")
  const g = context
  const words = new Words()

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const dark = () => arcade.settings.scheme === "dark"
  const calm = () => arcade.settings.reducedMotion
  const ink = () => (dark() ? "#fff3dc" : INK)
  const mark = (name: Mark, size = 24, color = ink()) => icon(size, (c, s) => drawMark(c, name, s, color))
  const blooms = (n: number, size: number) => h("span", { class: "blooms", label: `${n} of 3 blossoms`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => icon(size, (c, s) => drawBloom(c, s, i < n, ink()))))
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const acornId = () => seam.rack.wearing("acorn") as AcornId
  const shellId = () => seam.rack.wearing("shell") as ShellId

  // ─── The play ──────────────────────────────────────────────────────────────

  let now: Playing | null = null
  let roll: Roll | null = null
  let aim: Aim | null = null
  /** Where a finger went down, in pixels, and how long it has been held still. */
  let press: { readonly x: number; readonly y: number; held: number | null; px: number; py: number } | null = null
  let hint: Shot | null = null
  /** The snail is taking it there. */
  let carry: { readonly from: Spot; readonly to: Spot; t: number } | null = null
  let tick = 0
  let time = 0
  let turn = 0
  let notch = 0
  let arrived = 1
  let view: View = { turned: false, s: 3, x: 0, y: 0 }
  let area: Rect = { x: 0, y: 0, w: 300, h: 400 }
  let frame = { w: 320, h: 568 }
  const steps = new FixedStep(HZ, 12)
  const squash = new Squash(520, 0.32)
  const knocks = new Map<string, number>()
  const pops = new Pops()
  const bits = new Particles(
    {
      leaf: { colors: ["#fff6dc", "#ffd257", "#9fdc7c"], gravity: 180, drag: { x: 1.5, y: 1 }, draw: (c, b) => dot(c, 0, 0, b.r, b.color) },
      petal: { colors: ["#ff7d9c", "#ffd257", "#fff6dc", "#8fd9b6"], gravity: 260, drag: { x: 0.8, y: 0.4 }, draw: (c, b) => {
        c.rotate(b.turn)
        c.beginPath()
        c.ellipse(0, 0, b.r * 1.5, b.r * 0.8, 0, 0, 7)
        c.fillStyle = b.color
        c.fill()
      } },
      drop: { colors: ["#eafaff", "#8fd8f0"], gravity: 420, drag: { x: 0.5, y: 0 }, draw: (c, b) => dot(c, 0, 0, b.r, b.color) },
      grain: { colors: ["#f5dfa3", "#c79f5b"], gravity: 380, drag: { x: 2, y: 1 }, draw: (c, b) => dot(c, 0, 0, b.r, b.color) },
    },
    160,
  )
  const burst = (kind: "leaf" | "petal" | "drop" | "grain", at: Spot, n: number, fast: number) => {
    const [x, y] = toScreen(view, at)
    for (let k = bits.many(n, Math.min(n, 3)); k > 0; k--) bits.add(kind, x, y, (Math.random() - 0.5) * fast, -Math.random() * fast * 0.7, 0.35 + Math.random() * 0.4, view.s * (0.4 + Math.random() * 0.5))
  }
  const ready = () => now !== null && !now.done && roll === null && carry === null && shell.name === "play" && !shell.sheetOpen
  const place = (): Spot => (roll ? [roll.x, roll.y] : carry ? [carry.from[0] + (carry.to[0] - carry.from[0]) * ease.out(carry.t), carry.from[1] + (carry.to[1] - carry.from[1]) * ease.out(carry.t)] : (now?.at ?? [0, 0]))

  function shoot(shot: Shot): void {
    if (!now || !ready()) return
    roll = new Roll(now.hole, now.at, shot, tick, seam.save.ease)
    now.strokes += 1
    aim = hint = press = null
    seam.see(1)
    squash.hit(0.25 + shot.power * 0.25)
    sound.putt(shot.power)
    burst("leaf", now.at, 3 + Math.round(shot.power * 6), 60 + shot.power * 160)
    refreshHud()
  }
  function met(what: Happening): void {
    if (!now) return
    sound.met(what, (toScreen(view, [what.x, what.y])[0] / frame.w) * 1.2 - 0.6)
    const at: Spot = [what.x, what.y]
    switch (what.kind) {
      case "bank":
      case "gate":
      case "stone":
      case "toadstool":
        squash.hit(0.12 + what.hard * 0.3)
        burst("leaf", at, 2 + Math.round(what.hard * 7), 50 + what.hard * 150)
        now.hole.posts.forEach((p, i) => {
          if (size(p.x - at[0], p.y - at[1]) < p.r + 1) knocks.set(`post${i}`, 1)
        })
        break
      case "sand":
        burst("grain", at, 8, 110)
        break
      case "stream":
      case "land":
        burst("drop", at, 8, 130)
        break
      case "hop":
        now.hops += 1
        now.hole.frogs.forEach((f, i) => {
          if (f.x === at[0] && f.y === at[1]) knocks.set(`frog${i}`, 1)
        })
        break
      default:
        break
    }
  }
  /** It lies still, or it is in. */
  function settled(done: Roll): void {
    if (!now) return
    const it = now
    roll = null
    it.at = [done.x, done.y]
    if (!done.holed) {
      keep()
      refreshHud()
      if (pilot) waits.after(0.7, () => {
        if (now && ready()) shoot(childShot(now.hole, now.at, CHILDREN.careless, pilot))
      }, "pilot")
      return
    }
    it.done = true
    seam.win(
      () => seam.holed({ n: it.n, day: it.day, strokes: it.strokes, par: it.par, nudged: it.nudged, hops: it.hops, before: it.before }),
      (won) => {
        const all = [...it.before, won.blooms]
        // Going on from here is a new hole: kept too, so that the round is whole tomorrow.
        if (!won.over) seam.leave({ n: it.n + 1, day: "", x: Math.round(holeAt(it.n + 1).hole.tee[0] * 10), y: Math.round(holeAt(it.n + 1).hole.tee[1] * 10), strokes: 0, blooms: all })
        const [x, y] = toScreen(view, it.hole.cup)
        const moment = momentOf(it.strokes, it.par, it.nudged)
        pops.add(words.hole(moment), x, y - 26, Math.min(40, frame.w * 0.1), POP, { big: true, life: 1.5 })
        burst("petal", it.hole.cup, moment === "ace" ? 34 : 10 + won.blooms * 5, moment === "ace" ? 460 : 300)
        refreshHud(won.blooms)
        waits.after(1.5, () => (won.over ? showCard(all, it) : begin(it.n + 1, "", all)), "next")
      },
    )
  }
  const keep = () => {
    if (now) seam.leave({ n: now.n, day: now.day, x: Math.round(now.at[0] * 10), y: Math.round(now.at[1] * 10), strokes: now.strokes, blooms: now.before })
  }
  /** The snail's button: a line to try; and after enough strokes, a ride. */
  function askSnail(): void {
    if (!now || !ready()) return
    if (now.strokes < NUDGE_AFTER) {
      hint = advise(now.hole, now.at, tick, seam.save.ease)
      sound.met({ kind: "lily", x: 0, y: 0, hard: 0.4 }, 0)
      return
    }
    carry = { from: now.at, to: beside(now.hole), t: 0 }
    now.nudged = true
    aim = hint = null
    sound.met({ kind: "hop", x: 0, y: 0, hard: 0.4 }, 0)
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  let blinkAt = 2
  const mood = (from: Spot, to: Spot, glad = 0) => {
    const d = size(to[0] - from[0], to[1] - from[1]) || 1
    return { look: [(to[0] - from[0]) / d, (to[1] - from[1]) / d] as Spot, blink: time > blinkAt && time < blinkAt + 0.14, glad, time: calm() ? 0 : time }
  }
  /** The bed nearest the cup that the way leaves empty: the snail watches from there. */
  function seat(it: Playing): Spot | null {
    const [, , w, hh] = it.hole.cells[0] as readonly [number, number, number, number]
    let best: Spot | null = null
    let near = Number.POSITIVE_INFINITY
    for (let x = 5; x < 94; x += w) for (let y = 5; y < 144; y += hh) {
      if (it.hole.cells.some(([cx, cy]) => Math.abs(cx - x) < 1 && Math.abs(cy - y) < 1)) continue
      const at: Spot = [x + w / 2, y + hh / 2]
      const d = size(at[0] - it.hole.cup[0], at[1] - it.hole.cup[1])
      if (d < near) {
        near = d
        best = at
      }
    }
    return best
  }

  function drawPlay(it: Playing): void {
    const theme = themeOf(it.garden)
    g.fillStyle = theme.deep
    g.fillRect(0, 0, frame.w, frame.h)
    // A new hole comes in from the way ahead.
    const slide = calm() ? 0 : (1 - ease.out(arrived)) * (view.turned ? frame.w : frame.h) * 0.5
    g.save()
    g.translate(view.turned ? slide : 0, view.turned ? 0 : -slide)
    if (view.turned) g.transform(0, view.s, -view.s, 0, view.x + 150 * view.s, view.y)
    else g.transform(view.s, 0, 0, view.s, view.x, view.y)
    const up = upright(view)
    const { hole } = it
    const flow = calm() ? 0 : time
    drawGround(g, hole, theme)
    drawWater(g, hole, flow)
    drawLanding(g, hole)
    const ball = place()
    for (const l of hole.lilies) {
      // It waits for an acorn that lies on it.
      const on = roll === null && size(ball[0] - l.x, ball[1] - l.y) < l.r
      drawLily(g, l.x, l.y, l.r, on ? 0 : (tick / HZ) * l.spin, l.spin)
    }
    const s = seat(it)
    if (s) {
      g.save()
      g.translate(s[0], s[1])
      g.rotate(up)
      g.translate(0, 8)
      const [a, b] = [toScreen(view, s), toScreen(view, ball)]
      drawSnail(g, shellId(), hole.cells[0] && hole.cells[0][2] > 40 ? 0.8 : 0.56, mood(a, b, it.done ? Math.abs(Math.sin(time * 9)) : 0))
      if (it.strokes >= NUDGE_AFTER && ready()) {
        const beat = calm() ? 1 : 1 + Math.sin(time * 5) * 0.08
        g.translate(-3, -7)
        g.scale(beat, beat)
        drawOffer(g)
      }
      g.restore()
    }
    drawCup(g, hole.cup, seam.save.ease)
    drawBanks(g, hole, theme)
    drawFlag(g, hole.cup, up, calm() ? 0 : Math.sin(time * 3))
    drawGate(g, hole, tick, up)
    hole.posts.forEach((p, i) => {
      drawPost(g, p.kind, p.x, p.y, p.r, calm() ? 0 : Math.sin((1 - (knocks.get(`post${i}`) ?? 0)) * 14) * 0.2 * (knocks.get(`post${i}`) ?? 0))
    })
    hole.frogs.forEach((f, i) => {
      g.save()
      g.translate(f.x, f.y)
      g.rotate(up)
      const k = knocks.get(`frog${i}`) ?? 0
      drawFrog(g, k > 0 ? Math.sin(k * Math.PI) : calm() ? 0 : Math.max(0, Math.sin(time * 1.7 + i)) * 0.12, time > blinkAt && time < blinkAt + 0.14)
      g.restore()
    })
    if (ready()) drawAim(it, ball)
    if (!it.done || (roll && !roll.done)) {
      const air = roll && roll.hop >= 0 ? Math.sin(roll.hop * Math.PI) : carry ? Math.sin(carry.t * Math.PI) * 0.4 : 0
      g.save()
      g.translate(ball[0], ball[1])
      g.rotate(up)
      g.beginPath()
      g.ellipse(0, 1.3, R * 1.05, R * 0.8, 0, 0, 7)
      g.fillStyle = "rgba(40,20,45,0.3)"
      g.fill()
      g.translate(0, -air * 14)
      if (carry) drawSnail(g, shellId(), 0.5, mood([0, 0], [1, 0], 1))
      if (carry) g.translate(-2, -14)
      g.scale(squash.x * (1 + air * 0.3), squash.y * (1 + air * 0.3))
      drawAcorn(g, acornId(), R, turn)
      g.restore()
    }
    g.restore()
  }
  function drawAim(it: Playing, at: Spot): void {
    const show = aim?.shot ?? lesson()
    // The snail's line: which way, and never how hard.
    if (hint) for (let k = 1; k <= 5; k++) {
      const far = 5 + k * 5
      g.save()
      g.translate(at[0] + Math.cos(hint.angle) * far, at[1] + Math.sin(hint.angle) * far)
      g.rotate(hint.angle)
      g.beginPath()
      g.moveTo(1.8, 0)
      g.quadraticCurveTo(-0.6, -2, -2, 0)
      g.quadraticCurveTo(-0.6, 2, 1.8, 0)
      g.fillStyle = "#ff7d5c"
      g.fill()
      g.strokeStyle = INK
      g.lineWidth = 0.5
      g.stroke()
      g.restore()
    }
    if (!show) {
      // Take hold here.
      const wave = calm() ? 0.5 : (Math.sin(time * 4) + 1) / 2
      g.beginPath()
      g.arc(at[0], at[1], R + 2 + wave * 1.4, 0, 7)
      g.strokeStyle = "#fff6dc"
      g.lineWidth = 1
      g.stroke()
      return
    }
    const dots = foresee(it.hole, at, show, tick, seam.save.ease)
    dots.forEach(([x, y], i) => {
      const r = 1.35 - (i / Math.max(8, dots.length)) * 0.6
      dot(g, x, y, r + 0.55, INK)
      dot(g, x, y, r, "#fff6dc")
    })
    // The stem that is pulled, longer and warmer the harder.
    const back = 5 + show.power * 20
    const [c, s] = [Math.cos(show.angle), Math.sin(show.angle)]
    g.lineCap = "round"
    for (const [color, wide] of [[INK, 3.4], [show.power > 0.75 ? "#ff6a4d" : show.power > 0.4 ? "#ffb13d" : "#b6e36a", 2]] as const) {
      g.beginPath()
      g.moveTo(at[0] - c * 4, at[1] - s * 4)
      g.lineTo(at[0] - c * back, at[1] - s * back)
      g.strokeStyle = color
      g.lineWidth = wide
      g.stroke()
    }
    // Ten beads round it: how hard, without the color.
    for (let i = 0; i < 10; i++) {
      const a = show.angle + Math.PI + (i - 4.5) * 0.32
      const on = show.power * 10 > i + 0.5 || i === 0
      dot(g, at[0] + Math.cos(a) * 8.4, at[1] + Math.sin(a) * 8.4, on ? 1.15 : 0.6, INK)
      if (on) dot(g, at[0] + Math.cos(a) * 8.4, at[1] + Math.sin(a) * 8.4, 0.75, "#fff6dc")
    }
    if (!aim) drawHand(at, show)
  }
  /** Until the first stroke of all: a hand that pulls back, and lets go. */
  function lesson(): Shot | null {
    if (!now || seam.seen(1) || press) return null
    const t = calm() ? 0.6 : (time / 2.4) % 1
    const { angle, power } = straight(now.hole, now.at)
    return { angle, power: power * ease.out(Math.min(1, t / 0.65)) }
  }
  function drawHand(at: Spot, shot: Shot): void {
    const far = 7 + shot.power * 20
    g.save()
    g.translate(at[0] - Math.cos(shot.angle) * far, at[1] - Math.sin(shot.angle) * far)
    g.rotate(upright(view))
    g.lineJoin = "round"
    g.beginPath()
    g.roundRect(-1.7, -1, 3.4, 9, 1.7)
    g.roundRect(-3.2, 5, 9, 8, 3)
    g.strokeStyle = INK
    g.lineWidth = 1.6
    g.stroke()
    g.fillStyle = "#fff3dc"
    g.fill()
    g.restore()
  }

  /** The snail's own garden: what has come up in it, row behind row. */
  function drawHome(): void {
    const night = dark()
    const { w, h: hh } = frame
    g.fillStyle = night ? "#2b2f5c" : "#fbe3b4"
    g.fillRect(0, 0, w, hh)
    const top = area.y + area.h * 0.2
    dot(g, area.x + area.w * 0.8, area.y + area.h * 0.12, Math.min(34, area.h * 0.13), night ? "#ffe9a3" : "#ffb057")
    const hill = (y: number, color: string, k: number) => {
      g.beginPath()
      g.moveTo(0, hh)
      g.lineTo(0, y)
      g.quadraticCurveTo(w * 0.28, y - 34 * k, w * 0.55, y)
      g.quadraticCurveTo(w * 0.8, y + 26 * k, w, y - 10 * k)
      g.lineTo(w, hh)
      g.closePath()
      g.fillStyle = color
      g.fill()
    }
    hill(top, night ? "#35536a" : "#b9d47b", 1)
    hill(top + area.h * 0.24, night ? "#2f6158" : "#93c266", -0.8)
    hill(top + area.h * 0.55, night ? "#27504a" : "#73ad58", 0.7)
    const n = plantsAfter(seam.save.rounds)
    const size1 = Math.max(0.62, Math.min(1.5, area.h / 210)) * (n > 24 ? 0.8 : 1)
    // Grass, before anything has come up.
    g.lineCap = "round"
    for (let i = 0; i < 26; i++) {
      const x = w * ((i * 0.7549) % 1)
      const y = top + area.h * (0.12 + ((i * 0.5698 + 0.3) % 1) * 0.95)
      const lean = calm() ? 0 : Math.sin(time * 1.6 + i) * 1.4
      for (const d of [-4, 0, 4]) {
        g.beginPath()
        g.moveTo(x + d * 0.5, y)
        g.lineTo(x + d + lean, y - (d === 0 ? 10 : 7))
        g.strokeStyle = night ? "#4f8b75" : "#4f8f47"
        g.lineWidth = 2
        g.stroke()
      }
    }
    // Three rows; the newest where there is most room between the others.
    for (let row = 0; row < 3; row++) {
      const y = top + area.h * (0.25 + row * 0.23)
      for (let k = row; k < n; k += 3) {
        const i = (k - row) / 3
        const x = area.x + area.w * (0.05 + 0.9 * ((i * 0.618 + row * 0.31) % 1))
        g.save()
        g.translate(x, y + (i % 3) * 4)
        drawPlant(g, PLANTS[k] as (typeof PLANTS)[number], size1 * (0.8 + row * 0.14), calm() ? 0 : Math.sin(time * 1.3 + k * 1.7))
        g.restore()
      }
    }
    // The snail goes along the front, pushing its acorn.
    const lane = area.w * 0.56
    const walk = calm() ? 0.4 : (time * 0.028) % 2
    const go = walk < 1 ? walk : 2 - walk
    const s = Math.max(0.9, Math.min(2, area.h / 150))
    const x = area.x + area.w * 0.14 + lane * go
    const y = area.y + area.h * 0.97
    g.save()
    g.translate(x, y)
    g.scale(walk < 1 ? 1 : -1, 1)
    g.beginPath()
    g.ellipse(4 * s, 1, 30 * s, 4 * s, 0, 0, 7)
    g.fillStyle = "rgba(40,20,45,0.22)"
    g.fill()
    drawSnail(g, shellId(), s, mood([0, 0], [1, 0.4]))
    g.translate(31 * s, -8 * s)
    drawAcorn(g, acornId(), 7.5 * s, go * lane * 0.1)
    g.restore()
  }

  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    if (now && shell.name !== "home") drawPlay(now)
    else drawHome()
    bits.draw(g)
    pops.draw(g, frame.w, area.y)
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    frame = { w, h: hh }
    const rooms = (shell.name === "home" ? titleRooms : playRooms)(w, hh, inset)
    // Nothing stands under the play: the hole has that room too.
    area = shell.name === "home" || rooms.wide ? rooms.area : { ...rooms.area, h: hh - inset.bottom - 8 - rooms.area.y }
    view = fitHole(area)
    shell.place(rooms)
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    bits.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  const pilot = arcade.settings.pilot ? new Rng(5) : null

  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    update: (dt) => {
      time += dt
      if (time > blinkAt + 0.14) blinkAt = time + 1.6 + Math.random() * 3
      gestures.update(dt)
      if (shell.name === "play" && now) {
        arrived = Math.min(1, arrived + dt / 0.45)
        steps.run(dt, () => {
          if (!roll) {
            tick += 1
            return
          }
          const x = roll.x
          const y = roll.y
          roll.step(met)
          tick = roll.tick
          turn += size(roll.x - x, roll.y - y) / R / 1.6
          if (roll.done) settled(roll)
        })
        if (carry) {
          carry.t = Math.min(1, carry.t + dt / 1.1)
          if (carry.t === 1) {
            now.at = carry.to
            carry = null
            keep()
            refreshHud()
          }
        }
        if (press?.held !== null && press && ready()) {
          press.held += dt
          holdAim(press.px, press.py, press.held)
        }
        sound.feel(roll ? roll.speed / FULL : 0, (now.before.length + (now.done ? 1 : 0)) / ROUND)
      }
      for (const [k, v] of knocks) {
        const next = v - dt / 0.55
        if (next > 0) knocks.set(k, next)
        else knocks.delete(k)
      }
      squash.update(dt, calm())
      bits.calm = pops.calm = calm()
      bits.update(dt)
      pops.update(dt)
    },
    draw,
  })

  // ─── Screens ───────────────────────────────────────────────────────────────

  let page = { gardens: 0, looks: 0, plants: 0 }
  function showHome(): void {
    waits.cancel()
    now = null
    roll = null
    aim = hint = press = null
    pops.clear()
    sound.to("title")
    const s = seam.save
    page = { gardens: Math.min(gardenOf(s.way), GARDENS.length - 1), looks: 0, plants: 0 }
    const today = dayKey()
    const done = s.day.date === today
    shell.show(
      "home",
      wordmark("Puttpond"),
      homeFoot(playButton(shell, { art: mark("play", 26, "#fff6dc"), text: "Play", sub: gardenName(gardenOf(s.way)), on: playNext }), [
        tile(shell, { id: "gardens", art: mark("gate", 32), name: "Gardens", on: () => seam.whenLoaded(showGardens) }),
        tile(shell, { id: "today", art: mark(done ? "check" : "sun", 32), name: "Today", sub: null, on: () => seam.whenLoaded(() => go(-1, dayKey())) }),
        tile(shell, { id: "looks", art: icon(36, (c, z) => {
          c.scale(z / 32, z / 32)
          c.translate(20, 29)
          drawShell(c, shellId())
        }), name: "Shelf", on: () => seam.whenLoaded(showLooks) }),
        tile(shell, { id: "plants", art: mark("plant", 32), name: "Plants", on: () => seam.whenLoaded(showPlants) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  /** From the title, before the save has come: where to begin is known once it has. */
  const playNext = () => seam.whenLoaded(() => go(seam.save.way, ""))
  const go = (n: number, day: string) => seam.startRound(() => {
    seam.dropOffer()
    begin(n, day, leftAt(seam.save, n, day)?.blooms ?? [])
  })
  /** A hole, where it was left. */
  function begin(n: number, day: string, before: readonly number[]): void {
    waits.cancel()
    const played = n < 0 ? holeOf(day) : holeAt(n)
    const was = leftAt(seam.save, n, day)
    roll = null
    carry = null
    aim = hint = press = null
    knocks.clear()
    steps.clear()
    arrived = 0
    now = { ...played, n, day, garden: n < 0 ? GARDENS.length + (played.hole.seed % 24) : gardenOf(n), at: was ? [was.x / 10, was.y / 10] : played.hole.tee, strokes: was?.strokes ?? 0, hops: 0, nudged: false, before, done: false }
    shell.hud.replaceChildren(h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: n < 0 ? "Today's hole" : gardenName(gardenOf(n)) }), row), snailButton))
    if (shell.name !== "play") shell.play("play")
    sound.to("play")
    resize()
    refreshHud()
    if (pilot) waits.after(0.9, () => {
      if (now && ready()) shoot(childShot(now.hole, now.at, CHILDREN.careless, pilot))
    }, "pilot")
  }
  const row = h("div", { class: "hud-left" })
  const snailButton = shell.button("round-btn snail-btn", { label: "Ask the snail for a line", quiet: true, on: askSnail }, icon(44, (c, z) => {
    c.scale(z / 44, z / 44)
    c.translate(22, 40)
    drawSnail(c, shellId(), 0.95, { look: [1, 0], blink: false, glad: 0, time: 0 })
  }))
  /** Caps left to make par by; past it, a dot for each stroke more. And the round's holes. */
  function refreshHud(won = 0): void {
    if (!now) return
    const { par, strokes } = now
    const spare = Math.max(0, par - strokes)
    const over = Math.max(0, strokes - par)
    const pips = now.n < 0 ? [] : Array.from({ length: ROUND }, (_, i) => h("i", { class: `pip${i < (now?.n ?? 0) % ROUND || (i === (now?.n ?? 0) % ROUND && now?.done) ? " done" : i === (now?.n ?? 0) % ROUND ? " here" : ""}` }))
    // The host's bar shows the time; a host that does not, gets it here.
    const clock = arcade.settings.hostClock || arcade.clock.remaining === null ? null : h("span", { text: clockText(arcade.clock.remaining) })
    row.replaceChildren(
      ...(won > 0
        ? [blooms(won, 24)]
        : [h("span", { class: "caps", label: over > 0 ? `${over} over par` : `${spare} of ${par} strokes left to par`, attrs: { role: "img" } }, ...Array.from({ length: par }, (_, i) => icon(24, (c, s) => drawCap(c, s, i < spare, "#fff6dc"))), ...Array.from({ length: Math.min(6, over) }, () => h("i", { class: "more" })))]),
      h("span", { class: "pips" }, ...pips),
      ...(clock ? [clock] : []),
    )
    const ride = strokes >= NUDGE_AFTER && !now.done
    snailButton.classList.toggle("ride", ride)
    snailButton.setAttribute("aria-label", ride ? "Let the snail carry it to the cup's edge" : "Ask the snail for a line")
  }
  function openMenu(): void {
    if (!now || now.done || arcade.over) return
    aim = press = null
    const it = now
    shell.openSheet(
      menuSheet(
        it.n < 0 ? "Today's hole" : gardenName(gardenOf(it.n)),
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        shell.button("secondary", { on: () => {
          shell.closeSheet()
          seam.leave({ n: it.n, day: it.day, x: Math.round(it.hole.tee[0] * 10), y: Math.round(it.hole.tee[1] * 10), strokes: 0, blooms: it.before })
          begin(it.n, it.day, it.before)
        } }, h("span", { text: "This hole again" })),
        shell.button("secondary", { on: () => {
          seam.endRound(it.before.reduce((a, b) => a + b, 0))
          showHome()
        } }, h("span", { text: "Home" })),
      ),
    )
  }

  let last: { readonly all: readonly number[]; readonly n: number; readonly day: string; readonly title: string; readonly news: readonly string[] } | null = null
  function showCard(all: readonly number[], it: Playing): void {
    if (arcade.over) return
    // Two at most: the rest is for the next card.
    const news = seam.news().slice(0, 2)
    last = { all, n: it.n, day: it.day, title: words.round(all), news }
    drawCard(false)
    seam.tell(news)
    sound.round()
    if (pilot) waits.after(3, playNext, "pilot")
  }
  function drawCard(still: boolean): void {
    if (!last) return
    const { all, n, title, news } = last
    shell.show(
      "result",
      resultCard(
        "round-card",
        [cardTitle(title), h("div", { class: "won" }, ...all.map((c) => blooms(c, all.length > 1 ? 26 : 44))), news.length > 0 ? h("div", { class: "news" }, ...news.map(newThing)) : null],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            n >= 0 ? shell.button("secondary round", { label: "These holes again", on: () => go(Math.floor(n / ROUND) * ROUND, "") }, mark("again", 24)) : null,
            shell.button("primary", { on: playNext }, h("span", { text: "Next" })),
          ),
        ],
        still,
      ),
    )
    refreshOffer()
  }
  const plantArt = (id: string, size: number, cls = "icon") => icon(size, (c, z) => {
    const p = PLANTS.find((q) => q.id === id)
    c.translate(z / 2, z * 0.96)
    if (p) drawPlant(c, p, z / 54, 0)
  }, cls)
  const lookArt = (shelf: string, id: string, size: number, cls = "icon") => icon(size, (c, z) => {
    if (shelf === "acorn") {
      c.translate(z / 2, z / 2)
      drawAcorn(c, id as AcornId, z * 0.3, 0.2)
      return
    }
    c.translate(z / 2, z * 0.86)
    drawSnail(c, id as ShellId, z / 52, { look: [1, 0], blink: false, glad: 0, time: 0 })
  }, cls)
  function newThing(key: string): HTMLElement {
    const [kind = "", id = ""] = key.split(":")
    const garden = GARDENS.findIndex((x) => x.id === id)
    const [art, name] = kind === "plant" ? [plantArt(id, 60), PLANTS.find((p) => p.id === id)?.name] : kind === "garden" ? [holeArt(garden * NINE, 60), GARDENS[garden]?.name] : [lookArt(kind, id, 60), WARDROBE.find(kind as "acorn" | "shell", id)?.name]
    return h("div", { class: "new-thing" }, art, h("span", { text: name ?? "" }))
  }
  const refreshOffer = () => syncOffer(shell.el.querySelector(".round-card .card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openBasket() }, mark("basket", 28, INK), h("span", { text: "Open the basket" })))

  const openBasket = () => {
    sound.to("problem")
    return take(seam, () => seam.openBasket(), { back: () => {
      sound.to("play")
      refreshOffer()
    }, meant: showMoment })
  }
  function showMoment({ outcome, given: gift, secondsAdded }: BasketAnswer): void {
    const good = outcome === "correct"
    sound.to("play")
    if (good) sound.gift()
    const art = gift ? lookArt(gift.shelf, gift.id, 130) : mark(good ? "plant" : "basket", 110)
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? `${gift.name}!` : good ? "Right!" : "The basket stays shut", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.8, () => drawCard(true))
  }

  const holeArt = (n: number, size: number, cls = "icon"): Child => icon(size, (c, z) => {
    c.translate(z / 6, 0)
    c.scale(z / 150, z / 150)
    drawSmall(c, holeAt(n).hole, themeOf(gardenOf(n)))
  }, cls)
  function showGardens(): void {
    sound.to("shelf")
    const s = seam.save
    const open = gardensOpen(s)
    const at = Math.min(page.gardens, open - 1)
    const cells = Array.from({ length: NINE }, (_, i) => {
      const n = at * NINE + i
      const can = n <= s.way
      return level(shell, { cls: "hole", open: can, chosen: n === s.way, label: can ? `Hole ${i + 1}, ${s.blooms[n]} of 3 blossoms` : `Hole ${i + 1}, not yet come to`, on: () => go(n, "") }, holeArt(n, 100, "hole-art"), can ? blooms(s.blooms[n] ?? 0, 15) : mark("lock", 16))
    })
    shell.show("gardens", topbar("Gardens", close()), pager(shell, { prev: mark("prev", 22), next: mark("next", 22), title: gardenName(at), sub: `${at + 1} of ${open}`, turn: (by) => {
      page.gardens = (at + by + open) % open
      showGardens()
    } }), fill("", h("div", { class: "nine" }, ...cells)))
  }

  const SHELVES = ["acorn", "shell"] as const
  function showLooks(): void {
    sound.to("shelf")
    const all = SHELVES.flatMap((shelf) => {
      const shop = seam.rack.shop(shelf)
      return Array.from({ length: Math.ceil(shop.length / LOOKS_A_PAGE) }, (_, i) => ({ shelf, items: shop.slice(i * LOOKS_A_PAGE, (i + 1) * LOOKS_A_PAGE) }))
    })
    const at = page.looks % all.length
    const { shelf, items } = all[at] as (typeof all)[number]
    const wearing = seam.rack.wearing(shelf)
    const cells = items.map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const what = item.earn ? (Object.keys(item.earn)[0] as string) : ""
      const goal = item.earn && !e.have ? { art: what === "blooms" ? icon(18, (c, s) => drawBloom(c, s, true)) : what === "aces" ? mark("ace", 18) : what === "hops" ? icon(18, (c, s) => {
        c.scale(s / 13, s / 13)
        c.translate(6.5, 9.6)
        drawFrog(c, 0, false)
      }) : mark("acorn", 18), have, need, what: what === "blooms" ? "blossoms" : what === "aces" ? "holes in one stroke" : what === "hops" ? "rides on a frog" : "holes" } : null
      return lookCard(shell, { name: item.name, art: lookArt(shelf, item.id, 110, "swatch-art"), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal, price: e.price, action: e.action, format, words: { on: "in use", wear: "use it" }, take: () => void takeLook(shelf, item.id, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    shell.show("looks", topbar("Shelf", close()), pager(shell, { prev: mark("prev", 22), next: mark("next", 22), title: shelf === "acorn" ? "To roll" : "For the snail", sub: `${at + 1} of ${all.length}`, turn: (by) => {
      page.looks = (at + by + all.length) % all.length
      showLooks()
    } }), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: "look-grid" }, ...cells)))
  }
  async function takeLook(shelf: "acorn" | "shell", id: string, action: "wear" | "buy" | null): Promise<void> {
    const got = action === "wear" ? seam.rack.wear(shelf, id) : action === "buy" && (await seam.rack.buy(shelf, id)) === "bought"
    if (arcade.over || shell.name !== "looks") return
    // Declined, nothing happened: nothing to celebrate.
    if (got) sound.gift()
    shell.again(showLooks, ".look.chosen")
  }
  function showPlants(): void {
    sound.to("shelf")
    const n = plantsAfter(seam.save.rounds)
    const pages = Math.ceil(PLANTS.length / PLANTS_A_PAGE)
    const at = page.plants % pages
    const list = PLANTS.slice(at * PLANTS_A_PAGE, (at + 1) * PLANTS_A_PAGE)
    shell.show("plants", topbar("Plants", close()), pager(shell, { prev: mark("prev", 22), next: mark("next", 22), title: `${n} of ${PLANTS.length}`, sub: `${at + 1} of ${pages}`, turn: (by) => {
      page.plants = (at + by + pages) % pages
      showPlants()
    } }), fill("", collection(list.map((p, i) => (at * PLANTS_A_PAGE + i < n ? h("span", { class: "grown", label: p.name, attrs: { role: "img" } }, plantArt(p.id, 96, "plant-art"), h("small", { text: p.name })) : null)))))
  }

  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([
      { art: mark("acorn", 26), text: visit.holes === 1 ? "Hole" : "Holes", n: visit.holes },
      { art: icon(26, (c, s) => drawBloom(c, s, true)), text: visit.blooms === 1 ? "Blossom" : "Blossoms", n: visit.blooms },
      { art: mark("ace", 26), text: "In one stroke", n: visit.aces },
    ], format)
    shell.show("end", resultCard("end-card", [cardTitle("The garden keeps your place"), ...rows], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  const setAim = (shot: Shot, by: Aim["by"]) => {
    aim = { shot, by }
    const next = Math.ceil(shot.power * 8)
    if (next !== notch && by !== "hold") sound.pull(next)
    notch = next
  }
  /** Held still: toward the finger, as hard as the beads say when it lifts. */
  function holdAim(x: number, y: number, held: number): void {
    if (!now) return
    const [cx, cy] = toCourse(view, x, y)
    const far = size(cx - now.at[0], cy - now.at[1])
    setAim({ angle: far > 9 ? Math.atan2(cy - now.at[1], cx - now.at[0]) : (aim?.shot.angle ?? straight(now.hole, now.at).angle), power: swing(held) }, "hold")
  }
  const gestures = listen(arcade, shell.canvas, (act) => {
    if (shell.name === "home") {
      if (act.kind === "press") playNext()
      return
    }
    if (shell.name !== "play" || shell.sheetOpen) return
    switch (act.kind) {
      case "press":
        // A tap while it is on its way brings the next hole.
        if (now?.done) waits.hurry("next", 0, 1.1)
        else if (!press) press = { x: act.x, y: act.y, held: null, px: act.x, py: act.y }
        break
      case "hold":
        if (press && ready()) press.held = 0
        break
      case "move": {
        if (!press) break
        press.px = act.x
        press.py = act.y
        if (press.held !== null || !ready()) break
        const shot = pulled(view, act.dx, act.dy)
        if (shot) setAim(shot, "pull")
        else aim = null
        break
      }
      case "release": {
        const was = press
        press = null
        if (!was || !ready()) break
        if (was.held !== null) {
          if (aim && was.held > 0) shoot(aim.shot)
          break
        }
        const shot = pulled(view, act.dx, act.dy)
        if (shot) {
          shoot(shot)
          break
        }
        aim = null
        // A tap on the snail itself asks it too.
        const by = now ? seat(now) : null
        const [sx, sy] = by ? toScreen(view, by) : [-99, -99]
        if (size(act.x - sx, act.y - sy) < Math.max(24, view.s * 12)) askSnail()
        break
      }
      case "cancel":
        press = null
        aim = null
        break
      default:
        break
    }
  }, { capture: true })
  shell.keys({
    playing: () => shell.name === "play",
    play: (event) => {
      const what = meaning(event.key)
      if (what === null || what === "back" || !now) return false
      if (now.done) {
        if (what === "go") waits.hurry("next", 0, 1.1)
        return true
      }
      if (!ready()) return true
      const shot = aim?.by === "keys" ? aim.shot : null
      // The first key shows the line, and does nothing yet.
      if (!shot) setAim({ angle: straight(now.hole, now.at).angle, power: 0.5 }, "keys")
      else if (what === "go") shoot(shot)
      else if (what === "left" || what === "right") setAim({ angle: shot.angle + (what === "left" ? -1 : 1) * 0.05, power: shot.power }, "keys")
      else setAim({ angle: shot.angle, power: Math.max(0.05, Math.min(1, shot.power + (what === "up" ? 0.05 : -0.05))) }, "keys")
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
    else if (shell.name === "gardens") showGardens()
    else if (shell.name === "looks") showLooks()
    else if (shell.name === "plants") showPlants()
    else if (shell.name === "result") drawCard(true)
  }
  let scheme = arcade.settings.scheme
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
      // A round cut short still counts for what it reached; the acorn lies where it is.
      seam.endRound(now?.before.reduce((a, b) => a + b, 0) ?? 0)
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => {
      if (shell.name !== "play" || !now) return null
      // A pull may begin anywhere; this is the acorn's own room.
      const [x, y] = toScreen(view, now.at)
      const r = 22
      return [{ name: "the acorn", x: Math.max(area.x, Math.min(area.x + area.w - r * 2, x - r)), y: Math.max(area.y, Math.min(area.y + area.h - r * 2, y - r)), w: r * 2, h: r * 2 }]
    },
    state: () => ({ now, roll, aim, hint, carry, view, tick, long: longPull(view), shut: now?.hole.gates.some((x) => gateShut(x, tick)) ?? false, night: now ? isNight(now.garden) : false, turned: (a: number) => courseAngle(view, a) }),
    go: (n: number) => go(n, ""),
    strokes: (n: number) => {
      if (now) now.strokes = n
      refreshHud()
    },
    shoot,
    /** Into the cup, now, from right beside it. */
    sink: () => {
      if (!now) return
      now.at = beside(now.hole)
      roll = new Roll(now.hole, now.at, straight(now.hole, now.at), tick)
      now.strokes += 1
      while (!roll.done) roll.step()
      settled(roll)
    },
    win: () => {
      for (let i = 0; i < ROUND && now && shell.name === "play"; i++) {
        test.sink()
        waits.hurry("next")
        waits.run(0.001)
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
    (error: unknown) => console.error("[puttpond] could not load the save", error),
  )
}
