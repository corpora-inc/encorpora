// Dragonjar: the screens, and the kit's events wired to them.
//
// Home (Play, Jars, Today, Book, Wardrobe) → a run in a jar → its card →
// again. A run goes until the jar overflows; once a run, a problem can sweep
// the top away. The save, rounds, offers and the shop live in `seam.ts`,
// tested against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { byeScore, chainCall, rowCall, Speaker } from "../lines.ts"
import { BOOK_SIZE, bookCount, daysMet, easeOf, goalSet, type JarKey, jarOpen, type Kept, keptJar, starsOf, totalDragons, totalStars } from "../save.ts"
import { type Daily, dailyFor } from "../sim/daily.ts"
import { Game, isTrick, type PowerKind } from "../sim/game.ts"
import { type Goal, goalCount, goalLook, goalsOf, goalText, met, metBits, PER_SET, SETS, starsIn } from "../sim/goals.ts"
import { type Jar, type JarId, JARS, jarById } from "../sim/jars.ts"
import { DRAGON, EGG, KINDS, nameOf } from "../sim/kinds.ts"
import { type Age, AGE_NAMES, ageOf, growth, TRICK_OF, TRICK_TEXT } from "../sim/mates.ts"
import { dailyDue, suggest, type Stop } from "../tour.ts"
import { NEST_FULL } from "../sim/nest.ts"
import { Pilot, type Style } from "../sim/pilot.ts"
import { type Earn, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { drawParasol, drawPower, type GlassId, type ParasolId, portrait, type TrailId } from "./art.ts"
import { dragonOf, drawDragon, type HatId, SPRITE_SPAN, shadowOf } from "./creatures.ts"
import { boxOf, h, onPress, picture, starRow } from "./dom.ts"
import { Guard } from "./guard.ts"
import { type GoalShown, Hud } from "./hud.ts"
import { Settle } from "../../../../parts/input/index.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { createAim } from "./input.ts"
import { flightFor, type Layout, layoutFor, reachOf } from "./layout.ts"
import { type Look, quietHooks, Scene, type SceneHooks } from "./scene.ts"
import { type Heap, type News, type OfferAnswer, onCard, Seam, type ShopItem } from "./seam.ts"
import { MoodRing } from "./mood.ts"
import { answer, bandOf } from "./music.ts"
import type { PlayState } from "./score.ts"
import { Sound } from "./sound.ts"
import { drawJarScene, paintGoal, paintItem, paintNest, paintTrail } from "./still.ts"

type Screen = "home" | "jars" | "daily" | "book" | "roost" | "wardrobe" | "play" | "revive" | "moment" | "summary" | "end"

/** A shelf's looks, many at once. */
const SHELF_NAMES: Readonly<Record<Shelf, string>> = { hat: "hats", glass: "glasses", trail: "trails", parasol: "parasols" }
const SHELVES: readonly (readonly [Shelf, string])[] = [
  ["hat", "Hats"],
  ["glass", "Glass"],
  ["trail", "Trails"],
  ["parasol", "Parasols"],
]

/** Things shown once. */
const SEEN_AIM = 1
const SEEN_POWER = 2

/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_MS = 1300
/** The jar in play is put away safe this often, so closing the game loses nothing. */
const KEEP_MS = 5000
/** Sooner when it lies at rest; and at once when the child has let nothing go for a moment: a page is often closed on the best chain. */
const REST_MS = 2500
const IDLE_MS = 700
/** Things on a shelf of the wardrobe at once. */
const SHELF_PAGE = 6
/** How long the jar sits full before its card comes up. */
const OVERFLOW_PAUSE_MS = 800

type Run = {
  readonly game: Game
  readonly scene: Scene
  readonly jar: Jar
  readonly daily: Daily | null
  pilot: Pilot | null
  /** Where this jar is kept. */
  readonly key: JarKey
  /** What the child had when the run began: this jar's stars and best, and the set of goals it is on. */
  readonly before: { readonly stars: number; readonly best: number; readonly set: number }
  /** The dragon that came along (its jar), or empty. */
  readonly mate: string
  /** When the jar was last put away safe, and after how many drops. */
  keptAt: number
  /** It was at rest when it was kept: nothing it was in the middle of is missing. */
  keptWhole: boolean
  /** When the last drop was let go. */
  dropAt: number
  dropsSeen: number
  keptDrops: number
  /** Today's goal was met for the first time in this run. */
  dailyWon: boolean
  /** It started with the power a gift gave, spent with its first drop. */
  bonus: boolean
  chainWord: string
  /** How the run feels to the music. */
  readonly mood: MoodRing
  banked: boolean
  /** Goals met so far in this run, shown. */
  shownGoals: number
  /** Kinds met for the first time in this run. */
  readonly firsts: number[]
  dragonFirst: boolean
  /** The run started with the nest's egg. */
  readonly nest: boolean
  overflowAt: number
  lastStreakShout: number
  stressHatch: number
}

type Summary = { run: Run; best: boolean; newStars: number; dailyFirst: boolean; news: readonly News[]; nest: { from: number; to: number; ready: boolean }; answer: OfferAnswer | null }

declare global {
  // A script (the layout test, a scripted play-through) may let the pilot play.
  // "full": the jar fills to its line at once and overflows (the layout test's full jar, with no waiting on play).
  // "hatch": two eggs meet at the top of the jar now (to see a hatching). "flypast": the dragons fly past. "power": magic brings one now.
  var dragonjarAutopilot: boolean | Style | "full" | "hatch" | "flypast" | "power" | "aimed" | "lucky" | "row" | undefined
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

  const band = bandOf(arcade)
  const sound = new Sound(() => {
    const desk = band.desk()
    return desk ? { ctx: desk.ctx, effects: desk.effects } : null
  })
  sound.score.listen(answer(band))
  /** The title's own jar plays without a sound. */
  const silent = new Sound(() => null)
  const score = sound.score
  onPress(() => sound.click())
  const seam = new Seam(arcade)
  const speaker = new Speaker()
  const guard = new Guard()
  /** A second tap, or a key still down, was for the screen before: it does nothing on the one that has just come. */
  const settle = new Settle()
  /** The game plays itself, for the check (`settings.pilot`). */
  const selfPlay = arcade.settings.pilot === true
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

  const look = (): Look => ({ hat: seam.wearing("hat") as HatId, glass: seam.wearing("glass") as GlassId, trail: seam.wearing("trail") as TrailId, parasol: seam.wearing("parasol") as ParasolId })
  const openJar = (id: JarId) => jarOpen(seam.save, id)
  /** Where Play leads now (tour.ts). */
  const next = (): Stop => suggest(seam.save, today)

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
    // On the title, upright, the row of tiles stands under the jar, not over it.
    const safe = arcade.settings.safeArea
    const row = screen === "home" && hh > 460 ? (w <= 380 ? 96 : 60) : 0
    layout = layoutFor(w, hh, { ...safe, bottom: safe.bottom + row }, shownJar())
    hud.place(layout)
    placeTitle()
    still = null
    draw()
  }

  /** Play has the whole frame: no screen lies over it, and no title's dragon is anywhere. */
  const clearScreen = () => {
    screenEl.hidden = true
    delete screenEl.dataset["dragon"]
  }

  /** Where the title's dragon flies: clear of the name, of Play and of the tiles, whatever their size. */
  const placeTitle = () => {
    if (!attract || screen !== "home") return
    const boxes = [...screenEl.querySelectorAll<HTMLElement>(".logo-word, .play, .home-jar, .home-row .tile")].filter((el) => el.offsetWidth > 0).map(boxOf)
    // The name's shadow falls a little below it.
    if (boxes[0]) boxes[0] = { ...boxes[0], h: boxes[0].h + 8 }
    const flight = flightFor(attract.game.jar, layout, boxes)
    attract.titleWay = flight
    const { l, t, r, b } = reachOf(flight)
    // For the layout walk: nothing may lie over any of it.
    screenEl.dataset["dragon"] = [l, t, r, b].map((v, i) => Math.round((i % 2 ? layout.oy : layout.ox) + v * layout.scale)).join(",")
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
    const game = new Game({ jar: jarById(jarId), seed: 11 + jarId.length, twist: { fill: 22 } })
    attract = new Scene(game, look(), silent, quietHooks, calm)
    attract.attract = true
    attract.particles.budget = effects
    attractPilot = new Pilot("attract", 5)
    if (!run) resize()
  }

  // ─── Runs ──────────────────────────────────────────────────────────────────

  const hooks = (): SceneHooks => ({
    onKind: (tier) => onKind(tier),
    onMerge: (_tier, chain, mult) => onMerge(chain, mult),
    onDragon: () => onDragon(),
    // The dragon's name comes on its page in the Book, drawn with the hatching.
    onRoar: () => {},
    onOverflow: () => onOverflow(),
    onPowerReady: (power) => onPowerReady(power),
    onStreak: (n) => {
      const r = run
      if (!r || n < 3 || n - r.lastStreakShout < 2) return
      r.lastStreakShout = n
      hud.shout(`${speaker.say("streak")}!`, performance.now(), { more: rowCall("streak", n) })
    },
    onGust: () => {},
    onMatch: (n) => {
      if (run && n >= 3) hud.shout(`${speaker.say("match")}!`, performance.now(), { big: n >= 6, more: rowCall("match", n), gold: true })
    },
  })

  /** The save says what the child has and where it was: a child quicker than the save waits for it, and what it pressed is done then. */
  const whenReady = (then: () => void): boolean => {
    if (seam.ready || !arcade.saves.available || stress || selfPlay || performance.now() >= openedAt + 10_000) return true
    waiting = then
    screenEl.toggleAttribute("data-waiting", true)
    // A host that never answers does not keep a child from playing.
    setTimeout(() => waiting?.(), openedAt + 10_050 - performance.now())
    return false
  }

  /** Play: wherever the tour leads. Asked of the save, so never before it has come. */
  const play = () => {
    if (arcade.over || !whenReady(play)) return
    const stop = next()
    begin(stop.jar, stop.daily)
  }

  const begin = (jarId: JarId, daily: Daily | null = null, fresh = false) => {
    if (arcade.over) return
    if (!whenReady(() => begin(jarId, daily, fresh))) return
    waiting = null
    screenEl.toggleAttribute("data-waiting", false)
    seam.dropOffer()
    closeMenu()
    const jar = jarById(jarId)
    const key: JarKey = daily ? "daily" : jarId
    const kept = fresh || stress || selfPlay ? null : keptJar(seam.save, key, daily?.day)
    if (daily) seam.beginDaily(daily.day)
    const seed = daily ? daily.seed : selfPlay ? (seam.visit.runs + 1) * 991 : (Date.now() % 1_000_000) + 1
    // A full nest: this run starts with its egg (never today's jar, which is the same for everyone).
    const nest = kept ? kept.game.egg >= 0 && !daily : !daily && !stress && !selfPlay && seam.nestLays()
    const mate = kept ? (kept.mate as JarId | "") : daily || stress ? "" : (seam.mate ?? "")
    let bonus = false
    const game = new Game({
      jar,
      seed,
      // Playing itself, it starts with the jar well filled, so a whole run fits in the check.
      twist: selfPlay ? { fill: 80, under: 0.7 } : (daily?.twist.twist ?? null),
      stress,
      nest: nest && !kept,
      trick: mate !== "" ? TRICK_OF[mate] : null,
      ease: daily ? 0 : easeOf(seam.save),
    })
    if (kept) game.resume(kept.game)
    else if (seam.bonusPower && !game.twist.noPowers && !stress) {
      game.give(seam.bonusPower)
      bonus = true
    }
    const scene = new Scene(game, look(), sound, hooks(), calm)
    scene.met = seam.save.met
    scene.dragonKnown = !seam.firstDragon(jar.id)
    scene.particles.budget = effects
    scene.friends = hatched()
    if (mate !== "") scene.mate = { look: dragonOf(mate), age: ageOf(seam.save.grown[mate] ?? 0) }
    const before = kept ?? {
      stars: starsOf(seam.save, jar.id),
      best: daily ? (seam.save.daily.day === daily.day ? seam.save.daily.best : 0) : (seam.save.best[jar.id] ?? 0),
      set: goalSet(seam.save, jar.id),
    }
    run = {
      game,
      scene,
      jar,
      daily,
      key,
      before: { stars: before.stars, best: before.best, set: before.set },
      mate,
      keptAt: performance.now(),
      keptDrops: game.stats.drops,
      keptWhole: true,
      dropAt: 0,
      dropsSeen: game.stats.drops,
      bonus,
      dailyWon: false,
      chainWord: "",
      mood: new MoodRing(),
      pilot: stress ? new Pilot("stress", 3) : selfPlay ? new Pilot("scatter", 4 + seam.visit.runs) : null,
      banked: false,
      shownGoals: 0,
      firsts: [],
      dragonFirst: false,
      nest,
      overflowAt: 0,
      lastStreakShout: 0,
      stressHatch: 4,
    }
    game.aim(jar.width / 2)
    attract = null
    attractPilot = null
    screen = "play"
    settle.beganSettled(performance.now())
    still = null
    screenEl.replaceChildren()
    clearScreen()
    resize()
    hud.show(before.best, format)
    // Stars won earlier in a kept run are in the save already.
    run.shownGoals = daily ? (seam.save.daily.day === daily.day && seam.save.daily.done ? 1 : 0) : starsIn(starsOf(seam.save, jar.id), before.set)
    hud.setGoals(goalsShown(run), run.shownGoals, !stress && !nest && !kept)
    if (kept) hud.shout(speaker.say("back"), performance.now(), { big: true })
    else if (nest) hud.shout(speaker.say("nest"), performance.now(), { big: true })
    aim.release()
    seam.beginRound()
    for (const b of game.phys.bodies) onKind(b.tier, true)
    onKind(("tier" in game.current ? game.current.tier : 0) as number, true)
  }
  const hatched = () => JARS.filter((j) => !seam.firstDragon(j.id)).map((j) => dragonOf(j.id))
  const openedAt = performance.now()
  /** Play was pressed before the save had come: what to do when it has. */
  let waiting: (() => void) | null = null

  /** The run as it would be put away now. */
  const snapshot = (r: Run): Omit<Kept, "turn"> => ({ day: r.daily?.day ?? "", ...r.before, mate: r.mate, game: r.game.keep() })

  /** Put the jar in play away safe, if anything has happened in it. */
  const keepRun = (r: Run) => {
    if (r.banked || stress || selfPlay || r.game.stats.drops === 0) return
    r.keptAt = performance.now()
    r.keptDrops = r.game.stats.drops
    r.keptWhole = r.game.atRest
    void seam.keep(r.key, snapshot(r))
  }

  /** Play stops, perhaps for good. In the middle of a drop, the jar kept a moment ago is the better one to come back to. */
  const keepNow = () => {
    const r = run
    if (!r || screen !== "play" || r.game.over || r.scene.busy || r.game.events.length > 0) return
    if (r.game.atRest || performance.now() - r.keptAt > KEEP_MS) keepRun(r)
  }

  /** A goal's words, its picture and its number. */
  const goalShown = (goal: Goal, jarId: JarId): GoalShown => {
    const count = goalCount(goal)
    return { text: goalText(goal, format), count: count === null ? null : format(count), art: (size) => picture("goal-art", size, size, (g) => paintGoal(g, goal, jarId, size)) }
  }
  const goalsIn = (r: Run): readonly Goal[] => (r.daily ? [r.daily.goal] : goalsOf(r.jar.id, r.before.set))
  const goalsShown = (r: Run): GoalShown[] => goalsIn(r).map((g) => goalShown(g, r.jar.id))

  /** A kind seen for the first time ever: a page of the Book, shown in play. */
  function onKind(tier: number, quiet = false): void {
    const r = run
    if (!r || stress) return
    if (!seam.meet(tier)) return
    r.firsts.push(tier)
    r.scene.met = seam.save.met
    if (quiet || tier <= 1) return
    hud.shout(`New: ${nameOf(tier)}!`, performance.now(), { big: true })
    sound.newKind()
    if (!calm()) r.game.slowDown(0.35, 0.4)
  }

  function onMerge(chain: number, mult: number): void {
    const r = run
    if (!r) return
    if (chain >= 3) {
      // One word for the whole of a chain, and a grander one when it goes on and on.
      if (chain === 3) r.chainWord = speaker.say("chain")
      else if (chain === 6) r.chainWord = speaker.say("bigChain")
      const { text, more } = chainCall(r.chainWord || speaker.say("chain"), chain)
      hud.shout(text, performance.now(), { big: chain >= 6, more, gold: mult > 1 })
    }
    checkGoals(r)
  }

  function checkGoals(r: Run): void {
    if (stress) return
    const stats = r.game.stats
    let bits: number
    if (r.daily) bits = met(r.daily.goal, stats) || r.shownGoals ? 1 : 0
    else bits = metBits(goalsIn(r), stats) | r.shownGoals
    const fresh = bits & ~r.shownGoals
    if (fresh === 0) return
    r.shownGoals = bits
    hud.renderGoals(bits)
    // What the screen says is won is won: kept now, whatever happens to the run.
    if (r.daily) r.dailyWon = seam.winToday(r.daily.day, stats.score) || r.dailyWon
    else seam.win(r.jar.id, bits << (r.before.set * PER_SET))
    const shown = goalsShown(r)
    for (let i = 0; i < shown.length; i++) {
      if ((fresh >> i) & 1) {
        // A hatching has the stage to itself: the star chimes, and the words wait.
        if (!r.scene.busy && r.game.stats.dragons === 0) hud.shout(`★ ${shown[i]?.text ?? ""}`, performance.now() + 40, { big: true })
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
    // Only the nest's own egg empties the nest: today's jar may bring another.
    seam.hatched(r.jar.id, r.nest && r.game.nestHatched)
    r.scene.dragonKnown = true
    r.scene.friends = hatched()
    // The eggs are gone from the kept jar too: a dragon hatches once.
    keepRun(r)
    r.dragonFirst = first
    checkGoals(r)
  }

  function onPowerReady(power: PowerKind): void {
    if (!run || stress) return
    if (!isTrick(power)) hud.shout(speaker.say(power), performance.now())
  }

  function onOverflow(): void {
    const r = run
    if (!r || arcade.over) return
    aim.release()
    r.overflowAt = performance.now()
    // Kept as a full jar: closed now, it is counted when the child comes back.
    keepRun(r)
  }

  const usePower = () => {
    const r = run
    if (!r || screen !== "play" || menuOpen || arcade.paused || arcade.over) return
    if (r.game.togglePower()) seam.see(SEEN_POWER)
    else hud.refuse()
  }

  /** Bank the run: its card, its round ended with its score. */
  function finishRun(r: Run): Summary {
    r.banked = true
    const result = seam.finishRun({ jar: r.jar.id, stats: r.game.stats, seconds: r.game.seconds, daily: r.daily, before: r.before, mate: r.mate, full: r.game.over })
    return { run: r, ...result, dailyFirst: result.dailyFirst || r.dailyWon, answer: null }
  }

  /** Leave the jar as it is, to come back to; a jar that is full is finished. */
  function putAway(r: Run): void {
    if (r.banked) return
    if (r.game.over || stress || selfPlay) {
      finishRun(r)
      return
    }
    if (r.game.stats.drops === 0) seam.endRound(r.game.stats.score)
    else seam.putAway(r.key, snapshot(r))
    if (!r.daily) seam.save.jar = r.jar.id
    r.banked = true
  }

  function endRun(): void {
    const r = run
    if (!r) return
    if (!r.banked) summary = finishRun(r)
    if (arcade.over) return
    seam.offerAfterRun()
    showSummary()
  }

  /** Leave a run for a menu: the jar stays as it is until the child comes back to it. */
  const leaveRun = (to: "home" | "jars") => {
    seam.dropOffer()
    closeMenu()
    const r = run
    if (r) putAway(r)
    run = null
    summary = null
    hud.hide()
    if (to === "jars") showJars()
    else showHome()
  }

  // ─── Offers: a problem at a pause, never while creatures fall ──────────────

  /** A problem for a sweep is open. */
  let sweeping = false

  async function takeRevive(): Promise<void> {
    // Quiet before the problem opens: the music waits with the child.
    score.enter("problem")
    sweeping = true
    const answer = await seam.ask("revive")
    sweeping = false
    // Won is won: the top is swept as the answer comes, whatever happens to the card that says so, or to the clock.
    if (answer?.outcome === "correct" && run && run.game.over) {
      run.game.revive()
      keepRun(run)
    }
    if (arcade.over) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      // Nothing happened: back to the full jar, every choice on it one that works.
      showRevive()
      return
    }
    showMoment(answer, () => {
      const r = run
      if (answer.outcome === "correct" && r && !arcade.over) {
        screen = "play"
        still = null
        screenEl.replaceChildren()
        clearScreen()
        hud.show(r.before.best, format)
        hud.renderGoals(r.shownGoals)
        aim.release()
      } else endRun()
    })
  }

  async function takeChest(): Promise<void> {
    score.enter("problem")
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
    const word = speaker.say(!good ? "soft" : kind === "revive" ? "swept" : answer.gift ? "gift" : "magic")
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

  const CARDS: readonly Screen[] = ["revive", "moment", "summary", "end"]
  const STATES: Partial<Record<Screen, PlayState>> = { home: "title", revive: "full", moment: "problem", summary: "results", end: "bye" }
  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    const was = screen
    // Gone to look at something else: the press that was waiting for the save is forgotten.
    if (next !== was) {
      waiting = null
      screenEl.toggleAttribute("data-waiting", false)
    }
    // From play a tap may have been meant for anywhere, and on the title a tap anywhere plays.
    if (next !== was) settle.turned(performance.now(), was === "play" || next === "home")
    screen = next
    still = null
    score.enter(STATES[next] ?? "shelf")
    if (CARDS.includes(next)) guard.card(performance.now())
    watchGuard()
    if ((was === "home") !== (next === "home")) resize()
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    delete screenEl.dataset["dragon"]
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    placeTitle()
    draw()
  }

  /** Buttons that sleep look asleep. */
  const watchGuard = () => {
    const now = performance.now()
    const card = CARDS.includes(screen)
    const plain = card && !guard.awake(now)
    const offer = card && !guard.offerAwake(now)
    screenEl.toggleAttribute("data-waking", plain)
    screenEl.toggleAttribute("data-offer-waking", offer)
  }
  for (const type of ["pointerdown", "keydown"] as const) {
    window.addEventListener(
      type,
      (event) => {
        if (CARDS.includes(screen)) {
          guard.touch(performance.now())
        }
        // One press, one act: a key held down does not press a button again and again.
        if (event instanceof KeyboardEvent && event.repeat && event.target instanceof HTMLButtonElement) event.preventDefault()
        if (event instanceof KeyboardEvent) document.documentElement.toggleAttribute("data-keys", true)
        else if (event instanceof PointerEvent) document.documentElement.toggleAttribute("data-keys", false)
        watchGuard()
      },
      true,
    )
  }
  const refuse = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  window.addEventListener("pointerdown", (event) => void (settle.press(event.clientX, event.clientY, performance.now(), event.pointerId) && refuse(event)), true)
  for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, (event) => settle.release(event.pointerId), true)
  window.addEventListener("click", (event) => void (event.detail > 0 && settle.click(event instanceof PointerEvent ? event.pointerId : undefined) && refuse(event)), true)
  window.addEventListener("keydown", (event) => void ((event.key === " " || event.key === "Enter") && settle.key(event.repeat, performance.now()) && refuse(event)), true)
  window.addEventListener("keyup", (event) => void ((event.key === " " || event.key === "Enter") && settle.keyUp(performance.now())), true)

  window.addEventListener(
    "click",
    (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null
      if (!button || !screenEl.contains(button) || !CARDS.includes(screen)) return
      const asleep = button.classList.contains("offer") ? screenEl.hasAttribute("data-offer-waking") : screenEl.hasAttribute("data-waking")
      if (!asleep) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge wallet", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const starBadge = () => h("div", { class: "badge", label: "Stars" }, h("span", { class: "star on" }), h("span", { text: format(totalStars(seam.save)) }))
  const dragonBadge = () =>
    totalDragons(seam.save) > 0
      ? h("div", { class: "badge", label: "Dragons hatched" }, h("span", { class: "egg-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: format(totalDragons(seam.save)) }))
      : null

  const nestBadge = () => {
    const ready = seam.nestReady()
    const fill = seam.nestFill() / NEST_FULL
    return h(
      "div",
      { class: `badge nest-badge${ready ? " ready" : ""}`, label: ready ? "The nest's egg is ready" : "The nest", attrs: { role: "img" } },
      picture("nest-art", 30, 30, (g) => paintNest(g, 15, 15, 14, fill, ready)),
    )
  }

  const jarArt = (jar: Jar, w: number, hh: number, locked = false) =>
    picture("jar-art", w, hh, (g) => drawJarScene(g, jar, w, hh, { locked, dragon: !locked && (seam.save.dragons[jar.id] ?? 0) > 0 ? { age: ageOf(seam.save.grown[jar.id] ?? 0) } : null }))

  /** A tablet or a laptop: pictures are drawn, and shown, about twice as big. */
  const roomy = () => canvas.clientWidth >= 700 && canvas.clientHeight >= 600

  function showHome(): void {
    today = dailyFor(new Date())
    const stop = next()
    const jarId = stop.jar
    showAttract(jarId)
    const jar = jarById(jarId)
    const kept = keptJar(seam.save, stop.daily ? "daily" : jarId, stop.daily?.day)
    const playButton = h("button", { class: "primary play", label: `Play ${jar.name}`, on: play }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: "Play" }))
    const dailyDone = seam.save.daily.day === today.day && seam.save.daily.done
    setScreen(
      "home",
      h("div", { class: "home-top" }, starBadge(), dragonBadge(), nestBadge()),
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Dragonjar" } }, h("span", { class: "logo-word", text: "Dragonjar" })),
      h("div", { class: "home-play" }, playButton, h("div", { class: "home-jar" }, stop.daily ? h("span", { class: "sun-mark", label: "Today" }) : null, h("span", { text: jar.name }), kept ? h("span", { class: "kept", label: "Your jar is waiting" }, h("span", { text: format(kept.game.stats.score) })) : null)),
      h(
        "div",
        { class: "home-row" },
        h("button", { class: "tile", label: "Jars", on: () => showJars() }, h("span", { class: "icon jar-icon" }), h("span", { class: "tile-text", text: "Jars" })),
        h(
          "button",
          { class: `tile${dailyDone ? " done" : " fresh"}${dailyDue(seam.save, today) ? " due" : ""}`, label: "Today's jar", on: () => showDaily() },
          h("span", { class: "icon sun-icon" }),
          h("span", { class: "tile-text", text: "Today" }),
        ),
        h("button", { class: "tile", label: "Book", on: () => showBook() }, h("span", { class: "icon book-icon" }), h("span", { class: "tile-text", text: `${bookCount(seam.save)}/${BOOK_SIZE}` })),
        h("button", { class: "tile", label: "Wardrobe", on: () => showWardrobe() }, h("span", { class: "icon hat-icon" }), h("span", { class: "tile-text", text: "Wardrobe" })),
      ),
    )
  }

  /** A jar's stars: the set it is on, and a gold bar for each set already won. */
  const jarStars = (jar: JarId) => {
    const stars = starsOf(seam.save, jar)
    const set = goalSet(seam.save, jar)
    const won = starsIn(stars, set) === 7 ? SETS : set
    return h("span", { class: "jar-stars", label: `${won} of ${SETS} sets won` }, starRow(starsIn(stars, set)), h("span", { class: "sets" }, ...Array.from({ length: SETS }, (_, i) => h("i", { class: i < won ? "on" : "" }))))
  }

  function showJars(): void {
    const save = seam.save
    const cards = JARS.map((jar) => {
      const open = openJar(jar.id)
      const best = save.best[jar.id] ?? 0
      // From before aiming was what paid: shown until the child has done better.
      const once = save.oldBest[jar.id] ?? 0
      const kept = open ? keptJar(save, jar.id) : null
      return h(
        "button",
        { class: `jar-card${open ? "" : " locked"}${kept ? " waiting" : ""}`, disabled: !open, label: open ? (kept ? `${jar.name}, waiting for you` : jar.name) : `${jar.name}: ${jar.opensAt} stars`, on: () => begin(jar.id) },
        jarArt(jar, roomy() ? 184 : 92, roomy() ? 200 : 100, !open),
        h("span", { class: "jar-name", text: jar.name }),
        open
          ? h("span", { class: "jar-meta" }, jarStars(jar.id), best > 0 ? h("span", { class: "jar-best", text: format(best) }) : null)
          : h("span", { class: "jar-meta lock-need" }, h("span", { class: "lock" }), h("span", { class: "star on" }), h("span", { text: format(jar.opensAt) })),
        open && once > best ? h("span", { class: "jar-once", text: `Old best ${format(once)}` }) : null,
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
    const days = daysMet(save)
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
          h("div", { class: `chip goal${doneToday ? " done" : ""}` }, h("span", { class: doneToday ? "star on" : "star" }), goalShown(today.goal, jar.id).art(24), h("span", { text: goalText(today.goal, format) })),
          h(
            "div",
            { class: "daily-stats" },
            days > 0 ? h("span", { class: "chip-stat", label: "Days won, ever" }, h("span", { class: "sun-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: format(days) })) : null,
            bestToday > 0 ? h("span", { class: "chip-stat", label: "Best today" }, h("span", { class: "trophy", attrs: { "aria-hidden": "true" } }), h("span", { text: format(bestToday) })) : null,
          ),
          h("button", { class: "primary", on: () => begin(today.jar, today) }, h("span", { class: "play-icon small" }), h("span", { text: "Play" })),
        ),
      ),
    )
  }

  function showBook(): void {
    const save = seam.save
    // Drawn at the size it is shown, so that it is sharp on a tablet.
    const big = roomy() ? 128 / 56 : 1
    const pageArt = (paint: (g: CanvasRenderingContext2D) => void) =>
      picture("page-art", 56 * big, 56 * big, (g) => {
        g.scale(big, big)
        paint(g)
      })
    const cards: HTMLElement[] = []
    for (let t = 0; t < KINDS.length; t++) {
      const known = (save.met & (1 << t)) !== 0
      cards.push(
        h(
          "div",
          { class: `page${known ? "" : " unknown"}`, attrs: { role: "img", "aria-label": known ? nameOf(t) : "Not met yet" } },
          pageArt((g) => {
            const R = 18
            const img = portrait(t, R * 2 * big, "none", !known)
            const span = SPRITE_SPAN * R
            g.drawImage(img, 28 - span / 2, 30 - span / 2, span, span)
          }),
          h("span", { class: "page-name", text: known ? nameOf(t).replace("Dragon ", "") : "?" }),
          known && (save.made[t] ?? 0) > 0 ? h("span", { class: "page-count", text: `×${format(save.made[t] ?? 0)}` }) : null,
        ),
      )
    }
    for (const jar of JARS) {
      const n = save.dragons[jar.id] ?? 0
      const art = pageArt((g) => {
        // From snout to tail it is nearly twice its size: whole inside the picture.
        g.translate(28, 31)
        if (n > 0) drawDragon(g, dragonOf(jar.id), 27, 1.1, 0, { age: ageOf(save.grown[jar.id] ?? 0) })
        else drawDragon(g, shadowOf(jar.id), 27, 1.1, 0)
      })
      if (n === 0) cards.push(h("div", { class: "page dragon unknown", attrs: { role: "img", "aria-label": "Not hatched yet" } }, art, h("span", { class: "page-name", text: "?" })))
      else {
        // A dragon that has hatched is at home here: a tap visits it.
        const along = seam.mate === jar.id
        cards.push(
          h(
            "button",
            { class: `page dragon${along ? " along" : ""}`, label: along ? `${jar.dragon}, coming along` : jar.dragon, on: () => showRoost(jar.id) },
            art,
            h("span", { class: "page-name", text: jar.dragon.replace(" Dragon", "") }),
            h("span", { class: "page-count", text: `×${format(n)}` }),
          ),
        )
      }
    }
    setScreen(
      "book",
      h("div", { class: "bar" }, h("div", { class: "badge", label: "Pages" }, h("span", { class: "book-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: `${bookCount(save)}/${BOOK_SIZE}` })), h("div", { class: "bar-title", text: "Book" }), h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      h("div", { class: "book-grid" }, ...cards),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  /** The visited dragon, alive: it flaps, blinks, and answers a tap with a roar and a breath of its own. */
  let petAt = Number.NEGATIVE_INFINITY
  let petTurn = 0
  const petDragon = (jarId: JarId, age: Age) => {
    petAt = performance.now()
    petTurn += 1
    sound.hello(dragonOf(jarId).kind, age)
  }
  const drawRoost = (now: number) => {
    const canvasEl = screenEl.querySelector<HTMLCanvasElement>(".roost-art")
    const g = canvasEl?.getContext("2d")
    if (!g || !roost || calm()) return
    const t = now / 1000
    const since = (now - petAt) / 1000
    const roar = since < 0.9
    const dragon = dragonOf(roost)
    const age = ageOf(seam.save.grown[roost] ?? 0)
    g.clearRect(0, 0, 170, 150)
    const glow = g.createRadialGradient(85, 78, 6, 85, 78, 84)
    glow.addColorStop(0, `rgba(255, 228, 140, ${roar ? 0.8 : 0.5})`)
    glow.addColorStop(1, "rgba(255, 228, 140, 0)")
    g.fillStyle = glow
    g.fillRect(0, 0, 170, 150)
    // It answers in one of four ways, in turn: a roar, a hop, a spin, a bow.
    const way = petTurn % 4
    const k = Math.min(1, since / 0.9)
    const swell = roar ? Math.sin(k * Math.PI) : 0
    g.save()
    g.translate(80, 90 + Math.sin(t * 2) * 3 - (way === 2 ? swell * 16 : 0))
    if (roar && way === 3) g.scale(Math.cos(k * Math.PI * 2), 1)
    if (roar && way === 0) g.rotate(swell * 0.3)
    drawDragon(g, dragon, [80, 88, 96, 100][age] as number, t * (roar ? 18 : 4), t, { age, mouth: roar && way !== 0 ? 1 : 0, blink: roar ? way === 0 : t % 3.9 < 0.14 })
    g.restore()
    if (roar && way === 1) {
      for (let i = 0; i < 12; i++) {
        const q = (since * 1.8 + i / 12) % 1
        g.globalAlpha = (1 - q) * swell
        g.fillStyle = dragon.breath[i % dragon.breath.length] ?? "#ffffff"
        g.beginPath()
        g.arc(128 + q * 40, 52 + Math.sin(i * 2.3) * q * 20, 3 + q * 5, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
    }
  }
  let roost: JarId | null = null

  /** A dragon at home: how grown it is, its trick, and whether it comes along. */
  function showRoost(jarId: JarId): void {
    roost = jarId
    const jar = jarById(jarId)
    const runs = seam.save.grown[jarId] ?? 0
    const age = ageOf(runs)
    const trick = TRICK_OF[jarId]
    const along = seam.mate === jarId
    setScreen(
      "roost",
      h("div", { class: "bar" }, dragonBadge(), h("div", { class: "bar-title", text: jar.dragon }), h("button", { class: "close-x", label: "Close", on: () => showBook() })),
      h(
        "div",
        { class: "daily-card roost-card" },
        h("button", { class: "roost-pet", label: `Say hello to the ${jar.dragon}`, on: () => petDragon(jarId, age) }, picture("roost-art", 170, 150, (g) => {
          const glow = g.createRadialGradient(85, 78, 6, 85, 78, 84)
          glow.addColorStop(0, "rgba(255, 228, 140, 0.55)")
          glow.addColorStop(1, "rgba(255, 228, 140, 0)")
          g.fillStyle = glow
          g.fillRect(0, 0, 170, 150)
          g.translate(92, 88)
          drawDragon(g, dragonOf(jarId), [82, 92, 102, 108][age] as number, 1.1, 0.4, { age })
        })),
        h(
          "div",
          { class: "daily-info" },
          h("div", { class: "age", label: `${AGE_NAMES[age]}, age ${age + 1} of ${AGE_NAMES.length}` }, h("span", { class: "age-name", text: AGE_NAMES[age] }), h("span", { class: "nest-bar still" }, h("span", { class: "nest-fill", attrs: { style: `--to:${Math.round(growth(runs) * 100)}%` } }))),
          h(
            "div",
            { class: "chip trick" },
            picture("trick-art", 30, 30, (g) => {
              g.translate(15, 15)
              drawPower(g, trick, 13, 0)
            }),
            h("span", { text: TRICK_TEXT[trick] }),
          ),
          h(
            "button",
            {
              class: along ? "secondary" : "primary",
              label: along ? "Stay home" : "Come along",
              on: () => {
                seam.choose(along ? "" : jarId)
                showRoost(jarId)
              },
            },
            h("span", { text: along ? "Stay home" : "Come along!" }),
          ),
        ),
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".roost-card .daily-info button")?.focus({ preventScroll: true })
  }

  // ─── The wardrobe ──────────────────────────────────────────────────────────

  let shelf: Shelf = "hat"
  let shelfPage = 0

  const earnText = (earn: Exclude<Earn, null>) => ("stars" in earn ? format(earn.stars) : "book" in earn ? format(earn.book) : "dragons" in earn ? format(earn.dragons) : "days" in earn ? format(earn.days) : format(earn.merges))
  const earnIcon = (earn: Exclude<Earn, null>) => ("stars" in earn ? "star on" : "book" in earn ? "book-mark" : "dragons" in earn ? "egg-mark" : "days" in earn ? "sun-mark" : "merge-mark")
  const earnLabel = (earn: Exclude<Earn, null>) =>
    "stars" in earn ? `${format(earn.stars)} stars` : "book" in earn ? `${format(earn.book)} pages of the Book` : "dragons" in earn ? `${format(earn.dragons)} dragons hatched` : "days" in earn ? `${format(earn.days)} of today's jars won` : `${format(earn.merges)} merges`

  function swatch(entry: ShopItem, on: boolean): HTMLElement {
    const { item } = entry
    const art = picture("swatch-art", 64, 64, (g) => paintItem(g, item, 32, 32, 30))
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
    const all = seam.shop(shelf)
    const pages = Math.ceil(all.length / SHELF_PAGE)
    shelfPage = Math.min(shelfPage, pages - 1)
    const items = all.slice(shelfPage * SHELF_PAGE, (shelfPage + 1) * SHELF_PAGE)
    const turn = (by: number, label: string) =>
      h("button", {
        class: `turn ${by < 0 ? "back" : "on"}`,
        label,
        disabled: shelfPage + by < 0 || shelfPage + by >= pages,
        on: () => {
          shelfPage += by
          showWardrobe()
          screenEl.querySelector<HTMLButtonElement>(".turn:not(:disabled)")?.focus({ preventScroll: true })
        },
      })
    const wearing = seam.wearing(shelf)
    const l = look()
    // The child's jar as it will look: their glass, their creatures in their hat, one falling with their trail.
    const preview = picture("wardrobe-preview", 180, 190, (g) => {
      const jar = JARS[0] as Jar
      const sc = drawJarScene(g, jar, 180, 190, { glass: l.glass, hat: l.hat })
      g.save()
      g.translate(90, 190 / 2 - (jar.depth / 2) * sc + 2.6 * sc)
      paintTrail(g, l.trail, 3.4 * sc)
      const { body, trim } = dragonOf(jar.id)
      g.translate(0, -2.1 * sc)
      g.scale(sc * 1.5, sc * 1.5)
      drawParasol(g, l.parasol, body, trim)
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
              shelfPage = 0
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
      h("div", { class: "wardrobe-body" }, h("div", { class: "wardrobe-hero" }, preview), h("div", { class: "shelf-side" }, h("div", { class: "shelf" }, ...items.map((entry) => swatch(entry, entry.item.id === wearing))), h("div", { class: "turns" }, turn(-1, "Page back"), h("span", { class: "dots" }, ...Array.from({ length: pages }, (_, i) => h("i", { class: i === shelfPage ? "on" : "" }))), turn(1, "Next page")))),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── The run's card, the full jar, the end ─────────────────────────────────

  /** One line for a run's full jar, the same while its card is up. */
  const fullLines = new WeakMap<Run, string>()
  const fullLine = (r: Run): string => {
    const line = fullLines.get(r) ?? speaker.say("full")
    fullLines.set(r, line)
    return line
  }

  /** Pieces of news a card has room for: a phone held sideways, one. */
  const newsRoom = () => (canvas.clientHeight <= 460 ? 1 : 2)

  /** What a run brought that is new: a look, a place, a dragon grown. */
  const newsChip = (n: News | Heap) => {
    const [text, paint]: [string, (g: CanvasRenderingContext2D) => void] =
      "shelf" in n
        ? [`${n.items.length} new ${SHELF_NAMES[n.shelf]}!`, (g) => paintItem(g, n.items[0] as Item, 17, 17, 16)]
        : "item" in n
        ? [`${n.item.name}!`, (g) => paintItem(g, n.item, 17, 17, 16)]
        : "jar" in n
          ? [`${jarById(n.jar).name}!`, (g) => void drawJarScene(g, jarById(n.jar), 34, 34, {})]
          : [`${jarById(n.mate).dragon} grew!`, (g) => {
              g.translate(18, 19)
              drawDragon(g, dragonOf(n.mate), 23, 1.1, 0, { age: n.age })
            }]
    return h("div", { class: "reward news" }, picture("news-art", 34, 34, paint), h("span", { text }))
  }

  /** `still`: the same card drawn again in place (an offer came or went), so it does not rise again. */
  function showRevive(still = false): void {
    const r = run
    if (!r) return
    hud.hide()
    const offer = seam.canRevive(r.game.revives)
    const card = h(
      "div",
      { class: `result-card revive-card${still ? " still" : ""}` },
      h("div", { class: "result-main" }, h("div", { class: "result-title", text: fullLine(r) }), h("div", { class: "big-score", text: format(r.game.stats.score) })),
      h(
        "div",
        { class: "result-side" },
        h("button", { class: offer ? "secondary" : "primary", on: () => endRun() }, h("span", { text: "Done" })),
        offer ? markOffer(h("button", { class: "offer sweep", on: () => void takeRevive() }, h("span", { class: "sweep-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Sweep the top" }))) : null,
      ),
    )
    setScreen("revive", card)
  }

  function showSummary(refresh = false, still = false): void {
    const shown = summary
    if (!shown) return
    hud.hide()
    const { run: r, best, newStars, dailyFirst, answer } = shown
    const stats = r.game.stats
    const offer = seam.chestOnOffer
    const highest = Math.min(DRAGON, stats.highest)
    const goals = goalsIn(r)
    const haveBits = r.daily ? (met(r.daily.goal, stats) || (seam.save.daily.day === r.daily.day && seam.save.daily.done) ? 1 : 0) : starsIn(starsOf(seam.save, r.jar.id), r.before.set)
    const freshBits = r.daily ? (dailyFirst ? 1 : 0) : newStars
    // Gold is for what this run did; a star from another day is the child's too, and shows as that.
    const nowBits = freshBits | (r.daily ? (met(r.daily.goal, stats) ? 1 : 0) : metBits(goals, stats))
    const goalRows = goals.map((g, i) =>
      h(
        "div",
        { class: `goal-row ${goalLook(haveBits, nowBits, i)}${(freshBits >> i) & 1 && !refresh ? " fresh" : ""}`, attrs: { style: `--i:${i}` } },
        h("span", { class: goalLook(haveBits, nowBits, i) === "done" ? "star on" : goalLook(haveBits, nowBits, i) === "before" ? "star was" : "star", ...(goalLook(haveBits, nowBits, i) === "before" ? { label: "Won before" } : {}) }),
        goalShown(g, r.jar.id).art(24),
        h("span", { class: "goal-text", text: goalText(g, format) }),
      ),
    )
    const nest = shown.nest
    const nestRow = h(
      "div",
      { class: `nest-row${nest.ready ? " ready" : ""}`, label: nest.ready ? "The nest's egg is ready" : "The nest", attrs: { role: "img", style: `--from:${Math.round((nest.from / NEST_FULL) * 100)}%;--to:${Math.round((nest.to / NEST_FULL) * 100)}%` } },
      picture("nest-art", 34, 34, (g) => paintNest(g, 17, 17, 16, nest.to / NEST_FULL, nest.ready)),
      h("span", { class: `nest-bar${refresh ? " still" : ""}` }, h("span", { class: "nest-fill" })),
      nest.ready ? h("span", { class: "nest-word", text: "Egg ready!" }) : null,
    )
    const gift = answer?.gift ?? null
    // As much as there is room for; the rest waits for the next card.
    const told = onCard(shown.news).slice(0, gift ? 1 : newsRoom())
    seam.tell(told)
    const after = next()
    const onward = after.jar !== r.jar.id || after.daily?.day !== r.daily?.day
    const card = h(
      "div",
      { class: `result-card${still ? " still" : ""}` },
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
                    drawDragon(g, dragonOf(r.jar.id), 24, 1.1, 0)
                  } else {
                    g.translate(13, 13)
                    drawPortraitSmall(g, highest, 9)
                  }
                }),
                h("span", { text: nameOf(highest) }),
              )
            : null,
          stats.bestChain >= 2 ? h("span", { class: "chip-stat", label: "Best chain" }, h("span", { class: "chain-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: `Chain of ${stats.bestChain}` })) : null,
        ),
        h("div", { class: "goal-list" }, ...goalRows),
        nestRow,
      ),
      h(
        "div",
        { class: "result-side" },
        ...told.map(newsChip),
        !r.daily && haveBits === 7 && freshBits !== 0 && r.before.set < SETS - 1 ? h("div", { class: "reward", text: "New goals next time!" }) : null,
        gift ? newsChip({ item: gift }) : answer?.power ? h("div", { class: "reward", text: "Magic for next time!" }) : null,
        h(
          "div",
          { class: "result-actions" },
          h("button", { class: "secondary round", on: () => leaveRun("home"), label: "Home" }, h("span", { class: "icon home-icon small" })),
          onward
            ? h("button", { class: "secondary round", on: () => begin(r.jar.id, r.daily), label: "Again" }, h("span", { class: "again-icon" }))
            : h("button", { class: "secondary round", on: () => leaveRun("jars"), label: "Jars" }, h("span", { class: "icon jar-icon small" })),
          onward
            ? // The jar that comes next, by its picture.
              h("button", { class: "primary again next", on: play, label: `Next: ${jarById(after.jar).name}` }, picture("next-jar", 34, 38, (g) => void drawJarScene(g, jarById(after.jar), 34, 38, {})), h("span", { text: "Next" }))
            : h("button", { class: "primary again", on: () => begin(r.jar.id, r.daily), label: "Again" }, h("span", { class: "again-icon dark" }), h("span", { text: "Again" })),
        ),
        offer ? markOffer(h("button", { class: "offer", on: () => void takeChest() }, h("span", { class: "gift-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Open the gift" }))) : null,
      ),
    )
    setScreen("summary", card)
    if (!refresh) {
      let i = 0
      for (let k = 0; k < 3; k++) if ((freshBits >> k) & 1) setTimeout(() => sound.star(k), 300 + i++ * 240)
    }
  }

  /** Play time ended with a jar in the middle of its run. */
  let jarWaits = false

  function showEnd(): void {
    hud.hide()
    closeMenu()
    const v = seam.visit
    const row = (icon: string, label: string, value: string) =>
      h("div", { class: "end-row" }, h("span", { class: icon, attrs: { "aria-hidden": "true" } }), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    // Won in a jar that waits, or not told yet: told now.
    const told = onCard(seam.untold()).slice(0, newsRoom())
    seam.tell(told)
    const lines: HTMLElement[] = []
    if (v.best > 0) lines.push(row("trophy", byeScore(v), format(v.best)))
    if (v.stars > 0) lines.push(row("star on", "Stars", `+${v.stars}`))
    if (v.met > 0) lines.push(row("book-mark", "New in the Book", `+${v.met}`))
    if (v.dragons > 0) lines.push(row("egg-mark", "Dragons", `+${v.dragons}`))
    setScreen(
      "end",
      h(
        "div",
        { class: "result-card end-card" },
        h("div", { class: "end-title", text: speaker.say(jarWaits ? "byeKept" : "bye") }),
        lines.length > 0 ? h("div", { class: "end-rows" }, ...lines) : null,
        ...told.map(newsChip),
        h("div", { class: "end-next" }, h("span", { text: "Book:" }), h("strong", { text: `${bookCount(seam.save)}/${BOOK_SIZE}` })),
      ),
    )
  }

  // ─── The menu inside a run ─────────────────────────────────────────────────

  function openMenu(): void {
    if (screen !== "play" || !run || arcade.over || menuOpen || run.game.over) return
    menuOpen = true
    settle.turned(performance.now(), true)
    aim.release()
    keepRun(run)
    // The menu is the whole screen: the run's numbers step out from under it.
    hud.root.style.visibility = "hidden"
    menuEl.hidden = false
    menuEl.replaceChildren(
      h(
        "div",
        { class: "menu-card" },
        h("button", { class: "primary", on: () => closeMenu() }, h("span", { class: "play-icon small" }), h("span", { text: "Keep playing" })),
        h(
          "button",
          {
            class: "secondary",
            on: () => {
              const r = run
              if (!r) return
              closeMenu()
              if (!r.banked) finishRun(r)
              begin(r.jar.id, r.daily, true)
            },
          },
          h("span", { class: "again-icon" }),
          h("span", { text: "New jar" }),
        ),
        h(
          "div",
          { class: "menu-row" },
          h("button", { class: "secondary round", label: "Home", on: () => leaveRun("home") }, h("span", { class: "icon home-icon small" })),
          h("button", { class: "secondary round", label: "Jars", on: () => leaveRun("jars") }, h("span", { class: "icon jar-icon small" })),
        ),
      ),
    )
    menuEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  menuEl.addEventListener("click", (event) => {
    if (event.target === menuEl) closeMenu()
  })

  function closeMenu(): void {
    if (menuOpen) settle.beganSettled(performance.now())
    menuOpen = false
    hud.root.style.visibility = ""
    menuEl.hidden = true
    menuEl.replaceChildren()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  const playing = () => screen === "play" && !menuOpen && !arcade.paused && !arcade.over && run !== null && !run.game.over && !run.scene.busy

  /** A dragon hatching: a tap, a click or a key skips the rest of it. */
  const skipHatch = (): boolean => {
    const r = run
    if (!r || screen !== "play" || menuOpen || arcade.paused || !r.scene.busy) return false
    if (r.scene.hatch?.skippable) r.scene.skipHatch()
    return true
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    if (!skipHatch()) return
    event.preventDefault()
    // The press that hurries the dragon along is not also an aim: nothing falls when the finger lifts.
    event.stopImmediatePropagation()
  })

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
    play()
  })

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (event.repeat) return
      if (screen === "play") {
        if (menuOpen) closeMenu()
        else openMenu()
      } else if (screen === "jars" || screen === "wardrobe" || screen === "book" || screen === "daily") showHome()
      else if (screen === "roost") showBook()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (event.repeat || (CARDS.includes(screen) && !guard.awake(performance.now()))) return
      if (skipHatch()) {
        event.preventDefault()
        return
      }
      if (screen === "home") {
        event.preventDefault()
        play()
      } else if (screen === "summary" && summary) {
        event.preventDefault()
        play()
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

  /** The check watches the game play itself: it reads each card as long as a child would, and goes again. */
  let reading = 0
  let playedSelf = 0
  const playSelf = (dt: number) => {
    if (screen === "play") {
      reading = 0
      // A run that goes on and on is brought to its end, so that the checks see more than one.
      playedSelf += dt
      if (run && playedSelf > 8 && run.pilot?.style === "scatter") run.pilot = new Pilot("tower", 5)
      return
    }
    reading += dt
    if (reading < 1.8) return
    reading = 0
    playedSelf = 0
    if (screen === "revive") endRun()
    else begin("pantry")
  }

  const autopilot = new Map<string, Pilot>()
  /** What a script may ask to happen once, now. */
  const SCRIPTED: Readonly<Record<string, (r: Run) => void>> = {
    full: (r) => r.game.overflowNow(),
    hatch: (r) => r.game.hatchNow(),
    power: (r) => r.game.give("pop"),
    flypast: (r) => r.scene.flyPast(),
    // The three calls, at their longest.
    aimed: () => onMerge(12, 8),
    lucky: () => onMerge(12, 1),
    row: () => hooks().onMatch(12),
  }

  arcade.loop((dt) => {
    const now = performance.now()
    const r = run
    watchGuard()
    if (r && screen === "play") {
      const g = r.game
      if (r.bonus && g.stats.drops > 0) {
        // The jar has the power now, and is kept with it.
        r.bonus = false
        seam.spendBonus()
        keepRun(r)
      }
      const mood = r.mood.feel(dt, g.danger, g.overflowing)
      score.enter(r.scene.busy ? "hatching" : mood)
      let biggest = 0
      for (const b of g.phys.bodies) if (!b.dead && b.tier > biggest) biggest = b.tier
      score.feel({ tension: Math.max(g.danger * 0.8, g.overflowing), intensity: Math.min(1, 0.2 + g.phys.bodies.length / 40 + g.streak / 20), progress: biggest / EGG })
      if (g.stats.drops !== r.dropsSeen) {
        r.dropsSeen = g.stats.drops
        r.dropAt = now
      }
      if (!g.over && (g.stats.drops !== r.keptDrops || !r.keptWhole) && !r.scene.busy) {
        const since = now - r.keptAt
        if (g.atRest ? since > REST_MS || now - r.dropAt > IDLE_MS : since > KEEP_MS) keepRun(r)
      }
    }
    if (selfPlay) playSelf(dt)
    if (screen === "roost") drawRoost(now)
    if (r && (screen === "play" || screen === "revive" || screen === "moment")) {
      const pilotStyle = r.pilot ? null : globalThis.dragonjarAutopilot
      const hatching = r.scene.busy
      const once = typeof pilotStyle === "string" ? SCRIPTED[pilotStyle] : undefined
      if (once && screen === "play") {
        globalThis.dragonjarAutopilot = undefined
        once(r)
      } else if (hatching) {
        // Everyone watches the dragon.
      } else if (r.pilot) r.pilot.play(r.game, dt)
      else if (pilotStyle && !once && screen === "play") {
        const style = pilotStyle === true ? "careful" : (pilotStyle as Style)
        let p = autopilot.get(style)
        if (!p) {
          p = new Pilot(style, 9)
          autopilot.set(style, p)
        }
        p.play(r.game, dt)
      } else if (screen === "play" && !menuOpen && aim.keyDir !== 0) r.game.aim(r.game.aimX + aim.keyDir * 9 * dt)
      if (stress && !hatching) {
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
        if (r.game.over && r.overflowAt > 0 && now - r.overflowAt > OVERFLOW_PAUSE_MS && !r.scene.busy && !arcade.over) {
          r.overflowAt = 0
          hud.teach(null)
          if (seam.canRevive(r.game.revives)) showRevive()
          else endRun()
        }
      }
    } else if (attract && screen === "home") {
      // A creature drops in now and then, unhurried: the jar on the title never empties and never fills.
      if (!attract.busy && attract.game.phys.bodies.length < 24) attractPilot?.play(attract.game, dt * 0.5)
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
    if (screen === "summary") showSummary(true, true)
    else if (screen === "revive") showRevive(true)
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") hud.shout(speaker.say("keep"), performance.now(), { big: true })
  })
  arcade.on("pause", () => {
    aim.release()
    keepNow()
    document.documentElement.setAttribute("data-paused", "")
  })
  // The page is put away or closed: whatever has happened since is kept too.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) keepNow()
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    const r = run
    jarWaits = r !== null && seam.inRound && !r.game.over && r.game.stats.drops > 0
    // Time ran out with the problem for a sweep still open: the full jar waits for its answer.
    if (r && seam.inRound && sweeping) seam.putAway(r.key, snapshot(r))
    else if (r && seam.inRound) putAway(r)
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
  band.start(stress || selfPlay ? "calm" : "title")
  applySettings()
  resize()
  if (stress) {
    // The heaviest representative load: a full jar, quick drops, chains, and a dragon now and then.
    begin("storm")
    return
  }
  if (selfPlay) {
    begin("pantry")
    return
  }
  showHome()

  void (async () => {
    const changed = await seam.load()
    if (changed && screen === "home") {
      attract = null
      showHome()
    }
    const go = waiting as (() => void) | null
    go?.()
  })().catch((error: unknown) => console.error("[dragonjar] could not load the save", error))
}

