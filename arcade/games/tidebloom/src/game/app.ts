// Tidebloom: the screens, and the kit's events wired to them.
//
// Home (Play, Levels, Endless, Today, Cove, Wardrobe) → a pool → its card →
// the next. The save, rounds, offers and the shop live in `seam.ts`, tested
// against a fake Arcade; the pool in play lives in `play.ts`; this file draws
// the screens around them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Settle } from "../../../../parts/input/index.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { Board, SLEEPER } from "../core/board.ts"
import { friendOf, GLOW, SPECIES, type Species } from "../core/creatures.ts"
import { dailyMaker } from "../core/daily.ts"
import { Game, type MoveResult, type Over } from "../core/game.ts"
import { goalText } from "../core/goals.ts"
import { LEVELS, LEVELS_PER_WORLD, type LevelRef, type Look, WORLDS } from "../core/levels.ts"
import { parsePool } from "../core/pool.ts"
import { carefulMove, carelessMove, middleMove } from "../core/players.ts"
import { Rng } from "../core/rng.ts"
import { POOLS, shapeByName } from "../core/shapes.ts"
import { type Treasure, TREASURES } from "../core/treasures.ts"
import { endlessOpen, friendsFound, glowsFound, levelOpen, levelWaiting, nextPool, OPEN_AFTER, today, totalShells, treasuresOf } from "../save.ts"
import { type Earn, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { drawCreature } from "./creatures-art.ts"
import { coveScene } from "./cove.ts"
import { type Current, Desk, type News } from "./desk.ts"
import { h, icon } from "./dom.ts"
import type { SplashKind } from "./fx.ts"
import { Hud, RUN_GOAL_ICON, short } from "./hud.ts"
import { ic, paintIcon } from "./icons.ts"
import type { Insets } from "./layout.ts"
import { PlayView } from "./play.ts"
import { drawBud, drawKelp, drawPearl } from "./scenery.ts"
import { type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { moves } from "../core/solver.ts"
import { PIECE_SKINS, POOL_SKINS, pieceSkin, poolSkin, SPLASH_SKINS } from "./skins.ts"
import type { ScoreState } from "./score.ts"
import { attachMusic } from "../music.ts"
import { Sound } from "./sound.ts"
import { drawTile, roundRect } from "./sprites.ts"
import { drawTreasure } from "./treasures-art.ts"
import { Words } from "./words.ts"

type Screen = "home" | "map" | "wardrobe" | "cove" | "play" | "result" | "moment" | "end"

const SHELVES: readonly (readonly [Shelf, string])[] = [
  ["pieces", "Pieces"],
  ["pool", "Pool"],
  ["splash", "Splash"],
]

/** Seconds as a clock: 75 → "1:15". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_MS = 1300

export function startTidebloom(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Tidebloom" })
  const screenEl = h("div", { class: "screen" })
  const menuEl = h("div", { class: "sheet", attrs: { hidden: "", "data-modal": "" } })
  const toast = h("div", { class: "toast", attrs: { "aria-live": "polite" } })
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("tidebloom needs a 2D canvas")

  const sound = new Sound()
  const seam = new Seam(arcade)
  const desk = new Desk(seam)
  const words = new Words()
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const stress = arcade.settings.stress

  let screen: Screen = "home"
  let mapWorld = 0
  let shelf: Shelf = "pieces"
  let quality = 1
  let menuOpen = false
  /** A look being looked at in the wardrobe, not worn: large, with its price. */
  let trying: Item | null = null

  // One press, one act: the second tap of a double tap, or a key still going, does nothing on the screen it brought up.
  const settle = new Settle()
  const falls = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  window.addEventListener("pointerdown", (event) => {
    if (settle.press(event.clientX, event.clientY, performance.now(), event.pointerId)) falls(event)
  }, true)
  for (const up of ["pointerup", "pointercancel"] as const) window.addEventListener(up, (event) => settle.release(event.pointerId), true)
  window.addEventListener("click", (event) => {
    // Keys and scripts click with no count.
    const { pointerId } = event as PointerEvent
    if (event.detail > 0 && settle.click(pointerId >= 0 ? pointerId : undefined)) falls(event)
  }, true)
  window.addEventListener("keydown", (event) => {
    if ((event.key === " " || event.key === "Enter") && settle.key(event.repeat, performance.now())) falls(event)
  }, true)
  window.addEventListener("keyup", (event) => {
    if (event.key === " " || event.key === "Enter") settle.keyUp(performance.now())
  }, true)

  const looks = () => ({
    pieces: pieceSkin(seam.wearing("pieces")),
    pool: poolSkin(seam.wearing("pool")),
    splash: seam.wearing("splash") as SplashKind,
  })

  const hud = new Hud({
    menu: () => openMenu(),
    hint: () => useHint(),
    undo: () => useUndo(),
    goal: (text) => say(text),
  })
  root.replaceChildren(canvas, hud.root, screenEl, menuEl, toast)

  const view = new PlayView(
    canvas,
    context,
    sound,
    {
      onMove: (r) => onMove(r),
      onOver: (over) => onOver(over),
      flyTarget: () => {
        const el = screen === "play" ? hud.flyTarget() : null
        const c = canvas.getBoundingClientRect()
        if (!el) return { x: c.width - 40, y: 40 }
        const r = el.getBoundingClientRect()
        return { x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top }
      },
      onLanded: () => {
        refreshHud(0)
        hud.bump("free")
      },
      visitor: () => {
        const known = SPECIES.filter((sp) => (seam.save.cove[sp.id] ?? 0) > 0)
        const sp = known[Math.floor(Math.random() * known.length)]
        if (!sp) return null
        return (seam.save.glow[sp.id] ?? 0) > 0 && Math.random() < 0.5 ? (friendOf(sp.id + GLOW) ?? sp) : sp
      },
    },
    looks,
    words,
  )

  const insets = (): Insets => {
    const test = (globalThis as { tidebloomInsets?: Insets }).tidebloomInsets
    if (test) {
      const s = document.documentElement.style
      s.setProperty("--arcade-safe-top", `${test.top}px`)
      s.setProperty("--arcade-safe-right", `${test.right}px`)
      s.setProperty("--arcade-safe-bottom", `${test.bottom}px`)
      s.setProperty("--arcade-safe-left", `${test.left}px`)
      return test
    }
    return arcade.settings.safeArea
  }

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const dpr = Math.max(0.75, Math.min(2, window.devicePixelRatio || 1) * quality)
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    view.resize(w, hh, dpr, insets())
    hud.place(view.layout.hud, view.layout.wide, view.layout.roomy)
    const b = view.layout.board
    const rs = root.style
    rs.setProperty("--bx", `${b.x}px`)
    rs.setProperty("--by", `${b.y}px`)
    rs.setProperty("--bw", `${b.w}px`)
    rs.setProperty("--bh", `${b.h}px`)
    root.classList.toggle("wide", view.layout.wide)
    view.invalidate()
    view.draw()
  }

  // ─── Quality: a slow device draws fewer pixels, then fewer particles ───────

  let lastFrameAt = 0
  let frameTime = 1 / 60
  let slowFor = 0
  let fastFor = 0
  const govern = (now: number, drew: boolean) => {
    const gap = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 0
    lastFrameAt = now
    if (!drew || gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    if (frameTime > 1 / 50) {
      slowFor += gap
      fastFor = 0
    } else if (frameTime < 1 / 56) {
      fastFor += gap
      slowFor = 0
    } else slowFor = fastFor = 0
    if (slowFor > 0.8) {
      slowFor = 0
      frameTime = 1 / 50
      if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.25)
        resize()
      } else view.fx.budget = Math.max(0.3, view.fx.budget - 0.25)
    } else if (fastFor > 4) {
      fastFor = 0
      if (view.fx.budget < 1) view.fx.budget = Math.min(1, view.fx.budget + 0.25)
      else if (quality < 1) {
        quality = Math.min(1, quality + 0.25)
        resize()
      }
    }
  }

  // ─── The title's demo ──────────────────────────────────────────────────────

  let demoSeed = 1
  const demoGame = () => {
    const board = parsePool(["........", "...@....", "........", "11111.11", "........", ".....@..", "........", ".2222..2"], ["crab", "star"])
    return new Game({ mode: "endless", board, goals: [], budget: null, pool: POOLS.easy, seed: 1000 + demoSeed++ })
  }
  const showDemo = (look: Look) => {
    view.interactive = false
    view.setGame(demoGame(), look, { demo: true, onDemoOver: () => showDemo(look) })
  }

  // ─── Starting and resuming ─────────────────────────────────────────────────

  const lookOf = (c: Current): Look => (c.kind === "level" ? (WORLDS[c.level.world]?.look ?? "shallows") : c.kind === "daily" ? "garden" : "shallows")

  /** The desk has a pool on it: show it. */
  const table = () => {
    const { current: c, game: g } = desk
    if (!c || !g) return
    closeMenu()
    lastWin = null
    view.interactive = true
    view.setGame(g, lookOf(c), { teach: desk.hintFree })
    resize()
    screen = "play"
    card = ""
    settle.beganSettled(performance.now())
    screenEl.replaceChildren()
    screenEl.hidden = true
    if (c.kind === "endless") hud.setRunGoals(seam.save.goals.list, seam.save.goals.met)
    hud.show(g)
    refreshHud(0)
    if (g.over) onOver(g.over)
  }
  /** A start asked for before the save has come: it waits for it, so it carries on what was kept and never writes over it. */
  let early: (() => unknown) | null = null
  let waited = false
  const LOAD_WAIT_MS = 1500
  const starting = (start: () => unknown) => {
    if (arcade.over) return
    if (!seam.isLoaded && !waited) {
      if (!early) setTimeout(startEarly, LOAD_WAIT_MS)
      early = start
      return
    }
    if (start() !== false) table()
  }
  /** The save is here, or has taken too long. */
  function startEarly(): void {
    waited = true
    const start = early
    early = null
    if (start && screen !== "play") starting(start)
  }
  const startLevel = (level: LevelRef) => starting(() => desk.startLevel(level))
  const startEndless = () => starting(() => desk.startEndless())
  const startDaily = () => starting(() => desk.startDaily())
  const playNext = () => starting(() => desk.playNext())

  /** Leave a puzzle for a menu: it waits where it is. */
  const leave = (to: "map" | "home") => {
    closeMenu()
    const { current } = desk
    if (current?.kind === "level") mapWorld = current.level.world
    desk.leave()
    hud.hide()
    view.release()
    if (to === "map") showMap()
    else showHome()
  }

  // ─── In play ───────────────────────────────────────────────────────────────

  const refreshHud = (dt: number) => {
    if (desk.game) hud.update(desk.game, dt, { pearls: seam.save.pearls, teach: desk.hintFree, canUndo: desk.canUndo, undoFree: desk.undoFree, flying: view.inFlight })
    // The host shows the time in its bar; a host that does not, gets it here.
    const remaining = arcade.clock.remaining
    hud.clock(arcade.settings.hostClock || remaining === null ? null : clockText(remaining))
  }

  function onMove(r: MoveResult): void {
    // Everything the move brought is kept here, a win too: the show comes after.
    for (const goal of desk.settle(r)) {
      hud.setRunGoals(seam.save.goals.list, seam.save.goals.met)
      view.goalMet(goalText(goal))
      sound.good("goal")
    }
    const find = desk.find()
    if (find && r.over === null) showFind(find)
    refreshHud(0)
  }

  function useHint(): void {
    if (screen !== "play" || view.holding) return
    if (desk.hint(view.hinting, () => view.showHint())) refreshHud(0)
  }

  function useUndo(): void {
    if (screen !== "play" || view.holding || !desk.undo()) return
    view.refresh()
    sound.undo()
    refreshHud(0)
  }

  function onOver(over: Over): void {
    if (!desk.game || arcade.over) return
    closeMenu()
    if (over === "won") {
      sound.win()
      seam.offerAfterWin()
      showWon()
      return
    }
    // Only endless ends with no room: a level or today's pool calls the tide.
    sound.over()
    showStuck()
  }

  // ─── Offers: a problem at a pause, never with a piece in hand ──────────────

  let lastWin: { answer: OfferAnswer | null; cheer: string } | null = null
  /** The stuck card's words: one line for as long as the card stays. */
  let fullWord = ""
  /** The host's problem is open, or its answer showing. */
  let asking = false

  async function takeChest(): Promise<void> {
    asking = true
    // The host pauses the loop while its problem is open: the music goes down first.
    reportScore()
    const answer = await seam.ask("chest")
    asking = false
    if (!answer || arcade.over) return
    if (answer.outcome === "declined" || answer.outcome === "unavailable") {
      // Nothing happened: back to the card, the clam still there while problems can be asked.
      showWonAgain()
      return
    }
    if (lastWin) lastWin.answer = answer
    showMoment(answer, () => showWonAgain())
  }

  async function takeWave(): Promise<void> {
    asking = true
    // The host pauses the loop while its problem is open: the music goes down first.
    reportScore()
    const answer = await seam.ask("revive")
    asking = false
    if (arcade.over || !desk.game) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      showStuck(true)
      return
    }
    showMoment(answer, () => {
      const { game } = desk
      if (!game || arcade.over) return
      if (answer.outcome === "correct") {
        const washed = desk.wave()
        backToPool()
        if (washed) view.showWave(washed)
        if (game.over) onOver(game.over)
      } else {
        // The wave did not come: the puzzle ends here, kindly.
        desk.noWave()
        showSummary()
      }
    })
  }

  /** From a card back to the same pool. */
  const backToPool = () => {
    const { game } = desk
    if (!game) return
    screen = "play"
    card = ""
    settle.beganSettled(performance.now())
    screenEl.replaceChildren()
    screenEl.hidden = true
    hud.show(game)
    view.interactive = true
    refreshHud(0)
  }

  /** What a problem's answer meant, in the pool's own way: a second, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const { kind, outcome } = answer
    const good = outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    const word = !good ? words.say(kind === "revive" ? "rest" : "later") : kind === "revive" ? words.say("wave") : answer.gift ? words.say("gift") : `+${answer.pearls} pearls`
    const giftName = good && answer.gift ? itemName(answer.gift) : null
    const art = h("canvas", { class: "moment-art" })
    paintMoment(art, kind, good, answer.gift)
    let done = false
    const go = () => {
      if (done) return
      done = true
      clearInterval(timer)
      if (arcade.over) return
      then()
    }
    const card = h(
      "button",
      { class: `moment-card ${good ? "good" : "soft"}`, label: word, on: go },
      art,
      h("span", { class: "moment-word", text: word }),
      giftName ? h("span", { class: "moment-gift", text: giftName }) : null,
      answer.secondsAdded > 0 ? h("span", { class: "more-time", label: "More time" }, ic("clock", 18), h("span", { text: `+${clockText(answer.secondsAdded)}` })) : null,
    )
    hud.hide()
    setScreen("moment", card)
    const length = MOMENT_MS + (answer.gift ? 500 : 0)
    let shown = 0
    const timer = setInterval(() => {
      if (arcade.paused) return
      shown += 100
      if (shown >= length) go()
    }, 100)
  }

  function paintMoment(c: HTMLCanvasElement, kind: "chest" | "revive", good: boolean, gift: Item | null): void {
    const size = 120
    c.width = size * 2
    c.height = size * 2
    const g = c.getContext("2d")
    if (!g) return
    g.scale(2, 2)
    const glow = g.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2)
    glow.addColorStop(0, good ? "rgba(255, 246, 190, 0.9)" : "rgba(190, 225, 255, 0.6)")
    glow.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = glow
    g.fillRect(0, 0, size, size)
    if (kind === "revive") {
      if (good) {
        g.save()
        g.translate(size * 0.1, size * 0.12)
        paintIcon(g, "wave", size * 0.8)
        g.restore()
      } else {
        // Calm water, and a friend resting on the sand.
        g.fillStyle = "rgba(120, 200, 230, 0.6)"
        g.beginPath()
        g.ellipse(size / 2, size * 0.72, size * 0.4, size * 0.1, 0, 0, Math.PI * 2)
        g.fill()
        drawCreature(g, SPECIES[1] as Species, size / 2, size * 0.55, size * 0.22, "sleep")
      }
      return
    }
    if (good && gift) {
      paintItem(g, gift, size / 2, size / 2, size * 0.38)
      return
    }
    g.save()
    g.translate(size * 0.1, size * 0.1)
    paintIcon(g, good ? "clam-open" : "clam", size * 0.8)
    g.restore()
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  /** Which card is up, where one screen has several: another card is another screen to a finger. */
  let card = ""
  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    const name = `${next} ${children[0]?.classList.item(1) ?? ""}`
    if (name !== card) settle.turned(performance.now(), screen === "play")
    card = name
    screen = next
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    view.invalidate()
  }

  /** Bubbles rising behind a menu: nothing in the game is a photograph. */
  const bubbles = () =>
    h(
      "div",
      { class: "bubbles", attrs: { "aria-hidden": "true" } },
      ...Array.from({ length: 14 }, (_, k) => h("span", { attrs: { style: `--x:${Math.round((k * 61.8) % 100)}%;--w:${6 + ((k * 5) % 13)}px;--t:${7 + ((k * 3) % 8)}s;--d:${-((k * 2.7) % 13).toFixed(1)}s` } })),
    )

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const shellBadge = () => h("div", { class: "badge", label: "Shells" }, ic("shell", 20), h("span", { text: format(totalShells(seam.save)) }))
  const pearlBadge = () => h("div", { class: "badge", label: "Pearls" }, ic("pearl", 20), h("span", { text: format(seam.save.pearls) }))
  const closeX = (on: () => void) => h("button", { class: "close-x", label: "Close", on }, ic("close", 22))

  function showHome(): void {
    hud.hide()
    const next = LEVELS[nextPool(seam.save)] as LevelRef
    const up = desk.next
    showDemo(WORLDS[next.world]?.look ?? "shallows")
    resize()
    const open = endlessOpen(seam.save)
    const r = desk.kept
    const kept = seam.save.pools
    const resumeText = r ? (r.mode === "level" ? `${r.level} · ${LEVELS[r.level - 1]?.data.name ?? ""}` : r.mode === "endless" ? "Endless" : "The day's pool") : up.kind === "endless" ? "Endless" : up.kind === "daily" ? "Today's pool" : null
    const dailyDone = seam.save.daily.date === today()
    const play = h(
      "button",
      { class: "primary play", on: () => playNext() },
      ic("play", 28),
      h("span", { class: "play-text" }, h("span", { class: "play-label", text: r ? "Continue" : "Play" }), h("span", { class: "play-sub", text: resumeText ?? `${next.number} · ${next.data.name}` })),
    )
    const tile = (cls: string, label: string, name: Parameters<typeof ic>[0], text: string, on: () => void, lock: number | null = null, enabled = true) =>
      h(
        "button",
        { class: `tile ${cls}${lock === null ? "" : " locked"}`, label, disabled: lock !== null || !enabled, on },
        ic(name, 30),
        h("span", { class: "tile-text", text }),
        lock === null ? null : h("span", { class: "tile-lock", attrs: { "aria-hidden": "true" } }, ic("lock", 14), h("span", { text: String(lock) })),
      )
    setScreen(
      "home",
      h(
        "div",
        { class: "home-head" },
        h("div", { class: "logo", attrs: { role: "img", "aria-label": "Tidebloom" } }, h("span", { class: "logo-word", text: "Tidebloom" })),
        h("div", { class: "home-badges" }, shellBadge(), pearlBadge()),
      ),
      h("div", { class: "home-play" }, play),
      h(
        "div",
        { class: "home-tiles" },
        h(
          "div",
          { class: "home-row" },
          tile("levels", "Levels", "map", "Levels", () => showMap(next.world)),
          tile("endless", open ? (kept.endless ? "Endless: carry on" : "Endless") : `Endless: win level ${OPEN_AFTER}`, "endless", open && kept.endless ? "Go on" : open && seam.save.best > 0 ? (seam.save.best < 10_000 ? format(seam.save.best) : short(seam.save.best)) : "Endless", () => startEndless(), open ? null : OPEN_AFTER),
          tile("today", open ? (kept.daily ? "The day's pool: carry on" : "Today's pool") : `Today's pool: win level ${OPEN_AFTER}`, "today", open && kept.daily ? "Go on" : open && dailyDone ? "Done" : "Today", () => startDaily(), open ? null : OPEN_AFTER, kept.daily !== null || (desk.daily !== null && desk.daily.date === today())),
          tile("cove", "Cove", "cove", `${friendsFound(seam.save)}/${SPECIES.length}`, () => showCove()),
          tile("style", "Wardrobe", "style", "Style", () => {
            trying = null
            showWardrobe()
          }),
        ),
      ),
    )
  }

  // ─── Levels ────────────────────────────────────────────────────────────────

  const thumbs = new Map<number, HTMLCanvasElement>()
  const thumbnail = (level: LevelRef): HTMLCanvasElement => {
    const cached = thumbs.get(level.index)
    const c = document.createElement("canvas")
    c.className = "thumb"
    c.width = 96
    c.height = 96
    c.setAttribute("aria-hidden", "true")
    const g = c.getContext("2d")
    if (!g) return c
    if (cached) {
      g.drawImage(cached, 0, 0)
      return c
    }
    const board = parsePool(level.data.art, level.data.who ?? [])
    const cell = 96 / Math.max(board.w, board.h)
    const ox = (96 - cell * board.w) / 2
    const oy = (96 - cell * board.h) / 2
    const skin = POOL_SKINS[0] as (typeof POOL_SKINS)[number]
    for (let y = 0; y < board.h; y++) {
      for (let x = 0; x < board.w; x++) {
        const px = ox + x * cell
        const py = oy + y * cell
        if (board.grid.isRock(x, y)) continue
        g.fillStyle = (x + y) % 2 ? skin.sand[0] : skin.sand[1]
        g.fillRect(px, py, cell, cell)
        const i = board.index(x, y)
        const mat = board.mat[i] as number
        if (mat > 0) {
          g.save()
          g.translate(px, py)
          drawTile(g, cell, mat, (PIECE_SKINS[0]?.tones[mat] ?? ["#ccc", "#999", "#666", "#fff"]) as [string, string, string, string], 0, board.isHard(x, y))
          g.restore()
        }
        const u = board.under[i]
        if (u === 1) {
          const sp = friendOf((board.who[i] as number) - 1)
          if (sp) drawCreature(g, sp, px + cell / 2, py + cell / 2, cell * 0.42, "sleep")
        } else if (u === 2) drawBud(g, px, py, cell, "#ff6fa8")
        else if (u === 3) drawPearl(g, px, py, cell)
        if (board.grid.isKelp(x, y)) drawKelp(g, px, py, cell, 0)
      }
    }
    const keep = document.createElement("canvas")
    keep.width = 96
    keep.height = 96
    keep.getContext("2d")?.drawImage(c, 0, 0)
    thumbs.set(level.index, keep)
    return c
  }

  const shellRow = (n: number, size = 18) => h("span", { class: "shells", label: `${n} of 3 shells` }, ...[0, 1, 2].map((i) => ic(i < n ? "shell" : "shell-off", size, "icon shell")))

  function showMap(world = mapWorld): void {
    mapWorld = world
    hud.hide()
    const save = seam.save
    const turn = (to: number, name: "prev" | "next") => {
      const w = WORLDS[to]
      return h(
        "button",
        {
          class: `turn ${name}`,
          label: w ? `${levelOpen(save, to * LEVELS_PER_WORLD) ? "" : "Locked: "}${w.name}` : name === "prev" ? "The first place" : "The last place",
          disabled: !w,
          on: () => {
            sound.click()
            showMap(to)
            const again = screenEl.querySelector<HTMLButtonElement>(`.turn.${name}`)
            ;(again?.disabled ? screenEl.querySelector<HTMLButtonElement>(".turn:not(:disabled)") : again)?.focus({ preventScroll: true })
          },
        },
        ic(name, 24),
      )
    }
    const won = LEVELS.filter((l) => l.world === world).reduce((n, l) => n + (save.lv[String(l.index)]?.s ?? 0), 0)
    const place = h("div", { class: "place" }, h("div", { class: "world-name", text: WORLDS[world]?.name ?? "" }), h("div", { class: "place-shells", label: `${won} of ${LEVELS_PER_WORLD * 3} shells here` }, ic("shell", 16), h("span", { text: `${won}/${LEVELS_PER_WORLD * 3}` })))
    const grid = h("div", { class: "grid" })
    for (const level of LEVELS.filter((l) => l.world === world)) {
      const open = levelOpen(save, level.index)
      const rec = save.lv[String(level.index)]
      grid.append(
        h(
          "button",
          { class: `level${open ? "" : " locked"}${rec?.s ? " done" : ""}`, disabled: !open, on: () => startLevel(level), label: `Level ${level.number}: ${level.data.name}${levelWaiting(save, level.number) ? ", carry on" : ""}` },
          levelWaiting(save, level.number) ? h("span", { class: "level-waiting", attrs: { "aria-hidden": "true" } }, ic("play", 14)) : null,
          h("span", { class: "level-num", text: String(level.number) }),
          thumbnail(level),
          open ? shellRow(rec?.s ?? 0, 16) : ic("lock", 20, "icon level-lock"),
        ),
      )
    }
    showDemo(WORLDS[world]?.look ?? "shallows")
    setScreen("map", h("div", { class: "bar" }, turn(world - 1, "prev"), place, turn(world + 1, "next"), closeX(() => showHome())), h("div", { class: "fill" }, grid), bubbles())
    grid.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true })
  }

  // ─── The cove ──────────────────────────────────────────────────────────────

  function showCove(): void {
    hud.hide()
    const { save } = seam
    const glows = glowsFound(save)
    const found = treasuresOf(save).length
    const count = (name: "friend" | "glow" | "chest", label: string, text: string) =>
      h("div", { class: "badge", label }, name === "chest" ? icon(22, (g, s) => drawTreasure(g, "castle", s / 2, s * 0.94, s * 0.42)) : icon(22, (g, s) => drawCreature(g, (name === "glow" ? friendOf(GLOW + 1) : SPECIES[5]) as Species, s / 2, s / 2, s * (name === "glow" ? 0.3 : 0.42), "happy")), h("span", { text }))
    showDemo("shallows")
    setScreen(
      "cove",
      h(
        "div",
        { class: "bar" },
        h(
          "div",
          { class: "cove-counts" },
          count("friend", `${friendsFound(save)} of ${SPECIES.length} friends`, `${friendsFound(save)}/${SPECIES.length}`),
          glows > 0 ? count("glow", `${glows} shimmering`, String(glows)) : null,
          found > 0 ? count("chest", `${found} of ${TREASURES.length} treasures`, `${found}/${TREASURES.length}`) : null,
        ),
        closeX(() => showHome()),
      ),
      coveScene(save, (sp) => {
        if ((save.cove[sp.id] ?? 0) > 0) sound.freed(sp.id)
        else sound.click()
        openFriend(sp)
      }),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  /** A friend's page: who it is, where it sleeps, how often freed, one true thing about it, and its shimmering form. */
  function openFriend(sp: Species): void {
    const save = seam.save
    const n = save.cove[sp.id] ?? 0
    const shimmer = (save.glow[sp.id] ?? 0) > 0
    const world = WORLDS[sp.world]?.name ?? "the sea"
    const big = icon(120, (g, s) => {
      if (n > 0) drawCreature(g, sp, s / 2, s * 0.54, s * 0.36, "happy", 0.4)
      else {
        g.globalAlpha = 0.25
        g.filter = "brightness(0) invert(1)"
        drawCreature(g, sp, s / 2, s * 0.54, s * 0.36, "sleep")
        g.filter = "none"
        g.globalAlpha = 1
      }
    }, "friend-big")
    const glowArt = icon(64, (g, s) => {
      const form = friendOf(sp.id + GLOW) as Species
      if (shimmer) drawCreature(g, form, s / 2, s * 0.54, s * 0.3, "happy", 1.2)
      else {
        g.globalAlpha = 0.18
        g.filter = "brightness(0) invert(1)"
        drawCreature(g, sp, s / 2, s * 0.54, s * 0.3, "sleep")
        g.filter = "none"
        g.globalAlpha = 1
      }
    }, "friend-glow-big")
    menuOpen = true
    settle.turned(performance.now())
    menuEl.hidden = false
    menuEl.replaceChildren(
      h(
        "div",
        { class: "sheet-card friend-page" },
        closeX(() => closeMenu()),
        h("div", { class: "friend-art" }, big, h("div", { class: `friend-form${shimmer ? " found" : ""}`, label: shimmer ? `${sp.name}, shimmering: found` : "Shimmering form: not found yet" }, glowArt)),
        h(
          "div",
          { class: "friend-words" },
          h("div", { class: "friend-name", text: n > 0 ? sp.name : "Not found yet" }),
          h("div", { class: "friend-where" }, h("span", { class: "chip-stat", text: world }), n > 0 ? h("span", { class: "chip-stat", text: n === 1 ? "Freed once" : `Freed ${format(n)} times` }) : null),
          n > 0 ? h("div", { class: "friend-fact", text: sp.fact }) : h("div", { class: "friend-fact", text: `Asleep somewhere in ${world}.` }),
        ),
      ),
    )
    menuEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── The wardrobe ──────────────────────────────────────────────────────────

  function paintItem(g: CanvasRenderingContext2D, item: Item, cx: number, cy: number, r: number): void {
    if (item.shelf === "pieces") {
      const skin = pieceSkin(item.id)
      const s = r * 0.62
      const at = (x: number, y: number, mat: number, mask: number) => {
        g.save()
        g.translate(cx - s * 1.5 + x * s, cy - s + y * s)
        drawTile(g, s, mat, skin.tones[mat] as [string, string, string, string], mask)
        g.restore()
      }
      at(0, 0, 2, 4)
      at(0, 1, 2, 1 | 2)
      at(1, 1, 2, 8)
      at(2, 0, 1, 4)
      at(2, 1, 1, 1)
      at(1, 0, 7, 0)
      return
    }
    if (item.shelf === "pool") {
      const skin = poolSkin(item.id)
      g.fillStyle = skin.rim[1]
      roundRect(g, cx - r, cy - r, r * 2, r * 2, r * 0.35)
      g.fill()
      const sand = g.createLinearGradient(0, cy - r, 0, cy + r)
      sand.addColorStop(0, skin.sand[0])
      sand.addColorStop(1, skin.sand[1])
      g.fillStyle = sand
      roundRect(g, cx - r * 0.78, cy - r * 0.78, r * 1.56, r * 1.56, r * 0.2)
      g.fill()
      g.fillStyle = skin.groove
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
        roundRect(g, cx - r * 0.74 + x * r * 0.5, cy - r * 0.74 + y * r * 0.5, r * 0.44, r * 0.44, r * 0.1)
        g.fill()
      }
      g.fillStyle = skin.water
      roundRect(g, cx - r * 0.78, cy - r * 0.78, r * 1.56, r * 1.56, r * 0.2)
      g.fill()
      g.fillStyle = skin.speck
      for (let k = 0; k < 6; k++) {
        g.beginPath()
        g.arc(cx - r * 0.6 + ((k * 37) % 10) * r * 0.12, cy - r * 0.5 + ((k * 53) % 9) * r * 0.12, r * 0.04, 0, Math.PI * 2)
        g.fill()
      }
      return
    }
    // A splash, frozen mid-burst.
    const colors: Record<string, string[]> = {
      bubbles: ["#ffffff"],
      sparkle: ["#fff6c0", "#ffffff"],
      fish: ["#ff6f7a", "#ffb13b", "#5cc8ff", "#6fe08a"],
      petals: ["#ffb8d8", "#ffe0ee"],
      snow: ["#ffffff", "#cfeeff"],
      embers: ["#7affd8", "#ff9ad5"],
      gold: ["#ffe27a", "#ffc83a"],
      rainbow: ["#ff6f7a", "#ffb13b", "#ffe55c", "#6fe08a", "#5cc8ff", "#9a7bff"],
    }
    const list = colors[item.id] ?? ["#ffffff"]
    g.fillStyle = "rgba(60, 170, 210, 0.45)"
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3
      const d = r * (0.35 + (k % 3) * 0.2)
      const x = cx + Math.cos(a) * d
      const y = cy + Math.sin(a) * d
      const col = list[k % list.length] as string
      g.fillStyle = col
      g.strokeStyle = col
      g.lineWidth = Math.max(1, r * 0.06)
      if (item.id === "bubbles") {
        g.beginPath()
        g.arc(x, y, r * (0.08 + (k % 3) * 0.04), 0, Math.PI * 2)
        g.stroke()
      } else if (item.id === "fish") {
        g.save()
        g.translate(x, y)
        g.rotate(a)
        g.beginPath()
        g.ellipse(0, 0, r * 0.14, r * 0.07, 0, 0, Math.PI * 2)
        g.moveTo(-r * 0.1, 0)
        g.lineTo(-r * 0.2, -r * 0.07)
        g.lineTo(-r * 0.2, r * 0.07)
        g.fill()
        g.restore()
      } else if (item.id === "sparkle" || item.id === "embers" || item.id === "gold") {
        const s = r * 0.1
        g.beginPath()
        g.moveTo(x, y - s * 2)
        g.quadraticCurveTo(x, y, x + s * 2, y)
        g.quadraticCurveTo(x, y, x, y + s * 2)
        g.quadraticCurveTo(x, y, x - s * 2, y)
        g.quadraticCurveTo(x, y, x, y - s * 2)
        g.fill()
      } else {
        g.save()
        g.translate(x, y)
        g.rotate(a * 2)
        g.beginPath()
        g.ellipse(0, 0, r * 0.12, r * 0.06, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
    }
  }

  const itemName = (item: Item) =>
    item.shelf === "pieces" ? pieceSkin(item.id).name : item.shelf === "pool" ? poolSkin(item.id).name : (SPLASH_SKINS.find((s) => s.id === item.id)?.name ?? item.id)

  const earnIcon = (earn: Exclude<Earn, null>): Parameters<typeof ic>[0] => ("shells" in earn ? "shell" : "friends" in earn ? "cove" : "best" in earn ? "endless" : "today")
  const earnText = (earn: Exclude<Earn, null>) => ("shells" in earn ? format(earn.shells) : "friends" in earn ? format(earn.friends) : "best" in earn ? format(earn.best) : format(earn.daily))
  const earnLabel = (earn: Exclude<Earn, null>) =>
    "shells" in earn ? `${format(earn.shells)} shells` : "friends" in earn ? `${format(earn.friends)} friends found` : "best" in earn ? `${format(earn.best)} points in endless` : `${format(earn.daily)} days of today's pool`

  function swatch(entry: ShopItem, on: boolean): HTMLElement {
    const { item } = entry
    const name = itemName(item)
    const c = icon(56, (g, s) => paintItem(g, item, s / 2, s / 2, s * 0.42), "swatch-art")
    const earn = item.earn
    const label = entry.have ? name : [name, earn ? earnLabel(earn) : null, entry.price !== null ? `${format(entry.price)} points` : null].filter((x) => x !== null).join(", ")
    const parts: (HTMLElement | null)[] = [
      c,
      entry.have || entry.price === null ? null : h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(entry.price) })),
      entry.have || !earn
        ? null
        : h(
            "span",
            { class: "earn" },
            h("span", { class: "earn-bar", attrs: { style: `--fill:${Math.round(nearness(seam.save, earn) * 100)}%` } }),
            ic(earnIcon(earn), 14, "icon earn-icon"),
            h("span", { class: "earn-text", text: earnText(earn) }),
          ),
    ]
    // One the child has goes on at a tap. One not had yet is only looked at: getting it is another button, elsewhere.
    return h("button", { class: `swatch${on ? " on" : ""}${entry.have ? "" : " shop"}`, label, on: entry.have ? () => wear(item) : () => look(item) }, ...parts)
  }

  const look = (item: Item) => {
    trying = item
    sound.click()
    showWardrobe()
    settle.turned(performance.now())
  }

  const wear = (item: Item) => {
    if (!seam.wear(item.shelf, item.id)) return
    trying = null
    sound.click()
    view.repaint()
    showWardrobe()
  }

  const buy = async (item: Item) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") {
      trying = null
      sound.good()
    }
    else if (answer !== null && answer !== "declined") console.warn(`[tidebloom] the host did not sell ${item.id} (${answer})`)
    view.repaint()
    if (screen === "wardrobe") showWardrobe()
    await seam.settled()
    if (screen === "wardrobe") showWardrobe()
  }

  function showWardrobe(): void {
    hud.hide()
    const items = seam.shop(shelf)
    const wearing = seam.wearing(shelf)
    // What is large: a look being looked at, else the one worn.
    const tried = items.find((e) => e.item === trying && !e.have) ?? null
    const large = tried?.item ?? items.find((e) => e.item.id === wearing)?.item
    const preview = icon(120, (g, s) => {
      if (large) paintItem(g, large, s / 2, s / 2, s * 0.42)
    }, "wardrobe-preview")
    const price = tried?.price ?? null
    const get =
      tried && tried.action === "buy" && price !== null
        ? h("button", { class: "primary get", label: `Get ${itemName(tried.item)} for ${format(price)} points`, on: () => void buy(tried.item) }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(price) }))
        : null
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...SHELVES.map(([id, name]) =>
        h(
          "button",
          {
            class: `tab${id === shelf ? " on" : ""}`,
            on: () => {
              if (id === shelf) return
              shelf = id
              trying = null
              sound.click()
              showWardrobe()
              screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
            },
            attrs: { role: "tab", "aria-selected": String(id === shelf) },
          },
          h("span", { class: "tab-name", text: name }),
        ),
      ),
    )
    showDemo("shallows")
    setScreen(
      "wardrobe",
      h("div", { class: "bar" }, tabs, closeX(() => showHome())),
      h(
        "div",
        { class: "wardrobe-body" },
        h("div", { class: "wardrobe-hero" }, preview, h("div", { class: "worn-words" }, h("div", { class: "worn-name", text: large ? itemName(large) : "" }), wallet() ?? shellBadge()), get),
        h("div", { class: "shelf" }, ...items.map((e) => swatch(e, tried ? e === tried : e.item.id === wearing))),
      ),
      bubbles(),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── Cards: won, out of moves, no room, the end of a run ───────────────────

  const friendsRow = (list: readonly number[]) => {
    if (list.length === 0) return null
    const unique = [...new Set(list)].slice(0, 6)
    return h("div", { class: "friends-row", label: `${list.length} friends freed` }, ...unique.map((id) => ic("friend", 34, "icon friend-face", friendOf(id))))
  }

  /** Lines a card has for what is new: a short screen has one. What is not drawn waits for the next card. */
  const newsRoom = () => (window.innerHeight <= 620 ? 1 : 2)
  /** What is new, one line each: a way to play, a place, a look to put on, a treasure in the cove. */
  const newsLines = (news: readonly News[], again: () => void) => {
    const line = (label: string, art: HTMLElement, small: string, name: string) => h("div", { class: "treasure-line", label }, art, h("span", {}, h("span", { class: "treasure-new", text: small }), h("span", { class: "treasure-name", text: name })))
    return news.map((n) => {
      if (n.kind === "look") return wearButton(n.item, again)
      if (n.kind === "treasure") return line(`New in your cove: ${n.treasure.name}`, icon(44, (g, s) => drawTreasure(g, n.treasure.key, s / 2, s * 0.94, s * 0.44, 0.6), "treasure-art"), "New in your cove", n.treasure.name)
      if (n.kind === "place") return line(`A new place: ${n.world.name}`, ic("map", 40, "treasure-art"), "A new place", n.world.name)
      return line("New ways to play: Endless, and a pool for each day", h("span", { class: "open-art" }, ic("endless", 32), ic("today", 32)), "New ways to play", "Endless and Today")
    })
  }

  /** A look just come by, to put on or leave. */
  const wearButton = (item: Item, then: () => void) => {
    const worn = seam.wearing(item.shelf) === item.id
    return h(
      "div",
      { class: "new-look" },
      h("span", { class: "treasure-new", text: `New look: ${itemName(item)}` }),
      h(
        "button",
        {
          class: "secondary wear-gift",
          label: worn ? `Wearing ${itemName(item)}` : `Wear ${itemName(item)}`,
          disabled: worn,
          on: () => {
            if (!seam.wear(item.shelf, item.id)) return
            sound.click()
            view.repaint()
            then()
          },
        },
        icon(36, (g, s) => paintItem(g, item, s / 2, s / 2, s * 0.44)),
        h("span", { text: worn ? "Wearing it" : "Wear it" }),
      ),
    )
  }

  /** What is so of the pool on the table, for the words. */
  const facts = () => {
    const g = desk.game
    if (!g) return {}
    let cells = 0
    let tiles = 0
    for (let y = 0; y < g.board.h; y++) for (let x = 0; x < g.board.w; x++) if (!g.board.grid.isRock(x, y)) {
      cells += 1
      if (g.board.grid.isSolid(x, y)) tiles += 1
    }
    return { friends: g.friends.length, asleep: g.board.count(SLEEPER), tiles, open: g.board.grid.openCells(), filled: tiles / Math.max(1, cells), moves: g.moves, lines: g.lines, pieces: g.tray.filter((id) => id !== null).length }
  }

  function showWon(): void {
    lastWin = { answer: null, cheer: words.say("won", facts()) }
    if (desk.news(newsRoom()).some((n) => n.kind === "treasure")) setTimeout(() => sound.good("treasure"), 1200)
    renderWon(false)
  }

  function showWonAgain(): void {
    renderWon(true)
  }

  function renderWon(again: boolean): void {
    const { game: g, current: c, win } = desk
    const shown = lastWin
    if (!shown || !win || !g || !c) return
    hud.hide()
    view.interactive = false
    const title = c.kind === "level" ? `${c.level.number} · ${c.level.data.name}` : c.kind === "daily" && c.daily.date !== today() ? "A pool from before" : "Today's pool"
    const shells = h("div", { class: `big-shells${again || arcade.settings.reducedMotion ? " still" : ""}`, label: `${win.shells} of 3 shells` }, ...[0, 1, 2].map((i) => h("span", { class: `big-shell${i < win.shells ? " on" : ""}`, attrs: { style: `--i:${i}` } }, ic(i < win.shells ? "shell" : "shell-off", 48))))
    const gift = shown.answer?.gift ?? null
    const after = c.kind === "level" && c.level.index + 1 < LEVELS.length ? (LEVELS[c.level.index + 1] as LevelRef) : null
    const offer = seam.pending === "chest" && seam.canAsk
    const news = desk.news(newsRoom())
    const up = desk.next
    const { days } = seam.save.daily
    const card = h(
      "div",
      { class: "result-card won" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-title", text: title }),
        shells,
        h("div", { class: "cheer", text: shown.cheer }),
        h(
          "div",
          { class: "result-stats" },
          h("span", { class: "chip-stat" }, h("span", { text: g.moves === 1 ? "1 move" : `${g.moves} moves` })),
          g.tides > 0 ? h("span", { class: "chip-stat", label: g.tides === 1 ? "The tide helped once" : `The tide helped ${g.tides} times` }, ic("wave", 18), h("span", { text: `×${g.tides}` })) : null,
          win.pearls > 0 ? h("span", { class: "chip-stat", label: `${win.pearls} pearls` }, ic("pearl", 18), h("span", { text: `+${win.pearls}` })) : null,
          c.kind === "daily" ? h("span", { class: "chip-stat", label: `Days' pools won: ${days}` }, ic("today", 18), h("span", { text: String(days) })) : null,
        ),
        friendsRow(g.friends),
      ),
      h(
        "div",
        { class: "result-side" },
        ...(gift ? [wearButton(gift, () => renderWon(true))] : []),
        ...newsLines(news, () => renderWon(true)).slice(0, gift ? 1 : 2),
        gift
          ? null
          : shown.answer?.pearls
            ? h("div", { class: "reward" }, ic("pearl", 18), h("span", { text: `+${shown.answer.pearls}` }))
            : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leave(c.kind === "level" ? "map" : "home"), label: c.kind === "level" ? "Levels" : "Home" }, ic(c.kind === "level" ? "map" : "home", 24)),
          c.kind === "level" ? h("button", { class: `secondary round again`, on: () => startLevel(c.level), label: "Again" }, ic("again", 24)) : null,
          up.kind === "level" && after && levelOpen(seam.save, after.index) ? h("button", { class: "primary next", on: () => startLevel(after) }, h("span", { text: "Next" }), ic("next", 22)) : h("button", { class: "primary next", on: () => playNext() }, h("span", { text: up.kind === "endless" ? "Endless" : up.kind === "daily" ? "Today" : "Play on" }), ic(up.kind === "endless" ? "endless" : up.kind === "daily" ? "today" : "next", 22)),
        ),
        offer ? markOffer(h("button", { class: "offer", on: () => void takeChest() }, ic("clam", 30), h("span", { text: "Open the clam" }))) : null,
      ),
    )
    setScreen("result", card)
    if (!again) for (let i = 0; i < win.shells; i++) setTimeout(() => sound.shell(i), 300 + i * 220)
  }

  /** No piece fits: undo for a pearl, a wave for a problem, or finish. */
  function showStuck(again = false): void {
    const { game: g } = desk
    if (!g) return
    hud.hide()
    view.interactive = false
    const canWave = seam.canRevive(g.revived)
    if (!canWave && !desk.canUndo) {
      showSummary()
      return
    }
    if (!again || fullWord === "") fullWord = words.say("full", facts())
    const card = h(
      "div",
      { class: "result-card stuck" },
      h("div", { class: "result-main" }, h("div", { class: "result-title", text: fullWord }), h("div", { class: "big-score", text: format(g.score) })),
      h(
        "div",
        { class: "result-side" },
        h(
          "div",
          { class: "result-actions" },
          desk.canUndo
            ? h(
                "button",
                {
                  class: "secondary",
                  label: desk.undoFree ? "Undo" : "Undo for a pearl",
                  on: () => {
                    if (!desk.undo()) return
                    sound.undo()
                    backToPool()
                    view.refresh()
                  },
                },
                ic("undo", 22),
                desk.undoFree ? null : h("span", { class: "cost-inline" }, ic("pearl", 16), h("span", { text: "1" })),
              )
            : null,
          h("button", { class: "secondary", on: () => showSummary() }, h("span", { text: "Done" })),
        ),
        canWave ? markOffer(h("button", { class: "offer wave", on: () => void takeWave() }, ic("wave", 30), h("span", { text: "Call a wave" }))) : null,
      ),
    )
    setScreen("result", card)
  }

  function showSummary(again = ""): void {
    const { game: g } = desk
    const run = desk.finish()
    if (!g || !run) return
    const title = again || words.say("run", facts())
    hud.hide()
    view.interactive = false
    const card = h(
      "div",
      { class: "result-card summary" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-title", text: title }),
        h("div", { class: "big-score", text: format(run.score) }),
        h(
          "div",
          { class: "result-stats" },
          run.best && run.score > 0 ? h("span", { class: "chip-stat best", text: "New best!" }) : run.earlier !== null ? h("span", { class: "chip-stat best", text: `New best: ${format(run.earlier)}` }) : h("span", { class: "chip-stat", text: `Best ${format(seam.save.best)}` }),
          run.pearls > 0 ? h("span", { class: "chip-stat", label: `${run.pearls} pearls` }, ic("pearl", 18), h("span", { text: `+${run.pearls}` })) : null,
        ),
        run.met.length > 0 ? h("div", { class: "goals-met", label: `Goals met: ${run.met.map(goalText).join(", ")}` }, ...run.met.map((goal) => h("span", { class: "chip-stat goal-met" }, ic(RUN_GOAL_ICON[goal.key], 18), h("span", { text: "✓" })))) : null,
        friendsRow(g.friends),
      ),
      h(
        "div",
        { class: "result-side" },
        ...newsLines(desk.news(newsRoom()), () => showSummary(title)),
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leave("home"), label: "Home" }, ic("home", 24)),
          h("button", { class: "secondary round again", on: () => startEndless(), label: "Again" }, ic("again", 24)),
          h("button", { class: "primary next", on: () => playNext() }, h("span", { text: "Next" }), ic("next", 22)),
        ),
      ),
    )
    setScreen("result", card)
    if (!again && run.best && run.score > 0) sound.win()
  }

  function showEnd(): void {
    hud.hide()
    closeMenu()
    const next = LEVELS[nextPool(seam.save)] as LevelRef
    const v = seam.visit
    const row = (name: Parameters<typeof ic>[0], label: string, value: string) => h("div", { class: "end-row" }, ic(name, 22), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    const lines: HTMLElement[] = []
    if (v.won > 0) lines.push(row("map", "Pools won", format(v.won)))
    if (v.shells > 0) lines.push(row("shell", "Shells", `+${v.shells}`))
    if (v.friends > 0) lines.push(row("cove", "Friends freed", `+${v.friends}`))
    if (v.best > 0) lines.push(row("endless", "Endless", format(v.best)))
    const saved = desk.waits
    setScreen(
      "end",
      h(
        "div",
        { class: "result-card end-card" },
        h("div", { class: "end-title", text: "Time’s up!" }),
        lines.length > 0 ? h("div", { class: "end-rows" }, ...lines) : null,
        h("div", { class: "end-next" }, h("span", { text: saved ? "Your pool is saved for next time." : "Next time:" }), saved ? null : h("strong", { text: `${next.number} · ${next.data.name}` })),
      ),
    )
  }

  // ─── The menu inside a pool ────────────────────────────────────────────────

  function openMenu(): void {
    if (screen !== "play" || !desk.game || desk.game.over || arcade.over || menuOpen) return
    menuOpen = true
    settle.turned(performance.now())
    view.release()
    menuEl.hidden = false
    const c = desk.current
    menuEl.replaceChildren(
      h(
        "div",
        { class: "sheet-card" },
        closeX(() => closeMenu()),
        h("button", { class: "primary", on: () => closeMenu() }, ic("play", 22), h("span", { text: "Back to the pool" })),
        h("button", { class: "secondary", on: () => restart() }, ic("again", 22), h("span", { text: "Start again" })),
        c?.kind === "level"
          ? h("button", { class: "secondary", on: () => leave("map") }, ic("map", 22), h("span", { text: "Levels" }))
          : h("button", { class: "secondary", on: () => leave("home") }, ic("home", 22), h("span", { text: "Home" })),
      ),
    )
    menuEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  const restart = () => {
    closeMenu()
    starting(() => desk.restart())
  }

  menuEl.addEventListener("click", (event) => {
    if (event.target === menuEl) closeMenu()
  })

  function closeMenu(): void {
    if (menuOpen) settle.turned(performance.now())
    menuOpen = false
    menuEl.hidden = true
    menuEl.replaceChildren()
  }

  let toastTimer = 0
  let toldGrace = false
  const say = (text: string, ms = 2600) => {
    toast.textContent = text
    toast.classList.add("on")
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => toast.classList.remove("on"), ms)
  }

  /** The tide left something in the cove, in a visit that had brought nothing new: its picture and its name. */
  const showFind = (t: Treasure) => {
    say(`In your cove: ${t.name}`, 4000)
    toast.prepend(icon(40, (g, s) => drawTreasure(g, t.key, s / 2, s * 0.94, s * 0.44, 0.6), "treasure-art"))
    sound.good("treasure")
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  // On the title, the whole pool is a Play button.
  canvas.addEventListener("pointerdown", (event) => {
    if (screen !== "home" || arcade.over) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    playNext()
  })

  window.addEventListener("keydown", (event) => {
    if (arcade.over || arcade.paused) return
    if (screen === "play" && !menuOpen) {
      if (event.target instanceof HTMLButtonElement && (event.key === " " || event.key === "Enter")) return
      if (view.key(event)) {
        event.preventDefault()
        return
      }
      if (event.key === "Escape") openMenu()
      else if (event.key === "h" || event.key === "H") useHint()
      else if (event.key === "z" || event.key === "Z" || event.key === "Backspace") useUndo()
      return
    }
    if (event.key === "Escape") {
      if (menuOpen) closeMenu()
      else if (screen === "map" || screen === "wardrobe" || screen === "cove") showHome()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "home") {
        event.preventDefault()
        playNext()
      } else if (screen === "result") {
        const primary = screenEl.querySelector<HTMLButtonElement>("button.primary")
        if (primary) {
          event.preventDefault()
          primary.click()
        }
      }
    }
  })

  // ─── The loop ──────────────────────────────────────────────────────────────

  // The checks' pilot (tools/layout.ts, tools/shots.ts): plays for the script, as a careful or careless child.
  type Test = {
    pilot?: "careful" | "middle" | "careless" | null
    relayout?: () => void
    aim?: (touch: boolean) => { from: { x: number; y: number }; to: { x: number; y: number } } | null
    /** A finger's drag to each row of the pool, and where the piece in hand would land. */
    rows?: () => ReturnType<PlayView["rows"]>
    held?: () => { x: number; y: number } | null
    level?: (n: number) => void
    restart?: () => void
    endless?: () => void
    /** The game itself, for a script to read. */
    state?: () => { screen: string; over: Over | null; score: number; moves: number; rows: number; card: string }
    /** Any screen, put up for a script. */
    open?: (what: string) => void
  }
  const holder = globalThis as { tidebloomTest?: Test }
  const test: Test = holder.tidebloomTest ?? {}
  holder.tidebloomTest = test
  test.relayout = () => resize()
  test.endless = () => startEndless()
  test.level = (n) => {
    const level = LEVELS[n - 1]
    if (level) startLevel(level)
  }
  test.restart = () => restart()
  test.open = (what) => {
    closeMenu()
    trying = null
    const run = () => {
      desk.startEndless(true)
      const g = desk.game as Game
      g.score = 987_650
      g.swell = g.tide = 3
      g.starRow = 2
      return g
    }
    mapWorld = 0
    if (what === "home") leave("home")
    else if (what === "map") leave("map")
    else if (what === "cove" || what === "wardrobe") {
      leave("home")
      if (what === "cove") showCove()
      else showWardrobe()
    } else if (what === "won" || what === "news") {
      if (what === "news") seam.tell(["place:5", "look:pool:frost", "treasure:lighthouse"])
      desk.startLevel(LEVELS[4] as LevelRef, true)
      const g = desk.game as Game
      g.over = "won"
      desk.settle({ outcome: g.board.sweep(new Uint16Array(g.board.h)), tide: [] })
      table()
    } else if (what === "find") {
      desk.startLevel(LEVELS[4] as LevelRef, true)
      table()
      // The longest name there is.
      showFind(TREASURES.reduce((a, b) => (b.name.length > a.name.length ? b : a)))
    } else if (what === "star") {
      // Half a sea star, and the piece in the tray that makes the other half.
      const g = run()
      g.starRow = 3
      for (let y = 0; y < 6; y++) for (const x of [2, 5, 6]) if (x === 5 || y > 1) g.board.setTile(x, y, 1 + (y % 6), 1 + y)
      g.tray[0] = shapeByName("twin-v").id
      table()
      view.place(0, 5, 6)
    } else if (what === "sprouts") {
      // Two hands put down on one side: kelp has sprouted on the other.
      desk.startEndless(true)
      const g = desk.game as Game
      for (let i = 0; i < 4; i++) {
        const [slot, x, y] = moves(g)[0] ?? [0, 0, 0]
        g.playAhead(slot, x, y)
      }
      table()
    } else {
      const g = run()
      // The longest goals there are, for the fullest bar.
      seam.save.pearls = what === "few pearls" ? 0 : 9999
      if (what === "few pearls") g.score = 0
      else if (what === "goals") seam.save.goals = { ...seam.save.goals, list: [{ key: "score", need: 10_000 }, { key: "barnacles", need: 20 }, { key: "swell", need: 8 }], met: [false, false, false] }
      else g.over = "stuck"
      table()
      if (what === "summary") showSummary()
    }
  }
  // The careful player's next move, as a drag: from its tray slot to where to let go.
  test.aim = (touch) => {
    const { game } = desk
    if (!game || game.over) return null
    const m = carefulMove(game)
    return m ? view.aim(m[0], m[1], m[2], touch) : null
  }
  test.rows = () => view.rows()
  test.held = () => view.held
  test.state = () => ({ screen, over: desk.game?.over ?? null, score: desk.game?.score ?? 0, moves: desk.game?.moves ?? 0, rows: desk.game?.board.h ?? 0, card: `${screen === "play" ? "play" : card}${menuOpen ? ", a sheet" : ""}` })
  if (arcade.settings.pilot) test.pilot = "middle"
  const pilotRng = new Rng(99)
  /** The check's pilot goes from screen to screen by itself: levels, then endless, then levels. */
  let cardClock = 0
  let pilotRounds = 0
  const pilotTurns = (dt: number) => {
    if (screen === "play" || screen === "end" || screen === "moment") cardClock = 0
    cardClock += dt
    if (cardClock < (screen === "home" ? 1.5 : 2.4) || asking) return
    cardClock = 0
    if (screen === "result" && desk.game?.over === "stuck" && screenEl.querySelector(".result-card.stuck")) showSummary()
    else {
      pilotRounds += 1
      if (pilotRounds % 4 === 0) startEndless()
      else playNext()
    }
  }
  let pilotClock = 0

  /** How far through: a pool's goals, or a long run's way to its thousands. */
  const progressOf = (g: Game) => (g.goals.length > 0 ? g.goals.reduce((n, goal) => n + Math.min(1, g.progress(goal.kind) / goal.need), 0) / g.goals.length : Math.min(1, g.score / 3000))
  /** The one place play says what it is like, for the music (`score.ts`). */
  const reportScore = () => {
    const { game, current } = desk
    const b = screen === "home" || screen === "map" || screen === "cove" || screen === "wardrobe" ? null : (game?.board ?? null)
    const state: ScoreState =
      screen === "end" || arcade.over ? "end"
      : asking || screen === "moment" ? "problem"
      : screen === "home" ? "title"
      : screen === "map" || screen === "cove" || screen === "wardrobe" || menuOpen ? "menu"
      : game?.over === "won" ? "win"
      : game?.over === "stuck" ? "stuck"
      : view.tideIn ? "tide"
      : (game?.swell ?? 0) >= 2 ? "swell"
      : "calm"
    let cells = 0
    let open = 0
    if (b) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!b.grid.isRock(x, y)) {
      cells += 1
      if (b.grid.isOpen(x, y)) open += 1
    }
    sound.now({ state, look: b && current ? lookOf(current) : view.look, swell: b ? (game?.swell ?? 0) : 0, full: cells > 0 ? Math.round((1 - open / cells) * 10) / 10 : 0, progress: b && game ? Math.round(progressOf(game) * 10) / 10 : 0 })
  }

  let hudClock = 0
  arcade.loop((dt) => {
    const now = performance.now()
    const { game } = desk
    if (arcade.settings.pilot) pilotTurns(dt)
    reportScore()
    if (test.pilot && screen === "play" && game && !game.over && !menuOpen && !arcade.paused) {
      pilotClock += dt
      if (pilotClock > (arcade.settings.pilot ? 0.85 : 0.3)) {
        pilotClock = 0
        const m = test.pilot === "careful" ? carefulMove(game) : test.pilot === "middle" ? middleMove(game, pilotRng) : carelessMove(game, pilotRng)
        if (m) view.place(m[0], m[1], m[2])
      }
    }
    // A menu covers the whole pool: nothing under it needs drawing.
    const covered = screen === "map" || screen === "cove" || screen === "wardrobe"
    if (covered) {
      lastFrameAt = 0
      return
    }
    view.update(dt)
    view.tick()
    if (screen === "play" && game) {
      hudClock += dt
      if (hudClock > 0.05) {
        refreshHud(hudClock)
        hudClock = 0
      }
    }
    const drew = view.animating
    view.draw()
    govern(now, drew)
  })

  function applySettings(): void {
    const el = document.documentElement
    el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    el.setAttribute("data-scheme", arcade.settings.scheme)
    view.calm = arcade.settings.reducedMotion
    view.fx.calm = arcade.settings.reducedMotion
  }

  // ─── Host events ───────────────────────────────────────────────────────────

  arcade.on("settings", () => {
    applySettings()
    resize()
    if (screen === "map") showMap()
    else if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("wallet", () => {
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("owned", () => {
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("problems", () => {
    // An offer shows only while it can be taken.
    if (screen !== "result" || !desk.game) return
    if (desk.win) renderWon(true)
    else if (screenEl.querySelector(".result-card.stuck")) showStuck(true)
  })
  arcade.on("clock", () => {
    // The visit is nearly over: a true and easy word, once.
    if (!arcade.clock.grace || screen !== "play" || toldGrace) return
    toldGrace = true
    say("This pool will wait for you", 3500)
  })
  arcade.on("pause", () => {
    view.release()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    // A pool in progress waits in the save, a win is there already, and the round ends here.
    desk.timeUp()
    closeMenu()
    view.release()
    view.interactive = false
    hud.hide()
    showEnd()
    view.invalidate()
    view.draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  if (stress) {
    // The heaviest representative load: the whole pool bursting at once, again and again.
    const board = new Board(8, 8)
    const g = new Game({ mode: "endless", board, goals: [], budget: null, pool: POOLS.full, seed: 7 })
    desk.current = { kind: "endless", seed: 7 }
    desk.game = g
    view.interactive = false
    view.setGame(g, "kelp", { stress: true })
    resize()
    screen = "play"
    screenEl.hidden = true
    seam.beginRound()
    return
  }
  attachMusic(arcade, sound)
  showHome()

  // Today's pool is found between frames, while the title shows.
  const maker = dailyMaker(today())
  const findDaily = () => {
    const started = performance.now()
    while (performance.now() - started < 4) {
      const d = maker.step()
      if (d) {
        desk.daily = d
        if (screen === "home") showHome()
        return
      }
    }
    setTimeout(findDaily, 16)
  }
  setTimeout(findDaily, 300)

  void (async () => {
    if ((await seam.load()) && screen === "home") {
      view.repaint()
      showHome()
    }
    desk.recount()
    startEarly()
  })().catch((error: unknown) => console.error("[tidebloom] could not load the save", error))
}
