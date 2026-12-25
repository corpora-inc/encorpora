// Wobblejam: the screens, and the kit's events wired to them.
//
// Home (Play, Pick, Rivals, Wardrobe) → a round → its results → the next.
// A splash with a good tower, or a knock-out of Splash Out, may offer a
// second chance for a problem, with the round frozen; every third results
// card may offer a crate. The save, rounds, offers and the shop live in
// `seam.ts`, tested against a fake Arcade; this file draws them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { ARENA_AFTER, duelsOpen, isFriend, LATER, trickOpen, arenaOpen, beatsToRank, BOOK_SIZE, bookStamps, MODE_AFTER, modeOpen, PERK_AFTER, perkOpen, RIVAL_AFTER, rankOf, rivalsMet, TROPHIES, type News, hasTrophy } from "../career.ts"
import { cupPlan, pennants } from "../cup.ts"
import { goalText } from "../goals.ts"
import { buildLineup, type Choice, dailyPlan, dayKey } from "../lineup.ts"
import { DUEL_ARENA, suggest } from "../tour.ts"
import { FRIEND_ORDER, type FriendId, type ModeId } from "../save.ts"
import { ARENA_ORDER, type ArenaId, ARENAS } from "../sim/arenas.ts"
import { type CastId, RIVAL_ORDER, RIVALS } from "../sim/cast.ts"
import { aloneOn, hurry, type Input, PERKS, type Perk, type RoundConfig, revive, score, worth } from "../sim/sim.ts"
import { bitCount, findItem, type Item, nearness, type Shelf } from "../wardrobe.ts"
import { COATS, drawCritter, drawTopper, drawTower, type Look, paintPortrait, restPose } from "./art.ts"
import { h } from "./dom.ts"
import { CardGuard } from "./guard.ts"
import { holdRound, readHeld } from "./held.ts"
import { Hud } from "./hud.ts"
import { arenaIcon, canvasFor, drawCrate, drawPennant, heart, modeIcon, paintItem, perkIcon, trophyIcon } from "./icons.ts"
import { Controls } from "./input.ts"
import { friendLine, resultLine, words } from "./lines.ts"
import { attractLineup, type Resume, Round, type RoundHooks, stressLineup } from "./play.ts"
import { type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { type Moment, stage } from "./stage.ts"
import { moodOf, Sound } from "./sound.ts"
import { MODE_NAMES, MODIFIER_NAMES, PERK_LINES, PERK_NAMES, TRICK_LINES } from "./theme.ts"
import type { Frame } from "./view.ts"

type Screen = "home" | "pick" | "book" | "wardrobe" | "play" | "results" | "revive" | "moment" | "end"

const SHELF_TABS: readonly (readonly [Shelf, string])[] = [
  ["coat", "Coats"],
  ["tray", "Trays"],
  ["topper", "Tops"],
]

/** One of each shelf, in a line of news. */
const WEAR: Record<Shelf, string> = { coat: "coat", tray: "tray", topper: "top" }

const MODE_LINES: Record<string, string> = {
  scramble: "Tallest tower wins",
  buddies: "Two buddies on your team",
  boss: "Beat Big Wob's tower",
  splash: "Last one on wins",
  daily: "Today's challenge",
  duel: "One rival, face to face",
  cup: "Round after round, no end",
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
/** Seconds of play between two keepings of the round under way. */
const HOLD_EVERY_S = 15
/** News shown at once on the results card; the rest follows. */
const NEWS_AT_ONCE = 2
const NEWS_MS = 2400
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
  /** Hand the child a tower that wins. */
  win?: () => void
  /** Give each critter in turn this many jellies, standing apart: how towers compare. */
  towers?: (counts: readonly number[]) => void
  /** Where the child's own number is drawn (and after the bell the winners'), for the layout check: no call may cover it. */
  badges?: () => readonly { left: number; top: number; right: number; bottom: number }[]
  /** Where the child's "You" is drawn in the count-in. */
  label?: () => { left: number; top: number; right: number; bottom: number } | null
  /** Say the longest call there is, now, and hold it. */
  shout?: () => void
  /** Cards answer at once, and every line is the longest of its pile: the layout check measures at its own pace. */
  still?: () => void
}

/** On a card: every jelly's worth the same height. */
const evenly = (each: number) => (score: number) => score * each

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

  const sound = Sound.of(arcade)
  const silent = new Sound(null)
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
  let choice: Choice = suggest(seam.save, dayKey(new Date()))
  let lastChoice: Choice | null = null
  let lastNews: News | null = null
  let lastAnswer: OfferAnswer | null = null
  let bellAt = -1
  let backIn = 0
  let reviveLost = 0
  let reviveGone = false

  const lookOf = (cast: CastId, gold = false): Look =>
    cast === "you"
      ? { cast, coat: seam.wearing("coat"), tray: seam.wearing("tray"), topper: seam.wearing("topper") }
      : { cast, ...(isFriend(seam.save, cast) ? { scarf: COATS[seam.wearing("coat")]?.body ?? "#ffd04a" } : {}), ...(gold ? { gold } : {}) }
  const today = () => dayKey(new Date())
  /** A choice made in Pick or the book: it holds for the visit. Without one, Play tours the whole game. */
  let picked: Choice | null = null
  /** What is new since the child last looked there: a dot on the title's tile. */
  const unseen = new Set<"pick" | "book" | "style">()
  /** A round left part-way, ready to go on. */
  let waiting: ReturnType<typeof readHeld> = null
  let heldAt = 0
  /** Play was tapped before the save was in. */
  let eager: { readonly asked: Choice | null } | null = null
  /** When the title came up. */
  let homeAt = -1000
  /** Sounds and turns of the card on screen, dropped with it. */
  let timers: ReturnType<typeof setTimeout>[] = []
  const later = (ms: number, f: () => void) => {
    timers.push(setTimeout(f, ms))
  }
  /** What moves on the screen that is up (a hero, a podium), drawn each frame. */
  let life: ((time: number) => void) | null = null
  const guard = new CardGuard()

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

  /** On an upright phone the hearts and the goals hang under the strip: numbers stay below them. */
  const hang = (w: number) => (w <= 480 ? 34 : 0)

  /** What stands over the arena in the count-in: the goals' cards, and the bonk button. */
  const setOut = (r: Round) => {
    r.room = asked()
    const b = controls.button.getBoundingClientRect()
    r.button = b.width > 0 ? b : null
  }
  const asked = () => {
    const { top, bottom } = hud.asked()
    return { top: Math.max(0, top - hang(frame.width)), bottom }
  }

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
    frame = { width: w, height: hh, top: inset.top + 58 + hang(w), bottom: inset.bottom + 8, left: inset.left, right: inset.right }
    for (const r of [round, attract]) r?.snap(frame)
    if (round && round.state.phase === "count") setOut(round)
    still = null
    draw()
    // Turned or resized, even while paused under a card: the board fits as many chips as it can.
    if (round && !hud.root.hidden) hud.update(round.state, round.child, round.fraction, performance.now(), round.progress(), round.numbers(), round.badges)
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

  /** Friends, the newest first (Big Wob stomps too much to share a title). */
  const friends = (): CastId[] => FRIEND_ORDER.filter((id) => id !== "wob" && isFriend(seam.save, id)).reverse()

  const showAttract = (arena: ArenaId) => {
    if (round) return
    if (attract && attract.state.cfg.arena === arena) return
    attract = new Round("attract", attractLineup(arena, 77 + ARENA_ORDER.indexOf(arena), friends()), attractLineup(arena, 77, friends()).seats.map((s) => lookOf(s.cast)), quietRoundHooks, silent, calm)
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
    ended: (text) => {
      bellAt = round ? round.time + BELL_S : -1
      bank()
      hud.over(text, performance.now(), lastNews?.goals ?? [])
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

  /** Play: the round left part-way if there is one, else what comes next. */
  function play(next: Choice): void {
    // Tapped before the save is in: the round waits for it, or a child far along would be given the first round again.
    if (!seam.ready) {
      wait(null)
      return
    }
    const held = waiting
    if (held) {
      waiting = null
      begin(held.lineup.choice, held)
    } else begin(next)
  }

  /** The child's own choice: play it, and keep to it for the visit. */
  function choose(c: Choice): void {
    picked = c
    begin(c)
  }

  /** Asked to play before the save is in: it starts when it is. `null`: whatever comes next then. */
  function wait(asked: Choice | null): void {
    eager = { asked }
    screenEl.querySelector(".primary")?.classList.add("waiting")
  }

  /** The save is in: whatever was asked for meanwhile starts now. */
  function startWanted(): void {
    const wanted = eager
    eager = null
    screenEl.querySelector(".waiting")?.classList.remove("waiting")
    if (!wanted || screen === "play" || arcade.over) return
    if (wanted.asked) begin(wanted.asked)
    else play(nextChoice())
  }

  function begin(next: Choice, held: ReturnType<typeof readHeld> = null): void {
    if (arcade.over) return
    if (!seam.ready) {
      wait(next)
      return
    }
    waiting = null
    guard.lower()
    seam.dropOffer()
    if (!held) seam.hold(null)
    closeMenu()
    lastChoice = next
    lastAnswer = null
    const seed = ((Date.now() / 7) | 0) % 1_000_000
    const built = buildLineup(seam.save, next, seed)
    const lineup = held ? held.lineup : testPatch ? { ...built, cfg: { ...built.cfg, ...testPatch } } : built
    testPatch = null
    const looks = lineup.seats.map((s) => lookOf(s.cast, s.golden))
    const resume: Resume | null = held?.resume ?? null
    round = new Round("play", lineup, looks, hooks, sound, calm, resume)
    // The first is kept soon: a page closed early in a round loses little of it.
    heldAt = 5 - HOLD_EVERY_S
    round.fx.budget = effects
    round.snap(frame)
    attract = null
    bellAt = -1
    backIn = 0
    screen = "play"
    still = null
    clearScreen()
    screenEl.hidden = true
    screenEl.removeAttribute("data-modal")
    overlay.hidden = false
    controls.release()
    hud.show(round.state, looks, lineup.goals, lineup.child)
    if (round.state.phase === "count") setOut(round)
    if (resume) {
      hud.alreadyMet(resume.met)
      if (resume.state.phase === "play") {
        // Where it was: a count back in, as after a card.
        round.frozen = true
        backIn = BACK_IN_S
      }
    }
    seam.beginRound()
  }

  /** The card or screen goes, and what was going on in it. */
  function clearScreen(): void {
    for (const t of timers) clearTimeout(t)
    timers = []
    life = null
    screenEl.replaceChildren()
  }

  /** Keep the round under way in the save. */
  function keepRound(): void {
    const r = round
    if (!r || r.kind !== "play" || r.banked || r.state.phase === "done") return
    heldAt = r.time
    seam.hold(holdRound(r))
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
      seam.hold(null)
      seam.endRound(0)
    }
    round = null
    hud.hide()
    overlay.hidden = true
    showHome()
  }

  /** The bell: the round is kept there and then, whatever happens while the child watches who won. */
  function bank(): void {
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
    }, true)
    if (r.lineup.choice.mode === "first") seam.see(SEEN_STEER | SEEN_BONK)
  }

  /** A moment after the bell: the round ends for the host, and its card comes up. */
  function finish(): void {
    const r = round
    if (!r || r.kind !== "play") return
    bank()
    if (!lastNews) return
    seam.endRound(lastNews.score)
    if (arcade.over) return
    seam.offerAfterRound()
    for (const o of lastNews.opened) unseen.add(o.kind === "item" ? "style" : o.kind === "rival" ? "book" : o.kind === "later" && !o.id.startsWith("twist") ? "book" : "pick")
    if (lastNews.trophies.length > 0 || lastNews.friend) unseen.add("book")
    choice = nextChoice()
    overlay.hidden = true
    hud.hide()
    showResults()
  }
  test.finish = () => {
    if (round) round.frozen = false
    const r = round
    if (!r || r.state.phase === "done") return
    hurry(r.state, 0.02)
  }

  test.win = () => {
    const me = round?.state.cs[round.child]
    if (me) me.stack = Array.from({ length: 80 }, (_, i) => i % 6)
  }

  test.towers = (counts) => {
    if (!round) return
    round.frozen = true
    for (const [i, c] of round.state.cs.entries()) {
      c.stack = Array.from({ length: counts[i] ?? 0 }, (_, j) => (j * 5 + c.id) % 6)
      Object.assign(c, { x: ((i % 3) - 1) * 2.6, y: Math.floor(i / 3) * 3, vx: 0, vy: 0, lx: 0, ly: 0 })
    }
  }

  test.badges = () => round?.badges ?? []
  test.label = () => round?.renderer.label ?? null
  test.shout = () => {
    hud.root.classList.add("held")
    hud.goalMet(0, performance.now(), 60_000)
    hud.shout(words.longestCall(), performance.now(), "gold", 60_000)
  }

  test.still = () => {
    guard.off = true
    words.longest = true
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

  /** What Play plays next: whatever just opened, once; the child's own pick, if it made one; else the tour. */
  function nextChoice(): Choice {
    const s = suggest(seam.save, today())
    const fresh = lastNews?.opened.some((o) => o.kind === "arena" || o.kind === "mode" || o.kind === "later")
    if (!picked || fresh) return s
    if (picked.mode === "duel" && isFriend(seam.save, picked.rival ?? "")) {
      picked = null
      return s
    }
    return picked.mode === "daily" ? { ...picked, day: today() } : picked
  }

  // ─── A second chance: a problem at a pause, the round frozen ───────────────

  function onSplashed(lost: number, gone: boolean): void {
    const r = round
    if (!r || r.kind !== "play" || arcade.over || r.lineup.choice.mode === "first") return
    if (r.state.phase !== "play") return
    if (!gone && lost < 5) return
    if (!seam.canRevive()) return
    keepRound()
    r.frozen = true
    reviveLost = lost
    reviveGone = gone
    controls.release()
    guard.raise()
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
        // The way on that costs nothing is first, and the main one.
        h("button", { class: "primary", on: () => goOn() }, h("span", { text: "Go on" })),
        offer
          ? markOffer(
              h(
                "button",
                { class: "offer", on: () => void takeRevive() },
                h("span", { class: "offer-icon", attrs: { "aria-hidden": "true" } }),
                h("span", { text: reviveGone ? "Hop back in" : "Keep your tower" }),
              ),
            )
          : null,
      ),
    )
    setScreen("revive", card)
  }

  async function takeRevive(): Promise<void> {
    const answer = await seam.ask("revive")
    const r = round
    if (answer?.outcome === "correct" && r) {
      // True before the card says so: whatever comes next, the tower is back, and kept.
      revive(r.state, r.child)
      heldAt = r.time
      seam.hold(holdRound(r))
    }
    if (arcade.over) return
    if (!answer) {
      goOn()
      return
    }
    if (answer.outcome === "declined" || answer.outcome === "unavailable") {
      showRevive()
      return
    }
    showMoment(answer, goOn)
  }

  /** Back into the frozen round: a short count. */
  function goOn(): void {
    const r = round
    if (!r || arcade.over) return
    screen = "play"
    still = null
    clearScreen()
    screenEl.hidden = true
    screenEl.removeAttribute("data-modal")
    overlay.hidden = false
    hud.root.hidden = false
    if (arcade.clock.grace) rushIn(r)
    backIn = BACK_IN_S
    controls.release()
  }

  /** The host's time is up and the round has its grace: it ends soon, with a call. */
  function rushIn(r: Round): void {
    if (r.state.phase === "done" || r.secondsLeft <= 12) return
    hurry(r.state, 12)
    hud.shout("Last rush!", performance.now(), "gold", 1600)
  }

  // ─── After a problem ───────────────────────────────────────────────────────

  /** What a problem's answer meant, in Wobblejam's own way: a second, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const { kind, outcome } = answer
    const good = outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    const word = !good ? words.draw("notYet") : kind === "revive" ? words.draw(reviveGone ? "backIn" : "saved") : answer.gift ? words.draw("gift") : `+${answer.stars}`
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

  /** The tower a second chance gave back. */
  const savedTower = (): readonly number[] => round?.state.cs[round.child]?.stack ?? []

  function paintMoment(g: CanvasRenderingContext2D, kind: "chest" | "revive", good: boolean, gift: Item | null): void {
    const w = 130
    const hh = 110
    if (kind === "revive") {
      const look = lookOf("you")
      if (good) {
        // Up with the tower, every jelly of it, sparkling.
        const tray = drawCritter(g, look, { ...restPose(0.5), mood: "proud" }, w / 2, hh - 4, 19)
        if (!reviveGone) drawTower(g, savedTower(), tray.trayX, tray.trayY, 27, evenly(Math.min(8.5, (hh - 60) / Math.max(1, savedTower().reduce((n, k) => n + worth(k), 0)))))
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
    const same = screen === next
    // A screen drawn again keeps the focus where it was (a chip, a rival, a coat).
    const was = same && screenEl.contains(document.activeElement) ? keyOf(document.activeElement) : null
    screen = next
    still = null
    clearScreen()
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    // A second chance and a problem's answer are laid over the frozen round: they take every touch.
    screenEl.toggleAttribute("data-modal", next === "revive" || next === "moment")
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    const back = was === null ? undefined : [...screenEl.querySelectorAll("button")].find((b) => keyOf(b) === was && !b.disabled)
    ;(back ?? screenEl.querySelector<HTMLButtonElement>("button.primary") ?? screenEl.querySelector<HTMLButtonElement>("button.close-x"))?.focus({ preventScroll: true })
    draw()
  }
  /** A control by what it is called, without what it counts. */
  const keyOf = (el: Element | null) => (el ? (el.getAttribute("data-key") ?? el.getAttribute("aria-label") ?? el.textContent ?? "") : "")

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const starBadge = () => h("div", { class: "badge", label: "Stars" }, h("span", { class: "star-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: format(seam.save.stars) }))
  const trophyBadge = () =>
    h("div", { class: "badge", label: "Trophies" }, h("span", { class: "cup-mark", attrs: { "aria-hidden": "true" } }), h("span", { text: format(bitCount(seam.save.trophies)) }))
  const closeX = (on: () => void) => h("button", { class: "close-x", label: "Close", on })

  const choiceLabel = (c: Choice) =>
    c.mode === "first" ? "First round" : c.mode === "daily" ? "Today's challenge" : c.mode === "duel" ? `Duel with ${nameOf(c.rival ?? "gobbo")}` : c.mode === "cup" ? `Jam Cup · round ${format(seam.save.cup + 1)}` : `${ARENAS[c.arena].name} · ${MODE_NAMES[c.mode]}`
  const nameOf = (id: string) => RIVALS[id as Exclude<CastId, "you">]?.name ?? ""

  function showHome(): void {
    round = null
    if (screen !== "home") homeAt = performance.now()
    waiting = readHeld(seam.save.held)
    if (!waiting) seam.hold(null)
    choice = nextChoice()
    showAttract(choice.mode === "daily" ? dailyPlan(dayKey(new Date())).arena : choice.arena)
    const first = seam.save.rounds === 0
    const start = h("button", { class: "primary play", on: () => play(choice) }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: waiting ? "Keep playing" : "Play" }))
    const dot = (where: "pick" | "book" | "style") => (unseen.has(where) ? h("span", { class: "dot", attrs: { "aria-hidden": "true" } }) : null)
    const row = pennants(seam.save) > 0 ? pennantRow() : null
    setScreen(
      "home",
      h("div", { class: "home-top" }, first ? null : starBadge(), first ? null : trophyBadge()),
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Wobblejam" } }, ...[..."Wobblejam"].map((ch, i) => h("span", { class: "logo-letter", text: ch, attrs: { style: `--i:${i}` } }))),
      row,
      h("div", { class: "home-play" }, start, first ? null : h("div", { class: "home-next", text: choiceLabel(waiting ? waiting.lineup.choice : choice) })),
      first
        ? null
        : h(
            "div",
            { class: "home-row" },
            h("button", { class: "tile pick-tile", label: "Pick", on: () => showPick() }, modeIcon("scramble", 30), h("span", { class: "tile-text", text: "Pick" }), dot("pick")),
            h("button", { class: "tile book-tile", label: "Rivals", on: () => showBook() }, rivalFace("bonko", 30), h("span", { class: "tile-text", text: "Rivals" }), dot("book")),
            h("button", { class: "tile style-tile", label: "Wardrobe", on: () => showWardrobe() }, wardrobeFace(30), h("span", { class: "tile-text", text: "Style" }), dot("style")),
          ),
    )
  }

  /** The newest pennants from the Jam Cup, on a line over the title's field. */
  function pennantRow(): HTMLElement {
    const n = pennants(seam.save)
    const shown = Math.min(7, n)
    const w = shown * 32 + 12
    const { c, g } = canvasFor(46, w)
    if (g) {
      g.strokeStyle = "rgba(255,255,255,0.9)"
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(2, 4)
      g.lineTo(w - 2, 4)
      g.stroke()
      for (let i = 0; i < shown; i++) drawPennant(g, n - shown + i + 1, 22 + i * 32, 4, 26)
    }
    return h("div", { class: "pennants", attrs: { role: "img", "aria-label": `${n} pennants` } }, c)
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
    unseen.delete("pick")
    if (choice.mode === "first" || choice.mode === "duel") choice = { mode: "scramble", arena: "green", perk: (save.perk as Perk) ?? null }
    const daily = choice.mode === "daily" ? dailyPlan(today()) : null
    const cup = choice.mode === "cup" ? cupPlan(save.cup + 1) : null
    const arena = daily?.arena ?? cup?.arena ?? choice.arena
    showAttract(arena)
    const pickMode = (m: ModeId) => {
      sound.click()
      let a = choice.arena
      if (m === "splash" && ARENAS[a].edge === "wall") a = arenaOpen(save, "clouds") ? "clouds" : "pond"
      choice = { ...choice, mode: m, arena: a, ...(m === "daily" ? { day: today() } : {}) }
      showPick()
    }
    const modes = (["scramble", "buddies", "boss", "splash", "daily", "cup"] as ModeId[]).map((m) => {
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
      const open = arenaOpen(save, a) && (!(daily ?? cup) || a === arena) && !(choice.mode === "splash" && ARENAS[a].edge === "wall")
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
          row(ARENAS[arena].name, daily ? (MODIFIER_NAMES[daily.modifier] ?? "") : cup ? `Round ${format(cup.rung)}${cup.modifiers[0] ? ` · ${MODIFIER_NAMES[cup.modifiers[0]]}` : ""}` : ARENA_LINES[arena], arenas),
          row(perk ? (PERK_NAMES[perk] ?? "") : "Power", perk ? (PERK_LINES[perk] ?? "") : "Pick one", perks),
        ),
        h("button", { class: "primary go", on: () => choose(choice) }, h("span", { text: "Go!" })),
      ),
    )
  }

  // ─── The rivals book and the trophies ──────────────────────────────────────

  let bookTab: "rivals" | "trophies" = "rivals"
  let bookPick = -1

  function showBook(): void {
    showAttract("green")
    unseen.delete("book")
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
      // Big Wob has the last page: no stamps, but it can be a friend.
      const metWob = (save.modes["boss"]?.r ?? 0) > 0
      grid.append(
        h(
          "button",
          {
            class: `rival${metWob ? "" : " unknown"}${bookPick === RIVAL_ORDER.length ? " on" : ""}`,
            label: metWob ? "Big Wob" : "Not met yet: the giant",
            on: () => {
              sound.click()
              bookPick = RIVAL_ORDER.length
              showBook()
            },
          },
          rivalFace("wob", 40, "happy", metWob),
          h("span", { class: "rival-name", text: metWob ? "Big Wob" : "?" }),
        ),
      )
      const pick = RIVAL_ORDER[bookPick]
      const duelOn = (id: FriendId) =>
        duelsOpen(save).includes(id)
          ? h("button", { class: "secondary duel", label: `Duel with ${nameOf(id)}`, on: () => choose({ mode: "duel", arena: DUEL_ARENA[id], perk: (save.perk as Perk) ?? null, rival: id }) }, modeIcon("duel", 28), h("span", { text: "Duel" }))
          : null
      if (bookPick === RIVAL_ORDER.length) {
        caption = metWob
          ? h("div", { class: "book-caption" }, h("strong", { text: "Big Wob" }), h("span", { text: isFriend(save, "wob") ? "Your friend, and still a giant." : RIVALS.wob.line }), duelOn("wob"))
          : h("div", { class: "book-caption" }, h("strong", { text: "?" }), h("span", { text: "Someone very big" }))
      } else if (pick && met.includes(pick)) {
        const rec = save.rivals[pick]
        const toNext = beatsToRank(save, pick)
        caption = h(
          "div",
          { class: "book-caption" },
          h("strong", { text: RIVALS[pick].name }),
          h("span", { text: trickOpen(save, pick) ? (TRICK_LINES[pick] ?? RIVALS[pick].line) : RIVALS[pick].line }),
          h("span", { class: "small", text: `Beaten ${format(rec?.beats ?? 0)}${toNext > 0 ? ` · ${toNext} to rank ${rankOf(save, pick) + 1}` : ""}${isFriend(save, pick) ? " · your friend" : ""}` }),
          duelOn(pick as FriendId),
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

  /** What earns an item: how many, of what, and its mark. */
  const earnOf = (item: Item): { n: number; mark: string; what: string } | null => {
    const e = item.earn
    if (!e) return null
    if ("stars" in e) return { n: e.stars, mark: "star-mark", what: "stars" }
    if ("wins" in e) return { n: e.wins, mark: "medal-mark", what: "wins" }
    if ("friends" in e) return { n: e.friends, mark: "heart-mark", what: e.friends === 1 ? "friend" : "friends" }
    if ("pennants" in e) return { n: e.pennants, mark: "flag-mark", what: e.pennants === 1 ? "pennant" : "pennants" }
    return { n: e.trophies, mark: "cup-mark", what: "trophies" }
  }
  const earnText = (item: Item) => format(earnOf(item)?.n ?? 0)
  const earnIcon = (item: Item) => earnOf(item)?.mark ?? ""
  const earnLabel = (item: Item) => {
    const e = earnOf(item)
    return e ? `${format(e.n)} ${e.what}` : ""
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
    // Friends' scarves follow the coat: the title is drawn anew.
    attract = null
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
    unseen.delete("style")
    const items = seam.shop(shelf)
    const wearing = seam.wearing(shelf)
    const hero = canvasFor(150, 120)
    // A tower on the tray, to show tray and top together; the critter breathes and sways.
    const paintHero = (time: number) => {
      const g = hero.g
      if (!g) return
      g.clearRect(0, 0, 120, 150)
      const t = calm() ? 0.2 : time
      const tray = drawCritter(g, lookOf("you"), { ...restPose(t), mood: "proud", squash: Math.sin(t * 2.2) * 0.03 }, 60, 146, 26)
      const top = drawTower(g, [0, 3, 4], tray.trayX, tray.trayY, 37, evenly(12), Math.sin(t * 2.2) * 3)
      drawTopper(g, seam.wearing("topper"), tray.trayX + Math.sin(t * 2.2) * 3, tray.trayY - top + 2, 37, t)
    }
    paintHero(0.2)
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
    life = paintHero
  }

  // ─── Results ───────────────────────────────────────────────────────────────

  type NewsItem = { readonly icon: HTMLElement; readonly text: string }

  /** Everything new from the round, in order of delight, each with its picture. */
  function newsOf(news: News): NewsItem[] {
    const mark = (cls: string, text?: string) => h("span", { class: cls, ...(text ? { text } : {}) })
    const out: NewsItem[] = []
    const gift = lastAnswer?.gift ?? null
    const itemPicture = (shelf: string, id: string) => {
      const { c, g } = canvasFor(26)
      if (g) paintItem(g, shelf, id, lookOf("you"), 13, 13, 10)
      return c
    }
    if (gift) out.push({ icon: itemPicture(gift.shelf, gift.id), text: `New ${WEAR[gift.shelf]}: ${gift.name}` })
    else if (lastAnswer?.stars) out.push({ icon: mark("star-mark"), text: `+${lastAnswer.stars}` })
    if (news.tied) out.push({ icon: mark("star-mark"), text: "A star for the tie!" })
    if (news.pennant > 0) {
      const { c, g } = canvasFor(26)
      if (g) drawPennant(g, news.pennant, 13, 1, 17)
      out.push({ icon: c, text: "A new pennant!" })
    }
    for (const o of news.opened) {
      if (o.kind === "arena") out.push({ icon: arenaIcon(o.id as ArenaId, 34, 24), text: `New: ${ARENAS[o.id as ArenaId].name}` })
      else if (o.kind === "mode") out.push({ icon: modeIcon(o.id, 26), text: `New: ${MODE_NAMES[o.id as ModeId]}` })
      else if (o.kind === "rival") out.push({ icon: rivalFace(o.id as CastId, 26), text: `${nameOf(o.id)} joins!` })
      else if (o.kind === "perk") out.push({ icon: perkIcon(o.id as Perk, 26), text: `New power: ${PERK_NAMES[o.id as Perk]}` })
      else if (o.kind === "item") {
        const [shelf, id] = o.id.split(":") as [Shelf, string]
        out.push({ icon: itemPicture(shelf, id), text: `New ${WEAR[shelf]}: ${findItem(shelf, id)?.name ?? ""}` })
      } else {
        const [what, id = ""] = [o.id.slice(0, o.id.indexOf("-")), o.id.slice(o.id.indexOf("-") + 1)]
        if (what === "trick") out.push({ icon: rivalFace(id as CastId, 26), text: `${nameOf(id)} learned a trick!` })
        else if (what === "duel") out.push({ icon: rivalFace(id as CastId, 26), text: `${nameOf(id)} wants a duel!` })
        else if (what === "golden") {
          const c = document.createElement("canvas")
          c.style.width = c.style.height = "26px"
          paintPortrait(c, { cast: id as CastId, gold: true }, 26)
          out.push({ icon: c, text: `Golden ${nameOf(id)}!` })
        } else out.push({ icon: mark("new-mark", "!"), text: `Next: ${LATER.find((l) => l.id === o.id)?.name ?? ""}` })
      }
    }
    for (const id of news.trophies) {
      const i = TROPHIES.findIndex((t) => t.id === id)
      out.push({ icon: trophyIcon(i, true, 26), text: TROPHIES[i]?.name ?? "" })
    }
    if (news.stamps.length === 1) out.push({ icon: mark(`stamp ${news.stamps[0]?.gold ? "gold" : "on"}`), text: `${nameOf(news.stamps[0]?.rival ?? "")} beaten here` })
    else if (news.stamps.length > 1) out.push({ icon: mark(`stamp ${news.stamps.some((s) => s.gold) ? "gold" : "on"}`), text: `${news.stamps.length} new stamps` })
    for (const k of news.ranks) out.push({ icon: rivalFace(k.rival, 26), text: `${nameOf(k.rival)} got smarter` })
    return out
  }

  /** The news, two at a time: the rest follow by themselves, and a tap brings them sooner. */
  function newsBox(items: readonly NewsItem[]): HTMLElement | null {
    if (items.length === 0) return null
    const line = (i: NewsItem) => h("span", { class: "news" }, i.icon, h("span", { text: i.text }))
    if (items.length <= NEWS_AT_ONCE) return h("div", { class: "news-box" }, ...items.map(line))
    const pages = Math.ceil(items.length / NEWS_AT_ONCE)
    let page = 0
    let since = 0
    const lines = h("span", { class: "news-lines" })
    const dots = h("span", { class: "news-dots" }, ...Array.from({ length: pages }, () => h("span", { class: "news-dot" })))
    const show = (n: number) => {
      page = n % pages
      since = 0
      lines.replaceChildren(...items.slice(page * NEWS_AT_ONCE, page * NEWS_AT_ONCE + NEWS_AT_ONCE).map(line))
      for (const [i, d] of [...dots.children].entries()) d.classList.toggle("on", i === page)
    }
    show(0)
    const box = h("button", { class: "news-box more", label: "More news", on: () => show(page + 1) }, lines, dots)
    const turn = () => {
      if (!arcade.paused) since += 300
      if (since >= NEWS_MS) show(page + 1)
      later(300, turn)
    }
    // Once the card is up (setScreen drops what the last one had going).
    queueMicrotask(turn)
    return box
  }

  /** Who stood tallest: the child in the middle with its tower, the best two beside it, alive. A duel won: the two friends. */
  function podium(news: News, r: Round): { el: HTMLElement; paint: (t: number) => void } {
    const W = 232
    const H = 92
    const { c, g } = canvasFor(H, W)
    c.className = "podium"
    const s = r.state
    const me = s.cs[r.child]
    const others = [...s.cs].filter((x) => x.id !== r.child && x.team !== me?.team).sort((a, b) => score(b) - score(a))
    // Everybody the same size, and a tower as high as its score: the tallest is the one that had the round.
    const SIZE = 16
    const jelly = (H - SIZE * 3.1) / Math.max(8, ...s.cs.map(score))
    const paint = (time: number) => {
      if (!g) return
      const t = calm() ? 0.4 : time
      g.clearRect(0, 0, W, H)
      const stand = (cast: CastId, look: Look, x: number, size: number, stack: readonly number[], mood: "proud" | "happy" | "oof", hop: number) => {
        const y = H - 3 - (calm() ? 0 : Math.abs(Math.sin(t * 5 + x)) * hop)
        const big = cast === "wob" ? 1.25 : 1
        const tray = drawCritter(g, look, { ...restPose(t + x), mood, blink: (t + x * 0.1) % 3.1 < 0.12 }, x, y, size * big)
        drawTower(g, stack, tray.trayX, tray.trayY, size * 1.35, evenly(news.friend ? 6 : jelly), Math.sin(t * 2.6 + x) * 3)
      }
      if (news.friend) {
        const sway = calm() ? 0 : Math.sin(t * 3) * 3
        stand("you", lookOf("you"), W / 2 - 27 + sway, 21, [0, 3], "proud", 5)
        stand(news.friend, lookOf(news.friend), W / 2 + 27 + sway, 21, [4, 1], "proud", 5)
        heart(g, W / 2, 16 + (calm() ? 0 : Math.sin(t * 4) * 2), 9)
        return
      }
      for (const [i, o] of others.slice(0, 2).entries()) stand(o.cast, r.looks[o.id] as Look, W / 2 + (i === 0 ? 74 : -74), SIZE, o.stack, news.won ? "happy" : i === 0 ? "proud" : "happy", news.won ? 0 : i === 0 ? 3 : 0)
      stand("you", lookOf("you"), W / 2, SIZE, me?.stack ?? [], news.won ? "proud" : "happy", news.won ? 6 : 0)
    }
    paint(0.4)
    return { el: c, paint }
  }

  let title = ""

  function showResults(refresh = false): void {
    const news = lastNews
    const r = round
    if (!news || !r) return
    const mode = r.lineup.choice.mode
    const said = resultLine(news, r.state.cfg.mode, aloneOn(r.state, r.child))
    if (!refresh || title === "") title = said.friend ? friendLine(said.friend) : words.draw(said.pile ?? "lost")
    const goals = h(
      "div",
      { class: "goals" },
      ...r.goals.map((g, i) =>
        h("div", { class: `goal${news.goals[i] ? " met" : ""}${refresh ? " still" : ""}`, attrs: { style: `--i:${i}` } }, h("span", { class: "goal-star" }), h("span", { class: "goal-text", text: goalText(g, r.state.cfg.arena) })),
      ),
    )
    const crate = seam.crateOpen
    const me = r.state.cs[r.child]
    // What the child did well: the tallest tower, pins, bonks. Never a bare 0.
    const st = me?.st
    const did: string[] = []
    if (mode === "cup") did.push(`Cup round ${format(news.won ? seam.save.cup : seam.save.cup + 1)}`)
    if (st) {
      if (st.best > news.score) did.push(`Tallest ${format(st.best)}`)
      if (st.pins > 0) did.push(st.pins === 1 ? "1 pin" : `${format(st.pins)} pins`)
      if (st.bonks > 0) did.push(st.bonks === 1 ? "Bopped once" : `Bopped ${format(st.bonks)} times`)
      if (did.length === 0 && st.grabs > 0) did.push(st.grabs === 1 ? "1 jelly grabbed" : `${format(st.grabs)} jellies grabbed`)
    }
    // In Buddies the teams' towers decide; in Splash Out, no tower does.
    const rules = r.state.cfg.mode
    const ownShown = rules === "buddies" ? news.mine : news.score
    if (rules === "buddies" && news.score > 0) did.unshift(`Your tower ${format(news.score)}${news.dailyBest ? ", best today!" : news.bestScore ? ", best!" : ""}`)
    const foes = r.state.cs.filter((c) => c.id !== r.child && c.team !== me?.team && (rules !== "boss" || c.boss)).sort((a, b) => score(b) - score(a))
    const versus =
      rules === "splash" || !foes[0]
        ? null
        : h("span", { class: "versus", label: `${nameOf(foes[0].cast)} ${format(news.rival)}` }, ...foes.slice(0, rules === "buddies" ? 3 : 1).map((c) => rivalFace(c.cast, rules === "buddies" ? 22 : 28)), h("span", { text: format(news.rival) }))
    const stage = podium(news, r)
    const again = lastChoice
    // The same again is one tap, when Play would go somewhere else (a cup or a duel comes back by itself).
    const canRepeat = again !== null && !["first", "daily", "cup", "duel"].includes(again.mode) && (again.mode !== choice.mode || again.arena !== choice.arena)
    const card = h(
      "div",
      { class: `card result-card${news.won ? " won" : ""}` },
      h(
        "div",
        { class: "result-main" },
        stage.el,
        h("div", { class: "result-title", text: title }),
        h(
          "div",
          { class: "result-score" },
          said.place ? h("span", { class: "place", text: `${said.place} of ${news.of}` }) : null,
          // The two numbers that decided it, side by side: the child's (or its team's), and the best against it.
          ownShown > 0 ? h("span", { class: "jelly-mark" }) : null,
          ownShown > 0 ? h("span", { text: format(ownShown) }) : null,
          versus,
          rules === "buddies" ? null : news.dailyBest ? h("span", { class: "best", text: "Best today!" }) : news.bestScore ? h("span", { class: "best", text: "Best!" }) : null,
        ),
        did.length > 0 ? h("div", { class: "did" }, ...did.slice(0, 2).map((t) => h("span", { class: "did-chip", text: t }))) : null,
        goals,
      ),
      h(
        "div",
        { class: "result-side" },
        newsBox(newsOf(news)),
        h(
          "div",
          { class: "card-actions" },
          h("button", { class: "secondary round", label: "Home", on: () => leaveRound() }, h("span", { class: "home-icon" })),
          mode === "first" ? null : h("button", { class: "secondary round", label: "Pick", on: () => toPick() }, modeIcon("scramble", 28)),
          canRepeat && again ? h("button", { class: "secondary round", label: "Same again", on: () => begin(again) }, h("span", { class: "again-icon" })) : null,
          h("button", { class: "primary next", on: () => begin(choice) }, h("span", { class: "play-icon small" }), h("span", { text: "Play" })),
        ),
        h("div", { class: "result-next", text: choiceLabel(choice) }),
        crate ? markOffer(h("button", { class: "offer", on: () => void takeCrate() }, h("span", { class: "crate-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: "Open the crate" }))) : null,
      ),
    )
    if (!refresh) guard.raise()
    setScreen("results", card)
    life = stage.paint
    if (!refresh) {
      news.goals.forEach((met, i) => {
        if (met) later(350 + i * 240, () => sound.star(i))
      })
      if (news.stamps.length > 0) later(1200, () => sound.stamp())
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
    guard.raise()
    setScreen("end", h("div", { class: "card end-card" }, h("div", { class: "card-title", text: "Time’s up!" }), lines.length > 0 ? h("div", { class: "end-rows" }, ...lines) : null, h("div", { class: "end-wave" }, wardrobeFace(64))))
  }

  // ─── The menu inside a round ───────────────────────────────────────────────

  function openMenu(): void {
    if (screen !== "play" || !round || arcade.over || menuOpen || round.kind !== "play" || round.state.phase === "done") return
    menuOpen = true
    controls.release()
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
        hud.goalList(),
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

  const playing = () => screen === "play" && !menuOpen && !arcade.paused && !arcade.over && round !== null && !round.frozen && backIn <= 0 && round.state.phase !== "done"
  const controls = new Controls(canvas, overlay, playing)
  overlay.hidden = true

  // On the title, the whole scene is a Play button.
  canvas.addEventListener("pointerdown", (event) => {
    // The second tap of a double tap on Home is not a tap on the title.
    if (screen !== "home" || arcade.over || (!guard.off && performance.now() - homeAt < 300)) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    play(choice)
  })

  // A press that began in the round never answers a card: heard here first, before any button.
  const swallow = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  window.addEventListener("keydown", (e) => guard.keydown(e.key, e.repeat) && swallow(e), true)
  window.addEventListener("keyup", (e) => guard.keyup(e.key) && swallow(e), true)
  window.addEventListener("blur", () => guard.forget())
  screenEl.addEventListener("click", (e) => e.detail > 0 && guard.press() && swallow(e), true)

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
        play(choice)
      } else if (screen === "results") {
        event.preventDefault()
        begin(choice)
      }
    }
  })

  // ─── The loop ──────────────────────────────────────────────────────────────

  /** The first round, until the child has done each once: a thumb shows where to drag, then the button. */
  const coach = (r: Round) => {
    if (r.lineup.choice.mode !== "first") {
      // Later on, a child who has let half a minute go by without a bonk sees the button pressed again.
      const me = r.state.cs[r.child]
      const late = r.state.cfg.seconds - r.secondsLeft > 30
      const near = me && me.st.bonks === 0 && me.out === 0 && (seam.save.rounds < 20 || seam.save.totals.bonks === 0) && r.state.cs.some((c) => c.team !== me.team && !c.boss && c.out === 0 && c.stack.length >= 3 && Math.hypot(me.x - c.x, me.y - c.y) < 4)
      hud.teach(r.state.phase === "play" && late && near ? "press" : null)
      return
    }
    if (r.state.phase !== "play") {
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

  /** Tell the score where the child is. */
  const setMood = () =>
    sound.mood(
      moodOf({ screen, busy: seam.busy, menu: menuOpen, tension: round && screen === "play" ? round.tension() : "calm", ending: lastNews?.friend ? "friend" : lastNews?.won ? "won" : "lost" }),
      scene()?.state.cfg.arena ?? "green",
    )
  // The loop stops while a problem is up, so the calm is asked for first.
  seam.beforeAsk = setMood

  arcade.loop((dt) => {
    const now = performance.now()
    const r = round
    if (screen === "play" && r) {
      if (backIn > 0 && !menuOpen) {
        backIn -= dt
        const n = Math.ceil(backIn / (BACK_IN_S / 3))
        hud.showCount(backIn > 0 ? String(Math.max(1, n)) : "")
        if (backIn <= 0) {
          r.frozen = false
        }
      }
      if (!menuOpen) r.update(dt, read)
      const charge = r.childCharge()
      controls.showCharge(charge.t, charge.cooling)
      hud.update(r.state, r.child, r.fraction, now, r.progress(), r.numbers(), r.badges)
      coach(r)
      setMood()
      if (r.time - heldAt > HOLD_EVERY_S) keepRound()
      if (bellAt > 0 && r.time >= bellAt) {
        bellAt = -1
        finish()
      }
    } else if (attract && screen === "home") {
      attract.update(dt, () => ({ x: 0, y: 0, charge: false }))
    }
    if (screen !== "play") {
      life?.(now / 1000)
      setMood()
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
    if (!arcade.clock.grace || !r || r.kind !== "play" || r.banked) return
    // A menu or an offer left open would spend the grace: they close, and the round goes on to its bell.
    if (menuOpen) closeMenu()
    if (screen === "revive" && !seam.busy) goOn()
    if (screen === "play" && r.secondsLeft > 15) {
      hurry(r.state, 15)
      hud.shout("Last rush!", performance.now(), "gold", 1600)
    }
  })
  arcade.on("pause", () => {
    controls.release()
    keepRound()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    const r = round
    if (r && r.kind === "play" && r.state.phase === "done") finish()
    if (r && !r.banked) {
      // Cut off part-way: the round is kept for next time, and counts for what the child has now.
      keepRound()
      r.banked = true
      const me = r.state.cs[r.child]
      seam.endRound(me ? score(me) : 0)
    }
    seam.endRound(0)
    seam.timeUp()
    closeMenu()
    controls.release()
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
    startWanted()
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
