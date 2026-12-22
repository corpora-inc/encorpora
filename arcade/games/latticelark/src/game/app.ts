// Latticelark: the screens, and the kit's events wired to them.
//
// Home (Play, the size, Choose, Today, Garden, Nest) → a puzzle → its card →
// the next. The save, rounds, the egg and the shop live in seam.ts, tested
// against a fake Arcade; the rules in core/; the picture in stage.ts. This
// file joins them.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Earn, findItem, type Item, nearness, type Shelf } from "../catalog.ts"
import { type Kind, kindKey, tiersOf } from "../core/bank.ts"
import { dailyKinds, dailyPuzzle, slotOf } from "../core/daily.ts"
import { Deck } from "../core/deck.ts"
import { DAY_PLANT, findPlant, nextStageAt, type Plant, PLANTS, type Stage as Growth, STAGES, stageOf } from "../core/plants.ts"
import { type Hint, notesToShow, type Outcome, Play } from "../core/play.ts"
import { hashSeed, Rng } from "../core/rng.ts"
import { deal, type Puzzle } from "../core/scramble.ts"
import { digitsOf, PATTERNS, type Pattern, SIZES, type Size } from "../core/shape.ts"
import { makeSong, type Note, singBack } from "../core/song.ts"
import type { Tier } from "../core/teach.ts"
import { bloomsFound, doneToday, kindFor, type Open, type Slot, stepUp, today, winsOf } from "../save.ts"
import { h, icon } from "./dom.ts"
import { ic, type IconName, numeral } from "./icons.ts"
import { paintEgg, paintItem } from "./item-art.ts"
import { homeLayout, type Insets, type PlayLayout, playLayout, type Rect } from "./layout.ts"
import { LINES, START } from "./lines.ts"
import { drawPlant } from "./plant-art.ts"
import { type EggAnswer, Seam, type ShopItem, type WinResult } from "./seam.ts"
import { Sound } from "./sound.ts"
import { Stage } from "./stage.ts"
import { drawSymbol, PICTURE_NAMES } from "./symbols.ts"
import { type Scheme, theme } from "./themes.ts"

type Screen = "home" | "choose" | "today" | "garden" | "nest" | "play" | "result" | "moment" | "end"
type Current = { slot: Slot; puzzle: Puzzle; turn: number; salt: number; date: string; play: Play; filledBefore: number; song: Note[] }

export const STRENGTH: readonly string[] = ["", "Seed", "Sprout", "Bud", "Bloom", "Briar"]
const PATTERN_NAME: Readonly<Record<Pattern, string>> = { plain: "Boxes", cross: "Diagonals", patch: "Patches", panes: "Windows" }
const SHELVES: readonly (readonly [Exclude<Shelf, "pattern">, string])[] = [
  ["bird", "Birds"],
  ["garden", "Gardens"],
  ["pics", "Pictures"],
]
/** Marks in the save: what has been shown once. */
const SEEN = { taught: 1 } as const

/** How long a problem's answer shows before the card comes back (a tap skips it). */
const MOMENT = 1.7

export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}
const sizeText = (n: number) => `${n}×${n}`

/** A button that answers when it is touched, not when it is let go; and to a keyboard, and to a script. */
function quick(el: HTMLButtonElement, run: () => void): HTMLButtonElement {
  let touched = false
  el.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()
    touched = true
    run()
  })
  el.addEventListener("click", (event) => {
    event.stopPropagation()
    if (!touched || event.detail === 0) run()
    touched = false
  })
  return el
}

export function startLatticelark(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Latticelark" })
  const hud = h("div", { class: "hud", attrs: { hidden: "" } })
  const screenEl = h("div", { class: "screen" })
  const sheet = h("div", { class: "sheet", attrs: { hidden: "", "data-modal": "" } })
  const handEl = h("div", { class: "guide", attrs: { hidden: "", "aria-hidden": "true" } })
  handEl.innerHTML = '<svg viewBox="0 0 48 56"><path d="M17 27V8a5 5 0 0 1 10 0v15l11 3c4 1 6 4 5 8l-3 12c-1 5-4 8-9 8h-7c-4 0-7-2-9-5L5 37c-2-3-1-6 1-7s5-1 7 1z"/></svg>'
  root.replaceChildren(canvas, hud, screenEl, sheet, handEl)

  const sound = new Sound(
    () => arcade.audio(),
    () => arcade.settings.sound,
  )
  const seam = new Seam(arcade)
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const scheme = (): Scheme => arcade.settings.scheme
  const stage = new Stage(canvas, theme("morning", scheme()))
  const rng = new Rng(Date.now() >>> 0)
  const deck = Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, new Deck<string>(v)])) as Record<keyof typeof LINES, Deck<string>>
  const starts = Object.fromEntries(Object.entries(START).map(([k, v]) => [k, new Deck<string>(v)])) as Record<string, Deck<string>>

  let screen: Screen = "home"
  let current: Current | null = null
  let layout: PlayLayout | null = null
  let shelf: Exclude<Shelf, "pattern"> = "bird"
  let pencil = false
  let quality = 1
  let sheetOpen = false
  /** The board takes no more: it is won, or time is up. */
  let locked = false

  // ─── Size, colours, places ─────────────────────────────────────────────────

  const insets = (): Insets => {
    const test = (globalThis as { latticelarkInsets?: Insets }).latticelarkInsets
    if (!test) return arcade.settings.safeArea
    for (const side of ["top", "right", "bottom", "left"] as const) document.documentElement.style.setProperty(`--arcade-safe-${side}`, `${test[side]}px`)
    return test
  }
  const put = (el: HTMLElement, r: Rect) => {
    el.style.left = `${r.x}px`
    el.style.top = `${r.y}px`
    el.style.width = `${r.w}px`
    el.style.height = `${r.h}px`
  }
  const picsFor = (n: Size): string | null => (n < 9 && seam.save.prefs.pics ? seam.wearing("pics") : null)

  const dress = () => {
    const t = theme(seam.wearing("garden"), scheme())
    const s = document.documentElement.style
    const vars: Record<string, string> = { ui: t.ui, "ui-ink": t.uiInk, accent: t.accent, "on-accent": t.onAccent, wood0: t.wood[0], wood1: t.wood[1], wood2: t.wood[2], vine: t.vine, pane: t.pane, "pane-alt": t.paneAlt, mine: t.mine, sky0: t.sky[0], sky1: t.sky[1], sky2: t.sky[2], hill: t.hills[2], peer: t.peer }
    for (const [k, v] of Object.entries(vars)) s.setProperty(`--${k}`, v)
    sound.bird = seam.wearing("bird")
    const n = stage.play?.shape.n ?? 4
    stage.dress(t, picsFor(n), sound.bird)
  }

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const dpr = Math.max(0.75, Math.min(2.5, window.devicePixelRatio || 1) * quality)
    stage.resize(w, hh, dpr)
    arrange()
    stage.draw()
  }

  /** Every place, from the frame and what is on it. */
  function arrange(): void {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const n = stage.play?.shape.n ?? 4
    const rs = root.style
    if (screen === "home") {
      const l = homeLayout(w, hh, insets(), n)
      stage.place(l.board, l.lark)
      for (const [k, r] of Object.entries({ logo: l.logo, play: l.play, sizes: l.sizes, tiles: l.tiles })) {
        for (const [a, v] of Object.entries(r)) rs.setProperty(`--${k}-${a}`, `${v}px`)
      }
      root.classList.toggle("wide", l.wide)
      return
    }
    const l = playLayout(w, hh, insets(), n, !arcade.settings.hostClock && arcade.clock.remaining !== null)
    layout = l
    root.classList.toggle("wide", l.wide)
    if (screen === "play") {
      glide = null
      stage.place(l.board, l.lark)
    } else clearCard(l, false)
    root.classList.toggle("wide", l.wide)
    if (l.wide) {
      const left = l.board.x + l.board.size + l.board.edge
      rs.setProperty("--card-x", `${left + 8}px`)
      rs.setProperty("--card-w", `${Math.max(250, l.menu.x + l.menu.w - left - 8)}px`)
    }
    placeHud()
  }

  /** The board moves up, and is a little smaller if it must be, so that the card under it hides none of it. */
  type Place = { board: PlayLayout["board"]; lark: PlayLayout["lark"] }
  let glide: { from: Place; to: Place; t: number } | null = null
  function clearCard(l: PlayLayout, slowly: boolean): void {
    const card = screenEl.querySelector<HTMLElement>(".card")
    let to: Place = { board: l.board, lark: l.lark }
    if (card && !l.wide) {
      const b = l.board
      const top = insets().top
      const floor = card.offsetTop - b.edge - 6
      if (b.y + b.size > floor) {
        const size = Math.min(b.size, floor - top - b.edge - 46)
        const y = Math.min(b.y, floor - size)
        const s = Math.min(l.lark.s, (y - b.edge - top) * 1.04)
        to = { board: { ...b, x: b.x + (b.size - size) / 2, y, size, cell: size / b.n }, lark: { ...l.lark, x: Math.max(l.lark.x, b.x + (b.size - size) / 2 + s * 0.4), y: y - b.edge + 1, s } }
      }
    }
    const from: Place = { board: stage.board, lark: stage.lark }
    if (slowly && !stage.calm && (from.board.y !== to.board.y || from.board.size !== to.board.size)) glide = { from, to, t: 0 }
    else {
      glide = null
      stage.place(to.board, to.lark)
    }
  }
  const gliding = (dt: number) => {
    if (!glide) return
    glide.t = Math.min(1, glide.t + dt / 0.26)
    const { from, to } = glide
    const e = 1 - (1 - glide.t) ** 3
    const mix = (a: number, b: number) => a + (b - a) * e
    const size = mix(from.board.size, to.board.size)
    stage.place(
      { ...to.board, x: mix(from.board.x, to.board.x), y: mix(from.board.y, to.board.y), size, cell: size / to.board.n },
      { x: mix(from.lark.x, to.lark.x), y: mix(from.lark.y, to.lark.y), s: mix(from.lark.s, to.lark.s) },
    )
    if (glide.t >= 1) glide = null
  }

  // ─── What is on the screen in play ─────────────────────────────────────────

  const el = {
    menu: quick(h("button", { class: "hud-btn menu-btn", label: "Menu" }, ic("menu")), () => openMenu()),
    clock: h("div", { class: "clock", label: "Time left" }),
    bubble: h("button", { class: "bubble", attrs: { "aria-live": "polite" } }),
    keys: h("div", { class: "keys" }),
    erase: quick(h("button", { class: "tool erase", label: "Rub out" }, ic("erase")), () => erase()),
    undo: quick(h("button", { class: "tool undo", label: "Undo" }, ic("undo"), h("span", { text: "Undo" })), () => undo()),
    notes: quick(h("button", { class: "tool notes", label: "Notes", attrs: { "aria-pressed": "false" } }, ic("pencil"), h("span", { text: "Notes" })), () => toggleNotes()),
    hint: quick(h("button", { class: "tool hint", label: "Hint" }, ic("bulb"), h("span", { text: "Hint" })), () => hint()),
  }
  quick(el.bubble, () => {
    if (hintNow) hint()
    else hideBubble()
  })
  hud.append(el.menu, el.clock, el.bubble, el.keys, el.undo, el.notes, el.hint, el.erase)
  let keyEls: HTMLButtonElement[] = []

  const token = (d: number): SVGSVGElement | HTMLCanvasElement => {
    const set = stage.pics
    return set ? icon(22, (g, s) => drawSymbol(g, set, d, s / 2, s / 2, s * 0.96), "said") : numeral(d, "said")
  }
  const nameOf = (d: number) => (stage.pics ? (PICTURE_NAMES[stage.pics]?.[d - 1] ?? String(d)) : String(d))

  function buildKeys(): void {
    const play = stage.play
    if (!play) return
    const set = stage.pics
    keyEls = Array.from({ length: play.shape.n }, (_, i) => {
      const d = i + 1
      const face = set ? icon(64, (g, s) => drawSymbol(g, set, d, s / 2, s / 2, s * 0.94), "key-pic") : numeral(d, "key-num")
      return quick(h("button", { class: "key", attrs: { "data-digit": String(d) } }, h("span", { class: "face" }, face), h("span", { class: "still" }, h("i", {})), h("span", { class: "home-mark" }, ic("check"))), () => press(d))
    })
    el.keys.replaceChildren(...keyEls)
  }

  function placeHud(): void {
    const l = layout
    if (!l) return
    put(el.menu, l.menu)
    if (l.clock) put(el.clock, l.clock)
    el.clock.hidden = !l.clock
    put(el.bubble, l.bubble)
    l.keys.forEach((r, i) => {
      const k = keyEls[i]
      if (!k) return
      put(k, r)
      k.style.setProperty("--f", `${Math.min(r.w * 0.82, r.h * 0.74)}px`)
    })
    for (const [name, r] of [["erase", l.erase], ["undo", l.undo], ["notes", l.notes], ["hint", l.hint]] as const) {
      put(el[name], r)
      el[name].classList.toggle("bare", r.w < 92)
      el[name].classList.toggle("tall", r.h > r.w * 1.3)
    }
    fitWords()
  }

  const refresh = () => {
    const play = stage.play
    if (!play || !current) return
    for (const [i, k] of keyEls.entries()) {
      const d = i + 1
      const need = play.need(d)
      k.classList.toggle("held", stage.hand === d)
      k.classList.toggle("home", need === 0)
      k.style.setProperty("--left", String(1 - need / play.shape.n))
      const label = `${nameOf(d)}, ${need === 0 ? "all in" : `${need} to go`}`
      if (k.getAttribute("aria-label") !== label) k.setAttribute("aria-label", label)
      k.setAttribute("aria-pressed", String(stage.hand === d))
    }
    el.keys.classList.toggle("pencil", pencil)
    el.notes.classList.toggle("on", pencil)
    el.notes.setAttribute("aria-pressed", String(pencil))
    el.undo.disabled = !play.canUndo
    const c = stage.chosen
    const n = play.shape.n
    const says = c < 0 ? `${play.left} squares to go` : `Row ${Math.floor(c / n) + 1}, column ${(c % n) + 1}, ${play.val[c] ? nameOf(play.val[c] as number) : play.note[c] ? `notes ${digitsOf(play.note[c] as number).map(nameOf).join(" ")}` : "empty"}`
    if (canvas.getAttribute("aria-label") !== says) canvas.setAttribute("aria-label", says)
    stage.touch()
  }

  // ─── The bubble ────────────────────────────────────────────────────────────

  let bubbleFor = 0
  let sinceLine = 99
  function say(text: string, seconds = 3.2, dots = 0): void {
    const parts = text.split(/(\{\d\})/).filter(Boolean)
    const words = h("span", { class: "words" }, ...parts.map((p) => (/^\{\d\}$/.test(p) ? token(Number(p[1])) : p)))
    el.bubble.replaceChildren(words, ...(dots ? [h("span", { class: "dots", attrs: { "aria-hidden": "true" } }, ...[1, 2, 3].map((i) => h("i", { class: i <= dots ? "on" : "" })))] : []))
    el.bubble.setAttribute("aria-label", text.replace(/\{(\d)\}/g, (_, d: string) => nameOf(Number(d))))
    el.bubble.classList.add("on")
    fitWords()
    bubbleFor = seconds
    sinceLine = 0
  }
  /** On a small frame a long line takes smaller letters rather than leave its bubble, and the clock's place while it is said. */
  function fitWords(): void {
    const on = el.bubble.classList.contains("on")
    const l = layout
    hud.classList.toggle("talking", on && l?.clock != null && l.bubble.x + l.bubble.w > l.clock.x)
    const words = el.bubble.querySelector<HTMLElement>(".words")
    if (!on || !words) return
    el.bubble.style.fontSize = ""
    for (let px = 14; px >= 12 && words.offsetHeight > el.bubble.clientHeight - 2; px--) el.bubble.style.fontSize = `${px}px`
  }
  function hideBubble(): void {
    bubbleFor = 0
    hud.classList.remove("talking")
    el.bubble.classList.remove("on")
  }
  const line = (from: keyof typeof LINES, chance = 1, gap = 5) => {
    if (hintNow || sinceLine < gap || rng.next() > chance) return
    say(deck[from].draw(rng))
  }

  // ─── Starting ──────────────────────────────────────────────────────────────

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    screen = next
    closeSheet()
    const menu = next === "choose" || next === "today" || next === "garden" || next === "nest"
    if (menu && stage.boardShown) stage.fx.clear()
    stage.boardShown = !menu
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }
  const hideHud = () => {
    hud.hidden = true
    handEl.hidden = true
    dropHint()
    hideBubble()
  }

  const begin = (c: Omit<Current, "filledBefore" | "song">, back: boolean) => {
    if (arcade.over) return
    closeSheet()
    if (current) seam.endRound(Math.max(0, current.play.filled - current.filledBefore))
    seam.endRound(0)
    sound.hush()
    current = { ...c, filledBefore: c.play.filled, song: makeSong(hashSeed(c.puzzle.givens.join("")), c.play.shape.units.length) }
    locked = false
    pencil = false
    finishIn = -1
    screen = "play"
    screenEl.hidden = true
    screenEl.replaceChildren()
    hud.hidden = false
    hideBubble()
    stage.pics = picsFor(c.play.shape.n)
    stage.birdShown = true
    stage.boardShown = true
    stage.tell = seam.save.prefs.tell
    stage.setPlay(c.play)
    if (seam.save.prefs.auto && !back) c.play.fillNotes()
    buildKeys()
    arrange()
    refresh()
    sinceTouch = 0
    sinceLine = 99
    sound.start()
    const special = c.play.shape.units.flatMap((u) => (u.kind === "diag" || u.kind === "pane" ? [u.cells] : []))
    if (special.length > 0) stage.point(special)
    if (back) line("back")
    else say((starts[c.puzzle.kind.pattern] as Deck<string>).draw(rng), 4)
    stage.perch.do(back ? "nod" : "bow")
    seam.beginRound()
    keep()
    if (c.play.won) onWon()
  }
  const keep = () => {
    if (!current || current.play.won) return
    seam.keep(current.slot, { kind: current.puzzle.kind, turn: current.turn, salt: current.salt, date: current.date }, current.play)
  }

  /** A square filled or a note made: worth keeping when another puzzle is chosen. */
  const begun = (o: Open): boolean => {
    const p = deal(o.kind, o.turn, o.salt)
    const play = new Play(p.shape, p.givens, p.solution)
    const empty = play.filled
    return play.restore(o.game) && (play.filled > empty || (!seam.save.prefs.auto && play.note.some((n) => n !== 0)))
  }
  /** A puzzle of this kind: the one that waits, half done, or (`another`) always a new one. Nothing begun is lost. */
  const fresh = (kind: Kind, another = false) => {
    const slot = String(kind.size) as Slot
    const now = seam.save.open[slot]
    if (now) {
      if (!another && kindKey(now.kind) === kindKey(kind) && carryOn(slot)) return
      if (begun(now)) seam.setAside(slot)
      else seam.drop(slot)
    }
    const kept = another ? undefined : seam.waiting(kind)
    seam.save.prefs.size = kind.size
    seam.save.prefs.pattern[kind.size] = kind.pattern
    seam.save.prefs.tier[kind.size] = kind.tier
    if (kept) {
      seam.takeUp(kept)
      if (carryOn(slot)) return
      seam.drop(slot)
    }
    const turn = seam.turn(kind.size)
    const salt = seam.save.salt
    const puzzle = deal(kind, turn, salt)
    begin({ slot, puzzle, turn, salt, date: "", play: new Play(puzzle.shape, puzzle.givens, puzzle.solution) }, false)
  }
  /** Put an open puzzle back. False if it no longer fits (another day, a changed bank). */
  const carryOn = (slot: Slot): boolean => {
    const o = seam.save.open[slot]
    if (!o || (o.date && o.date !== today())) return false
    const puzzle = o.date ? dailyPuzzle(o.date, slotOf(o.kind.size)) : deal(o.kind, o.turn, o.salt)
    const play = new Play(puzzle.shape, puzzle.givens, puzzle.solution)
    if (kindKey(puzzle.kind) !== kindKey(o.kind) || !play.restore(o.game)) return false
    seam.save.prefs.size = o.kind.size
    begin({ slot, puzzle, turn: o.turn, salt: o.salt, date: o.date, play }, true)
    return true
  }
  const wish = (n: Size) => kindFor(seam.save, n, (p) => seam.patternOpen(p))
  const openAt = (n: Size): Open | undefined => seam.save.open[String(n) as Slot]
  const playSize = (n: Size) => {
    if (openAt(n) && carryOn(String(n) as Slot)) return
    fresh(wish(n))
  }
  const playToday = (n: Size) => {
    const slot = `d${n}` as Slot
    if (seam.save.open[slot] && carryOn(slot)) return
    const date = today()
    const puzzle = dailyPuzzle(date, slotOf(n))
    begin({ slot, puzzle, turn: 0, salt: 0, date, play: new Play(puzzle.shape, puzzle.givens, puzzle.solution) }, false)
  }
  const leave = (to: () => void) => {
    if (current) {
      if (!current.play.won) keep()
      seam.endRound(Math.max(0, current.play.filled - current.filledBefore))
    }
    sound.hush()
    current = null
    hideHud()
    to()
  }

  // ─── In play ───────────────────────────────────────────────────────────────

  let hintNow: Hint | null = null
  let hintStep = 0
  let sinceTouch = 0
  let quietNext = 45

  const canPlay = () => screen === "play" && current !== null && !locked && !sheetOpen && !arcade.over && !arcade.paused

  function touched(): void {
    sinceTouch = 0
    handEl.hidden = true
  }
  function dropHint(): void {
    if (!hintNow) return
    hintNow = null
    hintStep = 0
    stage.hint = null
    el.hint.classList.remove("on")
    hideBubble()
    stage.touch()
  }

  /** A number's key. With a square chosen, it goes in; with none, it is taken in hand for the squares touched next. */
  function press(d: number): void {
    if (!canPlay() || !current) return
    touched()
    const play = current.play
    dropHint()
    if (stage.hand === d) {
      stage.hand = 0
      stage.hover = -1
      sound.choose()
      refresh()
      return
    }
    const c = stage.chosen
    if (stage.hand === 0 && c >= 0 && !play.isGiven(c)) {
      enter(c, d)
      return
    }
    stage.hand = d
    stage.choose(-1)
    sound.put(d)
    refresh()
  }

  function enter(c: number, d: number): void {
    if (!current) return
    const { play } = current
    const auto = seam.save.prefs.auto
    if (pencil) {
      if (play.val[c]) {
        sound.no()
        return
      }
      const out = play.pencil(c, d)
      sound.pencil(((play.note[c] as number) >> (d - 1)) % 2 === 1)
      after(out)
      return
    }
    after(play.put(c, d, auto))
  }

  function erase(): void {
    if (!canPlay() || !current) return
    touched()
    dropHint()
    const c = stage.chosen
    if (c < 0) {
      stage.hand = 0
      refresh()
      return
    }
    after(current.play.erase(c, seam.save.prefs.auto))
  }
  function undo(redo = false): void {
    if (!canPlay() || !current) return
    touched()
    dropHint()
    const out = redo ? current.play.redo() : current.play.undo()
    if (out.kind === "none") return
    if (out.cell >= 0 && stage.hand === 0) stage.choose(out.cell)
    after(out)
  }
  function toggleNotes(): void {
    if (!canPlay()) return
    touched()
    dropHint()
    pencil = !pencil
    sound.pencil(pencil)
    refresh()
  }

  /** Every move ends here: the sound, the picture, the bird, the save. */
  function after(out: Outcome): void {
    if (!current) return
    const { play, song } = current
    if (out.kind === "none") {
      sound.no()
      return
    }
    if (out.kind === "put" || out.kind === "hint") {
      stage.popped(out.cell)
      if (out.clash.length > 0) {
        sound.clash()
        stage.perch.do("tilt")
        line("clash", 0.6)
      } else sound.put(out.digit)
    } else if (out.kind === "erase") sound.erase()
    else if (out.kind === "undo" || out.kind === "redo") sound.undo()
    if (out.bloomed.length > 0 && !out.won) {
      stage.bloom(out.bloomed, out.cell)
      sound.bloom(out.bloomed.length)
      const sung = singBack(song, play.bloomed.size)
      stage.perch.sing(sound.sing(sung, 0.17, false, 0.12))
      stage.perch.rejoice()
      if (out.bloomed.length > 1) line("double", 1, 2)
      else if (play.left > 0 && play.left <= 3 && play.shape.n > 4) line("last", 0.7)
      else line("bloom", play.bloomed.size <= 1 ? 1 : 0.35)
    }
    if (out.digitDone > 0 && !out.won) {
      stage.shineAll(out.digitDone)
      if (stage.hand === out.digitDone) stage.hand = 0
      if (out.bloomed.length === 0) {
        sound.digitDone(out.digitDone)
        if (play.shape.n > 4 && !hintNow && sinceLine > 4 && !stage.pics) say(deck.number.draw(rng).replace("{d}", `{${out.digitDone}}`))
      }
    }
    if (out.full && !out.won) {
      say(deck.nearly.draw(rng), 6)
      el.hint.classList.add("nudge")
      stage.perch.do("peek")
    } else el.hint.classList.remove("nudge")
    refresh()
    if (out.won) onWon()
    else keep()
  }

  /** Where to look; why; then the bird does it. Any other move puts the hint away. */
  function hint(): void {
    if (!canPlay() || !current) return
    touched()
    const { play } = current
    el.hint.classList.remove("nudge")
    if (!hintNow) {
      const next = play.hint()
      if (!next) return
      hintNow = next
      hintStep = 1
      stage.hand = 0
      stage.choose(-1)
      stage.hint = { cells: new Set(next.look.cells), because: new Set(), targets: new Set(), notes: new Map(), digits: 0, put: 0 }
      say(next.look.say, 1e9, 1)
      sound.look()
      stage.perch.do("peek")
      el.hint.classList.add("on")
      const first = next.look.cells[Math.floor(next.look.cells.length / 2)]
      if (first !== undefined) stage.perch.look(0, 0.8)
    } else if (hintStep === 1) {
      hintStep = 2
      const w = hintNow
      stage.hint = {
        cells: new Set(w.look.cells),
        because: new Set(w.why.cells.filter((c) => w.clear < 0 || c !== w.clear)),
        targets: new Set(w.why.targets),
        notes: notesToShow(play.shape, play.val, play.removed, w),
        digits: w.why.digits,
        put: w.step?.put || w.clear >= 0 ? 1 : 0,
      }
      say(w.why.say, 1e9, 2)
      sound.why()
      stage.perch.do("nod")
    } else {
      const w = hintNow
      dropHint()
      const out = play.follow(w)
      if (out.kind === "note") sound.pencil(true)
      const to = w.clear >= 0 ? w.clear : (w.step?.put?.cell ?? w.why.targets[0] ?? -1)
      after(out)
      if (!out.won) stage.choose(to)
    }
    refresh()
  }

  // ─── Won ───────────────────────────────────────────────────────────────────

  let won: { result: WinResult; kind: Kind; date: string; answer: EggAnswer | null; up: Kind | null } | null = null
  let finishIn = -1

  function onWon(): void {
    if (!current || locked) return
    locked = true
    const { play, puzzle, slot, date, song } = current
    dropHint()
    handEl.hidden = true
    const result = seam.win(slot, puzzle.kind, date, play, Math.max(1, play.filled - current.filledBefore))
    seam.see(SEEN.taught)
    seam.offerEgg()
    won = { result, kind: puzzle.kind, date, answer: null, up: date ? null : stepUp(seam.save, puzzle.kind) }
    const beats = song.reduce((n, x) => n + x.beats, 0)
    const seconds = sound.sing(song, Math.max(0.13, Math.min(0.26, 5.4 / beats)), true, 0.25)
    stage.finale(arcade.settings.reducedMotion ? 0.6 : 2.1)
    stage.perch.sing(seconds)
    sound.bloom(3)
    say(deck.won.draw(rng), 9)
    refresh()
    finishIn = arcade.settings.reducedMotion ? 0.9 : 2.3
  }
  /** The card. A tap during the finale brings it at once. */
  const finish = () => {
    finishIn = -1
    stage.settle()
    showResult(false)
  }

  // ─── Pictures ──────────────────────────────────────────────────────────────

  const plantPic = (p: Plant, size: number, growth: Growth, cls = "plant-pic") => icon(size, (g, s) => drawPlant(g, p, s / 2, s * 0.9, s * 0.92, growth), cls)
  const itemPic = (item: Item, size: number, cls = "item-pic") => icon(size, (g, s) => paintItem(g, item, s, scheme(), stage.theme), cls)
  const close = (run: () => void) => h("button", { class: "round close", label: "Close", on: run }, ic("close"))
  const seeds = () => h("div", { class: "badge", label: "Seeds" }, ic("seed"), h("span", { text: format(seam.save.seeds) }))
  const points = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "badge", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }
  const say2 = (kind: Kind) => `${kind.pattern === "plain" ? "" : `${PATTERN_NAME[kind.pattern]} · `}${STRENGTH[kind.tier]}`
  const buds = (tier: number) => h("span", { class: "buds", attrs: { "aria-hidden": "true" } }, ...[1, 2, 3, 4, 5].map((i) => h("i", { class: i <= tier ? "on" : "" })))

  // ─── Home ──────────────────────────────────────────────────────────────────

  let demoIn = 0.8
  const demo = () => {
    const kind = wish(seam.save.prefs.size)
    const p = deal(kind.size === 9 ? { ...kind, tier: tiersOf(9, kind.pattern)[0] as Tier } : kind, rng.int(500), rng.int(1e9))
    stage.pics = picsFor(kind.size)
    stage.setPlay(new Play(p.shape, p.givens, p.solution))
    demoIn = 0.9
  }

  function showHome(): void {
    hideHud()
    closeSheet()
    won = null
    screen = "home"
    stage.birdShown = true
    demo()
    const size = seam.save.prefs.size
    const open = openAt(size)
    const kind = open?.kind ?? wish(size)
    const play = h(
      "button",
      { class: "primary play", on: () => playSize(seam.save.prefs.size) },
      ic("play"),
      h("span", { class: "play-text" }, h("span", { class: "play-label", text: open ? "Continue" : "Play" }), h("span", { class: "play-sub", text: `${sizeText(size)} · ${say2(kind)}` })),
    )
    const sizes = h(
      "div",
      { class: "sizes", attrs: { role: "group", "aria-label": "Size" } },
      ...SIZES.map((n) =>
        h(
          "button",
          {
            class: `size${n === size ? " on" : ""}`,
            label: `${n} by ${n}${openAt(n) ? ", one open" : ""}`,
            on: () => {
              if (seam.save.prefs.size === n) return
              seam.save.prefs.size = n
              void seam.store()
              sound.click()
              showHome()
              screenEl.querySelector<HTMLButtonElement>(".size.on")?.focus({ preventScroll: true })
            },
            attrs: { "aria-pressed": String(n === size) },
          },
          h("span", { text: sizeText(n) }),
          openAt(n) ? h("i", { class: "open-dot" }) : null,
        ),
      ),
    )
    const done = doneToday(seam.save, today())
    const tile = (cls: string, name: IconName, text: string, run: () => void, mark: HTMLElement | null = null) => h("button", { class: `tile ${cls}`, on: run }, ic(name), h("span", { class: "tile-text", text }), mark)
    setScreen(
      "home",
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Latticelark" } }, h("span", { text: "Latticelark" })),
      h("div", { class: "home-play" }, play),
      sizes,
      h(
        "div",
        { class: "tiles" },
        tile("choose-tile", "choose", "Choose", () => showChoose()),
        tile("today-tile", "day", "Today", () => showToday(), h("span", { class: "threes", attrs: { "aria-hidden": "true" } }, ...[0, 1, 2].map((i) => h("i", { class: done & (1 << i) ? "on" : "" })))),
        tile("garden-tile", "flower", "Garden", () => showGarden()),
        tile("nest-tile", "bird", "Nest", () => showNest()),
      ),
    )
    dress()
    arrange()
  }

  // ─── Choose ────────────────────────────────────────────────────────────────

  let choice: Kind = { size: 4, pattern: "plain", tier: 1 }
  const halfDone = (k: Kind): boolean => {
    const o = openAt(k.size)
    return (o !== undefined && kindKey(o.kind) === kindKey(k)) || seam.waiting(k) !== undefined
  }
  function showChoose(keepChoice = false): void {
    hideHud()
    stage.birdShown = false
    if (!keepChoice) choice = openAt(seam.save.prefs.size)?.kind ?? wish(seam.save.prefs.size)
    const { size } = choice
    const change = (next: Partial<Kind>, focus: string) => {
      const k = { ...choice, ...next }
      if (tiersOf(k.size, k.pattern).length === 0) k.pattern = "plain"
      const tiers = tiersOf(k.size, k.pattern)
      if (!tiers.includes(k.tier)) k.tier = [...tiers].reverse().find((t) => t <= k.tier) ?? (tiers[0] as Tier)
      choice = k
      sound.click()
      showChoose(true)
      screenEl.querySelector<HTMLButtonElement>(focus)?.focus({ preventScroll: true })
    }
    const shop = new Map(seam.shop("pattern").map((s) => [s.item.id, s]))
    const patterns = PATTERNS.map((p) => {
      const entry = shop.get(p) as ShopItem
      const there = tiersOf(size, p).length > 0
      const pic = itemPic(entry.item, 56, "pattern-pic")
      if (entry.have) {
        return h("button", { class: `option pattern${choice.pattern === p ? " on" : ""}`, disabled: !there, label: there ? PATTERN_NAME[p] : `${PATTERN_NAME[p]}, on 9 by 9`, attrs: { "data-pattern": p, "aria-pressed": String(choice.pattern === p) }, on: () => change({ pattern: p }, `[data-pattern=${p}]`) }, pic, h("span", { class: "option-name", text: there ? PATTERN_NAME[p] : "9×9 only" }))
      }
      const buy = entry.action === "buy"
      return h(
        "button",
        { class: "option pattern shut", disabled: !buy, label: `${PATTERN_NAME[p]}, ${earnLabel(entry.item.earn)}${entry.price === null ? "" : `, or ${format(entry.price)} points`}`, attrs: { "data-pattern": p }, on: () => void buyItem(entry.item, () => showChoose(true)) },
        pic,
        ...wants(entry),
      )
    })
    const tiers = tiersOf(size, choice.pattern).map((t) =>
      h("button", { class: `option tier${choice.tier === t ? " on" : ""}`, label: `${STRENGTH[t]}, strength ${t}${halfDone({ ...choice, tier: t }) ? ", one open" : ""}`, attrs: { "data-tier": String(t), "aria-pressed": String(choice.tier === t) }, on: () => change({ tier: t }, `[data-tier="${t}"]`) }, buds(t), h("span", { class: "option-name", text: STRENGTH[t] as string }), halfDone({ ...choice, tier: t }) ? h("i", { class: "open-dot" }) : null),
    )
    const pics = seam.save.prefs.pics
    const same = halfDone(choice)
    setScreen(
      "choose",
      h("div", { class: "bar" }, h("div", { class: "seg", attrs: { role: "group", "aria-label": "Size" } }, ...SIZES.map((n) => h("button", { class: `seg-btn${n === size ? " on" : ""}`, text: sizeText(n), label: `${n} by ${n}`, attrs: { "data-size": String(n), "aria-pressed": String(n === size) }, on: () => change({ size: n }, `[data-size="${n}"]`) }))), close(() => showHome())),
      h(
        "div",
        { class: "choose-body" },
        h("div", { class: "options patterns", attrs: { role: "group", "aria-label": "Pattern" } }, ...patterns),
        h("div", { class: "options tiers", attrs: { role: "group", "aria-label": "Strength" } }, ...tiers),
        h(
          "div",
          { class: "choose-foot" },
          size < 9
            ? h(
                "button",
                {
                  class: "secondary faces",
                  label: pics ? "Pictures. Change to numbers" : "Numbers. Change to pictures",
                  on: () => {
                    seam.save.prefs.pics = !pics
                    void seam.store()
                    change({}, ".faces")
                  },
                },
                h("span", { class: `face-side${pics ? " on" : ""}` }, icon(30, (g, s) => drawSymbol(g, seam.wearing("pics"), 1, s / 2, s / 2, s * 0.92))),
                h("span", { class: `face-side${pics ? "" : " on"}` }, numeral(3)),
              )
            : null,
          h("button", { class: "primary go", on: () => fresh(choice) }, ic("play"), h("span", { text: same ? "Continue" : "Play" })),
        ),
      ),
    )
  }

  // ─── Today ─────────────────────────────────────────────────────────────────

  function showToday(): void {
    hideHud()
    stage.birdShown = false
    const date = today()
    const done = doneToday(seam.save, date)
    const cards = dailyKinds(date).map((kind, i) => {
      const ready = (done & (1 << i)) !== 0
      const open = seam.save.open[`d${kind.size}` as Slot]?.date === date
      const pattern = findItem("pattern", kind.pattern) as Item
      return h(
        "button",
        { class: `day-card${ready ? " done" : ""}${!ready && !dailyKinds(date).some((_, j) => j < i && !(done & (1 << j))) ? " primary-look" : ""}`, on: () => playToday(kind.size), label: `${kind.size} by ${kind.size}, ${say2(kind)}${ready ? ", done" : open ? ", open" : ""}` },
        itemPic(pattern, 48, "pattern-pic"),
        h("span", { class: "day-text" }, h("span", { class: "day-size", text: sizeText(kind.size) }), h("span", { class: "day-kind", text: say2(kind) })),
        h("span", { class: "day-mark" }, ready ? ic("flower") : ic(open ? "next" : "play")),
      )
    })
    const [y, m, d] = date.split("-").map(Number) as [number, number, number]
    const first = new Date(y, m - 1, 1)
    const length = new Date(y, m, 0).getDate()
    const bits = seam.save.daily.months[date.slice(0, 7)] ?? 0
    const lead = first.getDay()
    const cells = Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => {
      const n = i - lead + 1
      if (n < 1 || n > length) return h("span", { class: "date blank" })
      const bloom = (bits >> (n - 1)) & 1
      return h("span", { class: `date${n === d ? " now" : ""}${bloom ? " bloom" : ""}${n > d ? " later" : ""}` }, bloom ? icon(26, (g, s) => drawPlantHead(g, s)) : h("span", { text: String(n) }))
    })
    const month = new Intl.DateTimeFormat(arcade.settings.locale, { month: "long" }).format(first)
    setScreen(
      "today",
      h("div", { class: "bar" }, h("div", { class: "bar-title", text: "Today" }), close(() => showHome())),
      h(
        "div",
        { class: "today-body" },
        h("div", { class: "day-cards" }, ...cards),
        h("div", { class: "month", label: `${seam.save.daily.days} days in bloom` }, h("div", { class: "month-head" }, h("span", { text: month }), h("span", { class: "badge small" }, ic("flower"), h("span", { text: format(seam.save.daily.days) }))), h("div", { class: "dates", attrs: { style: `--rows:${cells.length / 7}` } }, ...cells)),
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".primary-look, .day-card")?.focus({ preventScroll: true })
  }
  const dayLily = findPlant(DAY_PLANT) as Plant
  const drawPlantHead = (g: CanvasRenderingContext2D, s: number) => {
    g.save()
    g.beginPath()
    g.rect(0, 0, s, s)
    g.clip()
    drawPlant(g, dayLily, s / 2, s * 1.9, s * 2.05, 2, 0, "#00000000")
    g.restore()
  }

  // ─── The garden ────────────────────────────────────────────────────────────

  function showGarden(): void {
    hideHud()
    stage.birdShown = false
    const save = seam.save
    const beds = PLANTS.map((p) => {
      const wins = winsOf(save, p.key)
      const growth = stageOf(wins)
      return h(
        "button",
        { class: `bed s${growth} n${p.size}`, label: wins > 0 ? `${p.name}, ${["", "sprouting", "in bloom", "grand", "golden"][growth]}` : "An empty bed", attrs: { "data-plant": p.key }, on: () => openPlant(p) },
        plantPic(p, 60, growth),
      )
    })
    const grid = h("div", { class: "beds" }, ...beds)
    setScreen("garden", h("div", { class: "bar" }, h("div", { class: "bar-title", text: `${bloomsFound(save)} of ${PLANTS.length} beds` }), seeds(), close(() => showHome())), grid)
    fitBeds(grid)
    screenEl.querySelector<HTMLButtonElement>(".close")?.focus({ preventScroll: true })
  }
  /** As many columns as make the beds largest. */
  const fitBeds = (grid: HTMLElement) => {
    const w = grid.clientWidth
    const hh = grid.clientHeight
    let best = { cols: 5, side: 0, worth: 0 }
    for (let cols = 4; cols <= 12; cols++) {
      const rows = Math.ceil(PLANTS.length / cols)
      const side = Math.min((w - 4 * (cols - 1)) / cols, (hh - 4 * (rows - 1)) / rows)
      // Whole rows look planted; a last row of two looks left over.
      const worth = side * (PLANTS.length % cols === 0 ? 1.12 : 1)
      if (worth > best.worth) best = { cols, side, worth }
    }
    grid.style.setProperty("--cols", String(best.cols))
    grid.style.setProperty("--side", `${Math.floor(Math.min(best.side, 164))}px`)
  }

  function openPlant(p: Plant): void {
    sound.click()
    const wins = winsOf(seam.save, p.key)
    const growth = stageOf(wins)
    const next = nextStageAt(wins)
    const kind = p.kind
    const can = kind !== null && seam.patternOpen(kind.pattern)
    const where = kind ? `${sizeText(kind.size)} · ${say2(kind)}` : "Today’s puzzles"
    openSheet(
      "plant-page",
      h("div", { class: "plant-big" }, plantPic(p, 132, growth, "plant-pic big")),
      h(
        "div",
        { class: "plant-words" },
        h("div", { class: "plant-name", text: wins > 0 ? p.name : "Nothing here yet" }),
        h("div", { class: "plant-where", text: where }),
        h("div", { class: "grow", label: next === null ? `Golden, ${wins} grown` : `${wins} of ${next}` }, ...STAGES.map((s, i) => h("span", { class: `grow-step${wins >= s ? " on" : ""}` }, h("i", { attrs: { style: `--fill:${Math.round(Math.min(1, Math.max(0, (wins - (STAGES[i - 1] ?? 0)) / (s - (STAGES[i - 1] ?? 0)))) * 100)}%` } }), h("span", { text: String(s) })))),
        kind === null ? h("button", { class: "primary", on: () => showToday() }, ic("day"), h("span", { text: "Today" })) : can ? h("button", { class: "primary", on: () => fresh(kind) }, ic("play"), h("span", { text: "Play" })) : h("div", { class: "plant-shut" }, ic("lock"), h("span", { text: `${PATTERN_NAME[kind.pattern]}: ${earnLabel((findItem("pattern", kind.pattern) as Item).earn)}` })),
      ),
    )
  }

  // ─── The nest: birds, gardens, pictures ────────────────────────────────────

  function earnLabel(earn: Earn): string {
    if (!earn) return ""
    if ("seeds" in earn) return `${format(earn.seeds)} seeds`
    if ("wins" in earn) return `${format(earn.wins)} puzzles`
    if ("plants" in earn) return `${format(earn.plants)} beds`
    return `${format(earn.days)} days`
  }
  const earnIcon = (earn: Exclude<Earn, null>): IconName => ("seeds" in earn ? "seed" : "wins" in earn ? "choose" : "plants" in earn ? "flower" : "day")
  const wants = (entry: ShopItem): HTMLElement[] => {
    const earn = entry.item.earn
    if (entry.have || !earn) return []
    const need = "seeds" in earn ? earn.seeds : "wins" in earn ? earn.wins : "plants" in earn ? earn.plants : earn.days
    const out = [h("span", { class: "earn" }, h("i", { attrs: { style: `--fill:${Math.round(nearness(seam.save, earn) * 100)}%` } }), ic(earnIcon(earn)), h("span", { text: format(need) }))]
    if (entry.price !== null) out.push(h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(entry.price) })))
    return out
  }
  const buyItem = async (item: Item, again: () => void) => {
    const answer = await seam.buy(item.shelf, item.id)
    if (answer === "bought") sound.good()
    else if (answer !== null && answer !== "declined") console.warn(`[latticelark] the host did not sell ${item.id} (${answer})`)
    dress()
    again()
    await seam.settled()
    if (screen === "nest" || screen === "choose") again()
  }

  function showNest(): void {
    hideHud()
    stage.birdShown = false
    const items = seam.shop(shelf)
    const on = seam.wearing(shelf)
    const worn = items.find((e) => e.item.id === on)?.item as Item
    const tabs = h(
      "div",
      { class: "seg", attrs: { role: "tablist" } },
      ...SHELVES.map(([id, name]) =>
        h("button", {
          class: `seg-btn${id === shelf ? " on" : ""}`,
          text: name,
          attrs: { role: "tab", "aria-selected": String(id === shelf) },
          on: () => {
            if (id === shelf) return
            shelf = id
            sound.click()
            showNest()
            screenEl.querySelector<HTMLButtonElement>(".seg-btn.on")?.focus({ preventScroll: true })
          },
        }),
      ),
    )
    const cards = items.map((e) => {
      const chosen = e.item.id === on
      const inner = [itemPic(e.item, 72), ...(e.have ? [h("span", { class: "option-name", text: e.item.name })] : wants(e))]
      const label = e.have ? e.item.name : `${e.item.name}, ${earnLabel(e.item.earn)}${e.price === null ? "" : `, or ${format(e.price)} points`}`
      const cls = `option goods${chosen ? " on" : ""}${e.have ? "" : " shut"}`
      if (e.action === null) return h("div", { class: cls, label, attrs: { role: "img" } }, ...inner)
      return h(
        "button",
        {
          class: cls,
          label,
          attrs: { "aria-pressed": String(chosen), "data-item": e.item.id },
          on: () => {
            if (e.action === "buy") {
              void buyItem(e.item, () => showNest())
              return
            }
            seam.wear(shelf, e.item.id)
            dress()
            if (shelf === "bird") sound.sing(makeSong(hashSeed(e.item.id), 7), 0.16, true)
            else sound.click()
            showNest()
            screenEl.querySelector<HTMLButtonElement>(`[data-item="${e.item.id}"]`)?.focus({ preventScroll: true })
          },
        },
        ...inner,
      )
    })
    setScreen(
      "nest",
      h("div", { class: "bar" }, tabs, close(() => {
        sound.hush()
        showHome()
      })),
      h("div", { class: "nest-body" }, h("div", { class: "worn" }, itemPic(worn, 150, "item-pic big"), h("div", { class: "worn-name", text: worn.name }), h("div", { class: "worn-badges" }, seeds(), points())), h("div", { class: `goods-grid g${items.length}` }, ...cards)),
    )
    screenEl.querySelector<HTMLButtonElement>(".close")?.focus({ preventScroll: true })
  }

  // ─── The card after a puzzle ───────────────────────────────────────────────

  function showResult(again: boolean): void {
    if (!won) return
    const { result, kind, date, answer, up } = won
    hud.hidden = true
    stage.birdShown = true
    const plant = findPlant(kindKey(kind)) as Plant
    const growth = stageOf(result.wins)
    const grew = growth > stageOf(result.wins - 1)
    const next = nextStageAt(result.wins)
    const gift = answer?.gift
    const chips = [...result.fresh.slice(0, 2).map((i) => ["New", i] as const), ...(gift ? [["Hatched", gift] as const] : [])].slice(-2)
    const nextDay = date ? SIZES.find((n) => !(doneToday(seam.save, date) & (1 << SIZES.indexOf(n)))) : undefined
    const go = date && nextDay ? h("button", { class: "primary next", on: () => playToday(nextDay) }, h("span", { text: sizeText(nextDay) }), ic("next")) : h("button", { class: "primary next", on: () => playSize(date ? seam.save.prefs.size : kind.size) }, h("span", { text: "Next" }), ic("next"))
    setScreen(
      "result",
      h(
        "div",
        { class: `card won${again || arcade.settings.reducedMotion ? " still" : ""}` },
        h(
          "div",
          { class: "card-top" },
          h("div", { class: "card-plant" }, plantPic(plant, 92, growth)),
          h(
            "div",
            { class: "card-words" },
            h("div", { class: "card-title", text: grew ? (["", "A sprout!", "In bloom!", "Grand!", "Golden!"][growth] as string) : plant.name }),
            h("div", { class: "card-sub", text: `${sizeText(kind.size)} · ${say2(kind)}` }),
            h("div", { class: "card-facts" }, h("span", { class: "fact seeds-won", label: `${result.seeds} seeds` }, ic("seed"), h("span", { text: `+${result.seeds}` })), next === null ? null : h("span", { class: "fact", label: `${result.wins} of ${next} to grow` }, ic("flower"), h("span", { text: `${result.wins}/${next}` }))),
          ),
        ),
        chips.length > 0 ? h("div", { class: "chips" }, ...chips.map(([, i]) => h("span", { class: "chip-new", label: `New: ${i.name}` }, itemPic(i, 30, "chip-pic"), h("span", { text: i.name })))) : null,
        answer && answer.seeds > 0 ? h("div", { class: "chips" }, h("span", { class: "chip-new" }, ic("seed"), h("span", { text: `+${answer.seeds}` }))) : null,
        seam.egg ? h("button", { class: "offer", attrs: seam.canAsk ? {} : { hidden: "" }, on: () => void hatch() }, icon(40, (g, s) => paintEgg(g, s, 0, true), "egg-pic"), h("span", { text: "Hatch the egg" })) : null,
        h(
          "div",
          { class: "card-actions" },
          h("button", { class: "secondary round", label: "Home", on: () => leave(() => showHome()) }, ic("home")),
          h("button", { class: "secondary round", label: "Garden", on: () => leave(() => showGarden()) }, ic("flower")),
          up && !seam.egg ? h("button", { class: "secondary up", on: () => fresh(up) }, h("span", { text: up.size === kind.size ? (STRENGTH[up.tier] as string) : sizeText(up.size) }), up.size === kind.size ? buds(up.tier) : null) : null,
          go,
        ),
      ),
    )
    if (layout) clearCard(layout, true)
    if (!again) for (let i = 0; i < 3; i++) stage.fx.petals(stage.board.x + stage.board.size * (0.2 + i * 0.3), stage.board.y + stage.board.size * 0.3, 4, 9, ["#ffc247", "#ff7f9b", "#ffffff"], i * 0.12)
  }

  /** Only the egg comes and goes with the host's problems; the card itself stays as it is. */
  const syncOffer = () => {
    const offer = screenEl.querySelector<HTMLButtonElement>(".offer")
    if (!offer || seam.busy) return
    const away = !seam.canAsk
    if (away && document.activeElement === offer) screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    if (offer.hidden === away) return
    offer.hidden = away
    if (layout) clearCard(layout, true)
  }

  let momentLeft = -1
  let momentThen: (() => void) | null = null
  async function hatch(): Promise<void> {
    const answer = await seam.hatch()
    if (arcade.over || !won) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      // Nothing happened: the card is not touched, the egg on it while a problem can be asked.
      syncOffer()
      return
    }
    won.answer = answer
    dress()
    const good = answer.outcome === "correct"
    sound.hush()
    if (good) {
      sound.crack()
      sound.good()
    } else sound.soft()
    const go = () => {
      momentLeft = -1
      momentThen = null
      if (!arcade.over) showResult(true)
    }
    momentThen = go
    momentLeft = MOMENT + (answer.gift ? 0.5 : 0)
    const art = icon(150, (g, s) => {
      paintEgg(g, s, good ? 1 : 0, false)
      if (good && answer.gift) {
        g.translate(s * 0.24, s * 0.02)
        paintItem(g, answer.gift, s * 0.52, scheme(), stage.theme, { t: 1, happy: true, wing: 0.5 })
      }
    }, "moment-art")
    setScreen(
      "moment",
      h("button", { class: `moment-card ${good ? "good" : "soft"}`, on: go }, art, h("span", { class: "moment-word", text: good ? (answer.gift ? answer.gift.name : `+${answer.seeds} seeds`) : "Still asleep. Next time!" }), answer.secondsAdded > 0 ? h("span", { class: "fact time", label: "More time" }, ic("clock"), h("span", { text: `+${clockText(answer.secondsAdded)}` })) : null),
    )
    screenEl.querySelector<HTMLButtonElement>(".moment-card")?.focus({ preventScroll: true })
  }

  function showEnd(): void {
    const v = seam.visit
    const row = (name: IconName, label: string, value: string) => h("div", { class: "end-row" }, h("strong", {}, ic(name), h("span", { text: value })), h("span", { class: "end-label", text: label }))
    const rows = [v.won > 0 ? row("flower", "Puzzles", format(v.won)) : null, v.seeds > 0 ? row("seed", "Seeds", `+${format(v.seeds)}`) : null, v.squares > 0 ? row("choose", "Squares", format(v.squares)) : null]
    const kept = Object.keys(seam.save.open).length + seam.save.aside.length > 0 && arcade.saves.available
    setScreen("end", h("div", { class: "card end-card" }, h("div", { class: "card-title", text: "Time’s up!" }), h("div", { class: "end-rows" }, ...rows), h("div", { class: "end-next", text: kept ? "Your place is kept for next time." : "The garden will be here." })))
    arrange()
  }

  // ─── The sheet ─────────────────────────────────────────────────────────────

  let sheetBack: HTMLElement | null = null
  function openSheet(cls: string, ...children: (HTMLElement | null)[]): void {
    sheetBack = document.activeElement instanceof HTMLElement ? document.activeElement : null
    sheetOpen = true
    sheet.hidden = false
    sheet.replaceChildren(h("div", { class: `sheet-card ${cls}` }, close(() => closeSheet()), ...children))
    ;(sheet.querySelector<HTMLButtonElement>("button.primary") ?? sheet.querySelector<HTMLButtonElement>("button"))?.focus({ preventScroll: true })
  }
  function closeSheet(): void {
    if (!sheetOpen) return
    sheetOpen = false
    sheet.hidden = true
    sheet.replaceChildren()
    if (sheetBack?.isConnected) sheetBack.focus({ preventScroll: true })
  }
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet) closeSheet()
  })

  function openMenu(): void {
    if (screen !== "play" || !current || locked || arcade.over || sheetOpen) return
    touched()
    dropHint()
    stage.press = null
    const { play, puzzle, date } = current
    const prefs = seam.save.prefs
    const flip = (key: "tell" | "auto" | "pics", name: IconName, text: string, run: () => void) =>
      h(
        "button",
        {
          class: `switch${prefs[key] ? " on" : ""}`,
          attrs: { role: "switch", "aria-checked": String(prefs[key]), "data-pref": key },
          on: () => {
            prefs[key] = !prefs[key]
            void seam.store()
            sound.click()
            run()
            refresh()
            const el2 = sheet.querySelector(`[data-pref=${key}]`)
            el2?.classList.toggle("on", prefs[key])
            el2?.setAttribute("aria-checked", String(prefs[key]))
          },
        },
        ic(name),
        h("span", { text }),
        h("i", { class: "knob" }),
      )
    openSheet(
      "menu",
      h("div", { class: "menu-title" }, h("span", { text: `${sizeText(puzzle.kind.size)} · ${say2(puzzle.kind)}` })),
      h(
        "div",
        { class: "menu-grid" },
        flip("tell", "eye", "Point out slips", () => {
          stage.tell = prefs.tell
        }),
        flip("auto", "auto", "Notes fill in", () => {
          if (prefs.auto) play.fillNotes()
          keep()
        }),
        puzzle.kind.size < 9
          ? flip("pics", "flower", "Pictures", () => {
              stage.pics = picsFor(puzzle.kind.size)
              buildKeys()
              placeHud()
            })
          : null,
        h("button", { class: "secondary", on: () => restart() }, ic("again"), h("span", { text: "Start again" })),
        date ? null : h("button", { class: "secondary", on: () => fresh(puzzle.kind, true) }, ic("next"), h("span", { text: "Another one" })),
        h("button", { class: "secondary", on: () => leave(() => showHome()) }, ic("home"), h("span", { text: "Home" })),
      ),
      h("button", { class: "primary", on: () => closeSheet() }, ic("play"), h("span", { text: "Play on" })),
    )
  }
  const restart = () => {
    if (!current) return
    const { slot, puzzle, turn, salt, date } = current
    seam.endRound(Math.max(0, current.play.filled - current.filledBefore))
    begin({ slot, puzzle, turn, salt, date, play: new Play(puzzle.shape, puzzle.givens, puzzle.solution) }, false)
  }

  // ─── Touch and mouse on the board ──────────────────────────────────────────

  const at = (event: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: event.clientX - r.left, y: event.clientY - r.top }
  }
  let holding: { id: number; cell: number; was: number } | null = null

  canvas.addEventListener("pointerdown", (event) => {
    if (arcade.over || arcade.paused || (event.pointerType === "mouse" && event.button !== 0)) return
    const p = at(event)
    if (screen === "home") {
      if (stage.onBird(p.x, p.y)) {
        pet()
        return
      }
      playSize(seam.save.prefs.size)
      return
    }
    if (screen !== "play") return
    if (locked) {
      if (finishIn >= 0) finish()
      return
    }
    event.preventDefault()
    if (holding || !canPlay() || !current) return
    touched()
    const touch = event.pointerType !== "mouse"
    const c = stage.cellAt(p.x, p.y, touch)
    if (c < 0) {
      if (stage.onBird(p.x, p.y)) pet()
      else if (!hintNow) {
        stage.choose(-1)
        refresh()
      }
      return
    }
    dropHint()
    holding = { id: event.pointerId, cell: c, was: stage.chosen }
    canvas.setPointerCapture(event.pointerId)
    stage.press = { x: p.x, y: p.y, held: 0, touch, slid: false }
    stage.choose(c)
    if (stage.hand) stage.hover = c
    else sound.choose()
    refresh()
  })
  canvas.addEventListener("pointermove", (event) => {
    if (screen !== "play" || !current) return
    const p = at(event)
    if (!holding) {
      // A mouse with a number in hand shows where it would go.
      if (event.pointerType !== "mouse" || !stage.hand || !canPlay()) return
      const c = stage.cellAt(p.x, p.y, false)
      stage.hover = c >= 0 && !current.play.val[c] ? c : -1
      return
    }
    if (holding.id !== event.pointerId || !stage.press) return
    stage.press.x = p.x
    stage.press.y = p.y
    const c = stage.cellAt(p.x, p.y, stage.press.touch, holding.cell)
    if (c === holding.cell) return
    holding.cell = c
    stage.press.slid = true
    stage.choose(c)
    if (stage.hand) stage.hover = c
    if (c >= 0) sound.choose()
    refresh()
  })
  const release = (event: PointerEvent, cancelled: boolean) => {
    if (!holding || holding.id !== event.pointerId) return
    const { cell, was } = holding
    const slid = stage.press?.slid ?? false
    const mouse = !(stage.press?.touch ?? true)
    holding = null
    stage.press = null
    if (!current || !canPlay()) return
    if (stage.hand) {
      stage.hover = mouse && !cancelled ? stage.hover : -1
      const d = stage.hand
      stage.choose(-1)
      if (!cancelled && cell >= 0) {
        if (current.play.isGiven(cell) || (current.play.val[cell] !== 0 && current.play.val[cell] !== d && pencil)) sound.no()
        else enter(cell, d)
      }
      if (stage.hand === 0) stage.hover = -1
    } else if (!slid && !cancelled && was === cell) stage.choose(-1)
    refresh()
  }
  canvas.addEventListener("pointerup", (event) => release(event, false))
  canvas.addEventListener("pointercancel", (event) => release(event, true))
  canvas.addEventListener("pointerleave", () => {
    if (!holding) stage.hover = -1
  })

  /** The bird likes to be noticed. */
  const pet = () => {
    stage.perch.rejoice()
    stage.perch.sing(sound.sing(makeSong(rng.int(1e9), 3 + rng.int(3)), 0.13, false))
    if (screen === "play") line("quiet", 0.6, 2)
  }

  // ─── Keys ──────────────────────────────────────────────────────────────────

  const walk = (event: KeyboardEvent): boolean => {
    const to = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key]
    if (!to) return false
    const [dx, dy] = to as [number, number]
    const from = document.activeElement?.getBoundingClientRect()
    if (!from) return false
    const scope = sheetOpen ? sheet : screenEl
    let best: HTMLButtonElement | null = null
    let near = Number.POSITIVE_INFINITY
    for (const b of scope.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")) {
      if (b === document.activeElement) continue
      const r = b.getBoundingClientRect()
      const x = r.left + r.width / 2 - (from.left + from.width / 2)
      const y = r.top + r.height / 2 - (from.top + from.height / 2)
      const along = x * dx + y * dy
      if (along < 4) continue
      const d = along + Math.abs(x * dy + y * dx) * 2.4
      if (d < near) {
        near = d
        best = b
      }
    }
    best?.focus()
    return best !== null
  }

  window.addEventListener("keydown", (event) => {
    if (arcade.over || arcade.paused || event.metaKey || event.altKey) return
    const onButton = event.target instanceof HTMLButtonElement
    if (screen === "play" && !sheetOpen && current) {
      if (locked) {
        if (event.key === " " || event.key === "Enter" || event.key === "Escape") {
          event.preventDefault()
          if (finishIn >= 0) finish()
        }
        return
      }
      const { play } = current
      const n = play.shape.n
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
      const move = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (event.ctrlKey && event.key !== "z" && event.key !== "y") return
      if (move !== undefined) {
        event.preventDefault()
        if (onButton) (event.target as HTMLButtonElement).blur()
        touched()
        dropHint()
        const c = stage.chosen < 0 ? Math.floor(play.shape.cells / 2) + (n % 2 ? 0 : n / 2) : stage.chosen
        const row = Math.floor(c / n)
        const col = c % n
        // Off one side and on at the other.
        const next = stage.chosen < 0 ? c : Math.abs(move) === 1 ? row * n + ((col + move + n) % n) : ((row + Math.sign(move) + n) % n) * n + col
        if (stage.hand) stage.hand = 0
        stage.choose(next)
        sound.choose()
        refresh()
        return
      }
      if (digit) {
        const d = Number(digit[1])
        event.preventDefault()
        if (d > n || event.repeat) return
        if (event.shiftKey && !pencil && stage.chosen >= 0) {
          pencil = true
          press(d)
          pencil = false
          refresh()
        } else press(d)
        return
      }
      const key = event.key.toLowerCase()
      if ((key === " " || key === "enter") && onButton) return
      if (key === "backspace" || key === "delete" || key === "0") erase()
      else if (key === "z") undo(event.shiftKey)
      else if (key === "u") undo()
      else if (key === "y") undo(true)
      else if (key === "n" || key === " ") toggleNotes()
      else if (key === "h") hint()
      else if (key === "enter" && hintNow) hint()
      else if (key === "escape") {
        if (hintNow) dropHint()
        else if (stage.chosen >= 0 || stage.hand) {
          stage.choose(-1)
          stage.hand = 0
          refresh()
        } else openMenu()
      } else return
      event.preventDefault()
      return
    }
    if (event.key === "Escape") {
      if (sheetOpen) closeSheet()
      else if (screen === "choose" || screen === "today" || screen === "garden" || screen === "nest") showHome()
      return
    }
    if (walk(event)) {
      event.preventDefault()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !onButton) {
      const primary = (sheetOpen ? sheet : screenEl).querySelector<HTMLButtonElement>("button.primary")
      if (primary) {
        event.preventDefault()
        primary.click()
      }
    }
  })

  // ─── The first puzzle is taught by a hand ──────────────────────────────────

  let guideT = 0
  let guideGoal = -1
  function guide(dt: number): void {
    if (!current || !canPlay() || hintNow || sinceTouch < 1.4 || seam.seen(SEEN.taught) || current.play.shape.n > 6) {
      if (!handEl.hidden) handEl.hidden = true
      guideGoal = -1
      return
    }
    const { play } = current
    if (guideGoal < 0) {
      const step = play.hint()?.step
      if (!step?.put) return
      guideGoal = step.put.cell
      guideT = 0
    }
    const right = play.solution[guideGoal] as number
    // First the square, then its key.
    // The hand stays inside the empty square it points at, and under the face of a key: it hides nothing that is needed.
    let to: { x: number; y: number }
    const cell = stage.board.cell
    const inCell = (c: number) => {
      const m = stage.cellMiddle(c)
      return { x: m.x, y: m.y - cell * 0.12 }
    }
    let k = Math.max(0.6, Math.min(1.5, (cell * 0.6) / 54))
    if (stage.chosen >= 0 && !play.val[stage.chosen]) {
      const key = layout?.keys[(play.solution[stage.chosen] as number) - 1]
      if (!key) return
      to = { x: key.x + key.w / 2, y: key.y + key.h * 0.8 }
      k = Math.max(k, 0.8)
    } else if (stage.hand === right || stage.hand === 0) to = inCell(guideGoal)
    else {
      const free = play.val.findIndex((v, c) => v === 0 && play.solution[c] === stage.hand)
      if (free < 0) return
      to = inCell(free)
    }
    guideT += dt
    const tap = stage.calm ? 0 : Math.max(0, Math.sin(guideT * 3.4)) * 6 * k
    handEl.hidden = false
    handEl.style.transform = `translate(${to.x - 21 * k}px, ${to.y - 3 * k + tap}px) scale(${k})`
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  let lastFrameAt = 0
  let frameTime = 1 / 60
  let slowFor = 0
  let fastFor = 0
  /** A slow device draws fewer petals, then fewer pixels. */
  const govern = (now: number) => {
    const gap = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 0
    lastFrameAt = now
    if (gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    if (frameTime > 1 / 48) {
      slowFor += gap
      fastFor = 0
    } else if (frameTime < 1 / 56) {
      fastFor += gap
      slowFor = 0
    } else slowFor = fastFor = 0
    if (slowFor > 1) {
      slowFor = 0
      frameTime = 1 / 56
      if (stage.fx.budget > 0.5) stage.fx.budget -= 0.25
      else if (quality > 0.6) {
        quality -= 0.2
        resize()
      }
    } else if (fastFor > 6 && stage.fx.budget < 1) {
      fastFor = 0
      stage.fx.budget = Math.min(1, stage.fx.budget + 0.25)
    }
  }

  let clockShown = ""
  arcade.loop((dt) => {
    if (screen === "moment" && momentLeft > 0) {
      momentLeft -= dt
      if (momentLeft <= 0) momentThen?.()
    }
    if (screen === "home") {
      demoIn -= dt
      if (demoIn <= 0) demoStep()
    }
    if (screen === "play" && current) {
      sinceTouch += dt
      sinceLine += dt
      if (bubbleFor > 0 && bubbleFor < 1e8) {
        bubbleFor -= dt
        if (bubbleFor <= 0) hideBubble()
      }
      if (sinceTouch > quietNext && !locked && !sheetOpen) {
        quietNext = sinceTouch + 40 + rng.int(30)
        line("quiet")
      } else if (sinceTouch < 1) quietNext = 40
      guide(dt)
      if (finishIn >= 0) {
        finishIn -= dt
        if (finishIn < 0) finish()
      }
      if (layout?.clock && arcade.clock.remaining !== null) {
        const text = clockText(arcade.clock.remaining)
        if (text !== clockShown) {
          clockShown = text
          el.clock.textContent = text
        }
      }
    }
    gliding(dt)
    if (stressed) stage.stress(dt)
    stage.update(dt)
    stage.draw()
    govern(performance.now())
  })

  /** On the title the bird fills a board by itself. */
  const demoStep = () => {
    const play = stage.play
    if (!play) return
    if (play.won) {
      demo()
      arrange()
      return
    }
    const step = play.hint()?.step
    if (!step) return
    const out = play.follow({ tech: "last", look: { say: "", cells: [] }, why: { say: "", cells: [], digits: 0, targets: [] }, step, clear: -1 })
    if (out.kind === "hint") stage.popped(out.cell)
    if (out.bloomed.length > 0) {
      stage.bloom(out.bloomed, out.cell)
      stage.perch.sing(0.8)
    }
    demoIn = play.won ? 3.2 : arcade.settings.reducedMotion ? 1.6 : 0.85
  }

  // ─── Host events ───────────────────────────────────────────────────────────

  const applySettings = () => {
    const root2 = document.documentElement
    root2.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    root2.setAttribute("data-scheme", arcade.settings.scheme)
    stage.calm = arcade.settings.reducedMotion
    dress()
  }
  /** Draw the screen again as it is: something it shows has changed. */
  const again = () => {
    if (screen === "nest") showNest()
    else if (screen === "choose") showChoose(true)
    else if (screen === "today") showToday()
    else if (screen === "garden") showGarden()
    else if (screen === "result") showResult(true)
  }
  arcade.on("settings", () => {
    applySettings()
    resize()
    if (screen === "play") {
      buildKeys()
      placeHud()
      refresh()
    } else again()
  })
  arcade.on("wallet", () => {
    if (screen === "nest" || screen === "choose") again()
  })
  arcade.on("owned", () => {
    if (screen === "nest" || screen === "choose") again()
  })
  arcade.on("problems", () => {
    if (screen === "result") syncOffer()
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play" && !hintNow) say("A minute left. I will keep your place.", 5)
  })
  arcade.on("pause", () => {
    stage.press = null
    holding = null
    if (stage.hand) stage.choose(-1)
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    lastFrameAt = 0
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    // The puzzle is kept and comes back next visit; its round ends here.
    if (current) {
      if (!current.play.won) keep()
      const squares = Math.max(0, current.play.filled - current.filledBefore)
      seam.visit.squares += squares
      seam.endRound(squares)
    }
    seam.timeUp()
    locked = true
    closeSheet()
    hideHud()
    stage.press = null
    stage.hand = 0
    stage.choose(-1)
    stage.birdShown = true
    showEnd()
    stage.settle()
    stage.fx.clear()
    stage.draw()
  })

  // ─── For the scripts that check the game ───────────────────────────────────

  let stressed = false
  type Probe = { x: number; y: number; cell: number; n: number }
  const test = {
    relayout: () => {
      resize()
      if (screen === "garden") {
        const grid = screenEl.querySelector<HTMLElement>(".beds")
        if (grid) fitBeds(grid)
      }
    },
    start: (size: Size, pattern: Pattern, tier: Tier) => fresh({ size, pattern, tier }, true),
    today: (size: Size) => playToday(size),
    board: (): Probe => ({ x: stage.board.x, y: stage.board.y, cell: stage.board.cell, n: stage.board.n }),
    state: () => ({ screen, chosen: stage.chosen, hand: stage.hand, pencil, left: current?.play.left ?? -1, val: [...(current?.play.val ?? [])], note: [...(current?.play.note ?? [])], solution: [...(current?.play.solution ?? [])], givens: [...(current?.play.givens ?? [])], hint: hintStep, locked, egg: seam.egg, seeds: seam.save.seeds }),
    /** Fill squares rightly, as a child who knows, leaving `leave` empty. */
    fill: (leaving: number) => {
      const play = current?.play
      if (!play) return
      for (let c = 0; c < play.shape.cells && play.left > leaving; c++) if (!play.val[c]) after(play.put(c, play.solution[c] as number))
    },
    /** Everything the bird may say. */
    lines: (): string[] => [...Object.values(LINES).flat(), ...Object.values(START).flat()].map((l) => l.replace("{d}", "{8}")),
    say: (text: string) => say(text, 9),
    glass: () => {
      if (stage.press) stage.press.held = 1
    },
  }
  ;(globalThis as { latticelarkTest?: typeof test }).latticelarkTest = test

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(() => {
    resize()
    if (screen === "garden") {
      const grid = screenEl.querySelector<HTMLElement>(".beds")
      if (grid) fitBeds(grid)
    }
  }).observe(canvas)
  applySettings()
  if (arcade.settings.stress) {
    seam.save.prefs.pics = true
    fresh({ size: 9, pattern: "cross", tier: 4 })
    stage.play?.fillNotes()
    locked = true
    stressed = true
    resize()
    return
  }
  showHome()
  resize()
  void (async () => {
    if ((await seam.load()) && screen === "home") {
      applySettings()
      showHome()
    }
  })().catch((error: unknown) => console.error("[latticelark] could not load the save", error))
}
