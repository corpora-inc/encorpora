// Wobblejam: the screens, and the kit's events wired to them.
//
// Home (Play, Pick, Rivals, Wardrobe) → a round → its results → the next.
// A splash with a good tower, or a knock-out of Splash Out, may offer a
// second chance for a problem, with the round frozen; every third results
// card may offer a crate. The save, rounds, offers and the shop live in
// `seam.ts`, tested against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ARENA_AFTER, LATER, trickOpen, arenaOpen, beatsToRank, BOOK_SIZE, bookStamps, MODE_AFTER, modeOpen, PERK_AFTER, perkOpen, RIVAL_AFTER, rankOf, rivalsMet, TROPHIES, type News, hasTrophy } from "../career.ts"
import { goalText } from "../goals.ts"
import { buildLineup, type Choice, dailyPlan, dayKey } from "../lineup.ts"
import { suggest } from "../tour.ts"
import type { ModeId } from "../save.ts"
import { ARENA_ORDER, type ArenaId, ARENAS } from "../sim/arenas.ts"
import { type CastId, RIVAL_ORDER, RIVALS } from "../sim/cast.ts"
import { hurry, type Input, PERKS, type Perk, type RoundConfig, revive } from "../sim/sim.ts"
import { bitCount, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { drawCritter, type Look, paintPortrait, restPose } from "./art.ts"
import { h } from "./dom.ts"
import { Hud } from "./hud.ts"
import { arenaIcon, canvasFor, drawCrate, modeIcon, paintItem, perkIcon, trophyIcon } from "./icons.ts"
import { Controls } from "./input.ts"
import { attractLineup, Round, type RoundHooks, stressLineup } from "./play.ts"
import { type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { type Moment, stage } from "./stage.ts"
import { Sound } from "./sound.ts"
import { MODE_NAMES, MODIFIER_NAMES, PERK_LINES, PERK_NAMES, TRICK_LINES } from "./theme.ts"
import type { Frame } from "./view.ts"

type Screen = "home" | "pick" | "book" | "wardrobe" | "play" | "results" | "revive" | "moment" | "end"

const SHELF_TABS: readonly (readonly [Shelf, string])[] = [
  ["coat", "Coats"],
  ["tray", "Trays"],
  ["topper", "Tops"],
]

const MODE_LINES: Record<string, string> = {
  scramble: "Tallest tower wins",
  buddies: "Two buddies on your team",
  boss: "Beat Big Wob's tower",
  splash: "Last one on wins",
  daily: "Today's challenge",
}

const ARENA_LINES: Record<ArenaId, string> = {
  green: "Pin towers on the walls",
  bloom: "Mushrooms bounce you",
  pond: "Slippy ice, cold water",
  clouds: "Gusts blow towers",
  factory: "Belts and a big spoon",
}

/** Things shown once. */
const SEEN_STEER = 1
const SEEN_BONK = 2

/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_MS = 1300
/** After the bell: a moment to see who won before the card. */
const BELL_S = 1.6
/** The count back in after a frozen splash. */
const BACK_IN_S = 1.8

/** Tests and the layout check reach in here. */
type TestHooks = {
  relayout?: () => void
  pilot?: boolean
  finish?: () => void
  splash?: () => void
  /** Play a given round as a child this many rounds in (the play-through's later rounds). */
  begin?: (mode: string, arena: string, rounds?: number, patch?: Record<string, unknown>) => void
  /** Set up a bonk, a pin or a splash-out in the round under way (the frame strips). */
  stage?: (kind: Moment) => void
}

export function startWobblejam(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Wobblejam" })
  const screenEl = h("div", { class: "screen" })
  const overlay = h("div", { class: "pad" })
  const hud = new Hud(() => openMenu())
  const menuEl = h("div", { class: "menu", attrs: { hidden: "", "data-modal": "" } })
  root.replaceChildren(canvas, overlay, hud.root, screenEl, menuEl)
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("wobblejam needs a 2D canvas")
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
  const holder = globalThis as { wobblejamTest?: TestHooks }
  holder.wobblejamTest ??= {}
  const test: TestHooks = holder.wobblejamTest

  let screen: Screen = "home"
  let round: Round | null = null
  let attract: Round | null = null
  let menuOpen = false
  let dpr = 1
  let frame: Frame = { width: 1, height: 1, top: 0, bottom: 0, left: 0, right: 0 }
  let choice: Choice = suggest(seam.save)
  let lastChoice: Choice | null = null
  let lastNews: News | null = null
  let lastAnswer: OfferAnswer | null = null
  let bellAt = -1
  let backIn = 0
  let reviveLost = 0
  let reviveGone = false

  const lookOf = (cast: CastId): Look => (cast === "you" ? { cast, coat: seam.wearing("coat"), tray: seam.wearing("tray"), topper: seam.wearing("topper") } : { cast })

  // ─── Quality: a slow device draws fewer pixels, then less juice ────────────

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
    for (const r of [round, attract]) if (r) r.fx.budget = effects
  }

  const insets = () => (globalThis as { wobblejamInsets?: { top: number; right: number; bottom: number; left: number } }).wobblejamInsets ?? arcade.settings.safeArea

  function resize(): void {
    dpr = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * quality)
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    const inset = insets()
    const root = document.documentElement.style
    root.setProperty("--top", `${inset.top}px`)
    root.setProperty("--bottom", `${inset.bottom}px`)
    root.setProperty("--left", `${inset.left}px`)
    root.setProperty("--right", `${inset.right}px`)
    frame = { width: w, height: hh, top: inset.top + 58, bottom: inset.bottom + 8, left: inset.left, right: inset.right }
    for (const r of [round, attract]) r?.snap(frame)
    // Turned or resized, even while paused under a card: the board fits as many chips as it can.
    if (round && !hud.root.hidden) hud.update(round.state, round.child, round.fraction, performance.now())
    still = null
    draw()
  }
  test.relayout = () => resize()

  const scene = () => round ?? attract
  let still: Round | null = null
  const stillScreen = () => screen !== "home" && screen !== "play"

  function draw(): void {
    const r = scene()
    if (!r) return
    r.scenery = stillScreen()
    if (r.scenery && still === r) return
    r.draw(ctx, dpr, frame)
    still = r.scenery ? r : null
  }

  // ─── The title's round ─────────────────────────────────────────────────────

  const showAttract = (arena: ArenaId) => {
    if (round) return
    if (attract && attract.state.cfg.arena === arena) return
    attract = new Round("attract", attractLineup(arena, 77 + ARENA_ORDER.indexOf(arena)), attractLineup(arena).seats.map((s) => lookOf(s.cast)), quietRoundHooks, silent, calm)
    attract.fx.budget = effects
    attract.snap(frame)
    // Skip the count-in: the title opens on a round already going.
    for (let i = 0; i < 60 * 5; i++) attract.update(1 / 60, () => ({ x: 0, y: 0, charge: false }))
    still = null
  }

  const quietRoundHooks: RoundHooks = { call: () => {}, splashed: () => {}, ended: () => {}, goal: () => {} }

  // ─── Rounds ────────────────────────────────────────────────────────────────

  const hooks: RoundHooks = {
    call: (text, tone) => hud.shout(text, performance.now(), tone),
    splashed: (lost, gone) => onSplashed(lost, gone),
    ended: () => {
      bellAt = round ? round.time + BELL_S : -1
      controls.release()
      hud.teach(null)
    },
    goal: (i) => {
      hud.goalMet(i, performance.now())
      sound.star(i)
    },
  }

  /** The play-through's set round (night, a happening): used once, by the next begin. */
  let testPatch: Partial<RoundConfig> | null = null

  function begin(next: Choice): void {
    if (arcade.over) return
    seam.dropOffer()
    closeMenu()
    lastChoice = next
    lastAnswer = null
    const seed = ((Date.now() / 7) | 0) % 1_000_000
    const built = buildLineup(seam.save, next, seed)
    const lineup = testPatch ? { ...built, cfg: { ...built.cfg, ...testPatch } } : built
    testPatch = null
    const looks = lineup.seats.map((s) => lookOf(s.cast))
    round = new Round("play", lineup, looks, hooks, sound, calm)
    round.fx.budget = effects
    round.snap(frame)
    attract = null
    bellAt = -1
    backIn = 0
    screen = "play"
    still = null
    screenEl.replaceChildren()
    screenEl.hidden = true
    screenEl.removeAttribute("data-modal")
    overlay.hidden = false
    controls.release()
    hud.show(round.state, looks, lineup.goals, lineup.child)
    seam.beginRound()
  }

  function beginStress(): void {
    const lineup = stressLineup()
    const looks = lineup.seats.map((s) => lookOf(s.cast))
    round = new Round("stress", lineup, looks, quietRoundHooks, sound, calm)
    round.snap(frame)
    attract = null
    screen = "play"
    screenEl.hidden = true
    screenEl.removeAttribute("data-modal")
    overlay.hidden = true
    hud.show(round.state, looks, [], 0)
    seam.beginRound()
  }

  /** Leave a round for the title: it ends with nothing. */
  function leaveRound(): void {
    seam.dropOffer()
    closeMenu()
    const r = round
    if (r && !r.banked) {
      r.banked = true
      seam.endRound(0)
    }
    round = null
    hud.hide()
    overlay.hidden = true
    sound.hush()
    showHome()
  }

  function finish(): void {
    const r = round
    if (!r || r.banked || r.kind !== "play") return
    r.banked = true
    const mode = r.lineup.choice.mode
    lastNews = seam.finishRound({
      mode,
      arena: r.state.cfg.arena,
      state: r.state,
      log: r.log,
      goals: r.goals,
      child: r.child,
      ...(r.lineup.choice.day ? { day: r.lineup.choice.day } : {}),
    })
    if (r.lineup.choice.mode === "first") seam.see(SEEN_STEER | SEEN_BONK)
    if (arcade.over) return
    seam.offerAfterRound()
    choice = nextChoice()
    overlay.hidden = true
    hud.hide()
    showResults()
  }
  test.finish = () => {
    const r = round
    if (!r || r.state.phase === "done") return
    hurry(r.state, 0.02)
  }

  test.splash = () => {
    const r = round
    if (r) onSplashed(8, r.state.cfg.mode === "splash")
  }

  test.begin = (mode, arena, rounds, patch) => {
    testPatch = (patch as Partial<RoundConfig> | undefined) ?? null
    if (rounds !== undefined) {
      seam.save.rounds = rounds
      seam.save.wins = Math.max(seam.save.wins, 2)
    }
    begin({ mode: mode as Choice["mode"], arena: arena as ArenaId, perk: null, ...(mode === "daily" ? { day: dayKey(new Date()) } : {}) })
  }

  test.stage = (kind) => {
    if (round) stage(round, kind)
  }

  /** What Play plays after a round: a newly opened arena once, else the same again. */
  function nextChoice(): Choice {
    const s = suggest(seam.save)
    const fresh = lastNews?.opened.some((o) => o.kind === "arena")
    if (!lastChoice || lastChoice.mode === "first" || fresh) return s
    if (lastChoice.mode === "daily") return { ...lastChoice, day: dayKey(new Date()) }
    return lastChoice
  }

  // ─── A second chance: a problem at a pause, the round frozen ───────────────

  function onSplashed(lost: number, gone: boolean): void {
    const r = round
    if (!r || r.kind !== "play" || arcade.over || r.lineup.choice.mode === "first") return
    if (r.state.phase !== "play") return
    if (!gone && lost < 5) return
    if (!seam.canRevive()) return
    r.frozen = true
    reviveLost = lost
    reviveGone = gone
    controls.release()
    sound.stopMusic()
    showRevive()
  }

  function showRevive(): void {
    hud.teach(null)
    const offer = seam.canRevive()
    const art = canvasFor(84, 96)
    if (art.g) {
      const g = art.g
      g.fillStyle = "rgba(120,200,255,0.5)"
      g.beginPath()
      g.ellipse(48, 74, 40, 10, 0, 0, Math.PI * 2)
      g.fill()
      drawCritter(g, lookOf("you"), { ...restPose(0.3), mood: "oof" }, 48, 78, 22, false)
    }
    const card = h(
      "div",
      { class: "card revive-card", attrs: { "data-modal": "" } },
      art.c,
      h("div", { class: "card-title", text: reviveGone ? "Knocked out!" : "Splash!" }),
      reviveGone ? null : h("div", { class: "lost" }, h("span", { class: "jelly-mark" }), h("span", { text: `${format(reviveLost)}` })),
      h(
        "div",
        { class: "card-actions" },
        offer
          ? h(
              "button",
              { class: "offer", on: () => void takeRevive() },
              h("span", { class: "offer-icon", attrs: { "aria-hidden": "true" } }),
              h("span", { text: reviveGone ? "Hop back in" : "Keep your tower" }),
            )
          : null,
        h("button", { class: offer ? "secondary" : "primary", on: () => goOn(false) }, h("span", { text: "Go on" })),
      ),
    )
    setScreen("revive", card)
  }

  async function takeRevive(): Promise<void> {
    const answer = await seam.ask("revive")
    if (arcade.over) return
    if (!answer) {
      goOn(false)
      return
    }
    if (answer.outcome === "declined" || answer.outcome === "unavailable") {
      showRevive()
      return
    }
    showMoment(answer, () => goOn(answer.outcome === "correct"))
  }

  /** Back into the frozen round: a short count, and a shield if saved. */
  function goOn(saved: boolean): void {
    const r = round
    if (!r || arcade.over) return
    if (saved) revive(r.state, r.child)
    screen = "play"
    still = null
    screenEl.replaceChildren()
    screenEl.hidden = true
    screenEl.removeAttribute("data-modal")
    overlay.hidden = false
    hud.root.hidden = false
    backIn = BACK_IN_S
    controls.release()
  }

  // ─── After a problem ───────────────────────────────────────────────────────

  /** What a problem's answer meant, in Wobblejam's own way: a second, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const { kind, outcome } = answer
    const good = outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    const word = kind === "revive" ? (good ? (reviveGone ? "Back in!" : "Tower saved!") : "Next time!") : good ? (answer.gift ? "A gift!" : `+${answer.stars}`) : "Next time!"
    const art = canvasFor(110, 130)
    if (art.g) paintMoment(art.g, kind, good, answer.gift)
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
      { class: `moment-card ${good ? "good" : "soft"}`, label: word, on: go, attrs: { "data-modal": "" } },
      art.c,
      h("span", { class: "moment-word", text: word }),
      answer.moreTime ? h("span", { class: "more-time" }, h("span", { class: "clock-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "More time!" })) : null,
    )
    setScreen("moment", card)
    const length = MOMENT_MS + (answer.gift ? 500 : 0)
    let shown = 0
    const timer = setInterval(() => {
      if (arcade.paused) return
      shown += 100
      if (shown >= length) go()
    }, 100)
  }

  function paintMoment(g: CanvasRenderingContext2D, kind: "chest" | "revive", good: boolean, gift: Item | null): void {
    const w = 130
    const hh = 110
    if (kind === "revive") {
      const look = lookOf("you")
      if (good) {
        // Up with the tower, sparkling.
        drawCritter(g, look, { ...restPose(0.5), mood: "proud" }, w / 2, hh - 6, 24)
        g.fillStyle = "#fff6a8"
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2
          g.beginPath()
          g.arc(w / 2 + Math.cos(a) * 50, hh / 2 + Math.sin(a) * 40, 3, 0, Math.PI * 2)
          g.fill()
        }
      } else {
        // Dripping, smiling anyway.
        g.fillStyle = "rgba(120,200,255,0.5)"
        g.beginPath()
        g.ellipse(w / 2, hh - 8, 44, 10, 0, 0, Math.PI * 2)
        g.fill()
        drawCritter(g, look, { ...restPose(0.5), mood: "happy" }, w / 2, hh - 6, 24, false)
      }
      return
    }
    if (good && gift) {
      paintItem(g, gift.shelf, gift.id, lookOf("you"), w / 2, hh / 2, 34, 0.4)
      return
    }
    drawCrate(g, w / 2, hh - 10, 70, good)
  }

  async function takeCrate(): Promise<void> {
    const answer = await seam.ask("chest")
    if (!answer || arcade.over) return
    if (answer.outcome === "declined" || answer.outcome === "unavailable") {
      showResults(true)
      return
    }
    lastAnswer = answer
    showMoment(answer, () => showResults(true))
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  function setScreen(next: Screen, ...children: (HTMLElement | null)[]): void {
    screen = next
    still = null
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    // A second chance and a problem's answer are laid over the frozen round: they take every touch.
    screenEl.toggleAttribute("data-modal", next === "revive" || next === "moment")
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    draw()
  }

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const starBadge = () => h("div", { class: "badge", label: "Stars" }, h("span", { class: "star-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: format(seam.save.stars) }))
  const trophyBadge = () =>
    h("div", { class: "badge", label: "Trophies" }, h("span", { class: "cup-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: format(bitCount(seam.save.trophies)) }))
  const closeX = (on: () => void) => h("button", { class: "close-x", label: "Close", on })

  const choiceLabel = (c: Choice) => (c.mode === "first" ? "First round" : c.mode === "daily" ? "Daily" : `${ARENAS[c.arena].name} · ${MODE_NAMES[c.mode]}`)

  function showHome(): void {
    round = null
    choice = suggest(seam.save)
    showAttract(choice.mode === "daily" ? dailyPlan(dayKey(new Date())).arena : choice.arena)
    const first = seam.save.rounds === 0
    const play = h("button", { class: "primary play", on: () => begin(suggest(seam.save)) }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: "Play" }))
    setScreen(
      "home",
      h("div", { class: "home-top" }, first ? null : starBadge(), first ? null : trophyBadge()),
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Wobblejam" } }, ...[..."Wobblejam"].map((ch, i) => h("span", { class: "logo-letter", text: ch, attrs: { style: `--i:${i}` } }))),
      h("div", { class: "home-play" }, play, first ? null : h("div", { class: "home-next", text: choiceLabel(choice) })),
      first
        ? null
        : h(
            "div",
            { class: "home-row" },
            h("button", { class: "tile pick-tile", label: "Pick", on: () => showPick() }, modeIcon("scramble", 30), h("span", { class: "tile-text", text: "Pick" })),
            h("button", { class: "tile book-tile", label: "Rivals", on: () => showBook() }, rivalFace("bonko", 30), h("span", { class: "tile-text", text: "Rivals" })),
            h("button", { class: "tile style-tile", label: "Wardrobe", on: () => showWardrobe() }, wardrobeFace(30), h("span", { class: "tile-text", text: "Style" })),
          ),
    )
  }

  function rivalFace(cast: CastId, size: number, mood: "happy" | "fierce" = "happy", known = true): HTMLCanvasElement {
    const c = document.createElement("canvas")
    c.className = "face"
    c.style.width = `${size}px`
    c.style.height = `${size}px`
    paintPortrait(c, lookOf(cast), size, mood)
    if (!known) c.classList.add("unknown")
    return c
  }

  function wardrobeFace(size: number): HTMLCanvasElement {
    const c = document.createElement("canvas")
    c.className = "face"
    c.style.width = `${size}px`
    c.style.height = `${size}px`
    paintPortrait(c, lookOf("you"), size)
    return c
  }

  // ─── Picking a mode, an arena and a power ──────────────────────────────────

  function showPick(): void {
    const save = seam.save
    const today = dayKey(new Date())
    if (choice.mode === "first") choice = { mode: "scramble", arena: "green", perk: (save.perk as Perk) ?? null }
    const daily = choice.mode === "daily" ? dailyPlan(today) : null
    const arena = daily ? daily.arena : choice.arena
    showAttract(arena)
    const pickMode = (m: ModeId) => {
      sound.click()
      let a = choice.arena
      if (m === "splash" && ARENAS[a].edge === "wall") a = arenaOpen(save, "clouds") ? "clouds" : "pond"
      choice = { ...choice, mode: m, arena: a, ...(m === "daily" ? { day: today } : {}) }
      showPick()
    }
    const modes = (["scramble", "buddies", "boss", "splash", "daily"] as ModeId[]).map((m) => {
      const open = modeOpen(save, m)
      const on = choice.mode === m
      const left = MODE_AFTER[m] - save.rounds
      return h(
        "button",
        {
          class: `chip${on ? " on" : ""}${open ? "" : " locked"}`,
          disabled: !open,
          label: open ? MODE_NAMES[m] : `${MODE_NAMES[m]}: ${left} more rounds`,
          on: () => pickMode(m),
          attrs: { "aria-pressed": String(on) },
        },
        open ? modeIcon(m, 30) : h("span", { class: "lock" }),
        open ? null : h("span", { class: "chip-left", text: String(left) }),
      )
    })
    const arenas = ARENA_ORDER.map((a) => {
      const open = arenaOpen(save, a) && (!daily || a === daily.arena) && !(choice.mode === "splash" && ARENAS[a].edge === "wall")
      const on = arena === a
      return h(
        "button",
        {
          class: `chip arena-chip${on ? " on" : ""}${open ? "" : " locked"}`,
          disabled: !open,
          label: arenaOpen(save, a) ? ARENAS[a].name : `${ARENAS[a].name}: ${ARENA_AFTER[a] - save.rounds} more rounds`,
          on: () => {
            sound.click()
            choice = { ...choice, arena: a }
            showPick()
          },
          attrs: { "aria-pressed": String(on) },
        },
        arenaOpen(save, a) ? arenaIcon(a, 40, 28) : h("span", { class: "lock" }),
      )
    })
    const perks = PERKS.map((p) => {
      const open = perkOpen(save, p)
      const on = choice.perk === p
      return h(
        "button",
        {
          class: `chip${on ? " on" : ""}${open ? "" : " locked"}`,
          disabled: !open,
          label: open ? PERK_NAMES[p] : `${PERK_NAMES[p]}: ${PERK_AFTER[p]} stars`,
          on: () => {
            sound.click()
            choice = { ...choice, perk: p }
            seam.choose(p)
            showPick()
          },
          attrs: { "aria-pressed": String(on) },
        },
        open ? perkIcon(p, 30) : h("span", { class: "lock" }),
      )
    })
    const row = (title: string, line: string, chips: HTMLElement[]) =>
      h("div", { class: "pick-row" }, h("div", { class: "pick-caption" }, h("strong", { text: title }), h("span", { text: line })), h("div", { class: "pick-chips" }, ...chips))
    const perk = choice.perk
    setScreen(
      "pick",
      h("div", { class: "bar" }, closeX(() => showHome()), h("div", { class: "bar-title", text: "Pick" }), starBadge()),
      h(
        "div",
        { class: "pick-body" },
        h(
          "div",
          { class: "pick-rows" },
          row(MODE_NAMES[choice.mode] ?? "", MODE_LINES[choice.mode] ?? "", modes),
          row(ARENAS[arena].name, daily ? (MODIFIER_NAMES[daily.modifier] ?? "") : ARENA_LINES[arena], arenas),
          row(perk ? (PERK_NAMES[perk] ?? "") : "Power", perk ? (PERK_LINES[perk] ?? "") : "Pick one", perks),
        ),
        h("button", { class: "primary go", on: () => begin(choice) }, h("span", { text: "Go!" })),
      ),
    )
  }

  // ─── The rivals book and the trophies ──────────────────────────────────────

  let bookTab: "rivals" | "trophies" = "rivals"
  let bookPick = -1

  function showBook(): void {
    showAttract("green")
    const save = seam.save
    const met = rivalsMet(save)
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...(
        [
          ["rivals", "Rivals"],
          ["trophies", "Trophies"],
        ] as const
      ).map(([id, name]) =>
        h(
          "button",
          {
            class: `tab${bookTab === id ? " on" : ""}`,
            on: () => {
              if (bookTab === id) return
              bookTab = id
              bookPick = -1
              sound.click()
              showBook()
            },
            attrs: { role: "tab", "aria-selected": String(bookTab === id) },
          },
          h("span", { class: "tab-name", text: name }),
        ),
      ),
    )
    let grid: HTMLElement
    let caption: HTMLElement
    if (bookTab === "rivals") {
      grid = h("div", { class: "book-grid" })
      RIVAL_ORDER.forEach((id, i) => {
        const known = met.includes(id)
        const bits = save.book[id] ?? 0
        const stamps = h("span", { class: "stamps" }, ...ARENA_ORDER.map((_, a) => h("span", { class: `stamp${(bits >> (8 + a)) & 1 ? " gold" : (bits >> a) & 1 ? " on" : ""}` })))
        const rank = rankOf(save, id)
        grid.append(
          h(
            "button",
            {
              class: `rival${known ? "" : " unknown"}${bookPick === i ? " on" : ""}`,
              label: known ? RIVALS[id].name : "Not met yet",
              on: () => {
                sound.click()
                bookPick = i
                showBook()
              },
            },
            rivalFace(id, 40, "happy", known),
            h("span", { class: "rival-name", text: known ? RIVALS[id].name : "?" }),
            known ? h("span", { class: "pips" }, ...[1, 2, 3].map((n) => h("span", { class: `pip${n <= rank ? " on" : ""}` }))) : null,
            known ? stamps : null,
          ),
        )
      })
      const pick = RIVAL_ORDER[bookPick]
      if (pick && met.includes(pick)) {
        const rec = save.rivals[pick]
        const toNext = beatsToRank(save, pick)
        caption = h(
          "div",
          { class: "book-caption" },
          h("strong", { text: RIVALS[pick].name }),
          h("span", { text: trickOpen(save, pick) ? (TRICK_LINES[pick] ?? RIVALS[pick].line) : RIVALS[pick].line }),
          h("span", { class: "small", text: `Beaten ${format(rec?.beats ?? 0)}${toNext > 0 ? ` · ${toNext} to rank ${rankOf(save, pick) + 1}` : ""}` }),
        )
      } else if (pick) {
        caption = h("div", { class: "book-caption" }, h("strong", { text: "?" }), h("span", { text: `Joins after ${RIVAL_AFTER[pick]} rounds` }))
      } else {
        caption = h(
          "div",
          { class: "book-caption" },
          h("strong", { text: `${format(bookStamps(save))} / ${BOOK_SIZE}` }),
          h("span", { text: "Beat each rival in each arena" }),
          h("span", { class: "legend" }, h("span", { class: "stamp on" }), h("span", { text: "beaten" }), h("span", { class: "stamp gold" }), h("span", { text: "won" })),
        )
      }
    } else {
      grid = h("div", { class: "trophy-grid" })
      TROPHIES.forEach((t, i) => {
        const won = hasTrophy(save, t.id)
        grid.append(
          h(
            "button",
            {
              class: `trophy${won ? " won" : ""}${bookPick === i ? " on" : ""}`,
              label: t.name,
              on: () => {
                sound.click()
                bookPick = i
                showBook()
              },
            },
            trophyIcon(i, won, 36),
          ),
        )
      })
      const t = TROPHIES[bookPick]
      caption = t
        ? h("div", { class: "book-caption" }, h("strong", { text: t.name }), h("span", { text: t.how }))
        : h("div", { class: "book-caption" }, h("strong", { text: `${format(bitCount(save.trophies))} / ${TROPHIES.length}` }), h("span", { text: "Tap a cup" }))
    }
    setScreen("book", h("div", { class: "bar" }, closeX(() => showHome()), tabs, trophyBadge()), h("div", { class: `book-body ${bookTab}` }, grid, caption))
  }

  // ─── The wardrobe ──────────────────────────────────────────────────────────

  let shelf: Shelf = "coat"

  const earnText = (item: Item) => {
    const e = item.earn
    if (!e) return ""
    return "stars" in e ? format(e.stars) : "wins" in e ? format(e.wins) : format(e.trophies)
  }
  const earnIcon = (item: Item) => {
    const e = item.earn
    return !e ? "" : "stars" in e ? "star-mark" : "wins" in e ? "medal-mark" : "cup-mark"
  }
  const earnLabel = (item: Item) => {
    const e = item.earn
    return !e ? "" : "stars" in e ? `${format(e.stars)} stars` : "wins" in e ? `${format(e.wins)} wins` : `${format(e.trophies)} trophies`
  }

  function swatch(entry: ShopItem, on: boolean): HTMLElement {
    const { item } = entry
    // Room under the picture for a price and the bar toward earning it.
    const marks = (entry.have || entry.price === null ? 0 : 1) + (entry.have || !item.earn ? 0 : 1)
    const size = marks === 2 ? 42 : marks === 1 ? 50 : 56
    const art = canvasFor(size)
    if (art.g) paintItem(art.g, item.shelf, item.id, lookOf("you"), size / 2, size / 2, (size * 22) / 56)
    const label = entry.have ? item.name : [item.name, earnLabel(item), entry.price !== null ? `${format(entry.price)} points` : null].filter((x) => x).join(", ")
    const parts: (HTMLElement | null)[] = [
      art.c,
      entry.have || entry.price === null ? null : h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(entry.price) })),
      entry.have || !item.earn
        ? null
        : h(
            "span",
            { class: "earn" },
            h("span", { class: "earn-bar", attrs: { style: `--fill:${Math.round(nearness(seam.save, item.earn) * 100)}%` } }),
            h("span", { class: earnIcon(item), attrs: { "aria-hidden": "true" } }),
            h("span", { text: earnText(item) }),
          ),
    ]
    const props = { class: `swatch${on ? " on" : ""}${entry.have ? "" : " shop"}`, label }
    if (entry.action === null) return h("div", { ...props, attrs: { role: "img" } }, ...parts)
    return h("button", { ...props, on: entry.action === "wear" ? () => wear(item) : () => void buy(item) }, ...parts)
  }

  const wear = (item: Item) => {
    if (!seam.wear(item.shelf, item.id)) return
    sound.click()
    showWardrobe()
  }

  const buy = async (item: Item) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") sound.good()
    else if (answer !== null && answer !== "declined") console.warn(`[wobblejam] the host did not sell ${item.id} (${answer})`)
    if (screen === "wardrobe") showWardrobe()
    await seam.settled()
    if (screen === "wardrobe") showWardrobe()
  }

  function showWardrobe(): void {
    showAttract("bloom")
    const items = seam.shop(shelf)
    const wearing = seam.wearing(shelf)
    const hero = canvasFor(150, 120)
    if (hero.g) drawCritter(hero.g, lookOf("you"), { ...restPose(0.2), mood: "proud" }, 60, 140, 34)
    // A tower on the tray, to show tray and top together.
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...SHELF_TABS.map(([id, name]) =>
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
      h("div", { class: "bar" }, closeX(() => showHome()), tabs, wallet() ?? starBadge()),
      h("div", { class: "wardrobe-body" }, h("div", { class: "wardrobe-hero" }, hero.c), h("div", { class: "shelf" }, ...items.map((entry) => swatch(entry, entry.item.id === wearing)))),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  // ─── Results ───────────────────────────────────────────────────────────────

  const placeWord = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`)

  function showResults(refresh = false): void {
    const news = lastNews
    const r = round
    if (!news || !r) return
    const mode = r.lineup.choice.mode
    const team = mode === "buddies" || mode === "boss" || (mode === "daily" && r.state.cfg.mode === "buddies")
    const title = news.won ? (mode === "first" ? "You won!" : team ? "Your team won!" : "You won!") : team || news.of <= 2 ? "So close!" : placeWord(news.place)
    const goals = h(
      "div",
      { class: "goals" },
      ...r.goals.map((g, i) =>
        h("div", { class: `goal${news.goals[i] ? " met" : ""}${refresh ? " still" : ""}`, attrs: { style: `--i:${i}` } }, h("span", { class: "goal-star" }), h("span", { class: "goal-text", text: goalText(g, r.state.cfg.arena) })),
      ),
    )
    // What is new: the first of these, in order of delight.
    const lines: HTMLElement[] = []
    const gift = lastAnswer?.gift ?? null
    if (gift) lines.push(h("div", { class: "news" }, h("span", { class: "gift-mark" }), h("span", { text: "New in your wardrobe!" })))
    else if (lastAnswer?.stars) lines.push(h("div", { class: "news" }, h("span", { class: "star-mark" }), h("span", { text: `+${lastAnswer.stars}` })))
    const opened = news.opened.find((o) => o.kind === "arena" || o.kind === "mode" || o.kind === "rival" || o.kind === "later")
    if (opened && lines.length < 2) {
      const later = LATER.find((l) => l.id === opened.id)
      const trickOf = opened.id.startsWith("trick-") ? RIVALS[opened.id.slice(6) as Exclude<CastId, "you">]?.name : null
      const text =
        opened.kind === "arena"
          ? `New arena: ${ARENAS[opened.id as ArenaId].name}`
          : opened.kind === "mode"
            ? `New: ${MODE_NAMES[opened.id as ModeId]}`
            : opened.kind === "later"
              ? trickOf
                ? `${trickOf} learned a trick!`
                : `Next: ${later?.name ?? ""}`
              : `${RIVALS[opened.id as CastId as Exclude<CastId, "you">]?.name ?? ""} joins!`
      lines.push(h("div", { class: "news" }, h("span", { class: "new-mark", text: "!" }), h("span", { text })))
    }
    if (news.trophies.length > 0 && lines.length < 2) {
      const t = TROPHIES.find((x) => x.id === news.trophies[0])
      if (t) lines.push(h("div", { class: "news" }, h("span", { class: "cup-mark" }), h("span", { text: t.name })))
    }
    if (news.stamps.length > 0 && lines.length < 2) {
      const s = news.stamps[0]
      if (s) lines.push(h("div", { class: "news" }, h("span", { class: `stamp ${s.gold ? "gold" : "on"}` }), h("span", { text: `${RIVALS[s.rival as Exclude<CastId, "you">]?.name ?? ""} beaten here` })))
    }
    if (news.ranks.length > 0 && lines.length < 2) {
      const k = news.ranks[0]
      if (k) lines.push(h("div", { class: "news" }, h("span", { class: "pip on" }), h("span", { text: `${RIVALS[k.rival as Exclude<CastId, "you">]?.name ?? ""} got smarter` })))
    }
    const crate = seam.crateOpen
    const me = r.state.cs[r.child]
    // What the child did well: the tallest tower, pins, bonks. Never a bare 0.
    const st = me?.st
    const did: string[] = []
    if (st) {
      if (st.best > news.score) did.push(`Tallest ${format(st.best)}`)
      if (st.pins > 0) did.push(st.pins === 1 ? "1 pin" : `${format(st.pins)} pins`)
      if (st.bonks > 0) did.push(st.bonks === 1 ? "1 bonk" : `${format(st.bonks)} bonks`)
      if (did.length === 0 && st.grabs > 0) did.push(st.grabs === 1 ? "1 jelly grabbed" : `${format(st.grabs)} jellies grabbed`)
    }
    const card = h(
      "div",
      { class: `card result-card${news.won ? " won" : ""}` },
      h(
        "div",
        { class: "result-main" },
        h("div", { class: "result-title", text: title }),
        h(
          "div",
          { class: "result-score" },
          news.score > 0 ? h("span", { class: "jelly-mark" }) : null,
          news.score > 0 ? h("span", { text: format(news.score) }) : null,
          news.bestScore ? h("span", { class: "best", text: "Best!" }) : null,
          news.dailyBest ? h("span", { class: "best", text: "Best today!" }) : null,
        ),
        did.length > 0 ? h("div", { class: "did" }, ...did.slice(0, 2).map((t) => h("span", { class: "did-chip", text: t }))) : null,
        goals,
      ),
      h(
        "div",
        { class: "result-side" },
        ...lines,
        h(
          "div",
          { class: "card-actions" },
          h("button", { class: "secondary round", label: "Home", on: () => leaveRound() }, h("span", { class: "home-icon" })),
          mode === "first" ? null : h("button", { class: "secondary round", label: "Pick", on: () => toPick() }, modeIcon(choice.mode, 28)),
          h("button", { class: "primary next", on: () => begin(choice) }, h("span", { class: "play-icon small" }), h("span", { text: "Play" })),
        ),
        crate ? h("button", { class: "offer", on: () => void takeCrate() }, h("span", { class: "crate-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Open the crate" })) : null,
      ),
    )
    setScreen("results", card)
    if (!refresh) {
      if (news.won) sound.fanfare()
      news.goals.forEach((met, i) => {
        if (met) setTimeout(() => sound.star(i), 350 + i * 240)
      })
      if (news.stamps.length > 0) setTimeout(() => sound.stamp(), 1200)
    }
  }

  function toPick(): void {
    const r = round
    if (r && !r.banked) seam.endRound(0)
    round = null
    showPick()
  }

  // ─── The end card ──────────────────────────────────────────────────────────

  function showEnd(): void {
    hud.hide()
    overlay.hidden = true
    closeMenu()
    const v = seam.visit
    const row = (icon: string, label: string, value: string) =>
      h("div", { class: "end-row" }, h("span", { class: icon, attrs: { "aria-hidden": "true" } }), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    const lines: HTMLElement[] = []
    if (v.rounds > 0) lines.push(row("jelly-mark", "Rounds", format(v.rounds)))
    if (v.wins > 0) lines.push(row("medal-mark", "Wins", format(v.wins)))
    if (v.stars > 0) lines.push(row("star-mark", "Stars", `+${format(v.stars)}`))
    if (v.stamps > 0) lines.push(row("stamp on", "Stamps", `+${format(v.stamps)}`))
    setScreen("end", h("div", { class: "card end-card" }, h("div", { class: "card-title", text: "Time’s up!" }), lines.length > 0 ? h("div", { class: "end-rows" }, ...lines) : null, h("div", { class: "end-wave" }, wardrobeFace(64))))
  }

  // ─── The menu inside a round ───────────────────────────────────────────────

  function openMenu(): void {
    if (screen !== "play" || !round || arcade.over || menuOpen || round.kind !== "play") return
    menuOpen = true
    controls.release()
    sound.hush()
    menuEl.hidden = false
    menuEl.replaceChildren(
      h(
        "div",
        { class: "menu-card" },
        closeX(() => closeMenu()),
        h(
          "button",
          {
            class: "primary",
            on: () => {
              const r = round
              if (!r) return
              closeMenu()
              r.banked = true
              seam.endRound(0)
              begin(r.lineup.choice)
            },
          },
          h("span", { class: "again-icon" }),
          h("span", { text: "Restart" }),
        ),
        h("button", { class: "secondary", on: () => leaveRound() }, h("span", { class: "home-icon" }), h("span", { text: "Home" })),
      ),
    )
    menuEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  menuEl.addEventListener("click", (event) => {
    if (event.target === menuEl) closeMenu()
  })

  function closeMenu(): void {
    if (menuOpen && round && round.state.phase === "play") sound.startMusic()
    menuOpen = false
    menuEl.hidden = true
    menuEl.replaceChildren()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  const playing = () => screen === "play" && !menuOpen && !arcade.paused && !arcade.over && round !== null && !round.frozen && backIn <= 0 && round.state.phase !== "done"
  const controls = new Controls(canvas, overlay, playing)
  overlay.hidden = true

  // On the title, the whole scene is a Play button.
  canvas.addEventListener("pointerdown", (event) => {
    if (screen !== "home" || arcade.over) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    begin(suggest(seam.save))
  })

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (screen === "play") {
        if (menuOpen) closeMenu()
        else openMenu()
      } else if (screen === "pick" || screen === "wardrobe" || screen === "book") showHome()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "home") {
        event.preventDefault()
        begin(suggest(seam.save))
      } else if (screen === "results") {
        event.preventDefault()
        begin(choice)
      }
    }
  })

  // ─── The loop ──────────────────────────────────────────────────────────────

  /** The first round, until the child has done each once: a thumb shows where to drag, then the button. */
  const coach = (r: Round) => {
    if (r.lineup.choice.mode !== "first" || r.state.phase !== "play") {
      hud.teach(null)
      return
    }
    if (!controls.steered && !seam.seen(SEEN_STEER)) {
      hud.teach(r.state.tick > 60 * 3.2 ? "drag" : null)
      return
    }
    const me = r.state.cs[r.child]
    const gobbo = r.state.cs.find((c) => c.cast === "gobbo")
    if (!controls.bonked && !seam.seen(SEEN_BONK) && me && gobbo && gobbo.stack.length >= 3 && Math.hypot(me.x - gobbo.x, me.y - gobbo.y) < 4.5) hud.teach("press")
    else hud.teach(null)
  }

  const read = (): Input => {
    const r = round
    const v = r?.currentView
    if (test.pilot && r) return pilotInput(r)
    return controls.read(v?.turned ?? false)
  }

  arcade.loop((dt) => {
    const now = performance.now()
    const r = round
    if (screen === "play" && r) {
      if (backIn > 0) {
        backIn -= dt
        const n = Math.ceil(backIn / (BACK_IN_S / 3))
        hud.showCount(backIn > 0 ? String(Math.max(1, n)) : "")
        if (backIn <= 0) {
          r.frozen = false
          sound.startMusic()
        }
      }
      if (!menuOpen) r.update(dt, read)
      const charge = r.childCharge()
      controls.showCharge(charge.t, charge.cooling)
      hud.update(r.state, r.child, r.fraction, now)
      coach(r)
      sound.tick()
      if (bellAt > 0 && r.time >= bellAt) {
        bellAt = -1
        finish()
      }
    } else if (attract && screen === "home") {
      attract.update(dt, () => ({ x: 0, y: 0, charge: false }))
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
    if (screen === "pick") showPick()
    else if (screen === "wardrobe") showWardrobe()
    else if (screen === "book") showBook()
  })
  arcade.on("wallet", () => {
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("owned", () => {
    if (screen === "wardrobe") showWardrobe()
  })
  arcade.on("problems", () => {
    if (screen === "results") showResults(true)
    else if (screen === "revive") showRevive()
  })
  arcade.on("clock", () => {
    const r = round
    if (arcade.clock.grace && r && r.kind === "play" && r.state.phase !== "done" && r.secondsLeft > 15) {
      hurry(r.state, 15)
      hud.shout("Last rush!", performance.now(), "gold", 1600)
    }
  })
  arcade.on("pause", () => {
    controls.release()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    const r = round
    if (r && !r.banked && r.kind === "play" && r.state.phase === "done") finish()
    if (r && !r.banked) {
      r.banked = true
      seam.endRound(0)
    }
    seam.endRound(0)
    seam.timeUp()
    closeMenu()
    controls.release()
    sound.hush()
    if (r) r.frozen = true
    showEnd()
    draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  if (stress) {
    beginStress()
    return
  }
  showHome()

  void (async () => {
    if ((await seam.load()) && screen === "home") showHome()
  })().catch((error: unknown) => console.error("[wobblejam] could not load the save", error))
}

/** The test pilot: walks to the nearest jelly, bonks whoever is close. For the layout check and the play-through. */
function pilotInput(r: Round): Input {
  const s = r.state
  const me = s.cs[r.child]
  if (!me) return { x: 0, y: 0, charge: false }
  let best = Number.POSITIVE_INFINITY
  let tx = -me.x
  let ty = -me.y
  for (const p of s.ps) {
    if (p.wash > 0 || p.z > 0.5) continue
    const d = Math.hypot(p.x - me.x, p.y - me.y)
    if (d < best) {
      best = d
      tx = p.x - me.x
      ty = p.y - me.y
    }
  }
  const near = s.cs.find((c) => c.id !== me.id && c.out === 0 && !c.gone && c.stack.length > 2 && Math.hypot(c.x - me.x, c.y - me.y) < 2.2)
  if (near) {
    tx = near.x - me.x
    ty = near.y - me.y
  }
  const l = Math.hypot(tx, ty) || 1
  return { x: tx / l, y: ty / l, charge: near !== undefined && s.tick % 40 < 30 }
}
