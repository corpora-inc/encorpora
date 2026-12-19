// Glowvine: the screens, and the kit's events wired to them.
//
// Home (Play, Levels, Endless, Wardrobe) → a level → its results → the next.
// Endless runs until Bobbin falls, with a bubble back up offered for a
// problem. The save, rounds, offers and the shop live in `seam.ts`, tested
// against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { LEVELS, LEVELS_PER_WORLD, type LevelRef, WORLDS } from "../levels.ts"
import { bitCount, ENDLESS_AFTER, endlessOpen, levelOpen, nextLevelIndex, totalDrops } from "../save.ts"
import { SWEET_MAX_DEG, SWEET_MIN_DEG, SWEET_MIN_SPEED, TICK_HZ } from "../sim/sim.ts"
import { buildWorld } from "../sim/world.ts"
import { type Earn, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { type Backdrop, makeBackdrop } from "./backdrop.ts"
import type { Frame } from "./camera.ts"
import { dropRow, h, timeText } from "./dom.ts"
import { drawHero, type HeroLook, restPose } from "./hero.ts"
import { Hud } from "./hud.ts"
import { createButton } from "./input.ts"
import { drawDrop, glowSprite } from "./render.ts"
import { noHooks, Run, type RunHooks, type RunKind } from "./run.ts"
import { type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"
import { furById, glowById, hatById, type Look, PALETTES } from "./theme.ts"

type Screen = "home" | "map" | "wardrobe" | "play" | "results" | "summary" | "revive" | "moment" | "end"

const SHELVES: readonly (readonly [Shelf, string])[] = [
  ["fur", "Fur"],
  ["hat", "Hats"],
  ["glow", "Glow"],
]

/** Things shown once: the first-swing finger. */
const SEEN_SWING = 1
const SEEN_RELEASE = 2

/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_MS = 1300

export function startGlowvine(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Glowvine" })
  const screenEl = h("div", { class: "screen" })
  const hud = new Hud(() => openMenu())
  const menuEl = h("div", { class: "menu", attrs: { hidden: "" } })
  root.replaceChildren(canvas, hud.root, screenEl, menuEl)
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("glowvine needs a 2D canvas")
  const ctx: CanvasRenderingContext2D = context

  const sound = new Sound(
    () => arcade.audio(),
    () => arcade.settings.sound,
  )
  const silent = new Sound(
    () => null,
    () => false,
  )
  const seam = new Seam(arcade)
  const settings = { calm: () => arcade.settings.reducedMotion }
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const stress = arcade.settings.stress

  let screen: Screen = "home"
  let run: Run | null = null
  let attract: Run | null = null
  let menuOpen = false
  let mapWorld = 0
  let dpr = 1
  let frame: Frame = { width: 1, height: 1, safeTop: 0, safeBottom: 0 }
  const backdrops = new Map<string, Backdrop>()
  let lastLevel: { level: LevelRef; drops: number; berries: number; ticks: number; newDrops: number; bestTime: boolean; answer: OfferAnswer | null } | null = null
  let lastRun: { metres: number; berries: number; best: boolean } | null = null

  const heroLook = (): HeroLook => ({ fur: furById(seam.wearing("fur")), hat: hatById(seam.wearing("hat")) })
  const glowLook = () => glowById(seam.wearing("glow"))

  // ─── Drawing ───────────────────────────────────────────────────────────────

  const backdropFor = (look: Look): Backdrop => {
    const key = `${look}:${canvas.width}x${canvas.height}`
    let b = backdrops.get(key)
    if (!b) {
      if (backdrops.size > 5) backdrops.clear()
      b = makeBackdrop(look, canvas.width, canvas.height)
      backdrops.set(key, b)
    }
    return b
  }

  // ─── Quality: a slow device draws fewer pixels, then fewer particles ───────
  //
  // Drawing is most of a frame's cost and grows with the canvas's pixels.
  // When frames run slow for a second, on any screen (the title too), the
  // canvas drops a step in resolution, down to half; at the bottom, particles
  // thin out. When frames run fast for a few seconds it climbs back.

  let quality = 1
  let effects = 1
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
    if (slowFor > 0.8) {
      slowFor = 0
      frameTime = 1 / 50
      if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.25)
        resize()
      } else effects = Math.max(0.35, effects - 0.25)
    } else if (fastFor > 4) {
      fastFor = 0
      if (effects < 1) effects = Math.min(1, effects + 0.25)
      else if (quality < 1) {
        quality = Math.min(1, quality + 0.25)
        resize()
      }
    }
    for (const r of [run, attract]) if (r) r.particles.budget = effects
  }

  const resize = () => {
    dpr = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * quality)
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    const inset = arcade.settings.safeArea
    frame = { width: w, height: hh, safeTop: inset.top + 56, safeBottom: inset.bottom }
    for (const r of [run, attract]) r?.snapCamera(frame)
    still = null
    draw()
  }

  const scene = () => run ?? attract
  /** A scene drawn behind a still screen: drawn once, until the screen or the size changes. */
  let still: Run | null = null
  const stillScreen = () => screen !== "home" && screen !== "play"

  function draw(): void {
    const r = scene()
    if (!r) return
    r.scenery = stillScreen()
    if (r.scenery && still === r) return
    r.draw(ctx, dpr, frame, backdropFor(r.look))
    still = r.scenery ? r : null
  }

  // ─── The title's flight ────────────────────────────────────────────────────

  const showAttract = (look: Look) => {
    if (attract && attract.look === look) return
    attract = new Run({ kind: "attract", seed: 7, look }, heroLook(), glowLook(), noHooks, silent, settings)
    attract.particles.budget = effects
    for (let i = 0; i < 60; i++) attract.update(1 / 60, false, frame)
    attract.snapCamera(frame)
  }

  // ─── Runs ──────────────────────────────────────────────────────────────────

  const hooks: RunHooks = {
    onFinish: () => onLevelFinished(),
    onFall: () => onFell(),
    onDrop: (drop) => hud.drop(drop.index),
    onBerry: () => {},
    onCall: (text, big) => hud.shout(text, performance.now(), big),
    onCheckpoint: () => {},
  }

  const begin = (kind: RunKind) => {
    if (arcade.over) return
    seam.dropOffer()
    closeMenu()
    run = new Run(kind, heroLook(), glowLook(), hooks, sound, settings)
    run.particles.budget = effects
    if (kind.kind === "endless") run.best = seam.save.best
    run.snapCamera(frame)
    attract = null
    screen = "play"
    still = null
    screenEl.replaceChildren()
    screenEl.hidden = true
    hud.show(kind.kind === "level" ? "level" : "endless", seam.save.best)
    button.release()
    seam.beginRound()
  }

  const startLevel = (level: LevelRef) => begin({ kind: "level", level })
  const startEndless = () => begin({ kind: "endless", seed: (Date.now() % 100000) + 1 })

  /** Leave a run for a menu: its berries are kept, its round ends with nothing. */
  const leaveRun = (to: "map" | "home") => {
    seam.dropOffer()
    closeMenu()
    const r = run
    if (r && !r.banked) {
      r.banked = true
      seam.bank(r.sim.berriesTaken)
      if (r.kind.kind === "endless") seam.finishRun(r.metres, 0, r.revives)
      else seam.endRound(0)
    }
    if (r) {
      if (r.kind.kind === "level") mapWorld = r.kind.level.world
    }
    run = null
    hud.hide()
    sound.hush()
    if (to === "map") showMap()
    else showHome()
  }

  function onLevelFinished(): void {
    const r = run
    if (r?.kind.kind !== "level") return
    const level = r.kind.level
    const s = r.sim
    const drops = s.dropsTaken
    const ticks = s.endTick - s.startTick
    r.banked = true
    const result = seam.finishLevel(level, drops, s.berriesTaken, ticks)
    if (level.index === 0) seam.see(SEEN_RELEASE)
    lastLevel = { level, drops, berries: s.berriesTaken, ticks, newDrops: result.newDrops, bestTime: result.bestTime, answer: null }
    if (arcade.over) return
    seam.offerAfterFinish()
    sound.hush()
    showResults()
  }

  function onFell(): void {
    const r = run
    if (r?.kind.kind !== "endless" || arcade.over) return
    sound.hush()
    if (seam.canRevive(r.revives)) showRevive()
    else endRun()
  }

  function endRun(): void {
    const r = run
    if (!r) return
    const berries = r.sim.berriesTaken
    r.banked = true
    const best = seam.finishRun(r.metres, berries, r.revives)
    lastRun = { metres: r.metres, berries, best }
    showSummary()
  }

  // ─── Offers: a problem at a pause, never mid-swing ─────────────────────────

  async function takeChest(): Promise<void> {
    const answer = await seam.ask("chest")
    if (!answer || arcade.over) return
    if (lastLevel) lastLevel.answer = answer
    showMoment(answer, () => showResults(true))
  }

  async function takeRevive(): Promise<void> {
    const answer = await seam.ask("revive")
    if (arcade.over) return
    if (!answer) {
      endRun()
      return
    }
    showMoment(answer, () => {
      if (answer.outcome === "correct" && run && !arcade.over) {
        run.revive()
        screen = "play"
        still = null
        screenEl.replaceChildren()
        screenEl.hidden = true
        hud.show("endless", seam.save.best)
        button.release()
      } else endRun()
    })
  }

  /** What a problem's answer meant, in Glowvine's own way: a second, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const { kind, outcome } = answer
    const good = outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    // Plain and kind: what happened, never a grade.
    const word =
      kind === "revive"
        ? good
          ? "Up you float!"
          : outcome === "unavailable"
            ? "No bubbles now"
            : "Next time!"
        : good
          ? answer.gift
            ? "A gift!"
            : `+${answer.berries}`
          : outcome === "unavailable"
            ? "The pod sleeps"
            : "Next time!"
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
      answer.moreTime ? h("span", { class: "more-time" }, h("span", { class: "clock-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "More time!" })) : null,
    )
    setScreen("moment", card)
    // The moment's second counts only while the game runs: a host pause holds it.
    const length = MOMENT_MS + (answer.gift ? 500 : 0)
    let shown = 0
    const timer = setInterval(() => {
      if (arcade.paused) return
      shown += 100
      if (shown >= length) go()
    }, 100)
  }

  function paintMoment(c: HTMLCanvasElement, kind: "chest" | "revive", good: boolean, gift: Item | null): void {
    const size = 96
    c.width = size * 2
    c.height = size * 2
    const g = c.getContext("2d")
    if (!g) return
    g.scale(2, 2)
    const pal = PALETTES[run?.look ?? "meadow"]
    g.globalCompositeOperation = "lighter"
    g.drawImage(glowSprite(good ? "#ffe9a0" : "#c9d6ff"), 0, 0, size, size)
    g.globalCompositeOperation = "source-over"
    if (kind === "revive") {
      const pose = restPose()
      pose.mood = good ? "happy" : "calm"
      if (good) {
        // Floating back up, in a bubble.
        drawHero(g, size / 2, size / 2, size * 0.2, pose, heroLook())
        g.strokeStyle = "rgba(220, 250, 255, 0.95)"
        g.lineWidth = 3
        g.beginPath()
        g.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2)
        g.stroke()
        g.fillStyle = "rgba(255, 255, 255, 0.85)"
        g.beginPath()
        g.ellipse(size * 0.37, size * 0.3, size * 0.06, size * 0.035, -0.6, 0, Math.PI * 2)
        g.fill()
        return
      }
      // No revive: Bobbin resting on a lily pad, the run done.
      g.fillStyle = "#4fae63"
      g.beginPath()
      g.ellipse(size / 2, size * 0.7, size * 0.34, size * 0.09, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#7fd08a"
      g.beginPath()
      g.ellipse(size / 2, size * 0.68, size * 0.3, size * 0.065, 0, 0, Math.PI * 2)
      g.fill()
      drawHero(g, size / 2, size * 0.52, size * 0.18, pose, heroLook())
      return
    }
    if (good && gift) {
      paintItem(g, gift, size / 2, size / 2, size * 0.4)
      return
    }
    // A seed pod: open and shining, or closed and sleeping.
    g.fillStyle = good ? pal.petal : "#9a8fb8"
    g.beginPath()
    g.ellipse(size / 2, size * 0.56, size * 0.24, size * 0.2, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = good ? pal.core : "#7a6f98"
    g.beginPath()
    g.ellipse(size / 2, size * 0.46, size * 0.2, size * 0.12, 0, Math.PI, 0)
    g.fill()
    if (good) {
      g.fillStyle = pal.berry
      for (let i = 0; i < 5; i++) {
        g.beginPath()
        g.arc(size * (0.35 + i * 0.075), size * (0.4 - (i % 2) * 0.06), size * 0.05, 0, Math.PI * 2)
        g.fill()
      }
    }
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    screen = next
    still = null
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    draw()
  }

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "wallet", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const dropBadge = () => h("div", { class: "badge", label: "Moon drops" }, h("span", { class: "moon on" }), h("span", { text: format(totalDrops(seam.save)) }))
  const berryBadge = () => h("div", { class: "badge", label: "Berries" }, h("span", { class: "berry-mark" }), h("span", { text: format(seam.save.berries) }))

  function showHome(): void {
    const next = LEVELS[nextLevelIndex(seam.save)] as LevelRef
    showAttract(next.worldData.look)
    const openEndless = endlessOpen(seam.save)
    const play = h("button", { class: "primary play", on: () => startLevel(next) }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: "Play" }))
    setScreen(
      "home",
      h("div", { class: "home-top" }, dropBadge(), berryBadge()),
      h(
        "div",
        { class: "logo", attrs: { role: "img", "aria-label": "Glowvine" } },
        h("span", { class: "logo-word", text: "Glowvine" }),
        h("span", { class: "logo-vine", attrs: { "aria-hidden": "true" } }),
      ),
      h("div", { class: "home-play" }, play, h("div", { class: "home-level", text: `${next.number} · ${next.data.name}` })),
      h(
        "div",
        { class: "home-row" },
        h("button", { class: "tile", label: "Levels", on: () => showMap(next.world) }, h("span", { class: "icon map-icon" }), h("span", { class: "tile-text", text: "Levels" })),
        h(
          "button",
          {
            class: `tile endless${openEndless ? "" : " locked"}`,
            disabled: !openEndless,
            label: openEndless ? "Endless" : `Endless: finish level ${ENDLESS_AFTER}`,
            on: () => startEndless(),
          },
          h("span", { class: openEndless ? "icon loop-icon" : "icon lock" }),
          h("span", { class: "tile-text", text: openEndless ? (seam.save.best > 0 ? `${format(seam.save.best)} m` : "Endless") : `Level ${ENDLESS_AFTER}` }),
        ),
        h("button", { class: "tile", label: "Wardrobe", on: () => showWardrobe() }, h("span", { class: "icon hat-icon" }), h("span", { class: "tile-text", text: "Wardrobe" })),
      ),
    )
  }

  const thumbs = new Map<number, HTMLCanvasElement>()
  const thumbnail = (level: LevelRef): HTMLCanvasElement => {
    const known = thumbs.get(level.index)
    const c = document.createElement("canvas")
    const w = 150
    const hh = 60
    c.width = w * 2
    c.height = hh * 2
    if (known) {
      c.getContext("2d")?.drawImage(known, 0, 0)
      return c
    }
    const g = c.getContext("2d")
    if (!g) return c
    const p = PALETTES[level.worldData.look]
    const world = buildWorld(level.data)
    const sky = g.createLinearGradient(0, 0, 0, hh * 2)
    sky.addColorStop(0, p.sky[0])
    sky.addColorStop(1, p.sky[2])
    g.fillStyle = sky
    g.fillRect(0, 0, w * 2, hh * 2)
    const x1 = (world.finish?.x ?? 60) + 4
    const sx = (w * 2) / (x1 + 2)
    const X = (x: number) => (x + 2) * sx
    const Y = (y: number) => hh * 2 - 6 - (y / 20) * (hh * 2 - 10)
    g.fillStyle = p.mist
    g.globalAlpha = 0.7
    g.fillRect(0, Y(0.5), w * 2, hh * 2)
    g.globalAlpha = 1
    for (const cap of world.caps) {
      g.fillStyle = p.cap
      g.beginPath()
      g.ellipse(X(cap.x), Y(cap.y), cap.rx * sx, cap.ry * sx * 0.6, 0, Math.PI, 0)
      g.fill()
    }
    for (const th of world.thorns) {
      g.fillStyle = p.thornTip
      g.beginPath()
      g.arc(X(th.x), Y(th.y), Math.max(3, th.r * sx), 0, Math.PI * 2)
      g.fill()
    }
    g.globalCompositeOperation = "lighter"
    for (const a of world.anchors) g.drawImage(glowSprite(a.kind === "puff" ? "#ffffff" : p.petal), X(a.x) - 9, Y(a.y) - 9, 18, 18)
    g.globalCompositeOperation = "source-over"
    for (const d of world.drops) drawDrop(g, null, p, X(d.x), Y(d.y), 5, d.index)
    if (world.finish) {
      g.drawImage(glowSprite("#ffcf7a"), X(world.finish.x + 1.6) - 16, Y(world.finish.y) - 16, 32, 32)
    }
    const keep = document.createElement("canvas")
    keep.width = c.width
    keep.height = c.height
    keep.getContext("2d")?.drawImage(c, 0, 0)
    thumbs.set(level.index, keep)
    return c
  }

  function showMap(world = mapWorld): void {
    mapWorld = world
    const save = seam.save
    showAttract(WORLDS[world]?.look ?? "meadow")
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
              if (i !== mapWorld) {
                sound.click()
                showMap(i)
              }
            },
            label: open ? w.name : `${w.name}: locked`,
            attrs: { role: "tab", "aria-selected": String(i === world) },
          },
          open ? null : h("span", { class: "lock small" }),
          h("span", { class: "tab-name", text: w.name }),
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
          { class: `card${open ? "" : " locked"}${rec?.t ? " done" : ""}`, disabled: !open, on: () => startLevel(level), label: `Level ${level.number}: ${level.data.name}` },
          h("span", { class: "card-num", text: String(level.number) }),
          thumbnail(level),
          h("span", { class: "card-name", text: level.data.name }),
          open ? dropRow(rec?.d ?? 0) : h("span", { class: "lock" }),
        ),
      )
    }
    setScreen("map", h("div", { class: "bar" }, dropBadge(), tabs, h("button", { class: "close-x", label: "Close", on: () => showHome() })), grid)
    grid.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true })
  }

  // ─── The wardrobe ──────────────────────────────────────────────────────────

  let shelf: Shelf = "fur"

  function paintItem(g: CanvasRenderingContext2D, item: Item, cx: number, cy: number, r: number): void {
    const look = heroLook()
    const pose = restPose()
    pose.mood = "happy"
    if (item.shelf === "glow") {
      const colors = glowById(item.id).colors
      g.lineCap = "round"
      for (let i = 0; i < colors.length; i++) {
        const y = cy + (i - (colors.length - 1) / 2) * r * 0.16
        g.globalCompositeOperation = "lighter"
        g.strokeStyle = `${colors[i]}66`
        g.lineWidth = r * 0.3
        g.beginPath()
        g.moveTo(cx - r * 0.8, y + r * 0.3)
        g.quadraticCurveTo(cx, y - r * 0.5, cx + r * 0.8, y + r * 0.3)
        g.stroke()
        g.globalCompositeOperation = "source-over"
        g.strokeStyle = colors[i] as string
        g.lineWidth = r * 0.1
        g.stroke()
      }
      return
    }
    const fur = item.shelf === "fur" ? furById(item.id) : look.fur
    const hat = item.shelf === "hat" ? hatById(item.id) : look.hat
    drawHero(g, cx, cy + r * 0.18, r * 0.58, pose, { fur, hat })
  }

  const earnText = (earn: Exclude<Earn, null>) => ("drops" in earn ? format(earn.drops) : "berries" in earn ? format(earn.berries) : `${format(earn.metres)} m`)
  const earnIcon = (earn: Exclude<Earn, null>) => ("drops" in earn ? "moon on" : "berries" in earn ? "berry-mark" : "loop-icon tiny")
  const earnLabel = (earn: Exclude<Earn, null>) =>
    "drops" in earn ? `${format(earn.drops)} moon drops` : "berries" in earn ? `${format(earn.berries)} berries` : `${format(earn.metres)} metres in endless`

  function swatch(entry: ShopItem, on: boolean): HTMLElement {
    const { item } = entry
    const name = item.shelf === "fur" ? furById(item.id).name : item.shelf === "hat" ? hatById(item.id).name : glowById(item.id).name
    const c = document.createElement("canvas")
    c.width = 112
    c.height = 112
    const g = c.getContext("2d")
    if (g) {
      g.scale(2, 2)
      paintItem(g, item, 28, 28, 26)
    }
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
            h("span", { class: earnIcon(earn), attrs: { "aria-hidden": "true" } }),
            h("span", { text: earnText(earn) }),
          ),
    ]
    const props = { class: `swatch${on ? " on" : ""}${entry.have ? "" : " shop"}`, label }
    if (entry.action === null) return h("div", { ...props, attrs: { role: "img" } }, ...parts)
    return h("button", { ...props, on: entry.action === "wear" ? () => wear(item) : () => void buy(item) }, ...parts)
  }

  const wear = (item: Item) => {
    if (!seam.wear(item.shelf, item.id)) return
    sound.click()
    attract = null
    showWardrobe()
  }

  const buy = async (item: Item) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") sound.good()
    else if (answer !== null && answer !== "declined") console.warn(`[glowvine] the host did not sell ${item.id} (${answer})`)
    attract = null
    if (screen === "wardrobe") showWardrobe()
    await seam.settled()
    if (screen === "wardrobe") showWardrobe()
  }

  function showWardrobe(): void {
    showAttract("meadow")
    const items = seam.shop(shelf)
    const wearing = seam.wearing(shelf)
    const hero = document.createElement("canvas")
    hero.className = "hero-preview"
    hero.width = 240
    hero.height = 240
    const g = hero.getContext("2d")
    if (g) {
      g.scale(2, 2)
      g.globalCompositeOperation = "lighter"
      g.drawImage(glowSprite(glowLook().colors[0] as string), 0, 0, 120, 120)
      g.globalCompositeOperation = "source-over"
      const pose = restPose()
      pose.mood = "happy"
      pose.lookX = 0
      drawHero(g, 60, 66, 32, pose, heroLook())
    }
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
    setScreen(
      "wardrobe",
      h("div", { class: "bar" }, wallet() ?? dropBadge(), tabs, h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      h("div", { class: "wardrobe-body" }, h("div", { class: "wardrobe-hero" }, hero), h("div", { class: "shelf" }, ...items.map((entry) => swatch(entry, entry.item.id === wearing)))),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── Results, summary, revive, end ─────────────────────────────────────────

  function showResults(refresh = false): void {
    const shown = lastLevel
    if (!shown) return
    hud.hide()
    const { level, drops, berries, ticks, answer } = shown
    const after = level.index + 1 < LEVELS.length ? (LEVELS[level.index + 1] as LevelRef) : null
    const offer = seam.pending
    const moons = h("div", { class: `big-moons${refresh ? " still" : ""}` })
    for (let i = 0; i < 3; i++) moons.append(h("span", { class: `big-moon${(drops >> i) & 1 ? " on" : ""}`, attrs: { style: `--i:${i}` } }))
    const gift = answer?.gift ?? null
    const card = h(
      "div",
      { class: "result-card" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-level", text: `${level.number} · ${level.data.name}` }),
        moons,
        h(
          "div",
          { class: "result-stats" },
          h("span", { class: "chip-stat" }, h("span", { class: "berry-mark" }), h("span", { text: format(berries) })),
          h("span", { class: "chip-stat", label: "Time" }, h("span", { class: "clock-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: `${timeText(ticks / TICK_HZ)} s` })),
          shown.bestTime ? h("span", { class: "chip-stat best", text: "Best!" }) : null,
        ),
      ),
      h(
        "div",
        { class: "result-side" },
        gift ? h("div", { class: "reward", text: "New in your wardrobe!" }) : answer?.berries ? h("div", { class: "reward" }, h("span", { class: "berry-mark" }), h("span", { text: `+${answer.berries}` })) : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leaveRun("map"), label: "Levels" }, h("span", { class: "icon map-icon small" })),
          h("button", { class: `again ${after ? "secondary" : "primary"}`, on: () => startLevel(level), label: "Again" }, h("span", { class: "again-icon" })),
          after && levelOpen(seam.save, after.index) ? h("button", { class: "primary next", on: () => startLevel(after) }, h("span", { text: "Next" }), h("span", { class: "play-icon small" })) : null,
        ),
        offer === "chest"
          ? h("button", { class: "offer", on: () => void takeChest() }, h("span", { class: "pod-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Open the seed pod" }))
          : null,
      ),
    )
    setScreen("results", card)
    if (!refresh) {
      for (let i = 0; i < bitCount(drops); i++) setTimeout(() => sound.star(i), 250 + i * 220)
    }
  }

  function showSummary(): void {
    const shown = lastRun
    if (!shown) return
    hud.hide()
    const card = h(
      "div",
      { class: "result-card" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-level", text: "Endless" }),
        h("div", { class: "big-far" }, h("span", { text: format(shown.metres) }), h("span", { class: "unit", text: "m" })),
        h(
          "div",
          { class: "result-stats" },
          shown.best && shown.metres > 0 ? h("span", { class: "chip-stat best", text: "New best!" }) : h("span", { class: "chip-stat" }, h("span", { class: "flag-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: `Best ${format(seam.save.best)} m` })),
          h("span", { class: "chip-stat" }, h("span", { class: "berry-mark" }), h("span", { text: format(shown.berries) })),
        ),
      ),
      h(
        "div",
        { class: "result-side" },
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leaveRun("home"), label: "Home" }, h("span", { class: "icon home-icon small" })),
          h("button", { class: "primary", on: () => startEndless(), label: "Again" }, h("span", { class: "again-icon dark" }), h("span", { text: "Again" })),
        ),
      ),
    )
    setScreen("summary", card)
    if (shown.best && shown.metres > 0) sound.finish()
  }

  function showRevive(): void {
    hud.hide()
    const r = run
    const card = h(
      "div",
      { class: "result-card revive-card" },
      h("div", { class: "result-main" }, h("div", { class: "result-level", text: "Endless" }), h("div", { class: "big-far" }, h("span", { text: format(r?.metres ?? 0) }), h("span", { class: "unit", text: "m" }))),
      h(
        "div",
        { class: "result-side" },
        h("button", { class: "offer bubble", on: () => void takeRevive() }, h("span", { class: "bubble-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Float back up" })),
        h("button", { class: "secondary", on: () => endRun() }, h("span", { text: "Done" })),
      ),
    )
    setScreen("revive", card)
  }

  function showEnd(): void {
    hud.hide()
    closeMenu()
    const next = LEVELS[nextLevelIndex(seam.save)] as LevelRef
    const v = seam.visit
    const row = (icon: string, label: string, value: string) =>
      h("div", { class: "end-row" }, h("span", { class: icon, attrs: { "aria-hidden": "true" } }), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    const lines: HTMLElement[] = []
    if (v.finished > 0) lines.push(row("icon map-icon small", "Levels", format(v.finished)))
    if (v.drops > 0) lines.push(row("moon on", "Moon drops", `+${v.drops}`))
    if (v.berries > 0) lines.push(row("berry-mark", "Berries", `+${format(v.berries)}`))
    if (v.best > 0) lines.push(row("icon loop-icon small", "Endless", `${format(v.best)} m`))
    setScreen(
      "end",
      h(
        "div",
        { class: "result-card end-card" },
        h("div", { class: "end-title", text: "Time’s up. Lovely swinging!" }),
        lines.length > 0 ? h("div", { class: "end-rows" }, ...lines) : null,
        h("div", { class: "end-next" }, h("span", { text: "Next time:" }), h("strong", { text: `${next.number} · ${next.data.name}` })),
      ),
    )
  }

  // ─── The menu inside a run ─────────────────────────────────────────────────

  function openMenu(): void {
    if (screen !== "play" || !run || arcade.over || menuOpen) return
    menuOpen = true
    button.release()
    sound.hush()
    menuEl.hidden = false
    const endless = run.kind.kind === "endless"
    menuEl.replaceChildren(
      h(
        "div",
        { class: "menu-card" },
        h("button", { class: "close-x", label: "Close", on: () => closeMenu() }),
        h(
          "button",
          {
            class: "primary",
            on: () => {
              const r = run
              if (!r) return
              closeMenu()
              r.banked = true
              seam.bank(r.sim.berriesTaken)
              if (r.kind.kind === "endless") {
                seam.finishRun(r.metres, 0, r.revives)
                startEndless()
              } else {
                seam.endRound(0)
                begin(r.kind)
              }
            },
          },
          h("span", { class: "again-icon dark" }),
          h("span", { text: "Restart" }),
        ),
        endless
          ? h("button", { class: "secondary", on: () => leaveRun("home") }, h("span", { class: "icon home-icon small" }), h("span", { text: "Home" }))
          : h("button", { class: "secondary", on: () => leaveRun("map") }, h("span", { class: "icon map-icon small" }), h("span", { text: "Levels" })),
      ),
    )
    menuEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  menuEl.addEventListener("click", (event) => {
    if (event.target === menuEl) closeMenu()
  })

  function closeMenu(): void {
    menuOpen = false
    menuEl.hidden = true
    menuEl.replaceChildren()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  const button = createButton(
    canvas,
    () => screen === "play" && !menuOpen && !arcade.paused && !arcade.over,
    () => {},
  )

  // On the title, the whole scene is a Play button.
  canvas.addEventListener("pointerdown", (event) => {
    if (screen !== "home" || arcade.over) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    startLevel(LEVELS[nextLevelIndex(seam.save)] as LevelRef)
  })

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (screen === "play") {
        if (menuOpen) closeMenu()
        else openMenu()
      } else if (screen === "map" || screen === "wardrobe") showHome()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "home") {
        event.preventDefault()
        startLevel(LEVELS[nextLevelIndex(seam.save)] as LevelRef)
      } else if (screen === "results" && lastLevel) {
        event.preventDefault()
        const after = LEVELS[lastLevel.level.index + 1]
        startLevel(after && levelOpen(seam.save, after.index) ? after : lastLevel.level)
      } else if (screen === "summary") {
        event.preventDefault()
        startEndless()
      }
    }
  })

  // ─── The loop ──────────────────────────────────────────────────────────────

  /** The first level, until it is finished once: a finger shows when to hold and when to let go. */
  const coach = (r: Run) => {
    if (r.kind.kind !== "level" || r.kind.level.index !== 0 || seam.seen(SEEN_RELEASE)) {
      hud.teach(null)
      return
    }
    const s = r.sim
    if (s.mode === "swing") {
      seam.see(SEEN_SWING)
      const deg = (Math.atan2(s.vy, s.vx) * 180) / Math.PI
      const sweet = s.vx > 0 && deg >= SWEET_MIN_DEG && deg <= SWEET_MAX_DEG && Math.hypot(s.vx, s.vy) >= SWEET_MIN_SPEED
      hud.teach(sweet ? "let-go" : null)
    } else if (s.mode === "perch") hud.teach("hold")
    else if (s.mode === "air" && s.target() !== null && (!seam.seen(SEEN_SWING) || s.vy < -2)) hud.teach("hold")
    else hud.teach(null)
  }

  arcade.loop((dt) => {
    const now = performance.now()
    if (screen === "play" && run) {
      if (!menuOpen) run.update(dt, button.held(), frame)
      hud.update(now, run.sim.berriesTaken, run.metres)
      coach(run)
    } else if (attract && !attract.scenery) {
      attract.update(dt, false, frame)
    }
    draw()
    govern(now)
  })

  function applySettings(): void {
    const el = document.documentElement
    el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    el.setAttribute("data-scheme", arcade.settings.scheme)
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
    if (screen === "results") showResults(true)
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") hud.say("Almost time!", performance.now(), 3000)
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") hud.say("Last swing, finish it!", performance.now(), 3500)
  })
  arcade.on("pause", () => {
    button.release()
    sound.hush()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    const r = run
    if (r && !r.banked) {
      r.banked = true
      seam.bank(r.sim.berriesTaken)
      if (r.kind.kind === "endless" && seam.inRound) {
        const best = seam.finishRun(r.metres, 0, r.revives)
        lastRun = { metres: r.metres, berries: r.sim.berriesTaken, best }
      } else if (r.kind.kind === "level" && r.sim.mode === "done" && seam.inRound) {
        const s = r.sim
        seam.finishLevel(r.kind.level, s.dropsTaken, 0, s.endTick - s.startTick)
      }
    }
    seam.endRound(0)
    seam.timeUp()
    closeMenu()
    button.release()
    sound.hush()
    hud.hide()
    if (r && screen === "play") {
      r.scenery = true
    }
    showEnd()
    draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  if (stress) {
    // The heaviest representative load: endless at its hardest, flown by the pilot.
    begin({ kind: "stress", seed: 4242 })
    return
  }
  showHome()

  void (async () => {
    if ((await seam.load()) && screen === "home") {
      attract = null
      showHome()
    }
  })().catch((error: unknown) => console.error("[glowvine] could not load the save", error))
}
