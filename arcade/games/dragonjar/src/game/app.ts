// Dragonjar: the screens, and the kit's events wired to them.
//
// Home (Play, Jars, Today, Book, Wardrobe) → a run in a jar → its card →
// again. A run goes until the jar overflows; once a run, a problem can sweep
// the top away. The save, rounds, offers and the shop live in `seam.ts`,
// tested against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { BOOK_SIZE, bookCount, jarOpen, starsOf, streakDays, totalDragons, totalStars } from "../save.ts"
import { type Daily, dailyFor } from "../sim/daily.ts"
import { Game, type PowerKind } from "../sim/game.ts"
import { GOALS, goalText, met, metBits } from "../sim/goals.ts"
import { type Jar, type JarId, JARS, jarById } from "../sim/jars.ts"
import { DRAGON, KINDS, nameOf } from "../sim/kinds.ts"
import { Pilot, type Style } from "../sim/pilot.ts"
import { type Earn, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { drawPower, type GlassId, jarLayers, portrait, sprite, type TrailId } from "./art.ts"
import { DRAGONS, drawDragon, drawFace, type HatId, SPRITE_SPAN } from "./creatures.ts"
import { h, picture, starRow } from "./dom.ts"
import { Hud } from "./hud.ts"
import { createAim } from "./input.ts"
import { type Layout, layoutFor } from "./layout.ts"
import { type Look, quietHooks, Scene, type SceneHooks } from "./scene.ts"
import { type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"

type Screen = "home" | "jars" | "daily" | "book" | "wardrobe" | "play" | "revive" | "moment" | "summary" | "end"

const SHELVES: readonly (readonly [Shelf, string])[] = [
  ["hat", "Hats"],
  ["glass", "Glass"],
  ["trail", "Trails"],
]

/** Things shown once. */
const SEEN_AIM = 1
const SEEN_POWER = 2

/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_MS = 1300
/** How long the jar sits full before its card comes up. */
const OVERFLOW_PAUSE_MS = 900

type Run = {
  readonly game: Game
  readonly scene: Scene
  readonly jar: Jar
  readonly daily: Daily | null
  readonly pilot: Pilot | null
  /** Stars this jar had when the run began. */
  readonly startStars: number
  banked: boolean
  /** Goals met so far in this run, shown. */
  shownGoals: number
  /** Kinds met for the first time in this run. */
  readonly firsts: number[]
  dragonFirst: boolean
  overflowAt: number
  lastStreakShout: number
  stressHatch: number
}

type Summary = { run: Run; best: boolean; newStars: number; dailyFirst: boolean; answer: OfferAnswer | null }

declare global {
  // A script (the layout test, a scripted play-through) may let the pilot play.
  var dragonjarAutopilot: boolean | Style | "fill" | undefined
}

export function startDragonjar(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Dragonjar" })
  const screenEl = h("div", { class: "screen" })
  const hud = new Hud(
    () => openMenu(),
    () => usePower(),
  )
  const menuEl = h("div", { class: "menu", attrs: { hidden: "" } })
  root.replaceChildren(canvas, hud.root, screenEl, menuEl)
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("dragonjar needs a 2D canvas")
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
  const calm = () => arcade.settings.reducedMotion
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const stress = arcade.settings.stress

  let screen: Screen = "home"
  let run: Run | null = null
  let attract: Scene | null = null
  let attractPilot: Pilot | null = null
  let menuOpen = false
  let dpr = 1
  let layout: Layout = layoutFor(390, 844, { top: 0, right: 0, bottom: 0, left: 0 }, JARS[0] as Jar)
  let summary: Summary | null = null
  let today: Daily = dailyFor(new Date())

  const look = (): Look => ({ hat: seam.wearing("hat") as HatId, glass: seam.wearing("glass") as GlassId, trail: seam.wearing("trail") as TrailId })
  const openJar = (id: JarId) => jarOpen(seam.save, id)
  const playJar = (): JarId => {
    const id = seam.save.jar as JarId
    return JARS.some((j) => j.id === id) && openJar(id) ? id : "pantry"
  }

  // ─── Quality: a slow device draws fewer pixels, then fewer particles ───────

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
      } else effects = Math.max(0.3, effects - 0.25)
    } else if (fastFor > 4) {
      fastFor = 0
      if (effects < 1) effects = Math.min(1, effects + 0.25)
      else if (quality < 1) {
        quality = Math.min(1, quality + 0.25)
        resize()
      }
    }
    for (const s of [run?.scene, attract]) if (s) s.particles.budget = effects
  }

  const shownScene = (): Scene | null => run?.scene ?? attract
  const shownJar = (): Jar => shownScene()?.game.jar ?? (JARS[0] as Jar)

  const resize = () => {
    dpr = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * quality)
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    layout = layoutFor(w, hh, arcade.settings.safeArea, shownJar())
    hud.place(layout)
    still = null
    draw()
  }

  /** A scene drawn behind a still screen: drawn once, until the screen or the size changes. */
  let still: Scene | null = null
  const stillScreen = () => screen !== "home" && screen !== "play"

  function draw(): void {
    const s = shownScene()
    if (!s) return
    s.scenery = stillScreen() || (screen === "play" && menuOpen)
    if (stillScreen() && still === s) return
    s.draw(ctx, layout, dpr)
    still = stillScreen() ? s : null
  }

  // ─── The title's jar ───────────────────────────────────────────────────────

  const showAttract = (jarId: JarId) => {
    if (attract && attract.game.jar.id === jarId) return
    const game = new Game({ jar: jarById(jarId), seed: 11 + jarId.length })
    attract = new Scene(game, look(), silent, quietHooks, calm)
    attract.attract = true
    attract.particles.budget = effects
    attractPilot = new Pilot("attract", 5)
    // Start with a little already in the jar.
    for (let i = 0; i < 60 * 14; i++) {
      attractPilot.play(game, 1 / 60)
      attract.update(1 / 60, true)
    }
    if (!run) resize()
  }

  // ─── Runs ──────────────────────────────────────────────────────────────────

  const hooks = (): SceneHooks => ({
    onKind: (tier) => onKind(tier),
    onMerge: (tier, chain) => onMerge(tier, chain),
    onDragon: () => onDragon(),
    onOverflow: () => onOverflow(),
    onPowerReady: (power) => onPowerReady(power),
    onStreak: (n) => {
      const r = run
      if (!r || n < 3 || n - r.lastStreakShout < 2) return
      r.lastStreakShout = n
      hud.shout(`Streak ${n}!`, performance.now())
    },
    onGust: () => {},
  })

  const begin = (jarId: JarId, daily: Daily | null = null) => {
    if (arcade.over) return
    seam.dropOffer()
    closeMenu()
    const jar = jarById(jarId)
    const seed = daily ? daily.seed : (Date.now() % 1_000_000) + 1
    const game = new Game({ jar, seed, twist: daily?.twist.twist ?? null, stress })
    if (seam.bonusPower && !game.twist.noPowers && !stress) {
      game.held = seam.bonusPower
      seam.bonusPower = null
    }
    const scene = new Scene(game, look(), sound, hooks(), calm)
    scene.met = seam.save.met
    scene.dragonKnown = !seam.firstDragon(jar.id)
    scene.particles.budget = effects
    run = {
      game,
      scene,
      jar,
      daily,
      pilot: stress ? new Pilot("stress", 3) : null,
      startStars: daily ? 0 : starsOf(seam.save, jar.id),
      banked: false,
      shownGoals: 0,
      firsts: [],
      dragonFirst: false,
      overflowAt: 0,
      lastStreakShout: 0,
      stressHatch: 4,
    }
    game.aim(jar.width / 2)
    attract = null
    attractPilot = null
    screen = "play"
    still = null
    screenEl.replaceChildren()
    screenEl.hidden = true
    resize()
    hud.show(daily ? (seam.save.daily.day === daily.day ? seam.save.daily.best : 0) : (seam.save.best[jar.id] ?? 0))
    const goals = daily ? [goalText(daily.goal, format)] : GOALS[jar.id].map((g) => goalText(g, format))
    run.shownGoals = daily ? (seam.save.daily.day === daily.day && seam.save.daily.done ? 1 : 0) : run.startStars
    hud.setGoals(goals, run.shownGoals, !stress)
    aim.release()
    seam.beginRound()
    for (const b of game.phys.bodies) onKind(b.tier, true)
    onKind(("tier" in game.current ? game.current.tier : 0) as number, true)
  }

  /** A kind seen for the first time ever: a page of the Book, shown in play. */
  function onKind(tier: number, quiet = false): void {
    const r = run
    if (!r || stress) return
    if (!seam.meet(tier)) return
    r.firsts.push(tier)
    r.scene.met = seam.save.met
    if (quiet || tier <= 1) return
    hud.shout(`New: ${nameOf(tier)}!`, performance.now(), true)
    sound.newKind()
    if (!calm()) r.game.slowDown(0.35, 0.4)
  }

  function onMerge(_tier: number, chain: number): void {
    const r = run
    if (!r) return
    if (chain >= 3) hud.shout(`Chain ×${chain}!`, performance.now(), chain >= 5)
    checkGoals(r)
  }

  function checkGoals(r: Run): void {
    if (stress) return
    const stats = r.game.stats
    let bits: number
    if (r.daily) bits = met(r.daily.goal, stats) || r.shownGoals ? 1 : 0
    else bits = metBits(GOALS[r.jar.id], stats) | r.startStars
    const fresh = bits & ~r.shownGoals
    if (fresh === 0) return
    r.shownGoals = bits
    hud.renderGoals(bits)
    const texts = r.daily ? [goalText(r.daily.goal, format)] : GOALS[r.jar.id].map((g) => goalText(g, format))
    for (let i = 0; i < texts.length; i++) {
      if ((fresh >> i) & 1) {
        hud.shout(`★ ${texts[i]}`, performance.now() + 40, true)
        sound.star(i)
      }
    }
  }

  function onDragon(): void {
    const r = run
    if (!r || stress) {
      return
    }
    const first = seam.firstDragon(r.jar.id)
    seam.hatched(r.jar.id)
    r.scene.dragonKnown = true
    if (first) r.dragonFirst = true
    hud.shout(first ? `The ${r.jar.dragon}!` : "A dragon!", performance.now() + 500, true)
    checkGoals(r)
  }

  function onPowerReady(power: PowerKind): void {
    if (!run || stress) return
    hud.shout(power === "pop" ? "Pop!" : power === "rainbow" ? "Rainbow!" : "Shrink!", performance.now())
  }

  function onOverflow(): void {
    const r = run
    if (!r || arcade.over) return
    aim.release()
    r.overflowAt = performance.now()
  }

  const usePower = () => {
    const r = run
    if (!r || screen !== "play" || menuOpen || arcade.paused || arcade.over) return
    if (r.game.togglePower()) {
      sound.click()
      seam.see(SEEN_POWER)
    }
  }

  /** Bank the run: its card, its round ended with its score. */
  function finishRun(r: Run): Summary {
    r.banked = true
    const result = seam.finishRun({ jar: r.jar.id, stats: r.game.stats, seconds: r.game.seconds, daily: r.daily })
    return { run: r, ...result, answer: null }
  }

  function endRun(): void {
    const r = run
    if (!r) return
    if (!r.banked) summary = finishRun(r)
    if (arcade.over) return
    seam.offerAfterRun()
    showSummary()
  }

  /** Leave a run for a menu: it is banked like any other end. */
  const leaveRun = (to: "home" | "jars") => {
    seam.dropOffer()
    closeMenu()
    const r = run
    if (r && !r.banked) finishRun(r)
    run = null
    summary = null
    hud.hide()
    if (to === "jars") showJars()
    else showHome()
  }

  // ─── Offers: a problem at a pause, never while creatures fall ──────────────

  async function takeRevive(): Promise<void> {
    const answer = await seam.ask("revive")
    if (arcade.over) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      // Nothing happened: back to the full jar, every choice on it one that works.
      showRevive()
      return
    }
    showMoment(answer, () => {
      const r = run
      if (answer.outcome === "correct" && r && !arcade.over) {
        r.game.revive()
        screen = "play"
        still = null
        screenEl.replaceChildren()
        screenEl.hidden = true
        hud.show(r.daily ? seam.save.daily.best : (seam.save.best[r.jar.id] ?? 0))
        hud.renderGoals(r.shownGoals)
        aim.release()
      } else endRun()
    })
  }

  async function takeChest(): Promise<void> {
    const answer = await seam.ask("chest")
    if (!answer || arcade.over) return
    if (answer.outcome === "declined" || answer.outcome === "unavailable") {
      showSummary(true)
      return
    }
    if (summary) summary.answer = answer
    showMoment(answer, () => showSummary(true))
  }

  /** What a problem's answer meant, in Dragonjar's own way: a second, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const { kind, outcome } = answer
    const good = outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    // Plain and kind: what happened, never a grade.
    const word = kind === "revive" ? (good ? "Swept clean!" : "Next time!") : good ? (answer.gift ? "A gift!" : "Magic for next time!") : "Next time!"
    const art = picture("moment-art", 120, 120, (g) => paintMoment(g, kind, good, answer))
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
    const length = MOMENT_MS + (answer.gift || answer.power ? 500 : 0)
    let shown = 0
    const timer = setInterval(() => {
      if (arcade.paused) return
      shown += 100
      if (shown >= length) go()
    }, 100)
  }

  function paintMoment(g: CanvasRenderingContext2D, kind: "chest" | "revive", good: boolean, answer: OfferAnswer): void {
    const c = 60
    g.save()
    const halo = g.createRadialGradient(c, c, 10, c, c, 60)
    halo.addColorStop(0, good ? "rgba(255, 228, 120, 0.7)" : "rgba(200, 200, 255, 0.35)")
    halo.addColorStop(1, "rgba(255, 228, 120, 0)")
    g.fillStyle = halo
    g.fillRect(0, 0, 120, 120)
    g.restore()
    if (kind === "revive") {
      // The jar's top, swept clean and sparkling; or a full jar resting.
      g.save()
      g.translate(c, c + 8)
      g.strokeStyle = "rgba(220, 240, 255, 0.95)"
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(-30, -38)
      g.lineTo(-30, 26)
      g.quadraticCurveTo(-30, 36, -20, 36)
      g.lineTo(20, 36)
      g.quadraticCurveTo(30, 36, 30, 26)
      g.lineTo(30, -38)
      g.stroke()
      const tiers = good ? [2, 4, 1, 3] : [2, 4, 1, 3, 5, 0, 2]
      const spots = [
        [-16, 24, 0],
        [12, 20, 1],
        [-4, 8, 2],
        [16, 2, 3],
        [-14, -12, 4],
        [8, -22, 5],
        [-6, -34, 6],
      ] as const
      tiers.forEach((t, i) => {
        const [x, y] = spots[i] as readonly [number, number, number]
        g.save()
        g.translate(x, y)
        drawPortraitSmall(g, t, 7 + t * 0.6)
        g.restore()
      })
      if (good) {
        g.fillStyle = "#fff6c8"
        for (const [x, y, r] of [
          [-20, -30, 4],
          [14, -36, 3],
          [0, -22, 5],
          [22, -14, 3],
        ] as const) {
          g.beginPath()
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2
            const rr = k % 2 ? r * 0.4 : r
            g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
          }
          g.closePath()
          g.fill()
        }
      }
      g.restore()
      return
    }
    if (good && answer.gift) {
      paintItem(g, answer.gift, c, c, 44)
      return
    }
    if (good && answer.power) {
      g.save()
      g.translate(c, c)
      drawPower(g, answer.power, 30, 0.4)
      g.restore()
      return
    }
    // A gift box: open with light, or shut with its bow.
    g.save()
    g.translate(c, c + 10)
    g.fillStyle = "#ff6f9f"
    g.fillRect(-28, -14, 56, 40)
    g.fillStyle = "#ffd34a"
    g.fillRect(-5, -14, 10, 40)
    g.fillStyle = "#ff8fb5"
    g.fillRect(-32, -26, 64, 14)
    g.fillStyle = "#ffd34a"
    g.fillRect(-5, -26, 10, 14)
    g.beginPath()
    g.ellipse(-10, -32, 10, 6, -0.4, 0, Math.PI * 2)
    g.ellipse(10, -32, 10, 6, 0.4, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }

  function drawPortraitSmall(g: CanvasRenderingContext2D, tier: number, R: number): void {
    const img = portrait(tier, R * 2)
    const span = SPRITE_SPAN * R
    g.drawImage(img, -span / 2, -span / 2, span, span)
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
    return balance === null ? null : h("div", { class: "badge wallet", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const starBadge = () => h("div", { class: "badge", label: "Stars" }, h("span", { class: "star on" }), h("span", { text: format(totalStars(seam.save)) }))
  const dragonBadge = () =>
    totalDragons(seam.save) > 0
      ? h("div", { class: "badge", label: "Dragons hatched" }, h("span", { class: "egg-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: format(totalDragons(seam.save)) }))
      : null

  const jarArt = (jar: Jar, w: number, hh: number, locked = false) =>
    picture("jar-art", w, hh, (g) => {
      const s = Math.min(w / (jar.width + 2.4), hh / (jar.depth + 1.6))
      const ox = (w - jar.width * s) / 2
      const oy = (hh - jar.depth * s) / 2 + 0.2 * s
      g.save()
      g.translate(ox, oy)
      const layers = jarLayers(jar, "clear", s)
      g.drawImage(layers.back, layers.x0, layers.y0)
      if (!locked) {
        // A few of its creatures, and its dragon if hatched.
        const pile = [
          [0.22, 0.86, 3],
          [0.62, 0.84, 4],
          [0.42, 0.62, 2],
          [0.8, 0.6, 1],
          [0.25, 0.5, 0],
        ] as const
        for (const [fx, fy, t] of pile) {
          const r = KINDS[t]?.r ?? 1
          g.save()
          g.translate(fx * jar.width * s, fy * jar.depth * s)
          drawPortraitSmall(g, t, r * s)
          g.restore()
        }
        if ((seam.save.dragons[jar.id] ?? 0) > 0) {
          g.save()
          g.translate(jar.width * 0.5 * s, jar.depth * 0.2 * s)
          drawDragon(g, DRAGONS[jar.id] as (typeof DRAGONS)[string], jar.width * 0.42 * s, 1.1, 0)
          g.restore()
        }
      }
      g.drawImage(layers.front, layers.x0, layers.y0)
      g.restore()
    })

  function showHome(): void {
    today = dailyFor(new Date())
    const jarId = playJar()
    showAttract(jarId)
    const jar = jarById(jarId)
    const play = h("button", { class: "primary play", label: `Play ${jar.name}`, on: () => begin(jarId) }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: "Play" }))
    const dailyDone = seam.save.daily.day === today.day && seam.save.daily.done
    setScreen(
      "home",
      h("div", { class: "home-top" }, starBadge(), dragonBadge()),
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Dragonjar" } }, h("span", { class: "logo-word", text: "Dragonjar" })),
      h("div", { class: "home-play" }, play, h("div", { class: "home-jar", text: jar.name })),
      h(
        "div",
        { class: "home-row" },
        h("button", { class: "tile", label: "Jars", on: () => showJars() }, h("span", { class: "icon jar-icon" }), h("span", { class: "tile-text", text: "Jars" })),
        h(
          "button",
          { class: `tile${dailyDone ? " done" : " fresh"}`, label: "Today's jar", on: () => showDaily() },
          h("span", { class: "icon sun-icon" }),
          h("span", { class: "tile-text", text: "Today" }),
        ),
        h("button", { class: "tile", label: "Book", on: () => showBook() }, h("span", { class: "icon book-icon" }), h("span", { class: "tile-text", text: `${bookCount(seam.save)}/${BOOK_SIZE}` })),
        h("button", { class: "tile", label: "Wardrobe", on: () => showWardrobe() }, h("span", { class: "icon hat-icon" }), h("span", { class: "tile-text", text: "Wardrobe" })),
      ),
    )
  }

  function showJars(): void {
    const save = seam.save
    const cards = JARS.map((jar) => {
      const open = openJar(jar.id)
      const best = save.best[jar.id] ?? 0
      return h(
        "button",
        { class: `jar-card${open ? "" : " locked"}`, disabled: !open, label: open ? jar.name : `${jar.name}: ${jar.opensAt} stars`, on: () => begin(jar.id) },
        jarArt(jar, 92, 100, !open),
        h("span", { class: "jar-name", text: jar.name }),
        open
          ? h("span", { class: "jar-meta" }, starRow(starsOf(save, jar.id)), best > 0 ? h("span", { class: "jar-best", text: format(best) }) : null)
          : h("span", { class: "jar-meta lock-need" }, h("span", { class: "lock" }), h("span", { class: "star on" }), h("span", { text: format(jar.opensAt) })),
      )
    })
    setScreen("jars", h("div", { class: "bar" }, starBadge(), h("div", { class: "bar-title", text: "Jars" }), h("button", { class: "close-x", label: "Close", on: () => showHome() })), h("div", { class: "jar-grid" }, ...cards))
    screenEl.querySelector<HTMLButtonElement>(".jar-card:not(:disabled)")?.focus({ preventScroll: true })
  }

  function showDaily(): void {
    today = dailyFor(new Date())
    const save = seam.save
    const jar = jarById(today.jar)
    const doneToday = save.daily.day === today.day && save.daily.done
    const bestToday = save.daily.day === today.day ? save.daily.best : 0
    const days = streakDays(save, today.day)
    setScreen(
      "daily",
      h("div", { class: "bar" }, starBadge(), h("div", { class: "bar-title", text: "Today" }), h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      h(
        "div",
        { class: "daily-card" },
        jarArt(jar, 110, 120),
        h(
          "div",
          { class: "daily-info" },
          h("div", { class: "daily-jar", text: jar.name }),
          h("div", { class: "chip twist" }, h("span", { class: `twist-icon ${today.twist.id}`, attrs: { "aria-hidden": "true" } }), h("span", { text: today.twist.name })),
          h("div", { class: `chip goal${doneToday ? " done" : ""}` }, h("span", { class: doneToday ? "star on" : "star" }), h("span", { text: goalText(today.goal, format) })),
          h(
            "div",
            { class: "daily-stats" },
            days > 0 ? h("span", { class: "chip-stat", label: "Days in a row" }, h("span", { class: "flame", attrs: { "aria-hidden": "true" } }), h("span", { text: format(days) })) : null,
            bestToday > 0 ? h("span", { class: "chip-stat", label: "Best today" }, h("span", { class: "trophy", attrs: { "aria-hidden": "true" } }), h("span", { text: format(bestToday) })) : null,
          ),
          h("button", { class: "primary", on: () => begin(today.jar, today) }, h("span", { class: "play-icon small" }), h("span", { text: "Play" })),
        ),
      ),
    )
  }

  function showBook(): void {
    const save = seam.save
    const cards: HTMLElement[] = []
    for (let t = 0; t < KINDS.length; t++) {
      const known = (save.met & (1 << t)) !== 0
      cards.push(
        h(
          "div",
          { class: `page${known ? "" : " unknown"}`, attrs: { role: "img", "aria-label": known ? nameOf(t) : "Not met yet" } },
          picture("page-art", 56, 56, (g) => {
            const R = 18
            const img = portrait(t, R * 2, "none", !known)
            const span = SPRITE_SPAN * R
            g.drawImage(img, 28 - span / 2, 30 - span / 2, span, span)
          }),
          h("span", { class: "page-name", text: known ? nameOf(t) : "?" }),
          known && (save.made[t] ?? 0) > 0 ? h("span", { class: "page-count", text: `×${format(save.made[t] ?? 0)}` }) : null,
        ),
      )
    }
    for (const jar of JARS) {
      const n = save.dragons[jar.id] ?? 0
      cards.push(
        h(
          "div",
          { class: `page dragon${n > 0 ? "" : " unknown"}`, attrs: { role: "img", "aria-label": n > 0 ? jar.dragon : "Not hatched yet" } },
          picture("page-art", 56, 56, (g) => {
            g.translate(30, 32)
            if (n > 0) drawDragon(g, DRAGONS[jar.id] as (typeof DRAGONS)[string], 46, 1.1, 0)
            else drawDragon(g, { body: "#3b2a5c", light: "#4b3a6c", dark: "#2b1a4c", belly: "#3b2a5c", wing: "#3b2a5c" }, 46, 1.1, 0)
          }),
          h("span", { class: "page-name", text: n > 0 ? jar.dragon : "?" }),
          n > 0 ? h("span", { class: "page-count", text: `×${format(n)}` }) : null,
        ),
      )
    }
    setScreen(
      "book",
      h("div", { class: "bar" }, h("div", { class: "badge", label: "Pages" }, h("span", { class: "book-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: `${bookCount(save)}/${BOOK_SIZE}` })), h("div", { class: "bar-title", text: "Book" }), h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      h("div", { class: "book-grid" }, ...cards),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── The wardrobe ──────────────────────────────────────────────────────────

  let shelf: Shelf = "hat"

  function paintItem(g: CanvasRenderingContext2D, item: Item, cx: number, cy: number, r: number): void {
    g.save()
    g.translate(cx, cy)
    if (item.shelf === "hat") {
      const R = r * 0.55
      const img = sprite(4, item.id as HatId, R * 2)
      const span = SPRITE_SPAN * R
      g.drawImage(img, -span / 2, -span / 2 + R * 0.2, span, span)
      g.translate(0, R * 0.2)
      drawFace(g, 4, R, { lookX: 0, lookY: 0.2, blink: 0, wide: false, mood: "happy" })
    } else if (item.shelf === "glass") {
      const jar = JARS[0] as Jar
      const s = (r * 1.7) / jar.depth
      g.translate((-jar.width / 2) * s, (-jar.depth / 2) * s)
      const layers = jarLayers(jar, item.id as GlassId, s)
      g.drawImage(layers.back, layers.x0, layers.y0)
      g.drawImage(layers.front, layers.x0, layers.y0)
    } else paintTrail(g, item.id as TrailId, r)
    g.restore()
  }

  function paintTrail(g: CanvasRenderingContext2D, trail: TrailId, r: number): void {
    const R = r * 0.32
    for (let i = 0; i < 6; i++) {
      const y = -r * 0.8 + i * r * 0.22
      const x = Math.sin(i * 1.3) * r * 0.12
      const k = 1 - i / 7
      g.globalAlpha = 1 - i * 0.13
      if (trail === "hearts") {
        g.fillStyle = "#ff7fb0"
        const s = r * 0.1 * k
        g.beginPath()
        g.moveTo(x, y + s * 0.8)
        g.bezierCurveTo(x - s * 1.4, y - s * 0.2, x - s * 0.5, y - s * 1.2, x, y - s * 0.35)
        g.bezierCurveTo(x + s * 0.5, y - s * 1.2, x + s * 1.4, y - s * 0.2, x, y + s * 0.8)
        g.fill()
      } else if (trail === "bubbles") {
        g.strokeStyle = "rgba(200, 240, 255, 0.95)"
        g.lineWidth = 2
        g.beginPath()
        g.arc(x, y, r * 0.08 * k + 2, 0, Math.PI * 2)
        g.stroke()
      } else {
        g.fillStyle = trail === "comet" ? (i % 2 ? "#ffb347" : "#ff6a3d") : trail === "rainbow" ? (["#ff5f6d", "#ffa94a", "#ffe45c", "#5fe08a", "#4cc3ff", "#9b6bff"][i] as string) : "#fff6c8"
        g.beginPath()
        g.arc(x, y, r * 0.07 * k + 1.5, 0, Math.PI * 2)
        g.fill()
      }
    }
    g.globalAlpha = 1
    const img = sprite(1, "none", R * 2)
    const span = SPRITE_SPAN * R
    g.drawImage(img, -span / 2, r * 0.55 - span / 2, span, span)
    g.translate(0, r * 0.55)
    drawFace(g, 1, R, { lookX: 0, lookY: 1, blink: 0, wide: false, mood: "oh" })
  }

  const earnText = (earn: Exclude<Earn, null>) => ("stars" in earn ? format(earn.stars) : "book" in earn ? format(earn.book) : "dragons" in earn ? format(earn.dragons) : format(earn.merges))
  const earnIcon = (earn: Exclude<Earn, null>) => ("stars" in earn ? "star on" : "book" in earn ? "book-mark" : "dragons" in earn ? "egg-mark" : "merge-mark")
  const earnLabel = (earn: Exclude<Earn, null>) =>
    "stars" in earn ? `${format(earn.stars)} stars` : "book" in earn ? `${format(earn.book)} pages of the Book` : "dragons" in earn ? `${format(earn.dragons)} dragons hatched` : `${format(earn.merges)} merges`

  function swatch(entry: ShopItem, on: boolean): HTMLElement {
    const { item } = entry
    const art = picture("swatch-art", 56, 56, (g) => paintItem(g, item, 28, 28, 26))
    const earn = item.earn
    const label = entry.have ? item.name : [item.name, earn ? earnLabel(earn) : null, entry.price !== null ? `${format(entry.price)} points` : null].filter((x) => x !== null).join(", ")
    const parts: (HTMLElement | null)[] = [
      art,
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
    if (attract) attract.look = look()
    showWardrobe()
  }

  const buy = async (item: Item) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") sound.good()
    else if (answer !== null && answer !== "declined") console.warn(`[dragonjar] the host did not sell ${item.id} (${answer})`)
    if (attract) attract.look = look()
    if (screen === "wardrobe") showWardrobe()
    await seam.settled()
    if (screen === "wardrobe") showWardrobe()
  }

  function showWardrobe(): void {
    const items = seam.shop(shelf)
    const wearing = seam.wearing(shelf)
    const l = look()
    const preview = picture("wardrobe-preview", 120, 132, (g) => {
      const jar = JARS[0] as Jar
      const s = 120 / (jar.width + 3)
      g.translate((120 - jar.width * s) / 2, 6 + 0.6 * s)
      const layers = jarLayers(jar, l.glass, s)
      g.drawImage(layers.back, layers.x0, layers.y0)
      for (const [fx, fy, t] of [
        [0.27, 0.86, 4],
        [0.7, 0.86, 3],
        [0.48, 0.6, 5],
        [0.2, 0.62, 1],
        [0.78, 0.62, 2],
      ] as const) {
        const R = (KINDS[t]?.r ?? 1) * s
        g.save()
        g.translate(fx * jar.width * s, fy * jar.depth * s)
        const img = sprite(t, l.hat, R * 2)
        const span = SPRITE_SPAN * R
        g.drawImage(img, -span / 2, -span / 2, span, span)
        drawFace(g, t, R, { lookX: 0, lookY: -0.4, blink: 0, wide: false, mood: "happy" })
        g.restore()
      }
      g.drawImage(layers.front, layers.x0, layers.y0)
      g.save()
      g.translate(jar.width * 0.5 * s, jar.depth * 0.25 * s)
      paintTrail(g, l.trail, 1.6 * s)
      g.restore()
    })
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
      h("div", { class: "bar" }, wallet() ?? starBadge(), tabs, h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      h("div", { class: "wardrobe-body" }, h("div", { class: "wardrobe-hero" }, preview), h("div", { class: "shelf" }, ...items.map((entry) => swatch(entry, entry.item.id === wearing)))),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── The run's card, the full jar, the end ─────────────────────────────────

  function showRevive(): void {
    const r = run
    if (!r) return
    hud.hide()
    const offer = seam.canRevive(r.game.revives)
    const card = h(
      "div",
      { class: "result-card revive-card" },
      h("div", { class: "result-main" }, h("div", { class: "result-title", text: "The jar is full!" }), h("div", { class: "big-score", text: format(r.game.stats.score) })),
      h(
        "div",
        { class: "result-side" },
        offer ? h("button", { class: "offer sweep", on: () => void takeRevive() }, h("span", { class: "sweep-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Sweep the top" })) : null,
        h("button", { class: offer ? "secondary" : "primary", on: () => endRun() }, h("span", { text: "Done" })),
      ),
    )
    setScreen("revive", card)
  }

  function showSummary(refresh = false): void {
    const shown = summary
    if (!shown) return
    hud.hide()
    const { run: r, best, newStars, dailyFirst, answer } = shown
    const stats = r.game.stats
    const offer = seam.chestOnOffer
    const highest = Math.min(DRAGON, stats.highest)
    const goals = r.daily ? [r.daily.goal] : GOALS[r.jar.id]
    const haveBits = r.daily ? (met(r.daily.goal, stats) || (seam.save.daily.day === r.daily.day && seam.save.daily.done) ? 1 : 0) : starsOf(seam.save, r.jar.id)
    const freshBits = r.daily ? (dailyFirst ? 1 : 0) : newStars
    const goalRows = goals.map((g, i) =>
      h(
        "div",
        { class: `goal-row${(haveBits >> i) & 1 ? " done" : ""}${(freshBits >> i) & 1 && !refresh ? " fresh" : ""}`, attrs: { style: `--i:${i}` } },
        h("span", { class: (haveBits >> i) & 1 ? "star on" : "star" }),
        h("span", { class: "goal-text", text: goalText(g, format) }),
      ),
    )
    const gift = answer?.gift ?? null
    const card = h(
      "div",
      { class: "result-card" },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-title", text: r.daily ? "Today's jar" : r.jar.name }),
        h("div", { class: "big-score", text: format(stats.score) }),
        h(
          "div",
          { class: "result-stats" },
          best && stats.score > 0 ? h("span", { class: "chip-stat best", text: "New best!" }) : null,
          highest >= 0
            ? h(
                "span",
                { class: "chip-stat", label: `Biggest: ${nameOf(highest)}` },
                picture("chip-art", 26, 26, (g) => {
                  if (highest >= DRAGON) {
                    g.translate(13, 14)
                    drawDragon(g, DRAGONS[r.jar.id] as (typeof DRAGONS)[string], 24, 1.1, 0)
                  } else {
                    g.translate(13, 13)
                    drawPortraitSmall(g, highest, 9)
                  }
                }),
                h("span", { text: nameOf(highest) }),
              )
            : null,
          stats.bestChain >= 2 ? h("span", { class: "chip-stat", label: "Best chain" }, h("span", { class: "chain-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: `×${stats.bestChain}` })) : null,
        ),
        h("div", { class: "goal-list" }, ...goalRows),
      ),
      h(
        "div",
        { class: "result-side" },
        gift ? h("div", { class: "reward", text: "New in your wardrobe!" }) : answer?.power ? h("div", { class: "reward", text: "Magic for next time!" }) : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leaveRun("home"), label: "Home" }, h("span", { class: "icon home-icon small" })),
          h("button", { class: "secondary round", on: () => leaveRun("jars"), label: "Jars" }, h("span", { class: "icon jar-icon small" })),
          h("button", { class: "primary again", on: () => begin(r.jar.id, r.daily), label: "Again" }, h("span", { class: "again-icon dark" }), h("span", { text: "Again" })),
        ),
        offer ? h("button", { class: "offer", on: () => void takeChest() }, h("span", { class: "gift-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Open the gift" })) : null,
      ),
    )
    setScreen("summary", card)
    if (!refresh) {
      let i = 0
      for (let k = 0; k < 3; k++) if ((freshBits >> k) & 1) setTimeout(() => sound.star(k), 300 + i++ * 240)
    }
  }

  function showEnd(): void {
    hud.hide()
    closeMenu()
    const v = seam.visit
    const row = (icon: string, label: string, value: string) =>
      h("div", { class: "end-row" }, h("span", { class: icon, attrs: { "aria-hidden": "true" } }), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    const lines: HTMLElement[] = []
    if (v.best > 0) lines.push(row("trophy", "Best score", format(v.best)))
    if (v.stars > 0) lines.push(row("star on", "Stars", `+${v.stars}`))
    if (v.met > 0) lines.push(row("book-mark", "New in the Book", `+${v.met}`))
    if (v.dragons > 0) lines.push(row("egg-mark", "Dragons", `+${v.dragons}`))
    setScreen(
      "end",
      h(
        "div",
        { class: "result-card end-card" },
        h("div", { class: "end-title", text: "Time’s up. Lovely jar!" }),
        lines.length > 0 ? h("div", { class: "end-rows" }, ...lines) : null,
        h("div", { class: "end-next" }, h("span", { text: "Book:" }), h("strong", { text: `${bookCount(seam.save)}/${BOOK_SIZE}` })),
      ),
    )
  }

  // ─── The menu inside a run ─────────────────────────────────────────────────

  function openMenu(): void {
    if (screen !== "play" || !run || arcade.over || menuOpen || run.game.over) return
    menuOpen = true
    aim.release()
    // The menu is the whole screen: the run's numbers step out from under it.
    hud.root.style.visibility = "hidden"
    menuEl.hidden = false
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
              if (!r.banked) finishRun(r)
              begin(r.jar.id, r.daily)
            },
          },
          h("span", { class: "again-icon dark" }),
          h("span", { text: "Restart" }),
        ),
        h("button", { class: "secondary", on: () => leaveRun("jars") }, h("span", { class: "icon jar-icon small" }), h("span", { text: "Jars" })),
        h("button", { class: "secondary", on: () => leaveRun("home") }, h("span", { class: "icon home-icon small" }), h("span", { text: "Home" })),
      ),
    )
    menuEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  menuEl.addEventListener("click", (event) => {
    if (event.target === menuEl) closeMenu()
  })

  function closeMenu(): void {
    menuOpen = false
    hud.root.style.visibility = ""
    menuEl.hidden = true
    menuEl.replaceChildren()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  const playing = () => screen === "play" && !menuOpen && !arcade.paused && !arcade.over && run !== null && !run.game.over

  /** A screen x to where the dropper goes, through the jar's lean. */
  const aimAtScreen = (sx: number) => {
    const r = run
    if (!r) return
    const g = r.game
    const jar = r.jar
    const pX = jar.width / 2
    const pY = jar.depth + 0.3
    const OX = layout.ox + pX * layout.scale
    const Y = g.dropY()
    const x = pX + ((sx - OX) / layout.scale + (Y - pY) * Math.sin(g.lean)) / Math.cos(g.lean)
    g.aim(x)
  }

  const aim = createAim(canvas, {
    active: playing,
    aimAt: aimAtScreen,
    drop: () => {
      const r = run
      if (!r || !playing()) return
      if (r.game.drop()) seam.see(SEEN_AIM)
    },
    power: usePower,
  })

  // On the title, the whole scene is a Play button.
  canvas.addEventListener("pointerdown", (event) => {
    if (screen !== "home" || arcade.over) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    begin(playJar())
  })

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (screen === "play") {
        if (menuOpen) closeMenu()
        else openMenu()
      } else if (screen === "jars" || screen === "wardrobe" || screen === "book" || screen === "daily") showHome()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "home") {
        event.preventDefault()
        begin(playJar())
      } else if (screen === "summary" && summary) {
        event.preventDefault()
        begin(summary.run.jar.id, summary.run.daily)
      }
    }
  })

  // ─── The loop ──────────────────────────────────────────────────────────────

  /** The first run: a finger shows aim and drop; the first power: a finger on it. */
  const coach = (r: Run) => {
    if (stress) return
    if (!seam.seen(SEEN_AIM) && r.game.ready) {
      hud.teach("aim", { x: layout.ox + layout.scale * (r.jar.width / 2), y: layout.oy - layout.scale * 0.2, w: 1, h: 1 })
      return
    }
    const button = hud.powerButton()
    if (!seam.seen(SEEN_POWER) && r.game.held && button) {
      const b = button.getBoundingClientRect()
      hud.teach("power", { x: b.left + b.width / 2, y: b.top + b.height / 2, w: 1, h: 1 })
      return
    }
    hud.teach(null)
  }

  const autopilot = new Map<string, Pilot>()

  arcade.loop((dt) => {
    const now = performance.now()
    const r = run
    if (r && (screen === "play" || screen === "revive" || screen === "moment")) {
      const pilotStyle = r.pilot ? null : globalThis.dragonjarAutopilot
      if (r.pilot) r.pilot.play(r.game, dt)
      else if (pilotStyle && screen === "play") {
        const style: Style = pilotStyle === true ? "careful" : pilotStyle === "fill" ? "stress" : pilotStyle
        let p = autopilot.get(style)
        if (!p) {
          p = new Pilot(style, 9)
          autopilot.set(style, p)
        }
        if (pilotStyle === "fill") {
          if (r.game.ready) {
            r.game.aim(r.game.stats.drops % 2 ? 0 : r.jar.width)
            r.game.drop()
          }
        } else p.play(r.game, dt)
      } else if (screen === "play" && !menuOpen && aim.keyDir !== 0) r.game.aim(r.game.aimX + aim.keyDir * 9 * dt)
      if (stress) {
        r.stressHatch -= dt
        if (r.stressHatch <= 0) {
          r.stressHatch = 7
          r.game.hatchNow()
        }
      }
      if (screen === "play" && !menuOpen) {
        r.scene.update(dt, true)
        hud.setScore(r.game.stats.score, format)
        hud.setNext(r.game.next)
        hud.setPower(r.game.held, r.game.armed, r.game.armed ? r.game.waiting : null, r.game.magic / 22)
        hud.update(now)
        coach(r)
        if (r.game.over && r.overflowAt > 0 && now - r.overflowAt > OVERFLOW_PAUSE_MS && !arcade.over) {
          r.overflowAt = 0
          hud.teach(null)
          if (seam.canRevive(r.game.revives)) showRevive()
          else endRun()
        }
      }
    } else if (attract && screen === "home") {
      attractPilot?.play(attract.game, dt)
      attract.update(dt, true)
      if (attract.game.over) {
        const id = attract.game.jar.id
        attract = null
        showAttract(id)
      }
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
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("wallet", () => {
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("owned", () => {
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("problems", () => {
    if (screen === "summary") showSummary(true)
    else if (screen === "revive") showRevive()
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") hud.shout("Almost time!", performance.now())
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") hud.shout("Last drops!", performance.now(), true)
  })
  arcade.on("pause", () => {
    aim.release()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    const r = run
    if (r && !r.banked && seam.inRound) finishRun(r)
    seam.endRound(0)
    seam.timeUp()
    closeMenu()
    aim.release()
    hud.hide()
    showEnd()
    draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  if (stress) {
    // The heaviest representative load: a full jar, quick drops, chains, and a dragon now and then.
    begin("storm")
    return
  }
  showHome()

  void (async () => {
    if ((await seam.load()) && screen === "home") {
      attract = null
      showHome()
    }
  })().catch((error: unknown) => console.error("[dragonjar] could not load the save", error))
}

