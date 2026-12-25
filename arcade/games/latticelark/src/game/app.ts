// Latticelark: the screens, and the kit's events wired to them.
//
// Home (Play, the size, Choose, Today, Garden, Nest) → a puzzle → its card →
// the next. The save, rounds, the egg and the shop live in seam.ts, tested
// against a fake Arcade; the rules in core/; the picture in stage.ts. This
// file joins them.

import { SETTLE_MS } from "../../../../parts/input/index.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import type { Arcade } from "../../../../kit/src/index.ts"
import { type Earn, findItem, type Item, longWord, nearness, type Worn } from "../catalog.ts"
import { type Kind, kindKey, tiersOf } from "../core/bank.ts"
import { dailyKinds, dailyPuzzle, slotOf } from "../core/daily.ts"
import { Deck } from "../core/deck.ts"
import { toPlant } from "../core/planting.ts"
import { DAY_PLANT, findPlant, nextStageAt, type Plant, PLANTS, type Stage as Growth, STAGES, stageOf } from "../core/plants.ts"
import { Hinting } from "../core/hinting.ts"
import { notesToShow, type Outcome, Play } from "../core/play.ts"
import { hashSeed, Rng } from "../core/rng.ts"
import { type Lesson, lessonNow, pointsAt, reasonFor } from "../core/reason.ts"
import { deal, firstTurn, type Puzzle } from "../core/scramble.ts"
import { digitsOf, PATTERNS, type Pattern, SIZES, type Size } from "../core/shape.ts"
import { makeSong, type Note, singBack } from "../core/song.ts"
import type { Tier } from "../core/teach.ts"
import { VISITORS, bedOf, type Visitor } from "../core/visitors.ts"
import { bloomsFound, doneToday, kindFor, leadOn, type Open, plantedFor, type Slot, stepUp, today, winsOf } from "../save.ts"
import { h, icon } from "./dom.ts"
import { ic, type IconName, numeral } from "./icons.ts"
import { paintEgg, paintItem } from "./item-art.ts"
import { birdBox, clearPerches, homeLayout, type Insets, type PlayLayout, playLayout, type Rect } from "./layout.ts"
import { HINTS, LINES, RULE, START } from "./lines.ts"
import { Pilot } from "./pilot.ts"
import { drawClover, drawPlant } from "./plant-art.ts"
import type { Mood } from "./score.ts"
import { type EggAnswer, Seam, type ShopItem, type WinResult } from "./seam.ts"
import { saidOf } from "./said.ts"
import { Sound } from "./sound.ts"
import { Speech } from "./speech.ts"
import { Stage } from "./stage.ts"
import { drawSymbol, PICTURE_NAMES } from "./symbols.ts"
import { mix, type Scheme, theme } from "./themes.ts"
import { Turning } from "./turning.ts"
import { BIRDS, type BirdLook, drawBird } from "./bird.ts"
import { drawVisitor } from "./visitor-art.ts"

type Screen = "home" | "choose" | "today" | "garden" | "nest" | "play" | "result" | "moment" | "end"
type Current = { slot: Slot; puzzle: Puzzle; turn: number; salt: number; date: string; /** Begun as one of today's, on that day. */ todays: boolean; play: Play; filledBefore: number; song: Note[] }

export const STRENGTH: readonly string[] = ["", "Seed", "Sprout", "Bud", "Bloom", "Briar"]
const PATTERN_NAME: Readonly<Record<Pattern, string>> = { plain: "Boxes", cross: "Diagonals", patch: "Patches", panes: "Windows" }
const SHELVES: readonly (readonly [Worn, string])[] = [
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
  // The bird, come along to look at the shelves.
  const strollEl = h("canvas", { class: "stroll", attrs: { hidden: "", "aria-hidden": "true" } })
  handEl.innerHTML = '<svg viewBox="0 0 48 56"><path d="M17 27V8a5 5 0 0 1 10 0v15l11 3c4 1 6 4 5 8l-3 12c-1 5-4 8-9 8h-7c-4 0-7-2-9-5L5 37c-2-3-1-6 1-7s5-1 7 1z"/></svg>'
  root.replaceChildren(canvas, hud, screenEl, strollEl, sheet, handEl)

  const sound = Sound.of(arcade)
  const seam = new Seam(arcade)
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const scheme = (): Scheme => arcade.settings.scheme
  const stage = new Stage(canvas, theme("morning", scheme()))
  const rng = new Rng(Date.now() >>> 0)
  const deck = Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, new Deck<string>(v)])) as Record<keyof typeof LINES, Deck<string>>
  const rules = Object.fromEntries(Object.entries(RULE).map(([k, v]) => [k, new Deck<string>(v)])) as Record<string, Deck<string>>
  const starts = new Deck<string>(START)
  const speech = new Speech(rng)
  const turning = new Turning()

  let screen: Screen = "home"
  let current: Current | null = null
  let layout: PlayLayout | null = null
  let shelf: Worn = "bird"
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
    sound.wear(seam.wearing("garden"))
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
    fitNames()
  }

  /** Every place, from the frame and what is on it. */
  function arrange(): void {
    glide = null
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
      seat(l)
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
    seat()
  }

  // ─── Who lives here ────────────────────────────────────────────────────────

  const here = (): Visitor[] => VISITORS.filter((v) => seam.has(findItem("visitor", v.id) as Item))
  /** Others come forward with every puzzle. */
  let calling = 0
  /** Seats for a few of them where nothing is in the way: on the title's frame, in the grass under the keys. */
  function seat(home?: ReturnType<typeof homeLayout>): void {
    const all = here()
    if (all.length === 0 || (screen !== "home" && screen !== "play" && screen !== "result" && screen !== "end")) {
      stage.guests = []
      return
    }
    const who = (i: number) => (all[(calling * 3 + all.length - 1 + i) % all.length] as Visitor).id
    if (home) {
      const { board: b, lark } = home
      const s = Math.min(lark.s * 0.72, b.size * 0.24)
      stage.guests = [0, 1].slice(0, all.length).map((i) => ({ id: who(i), x: b.x + b.size * (0.13 + i * 0.27), y: b.y - b.edge + 1, s: s * (i ? 0.86 : 1), flip: false, on: stage.theme.sky[1] }))
      return
    }
    const l = layout
    if (!l) return
    const bottom = (canvas.clientHeight || window.innerHeight) - insets().bottom - 3
    const under = Math.max(l.undo.y + l.undo.h, l.hint.y + l.hint.h, ...l.keys.map((k) => k.y + k.h)) + 6
    const s = Math.min(84, bottom - under)
    // On a wide frame the grass is under the keys; the card, when it is there, ends above it.
    const left = l.wide ? l.board.x + l.board.size + l.board.edge + 14 : 12
    const right = (canvas.clientWidth || window.innerWidth) - insets().right - 12
    const card = screen === "play" ? null : screenEl.querySelector<HTMLElement>(".card")?.getBoundingClientRect()
    if (s < 28 || (card && (!l.wide || card.bottom > bottom - s))) {
      stage.guests = []
      return
    }
    const seats = Math.min(all.length, l.wide ? 4 : 3, Math.floor((right - left) / (s * 1.15)))
    stage.guests = Array.from({ length: seats }, (_, i) => ({ id: who(i), x: left + ((i + 0.5) / seats) * (right - left), y: bottom, s: s * (i % 2 ? 0.88 : 1), flip: i % 2 === 1, on: stage.theme.hills[2] }))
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
    if (bulb.now) hint()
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
      return quick(h("button", { class: "key", attrs: { "data-digit": String(d) } }, h("span", { class: "face" }, face), h("span", { class: "still" }, h("i", {})), h("span", { class: "home-mark" }, ic("check")), h("span", { class: "note-mark" }, ic("pencil"))), () => press(d))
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
      // The chosen square's own notes, large: on the keys.
      k.classList.toggle("noted", stage.chosen >= 0 && !play.val[stage.chosen] && ((play.note[stage.chosen] as number) >> (d - 1)) % 2 === 1)
      const home = play.isHome(d)
      k.classList.toggle("home", home)
      k.style.setProperty("--left", String(1 - need / play.shape.n))
      const label = `${nameOf(d)}, ${home ? "all in" : `${need} to go`}`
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
    if (bulb.now || sinceLine < gap || rng.next() > chance) return
    say(deck[from].draw(rng))
  }

  // ─── Starting ──────────────────────────────────────────────────────────────

  const turn = () => turning.turned(performance.now())
  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    if (screen !== next) {
      turn()
      stroll = null
    }
    screen = next
    if (next !== "play") sound.grow(null, 0)
    closeSheet()
    const menu = next === "choose" || next === "today" || next === "garden" || next === "nest"
    if (menu && stage.boardShown) stage.fx.clear()
    stage.boardShown = !menu
    strollEl.hidden = !menu
    if (menu) stage.guests = []
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
    fitNames()
  }
  /** A name or a count takes smaller letters rather than leave its card or its pill, in whatever letters the device has. */
  const fitNames = () => {
    const words = document.createRange()
    for (const el of screenEl.querySelectorAll<HTMLElement>(".option-name, .bar-title, .badge, .earn, .price, .seg-btn")) {
      el.style.fontSize = ""
      const own = el.classList.contains("option-name")
      const box = own ? el.closest<HTMLElement>(".option") : el
      if (!box || box.clientWidth === 0) continue
      const pad = own ? 8 : 6
      let px = Number.parseFloat(getComputedStyle(el).fontSize)
      // A meter drawn behind the words is as wide as its pill, and no word.
      const said = [...el.childNodes].filter((n) => n.nodeName !== "I")
      const over = () => {
        const b = box.getBoundingClientRect()
        return said.some((n) => {
          words.selectNode(n)
          const w = words.getBoundingClientRect()
          return w.width > 0 && Math.max(b.left + pad / 2 - w.left, w.right - b.right + pad / 2) > 0.5
        })
      }
      while (px > 9 && over()) {
        px -= 0.5
        el.style.fontSize = `${px}px`
      }
    }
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
    // A hint belongs to its board.
    dropHint()
    if (current) seam.endRound(Math.max(0, current.play.filled - current.filledBefore))
    seam.endRound(0)
    sound.hush()
    current = { ...c, filledBefore: c.play.filled, song: makeSong(hashSeed(c.puzzle.givens.join("")), c.play.shape.units.length) }
    locked = false
    pencil = false
    finishIn = -1
    screen = "play"
    turn()
    calling++
    strollEl.hidden = true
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
    lesson = null
    lastCell = -1
    if (!seam.seen(SEEN.taught)) shownKinds.clear()
    const special = c.play.shape.units.flatMap((u) => (u.kind === "diag" || u.kind === "pane" ? [u.cells] : []))
    if (special.length > 0) stage.point(special)
    if (back) line("back")
    else {
      // The first times on a pattern the bird says what counts, as light runs along it; later it has other things on its mind.
      const { pattern } = c.puzzle.kind
      const wins = Object.entries(seam.save.wins).reduce((n, [k, w]) => n + (k.split("-")[1] === pattern ? w : 0), 0)
      say(c.play.planted > 0 ? deck.planted.draw(rng) : wins < 3 || (pattern !== "plain" && rng.int(3) === 0) ? (rules[pattern] as Deck<string>).draw(rng) : starts.draw(rng), 4)
    }
    grow()
    stage.perch.do(back ? "nod" : "bow")
    seam.beginRound()
    keep()
    if (c.play.won) onWon()
  }
  /** The tune so far, for the score. */
  const grow = () => sound.grow(current?.song ?? null, current?.play.bloomed.size ?? 0)
  const keep = () => {
    if (!current || current.play.won) return
    seam.keep(current.slot, { kind: current.puzzle.kind, turn: current.turn, salt: current.salt, date: current.date }, current.play)
  }

  /** A square filled or a note made: worth keeping when another puzzle is chosen. */
  const begun = (o: Open): boolean => {
    const p = deal(o.kind, o.turn, o.salt)
    const play = new Play(p.shape, p.givens, p.solution)
    return play.restore(o.game) && (play.begun || (!seam.save.prefs.auto && play.note.some((n) => n !== 0)))
  }
  /** Go on with one that waits, whichever it is. */
  const goOn = (o: Open) => {
    const slot = `${o.date ? "d" : ""}${o.kind.size}` as Slot
    const now = seam.save.open[slot]
    if (now) {
      if (o.date || begun(now)) seam.setAside(slot)
      else seam.drop(slot)
    }
    seam.takeUp(o)
    if (carryOn(slot)) return
    seam.drop(slot)
    showToday()
  }
  const dayOf = (o: Open): string => {
    const [y, m, d] = o.date.split("-").map(Number) as [number, number, number]
    return new Intl.DateTimeFormat(arcade.settings.locale, { weekday: "short", day: "numeric" }).format(new Date(y, m - 1, d))
  }
  /** Every puzzle that waits. `letGo`: there is no room for another, and a touch lets that one go. */
  function openWaiting(letGo?: () => void): void {
    const list = seam.allWaiting()
    // Another colour and another picture than the list where a touch opens one.
    openSheet(
      `waiting${letGo ? " full" : ""}`,
      h("div", { class: "menu-title" }, letGo ? ic("bird") : null, h("span", { text: letGo ? "Which one may go?" : "Waiting for you" })),
      letGo ? h("div", { class: "waiting-say", text: "My nest is full. I can carry one off." }) : null,
      h(
        "div",
        { class: "waiting-grid" },
        ...list.map((o) =>
          h(
            "button",
            {
              class: "earlier-day",
              label: `${letGo ? "Let go of" : "Go on with"} ${o.kind.size} by ${o.kind.size}, ${say2(o.kind)}${o.date ? `, ${dayOf(o)}` : ""}`,
              attrs: { "data-waiting": "" },
              on: () => {
                if (!letGo) {
                  goOn(o)
                  return
                }
                askToLetGo(o, letGo)
              },
            },
            h("span", { class: "earlier-size", text: sizeText(o.kind.size) }),
            h("span", { class: "earlier-on", text: o.date ? dayOf(o) : (STRENGTH[o.kind.tier] as string) }),
          ),
        ),
      ),
    )
  }
  /** One touch loses nothing: the one chosen is shown large, to be kept or let go. */
  function askToLetGo(o: Open, then: () => void): void {
    // A second tap of the same finger answers nothing.
    turn()
    const left = o.game.v.split("").filter((v) => v === "0").length
    openSheet(
      "let-go",
      h("div", { class: "menu-title" }, ic("bird"), h("span", { text: "Let this one go?" })),
      h("div", { class: "going", attrs: { role: "img", "aria-label": `${o.kind.size} by ${o.kind.size}, ${say2(o.kind)}, ${left} squares left` } }, h("span", { class: "going-size", text: sizeText(o.kind.size) }), h("span", { class: "earlier-on", text: `${o.date ? `${dayOf(o)} · ` : ""}${say2(o.kind)}` })),
      h(
        "div",
        { class: "going-choice" },
        h("button", { class: "primary keep", on: () => openWaiting(then) }, ic("undo"), h("span", { text: "Keep it" })),
        h("button", {
          class: "secondary go-away",
          on: () => {
            seam.letGo(o)
            closeSheet()
            then()
          },
        }, ic("bird"), h("span", { text: "Let it go" })),
      ),
    )
  }
  /** A puzzle of this kind: the one that waits, half done, or (`another`) always a new one. Nothing begun is lost. */
  const fresh = (kind: Kind, another = false, asked = false) => {
    const slot = String(kind.size) as Slot
    const now = seam.save.open[slot]
    // Something new, and as many wait as can be kept: the child says which may go, before anything is moved.
    const same = !another && ((now && kindKey(now.kind) === kindKey(kind)) || seam.waiting(kind))
    if (!same && !asked && seam.crowded) {
      openWaiting(() => fresh(kind, another, true))
      return
    }
    if (now) {
      if (!another && kindKey(now.kind) === kindKey(kind) && carryOn(slot)) return
      if (begun(now)) seam.setAside(slot, another && kindKey(now.kind) === kindKey(kind))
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
    const salt = seam.save.salt
    // The very first puzzle is one that can be shown from its first square to its last.
    if (!seam.seen(SEEN.taught) && kindKey(kind) === "4-plain-1") seam.save.turn[4] = firstTurn(kind, seam.turn(4), salt)
    const turn = seam.turn(kind.size)
    const puzzle = deal(kind, turn, salt)
    const play = new Play(puzzle.shape, puzzle.givens, puzzle.solution)
    play.plant(toPlant(puzzle, plantedFor(seam.save, play.left)))
    begin({ slot, puzzle, turn, salt, date: "", todays: false, play }, false)
    if (play.planted > 0) play.val.forEach((v, c) => {
      if (v && !play.isGiven(c)) stage.popped(c)
    })
  }
  /** Put an open puzzle back. False if it no longer fits (a changed bank). */
  const carryOn = (slot: Slot): boolean => {
    const o = seam.save.open[slot]
    if (!o) return false
    const puzzle = o.date ? dailyPuzzle(o.date, slotOf(o.kind.size)) : deal(o.kind, o.turn, o.salt)
    const play = new Play(puzzle.shape, puzzle.givens, puzzle.solution)
    if (kindKey(puzzle.kind) !== kindKey(o.kind) || !play.restore(o.game)) return false
    seam.save.prefs.size = o.kind.size
    begin({ slot, puzzle, turn: o.turn, salt: o.salt, date: o.date, todays: o.date !== "" && o.date === today(), play }, true)
    return true
  }
  const wish = (n: Size) => kindFor(seam.save, n, (p) => seam.patternOpen(p))
  const openAt = (n: Size): Open | undefined => seam.save.open[String(n) as Slot]
  /** A tap on the title: answered at once by the bird, and done when the save is here. */
  const soon = (run: () => void) => () => {
    if (seam.isLoaded) {
      run()
      return
    }
    stage.perch.rejoice()
    seam.whenLoaded(() => {
      if (arcade.over) return
      // The bird and the garden the child had on.
      dress()
      run()
    })
  }
  const playSize = (n: Size) => {
    if (openAt(n) && carryOn(String(n) as Slot)) return
    fresh(wish(n))
  }
  const playToday = (n: Size, asked = false) => {
    const slot = `d${n}` as Slot
    const date = today()
    if (seam.save.open[slot]?.date === date && carryOn(slot)) return
    if (!asked && !seam.waitingToday(n) && seam.crowded) {
      openWaiting(() => playToday(n, true))
      return
    }
    // An earlier day's stands here: it waits again.
    if (seam.save.open[slot]) seam.setAside(slot)
    const waits = seam.waitingToday(n)
    if (waits) {
      seam.takeUp(waits)
      if (carryOn(slot)) return
      seam.drop(slot)
    }
    const puzzle = dailyPuzzle(date, slotOf(n))
    begin({ slot, puzzle, turn: 0, salt: 0, date, todays: true, play: new Play(puzzle.shape, puzzle.givens, puzzle.solution) }, false)
  }
  const leave = (to: () => void) => {
    if (current) {
      if (!current.play.won) keep()
      seam.endRound(Math.max(0, current.play.filled - current.filledBefore))
    }
    sound.hush()
    current = null
    hideHud()
    stage.show(null)
    to()
  }

  // ─── In play ───────────────────────────────────────────────────────────────

  const bulb = new Hinting()
  let sinceTouch = 0
  let quietNext = 45

  const canPlay = () => screen === "play" && current !== null && !locked && !sheetOpen && !arcade.over && !arcade.paused

  function touched(): void {
    sinceTouch = 0
    handEl.hidden = true
    el.hint.classList.remove("nudge")
    if (!bulb.now) unshow()
  }
  /** Put away whatever is being shown, on the board and on the keys. */
  function unshow(): void {
    rounds = 0
    twinsFor = 0
    stage.show(null)
    for (const k of keyEls) k.classList.remove("used", "wanted")
  }
  function dropHint(): void {
    if (!bulb.now) return
    bulb.drop()
    stage.hint = null
    unshow()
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
    const out = play.put(c, d, auto)
    if (stage.tell && out.kind === "put" && d !== play.solution[c]) play.told(c)
    after(out)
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

  let twinsFor = 0
  let lastCell = -1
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
        sound.clash(out.digit)
        // The two reach for each other, so that it is plain which two.
        stage.show({ roll: [], beams: out.clash.map((from) => ({ from, to: [out.cell] })), strike: false, goal: -1, digit: 0 })
        twinsFor = 1.9
        stage.perch.do("tilt")
      } else sound.put(out.digit, play.fullness(out.cell))
    } else if (out.kind === "erase") sound.erase(out.digit)
    else if (out.kind === "undo" || out.kind === "redo") sound.undo(out.digit, out.kind === "redo")
    grow()
    lastCell = out.cell
    if (out.bloomed.length > 0 && !out.won) {
      stage.bloom(out.bloomed, out.cell)
      sound.bloom(out.bloomed.length)
      const sung = singBack(song, play.bloomed.size)
      stage.perch.sing(sound.sing(sung, false, 0.12))
      stage.perch.rejoice()
    }
    if (out.digitDone > 0 && !out.won) {
      stage.shineAll(out.digitDone)
      if (stage.hand === out.digitDone) stage.hand = 0
      if (out.bloomed.length === 0) {
        sound.digitDone(out.digitDone)
      }
    }
    if (out.full && !out.won) {
      el.hint.classList.add("nudge")
      stage.perch.do("peek")
    } else el.hint.classList.remove("nudge")
    // Which list is true of this board is worked out in said.ts.
    const says = saidOf(play, out)
    if (says && !bulb.now && !(says.list === "number" && stage.pics) && sinceLine >= says.gap && rng.next() <= says.chance) say(deck[says.list].draw(rng).replace("{d}", `{${out.digitDone}}`), says.gap === 0 ? 6 : 3.2)
    refresh()
    if (out.won) onWon()
    else keep()
  }

  /** Where to look; why; then it is the child's turn (`hinting.ts`). Any other move puts the hint away. */
  function hint(): void {
    if (!canPlay() || !current) return
    touched()
    const { play } = current
    const told = bulb.tap(play)
    if (!told) return
    const w = told.hint
    const put = w.step?.put
    if (told.stage === "look") {
      stage.hand = 0
      stage.choose(-1)
      stage.hint = { cells: new Set(w.look.cells), because: new Set(), targets: new Set(), notes: new Map(), digits: 0, put: 0 }
      say(speech.of(w, "look"), 1e9, 1)
      sound.look()
      // Where a number can go: its key says which number.
      if (put && (w.tech === "box" || w.tech === "line")) keyEls[put.digit - 1]?.classList.add("wanted")
      stage.perch.do("peek")
      el.hint.classList.add("on")
      if (w.look.cells.length > 0) stage.perch.look(0, 0.8)
    } else if (told.stage === "why") {
      stage.hint = {
        cells: new Set(w.look.cells),
        because: new Set(w.why.cells.filter((c) => w.clear < 0 || c !== w.clear)),
        targets: new Set(w.why.targets),
        notes: notesToShow(play.shape, play.val, play.removed, w),
        digits: w.why.digits,
        put: put || w.clear >= 0 ? 1 : 0,
      }
      stage.show(reasonFor(play.shape, play.val, w), true)
      say(speech.of(w, "why"), 1e9, 2)
      sound.why()
      stage.perch.do("nod")
      // The square is chosen: the number's key is all that is left to touch.
      if (put) stage.choose(put.cell)
      keep()
    } else if (told.stage === "yours") {
      // The picture plays on: a child who keeps tapping sees all of it. The bird does not put the number in.
      if (stage.shown === null) stage.show(reasonFor(play.shape, play.val, w), true)
      if (put) stage.choose(put.cell)
      say(deck.yours.draw(rng), 1e9, 3)
      sound.yours()
      stage.perch.do("bow")
    } else {
      stage.hint = null
      unshow()
      el.hint.classList.remove("on")
      hideBubble()
      const out = told.out as Outcome
      if (out.kind === "note") sound.pencil(true)
      after(out)
      if (!out.won) stage.choose(w.clear >= 0 ? w.clear : (w.why.targets[0] ?? -1))
    }
    refresh()
  }

  /** What a score needs to know, looked at each frame. */
  function mood(): Mood {
    if (screen === "end" || arcade.over) return "end"
    if (seam.busy) return "problem"
    if (screen === "home") return "title"
    if (screen === "result") return "card"
    if (screen === "moment") return hatched ? "hatched" : "asleep"
    if (screen !== "play" || !current || sheetOpen) return "shelf"
    const { play } = current
    if (locked) return "won"
    if (bulb.now) return "hint"
    if (play.left === 0) return "tangled"
    if (play.left === 1) return "last"
    if (lesson) return "lesson"
    return play.nearly(stage.chosen) || play.nearly(lastCell) ? "nearly" : "thinking"
  }

  // ─── Won ───────────────────────────────────────────────────────────────────

  let won: { result: WinResult; kind: Kind; date: string; answer: EggAnswer | null; up: Kind | null; line: string; named: Item[] } | null = null
  let finishIn = -1
  /** What wins have brought that no card has named yet: two to a card, a visitor first. */
  const nameTwo = (): Item[] => {
    return seam.nameTwo()
  }

  function onWon(): void {
    if (!current || locked) return
    locked = true
    const { play, puzzle, slot, song } = current
    // One of an earlier day's is won as a puzzle like any other; one begun today and won past midnight is still today's.
    const date = current.todays ? current.date : ""
    dropHint()
    handEl.hidden = true
    const result = seam.win(slot, puzzle.kind, date, play, Math.max(1, play.filled - current.filledBefore))
    if (result.clover === 0) seam.see(SEEN.taught)
    seam.offerEgg()
    won = { result, kind: puzzle.kind, date, answer: null, up: date ? null : stepUp(seam.save, puzzle.kind), line: (result.together ? deck.together : !stage.calm && rng.int(3) === 0 ? deck.flew : deck.won).draw(rng), named: [] }
    if (result.clover > 0 || result.together) sound.together()
    else sound.won()
    const seconds = sound.sing(song, true, 0.5)
    stage.finale(arcade.settings.reducedMotion ? 0.6 : 2.1)
    stage.perch.sing(seconds)
    // The bird is on the wing: its words are on the card, when it has landed.
    hideBubble()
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

  const itemPic = (item: Item, size: number, cls = "item-pic") => icon(size, (g, s) => paintItem(g, item, s, scheme(), stage.theme), cls)
  /** Pictures that breathe: repainted a few times a second while they are on the screen. */
  let living: { g: CanvasRenderingContext2D; c: HTMLCanvasElement; s: number; paint: (g: CanvasRenderingContext2D, s: number, t: number) => void; at: number }[] = []
  const alive = (size: number, paint: (g: CanvasRenderingContext2D, s: number, t: number) => void, cls: string): HTMLCanvasElement => {
    const c = icon(size, (g, s) => paint(g, s, living.length), cls)
    const g = c.getContext("2d")
    if (g) living.push({ g, c, s: size, paint, at: living.length })
    return c
  }
  let lifeWait = 0
  let lifeTime = 0
  const live = (dt: number) => {
    lifeTime += dt
    lifeWait -= dt
    if (lifeWait > 0) return
    lifeWait = 1 / 20
    // Pictures that have left the page are let go, moving or not.
    living = living.filter((x) => x.c.isConnected)
    if (stage.calm) return
    for (const x of living) {
      x.g.clearRect(0, 0, x.s, x.s)
      x.paint(x.g, x.s, lifeTime + x.at)
    }
  }
  const visitorOf = (bed: number): Visitor | undefined => here().find((v) => bedOf(VISITORS.indexOf(v), PLANTS.length) === bed)

  // The bird walks the shelves with the child: from one card's edge to the next.
  type Spot = { x: number; y: number }
  let stroll: { from: Spot; to: Spot; p: number; wait: number; s: number } | null = null
  /** Everything that is read on a shelf. The bird stands on none of it. */
  const WORDS = ".bar-title, .badge, .seg-btn, .worn-name, .option-name, .earn, .price, .day-size, .day-kind, .month-head, .date, .earlier-day, .bar .close"
  const rectOf = (e: Element): Rect => {
    const b = e.getBoundingClientRect()
    return { x: b.left, y: b.top, w: b.width, h: b.height }
  }
  const strollSpots = (): { spots: Spot[]; s: number } => {
    const on = screen === "today" ? ".day-card" : screen === "choose" ? ".patterns .option" : screen === "garden" ? ".bed" : shelf === "bird" ? "" : ".worn canvas.big"
    if (!on) return { spots: [], s: 0 }
    const boxes = [...screenEl.querySelectorAll<HTMLElement>(on)].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0)
    const first = boxes[0]
    if (!first) return { spots: [], s: 0 }
    const words = [...screenEl.querySelectorAll(WORDS)].map(rectOf).filter((r) => r.w > 0)
    // In the garden it stands in the beds nobody lives in; elsewhere on a top edge, where there is sky: a card's, or, in the Nest, the picture's.
    if (screen === "garden") {
      const s = first.height * 0.46
      return { spots: clearPerches(boxes.flatMap((b, i) => (visitorOf(i) ? [] : [{ x: b.left + b.width * 0.72, y: b.bottom - b.height * 0.07 }])), s, words), s }
    }
    const top = Math.min(...boxes.map((b) => b.top))
    const s = Math.min(76, Math.max(0, top - (screenEl.querySelector(".bar")?.getBoundingClientRect().bottom ?? 0) - 6))
    if (s < 30) return { spots: [], s: 0 }
    const along = screen === "choose" ? [0.5] : [0.25, 0.5, 0.75]
    return { spots: clearPerches(boxes.filter((b) => b.top < top + 2).flatMap((b) => along.map((k) => ({ x: b.left + b.width * k, y: b.top + 1 }))), s, words), s }
  }
  const strollStep = (dt: number) => {
    const { spots, s } = strollSpots()
    const g = strollEl.getContext("2d")
    strollEl.hidden = spots.length === 0 || s === 0 || sheetOpen
    if (strollEl.hidden || !g) return
    if (!stroll) {
      const at = spots[Math.floor(spots.length / 2)] as Spot
      stroll = { from: at, to: at, p: 1, wait: 2.4, s }
    }
    stroll.s = s
    if (stroll.p >= 1) {
      // Wherever the card it stood on has gone, it is there.
      const near = spots.reduce((a, b) => (Math.hypot(a.x - (stroll?.to.x ?? 0), a.y - (stroll?.to.y ?? 0)) <= Math.hypot(b.x - (stroll?.to.x ?? 0), b.y - (stroll?.to.y ?? 0)) ? a : b))
      stroll.to = near
      stroll.from = near
      stroll.wait -= dt
      if (stroll.wait <= 0 && !stage.calm && spots.length > 1) {
        const others = spots.filter((x) => x !== near)
        stroll.to = rng.pick(others)
        stroll.p = 0
        stroll.wait = 3 + rng.next() * 3.5
      }
    } else stroll.p = Math.min(1, stroll.p + dt / 0.7)
    const { from, to, p } = stroll
    const e = p * p * (3 - 2 * p)
    const x = from.x + (to.x - from.x) * e
    const y = from.y + (to.y - from.y) * e - Math.sin(p * Math.PI) * s * 0.7
    const side = Math.ceil(s * 2)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    if (strollEl.width !== side * dpr) {
      strollEl.width = side * dpr
      strollEl.height = side * dpr
      strollEl.style.width = `${side}px`
      strollEl.style.height = `${side}px`
    }
    strollEl.style.transform = `translate(${x - side / 2}px, ${y - side * 0.8}px)`
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, side, side)
    const look = (BIRDS[seam.wearing("bird")] ?? BIRDS["lark"]) as BirdLook
    const pose = stage.perch.pose()
    drawBird(g, look, side / 2, side * 0.8, s, p < 1 ? { ...pose, wing: 0.55 + 0.45 * Math.sin(p * 26), up: 0.05, flip: to.x < from.x } : pose)
  }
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
    if (screen !== "home") turn()
    stroll = null
    screen = "home"
    stage.birdShown = true
    demo()
    const size = seam.save.prefs.size
    const open = openAt(size)
    const kind = open?.kind ?? wish(size)
    const play = h(
      "button",
      { class: "primary play", on: soon(() => playSize(seam.save.prefs.size)) },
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
            on: soon(() => {
              if (seam.save.prefs.size === n) return
              seam.save.prefs.size = n
              void seam.store()
              sound.click()
              showHome()
              screenEl.querySelector<HTMLButtonElement>(".size.on")?.focus({ preventScroll: true })
            }),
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
        tile("choose-tile", "choose", "Choose", soon(() => showChoose())),
        tile("today-tile", "day", "Today", soon(() => showToday()), h("span", { class: "threes", attrs: { "aria-hidden": "true" } }, ...[0, 1, 2].map((i) => h("i", { class: done & (1 << i) ? "on" : "" })))),
        tile("garden-tile", "flower", "Garden", soon(() => showGarden())),
        tile("nest-tile", "bird", "Nest", soon(() => showNest())),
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
      const open = seam.save.open[`d${kind.size}` as Slot]?.date === date || seam.waitingToday(kind.size) !== undefined
      const pattern = findItem("pattern", kind.pattern) as Item
      return h(
        "button",
        { class: `day-card${ready ? " done" : ""}${!ready && !dailyKinds(date).some((_, j) => j < i && !(done & (1 << j))) ? " primary-look" : ""}`, on: () => playToday(kind.size), label: `${kind.size} by ${kind.size}, ${say2(kind)}${ready ? ", done" : open ? ", open" : ""}` },
        itemPic(pattern, 48, "pattern-pic"),
        h("span", { class: "day-text" }, h("span", { class: "day-size", text: sizeText(kind.size) }), h("span", { class: "day-kind", text: say2(kind) })),
        h("span", { class: "day-mark" }, ready ? ic("flower") : ic(open ? "next" : "play")),
      )
    })
    // Begun on an earlier day and not finished: its place is kept, as the bird said. The latest are here; a touch shows every one that waits.
    const old = seam.earlier()
    const waits = seam.allWaiting().length
    const more = waits > old.length || old.length > 3
    const earlier: HTMLElement[] = old.slice(0, more ? 2 : 3).map((o) => h("button", { class: "earlier-day", label: `Go on with ${o.kind.size} by ${o.kind.size}, ${dayOf(o)}`, attrs: { "data-day": o.date }, on: () => goOn(o) }, h("span", { class: "earlier-size", text: sizeText(o.kind.size) }), h("span", { class: "earlier-on", text: dayOf(o) })))
    const allOf = (cls: string) => h("button", { class: `earlier-day ${cls}`, label: `All ${waits} that wait`, on: () => openWaiting() }, ic("again"), h("span", { class: "earlier-size", text: format(waits) }))
    if (more && old.length > 0) earlier.push(allOf("all-waiting"))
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
      h("div", { class: "bar" }, h("div", { class: "bar-title", text: "Today" }), waits > 0 ? allOf("bar-waiting") : null, close(() => showHome())),
      h(
        "div",
        { class: "today-body" },
        h("div", { class: "day-cards" }, ...cards, earlier.length > 0 ? h("div", { class: "earlier" }, ...earlier) : null),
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
    const beds = PLANTS.map((p, i) => {
      const guest = visitorOf(i)
      const wins = winsOf(save, p.key)
      const growth = stageOf(wins)
      return h(
        "button",
        { class: `bed s${growth} n${p.size}`, label: wins > 0 ? `${p.name}, ${["", "sprouting", "in bloom", "grand", "golden"][growth]}${guest ? `, ${guest.name}` : ""}` : guest ? `An empty bed, ${guest.name}` : "An empty bed", attrs: { "data-plant": p.key }, on: () => openPlant(p, guest) },
        bedPic(p, 60, growth, guest),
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

  const cloverPic = (size: number) => icon(size, (g, s) => drawClover(g, s / 2, s * 0.98, s * 0.95, 1, 0, true), "clover-pic")
  /** What a bed's plant stands before: a golden one is lit from behind (`.bed.s4`). */
  const bedColor = (growth: Growth) => (growth === 4 ? mix("#ffe27a", stage.theme.ui, 0.28) : stage.theme.ui)
  /** A bed, its plant in the breeze, and who lives by it. */
  const bedPic = (p: Plant, size: number, growth: Growth, guest: Visitor | undefined, cls = "plant-pic", clovers = seam.save.clover[p.key] ?? 0) =>
    alive(
      size,
      (g, s, t) => {
        drawPlant(g, p, s * (guest ? 0.42 : 0.5), s * 0.9, s * (guest ? 0.84 : 0.92), growth, stage.calm ? 0 : t, undefined, bedColor(growth))
        if (clovers > 0) drawClover(g, s * (guest ? 0.42 : 0.5), s * 0.96, s * 0.24, clovers, stage.calm ? 0 : t)
        if (guest) drawVisitor(g, guest.id, s * 0.76, s * 0.95, s * 0.4, { t: stage.calm ? 1 : t, blink: !stage.calm && Math.sin(t * 0.9) > 0.985, look: stage.calm ? 0 : Math.sin(t * 0.4) }, false, bedColor(growth))
      },
      cls,
    )

  function openPlant(p: Plant, guest?: Visitor): void {
    sound.click()
    const wins = winsOf(seam.save, p.key)
    const growth = stageOf(wins)
    const next = nextStageAt(wins)
    const kind = p.kind
    const can = kind !== null && seam.patternOpen(kind.pattern)
    const where = kind ? `${sizeText(kind.size)} · ${say2(kind)}` : "Today’s puzzles"
    openSheet(
      "plant-page",
      h("div", { class: "plant-big" }, bedPic(p, 132, growth, guest, "plant-pic big")),
      h(
        "div",
        { class: "plant-words" },
        h("div", { class: "plant-name", text: wins > 0 ? p.name : (seam.save.clover[p.key] ?? 0) > 0 ? "Clover" : "Nothing here yet" }),
        h("div", { class: "plant-where", text: where }),
        guest ? h("div", { class: "plant-where", text: `${guest.name} lives here.` }) : null,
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
      const inner = [itemPic(e.item, 72), ...(e.have ? [h("span", { class: `option-name${longWord(e.item.name) ? " long" : ""}`, text: e.item.name })] : wants(e))]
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
            if (shelf === "bird") {
              stage.perch.sing(sound.sing(makeSong(hashSeed(e.item.id), 7), true))
              stage.perch.rejoice()
            }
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
      h("div", { class: "nest-body" }, h("div", { class: "worn" }, shelf === "bird" ? alive(150, (g, s) => paintItem(g, worn, s, scheme(), stage.theme, stage.perch.pose()), "item-pic big") : alive(
            150,
            (g, s, t) => {
              // It breathes a little: nothing on a shelf is quite still.
              g.save()
              g.translate(s / 2, s * 0.95)
              g.rotate(stage.calm ? 0 : Math.sin(t * 1.1) * 0.018)
              const k = 0.97 + (stage.calm ? 0 : Math.sin(t * 1.7) * 0.008)
              g.scale(k, k)
              g.translate(-s / 2, -s * 0.95)
              paintItem(g, worn, s, scheme(), stage.theme)
              g.restore()
            },
            "item-pic big",
          ), h("div", { class: "worn-name", text: worn.name }), h("div", { class: "worn-badges" }, seeds(), points())), h("div", { class: `goods-grid g${items.length}` }, ...cards)),
    )
    screenEl.querySelector<HTMLButtonElement>(".close")?.focus({ preventScroll: true })
  }

  // ─── The card after a puzzle ───────────────────────────────────────────────

  /** When the card came: its egg opens nothing until the card has been there to see, for a tap then was meant for the board. */
  let cardAt = Number.NEGATIVE_INFINITY
  function showResult(again: boolean): void {
    if (!won) return
    if (!again) cardAt = performance.now()
    if (!again && won.named.length === 0) won.named = nameTwo()
    const { result, kind, date, answer, up } = won
    hud.hidden = true
    stage.birdShown = true
    const plant = findPlant(kindKey(kind)) as Plant
    const growth = stageOf(result.wins)
    // A seed comes with every growing of the bed: a clover alone brings none.
    const grew = result.seeds > 0 && growth > stageOf(result.wins - 1)
    const next = nextStageAt(result.wins)
    const gift = answer?.gift
    const chips = [...won.named.map((i) => ["New", i] as const), ...(gift ? [["Hatched", gift] as const] : [])].slice(-2)
    const nextDay = date ? SIZES.find((n) => n !== kind.size && !(doneToday(seam.save, date) & (1 << SIZES.indexOf(n)))) : undefined
    // Next leads on now and then; what was just played is then the other button.
    const lead = date ? null : leadOn(seam.save, kind, (p) => seam.patternOpen(p))
    const other = lead ? kind : up
    const go = lead ? h("button", { class: "primary next", label: `Next, ${sizeText(lead.size)}, ${say2(lead)}`, on: () => fresh(lead) }, h("span", { text: "Next" }), ic("next")) : date && nextDay ? h("button", { class: "primary next", on: () => playToday(nextDay) }, h("span", { text: sizeText(nextDay) }), ic("next")) : h("button", { class: "primary next", on: () => playSize(date ? seam.save.prefs.size : kind.size) }, h("span", { text: "Next" }), ic("next"))
    setScreen(
      "result",
      h(
        "div",
        { class: `card won${again || arcade.settings.reducedMotion ? " still" : ""}` },
        h(
          "div",
          { class: "card-top" },
          h("div", { class: "card-plant" }, bedPic(plant, 92, growth, undefined, "plant-pic", result.clover)),
          h(
            "div",
            { class: "card-words" },
            h("div", { class: "card-title", text: result.seeds === 0 ? "A clover!" : grew ? (["", "A sprout!", "In bloom!", "Grand!", "Golden!"][growth] as string) : plant.name }),
            h("div", { class: "card-sub", text: `${sizeText(kind.size)} · ${say2(kind)}` }),
            h("div", { class: "card-say", text: won.line }),
            h("div", { class: "card-facts" }, result.clover > 0 ? h("span", { class: "fact", label: `Clover, ${result.clover} in this bed` }, cloverPic(20), h("span", { text: format(result.clover) })) : null, result.seeds === 0 ? null : h("span", { class: "fact seeds-won", label: `${result.seeds} seeds` }, ic("seed"), h("span", { text: `+${result.seeds}` })), next === null || result.seeds === 0 ? null : h("span", { class: "fact", label: `${result.wins} of ${next} to grow` }, ic("flower"), h("span", { text: `${result.wins}/${next}` }))),
          ),
        ),
        chips.length > 0 ? h("div", { class: "chips" }, ...chips.map(([why, i]) => (why === "Hatched" && i.shelf !== "pattern" && i.shelf !== "visitor" && seam.wearing(i.shelf) !== i.id ? wearChip(i.shelf, i) : h("span", { class: "chip-new", label: `New: ${i.name}` }, itemPic(i, 30, "chip-pic"), h("span", { text: i.name }))))) : null,
        answer && answer.seeds > 0 ? h("div", { class: "chips" }, h("span", { class: "chip-new" }, ic("seed"), h("span", { text: `+${answer.seeds}` }))) : null,
        seam.egg ? markOffer(h("button", { class: "offer", attrs: seam.canAsk ? {} : { hidden: "" }, on: () => void hatch() }, alive(
              40,
              (g, s, t) => {
                // It rocks now and then: something is in there.
                g.save()
                g.translate(s / 2, s * 0.85)
                g.rotate(stage.calm ? 0 : Math.max(0, Math.sin(t * 0.9) - 0.6) * Math.sin(t * 19) * 0.3)
                g.translate(-s / 2, -s * 0.85)
                paintEgg(g, s, 0, true)
                g.restore()
              },
              "egg-pic",
            ), h("span", { text: "Hatch the egg" }))) : null,
        h(
          "div",
          { class: `card-actions${other ? " four" : ""}` },
          h("button", { class: "secondary round", label: "Home", on: () => leave(() => showHome()) }, ic("home")),
          h("button", { class: "secondary round", label: "Garden", on: () => leave(() => showGarden()) }, ic("flower")),
          other ? h("button", { class: "secondary up", label: `${sizeText(other.size)}, ${say2(other)}`, on: () => fresh(other) }, h("span", { text: (lead ?? other).size === kind.size ? (STRENGTH[other.tier] as string) : sizeText(other.size) }), (lead ?? other).size === kind.size ? buds(other.tier) : null) : null,
          go,
        ),
      ),
    )
    if (layout) clearCard(layout, true)
    seat()
    if (!again && won.named.some((i) => i.shelf === "visitor")) sound.visitor()
    if (!again) for (let i = 0; i < 3; i++) stage.fx.petals(stage.board.x + stage.board.size * (0.2 + i * 0.3), stage.board.y + stage.board.size * 0.3, 4, 9, ["#ffc247", "#ff7f9b", "#ffffff"], i * 0.12)
  }

  /** Just hatched, and not what the child has on: a touch puts it on. */
  const wearChip = (on: Worn, i: Item): HTMLElement =>
    h("button", { class: "chip-new chip-wear", label: `${i.name}. Put it on`, on: () => {
      seam.wear(on, i.id)
      dress()
      sound.good()
      showResult(true)
    } }, itemPic(i, 30, "chip-pic"), h("span", { text: i.name }), ic("next"))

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
  let hatched = false
  let momentThen: (() => void) | null = null
  async function hatch(): Promise<void> {
    if (performance.now() - cardAt < SETTLE_MS) return
    sound.score.setMood("problem")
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
    hatched = good
    sound.hush()
    if (good) sound.hatched()
    else sound.soft()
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
      h("button", { class: `moment-card ${good ? "good" : "soft"}`, on: go }, art, h("span", { class: "moment-word", text: good ? (answer.gift ? answer.gift.name : `+${answer.seeds} seeds`) : deck.asleep.draw(rng) }), answer.secondsAdded > 0 ? h("span", { class: "fact time", label: "More time" }, ic("clock"), h("span", { text: `+${clockText(answer.secondsAdded)}` })) : null),
    )
    screenEl.querySelector<HTMLButtonElement>(".moment-card")?.focus({ preventScroll: true })
  }

  function showEnd(): void {
    const v = seam.visit
    // Won as time ran out: what it brought is named here.
    const brought = nameTwo()
    const row = (name: IconName, label: string, value: string) => h("div", { class: "end-row" }, h("strong", {}, ic(name), h("span", { text: value })), h("span", { class: "end-label", text: label }))
    const rows = [v.won > 0 ? row("flower", v.won === 1 ? "Puzzle" : "Puzzles", format(v.won)) : null, v.seeds > 0 ? row("seed", v.seeds === 1 ? "Seed" : "Seeds", `+${format(v.seeds)}`) : null, v.squares > 0 ? row("choose", v.squares === 1 ? "Square" : "Squares", format(v.squares)) : null]
    const kept = Object.keys(seam.save.open).length + seam.save.aside.length > 0 && arcade.saves.available
    setScreen("end", h("div", { class: "card end-card" }, h("div", { class: "card-title", text: "Time’s up!" }), h("div", { class: "end-rows" }, ...rows), brought.length > 0 ? h("div", { class: "chips" }, ...brought.map((i) => h("span", { class: "chip-new", label: `New: ${i.name}` }, itemPic(i, 30, "chip-pic"), h("span", { text: i.name })))) : null, h("div", { class: "end-next", text: kept ? "Your place is kept for next time." : "The garden will be here." })))
    arrange()
  }

  // ─── The sheet ─────────────────────────────────────────────────────────────

  let sheetBack: HTMLElement | null = null
  function openSheet(cls: string, ...children: (HTMLElement | null)[]): void {
    sheetBack = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // A sheet is another screen: the second tap of a double tap on a bed is the garden's, and does not close the bed's page.
    if (!sheetOpen) turn()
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
    const { slot, puzzle, turn, salt, date, todays } = current
    const { planted } = current.play
    seam.endRound(Math.max(0, current.play.filled - current.filledBefore))
    const play = new Play(puzzle.shape, puzzle.givens, puzzle.solution)
    play.plant(toPlant(puzzle, planted))
    begin({ slot, puzzle, turn, salt, date, todays, play }, false)
  }

  // ─── Touch and mouse on the board ──────────────────────────────────────────

  window.addEventListener(
    "pointerdown",
    (event) => {
      if (turning.down(event.clientX, event.clientY, performance.now())) return
      event.stopImmediatePropagation()
      event.preventDefault()
    },
    true,
  )
  window.addEventListener(
    "click",
    (event) => {
      // A click made by a key or a script has no finger behind it.
      if (event.detail === 0 || turning.click()) return
      event.stopImmediatePropagation()
      event.preventDefault()
    },
    true,
  )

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
      soon(() => playSize(seam.save.prefs.size))()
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
      else if (!bulb.now) {
        stage.choose(-1)
        refresh()
      }
      return
    }
    dropHint()
    holding = { id: event.pointerId, cell: c, was: stage.chosen }
    // A finger that is not there (the game playing itself) cannot be held.
    if (event.isTrusted) canvas.setPointerCapture(event.pointerId)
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
    stage.perch.sing(sound.sing(makeSong(rng.int(1e9), 3 + rng.int(3)), false))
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
    if ((event.key === "Enter" || event.key === " ") && !turning.key(event.key, event.repeat, performance.now())) {
      event.preventDefault()
      return
    }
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
      // One press, one act: only walking, and going back or forward, go on while a key is held.
      if (event.repeat && !["z", "y", "u"].includes(key)) {
        event.preventDefault()
        return
      }
      if ((key === " " || key === "enter") && onButton) return
      if (key === "backspace" || key === "delete" || key === "0") erase()
      else if (key === "z") undo(event.shiftKey)
      else if (key === "u") undo()
      else if (key === "y") undo(true)
      else if (key === "n" || key === " ") toggleNotes()
      else if (key === "h") hint()
      else if (key === "enter" && bulb.now) hint()
      else if (key === "escape") {
        if (bulb.now) dropHint()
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

  // ─── The first puzzle shows how ────────────────────────────────────────────
  //
  // Nothing here is said. The numbers of a row (or a column, or a box) step
  // forward one after another, each on the board and on its key, and each key
  // goes dim. One key is left. The hand shows the square it is for. For the
  // very first number it shows the key as well; after that the child finds it,
  // or is shown it after a good look. With another flower held, the key first.
  // Once a row, a column and a box have been shown, it waits longer.

  let lesson: Lesson | null = null
  const shownKinds = new Set<string>()
  let lessonsMet = 0
  let guideT = 0
  let rounds = 0
  stage.onRoll = (at) => {
    const reason = stage.shown
    const play = current?.play
    if (!reason || !play) return
    if (at < 0) {
      rounds++
      for (const k of keyEls) k.classList.remove("used")
      return
    }
    const d = play.val[reason.roll[at] as number] as number
    if (reason.goal >= 0 && d) {
      keyEls[d - 1]?.classList.add("used")
      // Heard twice, then only seen: nobody is hurried by it.
      if (screen === "play" && rounds < 2) sound.roll(d, at)
    }
  }
  function guide(dt: number): void {
    const patience = shownKinds.size >= 3 && lessonsMet > 4 ? 7 : lessonsMet > 0 ? 2.2 : 1.1
    if (!current || !canPlay() || bulb.now || seam.seen(SEEN.taught) || current.play.shape.n > 6 || (sinceTouch < patience && !lesson)) {
      if (!handEl.hidden) handEl.hidden = true
      return
    }
    const { play } = current
    if (lesson && play.val[lesson.goal]) {
      // Done, by the child.
      if (play.val[lesson.goal] === lesson.digit) {
        shownKinds.add(lesson.kind)
        lessonsMet++
      }
      lesson = null
      unshow()
      return
    }
    if (twinsFor > 0 || sinceTouch < Math.min(patience, 0.5)) return
    // The square the child has chosen is the one to speak of, if there is something to show about it.
    const want = lessonNow(play, [stage.chosen, lesson?.goal ?? -1], shownKinds)
    if (!want) {
      handEl.hidden = true
      return
    }
    if (!lesson || lesson.goal !== want.goal || stage.shown === null) {
      lesson = want
      unshow()
      stage.show(want, true)
      guideT = 0
      handEl.hidden = true
      return
    }
    if (!stage.showedAll) {
      handEl.hidden = true
      return
    }
    // Shown. Now the hand (`pointsAt`).
    const cell = stage.board.cell
    let k = Math.max(0.6, Math.min(1.5, (cell * 0.6) / 54))
    let to: { x: number; y: number } | null = null
    const at = pointsAt(lesson, stage.chosen, stage.hand, lessonsMet, sinceTouch)
    const key = layout?.keys[lesson.digit - 1]
    if (at === "square") to = { x: stage.cellMiddle(lesson.goal).x, y: stage.cellMiddle(lesson.goal).y - cell * 0.12 }
    else if (at === "key" && key) {
      to = { x: key.x + key.w / 2, y: key.y + key.h * 0.8 }
      k = Math.max(k, 0.8)
    }
    guideT += dt
    handEl.hidden = to === null
    if (!to) return
    const tap = stage.calm ? 0 : Math.max(0, Math.sin(guideT * 3.4)) * 6 * k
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

  // The game playing itself: a finger that is not there, on the same buttons and the same board.
  const pilot = arcade.settings.pilot ? new Pilot(new Rng(5)) : null
  const press1 = (target: Element, x: number, y: number) => {
    const init = { clientX: x, clientY: y, pointerId: 77, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, button: 0 }
    target.dispatchEvent(new PointerEvent("pointerdown", init))
    target.dispatchEvent(new PointerEvent("pointerup", init))
    target.dispatchEvent(new MouseEvent("click", { clientX: x, clientY: y, bubbles: true, cancelable: true, detail: 1 }))
  }
  const hands = {
    board: (x: number, y: number) => {
      const b = canvas.getBoundingClientRect()
      press1(canvas, x + b.left, y + b.top)
    },
    button: (selector: string) => {
      const b = document.querySelector<HTMLElement>(selector)
      if (!b || b.hidden) return
      const at = b.getBoundingClientRect()
      press1(b, at.left + at.width / 2, at.top + at.height / 2)
    },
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
    live(dt)
    if (screen === "today" || screen === "choose" || screen === "garden" || screen === "nest") strollStep(dt)
    if (screen === "play" && current) {
      if (twinsFor > 0) {
        twinsFor -= dt
        if (twinsFor <= 0 && !bulb.now) unshow()
      }
      // A long look with nothing found: the bulb stirs. Nothing is said about it.
      if (sinceTouch > 40 && !locked && !bulb.now && !sheetOpen) el.hint.classList.add("nudge")
      if (!locked && !sheetOpen) current.play.seconds += dt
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
    sound.score.setMood(mood())
    sound.step(dt, current ? 1 - current.play.left / current.play.shape.cells : 0)
    pilot?.step(dt, { screen, play: current?.play ?? null, chosen: stage.chosen, locked, hinting: bulb.now !== null, cell: (c) => stage.cellMiddle(c) }, hands)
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
    const out = play.follow({ tech: "last", look: { say: "", where: "", cells: [] }, why: { say: "", cells: [], digits: 0, targets: [] }, step, size: play.shape.n, clear: -1 })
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
    if (seconds === 60 && screen === "play" && !bulb.now) say(deck.soon.draw(rng), 5)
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
      seam.endRound(squares)
    }
    seam.timeUp()
    // The loop that tells the music how things stand runs no more: it hears it here, and a garden on its way is let go.
    sound.score.setMood("end")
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
    start: (size: Size, pattern: Pattern, tier: Tier) => {
      fresh({ size, pattern, tier }, true)
      turning.forget()
    },
    today: (size: Size) => {
      playToday(size)
      turning.forget()
    },
    waiting: () => seam.allWaiting().length,
    board: (): Probe => ({ x: stage.board.x, y: stage.board.y, cell: stage.board.cell, n: stage.board.n }),
    state: () => ({ screen, chosen: stage.chosen, hand: stage.hand, pencil, left: current?.play.left ?? -1, val: [...(current?.play.val ?? [])], note: [...(current?.play.note ?? [])], solution: [...(current?.play.solution ?? [])], givens: [...(current?.play.givens ?? [])], hint: bulb.step, locked, egg: seam.egg, seeds: seam.save.seeds }),
    /** Fill squares rightly, as a child who knows, leaving `leave` empty. */
    fill: (leaving: number) => {
      const play = current?.play
      if (!play) return
      for (let c = 0; c < play.shape.cells && play.left > leaving; c++) if (!play.val[c]) after(play.put(c, play.solution[c] as number))
    },
    lesson: () => (lesson ? { goal: lesson.goal, digit: lesson.digit, kind: lesson.kind } : null),
    /** Where the bird may stand on this shelf, and the room it takes there. */
    perches: () => {
      const { spots, s } = strollSpots()
      return spots.map((p) => birdBox(p.x, p.y, s))
    },
    /** A hint's words, every way there is. */
    hintLines: (): string[] => Object.values(HINTS).flatMap((h) => [...h.look, ...h.why]).map((l) => l.replaceAll("{d}", "{8}").replaceAll("{w}", "diagonal")),
    /** Everything the bird may say. */
    lines: (): string[] => [...Object.values(LINES).flat(), ...Object.values(RULE).flat(), ...START].map((l) => l.replace("{d}", "{8}")),
    say: (text: string) => say(text, 9),
    glass: () => {
      if (stage.press) stage.press.held = 1
    },
  }
  // Only a script that asked for it before the game began gets it: nothing a child's browser does.
  const asked = globalThis as { latticelarkCheck?: boolean; latticelarkTest?: typeof test }
  if (asked.latticelarkCheck) asked.latticelarkTest = test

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
    sound.begin()
    resize()
    return
  }
  showHome()
  resize()
  sound.begin()
  void (async () => {
    if ((await seam.load()) && screen === "home") {
      applySettings()
      showHome()
    }
  })().catch((error: unknown) => console.error("[latticelark] could not load the save", error))
}
