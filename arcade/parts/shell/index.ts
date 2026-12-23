// The screens every game has, and how they behave: one screen at a time over
// the game's canvas, sheets over a screen, the keyboard on all of it, and
// every way back. Structure and behaviour only. Each color, shape, font,
// picture, sound and motion is the game's: `shell.css` lays things out and
// colors nothing, and every picture is a slot the game paints.
//
//   root
//     canvas.stage     the game's world, always there
//     .hud             round the play: `.bar`, `.strip`
//     .screen.<name>   title, pages, cards; empty and hidden in play
//     .sheet           over everything: the menu, a page of details
//
// `./screens.ts` has the pieces screens are made of; `./rooms.ts` says where
// the big things go; `./dom.ts` builds elements.

import type { Arcade } from "../../kit/src/index.ts"
import { meaning, nearest, Settle, type Way } from "../input/index.ts"
import type { Waits } from "../loop/index.ts"
import { type Child, h, type Props } from "./dom.ts"
import { type Insets, isShort, isWide, type Rect } from "./rooms.ts"

export { type Child, h, icon, type Props } from "./dom.ts"
export * from "./rooms.ts"
export * from "./screens.ts"

export type ShellSpec<Name extends string> = {
  /** What the canvas is, for a child who cannot see it. */
  readonly label: string
  readonly first: NoInfer<Name>
  /** Screens of plain DOM that cover the canvas: the canvas is not drawn under them. They get the class `page`. */
  readonly pages: readonly Name[]
  readonly waits: Waits
  /** The game's own: a button pressed, and the arrows moving from one to the next. */
  readonly sounds: { readonly press: () => void; readonly step: () => void }
}

/** What the focus goes to on a new screen: the one button a child most likely wants. */
const MAIN = "[data-main], button.primary, .chosen, .close-x"

export class Shell<Name extends string> {
  readonly canvas: HTMLCanvasElement
  readonly hud: HTMLElement
  readonly el: HTMLElement
  readonly sheet: HTMLElement
  readonly root: HTMLElement
  readonly waits: Waits
  /** The screen that is up. */
  name: Name
  private readonly arcade: Arcade
  private readonly spec: ShellSpec<Name>
  private open = false
  private before: Element | null = null
  private closed: (() => void) | null = null
  /** One press, one act: what was meant for the screen before does nothing on this one. */
  private readonly settle = new Settle()

  constructor(arcade: Arcade, root: HTMLElement, spec: ShellSpec<Name>) {
    this.arcade = arcade
    this.root = root
    this.spec = spec
    this.name = spec.first
    this.waits = spec.waits
    this.canvas = h("canvas", { class: "stage", label: spec.label, attrs: { role: "img" } })
    this.canvas.tabIndex = -1
    this.hud = h("div", { class: "hud", attrs: { hidden: "" } })
    this.el = h("div", { class: "screen" })
    this.sheet = h("div", { class: "sheet", attrs: { hidden: "", "data-modal": "" } })
    root.replaceChildren(this.canvas, this.hud, this.el, this.sheet)
    // A tap beside a sheet closes it.
    this.sheet.addEventListener("click", (event) => {
      if (event.target === this.sheet) this.closeSheet()
    })
    // First of all listeners: a press that falls reaches neither a button nor the canvas.
    const fall = (event: Event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    window.addEventListener("pointerdown", (event) => {
      document.documentElement.removeAttribute("data-keys")
      if (this.settle.press(event.clientX, event.clientY, performance.now(), event.pointerId)) fall(event)
    }, true)
    for (const up of ["pointerup", "pointercancel"] as const) window.addEventListener(up, (event) => this.settle.release(event.pointerId), true)
    window.addEventListener("keyup", (event) => {
      if (event.key === " " || event.key === "Enter") this.settle.keyUp(performance.now())
    }, true)
    window.addEventListener("click", (event) => {
      // Keys and scripts click with no count.
      const { pointerId } = event as PointerEvent
      if (event.detail > 0 && this.settle.click(pointerId >= 0 ? pointerId : undefined)) fall(event)
    }, true)
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  /** Put a screen up. The HUD and any sheet go; the main button gets the focus, unseen until a key is used. */
  show(name: Name, ...children: Child[]): void {
    const fromPlay = this.el.hidden === true
    this.hud.hidden = true
    this.closeSheet()
    // A card that comes in is a new one, whatever its screen is called; one drawn again (`still`) is not.
    if (name !== this.name || children.some((c) => c instanceof HTMLElement && c.classList.contains("card") && !c.classList.contains("still"))) this.settle.turned(performance.now(), fromPlay)
    this.name = name
    this.el.hidden = false
    this.el.className = `screen ${this.covered ? "page " : ""}${name}`
    this.el.replaceChildren(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false))
    this.focus(MAIN)
  }
  /** The play has the frame: no screen, no sheet, the HUD up, the canvas on the keys. `settle`: the first touch waits as on a card, for a game where a stray second tap would cost something (a door opened, a piece dropped). */
  play(name: Name, options: { readonly settle?: boolean } = {}): void {
    this.closeSheet()
    // A finger or a key already down is not a move; the next one is, at once.
    if (options.settle) this.settle.beganSettled(performance.now())
    else this.settle.began()
    this.name = name
    this.el.replaceChildren()
    this.el.hidden = true
    this.hud.hidden = false
    this.canvas.focus({ preventScroll: true })
  }
  /** A page covers the canvas. */
  get covered(): boolean {
    return this.spec.pages.includes(this.name)
  }
  focus(selector: string): void {
    this.front.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
  }
  /** Draw a screen again (another tab, the next page) with the focus where it was: `selector` finds its new self. */
  again(draw: () => void, selector: string): void {
    draw()
    this.focus(selector)
  }

  /** A button that sounds. `quiet`: it has a sound of its own. */
  button(cls: string, props: Omit<Props, "class"> & { readonly quiet?: boolean }, ...children: Child[]): HTMLButtonElement {
    const { quiet, on, ...rest } = props
    return h("button", { ...rest, class: cls, ...(on ? { on: quiet ? on : () => (this.spec.sounds.press(), on()) } : {}) }, ...children)
  }

  // ─── Sheets ────────────────────────────────────────────────────────────────

  get sheetOpen(): boolean {
    return this.open
  }
  /** `closed`: what the screen under it does once it has gone. */
  openSheet(content: HTMLElement, closed: (() => void) | null = null): void {
    if (!this.open) {
      this.before = document.activeElement
      this.settle.turned(performance.now())
    }
    this.open = true
    this.closed = closed
    this.sheet.hidden = false
    this.sheet.replaceChildren(content)
    this.focus(MAIN)
  }
  closeSheet(): void {
    if (!this.open) return
    this.open = false
    const { closed } = this
    this.closed = null
    // Back to play, or to a screen that was under it.
    if (this.el.hidden) this.settle.began()
    else this.settle.turned(performance.now())
    this.sheet.hidden = true
    this.sheet.replaceChildren()
    if (this.before instanceof HTMLElement && this.before.isConnected) this.before.focus({ preventScroll: true })
    else this.canvas.focus({ preventScroll: true })
    closed?.()
  }

  // ─── After a problem ───────────────────────────────────────────────────────

  /**
   * What a problem's answer meant: a moment, then on. A tap or a key skips it.
   * `content` is the game's own picture and word (`momentCard` in screens.ts
   * builds one). `then` runs once, and never after time is up.
   */
  moment(name: Name, content: (skip: () => void) => HTMLElement, seconds: number, then: () => void): void {
    let done = false
    const go = () => {
      if (done || this.arcade.over) return
      done = true
      this.waits.cancel("moment")
      then()
    }
    this.show(name, content(go))
    this.focus("button")
    this.waits.after(seconds, go, "moment")
  }

  // ─── The keyboard ──────────────────────────────────────────────────────────

  /** What is in front: a sheet, else the screen. */
  private get front(): HTMLElement {
    return this.open ? this.sheet : this.el
  }

  /**
   * Keys, everywhere. On screens and sheets the arrows go to the nearest
   * button that way, Space and Enter press the main one when none has the
   * focus, and Escape closes a sheet. `playing`: the play is up and takes its
   * own keys. The focus ring shows only once a key has been used. A held key
   * acts once, in play as on a screen, and only a way (an arrow, WASD) repeats.
   * One tapped again and again does not go straight through a new screen: what
   * it says is seen first.
   */
  keys(game: {
    readonly playing: () => boolean
    /** A key in play. `onButton`: a button of the HUD has the focus. True: the key was used. */
    readonly play: (event: KeyboardEvent, onButton: boolean) => boolean
    /** Escape with no sheet up: the menu from play, the title from a page. */
    readonly back: () => void
    /** Space or Enter with nothing in focus. True: done; else the main button is pressed. */
    readonly go?: () => boolean
  }): void {
    const page = document.documentElement
    window.addEventListener("keydown", (event) => {
      page.setAttribute("data-keys", "")
      if (this.arcade.over || this.arcade.paused || event.metaKey || event.ctrlKey || event.altKey) return
      const onButton = event.target instanceof HTMLButtonElement
      const go = event.key === " " || event.key === "Enter"
      // One press, one act.
      if (go ? this.settle.key(event.repeat, performance.now()) : event.repeat && !isWay(event.key)) {
        event.preventDefault()
        return
      }
      if (event.key === "Escape") {
        if (this.open) this.closeSheet()
        else game.back()
        return
      }
      if (game.playing() && !this.open) {
        if (onButton && go) return
        if (game.play(event, onButton)) {
          event.preventDefault()
          if (onButton) this.canvas.focus({ preventScroll: true })
        }
        return
      }
      const way = WAYS[event.key]
      if (way) {
        event.preventDefault()
        this.steer(way)
      } else if (go && !onButton) {
        event.preventDefault()
        if (!this.open && game.go?.()) return
        this.front.querySelector<HTMLButtonElement>("[data-main], button.primary, .moment-card, .chosen")?.click()
      }
    })
  }
  private steer(way: Way): void {
    const list = [...this.front.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")]
    const at = document.activeElement
    if (!(at instanceof HTMLButtonElement) || !list.includes(at)) {
      list[0]?.focus({ preventScroll: true })
      return
    }
    const to = nearest(at.getBoundingClientRect(), list.filter((b) => b !== at).map((b) => [b, b.getBoundingClientRect()] as const), way)
    if (!to) return
    to.focus({ preventScroll: true })
    this.spec.sounds.step()
  }

  // ─── Size ──────────────────────────────────────────────────────────────────

  /** The safe area. A script for the checks may set `globalThis.arcadeInsets` to try a phone's. */
  insets(): Insets {
    const forced = (globalThis as { arcadeInsets?: Insets }).arcadeInsets
    if (!forced) return this.arcade.settings.safeArea
    for (const side of ["top", "right", "bottom", "left"] as const) document.documentElement.style.setProperty(`--arcade-safe-${side}`, `${forced[side]}px`)
    return forced
  }
  /** Size the canvas to its frame at `scale` pixels to one, and mark the root `wide` or `short` for the CSS. */
  size(scale: number): { readonly w: number; readonly h: number; readonly inset: Insets } {
    const { canvas } = this
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const cw = Math.max(1, Math.round(w * scale))
    const ch = Math.max(1, Math.round(hh * scale))
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw
      canvas.height = ch
    }
    const inset = this.insets()
    this.root.classList.toggle("wide", isWide(w, hh, inset))
    this.root.classList.toggle("short", isShort(hh))
    return { w, h: hh, inset }
  }
  /** Where the bar and the strip stand, or the title's name and buttons. */
  place(rooms: { readonly bar: Rect; readonly strip: Rect }): void {
    for (const name of ["bar", "strip"] as const) for (const side of ["x", "y", "w", "h"] as const) this.root.style.setProperty(`--${name}-${side}`, `${rooms[name][side]}px`)
  }
  /** Now and whenever the frame changes. */
  onSize(resize: () => void): void {
    new ResizeObserver(resize).observe(this.canvas)
  }
}
const WAYS: Readonly<Record<string, Way>> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }
const isWay = (key: string): boolean => {
  const what = meaning(key)
  return what !== null && what !== "go" && what !== "back"
}
