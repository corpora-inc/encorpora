// What sits over a level: a menu button, the run's time with its three
// stars draining as targets pass, a thin progress line with your ghost on it, stunt calls, calm notes, and the two
// control pads at the bottom (whose icons turn to flips in the air). No play
// clock: the host's bar always shows the time left.

import { h, timeText } from "./dom.ts"
import type { Pad } from "./lesson.ts"

/** A pointing hand that presses; for a child on the keyboard, the key instead. */
function hand(key: string): HTMLElement {
  const NS = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(NS, "svg")
  svg.setAttribute("viewBox", "0 0 48 56")
  const path = document.createElementNS(NS, "path")
  // One finger up, three folded, a thumb.
  path.setAttribute("d", "M17 30V9a5 5 0 0 1 10 0v15a5 5 0 0 1 8 2 5 5 0 0 1 8 3v11c0 8-6 13-14 13h-4c-6 0-9-3-12-8L5 35c-2-4 3-8 7-4z")
  svg.append(path)
  return h("span", { class: "hand", attrs: { "aria-hidden": "true" } }, svg as unknown as Node, h("span", { class: "key", text: key }))
}

/** Milliseconds between two presses of the hand. */
const PRESS_MS = 620
/** Where the hand is at `now`: up, down on the pad for a quarter of the time, and up again. */
export function handAt(now: number): string {
  const t = (now % PRESS_MS) / PRESS_MS
  const ease = (x: number) => x * x * (3 - 2 * x)
  const down = t < 0.45 ? ease(t / 0.45) : t < 0.7 ? 1 : 1 - ease((t - 0.7) / 0.3)
  return `translateY(${(16 * (1 - down)).toFixed(1)}px) rotate(-8deg) scale(${(1 - 0.1 * down).toFixed(3)})`
}

export class Hud {
  readonly root: HTMLElement
  private readonly time: HTMLElement
  private readonly stars: HTMLElement[]
  private readonly bar: HTMLElement
  private readonly me: HTMLElement
  private readonly ghost: HTMLElement
  private readonly call: HTMLElement
  private readonly note: HTMLElement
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
    this.name = h("span", { class: "hud-name" })
    this.me = h("span", { class: "hud-me" })
    this.ghost = h("span", { class: "hud-ghost" })
    this.bar = h("div", { class: "hud-bar" }, this.ghost, this.me)
    this.call = h("div", { class: "hud-call" })
    this.note = h("div", { class: "hud-note" })
    this.padLeft = h("div", { class: "pad left" }, h("span", { class: "pad-icon" }), hand("←"))
    this.padRight = h("div", { class: "pad right" }, h("span", { class: "pad-icon" }), hand("→"))
    this.root = h(
      "div",
      { class: "hud", attrs: { hidden: "" } },
      h("div", { class: "hud-top" }, this.menu, h("div", { class: "hud-run" }, this.time, h("span", { class: "hud-stars" }, ...this.stars), this.name), h("span", { class: "hud-spacer" })),
      this.bar,
      h("div", { class: "hud-said" }, this.call, this.note),
      this.padLeft,
      this.padRight,
    )
  }

  show(levelName: string): void {
    this.root.hidden = false
    this.name.textContent = levelName
    this.call.style.opacity = "0"
    this.note.style.opacity = "0"
    this.shownTime = ""
  }

  hide(): void {
    this.root.hidden = true
  }

  /** Each frame. */
  update(now: number, seconds: number, targets: readonly [number, number], progress: number, ghost: number | null): void {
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
    // Stunt calls: a quick pop, then fade.
    if (now < this.callUntil) {
      const age = (now - this.callStart) / 1000
      const pop = age < 0.12 ? 0.85 + (age / 0.12) * 0.2 : age < 0.24 ? 1.05 - ((age - 0.12) / 0.12) * 0.05 : 1
      const fade = Math.min(1, (this.callUntil - now) / 300)
      this.call.style.opacity = String(fade)
      this.call.style.transform = `scale(${pop.toFixed(3)})`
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

  /** A hand presses this pad, for the child to do the same; `null`: none. The other pad goes quiet. It rests on a pad that is down, unless that has to come up and go down `again`. */
  hand(pad: Pad | null, now = 0, still = true, again = false): void {
    // Moved here and not by the stylesheet: an animation the browser runs can draw once more after a pause.
    if (pad) {
      const side = pad === "left" ? this.padLeft : this.padRight
      const drawn = side.querySelector<HTMLElement>(".hand")
      if (drawn) drawn.style.transform = still || (side.classList.contains("held") && !again) ? "" : handAt(now)
    }
    this.root.classList.toggle("show-left", pad === "left")
    this.root.classList.toggle("show-right", pad === "right")
  }

  /** The pads: drive icons on the ground; in the air the left one flips. */
  pads(left: boolean, right: boolean, airborne: boolean, keys: boolean): void {
    const mode = `${airborne ? "air" : "ground"}:${keys ? "keys" : ""}`
    if (mode !== this.padsMode) {
      this.padsMode = mode
      this.root.classList.toggle("airborne", airborne)
      this.root.classList.toggle("keys", keys)
    }
    this.padLeft.classList.toggle("held", left)
    this.padRight.classList.toggle("held", right)
  }
}
