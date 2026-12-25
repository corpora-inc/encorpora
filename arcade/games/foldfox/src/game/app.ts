// Foldfox: the screens, and the kit's events wired to them.
//
// Title → a run → (a crash: carry on?) → the run's card → again. The save,
// rounds, problems, missions and the wardrobe's shop live in `seam.ts`,
// tested against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/foldfox.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { BIOME_NAMES, paletteOf } from "../biomes.ts"
import { MAX_RANK, type Mission, missionIcon, missionText, PER_RANK, progressOf, wayShown } from "../missions.ts"
import { autopilot } from "../sim/autopilot.ts"
import { type Care, CHILDREN, createChild } from "../sim/child.ts"
import { type Action, laneX, type Move } from "../sim/physics.ts"
import { BIOME_LEN, type Form } from "../sim/track.ts"
import { createTension } from "../sim/tension.ts"
import { emptyCounts, isForm, TIMED, type Timed, World } from "../sim/world.ts"
import { type Earn, landsAt, nextPal, type PalId, type Piece, type Prize, type Shelf, SHELVES } from "../wardrobe.ts"
import { drawPal, drawPowerIcon, drawRunner, type Mood, type PaperLook, paperLook } from "./art.ts"
import { gainText, h, mark } from "./dom.ts"
import { createControls } from "./input.ts"
import { type Look as SceneLook, Renderer } from "./render.ts"
import { CARD_ROOM, END_ROOM, NARROW_ROOM, type OfferAnswer, type RunResult, Seam } from "./seam.ts"
import { Settle } from "./settle.ts"
import { type PlayState, Sound } from "./sound.ts"
import { createWords, type Facts, type Occasion } from "./words.ts"

type Screen = "title" | "play" | "revive" | "moment" | "countdown" | "results" | "wardrobe" | "missions" | "end"

const SHELF_NAMES: readonly (readonly [Shelf, string])[] = [
  ["animals", "Animals"],
  ["papers", "Paper"],
  ["trails", "Trails"],
  ["pals", "Pals"],
]

/** Seconds of a run between two keepings of its stars and metres. */
const KEEP_EVERY = 2
/** Seconds the crumple plays before what comes next. */
const CRUMPLE = 0.95
/** A moment that says what a problem meant: this long, or a tap. */
const MOMENT = 1.25

/** The longest Run waits for the save. */
const PATIENCE_MS = 4000
/** For lines said of no run in particular. */
const NOTHING: Omit<Facts, "animal"> = { metres: 0, stars: 0, streak: 0, folds: 0, smashes: 0, boings: 0, near: 0, hops: 0, ducks: 0, roof: 0, gates: 0, newLands: 0, pals: 0, planes: 0 }
/** The game playing itself: two short runs, so that a watch sees them end, and then every run as long as a middling child's. */
const PILOT: Care = CHILDREN.middling
const PILOT_TIRED: Care = { ...PILOT, tires: 25 }
const SHORT_RUNS = 2
const FORM_NAMES: Record<Form, string> = { plane: "Paper plane", boat: "Paper boat", hopper: "Hopper" }

/** Where the stress load starts: deep in, at night, at speed. */
const STRESS_FROM = BIOME_LEN * 9 + 40

export function startFoldfox(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Foldfox" })
  const hud = h("div", { class: "hud", attrs: { hidden: "" } })
  const toasts = h("div", { class: "toasts", attrs: { "aria-live": "polite" } })
  const hint = h("div", { class: "hint", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "hint-arrow" }))
  const screenEl = h("div", { class: "screen" })
  root.replaceChildren(canvas, hud, hint, toasts, screenEl)

  const renderer = new Renderer(canvas)
  const sound = new Sound(Music.of(arcade, SCORE), () => arcade.over)
  const seam = new Seam(arcade)
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const stress = arcade.settings.stress
  /** The game plays itself, for whoever watches it. */
  const pilot = !stress && arcade.settings.pilot === true
  let hands: { step(dt: number): void } | null = null
  let pilotAt = 0
  const words = createWords()
  const say = (occasion: Occasion, facts: Partial<Facts> = {}) => words(occasion, { ...NOTHING, ...facts, animal: seam.look().animal })

  let screen: Screen = "title"
  let attractSeed = 0
  let world: World = attractWorld()
  let attract = true
  let crashAt = -1
  let still = false
  let time = 0
  let lastResult: RunResult | null = null
  let lastAnswer: OfferAnswer | null = null
  let shelf: Shelf = "animals"
  let liveCheck = 0
  /** Seconds to the next keeping of what the run has gathered. */
  let keepIn = KEEP_EVERY
  let furthestShown = false
  let grace = false
  /** The run on screen has been finished (its card shown, its round ended). */
  let runOver = true

  function attractWorld(): World {
    // The title runs through the land the next run begins in.
    return new World({ seed: 7 + (attractSeed++ % 5) * 13, invincible: true, learned: ["jump", "slide", "lane"], lands: landsAt(seam.save.total), startLand: seam.nextLand() })
  }

  const look = (): SceneLook => {
    const l = seam.look()
    const paper = stress ? paperLook(l.animal, "gold") : paperLook(l.animal, l.paper)
    return { animal: l.animal, paper, trail: stress ? "sparkle" : l.trail, pal: stress ? "whale" : l.pal }
  }

  // ─── Size and quality ──────────────────────────────────────────────────────
  //
  // Drawing is most of a frame's cost and grows with the canvas's pixels. When
  // frames run slow for a second, on any screen, the canvas drops a step in
  // resolution (down to half); when they run fast for a few seconds it climbs
  // back. A starved page could not take the host's pause promptly.

  let quality = 1
  let lastFrameAt = 0
  let frameTime = 1 / 60
  let slowFor = 0
  let fastFor = 0
  const govern = (now: number) => {
    const gap = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 0
    lastFrameAt = now
    if (gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    if (frameTime > 1 / 42) {
      slowFor += gap
      fastFor = 0
    } else if (frameTime < 1 / 56) {
      fastFor += gap
      slowFor = 0
    } else slowFor = fastFor = 0
    if (slowFor > 1 && quality > 0.5) {
      quality = Math.max(0.5, quality - 0.25)
      slowFor = 0
      frameTime = 1 / 50
      resize()
    } else if (fastFor > 5 && quality < 1) {
      quality = Math.min(1, quality + 0.25)
      fastFor = 0
      resize()
    }
  }

  function resize(): void {
    const dpr = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * quality)
    // A slow device also gets less of the small detail (road grain, ground scatter, the air).
    renderer.detail = quality
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    renderer.resize(w, hh, dpr)
    still = false
    draw(0)
    const box = renderer.runnerBox(world, w)
    // A shelf holds as many as the screen has room for: laid out again when it is turned.
    if (screen === "wardrobe") showWardrobe(true)
    const tiles = cardRoom()
    if (tiles !== seam.room) {
      seam.room = tiles
      if (screen === "results") showResults(true)
    }
    canvas.dataset.runner = [box.x, box.top, box.feet].map(Math.round).join(" ")
  }

  const dimmed = () => screen === "results" || screen === "wardrobe" || screen === "missions" || screen === "end" || screen === "revive" || screen === "moment"

  function draw(dt: number): void {
    if (still) return
    renderer.draw({
      world,
      look: look(),
      scheme: arcade.settings.scheme,
      calm: arcade.settings.reducedMotion,
      time,
      dt,
      crashed: crashAt >= 0 ? time - crashAt : -1,
      dim: dimmed(),
      ...(screen === "title" ? glance() : screen === "end" && crashAt < 0 ? { face: "proud" as const, wave: 1 } : {}),
    })
    // Still screens draw once: the scene behind a card does not move.
    if (dimmed() || screen === "countdown") still = true
  }

  /** On the title the runner looks round at us every few seconds, and waves. */
  const glance = (): { face?: Mood; wave?: number } => {
    const t = (time + 5.2) % 7
    return t < 2 && world.runner.grounded && world.runner.slide <= 0 ? { face: "happy", wave: Math.min(1, t * 4, (2 - t) * 4) } : {}
  }

  // ─── Portraits: the runner's face on the cards ─────────────────────────────

  let portraits: { g: CanvasRenderingContext2D; w: number; h: number; mood: Mood; wave: boolean }[] = []
  const paintPortraits = () => {
    const l = look()
    const t = arcade.settings.reducedMotion ? 0.5 : time
    for (const p of portraits) {
      p.g.setTransform(1, 0, 0, 1, 0, 0)
      p.g.clearRect(0, 0, p.w, p.h)
      const breath = 1 + Math.sin(t * 2.6) * 0.018
      const hop = p.mood === "proud" && !arcade.settings.reducedMotion ? Math.abs(Math.sin(t * 5)) * 0.05 * p.h : 0
      drawRunner(p.g, p.w / 2, p.h * 0.97 - hop, p.h / 2.12, l.animal, l.paper, { phase: Math.PI, slide: 0, air: false, lean: Math.sin(t * 1.3) * 0.12, squash: breath, crumple: 0, plane: false, time: t, face: p.mood, wave: p.wave ? 1 : 0 })
    }
  }
  /** The runner facing us, alive for as long as its card is up. */
  const portrait = (mood: Mood, size: number, wave = false): HTMLCanvasElement => {
    const c = h("canvas", { class: "portrait", attrs: { "aria-hidden": "true" } })
    c.width = size * 2
    c.height = size * 2
    c.style.setProperty("--size", `${size}px`)
    const g = c.getContext("2d")
    if (g) fresh.push({ g, w: c.width, h: c.height, mood, wave })
    return c
  }
  let fresh: typeof portraits = []

  const redraw = () => {
    still = false
    draw(0)
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const settle = new Settle()
  /** The press under way is meant for the screen it is on. */
  let ownPress = true
  window.addEventListener(
    "pointerdown",
    () => {
      ownPress = settle.press(performance.now())
    },
    true,
  )
  window.addEventListener(
    "click",
    (event) => {
      // A click from a key has no pointer: the keys are judged below.
      if (event.detail === 0 || ownPress) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== " " && event.key !== "Enter") return
      if (settle.press(performance.now()) && !(event.repeat && screen !== "play")) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    if (next !== screen && next !== "play") settle.begin(performance.now(), screen === "play")
    screen = next
    portraits = fresh
    fresh = []
    paintPortraits()
    still = false
    screenEl.hidden = children.length === 0
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    redraw()
  }

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge wallet" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const starBadge = () => h("div", { class: "badge", label: "Stars" }, h("span", { class: "i-star small" }), h("span", { text: format(seam.save.stars) }))
  const rankBadge = () => h("div", { class: "badge rank", label: `Rank ${seam.save.rank}` }, h("span", { class: "rank-mark", text: `×${seam.multiplier}` }))

  function showTitle(): void {
    if (!attract) {
      world = attractWorld()
      attract = true
      crashAt = -1
    }
    hud.hidden = true
    const { far } = seam.save
    const heads = seam.save.heads
    pilotAt = time + 1
    sound.report("title")
    setScreen(
      "title",
      h("div", { class: "top-row" }, far > 0 && seam.save.runs > 0 ? h("div", { class: "badge best", label: "Your furthest run" }, h("span", { class: "i-crown" }), h("span", { text: `${format(far)} m` })) : h("span"), rankBadge()),
      h(
        "div",
        { class: "logo", attrs: { role: "img", "aria-label": "Foldfox" } },
        ...[..."FOLD"].map((c, i) => h("span", { class: `fold-letter l${i}`, text: c })),
        ...[..."FOX"].map((c, i) => h("span", { class: `fold-letter fox l${i + 4}`, text: c })),
      ),
      h(
        "div",
        { class: "title-play" },
        h(
          "button",
          { class: "primary play", on: () => startRun(), label: heads > 0 ? "Run, with a paper plane start" : "Run" },
          h("span", { class: "play-icon" }),
          h("span", { class: "play-label", text: "Run" }),
          heads > 0 ? h("span", { class: "head-chip", label: "Paper plane start" }, h("span", { class: "i-plane small" })) : null,
        ),
      ),
      h(
        "div",
        { class: "title-row" },
        h("button", { class: "tile", on: () => showMissions() }, h("span", { class: "icon i-flag" }), h("span", { text: "Missions" }), missionDots()),
        h("button", { class: "tile", on: () => showWardrobe(), label: seam.save.fresh.length > 0 ? "Wardrobe, something new" : "Wardrobe" }, h("span", { class: "icon i-shirt" }), h("span", { text: "Wardrobe" }), newMark(seam.save.fresh.length > 0)),
      ),
    )
  }

  /** A twinkle on whatever holds something the child has not looked at. */
  const newMark = (yes: boolean) => (yes ? h("span", { class: "new-mark", attrs: { "aria-hidden": "true" } }, mark("twinkle")) : null)

  /** Three dots: which missions are done. */
  const missionDots = () => h("span", { class: "dots", attrs: { "aria-hidden": "true" } }, ...seam.save.missions.map((m) => h("span", { class: m.d ? "dot on" : "dot" })))

  const missionRow = (m: Mission, value: number, fresh: boolean) =>
    h(
      "div",
      { class: `mission${m.d ? " done" : ""}${fresh ? " fresh" : ""}`, label: missionText(m), attrs: { role: "group" } },
      h("span", { class: `icon ${missionIcon(m.k)}` }),
      h("span", { class: "mission-text", text: missionText(m) }),
      h("span", { class: "mission-bar", attrs: { style: `--p:${Math.min(1, value / m.t)}` } }),
      m.d ? h("span", { class: "check on", label: "Done" }) : h("span", { class: "tally", label: `${format(value)} of ${format(m.t)}`, text: `${format(value)}/${format(m.t)}` }),
    )

  /** Each mission done is one more crease: a square, a triangle, and at the third the star is folded and the rank goes up. */
  const rankBar = () => {
    // At the top there is no next: the mark stands alone.
    if (seam.save.rank >= MAX_RANK) return h("div", { class: "rank-bar" }, h("span", { class: "i-crown small" }), h("span", { class: "rank-mark", text: `×${seam.multiplier}` }))
    const into = seam.save.done % PER_RANK
    return h(
      "div",
      { class: "rank-bar" },
      h("span", { class: "rank-mark", text: `×${seam.multiplier}` }),
      h("span", { class: "rank-steps" }, ...[0, 1, 2].map((i) => h("span", { class: `step crease${i}${i < into ? " on" : ""}` }))),
      h("span", { class: "rank-next", text: `×${seam.multiplier + 1}` }),
    )
  }

  function showMissions(): void {
    sound.click()
    sound.report("shelf")
    setScreen(
      "missions",
      h("div", { class: "bar" }, rankBadge(), h("div", { class: "bar-title", text: "Missions" }), h("button", { class: "close-x", label: "Close", on: () => showTitle() })),
      h("div", { class: "mission-list" }, portrait("happy", 128, true), ...seam.save.missions.map((m, i) =>
          h(
            "div",
            { class: "mission-slot" },
            missionRow(m, progressOf(m, emptyCounts(), 0), false),
            m.d ? null : h("button", { class: "swap", label: `Another mission instead of ${missionText(m)}`, on: () => { if (seam.swapMission(i)) showMissions() } }, mark("again")),
          ),
        ), rankBar()),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // The wardrobe.

  const earnText = (earn: Earn) =>
    "runs" in earn
      ? `${Math.min(seam.save.runs, earn.runs)}/${earn.runs}`
      : "surprise" in earn
      ? ""
      : "rank" in earn
      ? `×${earn.rank + 1}`
      : "stars" in earn
        ? format(earn.stars)
        : "pals" in earn
          ? `${Math.min(seam.save.pals, earn.pals)}/${earn.pals}`
          : "folds" in earn
            ? `${Math.min(seam.save.folds, earn.folds)}/${earn.folds}`
            : `${format(earn.total)} m`
  const earnIcon = (earn: Earn): HTMLElement | SVGSVGElement => ("runs" in earn ? mark("paw") : "surprise" in earn ? h("span", { class: "gift-icon tiny" }) : h("span", { class: `${earnClass(earn)} tiny` }))
  const earnClass = (earn: Earn) => ("stars" in earn ? "i-star" : "pals" in earn ? "i-pal" : "folds" in earn ? "i-sheet" : "lock")
  const earnLabel = (earn: Earn) =>
    "runs" in earn
      ? `${Math.min(seam.save.runs, earn.runs)} of ${earn.runs} runs`
      : "surprise" in earn
      ? "a surprise"
      : "rank" in earn
      ? `reach ×${earn.rank + 1}`
      : "stars" in earn
        ? `${format(earn.stars)} stars grabbed`
        : "pals" in earn
          ? `${Math.min(seam.save.pals, earn.pals)} of ${earn.pals} pal pieces found`
          : "folds" in earn
            ? `${Math.min(seam.save.folds, earn.folds)} of ${earn.folds} sheets folded`
            : `${format(earn.total)} m run in all`

  const previews = new Map<string, HTMLCanvasElement>()
  /** The runner, still, for a swatch or the hero spot. */
  const preview = (animal: SceneLook["animal"], paper: PaperLook, size: number): HTMLCanvasElement => {
    const key = `${animal}:${paper.pattern}:${paper.base}:${size}`
    const known = previews.get(key)
    const c = document.createElement("canvas")
    c.width = size * 2
    c.height = size * 2
    const g = c.getContext("2d")
    if (g) {
      if (known) g.drawImage(known, 0, 0)
      else {
        drawRunner(g, size, size * 1.9, (size * 2) / 2.2, animal, paper, { phase: Math.PI, slide: 0, air: false, lean: 0, squash: 1, crumple: 0, plane: false, time: 0.5, face: "happy" })
        const keep = document.createElement("canvas")
        keep.width = c.width
        keep.height = c.height
        keep.getContext("2d")?.drawImage(c, 0, 0)
        previews.set(key, keep)
      }
    }
    return c
  }

  /** An animal alone, as large as its tile lets it be: a small one low in the picture would leave the tile half empty. */
  const animalFaces = new Map<string, HTMLCanvasElement>()
  const animalFace = (animal: SceneLook["animal"], size: number): HTMLCanvasElement => {
    const c = document.createElement("canvas")
    c.width = c.height = size * 2
    const key = `${animal}:${size}`
    let drawn = animalFaces.get(key)
    if (!drawn) {
      const whole = preview(animal, paperLook(animal, "own"), size * 2)
      drawn = document.createElement("canvas")
      drawn.width = drawn.height = size * 2
      const ink = whole.getContext("2d")?.getImageData(0, 0, whole.width, whole.height)
      let [left, top, right, bottom] = [whole.width, whole.height, 0, 0]
      if (ink)
        for (let i = 3, n = 0; i < ink.data.length; i += 4, n++) {
          if ((ink.data[i] as number) < 24) continue
          const [x, y] = [n % whole.width, Math.floor(n / whole.width)]
          left = Math.min(left, x)
          right = Math.max(right, x + 1)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y + 1)
        }
      if (right > left && bottom > top) {
        const fit = (size * 2 * 0.96) / Math.max(right - left, bottom - top)
        const [w, tall] = [(right - left) * fit, (bottom - top) * fit]
        drawn.getContext("2d")?.drawImage(whole, left, top, right - left, bottom - top, size - w / 2, size - tall / 2, w, tall)
      } else drawn.getContext("2d")?.drawImage(whole, 0, 0, size * 2, size * 2)
      animalFaces.set(key, drawn)
    }
    c.getContext("2d")?.drawImage(drawn, 0, 0)
    return c
  }

  const trailFace = (id: string) => h("span", { class: `trail-chip ${id}` })
  const palFace = (id: string) => {
    if (id === "none") return h("span", { class: "trail-chip none" })
    const c = document.createElement("canvas")
    c.width = 88
    c.height = 88
    const g = c.getContext("2d")
    if (g) {
      g.translate(44, 46)
      drawPal(g, id as Exclude<PalId, "none">, id === "whale" ? 28 : 34, 0.3)
    }
    return c
  }
  const pieceFace = (piece: Piece, size = 44): HTMLElement => {
    // Each animal in its own colours: a paper over them all would make them one another.
    if (piece.shelf === "animals") return animalFace(piece.id as SceneLook["animal"], size)
    return piece.shelf === "papers" ? paperFace(piece.id) : piece.shelf === "trails" ? trailFace(piece.id) : palFace(piece.id)
  }
  const paperFace = (id: string) => h("span", { class: `paper-chip ${id}` })

  /** Pieces a shelf shows at once here; the rest are a page away, never a scroll. */
  function shelfRoom(): number {
    // The insets the page is laid out with.
    const css = getComputedStyle(document.documentElement)
    const inset = (side: string) => Number.parseFloat(css.getPropertyValue(`--arcade-safe-${side}`)) || 0
    const w = window.innerWidth - inset("left") - inset("right") - 24
    const tall = window.innerHeight - inset("top") - inset("bottom")
    if (w >= 700 && tall >= 560) return Math.max(6, Math.floor((Math.min(w, 860) + 12) / 124) * Math.max(1, Math.floor((tall - 360) / 144)))
    if (tall <= 460) return Math.max(4, Math.floor((w - 150) / 90) * Math.max(1, Math.floor((tall - 84) / 76)))
    return Math.max(3, Math.floor((w + 8) / 100) * Math.max(1, Math.floor((tall - 288) / 112)))
  }
  /** Tiles in one row of a run's card here. */
  function cardRoom(): number {
    const css = getComputedStyle(document.documentElement)
    const inset = (side: string) => Number.parseFloat(css.getPropertyValue(`--arcade-safe-${side}`)) || 0
    return window.innerWidth - inset("left") - inset("right") < 360 ? NARROW_ROOM : CARD_ROOM
  }
  let page = 0

  function showWardrobe(quiet = false): void {
    if (!quiet) sound.click()
    sound.report("shelf")
    const items = seam.shop(shelf)
    const pieces = SHELVES[shelf]
    const buy = async (id: string) => {
      const answer = await seam.buy(shelf, id)
      if (answer === "bought") sound.unlock()
      else if (answer !== null && answer !== "declined") console.warn(`[foldfox] the host did not sell ${id} (${answer})`)
      if (screen === "wardrobe") showWardrobe()
      await seam.settled()
      if (screen === "wardrobe") showWardrobe()
    }
    const swatches = items.map((item, i) => {
      const piece = pieces[i] as Piece
      const face = pieceFace(piece)
      const label = item.have ? item.name : [item.name, item.earn ? earnLabel(item.earn) : null, item.price !== null ? `${format(item.price)} points` : null].filter((x) => x !== null).join(", ")
      const parts = [
        face,
        h("span", { class: "swatch-name", text: item.name }),
        newMark(seam.isFresh(piece)),
        item.have
          ? null
          : h(
              "span",
              { class: "deal" },
              item.price === null ? null : h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(item.price) })),
              item.earn ? h("span", { class: "earn" }, earnIcon(item.earn), h("span", { text: earnText(item.earn) })) : null,
            ),
      ]
      const props = { class: `swatch${item.chosen ? " on" : ""}${item.have ? "" : " shop"}${item.action === "buy" ? " sale" : ""}`, label }
      if (item.action === null) return h("div", { ...props, attrs: { role: "img" } }, ...parts)
      return h(
        "button",
        {
          ...props,
          on: () => {
            if (item.action === "choose") {
              if (seam.choose(shelf, item.id)) {
                sound.click()
                showWardrobe()
              }
            } else void buy(item.id)
          },
        },
        ...parts,
      )
    })
    const room = shelfRoom()
    const pages = swatches.length <= room ? 1 : Math.ceil(swatches.length / (room - 1))
    page %= pages
    const shown = pages === 1 ? swatches : swatches.slice(page * (room - 1), (page + 1) * (room - 1))
    const turnPage = () => {
      page = (page + 1) % pages
      showWardrobe()
      screenEl.querySelector<HTMLButtonElement>(".page-on")?.focus({ preventScroll: true })
    }
    const more = pages === 1 ? null : h("button", { class: "swatch page-on", label: "More", on: turnPage }, h("span", { class: "page-arrow" }), h("span", { class: "dots", attrs: { "aria-hidden": "true" } }, ...Array.from({ length: pages }, (_, i) => h("span", { class: i === page ? "dot on" : "dot" }))))
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...SHELF_NAMES.map(([id, name]) =>
        h(
          "button",
          {
            class: `tab${id === shelf ? " on" : ""}`,
            on: () => {
              if (id === shelf) return
              shelf = id
              page = 0
              showWardrobe()
              screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
            },
            attrs: { role: "tab", "aria-selected": String(id === shelf) },
          },
          h("span", { class: "tab-name", text: name }),
          newMark(id !== shelf && SHELVES[id].some((p) => seam.isFresh(p))),
        ),
      ),
    )
    const lk = look()
    setScreen(
      "wardrobe",
      h("div", { class: "bar" }, wallet() ?? starBadge(), tabs, h("button", { class: "close-x", label: "Close", on: () => showTitle() })),
      h(
        "div",
        { class: "wardrobe-body" },
        h("div", { class: "hero" }, portrait("happy", 132, true), shelf === "pals" && lk.pal !== "none" ? h("div", { class: "hero-pal" }, palFace(lk.pal)) : null, shelf === "trails" && lk.trail !== "none" ? h("div", { class: "hero-trail" }, ...[0, 1, 2].map(() => trailFace(lk.trail))) : null),
        h("div", { class: "shelf" }, ...shown, more),
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
    // What this page drew has been looked at: its marks are gone the next time.
    seam.lookedAt(pages === 1 ? pieces : pieces.slice(page * (room - 1), (page + 1) * (room - 1)))
  }

  // ─── Prizes ────────────────────────────────────────────────────────────────

  /** A prize, drawn as it is: the animal, the paper, the pal, the shape, or a window on the land. */
  function prizeFace(prize: Prize): HTMLElement {
    if (prize.kind === "piece") return pieceFace(prize.piece)
    const c = h("canvas", {})
    c.width = 88
    c.height = 88
    const g = c.getContext("2d")
    if (!g) return c
    g.translate(44, 44)
    if (prize.kind === "form") {
      drawPowerIcon(g, prize.form, 34)
      return c
    }
    // A land: its sky, its hills, its road.
    const p = paletteOf(prize.land, "light")
    g.beginPath()
    g.arc(0, 0, 42, 0, Math.PI * 2)
    g.clip()
    const at = (color: string, points: readonly (readonly [number, number])[]) => {
      g.fillStyle = color
      g.beginPath()
      for (const [i, [x, y]] of points.entries()) {
        if (i === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.fill()
    }
    at(p.sky[0], [[-44, -44], [44, -44], [44, 0], [-44, 0]])
    at(p.sky[1], [[-44, -20], [44, -20], [44, 4], [-44, 4]])
    g.fillStyle = p.sun
    g.beginPath()
    g.arc(16, -20, 10, 0, Math.PI * 2)
    g.fill()
    at(p.far[1], [[-44, 4], [-26, -14], [-8, 4], [10, -10], [30, 4], [44, -4], [44, 8], [-44, 8]])
    at(p.side[0], [[-44, 4], [44, 4], [44, 44], [-44, 44]])
    at(p.ground[0], [[-6, 4], [6, 4], [30, 44], [-30, 44]])
    return c
  }
  const prizeName = (prize: Prize) => (prize.kind === "piece" ? prize.piece.name : prize.kind === "land" ? (BIOME_NAMES[prize.land] ?? "") : FORM_NAMES[prize.form])

  /** What was worn before a prize was put on, to go back to. */
  const wornBefore = new Map<Shelf, string>()
  const wearing = (piece: Piece) => {
    const l = seam.look()
    return (piece.shelf === "animals" ? l.animal : piece.shelf === "papers" ? l.paper : piece.shelf === "trails" ? l.trail : l.pal) === piece.id
  }

  /** The prizes on a card, each a picture. One that can be worn is a button: on, or off again. */
  function prizeRow(prizes: readonly Prize[], rankUp: number | null, live: boolean): HTMLElement | null {
    if (prizes.length === 0 && rankUp === null) return null
    const tiles = prizes.map((prize) => {
      const name = prizeName(prize)
      const inside = [prizeFace(prize), h("span", { class: "prize-name", text: name })]
      if (!live || prize.kind !== "piece") return h("div", { class: "prize", label: `New: ${name}`, attrs: { role: "img" } }, ...inside)
      const { piece } = prize
      const on = wearing(piece)
      return h(
        "button",
        {
          class: `prize${on ? " on" : ""}`,
          label: on ? `${name}, worn` : `Wear ${name}`,
          attrs: { "aria-pressed": String(on) },
          on: () => {
            const { shelf } = piece
            if (!on) wornBefore.set(shelf, lookOf(shelf))
            const back = wornBefore.get(shelf) ?? SHELVES[shelf][0]?.id ?? ""
            if (!seam.choose(shelf, on ? back : piece.id)) return
            sound.click()
            showResults(true)
            screenEl.querySelector<HTMLButtonElement>(`.prize[data-key="${prize.key}"]`)?.focus({ preventScroll: true })
          },
        },
        ...inside,
        h("span", { class: on ? "check on" : "check", attrs: { "aria-hidden": "true" } }),
      )
    })
    for (const [i, tile] of tiles.entries()) tile.dataset.key = prizes[i]?.key ?? ""
    if (rankUp !== null) tiles.unshift(h("div", { class: "prize", label: `Rank ×${rankUp + 1}`, attrs: { role: "img" } }, h("span", { class: "prize-rank" }, h("span", { text: `×${rankUp + 1}` })), h("span", { class: "prize-name", text: "Rank" })))
    return h("div", { class: "prizes" }, ...tiles)
  }
  const lookOf = (shelf: Shelf) => {
    const l = seam.look()
    return shelf === "animals" ? l.animal : shelf === "papers" ? l.paper : shelf === "trails" ? l.trail : l.pal
  }

  // ─── A run ─────────────────────────────────────────────────────────────────

  /** Run was pressed before the save had loaded. */
  let eager = false

  function startRun(): void {
    if (arcade.over) return
    if (!seam.ready) {
      // Pressed before the child's own save has come: it begins the moment it does.
      eager = true
      return
    }
    const start = seam.startRun()
    if (!start) return
    attract = false
    runOver = false
    crashAt = -1
    furthestShown = false
    lastAnswer = null
    renderer.particles.clear()
    world = stress
      ? new World({ seed: 99, stress: true, from: STRESS_FROM, multiplier: start.multiplier })
      : new World({ ...start })
    tension = createTension()
    hands = pilot ? createChild(world, seam.visit.runs < SHORT_RUNS ? PILOT_TIRED : PILOT, start.seed) : null
    for (const [id] of SHELF_NAMES) wornBefore.set(id, lookOf(id))
    controls.release()
    toasts.replaceChildren()
    setScreen("play")
    hud.hidden = false
    hudState.score = -1
    sound.setLand(world.biomeIndex)
    sound.report("run")
    if (start.headStart) {
      toast(BIOME_NAMES[start.startLand] ?? "", "plane")
      sound.power()
    } else if (start.startLand > 0) toast(BIOME_NAMES[start.startLand] ?? "", "map")
  }

  const playing = () => screen === "play" && !arcade.paused && !arcade.over && world.status === "running"

  const controls = createControls(canvas, playing, (action) => world.input(action), undefined, () => world.jump, () => renderer.bounce(0.84))

  // The title's scene is a Run button too.
  canvas.addEventListener("pointerdown", (event) => {
    if (screen !== "title" || arcade.over || !ownPress) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    startRun()
  })

  function crashed(): void {
    crashAt = time
    hud.classList.add("out")
  }

  /** After the crumple: carry on, or the run's card. */
  function afterCrash(): void {
    if (arcade.over) return
    if (seam.canRevive()) showRevive()
    else finish("crash")
  }

  /** Carry on, or finish: it waits for the child, however long that takes. */
  function showRevive(): void {
    pilotAt = time + 1.6
    hud.hidden = true
    sound.report("choice")
    setScreen(
      "revive",
      h(
        "div",
        { class: "card revive-card" },
        h("div", { class: "revive-top" }, portrait("oops", 84), h("div", { class: "revive-score", text: `${format(wayShown([], world.distance).metres)} m` })),
        // Once a problem is asked for, the run waits for its answer: this does nothing until then.
        h("button", { class: "secondary done", on: () => screen === "revive" && finish("crash"), label: "Finish the run" }, h("span", { class: "flag-icon" }), h("span", { text: "Finish" })),
        markOffer(
          h(
            "button",
            // Never the button a stray key would press: it takes a choice.
            { class: "secondary carry", on: () => void carryOn() },
            h("span", { class: "i-unfold" }),
            h("span", { class: "carry-text", text: "Solve one to keep running" }),
          ),
          "Keep running",
        ),
      ),
    )
  }

  async function carryOn(): Promise<void> {
    if (screen !== "revive") return
    screen = "moment"
    const answer = await seam.askRevive()
    if (arcade.over) return
    lastAnswer = answer
    if (answer.outcome === "correct") {
      moment(say("right"), "good", answer.seconds, "i-unfold", () => {
        world.revive()
        crashAt = -1
        hud.classList.remove("out")
        countdown()
      })
      sound.gift()
    } else if (answer.outcome === "incorrect") {
      moment(say("wrong"), "soft", answer.seconds, "i-leaf", () => finish("crash"))
      sound.gentle()
    } else if (seam.canRevive()) {
      // Declined, or not shown: nothing happened. Back to the choice, which still works.
      showRevive()
    } else finish("crash")
  }

  let momentLeft = 0
  let momentNext: (() => void) | null = null

  /** What a problem meant, in a word, for about a second; a tap skips it. */
  function moment(text: string, tone: "good" | "soft", seconds: number, icon: string, next: () => void): void {
    momentLeft = MOMENT
    momentNext = next
    hud.hidden = true
    const card = h(
      "button",
      { class: `moment-card ${tone}`, on: () => endMoment(), label: text },
      h("span", { class: "moment-top" }, portrait(tone === "good" ? "proud" : "calm", 92, tone === "good"), h("span", { class: `moment-mark ${icon} big` })),
      h("span", { class: "moment-text", text }),
      seconds > 0 ? h("span", { class: "more-time" }, h("span", { class: "clock-icon" }), h("span", { text: gainText(seconds) })) : null,
    )
    setScreen("moment", card)
  }

  function endMoment(): void {
    const next = momentNext
    momentNext = null
    momentLeft = 0
    next?.()
  }

  let countLeft = 0

  /** A fair restart: three, two, one, with the runner safe a moment after. */
  function countdown(): void {
    countLeft = arcade.settings.reducedMotion ? 2.2 : 3
    sound.report("countdown")
    setScreen("countdown", h("div", { class: "count", text: "3" }))
    hud.hidden = false
    sound.count(3)
  }

  function finish(ending: "crash" | "time-up"): void {
    if (runOver) return
    runOver = true
    hud.classList.remove("out")
    lastResult = seam.finishRun(world, ending)
    if (arcade.over || ending === "time-up") {
      showEnd()
      return
    }
    seam.offerAfterRun()
    const c = world.counts
    // What the card shows is told, and may be worn: the line speaks of who stands beside it.
    seam.told(lastResult.prizes)
    lastLine = say(lastResult.furthest ? "furthest" : "run", { metres: lastResult.distance, stars: c.stars, streak: c.bestStreak, folds: c.folds, smashes: c.smashes, boings: c.boings, near: c.near, hops: c.hops, ducks: c.ducks, roof: c.roof, gates: c.gates, newLands: lastResult.newLands, pals: c.pals, planes: c.planes })
    showResults(false)
  }

  let lastLine = ""

  function showResults(refresh: boolean): void {
    const r = lastResult
    if (!r) return
    hud.hidden = true
    const gift = seam.pending
    const answer = lastAnswer?.kind === "chest" ? lastAnswer : null
    const won = r.furthest || r.rankUp !== null || r.prizes.length > 0
    const prizes = prizeRow(r.prizes.slice(0, seam.room - (r.rankUp === null ? 0 : 1)), r.rankUp, true)
    pilotAt = time + 2.4
    sound.report("results")
    const card = h(
      "div",
      { class: `card result-card${prizes ? " tight" : ""}` },
      h(
        "div",
        { class: "result-main" },
        portrait(won ? "proud" : "happy", 104, true),
        h(
          "div",
          { class: "result-words" },
          h("div", { class: "result-line", text: lastLine }),
          h("div", { class: "result-score" }, r.furthest ? h("span", { class: "i-crown" }) : null, h("span", { text: `${format(r.distance)} m` })),
          h(
            "div",
            { class: "result-stats" },
h("span", { class: "chip-stat", label: `Score ${format(r.score)}` }, h("span", { class: "times", text: `×${world.multiplier}` }), h("span", { text: format(r.score) })),
            h("span", { class: "chip-stat" }, h("span", { class: "i-star small" }), h("span", { text: format(r.stars) })),
            r.furthest || seam.save.far <= r.distance ? null : h("span", { class: "chip-stat", label: `Your furthest: ${format(seam.save.far)} m` }, h("span", { class: "i-crown small" }), h("span", { text: `${format(seam.save.far)} m` })),
          ),
        ),
      ),
      h(
        "div",
        { class: "result-side" },
        h("div", { class: "mission-list compact" }, ...r.missions.map(({ mission, value, fresh }) => missionRow(mission, value, fresh && !refresh)), rankBar()),
        prizes,
        answer?.gift ? h("div", { class: "reward gift-won" }, h("span", { class: "i-plane small" }), h("span", { text: giftLine })) : null,
        answer && answer.outcome === "incorrect" ? h("div", { class: "reward stayed" }, h("span", { class: "gift-icon" }), h("span", { text: giftLine })) : null,
        answer && answer.seconds > 0 ? h("div", { class: "reward time" }, h("span", { class: "clock-icon" }), h("span", { text: `${gainText(answer.seconds)} more time` })) : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => showTitle(), label: "Home" }, h("span", { class: "i-home" })),
          h("button", { class: "secondary round", on: () => showWardrobe(), label: "Wardrobe" }, h("span", { class: "i-shirt" })),
          h("button", { class: "primary again", on: () => startRun() }, mark("again"), h("span", { text: "Again" })),
        ),
        gift ? markOffer(h("button", { class: "offer", on: () => void openGift() }, h("span", { class: "gift-icon" }), h("span", { text: "Solve one to open the gift" })), "Open the gift") : null,
      ),
    )
    setScreen("results", card)
    if (!refresh) {
      if (r.rankUp !== null) sound.rank()
      else if (r.prizes.length > 0) sound.unlock()
      else if (r.furthest) sound.best()
    }
  }

  let giftLine = ""

  async function openGift(): Promise<void> {
    if (screen !== "results") return
    // The music is calm before the host shows its problem.
    sound.report("choice")
    const answer = await seam.takeGift()
    if (!answer) sound.report("results")
    if (!answer || arcade.over) return
    if (answer.outcome === "correct") {
      lastAnswer = answer
      sound.gift()
      giftLine = say("gift")
      moment(giftLine, "good", answer.seconds, "i-plane", () => showResults(true))
    } else if (answer.outcome === "incorrect") {
      lastAnswer = answer
      sound.gentle()
      giftLine = say("wrapped")
      moment(giftLine, "soft", answer.seconds, "gift-icon", () => showResults(true))
    } else showResults(true)
  }

  function showEnd(): void {
    hud.hidden = true
    toasts.replaceChildren()
    hint.hidden = true
    const v = seam.visit
    const lines: HTMLElement[] = []
    if (v.runs > 0) lines.push(h("p", { class: "end-line" }, mark("paw"), h("span", { text: `${format(v.far)} m` })))
    if (v.stars > 0) lines.push(h("p", { class: "end-line" }, h("span", { class: "i-star small" }), h("span", { text: format(v.stars) })))
    if (v.missions > 0) lines.push(h("p", { class: "end-line" }, h("span", { class: "i-flag small" }), h("span", { text: `${v.missions} mission${v.missions === 1 ? "" : "s"}` })))
    // Whatever was won and not shown yet is shown here: the time ending never hides it.
    const won = seam.prizes(END_ROOM)
    setScreen("end", h("div", { class: "card end-card" }, portrait("proud", 112, true), h("div", { class: "end-title", text: say("end", { stars: v.stars, folds: v.folds }) }), h("div", { class: "end-lines" }, ...lines), prizeRow(won, null, false)))
    seam.told(won)
  }

  // ─── The HUD ───────────────────────────────────────────────────────────────

  // The big number is metres, which is what missions and the crown ask for; the points are the small one under it.
  const wayEl = h("span", { class: "way-num", text: "0" })
  const ofEl = h("span", { class: "way-of", text: "m" })
  const scoreEl = h("span", { class: "score-num", text: "0" })
  const multEl = h("span", { class: "mult" })
  const starsEl = h("span", { class: "stars-num", text: "0" })
  const powersEl = h("div", { class: "powers" })
  hud.append(h("div", { class: "hud-score plate" }, h("div", { class: "hud-way" }, wayEl, ofEl), h("div", { class: "hud-points" }, multEl, scoreEl)), h("div", { class: "hud-stars plate" }, h("span", { class: "i-star" }), starsEl), powersEl)
  const hudState = { score: -1, way: "", stars: -1, at: 0, powers: "" }
  const powerChips = new Map<string, HTMLElement>()

  function updateHud(now: number): void {
    if (now - hudState.at < 90) return
    hudState.at = now
    const score = world.score
    if (score !== hudState.score) {
      hudState.score = score
      scoreEl.textContent = format(score)
      const m = `×${world.multiplier}`
      if (multEl.textContent !== m) multEl.textContent = m
    }
    const { metres, of } = wayShown(seam.save.missions, world.distance)
    const way = `${metres} ${of}`
    if (way !== hudState.way) {
      hudState.way = way
      wayEl.textContent = format(metres)
      ofEl.textContent = of === null ? "m" : `/${format(of)} m`
    }
    if (world.counts.stars !== hudState.stars) {
      hudState.stars = world.counts.stars
      starsEl.textContent = format(world.counts.stars)
    }
    // Power-up chips with a ring that empties.
    const active: Timed[] = []
    for (const kind of TIMED) if (world.power[kind] > 0 && world.power[kind] < 1e6) active.push(kind)
    if (world.guard && !stress) active.push("crane")
    const key = active.join(",")
    if (key !== hudState.powers) {
      hudState.powers = key
      powersEl.replaceChildren(
        ...active.map((kind) => {
          let chip = powerChips.get(kind)
          if (!chip) {
            chip = h("span", { class: `power-chip ${kind}` }, h("span", { class: `i-${kind}` }), h("span", { class: "chip-count" }))
            powerChips.set(kind, chip)
          }
          return chip
        }),
      )
    }
    for (const kind of active) {
      if (kind === "crane") continue
      const left = world.power[kind]
      const chip = powerChips.get(kind)
      chip?.style.setProperty("--t", world.left(kind).toFixed(2))
      // The last three are counted, so the ring has its number when it matters.
      const count = chip?.querySelector(".chip-count")
      const n = left <= 3 ? String(Math.ceil(left)) : ""
      if (count && count.textContent !== n) count.textContent = n
      chip?.classList.toggle("ending", left < 2)
    }
    if (!furthestShown && seam.goesFurthest(world)) {
      furthestShown = true
      toast(say("furthest"), "crown")
    }
  }

  function toast(text: string, icon: string): void {
    const el = h("div", { class: "toast" }, h("span", { class: `i-${icon} small` }), h("span", { text }))
    toasts.append(el)
    while (toasts.children.length > 2) toasts.firstElementChild?.remove()
    // It goes when its own animation ends, which the host's pause holds like any other.
    el.addEventListener("animationend", () => el.remove())
  }

  let hintMove: string | null = null
  let hintPlain = false

  function updateHint(): void {
    const t = world.teaching
    const fold = world.folding
    const show = screen === "play" && t !== null && world.timeScale < 0.7
    const way: Action | null = screen !== "play" ? null : fold ? fold.want : show && t ? (t.move === "lane" ? (t.dir < 0 ? "left" : "right") : t.move === "jump" ? "jump" : "slide") : null
    const move = way === "jump" ? "up" : way === "slide" ? "down" : way
    const plain = move !== null && world.help === "plain"
    if (move === hintMove && plain === hintPlain) return
    hintMove = move
    hintPlain = plain
    hint.hidden = move === null
    hint.className = `hint${move ? ` ${move}` : ""}${controls.lastWasKey ? " keys" : ""}${fold ? " folding" : ""}${plain ? " plain" : ""}`
    if (move && (!fold || plain)) sound.teach(move === "up" || move === "right")
  }

  // ─── World events: sound, paper, shake ─────────────────────────────────────

  const CONFETTI = ["#ff6b6b", "#ffd23f", "#4fb3ff", "#7be08a", "#ff7aa8"]

  function onEvents(): void {
    const r = world.runner
    for (const e of world.drain()) {
      if (attract && e.type !== "biome") continue
      switch (e.type) {
        case "jump":
          sound.jump(world.power.hopper > 0 ? 1 : r.support > 0.5 ? 0.4 : 0)
          renderer.bounce(1.22)
          renderer.puff(r.x, r.support, r.z, 3, "rgba(255,255,255,0.7)")
          break
        case "land":
          sound.landed(e.hard)
          renderer.bounce(e.hard ? 0.68 : 0.8)
          renderer.puff(r.x, r.support, r.z, e.hard ? 6 : 3, "rgba(255,255,255,0.75)")
          break
        case "slide":
          sound.slide()
          renderer.bounce(0.85)
          renderer.puff(r.x, r.support, r.z, 4, "rgba(255,255,255,0.7)")
          break
        case "dive":
          sound.dive()
          renderer.bounce(1.15)
          renderer.puff(r.x, r.y + 1.2, r.z, 3, "rgba(255,255,255,0.7)")
          break
        case "lane":
          sound.lane(e.dir)
          renderer.bounce(0.9)
          renderer.flutter(e.dir, r.x, r.y, r.z, [look().paper.base, look().paper.belly, "#ffffff"])
          break
        case "star":
          sound.star(e.streak)
          renderer.sparkle(e.x, e.y, e.z, e.pulled ? 3 : 5, "#ffe066")
          if (!e.pulled) renderer.ring(e.x, e.y, e.z, e.streak >= 10 ? "#ffffff" : "#ffe066")
          starsEl.parentElement?.classList.remove("pop")
          void starsEl.parentElement?.offsetWidth
          starsEl.parentElement?.classList.add("pop")
          break
        case "power":
          sound.power()
          renderer.burst(e.x, e.y, e.z, 18, CONFETTI, 4)
          renderer.flashOnce(0.18)
          break
        case "sheet":
          sound.sheet()
          controls.release()
          break
        case "fold":
          sound.crease(e.step)
          renderer.shake(2, 0.12)
          break
        case "folded":
          sound.folded(e.form)
          renderer.burst(r.x, r.y + 1.6, r.z, 26, [look().paper.base, "#ffffff", ...CONFETTI], 5)
          renderer.flashOnce(0.22)
          renderer.bounce(1.35)
          break
        case "wobble":
          sound.wobble()
          renderer.shake(1.5, 0.12)
          hint.classList.remove("nudge")
          void hint.offsetWidth
          hint.classList.add("nudge")
          break
        case "nudge": {
          const dir = e.action === "left" ? -1 : e.action === "right" ? 1 : 0
          renderer.nudge(dir)
          renderer.puff(r.x + dir * 0.4, r.y + (dir === 0 ? 0.9 : 0.1), r.z, 2, "rgba(255,255,255,0.7)")
          sound.wobble()
          break
        }
        case "smash":
        case "boing": {
          const o = e.obstacle
          if (e.type === "smash") sound.smash()
          else {
            sound.boing()
            renderer.bounce(0.6)
          }
          renderer.burst(laneX(o.lane), e.type === "smash" ? 0.7 : r.y, o.z, 16, ["#ffffff", "#ffd23f", look().paper.base], 5)
          renderer.shake(3, 0.16)
          break
        }
        case "power-end":
          if (isForm(e.kind)) renderer.burst(r.x, r.y + 0.7, r.z, 14, [look().paper.base, "#ffffff"], 4)
          sound.powerEnd()
          break
        case "guard":
          sound.guard()
          renderer.burst(laneX(e.obstacle.lane), 1, e.obstacle.z, 26, ["#ffffff", "#7be08a", "#ffd23f"], 6)
          renderer.shake(5)
          renderer.flashOnce(0.28)
          break
        case "crash":
          sound.crash(e.obstacle.kind)
          sound.report("loss")
          renderer.shake(12)
          renderer.flashOnce(0.35)
          renderer.burst(r.x, 0.9, r.z, 30, [look().paper.base, "#ffffff", look().paper.belly], 5)
          crashed()
          break
        case "bump":
          sound.bump()
          renderer.shake(4, 0.2)
          renderer.puff(r.x, r.y + 0.6, r.z, 4, "rgba(255,255,255,0.8)")
          break
        case "near":
          sound.near()
          renderer.sparkle(r.x, r.y + 1.2, r.z, 8, "#ffffff")
          renderer.label(`${say("near")} +${e.bonus}`, r.x, r.y + 2.1, r.z, "#ffffff")
          break
        case "pal": {
          sound.pal()
          renderer.ring(e.x, e.y, e.z, "#c58bff")
          renderer.burst(e.x, e.y, e.z, 16, ["#b46cff", "#ff5fa2", "#ffffff"], 4)
          const found = seam.palsWith(world)
          const next = nextPal(found - 1)
          // The last piece: it is folded, and flies in to run along.
          seam.keep(world)
          if (next && found >= next.need && wearing(next.pal)) {
            toast(`${next.pal.name} joins you!`, "pal")
            sound.unlock()
          } else toast(next ? `${next.pal.name} ${Math.min(found, next.need)}/${next.need}` : "Pal piece!", "pal")
          break
        }
        case "biome":
          if (!attract) {
            seam.keep(world)
            sound.gate()
            toast(BIOME_NAMES[e.index] ?? "", "map")
          }
          sound.setLand(e.index)
          break
        case "taught":
          seam.learned(e.move as Move)
          break
        case "cleared":
          break
      }
    }
  }

  /** Half-seconds gone in the last two of every power-up running: each new one ticks. */
  function endingTicks(): number {
    let n = 0
    for (const kind of TIMED) {
      const left = world.power[kind]
      if (left > 0 && left < 2) n += Math.floor((2 - left) * 2) + 1
    }
    return n
  }

  let tension = createTension()

  /** The state of play, for the score: how fast, how close the next thing in this lane is, how far into the land. */
  function reportPlay(dt: number): void {
    const { intensity, danger, progress } = tension(world, dt)
    const state: PlayState = world.folding ? "fold" : world.teaching ? "lesson" : world.form === "plane" ? "flight" : (world.form ?? "run")
    sound.going(intensity, danger, progress)
    sound.report(state)
  }

  /** The game playing itself: a middling child's hands, and their looking at each card. */
  function pilotCards(): void {
    if (time < pilotAt) return
    pilotAt = time + 2
    const button = screen === "title" ? ".play" : screen === "revive" ? ".done" : screen === "results" ? ".again" : null
    if (button) screenEl.querySelector<HTMLButtonElement>(button)?.click()
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  arcade.loop((dt) => {
    const now = performance.now()
    time += dt
    if (pilot) pilotCards()
    if (portraits.length > 0) paintPortraits()
    if (screen === "play") {
      hands?.step(dt)
      if (stress || attract) {
        const a = autopilot(world)
        if (a) world.input(a)
      }
      controls.step()
      const before = endingTicks()
      world.update(dt)
      if (!stress && endingTicks() > before) sound.warn(Math.min(...TIMED.map((kind) => world.power[kind] || 9)))
      onEvents()
      if (world.status === "running") reportPlay(dt)
      updateHud(now)
      updateHint()
      // Stars and metres are the child's as they come: whatever closes the page, no more than a moment of them is gone.
      keepIn -= dt
      if (keepIn <= 0 && !stress && world.status === "running") {
        keepIn = KEEP_EVERY
        seam.keep(world)
      }
      liveCheck -= dt
      if (liveCheck <= 0 && !stress) {
        liveCheck = 0.25
        for (const m of seam.liveMissions(world)) {
          toast(missionText(m), "check")
          sound.mission()
          // Said on screen, so kept now, whatever happens next.
          seam.keep(world)
        }
      }
      if (world.status === "crashed" && crashAt >= 0 && time - crashAt > CRUMPLE) afterCrash()
      draw(dt)
    } else if (screen === "title") {
      const a = autopilot(world)
      if (a) world.input(a)
      world.update(dt)
      onEvents()
      // A calm loop behind the title: back to the start after a while.
      if (world.distance > BIOME_LEN * 5) world = attractWorld()
      draw(dt)
    } else if (screen === "countdown") {
      const before = Math.ceil(countLeft)
      countLeft -= dt
      const after = Math.ceil(countLeft)
      if (countLeft <= 0) {
        setScreen("play")
        hud.hidden = false
        sound.report("run")
      } else if (after !== before) {
        sound.count(after)
        const el = screenEl.querySelector(".count")
        if (el) el.textContent = String(after)
      }
    } else if (screen === "moment" && momentNext) {
      momentLeft -= dt
      if (momentLeft <= 0) endMoment()
    } else draw(dt)
    govern(now)
  })

  // ─── Keys outside play ─────────────────────────────────────────────────────

  window.addEventListener("keydown", (event) => {
    if (screen !== "play" && screen !== "countdown" && event.key.startsWith("Arrow")) {
      // The arrows a child runs with choose a button too.
      const buttons = [...screenEl.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.disabled)
      if (buttons.length === 0) return
      event.preventDefault()
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const step = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1
      buttons[at < 0 ? 0 : (at + step + buttons.length) % buttons.length]?.focus({ preventScroll: true })
      return
    }
    if (event.key === "Escape") {
      if (screen === "wardrobe" || screen === "missions") showTitle()
      else if (screen === "moment") endMoment()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "title") {
        event.preventDefault()
        startRun()
      } else if (screen === "results") {
        event.preventDefault()
        startRun()
      } else if (screen === "moment") {
        event.preventDefault()
        endMoment()
      }
    }
  })

  // ─── Host events ───────────────────────────────────────────────────────────

  function applySettings(): void {
    const el = document.documentElement
    el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    el.setAttribute("data-scheme", arcade.settings.scheme)
  }

  arcade.on("settings", () => {
    applySettings()
    previews.clear()
    resize()
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("wallet", () => {
    if (screen === "wardrobe") showWardrobe(true)
  })
  arcade.on("owned", () => {
    if (screen === "wardrobe") showWardrobe(true)
  })
  arcade.on("problems", () => {
    if (screen === "results") showResults(true)
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") toast("Almost time!", "clock")
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && !grace) {
      grace = true
      if (screen === "play") toast("Last run!", "flag")
    }
  })
  // Held by the host: every CSS animation stops where it is, and goes on after.
  let held: Animation[] = []
  // The page may be going for good: what the run has gathered is kept.
  const keepNow = () => {
    if (screen === "play" && !attract && !runOver && !arcade.over) seam.keep(world)
  }
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && keepNow())
  window.addEventListener("pagehide", keepNow)
  arcade.on("pause", () => {
    controls.release()
    if (!attract && !runOver) seam.keep(world)
    held = document.getAnimations().filter((a) => a.playState === "running")
    for (const a of held) a.pause()
  })
  arcade.on("resume", () => {
    for (const a of held) a.play()
    held = []
    if (screen === "play") world.wake()
  })
  arcade.on("time-up", () => {
    controls.release()
    momentNext = null
    if (!attract && !runOver) {
      // The open run ends now, with its score.
      finish("time-up")
    } else showEnd()
    still = false
    draw(0)
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  showTitle()

  void (async () => {
    // Whenever the save comes, a title still up is drawn from it, in the land the next run begins in.
    const loading = seam.load().then((changed) => {
      if (!changed || screen !== "title") return
      attract = false
      showTitle()
    })
    // A host that never answers does not keep a child waiting for ever.
    await Promise.race([loading, new Promise<void>((resolve) => setTimeout(resolve, PATIENCE_MS))])
    seam.giveUp()
    if (eager && screen === "title") startRun()
  })().catch((error: unknown) => console.error("[foldfox] could not load the save", error))

  void grace
}
