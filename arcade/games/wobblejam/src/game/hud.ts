// What sits over a round: the menu button, the round's bell (a ring that
// empties, no digits: the host's bar shows session time, this is only how
// long until the bell), who is ahead, the goals, big calls, the count-in, and
// in the first round two pictures that teach (drag here, press there).

import type { Goal } from "../goals.ts"
import { goalText } from "../goals.ts"
import type { ArenaId } from "../sim/arenas.ts"
import { RIVALS } from "../sim/cast.ts"
import { score, type State, standings, teamScores } from "../sim/sim.ts"
import { type Look, paintPortrait } from "./art.ts"
import { h } from "./dom.ts"

type Chip = { root: HTMLElement; face: HTMLCanvasElement; num: HTMLElement; id: number; shown: number }

export class Hud {
  readonly root: HTMLElement
  readonly menu: HTMLButtonElement
  private readonly bell: HTMLElement
  private readonly board: HTMLElement
  private readonly hearts: HTMLElement
  private readonly goalBox: HTMLElement
  private readonly goalStars: HTMLElement[] = []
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
    this.call = h("div", { class: "hud-call", attrs: { "aria-live": "polite" } })
    this.count = h("div", { class: "hud-count", attrs: { "aria-hidden": "true" } })
    this.toast = h("div", { class: "hud-toast" })
    this.teachDrag = h("div", { class: "teach teach-drag", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "teach-ring" }), h("span", { class: "teach-thumb" }), h("span", { class: "teach-keys" }, ...["▲", "◀", "▼", "▶"].map((k) => h("span", { class: "key", text: k }))))
    this.teachPress = h("div", { class: "teach teach-press", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "teach-thumb" }), h("span", { class: "teach-keys" }, h("span", { class: "key space" })))
    // A laptop's first picture is its keys, not a thumb.
    if (typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches) for (const t of [this.teachDrag, this.teachPress]) t.classList.add("keys")
    this.root = h(
      "div",
      { class: "hud", attrs: { hidden: "" } },
      h("div", { class: "hud-top" }, this.menu, this.bell, this.board, this.hearts, this.goalBox),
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
    this.toast.className = "hud-toast"
    this.goalBox.replaceChildren()
    this.goalStars.length = 0
    for (let i = 0; i < goals.length; i++) {
      const star = h("span", { class: "goal-star", label: goalText(goals[i] as Goal, this.arena) })
      this.goalStars.push(star)
      this.goalBox.append(star)
    }
    this.hearts.hidden = state.cfg.mode !== "splash"
    this.buildBoard(state, child)
    this.teach(null)
    this.bell.classList.remove("ring")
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

  /** Each frame: the bell, the board, the hearts, the count-in. */
  update(state: State, child: number, fraction: number, now: number): void {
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
    // The count-in: 3, 2, 1.
    const n = state.phase === "count" ? Math.ceil(state.count / 50) : 0
    if (n !== this.lastCount) {
      this.lastCount = n
      this.showCount(n > 0 ? String(n) : "")
    }
    if (this.callTimer && now > this.callTimer) {
      this.call.className = "hud-call"
      this.callTimer = 0
    }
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

  shout(text: string, now: number, tone: "good" | "bad" | "gold" | undefined = undefined, ms = 1100): void {
    this.call.textContent = text
    this.call.className = "hud-call"
    void this.call.offsetWidth
    this.call.className = `hud-call show${tone ? ` ${tone}` : ""}`
    this.callTimer = now + ms
  }

  goalMet(i: number, now: number): void {
    const g = this.goals[i]
    if (!g) return
    this.goalStars[i]?.classList.add("on")
    this.toast.replaceChildren(h("span", { class: "toast-star" }), h("span", { text: goalText(g, this.arena) }))
    this.toast.className = "hud-toast"
    void this.toast.offsetWidth
    this.toast.className = "hud-toast show"
    this.toastTimer = now + 1800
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
