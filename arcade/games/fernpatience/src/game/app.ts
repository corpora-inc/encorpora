// Fernpatience: the screens, and the kit's events wired to them.
//
// Home → a deal → its flourish and card → the next. The save, rounds, offers
// and the shop live in `seam.ts`, tested against a fake Arcade; the cards and
// the hand live in `table.ts`; what Burr knows lives in `core/mind.ts`. This
// file joins them and draws the screens around the table.
//
// Everything that takes time runs from the one loop at the bottom, so a pause
// stops all of it.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/fernpatience.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { dailyDeal } from "../core/deals.ts"
import { FINDS, type Find, PAGES } from "../core/finds.ts"
import { GUESTS, type Guest } from "../core/guests.ts"
import { type Deal, Game, type Mood, MOODS } from "../core/game.ts"
import { Help, leavesOf, movable, Rounds, STRAYS, teaches } from "../core/help.ts"
import { Mind } from "../core/mind.ts"
import { looks as looksOf } from "../core/players.ts"
import { Rng } from "../core/rng.ts"
import { countOf, DIG, DRAW, deal as dealState, fromOf, HOME, homeCount, legalMoves, liftable, rankOf, type Step, suitOf, type State, toOf, WASTE, warm } from "../core/rules.ts"
import { type Deed, story, tell } from "../core/story.ts"
import { finish as finishMoves } from "../core/tap.ts"
import { VARIANTS, variant, type VariantId } from "../core/variants.ts"
import { type Moment, Voice } from "../core/voice.ts"
import { findsFound, goldFound, today, totalPlayed, totalWins } from "../save.ts"
import { type Earn, findItem, type Item, itemKey, type Look, progress, type Shelf } from "../wardrobe.ts"
import { drawBack } from "./backs.ts"
import { Burr } from "./burr.ts"
import { h, icon } from "./dom.ts"
import { drawFind } from "./finds-art.ts"
import { drawThing, type FlourishKind } from "./flourish.ts"
import { Homing } from "./homing.ts"
import { drawGuest } from "./guests-art.ts"
import { ic, type IconName } from "./icons.ts"
import { type Insets, layoutFor } from "./layout.ts"
import { fallen, paintTable } from "./scenery.ts"
import { type Harvest, type OfferAnswer, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"
import { dealState as playState, type PlayState } from "./score.ts"
import { Settle } from "./settle.ts"
import type { G } from "./suits.ts"
import { TableView } from "./table.ts"

type Screen = "home" | "games" | "today" | "book" | "style" | "play" | "won" | "stuck" | "moment" | "end"

const LOOKS: readonly (readonly [Look, string])[] = [
  ["back", "Cards"],
  ["table", "Table"],
  ["flourish", "Finale"],
  ["hat", "Burr"],
]

const MOOD_NAMES: Readonly<Record<Mood, readonly [name: string, line: string]>> = {
  gentle: ["Gentle", "Easy going. Always has a way home."],
  kind: ["Tricky", "More to think about. Always has a way home."],
  wild: ["Wild", "Some have no way home. Wins press gold."],
}

/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_SECONDS = 1.4

/** Seconds as a clock: 75 → "1:15". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

export function startFernpatience(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Fernpatience" })
  const hudEl = h("div", { class: "hud", attrs: { hidden: "" } })
  const bubble = h("div", { class: "bubble", attrs: { "aria-live": "polite" } })
  const screenEl = h("div", { class: "screen" })
  const sheetEl = h("div", { class: "sheet", attrs: { hidden: "", "data-modal": "" } })
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("fernpatience needs a 2D canvas")

  const sound = new Sound(Music.of(arcade, SCORE))
  // All of a visit's chance comes from one seed.
  const seed = (Date.now() % 0x7fffffff) + 1
  const luck = new Rng(seed)
  const chance = () => luck.next()
  const seam = new Seam(arcade, { chance })
  const voice = new Voice(new Rng(seed ^ 0x5bd1e995))
  const mind = new Mind()
  const help = new Help()
  const rounds = new Rounds()
  const number = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const dark = () => arcade.settings.scheme === "dark"

  let screen: Screen = "home"
  let game: Game | null = null
  let quality = 1
  let sheetOpen = false
  let bookPage = 0
  let styleTab: Look = "back"

  /** Whether the last thing used was the keyboard: only then does a new screen take the focus, and show it. */
  let keyed = false
  const settle = new Settle()
  /** The screen under the finger is another one: for a moment it takes no press. */
  const changed = () => settle.changed(performance.now())
  const presses = (event: KeyboardEvent) => event.key === "Enter" || event.key === " "
  const stop = (event: Event) => {
    event.stopImmediatePropagation()
    event.preventDefault()
  }
  window.addEventListener("pointerdown", (event) => settle.down(performance.now()) || stop(event), true)
  // One press of a key, one act: held down, only the arrows go on.
  window.addEventListener("keydown", (event) => ((event.repeat && !event.key.startsWith("Arrow")) || (presses(event) && !settle.down(performance.now()))) && stop(event), true)
  window.addEventListener("click", (event) => settle.click(performance.now()) || stop(event), true)
  window.addEventListener("keydown", () => (keyed = true), true)
  window.addEventListener("pointerdown", () => (keyed = false), true)
  const focus = (el: HTMLElement | null | undefined) => {
    if (keyed) el?.focus({ preventScroll: true })
  }

  // ─── Play's own timers: they run only while the loop does ──────────────────

  type Timer = { left: number; readonly run: () => void }
  let timers: Timer[] = []
  const later = (seconds: number, run: () => void): Timer => {
    const t = { left: seconds, run }
    timers.push(t)
    return t
  }
  const cancel = (t: Timer | null) => {
    timers = timers.filter((x) => x !== t)
  }

  // ─── The table ─────────────────────────────────────────────────────────────

  const lookNow = () => ({ back: seam.wearing("back"), table: seam.wearing("table"), hat: seam.wearing("hat") })
  const view = new TableView(
    canvas,
    context,
    sound,
    {
      play: (m) => play(m),
      tickle: () => {
        view.burr.do((["hop", "roll", "shake", "curl", "dance"] as const)[Math.floor(performance.now()) % 5] ?? "hop")
        sound.squeak()
        speak("tickle")
      },
      touch: () => {
        idle = 0
        guiding = false
      },
      refuse: () => view.burr.do("shake"),
      misfit: (card, on) => {
        // The right rank on the wrong family: the one rule nobody can guess.
        const v = game?.state.v
        if (!v || v.family === "spider" || rankOf(card) !== rankOf(on) - 1) return
        view.burr.do("shake")
        if (roomToSpeak()) show(warm(suitOf(v, card)) ? "Warm goes on cool." : "Cool goes on warm.")
      },
    },
    lookNow,
    layoutFor(320, 568, { top: 0, right: 0, bottom: 0, left: 0 }, variant("classic")),
  )

  /** On the lamp, a leaf for each whole move Burr can still show in this deal. */
  const leaves = h("span", { class: "leaves", attrs: { "aria-hidden": "true" } }, ...Array.from({ length: 5 }, () => h("i", {})))
  const buttons = {
    menu: h("button", { class: "round", label: "Menu", on: () => openMenu() }, ic("menu")),
    hint: h("button", { class: "round", label: "Hint", on: () => askHint() }, ic("hint"), leaves),
    undo: h("button", { class: "round", label: "Undo", on: () => undo() }, ic("undo")),
    finish: h("button", { class: "primary finish", on: () => startFinish(), attrs: { hidden: "" } }, ic("broom", 26), h("span", { text: "Bring them home" })),
  }
  const clockEl = h("div", { class: "clock", attrs: { hidden: "" } })
  hudEl.append(buttons.menu, buttons.hint, buttons.undo, clockEl, buttons.finish)
  root.replaceChildren(canvas, hudEl, bubble, screenEl, sheetEl)

  const insets = (): Insets => {
    const test = (globalThis as { fernpatienceInsets?: Insets }).fernpatienceInsets
    if (!test) return arcade.settings.safeArea
    for (const side of ["top", "right", "bottom", "left"] as const) document.documentElement.style.setProperty(`--arcade-safe-${side}`, `${test[side]}px`)
    return test
  }

  /** Whether the game shows the time: only where there is one, and the host does not. */
  const ownClock = () => !arcade.settings.hostClock && arcade.clock.remaining !== null

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const dpr = Math.max(0.75, Math.min(2.5, window.devicePixelRatio || 1) * quality)
    view.clocked = ownClock()
    view.resize(w, hh, dpr, insets())
    if (screen === "home") placeTitle()
    placeHud()
    view.draw()
  }

  function placeHud(): void {
    const l = view.layout
    ;[buttons.menu, buttons.hint, buttons.undo].forEach((b, i) => {
      const r = l.buttons[i]
      if (!r) return
      b.style.left = `${r.x}px`
      b.style.top = `${r.y}px`
    })
    buttons.finish.style.left = `${l.finish.x}px`
    buttons.finish.style.top = `${l.finish.y}px`
    // Where the host shows no time, a small one has a corner of its own.
    clockEl.style.left = `${l.clock.x}px`
    clockEl.style.top = `${l.clock.y}px`
    clockEl.style.width = `${l.clock.w}px`
    placeBubble()
  }

  // ─── Burr speaks ───────────────────────────────────────────────────────────

  let hush: Timer | null = null

  function placeBubble(): void {
    const l = view.layout
    const cx = l.burr.x + l.burr.w / 2
    bubble.style.left = `${cx}px`
    bubble.style.top = `${l.burr.y - 4 - view.headroom}px`
    // Kept whole on the screen, its tail still over Burr.
    const half = bubble.offsetWidth / 2
    const i = insets()
    const shift = Math.max(i.left + 6 + half - cx, Math.min(0, l.W - i.right - 6 - half - cx))
    bubble.style.setProperty("--shift", `${shift}px`)
  }

  /** Whether the words would lie over cards or homes. */
  function roomToSpeak(): boolean {
    const l = view.layout
    const top = l.burr.y - 44 - view.headroom
    const s = game?.state
    if (!s) return false
    // The widest words there are, kept on the screen as `placeBubble` keeps them.
    const wide = 200
    const i = insets()
    const from = Math.max(i.left + 6, Math.min(l.burr.x + l.burr.w / 2 - wide / 2, l.W - i.right - 6 - wide))
    return view.spots().every((r, c) => {
      if (r.x > from + wide || r.x + r.w < from) return true
      // A column reaches from its top to its last card; an empty one is in nobody's way.
      if (c < l.cols.length) return r.y + r.h < top - 4 || (s.cols[c] as number[]).length === 0
      return r.y + r.h < top - 4 || r.y > l.burr.y
    })
  }

  function speak(moment: Moment, always = false): void {
    if (screen !== "play" || canFinish || !roomToSpeak()) return
    const words = always ? voice.pick(moment) : voice.say(moment)
    if (words) show(words)
  }

  function show(words: string): void {
    // Not over a finale: what was about to be said when the last card went home is late.
    if (!game || game.won) return
    bubble.textContent = words
    placeBubble()
    bubble.classList.add("on")
    cancel(hush)
    hush = later(2.6, quiet)
  }

  function quiet(): void {
    bubble.classList.remove("on")
    cancel(hush)
    hush = null
  }

  // ─── A deal ────────────────────────────────────────────────────────────────

  let idle = 0
  let guiding = false
  let guided = false
  let wantHint: number | null = null
  let finishing: Homing | null = null
  let canFinish = false
  let digMissed = false
  let stuckShown = false
  let harvest: Harvest | null = null
  let lastAnswer: OfferAnswer | null = null

  const isDaily = () => game?.deal.day !== undefined

  const begin = (g: Game, fresh: boolean) => {
    if (arcade.over) return
    changed()
    closeSheet()
    quiet()
    timers = []
    seam.dropOffer()
    game = g
    finishing = null
    canFinish = false
    digMissed = false
    stuckShown = false
    harvest = null
    lastAnswer = null
    wantHint = null
    idle = 0
    guiding = false
    streak = 0
    turnedOver = false
    sniffed = false
    toldStill = false
    litAt = -1
    buttons.hint.classList.remove("glow")
    hosted = false
    dropIn = chance() < 0.5 ? 6 + Math.floor(chance() * 24) : Number.POSITIVE_INFINITY
    toldRun = 0
    // The first games, and the first of each new patience, show the way when a child waits.
    guided = totalPlayed(seam.save) < 2 || seam.save.played[g.deal.variant] === 0
    screen = "play"
    screenEl.hidden = true
    screenEl.replaceChildren()
    hudEl.hidden = false
    view.interactive = true
    if (view.clocked !== ownClock()) resize()
    view.setGame(g, fresh)
    placeHud()
    mind.start(g)
    help.start(g)
    rounds.start(g.state)
    seam.beginRound()
    seam.keep(g, isDaily())
    refresh()
    later(fresh ? 1 : 0.4, () => {
      if (seam.hasSwept && roomToSpeak()) {
        // Never in silence: an old deal gave way to newer ones. Its cards were counted as they came home.
        show(voice.pick("swept"))
        seam.saidSwept()
      } else if (fresh && canTakeBack() && roomToSpeak()) show("Undo brings it back.")
      else speak(fresh ? (visiting ?? "hello") : "back")
      visiting = null
    })
    view.burr.do(fresh ? "hop" : "look")
  }

  const startDeal = (d: Deal) => begin(new Game(d), true)
  /** The next deal that Play gives: another patience, now and then. */
  let visiting: "visit" | "revisit" | null = null
  const startPlay = () => {
    const d = seam.playDeal()
    visiting = d.variant === seam.own ? null : seam.save.played[d.variant] > 0 ? "revisit" : "visit"
    startDeal(d)
  }
  /** A deal of a patience chosen by hand. */
  const startNext = (v: VariantId = seam.save.game, mood: Mood = seam.save.mood) => startDeal(seam.nextDeal(seam.hasGame(v) ? v : "classic", mood))

  /** What a child asked for before the save had come: done as soon as it is here, so nothing kept is written over. */
  let wanted: (() => void) | null = null
  const whenLoaded = (run: () => void) => {
    if (seam.isLoaded) {
      run()
      return
    }
    wanted = run
    view.shuffleTitle()
    screenEl.querySelector(".play")?.classList.add("waiting")
  }

  const playNext = () => whenLoaded(() => {
    seam.settleDay(today())
    seam.nextWaiting()
    const kept = Game.from(seam.save.resume)
    if (kept) begin(kept, false)
    else startPlay()
  })

  const playToday = () => {
    const day = today()
    seam.settleDay(day)
    const kept = seam.save.today?.d === day ? Game.from(seam.save.today) : null
    if (kept) begin(kept, false)
    else startDeal(dailyDeal(day))
  }

  /** Put the table away, keeping the game for later. Its round ends with the cards that got home. */
  const leave = () => {
    if (game && !game.won) {
      seam.keep(game, isDaily())
      seam.endRound(game.home)
    }
    clearTable()
    showHome()
  }

  /** This game is over, won or not: its cards count, and the next one comes. */
  const nextDeal = () => {
    if (game && !game.won) seam.finish(game)
    clearTable()
    // One left half done, and waiting, comes before a new one.
    const waits = seam.goesOn()
    if (waits) begin(waits, false)
    else startPlay()
  }

  const clearTable = () => {
    closeSheet()
    quiet()
    timers = []
    finishing = null
    game = null
    hudEl.hidden = true
    view.interactive = false
    view.release()
  }

  /** The same deal from its first card. */
  const startAgain = () => {
    const g = game
    if (!g) return
    closeSheet()
    finishing = null
    seam.setAside(g)
    if (g.floor > 0 || !g.back(0)) {
      begin(g.again(), true)
      return
    }
    stuckShown = false
    changed()
    screen = "play"
    screenEl.hidden = true
    hudEl.hidden = false
    view.interactive = true
    view.sync(16, 0.006)
    sound.around()
    mind.follow(g)
    rounds.start(g.state)
    seam.keep(g, isDaily())
    refresh()
  }

  function refresh(): void {
    const g = game
    if (!g) return
    buttons.undo.toggleAttribute("disabled", !(g.canUndo || canTakeBack()) || finishing !== null)
    buttons.hint.toggleAttribute("disabled", finishing !== null)
    const all = leavesOf(g.deal)
    const left = Math.max(0, all - g.shown)
    if (leaves.dataset["left"] !== `${left}/${all}`) {
      leaves.dataset["left"] = `${left}/${all}`
      for (const [i, leaf] of [...leaves.children].entries()) {
        leaf.toggleAttribute("hidden", i >= all)
        leaf.toggleAttribute("data-on", i < left)
      }
      buttons.hint.setAttribute("aria-label", left > 0 ? `Hint. Press twice and Burr shows the way a little: ${left} left` : "Hint")
    }
    canFinish = !finishing && !g.won && finishMoves(g.state) !== null
    buttons.finish.hidden = !canFinish
    // A column that grows down to Burr's words comes first.
    if (canFinish || (bubble.classList.contains("on") && !roomToSpeak())) quiet()
    const remaining = arcade.clock.remaining
    const text = arcade.settings.hostClock || remaining === null ? null : clockText(remaining)
    clockEl.hidden = text === null
    if (text !== null && clockEl.textContent !== text) clockEl.textContent = text
    tellScore()
  }

  /** Moves lately that brought a card home or made a long run longer. */
  let streak = 0
  let turnedOver = false

  /** Say where play stands, for whoever plays the music (`score.ts`). */
  function tellScore(): void {
    const s = game?.state ?? null
    const off: Partial<Record<Screen, PlayState>> = { home: "title", games: "shelf", today: "shelf", book: "shelf", style: "shelf", stuck: "stuck", moment: "problem", won: "won", end: "end" }
    const state = off[screen] ?? (s === null || game?.won ? "won" : finishing ? "flying" : playState(s, turnedOver || s.stock.length === 0, streak))
    sound.scene({ state, home: s ? homeCount(s) / 52 : 0 })
  }

  /** One guest in a deal at most: someone new when they are due, else now and then one who has come before. */
  let hosted = false
  let dropIn = Number.POSITIVE_INFINITY
  function callGuest(): void {
    if (!game || finishing) return
    const who = seam.guest()
    const old = who ? null : game.home >= dropIn ? seam.oldGuest() : null
    if (!who && !old) return
    hosted = true
    view.welcome((who ?? old) as Guest)
    if (who) later(1.2, () => (roomToSpeak() ? show(`${/^[aeiou]/i.test(who.name) ? "An" : "A"} ${who.name.toLowerCase()}!`) : undefined))
  }

  // ─── Moves ─────────────────────────────────────────────────────────────────

  let toldRun = 0

  /** A card laid on one of the other family: the rule a new player has to see. */
  const TURNS = 1
  const taught = () => seam.seen(TURNS)
  const isTurn = (s: State, m: number) => m >= 0 && toOf(m) < WASTE && s.v.family !== "spider" && (s.cols[toOf(m)] as number[]).length > 0

  /** What the paw shows a child who waits: until the families have been seen to take turns, a move that shows it. */
  function guide(g: Game): number | null {
    const first = mind.line?.[0]
    if (first === undefined) return null
    if (taught() || isTurn(g.state, first)) return first
    const s = g.state
    return legalMoves(s).filter((m) => isTurn(s, m) && looksOf(s, m) >= 4).sort((a, b) => looksOf(s, b) - looksOf(s, a))[0] ?? first
  }

  function play(m: number, quick = false): boolean {
    const g = game
    if (!g || screen !== "play" || sheetOpen || arcade.over || arcade.paused || (finishing && !quick)) return false
    const before = g.state
    if (g.full) {
      showStuck("full")
      return false
    }
    const step = g.play(m)
    if (!step) return false
    const s = g.state
    idle = 0
    guiding = false
    view.showHint(null)
    wantHint = null
    if (step.recycled) turnedOver = true
    help.moved(g)
    rounds.note(s, step.recycled)
    if (rounds.turns === 0) toldStill = false
    if ((step.home > 0 || (s.v.family === "spider" && g.moves.length > 9)) && !hosted && !view.hosting) callGuest()
    if (step.home > 0 || step.runs > 0 || (m >= 0 && toOf(m) < WASTE && liftable(s, toOf(m)) > 5)) streak++
    else if (m !== DRAW) streak = 0
    // The picture and the sound, at once.
    if (m === DRAW) {
      if (step.recycled) {
        sound.around()
        view.sync(22, 0.004)
        if (!quick) speak("around")
      } else {
        const turned = before.v.family === "spider" ? s.cols.length : Math.min(before.v.draw, before.stock.length)
        sound.turnStock(turned)
        view.sync(quick ? 34 : 24, quick ? 0 : 0.045)
      }
    } else if (m !== DIG) {
      const to = toOf(m)
      view.sync(quick ? 17 : 25)
      if (step.home > 0) {
        const suit = to - HOME
        const rank = (s.home[suit] as number) - 1
        sound.home(suit, rank)
        view.puff(suit)
        if (rank === 12) {
          sound.suit(suit)
          suitDone(suit, s.home.filter((n) => n === 13).length)
          if (!quick) speak("suit")
        } else if (!quick) speak(rank === 0 ? "ace" : "home")
      } else {
        sound.lay(countOf(m))
        const col = to < WASTE ? (s.cols[to] as number[]) : null
        if (col && step.runs === 0) {
          const run = liftable(s, to)
          if (run >= 8 && run > toldRun) {
            toldRun = run
            speak("run")
            view.burr.do("hop")
          } else if (rankOf(col[0] as number) === 12 && col.length === countOf(m)) speak("king")
        }
      }
      if (!taught() && !quick && isTurn(before, m)) {
        seam.see(TURNS)
        view.showPair(to, countOf(m))
        const lead = (before.cols[to] as number[]).at(-1) as number
        if (roomToSpeak()) show(warm(suitOf(s.v, lead)) ? "Cool on warm, in turns!" : "Warm on cool, in turns!")
      }
      if (step.runs > 0) {
        sound.suit(s.runs.length - 1)
        suitDone(s.runs.length - 1, s.runs.length)
        speak("suit")
      }
      if (step.flipped > 0) {
        sound.turnUp()
        if (!quick) speak("turned")
      } else if (fromOf(m) < WASTE && (s.cols[fromOf(m)] as number[]).length === 0 && !quick) speak("column")
    }
    if (view.keys) canvas.setAttribute("aria-label", view.spoken())
    if (g.won) {
      won(g)
      return true
    }
    mind.follow(g, m)
    if (!quick) {
      const shown = seam.fresh.length
      seam.keep(g, isDaily())
      // Opened on the way: said now, and shown in a picture on the next card.
      const now = seam.fresh.length > shown ? seam.fresh.at(-1) : undefined
      if (now && roomToSpeak()) {
        view.burr.do("hop")
        show(`New: ${now.name}!`)
      }
    }
    refresh()
    return true
  }

  /** A suit is home: each of the four has a shower and a cheer of its own. */
  function suitDone(at: number, nth: number): void {
    view.tie(at, nth)
    view.burr.do((["cheer", "hop", "dance", "cheer"] as const)[nth - 1] ?? "cheer")
  }

  /** Whether undo would bring back the deal that was left for this one. */
  const canTakeBack = () => game !== null && game.moves.length === 0 && seam.save.aside !== null

  function undo(): void {
    const g = game
    if (!g || screen !== "play" || sheetOpen || finishing) return
    if (canTakeBack()) {
      const left = seam.takeBack(g)
      if (!left) return
      sound.undo()
      begin(left, false)
      return
    }
    if (!g.undo()) return
    view.showHint(null)
    wantHint = null
    idle = 0
    view.sync(28)
    sound.undo()
    speak("undo")
    mind.follow(g)
    rounds.start(g.state)
    stuckShown = false
    seam.keep(g, isDaily())
    refresh()
  }

  function startFinish(): void {
    const g = game
    if (!g || finishing || screen !== "play" || sheetOpen) return
    const moves = finishMoves(g.state)
    if (!moves) return
    view.release()
    view.showHint(null)
    view.burr.do("cheer")
    finishing = new Homing(moves)
    refresh()
  }

  function runFinish(dt: number): void {
    const f = finishing
    if (!f) return
    for (const m of f.step(dt, sheetOpen)) if (finishing === f) play(m, true)
    if (finishing === f && f.done) {
      finishing = null
      refresh()
    }
  }

  // ─── Hints ─────────────────────────────────────────────────────────────────

  /** When the cards were lit: the second press of a double tap asks nothing more. */
  let litAt = -1

  function askHint(): void {
    const g = game
    if (!g || screen !== "play" || sheetOpen || finishing || wantHint !== null) return
    if (litAt >= 0 && performance.now() - litAt < 600) return
    idle = 0
    guiding = false
    view.burr.do("sniff")
    sound.hint()
    g.asked++
    wantHint = 1.1
    answerHint(0)
  }

  /** The way home was lost: Burr sniffs once, and the hint button glows until it is asked or a way is found. */
  let sniffed = false
  /** Nothing has changed for two rounds, and Burr has said what can be said. */
  let toldStill = false
  function noticeLost(): void {
    if (!game || mind.thinking) return
    help.note(game, mind)
    if (!mind.lost || mind.stuck) {
      if (sniffed) buttons.hint.classList.remove("glow")
      sniffed = false
      return
    }
    // Not at once: a child may be about to take it back.
    if (sniffed || (help.strayed(game) < STRAYS && idle < 6)) return
    sniffed = true
    view.burr.do("sniff")
    buttons.hint.classList.add("glow")
  }

  /** Round and round with nothing changed: Burr speaks up by itself, once. With no way on known, the card; else the paw, or the lit cards. */
  function noticeStill(): void {
    const g = game
    if (!g || toldStill || !rounds.still || mind.thinking || mind.stuck || view.moving || view.holding) return
    toldStill = true
    if (mind.lost) {
      help.told = true
      showStuck("lost")
      return
    }
    teach(g)
  }

  /** Unasked: a whole move while there are some to teach, then only the cards that can be moved. */
  function teach(g: Game): void {
    guiding = true
    const m = g.taught < teaches(g.deal.mood) ? guide(g) : null
    if (m === null) {
      view.showLit(movable(g.state))
      return
    }
    g.taught++
    view.showHint(m, 3)
  }

  /** Answer a hint as soon as there is something to say. */
  function answerHint(dt: number): void {
    const g = game
    if (wantHint === null || !g) return
    wantHint -= dt
    const tired = g.shown >= leavesOf(g.deal)
    const again = litAt >= 0 && litOf === g.moves.length
    const a = help.ask(g, mind, wantHint <= 0)
    if (a.kind === "wait") return
    wantHint = null
    if (a.kind === "stuck") {
      showStuck("stuck")
      return
    }
    buttons.hint.classList.remove("glow")
    if (a.kind === "lost") {
      showStuck("lost")
      return
    }
    if (a.kind === "show") {
      litAt = -1
      guiding = true
      view.showHint(a.move, 3)
      speak("show")
    } else {
      litAt = performance.now()
      litOf = g.moves.length
      view.showLit(a.cards)
      speak(tired && again ? "tired" : "hint")
    }
    seam.keep(g, isDaily())
    refresh()
  }
  let litOf = -1

  // ─── Won ───────────────────────────────────────────────────────────────────

  /** What this child did in the game just won, in a few true words; and the kinds already said this visit. */
  let deed: string | null = null
  let told: readonly Deed[] = []

  function won(g: Game): void {
    finishing = null
    view.interactive = false
    hudEl.hidden = true
    quiet()
    // Counted now, so nothing that happens during the flourish can lose it.
    harvest ??= seam.finish(g)
    const said = tell(story(g), told)
    told = said.told
    deed = said.fact?.text ?? null
    seam.offerAfterWin()
    view.burr.do("cheer")
    later(0.75, () => {
      // Now and then Burr has ideas of its own.
      const wins = totalWins(seam.save)
      const own = !view.calm && (wins === 2 || (wins > 2 && chance() < 1 / 7))
      if (!own) sound.win()
      view.startFlourish(own || test.roll ? "roll" : (seam.finale() as FlourishKind), luck.int(1 << 20), () => {
        if (own) sound.win()
        if (!arcade.over) showWon()
      })
    })
  }

  // ─── Offers: a problem at a rest, never with a card in hand ────────────────

  /** The music is quiet before the host shows its problem. */
  const calmDown = () => {
    if (seam.canAsk) sound.scene({ state: "problem", home: game ? homeCount(game.state) / 52 : 0 })
  }

  async function takeBasket(): Promise<void> {
    calmDown()
    const answer = await seam.ask("chest")
    if (arcade.over) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      showWon(true)
      return
    }
    lastAnswer = answer
    if (answer.gift) view.refit()
    showMoment(answer, () => showWon(true))
  }

  async function takeDig(): Promise<void> {
    const asked = game
    calmDown()
    const answer = await seam.ask("revive")
    // Earned is earned: dug and kept at once, whatever happens while the card about it stands.
    const step = answer?.outcome === "correct" && asked ? seam.dig(asked) : null
    if (step && asked?.won) harvest = seam.finish(asked)
    if (arcade.over || !game) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      showStuck("stuck", true)
      return
    }
    showMoment(answer, () => {
      const g = game
      if (!g || arcade.over) return
      if (step) {
        backToTable()
        showDig(g, step)
      } else {
        digMissed = true
        showStuck("stuck", true)
      }
    })
  }

  /** Show what the digging did: it was done, and kept, when the answer came. */
  function showDig(g: Game, step: Step): void {
    view.burr.do("dig")
    sound.dig()
    view.sync(9, 0.28)
    const s = g.state
    step.dug.forEach((id, i) => {
      later(0.35 + i * 0.28, () => {
        if (s.v.family === "spider") sound.lay(1)
        else {
          sound.home(suitOf(s.v, id), rankOf(id))
          view.puff(suitOf(s.v, id))
        }
      })
    })
    if (step.runs > 0) view.tie(s.runs.length - 1, s.runs.length)
    for (let i = 0; i < 4; i++) if (s.v.family !== "spider" && s.home[i] === 13 && step.dug.some((id) => suitOf(s.v, id) === i)) view.tie(i)
    speak("dug", true)
    if (g.won) {
      won(g)
      return
    }
    mind.follow(g, DIG)
    rounds.start(g.state)
    stuckShown = false
    seam.keep(g, isDaily())
    refresh()
  }

  function backToTable(): void {
    changed()
    screen = "play"
    screenEl.hidden = true
    screenEl.replaceChildren()
    hudEl.hidden = false
    view.interactive = true
    idle = 0
    refresh()
  }

  /** What a problem's answer meant, in the forest's own way: a moment, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const good = answer.outcome === "correct"
    if (good) sound.good()
    else sound.soft()
    const digging = answer.kind === "revive"
    const words = voice.pick(digging ? (good ? "dug" : "notdug") : good ? "gift" : "nogift")
    let done = false
    const go = () => {
      if (done) return
      done = true
      cancel(timer)
      if (!arcade.over) then()
    }
    const timer = later(MOMENT_SECONDS + (answer.gift ? 0.5 : 0), go)
    setScreen(
      "moment",
      h(
        "button",
        { class: "card moment-card", label: words, on: go },
        icon(150, (g, s) => paintMoment(g, s, digging, good, answer.gift), "moment-art"),
        h("span", { class: "moment-word", text: words }),
        answer.gift ? h("span", { class: "moment-gift", text: answer.gift.name }) : null,
        answer.secondsAdded > 0 ? h("span", { class: "more-time", label: "More time" }, ic("clock", 20), h("span", { text: `+${clockText(answer.secondsAdded)}` })) : null,
      ),
    )
    focus(screenEl.querySelector<HTMLButtonElement>("button"))
  }

  function paintMoment(g: G, s: number, digging: boolean, good: boolean, gift: Item | null): void {
    const glow = g.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s / 2)
    glow.addColorStop(0, good ? "rgba(255, 214, 110, 0.75)" : "rgba(160, 190, 150, 0.45)")
    glow.addColorStop(1, "rgba(255, 220, 130, 0)")
    g.fillStyle = glow
    g.fillRect(0, 0, s, s)
    if (gift) {
      paintItem(g, gift, s * 0.14, s * 0.12, s * 0.72, s * 0.76)
      return
    }
    const b = new Burr()
    b.hat = seam.wearing("hat")
    if (!good) {
      b.do("nap")
      b.update(0.4)
    } else {
      b.do("cheer")
      b.update(0.25)
    }
    b.draw(g, s * 0.5, s * 0.86, s * 0.62, dark())
    if (!digging) return
    g.fillStyle = dark() ? "#5c4630" : "#8a6a45"
    g.beginPath()
    g.ellipse(s * 0.24, s * 0.87, s * 0.18, s * 0.07, 0, 0, Math.PI * 2)
    g.fill()
    if (!good) {
      g.strokeStyle = "#e08f86"
      g.lineWidth = s * 0.045
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(s * 0.24, s * 0.86)
      g.quadraticCurveTo(s * 0.14, s * 0.74, s * 0.24, s * 0.7)
      g.quadraticCurveTo(s * 0.31, s * 0.67, s * 0.28, s * 0.61)
      g.stroke()
    }
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    quiet()
    const same = screen === next && !screenEl.hidden
    if (!same) changed()
    const dimmed = !screenEl.hidden && (screen === "stuck" || screen === "moment")
    screen = next
    screenEl.hidden = false
    screenEl.className = `screen ${next}${same ? " same" : ""}${dimmed ? " dimmed" : ""}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    focus(screenEl.querySelector<HTMLButtonElement>("button.primary"))
    tellScore()
  }

  const closeX = (on: () => void) => h("button", { class: "round close-x", label: "Close", on }, ic("close"))
  const bar = (title: string, ...more: (HTMLElement | null)[]) => h("div", { class: "bar" }, h("h1", { text: title }), ...more.filter((x): x is HTMLElement => x !== null), closeX(() => showHome()))
  const points = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: number(balance) }))
  }

  function placeTitle(): void {
    const art = screenEl.querySelector(".home-art")
    if (!art) return
    // The name is as large as this device's own font lets it be.
    const logo = screenEl.querySelector<HTMLElement>(".logo")
    if (logo) {
      logo.style.fontSize = ""
      const wide = [...logo.children].reduce((n, el) => n + el.getBoundingClientRect().width, 0)
      if (wide > logo.clientWidth) logo.style.fontSize = `${Math.floor(Number.parseFloat(getComputedStyle(logo).fontSize) * (logo.clientWidth / wide) * 0.98)}px`
    }
    const r = art.getBoundingClientRect()
    const c = canvas.getBoundingClientRect()
    view.setTitle({ x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height })
  }

  /** Today's deal opens once a child has brought a suit's worth of cards home. */
  const TODAY_CARDS = 13
  const todayOpen = () => seam.save.cards >= TODAY_CARDS || seam.save.days.total > 0

  function showHome(): void {
    clearTable()
    if (seam.isLoaded) seam.nextWaiting()
    const kept = seam.save.resume
    const next = seam.playsNext()
    const v = variant(kept ? kept.v : next.variant)
    const mood = kept ? kept.m : next.mood
    const done = seam.save.days.list.includes(today())
    const tile = (cls: string, label: string, name: IconName, text: string, note: string | null, on: () => void, open = true) =>
      h("button", { class: `tile ${cls}${open ? "" : " locked"}`, label: open ? label : `${label}: bring ${TODAY_CARDS} cards home first`, on }, ic(open ? name : "lock", 28), h("span", { class: "tile-text", text }), note ? h("span", { class: "tile-note", text: note }) : null)
    setScreen(
      "home",
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Fernpatience" } }, h("span", { text: "Fern" }), h("span", { text: "patience" })),
      h("div", { class: "home-art", attrs: { "aria-hidden": "true" } }),
      h(
        "div",
        { class: "home-side" },
        h("button", { class: "primary play", on: () => playNext() }, ic("play", 30), h("span", { class: "play-text" }, h("span", { class: "play-label", text: kept ? "Continue" : "Play" }), h("span", { class: "play-sub", text: `${v.name} · ${MOOD_NAMES[mood][0]}` }))),
        h(
          "div",
          { class: "tiles" },
          tile("t-games", "Games", "games", "Games", null, () => whenLoaded(() => showGames())),
          tile("t-today", "Today's deal", "today", "Today", done ? "✓" : null, () => whenLoaded(() => (todayOpen() ? showToday() : openLockedToday())), todayOpen()),
          tile("t-book", "Leaf book", "book", "Book", findsFound(seam.save) > 0 ? `${findsFound(seam.save)}` : null, () => whenLoaded(() => showBook())),
          tile("t-style", "Looks", "style", "Looks", null, () => whenLoaded(() => showStyle())),
        ),
      ),
    )
    // The picture fits the room the words leave it.
    placeTitle()
    view.draw()
  }

  /** Not open yet: what it is, and how near. */
  function openLockedToday(): void {
    sound.no()
    const have = Math.min(TODAY_CARDS, seam.save.cards)
    openSheet(
      h(
        "div",
        { class: "card sheet-card locked-card" },
        closeX(() => closeSheet()),
        icon(150, (g, s) => {
          // Thirteen cards, those home already face up.
          for (let i = 0; i < TODAY_CARDS; i++) {
            const row = i < 7 ? 0 : 1
            const w = s * 0.125
            const x = (row === 0 ? 0.03 : 0.1) * s + (i - row * 7) * s * 0.138
            g.save()
            g.translate(x, s * (0.24 + row * 0.27))
            g.globalAlpha = i < have ? 1 : 0.28
            drawBack(g, "fern", w, w * 1.42, dark())
            g.restore()
          }
        }),
        h("h2", { text: "Today's deal" }),
        meter({ text: `${number(have)}/${number(TODAY_CARDS)} cards`, part: have / TODAY_CARDS }),
        h("p", { text: "Bring a few cards home and it opens." }),
      ),
    )
  }

  /** Something not had yet, looked at: its picture, how near it is, and, where the host sells, a way to have it now. */
  function openLocked(item: Item, then: () => void): void {
    sound.no()
    const entry = seam.entry(item)
    const e = earnLine(item.earn)
    openSheet(
      h(
        "div",
        { class: "card sheet-card locked-card" },
        closeX(() => closeSheet()),
        item.shelf === "games" ? pictogram(item.id as VariantId, 130) : icon(150, (g, s) => paintItem(g, item, 4, 4, s - 8, s - 8), "find-big"),
        h("h2", { text: item.name }),
        e ? meter(e) : null,
        h("p", { text: "Play opens it." }),
        entry.action === "buy" && entry.price !== null
          ? h("button", { class: "secondary buy", label: `Open ${item.name} now: ${entry.price} points`, on: () => void buy(item.shelf, item.id, () => { closeSheet(); then() }) }, h("span", { text: "Open it now" }), pricePill(entry.price))
          : null,
      ),
    )
  }

  /** How tricky, with no reading: one leaf, two, and leaves in the wind. */
  const moodIcon = (m: Mood) =>
    icon(
      26,
      (g, s) => {
        const leaves = m === "gentle" ? [[0.5, 0.42, 0]] : m === "kind" ? [[0.3, 0.45, -0.5], [0.7, 0.45, 0.5]] : [[0.22, 0.6, -1.2], [0.52, 0.3, 0.4], [0.8, 0.62, 1.5]]
        const color = m === "gentle" ? "#4f9a4c" : m === "kind" ? "#e08a2c" : "#c9472f"
        for (const [x, y, a] of leaves as [number, number, number][]) fallen(g, x * s, y * s, s * 0.27, a, color)
      },
      "mood-icon",
    )

  // ─── Games ─────────────────────────────────────────────────────────────────

  const EARN: Readonly<Record<string, string>> = { cards: "cards", wins: "wins", finds: "finds", days: "days", gold: "gold finds" }

  function earnLine(earn: Earn): { text: string; part: number } | null {
    if (!earn) return null
    const [have, need] = progress(seam.save, earn)
    return { text: `${number(Math.min(have, need))}/${number(need)} ${EARN[Object.keys(earn)[0] as string] ?? ""}`, part: Math.min(1, have / need) }
  }

  const meter = (e: { text: string; part: number }) => {
    const fill = h("span", { class: "meter-fill" })
    fill.style.width = `${Math.round(e.part * 100)}%`
    return h("span", { class: "meter" }, fill, h("span", { class: "meter-text", text: e.text }))
  }
  const pricePill = (n: number) => h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: number(n) }))

  /** A small picture of how a patience is laid out. */
  function pictogram(id: VariantId, size = 64): HTMLCanvasElement {
    return icon(
      size,
      (g, s0) => {
        const s = 64
        g.scale(s0 / s, s0 / s)
        const v = variant(id)
        const st = dealState(v, 7)
        const w = s / (v.cols * 1.16)
        const hh = w * 1.36
        const x0 = (s - v.cols * w * 1.16 + w * 0.16) / 2
        const card = (x: number, y: number, face: boolean, suit: number) => {
          g.fillStyle = face ? (dark() ? "#f1e8d4" : "#fffdf6") : dark() ? "#3f8f6b" : "#3a8a65"
          g.strokeStyle = dark() ? "rgba(0,0,0,0.5)" : "rgba(50,40,20,0.45)"
          g.lineWidth = 0.7
          g.beginPath()
          g.roundRect(x, y, w, hh, 1.6)
          g.fill()
          g.stroke()
          if (!face) return
          g.fillStyle = ["#b5122f", "#0b5c43", "#b04400", "#2e3a8c"][suit] as string
          g.fillRect(x + w * 0.2, y + 1.6, w * 0.6, 1.8)
        }
        const top = v.draw > 0 || v.cells > 0 || v.family === "spider"
        if (top) {
          if (v.cells > 0) for (let i = 0; i < 4; i++) card(x0 + i * w * 1.16, 3, true, i)
          else {
            card(x0 + 6 * w * 1.16, 3, false, 0)
            for (let i = 0; i < v.draw; i++) card(x0 + (5 - (v.draw - 1) * 0.55 + i * 0.55) * w * 1.16, 3, true, i)
          }
        }
        const y0 = top ? 3 + hh + 5 : 8
        const step = Math.min(4.4, (s - y0 - hh - 2) / 11)
        st.cols.forEach((col, i) => {
          for (const [j, id2] of col.entries()) card(x0 + i * w * 1.16, y0 + j * step, j >= (st.down[i] as number), suitOf(v, id2))
        })
      },
      size === 64 ? "pictogram" : "find-big",
    )
  }

  function showGames(): void {
    const mood = seam.save.mood
    const moods = h(
      "div",
      { class: "segments", attrs: { role: "radiogroup", "aria-label": "Deals" } },
      ...MOODS.map((m) =>
        h("button", {
          class: `segment${m === mood ? " on" : ""}`,
          attrs: { role: "radio", "aria-checked": String(m === mood) },
          on: () => {
            seam.choose("mood", m)
            void seam.store()
            sound.click()
            showGames()
            focus(screenEl.querySelector<HTMLButtonElement>(".segment.on"))
          },
        }, moodIcon(m), h("span", { text: MOOD_NAMES[m][0] })),
      ),
    )
    const rows = VARIANTS.map((v) => {
      const entry = seam.entry(findItem("games", v.id) as Item)
      const e = entry.have ? null : earnLine(entry.item.earn)
      return h(
        "button",
        {
          class: `game-row${entry.have ? "" : " locked"}`,
          label: entry.have ? `${v.name}: ${v.known}. ${v.line}` : `${v.name}: locked. ${e?.text ?? ""}`,
          on: () => {
            if (!entry.have) {
              openLocked(entry.item, () => showGames())
              return
            }
            // A game in progress is not thrown away unseen: its cards count, then the new one is dealt.
            const kept = Game.from(seam.save.resume)
            if (kept) seam.finish(kept)
            startNext(v.id, seam.save.mood)
          },
        },
        pictogram(v.id),
        h("span", { class: "game-text" }, h("span", { class: "game-name", text: v.name }), h("span", { class: "game-known", text: v.known }), e ? meter(e) : h("span", { class: "game-line", text: v.line })),
        entry.have ? (seam.save.wins[v.id] > 0 ? h("span", { class: "game-wins", label: `${seam.save.wins[v.id]} won` }, ic("star", 16), h("span", { text: number(seam.save.wins[v.id]) })) : null) : h("span", { class: "row-lock" }, ic("lock", 22)),
      )
    })
    setScreen("games", bar("Games", points()), h("div", { class: "mood" }, moods, h("p", { class: "mood-line", text: MOOD_NAMES[mood][1] })), h("div", { class: "game-list" }, ...rows))
    focus(screenEl.querySelector<HTMLButtonElement>(".game-row"))
  }

  async function buy(shelf: Shelf, id: string, then: () => void): Promise<void> {
    const result = await seam.buy(shelf, id)
    if (arcade.over) return
    if (result === "bought") sound.good()
    then()
  }

  // ─── Today ─────────────────────────────────────────────────────────────────

  function showToday(): void {
    const day = today()
    const [y, m] = day.split("-").map(Number) as [number, number]
    const first = new Date(y, m - 1, 1)
    const count = new Date(y, m, 0).getDate()
    const locale = arcade.settings.locale
    const list = new Set(seam.save.days.list)
    const names = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(new Date(2023, 0, 1 + i)))
    const cells: HTMLElement[] = names.map((n) => h("span", { class: "dow", text: n }))
    for (let i = 0; i < first.getDay(); i++) cells.push(h("span", { class: "day none" }))
    for (let d = 1; d <= count; d++) {
      const key = `${day.slice(0, 8)}${String(d).padStart(2, "0")}`
      const won = list.has(key)
      cells.push(
        h(
          "span",
          { class: `day${won ? " won" : ""}${key === day ? " now" : ""}`, ...(won ? { label: `${d}, done` } : {}) },
          won ? icon(30, (g, s) => drawFind(g, (FINDS[(d * 5 + m * 3) % 16] as Find).art, s / 2, s / 2, s * 0.98), "day-leaf") : h("span", { text: String(d) }),
        ),
      )
    }
    const d = dailyDeal(day)
    const done = list.has(day)
    const kept = seam.save.today?.d === day
    const streak = seam.save.days.date === day || list.has(day) ? seam.save.days.streak : 0
    setScreen(
      "today",
      bar("Today"),
      h(
        "div",
        { class: "today-body" },
        h("div", { class: "calendar card" }, h("div", { class: "month", text: new Intl.DateTimeFormat(locale, { month: "long" }).format(first) }), h("div", { class: "days" }, ...cells)),
        h(
          "div",
          { class: "today-side" },
          h("div", { class: "today-game" }, pictogram(d.variant), h("div", { class: "game-text" }, h("span", { class: "game-name", text: variant(d.variant).name }), h("span", { class: "game-line", text: variant(d.variant).line }))),
          streak > 1 ? h("p", { class: "streak", text: `${streak} days in a row` }) : null,
          h("button", { class: done ? "secondary" : "primary", on: () => playToday() }, ic(done ? "again" : "play", 26), h("span", { text: kept ? "Continue" : done ? "Play it again" : "Play today's deal" })),
        ),
      ),
    )
    focus(screenEl.querySelector<HTMLButtonElement>(".today-side button"))
  }

  // ─── The leaf book ─────────────────────────────────────────────────────────

  const portrait = (f: Find, state: number, size: number, cls = "find-art") =>
    icon(
      size,
      (g, s) => {
        if (state === 0) {
          g.globalAlpha = dark() ? 0.2 : 0.16
          g.filter = "brightness(0)"
          if (dark()) g.filter = "brightness(0) invert(1)"
        }
        drawFind(g, f.art, s / 2, s / 2, s * 0.86, state === 2)
      },
      cls,
    )

  function showBook(page = bookPage): void {
    bookPage = (page + BOOK_PAGES) % BOOK_PAGES
    const p = PAGES[bookPage]
    const visitors = GUESTS.slice((bookPage - PAGES.length) * 8).slice(0, 8)
    const turn = (by: number) => () => {
      sound.page()
      showBook(bookPage + by)
      focus(screenEl.querySelector<HTMLButtonElement>(by < 0 ? ".turn.prev" : ".turn.next"))
    }
    const gold = goldFound(seam.save)
    setScreen(
      "book",
      bar("Leaf book", h("div", { class: "badge", label: "Finds" }, ic("book", 18), h("span", { text: `${findsFound(seam.save)}/${FINDS.length}` })), gold > 0 ? h("div", { class: "badge gold", label: "Gold finds" }, ic("star", 16), h("span", { text: String(gold) })) : null),
      h(
        "div",
        { class: "page card" },
        h("div", { class: "page-head" }, h("button", { class: "round turn prev", label: "Page before", on: turn(-1) }, ic("left")), h("h2", { text: p ? p.name : "Burr's guests" }), h("button", { class: "round turn next", label: "Next page", on: turn(1) }, ic("right"))),
        h(
          "div",
          { class: "finds" },
          ...(p ? [] : visitors.map((v) => {
            const met = seam.save.guests[v.id] === 1
            return h("button", { class: `find${met ? "" : " empty"}`, label: met ? v.name : "Not met yet", on: () => openGuest(v, met) }, guestArt(v, met, 84, "find-art"), h("span", { class: "find-name", text: met ? v.name : "?" }))
          })),
          ...(p?.finds ?? []).map((f) => {
            const state = seam.save.book[f.id] ?? 0
            return h(
              "button",
              {
                class: `find${state === 0 ? " empty" : ""}${state === 2 ? " gold" : ""}`,
                label: state === 0 ? "Not found yet" : `${f.name}${state === 2 ? ", in gold" : ""}`,
                on: () => openFind(f),
              },
              portrait(f, state, 84),
              // The page already says whose page it is.
              h("span", { class: "find-name", text: state === 0 ? "?" : f.name.replace(/ (leaf|feather)$/, "") }),
            )
          }),
        ),
      ),
    )
    focus(screenEl.querySelector<HTMLButtonElement>(".turn.next"))
  }

  const BOOK_PAGES = PAGES.length + Math.ceil(GUESTS.length / 8)

  const guestArt = (v: Guest, met: boolean, size: number, cls: string) => {
    const c = icon(
      size,
      (g, s) => {
        // Not met: one even shape, faint as a whole, so nothing shows where its parts overlap.
        if (!met) g.filter = dark() ? "brightness(0) invert(1)" : "brightness(0)"
        drawGuest(g, v.shape, s / 2, s * 0.84, s * 0.8, 0.6)
      },
      cls,
    )
    if (!met) c.style.opacity = "0.18"
    return c
  }

  function openGuest(v: Guest, met: boolean): void {
    sound.page()
    if (met) sound.guest(v.id, v.flies)
    openSheet(h("div", { class: "card sheet-card find-card" }, closeX(() => closeSheet()), guestArt(v, met, 150, "find-big"), h("h2", { text: met ? v.name : "Not met yet" }), h("p", { text: met ? v.fact : "Bring cards home, and someone comes to see." })))
  }

  function openFind(f: Find): void {
    const state = seam.save.book[f.id] ?? 0
    sound.page()
    openSheet(
      h(
        "div",
        { class: "card sheet-card find-card" },
        closeX(() => closeSheet()),
        portrait(f, state, 150, "find-big"),
        h("h2", { text: state === 0 ? "Still out there" : f.name }),
        h("p", { text: state === 0 ? "Win a deal to press a new find." : f.fact }),
      ),
    )
  }

  // ─── Looks ─────────────────────────────────────────────────────────────────

  function paintItem(g: G, item: Item, x: number, y: number, w: number, hh: number): void {
    g.save()
    g.translate(x, y)
    if (item.shelf === "back") {
      const cw = Math.min(w, hh / 1.42)
      g.translate((w - cw) / 2, (hh - cw * 1.42) / 2)
      drawBack(g, item.id, cw, cw * 1.42, dark())
    } else if (item.shelf === "table") {
      g.beginPath()
      g.roundRect(0, 0, w, hh, 12)
      g.clip()
      paintTable(g, w, hh, item.id, dark(), { x: 0, y: hh * 0.74, w, h: hh * 0.26, wide: true })
    } else if (item.shelf === "flourish") {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4
        const r = Math.sqrt(i / 9) * Math.min(w, hh) * 0.42
        g.save()
        g.translate(w / 2 + Math.cos(a) * r, hh / 2 + Math.sin(a) * r)
        g.rotate(item.id === "birds" ? 0.3 : a)
        drawThing(g, item.id as FlourishKind, i, Math.min(w, hh) * 0.27, i * 0.3)
        g.restore()
      }
    } else if (item.shelf === "hat") {
      const b = new Burr()
      b.hat = item.id
      b.draw(g, w * 0.52, hh * 0.92, Math.min(w, hh) * 0.76, dark())
    }
    g.restore()
  }

  /** What each shelf holds, with no reading: the look of it now in use. */
  const tabIcon = (id: Look) => icon(24, (g, s) => paintItem(g, findItem(id, seam.wearing(id)) as Item, 1, 1, s - 2, s - 2), "tab-icon")

  function showStyle(tab: Look = styleTab): void {
    styleTab = tab
    const swatch = (s: ShopItem) => {
      const worn = seam.wearing(tab) === s.item.id
      const e = s.have ? null : earnLine(s.item.earn)
      return h(
        "button",
        {
          class: `swatch${worn ? " on" : ""}${s.have ? "" : " locked"}`,
          label: `${s.item.name}${worn ? ", in use" : s.have ? "" : `, locked: ${e?.text ?? ""}`}`,
          attrs: { "aria-pressed": String(worn), "data-item": itemKey(s.item) },
          on: () => {
            const again = () => {
              view.refit()
              showStyle(tab)
              focus(screenEl.querySelector<HTMLButtonElement>(`[data-item="${itemKey(s.item)}"]`))
            }
            if (!s.have) openLocked(s.item, again)
            else if (seam.wear(tab, s.item.id)) {
              sound.click()
              again()
            }
          },
        },
        icon(92, (g, size) => paintItem(g, s.item, 5, 5, size - 10, size - 10), "swatch-art"),
        h("span", { class: "swatch-name", text: s.item.name }),
        worn ? h("span", { class: "worn" }, ic("check", 18)) : null,
        s.have ? null : h("span", { class: "swatch-foot" }, e ? meter(e) : null),
        s.have ? null : h("span", { class: "swatch-lock" }, ic("lock", 18)),
      )
    }
    setScreen(
      "style",
      bar("Looks", points()),
      h(
        "div",
        { class: "segments", attrs: { role: "tablist" } },
        ...LOOKS.map(([id, name]) =>
          h("button", {
            class: `segment${id === tab ? " on" : ""}`,
            attrs: { role: "tab", "aria-selected": String(id === tab) },
            on: () => {
              sound.click()
              showStyle(id)
              focus(screenEl.querySelector<HTMLButtonElement>(".segment.on"))
            },
          }, tabIcon(id), h("span", { text: name })),
        ),
      ),
      h("div", { class: `swatches ${seam.shop(tab).length > 6 ? "many" : "few"}` }, ...seam.shop(tab).map(swatch)),
    )
  }

  /** Something just opened: its picture, and a tap puts it on, or deals it. */
  function prize(item: Item): HTMLElement {
    const on = item.shelf !== "games" && seam.wearing(item.shelf) === item.id
    return h(
      "button",
      {
        class: `prize${on ? " on" : ""}`,
        label: `New: ${item.name}${on ? ", in use" : ""}`,
        on: () => {
          if (item.shelf === "games") {
            clearTable()
            startNext(item.id as VariantId)
            return
          }
          seam.wear(item.shelf, item.id)
          sound.good()
          view.refit()
          showWon(true)
        },
      },
      item.shelf === "games" ? pictogram(item.id as VariantId) : icon(64, (g, s) => paintItem(g, item, 2, 2, s - 4, s - 4), "prize-art"),
      h("span", { class: "prize-name", text: item.name }),
      on ? h("span", { class: "worn" }, ic("check", 14)) : null,
    )
  }

  // ─── The card after a win ──────────────────────────────────────────────────

  let wonWords = ""
  /** After gentle wins in a row, the card speaks of a trickier deal. */
  let trickier = false

  function showWon(again = false): void {
    const r = harvest
    if (!r) return
    const day = seam.save.days
    if (!again) {
      wonWords = voice.pick(r.day ? "daily" : "won")
      trickier = seam.pending === null && !game?.deal.day && game?.deal.variant === seam.own && seam.offerTrickier()
    }
    const was = game?.deal.variant ?? seam.save.game
    const found = r.finds.map((p) => ({ ...p, find: FINDS[p.id] as Find }))
    const main = found[0]
    const extra = found.slice(1)
    // The newest first, and a basket's gift before all: three have room for a picture.
    const news = [...new Set([...(lastAnswer?.gift ? [lastAnswer.gift] : []), ...r.opened])].slice(0, 3)
    seam.shown(news)
    // With the book full of gold there is nothing to press: Burr turns up an old find instead.
    const old = main ? null : (FINDS[(totalWins(seam.save) * 7) % FINDS.length] as Find)
    setScreen(
      "won",
      h(
        "div",
        { class: `card won-card${again ? " again" : ""}` },
        h("h1", { text: wonWords }),
        main
          ? h(
              "div",
              { class: `pressed${main.gold ? " gold" : ""}` },
              portrait(main.find, main.gold ? 2 : 1, 132, "pressed-art"),
              h("div", { class: "pressed-text" }, h("strong", { text: main.gold ? `${main.find.name}, in gold` : main.find.name }), h("p", { text: main.find.fact })),
            )
          : old
            ? h("div", { class: "pressed gold" }, portrait(old, 2, 132, "pressed-art"), h("div", { class: "pressed-text" }, h("strong", { text: old.name }), h("p", { text: old.fact })))
            : null,
        h(
          "div",
          { class: "chips" },
          r.day ? h("span", { class: "chip" }, ic("today", 18), h("span", { text: day.streak > 1 ? `${day.streak} days in a row` : "Today's deal" })) : null,
          r.fewest ? h("span", { class: "chip" }, ic("star", 16), h("span", { text: "Fewest moves yet" })) : null,
          deed !== null && [r.day, r.fewest, ...extra].filter(Boolean).length < 2 ? h("span", { class: "chip deed" }, icon(20, (g, s) => fallen(g, s / 2, s / 2, s * 0.42, 0.5, "#4f9a4c")), h("span", { text: deed })) : null,
          ...extra.map((x) => h("span", { class: "chip gold" }, ic("star", 16), h("span", { text: `${x.find.name}, in gold` }))),
          ),
        news.length > 0 ? h("div", { class: "news" }, ...news.map((item) => prize(item))) : null,
        h(
          "div",
          { class: "actions" },
          h("button", { class: "primary next", on: () => nextDeal() }, ic("deal", 26), h("span", { text: "Next deal" })),
          seam.pending === "chest" && seam.canAsk ? markOffer(h("button", { class: "offer", on: () => void takeBasket() }, ic("basket", 26), h("span", { text: "Open the basket" }))) : null,
          trickier && seam.pending === null
            ? h("button", { class: "secondary trickier", on: () => { trickier = false; clearTable(); seam.choose("mood", "kind"); startDeal(seam.dealOf(was, "kind")) } }, moodIcon("kind"), h("span", { text: "A trickier one" }))
            : null,
          h("button", { class: "secondary go-home", on: () => showHome() }, ic("home", 24), h("span", { text: "Home" })),
        ),
      ),
    )
  }

  // ─── Nothing left to turn ──────────────────────────────────────────────────

  let stuckWords = ""
  let stuckWhy: "stuck" | "lost" | "full" = "stuck"

  /** What a choice does, in a picture: a card taken back, Burr digging, a fresh hand. */
  const choice = (what: "back" | "dig" | "deal") =>
    icon(
      36,
      (g, s) => {
        const back = (x: number, y: number, w: number, turn: number) => {
          g.save()
          g.translate(x * s, y * s)
          g.rotate(turn)
          g.translate((-w * s) / 2, -w * s * 0.71)
          drawBack(g, seam.wearing("back"), w * s, w * s * 1.42, dark())
          g.restore()
        }
        if (what === "dig") {
          const b = new Burr()
          b.hat = seam.wearing("hat")
          b.do("dig")
          b.update(0.6)
          b.draw(g, s * 0.54, s * 0.94, s * 0.8, dark())
        } else if (what === "deal") for (const [x, a] of [[0.32, -0.35], [0.5, 0], [0.68, 0.35]] as const) back(x, 0.52 + Math.abs(a) * 0.12, 0.4, a)
        else {
          back(0.66, 0.54, 0.46, 0.12)
          g.strokeStyle = "#3a1f04"
          g.lineWidth = s * 0.075
          g.lineCap = "round"
          g.lineJoin = "round"
          g.beginPath()
          g.moveTo(s * 0.36, s * 0.5)
          g.lineTo(s * 0.06, s * 0.5)
          g.moveTo(s * 0.18, s * 0.36)
          g.lineTo(s * 0.05, s * 0.5)
          g.lineTo(s * 0.18, s * 0.64)
          g.stroke()
        }
      },
      "choice",
    )

  function showStuck(why: "stuck" | "lost" | "full", again = false): void {
    const g = game
    if (!g) return
    view.release()
    view.showHint(null)
    stuckShown = true
    stuckWhy = why
    if (!again) {
      stuckWords = voice.pick(why)
      sound.stuck()
      view.burr.do("curl")
    }
    const clear = mind.clear
    const back = help.canFind(g, mind)
    if (why === "stuck") g.jammed = true
    setScreen(
      "stuck",
      h(
        "div",
        { class: "card stuck-card" },
        closeX(() => backToTable()),
        icon(
          104,
          (x, s) => {
            const b = new Burr()
            b.hat = seam.wearing("hat")
            b.do("curl")
            b.update(1)
            b.draw(x, s / 2, s * 0.9, s * 0.74, dark())
          },
          "stuck-art",
        ),
        h("h1", { text: stuckWords }),
        h(
          "div",
          { class: "actions" },
          back
            ? h("button", { class: "primary", label: "Back to an open path", on: () => findPath(clear as number) }, choice("back"), h("span", { text: "Back to an open path" }))
            : g.canUndo
              ? h("button", { class: "primary", on: () => goBack(g.moves.length - 1) }, choice("back"), h("span", { text: "Take one back" }))
              : null,
          why === "stuck" && !digMissed && seam.canDig(g) ? markOffer(h("button", { class: "offer", on: () => void takeDig() }, choice("dig"), h("span", { text: "Burr digs out three" })), "Burr digs out three cards") : null,
          h("button", { class: `${back || g.canUndo ? "secondary" : "primary"} new-deal`, on: () => nextDeal() }, choice("deal"), h("span", { text: "New deal" })),
        ),
      ),
    )
  }

  /** Burr's nose finds the way back: it takes a leaf from the lamp, as a move shown does. */
  function findPath(n: number): void {
    if (game) game.shown++
    goBack(n)
  }

  function goBack(n: number): void {
    const g = game
    if (!g?.back(n)) return
    backToTable()
    view.sync(12, 0.012)
    sound.undo()
    speak("undo", true)
    mind.follow(g)
    rounds.start(g.state)
    stuckShown = false
    seam.keep(g, isDaily())
    refresh()
  }

  // ─── The end of the visit ──────────────────────────────────────────────────

  function showEnd(kept: boolean): void {
    const news = seam.fresh.slice(0, 3)
    const v = seam.visit
    const row = (name: IconName, label: string, value: number) => h("div", { class: "end-row" }, ic(name, 24), h("span", { text: label }), h("strong", { text: number(value) }))
    setScreen(
      "end",
      h(
        "div",
        { class: "card end-card" },
        icon(110, (g, s) => {
          const b = new Burr()
          b.hat = seam.wearing("hat")
          b.do("hop")
          b.update(0.25)
          b.draw(g, s / 2, s * 0.92, s * 0.7, dark())
        }),
        h("h1", { text: "See you soon!" }),
        v.won > 0 || v.cards > 0 ? h("div", { class: "end-rows" }, v.won > 0 ? row("star", "Deals won", v.won) : null, v.cards > 0 ? row("card", "Cards home", v.cards) : null, v.finds > 0 ? row("book", "New finds", v.finds) : null) : null,
        news.length > 0 ? h("div", { class: "news" }, ...news.map((item) => h("div", { class: "prize" }, item.shelf === "games" ? pictogram(item.id as VariantId) : icon(64, (g, s) => paintItem(g, item, 2, 2, s - 4, s - 4), "prize-art"), h("span", { class: "prize-name", text: item.name })))) : null,
        kept ? h("p", { text: "Your cards stay just as they are." }) : null,
      ),
    )
    seam.shown(news)
  }

  // ─── Sheets ────────────────────────────────────────────────────────────────

  let sheetFrom: Element | null = null

  function openSheet(content: HTMLElement): void {
    changed()
    sheetFrom = document.activeElement
    sheetOpen = true
    sheetEl.hidden = false
    sheetEl.replaceChildren(content)
    focus(content.querySelector<HTMLButtonElement>("button.primary") ?? content.querySelector<HTMLButtonElement>("button"))
  }

  function closeSheet(): void {
    if (!sheetOpen) return
    changed()
    sheetOpen = false
    sheetEl.hidden = true
    sheetEl.replaceChildren()
    if (sheetFrom instanceof HTMLElement && sheetFrom.isConnected) focus(sheetFrom)
  }

  sheetEl.addEventListener("click", (event) => {
    if (event.target === sheetEl) closeSheet()
  })

  function openMenu(): void {
    if (screen !== "play" || !game || arcade.over || sheetOpen) return
    view.release()
    quiet()
    const v = variant(game.deal.variant)
    openSheet(
      h(
        "div",
        { class: "card sheet-card menu-card" },
        h("h2", { text: v.name }),
        h("p", { text: isDaily() ? "Today's deal" : `${MOOD_NAMES[game.deal.mood][0]} deal` }),
        h(
          "div",
          { class: "actions" },
          h("button", { class: "primary", on: () => closeSheet() }, ic("play", 26), h("span", { text: "Keep playing" })),
          h("button", { class: "secondary new-deal", on: () => nextDeal() }, ic("deal", 24), h("span", { text: "New deal" })),
          h("button", { class: "secondary start-again", on: () => startAgain() }, ic("again", 24), h("span", { text: "Start this one again" })),
          h("button", { class: "secondary", on: () => leave() }, ic("home", 24), h("span", { text: "Home" })),
        ),
      ),
    )
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  // On the title the whole picture is a Play button; a flourish is skipped by a tap.
  canvas.addEventListener("pointerdown", (event) => {
    if (arcade.over || arcade.paused || (event.pointerType === "mouse" && event.button !== 0)) return
    if (view.flourishing) view.endFlourish()
    else if (screen === "home") playNext()
  })
  screenEl.addEventListener("pointerdown", (event) => {
    if (screen === "home" && !arcade.over && !arcade.paused && !(event.target as Element).closest("button")) playNext()
  })

  window.addEventListener("keydown", (event) => {
    if (arcade.over || arcade.paused || event.metaKey || event.ctrlKey || event.altKey) return
    const enter = event.key === "Enter" || event.key === " "
    if (view.flourishing) {
      if (enter || event.key === "Escape") {
        event.preventDefault()
        view.endFlourish()
      }
      return
    }
    if (sheetOpen) {
      if (event.key === "Escape") closeSheet()
      else if (enter && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        sheetEl.querySelector<HTMLButtonElement>("button.primary, button")?.click()
      }
      return
    }
    if (screen === "play") {
      const key = event.key.toLowerCase()
      const onButton = event.target instanceof HTMLButtonElement
      if (enter && onButton) return
      if (event.key.startsWith("Arrow") && onButton) (event.target as HTMLElement).blur()
      if (view.key(event)) {
        event.preventDefault()
        canvas.setAttribute("aria-label", view.spoken())
      } else if (event.key === "Escape") openMenu()
      else if (key === "h") askHint()
      else if (key === "z" || key === "u" || event.key === "Backspace") undo()
      else if (key === "d") play(DRAW)
      else if (key === "f" && canFinish) startFinish()
      return
    }
    if (event.key === "Escape") {
      if (screen === "stuck") backToTable()
      else if (screen === "won" || screen === "games" || screen === "today" || screen === "book" || screen === "style") showHome()
      return
    }
    if (screen === "book" && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      sound.page()
      showBook(bookPage + (event.key === "ArrowLeft" ? -1 : 1))
      return
    }
    // With nothing in focus, Enter is the big button.
    if (enter && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault()
      screenEl.querySelector<HTMLButtonElement>("button.primary, .moment-card")?.click()
    }
  })

  // ─── Quality: a slow device draws fewer pixels ─────────────────────────────

  let lastFrame = 0
  let frameTime = 1 / 60
  let slow = 0
  const govern = (now: number, drew: boolean) => {
    const gap = lastFrame > 0 ? (now - lastFrame) / 1000 : 0
    lastFrame = now
    if (!drew || gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    slow = frameTime > 1 / 42 ? slow + gap : 0
    if (slow > 1.2 && quality > 0.6 && !view.holding) {
      slow = 0
      frameTime = 1 / 60
      quality = Math.max(0.6, quality - 0.2)
      resize()
    }
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  // For the checks' scripts (tools/layout.ts): a pilot that plays, and where to put a hand.
  type Pilot = "solver" | "simple" | null
  type Test = {
    pilot?: Pilot
    pace?: number
    /** The pilot stops where the finish button shows, however slow the script watching it. */
    rest?: boolean
    relayout?: () => void
    /** Every finale is Burr's own. */
    roll?: boolean
    /** Someone comes to see Burr now. */
    guest?: (id: number) => void
    /** Whether a card lies anywhere but in its place. */
    astray?: () => boolean
    /** Whether the screen takes a press yet. */
    settled?: () => boolean
    aim?: () => { from: { x: number; y: number }; to: { x: number; y: number }; move: number } | null
    deal?: (d: Deal) => void
    game?: () => { home: number; moves: number; last: number | null; seed: number; won: boolean; screen: string; line: number | null; stuck: boolean; thinking: boolean; holding: boolean } | null
    /** Make these moves, one after another. */
    play?: (moves: readonly number[]) => void
    spots?: () => { x: number; y: number; w: number; h: number }[]
    /** Where Burr stands. */
    burr?: () => { x: number; y: number; w: number; h: number }
    /** Ask for a hint. */
    lit?: () => void
    stuck?: (why?: "stuck" | "lost" | "full") => void
  }
  const holder = globalThis as { fernpatienceTest?: Test }
  const test: Test = holder.fernpatienceTest ?? {}
  holder.fernpatienceTest = test
  test.relayout = () => resize()
  test.guest = (id) => view.welcome(GUESTS[id] as Guest)
  test.astray = () => view.moving
  test.settled = () => settle.settled(performance.now())
  test.deal = (d) => startDeal(d)
  test.aim = () => {
    const m = mind.line?.[0]
    const a = m === undefined ? null : view.aim(m)
    return a && m !== undefined ? { ...a, move: m } : null
  }
  test.game = () => (game ? { home: game.home, moves: game.moves.length, last: game.moves.at(-1) ?? null, seed: game.deal.seed, won: game.won, screen, line: mind.line?.length ?? null, stuck: mind.stuck, thinking: mind.thinking, holding: view.holding } : null)
  test.play = (moves) => {
    for (const m of moves) play(m)
  }
  test.spots = () => view.spots()
  test.burr = () => view.layout.burr
  test.lit = () => askHint()
  test.stuck = (why = "stuck") => showStuck(why)
  const pilotRng = new Rng(7)
  let pilotClock = 0
  const runPilot = (dt: number) => {
    if (!test.pilot || screen !== "play" || !game || finishing || sheetOpen || (test.rest && canFinish)) return
    pilotClock += dt
    if (pilotClock < (test.pace ?? 0.12)) return
    pilotClock = 0
    if (test.pilot === "solver") {
      const m = mind.line?.[0]
      if (m !== undefined) play(m)
      return
    }
    const s = game.state
    const good = legalMoves(s).filter((m) => looksOf(s, m) >= 0)
    if (good.length > 0) play(good.reduce((a, b) => (looksOf(s, b) + pilotRng.next() * 2.4 > looksOf(s, a) ? b : a)))
  }

  // The game playing itself, for the checks (`settings.pilot`): a middling child, at a child's pace, who wins the
  // gentle deals and leaves a wild one where it stops.
  let selfClock = 0
  let selfDeals = 0
  const runSelf = (dt: number) => {
    if (!arcade.settings.pilot || arcade.over) return
    selfClock += dt
    test.pilot = "simple"
    test.pace = 0.2
    if (screen === "play" && canFinish) startFinish()
    // Burr thinks no way on, or the same cards have gone by for long enough.
    const lost = game !== null && screen === "play" && (game.moves.length > 170 || (game.deal.mood === "wild" && game.moves.length > 60))
    if (selfClock < 1.2 && !lost) return
    if (screen === "home" || screen === "won" || screen === "stuck" || lost) {
      selfClock = 0
      if (game && !game.won) seam.finish(game)
      clearTable()
      selfDeals++
      startNext("classic", selfDeals % 2 === 0 ? "wild" : "gentle")
    } else if (screen === "play") selfClock = 0
  }

  let odd = false
  arcade.loop((dt) => {
    runSelf(dt)
    const now = performance.now()
    for (const t of [...timers]) {
      t.left -= dt
      if (t.left <= 0 && timers.includes(t)) {
        cancel(t)
        t.run()
      }
    }
    voice.update(dt)
    sound.update(dt)
    runPilot(dt)
    runFinish(dt)
    if (screen === "play" && game && !finishing) {
      // Burr thinks in what is left of the frame: more when asked, never while a card is in hand.
      if (mind.thinking && !view.holding) {
        const until = now + (wantHint !== null ? 7 : 2.4)
        do mind.step(4)
        while (mind.thinking && performance.now() < until)
      }
      answerHint(dt)
      noticeLost()
      noticeStill()
      if (!sheetOpen && !view.holding) idle += dt
      if (mind.stuck && !stuckShown && !view.moving && !view.holding && idle > 0.7) showStuck("stuck")
      else if (game.led > 0 && !guiding && idle > 0.5 && !view.moving && !mind.thinking) {
        // The paw leads on, until something new has come of it.
        const m = help.leads(game, mind)
        if (m !== null) {
          guiding = true
          view.showHint(m, 3)
        }
      } else if (guided && !guiding && idle > (game.taught < teaches(game.deal.mood) ? 2.4 : 10) && !view.moving && !mind.thinking) teach(game)
      else if (guiding && !view.hinting) {
        guiding = false
        idle = 0
      } else if (idle > 24) {
        idle = 0
        speak("calm")
      }
      if (!arcade.settings.hostClock) {
        if (view.clocked !== ownClock()) resize()
        refresh()
      }
    }
    view.update(dt)
    // An opaque screen covers the table: nothing under it needs drawing.
    if (screen === "games" || screen === "today" || screen === "book" || screen === "style") {
      lastFrame = 0
      return
    }
    // With nothing but breath and drifting motes, every other frame is enough.
    odd = !odd
    const lively = view.lively
    if (lively || odd) view.draw()
    govern(now, lively)
  })

  // ─── Host events ───────────────────────────────────────────────────────────

  function applySettings(): void {
    const el = document.documentElement
    el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    el.setAttribute("data-scheme", arcade.settings.scheme)
    view.calm = arcade.settings.reducedMotion
    view.dark = dark()
  }

  /** Draw the screen now shown again, where it is (new light, a new balance). */
  function again(): void {
    if (screen === "home") showHome()
    else if (screen === "games") showGames()
    else if (screen === "today") showToday()
    else if (screen === "book") showBook()
    else if (screen === "style") showStyle()
    else if (screen === "won") showWon(true)
    else if (screen === "stuck") showStuck(stuckWhy, true)
  }

  arcade.on("settings", () => {
    applySettings()
    resize()
    if (!arcade.over) again()
  })
  arcade.on("wallet", () => {
    if (screen === "style" || screen === "games") again()
  })
  arcade.on("owned", () => {
    if (screen === "style" || screen === "games") again()
  })
  arcade.on("problems", () => {
    // An offer shows only while it can be taken.
    if (screen === "won" || screen === "stuck") again()
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") show("Nearly time to go.")
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") show("I'll keep it just so.")
  })
  arcade.on("pause", () => {
    view.release()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => document.documentElement.removeAttribute("data-paused"))
  arcade.on("time-up", () => {
    // A game in progress is kept as it stands and comes back next visit; its round ends here.
    const kept = game !== null && !game.won
    if (game && !game.won) {
      seam.keep(game, isDaily())
      seam.endRound(game.home)
    } else seam.endRound(0)
    seam.timeUp()
    closeSheet()
    timers = []
    finishing = null
    if (view.flourishing) view.endFlourish()
    view.release()
    view.showHint(null)
    view.interactive = false
    view.rest()
    hudEl.hidden = true
    showEnd(kept)
    view.draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  if (arcade.settings.stress) {
    // The heaviest load there is: all fifty-two cards flying over the table at once, again and again.
    game = new Game({ variant: "classic", mood: "gentle", seed: 1 })
    screen = "play"
    screenEl.hidden = true
    resize()
    view.setGame(game, false)
    placeHud()
    view.stress()
    // Not a game: nothing to think about, nothing to win.
    game = null
    seam.beginRound()
    return
  }
  showHome()
  resize()

  void (async () => {
    const came = await seam.load()
    if (arcade.over) return
    if (came && screen === "home") showHome()
    const run = wanted as (() => void) | null
    wanted = null
    run?.()
  })().catch((error: unknown) => console.error("[fernpatience] could not load the save", error))
}
