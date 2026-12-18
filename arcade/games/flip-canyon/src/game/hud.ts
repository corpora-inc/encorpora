// What sits over a level: a menu button, the run's time with its three
// stars draining as targets pass, the play clock when it is metered, a thin
// progress line with your ghost on it, stunt calls, calm notes, and the two
// control pads at the bottom (whose icons turn to flips in the air).

import { clockText, h, timeText } from "./dom.ts"

export class Hud {
  readonly root: HTMLElement
  private readonly time: HTMLElement
  private readonly stars: HTMLElement[]
  private readonly clock: HTMLElement
  private readonly bar: HTMLElement
  private readonly me: HTMLElement
  private readonly ghost: HTMLElement
  private readonly call: HTMLElement
  private readonly note: HTMLElement
  private readonly count: HTMLElement
  private readonly padLeft: HTMLElement
  private readonly padRight: HTMLElement
  readonly menu: HTMLButtonElement
  private readonly name: HTMLElement
  private shownTime = ""
  private callUntil = 0
  private callStart = 0
  private noteUntil = 0
  private padsMode = ""

  constructor(onMenu: () => void) {
    this.menu = h("button", { class: "hud-menu", label: "Menu", on: onMenu }, h("span", { class: "bars" }))
    this.time = h("span", { class: "hud-time", text: "0.0" })
    this.stars = [0, 1, 2].map(() => h("span", { class: "hud-star on", text: "★" }))
    this.clock = h("span", { class: "hud-clock" })
    this.name = h("span", { class: "hud-name" })
    this.me = h("span", { class: "hud-me" })
    this.ghost = h("span", { class: "hud-ghost" })
    this.bar = h("div", { class: "hud-bar" }, this.ghost, this.me)
    this.call = h("div", { class: "hud-call" })
    this.note = h("div", { class: "hud-note" })
    this.count = h("div", { class: "hud-count" })
    this.padLeft = h("div", { class: "pad left" }, h("span", { class: "pad-icon" }))
    this.padRight = h("div", { class: "pad right" }, h("span", { class: "pad-icon" }))
    this.root = h(
      "div",
      { class: "hud", attrs: { hidden: "" } },
      h("div", { class: "hud-top" }, this.menu, h("div", { class: "hud-run" }, this.time, h("span", { class: "hud-stars" }, ...this.stars), this.name), this.clock),
      this.bar,
      this.call,
      this.note,
      this.count,
      this.padLeft,
      this.padRight,
    )
  }

  show(levelName: string): void {
    this.root.hidden = false
    this.name.textContent = levelName
    this.call.style.opacity = "0"
    this.note.style.opacity = "0"
    this.count.textContent = ""
    this.shownTime = ""
  }

  hide(): void {
    this.root.hidden = true
  }

  /** Each frame. */
  update(now: number, seconds: number, targets: readonly [number, number], progress: number, ghost: number | null, remaining: number | null, grace: boolean): void {
    const text = timeText(seconds)
    if (text !== this.shownTime) {
      this.shownTime = text
      this.time.textContent = text
      ;(this.stars[2] as HTMLElement).classList.toggle("on", seconds <= targets[0])
      ;(this.stars[1] as HTMLElement).classList.toggle("on", seconds <= targets[1])
    }
    this.me.style.transform = `translateX(${(progress * 100).toFixed(2)}%)`
    if (ghost === null) this.ghost.style.display = "none"
    else {
      this.ghost.style.display = ""
      this.ghost.style.transform = `translateX(${(ghost * 100).toFixed(2)}%)`
    }
    const clock = remaining === null ? "" : grace ? "Last run!" : clockText(remaining)
    if (this.clock.textContent !== clock) this.clock.textContent = clock
    this.clock.classList.toggle("grace", grace)

    // Stunt calls: a quick pop, then fade.
    if (now < this.callUntil) {
      const age = (now - this.callStart) / 1000
      const pop = age < 0.12 ? 0.85 + (age / 0.12) * 0.2 : age < 0.24 ? 1.05 - ((age - 0.12) / 0.12) * 0.05 : 1
      const fade = Math.min(1, (this.callUntil - now) / 300)
      this.call.style.opacity = String(fade)
      this.call.style.transform = `translate(-50%, 0) scale(${pop.toFixed(3)})`
    } else if (this.call.style.opacity !== "0") this.call.style.opacity = "0"
    if (now < this.noteUntil) this.note.style.opacity = String(Math.min(1, (this.noteUntil - now) / 400))
    else if (this.note.style.opacity !== "0") this.note.style.opacity = "0"
  }

  shout(text: string, now: number, big = false): void {
    this.call.textContent = text
    this.call.classList.toggle("big", big)
    this.callStart = now
    this.callUntil = now + 1300
  }

  say(text: string, now: number, ms = 2600): void {
    this.note.textContent = text
    this.noteUntil = now + ms
  }

  countdown(seconds: number | null): void {
    const text = seconds === null || seconds > 10 ? "" : String(Math.max(0, Math.ceil(seconds)))
    if (this.count.textContent !== text) this.count.textContent = text
  }

  /** The pads: drive icons on the ground, flip icons in the air. `teach` makes them bigger, the first time. */
  pads(left: boolean, right: boolean, airborne: boolean, teach: boolean, keys: boolean): void {
    const mode = `${airborne ? "air" : "ground"}:${teach ? "teach" : ""}:${keys ? "keys" : ""}`
    if (mode !== this.padsMode) {
      this.padsMode = mode
      this.root.classList.toggle("airborne", airborne)
      this.root.classList.toggle("teach", teach)
      this.root.classList.toggle("keys", keys)
    }
    this.padLeft.classList.toggle("held", left)
    this.padRight.classList.toggle("held", right)
  }
}
