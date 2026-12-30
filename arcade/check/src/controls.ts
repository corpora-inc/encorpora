// What a child could press: every control in the game's frame, with its words
// and its hit box. The play probe finds its way through menus with it, and the
// `targets` rule measures it.

import type { Probe } from "./probe.ts"

export type Control = {
  /** Its text, aria-label or title: what a person would call it. */
  readonly label: string
  readonly tag: string
  readonly role: string | null
  /** Where it is drawn, in CSS px from the frame's top left. */
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /**
   * What answers a finger, measured by asking the page what is under each
   * point out from the middle: padding made with ::before counts, a part
   * covered by something else does not. 0 when its middle is covered.
   */
  readonly hit: { readonly width: number; readonly height: number }
  /** Where to press it: the middle of what is on screen. */
  readonly press: { readonly x: number; readonly y: number }
  readonly disabled: boolean
  /** Something else lies over its middle, so a press there goes to that. */
  readonly covered: boolean
  /** Part of it is outside a scrolling list or the frame: its hit box here is not all of it. */
  readonly cut: boolean
}

/** Run inside a frame: every visible control, in the page's order. */
export function controlsInFrame(): Control[] {
  const ROLES = ["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "option", "slider", "textbox", "gridcell"]
  const NATIVE = "button, a[href], input:not([type=hidden]), select, textarea, summary"
  const SELECTOR = `${NATIVE}, ${ROLES.map((role) => `[role=${role}]`).join(", ")}, [tabindex]:not([tabindex='-1'])`
  const probe = (window as unknown as { __arcadeProbe?: Probe }).__arcadeProbe
  const width = window.innerWidth
  const height = window.innerHeight
  const REACH = 60
  const found: Control[] = []
  for (const el of Array.from(document.querySelectorAll("body *"))) {
    const named = el.matches(SELECTOR)
    if (!named && !probe?.listens(el)) continue
    // A listener on a piece of a button is the button's.
    if (!named && el.parentElement?.closest(SELECTOR)) continue
    if (el.closest("[hidden], [inert]")) continue
    const style = getComputedStyle(el)
    if (style.display === "none" || style.visibility !== "visible" || style.pointerEvents === "none") continue
    if (typeof el.checkVisibility === "function" && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const box = el.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) continue
    // A canvas or a layer the size of the frame is the stage, not a control.
    if (!named && box.width >= width * 0.9 && box.height >= height * 0.5) continue
    if (el.tagName === "CANVAS" && box.width >= width * 0.9) continue
    if (box.right <= 0 || box.bottom <= 0 || box.left >= width || box.top >= height) continue

    // What is left of it inside every box that clips it.
    let left = Math.max(0, box.left)
    let top = Math.max(0, box.top)
    let right = Math.min(width, box.right)
    let bottom = Math.min(height, box.bottom)
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
      const upStyle = getComputedStyle(up)
      if (upStyle.overflowX === "visible" && upStyle.overflowY === "visible") continue
      const frame = up.getBoundingClientRect()
      left = Math.max(left, frame.left)
      top = Math.max(top, frame.top)
      right = Math.min(right, frame.right)
      bottom = Math.min(bottom, frame.bottom)
    }
    if (right - left < 1 || bottom - top < 1) continue
    const cut = right - left < box.width - 1 || bottom - top < box.height - 1

    const px = (left + right) / 2
    const py = (top + bottom) / 2
    const mine = (x: number, y: number) => {
      const at = document.elementFromPoint(x, y)
      if (!at) return false
      if (at === el || el.contains(at)) return true
      const forLabel = at.closest("label")
      return forLabel !== null && (forLabel.control === el || forLabel.contains(el))
    }
    let hit = { width: 0, height: 0 }
    const covered = !mine(px, py)
    if (!covered) {
      const out = (dx: number, dy: number) => {
        let reach = 0
        while (reach < REACH && mine(px + dx * (reach + 1), py + dy * (reach + 1))) reach++
        return reach
      }
      const across = [out(-1, 0), out(1, 0)] as const
      const down = [out(0, -1), out(0, 1)] as const
      // Past REACH there is no need to count: the drawn box says how big it is.
      hit = {
        width: Math.max(across[0], across[1]) >= REACH ? Math.max(box.width, across[0] + across[1]) : across[0] + across[1] + 1,
        height: Math.max(down[0], down[1]) >= REACH ? Math.max(box.height, down[0] + down[1]) : down[0] + down[1] + 1,
      }
    }
    const words = (el.getAttribute("aria-label") ?? "").trim() || (el.textContent ?? "").replace(/\s+/g, " ").trim() || (el.getAttribute("title") ?? "").trim()
    const input = el instanceof HTMLInputElement ? el : null
    found.push({
      label: (words || input?.labels?.[0]?.textContent?.trim() || input?.placeholder || "").slice(0, 80),
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute("role"),
      x: Math.round(box.left),
      y: Math.round(box.top),
      width: Math.round(box.width),
      height: Math.round(box.height),
      hit: { width: Math.round(hit.width), height: Math.round(hit.height) },
      press: { x: Math.round(px), y: Math.round(py) },
      disabled: (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true",
      covered,
      cut,
    })
  }
  return found
}

/** Run inside a frame: where the smallest visible element showing `text` is, control or not. */
export function textInFrame(text: string): { x: number; y: number; label: string } | null {
  const want = text.trim().toLowerCase()
  let best: { x: number; y: number; label: string; area: number } | null = null
  for (const el of Array.from(document.querySelectorAll("body *"))) {
    const words = (el.textContent ?? "").replace(/\s+/g, " ").trim()
    if (!words.toLowerCase().includes(want)) continue
    if (typeof el.checkVisibility === "function" && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const box = el.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    if (box.width === 0 || box.height === 0 || x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue
    if (!best || box.width * box.height <= best.area) best = { x, y, label: words.slice(0, 80), area: box.width * box.height }
  }
  return best ? { x: best.x, y: best.y, label: best.label } : null
}

/** The control a person means by `text`: the same words, then words that begin so, then words that hold it. */
export function matchControl(controls: readonly Control[], text: string): Control | null {
  const want = text.trim().toLowerCase()
  const usable = controls.filter((control) => !control.covered)
  const label = (control: Control) => control.label.toLowerCase()
  const ways: ((control: Control) => boolean)[] = [
    (control) => label(control) === want,
    (control) => label(control).startsWith(want),
    (control) => label(control).includes(want),
  ]
  for (const way of ways) {
    const found = usable.filter(way)
    // An enabled one before a greyed one; the innermost of nested ones (the later in the page).
    const pick = found.filter((control) => !control.disabled).at(0) ?? found.at(0)
    if (pick) return pick
  }
  return null
}

/** The smaller side of what answers a finger. */
export const smallestSide = (control: Control) => Math.min(control.hit.width, control.hit.height)
