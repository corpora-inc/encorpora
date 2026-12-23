// Jellygust: the screens, and the parts wired together.
//
// Title (Play, Gardens, My garden, Kites) → a level → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease } from "../../../../parts/fx/index.ts"
import { cellAt, centerOf, fitGrid, type Grid, GridHands, gridTouch, sayCell } from "../../../../parts/grid/index.ts"
import { listen } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh, Rng } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { badge, cardActions, cardTitle, closeButton, collection, clockText, endRows, fill, fitWordmark, h, homeFoot, howTo, icon, level, menuSheet, momentCard, pager, playButton, playRooms, progressBar, type Rect, resultCard, Shell, syncOffer, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { BELL, beside, WHIRL, type Board, CLOCK, COLS, colAt, KITE, type Left, ROWS, rowAt, SLEEPER, type Swap } from "../core/board.ts"
import { CHILDREN, choose } from "../core/children.ts"
import { FINDS, grown, growing } from "../core/finds.ts"
import { BEYOND, EACH, LEVELS, PLACES, placeOf, skyOf } from "../core/levels.ts"
import { levelOpen, nextLevel, totalSuns } from "../save.ts"
import { type KiteId, WARDROBE } from "../wardrobe.ts"
import { CALM, drawBell, drawClock, drawFind, moveFind, POKE_S, drawIsland, drawJelly, drawKite, drawMark, drawMist, drawSky, drawSleeper, drawPower, drawSock, drawWay, INK, JELLIES, type Mark, SKIES, type Way } from "./art.ts"
import { LESSON, paintTwist, SAID } from "./lesson.ts"
import { bitOf, MIST_SEEN, POWERS, Seam, scoreOf, type Twist, twistsOf, usedBit } from "./seam.ts"
import { Sound } from "./sound.ts"
import { Stage } from "./stage.ts"
import { CARDS, doneLines, WORDS } from "./words.ts"

// Not "levels": the shell lays out a grid of that name, and would lay the page and its tile out as one.
type Screen = "home" | "gardens" | "garden" | "looks" | "play" | "result" | "moment" | "end"
/** A child who has waited this long is shown a swap; on the first level, sooner. */
const HINT_S = 10
const FIRST_HINT_S = 1.1
const POP = { font: '900 {px} ui-rounded, "SF Pro Rounded", Nunito, "Arial Rounded MT Bold", system-ui, sans-serif', fill: "#ffffff", edge: INK, edgeWidth: 0.24 } as const

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A garden in the sky, full of jellies", first: "home", pages: ["gardens", "garden", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("jellygust needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const calm = () => arcade.settings.reducedMotion
  const mark = (name: Mark, size = 24, color = INK) => icon(size, (c, s) => drawMark(c, name, s, color))
  const middle = (size: number, share: number, paint: (c: CanvasRenderingContext2D, r: number) => void, cls = "icon") => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    paint(c, s * share)
  }, cls)
  const kite = () => seam.rack.wearing("kite") as KiteId
  const kiteArt = (id: KiteId, size: number, cls = "icon") => middle(size, 0.4, (c, r) => drawKite(c, id, r, 0.4), cls)
  const findArt = (i: number, size: number, cls = "icon") => middle(size, 0.44, (c, r) => drawFind(c, FINDS[i] ?? FINDS[0], r, 0.6), cls)
  const placeArt = (p: number, w: number, hh: number) => {
    const el = h("canvas", { class: "place-art", attrs: { width: String(w * 2), height: String(hh * 2), "aria-hidden": "true" } })
    const c = el.getContext("2d")
    if (c) {
      c.setTransform(2, 0, 0, 2, 0, 0)
      drawSky(c, w, hh, p, 3, 0)
    }
    return el
  }
  /** Mist as a goal: on a bit of garden, or white on a white card shows nothing. */
  const mistArt = (l: Board["level"], size: number) => icon(size, (c, s) => {
    c.beginPath()
    c.roundRect(0, 0, s, s, s * 0.28)
    c.fillStyle = "#8ccf8a"
    c.fill()
    c.translate(s / 2, s / 2)
    drawMist(c, s * 0.72, l.mist.some((m) => m > 1) ? 2 : 1, 1, 0, 1, l.creeps)
  })
  const suns = (n: number, size: number) => h("span", { class: "suns", label: `${n} of 3 suns`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => mark(i < n ? "sun" : "sun-off", size, i < n ? "#ef9a1a" : "#8a83ac")))
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const lines = new Fresh<string>(30)
  const placeName = (n: number) => (n < LEVELS ? (PLACES[placeOf(n)]?.name ?? "") : (BEYOND[skyOf(n)]?.name ?? ""))

  // ─── The board ─────────────────────────────────────────────────────────────

  let board: Board | null = null
  /** The swaps made on it, as the save keeps them: a second wind goes on from them. */
  let swaps: readonly number[] = []
  let grid: Grid = fitGrid({ cols: COLS, rows: ROWS, area: { x: 0, y: 0, w: 320, h: 320 }, frame: 8, most: 96 })
  let homeArea: Rect = { x: 0, y: 0, w: 300, h: 200 }
  let [width, height] = [320, 568]
  let time = 0
  let idle = 0
  let from: { id: number; x: number; y: number } | null = null
  /** While a press is being told: on a small board nothing is chosen until it lifts. */
  let pressing = false
  let queued: Swap | null = null
  /** The kinds of power the hand has shown a use of. */
  const shown = new Set<number>()
  /** The level's end, waiting for everything to come to rest. */
  let ending: (() => void) | null = null
  const usingKeys = () => document.documentElement.hasAttribute("data-keys")
  const pan = (cell: number) => (colAt(cell) - 2.5) / 7
  const up = (cell: number) => ROWS - 1 - rowAt(cell)

  const stage = new Stage({
    link: (step) => {
      const { chain, cleared, made, fired, mist, stirred, landed, gone } = step
      const cells = [...cleared, ...made]
      if (cells.length > 0) sound.link(chain, cells.length, pan(cells[cells.length >> 1]?.cell ?? 0))
      if (made.length > 0) sound.power(chain)
      if (fired.length > 0) sound.burst()
      if (mist.length > 0) {
        sound.mist()
        // The first time: what is left of it breathes, while what went flies up to its number.
        stage.show = seam.seen(MIST_SEEN) ? 0.5 : 2.6
        seam.see(MIST_SEEN)
      }
      if (landed.length > 0 || gone.some((x) => x.kind === CLOCK)) sound.kite()
      if (gone.some((x) => x.kind === BELL)) sound.power(4)
      const awake = stirred.filter((s) => s.left === 0)
      if (awake.length > 0) sound.wake(awake.length)
      else if (stirred.length > 0) sound.stir()
      stage.burst(grid, step)
      if (chain >= 2 && cells.length > 0) stage.count(chain, cells[cells.length >> 1]?.cell ?? 14, grid, POP)
      const words = cells.length === 0 ? null : chain === 3 ? WORDS.three : chain === 4 ? WORDS.four : chain === 6 ? WORDS.six : null
      if (words) stage.say(lines.from(words), grid, POP)
      refreshHud()
    },
    landed: (many) => sound.settle(Math.min(0.7, 0.2 + many * 0.06)),
    mixed: () => {
      sound.shuffle()
      stage.say(lines.from(WORDS.mixed), grid, POP)
    },
    done: () => {
      refreshHud()
      if (ending) {
        const end = ending
        ending = null
        end()
        return
      }
      // The first breeze or whirl swells where it stands, and nothing stops: soon the hand shows its use.
      const novel = new Set<number>(POWERS.filter((k) => !seam.seen(usedBit(k)) && board?.at.some((p) => p !== null && p.kind < KITE && p.power === k)))
      if ([...novel].some((k) => !stage.novel.has(k))) shell.canvas.setAttribute("aria-label", SAID.power)
      stage.novel = novel
      const next = queued
      queued = null
      if (next) swap(...next)
    },
    inTime: (after) => sound.inTime(after),
  })

  const live = () => shell.name === "play" && board !== null && !board.over && !shell.sheetOpen
  const loose = (cell: number) => {
    const p = board?.at[cell]
    return p !== null && p !== undefined && p.kind < SLEEPER
  }
  const hands: GridHands = new GridHands(
    {
      grid: () => grid,
      live,
      allowed: (cell) => loose(cell),
      on: "lift",
      grabs: loose,
      tell: (act) => {
        switch (act.kind) {
          case "look":
            // On a small board a touch chooses as it lifts, so a drag that begins beside a chosen one is a drag.
            if (act.asks) {
              if (!pressing) pick(act.cell, true)
            }
            else if (usingKeys()) {
              sound.step()
              say(act.cell)
            }
            break
          case "act":
            pick(act.cell, false)
            break
          case "no":
            stage.touch(act.cell, 0.2)
            sound.back(up(act.cell))
            break
          case "carry": {
            // One stroke, one swap: the way it set off decides, and then the finger holds nothing.
            if (!from) break
            const [dx, dy] = [act.x - from.x, act.y - from.y]
            const to = Math.abs(dx) > Math.abs(dy) ? act.from + Math.sign(dx) : act.from + Math.sign(dy) * COLS
            const [x0, y0] = [act.x - dx, act.y - dy]
            from = { id: from.id, x: x0, y: y0 }
            stage.held = null
            hands.letGo()
            if (to >= 0 && to < COLS * ROWS && beside(act.from, to)) swap(act.from, to)
            break
          }
          case "back":
          case "drop":
            stage.held = null
            break
          case "grab":
            break
        }
      },
    },
    14,
  )
  const say = (cell: number) => {
    const p = board?.at[cell]
    const what = !p ? "hedge" : p.kind === KITE ? "kite" : p.kind === SLEEPER ? "someone asleep" : p.kind === CLOCK ? "a seed clock" : p.kind === BELL ? `a bell for ${JELLIES[p.power]?.name}` : (JELLIES[p.kind]?.name ?? "")
    shell.canvas.setAttribute("aria-label", sayCell(grid, cell, `${what}${(board?.mist[cell] ?? 0) > 0 ? ", in mist" : ""}`))
  }

  /** Two taps, or two presses of Space. `again`: a small board tells of one touch twice. */
  function pick(cell: number, again: boolean): void {
    if (!loose(cell)) {
      stage.chosen = null
      return
    }
    const was = stage.chosen
    if (was === cell) {
      if (!again) stage.chosen = null
      return
    }
    if (was !== null && beside(was, cell)) {
      hands.letGo()
      swap(was, cell)
      return
    }
    stage.chosen = cell
    stage.touch(cell, 0.3)
  }

  function swap(a: number, b: number): void {
    const now = board
    if (!now || now.over || !live()) return
    stage.chosen = null
    idle = 0
    if (stage.busy) {
      // Asked for while others still tumble: done when they rest, if these two are at rest for good.
      // Anything else is answered: they shake their heads.
      const can = stage.settled(a) && stage.settled(b) && now.canTouch(a, b)
      const not = can ? queued : ([a, b] as const)
      if (can) queued = [a, b]
      if (not && !(can && not[0] === a && not[1] === b)) {
        stage.no(...not)
        sound.back(up(not[0]))
      }
      return
    }
    stage.hint = null
    if (!now.canTouch(a, b)) {
      stage.touch(a, 0.3)
      sound.back(up(a))
      return
    }
    sound.swap(up(b), pan(b))
    const wind = now.wind
    const set = now.allows(a, b) ? now.setsOff(a, b) : []
    const moved = [now.at[a]?.id, now.at[b]?.id]
    const played = now.play(a, b)
    if (!played) {
      stage.refuse(a, b)
      waits.after(0.17, () => sound.back(up(a)), "back")
      return
    }
    if (wind !== 0) sound.gust()
    // Used on purpose, that kind needs no more showing: the child moved the one with the power, or did it after the hand had shown it.
    for (const p of set) if (p.id === moved[0] || p.id === moved[1] || shown.has(p.power)) seam.see(usedBit(p.power))
    seam.keep(now, a, b)
    swaps = seam.save.left.find((l) => l.n === now.level.n)?.swaps ?? swaps
    // What this swap won is kept now; the card waits until it has been seen.
    if (now.won) seam.win(() => seam.finish(now), ({ suns: n, gained }) => {
      last = { won: true, suns: n, gained, n: now.level.n, board: now }
      ending = () => {
        sound.over(true)
        stage.cheer()
        waits.after(1.25, () => showCard(false), "finish")
      }
    })
    else if (now.over) {
      seam.runOut(now)
      last = { won: false, suns: 0, gained: 0, n: now.level.n, board: now }
      ending = () => waits.after(0.6, () => {
        sound.over(false)
        showCard(false)
      }, "finish")
    }
    stage.play(a, b, played)
    refreshHud()
  }

  // ─── The picture ───────────────────────────────────────────────────────────

  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    const t = calm() ? 0 : time
    const place = board ? board.level.place : placeOf(nextLevel(seam.save))
    drawSky(g, width, height, place, t, board && !stage.busy ? board.wind * 0.8 : 0)
    if (board) {
      stage.cursor = shell.name === "play" && hands.shown && usingKeys() ? hands.cursor : null
      const { outer } = grid
      drawIsland(g, outer.x + outer.w * 0.06, outer.y + outer.h, outer.w * 0.88, Math.min(outer.h * 0.2, Math.max(8, height - outer.y - outer.h - 10)), place, t)
      stage.draw(g, grid)
    } else drawTitle(t)
  }
  /** Six jellies on the hill, one kite over them, and the last things the wind brought. */
  function drawTitle(t: number): void {
    const { x, y, w, h: hh } = homeArea
    const r = Math.min(w / 15.5, hh * 0.13, 54)
    const deep = Math.min(hh * 0.22, w * 0.2)
    const foot = y + hh - deep - r * 1.05
    drawIsland(g, x + w * 0.04, foot + r * 1.02, w * 0.92, deep, placeOf(nextLevel(seam.save)), t)
    const have = grown(seam.save.seeds)
    const show = Array.from({ length: Math.min(5, have) }, (_, k) => have - 1 - k)
    const beyond = Math.min(w / 11, hh * 0.13, 58)
    // The finds stand on a rise behind them.
    const top = (at: number) => foot + r - Math.sqrt(Math.max(0, 1 - ((at - 0.5) / 0.47) ** 2)) * r * 2.1
    if (show.length > 0) {
      g.beginPath()
      g.ellipse(x + w / 2, foot + r, w * 0.45, r * 2.1, 0, Math.PI, Math.PI * 2)
      g.fillStyle = SKIES[placeOf(nextLevel(seam.save))]?.far ?? ""
      g.fill()
    }
    for (const [k, i] of show.entries()) {
      g.save()
      const spot = 0.14 + ((k * 2) % 5) * 0.18
      g.translate(x + w * spot, top(spot) - beyond * 0.84)
      drawFind(g, FINDS[i] ?? FINDS[0], beyond, t)
      g.restore()
    }
    const cx = x + w / 2
    const [kx, ky] = [cx + Math.sin(t * 0.5) * w * 0.2, y + hh * 0.2 + Math.sin(t * 0.83) * hh * 0.05]
    const holder = cx - r * 2.4 * 0.5
    g.beginPath()
    g.moveTo(holder, foot - r * 0.8)
    g.quadraticCurveTo(kx - w * 0.06, foot - hh * 0.3, kx, ky)
    g.strokeStyle = "#ffffff"
    g.lineWidth = 2
    g.stroke()
    g.save()
    g.translate(kx, ky)
    drawKite(g, kite(), Math.min(hh * 0.18, w * 0.13, 76), t)
    g.restore()
    for (let i = 0; i < 6; i++) {
      const hop = Math.max(0, Math.sin(t * 2.4 - i * 0.7)) ** 6
      const px = cx + (i - 2.5) * r * 2.4
      g.save()
      g.translate(px, foot - ease.out(hop) * r * 0.7)
      g.scale(1 - hop * 0.08, 1 + hop * 0.1)
      drawJelly(g, i, r, 0, { ...CALM, t: t + i * 0.8, gx: (kx - px) / w, gy: -0.8, glad: hop > 0.4 })
      g.restore()
    }
  }

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    const rooms = (shell.name === "home" ? titleRooms : playRooms)(w, hh, inset)
    ;[width, height] = [w, hh]
    homeArea = rooms.area
    if (shell.name !== "home") grid = fitGrid({ cols: COLS, rows: ROWS, area: rooms.area, frame: rooms.area.h < 290 ? 0 : 7, most: 96 })
    stage.goal = [rooms.bar.x + (rooms.wide ? 20 : 74), rooms.bar.y + (rooms.wide ? 90 : rooms.bar.h - 14)]
    shell.place(rooms)
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    stage.bits.budget = share
  } })

  // ─── The loop ──────────────────────────────────────────────────────────────

  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  const pilot = arcade.settings.pilot ? new Rng(5) : null
  /** Seconds it has looked at the picture that is up. */
  let looked = 0
  let moving: ((dt: number) => void) | null = null
  /** A find that was touched, and does its thing. */
  let poke: { readonly i: number; readonly art: HTMLCanvasElement; t: number } | null = null
  const poked = (dt: number) => {
    if (!poke) return
    poke.t += dt
    const { i, art, t } = poke
    const c = art.getContext("2d")
    const s = art.width
    if (t >= POKE_S) poke = null
    if (!c) return
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, s, s)
    c.translate(s / 2, s / 2)
    moveFind(c, FINDS[i] ?? FINDS[0], s * 0.44, poke ? t : 0, calm())
  }
  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play" && moving === null,
    covered: () => shell.covered,
    always: poked,
    update: (dt) => {
      if (shell.sheetOpen) {
        moving?.(dt)
        // It has nobody to press the picture's button.
        looked += dt
        if (pilot && looked > 1.5) shell.closeSheet()
        return
      }
      moving = null
      looked = 0
      time += dt
      stage.calm = calm()
      if (board) stage.update(dt, grid)
      if (!board || !live() || stage.busy) return
      idle += dt
      const first = board.level.n === 0 && board.used < 2
      if (!stage.hint && idle > FIRST_HINT_S) {
        const use = !first && stage.novel.size > 0 ? board.usesPower(stage.novel) : null
        if (use) for (const p of board.setsOff(...use)) if (stage.novel.has(p.power)) shown.add(p.power)
        if (first || use || idle > HINT_S) {
          stage.hint = first ? board.lesson() : (use ?? board.hint())
          stage.hand = first || use !== null
        }
      }
      if (pilot && idle > 0.9) swap(...choose(board, CHILDREN.careless, pilot))
    },
    draw,
  })

  // ─── Screens ───────────────────────────────────────────────────────────────

  /** No finger is on anything. At every change of screen: the lift may be heard by the next one, or by nobody. */
  function handsOff(): void {
    from = null
    pressing = false
    stage.held = null
    hands.letGo()
  }
  function leavePlay(): void {
    handsOff()
    waits.cancel()
    ending = null
    queued = null
    board = null
    stage.clear()
  }
  function showHome(): void {
    leavePlay()
    sound.to("title")
    const { save } = seam
    const n = nextLevel(save)
    const have = grown(save.seeds)
    shell.show(
      "home",
      wordmark("Jellygust"),
      homeFoot(playButton(shell, { art: mark("play", 30), text: "Play", sub: `${n + 1}  ${placeName(n)}`, on: playNext }), [
        tile(shell, { id: "gardens", art: mark("levels", 34), name: "Gardens", sub: totalSuns(save) > 0 ? `${totalSuns(save)} suns` : null, on: () => seam.whenLoaded(() => showLevels(null)) }),
        tile(shell, { id: "garden", art: have > 0 ? findArt(have - 1, 36) : mark("garden", 34), name: "Finds", sub: have > 0 ? `${have} of ${FINDS.length}` : null, on: () => seam.whenLoaded(showGarden) }),
        tile(shell, { id: "looks", art: kiteArt(kite(), 36), name: "Kites", on: () => seam.whenLoaded(showLooks) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  const goals = h("div", { class: "goals" })
  const moves = h("div", { class: "moves", attrs: { role: "img" } })
  const vane = h("div", { class: "vane", attrs: { role: "img" } })
  const clock = h("div", { class: "hud-left" })
  /** From the title, before the save has come: the level is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(nextLevel(seam.save)))
  const start = (n: number) => seam.startRound(() => {
    waits.cancel()
    seam.dropOffer()
    ending = queued = null
    idle = 0
    board = seam.open(n, Math.floor(Math.random() * 2 ** 31))
    // Opening may have dropped a level that no longer fits: kept now, not at the first swap.
    void seam.store()
    swaps = seam.save.left.find((l) => l.n === n)?.swaps ?? []
    putUp(board)
    const fresh = twistsOf(board.level).filter((t) => !seam.seen(bitOf(t)))
    if (fresh.length > 0) showTwist(fresh)
  })
  function putUp(now: Board): void {
    sound.to("play")
    shell.hud.replaceChildren(
      h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 24)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title" }, h("span", { text: `${now.level.n + 1} ` }), h("span", { class: "where", text: placeName(now.level.n) })), goals, clock)),
      h("div", { class: "strip" }, moves, vane),
    )
    handsOff()
    shell.play("play")
    resize()
    stage.kite = kite()
    stage.set(now)
    seen = null
    refreshHud()
  }

  let seen: Left | null = null
  function refreshHud(): void {
    if (!board) return
    const { left, level: l } = board
    const goal = (id: keyof Left, had: boolean, art: () => HTMLElement, name: string) => {
      if (!had) return null
      const n = left[id]
      const fell = seen !== null && n < seen[id]
      return h("span", { class: `goal${n === 0 ? " met" : ""}${fell ? " fell" : ""}`, label: `${name}: ${n === 0 ? "done" : `${n} to go`}`, attrs: { role: "img" } }, art(), n === 0 ? mark("check", 20, "#1f8a4c") : h("strong", { text: String(n) }))
    }
    goals.replaceChildren(
      ...[
        goal("mist", l.mist.some((m) => m > 0), () => mistArt(l, 28), l.creeps ? "Dusk" : "Mist"),
        goal("kites", l.kites.length > 0, () => kiteArt(kite(), 28), "Kites"),
        goal("sleepers", l.sleepers.length > 0, () => middle(28, 0.4, (c, r) => drawSleeper(c, r, 1, 0.2)), "Sleepers"),
        goal("basket", l.basket !== null, () => middle(28, 0.4, (c, r) => drawJelly(c, l.basket?.kind ?? 0, r, 0, CALM)), JELLIES[l.basket?.kind ?? 0]?.name ?? ""),
        l.bells.length > 0 ? bellGoal(board, 26, seen !== null && left.bells < seen.bells) : null,
        goal("clocks", l.clocks.length > 0, () => middle(28, 0.4, (c, r) => drawClock(c, r, 0)), "Seed clocks"),
      ].filter((x) => x !== null),
    )
    seen = left
    const few = board.movesLeft <= 3 && !board.won
    moves.className = `moves${few ? " few" : ""}`
    moves.setAttribute("aria-label", `${board.movesLeft} swaps left`)
    moves.replaceChildren(mark("leaf", 30, few ? "#e0702a" : "#3f9a45"), h("strong", { text: String(board.movesLeft) }))
    const until = board.untilGust
    vane.hidden = until === null
    if (until !== null) {
      const way = board.nextWind
      const side: Way = way > 0 ? "right" : "left"
      const ways: readonly Way[] = l.parts ? ["left", "right"] : l.takes === "row" ? [side] : l.takes === "column" ? ["down"] : [side, "down"]
      vane.setAttribute("aria-label", `The wind blows ${ways.join(" and ")} ${until === 0 ? "with this swap" : `in ${until + 1} swaps`}${l.tips ? `; everything falls ${board.up ? "up" : "down"}` : ""}`)
      vane.className = `vane${until === 0 ? " now" : ""}`
      vane.replaceChildren(icon(50, (c, s) => drawSock(c, s, until, l.gust, way, 0)), ...ways.map((w) => icon(34, (c, s) => drawWay(c, s, w), "icon way")), l.tips ? icon(34, (c, s) => drawWay(c, s, board?.up ? "up" : "down", "#ffc53d"), "icon way") : "", h("span", { class: "puffs" }, ...Array.from({ length: l.gust - 1 }, (_, i) => h("i", { class: i < l.gust - 1 - until ? "on" : "" }))))
    }
    const all = [...l.mist].filter((m) => m > 0).length + l.kites.length + l.sleepers.length + (l.basket?.count ?? 0) + l.bells.length + l.clocks.length
    const some = Object.values(left).reduce((a, b) => a + b, 0)
    sound.feel(all === 0 ? 1 : 1 - some / all, until === null ? 0 : until === 0 ? 1 : until === 1 ? 0.5 : 0)
    // The host's bar shows the time; a host that does not, gets it here.
    clock.textContent = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
  }

  /** What is new in this level, before its first swap. */
  function showTwist(list: readonly Twist[]): void {
    const [twist, ...rest] = list
    if (!twist) return
    seam.see(bitOf(twist))
    handsOff()
    const how = howTo({ w: LESSON.w, h: LESSON.h, seconds: LESSON.seconds, label: SAID[twist], stills: [0.1, 0.5, 0.95], calm: calm(), paint: (c, t) => paintTwist(c, twist, kite(), t) })
    moving = how.update
    // With another to show, this one's button leads to it; it cannot be opened until this has closed.
    shell.openSheet(menuSheet("", how.el, shell.button("primary", { label: "Play", on: () => shell.closeSheet() }, mark("play", 28))), () => {
      moving = null
      if (rest.length > 0) showTwist(rest)
    })
  }
  function openMenu(): void {
    if (!board || board.over || arcade.over) return
    const { n } = board.level
    const now = board
    moving = null
    handsOff()
    shell.openSheet(
      menuSheet(
        `${n + 1}  ${placeName(n)}`,
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        shell.button("secondary", { on: () => {
          seam.drop(now)
          seam.endRound(scoreOf(now))
          start(n)
        } }, h("span", { text: "Start again" })),
        // The level is kept as it stands: Play comes back to it.
        shell.button("secondary", { on: () => {
          seam.endRound(scoreOf(now))
          showHome()
        } }, h("span", { text: "Home" })),
      ),
    )
  }

  let last: { won: boolean; suns: 0 | 1 | 2 | 3; n: number; board: Board; gained: number } | null = null
  /** Something new, drawn on the card. */
  function newsArt(key: string): HTMLElement | null {
    const [kind, id = ""] = key.split(":")
    if (kind === "find") return h("div", { class: "new" }, findArt(Number(id), 76, "new-art"), h("span", { text: FINDS[Number(id)] ?? "" }))
    if (kind === "kite") return h("div", { class: "new" }, kiteArt(id as KiteId, 76, "new-art"), h("span", { text: WARDROBE.find("kite", id)?.name ?? "" }))
    if (kind === "place" || kind === "beyond") return h("div", { class: "new wide-new" }, placeArt(kind === "place" ? Number(id) : PLACES.length + Number(id), 132, 76), h("span", { text: (kind === "place" ? PLACES : BEYOND)[Number(id)]?.name ?? "" }))
    return null
  }
  /** A bar that goes from where it was to where it is, as the card comes in. */
  function filling(was: number, now: number): HTMLElement {
    const bar = progressBar(now, 0.04)
    bar.style.setProperty("--was", String(Math.max(0.04, was) / Math.max(0.04, now)))
    return bar
  }
  let cardTitleText = ""
  let cardNews: readonly string[] = []
  function showCard(still: boolean): void {
    if (!last) return
    handsOff()
    const { won, suns: n, n: played, board: was, gained } = last
    if (!still) {
      cardTitleText = lines.from(won ? doneLines(was.level) : WORDS.out)
      cardNews = seam.save.news.slice(0, 2)
      seam.shown(cardNews)
    }
    const next = growing(seam.save.seeds)
    // What suns are for: they fill the way to the next kite, and the ones just won are seen going in.
    const kiteBy = seam.rack.shop("kite").find((e) => !e.have && e.item.earn && "suns" in e.item.earn)
    const need = kiteBy?.item.earn ? WARDROBE.progress(seam.save, kiteBy.item.earn) : null
    const sunward = kiteBy && need ? h("div", { class: "led sunward", label: `Suns for the next kite: ${need[0]} of ${need[1]}`, attrs: { role: "img" } }, mark("sun", 24, "#ef9a1a"), filling((need[0] - gained) / need[1], need[0] / need[1]), h("span", { class: "shade" }, kiteArt(kiteBy.item.id as KiteId, 34))) : null
    const seedward = next ? h("div", { class: "led", label: `The next find: ${Math.round(next.share * 100)} in a hundred of the way`, attrs: { role: "img" } }, mark("seed", 26, "#5b54a0"), progressBar(next.share, 0.04), h("span", { class: "shade" }, findArt(next.i, 34))) : null
    const toward = sunward || seedward ? h("div", { class: "toward" }, sunward, seedward) : null
    const nextUp = won ? (played < LEVELS ? played + 1 : LEVELS + seam.save.far) : played
    shell.show(
      "result",
      resultCard(
        `level-card${won ? "" : " calm-card"}`,
        [cardTitle(cardTitleText), h("div", { class: "did" }, won ? suns(n, 46) : wasLeft(was), deed(was)), cardNews.length > 0 ? h("div", { class: "news" }, ...cardNews.map(newsArt)) : null, toward],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 26)),
            won ? shell.button("secondary round", { label: "Play again", on: () => start(played) }, mark("again", 26)) : null,
            shell.button("primary", { on: () => start(nextUp) }, mark(won ? "play" : "again", 26), h("span", { text: won ? "Next" : "Again" })),
          ),
        ],
        still,
      ),
    )
    refreshOffer()
    if (pilot) waits.after(2.5, () => start(nextUp), "pilot")
  }
  /** One bell for each that has still to ring, with the jelly it rings for. */
  function bellGoal(b: Board, size: number, fell: boolean): HTMLElement {
    const kinds = b.at.flatMap((p) => (p?.kind === BELL ? [p.power] : []))
    const names = kinds.map((k) => JELLIES[k]?.name ?? "").join(" and ")
    return h("span", { class: `goal bells${kinds.length === 0 ? " met" : ""}${fell ? " fell" : ""}`, label: kinds.length === 0 ? "Bells: done" : `Bells: ${kinds.length} to go, for ${names}`, attrs: { role: "img", "data-kinds": kinds.join(" ") } }, ...(kinds.length === 0 ? [middle(size, 0.4, (c, r) => drawBell(c, b.level.bells[0]?.kind ?? 0, r, 0)), mark("check", 20, "#1f8a4c")] : kinds.map((k) => middle(size, 0.43, (c, r) => drawBell(c, k, r, 0)))))
  }
  /** One true thing the child did on this board: a picture and its number, as the board counted it. */
  function deed(b: Board): HTMLElement | null {
    const chain = () => [mark("chain", 26, "#5b54a0"), `×${b.best}`, `The longest chain: ${b.best}`] as const
    const [art, text, label] =
      b.best >= 4 ? chain()
      : b.blew >= 8 ? ([mark("wind", 28, "#2f7fc4"), String(b.blew), `Taken by one gust: ${b.blew}`] as const)
      : b.whirls > 0 ? ([middle(30, 0.34, (c, r) => drawPower(c, WHIRL, r, 0)), String(b.whirls), `Whirls made: ${b.whirls}`] as const)
      : b.best >= 2 ? chain()
      : ([middle(30, 0.4, (c, r) => drawJelly(c, b.level.cast[0] ?? 0, r, 0, CALM)), String(b.freed), `Jellies set free: ${b.freed}`] as const)
    return h("span", { class: "deed", label, attrs: { role: "img" } }, art, h("strong", { text }))
  }
  /** What the garden still wanted, as pictures. */
  function wasLeft(was: Board): HTMLElement {
    const { left, level: l } = was
    const some = (n: number, art: () => HTMLElement) => (n > 0 ? h("span", { class: "goal" }, art(), h("strong", { text: String(n) })) : null)
    return h("div", { class: "goals still", label: "Still to do", attrs: { role: "img" } },
      some(left.mist, () => mistArt(l, 40)),
      some(left.kites, () => kiteArt(kite(), 40)),
      some(left.sleepers, () => middle(40, 0.4, (c, r) => drawSleeper(c, r, 1, 0.2))),
      left.bells > 0 ? bellGoal(was, 38, false) : null,
      some(left.clocks, () => middle(40, 0.4, (c, r) => drawClock(c, r, 0))),
      some(left.basket, () => middle(40, 0.4, (c, r) => drawJelly(c, l.basket?.kind ?? 0, r, 0, CALM))))
  }
  const refreshOffer = () => {
    const wind = last !== null && !last.won
    syncOffer(shell.name === "result" ? shell.el.querySelector(".card-side") : null, wind ? seam.canAsk : seam.onOffer, () => (wind ? shell.button("offer", { on: () => void blow() }, mark("wind", 30), h("span", { text: CARDS.wind })) : shell.button("offer", { on: () => void openBasket() }, mark("basket", 30), h("span", { text: CARDS.basket }))))
  }
  const asking = () => {
    waits.cancel("pilot")
    sound.to("problem")
  }
  const openBasket = () => {
    asking()
    return take(seam, () => seam.openBasket(), {
      back: () => {
        sound.to("play")
        refreshOffer()
      },
      meant: ({ outcome, given, secondsAdded }) => {
        sound.to("play")
        const good = outcome === "correct"
        const gift = good && given !== "seeds" ? given : null
        if (good) sound.gift()
        shell.moment("moment", (skip) => momentCard({ good, word: gift ? gift.name : good ? CARDS.seeds : CARDS.shut, art: gift ? kiteArt(gift.id as KiteId, 130) : mark(good ? "seed" : "basket", 110, good ? "#5b54a0" : "#a8743a"), secondsAdded, clock: () => mark("clock", 18), skip }), 1.7, () => showCard(true))
      },
    })
  }
  const blow = () => {
    const was = last?.board
    if (!was) return
    asking()
    return take(seam, () => seam.secondWind(was, swaps), {
      back: () => {
        sound.to("play")
        refreshOffer()
      },
      meant: ({ outcome, secondsAdded }) => {
        sound.to("play")
        const good = outcome === "correct"
        if (good) sound.gift()
        shell.moment("moment", (skip) => momentCard({ good, word: good ? CARDS.blows : CARDS.still, art: mark("wind", 110, "#4a86c8"), secondsAdded, clock: () => mark("clock", 18), skip }), 1.5, () => (good ? goOn(was) : showCard(true)))
      },
    })
  }
  /** The same board, with more swaps. */
  const goOn = (was: Board) => seam.startRound(() => {
    last = null
    idle = 0
    board = was
    putUp(was)
  })

  function showLevels(page: number | null): void {
    const s = seam.save
    const next = nextLevel(s)
    const lastPage = Math.floor(next / EACH)
    // Past the gardens there is one page, of the latest eight.
    const pages = Math.min(PLACES.length, lastPage) + 1
    const p = ((page ?? Math.min(PLACES.length, lastPage)) + pages) % pages
    const first = p < PLACES.length ? p * EACH : Math.floor(next / EACH) * EACH
    const cells = Array.from({ length: EACH }, (_, k) => {
      const n = first + k
      const open = levelOpen(s, n)
      return level(shell, { cls: "plot", open, chosen: open && n === next, label: open ? `Level ${n + 1}${n < LEVELS ? `, ${s.suns[n]} of 3 suns` : ""}` : `Level ${n + 1}, locked`, on: () => start(n) }, h("strong", { text: String(n + 1) }), open ? (n < LEVELS ? suns(s.suns[n] ?? 0, 20) : mark("wind", 22)) : mark("lock", 20, "#6f6a96"))
    })
    sound.to("shelf")
    shell.show(
      "gardens",
      topbar(h("div", { class: "badges" }, badge(mark("sun", 22, "#ef9a1a"), String(totalSuns(s)), "Suns"), s.chain > 1 ? badge(mark("chain", 22, "#5b54a0"), `×${s.chain}`, "Longest chain") : null), close()),
      pager(shell, { prev: mark("prev", 24), next: mark("next", 24), title: placeName(first), sub: `${p + 1} of ${PLACES.length + 1}`, turn: (by) => showLevels(p + by) }),
      fill("plots", h("div", { class: "levels" }, ...cells)),
    )
  }
  function showGarden(): void {
    const have = grown(seam.save.seeds)
    sound.to("shelf")
    const said = h("span", { class: "find-name", attrs: { "aria-live": "polite" } })
    const next = growing(seam.save.seeds)
    shell.show(
      "garden",
      topbar(h("div", { class: "badges" }, badge(mark("garden", 22, "#2f8f63"), `${have}/${FINDS.length}`, "Finds"), said), close()),
      fill("", collection(FINDS.map((name, i) => {
        // All that is still to come is there as a shape, the nearest clearest, the first with how near it is.
        if (i >= have) return h("span", { class: `find shade-find${i < have + 6 ? "" : " far-find"}`, label: "Still to come", attrs: { role: "img" } }, h("span", { class: "shade" }, findArt(i, 96, "leaf-art")), i === have && next ? progressBar(next.share, 0.04) : null)
        const art = findArt(i, 96, "leaf-art")
        return shell.button("find", { label: name, quiet: true, on: () => {
          said.textContent = name
          sound.pick(i % 8, 0)
          poke = { i, art, t: 0 }
        } }, art)
      }))),
    )
  }
  function showLooks(): void {
    const wearing = kite()
    // A shelf of what play brings: no price, no number, only how near each is.
    const cells = seam.rack.shop("kite").map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const id = item.id as KiteId
      const on = id === wearing
      const near = need > 0 ? Math.min(1, have / need) : 1
      return shell.button(`look${on ? " chosen" : ""}${e.have ? "" : " locked"}`, { label: `${item.name}${on ? ", flying now" : e.have ? ": fly it" : ", not here yet"}`, disabled: !e.have || on, quiet: true, on: () => takeLook(id) }, h("span", { class: e.have ? "whole" : "shade" }, kiteArt(id, 110, "swatch-art")), h("span", { class: "look-name", text: e.have ? item.name : "" }), h("span", { class: "look-foot" }, on ? mark("check", 18, "#1f8a4c") : e.have ? null : h("span", { class: "near" }, mark(item.earn && "suns" in item.earn ? "sun" : "leaf", 18, item.earn && "suns" in item.earn ? "#ef9a1a" : "#3f9a45"), progressBar(near, 0.04))))
    })
    sound.to("shelf")
    shell.show("looks", topbar("Kites", close()), fill("", h("div", { class: "look-grid" }, ...cells)))
  }
  function takeLook(id: KiteId): void {
    if (seam.rack.wear("kite", id)) sound.kite()
    shell.again(showLooks, ".look.chosen")
  }
  function showEnd(): void {
    const { visit } = seam
    const rows = endRows(
      [
        { art: mark("leaf", 28, "#3f9a45"), text: "Levels", n: visit.levels },
        { art: mark("sun", 28, "#ef9a1a"), text: "New suns", n: visit.suns },
        { art: mark("garden", 28, "#2f8f63"), text: "New finds", n: visit.finds },
        { art: middle(30, 0.4, (c, r) => drawJelly(c, 0, r, 0, CALM)), text: "Jellies", n: visit.freed },
      ],
      format,
    )
    shell.show("end", resultCard("end-card", [cardTitle(CARDS.end), ...rows], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  listen(arcade, shell.canvas, (act) => {
    if (shell.name === "home") {
      if (act.kind === "press") playNext()
      return
    }
    if (shell.name !== "play" || !board) return
    // One finger at a time: another turns nothing the first is doing.
    if ("id" in act && from !== null && act.id !== from.id && act.kind !== "press") return
    if (act.kind === "press") {
      if (from !== null) return
      from = { id: act.id, x: act.x, y: act.y }
      const cell = cellAt(grid, act.x, act.y)
      if (cell >= 0 && live()) {
        // It answers the press itself: a squash, a look, and its note.
        stage.touch(cell, 0.24)
        if (loose(cell)) sound.pick(up(cell), pan(cell))
        idle = Math.min(idle, 0)
        stage.held = { cell, dx: 0, dy: 0 }
      }
    }
    if (act.kind === "move" && stage.held) stage.held = { ...stage.held, dx: Math.max(-0.35, Math.min(0.35, act.dx / grid.cw)), dy: Math.max(-0.35, Math.min(0.35, act.dy / grid.ch)) }
    if (act.kind === "release" || act.kind === "cancel") stage.held = null
    if (act.kind === "press" || act.kind === "move" || act.kind === "hover") stage.gaze = [(act.x - grid.box.x) / grid.cw - 0.5, (act.y - grid.box.y) / grid.ch - 0.5]
    pressing = act.kind === "press"
    hands.hand(act)
    pressing = false
    if (act.kind === "release" || act.kind === "cancel") from = null
  })
  // A finger that lifts off the board, or is taken from it, is up all the same.
  const lifted = (event: PointerEvent) => {
    if (from !== null && event.pointerId === from.id) handsOff()
  }
  shell.canvas.addEventListener("lostpointercapture", lifted)
  window.addEventListener("pointerup", lifted)
  window.addEventListener("pointercancel", lifted)
  const WAYS: Readonly<Record<string, readonly [number, number]>> = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] }
  shell.keys({
    playing: () => shell.name === "play",
    play: (event) => {
      const way = WAYS[event.key.toLowerCase()]
      const { chosen } = stage
      // One is chosen: the next arrow says which way it goes.
      if (way && chosen !== null && live()) {
        if (event.repeat) return true
        const to = chosen + way[0] + way[1] * COLS
        const on = colAt(chosen) + way[0] >= 0 && colAt(chosen) + way[0] < COLS && to >= 0 && to < COLS * ROWS
        stage.chosen = null
        if (on) {
          hands.cursor = to
          swap(chosen, to)
        }
        return true
      }
      idle = 0
      return hands.key(event)
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered) showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "gardens") showLevels(null)
    else if (shell.name === "garden") showGarden()
    else if (shell.name === "looks") showLooks()
    else if (shell.name === "result") showCard(true)
  }
  wireHost(arcade, seam, {
    settings: resize,
    save: redraw,
    problems: refreshOffer,
    timeUp: () => {
      // A level cut short is kept as it stands; what it reached still counts.
      const score = board ? scoreOf(board) : 0
      leavePlay()
      seam.endRound(score)
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => {
      if (shell.name !== "play") return null
      // The swaps left and the wind's sign have no word the walk would measure: they too must be whole.
      const signs = [["the swaps left", moves], ["the wind's sign", vane]] as const
      return [...gridTouch(grid, "a jelly"), ...signs.filter(([, el]) => !el.hidden).map(([name, el]) => {
        const { x, y, width: w, height: h } = el.getBoundingClientRect()
        return { name, x, y, w, h }
      })]
    },
    at: (cell: number) => centerOf(grid, cell),
    board: () => board,
    stage,
    start,
    swap,
    visit: seam.visit,
    /** The next swap is the gust's. */
    windy: () => {
      if (!board) return
      const wait = board.untilGust ?? 0
      board.used += wait
      board.given += wait
      stage.hint = null
      refreshHud()
    },
    /** A chain of so many links, shown and not played. */
    chain: (links: number) => {
      const from = [13, 14, 15]
      stage.play(20, 26, { wind: 0, up: false, crept: null, tuned: [], drifted: null, shuffled: null, steps: Array.from({ length: links }, (_, i) => ({ chain: i + 1, cleared: from.map((cell) => ({ cell, piece: { id: -1, kind: i % 6, power: 0 } })), made: [], fired: [], mist: [], stirred: [], gone: [], landed: [], slides: [], fresh: [] })) })
    },
    /** A power on a jelly that can use it, as if none had ever been used: for the look at how it is taught. */
    power: () => {
      if (!board) return
      for (const k of POWERS) seam.save.seen &= ~usedBit(k)
      for (const [a, b] of board.moves()) {
        const p = board.at[a]
        if (!p || p.kind >= KITE) continue
        board.at[a] = { ...p, power: WHIRL }
        if (board.setsOff(a, b).length > 0) {
          stage.set(board)
          stage.novel = new Set([WHIRL])
          return
        }
        board.at[a] = p
      }
    },
    /** Asked for what cannot be done. */
    no: () => stage.no(14, 15),
    /** A swap that does what the garden asks. */
    go: () => {
      if (board) swap(...board.lesson())
    },
    /** The card that is up at its fullest: the longest line it could have, and this news. */
    fullest: (news: readonly string[]) => {
      if (!last) return
      last.board.best = 24
      cardTitleText = [...(last.won ? doneLines(last.board.level) : WORDS.out)].sort((a, b) => b.length - a.length)[0] ?? ""
      cardNews = news
      showCard(true)
    },
    /** Finish the level, or run it out, as play would. */
    win: () => {
      if (!board) return
      const now = board
      now.basket = 0
      now.at.forEach((p, c) => {
        if (p && p.kind >= KITE) now.at[c] = { ...p, kind: now.level.cast[c % 3] ?? 0, power: 0 }
      })
      // One wisp of mist is left, where the next match will be.
      for (const [a, b] of now.moves()) for (const c of [a, b]) {
        now.mist.fill(0)
        now.mist[c] = 1
        if (now.foresee(a, b).goals < 1) continue
        swap(a, b)
        return
      }
    },
    lose: () => {
      if (!board) return
      board.given = board.used + 1
      const [a, b] = board.hint()
      swap(a, b)
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[jellygust] could not load the save", error),
  )
}
