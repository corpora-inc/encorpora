// What sits over a round: the menu button, the round's bell (a ring that
// empties, no digits: the host's bar shows session time, this is only how
// long until the bell), who is ahead, the goals, big calls, the count-in, and
// in the first round two pictures that teach (drag here, press there).
//
// The goals are told before play and kept in sight: three cards under the
// count-in, each a picture and its words, which fly to the corner at "go" and
// stay there as pictures with their numbers, a ring filling round each.

import type { Goal } from "../goals.ts"
import { goalNumber, goalText } from "../goals.ts"
import type { ArenaId } from "../sim/arenas.ts"
import { RIVALS } from "../sim/cast.ts"
import { countOf, score, type State, standings, teamScores } from "../sim/sim.ts"
import { type Look, paintPortrait } from "./art.ts"
import { h } from "./dom.ts"
import { goalIcon, handPicture } from "./icons.ts"
import { type Box, placeCall, type Spot } from "./place.ts"

type Chip = { root: HTMLElement; face: HTMLCanvasElement; num: HTMLElement; id: number; shown: number }

export class Hud {
  readonly root: HTMLElement
  readonly menu: HTMLButtonElement
  private readonly bell: HTMLElement
  private readonly board: HTMLElement
  private readonly hearts: HTMLElement
  private readonly goalBox: HTMLElement
  /** The corner's pictures, one a goal; and the cards of the count-in. */
  private readonly goalStars: HTMLElement[] = []
  private readonly ask: HTMLElement
  private readonly top: HTMLElement
  private readonly filled: number[] = []
  private callAt: Spot | null = null
  private callSize: { width: number; height: number; font: number; screen: string } | null = null
  /** The numbers as last drawn. */
  private badges: readonly Box[] = []
  private toastAt: Spot | null = null
  private readonly call: HTMLElement
  private readonly count: HTMLElement
  private readonly toast: HTMLElement
  private readonly teachDrag: HTMLElement
  private readonly teachPress: HTMLElement
  private chips: Chip[] = []
  private looks: Look[] = []
  private callTimer = 0
  private toastTimer = 0
  private lastCount = -1
  private lastHearts = -1
  private goals: readonly Goal[] = []
  private arena: ArenaId = "green"
  private team = false

  constructor(onMenu: () => void) {
    this.menu = h("button", { class: "hud-menu", label: "Menu", on: onMenu, attrs: { "data-hud": "" } }, h("span", { class: "bars" }))
    this.bell = h("div", { class: "hud-bell", attrs: { role: "img", "aria-label": "Round" } }, h("span", { class: "bell-icon" }))
    this.board = h("div", { class: "hud-board" })
    this.hearts = h("div", { class: "hud-hearts", attrs: { hidden: "" } })
    this.goalBox = h("div", { class: "hud-goals" })
    this.ask = h("div", { class: "hud-ask", attrs: { hidden: "" } })
    this.top = h("div", { class: "hud-top" }, this.menu, this.bell, this.board, this.hearts, this.goalBox)
    this.call = h("div", { class: "hud-call", attrs: { "aria-live": "polite" } })
    this.count = h("div", { class: "hud-count", attrs: { "aria-hidden": "true" } })
    this.toast = h("div", { class: "hud-toast" })
    this.teachDrag = h("div", { class: "teach teach-drag", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "teach-ring" }), h("span", { class: "teach-thumb" }, handPicture(60)), h("span", { class: "teach-keys" }, ...["▲", "◀", "▼", "▶"].map((k) => h("span", { class: "key", text: k }))))
    this.teachPress = h("div", { class: "teach teach-press", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "teach-thumb" }, handPicture(60)), h("span", { class: "teach-keys" }, h("span", { class: "key space" })))
    // A laptop's first picture is its keys, not a thumb.
    if (typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches) for (const t of [this.teachDrag, this.teachPress]) t.classList.add("keys")
    this.root = h(
      "div",
      { class: "hud", attrs: { hidden: "" } },
      this.top,
      this.ask,
      this.call,
      this.count,
      this.toast,
      this.teachDrag,
      this.teachPress,
    )
  }

  show(state: State, looks: Look[], goals: readonly Goal[], child: number): void {
    this.root.hidden = false
    this.looks = looks
    this.goals = goals
    this.arena = state.cfg.arena
    this.team = state.cfg.mode === "buddies" || state.cfg.mode === "boss"
    this.lastCount = -1
    this.lastHearts = -1
    this.call.className = "hud-call"
    this.call.textContent = ""
    this.callTimer = 0
    this.callAt = null
    this.toast.className = "hud-toast"
    this.badges = []
    this.goalBox.replaceChildren()
    this.goalStars.length = 0
    for (let i = 0; i < goals.length; i++) {
      const star = this.picture(goals[i] as Goal, 20)
      this.goalStars.push(star)
      this.goalBox.append(star)
    }
    this.filled.length = 0
    this.goalBox.hidden = goals.length === 0
    this.ask.replaceChildren(...goals.map((g) => h("div", { class: "ask-card" }, this.picture(g, 34), h("span", { class: "ask-text", text: goalText(g, this.arena) }))))
    this.asking(state.phase === "count" && goals.length > 0)
    this.hearts.hidden = state.cfg.mode !== "splash"
    this.buildBoard(state, child)
    this.teach(null)
    this.bell.classList.remove("ring", "rung")
    this.root.classList.remove("over", "held")
    this.root.classList.toggle("lives", state.cfg.mode === "splash")
  }

  /** A goal's picture on a disc, its number beside it, a ring round it that fills. */
  private picture(g: Goal, size: number): HTMLElement {
    const n = goalNumber(g)
    return h("span", { class: "goal-pic", label: goalText(g, this.arena), attrs: { role: "img" } }, goalIcon(g, this.arena, size), n === null ? null : h("span", { class: "goal-n", text: String(n) }))
  }

  /** What the count-in's cards take of the screen, below the strip or above the floor. */
  asked(): { top: number; bottom: number } {
    if (this.ask.hidden) return { top: 0, bottom: 0 }
    const r = this.ask.getBoundingClientRect()
    const strip = this.top.getBoundingClientRect()
    const h = this.root.clientHeight
    return r.top > h / 2 ? { top: 0, bottom: Math.max(0, h - r.top) } : { top: Math.max(0, r.bottom - strip.bottom), bottom: 0 }
  }

  /** The goals as a list with their words, for the menu. */
  goalList(): HTMLElement | null {
    if (this.goals.length === 0) return null
    return h("div", { class: "menu-goals" }, ...this.goals.map((g, i) => {
      const pic = this.picture(g, 24)
      pic.classList.toggle("on", this.goalStars[i]?.classList.contains("on") ?? false)
      pic.style.setProperty("--p", String(this.filled[i] ?? 0))
      return h("div", { class: "menu-goal" }, pic, h("span", { text: goalText(g, this.arena) }))
    }))
  }

  /** The count-in's cards are up, or they fly to their pictures in the corner. */
  private asking(on: boolean): void {
    this.goalBox.classList.toggle("later", on)
    if (on) {
      this.ask.hidden = false
      this.ask.className = "hud-ask"
      return
    }
    if (this.ask.hidden || this.ask.classList.contains("gone")) return
    ;[...this.ask.children].forEach((card, i) => {
      const from = card.getBoundingClientRect()
      const to = this.goalStars[i]?.getBoundingClientRect()
      if (!to || !(card instanceof HTMLElement)) return
      card.style.setProperty("--dx", `${Math.round(to.left + to.width / 2 - from.left - from.width / 2)}px`)
      card.style.setProperty("--dy", `${Math.round(to.top + to.height / 2 - from.top - from.height / 2)}px`)
    })
    this.ask.classList.add("gone")
  }

  hide(): void {
    this.root.hidden = true
    this.teach(null)
  }

  private room = 0

  private buildBoard(state: State, child: number): void {
    this.board.replaceChildren()
    this.chips = []
    const room = this.root.clientWidth || window.innerWidth
    this.room = room
    const slots = this.team ? 2 : Math.min(5, state.cs.length)
    for (let i = 0; i < slots; i++) {
      const face = h("canvas", { class: "chip-face" })
      const num = h("span", { class: "chip-num", text: "88" })
      const root = h("div", { class: "chip" }, face, num)
      this.board.append(root)
      this.chips.push({ root, face, num, id: -2, shown: -1 })
    }
    // As many as fit beside the menu, the bell and the goals (never fewer than two: the leader and the child).
    while (this.chips.length > 2 && this.board.scrollWidth > this.board.clientWidth + 1) this.chips.pop()?.root.remove()
    for (const chip of this.chips) chip.num.textContent = "0"
    void child
  }

  /** Each frame: the bell, the board, the hearts, the goals, the count-in. `badges`: the numbers a call may not cover. */
  update(state: State, child: number, fraction: number, now: number, progress: readonly number[] = [], numbers: readonly (number | null)[] = [], badges: readonly Box[] = []): void {
    // Turned or resized: as many chips as fit.
    if (this.root.clientWidth !== this.room && this.root.clientWidth > 0) this.buildBoard(state, child)
    this.bell.style.setProperty("--left", fraction.toFixed(3))
    const closing = state.phase === "play" && state.left < 10 * 60
    this.bell.classList.toggle("ring", closing)
    // Who is ahead.
    if (this.team) {
      const totals = teamScores(state)
      const me = state.cs[child]
      const mine = me ? (totals.get(me.team) ?? 0) : 0
      let theirs = 0
      if (state.cfg.mode === "boss") theirs = score(state.cs.find((c) => c.boss) ?? (state.cs[0] as never))
      else for (const [t, v] of totals) if (me && t !== me.team) theirs = Math.max(theirs, v)
      const mineShown = state.cfg.mode === "boss" && me ? score(me) : mine
      this.setChip(this.chips[0], child, mineShown, true)
      const foe = state.cs.find((c) => c.boss) ?? state.cs.find((c) => me && c.team !== me.team)
      this.setChip(this.chips[1], foe?.id ?? -1, theirs, false)
    } else {
      const order = standings(state)
      const n = this.chips.length
      const shown = order.slice(0, n)
      if (!shown.some((c) => c.id === child)) {
        const me = state.cs[child]
        if (me) shown[n - 1] = me
      }
      shown.forEach((c, i) => {
        this.setChip(this.chips[i], c.id, score(c), c.id === child)
      })
    }
    // Hearts in Splash Out.
    if (state.cfg.mode === "splash") {
      const hearts = state.cs[child]?.hearts ?? 0
      if (hearts !== this.lastHearts) {
        this.lastHearts = hearts
        this.hearts.replaceChildren(...Array.from({ length: state.cfg.hearts ?? 3 }, (_, i) => h("span", { class: i < hearts ? "heart on" : "heart" })))
        this.hearts.setAttribute("aria-label", `${hearts} hearts`)
      }
    }
    // How far along each goal is.
    progress.forEach((p, i) => {
      if (Math.abs((this.filled[i] ?? 0) - p) < 0.005) return
      this.filled[i] = p
      this.goalStars[i]?.style.setProperty("--p", p.toFixed(3))
    })
    numbers.forEach((n, i) => {
      const el = this.goalStars[i]?.querySelector(".goal-n")
      if (el && n !== null && el.textContent !== String(n)) el.textContent = String(n)
    })
    // The count-in: 3, 2, 1, on the tick each is heard (sim.ts, `countOf`).
    const n = countOf(state)
    if (n !== this.lastCount) {
      this.lastCount = n
      if (n === 0) this.asking(false)
      this.showCount(n > 0 ? String(n) : "")
    }
    if (this.callTimer && now > this.callTimer) {
      this.call.className = "hud-call"
      this.callTimer = 0
      this.callAt = null
    }
    this.badges = badges
    if (this.toastTimer) this.placeToast(badges)
    if (this.callTimer) this.placeCall(badges)
    if (this.toastTimer && now > this.toastTimer) {
      this.toast.className = "hud-toast"
      this.toastTimer = 0
    }
  }

  private setChip(chip: Chip | undefined, id: number, value: number, mine: boolean): void {
    if (!chip) return
    if (chip.id !== id) {
      chip.id = id
      const look = this.looks[id]
      if (look) paintPortrait(chip.face, look, 30, "happy")
      chip.root.classList.toggle("mine", mine)
      const cast = look?.cast
      chip.root.setAttribute("aria-label", mine ? "You" : cast && cast !== "you" ? RIVALS[cast].name : "")
    }
    if (chip.shown !== value) {
      if (value > chip.shown && chip.shown >= 0) {
        chip.root.classList.remove("bump")
        void chip.root.offsetWidth
        chip.root.classList.add("bump")
      }
      chip.shown = value
      chip.num.textContent = String(value)
    }
  }

  showCount(text: string): void {
    // Called each frame while counting back in: only a new number pops.
    if (text === this.count.textContent) return
    this.count.textContent = text
    this.count.classList.remove("pop")
    if (text) {
      void this.count.offsetWidth
      this.count.classList.add("pop")
    }
  }

  /** What hangs over the round that a call or a toast keeps off, with a little air round a number. */
  private taken(els: readonly HTMLElement[], badges: readonly Box[]): Box[] {
    const shown = els.filter((el) => !el.hidden).map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0)
    return [...shown, ...badges.map((b) => ({ left: b.left - 6, top: b.top - 6, right: b.right + 6, bottom: b.bottom + 6 }))]
  }

  /** The toast hangs under the strip, clear of the hearts, the goals and the child's own number. */
  private placeToast(badges: readonly Box[]): void {
    const size = { width: this.toast.offsetWidth, height: this.toast.offsetHeight + 4 }
    const at = placeCall(size, this.open(), this.taken([this.hearts, this.goalBox, ...this.bonk()], badges), this.toastAt, [1])
    if (!at || at === this.toastAt) return
    this.toastAt = at
    this.toast.style.left = `${at.x}px`
    this.toast.style.top = `${at.top + 2}px`
  }

  /** Where a call or a toast may go: under the strip, off the edges and the very bottom. */
  private open(): Box {
    const strip = this.top.getBoundingClientRect()
    return { left: 8, top: Math.round(strip.bottom + 6), right: this.root.clientWidth - 8, bottom: this.root.clientHeight * 0.86 }
  }

  private bonk(): HTMLElement[] {
    const el = document.querySelector<HTMLElement>(".bonk")
    return el ? [el] : []
  }

  /** A call as large as it is drawn when nothing is in the way: measured, so that any font will do. */
  private measureCall(): { width: number; height: number; font: number; screen: string } {
    this.call.classList.remove("wordless")
    this.call.style.fontSize = ""
    this.call.style.setProperty("--fit", "1")
    return { width: this.call.offsetWidth, height: this.call.offsetHeight, font: Number.parseFloat(getComputedStyle(this.call).fontSize), screen: `${this.root.clientWidth}x${this.root.clientHeight}` }
  }

  /** A call goes in the band under the strip, and off the numbers, the goals, a toast and the bonk button: aside, lower, or smaller (place.ts). */
  private placeCall(badges: readonly Box[]): void {
    const taken = this.taken([this.hearts, this.goalBox, ...this.bonk()], badges)
    if (this.toastTimer > 0 && this.toastAt) {
      const { x, top } = this.toastAt
      const half = this.toast.offsetWidth / 2
      taken.push({ left: x - half, right: x + half, top, bottom: top + this.toast.offsetHeight + 4 })
    }
    if (this.callSize?.screen !== `${this.root.clientWidth}x${this.root.clientHeight}`) {
      this.callSize = this.measureCall()
      this.callAt = null
    }
    // It lands a little larger than it stays (style.css, `call` and `land`).
    const air = 1.12
    const { width, height, font } = this.callSize
    const at = placeCall({ width: width * air, height: height * air }, this.open(), taken, this.callAt)
    // No room for the words at any size: the bell swings alone, and any other call waits its turn unseen.
    this.call.classList.toggle("wordless", at === null)
    if (at === null) {
      this.callAt = null
      const bell = 56
      const spot = placeCall({ width: bell, height: bell }, this.open(), taken)
      if (!spot) return
      this.call.style.setProperty("--fit", "1")
      this.call.style.left = `${spot.x - 22}px`
      this.call.style.top = `${spot.top + 6}px`
      return
    }
    if (at === this.callAt) return
    this.callAt = at
    this.call.style.fontSize = `${font * at.size}px`
    this.call.style.setProperty("--fit", String(at.size))
    this.call.style.left = `${at.x - (width * at.size) / 2}px`
    this.call.style.top = `${at.top + (height * at.size * (air - 1)) / 2}px`
  }

  /** The round is over, and says so at once: the bell swings, a call, everything else goes quiet. */
  over(text: string, now: number, met: readonly boolean[]): void {
    this.bell.classList.remove("ring")
    this.bell.classList.add("rung")
    this.root.classList.add("over")
    this.asking(false)
    this.alreadyMet(met)
    this.toast.className = "hud-toast"
    this.toastTimer = 0
    this.shout(text, now, "gold", 4000, true)
  }

  shout(text: string, now: number, tone: "good" | "bad" | "gold" | undefined = undefined, ms = 1100, bell = false): void {
    this.call.replaceChildren(...(bell ? [h("span", { class: "call-bell", attrs: { "aria-hidden": "true" } }, h("span", { class: "bell-icon" }))] : []), h("span", { class: "call-text", text }))
    this.call.className = "hud-call"
    this.callAt = null
    this.callSize = null
    void this.call.offsetWidth
    this.call.className = `hud-call show${bell ? " stay" : ""}${tone ? ` ${tone}` : ""}`
    this.callTimer = now + ms
    this.placeCall(this.badges)
  }

  goalMet(i: number, now: number, ms = 1800): void {
    const g = this.goals[i]
    if (!g) return
    this.goalStars[i]?.classList.add("on")
    this.toast.replaceChildren(h("span", { class: "toast-star" }), h("span", { text: goalText(g, this.arena) }))
    this.toast.className = "hud-toast"
    void this.toast.offsetWidth
    this.toast.className = "hud-toast show"
    this.toastTimer = now + ms
    this.toastAt = null
  }

  /** Goals met before the round was left: their stars are already lit. */
  alreadyMet(met: readonly boolean[]): void {
    met.forEach((on, i) => {
      this.goalStars[i]?.classList.toggle("on", on)
    })
  }

  /** The first round's pictures: drag here, or press the button. */
  teach(what: "drag" | "press" | null): void {
    this.teachDrag.hidden = what !== "drag"
    this.teachPress.hidden = what !== "press"
  }
}
