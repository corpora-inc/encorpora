// What sits over a run: a menu button, the level's three moon drops and its
// berries (or, in endless, how far and the best), calls ("Sweet!"), quiet
// notes, and on the very first swing a finger that shows what to do. No play
// clock: the host's bar shows the time left.

import { h } from "./dom.ts"

export class Hud {
  readonly root: HTMLElement
  readonly menu: HTMLButtonElement
  private readonly moons: HTMLElement[]
  private readonly moonRow: HTMLElement
  private readonly berries: HTMLElement
  /** When the count last bumped, in milliseconds. */
  private bumped = -1000
  private readonly berryText: HTMLElement
  private readonly far: HTMLElement
  private readonly farText: HTMLElement
  private readonly bestText: HTMLElement
  private readonly call: HTMLElement
  private readonly note: HTMLElement
  private readonly coach: HTMLElement
  private callUntil = 0
  private callStart = 0
  private noteUntil = 0
  private shownBerries = -1
  private shownFar = -1

  constructor(onMenu: () => void) {
    this.menu = h("button", { class: "hud-menu", label: "Menu", on: onMenu }, h("span", { class: "bars" }))
    this.moons = [0, 1, 2].map(() => h("span", { class: "moon" }))
    this.moonRow = h("span", { class: "drops" }, ...this.moons)
    this.berryText = h("span", { class: "hud-num", text: "0" })
    this.berries = h("span", { class: "hud-berries" }, h("span", { class: "berry-mark", attrs: { "aria-hidden": "true" } }), this.berryText)
    this.farText = h("span", { class: "hud-num", text: "0" })
    this.bestText = h("span", { class: "hud-best" })
    this.far = h("span", { class: "hud-far" }, this.farText, h("span", { class: "hud-unit", text: "m" }), this.bestText)
    this.call = h("div", { class: "hud-call" })
    this.note = h("div", { class: "hud-note" })
    this.coach = h("div", { class: "coach", attrs: { hidden: "", "aria-hidden": "true" } }, h("span", { class: "coach-ring" }), hand())
    this.root = h(
      "div",
      { class: "hud", attrs: { hidden: "" } },
      h("div", { class: "hud-top" }, this.menu, h("div", { class: "hud-pill" }, this.moonRow, this.berries, this.far), h("span", { class: "hud-spacer" })),
      this.call,
      this.note,
      this.coach,
    )
  }

  show(mode: "level" | "endless", best: number, berry: string): void {
    this.root.hidden = false
    this.root.style.setProperty("--berry", berry)
    this.moonRow.hidden = mode !== "level"
    this.far.hidden = mode !== "endless"
    this.bestText.textContent = best > 0 ? `★ ${best}` : ""
    this.call.style.opacity = "0"
    this.note.style.opacity = "0"
    this.shownBerries = -1
    this.shownFar = -1
    for (const m of this.moons) m.classList.remove("on", "pop", "had")
  }

  /** The moon drops the child has already, from another flight: ringed, so the dark one is the one to look for. */
  had(bits: number): void {
    for (const [i, m] of this.moons.entries()) m.classList.toggle("had", ((bits >> i) & 1) === 1)
  }

  hide(): void {
    this.root.hidden = true
    this.coach.hidden = true
  }

  /** A moon drop taken: its mark fills with a pop. */
  drop(index: number): void {
    const m = this.moons[index]
    if (!m) return
    m.classList.add("on", "pop")
  }

  update(now: number, berries: number, metres: number): void {
    if (berries !== this.shownBerries) {
      this.shownBerries = berries
      this.berryText.textContent = String(berries)
      // In a rain of berries the last bump is let finish: begun again with each, the count would stay small.
      if (now - this.bumped > 280) {
        this.bumped = now
        this.berries.classList.remove("bump")
        void this.berries.offsetWidth
        if (berries > 0) this.berries.classList.add("bump")
      }
    }
    if (metres !== this.shownFar) {
      this.shownFar = metres
      this.farText.textContent = String(metres)
    }
    if (now < this.callUntil) {
      const age = (now - this.callStart) / 1000
      const pop = age < 0.12 ? 0.6 + (age / 0.12) * 0.55 : age < 0.25 ? 1.15 - ((age - 0.12) / 0.13) * 0.15 : 1
      this.call.style.opacity = String(Math.min(1, (this.callUntil - now) / 250))
      this.call.style.transform = `translate(-50%, 0) scale(${pop.toFixed(3)})`
    } else this.call.style.opacity = "0"
    this.note.style.opacity = now < this.noteUntil ? String(Math.min(1, (this.noteUntil - now) / 300)) : "0"
  }

  shout(text: string, now: number, big = false): void {
    this.call.textContent = text
    this.call.classList.toggle("big", big)
    this.callStart = now
    this.callUntil = now + (big ? 1300 : 900)
  }

  say(text: string, now: number, ms = 2200): void {
    this.note.textContent = text
    this.noteUntil = now + ms
  }

  /** The first swing: a finger pressing (hold) or lifting (let go); `null` hides it. */
  teach(what: "hold" | "let-go" | null): void {
    this.coach.hidden = what === null
    if (what) this.coach.dataset["what"] = what
  }
}

/** A pointing hand, drawn: its finger on the ring when it presses, off it when it lets go. */
function hand(): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(NS, "svg")
  svg.setAttribute("viewBox", "0 0 64 80")
  svg.setAttribute("class", "coach-hand")
  const path = document.createElementNS(NS, "path")
  path.setAttribute(
    "d",
    "M22 8c0-4 3-7 6.500-7s6.500 3 6.500 7v25c1-2 3-3 5.500-3 3 0 5 2 5.500 4.500 1-1.500 3-2.500 5-2.500 3 0 5 2 5.500 5 1-1 2.500-1.500 4-1.500 2.500 0 3.500 2.500 3.500 5V56c0 13-8 22-21 22-10 0-15-4-20-12L8 49c-2-3.500-1-7 1.500-8.500 3-1.700 6-.5 8 2L22 48z",
  )
  svg.append(path)
  return svg
}
