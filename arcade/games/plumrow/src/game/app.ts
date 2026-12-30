// Plumrow: the screens, and the kit's events wired to them.
//
// Title → a game against the next animal → its card → the next. The save,
// rounds, offers and the shop live in `seam.ts`, a game's turns and thinking
// in `match.ts`, both tested without a page; the trellis in play is `play.ts`.
// This file draws the screens round them. Play is timed by `arcade.loop`
// alone, so all of it stops when the host pauses.

import type { Arcade } from "../../../../kit/src/index.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { ANIMALS, type Animal, type AnimalId, animalOf, Thinker } from "../core/animals.ts"
import { CLASSIC, DROP, DROP_WILD, kindOf, moveOf, Position, type Side } from "../core/board.ts"
import { factsOf, JARS } from "../core/jars.ts"
import { CHILDREN } from "../core/players.ts"
import { dailyMaker, makerFor, PACK, type Puzzle, type PuzzleMaker, puzzlePosition } from "../core/puzzles.ts"
import { Rng } from "../core/rng.ts"
import { rulesFor, TWISTS, type TwistId, twistOf } from "../core/twists.ts"
import { ALL_BLOSSOMS, ALL_RIBBONS, BASKET, basketOpen, beaten, blossoms, GOLD_LID, jarsFilled, met, nextAnimal, nextPuzzle, type Resume, ribbons, RUN_OPENS, runOpen, type StartChoice, today, twistOpen, WON, WON_ALONE, WON_SECOND } from "../save.ts"
import { type Big, bigButton, easeOf, nextUp, type Plan } from "../tour.ts"
import { type EarnKind, type Item, nearness, SHELVES, type Shelf } from "../wardrobe.ts"
import { drawAnimal, drawUnmet, type Mood, type Pose, STILL } from "./critters.ts"
import { h, icon } from "./dom.ts"
import { drawFruit, fruitSet } from "./fruit.ts"
import { ic, type IconName, paintIcon, paintJar, setIconFruit } from "./icons.ts"
import type { Insets } from "./layout.ts"
import { HINTS, type Shown } from "./hints.ts"
import { falls } from "./keys.ts"
import { greenShows, marksOf } from "./marks.ts"
import { Match, PuzzleMatch } from "./match.ts"
import { type Looks, PlayView } from "./play.ts"
import { orchardLook, paintOrchard } from "./scenery.ts"
import { roundRect } from "./shapes.ts"
import { LANTERN_EVERY, type News, type OfferAnswer, runStep, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"
import { danceOf, lossOf, LOST_TITLES, SHARED_TITLES, SOLVED_TITLES, type Tale, taleOf, Titles, WON_TITLES } from "./tale.ts"
import { Toasts } from "./toast.ts"
import { drawBack, drawFront, trellisLook } from "./trellis.ts"
import { Gate, Turning } from "./turning.ts"
import { drawWay } from "./way.ts"
import { type Moment, Words } from "./words.ts"

type Screen = "home" | "path" | "puzzles" | "jars" | "looks" | "play" | "result" | "moment" | "end"

/** How the last game or puzzle ended, for its card. */
type Ending =
  | { kind: "game"; result: "won" | "lost" | "shared"; news: News; answer: OfferAnswer | null; title: string; /** What the big button does. */ big: Big }
  | { kind: "puzzle"; news: News; answer: OfferAnswer | null; title: string }

/** Seconds a problem's answer shows before play goes on (a tap skips it). */
const MOMENT = 1.3
const SEEN_TEACH = 1
/** Told, and not told otherwise since, that the green ladybirds have flown. */
const SEEN_GREEN = 2

export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

export function startPlumrow(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Plumrow", attrs: { role: "img" } })
  const hudEl = h("div", { class: "hud", attrs: { hidden: "" } })
  const bubbleEl = h("div", { class: "bubble", attrs: { "aria-live": "polite" } })
  const signEl = h("div", { class: "sign", attrs: { hidden: "" } })
  const screenEl = h("div", { class: "screen" })
  const sheetEl = h("div", { class: "sheet", attrs: { hidden: "", "data-modal": "" } })
  const toastEl = h("div", { class: "toast", attrs: { "aria-live": "polite" } })
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("plumrow needs a 2D canvas")

  const sound = Sound.of(arcade)
  const seam = new Seam(arcade)
  const words = new Words()
  const titles = new Titles()
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const stress = arcade.settings.stress
  const dark = () => arcade.settings.scheme === "dark"
  const ink = () => (dark() ? "#fff0dc" : "#43264f")

  let screen: Screen = "home"
  let match: Match | null = null
  let puzzle: { m: PuzzleMatch; index: number; day: string | null; who: AnimalId } | null = null
  let ending: Ending | null = null
  /** Seconds until the card, once a game is decided. */
  let toCard = -1
  let quality = 1
  let sheetOpen: (() => void) | null = null
  let daily: { date: string; puzzle: Puzzle } | null = null
  let extra: { index: number; puzzle: Puzzle } | null = null
  let making: { maker: PuzzleMaker; got: (p: Puzzle) => void } | null = null
  let shelf: Shelf = "fruit"
  let basketTab = 0
  let jarShown = -1
  /** What the animal card last chose. */
  let twistChosen: TwistId = "classic"
  /** Play is leading, and not a choice in the menus: the big button goes on leading. */
  let touring = false

  const looks = (): Looks => ({
    fruit: fruitSet(seam.wearing("fruit")),
    trellis: trellisLook(seam.wearing("trellis")),
    orchard: orchardLook(seam.wearing("orchard")),
    dark: dark(),
    lanterns: seam.save.lanterns,
  })

  root.replaceChildren(canvas, hudEl, bubbleEl, signEl, screenEl, sheetEl, toastEl)
  const view = new PlayView(canvas, context, sound, { drop: (move) => onDrop(move) }, looks)

  // ─── A screen turned under a finger ────────────────────────────────────────

  const turning = new Turning()
  /** Shut until the save has been read. */
  const gate = new Gate((waiting) => root.classList.toggle("waiting", waiting))
  // First of all listeners: what falls here reaches neither the trellis nor a button.
  const fall = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  let fell = false
  window.addEventListener("pointerdown", (event) => {
    fell = turning.press(event.clientX, event.clientY, performance.now(), event.target instanceof Element && event.target.closest(".offer") !== null)
    if (fell) fall(event)
  }, { capture: true })
  window.addEventListener("click", (event) => {
    // The click of a press that fell. Keys and scripts click with no count.
    if (fell && event.detail > 0) fall(event)
  }, { capture: true })
  window.addEventListener("keydown", (event) => {
    const press = event.key === "Enter" || event.key === " "
    if (falls(event.key, event.repeat) || (press && turning.key(performance.now(), event.repeat, document.activeElement?.closest(".offer") !== null && document.activeElement !== null))) fall(event)
  }, { capture: true })

  // ─── Size ──────────────────────────────────────────────────────────────────

  const insets = (): Insets => {
    const test = (globalThis as { plumrowInsets?: Insets }).plumrowInsets
    if (!test) return arcade.settings.safeArea
    const s = document.documentElement.style
    for (const side of ["top", "right", "bottom", "left"] as const) s.setProperty(`--arcade-safe-${side}`, `${test[side]}px`)
    return test
  }

  const arrange = () => {
    const l = view.layout
    const s = root.style
    const set = (name: string, v: number) => s.setProperty(name, `${Math.round(v * 10) / 10}px`)
    set("--hx", l.hud.x)
    set("--hy", l.hud.y)
    set("--hw", l.hud.w)
    set("--hh", l.hud.h)
    set("--ux", l.bubble.x)
    set("--uy", l.bubble.y)
    set("--uw", l.bubble.w)
    set("--uh", l.bubble.h)
    set("--ax", l.animal.x)
    set("--by", l.board.y)
    set("--above", l.animal.y - l.animal.r * 1.9)
    root.classList.toggle("wide", l.wide)
    root.classList.toggle("tail-down", l.bubble.tail === "down")
    if (l.card) {
      set("--cx", l.card.x)
      set("--cy", l.card.y)
    }
  }

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const dpr = Math.max(0.75, Math.min(2, window.devicePixelRatio || 1) * quality)
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    view.resize(w, hh, dpr, insets())
    arrange()
    if (cardUp()) refreshCard(true)
    else placeCard(false)
    view.draw()
  }

  // A slow device draws fewer pixels, then fewer petals.
  let lastFrame = 0
  let frameTime = 1 / 60
  let slowFor = 0
  const govern = (now: number) => {
    const gap = lastFrame > 0 ? (now - lastFrame) / 1000 : 0
    lastFrame = now
    if (gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    slowFor = frameTime > 1 / 48 ? slowFor + gap : 0
    if (slowFor < 0.9) return
    slowFor = 0
    frameTime = 1 / 60
    if (quality > 0.5) {
      quality -= 0.25
      resize()
    } else {
      view.fx.budget = Math.max(0.3, view.fx.budget - 0.25)
      view.richness = Math.max(0.3, view.richness - 0.25)
    }
  }

  // ─── Talking ───────────────────────────────────────────────────────────────

  let bubbleLeft = 0
  let quiet = 0
  const say = (who: AnimalId, moment: Moment, tale: Tale | null = null) => {
    const line = words.say(who, moment, match?.pos.rules.n, tale)
    if (match) signEl.hidden = true
    bubbleEl.textContent = line
    bubbleEl.classList.add("on")
    bubbleLeft = 1.5 + line.length * 0.055
    quiet = 0
    view.talk(Math.min(1.8, 0.35 + line.length * 0.035))
    sound.speak(who, line)
  }
  const hush = () => {
    bubbleLeft = 0
    bubbleEl.classList.remove("on")
  }

  const chatter = new Rng(Date.now() >>> 0)
  const MOODS: Partial<Record<Moment, readonly [Mood, number]>> = {
    ready: ["oh", 1.3],
    two: ["worry", 2.4],
    blocked: ["oh", 1.4],
    stopped: ["sly", 1.6],
    near: ["happy", 1.8],
    pull: ["oh", 1.2],
    dew: ["oh", 1.4],
    undo: ["laugh", 1],
    wait: ["calm", 1],
  }
  /** How often each thing is remarked on aloud; the face always answers. */
  const OFTEN: Partial<Record<Moment, number>> = { two: 0.9, blocked: 0.6, stopped: 0.5, near: 0.5, ready: 0.35, pull: 0.4, dew: 0.8 }
  const react = (moment: Moment | null) => {
    if (!moment || !match || match.over) return
    const mood = MOODS[moment]
    if (mood) view.feel(mood[0], mood[1])
    // Not two remarks on top of each other.
    if (bubbleLeft < 0.6 && chatter.next() < (OFTEN[moment] ?? 1)) say(match.start.who, moment)
  }

  // ─── The title's own game ──────────────────────────────────────────────────

  let demo: { pos: Position; clock: number; seed: number; thinker: Thinker | null; rest: number } | null = null
  const now = () => ({ day: today(), daily: daily?.date === today() })
  const plan = (): Plan => nextUp(seam.save, now())
  /** Who a plan is with: the title shows them. */
  const whoOf = (p: Plan): AnimalId => {
    if (p.kind === "game") return p.who
    if (p.kind === "run") return runStep(seam.save, seam.save.run.lost ? 0 : seam.save.run.at, seam.save.run.seed).who
    return p.kind === "puzzle" ? (ANIMALS[p.index % 9] as Animal).id : daily ? dayAnimal(daily.puzzle) : nextAnimal(seam.save)
  }
  const dayAnimal = (p: Puzzle): AnimalId => (ANIMALS[new Rng(p.key + p.moves.length).int(9) % 9] as Animal).id
  const showDemo = () => {
    const seed = (Date.now() % 100_000) + 7
    demo = { pos: new Position(CLASSIC), clock: 0.7, seed, thinker: null, rest: 0 }
    // A few drops in already, so the title is never an empty frame.
    const rng = new Rng(seed)
    for (let i = 0; i < 7; i++) demo.pos.play(moveOf(1 + rng.int(5), DROP))
    view.interactive = false
    view.show(demo.pos, 0, seam.save.resume?.who ?? whoOf(plan()), { purpose: "home" })
    view.holder = null
    arrange()
  }
  const tickDemo = (dt: number) => {
    if (!demo) return
    if (demo.pos.result !== -1) {
      demo.rest += dt
      if (demo.rest > 4) showDemo()
      return
    }
    demo.clock -= dt
    demo.thinker ??= new Thinker(demo.pos, demo.pos.turn === 0 ? CHILDREN.middle : (ANIMALS[3] as Animal), demo.seed)
    demo.thinker.step(300)
    view.holder = demo.pos.turn === 0 ? "mine" : "theirs"
    if (demo.thinker.done) {
      view.watch(demo.thinker.looking)
      if (demo.pos.turn === 0) view.steer(demo.thinker.looking)
    }
    if (demo.clock > 0 || !demo.thinker.done) return
    const { move } = demo.thinker
    const by = demo.pos.turn === 0 ? "mine" : "theirs"
    demo.pos.play(move)
    view.played(demo.pos, move, by)
    demo.thinker = null
    demo.clock = 1.15
    if (demo.pos.result !== -1) view.finished(demo.pos)
  }

  // ─── Beginning a game ──────────────────────────────────────────────────────

  const toPlay = () => {
    closeSheet()
    turning.turned(performance.now())
    seam.dropOffer()
    demo = null
    ending = null
    toCard = -1
    screen = "play"
    screenEl.replaceChildren()
    screenEl.hidden = true
    hush()
    view.hand = "mine"
    sound.setState("calm")
  }

  const fresh = () => 1 + Math.floor(Math.random() * 0x3fffffff)

  type How = { readonly again?: boolean; readonly bare?: boolean | undefined; readonly second?: boolean | undefined }
  const startGame = (who: AnimalId, twist: TwistId, { again = false, bare = false, second = false }: How = {}) => {
    if (arcade.over) return
    const tally = seam.save.animals[who]
    const { start } = seam.save
    const side: Side = start === "you" ? 0 : start === "them" || second ? 1 : (((tally.w + tally.l + tally.s) % 2) as Side)
    begin(new Match({ mode: "game", who, twist, seed: fresh(), side, ease: easeOf(seam.save, who, touring), ...(bare ? { bare: true } : {}) }), again ? "again" : "hello")
  }

  const begin = (m: Match, greeting: Moment | null) => {
    toPlay()
    match = m
    puzzle = null
    signEl.hidden = true
    if (m.helpful && seam.save.ladybirds) m.helped = true
    view.show(m.pos, m.side, m.start.who, { purpose: "play", pour: m.pos.moves.length > 0 || m.pos.rules.cones.length > 0 })
    view.interactive = true
    buildHud()
    arrange()
    turn()
    if (m.start.mode === "game" && !seam.seen(SEEN_TEACH) && m.pos.moves.length === 0 && m.mine) view.teach = 3
    if (m.helpful && seam.save.ladybirds && greenShows(seam.save) === seam.seen(SEEN_GREEN)) {
      // Gone, or back again for a child who has been losing: said once each time.
      const gone = !greenShows(seam.save)
      toast(gone ? "The green ladybirds have flown" : "The green ladybirds are back", 3.4, true)
      if (gone) seam.see(SEEN_GREEN)
      else seam.unsee(SEEN_GREEN)
    }
    seam.beginRound()
    // Any game but the plain one says first what makes a row in it; the greeting can wait. So does one with no help.
    if (m.start.twist !== "classic" || !m.helpful) showRule(m)
    else if (greeting) say(m.start.who, greeting)
  }

  /** As many fruit as make a row, in one row. */
  const goalPips = (n: number, size: number) => h("div", { class: "pips goal-row", label: `${n} in a row` }, ...Array.from({ length: n }, () => icon(size, (g, s) => drawFruit(g, looks().fruit, "mine", s / 2, s * 0.54, s * 0.96), "pip")))

  /** What this game is, before the first drop: its name, what is different, and as many fruit as make a row. */
  const showRule = (m: Match) => {
    const { n, pop, wild, cones } = m.pos.rules
    const parts: readonly IconName[] = [...(cones.length > 0 ? ["cones" as const] : []), ...(pop ? ["pull" as const] : []), ...(wild ? ["wild" as const] : []), ...(m.helpful ? [] : ["alone" as const])]
    signEl.classList.remove("no")
    signEl.replaceChildren(
      h("div", { class: "sign-name", text: m.start.mode === "run" ? "Harvest run" : m.start.bare ? "No help" : (twistOf(m.start.twist)?.name ?? "") }),
      h("div", { class: "sign-ask", text: n === 5 ? "Make five" : "Make four" }),
      goalPips(n, 20),
      ...(parts.length > 0 ? [h("div", { class: "sign-marks" }, ...parts.map((name) => ic(name, 22)))] : []),
    )
    signEl.hidden = false
  }

  const startRun = () => {
    if (arcade.over || !runOpen(seam.save)) return
    const kept = seam.save.resume?.mode === "run" ? seam.save.resume : seam.save.held
    if (kept) {
      resume(kept)
      return
    }
    // Lost, and left with its card still up: that run is over.
    if (seam.save.run.lost) seam.endRun()
    if (seam.save.run.seed === 0) seam.startRun(fresh())
    const { at, seed } = seam.save.run
    const step = runStep(seam.save, at, seed)
    begin(new Match({ mode: "run", ...step, seed: (seed + at) % 0x7fffffff, side: (at % 2) as Side }), "hello")
  }

  function resume(r: Resume): void {
    begin(new Match(r), "back")
  }

  const go = (p: Plan) => {
    touring = true
    if (p.kind === "game") startGame(p.who, p.twist, p)
    else if (p.kind === "run") startRun()
    else if (p.kind === "daily" && daily) {
      seam.tryPuzzle(null, daily.date)
      startPuzzle(daily.puzzle, 0, daily.date)
    } else if (p.kind === "puzzle" && (p.index < PACK.length || extra?.index === p.index)) {
      seam.tryPuzzle(p.index, today())
      openPuzzle(p.index)
    }
    // Past the pack the next one is still being found: it is waited for in the orchard.
    else leave(() => showPuzzles(5))
  }

  const playNext = () => {
    if (arcade.over) return
    const r = seam.save.resume
    if (r) {
      touring = true
      resume(r)
    } else go(plan())
  }
  /** Chosen in a menu: the big button stays with what was chosen. */
  const chosen = (what: () => void) => () => {
    touring = false
    what()
  }
  /** Where a plan leads, in a picture and a word. */
  const planWord = (p: Plan): { icon: IconName | null; who: AnimalId | null; text: string; sub: string } => {
    if (p.kind === "puzzle") return { icon: "puzzle", who: null, text: "A puzzle", sub: "a puzzle" }
    if (p.kind === "daily") return { icon: "today", who: null, text: "Today", sub: "today's puzzle" }
    if (p.kind === "run") return { icon: "run", who: null, text: "Harvest", sub: "a harvest run" }
    const name = animalOf(p.who)?.name ?? ""
    const way = p.twist === "classic" ? null : (twistOf(p.twist)?.name ?? null)
    return { icon: p.twist !== "classic" ? p.twist : p.bare ? "alone" : null, who: p.who, text: name, sub: p.bare ? `with ${name}, no help` : way ? `${way}, with ${name}` : `with ${name}` }
  }

  // ─── Puzzles ───────────────────────────────────────────────────────────────

  const startPuzzle = (p: Puzzle, index: number, day: string | null) => {
    if (arcade.over) return
    toPlay()
    match = null
    const who = day ? dayAnimal(p) : (ANIMALS[index % 9] as Animal).id
    puzzle = { m: new PuzzleMatch(p), index, day, who }
    view.show(puzzle.m.pos, puzzle.m.side, who, { purpose: "play", pour: true })
    view.interactive = true
    view.holder = "mine"
    buildHud()
    arrange()
    refreshSign()
    signEl.hidden = false
    seam.beginRound()
  }

  const openPuzzle = (index: number) => {
    if (index < PACK.length) startPuzzle(PACK[index] as Puzzle, index, null)
    else if (extra?.index === index) startPuzzle(extra.puzzle, index, null)
  }

  /** Find the puzzle past the pack that comes next, a little each frame. */
  const findExtra = () => {
    const index = PACK.length + seam.save.more
    if (extra?.index === index || making) return
    making = {
      maker: makerFor(seam.save.more),
      got: (p) => {
        extra = { index, puzzle: p }
        if (screen === "puzzles") showPuzzles()
      },
    }
  }
  const findDaily = () => {
    const date = today()
    if (daily?.date === date || making) return
    making = {
      maker: dailyMaker(date),
      got: (p) => {
        daily = { date, puzzle: p }
        const tile = screenEl.querySelector<HTMLButtonElement>(".today-tile")
        if (!tile) return
        tile.disabled = false
        if (seam.save.daily.date !== date) tile.append(h("span", { class: "tile-dot", attrs: { "aria-hidden": "true" } }))
      },
    }
  }

  const askText = (p: Puzzle) => (p.kind === "save" ? "Only one drop saves you" : p.n === 1 ? "Win with one drop" : `Win in ${p.n} drops`)

  const fruitPip = (kind: "mine" | "theirs", size: number, spent = false) => icon(size, (g, s) => {
    g.globalAlpha = spent ? 0.28 : 1
    drawFruit(g, looks().fruit, kind, s / 2, s * 0.54, s * 0.96)
  }, "pip")
  /** What a puzzle asks, without words: so many of yours, or three of theirs with yours in the way. */
  const asked = (p: Puzzle, size: number): HTMLElement[] => (p.kind === "save" ? (["theirs", "theirs", "theirs", "mine"] as const) : Array.from({ length: p.n }, () => "mine" as const)).map((kind) => fruitPip(kind, size))

  const refreshSign = (wrong = false) => {
    if (!puzzle) return
    const { m, day, index } = puzzle
    const total = m.puzzle.kind === "save" ? 1 : m.puzzle.n
    const used = total - m.left
    signEl.replaceChildren(
      h("div", { class: "sign-name", text: day ? "Today's puzzle" : `Puzzle ${format(index + 1)}` }),
      h("div", { class: "sign-ask", text: askText(m.puzzle) }),
      h("div", { class: "pips", label: `${m.left} left` }, ...(m.puzzle.kind === "save" ? asked(m.puzzle, 20) : Array.from({ length: total }, (_, i) => fruitPip("mine", 20, i < used)))),
    )
    signEl.classList.toggle("no", wrong)
  }

  // ─── Turns ─────────────────────────────────────────────────────────────────

  const marks = () => {
    const m = match
    view.marks = m?.mine && m.helpful && seam.save.ladybirds ? marksOf(m.pos, m.side, greenShows(seam.save)) : []
  }

  /** Set the trellis for whoever is next. */
  const turn = () => {
    const m = match
    if (!m) return
    view.holder = m.over ? null : m.mine ? "mine" : "theirs"
    view.thinking = m.theirs
    if (!m.over) {
      const { mine, foes } = m.threats()
      sound.setState(foes > 0 ? "danger" : mine > 0 ? "rising" : "calm")
    }
    marks()
    refreshHud()
    const { save } = seam
    sound.going(m.pos.moves.length / (m.pos.w * m.pos.h), m.start.mode === "run" ? Math.min(1, save.run.at / 5) : 0)
  }

  function onDrop(move: number): boolean {
    if (screen !== "play" || arcade.over || sheetOpen) return false
    if (puzzle) return puzzleDrop(move)
    const m = match
    if (!m) return false
    const before = m.threats()
    if (!m.play(move)) return false
    if (view.teach >= 0) seam.see(SEEN_TEACH)
    signEl.hidden = true
    view.hand = "mine"
    view.played(m.pos, move, "mine")
    const moment = m.remark(m.side, move, before)
    view.whenLanded(() => react(moment))
    after(m)
    return true
  }

  const after = (m: Match) => {
    if (m.over) {
      decided(m)
      return
    }
    seam.keepResume(m.resume())
    turn()
  }

  function puzzleDrop(move: number): boolean {
    const p = puzzle
    if (!p) return false
    const step = p.m.play(move)
    if (!step) return false
    view.played(p.m.pos, move, "mine")
    view.holder = null
    const asks = p.m.puzzle.kind === "save" ? 1 : p.m.puzzle.n
    sound.going(p.m.pos.moves.length / (p.m.pos.w * p.m.pos.h), 1 - p.m.left / asks)
    if (step === "wrong") {
      view.whenLanded(() => view.feel("sly", 1.1))
      refreshSign(true)
    } else {
      refreshSign()
      if (step === "solved") {
        view.finished(p.m.pos)
        view.whenLanded(() => {
          view.feel("oh", 2.5)
          if (p.m.puzzle.kind === "save") sound.win()
        })
        const { tries } = p.m
        const news = p.day ? seam.finishDaily(p.day, tries) : seam.finishPuzzle(p.index, p.m.puzzle.kind, tries)
        seam.offerAfter()
        const { kind, n } = p.m.puzzle
        ending = { kind: "puzzle", news, answer: null, title: titles.pick(SOLVED_TITLES, { kind, n, tries, shown: p.m.shown }) }
        toCard = p.m.puzzle.kind === "save" ? 0.8 : 1.4
        roomForToast()
      } else view.whenLanded(() => view.feel("worry", 1.2))
    }
    refreshHud()
    return true
  }

  /** The game is over: keep it at once, show it a while, then the card. */
  const decided = (m: Match) => {
    const { who, twist, mode } = m.start
    const { pos, side } = m
    const facts = factsOf(pos, side, { who, twist, helped: m.helped, winsOver: seam.save.animals[who].w + (pos.result === side ? 1 : 0) })
    const news = seam.finishGame(facts, mode)
    // The next animal's card opens on the twist just won.
    if (news.twist) twistChosen = news.twist
    const result = facts.won ? "won" : facts.shared ? "shared" : "lost"
    const tale = taleOf(pos, side, { who, twist, helped: m.helped })
    const title = titles.pick(result === "won" ? WON_TITLES : result === "shared" ? SHARED_TITLES : LOST_TITLES, tale).replaceAll("~", m.animal.name)
    const big = bigButton({ result, mode, who, twist, backHelps: m.backHelps(), touring, opened: news.twist, met: news.met }, seam.save, now())
    ending = { kind: "game", result, news, answer: null, title, big }
    if (result !== "lost") seam.offerAfter()
    view.finished(pos, result === "lost" ? lossOf(tale) : danceOf(tale))
    view.thinking = false
    // Nobody cheers before the fruit is down.
    view.whenLanded(() => {
      view.feel(result === "won" ? (who === "hoolow" || who === "bristlenub" ? "oh" : "laugh") : "happy", 6)
      if (result === "shared") sound.shared()
      say(who, result === "won" ? "lost" : result === "lost" ? "won" : "shared", tale)
    })
    toCard = result === "shared" ? 1.1 : 1.6
    roomForToast()
    refreshHud()
  }

  const leave = (to: () => void) => {
    seam.dropOffer()
    closeSheet()
    if (match && !match.over) seam.keepGame(match)
    if (match?.start.mode === "run" && match.over && ending?.kind === "game" && ending.result === "lost") seam.endRun()
    seam.endRound(0)
    match = null
    puzzle = null
    ending = null
    toCard = -1
    view.release()
    view.interactive = false
    hush()
    to()
  }

  // ─── The buttons in play ───────────────────────────────────────────────────

  let undoBtn: HTMLButtonElement | null = null
  let hintBtn: HTMLButtonElement | null = null
  let dewBtn: HTMLButtonElement | null = null
  let clockEl: HTMLElement | null = null

  /** How far a run has come: a full basket for each animal passed, and one waiting for this one. */
  const baskets = (at: number) => {
    const many = at > 5
    return h("div", { class: "baskets", label: `${format(at)} passed` }, many ? h("span", { text: format(at) }) : null, ...Array.from({ length: many ? 1 : at }, () => ic("run", 17)), ic("run", 17, undefined, "icon next-basket"))
  }

  const buildHud = () => {
    const btn = (cls: string, label: string, name: IconName, on: () => void) => h("button", { class: `hud-btn ${cls}`, label, on }, ic(name, 26, ink()))
    const m = match
    undoBtn = m?.helpful ? btn("undo", "Undo", "undo", () => useUndo()) : puzzle ? btn("undo", "Start again", "again", () => puzzleAgain()) : null
    hintBtn = !m || m.helpful ? btn("hint", "Hint", "hint", () => useHint()) : null
    if (m && hintBtn) hintBtn.append(h("span", { class: "hint-left", attrs: { "aria-hidden": "true" } }, ...Array.from({ length: HINTS.most }, () => h("i"))))
    dewBtn = m?.pos.rules.wild ? btn("dew", "Dewdrop", "wild", () => useDew()) : null
    clockEl = arcade.settings.hostClock || arcade.clock.remaining === null ? null : h("div", { class: "clock" }, ic("clock", 16, ink()), h("span", { text: "" }))
    const name = m ? m.animal.name : (animalOf(puzzle?.who ?? "")?.name ?? "")
    const n = m ? m.pos.rules.n : 4
    const rule = m ? (m.start.twist === "classic" ? "Four in a row" : m.start.twist === "mix" ? (n === 5 ? "Five to a row" : "Four to a row") : (twistOf(m.start.twist)?.name ?? "")) : "Puzzle"
    const sub = m?.start.mode === "run" ? "Harvest run" : rule
    const row = h("div", { class: "hud-row" }, m ? goalPips(n, 14) : null, clockEl)
    const parts: (HTMLElement | null)[] = [
      btn("menu", "Menu", "menu", () => openMenu()),
      h("div", { class: "hud-label" }, h("div", { class: "hud-name", text: name }), h("div", { class: "hud-sub", text: sub }), m?.start.mode === "run" ? baskets(seam.save.run.at) : null, row),
      dewBtn,
      undoBtn,
      hintBtn,
    ]
    hudEl.replaceChildren(...parts.filter((e) => e !== null))
    hudEl.hidden = false
    refreshHud()
  }

  // A button pressed with a finger or a mouse lets go of the keys, so Space goes on dropping.
  hudEl.addEventListener("click", (event) => {
    if (event.detail > 0 && document.activeElement instanceof HTMLElement && hudEl.contains(document.activeElement)) document.activeElement.blur()
  })

  const refreshHud = () => {
    if (undoBtn) undoBtn.disabled = match ? !match.canUndo() : !puzzle?.m.mine || puzzle.m.left === (puzzle.m.puzzle.kind === "save" ? 1 : puzzle.m.puzzle.n)
    if (hintBtn) {
      hintBtn.disabled = match ? !match.canHint : !puzzle?.m.mine
      const left = match ? HINTS.most - match.hints.used : 0
      if (match) hintBtn.setAttribute("aria-label", `Hint, ${left} left`)
      for (const [i, dot] of [...hintBtn.querySelectorAll("i")].entries()) dot.className = i < left ? "" : "spent"
    }
    if (dewBtn && match) {
      dewBtn.disabled = !match.mine || match.pos.wilds[match.side] === 0
      dewBtn.classList.toggle("spent", match.pos.wilds[match.side] === 0)
      dewBtn.classList.toggle("on", view.hand === "wild")
      dewBtn.setAttribute("aria-pressed", String(view.hand === "wild"))
    }
    const left = arcade.clock.remaining
    if (clockEl && left !== null) (clockEl.lastElementChild as HTMLElement).textContent = clockText(left)
  }

  function useUndo(): void {
    const m = match
    if (!m || screen !== "play") return
    if (m.undo() === 0) return
    view.hand = "mine"
    view.takenBack(m.pos)
    react("undo")
    seam.keepResume(m.resume())
    turn()
  }
  function puzzleAgain(): void {
    if (!puzzle?.m.mine) return
    puzzle.m.again()
    view.takenBack(puzzle.m.pos)
    refreshSign()
    refreshHud()
  }
  function useHint(): void {
    if (screen !== "play" || match?.start.mode === "run") return
    if (match) {
      if (!match.askHint()) return
      seam.keepGame(match)
      view.feel("think", 0.8)
      refreshHud()
    } else if (puzzle?.m.mine) showHint(puzzle.m.hint())
    else return
    sound.hint()
  }
  const showHint = (hint: Shown) => {
    view.hint = hint.kind === "move" ? { col: hint.move & 15, pop: kindOf(hint.move) === 1 } : null
    view.glow = hint.kind === "look" ? hint : null
  }
  function useDew(): void {
    if (!match?.mine || match.pos.wilds[match.side] === 0) return
    view.hand = view.hand === "wild" ? "mine" : "wild"
    if (view.hand === "wild") sound.dew()
    else sound.click()
    refreshHud()
  }

  // ─── Sheets: the menu, an animal's card ────────────────────────────────────

  let before: Element | null = null
  const openSheet = (card: HTMLElement, onClose: () => void = () => {}) => {
    view.release()
    if (!sheetOpen) turning.turned(performance.now())
    before = document.activeElement
    sheetEl.replaceChildren(card)
    sheetEl.hidden = false
    sheetOpen = onClose
    ;(card.querySelector<HTMLButtonElement>("button.primary") ?? card.querySelector<HTMLButtonElement>("button"))?.focus({ preventScroll: true })
  }
  function closeSheet(): void {
    if (!sheetOpen) return
    const done = sheetOpen
    sheetOpen = null
    turning.turned(performance.now())
    sheetEl.hidden = true
    sheetEl.replaceChildren()
    if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    done()
  }
  sheetEl.addEventListener("click", (event) => {
    if (event.target === sheetEl) closeSheet()
  })

  const closeX = (on: () => void) => h("button", { class: "close-x", label: "Close", on }, ic("close", 22, ink()))

  const birdText = () => (greenShows(seam.save) ? "Ladybirds show where a row is ready" : "Ladybirds warn you of their rows")
  const ladybirdToggle = (on: () => void) => {
    const is = seam.save.ladybirds
    return h("button", { class: `toggle${is ? " on" : ""}`, on, attrs: { "aria-pressed": String(is) } }, ic("ladybird", 26), h("span", { class: "toggle-text", text: birdText() }), h("span", { class: "switch", attrs: { "aria-hidden": "true" } }))
  }
  const flipLadybirds = () => {
    seam.save.ladybirds = !seam.save.ladybirds
    if (seam.save.ladybirds && match?.helpful) match.helped = true
    void seam.store()
    sound.click()
    marks()
  }

  function openMenu(): void {
    if (screen !== "play" || arcade.over || toCard >= 0) return
    const m = match
    const again = () => {
      if (m) {
        // Begun again: this one is put away with nothing won or lost.
        if (m.pos.moves.length > 0) seam.keepResume(null)
        seam.endRound(0)
        if (m.start.mode === "game") startGame(m.start.who, m.start.twist, { again: true, bare: m.start.bare, second: m.side === 1 })
      } else puzzleAgain()
      closeSheet()
    }
    const card = h(
      "div",
      { class: "sheet-card menu" },
      closeX(() => closeSheet()),
      h("button", { class: "primary", on: () => closeSheet() }, ic("play", 22, "#43264f"), h("span", { text: "Keep playing" })),
      m?.start.mode === "run" ? null : h("button", { class: "secondary", on: again }, ic("again", 22, ink()), h("span", { text: "Start again" })),
      h("button", { class: "secondary", on: () => leave(puzzle && !puzzle.day ? () => showPuzzles() : m?.start.mode === "game" ? () => showPath() : () => showHome()) }, ic(puzzle && !puzzle.day ? "puzzle" : m?.start.mode === "game" ? "path" : "home", 22, ink()), h("span", { text: puzzle && !puzzle.day ? "Puzzles" : m?.start.mode === "game" ? "Animals" : "Home" })),
      m?.helpful
        ? ladybirdToggle(() => {
            flipLadybirds()
            openMenu()
          })
        : null,
    )
    openSheet(card)
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  /** A locked thing touched: it shakes, and says what opens it. */
  const locked = (what: string, selector: string) => () => {
    sound.no()
    toast(what, 2.4)
    const el = root.querySelector(selector)
    el?.classList.remove("shut")
    requestAnimationFrame(() => el?.classList.add("shut"))
  }
  const beat = (count: number, name: string) => `${name} opens when ${format(count)} animals are beaten`

  /** Petals that drift behind a menu. */
  const drift = () => h("div", { class: "drift", attrs: { "aria-hidden": "true" } }, ...Array.from({ length: 9 }, () => h("i")))
  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    if (screen !== next) turning.turned(performance.now())
    screen = next
    alive = null
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...(covered() ? [drift()] : []), ...children.filter((c): c is HTMLElement => c !== null))
    faces = faces.filter((f) => f.el.isConnected)
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }
  const menuUp = () => screen === "path" || screen === "puzzles" || screen === "jars" || screen === "looks"
  /** The endless puzzles are picked in the orchard itself, with the next one on the trellis. */
  const endlessUp = () => screen === "puzzles" && basketTab === 5
  let endlessShown = ""
  const covered = () => menuUp() && !endlessUp()

  const menuScreen = () => {
    hudEl.hidden = true
    signEl.hidden = true
    hush()
    demo = null
    view.interactive = false
    sound.setState("shelf")
  }
  const toHome = () => closeX(() => {
    sound.click()
    showHome()
  })

  /** Open, and no animal beaten in it yet: a dot says so. */
  const untried = (id: TwistId) => id !== "classic" && twistOpen(seam.save, id) && seam.save.twists[id] === 0

  function showHome(): void {
    menuScreen()
    const { save } = seam
    showDemo()
    sound.setState("title")
    const r = save.resume
    const ahead = r ? `with ${animalOf(r.who)?.name ?? ""}` : planWord(plan()).sub
    const day = today()
    const done = save.daily.date === day
    const open = runOpen(save)
    const tile = (cls: string, name: IconName, text: string, label: string, on: () => void, options: { lock?: number; off?: boolean; note?: boolean } = {}) =>
      h(
        "button",
        { class: `tile ${cls}${options.lock ? " locked" : ""}`, label, disabled: options.off === true, on: () => gate.when(options.lock ? locked(beat(options.lock, "The harvest run"), `.${cls}`) : on), ...(options.lock ? { attrs: { "aria-disabled": "true" } } : {}) },
        ic(name, 30),
        h("span", { class: "tile-text", text }),
        options.lock ? h("span", { class: "tile-lock", attrs: { "aria-hidden": "true" } }, ic("lock", 12, "#fff"), h("span", { text: `${beaten(save)}/${options.lock}` })) : options.note ? h("span", { class: "tile-dot", attrs: { "aria-hidden": "true" } }) : null,
      )
    setScreen(
      "home",
      h("div", { class: "home-head" }, h("div", { class: "logo", attrs: { role: "img", "aria-label": "Plumrow" } }, logo())),
      h(
        "div",
        { class: "home-foot" },
        h(
          "button",
          { class: "primary play", on: () => gate.when(playNext) },
          ic("play", 26, "#43264f"),
          h("span", { class: "play-text" }, h("span", { class: "play-label", text: r ? "Keep playing" : "Play" }), h("span", { class: "play-sub", text: ahead })),
        ),
        h(
          "div",
          { class: "tiles" },
          tile("path-tile", "path", "Animals", `Animals, ${blossoms(save)} of ${ALL_BLOSSOMS} blossoms`, () => showPath(), { note: TWISTS.some((t) => untried(t.id)) }),
          tile("puzzle-tile", "puzzle", "Puzzles", "Puzzles", () => showPuzzles(Math.min(5, Math.floor(nextPuzzle(save) / BASKET)))),
          tile("today-tile", "today", done ? "Done" : "Today", done ? "Today's puzzle, solved" : "Today's puzzle", () => {
            if (daily?.date === today()) chosen(() => daily && startPuzzle(daily.puzzle, 0, daily.date))()
          }, { off: daily?.date !== day, note: !done && daily?.date === day }),
          tile("run-tile", "run", "Harvest", open ? "Harvest run" : `Harvest run: beat ${RUN_OPENS} animals`, chosen(startRun), open ? {} : { lock: RUN_OPENS }),
          tile("jars-tile", "jars", "Cellar", `Jam cellar, ${jarsFilled(save)} of ${JARS.length} jars`, () => showJars()),
          tile("looks-tile", "looks", "Looks", "Looks", () => showLooks()),
        ),
      ),
    )
  }

  /** The name, with a plum for its o. */
  const logo = () => {
    const plum = icon(64, (g, s) => drawFruit(g, looks().fruit, "mine", s / 2, s * 0.52, s * 0.98), "logo-plum")
    return h("span", { class: "logo-word", attrs: { "aria-hidden": "true" } }, h("span", { class: "logo-part", text: "Plumr" }), plum, h("span", { class: "logo-part", text: "w" }))
  }

  const bar = (title: string, chip: HTMLElement | null) => h("div", { class: "bar" }, h("div", { class: "bar-title", text: title }), chip, toHome())
  const countChip = (name: IconName, text: string, label: string) => h("div", { class: "badge", label }, ic(name, 20, name === "tick" ? ink() : undefined), h("span", { text }))

  /** The faces on the screen now, each of which can be drawn again: one at a time they blink, or yawn. */
  let faces: { readonly el: HTMLCanvasElement; readonly paint: (pose: Partial<Pose>) => void }[] = []
  const face = (id: AnimalId, size: number, known: boolean, mood: Mood = id === "nodkin" ? "sleepy" : "calm") => {
    const draw = (g: CanvasRenderingContext2D, s: number, pose: Partial<Pose>) => {
      g.clearRect(0, 0, s, s)
      g.save()
      roundRect(g, 0, 0, s, s, s * 0.24)
      g.clip()
      if (known) drawAnimal(g, id, s / 2, s * 0.62, s * 0.27, { ...STILL, mood, lookY: 0.1, ...pose })
      else drawUnmet(g, id, s / 2, s * 0.62, s * 0.27, dark() ? "rgba(255, 240, 220, 0.3)" : "rgba(67, 38, 79, 0.28)")
      g.restore()
    }
    const el = icon(size, (g, s) => draw(g, s, {}), "face")
    const g = el.getContext("2d")
    if (known && g) faces.push({ el, paint: (pose) => draw(g, size, pose) })
    return el
  }
  let alive: { readonly paint: (pose: Partial<Pose>) => void; readonly what: "blink" | "yawn" | "glance"; t: number } | null = null
  let nextAlive = 0.8
  /** A menu is no photograph: somebody on it does something. */
  const tickLife = (dt: number) => {
    if (arcade.settings.reducedMotion) return
    if (!alive) {
      nextAlive -= dt
      if (nextAlive > 0) return
      nextAlive = 0.5 + chatter.next() * 1.1
      faces = faces.filter((f) => f.el.isConnected)
      if (faces.length === 0) return
      const roll = chatter.next()
      alive = { paint: chatter.pick(faces).paint, what: roll < 0.5 ? "blink" : roll < 0.75 ? "yawn" : "glance", t: 0 }
    }
    alive.t += dt
    const long = alive.what === "blink" ? 0.24 : 1.3
    const k = Math.min(1, alive.t / long)
    const swell = Math.sin(k * Math.PI)
    if (k >= 1) {
      alive.paint({})
      alive = null
    } else if (alive.what === "blink") alive.paint({ blink: swell })
    else if (alive.what === "yawn") alive.paint({ talk: swell, blink: swell * 0.9 })
    else alive.paint({ lookX: Math.sin(k * Math.PI * 2) * 0.9 })
  }

  const threeBlossoms = (b: number, size = 18) => h("span", { class: "blossoms", label: `${[WON, WON_SECOND, WON_ALONE].filter((x) => b & x).length} of 3 blossoms` }, ...[WON, WON_SECOND, WON_ALONE].map((x) => ic(b & x ? "blossom" : "blossom-off", size, ink())))

  function showPath(): void {
    menuScreen()
    const { save } = seam
    const grid = h("div", { class: "grid animals" })
    for (const [i, a] of ANIMALS.entries()) {
      const known = met(save, i)
      const { b } = save.animals[a.id]
      grid.append(
        h(
          "button",
          { class: `card${known ? "" : " locked"}${b & WON ? " beaten" : ""}`, label: known ? `${a.name} the ${a.kind}` : "Not met yet", ...(known ? {} : { attrs: { "aria-disabled": "true" } }), on: known ? () => openAnimal(a) : locked("Beat the one before to meet this one", `.animals > :nth-child(${i + 1})`) },
          face(a.id, 84, known),
          h("span", { class: "card-name", text: known ? a.name : "?" }),
          known ? threeBlossoms(b) : ic("lock", 18, ink(), "icon card-lock"),
        ),
      )
    }
    setScreen("path", bar("Animals", h("div", { class: "chips" }, countChip("blossom", `${blossoms(save)}/${ALL_BLOSSOMS}`, "Blossoms"), ribbons(save) > 0 ? countChip("ribbon", `${ribbons(save)}/${ALL_RIBBONS}`, "Ribbons") : null)), h("div", { class: "fill" }, grid))
    grid.querySelector<HTMLButtonElement>(`button:nth-child(${ANIMALS.findIndex((a) => a.id === nextAnimal(save)) + 1})`)?.focus({ preventScroll: true })
  }

  function openAnimal(a: Animal): void {
    const { save } = seam
    sound.click()
    if (!twistOpen(save, twistChosen)) twistChosen = "classic"
    const { b, w } = save.animals[a.id]
    const mark = 1 << ANIMALS.indexOf(a)
    const goal = (bit: number, art: IconName, text: string) => h("div", { class: `goal${b & bit ? " got" : ""}` }, h("span", { class: "goal-art" }, ic(art, 26), ic(b & bit ? "blossom" : "blossom-off", 20, ink())), h("span", { text }))
    const about = h("div", { class: "twist-about", text: save.twists[twistChosen] & mark & ~save.alone[twistChosen] && twistChosen !== "classic" ? "Win it with no help for a gold ribbon." : (twistOf(twistChosen)?.about ?? "") })
    const redraw = (focus: string) => {
      openAnimal(a)
      sheetEl.querySelector<HTMLButtonElement>(focus)?.focus({ preventScroll: true })
    }
    const starts: readonly (readonly [StartChoice, IconName, string])[] = [
      ["you", "you", "You start"],
      ["turns", "turns", "Take turns"],
      ["them", "them", `${a.name} starts`],
    ]
    openSheet(
      h(
        "div",
        { class: "sheet-card animal" },
        closeX(() => closeSheet()),
        h(
          "div",
          { class: "animal-main" },
          h("div", { class: "animal-head" }, face(a.id, 96, true, "happy"), h("div", { class: "animal-words" }, h("div", { class: "animal-name", text: a.name }), h("div", { class: "animal-about", text: a.about }), w > 0 ? h("div", { class: "animal-won", text: w === 1 ? "Won once" : `Won ${format(w)} times` }) : null)),
          h("div", { class: "goals" }, goal(WON, "classic", "Win"), goal(WON_SECOND, "first", "They start"), goal(WON_ALONE, "alone", "No help")),
        ),
        h(
          "div",
          { class: "animal-side" },
          h(
            "div",
            { class: "twists" },
            ...TWISTS.map((t) => {
              const open = twistOpen(save, t.id)
              return h(
                "button",
                {
                  class: `twist ${t.id}${t.id === twistChosen ? " on" : ""}`,
                  label: open ? t.name : `${t.name}: beat ${t.opens} animals`,
                  attrs: { "aria-pressed": String(t.id === twistChosen), "aria-disabled": String(!open) },
                  on: () => {
                    if (!open) {
                      locked(beat(t.opens, t.name), `.twist.${t.id}`)()
                      return
                    }
                    twistChosen = t.id
                    redraw(`.twist.${t.id}`)
                  },
                },
                ic(t.id, 32),
                open ? (save.twists[t.id] & mark ? h("span", { class: `twist-won${save.alone[t.id] & mark ? " gold" : ""}`, attrs: { "aria-hidden": "true" } }, ic("tick", 12, "#fff")) : untried(t.id) ? h("span", { class: "tile-dot", attrs: { "aria-hidden": "true" } }) : null) : h("span", { class: "tile-lock", attrs: { "aria-hidden": "true" } }, ic("lock", 11, "#fff"), h("span", { text: String(t.opens) })),
              )
            }),
          ),
          about,
          h(
            "div",
            { class: "options" },
            h(
              "div",
              { class: "seg", attrs: { role: "group", "aria-label": "Who starts" } },
              ...starts.map(([id, name, label]) =>
                h("button", { class: `seg-btn ${id}${save.start === id ? " on" : ""}`, label, attrs: { "aria-pressed": String(save.start === id) }, on: () => {
                  save.start = id
                  void seam.store()
                  redraw(`.seg-btn.${id}`)
                } }, ic(name, 24), h("span", { class: "seg-text", text: id === "you" ? "You" : id === "turns" ? "Turns" : "Them" })),
              ),
            ),
            h("button", { class: `bird${save.ladybirds ? " on" : ""}`, label: birdText(), attrs: { "aria-pressed": String(save.ladybirds) }, on: () => {
              flipLadybirds()
              redraw(".bird")
            } }, ic("ladybird", 26), h("span", { class: "switch", attrs: { "aria-hidden": "true" } })),
          ),
          h("button", { class: "primary go", on: chosen(() => startGame(a.id, twistChosen)) }, ic("play", 22, "#43264f"), h("span", { text: "Play" })),
        ),
      ),
    )
  }

  const BASKET_NAMES = ["First pick", "Ripe", "Deeper", "Tangled", "Top branch", "Endless"]

  function showPuzzles(tab = basketTab): void {
    menuScreen()
    const { save } = seam
    if (!endlessUp() || tab !== 5) endlessShown = ""
    basketTab = tab
    const next = nextPuzzle(save)
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...BASKET_NAMES.map((name, i) => {
        const open = i < 5 ? basketOpen(save, i) : basketOpen(save, 4)
        return h("button", { class: `tab${i === tab ? " on" : ""}`, label: open ? name : `${name}: solve half the one before`, attrs: { role: "tab", "aria-selected": String(i === tab), "aria-disabled": String(!open) }, on: () => {
          if (!open) {
            locked("Solve half the basket before to open this one", `.tabs > :nth-child(${i + 1})`)()
            return
          }
          sound.click()
          showPuzzles(i)
          screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
        } }, open ? h("span", { text: i < 5 ? String(i + 1) : "∞" }) : ic("lock", 16, ink()))
      }),
    )
    let body: HTMLElement
    let count = ""
    if (tab < 5) {
      const from = tab * BASKET
      const list = PACK.slice(from, from + BASKET)
      count = `${[...save.solved.slice(from, from + BASKET)].filter((c) => c === "1").length}/${BASKET}`
      body = h("div", { class: "grid numbers" }, ...list.map((p, i) => {
        const index = from + i
        const got = save.solved[index] === "1"
        return h("button", { class: `number${got ? " got" : ""}${index === next ? " next" : ""}`, label: `Puzzle ${index + 1}: ${askText(p)}${got ? ", solved" : ""}`, on: chosen(() => openPuzzle(index)) }, h("span", { class: "number-n", text: String(index + 1) }), got ? ic("blossom", 16) : h("span", { class: "number-ask" }, ...asked(p, p.kind === "save" ? 11 : 13)))
      }))
    } else {
      findExtra()
      const index = PACK.length + save.more
      count = format(save.more)
      const ready = extra?.index === index
      const lit = save.more % LANTERN_EVERY
      const pips = Array.from({ length: LANTERN_EVERY }, (_, i) => (i === LANTERN_EVERY - 1 ? ic("lantern", 26, undefined, "icon pip-lantern") : h("span", { class: `pip-dot${i < lit ? " lit" : ""}` })))
      body = h(
        "div",
        { class: "result-card pick still" },
        h("div", { class: "result-title", text: `Puzzle ${format(index + 1)}` }),
        h("div", { class: "result-sub", text: ready && extra ? askText(extra.puzzle) : "Shaking the tree…" }),
        h("div", { class: "lantern-row", label: `${lit} of ${LANTERN_EVERY} to the next lantern` }, ...pips),
        h("div", { class: "lantern-why", text: "Every tenth hangs a lantern on your trellis" }),
        h("div", { class: "actions" }, h("button", { class: "primary", disabled: !ready, on: () => openPuzzle(index) }, ic("play", 22, "#43264f"), h("span", { text: "Play" }))),
      )
    }
    setScreen("puzzles", h("div", { class: "bar" }, tabs, toHome()), h("div", { class: "head" }, h("div", { class: "head-name", text: BASKET_NAMES[tab] ?? "" }), countChip("tick", count, "Solved")), tab === 5 ? body : h("div", { class: "fill" }, body))
    screenEl.classList.toggle("open", tab === 5)
    screenEl.querySelector<HTMLButtonElement>(".number.next, .pick .primary")?.focus({ preventScroll: true })
    if (tab !== 5) return
    placeCard(false)
    const index = PACK.length + save.more
    const p = extra?.index === index ? extra.puzzle : null
    if (endlessShown === `${index}:${p !== null}`) return
    endlessShown = `${index}:${p !== null}`
    const pos = p ? puzzlePosition(p) : new Position(CLASSIC)
    view.holder = null
    view.show(pos, pos.turn, (ANIMALS[index % 9] as Animal).id, { purpose: "result", pour: true })
    arrange()
  }

  function showJars(): void {
    menuScreen()
    const { save } = seam
    const jar = jarShown >= 0 ? JARS[jarShown] : null
    const n = jarShown >= 0 ? (save.jars[jarShown] ?? 0) : 0
    const grid = h("div", { class: "grid cellar" }, ...JARS.map((j, i) => {
      const full = (save.jars[i] ?? 0) > 0
      return h("button", { class: `jar${full ? " full" : ""}${i === jarShown ? " on" : ""}`, label: full ? `${j.name}: ${j.how}` : `Empty jar: ${j.how}`, on: () => {
        jarShown = i
        sound.jar(i)
        showJars()
        screenEl.querySelector<HTMLButtonElement>(".jar.on")?.focus({ preventScroll: true })
      } }, icon(64, (g, s) => paintJar(g, s / 2, s * 0.54, s * 0.92, j.jam, full, (save.jars[i] ?? 0) >= GOLD_LID), "jar-art"))
    }))
    setScreen(
      "jars",
      bar("Jam cellar", countChip("jars", `${jarsFilled(save)}/${JARS.length}`, "Jars filled")),
      h("div", { class: "fill" }, grid),
      h("div", { class: "caption", attrs: { "aria-live": "polite" } }, jar ? icon(76, (g, s) => drawWay(g, jar.id, s, looks().fruit, paintIcon), "way-art") : null, h("div", { class: "caption-words" }, h("div", { class: "caption-name", text: jar ? (n > 0 ? jar.name : "An empty jar") : "Every way of winning fills a jar" }), h("div", { class: "caption-how", text: jar ? `${jar.how}${n > 1 ? ` · ${format(n)} times` : ""}` : "Tap one to see how." }))),
    )
  }

  // ─── Looks ─────────────────────────────────────────────────────────────────

  const paintItem = (g: CanvasRenderingContext2D, item: Item, w: number, hh: number) => {
    if (item.shelf === "fruit") {
      const set = fruitSet(item.id)
      const s = Math.min(w * 0.56, hh * 0.9)
      drawFruit(g, set, "mine", w * 0.3, hh * 0.53, s)
      drawFruit(g, set, "theirs", w * 0.71, hh * 0.53, s)
      return
    }
    if (item.shelf === "trellis") {
      const cell = Math.min(w / 3.5, hh / 2.6)
      const x = w / 2 - cell * 1.5
      const y = hh / 2 - cell * 0.95
      const set = fruitSet(seam.wearing("fruit"))
      const look = trellisLook(item.id)
      drawBack(g, look, x, y, 3, 2, cell)
      for (const [c, r, k] of [[0, 1, "mine"], [1, 1, "theirs"], [1, 0, "mine"]] as const) drawFruit(g, set, k, x + (c + 0.5) * cell, y + (r + 0.5) * cell, cell * 0.88)
      drawFront(g, look, x, y, 3, 2, cell)
      return
    }
    g.save()
    roundRect(g, w * 0.03, hh * 0.05, w * 0.94, hh * 0.9, hh * 0.14)
    g.clip()
    g.scale(0.42, 0.42)
    paintOrchard(g, orchardLook(item.id), dark(), w / 0.42, hh / 0.42, (hh / 0.42) * 0.62, (w / 0.42) * 0.76)
    g.restore()
  }

  const EARN: Readonly<Record<EarnKind, readonly [IconName, string]>> = {
    blossoms: ["blossom", "blossoms"],
    jars: ["jars", "jars of jam"],
    puzzles: ["puzzle", "puzzles solved"],
    run: ["run", "in one harvest run"],
    days: ["today", "of today's puzzles"],
    ribbons: ["ribbon", "ribbons"],
  }

  const picture = (item: Item, cls = "look-art") => {
    const c = document.createElement("canvas")
    c.className = cls
    c.width = 264
    c.height = 168
    c.setAttribute("aria-hidden", "true")
    const g = c.getContext("2d")
    if (g) {
      g.scale(2, 2)
      paintItem(g, item, 132, 84)
    }
    return c
  }

  function lookCard(entry: ShopItem, on: boolean): HTMLElement {
    const { item } = entry
    const { earn } = item
    const label = [item.name, entry.have || !earn ? null : `${format(earn.need)} ${EARN[earn.kind][1]}`, entry.price === null ? null : `${format(entry.price)} points`].filter((x) => x !== null).join(", ")
    const parts = [
      picture(item),
      h("span", { class: "look-name", text: item.name }),
      entry.have || !earn ? null : h("span", { class: "earn" }, h("span", { class: "earn-bar", attrs: { style: `--fill:${Math.round(nearness(seam.save, earn) * 100)}%` } }), ic(EARN[earn.kind][0], 16), h("span", { text: format(earn.need) })),
      entry.have || entry.price === null ? null : h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(entry.price) })),
      on ? h("span", { class: "look-on", attrs: { "aria-hidden": "true" } }, ic("tick", 14, "#fff")) : null,
    ]
    const cls = `look${on ? " on" : ""}${entry.have ? "" : " shop"}`
    if (entry.action === null) return h("div", { class: cls, label, attrs: { role: "img" } }, ...parts)
    return h("button", { class: `${cls} ${item.id}`, label, on: () => (entry.action === "wear" ? wear(item) : void buy(item)), attrs: { "aria-pressed": String(on) } }, ...parts)
  }

  const wear = (item: Item) => {
    if (!seam.wear(item.shelf, item.id)) return
    sound.click()
    dress()
    showLooks()
    screenEl.querySelector<HTMLButtonElement>(`.look.${item.id}`)?.focus({ preventScroll: true })
  }
  const dress = () => {
    setIconFruit(looks().fruit)
    sound.setTune(seam.wearing("orchard"))
    view.repaint()
  }
  const buy = async (item: Item) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") sound.gift()
    else if (answer !== null && answer !== "declined") console.warn(`[plumrow] the host did not sell ${item.id} (${answer})`)
    dress()
    if (screen === "looks") showLooks()
    await seam.settled()
    if (screen === "looks") showLooks()
  }

  function showLooks(): void {
    menuScreen()
    const wearing = seam.wearing(shelf)
    const balance = arcade.wallet.balance
    const tabs = h("div", { class: "tabs", attrs: { role: "tablist" } }, ...SHELVES.map((id) => h("button", { class: `tab word${id === shelf ? " on" : ""}`, attrs: { role: "tab", "aria-selected": String(id === shelf) }, on: () => {
      shelf = id
      sound.click()
      showLooks()
      screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
    } }, h("span", { text: id === "fruit" ? "Fruit" : id === "trellis" ? "Trellis" : "Orchard" }))))
    setScreen(
      "looks",
      h("div", { class: "bar" }, tabs, toHome()),
      balance === null ? null : h("div", { class: "head" }, h("div", { class: "badge", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))),
      h("div", { class: "fill" }, h("div", { class: "grid looks-grid" }, ...seam.shop(shelf).map((e) => lookCard(e, e.item.id === wearing)))),
    )
    screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
  }

  // ─── The card after a game or a puzzle ─────────────────────────────────────

  type NewsItem = { readonly art: HTMLElement; readonly text: string }
  const newsOf = (e: Ending): NewsItem[] => {
    const { news, answer } = e
    const list: NewsItem[] = []
    const add = (art: HTMLElement, text: string) => list.push({ art, text })
    const jar = (i: number, gold: boolean) => icon(34, (g, s) => paintJar(g, s / 2, s * 0.54, s * 0.94, JARS[i]?.jam ?? "#c2355b", true, gold))
    if (answer?.gift) add(ic("basket-open", 34), `${answer.gift.name}: yours now`)
    else if (answer?.lantern || news.lantern) add(ic("lantern", 34), "A lantern for your trellis")
    for (const [bit, text] of [[WON, "A blossom for winning"], [WON_SECOND, "A blossom: they started"], [WON_ALONE, "A blossom for no help"]] as const) if (news.blossoms & bit) add(ic("blossom", 32), text)
    if (news.met && news.twist) add(face(news.met, 38, true, "happy"), `${animalOf(news.met)?.name ?? ""} would like to play`)
    if (news.twist) add(ic(news.twist, 34), `New: ${twistOf(news.twist)?.name ?? ""}`)
    if (news.runOpened) add(ic("run", 34), "New: Harvest run")
    for (const item of news.looks) add(ic("looks", 32), `${item.name}: yours now`)
    if (news.goldRibbon && match) add(ic("ribbon-gold", 32), `${match.animal.name}'s gold ribbon: ${twistOf(news.goldRibbon)?.name ?? ""}`)
    else if (news.ribbon && match) add(ic("ribbon", 32), `${match.animal.name}'s ribbon: ${twistOf(news.ribbon)?.name ?? ""}`)
    for (const i of news.gold) add(jar(i, true), `${JARS[i]?.name ?? ""}: a gold lid`)
    for (const i of news.jars) add(jar(i, false), JARS[i]?.name ?? "")
    return list
  }

  /** What was won, as a row of small pictures: each says its name in turn, or when touched. */
  let newsRow: { items: readonly NewsItem[]; buttons: readonly HTMLButtonElement[]; more: HTMLButtonElement; name: HTMLElement; at: number; clock: number; page: number; turn: boolean } | null = null
  const NEWS_TURN = 1.5
  const buildNews = (e: Ending): HTMLElement[] => {
    const items = newsOf(e)
    if (items.length === 0) {
      newsRow = null
      return []
    }
    const name = h("div", { class: "news-name" }, ...items.map((item) => h("span", { text: item.text })))
    const buttons = items.map((item, i) => h("button", { class: "news", label: item.text, on: () => tellNews(i, false) }, item.art))
    const more = h("button", { class: "news more", label: "More", on: () => {
      if (newsRow) tellNews(newsRow.at - (newsRow.at % newsRow.page) + newsRow.page < items.length ? newsRow.at - (newsRow.at % newsRow.page) + newsRow.page : 0, false)
    } })
    newsRow = { items, buttons, more, name, at: 0, clock: 0, page: items.length, turn: true }
    return [h("div", { class: "news-row" }, ...buttons, more), name]
  }
  const tellNews = (at: number, turn: boolean) => {
    const n = newsRow
    if (!n) return
    n.at = at
    n.turn = turn
    n.clock = 0
    for (const [i, el] of [...n.name.children].entries()) el.classList.toggle("on", i === at)
    const from = at - (at % n.page)
    for (const [i, b] of n.buttons.entries()) {
      b.hidden = i < from || i >= from + n.page
      b.classList.toggle("on", i === at)
    }
    n.more.hidden = n.items.length <= n.page
    n.more.textContent = from + n.page < n.items.length ? `+${n.items.length - from - n.page}` : `1-${n.page}`
  }
  /** As many in the row as there is room for. */
  const fitNews = () => {
    const n = newsRow
    const row = n?.name.previousElementSibling
    if (!n || !row) return
    const room = Math.max(3, Math.floor((row.clientWidth + 4) / 48))
    n.page = n.items.length <= room ? n.items.length : room - 1
    tellNews(n.at, n.turn)
  }
  const tickNews = (dt: number) => {
    const n = newsRow
    if (!n?.turn || n.items.length < 2) return
    n.clock += dt
    if (n.clock < NEWS_TURN) return
    // Once round, and it rests on the first.
    const next = (n.at + 1) % n.items.length
    tellNews(next, next !== 0)
  }

  /** The offer on the card now: it changes only when what can be asked does. */
  const offerNow = (e: Ending): "revive" | "chest" | null => (e.kind === "game" && match && e.result === "lost" && !e.news.twist && e.news.looks.length === 0 && seam.canRevive(match.revived) ? "revive" : seam.pending === "chest" && seam.canAsk ? "chest" : null)
  let offerShown: "revive" | "chest" | null = null
  let answerShown: OfferAnswer | null = null

  /** The big button where it leads somewhere new: who with, and at what. */
  const planButton = (p: Plan, before: () => void = () => {}) => {
    const { icon: name, who, text, sub } = planWord(p)
    if (p.kind === "puzzle" && p.index >= PACK.length) findExtra()
    return h("button", { class: `primary meet${who && name ? " by-way" : ""}`, label: `Play ${sub}`, on: () => {
      before()
      go(p)
    } }, name ? ic(name, 28) : null, who ? face(who, 40, true, "happy") : null, h("span", { text }))
  }
  const putGiftOn = (gift: Item) => {
    if (!seam.wear(gift.shelf, gift.id)) return
    sound.gift()
    dress()
    refreshCard(true)
  }

  function buildCard(e: Ending): HTMLElement {
    const m = match
    offerShown = offerNow(e)
    answerShown = e.answer
    const offer = offerShown === "chest" ? markOffer(h("button", { class: "offer basket", on: () => void takeBasket() }, ic("basket-shut", 34), h("span", { text: "Open the basket" }))) : offerShown === "revive" ? markOffer(h("button", { class: "offer second", on: () => void takeSecondChance() }, ic("shake", 28), h("span", { text: "Shake a few back out" }))) : null
    const { gift } = e.answer ?? {}
    // A gift is the child's; whether to wear it is too.
    const putOn = gift && seam.wearing(gift.shelf) !== gift.id ? h("button", { class: "secondary put-on", on: () => putGiftOn(gift) }, ic("looks", 24), h("span", { text: "Put it on" })) : null
    const missed = !offer && e.answer?.outcome === "incorrect" ? h("div", { class: "offer-gone", text: e.answer.kind === "revive" ? "The branch holds tight this time." : "The basket stays shut this time." }) : null
    const button = (cls: string, name: IconName, label: string, on: () => void, text = true) => h("button", { class: `${cls}${text ? "" : " round"}`, label, on }, ic(name, 22, cls === "primary" ? "#43264f" : ink()), text ? h("span", { text: label }) : null)
    const actions: HTMLElement[] = []
    let first: HTMLElement | null = null
    let title = e.title
    let sub = ""
    if (e.kind === "puzzle" && puzzle) {
      const { day, index } = puzzle
      const lead = touring ? plan() : null
      if (day) {
        sub = seam.save.daily.streak > 1 ? `${format(seam.save.daily.streak)} days in a row` : "Another one tomorrow"
        actions.push(button("secondary", "puzzle", "Puzzles", () => leave(() => showPuzzles()), false), ...(lead ? [button("secondary", "home", "Home", () => leave(() => showHome()), false), planButton(lead)] : [button("primary", "home", "Home", () => leave(() => showHome()))]))
      } else {
        const next = nextPuzzle(seam.save) > index ? nextPuzzle(seam.save) : index + 1 < PACK.length && basketOpen(seam.save, Math.floor((index + 1) / BASKET)) ? index + 1 : nextPuzzle(seam.save)
        if (next >= PACK.length) findExtra()
        actions.push(button("secondary", "puzzle", "Puzzles", () => leave(() => showPuzzles(Math.min(5, Math.floor(index / BASKET)))), false), lead ? planButton(lead) : button("primary", "next", "Next", () => (next < PACK.length || extra?.index === next ? openPuzzle(next) : leave(() => showPuzzles(5)))))
      }
    } else if (e.kind === "game" && m) {
      const { who, twist, mode, bare } = m.start
      const { big } = e
      const again = () => startGame(who, twist, { again: true, bare })
      if (mode === "run") {
        const { at, best } = seam.save.run
        const home = button("secondary", "home", "Home", () => leave(() => showHome()), false)
        const newRun = () => {
          seam.endRun()
          startRun()
        }
        if (e.result === "lost") {
          title = at === 0 ? e.title : `${format(at)} in a run`
          sub = `Best ${format(best)}`
          if (typeof big === "object") actions.push(home, button("secondary", "again", "New run", newRun, false), planButton(big, () => seam.endRun()))
          else actions.push(home, button("primary", "again", "New run", newRun))
        } else {
          sub = e.news.best ? `${format(at)} in a run: your best!` : `${format(at)} in a run`
          actions.push(home, button("primary", "next", "Next", () => startRun()))
        }
      } else {
        const { met } = e.news
        const home = button("secondary", "path", "Animals", () => leave(() => showPath()), false)
        // Who would like to play next, unless the big button leads to a new way first: then they are among the pictures.
        const way = typeof big === "object" && big.kind === "game" && big.twist !== "classic" ? twistOf(big.twist)?.name : null
        if (e.news.twist && way) sub = `New: ${way}`
        else if (met) sub = `${animalOf(met)?.name ?? ""} would like to play`
        if (big === "back" && m.canTakeBack()) {
          // The way back is free, and first. A new game stands under it.
          first = button("primary", "undo", "Take it back", () => takeBack())
          first.classList.add("back")
          actions.push(home, button("secondary wide", "again", "Again", again))
        } else if (typeof big === "object") actions.push(home, button("secondary", "again", "Again", again, false), planButton(big))
        else actions.push(home, button("primary", "again", "Again", again))
      }
    }
    return h(
      "div",
      { class: `result-card ${e.kind === "game" ? e.result : "solved"}` },
      h("div", { class: "result-head" }, e.kind === "game" && m ? face(m.start.who, 38, true, e.result === "won" ? "laugh" : "happy") : null, h("div", { class: "result-title", text: title })),
      sub ? h("div", { class: "result-sub", text: sub }) : null,
      ...buildNews(e),
      // A basket is a gift, and stands over the buttons. A second chance is the last thing on the card, and quiet.
      offerShown === "revive" ? null : (offer ?? putOn ?? missed),
      first,
      h("div", { class: "actions" }, ...actions),
      offerShown === "revive" ? offer : null,
    )
  }

  /** The card is in the page, but stays out of sight until the trellis has made room for it. */
  let arriving = false
  const cardUp = () => screen === "result" && ending !== null

  /** Give whatever card is up its place, and the trellis the rest. */
  function placeCard(glide: boolean): void {
    const card = screenEl.querySelector<HTMLElement>(".result-card, .moment-card")
    if (!card || (screen !== "result" && screen !== "moment" && !endlessUp())) return
    let head = 0
    if (endlessUp()) for (const el of screenEl.querySelectorAll(".tabs, .head")) head = Math.max(head, el.getBoundingClientRect().bottom - insets().top)
    view.makeRoom({ w: card.offsetWidth, h: card.offsetHeight, head }, glide)
    arrange()
    // What the animal said would hang over the trellis where it is small, or gone round to the card.
    if (view.layout.wide || view.layout.animal.r < 42) hush()
  }

  function showCard(): void {
    const e = ending
    if (!e) return
    toCard = -1
    hudEl.hidden = true
    signEl.hidden = true
    view.interactive = false
    const card = buildCard(e)
    card.classList.add("arriving")
    arriving = true
    setScreen("result", card)
    fitNews()
    placeCard(true)
  }

  /** The trellis has moved over: here is the card. */
  const reveal = () => {
    arriving = false
    const card = screenEl.querySelector(".result-card")
    card?.classList.remove("arriving")
    card?.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    // It came by itself, perhaps under a finger that is still playing.
    turning.cardUp(performance.now())
    if (newsRow) sound.jar(newsRow.items.length)
  }

  /** The card that is up, brought up to date where it stands: it never leaves and comes in again. */
  function refreshCard(all = false): void {
    const e = ending
    const card = screenEl.querySelector<HTMLElement>(".result-card")
    if (!e || !card || asking) return
    if (all || offerNow(e) !== offerShown || e.answer !== answerShown) {
      const at = newsRow?.at ?? 0
      const turn = newsRow?.turn ?? true
      const focused = [...card.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement)
      card.replaceChildren(...buildCard(e).childNodes)
      card.classList.add("still")
      fitNews()
      if (newsRow && at < newsRow.items.length) tellNews(at, turn)
      if (focused >= 0) (card.querySelectorAll("button")[focused] ?? card.querySelector<HTMLButtonElement>("button.primary"))?.focus({ preventScroll: true })
    }
    placeCard(!all)
  }

  // ─── Offers: a problem at a pause, never in a game ─────────────────────────

  /** A problem is being asked: the card under it holds still. */
  let asking = false
  const askFor = async (kind: "chest" | "revive") => {
    asking = true
    const answered = sound.ask()
    const answer = await seam.ask(kind)
    asking = false
    if (!arcade.over) answered()
    return answer
  }

  async function takeBasket(): Promise<void> {
    const answer = await askFor("chest")
    if (arcade.over || !ending) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      refreshCard()
      return
    }
    ending = { ...ending, answer }
    showMoment(answer, () => backToCard())
  }

  /** The losing drop taken back, free, once a game: the loss is taken back with it, so nothing is counted twice. */
  function takeBack(): void {
    const m = match
    if (arcade.over || asking || !m?.canTakeBack()) return
    seam.takeBackLoss(m.start.who)
    m.takeBack()
    goOn(m, "undo")
  }

  /** From the card of a lost game back into it. */
  const goOn = (m: Match, moment: Moment) => {
    toPlay()
    match = m
    view.interactive = true
    view.takenBack(m.pos)
    view.setPurpose("play")
    arrange()
    buildHud()
    turn()
    seam.beginRound()
    seam.keepResume(m.resume())
    say(m.start.who, moment)
    view.feel("oh", 1.6)
  }

  async function takeSecondChance(): Promise<void> {
    const answer = await askFor("revive")
    const m = match
    if (arcade.over || !m || !ending) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      refreshCard()
      return
    }
    // One chance a game, whatever the answer: the next card does not ask again.
    if (answer.outcome !== "correct") {
      m.revived = true
      ending = { ...ending, answer }
    } else seam.carryOn(m)
    showMoment(answer, () => {
      if (answer.outcome !== "correct") {
        backToCard()
        return
      }
      goOn(m, "second")
    })
  }

  /** What a problem's answer meant, in the orchard's own way: a moment, then on. A tap skips it. */
  let moment: { left: number; go: () => void } | null = null
  function showMoment(answer: OfferAnswer, then: () => void): void {
    hush()
    const good = answer.outcome === "correct"
    const { kind, gift } = answer
    if (good) sound.gift()
    else sound.soft()
    const word = kind === "revive" ? (good ? "Shake, shake, shake!" : "The branch holds tight.") : good ? (gift ? gift.name : "A lantern!") : "The basket stays shut."
    const go = () => {
      if (!moment) return
      moment = null
      if (!arcade.over) then()
    }
    const art = good && gift ? picture(gift, "moment-look") : icon(120, (g, s) => paintIcon(g, kind === "revive" ? "shake" : good ? "lantern" : "basket-shut", s), "moment-art")
    // It takes the card's own place and size, so nothing around it moves or changes light.
    const card = screenEl.querySelector<HTMLElement>(".result-card")
    const size = `height:${Math.max(150, card?.offsetHeight ?? 0)}px`
    setScreen("moment", h("button", { class: `moment-card ${good ? "good" : "soft"}`, on: go, attrs: { style: size } }, art, h("span", { class: "moment-word", text: word }), good && gift ? h("span", { class: "moment-sub", text: "Yours to keep" }) : null, answer.secondsAdded > 0 ? h("span", { class: "more-time", label: "More time" }, ic("clock", 18, ink()), h("span", { text: `+${clockText(answer.secondsAdded)}` })) : null))
    screenEl.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true })
    moment = { left: MOMENT + (gift ? 0.6 : 0), go }
  }

  /** From the moment to the card, in the same place. */
  const backToCard = () => {
    const e = ending
    if (!e) return
    const card = buildCard(e)
    card.classList.add("still")
    setScreen("result", card)
    turning.cardUp(performance.now())
    fitNews()
    placeCard(true)
  }

  function showEnd(): void {
    closeSheet()
    sound.setState("end")
    hudEl.hidden = true
    signEl.hidden = true
    hush()
    const v = seam.visit
    const row = (name: IconName, label: string, value: string) => h("div", { class: "end-row" }, ic(name, 24), h("span", { class: "end-label", text: label }), h("strong", { text: value }))
    const all: (HTMLElement | null)[] = [
      v.won > 0 ? row("you", "Rows won", format(v.won)) : null,
      v.blossoms > 0 ? row("blossom", "Blossoms", `+${v.blossoms}`) : null,
      v.jars > 0 ? row("jars", "Jars filled", `+${v.jars}`) : null,
      v.puzzles > 0 ? row("puzzle", "Puzzles", `+${v.puzzles}`) : null,
      v.run > 0 ? row("run", "Harvest run", format(v.run)) : null,
    ]
    const rows = all.filter((r) => r !== null)
    const next = animalOf(whoOf(plan()))?.name ?? ""
    setScreen("end", h("div", { class: "result-card end-card" }, h("div", { class: "result-title", text: "Time’s up!" }), rows.length > 0 ? h("div", { class: "end-rows" }, ...rows) : null, h("div", { class: "result-sub", text: seam.save.resume ? "Your game is saved for next time." : `${next} will be waiting.` })))
  }

  const toasts = new Toasts((text) => {
    if (text !== null) toastEl.textContent = text
    toastEl.classList.toggle("on", text !== null)
  })
  const toast = (text: string, seconds: number, keeps = false) => {
    roomForToast()
    toasts.say(text, seconds, keeps)
  }
  /** None from the drop that ends a game or a puzzle until its card has gone. */
  const roomForToast = () => toasts.room(toCard < 0 && screen !== "result" && screen !== "moment" && screen !== "end")

  // ─── Input ─────────────────────────────────────────────────────────────────

  /** Touching anything while the row flowers brings the card. */
  const hurry = (): boolean => {
    if (toCard < 0 || screen !== "play") return false
    // Never before the whole row has been seen.
    if (view.rowDrawn) showCard()
    return true
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (arcade.over || arcade.paused || (event.pointerType === "mouse" && event.button !== 0)) return
    if (screen === "home") gate.when(playNext)
    else hurry()
  })

  window.addEventListener("pointerdown", () => document.documentElement.removeAttribute("data-keys"), { capture: true })
  window.addEventListener("keydown", (event) => {
    document.documentElement.setAttribute("data-keys", "")
    if (arcade.over || arcade.paused) return
    const onButton = event.target instanceof HTMLButtonElement
    const press = event.key === " " || event.key === "Enter"
    if (sheetOpen) {
      if (event.key === "Escape") closeSheet()
      return
    }
    if (screen === "play") {
      if (onButton && press && !hudEl.hidden && hudEl.contains(event.target as Node)) return
      if (press && hurry()) {
        event.preventDefault()
        return
      }
      const k = event.key.toLowerCase()
      if (view.key(event)) event.preventDefault()
      else if (k === "escape") openMenu()
      else if (k === "h") useHint()
      else if (k === "z" || k === "u" || k === "backspace") {
        if (puzzle) puzzleAgain()
        else if (match?.start.mode === "game") useUndo()
      } else if (k === "d") useDew()
      return
    }
    if (event.key === "Escape") {
      if (menuUp()) showHome()
      return
    }
    if (event.key.startsWith("Arrow") && menuUp()) {
      stepFocus(event.key)
      event.preventDefault()
      return
    }
    if (press && !onButton) {
      const primary = screenEl.querySelector<HTMLButtonElement>("button.primary")
      if (!primary) return
      event.preventDefault()
      primary.click()
    }
  })

  /** Arrows walk a grid to the nearest button that way. */
  const stepFocus = (key: string) => {
    const from = document.activeElement?.getBoundingClientRect()
    if (!from) return
    const [dx, dy] = key === "ArrowLeft" ? [-1, 0] : key === "ArrowRight" ? [1, 0] : key === "ArrowUp" ? [0, -1] : [0, 1]
    let best: HTMLButtonElement | null = null
    let near = Infinity
    for (const b of screenEl.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")) {
      if (b === document.activeElement) continue
      const r = b.getBoundingClientRect()
      const ax = r.left + r.width / 2 - from.left - from.width / 2
      const ay = r.top + r.height / 2 - from.top - from.height / 2
      const along = ax * dx + ay * dy
      if (along < 4) continue
      const d = along + Math.abs(ax * dy + ay * dx) * 2.5
      if (d < near) {
        near = d
        best = b
      }
    }
    best?.focus({ preventScroll: true })
  }

  // ─── For the checks' scripts (tools/layout.ts) ─────────────

  type Test = {
    pilot?: "careful" | "careless" | null
    relayout?: () => void
    point?: (col: number, pop?: boolean) => { x: number; y: number }
    state?: () => { screen: string; mine: boolean; result: number | null; moves: number; toCard: number; who: string | null }
    begin?: (who: AnimalId, twist: TwistId, moves?: number[], side?: Side, seed?: number) => void
    puzzle?: (index: number) => void
    last?: (move: number) => void
    /** Where the finished row is, and whether it has flowered to its end. */
    row?: () => { x: number; y: number; w: number; h: number }[]
    rowDrawn?: () => boolean
    /** The first game's lesson, so many seconds in. */
    lesson?: (at: number) => void
    /** The card that is up, with this title and leading there. */
    card?: (title: string, big: Big, news?: Partial<News>) => void
  }
  const holder = globalThis as { plumrowTest?: Test }
  const test: Test = holder.plumrowTest ?? {}
  holder.plumrowTest = test
  test.relayout = () => resize()
  test.point = (col, pop = false) => view.point(moveOf(col, pop ? 1 : DROP))
  test.state = () => ({ screen, mine: match?.mine ?? puzzle?.m.mine ?? false, result: match?.pos.result ?? null, moves: match?.pos.moves.length ?? 0, toCard, who: match?.start.who ?? null })
  test.begin = (who, twist, moves, side = 0, seed = 5) => begin(new Match({ mode: "game", who, twist, seed, side, moves: moves ?? [] }), "hello")
  test.puzzle = (index) => openPuzzle(index)
  // The last move of a game, by whoever is to make it.
  test.last = (move) => {
    const m = match
    if (!m) return
    const by = m.mine ? "mine" : "theirs"
    m.pos.play(move)
    view.played(m.pos, move, by)
    after(m)
  }
  test.row = () => view.rowBoxes()
  test.rowDrawn = () => view.rowDrawn
  test.lesson = (at) => {
    view.lesson = at
  }
  test.card = (title, big, news = {}) => {
    if (ending?.kind !== "game") return
    ending = { ...ending, title, big, news: { ...ending.news, ...news }, answer: null }
    refreshCard(true)
  }
  let pilotClock = 0

  // ─── The loop ──────────────────────────────────────────────────────────────

  let hudClock = 0
  let storm = 0
  const stormRng = new Rng(3)
  let stormMind: Thinker | null = null

  // The game playing itself, for the checks (`settings.pilot`): a middling child, at a child's pace.
  let pilotWait = 2
  const tickPilot = (dt: number) => {
    pilotWait -= dt
    if (pilotWait > 0) return
    if (screen === "home") {
      pilotWait = 1.2
      playNext()
    } else if (screen === "play" && match?.mine && toCard < 0) {
      pilotWait = 0.7 + chatter.next() * 0.6
      onDrop(new Thinker(match.pos, CHILDREN.middle, match.start.seed).finish())
    } else if (screen === "play" && puzzle?.m.mine && toCard < 0) {
      pilotWait = 0.9 + chatter.next() * 0.6
      onDrop(moveOf(puzzle.m.key(), DROP))
    } else if (screen === "puzzles") {
      // Past the pack: the next one is being found.
      pilotWait = 1.2
      screenEl.querySelector<HTMLButtonElement>("button.primary:not(:disabled)")?.click()
    } else if (screen === "result" && !arriving) {
      pilotWait = 1.2
      if (!cardSeen) {
        cardSeen = true
        pilotWait = 2.6
        return
      }
      cardSeen = false
      screenEl.querySelector<HTMLButtonElement>("button.primary")?.click()
    }
  }
  let cardSeen = false

  arcade.loop((dt) => {
    if (arcade.settings.pilot && !stress) tickPilot(dt)
    const now = performance.now()
    roomForToast()
    toasts.tick(dt)
    if (bubbleLeft > 0) {
      bubbleLeft -= dt
      if (bubbleLeft <= 0) bubbleEl.classList.remove("on")
    }
    quiet += dt
    if (making) {
      const until = now + 4
      do {
        const p = making.maker.step()
        if (p) {
          const { got } = making
          making = null
          got(p)
          break
        }
      } while (performance.now() < until)
    } else if (!stress && screen === "home") findDaily()
    // The day's puzzle may have been in the making when the endless ones were asked for.
    else if (screen === "puzzles" && basketTab === 5) findExtra()
    if (moment) {
      moment.left -= dt
      if (moment.left <= 0) moment.go()
    }

    if (stress) tickStorm(dt)
    else if (screen === "play" && !sheetOpen) tickPlay(dt)
    else if (screen === "home") tickDemo(dt)

    if (covered()) {
      tickLife(dt)
      lastFrame = 0
      return
    }
    if (screen === "result") tickNews(arriving ? 0 : dt)
    view.update(dt)
    if (arriving && screen === "result" && !view.gliding) reveal()
    view.draw()
    govern(now)
  })

  const tickPlay = (dt: number) => {
    if (toCard >= 0 && view.down) {
      toCard = Math.max(0, toCard - dt)
      if (toCard === 0 && view.rowDrawn) {
        showCard()
        return
      }
    }
    const m = match
    if (test.pilot && toCard < 0 && (m?.mine || puzzle?.m.mine)) {
      pilotClock += dt
      if (pilotClock > 0.12) {
        pilotClock = 0
        if (m) onDrop(new Thinker(m.pos, CHILDREN[test.pilot], m.start.seed).finish())
        else if (puzzle) onDrop(moveOf(puzzle.m.key(), DROP))
      }
    }
    if (m) {
      const threats = m.theirs ? m.threats() : null
      // A few milliseconds a frame, never more.
      const move = m.tick(dt, 6)
      const hint = m.hinted()
      if (hint !== null) {
        showHint(hint)
        if (hint.kind === "move" && kindOf(hint.move) === DROP_WILD) view.hand = "wild"
        refreshHud()
      }
      if (m.theirs) view.watch(m.looking)
      if (move !== null && threats) {
        view.watch(move & 15)
        view.played(m.pos, move, "theirs")
        const moment = m.remark((1 - m.side) as Side, move, threats)
        view.whenLanded(() => react(moment))
        after(m)
      }
      if (m.mine && m.waited > 14 && quiet > 14) {
        say(m.start.who, "wait")
        m.waited = 0
      }
    }
    if (puzzle) {
      const p = puzzle
      const step = p.m.tick(dt)
      if (step === "returned") {
        view.takenBack(p.m.pos)
        view.holder = "mine"
        refreshSign()
        refreshHud()
      } else if (step) {
        view.played(p.m.pos, step.reply, "theirs")
        view.holder = "mine"
        refreshHud()
      }
    }
    hudClock += dt
    if (hudClock > 0.5) {
      hudClock = 0
      if (clockEl) refreshHud()
    }
  }

  /** The heaviest representative load: fruit pouring in, rows flowering, and the owl thinking all the while. */
  const tickStorm = (dt: number) => {
    if (!demo) return
    if (!stormMind?.done) stormMind?.step(1500)
    if (!stormMind || stormMind.done) stormMind = new Thinker(new Position(rulesFor("wide", stormRng.int(99))), ANIMALS[8] as Animal, stormRng.int(9999))
    storm -= dt
    if (storm > 0) return
    if (demo.pos.result !== -1) {
      demo.rest += 1
      if (demo.rest < 10) {
        storm = 0.1
        return
      }
      demo.pos = new Position(CLASSIC)
      demo.rest = 0
      view.show(demo.pos, 0, (ANIMALS[stormRng.int(9)] as Animal).id, { purpose: "play" })
    }
    storm = 0.09
    const move = stormRng.pick(demo.pos.legal())
    const by = demo.pos.turn === 0 ? "mine" : "theirs"
    demo.pos.play(move)
    view.played(demo.pos, move, by)
    if (demo.pos.result !== -1) view.finished(demo.pos)
  }

  // ─── Host events ───────────────────────────────────────────────────────────

  const applySettings = () => {
    const el = document.documentElement
    el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    el.setAttribute("data-scheme", arcade.settings.scheme)
    view.calm = arcade.settings.reducedMotion
    view.fx.calm = arcade.settings.reducedMotion
  }

  /** Draw the screen that is up again, as it is: new colors, a new price. */
  const redraw = () => {
    if (screen === "home") showHome()
    else if (screen === "path") showPath()
    else if (screen === "puzzles") showPuzzles()
    else if (screen === "jars") showJars()
    else if (screen === "looks") showLooks()
    else if (screen === "result") refreshCard(true)
    else if (screen === "play") {
      buildHud()
      if (puzzle) refreshSign()
    }
  }

  let scheme = arcade.settings.scheme
  arcade.on("settings", () => {
    applySettings()
    view.repaint()
    resize()
    if (scheme === arcade.settings.scheme) return
    scheme = arcade.settings.scheme
    if (sheetOpen) closeSheet()
    redraw()
  })
  arcade.on("wallet", () => {
    if (screen === "looks") showLooks()
  })
  arcade.on("owned", () => {
    if (screen === "looks") showLooks()
  })
  arcade.on("problems", () => {
    // An offer shows only while it can be taken.
    if (cardUp()) refreshCard()
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") toast("Almost time!", 2.6)
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") toast("Last few drops!", 3.5)
  })
  arcade.on("pause", () => {
    view.release()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    // A game in progress is kept and comes back next visit; its round ends here.
    if (match && !match.over) seam.keepGame(match)
    else if (match?.start.mode === "run" && match.pos.result === 1 - match.side) seam.endRun()
    seam.endRound(0)
    seam.timeUp()
    moment = null
    toasts.away()
    view.release()
    view.interactive = false
    view.holder = null
    showEnd()
    view.draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  if (stress) {
    demo = { pos: new Position(CLASSIC), clock: 0, seed: 1, thinker: null, rest: 0 }
    view.show(demo.pos, 0, "hazelnip", { purpose: "play" })
    arrange()
    screen = "play"
    screenEl.hidden = true
    seam.beginRound()
    return
  }
  // The title waits a moment for the save, so it does not change under a child's eyes.
  let shown = false
  const open = () => {
    if (arcade.over || (shown && screen !== "home")) return
    shown = true
    dress()
    showHome()
  }
  seam.onMet = () => {
    dress()
    if (screen === "home" && shown) showHome()
  }
  void (async () => {
    const late = setTimeout(open, 700)
    // A save that never comes does not keep a child waiting for good.
    const enough = setTimeout(() => {
      open()
      gate.lift()
    }, 5000)
    const changed = await seam.load()
    clearTimeout(late)
    clearTimeout(enough)
    if (!shown || changed) open()
    gate.lift()
  })().catch((error: unknown) => console.error("[plumrow] could not load the save", error))
}
