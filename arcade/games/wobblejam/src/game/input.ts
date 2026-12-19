// The child's controls, every way in:
//
//   * a thumb anywhere on the arena: a stick appears where it lands and
//     steers while it drags; a quick tap there is a quick bonk;
//   * the bonk button: hold to wind up, let go to dash;
//   * keys: arrows or WASD to walk, Space, J, K or Enter to bonk;
//   * a gamepad: the left stick or the pad, and A or any face button.
//
// Directions are read on screen and handed to the round as world directions
// (the world is turned a quarter on an upright screen).

import type { Input } from "../sim/sim.ts"
import { h } from "./dom.ts"
import { screenToWorldDir } from "./view.ts"

const STICK_R = 54
const DEAD = 0.14
const TAP_MS = 220
const TAP_MOVE = 14
const QUICK_TICKS = 7

const MOVE_KEYS: Record<string, [number, number]> = {
  arrowup: [0, -1],
  w: [0, -1],
  arrowdown: [0, 1],
  s: [0, 1],
  arrowleft: [-1, 0],
  a: [-1, 0],
  arrowright: [1, 0],
  d: [1, 0],
}
const BONK_KEYS = new Set([" ", "j", "k", "enter", "x", "z"])

export class Controls {
  readonly stick: HTMLElement
  readonly knob: HTMLElement
  readonly button: HTMLButtonElement
  /** How the child last played: the hints show the matching picture. */
  last: "touch" | "mouse" | "key" | "pad" | null = null
  /** The child has steered, and has bonked (for the first round's hints). */
  steered = false
  bonked = false

  private readonly surface: HTMLElement
  private readonly active: () => boolean
  private stickId: number | null = null
  private ox = 0
  private oy = 0
  private sx = 0
  private sy = 0
  private downAt = 0
  private moved = 0
  private buttonIds = new Set<number>()
  private keys = new Set<string>()
  private quick = 0
  private pad = { x: 0, y: 0, bonk: false }

  constructor(surface: HTMLElement, overlay: HTMLElement, active: () => boolean) {
    this.surface = surface
    this.active = active
    this.knob = h("span", { class: "stick-knob" })
    this.stick = h("div", { class: "stick", attrs: { hidden: "", "aria-hidden": "true" } }, this.knob)
    this.button = h("button", { class: "bonk", label: "Bonk", attrs: { "data-hud": "" } }, h("span", { class: "bonk-face" }), h("span", { class: "bonk-fill" }))
    overlay.append(this.stick, this.button)

    surface.addEventListener("pointerdown", (e) => this.down(e))
    surface.addEventListener("pointermove", (e) => this.move(e))
    surface.addEventListener("pointerup", (e) => this.up(e))
    surface.addEventListener("pointercancel", (e) => this.up(e, true))
    surface.addEventListener("lostpointercapture", (e) => this.up(e, true))

    this.button.addEventListener("pointerdown", (e) => {
      if (!this.active()) return
      if (e.pointerType === "mouse" && e.button !== 0) return
      e.preventDefault()
      e.stopPropagation()
      this.last = e.pointerType === "mouse" ? "mouse" : "touch"
      this.buttonIds.add(e.pointerId)
      try {
        this.button.setPointerCapture(e.pointerId)
      } catch (error) {
        console.warn("[wobblejam] pointer capture was refused", error)
      }
      this.button.classList.add("down")
    })
    const buttonUp = (e: PointerEvent) => {
      if (!this.buttonIds.delete(e.pointerId)) return
      if (this.buttonIds.size === 0) this.button.classList.remove("down")
    }
    this.button.addEventListener("pointerup", buttonUp)
    this.button.addEventListener("pointercancel", buttonUp)
    this.button.addEventListener("lostpointercapture", buttonUp)
    // A click with no pointer (a screen reader, Enter on the focused button): a quick bonk.
    this.button.addEventListener("click", (e) => {
      e.stopPropagation()
      if (e.detail === 0 && this.active()) this.quick = QUICK_TICKS
    })

    window.addEventListener("keydown", (e) => {
      if (!this.active()) return
      const key = e.key.toLowerCase()
      if (!(key in MOVE_KEYS) && !BONK_KEYS.has(key)) return
      if (key === "enter" && e.target instanceof HTMLButtonElement && e.target !== this.button) return
      e.preventDefault()
      this.keys.add(key)
      this.last = "key"
    })
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()))
    window.addEventListener("blur", () => this.release())
  }

  private down(e: PointerEvent): void {
    if (!this.active() || this.stickId !== null) return
    if (e.pointerType === "mouse" && e.button !== 0) return
    e.preventDefault()
    this.last = e.pointerType === "mouse" ? "mouse" : "touch"
    this.stickId = e.pointerId
    try {
      this.surface.setPointerCapture(e.pointerId)
    } catch (error) {
      console.warn("[wobblejam] pointer capture was refused", error)
    }
    const r = this.surface.getBoundingClientRect()
    this.ox = e.clientX - r.left
    this.oy = e.clientY - r.top
    this.sx = 0
    this.sy = 0
    this.moved = 0
    this.downAt = performance.now()
    this.stick.hidden = false
    this.stick.style.transform = `translate(${this.ox}px, ${this.oy}px)`
    this.knob.style.transform = "translate(0px, 0px)"
  }

  private move(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return
    const r = this.surface.getBoundingClientRect()
    let dx = e.clientX - r.left - this.ox
    let dy = e.clientY - r.top - this.oy
    const d = Math.hypot(dx, dy)
    this.moved = Math.max(this.moved, d)
    // A thumb that runs past the ring drags the ring along: no dead stop at the edge.
    if (d > STICK_R * 1.25) {
      const pull = d - STICK_R * 1.25
      this.ox += (dx / d) * pull
      this.oy += (dy / d) * pull
      dx = e.clientX - r.left - this.ox
      dy = e.clientY - r.top - this.oy
      this.stick.style.transform = `translate(${this.ox}px, ${this.oy}px)`
    }
    const len = Math.hypot(dx, dy)
    const m = Math.min(1, len / STICK_R)
    this.sx = len > 0 ? (dx / len) * m : 0
    this.sy = len > 0 ? (dy / len) * m : 0
    if (m > 0.3) this.steered = true
    const kx = this.sx * STICK_R
    const ky = this.sy * STICK_R
    this.knob.style.transform = `translate(${kx}px, ${ky}px)`
  }

  private up(e: PointerEvent, cancelled = false): void {
    if (e.pointerId !== this.stickId) return
    this.stickId = null
    this.sx = 0
    this.sy = 0
    this.stick.hidden = true
    if (!cancelled && this.active() && performance.now() - this.downAt < TAP_MS && this.moved < TAP_MOVE) this.quick = QUICK_TICKS
  }

  /** Forget everything held (a screen change, a pause, the menu). */
  release(): void {
    if (this.stickId !== null) {
      if (this.surface.hasPointerCapture(this.stickId)) this.surface.releasePointerCapture(this.stickId)
    }
    this.stickId = null
    this.sx = this.sy = 0
    this.stick.hidden = true
    this.buttonIds.clear()
    this.button.classList.remove("down")
    this.keys.clear()
    this.quick = 0
  }

  private readPad(): void {
    this.pad = { x: 0, y: 0, bonk: false }
    const pads = typeof navigator.getGamepads === "function" ? navigator.getGamepads() : []
    for (const p of pads) {
      if (!p) continue
      let x = p.axes[0] ?? 0
      let y = p.axes[1] ?? 0
      if (p.buttons[12]?.pressed) y = -1
      if (p.buttons[13]?.pressed) y = 1
      if (p.buttons[14]?.pressed) x = -1
      if (p.buttons[15]?.pressed) x = 1
      const bonk = [0, 1, 2, 3, 5, 7].some((i) => p.buttons[i]?.pressed)
      if (Math.hypot(x, y) > 0.2 || bonk) {
        this.pad = { x, y, bonk }
        this.last = "pad"
        return
      }
    }
  }

  /** The input for the coming tick. Called once a tick of play. */
  read(turned: boolean): Input {
    this.readPad()
    let x = this.sx
    let y = this.sy
    let kx = 0
    let ky = 0
    for (const k of this.keys) {
      const dir = MOVE_KEYS[k]
      if (dir) {
        kx += dir[0]
        ky += dir[1]
      }
    }
    if (kx !== 0 || ky !== 0) {
      const l = Math.hypot(kx, ky)
      x = kx / l
      y = ky / l
      this.steered = true
    } else if (this.pad.x !== 0 || this.pad.y !== 0) {
      x = this.pad.x
      y = this.pad.y
      this.steered = true
    }
    const m = Math.hypot(x, y)
    if (m < DEAD) {
      x = 0
      y = 0
    } else if (m > 1) {
      x /= m
      y /= m
    }
    const [wx, wy] = screenToWorldDir(turned, x, y)
    let charge = this.buttonIds.size > 0 || this.pad.bonk || [...this.keys].some((k) => BONK_KEYS.has(k))
    if (this.quick > 0) {
      this.quick -= 1
      charge = this.quick > 0
    }
    if (charge) this.bonked = true
    return { x: wx, y: wy, charge }
  }

  /** The button shows the wind-up filling, 0 to 1. */
  showCharge(t: number, cooling: boolean): void {
    this.button.style.setProperty("--charge", t.toFixed(2))
    this.button.classList.toggle("cool", cooling)
  }
}
