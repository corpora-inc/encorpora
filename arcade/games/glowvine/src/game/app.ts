// Glowvine: the screens, and the kit's events wired to them.
//
// Home (Play, Levels, Endless, Tonight, Wardrobe) → a level → its results → the next.
// Endless runs until Bobbin falls, with a bubble back up offered for a
// problem. The save, rounds, offers and the shop live in `seam.ts`, tested
// against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/glowvine.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { LEVELS, LEVELS_PER_WORLD, type LevelRef, waysOf, WORLDS } from "../levels.ts"
import { ENDLESS_AFTER, endlessOpen, type Flight, levelOpen, nextLevelIndex, type Next, nextPlay, type Place, tonightOpen, TONIGHT_AFTER, totalDrops, totalGold } from "../save.ts"
import { CALLS_UNTIL, SWEET_MAX_DEG, SWEET_MIN_DEG, SWEET_MIN_SPEED, TICK_HZ } from "../sim/sim.ts"
import { dayKey, specialOf } from "../sim/tonight.ts"
import { buildWorld } from "../sim/world.ts"
import { type Earn, earnOf, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { type Backdrop, makeBackdrop } from "./backdrop.ts"
import type { Frame } from "./camera.ts"
import { dropRow, h, timeText } from "./dom.ts"
import { drawHero, type HeroLook, restPose } from "./hero.ts"
import { endLine } from "./calls.ts"
import { Hud } from "./hud.ts"
import { Player } from "./score.ts"
import { createButton } from "./input.ts"
import { drawDrop, glowSprite } from "./render.ts"
import { noHooks, Run, type RunHooks, type RunKind } from "./run.ts"
import { type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"
import { drawFriend } from "./friend.ts"
import { paintTrail } from "./trails.ts"
import { furById, glowById, hatById, type Look, PALETTES, trailById, friendById } from "./theme.ts"

type Screen = "home" | "map" | "wardrobe" | "play" | "results" | "summary" | "revive" | "moment" | "end"

const SHELVES: readonly (readonly [Shelf, string])[] = [
  ["fur", "Fur"],
  ["hat", "Hats"],
  ["glow", "Glow"],
  ["trail", "Trail"],
  ["friend", "Friend"],
]

/** Things shown once: the first-swing finger. */
const SEEN_SWING = 1
const SEEN_RELEASE = 2

/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_MS = 1300

const bitsOf = (drops: readonly { readonly index: number }[]): number => drops.reduce((bits, d) => bits | (1 << d.index), 0)

export function startGlowvine(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Glowvine" })
  const screenEl = h("div", { class: "screen" })
  const hud = new Hud(() => openMenu())
  const menuEl = h("div", { class: "menu", attrs: { hidden: "" } })
  root.replaceChildren(canvas, hud.root, screenEl, menuEl)
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("glowvine needs a 2D canvas")
  const ctx: CanvasRenderingContext2D = context

  const music = Music.of(arcade, SCORE)
  const sound = new Sound(new Player(music, () => arcade.over))
  const silent = new Sound(null)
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
  let lastLevel: { level: LevelRef; /** Drops the child had before this flight. */ had: number; drops: number; berries: number; ticks: number; bestTime: boolean; gold: boolean; song: Run["song"]; items: Item[]; answer: OfferAnswer | null } | null = null
  let lastNight: { day: string; had: number; drops: number; berries: number; first: boolean; song: Run["song"]; items: Item[]; answer: OfferAnswer | null } | null = null
  let lastRun: { metres: number; berries: number; best: boolean; items: Item[] } | null = null

  const heroLook = (): HeroLook => ({ fur: furById(seam.wearing("fur")), hat: hatById(seam.wearing("hat")) })
  const glowLook = () => glowById(seam.wearing("glow"))
  const trailLook = () => trailById(seam.wearing("trail"))
  const friendLook = () => friendById(seam.wearing("friend"))
  /** Worlds a child has opened. */
  const worldsOpen = () => WORLDS.filter((_, i) => levelOpen(seam.save, i * LEVELS_PER_WORLD)).length

  // ─── Drawing ───────────────────────────────────────────────────────────────

  const backdropFor = (look: Look): Backdrop => {
    const key = `${look}:${canvas.width}x${canvas.height}`
    let b = backdrops.get(key)
    if (!b) {
      // The three last used are kept; a place passed is forgotten.
      while (backdrops.size > 2) backdrops.delete(backdrops.keys().next().value as string)
      b = makeBackdrop(look, canvas.width, canvas.height)
      backdrops.set(key, b)
    } else {
      backdrops.delete(key)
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
        resize(false)
      } else effects = Math.max(0.35, effects - 0.25)
    } else if (fastFor > 4) {
      fastFor = 0
      if (effects < 1) effects = Math.min(1, effects + 0.25)
      else if (quality < 1) {
        quality = Math.min(1, quality + 0.25)
        resize(false)
      }
    }
    for (const r of [run, attract]) if (r) r.particles.budget = effects
  }

  /** `turned`: the screen itself changed, so the camera starts afresh; a change of quality leaves it flying. */
  const resize = (turned = true) => {
    dpr = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * quality)
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    const inset = arcade.settings.safeArea
    frame = { width: w, height: hh, safeTop: inset.top + 56, safeBottom: inset.bottom }
    if (turned) for (const r of [run, attract]) if (r && r.arrival === 0) r.snapCamera(frame)
    still = null
    draw()
  }

  const scene = () => run ?? attract
  /** A scene drawn behind a still screen: drawn once, until the screen or the size changes. */
  let still: Run | null = null
  const stillScreen = () => screen !== "home" && screen !== "play" && screen !== "results"

  function draw(): void {
    const r = scene()
    if (!r) return
    r.scenery = stillScreen()
    if (r.scenery && still === r) return
    const { look, next, mix } = r.scene
    // For the layout walk: where the lantern stands, so that it can hold the card off it.
    canvas.dataset["aim"] = screen === "play" && r.aim ? (r.aim.now ? "now" : "soon") : ""
    // For the layout walk's pictures: what kinds of thing are on the screen.
    if ((globalThis as { glowvineAutopilot?: unknown }).glowvineAutopilot) canvas.dataset["near"] = r.nearby().join(" ")
    if (screen === "results") canvas.dataset["lantern"] = r.lanternAt(frame).map(Math.round).join()
    r.draw(ctx, dpr, frame, backdropFor(look), next ? backdropFor(next) : null, mix)
    still = r.scenery ? r : null
  }

  // ─── The title's flight ────────────────────────────────────────────────────

  const showAttract = (look: Look) => {
    if (attract && attract.look === look) return
    attract = new Run({ kind: "attract", seed: 7, look }, heroLook(), glowLook(), noHooks, silent, settings, trailLook())
    attract.particles.budget = effects
    for (let i = 0; i < 60; i++) attract.update(1 / 60, false, frame)
    attract.snapCamera(frame)
  }

  // ─── Runs ──────────────────────────────────────────────────────────────────

  const hooks: RunHooks = {
    onArrive: (r) => keepFinish(r),
    onFinish: () => {
      if (!arcade.over) showResults()
    },
    onFall: () => onFell(),
    onDrop: (drop) => {
      hud.drop(drop.index)
      // A drop is the child's as soon as it is taken, however the flight ends.
      if (run?.kind.kind === "level") seam.drop(run.kind.level, drop.index)
      else if (run?.kind.kind === "night") seam.nightDrop(run.kind.day, drop.index)
    },
    onBerry: () => {},
    onCall: (text, big) => hud.shout(text, performance.now(), big),
    onCheckpoint: (r) => {
      bankBerries(r)
      if (r.kind.kind === "level") seam.place(placeOf(r, r.kind.level.index, r.sim.perch))
      else if (r.kind.kind === "night") seam.keepGarden(r.kind.day, placeOf(r, -1, r.sim.perch))
    },
    onPop: (r) => {
      bankBerries(r)
      keepPlace(r)
      if (r.kind.kind === "endless") seam.endFlight(r.metres)
    },
  }

  /** Falls from before a level was left, when it is gone on with. */
  let fallsBefore = 0
  /** Of the run's berries, how many are in the child's total already. */
  let berriesBanked = 0
  /** The run's berries go to the child's total at each pad and fall, and however it ends: closing the page loses none. */
  const bankBerries = (r: Run) => {
    const more = r.sim.berriesTaken - berriesBanked
    if (more <= 0) return
    berriesBanked = r.sim.berriesTaken
    seam.bank(more)
  }
  const placeOf = (r: Run, level: number, perch: number): Place => ({ level, perch, drops: r.sim.dropsTaken, berries: r.sim.berriesTaken, ticks: r.sim.tick - r.sim.startTick, falls: r.sim.falls + fallsBefore, stuck: r.sim.stuck, helped: [...r.sim.helped] })
  /** The falls and the time since the last pad count too, when the level is gone on with. */
  const keepPlace = (r: Run) => {
    if (r.sim.mode === "done") return
    if (r.kind.kind === "night") {
      const at = seam.placeInGarden(r.kind.day)
      if (at) seam.keepGarden(r.kind.day, placeOf(r, -1, at.perch))
    } else if (r.kind.kind === "level") {
      const at = placeIn(r.kind.level)
      if (at) seam.place(placeOf(r, r.kind.level.index, at.perch))
    }
  }

  /** Seconds of play between two keepings of what the flight has gathered. */
  const KEEP_EVERY = 2
  let keptAgo = 0
  let keptAt = ""
  /** The flight as it goes: its berries, its distance, its place. Whatever closes the page, no more than a few seconds of it are gone. */
  const keepGoing = () => {
    keptAgo = 0
    const r = run
    if (!r || r.banked || screen !== "play" || arcade.over || !r.sim.started || r.piloted || r.sim.mode === "popped" || r.sim.mode === "fallen") return
    const now = `${r.sim.berriesTaken} ${r.metres} ${r.sim.falls}`
    if (now === keptAt) return
    keptAt = now
    bankBerries(r)
    keepPlace(r)
    if (r.flight) seam.keepFlight(r.flight)
  }

  const begin = (kind: RunKind, from: Place | null = null, flight: Flight | null = null) => {
    if (arcade.over) return
    seam.dropOffer()
    closeMenu()
    run = new Run(kind, heroLook(), glowLook(), hooks, sound, settings, trailLook(), totalDrops(seam.save))
    berriesBanked = from?.berries ?? flight?.berries ?? 0
    keptAgo = 0
    keptAt = ""
    fallsBefore = from?.falls ?? 0
    if (from) run.sim.resumeAt(from.perch, from.drops, from.berries, from.ticks, from.stuck, from.helped)
    if (arcade.settings.pilot) {
      pilotRuns += 1
      run.flySelf(pilotRuns, pilotRuns <= 2)
    }
    run.friend = friendLook()
    run.particles.budget = effects
    if (kind.kind === "endless") run.best = seam.save.best
    if (flight) run.goOn(flight)
    run.snapCamera(frame)
    attract = null
    screen = "play"
    still = null
    screenEl.replaceChildren()
    screenEl.hidden = true
    hud.show(kind.kind === "endless" || kind.kind === "stress" ? "endless" : "level", run.best ?? seam.save.best, run.palette.berry)
    // The drops the child has already: pale in the sky, marked at the top.
    const had = kind.kind === "level" ? (seam.save.lv[String(kind.level.index)]?.d ?? 0) : kind.kind === "night" && seam.save.night.day === kind.day ? seam.save.night.d : 0
    for (const d of run.sim.world.drops) if ((had >> d.index) & 1) d.owned = true
    hud.had(had)
    for (let i = 0; i < 3; i++) if (from && (from.drops >> i) & 1) hud.drop(i)
    run.teachAim = kind.kind === "level" && totalDrops(seam.save) < CALLS_UNTIL
    button.release()
    seam.beginRound()
  }

  let pilotRuns = 0
  const placeIn = (level: LevelRef): Place | null => seam.placeIn(level.index)
  /** Play a level: from the pad it was left at, if it was. */
  const startLevel = (level: LevelRef) => begin({ kind: "level", level }, placeIn(level))
  const startAfresh = (level: LevelRef) => {
    seam.leavePlace(level.index)
    begin({ kind: "level", level })
  }
  /** Endless flies through the places a child has been to, and a glimpse of the next. */
  const startEndless = () => {
    const { flight } = seam.save
    if (flight) {
      begin({ kind: "endless", seed: flight.seed, places: WORLDS.map((w) => w.look).filter((l) => flight.places.includes(l)).sort((a, b) => flight.places.indexOf(a) - flight.places.indexOf(b)), ways: waysOf(WORLDS.length).filter((w) => flight.ways.includes(w)) }, null, flight)
      return
    }
    const seed = (Date.now() % 100000) + 1
    const open = worldsOpen()
    const looks = WORLDS.slice(0, Math.min(WORLDS.length, open + 1)).map((w) => w.look)
    const first = seed % looks.length
    begin({ kind: "endless", seed, places: [...looks.slice(first), ...looks.slice(0, first)], ways: waysOf(open) })
  }
  const nightLook = (day: string): Look => WORLDS[Number(day.slice(-2)) % WORLDS.length]?.look ?? "comet"
  /** Tonight's own rule, if it has one: the same all night, also once it has been flown. */
  const specialNow = (day: string) => specialOf(seam.save.nights - (seam.save.night.day === day && seam.save.night.done ? 1 : 0))
  const gardenName = (day: string) => specialNow(day)?.name ?? "Tonight’s garden"
  const startNight = (day = dayKey(new Date()), afresh = false) => {
    if (afresh) seam.leaveGarden()
    begin({ kind: "night", day, look: nightLook(day), ways: waysOf(worldsOpen()), special: specialNow(day) }, seam.placeInGarden(day))
  }
  const play = (next: Next) => {
    if (next.play === "night") startNight()
    else if (next.play === "endless") startEndless()
    else startLevel(LEVELS[next.index] as LevelRef)
  }
  /** The bright button of every card: on with the tour. */
  const goOn = () => play(seam.goOn(dayKey(new Date())))

  /** Leave a run for a menu: its berries are kept, its round ends with nothing. */
  const leaveRun = (to: "map" | "home") => {
    seam.dropOffer()
    closeMenu()
    const r = run
    if (r && !r.banked) {
      r.banked = true
      bankBerries(r)
      keepPlace(r)
      if (r.kind.kind === "endless") seam.finishRun(r.metres, 0, r.revives, r.best ?? undefined)
      else seam.endRound(0)
    }
    if (r) {
      if (r.kind.kind === "level") mapWorld = r.kind.level.world
    }
    run = null
    hud.hide()
    if (to === "map") showMap()
    else showHome()
  }

  /** The lantern is reached: the finish is kept that instant, before the card that shows it. */
  function keepFinish(r: Run): void {
    if (r.banked || (r.kind.kind !== "level" && r.kind.kind !== "night")) return
    const s = r.sim
    const drops = s.dropsTaken
    const ticks = s.endTick - s.startTick
    r.banked = true
    bankBerries(r)
    if (r.kind.kind === "night") {
      const first = seam.finishNight(r.kind.day, drops, 0, ticks, s.falls + fallsBefore)
      lastNight = { day: r.kind.day, had: bitsOf(s.world.drops.filter((d) => d.owned)), drops, berries: s.berriesTaken, first, song: r.song, items: seam.news(), answer: null }
      lastLevel = null
    } else {
      const level = r.kind.level
      const had = bitsOf(s.world.drops.filter((d) => d.owned))
      const result = seam.finishLevel(level, drops, 0, ticks, s.falls + fallsBefore)
      if (level.index === 0) seam.see(SEEN_RELEASE)
      lastLevel = { level, had, drops, berries: s.berriesTaken, ticks, bestTime: result.bestTime, gold: result.gold, song: r.song, items: seam.news(), answer: null }
      lastNight = null
    }
    if (!arcade.over) seam.offerAfterFinish()
  }

  function onFell(): void {
    const r = run
    if (r?.kind.kind !== "endless" || arcade.over) return
    if (seam.canRevive(r.revives)) showRevive()
    else endRun()
  }

  function endRun(): void {
    const r = run
    if (!r) return
    const berries = r.sim.berriesTaken
    r.banked = true
    bankBerries(r)
    const best = seam.finishRun(r.metres, 0, r.revives, r.best ?? undefined)
    lastRun = { metres: r.metres, berries, best, items: seam.news() }
    showSummary()
  }

  // ─── Offers: a problem at a pause, never mid-swing ─────────────────────────

  async function takeChest(): Promise<void> {
    sound.stage.state("problem")
    const answer = await seam.ask("chest")
    if (!answer || arcade.over) return
    if (lastNight) lastNight.answer = answer
    if (answer.gift) seam.know([answer.gift])
    if (lastLevel) lastLevel.answer = answer
    showMoment(answer, () => showResults(true))
  }

  async function takeRevive(): Promise<void> {
    sound.stage.state("problem")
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
        hud.show("endless", seam.save.best, run.palette.berry)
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

  // A screen that comes up under a tapping finger or a held key is not
  // answered by them: a tap counts after half a second, a key once every key
  // has been let go.
  const FRESH_MS = 500
  const GUARDED: ReadonlySet<Screen> = new Set<Screen>(["results", "summary", "revive"])
  let freshAt = 0
  let keysDown = false
  const heldKeys = new Set<string>()
  // The title and the levels too, when a tap led there: the second of a double tap is not a choice.
  let tappedAt = -1e9
  let byTap = false
  window.addEventListener("click", () => (tappedAt = performance.now()), true)
  const tooSoon = () => (GUARDED.has(screen) || (byTap && (screen === "home" || screen === "map"))) && (keysDown || performance.now() - freshAt < FRESH_MS)
  window.addEventListener(
    "keydown",
    (event) => {
      heldKeys.add(event.code)
      // A screen a key brings up was not tapped for: the next tap on it is a choice.
      tappedAt = -1e9
      if (tooSoon() && (event.key === " " || event.key === "Enter")) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    },
    true,
  )
  window.addEventListener(
    "keyup",
    (event) => {
      heldKeys.delete(event.code)
      // The key that was down when the screen came must not press what it now rests on.
      if (tooSoon()) event.preventDefault()
      if (heldKeys.size === 0) keysDown = false
    },
    true,
  )
  window.addEventListener("blur", () => {
    heldKeys.clear()
    keysDown = false
  })
  screenEl.addEventListener(
    "click",
    (event) => {
      if (!tooSoon()) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    const came = screen !== next
    screen = next
    still = null
    freshAt = performance.now()
    // Turning a page of the levels is not coming to them: every tap on its arrows counts.
    byTap = came && freshAt - tappedAt < 60
    keysDown = heldKeys.size > 0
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

  /** What Play plays: the level left part way, else the next one. */
  const nextUp = (): LevelRef => LEVELS[nextLevelIndex(seam.save)] as LevelRef

  /** Play, from the title: once the child's save is here, so it is the child's own level and Bobbin as dressed. The button glows while it waits. */
  const playNext = (held: () => void = () => {}) => {
    screenEl.querySelector(".play")?.classList.add("asked")
    seam.whenLoaded(() => {
      if (screen !== "home" || arcade.over) return
      goOn()
      held()
    })
  }

  function showHome(): void {
    const next = nextUp()
    sound.stage.state("title")
    showAttract(next.worldData.look)
    const day = dayKey(new Date())
    const nightOpen = tonightOpen(seam.save)
    const coming = nextPlay(seam.save, day)
    const comingLevel = coming.play === "level" ? (LEVELS[coming.index] as LevelRef) : null
    const playName = comingLevel ? `${comingLevel.number} · ${comingLevel.data.name}` : coming.play === "night" ? gardenName(day) : "Endless"
    const flown = seam.save.night.day === day && seam.save.night.done
    const isNew = seam.news().length > 0
    const openEndless = endlessOpen(seam.save)
    const playButton = h("button", { class: "primary play", on: () => playNext() }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: "Play" }))
    setScreen(
      "home",
      h("div", { class: "home-top" }, dropBadge(), berryBadge()),
      h(
        "div",
        { class: "logo", attrs: { role: "img", "aria-label": "Glowvine" } },
        h("span", { class: "logo-word", text: "Glowvine" }),
        h("span", { class: "logo-vine", attrs: { "aria-hidden": "true" } }),
      ),
      h("div", { class: "home-play" }, playButton, h("div", { class: "home-level", text: playName })),
      h(
        "div",
        { class: "home-row" },
        h("button", { class: "tile", label: "Levels", on: () => seam.whenLoaded(() => showMap(nextUp().world)) }, h("span", { class: "icon map-icon" }), h("span", { class: "tile-text", text: "Levels" })),
        h(
          "button",
          {
            class: `tile endless${openEndless ? "" : " locked"}`,
            disabled: !openEndless,
            label: openEndless ? "Endless" : `Endless: finish level ${ENDLESS_AFTER}`,
            on: () => seam.whenLoaded(startEndless),
          },
          // Shut, it still shows what it is.
          h("span", { class: "icon loop-icon" }),
          openEndless ? null : h("span", { class: "lock tile-lock" }),
          h("span", { class: "tile-text", text: openEndless ? "Endless" : `Level ${ENDLESS_AFTER}` }),
          openEndless && seam.save.best > 0 ? h("span", { class: "tile-sub", text: `${format(seam.save.best)} m` }) : null,
        ),
        h(
          "button",
          { class: `tile night${nightOpen ? "" : " locked"}`, disabled: !nightOpen, label: nightOpen ? "Tonight’s garden" : `Tonight’s garden: finish level ${TONIGHT_AFTER}`, on: () => seam.whenLoaded(() => startNight(day)) },
          h("span", { class: `icon night-icon${flown ? " flown" : ""}` }),
          nightOpen ? null : h("span", { class: "lock tile-lock" }),
          h("span", { class: "tile-text", text: nightOpen ? "Tonight" : `Level ${TONIGHT_AFTER}` }),
        ),
        h("button", { class: "tile", label: isNew ? "Wardrobe, something new" : "Wardrobe", on: () => seam.whenLoaded(showWardrobe) }, h("span", { class: "icon hat-icon" }), h("span", { class: "tile-text", text: "Dress up" }), isNew ? h("span", { class: "new-dot", attrs: { "aria-hidden": "true" } }) : null),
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
    for (const o of world.hoops) g.drawImage(glowSprite("#ffcf4a"), X(o.x) - 7, Y(o.y) - 12, 14, 24)
    g.globalCompositeOperation = "source-over"
    for (const d of world.drops) drawDrop(g, null, p, X(d.x), Y(d.y), 7, d.index)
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
    sound.stage.state("shelf")
    const here = WORLDS[world] as (typeof WORLDS)[number]
    const go = (to: number) => () => {
      sound.click()
      showMap(to)
      screenEl.querySelector<HTMLButtonElement>(to > world ? ".step.on-right" : ".step.on-left")?.focus({ preventScroll: true })
    }
    const step = (to: number, side: string, label: string) => h("button", { class: `step ${side}`, disabled: to < 0 || to >= WORLDS.length, label, on: go(to) }, h("span", { class: "chevron" }))
    const tabs = h(
      "div",
      { class: "tabs worlds" },
      step(world - 1, "on-left", "The world before"),
      h("div", { class: "world-name" }, levelOpen(save, world * LEVELS_PER_WORLD) ? null : h("span", { class: "lock small" }), h("span", { text: here.name })),
      step(world + 1, "on-right", "The next world"),
    )
    const grid = h("div", { class: "grid" })
    for (const level of LEVELS.filter((l) => l.world === world)) {
      const open = levelOpen(save, level.index)
      const rec = save.lv[String(level.index)]
      grid.append(
        h(
          "button",
          { class: `card${open ? "" : " locked"}${rec?.t ? " done" : ""}${rec?.g ? " gold" : ""}`, disabled: !open, on: () => startLevel(level), label: `Level ${level.number}: ${level.data.name}${rec?.g ? ", golden lantern" : ""}` },
          h("span", { class: "card-num", text: String(level.number) }),
          thumbnail(level),
          h("span", { class: "card-name", text: level.data.name }),
          open ? dropRow(rec?.d ?? 0) : h("span", { class: "lock" }),
          open ? h("span", { class: `lantern-mark${rec?.g ? " on" : ""}`, attrs: { "aria-hidden": "true" } }) : null,
        ),
      )
    }
    setScreen("map", h("div", { class: "bar" }, h("div", { class: "badges" }, dropBadge(), h("div", { class: "badge", label: "Golden lanterns" }, h("span", { class: "lantern-mark on" }), h("span", { text: format(totalGold(save)) }))), tabs, h("button", { class: "close-x", label: "Close", on: () => showHome() })), grid)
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
    if (item.shelf === "friend") {
      const friend = friendById(item.id)
      if (friend.kind === null) drawHero(g, cx, cy + r * 0.18, r * 0.58, pose, look)
      else drawFriend(g, friend, cx - r * 0.15, cy + r * 0.32, r * 0.56, 1)
      return
    }
    if (item.shelf === "trail") {
      paintTrail(g, trailById(item.id), glowLook().colors, cx, cy, r)
      return
    }
    const fur = item.shelf === "fur" ? furById(item.id) : look.fur
    const hat = item.shelf === "hat" ? hatById(item.id) : look.hat
    drawHero(g, cx, cy + r * 0.18, r * 0.58, pose, { fur, hat })
  }

  const measure = (earn: Exclude<Earn, null>): { text: string; icon: string; label: string } => {
    if ("drops" in earn) return { text: format(earn.drops), icon: "moon on", label: `${format(earn.drops)} moon drops` }
    if ("berries" in earn) return { text: format(earn.berries), icon: "berry-mark", label: `${format(earn.berries)} berries` }
    if ("gold" in earn) return { text: format(earn.gold), icon: "lantern-mark on", label: `${format(earn.gold)} golden lanterns` }
    if ("nights" in earn) return { text: format(earn.nights), icon: "night-icon tiny", label: `${format(earn.nights)} nights in tonight’s garden` }
    return { text: `${format(earn.metres)} m`, icon: "loop-icon tiny", label: `${format(earn.metres)} metres in endless` }
  }
  const nameOf = (item: Item): string => (item.shelf === "fur" ? furById(item.id) : item.shelf === "hat" ? hatById(item.id) : item.shelf === "trail" ? trailById(item.id) : item.shelf === "friend" ? friendById(item.id) : glowById(item.id)).name

  function swatch(entry: ShopItem, on: boolean): HTMLElement {
    const { item } = entry
    const name = nameOf(item)
    const isNew = shelfNews.has(item)
    const c = document.createElement("canvas")
    c.width = 112
    c.height = 112
    const g = c.getContext("2d")
    if (g) {
      g.scale(2, 2)
      paintItem(g, item, 28, 28, 26)
    }
    const earn = earnOf(seam.save, item)
    const label = entry.have ? name : [name, earn ? measure(earn).label : null, entry.price !== null ? `${format(entry.price)} points` : null].filter((x) => x !== null).join(", ")
    const parts: (HTMLElement | null)[] = [
      c,
      entry.have || entry.price === null ? null : h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(entry.price) })),
      entry.have || !earn
        ? null
        : h(
            "span",
            { class: "earn" },
            h("span", { class: "earn-bar", attrs: { style: `--fill:${Math.round(nearness(seam.save, earn) * 100)}%` } }),
            h("span", { class: measure(earn).icon, attrs: { "aria-hidden": "true" } }),
            h("span", { text: measure(earn).text }),
          ),
      isNew ? h("span", { class: "new-dot", attrs: { "aria-hidden": "true" } }) : null,
    ]
    const props = { class: `swatch${on ? " on" : ""}${entry.have ? "" : " shop"}`, label: isNew ? `${label}, new` : label }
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

  /** New things on the shelf being looked at: marked until the wardrobe is left. */
  const shelfNews = new Set<Item>()

  function showWardrobe(): void {
    showAttract("meadow")
    sound.stage.state("shelf")
    const news = seam.news()
    if (screen !== "wardrobe") {
      shelfNews.clear()
      // Open on the shelf where something is new.
      const first = news[0]
      if (first) shelf = first.shelf
    }
    const here = news.filter((i) => i.shelf === shelf)
    for (const i of here) shelfNews.add(i)
    seam.know(here)
    const scrolled = screen === "wardrobe" ? (screenEl.querySelector(".shelf")?.scrollTop ?? 0) : 0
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
      drawFriend(g, friendLook(), 20, 26, 9, 1)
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
          news.some((i) => i.shelf === id && i.shelf !== shelf) ? h("span", { class: "new-dot", attrs: { "aria-hidden": "true" } }) : null,
        ),
      ),
    )
    setScreen(
      "wardrobe",
      h("div", { class: "bar" }, wallet() ?? dropBadge(), tabs, h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      h("div", { class: "wardrobe-body" }, h("div", { class: "wardrobe-hero" }, hero), h("div", { class: "shelf" }, ...items.map((entry) => swatch(entry, entry.item.id === wearing)))),
    )
    const list = screenEl.querySelector(".shelf")
    if (list) list.scrollTop = scrolled
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── Results, summary, revive, end ─────────────────────────────────────────

  /** The flight as it sounded: a light for each catch, as high as its note, brighter where a sweet release rang into it. */
  function songStrip(song: Run["song"], play: boolean): HTMLElement {
    const last = song.slice(-24)
    const strip = h("div", { class: "song", attrs: { "aria-hidden": "true" } })
    last.forEach((note, i) => {
      strip.append(h("span", { class: `song-note${note.sweet === 2 ? " perfect" : note.sweet === 1 ? " sweet" : ""}${play ? " sounding" : ""}`, attrs: { style: `--up:${(note.step / 12).toFixed(2)};--i:${i}` } }))
    })
    return strip
  }

  /** Something earned by play: what it is, and a tap to put it on. */
  function newItem(items: readonly Item[], redraw: () => void): HTMLElement | null {
    const item = items[0]
    if (!item) return null
    const c = document.createElement("canvas")
    c.width = 104
    c.height = 104
    const g = c.getContext("2d")
    if (g) {
      g.scale(2, 2)
      paintItem(g, item, 26, 26, 24)
    }
    const on = seam.wearing(item.shelf) === item.id
    return h(
      "button",
      {
        class: `new-item${on ? " worn" : ""}`,
        label: on ? `${nameOf(item)}: on` : `New: ${nameOf(item)}. Wear it`,
        on: () => {
          if (on || !seam.wear(item.shelf, item.id)) return
          sound.click()
          if (run) {
            run.hero = heroLook()
            run.glow = glowLook()
            run.friend = friendLook()
          }
          redraw()
        },
      },
      c,
      h("span", { class: "new-words" }, h("span", { class: "new-name", text: nameOf(item) }), h("span", { class: "new-do", text: on ? "On!" : "Wear it" })),
    )
  }

  const nextButton = () => h("button", { class: "primary next", on: goOn }, h("span", { text: "Next" }), h("span", { class: "play-icon small" }))

  function showResults(refresh = false): void {
    const shown = lastLevel ?? lastNight
    if (!shown) return
    hud.hide()
    sound.stage.state("results")
    const { had, drops, berries, answer, song } = shown
    const level = lastLevel?.level ?? null
    const offer = seam.pending
    const moons = h("div", { class: `big-moons${refresh ? " still" : ""}` })
    for (let i = 0; i < 3; i++) moons.append(h("span", { class: `big-moon${(drops >> i) & 1 ? " on" : (had >> i) & 1 ? " had" : ""}`, attrs: { style: `--i:${i}` } }))
    const gift = answer?.gift ?? null
    const items = gift ? [gift, ...shown.items] : shown.items
    seam.know(items.slice(0, 1))
    const best = lastLevel?.gold ? "Golden lantern!" : lastLevel?.bestTime ? "Fastest yet!" : lastNight?.first ? "Tonight’s light!" : null
    const card = h(
      "div",
      { class: `result-card${offer === "chest" ? " with-offer" : ""}` },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-level", text: level ? `${level.number} · ${level.data.name}` : gardenName(lastNight?.day ?? "") }),
        moons,
        songStrip(song, !refresh),
        h(
          "div",
          { class: "result-stats" },
          h("span", { class: "chip-stat" }, h("span", { class: "berry-mark" }), h("span", { text: format(berries) })),
          lastLevel ? h("span", { class: "chip-stat", label: "Time" }, h("span", { class: "clock-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: `${timeText(lastLevel.ticks / TICK_HZ)} s` })) : null,
          best ? h("span", { class: "chip-stat best", text: best }) : null,
        ),
      ),
      h(
        "div",
        { class: "result-side" },
        items.length > 0 ? newItem(items, () => showResults(true)) : answer?.berries ? h("div", { class: "reward" }, h("span", { class: "berry-mark" }), h("span", { text: `+${answer.berries}` })) : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leaveRun(level ? "map" : "home"), label: level ? "Levels" : "Home" }, h("span", { class: `icon ${level ? "map" : "home"}-icon small` })),
          h("button", { class: "again secondary", on: () => (level ? startAfresh(level) : startNight(lastNight?.day, true)), label: "Again" }, h("span", { class: "again-icon" })),
          nextButton(),
        ),
        offer === "chest"
          ? markOffer(h("button", { class: "offer", on: () => void takeChest() }, h("span", { class: "pod-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Open the seed pod" })))
          : null,
      ),
    )
    setScreen("results", card)
  }

  function showSummary(): void {
    const shown = lastRun
    if (!shown) return
    hud.hide()
    sound.stage.state("results")
    seam.know(shown.items.slice(0, 1))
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
          shown.best ? h("span", { class: "chip-stat best", text: "New best!" }) : seam.save.best <= shown.metres ? null : h("span", { class: "chip-stat" }, h("span", { class: "flag-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: `Best ${format(seam.save.best)} m` })),
          h("span", { class: "chip-stat" }, h("span", { class: "berry-mark" }), h("span", { text: format(shown.berries) })),
        ),
      ),
      h(
        "div",
        { class: "result-side" },
        newItem(shown.items, showSummary),
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leaveRun("home"), label: "Home" }, h("span", { class: "icon home-icon small" })),
          h("button", { class: "again secondary", on: () => startEndless(), label: "Again" }, h("span", { class: "again-icon" })),
          nextButton(),
        ),
      ),
    )
    setScreen("summary", card)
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
        h("button", { class: "secondary", on: () => endRun() }, h("span", { text: "Done" })),
        markOffer(h("button", { class: "offer bubble", on: () => void takeRevive() }, h("span", { class: "bubble-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Float back up" }))),
      ),
    )
    setScreen("revive", card)
  }

  function showEnd(): void {
    hud.hide()
    closeMenu()
    const next = nextUp()
    sound.stage.state("end")
    const v = seam.visit
    const row = (icon: string, label: string, value: string) =>
      h("div", { class: "end-row" }, h("span", { class: icon, attrs: { "aria-hidden": "true" } }), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    const line = endLine(v)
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
        line ? h("div", { class: "end-title", text: line }) : null,
        lines.length > 0 ? h("div", { class: "end-rows" }, ...lines) : null,
        h("div", { class: "end-next" }, h("span", { text: placeIn(next) ? "Your place is kept:" : "Next time:" }), h("strong", { text: `${next.number} · ${next.data.name}` })),
      ),
    )
  }

  // ─── The menu inside a run ─────────────────────────────────────────────────

  function openMenu(): void {
    // At the lantern there is nothing to leave: the card is on its way.
    if (screen !== "play" || !run || run.sim.mode === "done" || arcade.over || menuOpen) return
    menuOpen = true
    button.release()
    menuEl.hidden = false
    const endless = run.kind.kind !== "level"
    menuEl.replaceChildren(
      h(
        "div",
        { class: "menu-card" },
        // The bright one, and the one a key rests on, goes on with the flight.
        h("button", { class: "primary", on: () => goBack() }, h("span", { class: "play-icon small" }), h("span", { text: "Go on" })),
        h(
          "button",
          {
            class: "secondary",
            on: () => {
              const r = run
              if (!r) return
              closeMenu()
              r.banked = true
              bankBerries(r)
              if (r.kind.kind === "endless") {
                seam.finishRun(r.metres, 0, r.revives, r.best ?? undefined)
                startEndless()
              } else {
                seam.endRound(0)
                if (r.kind.kind === "level") startAfresh(r.kind.level)
                else if (r.kind.kind === "night") startNight(r.kind.day, true)
              }
            },
          },
          h("span", { class: "again-icon" }),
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
    if (event.target === menuEl) goBack()
  })

  /** Back to the flight, as it was left: on the vine, or in the air, and still until the child presses. */
  function goBack(): void {
    closeMenu()
    run?.holdStill()
  }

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
    if (tooSoon()) return
    // The same press is the first swing: a child who holds on, and is holding still, is already swinging.
    let down = true
    const up = (e: PointerEvent) => {
      if (e.pointerId === event.pointerId) down = false
    }
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
    playNext(() => {
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
      if (down) button.press(event)
    })
  })

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (screen === "play") {
        if (menuOpen) goBack()
        else openMenu()
      } else if (screen === "map" || screen === "wardrobe") showHome()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "home") {
        event.preventDefault()
        playNext(() => {
          if (heldKeys.has(event.code)) button.pressKey(event.key)
        })
      } else if (screen === "results" || screen === "summary") {
        event.preventDefault()
        goOn()
      }
    }
  })

  // ─── The loop ──────────────────────────────────────────────────────────────

  /** The first level, until it is finished once: a finger shows when to hold and when to let go. */
  const coach = (r: Run) => {
    // Coming back to a flight held still: a press sets it going.
    if (r.waiting !== null) {
      hud.teach("hold")
      return
    }
    // A moon drop ahead, and the way to it is clear: let go now, or hold on for it.
    if (r.aim) {
      hud.teach(r.aim.now ? "let-go" : r.aim.near > 0.3 ? "hold" : null)
      return
    }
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
      keptAgo += dt
      if (keptAgo >= KEEP_EVERY) keepGoing()
      hud.update(now, run.sim.berriesTaken, run.metres)
      coach(run)
    } else if (screen === "results" && run) {
      run.update(dt, false, frame)
    } else if (attract && !attract.scenery) {
      attract.update(dt, false, frame)
    }
    if (arcade.settings.pilot) pilotScreens(dt)
    draw()
    govern(now)
  })

  /** The game playing itself (`settings.pilot`): it reads a card as long as a child would, then goes on. */
  let pilotWait = 0
  const pilotScreens = (dt: number) => {
    if (screen === "play" || arcade.over) {
      pilotWait = 0
      return
    }
    pilotWait += dt
    if (pilotWait < 2.2) return
    pilotWait = 0
    if (screen === "revive") endRun()
    else goOn()
  }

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
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") hud.say((run?.kind.kind === "level" && placeIn(run.kind.level)) || (run?.kind.kind === "night" && seam.placeInGarden(run.kind.day)) ? "Your place is kept!" : "Lovely flying!", performance.now(), 3500)
  })
  arcade.on("pause", () => {
    button.release()
    keepGoing()
    if (screen === "play") run?.holdStill()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  // The page closed, or another one looked at: there may be no later.
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && keepGoing())
  window.addEventListener("pagehide", keepGoing)
  arcade.on("time-up", () => {
    const r = run
    if (r && !r.banked) {
      r.banked = true
      const s = r.sim
      bankBerries(r)
      // The drops were kept as they were taken, the pad to go on from as it was reached, a finish as it was made.
      keepPlace(r)
      if (r.kind.kind === "endless" && seam.inRound) seam.finishRun(r.metres, 0, r.revives, r.best ?? undefined)
      else if (r.kind.kind === "level" && s.started && !placeIn(r.kind.level)) {
        seam.place({ level: r.kind.level.index, perch: 0, drops: s.dropsTaken, berries: 0, ticks: 0, falls: 0 })
      }
    }
    seam.endRound(0)
    seam.timeUp()
    closeMenu()
    button.release()
    hud.hide()
    if (r && screen === "play") {
      r.scenery = true
    }
    showEnd()
    draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(() => resize()).observe(canvas)
  applySettings()
  resize()
  if (stress) {
    // The heaviest representative load: endless at its hardest, flown by the pilot.
    begin({ kind: "stress", seed: 4242 })
    return
  }
  music.start("title")
  showHome()

  void (async () => {
    if ((await seam.load()) && screen === "home") {
      attract = null
      showHome()
    }
  })().catch((error: unknown) => console.error("[glowvine] could not load the save", error))
}
