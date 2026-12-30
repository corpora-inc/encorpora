// What sits over a run: the menu button, the score, the jar's three goals,
// what comes next, the power (or the magic filling toward one), calls
// ("Tumble! 4 in a chain"), and on a first run a finger that shows what to do. No play
// clock: the host's bar shows the time left.

import type { PowerKind } from "../sim/game.ts"
import { nameOf } from "../sim/kinds.ts"
import { drawPower, portrait } from "./art.ts"
import { SPRITE_SPAN } from "./creatures.ts"
import { h, picture } from "./dom.ts"
import type { Layout, Rect } from "./layout.ts"

/** A goal as shown: its words, its picture (made fresh each time it is drawn, `size` px), and the number that goes with the picture. */
export type GoalShown = { readonly text: string; readonly count: string | null; readonly art: (size: number) => HTMLElement }

const POWER_NAMES: Record<PowerKind, string> = { pop: "Pop", rainbow: "Rainbow", shrink: "Shrink", flame: "Dragon flame", petals: "Dragon petals", moonlight: "Moonlight", spark: "Dragon spark", honey: "Dragon honey", snow: "Dragon snow" }

export class Hud {
  readonly root: HTMLElement
  readonly menu: HTMLButtonElement
  private readonly scoreBox: HTMLElement
  private readonly scoreText: HTMLElement
  private readonly bestText: HTMLElement
  private readonly goalsBox: HTMLElement
  private readonly nextBox: HTMLElement
  private readonly powerSlot: HTMLElement
  private readonly call: HTMLElement
  private readonly banner: HTMLElement
  private readonly coach: HTMLElement
  private callUntil = 0
  private callStart = 0
  private bannerUntil = 0
  private shownScore = -1
  private shownNext = -1
  private shownPower = ""
  private mode: Layout["mode"] = "tall"
  private goals: readonly GoalShown[] = []
  private goalBits = -1
  private readonly onPower: () => void

  constructor(onMenu: () => void, onPower: () => void) {
    this.onPower = onPower
    this.menu = h("button", { class: "hud-menu", label: "Menu", on: onMenu }, h("span", { class: "bars" }))
    this.scoreText = h("span", { class: "hud-num", text: "0" })
    this.bestText = h("span", { class: "hud-best" })
    this.scoreBox = h("div", { class: "hud-score", label: "Score" }, this.scoreText, this.bestText)
    this.goalsBox = h("div", { class: "hud-goals" })
    this.nextBox = h("div", { class: "hud-next", attrs: { role: "img" } })
    this.powerSlot = h("div", { class: "hud-power" })
    this.call = h("div", { class: "hud-call" })
    this.banner = h("div", { class: "hud-banner" })
    this.coach = h("div", { class: "coach", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "coach-ring" }), h("span", { class: "coach-dot" }))
    this.root = h("div", { class: "hud", attrs: { hidden: "" } }, this.menu, this.scoreBox, this.goalsBox, this.nextBox, this.powerSlot, this.call, this.banner, this.coach)
  }

  place(layout: Layout): void {
    this.mode = layout.mode
    this.root.dataset["mode"] = layout.mode
    const put = (el: HTMLElement, r: Rect, k = layout.k) => {
      el.style.left = `${Math.round(r.x)}px`
      el.style.top = `${Math.round(r.y)}px`
      // What is in it is drawn for a phone, and enlarged with its box.
      el.style.width = `${Math.round(r.w / k)}px`
      el.style.height = `${Math.round(r.h / k)}px`
      el.style.scale = String(k)
    }
    put(this.menu, layout.menu)
    put(this.scoreBox, layout.score)
    put(this.goalsBox, layout.goals)
    put(this.nextBox, layout.next)
    put(this.powerSlot, layout.power)
    // Its letters are sized by the screen already, and it pops about its own middle.
    put(this.call, layout.call, 1)
    const jarLeft = layout.ox - layout.scale * 0.6
    const jarW = layout.width - jarLeft * 2
    put(this.banner, { x: Math.max(8, jarLeft), y: layout.oy + layout.scale * 3.2, w: Math.min(layout.width - 16, Math.max(jarW, 220)), h: 0 })
    this.banner.style.height = ""
    put(this.coach, { x: layout.ox + layout.scale * 2, y: layout.oy - layout.scale * 1.6, w: 1, h: 1 })
    // The mode may have changed: draw the same goals again in its form.
    const bits = Math.max(0, this.goalBits)
    this.goalBits = -1
    this.renderGoals(bits)
  }

  show(best: number, format: (n: number) => string): void {
    this.root.hidden = false
    this.call.style.opacity = "0"
    this.shownScore = -1
    this.shownNext = -1
    this.shownPower = ""
    this.bestText.textContent = best > 0 ? `Best ${format(best)}` : ""
  }

  hide(): void {
    this.root.hidden = true
    this.coach.hidden = true
  }

  setGoals(goals: readonly GoalShown[], bits: number, banner: boolean): void {
    this.goals = goals
    this.goalBits = -1
    this.renderGoals(bits)
    if (banner && goals.length > 0) {
      this.banner.replaceChildren(
        ...goals.map((goal, i) => h("span", { class: `banner-goal${(bits >> i) & 1 ? " done" : ""}` }, h("span", { class: (bits >> i) & 1 ? "star on" : "star" }), goal.art(28), h("span", { text: goal.text }))),
      )
      this.bannerUntil = performance.now() + 3200
      this.banner.style.opacity = "1"
    }
  }

  /** The goals as marks (tall) or as a list with words (wide). */
  renderGoals(bits: number): void {
    if (bits === this.goalBits) return
    this.goalBits = bits
    if (this.goals.length === 0) {
      this.goalsBox.replaceChildren()
      return
    }
    if (this.mode === "tall") {
      this.goalsBox.replaceChildren(
        h("span", { class: "stars", label: this.goals.map((g, i) => `${g.text}${(bits >> i) & 1 ? ", done" : ""}`).join("; ") }, ...this.goals.map((goal, i) =>
            // Won: its star. Not yet: what it asks for.
            (bits >> i) & 1 ? h("span", { class: "star on" }) : h("span", { class: "goal-mini" }, goal.art(22), goal.count !== null && goal.count.length <= 2 ? h("b", { text: goal.count }) : null),
          ),
        ),
      )
    } else {
      this.goalsBox.replaceChildren(
        ...this.goals.map((goal, i) =>
          h("div", { class: `goal-row${(bits >> i) & 1 ? " done" : ""}` }, h("span", { class: (bits >> i) & 1 ? "star on" : "star" }), goal.art(24), h("span", { class: "goal-text", text: goal.text })),
        ),
      )
    }
  }

  setScore(score: number, format: (n: number) => string): void {
    if (score === this.shownScore) return
    const bump = score > this.shownScore && this.shownScore >= 0
    this.shownScore = score
    this.scoreText.textContent = format(score)
    if (bump) {
      this.scoreBox.classList.remove("bump")
      void this.scoreBox.offsetWidth
      this.scoreBox.classList.add("bump")
    }
  }

  setNext(tier: number): void {
    if (tier === this.shownNext) return
    this.shownNext = tier
    this.nextBox.setAttribute("aria-label", `Next: ${nameOf(tier)}`)
    this.nextBox.replaceChildren(
      picture("next-art", 46, 46, (g) => {
        const R = 13 + tier * 1.6
        const img = portrait(tier, R * 2)
        const span = SPRITE_SPAN * R
        g.drawImage(img, 23 - span / 2, 23 - span / 2, span, span)
      }),
    )
  }

  /** The power slot: a held power (tap: into the dropper), the creature waiting (tap: back), or the magic filling. */
  setPower(held: PowerKind | null, armed: boolean, waiting: number | null, magic: number): void {
    const key = armed ? `armed:${waiting}` : held ? `held:${held}` : `magic:${Math.round(magic * 20)}`
    if (key === this.shownPower) return
    this.shownPower = key
    if (armed) {
      const tier = waiting ?? 0
      this.powerSlot.replaceChildren(
        h(
          "button",
          { class: "power-button armed", label: `Back to ${nameOf(tier)}`, on: this.onPower },
          picture("power-art", 44, 44, (g) => {
            const R = 12
            const img = portrait(tier, R * 2)
            const span = SPRITE_SPAN * R
            g.drawImage(img, 22 - span / 2, 22 - span / 2, span, span)
          }),
        ),
      )
      return
    }
    if (held) {
      this.powerSlot.replaceChildren(
        h(
          "button",
          { class: `power-button ready ${held}`, label: POWER_NAMES[held], on: this.onPower },
          picture("power-art", 44, 44, (g) => {
            g.translate(22, 22)
            drawPower(g, held, 15, 0.3)
          }),
        ),
      )
      return
    }
    this.powerSlot.replaceChildren(h("div", { class: "magic", label: "Magic", attrs: { role: "img", style: `--fill:${Math.round(magic * 100)}%` } }, h("span", { class: "magic-core" })))
  }

  /** The power cannot help just now: its button shakes its head. */
  refuse(): void {
    const button = this.powerButton()
    if (!button) return
    button.classList.remove("no")
    void button.offsetWidth
    button.classList.add("no")
  }

  /** The power button, for the first-power hint. */
  powerButton(): HTMLElement | null {
    return this.powerSlot.querySelector("button")
  }

  update(now: number): void {
    if (now < this.callUntil) {
      const age = (now - this.callStart) / 1000
      const pop = age < 0.12 ? 0.6 + (age / 0.12) * 0.55 : age < 0.25 ? 1.15 - ((age - 0.12) / 0.13) * 0.15 : 1
      this.call.style.opacity = String(Math.min(1, (this.callUntil - now) / 250))
      this.call.style.transform = `scale(${pop.toFixed(3)})`
    } else if (this.call.style.opacity !== "0") this.call.style.opacity = "0"
    if (this.bannerUntil > 0) {
      const left = this.bannerUntil - now
      if (left <= 0) {
        this.banner.style.opacity = "0"
        this.bannerUntil = 0
      } else this.banner.style.opacity = String(Math.min(1, left / 400))
    }
  }

  /** `more`: a small line under it. `gold`: what was called was aimed, and paid for it. */
  shout(text: string, now: number, { big = false, more = "", gold = false }: { big?: boolean; more?: string; gold?: boolean } = {}): void {
    this.call.replaceChildren(h("span", { class: `call-plate${gold ? " gold" : ""}${more ? " two" : ""}` }, h("span", { text }), more ? h("span", { class: "call-more", text: more }) : null))
    this.call.classList.toggle("big", big)
    this.callStart = now
    this.callUntil = now + (big ? 1600 : 1000)
  }

  /** The first run: a finger sliding over the jar and pressing. `null` hides it. */
  teach(what: "aim" | "power" | null, at: Rect | null = null): void {
    this.coach.hidden = what === null
    if (!what) return
    this.coach.dataset["what"] = what
    if (at) {
      this.coach.style.left = `${Math.round(at.x)}px`
      this.coach.style.top = `${Math.round(at.y)}px`
    }
  }
}
