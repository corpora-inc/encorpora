// Foldfox: the screens, and the kit's events wired to them.
//
// Title → a run → (a crash: carry on?) → the run's card → again. The save,
// rounds, problems, missions and the wardrobe's shop live in `seam.ts`,
// tested against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { BIOME_NAMES } from "../biomes.ts"
import { type Mission, missionIcon, missionText, PER_RANK, progressOf, shownAfterRun } from "../missions.ts"
import { autopilot } from "../sim/autopilot.ts"
import { laneX, type Move } from "../sim/physics.ts"
import { BIOME_LEN } from "../sim/track.ts"
import { emptyCounts, World } from "../sim/world.ts"
import { type Earn, nextPal, type PalId, type Piece, type Shelf, SHELVES } from "../wardrobe.ts"
import { drawPal, drawRunner, type PaperLook, paperLook } from "./art.ts"
import { gainText, h } from "./dom.ts"
import { createControls } from "./input.ts"
import { type Look as SceneLook, Renderer } from "./render.ts"
import { type OfferAnswer, type RunResult, Seam } from "./seam.ts"
import { Sound } from "./sound.ts"

type Screen = "title" | "play" | "revive" | "moment" | "countdown" | "results" | "wardrobe" | "missions" | "end"

const SHELF_NAMES: readonly (readonly [Shelf, string])[] = [
  ["animals", "Animals"],
  ["papers", "Paper"],
  ["trails", "Trails"],
  ["pals", "Pals"],
]

/** Seconds the crumple plays before what comes next. */
const CRUMPLE = 0.95
/** Seconds the carry-on offer waits before the run's card. */
const REVIVE_WAIT = 8
/** A moment that says what a problem meant: this long, or a tap. */
const MOMENT = 1.25

/** Where the stress load starts: deep in, at night, at speed. */
const STRESS_FROM = BIOME_LEN * 4 + 40

export function startFoldfox(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Foldfox" })
  const hud = h("div", { class: "hud", attrs: { hidden: "" } })
  const toasts = h("div", { class: "toasts", attrs: { "aria-live": "polite" } })
  const hint = h("div", { class: "hint", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "hint-arrow" }))
  const screenEl = h("div", { class: "screen" })
  root.replaceChildren(canvas, hud, hint, toasts, screenEl)

  const renderer = new Renderer(canvas)
  const sound = new Sound(
    () => arcade.audio(),
    () => arcade.settings.sound,
  )
  const seam = new Seam(arcade)
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const stress = arcade.settings.stress

  let screen: Screen = "title"
  let world: World = attractWorld()
  let attract = true
  let crashAt = -1
  let still = false
  let time = 0
  let lastResult: RunResult | null = null
  let lastAnswer: OfferAnswer | null = null
  let shelf: Shelf = "animals"
  let liveCheck = 0
  let bestShown = false
  let grace = false
  /** The run on screen has been finished (its card shown, its round ended). */
  let runOver = true

  function attractWorld(): World {
    return new World({ seed: 7, invincible: true, learned: ["jump", "slide", "lane"] })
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
    })
    // Still screens draw once: the scene behind a card does not move.
    if (dimmed() || screen === "countdown") still = true
  }

  const redraw = () => {
    still = false
    draw(0)
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    screen = next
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
    const best = seam.save.best
    const heads = seam.save.heads
    sound.startMusic(world.biomeIndex, 0.3)
    setScreen(
      "title",
      h("div", { class: "top-row" }, best > 0 ? h("div", { class: "badge best", label: "Best" }, h("span", { class: "i-crown" }), h("span", { text: format(best) })) : h("span"), rankBadge()),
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
        h("button", { class: "tile", on: () => showWardrobe() }, h("span", { class: "icon i-shirt" }), h("span", { text: "Wardrobe" })),
      ),
    )
  }

  /** Three dots: which missions are done. */
  const missionDots = () => h("span", { class: "dots", attrs: { "aria-hidden": "true" } }, ...seam.save.missions.map((m) => h("span", { class: m.d ? "dot on" : "dot" })))

  const missionRow = (m: Mission, value: number, fresh: boolean) =>
    h(
      "div",
      { class: `mission${m.d ? " done" : ""}${fresh ? " fresh" : ""}` },
      h("span", { class: `icon ${missionIcon(m.k)}` }),
      h("span", { class: "mission-text", text: missionText(m) }),
      h("span", { class: "mission-bar", attrs: { style: `--p:${Math.min(1, value / m.t)}` } }),
      h("span", { class: m.d ? "check on" : "check", label: m.d ? "Done" : `${format(value)} of ${format(m.t)}` }),
    )

  const rankBar = () => {
    const into = seam.save.done % PER_RANK
    return h(
      "div",
      { class: "rank-bar" },
      h("span", { class: "rank-mark", text: `×${seam.multiplier}` }),
      h("span", { class: "rank-steps" }, ...[0, 1, 2].map((i) => h("span", { class: i < into ? "step on" : "step" }))),
      h("span", { class: "rank-next", text: `×${seam.multiplier + 1}` }),
    )
  }

  function showMissions(): void {
    sound.click()
    setScreen(
      "missions",
      h("div", { class: "bar" }, rankBadge(), h("div", { class: "bar-title", text: "Missions" }), h("button", { class: "close-x", label: "Close", on: () => showTitle() })),
      h("div", { class: "mission-list" }, ...seam.save.missions.map((m) => missionRow(m, progressOf(m, emptyCounts(), 0), false)), rankBar()),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // The wardrobe.

  const earnText = (earn: Earn) =>
    "rank" in earn ? `×${earn.rank + 1}` : "stars" in earn ? `${format(earn.stars)}★` : "pals" in earn ? `${Math.min(seam.save.pals, earn.pals)}/${earn.pals}` : `${format(earn.far)} m`
  const earnLabel = (earn: Earn) =>
    "rank" in earn
      ? `reach ×${earn.rank + 1}`
      : "stars" in earn
        ? `${format(earn.stars)} stars grabbed`
        : "pals" in earn
          ? `${Math.min(seam.save.pals, earn.pals)} of ${earn.pals} pal pieces found`
          : `run ${format(earn.far)} m`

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
        drawRunner(g, size, size * 1.86, (size * 2) / 2.3, animal, paper, { phase: 0.7, slide: 0, air: false, lean: 0, squash: 1, crumple: 0, plane: false, time: 0 })
        const keep = document.createElement("canvas")
        keep.width = c.width
        keep.height = c.height
        keep.getContext("2d")?.drawImage(c, 0, 0)
        previews.set(key, keep)
      }
    }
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
  const paperFace = (id: string) => h("span", { class: `paper-chip ${id}` })

  function showWardrobe(): void {
    sound.click()
    const l = seam.look()
    const items = seam.shop(shelf)
    const pieces = SHELVES[shelf]
    const buy = async (id: string) => {
      const answer = await seam.buy(shelf, id)
      if (answer === "bought") sound.gift()
      else if (answer !== null && answer !== "declined") console.warn(`[foldfox] the host did not sell ${id} (${answer})`)
      if (screen === "wardrobe") showWardrobe()
      await seam.settled()
      if (screen === "wardrobe") showWardrobe()
    }
    const swatches = items.map((item, i) => {
      const piece = pieces[i] as Piece
      const face =
        shelf === "animals"
          ? preview(piece.id as SceneLook["animal"], paperLook(piece.id as SceneLook["animal"], l.paper), 44)
          : shelf === "papers"
            ? paperFace(piece.id)
            : shelf === "trails"
              ? trailFace(piece.id)
              : palFace(piece.id)
      const label = item.have ? item.name : [item.name, item.earn ? earnLabel(item.earn) : null, item.price !== null ? `${format(item.price)} points` : null].filter((x) => x !== null).join(", ")
      const parts = [
        face,
        h("span", { class: "swatch-name", text: item.name }),
        item.have
          ? null
          : h(
              "span",
              { class: "deal" },
              item.price === null ? null : h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(item.price) })),
              item.earn ? h("span", { class: "earn" }, h("span", { class: "lock" }), h("span", { text: earnText(item.earn) })) : null,
            ),
      ]
      const props = { class: `swatch${item.chosen ? " on" : ""}${item.have ? "" : " shop"}`, label }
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
              showWardrobe()
              screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
            },
            attrs: { role: "tab", "aria-selected": String(id === shelf) },
          },
          h("span", { class: "tab-name", text: name }),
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
        h("div", { class: "hero" }, shelf === "pals" && lk.pal !== "none" ? palFace(lk.pal) : preview(lk.animal, lk.paper, 60), h("div", { class: `hero-trail ${lk.trail}` })),
        h("div", { class: "shelf" }, ...swatches),
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── A run ─────────────────────────────────────────────────────────────────

  function startRun(): void {
    if (arcade.over) return
    const start = seam.startRun()
    if (!start) return
    attract = false
    runOver = false
    crashAt = -1
    bestShown = false
    lastAnswer = null
    renderer.particles.clear()
    world = stress
      ? new World({ seed: 99, stress: true, from: STRESS_FROM, multiplier: start.multiplier })
      : new World({ seed: start.seed, headStart: start.headStart, learned: start.learned, multiplier: start.multiplier })
    controls.release()
    toasts.replaceChildren()
    setScreen("play")
    hud.hidden = false
    hudState.score = -1
    sound.startMusic(world.biomeIndex, 0.55)
    if (start.headStart) {
      toast("Paper plane start!", "plane")
      sound.power()
      sound.flying(true)
    }
  }

  const playing = () => screen === "play" && !arcade.paused && !arcade.over && world.status === "running"

  const controls = createControls(canvas, playing, (action) => world.input(action))

  // The title's scene is a Run button too.
  canvas.addEventListener("pointerdown", (event) => {
    if (screen !== "title" || arcade.over) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    startRun()
  })

  function crashed(): void {
    crashAt = time
    hud.classList.add("out")
    sound.flying(false)
  }

  /** After the crumple: carry on, or the run's card. */
  function afterCrash(): void {
    if (arcade.over) return
    if (seam.canRevive()) showRevive()
    else finish("crash")
  }

  let reviveLeft = 0

  function showRevive(): void {
    reviveLeft = REVIVE_WAIT
    hud.hidden = true
    setScreen(
      "revive",
      h(
        "div",
        { class: "card revive-card" },
        h("div", { class: "revive-score", text: format(world.score) }),
        h(
          "button",
          { class: "primary carry", on: () => void carryOn() },
          h("span", { class: "ring", attrs: { style: `--wait:${REVIVE_WAIT}s` } }),
          h("span", { class: "i-unfold" }),
          h("span", { class: "carry-text", text: "Solve one to keep running" }),
        ),
        h("button", { class: "secondary done", on: () => finish("crash"), label: "Finish the run" }, h("span", { class: "flag-icon" }), h("span", { text: "Finish" })),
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
      moment("Unfolded!", "good", answer.seconds, "i-unfold", () => {
        world.revive()
        crashAt = -1
        hud.classList.remove("out")
        countdown()
      })
      sound.gift()
    } else if (answer.outcome === "incorrect") {
      moment("Next time!", "soft", answer.seconds, "i-leaf", () => finish("crash"))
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
      h("span", { class: `moment-mark ${icon} big` }),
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
    setScreen("countdown", h("div", { class: "count", text: "3" }))
    hud.hidden = false
    sound.count(false)
  }

  function finish(ending: "crash" | "time-up"): void {
    if (runOver) return
    runOver = true
    hud.classList.remove("out")
    sound.flying(false)
    sound.stopMusic()
    lastResult = seam.finishRun(world, ending)
    if (arcade.over || ending === "time-up") {
      showEnd()
      return
    }
    seam.offerAfterRun()
    showResults(false)
  }

  function showResults(refresh: boolean): void {
    const r = lastResult
    if (!r) return
    hud.hidden = true
    const gift = seam.pending
    const answer = lastAnswer?.kind === "chest" ? lastAnswer : null
    const card = h(
      "div",
      { class: "card result-card" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-score", text: format(r.score) }),
        r.best ? h("div", { class: "result-best" }, h("span", { class: "i-crown" }), h("span", { text: "New best!" })) : seam.save.best > 0 ? h("div", { class: "result-prev", text: `Best ${format(seam.save.best)}` }) : null,
        h(
          "div",
          { class: "result-stats" },
          h("span", { class: "chip-stat" }, h("span", { class: "i-run small" }), h("span", { text: `${format(r.distance)} m` })),
          h("span", { class: "chip-stat" }, h("span", { class: "i-star small" }), h("span", { text: format(r.stars) })),
        ),
      ),
      h(
        "div",
        { class: "result-side" },
        h("div", { class: "mission-list compact" }, ...[...lastMissions(r)].map(([m, fresh]) => missionRow(m, shownAfterRun(m, world.counts, world.distance), fresh && !refresh)), rankBar()),
        r.rankUp !== null && !refresh ? h("div", { class: "reward rank-up", text: `Rank up! ×${r.rankUp + 1}` }) : null,
        r.unlocked.length > 0 ? h("div", { class: "reward unlock", text: `New: ${r.unlocked.map((p) => p.name).join(", ")}` }) : null,
        answer?.gift ? h("div", { class: "reward gift-won" }, h("span", { class: "i-plane small" }), h("span", { text: "Paper plane start next run!" })) : null,
        answer && answer.outcome === "incorrect" ? h("div", { class: "reward stayed" }, h("span", { class: "gift-icon" }), h("span", { text: "The gift stays wrapped" })) : null,
        answer && answer.seconds > 0 ? h("div", { class: "reward time" }, h("span", { class: "clock-icon" }), h("span", { text: `${gainText(answer.seconds)} more time` })) : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => showTitle(), label: "Home" }, h("span", { class: "i-home" })),
          h("button", { class: "secondary round", on: () => showWardrobe(), label: "Wardrobe" }, h("span", { class: "i-shirt" })),
          h("button", { class: "primary again", on: () => startRun() }, h("span", { class: "again-icon" }), h("span", { text: "Again" })),
        ),
        gift ? h("button", { class: "offer", on: () => void openGift() }, h("span", { class: "gift-icon" }), h("span", { text: "Solve one to open the gift" })) : null,
      ),
    )
    setScreen("results", card)
    if (!refresh) {
      if (r.rankUp !== null) sound.rank()
      else if (r.best) sound.mission()
    }
  }

  /** The missions to show on the card: the ones done this run (fresh) in their old slots, else today's. */
  function lastMissions(r: RunResult): [Mission, boolean][] {
    const done = r.completed.map((m) => [m, true] as [Mission, boolean])
    const rest = seam.save.missions.filter((m) => !r.completed.includes(m)).map((m) => [m, false] as [Mission, boolean])
    return [...done, ...rest].slice(0, 3)
  }

  async function openGift(): Promise<void> {
    if (screen !== "results") return
    const answer = await seam.takeGift()
    if (!answer || arcade.over) return
    if (answer.outcome === "correct") {
      lastAnswer = answer
      sound.gift()
      moment("Paper plane start!", "good", answer.seconds, "i-plane", () => showResults(true))
    } else if (answer.outcome === "incorrect") {
      lastAnswer = answer
      sound.gentle()
      moment("The gift stays wrapped", "soft", answer.seconds, "gift-icon", () => showResults(true))
    } else showResults(true)
  }

  function showEnd(): void {
    hud.hidden = true
    toasts.replaceChildren()
    hint.hidden = true
    sound.stopMusic()
    sound.flying(false)
    const v = seam.visit
    const lines: HTMLElement[] = []
    if (v.runs > 0) lines.push(h("p", { class: "end-line" }, h("span", { class: "i-run small" }), h("span", { text: `${format(v.far)} m furthest` })))
    if (v.stars > 0) lines.push(h("p", { class: "end-line" }, h("span", { class: "i-star small" }), h("span", { text: format(v.stars) })))
    if (v.missions > 0) lines.push(h("p", { class: "end-line" }, h("span", { class: "i-flag small" }), h("span", { text: `${v.missions} mission${v.missions === 1 ? "" : "s"}` })))
    setScreen("end", h("div", { class: "card end-card" }, h("div", { class: "end-title", text: "Time’s up. Great running!" }), ...lines))
  }

  // ─── The HUD ───────────────────────────────────────────────────────────────

  const scoreEl = h("span", { class: "score-num", text: "0" })
  const multEl = h("span", { class: "mult" })
  const starsEl = h("span", { class: "stars-num", text: "0" })
  const powersEl = h("div", { class: "powers" })
  hud.append(h("div", { class: "hud-score" }, scoreEl, multEl), h("div", { class: "hud-stars" }, h("span", { class: "i-star" }), starsEl), powersEl)
  const hudState = { score: -1, stars: -1, at: 0, powers: "" }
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
    if (world.counts.stars !== hudState.stars) {
      hudState.stars = world.counts.stars
      starsEl.textContent = format(world.counts.stars)
    }
    // Power-up chips with a ring that empties.
    const active: string[] = []
    for (const kind of ["plane", "fan", "gold"] as const) if (world.power[kind] > 0 && world.power[kind] < 1e6) active.push(kind)
    if (world.guard && !stress) active.push("crane")
    const key = active.join(",")
    if (key !== hudState.powers) {
      hudState.powers = key
      powersEl.replaceChildren(
        ...active.map((kind) => {
          let chip = powerChips.get(kind)
          if (!chip) {
            chip = h("span", { class: `power-chip ${kind}` }, h("span", { class: `i-${kind}` }))
            powerChips.set(kind, chip)
          }
          return chip
        }),
      )
    }
    for (const kind of active) {
      if (kind === "crane") continue
      const total = kind === "plane" ? 8.5 : kind === "fan" ? 9 : 10
      const left = world.power[kind as "plane"]
      const chip = powerChips.get(kind)
      chip?.style.setProperty("--t", String(Math.min(1, left / total).toFixed(2)))
      chip?.classList.toggle("ending", left < 2)
    }
    if (!bestShown && seam.save.best > 0 && score > seam.save.best && seam.save.runs > 0) {
      bestShown = true
      toast("New best!", "crown")
    }
  }

  function toast(text: string, icon: string): void {
    const el = h("div", { class: "toast" }, h("span", { class: `i-${icon} small` }), h("span", { text }))
    toasts.append(el)
    while (toasts.children.length > 2) toasts.firstElementChild?.remove()
    setTimeout(() => el.remove(), 2600)
  }

  let hintMove: string | null = null

  function updateHint(): void {
    const t = world.teaching
    const show = screen === "play" && t !== null && world.timeScale < 0.7
    const move = show && t ? (t.move === "lane" ? (t.dir < 0 ? "left" : "right") : t.move === "jump" ? "up" : "down") : null
    if (move === hintMove) return
    hintMove = move
    hint.hidden = move === null
    hint.className = `hint${move ? ` ${move}` : ""}${controls.lastWasKey ? " keys" : ""}`
    if (move) sound.teach()
  }

  // ─── World events: sound, paper, shake ─────────────────────────────────────

  const CONFETTI = ["#ff6b6b", "#ffd23f", "#4fb3ff", "#7be08a", "#ff7aa8"]

  function onEvents(): void {
    const r = world.runner
    for (const e of world.drain()) {
      if (attract && e.type !== "biome") continue
      switch (e.type) {
        case "jump":
          sound.jump()
          renderer.bounce(1.22)
          renderer.puff(r.x, r.support, r.z, 3, "rgba(255,255,255,0.7)")
          break
        case "land":
          sound.land(e.hard)
          renderer.bounce(e.hard ? 0.68 : 0.8)
          renderer.puff(r.x, r.support, r.z, e.hard ? 6 : 3, "rgba(255,255,255,0.75)")
          break
        case "slide":
          sound.slide()
          renderer.bounce(0.85)
          renderer.puff(r.x, r.support, r.z, 4, "rgba(255,255,255,0.7)")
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
          if (e.kind === "plane") sound.flying(true)
          break
        case "power-end":
          if (e.kind === "plane") sound.flying(false)
          sound.powerEnd()
          break
        case "guard":
          sound.guard()
          renderer.burst(laneX(e.obstacle.lane), 1, e.obstacle.z, 26, ["#ffffff", "#7be08a", "#ffd23f"], 6)
          renderer.shake(5)
          renderer.flashOnce(0.28)
          break
        case "crash":
          sound.crash()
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
          renderer.label(`+${e.bonus}`, r.x, r.y + 2.1, r.z, "#ffffff")
          break
        case "pal": {
          sound.pal()
          renderer.ring(e.x, e.y, e.z, "#c58bff")
          renderer.burst(e.x, e.y, e.z, 16, ["#b46cff", "#ff5fa2", "#ffffff"], 4)
          const found = seam.save.pals + world.counts.pals
          const next = nextPal(found - 1)
          toast(next ? `${next.pal.name} ${Math.min(found, next.need)}/${next.need}` : "Pal piece!", "pal")
          break
        }
        case "biome":
          if (!attract) {
            sound.biome()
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
    for (const kind of ["plane", "fan", "gold"] as const) {
      const left = world.power[kind]
      if (left > 0 && left < 2) n += Math.floor((2 - left) * 2) + 1
    }
    return n
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  arcade.loop((dt) => {
    const now = performance.now()
    time += dt
    if (screen === "play") {
      if (stress || attract) {
        const a = autopilot(world)
        if (a) world.input(a)
      }
      const before = endingTicks()
      world.update(dt)
      if (!stress && endingTicks() > before) sound.warn(Math.min(world.power.plane || 9, world.power.fan || 9, world.power.gold || 9))
      onEvents()
      sound.tick(world.speed)
      updateHud(now)
      updateHint()
      liveCheck -= dt
      if (liveCheck <= 0 && !stress) {
        liveCheck = 0.25
        for (const m of seam.liveMissions(world)) {
          toast(missionText(m), "check")
          sound.mission()
        }
      }
      if (world.status === "crashed" && crashAt >= 0 && time - crashAt > CRUMPLE) afterCrash()
      draw(dt)
    } else if (screen === "title") {
      const a = autopilot(world)
      if (a) world.input(a)
      world.update(dt)
      onEvents()
      sound.tick(world.speed * 0.9)
      // A calm loop behind the title: back to the start after a while.
      if (world.distance > BIOME_LEN * 5) world = attractWorld()
      draw(dt)
    } else if (screen === "countdown") {
      const before = Math.ceil(countLeft)
      countLeft -= dt
      const after = Math.ceil(countLeft)
      if (countLeft <= 0) {
        sound.count(true)
        setScreen("play")
        hud.hidden = false
        sound.startMusic(world.biomeIndex, 0.55)
      } else if (after !== before) {
        sound.count(false)
        const el = screenEl.querySelector(".count")
        if (el) el.textContent = String(after)
      }
    } else if (screen === "revive") {
      reviveLeft -= dt
      if (reviveLeft <= 0) finish("crash")
    } else if (screen === "moment" && momentNext) {
      momentLeft -= dt
      if (momentLeft <= 0) endMoment()
    } else draw(dt)
    govern(now)
  })

  // ─── Keys outside play ─────────────────────────────────────────────────────

  window.addEventListener("keydown", (event) => {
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
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("owned", () => {
    if (screen === "wardrobe") showWardrobe()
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
  arcade.on("pause", () => {
    controls.release()
    held = document.getAnimations().filter((a) => a.playState === "running")
    for (const a of held) a.pause()
  })
  arcade.on("resume", () => {
    for (const a of held) a.play()
    held = []
  })
  arcade.on("time-up", () => {
    controls.release()
    momentNext = null
    if (!attract && !runOver) {
      // The open run ends now, with its score.
      finish("time-up")
    } else showEnd()
    sound.stopMusic()
    sound.flying(false)
    still = false
    draw(0)
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  showTitle()

  void (async () => {
    if ((await seam.load()) && screen === "title") showTitle()
  })().catch((error: unknown) => console.error("[foldfox] could not load the save", error))

  void grace
}
