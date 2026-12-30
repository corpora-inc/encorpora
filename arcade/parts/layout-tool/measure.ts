// Runs inside the game's frame, so it is one function that imports nothing:
// what on this screen does not fit.

export type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export type MeasureOptions = {
  readonly inset: Insets
  /** The least size of anything to touch. */
  readonly minTarget: number
  /** Marks inside a button that must stay inside it, beside its text and pictures. */
  readonly marks: string
  /** Pictures drawn on squares larger than what is drawn: allowed to reach past their button. */
  readonly loose: string
}
/** What a game that draws its controls on the canvas says of them: `globalThis.arcadeTest.touch()`. `null`: none now. */
export type Touchable = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export function measure(o: MeasureOptions): string[] {
  const { inset, minTarget } = o
  const W = window.innerWidth
  const H = window.innerHeight
  const px = (n: number) => Math.round(n)
  const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const name = (el: Element) => (el.getAttribute("aria-label") || el.textContent?.trim() || String(el.getAttribute("class"))).replace(/\s+/g, " ").slice(0, 28)
  const span = (r: DOMRect) => `${px(r.left)},${px(r.top)} to ${px(r.right)},${px(r.bottom)}`
  const outside = (r: DOMRect, l: number, t: number, right: number, b: number) => r.left < l - 0.5 || r.top < t - 0.5 || r.right > right + 0.5 || r.bottom > b + 0.5
  /** What of an element can be seen: the frame, cut by every box round it that clips. */
  const box = (el: Element) => {
    const c = { l: 0, t: 0, r: W, b: H }
    for (let a = el.parentElement; a; a = a.parentElement) {
      const style = getComputedStyle(a)
      if (style.overflowX === "visible" && style.overflowY === "visible") continue
      const ar = a.getBoundingClientRect()
      c.l = Math.max(c.l, ar.left)
      c.t = Math.max(c.t, ar.top)
      c.r = Math.min(c.r, ar.right)
      c.b = Math.min(c.b, ar.bottom)
    }
    return c
  }
  const problems: string[] = []

  // An open sheet takes every touch: what is behind it cannot be reached, so only its own controls count.
  const modal = [...document.querySelectorAll("[data-modal]")].find(shown)
  const controls = [...(modal ?? document).querySelectorAll("button")].filter(shown)
  const rects = controls.map((el) => el.getBoundingClientRect())
  controls.forEach((el, i) => {
    const r = rects[i] as DOMRect
    const c = box(el)
    if (outside(r, c.l, c.t, c.r, c.b)) problems.push(`clipped  "${name(el)}" at ${span(r)}, seen in ${px(c.l)},${px(c.t)} to ${px(c.r)},${px(c.b)}`)
    if (outside(r, inset.left, inset.top, W - inset.right, H - inset.bottom)) problems.push(`unsafe   "${name(el)}" at ${span(r)}, inside the insets`)
    if (r.width < minTarget - 0.5 || r.height < minTarget - 0.5) problems.push(`small    "${name(el)}" ${px(r.width)}x${px(r.height)}`)
    for (let j = i + 1; j < controls.length; j++) {
      const q = rects[j] as DOMRect
      const w = Math.min(r.right, q.right) - Math.max(r.left, q.left)
      const h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
      if (w > 1 && h > 1) problems.push(`overlap  "${name(el)}" and "${name(controls[j] as Element)}" by ${px(w)}x${px(h)}`)
    }
  })

  for (const el of document.querySelectorAll("body *")) {
    const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "")
    // Text for listeners only (`data-spoken`) is not on screen.
    if (!own || !shown(el) || el.closest("[data-spoken]")) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const c = box(el)
    const text = (el.textContent ?? "").trim().slice(0, 28)
    if (outside(r, c.l, c.t, c.r, c.b)) problems.push(`text off "${text}" at ${span(r)}`)
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") problems.push(`cut      "${text}": ${el.scrollWidth} px of text in ${el.clientWidth}`)
    const owner = el.closest("button")
    if (owner && owner !== el) {
      const b = owner.getBoundingClientRect()
      if (outside(r, b.left, b.top, b.right, b.bottom)) problems.push(`spills   "${text}" out of "${name(owner)}" at ${span(r)}`)
    }
    // Covered: whatever is on top at the text's middle and near its ends must be the text, inside it, or what holds it.
    const y = r.top + r.height / 2
    for (const x of [r.left + Math.min(4, r.width / 2), r.left + r.width / 2, r.right - Math.min(4, r.width / 2)]) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue
      const hit = document.elementFromPoint(x, y)
      if (!hit || hit.matches(".stage") || hit === el || el.contains(hit) || hit.contains(el)) continue
      // A sheet dims what is under it on purpose.
      if (hit.closest("[data-modal]") && !el.closest("[data-modal]")) continue
      problems.push(`covered  "${text}" by ${hit.tagName.toLowerCase()}.${String(hit.getAttribute("class")).split(" ")[0]} at ${px(x)},${px(y)}`)
      break
    }
  }

  // What is drawn in a button without words (a lock, a price) stays inside it too.
  for (const el of document.querySelectorAll(`button canvas, button svg${o.marks ? `, ${o.marks}` : ""}`)) {
    const owner = el.closest("button")
    if (!owner || !shown(el) || (o.loose && el.matches(o.loose))) continue
    const r = el.getBoundingClientRect()
    const b = owner.getBoundingClientRect()
    if (outside(r, b.left, b.top, b.right, b.bottom)) problems.push(`spills   ${el.getAttribute("class") || el.tagName.toLowerCase()} out of "${name(owner)}" at ${span(r)}`)
  }

  // What is drawn on the canvas to be touched: big enough, in the safe area, clear of every button.
  const drawn = modal ? [] : ((globalThis as { arcadeTest?: { touch?: () => readonly Touchable[] | null } }).arcadeTest?.touch?.() ?? [])
  for (const d of drawn) {
    if (d.w < minTarget - 0.5 || d.h < minTarget - 0.5) problems.push(`small    ${d.name}, drawn, ${px(d.w)}x${px(d.h)}`)
    if (d.x < inset.left - 1 || d.y < inset.top - 1 || d.x + d.w > W - inset.right + 1 || d.y + d.h > H - inset.bottom + 1) problems.push(`unsafe   ${d.name}, drawn, at ${px(d.x)},${px(d.y)}`)
    controls.forEach((el, i) => {
      const r = rects[i] as DOMRect
      const w = Math.min(r.right, d.x + d.w) - Math.max(r.left, d.x)
      const h = Math.min(r.bottom, d.y + d.h) - Math.max(r.top, d.y)
      if (w > 3 && h > 3) problems.push(`overlap  ${d.name}, drawn, at ${px(d.x)},${px(d.y)} and "${name(el)}" by ${px(w)}x${px(h)}`)
    })
  }
  return problems
}
