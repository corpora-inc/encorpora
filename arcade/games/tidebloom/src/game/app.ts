// Tidebloom: the screens, and the kit's events wired to them.
//
// Home (Play, Levels, Endless, Today, Cove, Wardrobe) → a pool → its card →
// the next. The save, rounds, offers and the shop live in `seam.ts`, tested
// against a fake Arcade; the pool in play lives in `play.ts`; this file draws
// the screens around them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Board } from "../core/board.ts"
import { friendOf, GLOW, SPECIES, type Species } from "../core/creatures.ts"
import { type Daily, dailyMaker, dailyShells } from "../core/daily.ts"
import { Game, type MoveResult, type Over } from "../core/game.ts"
import { GOAL_PEARLS, goalProgress, goalText } from "../core/goals.ts"
import { LEVELS, LEVELS_PER_WORLD, type LevelRef, levelSetup, type Look, shellsFor, WORLDS } from "../core/levels.ts"
import { parsePool } from "../core/pool.ts"
import { carefulMove, carelessMove } from "../core/players.ts"
import { Rng } from "../core/rng.ts"
import { POOLS } from "../core/shapes.ts"
import { endlessOpen, friendsFound, glowsFound, levelOpen, nextLevelIndex, OPEN_AFTER, type Resume, today, totalShells } from "../save.ts"
import { type Earn, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { drawCreature } from "./creatures-art.ts"
import { h, icon } from "./dom.ts"
import type { SplashKind } from "./fx.ts"
import { Hud, RUN_GOAL_ICON } from "./hud.ts"
import { ic, paintIcon } from "./icons.ts"
import type { Insets } from "./layout.ts"
import { PlayView } from "./play.ts"
import { drawBud, drawKelp, drawPearl } from "./scenery.ts"
import { type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { PIECE_SKINS, POOL_SKINS, pieceSkin, poolSkin, SPLASH_SKINS } from "./skins.ts"
import { Sound } from "./sound.ts"
import { drawTile, roundRect } from "./sprites.ts"

type Screen = "home" | "map" | "wardrobe" | "cove" | "play" | "result" | "moment" | "end"

type Current = { kind: "level"; level: LevelRef } | { kind: "endless"; seed: number } | { kind: "daily"; daily: Daily }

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

  const sound = new Sound(
    () => arcade.audio(),
    () => arcade.settings.sound,
  )
  const seam = new Seam(arcade)
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const stress = arcade.settings.stress

  let screen: Screen = "home"
  let current: Current | null = null
  let game: Game | null = null
  let mapWorld = 0
  let shelf: Shelf = "pieces"
  let daily: Daily | null = null
  let quality = 1
  let menuOpen = false

  const looks = () => ({
    pieces: pieceSkin(seam.wearing("pieces")),
    pool: poolSkin(seam.wearing("pool")),
    splash: seam.wearing("splash") as SplashKind,
  })

  const hud = new Hud({
    menu: () => openMenu(),
    hint: () => useHint(),
    undo: () => useUndo(),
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
      onLanded: () => hud.bump("free"),
      onTouch: () => {},
    },
    looks,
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

  const resumeOf = (): Resume | null => {
    if (!current || !game || game.over) return null
    const data = game.toData()
    if (current.kind === "level") return { mode: "level", level: current.level.number, game: data }
    if (current.kind === "endless") return { mode: "endless", seed: current.seed, game: data }
    return { mode: "daily", date: current.daily.date, game: data }
  }

  const begin = (c: Current, g: Game) => {
    if (arcade.over) return
    closeMenu()
    seam.dropOffer()
    current = c
    game = g
    view.interactive = true
    view.setGame(g, lookOf(c), { teach: c.kind === "level" && c.level.data.teach === true })
    resize()
    screen = "play"
    screenEl.replaceChildren()
    screenEl.hidden = true
    if (c.kind === "endless") hud.setRunGoals(seam.save.goals.list, seam.save.goals.met)
    hud.show(g)
    refreshHud(0)
    seam.beginRound()
    seam.keepResume(resumeOf())
    if (g.over) onOver(g.over)
  }

  const startLevel = (level: LevelRef) => begin({ kind: "level", level }, new Game(levelSetup(level)))

  const startEndless = () => {
    const seed = (Date.now() % 1_000_000) + 1
    const board = new Board(8, 8)
    begin({ kind: "endless", seed }, new Game({ mode: "endless", board, goals: [], budget: null, pool: POOLS.easy, seed }))
  }

  const startDaily = () => {
    if (!daily || daily.date !== today()) return
    begin({ kind: "daily", daily }, new Game(daily.setup()))
  }

  /** Put a saved puzzle back. False if it no longer fits (a changed level, another day). */
  const resume = (r: Resume): boolean => {
    if (r.mode === "level") {
      const level = LEVELS[r.level - 1]
      if (!level) return false
      const g = new Game(levelSetup(level))
      if (!g.restore(r.game)) return false
      begin({ kind: "level", level }, g)
      return true
    }
    if (r.mode === "endless") {
      const g = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed: r.seed })
      if (!g.restore(r.game)) return false
      begin({ kind: "endless", seed: r.seed }, g)
      return true
    }
    if (!daily || daily.date !== r.date) return false
    const g = new Game(daily.setup())
    if (!g.restore(r.game)) return false
    begin({ kind: "daily", daily }, g)
    return true
  }

  const playNext = () => {
    const r = seam.save.resume
    if (r && resume(r)) return
    if (r) seam.keepResume(null)
    startLevel(LEVELS[nextLevelIndex(seam.save)] as LevelRef)
  }

  /** Leave a puzzle for a menu: friends freed are kept, its round ends with nothing. */
  const leave = (to: "map" | "home") => {
    seam.dropOffer()
    closeMenu()
    if (game && current && !game.over) {
      if (current.kind === "endless" && game.score > 0) {
        seam.finishRun(game.score)
      } else seam.loseLevel()
    } else seam.endRound(0)
    if (current?.kind === "level") mapWorld = current.level.world
    game = null
    current = null
    hud.hide()
    view.release()
    if (to === "map") showMap()
    else showHome()
  }

  // ─── In play ───────────────────────────────────────────────────────────────

  const hintFree = () => current?.kind === "level" && current.level.data.teach === true

  const refreshHud = (dt: number) => {
    if (game) hud.update(game, dt, seam.save.pearls, hintFree(), hintFree())
    // The host shows the time in its bar; a host that does not, gets it here.
    const remaining = arcade.clock.remaining
    hud.clock(arcade.settings.hostClock || remaining === null ? null : clockText(remaining))
  }

  function onMove(r: MoveResult): void {
    if (!game) return
    const all = [r.outcome, ...r.tide]
    seam.bank(
      all.flatMap((o) => o.freed.map((f) => f.who)),
      all.reduce((n, o) => n + o.pearls.length, 0),
    )
    if (current?.kind === "endless") checkRunGoals()
    if (!game.over) seam.keepResume(resumeOf())
    refreshHud(0)
  }

  /** Endless: a goal met pays its pearls at once, with a word in the pool. */
  function checkRunGoals(): void {
    if (!game) return
    const goals = seam.save.goals
    for (const [i, goal] of goals.list.entries()) {
      if (goals.met[i] || goalProgress(game, goal.key) < goal.need) continue
      if (!seam.meetGoal(i)) continue
      hud.setRunGoals(goals.list, goals.met)
      view.goalMet(goalText(goal))
      sound.good()
    }
  }

  function useHint(): void {
    if (!game || game.over || screen !== "play") return
    if (!hintFree() && !seam.spendPearl()) return
    if (!view.showHint()) return
    refreshHud(0)
  }

  function useUndo(): void {
    if (!game || screen !== "play" || !game.canUndo()) return
    if (!seam.spendPearl()) return
    game.undo()
    view.refresh()
    sound.back()
    seam.keepResume(resumeOf())
    refreshHud(0)
  }

  function onOver(over: Over): void {
    if (!game || !current || arcade.over) return
    if (over === "won") {
      sound.win()
      if (current.kind === "level") {
        const shells = shellsFor(current.level, game.moves, game.tides)
        const r = seam.winLevel(current.level, shells, game.moves)
        seam.offerAfterWin()
        showWon({ shells, pearls: r.pearls, newShells: r.newShells })
      } else if (current.kind === "daily") {
        const shells = dailyShells(current.daily.par, game.moves, game.tides)
        const r = seam.winDaily(current.daily.date, shells, game.moves)
        seam.offerAfterWin()
        showWon({ shells, pearls: r.pearls, newShells: 0 })
      }
      return
    }
    // Only endless ends with no room: a level or today's pool calls the tide.
    sound.over()
    showStuck()
  }

  // ─── Offers: a problem at a pause, never with a piece in hand ──────────────

  let lastWin: { shells: number; pearls: number; newShells: number; answer: OfferAnswer | null } | null = null

  async function takeChest(): Promise<void> {
    const answer = await seam.ask("chest")
    if (!answer || arcade.over) return
    if (answer.outcome === "declined" || answer.outcome === "unavailable") {
      // Nothing happened: back to the card, the clam still there while problems can be asked.
      showWonAgain()
      return
    }
    if (lastWin) lastWin.answer = answer
    if (answer.gift) view.repaint()
    showMoment(answer, () => showWonAgain())
  }

  async function takeWave(): Promise<void> {
    const answer = await seam.ask("revive")
    if (arcade.over || !game) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      showStuck()
      return
    }
    showMoment(answer, () => {
      if (!game || arcade.over) return
      if (answer.outcome === "correct") {
        const washed = game.wave()
        screen = "play"
        screenEl.replaceChildren()
        screenEl.hidden = true
        hud.show(game)
        view.interactive = true
        view.showWave(washed)
        refreshHud(0)
        seam.keepResume(resumeOf())
        if (game.over) onOver(game.over)
      } else {
        // The wave did not come: the puzzle ends here, kindly.
        game.revived = true
        finishStuck()
      }
    })
  }

  /** What a problem's answer meant, in the pool's own way: a second, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const { kind, outcome } = answer
    const good = outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    const word = kind === "revive" ? (good ? "Here comes a wave!" : "Next time!") : good ? (answer.gift ? "A gift!" : `+${answer.pearls} pearls`) : "Next time!"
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

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    screen = next
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    view.invalidate()
  }

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const shellBadge = () => h("div", { class: "badge", label: "Shells" }, ic("shell", 20), h("span", { text: format(totalShells(seam.save)) }))
  const pearlBadge = () => h("div", { class: "badge", label: "Pearls" }, ic("pearl", 20), h("span", { text: format(seam.save.pearls) }))
  const closeX = (on: () => void) => h("button", { class: "close-x", label: "Close", on }, ic("close", 22))

  function showHome(): void {
    hud.hide()
    const next = LEVELS[nextLevelIndex(seam.save)] as LevelRef
    showDemo(WORLDS[next.world]?.look ?? "shallows")
    resize()
    const open = endlessOpen(seam.save)
    const r = seam.save.resume
    const resumeText = r ? (r.mode === "level" ? `Level ${r.level}` : r.mode === "endless" ? "Endless" : "Today") : null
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
          tile("endless", open ? "Endless" : `Endless: win level ${OPEN_AFTER}`, "endless", open && seam.save.best > 0 ? format(seam.save.best) : "Endless", () => startEndless(), open ? null : OPEN_AFTER),
          tile("today", open ? "Today's pool" : `Today's pool: win level ${OPEN_AFTER}`, "today", open && dailyDone ? "Done" : "Today", () => startDaily(), open ? null : OPEN_AFTER, daily !== null && daily.date === today()),
          tile("cove", "Cove", "cove", `${friendsFound(seam.save)}/${SPECIES.length}`, () => showCove()),
          tile("style", "Wardrobe", "style", "Style", () => showWardrobe()),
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
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...WORLDS.map((w, i) => {
        const open = levelOpen(save, i * LEVELS_PER_WORLD)
        return h(
          "button",
          {
            class: `tab ${w.look}${i === world ? " on" : ""}`,
            on: () => {
              if (i === mapWorld) return
              sound.click()
              showMap(i)
              screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
            },
            label: open ? w.name : `${w.name}: locked`,
            attrs: { role: "tab", "aria-selected": String(i === world) },
          },
          open ? null : ic("lock", 16, "icon tab-lock"),
          h("span", { class: "tab-name", text: String(i + 1) }),
        )
      }),
    )
    const grid = h("div", { class: "grid" })
    for (const level of LEVELS.filter((l) => l.world === world)) {
      const open = levelOpen(save, level.index)
      const rec = save.lv[String(level.index)]
      grid.append(
        h(
          "button",
          { class: `level${open ? "" : " locked"}${rec?.s ? " done" : ""}`, disabled: !open, on: () => startLevel(level), label: `Level ${level.number}: ${level.data.name}` },
          h("span", { class: "level-num", text: String(level.number) }),
          thumbnail(level),
          open ? shellRow(rec?.s ?? 0, 16) : ic("lock", 20, "icon level-lock"),
        ),
      )
    }
    showDemo(WORLDS[world]?.look ?? "shallows")
    setScreen("map", h("div", { class: "bar" }, tabs, closeX(() => showHome())), h("div", { class: "map-head" }, h("div", { class: "world-name", text: WORLDS[world]?.name ?? "" }), shellBadge()), h("div", { class: "fill" }, grid))
    grid.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true })
  }

  // ─── The cove ──────────────────────────────────────────────────────────────

  function showCove(): void {
    hud.hide()
    const save = seam.save
    const glows = glowsFound(save)
    const caption = h("div", { class: "bar-title", text: glows > 0 ? `${friendsFound(save)} of ${SPECIES.length} friends · ${glows} shimmering` : `${friendsFound(save)} of ${SPECIES.length} friends` })
    const portrait = (sp: Species) => {
      const n = save.cove[sp.id] ?? 0
      const shimmer = (save.glow[sp.id] ?? 0) > 0
      const c = icon(52, (g, s) => {
        if (n > 0) drawCreature(g, sp, s / 2, s / 2 + s * 0.04, s * 0.4, "happy")
        else {
          // Not found yet: a pale shape of it, asleep somewhere in its world.
          g.globalAlpha = 0.22
          g.filter = "brightness(0) invert(1)"
          drawCreature(g, sp, s / 2, s / 2 + s * 0.04, s * 0.4, "sleep")
          g.filter = "none"
          g.globalAlpha = 1
        }
      }, "portrait")
      return h(
        "button",
        {
          class: `friend${n > 0 ? " found" : ""}${shimmer ? " shimmer" : ""}`,
          label: n > 0 ? `${sp.name}, freed ${n}${shimmer ? ", shimmering found" : ""}` : `A friend not found yet, in ${WORLDS[sp.world]?.name ?? ""}`,
          on: () => {
            if (n > 0) sound.freed()
            else sound.click()
            openFriend(sp)
          },
          attrs: { "data-friend": String(sp.id) },
        },
        c,
        n > 1 ? h("span", { class: "friend-count", text: n > 99 ? "99+" : String(n) }) : null,
        shimmer ? icon(18, (g, s) => drawCreature(g, friendOf(sp.id + GLOW) as Species, s / 2, s / 2, s * 0.22, "happy"), "friend-glow") : null,
      )
    }
    const rows = WORLDS.map((w, i) => h("div", { class: `cove-row ${w.look}` }, ...SPECIES.filter((s) => s.world === i).map(portrait)))
    showDemo("shallows")
    setScreen("cove", h("div", { class: "bar" }, caption, closeX(() => showHome())), h("div", { class: "fill" }, h("div", { class: "cove-grid" }, ...rows)))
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
      } else if (item.id === "sparkle") {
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
    const props = { class: `swatch${on ? " on" : ""}${entry.have ? "" : " shop"}`, label }
    if (entry.action === null) return h("div", { ...props, attrs: { role: "img" } }, ...parts)
    return h("button", { ...props, on: entry.action === "wear" ? () => wear(item) : () => void buy(item) }, ...parts)
  }

  const wear = (item: Item) => {
    if (!seam.wear(item.shelf, item.id)) return
    sound.click()
    view.repaint()
    showWardrobe()
  }

  const buy = async (item: Item) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") sound.good()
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
    const worn = items.find((e) => e.item.id === wearing)?.item
    const preview = icon(120, (g, s) => {
      if (worn) paintItem(g, worn, s / 2, s / 2, s * 0.42)
    }, "wardrobe-preview")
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
        h("div", { class: "wardrobe-hero" }, preview, h("div", { class: "worn-name", text: worn ? itemName(worn) : "" }), wallet() ?? shellBadge()),
        h("div", { class: "shelf" }, ...items.map((e) => swatch(e, e.item.id === wearing))),
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── Cards: won, out of moves, no room, the end of a run ───────────────────

  const friendsRow = (list: readonly number[]) => {
    if (list.length === 0) return null
    const unique = [...new Set(list)].slice(0, 6)
    return h("div", { class: "friends-row", label: `${list.length} friends freed` }, ...unique.map((id) => ic("friend", 34, "icon friend-face", friendOf(id))))
  }

  function showWon(result: { shells: number; pearls: number; newShells: number }): void {
    lastWin = { ...result, answer: null }
    renderWon(false)
  }

  function showWonAgain(): void {
    renderWon(true)
  }

  function renderWon(again: boolean): void {
    const shown = lastWin
    const g = game
    const c = current
    if (!shown || !g || !c) return
    hud.hide()
    view.interactive = false
    const title = c.kind === "level" ? `${c.level.number} · ${c.level.data.name}` : c.kind === "daily" ? "Today's pool" : "Endless"
    const shells = h("div", { class: `big-shells${again || arcade.settings.reducedMotion ? " still" : ""}` }, ...[0, 1, 2].map((i) => h("span", { class: `big-shell${i < shown.shells ? " on" : ""}`, attrs: { style: `--i:${i}` } }, ic(i < shown.shells ? "shell" : "shell-off", 48))))
    const gift = shown.answer?.gift ?? null
    const after = c.kind === "level" && c.level.index + 1 < LEVELS.length ? (LEVELS[c.level.index + 1] as LevelRef) : null
    const offer = seam.pending === "chest" && seam.canAsk
    const card = h(
      "div",
      { class: "result-card won" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-title", text: title }),
        shells,
        h(
          "div",
          { class: "result-stats" },
          h("span", { class: "chip-stat", label: "Moves" }, h("span", { text: g.moves === 1 ? "1 move" : `${g.moves} moves` })),
          g.tides > 0 ? h("span", { class: "chip-stat", label: g.tides === 1 ? "The tide helped once" : `The tide helped ${g.tides} times` }, ic("wave", 18), h("span", { text: `×${g.tides}` })) : null,
          shown.pearls > 0 ? h("span", { class: "chip-stat", label: "Pearls" }, ic("pearl", 18), h("span", { text: `+${shown.pearls}` })) : null,
          c.kind === "daily" ? h("span", { class: "chip-stat", text: `Streak ${seam.save.daily.streak}` }) : null,
        ),
        friendsRow(g.friends),
      ),
      h(
        "div",
        { class: "result-side" },
        gift ? h("div", { class: "reward", text: "New in your wardrobe!" }) : shown.answer?.pearls ? h("div", { class: "reward" }, ic("pearl", 18), h("span", { text: `+${shown.answer.pearls}` })) : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leave(c.kind === "level" ? "map" : "home"), label: c.kind === "level" ? "Levels" : "Home" }, ic(c.kind === "level" ? "map" : "home", 24)),
          c.kind === "level" ? h("button", { class: `secondary round again`, on: () => startLevel(c.level), label: "Again" }, ic("again", 24)) : null,
          after && levelOpen(seam.save, after.index) ? h("button", { class: "primary next", on: () => startLevel(after) }, h("span", { text: "Next" }), ic("next", 22)) : null,
        ),
        offer ? h("button", { class: "offer", on: () => void takeChest() }, ic("clam", 30), h("span", { text: "Open the clam" })) : null,
      ),
    )
    setScreen("result", card)
    if (!again) for (let i = 0; i < shown.shells; i++) setTimeout(() => sound.shell(i), 300 + i * 220)
  }

  function goalsLine(g: Game): HTMLElement {
    return h(
      "div",
      { class: "result-stats" },
      ...g.goals.map((goal) =>
        h(
          "span",
          { class: "chip-stat" },
          ic(goal.kind === "free" ? "friend" : goal.kind === "bloom" ? "bud" : goal.kind === "crust" ? "crust" : goal.kind === "kelp" ? "kelp" : goal.kind === "score" ? "score" : "lines", 20),
          h("span", { text: `${Math.min(goal.need, g.progress(goal.kind))}/${goal.need}` }),
        ),
      ),
    )
  }

  const retry = () => {
    const c = current
    if (!c) return
    if (c.kind === "level") startLevel(c.level)
    else if (c.kind === "daily") startDaily()
    else startEndless()
  }

  /** No piece fits: undo for a pearl, a wave for a problem, or finish. */
  function showStuck(): void {
    const g = game
    const c = current
    if (!g || !c) return
    hud.hide()
    view.interactive = false
    const canWave = seam.canRevive(g.revived)
    const canUndo = g.canUndo() && seam.save.pearls >= 1
    if (!canWave && !canUndo) {
      finishStuck()
      return
    }
    const card = h(
      "div",
      { class: "result-card stuck" },
      h("div", { class: "result-main" }, h("div", { class: "result-title", text: "No room!" }), c.kind === "endless" ? h("div", { class: "big-score", text: format(g.score) }) : goalsLine(g)),
      h(
        "div",
        { class: "result-side" },
        canWave ? h("button", { class: "offer wave", on: () => void takeWave() }, ic("wave", 30), h("span", { text: "Call a wave" })) : null,
        h(
          "div",
          { class: "result-actions" },
          canUndo
            ? h(
                "button",
                {
                  class: "secondary",
                  label: "Undo for a pearl",
                  on: () => {
                    if (!game || !seam.spendPearl()) return
                    game.undo()
                    screen = "play"
                    screenEl.replaceChildren()
                    screenEl.hidden = true
                    hud.show(game)
                    view.interactive = true
                    view.refresh()
                    seam.keepResume(resumeOf())
                    refreshHud(0)
                  },
                },
                ic("undo", 22),
                h("span", { class: "cost-inline" }, ic("pearl", 16), h("span", { text: "1" })),
              )
            : null,
          h("button", { class: "secondary", on: () => finishStuck() }, h("span", { text: "Done" })),
        ),
      ),
    )
    setScreen("result", card)
  }

  function finishStuck(): void {
    if (!current || !game) return
    showSummary()
  }

  function showSummary(): void {
    const g = game
    if (!g) return
    const met = seam.save.goals.list.filter((_, i) => seam.save.goals.met[i])
    const r = seam.finishRun(g.score)
    const pearls = r.pearls + met.length * GOAL_PEARLS
    hud.hide()
    view.interactive = false
    const card = h(
      "div",
      { class: "result-card summary" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-title", text: "Endless" }),
        h("div", { class: "big-score", text: format(g.score) }),
        h(
          "div",
          { class: "result-stats" },
          r.best && g.score > 0 ? h("span", { class: "chip-stat best", text: "New best!" }) : h("span", { class: "chip-stat", text: `Best ${format(seam.save.best)}` }),
          pearls > 0 ? h("span", { class: "chip-stat" }, ic("pearl", 18), h("span", { text: `+${pearls}` })) : null,
        ),
        met.length > 0 ? h("div", { class: "goals-met", label: `Goals met: ${met.map(goalText).join(", ")}` }, ...met.map((goal) => h("span", { class: "chip-stat goal-met" }, ic(RUN_GOAL_ICON[goal.key], 18), h("span", { text: "✓" })))) : null,
        friendsRow(g.friends),
      ),
      h(
        "div",
        { class: "result-side" },
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leave("home"), label: "Home" }, ic("home", 24)),
          h("button", { class: "primary", on: () => startEndless() }, ic("again", 22), h("span", { text: "Again" })),
        ),
      ),
    )
    setScreen("result", card)
    if (r.best && g.score > 0) sound.win()
  }

  function showEnd(): void {
    hud.hide()
    closeMenu()
    const next = LEVELS[nextLevelIndex(seam.save)] as LevelRef
    const v = seam.visit
    const row = (name: Parameters<typeof ic>[0], label: string, value: string) => h("div", { class: "end-row" }, ic(name, 22), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    const lines: HTMLElement[] = []
    if (v.won > 0) lines.push(row("map", "Pools won", format(v.won)))
    if (v.shells > 0) lines.push(row("shell", "Shells", `+${v.shells}`))
    if (v.friends > 0) lines.push(row("cove", "Friends freed", `+${v.friends}`))
    if (v.best > 0) lines.push(row("endless", "Endless", format(v.best)))
    const saved = seam.save.resume !== null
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
    if (screen !== "play" || !game || arcade.over || menuOpen) return
    menuOpen = true
    view.release()
    menuEl.hidden = false
    const c = current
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
    const c = current
    if (!c || !game) return
    closeMenu()
    if (c.kind === "endless") {
      if (game.score > 0) seam.finishRun(game.score)
      else seam.endRound(0)
      startEndless()
    } else {
      seam.loseLevel()
      retry()
    }
  }

  menuEl.addEventListener("click", (event) => {
    if (event.target === menuEl) closeMenu()
  })

  function closeMenu(): void {
    menuOpen = false
    menuEl.hidden = true
    menuEl.replaceChildren()
  }

  let toastTimer = 0
  const say = (text: string, ms = 2600) => {
    toast.textContent = text
    toast.classList.add("on")
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => toast.classList.remove("on"), ms)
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
    pilot?: "careful" | "careless" | null
    relayout?: () => void
    aim?: (touch: boolean) => { from: { x: number; y: number }; to: { x: number; y: number } } | null
    level?: (n: number) => void
    endless?: () => void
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
  // The careful player's next move, as a drag: from its tray slot to where to let go.
  test.aim = (touch) => {
    if (!game || game.over) return null
    const m = carefulMove(game)
    return m ? view.aim(m[0], m[1], m[2], touch) : null
  }
  const pilotRng = new Rng(99)
  let pilotClock = 0

  let hudClock = 0
  arcade.loop((dt) => {
    const now = performance.now()
    if (test.pilot && screen === "play" && game && !game.over && !menuOpen && !arcade.paused) {
      pilotClock += dt
      if (pilotClock > 0.3) {
        pilotClock = 0
        const m = test.pilot === "careful" ? carefulMove(game) : carelessMove(game, pilotRng)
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
    if (screen !== "result" || !game) return
    if (lastWin && game.over === "won") renderWon(true)
    else if (game.over === "stuck" && screenEl.querySelector(".result-card.stuck")) showStuck()
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") say("Almost time!")
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") say("Last moves!", 3500)
  })
  arcade.on("pause", () => {
    view.release()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    // A pool in progress is saved and comes back next visit; its round ends here.
    if (game && current && !game.over) {
      seam.keepResume(resumeOf())
      if (current.kind === "endless") {
        if (game.score > seam.save.best) seam.save.best = game.score
        seam.endRound(game.score)
      } else seam.endRound(0)
    } else seam.endRound(0)
    seam.timeUp()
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
    current = { kind: "endless", seed: 7 }
    game = g
    view.interactive = false
    view.setGame(g, "kelp", { stress: true })
    resize()
    screen = "play"
    screenEl.hidden = true
    seam.beginRound()
    return
  }
  showHome()

  // Today's pool is found between frames, while the title shows.
  const maker = dailyMaker(today())
  const findDaily = () => {
    const started = performance.now()
    while (performance.now() - started < 4) {
      const d = maker.step()
      if (d) {
        daily = d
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
  })().catch((error: unknown) => console.error("[tidebloom] could not load the save", error))
}
