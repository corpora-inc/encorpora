// Hopcrown: the screens, the games on the pond, and the kit's events wired to
// them.
//
// Title → a rival (or a bend of the river, or a puzzle) → its card → the next.
// The save, rounds, offers and the shop live in `seam.ts`, tested against a
// fake Arcade; the pond in play lives in `board.ts`; the rules and the
// thinking in `core/`. Everything that waits, waits in `later`, which runs
// only in the kit's loop: nothing moves or thinks while the host holds it.

import { markOffer } from "../../../../parts/offer/index.ts"
import type { Arcade } from "../../../../kit/src/index.ts"
import { BOOK } from "../core/book.ts"
import { BOTS, type Bot, type BotId, botOf, botRank, Thought } from "../core/bots.ts"
import { FEATS } from "../core/feats.ts"
import { KINDS, type Kind, type KindId, kindOf, rulesOf } from "../core/kinds.ts"
import { AWAY, DREW, HOPS, factsOf, LOST, type Moment, NOTICES, SOLVED, SOLVED_ALONE, Talk, turnedLine, WON } from "../core/lines.ts"
import { reasonOf, reasonsFor } from "../core/endings.ts"
import { Match, QUIET_SAID } from "../core/match.ts"
import { childPlayer } from "../core/players.ts"
import { CHAPTER_SIZE, CHAPTERS, type Daily, dailyFinder, type Puzzle, PuzzlePlay, readPuzzle } from "../core/puzzles.ts"
import { AMERICAN, type Board, crowns, givesAway, type Move, movesFor, play, readBoard, type Side } from "../core/rules.ts"
import { Rng } from "../core/rng.ts"
import { Search } from "../core/search.ts"
import { hintFor, type HintThought, hintReady, hintsLeft, Lamp, spendHint } from "../core/hints.ts"
import { type Bend, bendAt } from "../core/upstream.ts"
import { flowerKey, flowers, flowersOf, kindOpen, leftAt, type Resume, resumeKey, today } from "../save.ts"
import { type Earn, firstWay, type Item, itemKey, ITEMS, openRivals, progress, SHELVES, type Shelf } from "../wardrobe.ts"
import { forgetful, knowsTurned, nextUp } from "../tour.ts"
import { BoardView, type Looks } from "./board.ts"
import { drawCaptain, type Mood, STILL } from "./captains.ts"
import { h, icon, living } from "./dom.ts"
import { CALM, drawCrown, drawFrog, FROG_SKINS, type Skin, TOAD_SKINS } from "./frogs.ts"
import { Fx } from "./fx.ts"
import { endSeen, Guard, STUCK_SHOWN } from "./guard.ts"
import { FEAT_ICONS, type IconName, svg } from "./icons.ts"
import { type Insets, type Layout, computeLayout, type Rect } from "./layout.ts"
import { paintBackdrop, paintLog, paintPad, reeds } from "./scenery.ts"
import { drawPicture, type Picture } from "./pictures.ts"
import { nearCrown, stateOf, tensionOf } from "./scene.ts"
import { type Haul, type OfferAnswer, Seam } from "./seam.ts"
import { Sound } from "./sound.ts"
import { type Theme, themeOf } from "./themes.ts"
import { Title } from "./title.ts"

type Screen = "home" | "rivals" | "puzzles" | "looks" | "feats" | "play" | "result" | "moment" | "end"

type Current =
  | { mode: "match"; kind: Kind; bot: Bot }
  | { mode: "up"; seed: number; bend: Bend }
  | { mode: "puzzle"; puzzle: Puzzle; book: number | null; day: string | null }

/** Seconds as a clock: 75 → "1:15". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

/** Seconds a problem's answer shows before play goes on (a tap skips it). */
const MOMENT = 1.4
/** Seconds the frogs sing before the card. */
const SONG = 1.5
/** The owl keeps the puzzles. */
const KEEPER: BotId = "duskwing"
/** Milliseconds of thinking a frame. */
const SLICE = 4

const SEEN_TAUGHT = 1
/** Seconds the end is shown (who is stuck, and by what) before the frogs sing. */
const WHY = STUCK_SHOWN
/** The picture for each turn of the river that has one. */
const TWIST_PICTURE: Partial<Record<Bend["twist"], Picture>> = { rocks: "boulder", leaps: "leaps", dash: "dash", few: "little" }

export function startHopcrown(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "The pond", attrs: { role: "application", tabindex: "-1" } })
  const screenEl = h("div", { class: "screen" })
  const sheetEl = h("div", { class: "sheet", attrs: { hidden: "", "data-modal": "" } })
  const toast = h("div", { class: "toast", attrs: { "aria-live": "polite" } })
  const spoken = h("div", { class: "spoken", attrs: { "aria-live": "polite" } })
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("hopcrown needs a 2D canvas")
  const g: CanvasRenderingContext2D = context

  const sound = Sound.of(arcade)
  const guard = new Guard()
  /** The end has been shown: a press may bring the card. */
  const mayEnd = () => endSeen(clock - endedAt, match?.over?.why === "stuck")
  const seam = new Seam(arcade)
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const dice = new Rng(Date.now() % 1_000_000_007)
  const talk = new Talk(dice)
  const fx = new Fx()
  const title = new Title()

  let screen: Screen = "home"
  let current: Current | null = null
  let match: Match | null = null
  let puzzle: PuzzlePlay | null = null
  let lamp = new Lamp()
  let thought: Thought | null = null
  let thoughtFor = 0
  let hinting: HintThought | null = null
  let daily: Daily | null = null
  let sheetOpen = false
  let ending = false
  let quality = 1
  let width = 1
  let height = 1

  // ─── Waiting, in play time ─────────────────────────────────────────────────

  let queue: { at: number; run: () => void }[] = []
  let clock = 0
  const later = (seconds: number, run: () => void) => queue.push({ at: clock + seconds, run })
  const runQueue = (dt: number) => {
    clock += dt
    const due = queue.filter((q) => q.at <= clock)
    if (due.length === 0) return
    queue = queue.filter((q) => q.at > clock)
    for (const q of due.sort((a, b) => a.at - b.at)) q.run()
  }

  // ─── The bars round the pond ───────────────────────────────────────────────

  const nameEl = h("span", { class: "who" })
  const chipEl = h("span", { class: "chip" })
  const lineEl = h("span", { class: "line" })
  const bubble = h("div", { class: "bubble" }, h("div", { class: "bubble-top" }, nameEl, chipEl), lineEl)
  const menuBtn = h("button", { class: "tool menu-btn", label: "Menu", on: () => openMenu() }, svg("menu"))
  const shakeBtn = h("button", { class: "tool shake-btn", label: "Shake hands on a draw", on: () => shake() }, svg("hands"))
  const undoBtn = h("button", { class: "tool undo-btn", label: "Take back", on: () => takeBack() }, svg("undo"))
  const hintLeft = h("span", { class: "hint-left", attrs: { "aria-hidden": "true" } })
  const hintBtn = h("button", { class: "tool hint-btn", label: "Hint", on: () => askHint() }, svg("hint"), hintLeft)
  const clockEl = h("span", { class: "clock" })
  const tools = h("div", { class: "tools" }, menuBtn, clockEl, h("span", { class: "gap" }), shakeBtn, undoBtn, hintBtn)
  const hud = h("div", { class: "hud", attrs: { hidden: "" } }, bubble, tools)
  root.replaceChildren(canvas, hud, screenEl, sheetEl, toast, spoken)
  // Every button sounds, whichever screen it is on and whoever adds it.
  root.addEventListener(
    "click",
    (event) => {
      if (arcade.over || arcade.paused) return
      // The screen has only just come: this press was meant for what was there before. Whether the browser calls it
      // trusted says nothing: the second of two quick taps comes back as a script's click (packs/sdk/src/tapzoom.ts).
      if (!own && !guard.takes(performance.now())) {
        event.stopImmediatePropagation()
        event.preventDefault()
        return
      }
      const b = event.target instanceof Element ? event.target.closest("button") : null
      if (!b || b.disabled) return
      sound.tap(b.classList.contains("primary") || b.classList.contains("offer") || b.classList.contains("rival") || b.classList.contains("puzzle") ? "go" : b.classList.contains("close-x") || b.classList.contains("prev") ? "off" : "on")
    },
    { capture: true },
  )

  /** The game's own press on a button, for a key or the pilot. */
  let own = false
  const press = (b: HTMLButtonElement | null) => {
    own = true
    b?.click()
    own = false
  }

  const place = (el: HTMLElement, r: Rect) => {
    el.style.left = `${r.x}px`
    el.style.top = `${r.y}px`
    el.style.width = `${r.w}px`
    el.style.height = `${r.h}px`
  }

  // ─── What it looks like ────────────────────────────────────────────────────

  const dark = () => arcade.settings.scheme === "dark"
  const theme = (): Theme => themeOf(seam.wearing("ponds"), dark())
  const looks = (): Looks => ({ mine: skinOf(seam.wearing("frogs")), theirs: TOAD_SKINS[captainId()], crown: seam.wearing("crowns") })
  const skinOf = (id: string): Skin => (FROG_SKINS[id] ?? FROG_SKINS["leaf"]) as Skin
  const captainId = (): BotId => (current?.mode === "match" ? current.bot.id : current?.mode === "up" ? current.bend.bot.id : KEEPER)

  const insets = (): Insets => {
    const test = (globalThis as { hopcrownInsets?: Insets }).hopcrownInsets
    if (!test) return arcade.settings.safeArea
    const s = document.documentElement.style
    s.setProperty("--arcade-safe-top", `${test.top}px`)
    s.setProperty("--arcade-safe-right", `${test.right}px`)
    s.setProperty("--arcade-safe-bottom", `${test.bottom}px`)
    s.setProperty("--arcade-safe-left", `${test.left}px`)
    return test
  }

  let layout: Layout = computeLayout(390, 700, { top: 0, right: 0, bottom: 0, left: 0 }, 8)
  let backdrop: HTMLCanvasElement | null = null
  let backdropKey = ""
  /** The same water with no banks: what is round the pond while a card is up. */
  let open: HTMLCanvasElement | null = null
  let scale = 2

  const view = new BoardView(layout, theme(), looks(), fx, sound, AMERICAN, {
    onMove: (m) => childMoves(m),
    onHop: (side, n, of, pad) => hopped(side, n, of, pad),
    onCrown: (side, pad, by) => crownedAt(side, pad, by),
    onTouch: (what) => touched(what),
    onFork: () => {
      // The hint being looked for was for the whole move: it is let go, and costs nothing.
      hinting = null
      refreshTools()
    },
  })

  view.chance = () => dice.next()
  seam.onLate = () => {
    applySettings()
    refreshLook()
    refresh()
  }
  const boardSize = () => (match?.rules ?? puzzle?.rules ?? AMERICAN).size

  const onPond = () => screen === "play" || screen === "result" || screen === "moment" || screen === "end"

  const resize = () => {
    width = canvas.clientWidth || window.innerWidth
    height = canvas.clientHeight || window.innerHeight
    scale = Math.max(0.75, Math.min(2, window.devicePixelRatio || 1) * quality)
    const w = Math.max(1, Math.round(width * scale))
    const hh = Math.max(1, Math.round(height * scale))
    if (canvas.width !== w || canvas.height !== hh) {
      canvas.width = w
      canvas.height = hh
    }
    layout = computeLayout(width, height, insets(), boardSize())
    view.layout = layout
    view.scale = scale
    refreshLook()
    place(bubble, layout.bubble)
    place(tools, layout.buttons)
    placeToast()
    const i = insets()
    const wide = width - i.left - i.right > (height - i.top - i.bottom) * 1.08
    root.classList.toggle("wide", wide)
    root.classList.toggle("tight", bubble.clientHeight < 78)
    root.classList.toggle("short", height - i.top - i.bottom < 420)
    frameCard()
    draw()
  }

  const refreshLook = () => {
    view.theme = theme()
    view.dark = dark()
    view.looks = looks()
  }

  /** The backdrop for the screen now: banks on the pond, open water on the title. */
  const paintBack = (): HTMLCanvasElement => {
    const pond = onPond() && (match !== null || puzzle !== null)
    const t = theme()
    const key = `${canvas.width}x${canvas.height}:${pond ? layout.board.x + layout.board.y * 3 : "home"}:${layout.cell}:${seam.wearing("ponds")}:${dark()}`
    if (backdrop && key === backdropKey) return backdrop
    backdropKey = key
    const c = backdrop ?? document.createElement("canvas")
    c.width = canvas.width
    c.height = canvas.height
    const b = c.getContext("2d", { alpha: false })
    if (!b) return canvas
    b.scale(scale, scale)
    const { rival, mine, board, cell } = layout
    const l = layout
    const banks = !pond
      ? { top: 0, bottom: homeRects().bank, left: 0, right: 0 }
      : l.wide
        ? { top: 0, bottom: 0, left: Math.min(rival.x + rival.w, board.x - cell * 0.32), right: width - Math.max(mine.x, board.x + board.w + cell * 0.32) }
        : { top: Math.min(rival.y + rival.h, board.y - cell * 0.5), bottom: height - Math.max(mine.y, board.y + board.h + cell * 0.34), left: 0, right: 0 }
    paintBackdrop(b, width, height, t, banks, dark())
    if (pond) {
      open ??= document.createElement("canvas")
      open.width = c.width
      open.height = c.height
      const o = open.getContext("2d", { alpha: false })
      if (o) {
        o.scale(scale, scale)
        paintBackdrop(o, width, height, t, { top: 0, bottom: 0, left: 0, right: 0 }, dark())
      }
      const { rivalTray, mineTray } = l
      paintLog(b, rivalTray.x, rivalTray.y + rivalTray.h * 0.16, rivalTray.w, rivalTray.h * 0.84, dark())
      paintLog(b, mineTray.x, mineTray.y + mineTray.h * 0.16, mineTray.w, mineTray.h * 0.84, dark())
      if (l.wide) {
        reeds(b, l.rival.x + 8, height - 4, Math.min(150, height * 0.2), t, 0.02, 4)
        reeds(b, width - 14, l.mineTray.y + l.mineTray.h + Math.min(170, height * 0.26), Math.min(130, height * 0.17), t, 0.02, 3, -1)
      } else if (l.mine.h > 130) reeds(b, width - 16, l.buttons.y - 4, Math.min(90, l.mine.h * 0.42), t, 0.01, 3, -1)
    }
    backdrop = c
    return c
  }

  // ─── Quality: a slow device draws fewer pixels, then fewer drops ───────────

  let lastFrameAt = 0
  let frameTime = 1 / 60
  let slowFor = 0
  let fastFor = 0
  const govern = (now: number) => {
    const gap = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 0
    lastFrameAt = now
    if (gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    if (frameTime > 1 / 48) {
      slowFor += gap
      fastFor = 0
    } else if (frameTime < 1 / 56) {
      fastFor += gap
      slowFor = 0
    } else slowFor = fastFor = 0
    if (slowFor > 0.9) {
      slowFor = 0
      frameTime = 1 / 52
      if (fx.budget > 0.5) fx.budget -= 0.25
      else if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.25)
        resize()
      }
    } else if (fastFor > 6) {
      fastFor = 0
      if (quality < 1) {
        quality = Math.min(1, quality + 0.25)
        resize()
      } else if (fx.budget < 1) fx.budget = Math.min(1, fx.budget + 0.25)
    }
  }

  // ─── The rival on its bank ─────────────────────────────────────────────────

  let mood: Mood = "calm"
  let moodFor = 0
  let talking = 0
  let blinkAt = 2
  let faceT = 0
  let lookX = 0
  let lookY = 0.4
  const feel = (m: Mood, seconds: number) => {
    mood = m
    moodFor = seconds
  }
  const speak = (text: string, voice = true) => {
    if (lineEl.textContent === text) return
    lineEl.textContent = text
    lineEl.classList.remove("in")
    // A fresh line slides in; reading the width restarts the animation.
    void lineEl.offsetWidth
    lineEl.classList.add("in")
    talking = Math.min(1.5, 0.35 + text.length * 0.035)
    if (voice) sound.speak(captainId())
  }
  /** A line about what has just been: only what is so on the pond now. */
  const says = (m: Moment) => speak(m === "hello" ? talk.hello(captainId(), seam.save.games, match ? factsOf(match) : undefined) : talk.say(captainId(), m, match ? factsOf(match) : undefined))

  const updateFace = (dt: number) => {
    faceT += dt
    moodFor -= dt
    talking = Math.max(0, talking - dt)
    if (faceT > blinkAt + 0.14) blinkAt = faceT + 1.6 + dice.next() * 4
    const at = view.focus()
    const dx = (at.x - layout.captain.x) / (layout.captain.r * 4)
    const dy = (at.y - layout.captain.y) / (layout.captain.r * 4)
    const k = Math.min(1, dt * 7)
    lookX += (Math.max(-1, Math.min(1, dx)) - lookX) * k
    lookY += (Math.max(-1, Math.min(1, dy)) - lookY) * k
  }
  const drawFace = () => {
    const calm = arcade.settings.reducedMotion
    const c = layout.captain
    const base: Mood = thought && !view.busy && match?.turn === -1 && !match.over ? "think" : "calm"
    g.fillStyle = "rgba(10, 30, 20, 0.22)"
    g.beginPath()
    g.ellipse(c.x, c.y + c.r * 0.98, c.r * 0.84, c.r * 0.14, 0, 0, Math.PI * 2)
    g.fill()
    // Bowled over by a grand hop: back it goes, and up again, rocking.
    const k = calm ? 0 : topple
    g.save()
    if (k > 0) {
      const back = k > 1.2 ? (1.5 - k) / 0.3 : (k / 1.2) * Math.cos((1.2 - k) * 9)
      g.translate(c.x, c.y + c.r)
      g.rotate(-0.62 * back)
      g.translate(-c.x, -c.y - c.r)
    }
    drawCaptain(g, captainId(), c.x, c.y, c.r, {
      t: calm ? 0.6 : faceT,
      mood: moodFor > 0 ? mood : base,
      lookX,
      lookY,
      talk: talking > 0 && !calm ? Math.abs(Math.sin(faceT * 15)) : 0,
      blink: faceT > blinkAt ? 1 : 0,
    })
    g.restore()
  }

  // ─── Drawing the frame ─────────────────────────────────────────────────────

  /** Who Play leads to: looks out beside the frog on the title. */
  let waiting: BotId = "dabble"
  const homeRects = (): { name: Rect; stage: Rect; bank: number } => {
    const i = insets()
    const w = width - i.left - i.right
    const hh = height - i.top - i.bottom
    if (w > hh * 1.08) {
      const half = w * 0.52
      return { name: { x: i.left + w * 0.02, y: i.top + hh * 0.03, w: half - w * 0.03, h: hh * 0.27 }, stage: { x: i.left + w * 0.02, y: i.top + hh * 0.3, w: half - w * 0.03, h: hh * 0.66 }, bank: 0 }
    }
    const name = Math.min(170, Math.max(78, hh * 0.17))
    const foot = homeFoot(hh)
    return { name: { x: i.left + 8, y: i.top + hh * 0.012, w: w - 16, h: name }, stage: { x: i.left + 8, y: i.top + name + 34, w: w - 16, h: hh - name - foot - 40 }, bank: foot + i.bottom - 26 }
  }
  /** The height of the title's buttons, upright (see `.home` in style.css). */
  const homeFoot = (hh: number) => (hh >= 900 ? 330 : hh >= 700 ? 262 : 232)

  // ─── The camera: with a card up, the finished pond moves over and stays in sight ──

  type Shot = { x: number; y: number; s: number }
  const FULL: Shot = { x: 0, y: 0, s: 1 }
  let shot: Shot = FULL
  let shotAt = 0
  /** Where the pond goes to stand clear of the card: above it, or to its left. */
  const frameCard = () => {
    const el = screenEl.querySelector<HTMLElement>(".card, .moment-card")
    if (!el || (screen !== "result" && screen !== "moment")) return
    const i = insets()
    const wide = root.classList.contains("wide")
    // Its place in the layout, not where its entrance has got to.
    const left = el.offsetLeft
    const top = el.offsetTop - (screenEl.querySelector<HTMLElement>(".card-face")?.offsetTop ?? -52) * -1
    const { board: b, cell } = layout
    const box = { x: b.x - cell * 0.2, y: b.y - cell * 0.42, w: b.w + cell * 0.4, h: b.h + cell * 0.64 }
    const room = wide ? { x: i.left + 6, y: i.top + 4, w: left - i.left - 18, h: height - i.top - i.bottom - 8 } : { x: i.left + 4, y: i.top + 4, w: width - i.left - i.right - 8, h: top - i.top - 8 }
    const s = Math.max(0.3, Math.min(1, room.w / box.w, room.h / box.h))
    shot = { x: room.x + room.w / 2 - (box.x + box.w / 2) * s, y: room.y + room.h / 2 - (box.y + box.h / 2) * s, s }
  }
  const camera = (): Shot => {
    const k = shotAt * shotAt * (3 - 2 * shotAt)
    return { x: shot.x * k, y: shot.y * k, s: 1 + (shot.s - 1) * k }
  }
  const leaning = (): Shot => {
    const s2 = 1 + lean * 0.2
    return { x: leanAt.x * (1 - s2), y: leanAt.y * (1 - s2), s: s2 }
  }
  const moveCamera = (dt: number) => {
    if (screen === "result") shotAt = arcade.settings.reducedMotion ? 1 : Math.min(1, shotAt + dt / 0.34)
  }
  /** The banks, their logs and who sits there: all here in play, gone when a card has moved the pond aside. */
  const banksSeen = () => (screen === "play" ? 1 : screen === "end" ? 1 : (1 - shotAt) ** 2)
  /** Open water to every edge, and over it the banks for as long as they are in the picture. */
  const drawBack = (back: HTMLCanvasElement, c: Shot) => {
    const k = banksSeen()
    if (k < 1 && open) g.drawImage(open, 0, 0)
    if (k <= 0) return
    g.globalAlpha = k
    g.setTransform(c.s, 0, 0, c.s, c.x * scale, c.y * scale)
    g.drawImage(back, 0, 0)
    g.globalAlpha = 1
  }

  function draw(): void {
    const cam = onPond() ? (screen === "play" && lean > 0 ? leaning() : camera()) : FULL
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (!onPond() || (cam.s === 1 && cam.x === 0 && cam.y === 0)) g.drawImage(paintBack(), 0, 0)
    else drawBack(paintBack(), cam)
    g.setTransform(scale * cam.s, 0, 0, scale * cam.s, cam.x * scale, cam.y * scale)
    const t = theme()
    if (onPond() && (match || puzzle)) {
      view.draw(g)
      const k = banksSeen()
      if (k > 0) {
        g.globalAlpha = k
        view.drawDried(g)
        // The card shows a face of its own.
        if (screen !== "end") drawFace()
        g.globalAlpha = 1
      }
      fx.drawBits(g)
      fx.drawWords(g, width)
    } else {
      const r = homeRects()
      title.draw(g, r.name, r.stage, t, skinOf(seam.wearing("frogs")), seam.wearing("crowns"), waiting, scale)
      fx.drawBits(g)
    }
    g.setTransform(scale, 0, 0, scale, 0, 0)
    fx.drawAir(g, dark() && t.air === "motes" ? "fireflies" : t.air, t, width, height, dark())
  }

  // ─── Starting a game ───────────────────────────────────────────────────────

  const clearPlay = () => {
    brought = null
    seam.releaseRound()
    queue = []
    thought = null
    hinting = null
    ending = false
    match = null
    puzzle = null
    // The hand goes with the game it was in; the next one brings its own.
    taught = false
    fx.clear()
    shot = FULL
    shotAt = 0
    lean = topple = momentFor = 0
    momentIs = null
    view.active = false
    idle = 0
    moodFor = 0
  }

  const enterPond = () => {
    closeSheet()
    seam.dropOffer()
    screen = "play"
    guard.played()
    // The pond takes a move at once (it does not ask the guard); the lamp and the menu, not the second tap of "Next".
    guard.opened(performance.now())
    screenEl.replaceChildren()
    screenEl.hidden = true
    hud.hidden = false
    view.active = true
    resize()
    seam.beginRound()
    canvas.focus({ preventScroll: true })
  }

  const showMatch = () => {
    if (!match) return
    view.show(match.rules, match.board, { mine: match.hopped(1), theirs: match.hopped(-1) }, match.turn === 1 ? (match.log[match.log.length - 1] ?? null) : null)
  }

  /** A game just begun, with a number of its own; later ones have larger numbers. */
  const numbered = (m: Match): Match => {
    m.id = Date.now() * 1000 + dice.int(1000)
    return m
  }

  const beginMatch = (c: Extract<Current, { mode: "match" | "up" }>, m: Match, fresh: boolean) => {
    if (arcade.over) return
    clearPlay()
    current = c
    match = m
    enterPond()
    showMatch()
    const bot = c.mode === "match" ? c.bot : c.bend.bot
    nameEl.textContent = bot.name
    setChip(c.mode === "match" ? c.kind.name : `Bend ${c.bend.n}`)
    lineEl.textContent = ""
    // Where losing wins, the rule stays in the bubble when the note has gone.
    if (c.mode === "match" && m.rules.goal === "lose") speak(c.kind.rule)
    else says("hello")
    feel(fresh ? "happy" : "calm", 0.9)
    if (c.mode === "up" && fresh && seam.friendsAt(c.bend.n) > 0) say(c.bend.twist === "dash" ? NOTICES.fewer : NOTICES.friend, 3.4, c.bend.twist === "dash" ? "dash" : "crown")
    else if (c.mode === "up" && c.bend.twist !== "plain") say(c.bend.text, 3.4, TWIST_PICTURE[c.bend.twist] ?? null)
    else if (c.mode === "match" && c.kind.id !== "little" && c.kind.id !== "classic") say(c.kind.rule, 3.4, c.kind.id)
    if (c.mode === "match") seam.choose({ last: { kind: c.kind.id, bot: c.bot.id } })
    keep()
    refreshTools()
    if (m.over) finish()
    else turn()
  }

  const startMatch = (kind: Kind, bot: Bot) => {
    // The child begins the first games; after that the two take turns.
    const first: Side = seam.save.games < 3 || seam.save.games % 2 === 1 ? 1 : -1
    beginMatch({ mode: "match", kind, bot }, numbered(new Match(rulesOf(kind, seam.save.must), first)), true)
  }

  const startBend = (seed: number, n: number) => {
    const bend = bendAt(seed, n, seam.friendsAt(n))
    beginMatch({ mode: "up", seed, bend }, numbered(new Match(bend.rules, 1, bend.start)), true)
  }
  /** The furthest bend passed when this stretch of the river began. */
  let furthestBefore = 0
  /** Up the river again: at the first bend not yet passed. */
  const startRun = () => {
    furthestBefore = seam.save.up.best
    startBend((Date.now() % 1_000_000) + 1, seam.save.up.best + 1)
  }
  /** The very bend that was lost, once more: free, always. */
  const tryBend = (c: Extract<Current, { mode: "up" }>) => {
    furthestBefore = seam.save.up.best
    startBend(c.seed, c.bend.n)
  }

  const startPuzzle = (p: Puzzle, book: number | null, day: string | null) => {
    if (arcade.over) return
    clearPlay()
    current = { mode: "puzzle", puzzle: p, book, day }
    puzzle = new PuzzlePlay(p)
    lamp = new Lamp()
    enterPond()
    nameEl.textContent = day ? "Today" : `Puzzle ${(book ?? 0) + 1}`
    lineEl.textContent = ""
    speak(puzzleText(p))
    showPuzzle()
    refreshTools()
  }
  /** A frog for each move there is to win in, faded once it is made: the goal without a word. */
  const showMovesLeft = () => {
    if (!puzzle) return
    const { left, puzzle: p } = puzzle
    chipEl.replaceChildren(h("span", { class: "pips", label: left === 1 ? "1 move left" : `${left} moves left` }, ...Array.from({ length: p.n }, (_, i) => svg("rivals", 20, `ic pip${i < p.n - left ? " gone" : ""}`)), svg(p.kind === "topsy" ? "topsy" : "crown", 18, "ic goal")))
  }
  const puzzleText = (p: Puzzle) => (p.kind === "topsy" ? `Lose every frog in ${p.n} moves.` : p.n === 1 ? "Win in one move." : `Win in ${p.n} moves.`)
  const showPuzzle = () => {
    if (!puzzle) return
    const start = readBoard(puzzle.puzzle.board, puzzle.board.length) as Board
    const count = (b: Board, side: Side) => b.reduce((n, v) => n + (v * side > 0 ? 1 : 0), 0)
    view.show(puzzle.rules, puzzle.board, { mine: count(start, 1) - count(puzzle.board, 1), theirs: count(start, -1) - count(puzzle.board, -1) })
    showMovesLeft()
    giveMoves()
  }

  /** Put a saved game back. False if it no longer fits. */
  const resume = (r: Resume): boolean => {
    if (r.mode === "match") {
      const kind = kindOf(r.kind)
      const bot = botOf(r.bot)
      if (!kind || !bot) return false
      const m = Match.from(rulesOf(kind, r.game.e !== 1), r.game)
      if (!m || m.over) return false
      beginMatch({ mode: "match", kind, bot }, m, false)
      return true
    }
    furthestBefore = seam.save.up.best
    const bend = bendAt(r.seed, r.bend)
    const m = Match.from(bend.rules, r.game)
    if (!m || m.over) return false
    beginMatch({ mode: "up", seed: r.seed, bend }, m, false)
    return true
  }

  const keep = () => {
    if (!match || !current || match.over) return
    const game = match.toData()
    if (current.mode === "match") seam.keepResume({ mode: "match", kind: current.kind.id, bot: current.bot.id, game })
    else if (current.mode === "up") seam.keepResume({ mode: "up", seed: current.seed, bend: current.bend.n, game })
  }

  /** The game left part way against this rival here, or a new one. */
  const openMatch = (kind: Kind, bot: Bot) => {
    const left = leftAt(seam.save, flowerKey(kind.id, bot.id))
    if (!left || !resume(left)) startMatch(kind, bot)
  }
  const openRun = () => {
    const left = leftAt(seam.save, "up")
    if (!left || !resume(left)) startRun()
  }

  /** Nothing begins on a save that has not come: the last thing asked for waits, and the button shows it was heard. */
  let wanted: (() => void) | null = null
  const whenLoaded = (run: () => void) => {
    if (seam.isLoaded) {
      run()
      return
    }
    const first = wanted === null
    wanted = run
    screenEl.querySelector(".play")?.classList.add("waiting")
    if (!first) return
    void seam.whenLoaded().then(() => {
      const go = wanted
      wanted = null
      screenEl.querySelector(".play")?.classList.remove("waiting")
      if (screen === "home" && !arcade.over) go?.()
    })
  }

  const playNext = () => whenLoaded(() => {
    const r = seam.save.resume
    if (r && resume(r)) return
    if (r) seam.dropResume(resumeKey(r))
    const n = nextUp(seam.save)
    openMatch(n.kind, n.bot)
  })

  /** Off the pond. A game not over stays saved, and Continue brings it back. */
  const leave = (to: "home" | "rivals" | "puzzles") => {
    seam.endRound(0)
    seam.dropOffer()
    closeSheet()
    const was = current
    clearPlay()
    current = null
    hud.hidden = true
    if (to === "rivals") showRivals(was?.mode === "match" ? was.kind.id : undefined)
    else if (to === "puzzles") showPuzzles()
    else showHome()
  }

  // ─── Turns ─────────────────────────────────────────────────────────────────

  let idle = 0
  let taught = false

  const giveMoves = () => {
    const moves = match ? match.moves() : puzzle ? puzzle.moves() : []
    view.risky = riskOf(moves)
    view.gives = givesOf()
    idle = 0
    view.give(moves)
    refreshTools()
    if (match && !match.over && match.turn === 1) {
      if (match.seenBefore === 2) say(NOTICES.repeat, 3, "repeat")
      else if (match.quiet === QUIET_SAID || match.quiet === QUIET_SAID + 1) say(NOTICES.quiet, 3, "quiet")
    }
  }

  /** Where losing every frog wins: which landings give one away. */
  const givesOf = () => {
    const rules = match?.rules
    const board = match?.board
    if (!seam.save.look || !rules || !board || rules.goal !== "lose") return () => false
    return (m: Move) => givesAway(rules, board, m)
  }

  /** Which landings let the rival hop more than it gives back; looked up only when a frog is picked. */
  const riskOf = (moves: readonly Move[]) => {
    const rules = match?.rules
    const board = match?.board
    if (!seam.save.look || !rules || !board || rules.goal === "lose" || moves.length === 0) return () => false
    const known = new Map<Move, boolean>()
    return (m: Move) => {
      let r = known.get(m)
      if (r === undefined) {
        const after = play(rules, board, m)
        const replies = movesFor(rules, after, -1)
        r = false
        if (replies.some((x) => x.caps.length > 0)) {
          const count = (b: Board) => b.reduce((n, v) => n + Math.sign(v) * (Math.abs(v) === 2 ? 1.4 : 1), 0)
          const s = new Search(rules, after, -1, { depth: 3, nodes: 500, margin: 0 }).finish()
          // The rival's best line leaves the child down by most of a frog from here.
          r = (s.choice?.score ?? 0) + count(after) * 100 > 60
        }
        known.set(m, r)
      }
      return r
    }
  }

  function turn(): void {
    if (!match || match.over) return
    if (match.turn === 1) {
      giveMoves()
      return
    }
    const bot = current?.mode === "match" ? current.bot : current?.mode === "up" ? current.bend.bot : null
    if (!bot) return
    refreshTools()
    thoughtFor = 0
    thought = new Thought(bot, match.rules, match.board, -1, match.keys, ease(), current?.mode === "match" && dice.next() < forgetful(seam.save, current.kind, bot))
  }

  const think = (dt: number) => {
    if (!thought || !match || match.over || sheetOpen) return
    // The rival's beat starts when the child's frog has landed; it may reckon before that.
    if (!view.busy) thoughtFor += dt
    const until = performance.now() + SLICE
    let done = thought.search.done
    while (!done && performance.now() < until) done = thought.step(400)
    const bot = current?.mode === "match" ? current.bot : current?.mode === "up" ? current.bend.bot : null
    const lone = match.moves().length === 1
    if (!done || view.busy || thoughtFor < (bot?.pace ?? 0.5) * (lone ? 0.6 : 1)) return
    const { move } = thought.choose(dice)
    thought = null
    const m = match
    const crowned = crowns(m.rules, m.board, move)
    m.play(move)
    if (m.over) settleNow()
    view.animate(move, -1, crowned, () => {
      if (match !== m) return
      if (m.rules.goal === "lose" && move.caps.length > 0) {
        // The child's frog is off: the rival wishes it were one of its own.
        speak(turnedLine(m.frogs(1), "yours"))
        feel("wow", 1)
      } else if (move.caps.length > 0) {
        if (dice.next() < 0.6 || move.caps.length > 1) says("mine")
        feel("happy", 1)
      } else if (crowned) says("crownMe")
      if (m.over) finish()
      else {
        keep()
        turn()
      }
    })
    announce(-1, move, crowned)
  }

  function childMoves(m: Move): void {
    teachStop()
    hinting = null
    if (puzzle) {
      puzzleMove(m)
      return
    }
    if (!match) return
    const now = match
    const crowned = crowns(now.rules, now.board, m)
    now.play(m)
    if (now.over) settleNow()
    view.animate(
      m,
      1,
      crowned,
      () => {
        if (match !== now) return
        if (now.over) finish()
        else if (now.rules.goal === "lose" && m.caps.length > 0) {
          speak(turnedLine(now.frogs(-1), "mine"))
          feel("happy", 1)
        } else if (crowned && m.caps.length < 3) {
          says("crownYou")
          feel("wow", 1)
        } else if (m.caps.length > 1) {
          says("wow")
          feel("wow", 1.2)
        } else if (m.caps.length === 1 && dice.next() < 0.6) {
          says("nice")
          feel("oops", 0.9)
        } else if (m.caps.length === 1) feel("oops", 0.7)
      },
      view.doneHops,
    )
    announce(1, m, crowned)
    if (!now.over) {
      keep()
      turn()
    }
    refreshTools()
  }

  /** For a child who listens rather than looks. */
  const announce = (side: Side, m: Move, crowned: boolean) => {
    const name = side === 1 ? "You" : (nameEl.textContent ?? "Rival")
    spoken.textContent = m.caps.length > 0 ? `${name} hopped ${m.caps.length}${crowned ? ", crowned" : ""}` : crowned ? `${name}: crowned` : ""
    if (match?.rules.goal === "lose" && m.caps.length > 0) spoken.textContent += `. ${turnedLine(match.frogs(1), "yours")}`
  }

  // ─── The grand hop ─────────────────────────────────────────────────────────
  //
  // Three frogs or more in one turn, or a crown: the last hop hangs in the air
  // while the pond leans in, then a wave runs out from where it lands, every
  // pad dips, every frog of the child's leaps with it, the rival topples over,
  // and lotuses open on the pads it touched and stay for the rest of the game.

  /** 0 to 1: how far the pond has leaned in, and where. */
  let lean = 0
  let leanAt = { x: 0, y: 0 }
  let topple = 0
  let momentIs: "multihop" | "crowning" | null = null
  let momentFor = 0
  const grand = (pad: number, n: number) => {
    const at = view.padPoint(pad)
    view.wave(pad, n > 2 ? 1 : 0.75)
    view.bloom(pad, 0.1)
    topple = n > 2 ? 1.5 : 0
    if (n > 2) {
      sound.grand(n)
      for (const [i, k] of [1, 2.2, 3.6].entries()) fx.ring(at.x, at.y, layout.cell * k, "rgba(255, 255, 255, 0.95)", 0.8 + i * 0.25, 5 - i)
      fx.burst("star", at.x, at.y, layout.cell * 1.3, 26, ["#fff2a0", "#ffffff", "#ffd84a"])
    }
  }
  function crownedAt(side: Side, pad: number, by: number): void {
    if (side !== 1) return
    momentIs = "crowning"
    momentFor = 1.6
    if (by < 3) grand(pad, by)
  }
  /** How fast the pond goes: slower while the last of a grand hop is in the air. */
  const pace = (dt: number): number => {
    momentFor -= dt
    if (momentFor <= 0) momentIs = null
    topple = Math.max(0, topple - dt)
    const k = arcade.settings.reducedMotion || test.quick || screen !== "play" ? -1 : view.lastHop(3)
    if (k >= 0) leanAt = view.focus()
    lean += ((k >= 0 ? 1 : 0) - lean) * Math.min(1, dt * (k >= 0 ? 9 : 5))
    if (lean < 0.004) lean = 0
    return k > 0.12 && k < 0.8 ? 0.42 : 1
  }

  function hopped(side: Side, n: number, of: number, pad: number): void {
    // A run of hops is good news for the child who made it, and on a turned pond for the child it was made over.
    if (side !== (view.turned ? -1 : 1)) return
    if (of > 2) view.bloom(pad)
    if (n === of && n > 2) grand(pad, n)
    if (n < 2 || (n === 2 && of > 2)) return
    momentIs = "multihop"
    momentFor = 1.6
    const at = view.focus()
    const list = HOPS[Math.min(5, n) as 2 | 3 | 4 | 5]
    const big = Math.min(1.5, 0.9 + n * 0.12)
    fx.word(talk.deal(`hop${Math.min(5, n)}`, list), at.x, Math.max(layout.board.y + layout.cell, at.y - layout.cell * 1.1), Math.min(46, layout.cell * 0.62) * big, ["#ffffff", "#ffffff", "#fff2a0", "#ffd84a", "#ffb0d0", "#a8f4ff"][Math.min(5, n)] as string)
    fx.burst(n > 2 ? "star" : "petal", at.x, at.y, layout.cell, 6 + n * 5, [theme().bloom[0], theme().bloom[1], "#ffe24d"])
  }

  let blockedSaid = 0
  function touched(what: "frog" | "blocked" | "rival" | "water" | "pick"): void {
    idle = 0
    if (what !== "pick") teachStop()
    if (what === "blocked") {
      const must = (match ?? puzzle)?.rules.must === true
      const hop = view.moves.some((m) => m.caps.length > 0)
      // Said a few times, then left to the wiggle.
      if (must && hop && blockedSaid < 4) {
        blockedSaid += 1
        say(NOTICES.must, 2)
      }
    } else if (what === "rival" && moodFor <= 0) feel("wow", 0.5)
  }

  // ─── Teaching, hints, taking back ──────────────────────────────────────────

  const teachStop = () => {
    if (!taught) return
    taught = false
    view.teach(null)
  }

  /** The first game: a hand shows a good move whenever the child waits. Later, only a long wait makes a frog wave. */
  const teachLater = (dt: number) => {
    if (screen !== "play" || sheetOpen || view.busy || view.moves.length === 0 || ending) return
    // The lamp is showing something: the hand does not point elsewhere.
    if (view.lit || hinting) return
    idle += dt
    // New here, or new to a pond where losing wins: a hand shows how.
    const novice = match !== null && (!seam.seen(SEEN_TAUGHT) || (match.rules.goal === "lose" && !knowsTurned(seam.save)))
    if (!taught && novice && idle > (match && match.log.length < 2 ? 0.7 : 2.4)) {
      const m = goodMove(300)
      if (m) {
        taught = true
        view.teach(m)
      }
    } else if (!novice && idle > 9) {
      idle = 3
      view.nudge()
    }
  }

  const goodMove = (nodes: number): Move | null => (view.forked ? bestWay() : match ? (new Search(match.rules, match.board, 1, { depth: 8, nodes, margin: 0 }, undefined, match.keys).finish().choice?.move ?? null) : (puzzle?.hint() ?? null))

  /** The best of the ways on from a fork. */
  const bestWay = (): Move | null => {
    const same = (a: Move, b: Move) => a.from === b.from && a.path.length === b.path.length && a.path.every((p, i) => p === b.path[i])
    const { ways } = view
    if (puzzle) {
      const right = puzzle.hint()
      return ways.find((w) => right !== null && same(w, right)) ?? ways[0] ?? null
    }
    if (!match) return null
    const { roots } = new Search(match.rules, match.board, 1, { depth: 6, nodes: 3000, margin: 60_000 }, undefined, match.keys).finish()
    return roots.filter((x) => ways.some((w) => same(w, x.move))).sort((a, b) => b.score - a.score)[0]?.move ?? ways[0] ?? null
  }

  function askHint(): void {
    if (screen !== "play" || ending || view.moves.length === 0 || view.busy || hinting) return
    teachStop()
    idle = 0
    if (puzzle) {
      const m = view.forked ? bestWay() : puzzle.hint()
      if (!m) return
      // The frog first; the pad on a second ask, once in a puzzle.
      if (lamp.ask(view.forked) === "pad") view.hint(m)
      else view.point(m.from)
      sound.hint()
      return
    }
    if (!match || !hintReady(match, losing())) return
    if (view.forked) {
      // Part way through a hop: which of the ways on.
      const m = bestWay()
      if (!m || !spendHint(match, losing())) return
      view.hint(m)
      sound.hint()
      keep()
      refreshTools()
      return
    }
    hinting = hintFor(match, dice)
    refreshTools()
  }
  /** The rival here has been winning, and eases: the lamp has more in it too. */
  const losing = () => ease() > 0
  const ease = (): number => (current?.mode === "match" ? seam.easeOf(current.bot) : current?.mode === "up" ? seam.easeOfBend(current.bend.n) : 0)
  const thinkHint = () => {
    if (!hinting || !match) return
    // Nobody else is thinking now, so it may take more of the frame.
    const until = performance.now() + SLICE * 3
    let done = false
    while (!done && performance.now() < until) done = hinting.step(400)
    if (!done) return
    const { shown } = hinting
    hinting = null
    refreshTools()
    // The only move there is costs nothing.
    if (!shown || view.moves.length === 0 || view.forked || (!shown.free && !spendHint(match, losing()))) return
    if (shown.pad) view.hint(shown.move)
    else view.point(shown.move.from)
    sound.hint()
    keep()
    refreshTools()
  }

  function takeBack(): void {
    // The last move is made and written: there is nothing to take back.
    if (screen !== "play" || ending || brought) return
    if (view.forked) {
      // Only the hop half made goes back: the turn is still the child's.
      if (view.busy) view.finish()
      view.active = true
      if (match) showMatch()
      if (puzzle) showPuzzle()
      else giveMoves()
      sound.back()
      return
    }
    if (puzzle) {
      if (puzzle.left === puzzle.puzzle.n || view.busy) return
      puzzle = new PuzzlePlay(puzzle.puzzle)
      showPuzzle()
      sound.back()
      return
    }
    if (!match?.canTakeBack || match.over) return
    queue = []
    thought = null
    hinting = null
    match.takeBack()
    // The rival counted a frog that is on the pond again.
    if (match.rules.goal === "lose") speak(turnedLine(match.frogs(1), "yours"), false)
    view.active = true
    showMatch()
    sound.back()
    keep()
    turn()
  }

  function shake(): void {
    if (!match?.canShake || ending) return
    thought = null
    view.finish()
    match.shake()
    finish()
  }

  const refreshTools = () => {
    const live = screen === "play" && !ending
    undoBtn.disabled = !live || (view.forked ? false : match ? !match.canTakeBack : puzzle ? puzzle.left === puzzle.puzzle.n : true)
    const left = match ? hintsLeft(match, losing()) : 0
    hintBtn.disabled = !live || (match !== null && !hintReady(match, losing()))
    hintBtn.classList.toggle("thinking", hinting !== null)
    hintLeft.textContent = match ? String(left) : ""
    hintBtn.setAttribute("aria-label", match ? `Hint, ${left} left` : "Hint")
    shakeBtn.classList.toggle("off", !(match?.canShake && live))
    shakeBtn.disabled = !(match?.canShake && live)
  }

  /** A small picture that says it without words. */
  const pictureOf = (id: Picture, size: number, lost = false) => icon(size, (c, s) => drawPicture(c, id, s, skinOf(seam.wearing("frogs")), TOAD_SKINS[captainId()], lost), "picture")

  const setChip = (text: string) => {
    chipEl.textContent = text
  }

  // ─── A puzzle's moves ──────────────────────────────────────────────────────

  function puzzleMove(m: Move): void {
    const p = puzzle
    if (!p) return
    lamp.moved()
    const before = p.board
    const a = p.play(m)
    if (a.kind === "won" || (a.kind === "on" && (p.left === 0 || p.moves().length === 0))) settleNow()
    const crowned = crowns(p.rules, before, m)
    const after = play(p.rules, before, m)
    refreshTools()
    view.animate(
      m,
      1,
      crowned,
      () => {
        if (puzzle !== p) return
        const reply = a.kind === "won" ? null : a.reply
        const back = () => {
          if (puzzle !== p) return
          showPuzzle()
          sound.back()
        }
        if (a.kind === "won" && p.rules.goal !== "lose") {
          finish()
          return
        }
        if (!reply) {
          if (a.kind === "won") finish()
          else {
            away()
            later(1.1, back)
          }
          return
        }
        later(0.28, () => {
          if (puzzle !== p) return
          view.animate(reply, -1, crowns(p.rules, after, reply), () => {
            if (puzzle !== p) return
            if (a.kind === "away") {
              away()
              later(1.1, back)
            } else if (p.left === 0 || p.moves().length === 0) finish()
            else {
              showMovesLeft()
              giveMoves()
            }
          })
        })
      },
      view.doneHops,
    )
  }
  const away = () => {
    speak(talk.deal("away", AWAY))
    feel("think", 1.6)
  }

  // ─── The end of a game ─────────────────────────────────────────────────────

  /** When the last game ended, on the loop's clock. */
  let endedAt = 0
  type Card = { words: string; line: string; why: { text: string; picture: Picture; lost: boolean } | null; haul: Haul; answer: OfferAnswer | null; told?: string[] }
  let card: Card | null = null

  /** What a finished game or puzzle brought, written to the save. */
  const record = (): Haul | null => {
    if (!current) return null
    if (puzzle && current.mode === "puzzle") return seam.finishPuzzle(current.day ? { day: current.day } : { book: current.book ?? 0 }, puzzle.misses)
    if (!match?.over || current.mode === "puzzle") return null
    if (current.mode === "match") return seam.finishMatch(match, current.kind, current.bot)
    const haul = seam.finishBend(match, current.bend.n, current.bend.bot)
    // Between bends the next one is what is saved.
    if (match.over.winner !== -1) {
      const next = bendAt(current.seed, current.bend.n + 1, seam.friendsAt(current.bend.n + 1))
      seam.keepResume({ mode: "up", seed: current.seed, bend: next.n, game: numbered(new Match(next.rules, 1, next.start)).toData() })
    }
    return haul
  }

  /** Written already, while the last frog is in the air. */
  let brought: Haul | null = null
  /** The last move is made: it is saved now, whatever happens before the frog lands. */
  const settleNow = () => {
    seam.holdRound()
    brought = record()
  }

  function finish(): void {
    if (ending || !current) return
    if (arcade.over) return
    ending = true
    endedAt = clock
    closeSheet()
    thought = null
    hinting = null
    teachStop()
    view.give([])
    refreshTools()
    const haul = brought ?? record() ?? { bits: 0, newBits: 0, feats: [], items: [] }
    brought = null
    seam.releaseRound()
    if (puzzle && current.mode === "puzzle") {
      // "You saw it!" only of what the lamp did not show.
      card = { words: lamp.used ? talk.deal("solved with the lamp", SOLVED) : talk.deal("solved", [...SOLVED, ...SOLVED_ALONE]), line: talk.say(KEEPER, "wow"), why: null, haul, answer: null }
      view.sing(1)
      feel("happy", 9)
      sound.win()
    } else if (match?.over) {
      const w = match.over.winner
      const goal = match.rules.goal
      const bot = current.mode === "match" ? current.bot : current.mode === "up" ? current.bend.bot : null
      const why = { text: talk.deal(`why ${match.over.why} ${goal} ${w}`, reasonsFor(match.over, goal)).replace("@", bot?.name ?? ""), picture: reasonOf(match.over, goal), lost: w === -1 }
      card = { why, words: w === 1 ? talk.deal("won", WON) : w === -1 ? talk.deal("lost", LOST) : talk.deal("drew", DREW), line: talk.say(captainId(), w === 1 ? "lost" : w === -1 ? "won" : "draw", factsOf(match)), haul, answer: null }
      spoken.textContent = why.text
      const sing = () => {
        view.sing(w)
        feel(w === 1 ? "wow" : "happy", 9)
        if (w === 1) sound.win()
        else if (w === 0) sound.tie()
        else sound.lose()
      }
      // With frogs still on the pond, show first who cannot move and what is in the way.
      if (match.over.why === "stuck") {
        view.showStuck(match.turn)
        sound.stuck(match.turn)
        feel("wow", WHY)
        later(WHY, sing)
      } else sing()
    }
    if (!card) return
    const shown = card
    if (match) seam.see(SEEN_TAUGHT)
    speak(shown.line)
    if ((match?.over?.winner ?? 1) === 1) {
      const b = layout.board
      const c = [theme().bloom[0], theme().bloom[1], "#ffe24d", "#ffffff"]
      for (const [i, x] of [0.2, 0.8, 0.5].entries()) later(0.1 + i * 0.28, () => fx.burst(i === 2 ? "star" : "petal", b.x + b.w * x, b.y + b.h * 0.45, layout.cell * 1.3, 26, c))
    }
    seam.offerBud()
    later(SONG + (match?.over?.why === "stuck" ? WHY : 0), () => showCard(true))
  }

  // ─── Offers: a problem at a pause ──────────────────────────────────────────

  /** The offer shows only while it can be taken. The card keeps its place and is not drawn again. */
  function syncOffer(): void {
    const button = screenEl.querySelector<HTMLButtonElement>(".offer")
    if (!button) return
    const was = document.activeElement === button
    button.classList.toggle("off", !seam.canAsk)
    if (was && !seam.canAsk) screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  async function takeBud(): Promise<void> {
    const answer = await seam.ask("chest")
    if (!answer || arcade.over) {
      syncOffer()
      return
    }
    // Nothing happened: the card again, the bud still there while it can be taken.
    if (answer.outcome === "declined" || answer.outcome === "unavailable") {
      syncOffer()
      return
    }
    if (card) card.answer = answer
    refreshLook()
    showMoment(answer, () => showCard(false))
  }

  /** What a problem's answer meant, in the pond's own way: a second, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const good = answer.outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    const word = good ? "It opened!" : "The bud stays shut."
    const art = icon(132, (c, s) => {
      if (answer.kind === "chest" && answer.gift) paintItem(c, answer.gift, s / 2, s / 2, s * 0.4)
      else if (answer.kind === "chest") {
        c.save()
        c.translate(s / 2, s * 0.56)
        paintBud(c, s * 0.36)
        c.restore()
      } else drawFrog(c, skinOf(seam.wearing("frogs")), s / 2, s * 0.54, s * 0.36, { lookX: 0, lookY: 0, blink: 0, mood: good ? "glad" : "sleepy" }, { scale: 2 })
    }, "moment-art")
    let done = false
    const go = () => {
      if (done || arcade.over) return
      done = true
      then()
    }
    setScreen(
      "moment",
      h(
        "button",
        { class: `moment-card ${good ? "good" : "soft"}`, label: word, on: go },
        art,
        h("span", { class: "moment-word", text: word }),
        answer.gift ? h("span", { class: "moment-gift", text: answer.gift.name }) : null,
        answer.secondsAdded > 0 ? h("span", { class: "more-time", label: "More time" }, svg("clock", 20), h("span", { text: `+${clockText(answer.secondsAdded)}` })) : null,
      ),
    )
    later(MOMENT + (answer.gift ? 0.6 : 0), go)
  }

  function paintBud(c: CanvasRenderingContext2D, s: number): void {
    const [a, b] = theme().bloom
    for (const [x, tint] of [[-0.42, b], [0.42, b], [0, a]] as const) {
      c.fillStyle = tint
      c.beginPath()
      c.moveTo(x * s, s * 0.8)
      c.bezierCurveTo((x - 0.72) * s, s * 0.2, (x - 0.3) * s, -s * 0.7, x * s * 0.4, -s)
      c.bezierCurveTo((x + 0.3) * s, -s * 0.7, (x + 0.72) * s, s * 0.2, x * s, s * 0.8)
      c.fill()
    }
    c.fillStyle = "#3f9d63"
    c.beginPath()
    c.moveTo(-s * 0.74, s * 0.16)
    c.quadraticCurveTo(-s * 0.6, s * 0.96, 0, s * 0.96)
    c.quadraticCurveTo(s * 0.6, s * 0.96, s * 0.74, s * 0.16)
    c.quadraticCurveTo(s * 0.3, s * 0.4, 0, s * 0.86)
    c.quadraticCurveTo(-s * 0.3, s * 0.4, -s * 0.74, s * 0.16)
    c.fill()
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    guard.drawn(next, performance.now())
    screen = next
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    hud.hidden = next !== "play"
    // What was said of the pond stays with it.
    if (next !== "play") toast.classList.remove("on")
    // The pond comes back whole behind the last card; behind an answer it stays where it was.
    if (next === "end") {
      shot = FULL
      shotAt = 0
    } else if (next === "result") frameCard()
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  const close = () => h("button", { class: "tool close-x", label: "Close", on: () => showHome() }, svg("close"))
  const flowerCount = () => h("div", { class: "badge", label: "Flowers" }, svg("flower", 22), h("span", { text: format(flowers(seam.save)) }))
  const coin = () => h("span", { class: "coin", attrs: { "aria-hidden": "true" } })
  const flowerRow = (bits: number, size: number, cls = "") =>
    h("span", { class: `flowers ${cls}`, label: `${(bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1)} of 3 flowers` }, ...[1, 2, 4].map((b) => svg(bits & b ? "flower" : "flower-off", size, `ic flower${bits & b ? " on" : ""}`)))
  /** Pictures on this screen that breathe, blink and look about; drawn in turn, a few a frame. */
  let alive: { el: HTMLCanvasElement; draw: (t: number) => void }[] = []
  let aliveAt = 0
  let aliveNext = 0
  const lives = (size: number, paint: (c: CanvasRenderingContext2D, s: number, t: number) => void, cls: string) => {
    const l = living(size, paint, cls)
    alive.push(l)
    return l.el
  }
  const breathe = (dt: number) => {
    aliveAt += dt
    if (arcade.settings.reducedMotion || alive.length === 0) return
    alive = alive.filter((a) => a.el.isConnected)
    for (let i = 0; i < Math.min(4, alive.length); i++) {
      aliveNext = (aliveNext + 1) % alive.length
      alive[aliveNext]?.draw(aliveAt)
    }
  }
  /** Shut for a moment every few seconds, each to its own beat. */
  const blinks = (t: number, own: number) => ((t + own * 1.37) % (3.1 + own * 0.43) < 0.14 ? 1 : 0)
  const frogAlive = (c: CanvasRenderingContext2D, skin: Skin, x: number, y: number, size: number, t: number, crown: string | null = null) =>
    drawFrog(c, skin, x, y, size, { lookX: Math.sin(t * 0.6) * 0.8, lookY: Math.sin(t * 0.37) * 0.3, blink: blinks(t, 1), mood: t % 7 > 6.2 ? "croak" : "calm" }, { scale: 2, crown, stretch: 1 + Math.sin(t * 2.2) * 0.014, puff: t % 7 > 6.2 ? Math.abs(Math.sin(t * 13)) * 0.8 : 0 })
  const portrait = (id: BotId, size: number, m: Mood = "calm", known = true) =>
    icon(size, (c, s) => {
      if (known) drawCaptain(c, id, s / 2, s * 0.53, s * 0.45, { ...STILL, mood: m })
      else {
        // Not met yet: its shape in the mist.
        const mist = c.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.5)
        mist.addColorStop(0, dark() ? "rgba(178, 228, 226, 0.95)" : "rgba(255, 255, 255, 0.95)")
        mist.addColorStop(0.6, dark() ? "rgba(178, 228, 226, 0.7)" : "rgba(255, 255, 255, 0.6)")
        mist.addColorStop(1, "rgba(178, 228, 226, 0)")
        c.fillStyle = mist
        c.fillRect(0, 0, s, s)
        c.filter = "brightness(0)"
        c.globalAlpha = 0.72
        drawCaptain(c, id, s / 2, s * 0.53, s * 0.42, STILL)
        c.filter = "none"
        c.globalAlpha = 1
      }
    }, "portrait")

  function showHome(): void {
    hud.hidden = true
    refreshLook()
    const save = seam.save
    const r = save.resume
    const n = nextUp(seam.save)
    waiting = r?.mode === "match" ? r.bot : n.bot.id
    const sub = r ? (r.mode === "up" ? `Upstream, bend ${r.bend}` : `${botOf(r.bot)?.name ?? ""} · ${kindOf(r.kind)?.name ?? ""}`) : `${n.bot.name} · ${n.kind.name}`
    const done = save.daily.date === today()
    const tile = (cls: string, name: IconName, text: string, on: () => void, label = text, enabled = true) => h("button", { class: `tile ${cls}`, label, disabled: !enabled, on }, svg(name, 28), h("span", { class: "tile-text", text }))
    setScreen(
      "home",
      h("h1", { class: "spoken", label: "Hopcrown" }),
      h(
        "div",
        { class: "home-ui" },
        h("button", { class: "primary play", on: () => playNext() }, svg("play", 30), h("span", { class: "play-text" }, h("span", { class: "play-label", text: r ? "Continue" : "Play" }), h("span", { class: "play-sub", text: sub }))),
        h(
          "div",
          { class: "tiles" },
          tile("rivals", "rivals", "Rivals", () => whenLoaded(() => showRivals())),
          tile("river", "river", save.up.best > 0 ? `Bend ${save.up.best}` : "Upstream", () => whenLoaded(() => openRun()), save.up.best > 0 ? `Upstream. Furthest: bend ${save.up.best}` : "Upstream"),
          tile("puzzles", "puzzle", "Puzzles", () => whenLoaded(() => showPuzzles())),
          tile(`today${done ? " done" : ""}`, done ? "check" : "today", "Today", () => whenLoaded(() => startDaily()), done ? "Today's puzzle, solved" : "Today's puzzle"),
          tile("looks", "crown", "Looks", () => whenLoaded(() => showLooks())),
          tile("feats", "medal", "Feats", () => whenLoaded(() => showFeats())),
        ),
      ),
      h("div", { class: "home-badge" }, flowerCount()),
    )
    resize()
  }

  /** Touched before it was found: it opens as soon as it is. */
  let wantDaily = false
  const startDaily = () => {
    if (daily) startPuzzle(daily.puzzle, null, daily.date)
    else {
      wantDaily = true
      say("The owl is choosing one...", 6)
    }
  }

  // ─── Rivals ────────────────────────────────────────────────────────────────

  let shownKind: KindId = "classic"

  function showRivals(kindId?: KindId): void {
    const save = seam.save
    shownKind = kindId ?? save.last?.kind ?? shownKind
    const kind = kindOf(shownKind) as Kind
    const open = kindOpen(save, kind.id)
    const rivals = openRivals(save)
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...KINDS.map((k) => {
        const ok = kindOpen(save, k.id)
        return h(
          "button",
          {
            class: `tab${k === kind ? " on" : ""}${ok ? "" : " locked"}`,
            label: ok ? k.name : `${k.name}, opens after ${k.opens} wins or ${k.or} games`,
            on: () => {
              if (k.id === shownKind) return
              showRivals(k.id)
              screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
            },
            attrs: { role: "tab", "aria-selected": String(k === kind) },
          },
          svg(k.id, 26),
          ok ? null : svg("lock", 14, "ic tab-lock"),
        )
      }),
    )
    const cards = BOTS.map((b) => {
      const met = rivals.includes(b.id)
      const below = BOTS[botRank(b.id) - 1]
      return h(
        "button",
        { class: `rival${met && open ? "" : " locked"}${met ? "" : " unmet"}`, disabled: !met || !open, label: met ? `${b.name}. ${b.what}` : `Beat ${below?.name} to meet this rival`, on: () => openMatch(kind, b) },
        met
          ? lives(88, (c, s, t) => drawCaptain(c, b.id, s / 2, s * 0.53, s * 0.45, { ...STILL, t: t + botRank(b.id), lookX: Math.sin(t * 0.5 + botRank(b.id)) * 0.7, blink: blinks(t, botRank(b.id)) }), "portrait")
          : portrait(b.id, 88, "calm", met),
        h("span", { class: "rival-text" }, h("span", { class: "rival-name", text: met ? b.name : "?" }), h("span", { class: "rival-what", text: met ? b.what : `Beat ${below?.name}` }), met ? flowerRow(flowersOf(save, kind.id, b.id), 18) : null),
        met && open && leftAt(save, flowerKey(kind.id, b.id)) ? h("span", { class: "left", label: "A game waits" }, svg("play", 16)) : null,
      )
    })
    setScreen(
      "rivals",
      h("div", { class: "bar" }, h("div", { class: "bar-title", text: kind.name }), flowerCount(), h("button", { class: "tool gear", label: "How to play it", on: () => openRules() }, svg("gear")), close()),
      h("div", { class: "side" }, tabs, h("div", { class: "rule" }, pictureOf(kind.id, 40), h("span", { text: open ? kind.rule : `Opens after ${format(kind.opens)} wins or ${format(kind.or)} games.` }))),
      h("div", { class: "grid rivals-grid" }, ...cards),
    )
    screenEl.querySelector<HTMLButtonElement>(".rival:not(:disabled)")?.focus({ preventScroll: true })
  }

  const toggle = (label: string, note: string, key: "must" | "look") => {
    const b = h("button", { class: `switch${seam.save[key] ? " on" : ""}`, attrs: { role: "switch", "aria-checked": String(seam.save[key]) } }, h("span", { class: "switch-text" }, h("span", { class: "switch-label", text: label }), h("span", { class: "switch-note", text: note })), h("span", { class: "knob", attrs: { "aria-hidden": "true" } }))
    b.addEventListener("click", () => {
      const on = !seam.save[key]
      seam.choose({ [key]: on })
      b.classList.toggle("on", on)
      b.setAttribute("aria-checked", String(on))
      if (key === "look" && match) {
        view.risky = riskOf(view.moves)
        view.gives = givesOf()
      }
    })
    return b
  }
  const mustSwitch = () => toggle("Hops must be taken", "The classic rule", "must")
  const lookSwitch = () => toggle("Show risky pads", "Ripples where you could be hopped", "look")

  function openSheet(label: string, ...children: (HTMLElement | null)[]): void {
    sheetOpen = true
    guard.opened(performance.now())
    sheetEl.hidden = false
    sheetEl.replaceChildren(h("div", { class: "sheet-card", attrs: { role: "dialog", "aria-label": label } }, h("div", { class: "sheet-top" }, h("span", { class: "sheet-title", text: label }), h("button", { class: "tool close-x", label: "Close", on: () => closeSheet() }, svg("close"))), ...children))
    sheetEl.querySelector<HTMLButtonElement>("button.primary, .switch")?.focus({ preventScroll: true })
  }
  function closeSheet(): void {
    if (!sheetOpen) return
    sheetOpen = false
    sheetEl.hidden = true
    sheetEl.replaceChildren()
  }
  const openRules = () => openSheet("How to play", mustSwitch(), lookSwitch())
  function openMenu(): void {
    if (screen !== "play" || arcade.over || sheetOpen || ending) return
    view.cancel()
    openSheet(
      current?.mode === "puzzle" ? "Puzzle" : current?.mode === "up" ? "Upstream" : current?.mode === "match" ? current.kind.name : "",
      h("button", { class: "primary", on: () => closeSheet() }, svg("play", 22), h("span", { text: "Back to the pond" })),
      match ? lookSwitch() : null,
      h(
        "div",
        { class: "sheet-row" },
        current?.mode === "match" ? h("button", { class: "secondary", on: () => askAgain() }, svg("again", 22), h("span", { text: "Again" })) : null,
        current?.mode === "match" ? h("button", { class: "secondary", on: () => leave("rivals") }, svg("rivals", 22), h("span", { text: "Rivals" })) : null,
        current?.mode === "puzzle" ? h("button", { class: "secondary", on: () => leave("puzzles") }, svg("puzzle", 22), h("span", { text: "Puzzles" })) : null,
        h("button", { class: "secondary", on: () => leave("home") }, svg("home", 22), h("span", { text: "Home" })),
      ),
    )
  }
  sheetEl.addEventListener("click", (event) => {
    if (event.target === sheetEl) closeSheet()
  })

  /** A game with moves in it is not thrown away by one tap: asked once, and going on is the big button. */
  const askAgain = () => {
    if (!match?.canTakeBack) {
      again()
      return
    }
    openSheet(
      "Start over?",
      h("button", { class: "primary", on: () => closeSheet() }, svg("play", 22), h("span", { text: "Back to the pond" })),
      h("div", { class: "sheet-row" }, h("button", { class: "secondary over", on: () => again() }, svg("again", 22), h("span", { text: "Start over" }))),
    )
  }
  const again = () => {
    const c = current
    if (!c) return
    seam.endRound(0)
    if (c.mode === "match") startMatch(c.kind, c.bot)
    else if (c.mode === "up") tryBend(c)
    else startPuzzle(c.puzzle, c.book, c.day)
  }

  // ─── Puzzles ───────────────────────────────────────────────────────────────

  const BOOK_PUZZLES = BOOK.map((t) => readPuzzle(t) as Puzzle)
  let chapter = -1
  const solvedIn = (c: number) => seam.save.puz.filter((p) => Math.floor(p / CHAPTER_SIZE) === c).length
  /** A chapter opens when most of the one before it is solved. */
  const NEEDED = 5
  const chapterOpen = (c: number) => c === 0 || solvedIn(c - 1) >= NEEDED || solvedIn(c) > 0

  const thumbs = new Map<string, HTMLCanvasElement>()
  /** A puzzle's board, small. */
  const thumbnail = (p: Puzzle): HTMLCanvasElement => {
    const key = `${p.board}${seam.wearing("frogs")}${seam.wearing("ponds")}${dark()}`
    const c = icon(150, (c2, s) => {
      const known = thumbs.get(key)
      if (known) {
        c2.drawImage(known, 0, 0, s, s)
        return
      }
      const size = (kindOf(p.kind) as Kind).rules.size
      const rocks = (kindOf(p.kind) as Kind).rules.rocks
      const cell = s / (size + 0.5)
      const t = theme()
      const skin = skinOf(seam.wearing("frogs"))
      const pad = paintPad(cell * 0.64, t, 2.2, false, 2)
      const box = cell * 0.64 * 2.3
      const at = (i: number): [number, number] => {
        const y = Math.floor(i / (size / 2))
        const x = (i % (size / 2)) * 2 + (y % 2 === 0 ? 1 : 0)
        return [(x + 0.75) * cell, (y + 0.75) * cell]
      }
      for (let i = 0; i < p.board.length; i++) {
        const [x, y] = at(i)
        if (rocks.includes(i)) {
          c2.fillStyle = t.rock[1]
          c2.beginPath()
          c2.arc(x, y, cell * 0.5, 0, Math.PI * 2)
          c2.fill()
        } else c2.drawImage(pad, x - box / 2, y - box / 2, box, box)
      }
      for (let i = 0; i < p.board.length; i++) {
        const v = p.board[i] as string
        if (v === ".") continue
        const [x, y] = at(i)
        const mine = v === "m" || v === "M"
        drawFrog(c2, mine ? skin : TOAD_SKINS[KEEPER], x, y, cell * 0.6, CALM, { scale: 2, crown: v === "M" || v === "R" ? "gold" : null })
      }
    }, "thumb")
    if (!thumbs.has(key)) {
      if (thumbs.size > 40) thumbs.clear()
      const copy = document.createElement("canvas")
      copy.width = c.width
      copy.height = c.height
      copy.getContext("2d")?.drawImage(c, 0, 0)
      thumbs.set(key, copy)
    }
    return c
  }

  const stepper = (name: string, note: string, prev: (() => void) | null, next: (() => void) | null) =>
    h(
      "div",
      { class: "bar stepper" },
      h("button", { class: "tool prev", label: "Previous", disabled: !prev, on: () => prev?.() }, svg("left")),
      h("div", { class: "bar-title" }, h("span", { class: "title-name", text: name }), h("span", { class: "title-note", text: note })),
      h("button", { class: "tool next-page", label: "Next", disabled: !next, on: () => next?.() }, svg("right")),
      close(),
    )

  function showPuzzles(at?: number): void {
    const save = seam.save
    if (at !== undefined) chapter = at
    if (chapter < 0) {
      chapter = CHAPTERS.findIndex((_, i) => chapterOpen(i) && solvedIn(i) < CHAPTER_SIZE)
      if (chapter < 0) chapter = 0
    }
    const c = chapter
    const open = chapterOpen(c)
    const cards = Array.from({ length: CHAPTER_SIZE }, (_, i) => {
      const n = c * CHAPTER_SIZE + i
      const p = BOOK_PUZZLES[n] as Puzzle
      const solved = save.puz.includes(n)
      return h(
        "button",
        { class: `puzzle${solved ? " solved" : ""}`, disabled: !open, label: `Puzzle ${n + 1}. ${puzzleText(p)}${solved ? " Solved." : ""}`, on: () => startPuzzle(p, n, null) },
        thumbnail(p),
        h("span", { class: "puzzle-foot" }, h("span", { class: "puzzle-n", text: String(n + 1) }), solved ? svg("flower", 20) : h("span", { class: "puzzle-moves", text: p.n === 1 ? "1 move" : `${p.n} moves` })),
      )
    })
    const turnTo = (to: number) => () => {
      showPuzzles(to)
      screenEl.querySelector<HTMLButtonElement>(to > c ? ".next-page:not(:disabled), .prev" : ".prev:not(:disabled), .next-page")?.focus({ preventScroll: true })
    }
    setScreen(
      "puzzles",
      stepper(CHAPTERS[c]?.name ?? "", open ? `${solvedIn(c)} of ${CHAPTER_SIZE} solved` : `Solve ${NEEDED} in ${CHAPTERS[c - 1]?.name}`, c > 0 ? turnTo(c - 1) : null, c < CHAPTERS.length - 1 ? turnTo(c + 1) : null),
      h("div", { class: `grid puzzles-grid${open ? "" : " shut"}` }, ...cards),
    )
    if (at === undefined) screenEl.querySelector<HTMLButtonElement>(".puzzle:not(.solved):not(:disabled)")?.focus({ preventScroll: true })
  }

  // ─── Feats ─────────────────────────────────────────────────────────────────

  let featPage = 0
  function showFeats(at = 0): void {
    featPage = at
    const pages = Math.ceil(FEATS.length / 8)
    const have = seam.save.feats
    const turnTo = (to: number) => () => {
      showFeats(to)
      screenEl.querySelector<HTMLButtonElement>(to > at ? ".next-page:not(:disabled), .prev" : ".prev:not(:disabled), .next-page")?.focus({ preventScroll: true })
    }
    setScreen(
      "feats",
      stepper("Feats", `${have.length} of ${FEATS.length}`, at > 0 ? turnTo(at - 1) : null, at < pages - 1 ? turnTo(at + 1) : null),
      h(
        "div",
        { class: "grid feats-grid" },
        ...FEATS.slice(at * 8, at * 8 + 8).map((f) => {
          const done = have.includes(f.id)
          return h("div", { class: `feat${done ? " done" : ""}` }, h("span", { class: "medal" }, svg(FEAT_ICONS[f.id], 26)), h("span", { class: "feat-text" }, h("span", { class: "feat-name", text: f.name }), h("span", { class: "feat-how", text: f.how })))
        }),
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── Looks ─────────────────────────────────────────────────────────────────

  let shelf: Shelf = "frogs"
  let eyed: Item | null = null
  const SHELF_NAMES: Record<Shelf, string> = { frogs: "Frogs", ponds: "Ponds", crowns: "Crowns" }

  function paintItem(c: CanvasRenderingContext2D, item: Item, cx: number, cy: number, r: number): void {
    if (item.shelf === "frogs") {
      drawFrog(c, skinOf(item.id), cx, cy + r * 0.1, r * 0.98, CALM, { scale: 2 })
      return
    }
    if (item.shelf === "crowns") {
      drawCrown(c, item.id, cx, cy + r * 0.24, r * 0.82)
      return
    }
    const t = themeOf(item.id, dark())
    c.save()
    c.beginPath()
    c.arc(cx, cy, r, 0, Math.PI * 2)
    c.clip()
    c.translate(cx - r, cy - r)
    paintBackdrop(c, r * 2, r * 2, t, { top: r * 0.42, bottom: 0, left: 0, right: 0 }, dark(), 3)
    const pad = paintPad(r * 0.5, t, 2.2, true, 2)
    c.drawImage(pad, r * 0.16, r * 0.62, r * 1.15, r * 1.15)
    const pad2 = paintPad(r * 0.36, t, 5.2, false, 2)
    c.drawImage(pad2, r * 1.1, r * 1.02, r * 0.83, r * 0.83)
    c.restore()
    c.strokeStyle = "rgba(255, 255, 255, 0.55)"
    c.lineWidth = r * 0.06
    c.beginPath()
    c.arc(cx, cy, r * 0.97, 0, Math.PI * 2)
    c.stroke()
  }

  /** The look being looked at, on a frog that is alive: itself, the pond it sits on, or what it wears. */
  function paintHero(c: CanvasRenderingContext2D, item: Item, s: number, t: number): void {
    const mine = skinOf(seam.wearing("frogs"))
    if (item.shelf === "frogs") frogAlive(c, skinOf(item.id), s / 2, s * 0.54, s * 0.41, t)
    else if (item.shelf === "crowns") frogAlive(c, mine, s / 2, s * 0.62, s * 0.36, t, item.id)
    else {
      paintItem(c, item, s / 2, s / 2, s * 0.42)
      frogAlive(c, mine, s * 0.42, s * 0.6, s * 0.15, t)
    }
  }

  const EARN_ICON: Record<string, IconName> = { games: "classic", flowers: "flower", wins: "rivals", puzzles: "puzzle", days: "today", bends: "river", feats: "medal", beat: "lock" }
  /** What is missing, with how far it has come: "63 of 294 games played". */
  const earnText = (earn: Exclude<Earn, null>, have: number | null = null): string => {
    if (earn.by === "beat") return `Beat ${botOf(earn.bot)?.name}`
    const n = have === null ? format(earn.n) : `${format(have)} of ${format(earn.n)}`
    if (earn.by === "bends" && have !== null) return `${n} bends upstream`
    const way = { flowers: `${n} flowers`, wins: `${n} wins`, games: `${n} games played`, puzzles: `${n} puzzles`, days: `${n} daily puzzles`, bends: `Bend ${n} upstream`, feats: `${n} feats` }[earn.by]
    return earn.or ? `${way}, or ${have === null ? format(earn.or) : `${format(Math.min(earn.or, seam.save.games))} of ${format(earn.or)}`} games` : way
  }

  function showLooks(): void {
    const items = seam.shop(shelf)
    const wearing = seam.wearing(shelf)
    const on = items.find((e) => e.item.id === (eyed?.shelf === shelf ? eyed.id : wearing)) ?? items[0]
    if (!on) return
    const { item } = on
    const balance = arcade.wallet.balance
    const step = item.earn && !on.have ? progress(seam.save, item.earn) : null
    const hero = h(
      "div",
      { class: "look-hero" },
      lives(200, (c, s, t) => paintHero(c, item, s, t), `look-art${on.have ? "" : " far"}`),
      h(
        "div",
        { class: "look-words" },
        h("div", { class: "look-name", text: item.name }),
        on.have
          ? h("div", { class: "look-fact", text: item.fact ?? (item.shelf === "crowns" ? "Your frogs wear it when they cross." : "Where your next game is played.") })
          : h("div", { class: "look-earn" }, h("div", { class: "earn-text", text: item.earn ? earnText(item.earn, item.earn.by === "beat" ? null : firstWay(seam.save, item.earn)[0]) : "" }), step && step[1] > 1 ? h("div", { class: "meter", label: `${step[0]} of ${step[1]}` }, h("span", { attrs: { style: `width:${Math.round((step[0] / step[1]) * 100)}%` } })) : null),
        on.action === "buy" && on.price !== null ? h("button", { class: "buy", label: `Buy for ${format(on.price)} points`, on: () => void buy(item) }, coin(), h("span", { text: format(on.price) })) : null,
      ),
    )
    setScreen(
      "looks",
      h(
        "div",
        { class: "bar" },
        h(
          "div",
          { class: "tabs", attrs: { role: "tablist" } },
          ...SHELVES.map((s) =>
            h(
              "button",
              {
                class: `tab${s === shelf ? " on" : ""}`,
                on: () => {
                  if (s === shelf) return
                  shelf = s
                  eyed = null
                  showLooks()
                  screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
                },
                attrs: { role: "tab", "aria-selected": String(s === shelf) },
              },
              h("span", { text: SHELF_NAMES[s] }),
            ),
          ),
        ),
        balance === null ? null : h("div", { class: "badge points", label: "Points" }, coin(), h("span", { text: format(balance) })),
        close(),
      ),
      hero,
      h(
        "div",
        { class: `grid looks-grid ${shelf}` },
        ...items.map((e) =>
          h(
            "button",
            {
              class: `look${e.item.id === wearing ? " on" : ""}${e.item === item ? " eyed" : ""}${e.have ? "" : " far"}`,
              label: `${e.item.name}${e.have ? (e.item.id === wearing ? ", worn" : "") : e.item.earn ? `, ${earnText(e.item.earn)}` : ""}`,
              on: () => {
                eyed = e.item
                if (e.have) seam.wear(e.item.shelf, e.item.id)
                refreshLook()
                if (e.have && e.item.shelf === "frogs") sound.chorus(1)
                showLooks()
                screenEl.querySelector<HTMLButtonElement>(".look.eyed")?.focus({ preventScroll: true })
              },
            },
            icon(64, (c, s) => paintItem(c, e.item, s / 2, s / 2, s * 0.42), "look-pic"),
            e.item.id === wearing ? svg("check", 18, "ic worn") : e.have ? null : svg(EARN_ICON[e.item.earn?.by ?? "beat"] as IconName, 16, "ic need"),
          ),
        ),
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  const buy = async (item: Item) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") sound.good()
    else if (answer !== null && answer !== "declined") console.warn(`[hopcrown] the host did not sell ${item.id} (${answer})`)
    refreshLook()
    if (screen === "looks") showLooks()
    await seam.settled()
    if (screen === "looks") showLooks()
  }

  // ─── Cards ─────────────────────────────────────────────────────────────────

  /** What is new, from the list the save keeps: a pond or a rival that has come first. Told once a card has it on. */
  const NEW = (told: readonly string[], answer: OfferAnswer | null) => {
    const tag = (label: string, name: string, art: HTMLElement, cls = "") => h("span", { class: `new ${cls}`, label: `${label}: ${name}` }, art, h("span", { class: "new-words" }, cls === "opened" ? h("span", { class: "new-what", text: label }) : null, h("span", { text: name })))
    const look = (i: Item) => tag("New", i.name, icon(44, (c, s) => paintItem(c, i, s / 2, s / 2, s * 0.42), "new-art"))
    const list = told.map((key) => {
      const [what, ...rest] = key.split(":")
      const id = rest.join(":")
      const kind = kindOf(id)
      const bot = botOf(id)
      const item = ITEMS.find((i) => itemKey(i) === id)
      const feat = FEATS.find((f) => f.id === id)
      if (what === "pond" && kind) return tag("New pond", kind.name, pictureOf(kind.id, 38), "opened")
      if (what === "rival" && bot) return tag("New rival", bot.name, icon(44, (c, s) => drawCaptain(c, bot.id, s / 2, s * 0.53, s * 0.45, { ...STILL, mood: "happy" }), "new-art"), "opened")
      if (what === "look" && item) return look(item)
      if (what === "feat" && feat) return tag("Feat", feat.name, h("span", { class: "medal" }, svg(FEAT_ICONS[feat.id], 20)), "feat-new")
      return null
    })
    if (answer?.gift) list.unshift(look(answer.gift))
    return list.length > 0 ? h("div", { class: "news" }, ...list) : null
  }

  function showCard(fresh: boolean): void {
    const shown = card
    const c = current
    if (!shown || !c || arcade.over) return
    ending = false
    queue = []
    const still = !fresh || arcade.settings.reducedMotion
    const offer = seam.pending === "chest" ? markOffer(h("button", { class: `offer${seam.canAsk ? "" : " off"}`, on: () => void takeBud() }, svg("bud", 30), h("span", { text: "Open the bud" }))) : null
    // The same card drawn again (after a problem) tells the same things.
    shown.told ??= seam.news(shown.answer?.gift ? 1 : 2)
    seam.shown(shown.told)
    const news = NEW(shown.told, shown.answer)
    const icons = (...list: (HTMLElement | null)[]) => h("div", { class: "actions" }, ...list)
    const roundBtn = (name: IconName, label: string, on: () => void) => h("button", { class: "secondary round", label, on }, svg(name, 24))
    const main = (text: string, name: IconName, on: () => void) => h("button", { class: "primary", on }, h("span", { text }), svg(name, 22))
    let body: (HTMLElement | null)[] = []
    if (c.mode === "match" && match) {
      const w = match.over?.winner
      const n = nextUp(seam.save)
      const other = n.bot !== c.bot || n.kind !== c.kind
      body = [
        w === 1 ? flowerRow(shown.haul.bits, 50, `big${still ? " still" : ""}`) : null,
        w === 1 ? h("div", { class: "wants" }, h("span", { text: "Win" }), h("span", { text: c.kind.rules.goal === "lose" ? `They keep ${c.kind.keep}` : `Keep ${c.kind.keep}` }), h("span", { text: "No help" })) : null,
        news,
        icons(
          roundBtn("rivals", "Rivals", () => leave("rivals")),
          other ? roundBtn("again", "Again", () => startMatch(c.kind, c.bot)) : null,
          // After two games lost to one rival, Play goes on to somebody else (tour.ts).
          other ? main("Next", "next", () => openMatch(n.kind, n.bot)) : main("Again", "again", () => startMatch(c.kind, c.bot)),
        ),
        offer,
      ]
    } else if (c.mode === "up" && match) {
      if (match.over?.winner === -1) {
        const { best } = seam.save.up
        if (fresh) seam.finishRun(c.bend.n - 1)
        body = [
          h("div", { class: "big-n", text: `Bend ${c.bend.n}` }),
          h("div", { class: "furthest", text: best > furthestBefore ? "The furthest you have been!" : best > 0 ? `Furthest passed: bend ${best}` : "The river goes on and on." }),
          news,
          icons(roundBtn("home", "Home", () => leave("home")), main("Again", "again", () => tryBend(c))),
          offer,
        ]
      } else {
        const next = bendAt(c.seed, c.bend.n + 1)
        body = [
          h("div", { class: "big-n", text: `Bend ${c.bend.n} passed` }),
          h("div", { class: "coming" }, portrait(next.bot.id, 52), h("span", { text: `Next: ${next.bot.name}. ${next.text}.` })),
          news,
          icons(
            roundBtn("home", "Home", () => leave("home")),
            main("Next bend", "next", () => startBend(c.seed, c.bend.n + 1)),
          ),
          offer,
        ]
      }
    } else if (c.mode === "puzzle") {
      const n = c.book === null ? -1 : BOOK_PUZZLES.findIndex((_, i) => i > (c.book ?? 0) && !seam.save.puz.includes(i) && chapterOpen(Math.floor(i / CHAPTER_SIZE)))
      const streak = seam.save.daily.streak
      body = [
        c.day ? h("div", { class: "big-n", text: streak > 1 ? `${format(streak)} days in a row` : "Today's puzzle" }) : h("div", { class: "big-n", text: `Puzzle ${(c.book ?? 0) + 1}` }),
        news,
        icons(
          roundBtn(c.day ? "home" : "puzzle", c.day ? "Home" : "Puzzles", () => leave(c.day ? "home" : "puzzles")),
          n >= 0 ? main("Next", "next", () => startPuzzle(BOOK_PUZZLES[n] as Puzzle, n, null)) : main(c.day ? "Puzzles" : "Home", "next", () => leave(c.day ? "puzzles" : "home")),
        ),
        offer,
      ]
    }
    const w = match?.over?.winner ?? 1
    setScreen("result", h("div", { class: `card${still ? " still" : ""}` }, h("div", { class: "card-face" }, portrait(captainId(), 96, w === 1 ? (c.mode === "puzzle" ? "happy" : "wow") : "happy")), h("div", { class: "card-words", text: shown.words }), shown.why ? h("div", { class: "why" }, pictureOf(shown.why.picture, 60, shown.why.lost), h("span", { text: shown.why.text })) : null, h("div", { class: `card-line${shown.why ? " said" : ""}`, text: `“${shown.line}”` }), ...body))
    if (fresh && w === 1 && c.mode === "match") for (const [i, b] of [1, 2, 4].entries()) if (shown.haul.bits & b) later(0.2 + i * 0.2, () => sound.flower(i))
  }

  function showEnd(): void {
    closeSheet()
    const v = seam.visit
    const row = (name: IconName, label: string, value: number) => (value > 0 ? h("div", { class: "end-row" }, svg(name, 24), h("span", { class: "end-label", text: label }), h("strong", { text: format(value) })) : null)
    const r = seam.save.resume
    const saved = r !== null
    const bot = r?.mode === "match" ? (botOf(r.bot) as Bot) : r?.mode === "up" ? bendAt(r.seed, r.bend).bot : nextUp(seam.save).bot
    setScreen(
      "end",
      h(
        "div",
        { class: "card still end-card" },
        h("div", { class: "card-face" }, portrait(bot.id, 96, "happy")),
        h("div", { class: "card-words", text: "Time’s up!" }),
        h("div", { class: "end-rows" }, row("rivals", "Games won", v.wins), row("flower", "New flowers", v.flowers), row("puzzle", "Puzzles solved", v.puzzles), row("river", "Bend reached", v.bends)),
        h("div", { class: "card-line", text: saved ? "Your game waits for you." : `${bot.name} waits for you.` }),
      ),
    )
  }

  // ─── A word over everything ────────────────────────────────────────────────

  let toastFor = 0
  /**
   * In play a notice never lies over the pond, where a frog may be, nor over a button: it
   * is where the rival speaks. Elsewhere, over the middle.
   */
  function placeToast(): void {
    const beside = screen === "play"
    toast.classList.toggle("beside", beside)
    for (const p of ["left", "top", "width", "height"] as const) toast.style[p] = ""
    if (beside) place(toast, layout.bubble)
    else {
      const b = layout.board
      toast.style.left = `${b.x + b.w / 2}px`
      toast.style.top = `${b.y + b.h / 2}px`
    }
  }
  const say = (text: string, seconds = 2.6, picture: Picture | null = null) => {
    toast.replaceChildren(...(picture ? [pictureOf(picture, 44)] : []), h("span", { text }))
    toast.classList.add("on")
    toastFor = seconds
    placeToast()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  canvas.addEventListener("pointerdown", (event) => {
    if (arcade.over || arcade.paused) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    if (screen === "home") {
      if (!guard.takes(performance.now())) return
      title.poke()
      playNext()
      return
    }
    if (screen !== "play" || sheetOpen) return
    // The song is over when the child says so.
    if (ending) {
      // A tap meant for the pond does not hide how it ended.
      if (mayEnd()) showCard(true)
      return
    }
    const r = canvas.getBoundingClientRect()
    if (view.down(event.pointerId, event.clientX - r.left, event.clientY - r.top)) canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener("pointermove", (event) => {
    if (screen !== "play" || arcade.paused) return
    const r = canvas.getBoundingClientRect()
    view.move(event.pointerId, event.clientX - r.left, event.clientY - r.top)
  })
  canvas.addEventListener("pointerup", (event) => view.up(event.pointerId))
  canvas.addEventListener("pointercancel", () => view.cancel())

  window.addEventListener("keydown", (event) => {
    if (arcade.over || arcade.paused || event.metaKey || event.ctrlKey || event.altKey) return
    const onButton = event.target instanceof HTMLButtonElement
    const go = event.key === " " || event.key === "Enter"
    // One press, one act: only the arrows go on while they are held.
    if (event.repeat && !event.key.startsWith("Arrow")) {
      event.preventDefault()
      return
    }
    if (event.key === "Escape") {
      if (sheetOpen) closeSheet()
      else if (screen === "play") {
        if (!view.key(event)) openMenu()
      } else if (screen === "rivals" || screen === "puzzles" || screen === "looks" || screen === "feats") showHome()
      return
    }
    if (sheetOpen) return
    if (screen === "play") {
      if (onButton && go) return
      if (ending && go) {
        event.preventDefault()
        if (mayEnd()) showCard(true)
      } else if (!ending && view.key(event)) {
        event.preventDefault()
        idle = 0
        teachStop()
        canvas.focus({ preventScroll: true })
      } else if (event.key === "h" || event.key === "H") askHint()
      else if (event.key === "z" || event.key === "Z" || event.key === "Backspace") takeBack()
      return
    }
    if (event.key.startsWith("Arrow")) {
      if (walk(event.key)) event.preventDefault()
      return
    }
    if (go && !onButton) {
      const primary = screenEl.querySelector<HTMLButtonElement>("button.primary, .moment-card")
      if (primary) {
        event.preventDefault()
        if (guard.takes(performance.now())) press(primary)
      }
    }
  })

  /** Arrows walk between buttons on every screen, to the nearest that way. */
  const walk = (key: string): boolean => {
    const here = document.activeElement
    const list = [...screenEl.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")]
    if (!(here instanceof HTMLButtonElement) || !list.includes(here)) {
      list[0]?.focus({ preventScroll: true })
      return list.length > 0
    }
    const a = here.getBoundingClientRect()
    const ax = a.left + a.width / 2
    const ay = a.top + a.height / 2
    let best: HTMLButtonElement | null = null
    let near = Number.POSITIVE_INFINITY
    for (const b of list) {
      if (b === here) continue
      const r = b.getBoundingClientRect()
      const dx = r.left + r.width / 2 - ax
      const dy = r.top + r.height / 2 - ay
      const [on, off] = key === "ArrowLeft" ? [-dx, dy] : key === "ArrowRight" ? [dx, dy] : key === "ArrowUp" ? [-dy, dx] : [dy, dx]
      if (on < 6) continue
      const d = on + Math.abs(off) * 2.2
      if (d < near) {
        near = d
        best = b
      }
    }
    best?.focus({ preventScroll: true })
    return true
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  // The checks' pilot (tools/layout.ts, tools/tour.ts): plays for a script, as a careful or a careless child, or loses on purpose.
  type Pilot = "careful" | "careless" | "lose" | null
  type Test = { pilot?: Pilot; quick?: boolean; relayout?: () => void; state?: () => unknown; run?: (seed: number, bend: number) => void; play?: (kind: KindId, bot: BotId) => void; set?: (board: string, kind: KindId, bot: BotId) => void; feats?: number; heard?: () => string[]; pad?: (i: number) => { x: number; y: number }; moves?: () => readonly Move[]; pads?: () => number; lit?: () => unknown; hand?: () => boolean; say?: (text: string, picture: Picture | null) => void; pondWide?: () => number }
  const holder = globalThis as { hopcrownTest?: Test }
  const test: Test = holder.hopcrownTest ?? {}
  holder.hopcrownTest = test
  test.relayout = () => resize()
  test.state = () => ({ screen, turn: match?.turn ?? null, over: match?.over ?? null, moves: match?.log.length ?? 0, busy: view.busy, forked: view.forked, thinking: thought !== null, ending, mode: current?.mode ?? null, feats: featPage })
  test.run = (seed, bend) => startBend(seed, bend)
  test.play = (kind, bot) => startMatch(kindOf(kind) as Kind, botOf(bot) as Bot)
  test.set = (board, kind, bot) => {
    const k = kindOf(kind) as Kind
    beginMatch({ mode: "match", kind: k, bot: botOf(bot) as Bot }, new Match(k.rules, 1, readBoard(board, board.length) as Board), true)
  }
  // What has sounded lately, for tools/layout.ts: the action and the pond it sounded on.
  const heard: string[] = []
  sound.onCue = (cue, scene) => {
    heard.push(`${cue.act} ${scene.pond}`)
    if (heard.length > 60) heard.shift()
  }
  test.heard = () => heard.splice(0)
  test.pad = (i) => view.padPoint(i)
  test.moves = () => view.moves
  test.pads = () => (match?.board ?? puzzle?.board ?? []).length
  test.lit = () => view.lit
  test.hand = () => view.teaching
  test.say = (text, picture) => say(text, 60, picture)
  test.pondWide = () => layout.board.w * camera().s
  if (arcade.settings.pilot) {
    // The host's own check asks the game to play itself: a careless child, who wins some and loses some.
    test.pilot = "careless"
  }
  const pilots = { careful: childPlayer("thinking"), careless: childPlayer("careless") }
  let pilotWait = 0
  let pilotRest = 0
  const pilot = (dt: number) => {
    if (arcade.settings.pilot && screen !== "play" && !arcade.over) {
      // From the title into a game, and from each card on to the next.
      pilotRest += dt
      if (pilotRest > 1.2) {
        pilotRest = 0
        press(screenEl.querySelector<HTMLButtonElement>("button.primary, .moment-card"))
      }
      return
    }
    if (!test.pilot || screen !== "play" || ending || sheetOpen || view.moves.length === 0) return
    pilotWait += dt
    if (pilotWait < (test.quick ? 0.02 : 0.35)) return
    pilotWait = 0
    if (view.busy) view.finish()
    if (puzzle) {
      const m = test.pilot === "careful" ? puzzle.hint() : dice.pick(puzzle.moves())
      if (m) view.choose(m)
      return
    }
    if (!match) return
    const now = match
    const m =
      test.pilot === "lose"
        ? [...now.moves()].sort((a, b) => Math.max(0, ...movesFor(now.rules, play(now.rules, now.board, b), -1).map((x) => x.caps.length)) - Math.max(0, ...movesFor(now.rules, play(now.rules, now.board, a), -1).map((x) => x.caps.length)))[0]
        : pilots[test.pilot](now, 1, dice)
    if (m) view.choose(m)
  }

  // The heaviest pond there is: every pad and both logs full, frogs leaping, water flying.
  let stressing = false
  let stressWait = 0
  const STRESS_BOARD = readBoard("rrRrrrrrr.r.m...r.r..mmmMmmmmmmm", 32) as Board
  const stress = (dt: number) => {
    stressWait -= dt
    if (stressWait > 0) return
    stressWait = 1.1
    view.show(AMERICAN, STRESS_BOARD, { mine: 11, theirs: 11 })
    view.sing(1)
    const m: Move = { from: 21, path: [12, 5, 14, 7], caps: [16, 8, 9, 10] }
    view.animate(m, 1, false, () => {})
    fx.word("Mega hop!", width / 2, height / 2, 40)
    for (const x of [0.2, 0.5, 0.8]) fx.burst(x === 0.5 ? "star" : "petal", width * x, height * 0.5, layout.cell, 50, ["#ff8fbd", "#ffe24d", "#ffffff"])
    thought = null
  }

  let ripple = 0
  arcade.loop((dt) => {
    const now = performance.now()
    runQueue(dt)
    if (toastFor > 0) {
      toastFor -= dt
      if (toastFor <= 0) toast.classList.remove("on")
    }
    sound.scene({
      state: stateOf({ screen, asking: seam.isAsking, match, puzzle: puzzle !== null, thinking: thought !== null, forced: view.called.length > 0, moment: momentIs }),
      pond: seam.wearing("ponds"),
      tension: match ? tensionOf(match) : 0,
      crowning: match !== null && nearCrown(match),
    }, dt)
    pilot(dt)
    think(dt)
    thinkHint()
    teachLater(dt)
    // A list covers the pond: only the water moves behind it, and the pictures on it.
    if (screen === "rivals" || screen === "puzzles" || screen === "looks" || screen === "feats") {
      lastFrameAt = 0
      breathe(dt)
      fx.update(dt)
      // The pond goes on behind, seen through the page.
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.drawImage(paintBack(), 0, 0)
      g.setTransform(scale, 0, 0, scale, 0, 0)
      fx.drawRings(g)
      fx.drawAir(g, dark() && theme().air === "motes" ? "fireflies" : theme().air, theme(), width, height, dark())
      ripple -= dt
      if (ripple <= 0 && !arcade.settings.reducedMotion) {
        ripple = 0.5 + dice.next() * 0.9
        fx.ring(width * dice.next(), height * dice.next(), 30 + dice.next() * 50, "rgba(255, 255, 255, 0.9)", 2.2, 3)
      }
      return
    }
    if (stressing) stress(dt)
    const fast = test.quick ? 6 : 1
    const go = pace(dt)
    for (let i = 0; i < fast; i++) view.update(dt * go)
    fx.update(dt)
    title.update(dt)
    updateFace(dt)
    moveCamera(dt)
    if (screen === "play") {
      const remaining = arcade.clock.remaining
      const text = arcade.settings.hostClock || remaining === null ? "" : clockText(remaining)
      if (clockEl.textContent !== text) clockEl.textContent = text
    }
    draw()
    govern(now)
  })

  const applySettings = () => {
    const calm = arcade.settings.reducedMotion
    document.documentElement.toggleAttribute("data-calm", calm)
    view.calm = calm
    fx.calm = calm
    title.calm = calm
  }

  /** Draw the screen again as it is, after something about it changed. */
  const refresh = () => {
    if (screen === "home") showHome()
    else if (screen === "rivals") showRivals(shownKind)
    else if (screen === "puzzles") showPuzzles(chapter)
    else if (screen === "looks") showLooks()
    else if (screen === "feats") showFeats(featPage)
  }

  // ─── Host events ───────────────────────────────────────────────────────────

  arcade.on("settings", () => {
    applySettings()
    resize()
    refresh()
  })
  for (const event of ["wallet", "owned"] as const) arcade.on(event, () => {
    if (screen === "looks") showLooks()
  })
  arcade.on("problems", () => {
    // An offer shows only while it can be taken.
    if (screen === "result") syncOffer()
  })
  arcade.on("warning", (seconds) => {
    // The host's bar shows the time where there is one.
    if (seconds === 60 && screen === "play" && !arcade.settings.hostClock) say(NOTICES.minute)
  })
  let graceSaid = false
  arcade.on("clock", () => {
    if (arcade.clock.grace && !graceSaid && screen === "play") {
      graceSaid = true
      say(NOTICES.last, 3)
    }
  })
  arcade.on("pause", () => {
    view.cancel()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => document.documentElement.removeAttribute("data-paused"))
  arcade.on("time-up", () => {
    // Won or lost with the last frog still in the air: it is saved already, and its round ends with its own score.
    brought = null
    seam.releaseRound()
    // A game in progress is already saved and comes back next visit; its round ends here.
    keep()
    seam.endRound(0)
    seam.timeUp()
    thought = null
    hinting = null
    queue = []
    view.finish()
    view.active = false
    toast.classList.remove("on")
    showEnd()
    draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  if (arcade.settings.stress) {
    current = { mode: "match", kind: KINDS[1] as Kind, bot: BOTS[7] as Bot }
    match = new Match(AMERICAN, 1, STRESS_BOARD)
    nameEl.textContent = "Moonfin"
    enterPond()
    stressing = true
    return
  }
  showHome()

  // Today's puzzle is found between frames while the title shows.
  const finder = dailyFinder(today())
  const findDaily = () => {
    if (!arcade.paused) {
      const until = performance.now() + (wantDaily ? 12 : 5)
      while (performance.now() < until && !daily) daily = finder.step(4)
      if (daily) {
        if (wantDaily && screen === "home") {
          toastFor = 0.01
          startDaily()
        }
        return
      }
    }
    if (!arcade.over) setTimeout(findDaily, 16)
  }
  setTimeout(findDaily, 250)

  void (async () => {
    if (await seam.load()) {
      applySettings()
      refreshLook()
      refresh()
    }
  })().catch((error: unknown) => console.error("[hopcrown] could not load the save", error))
}
