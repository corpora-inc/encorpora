// A very small element builder: the screens are plain DOM, with real buttons.

type Child = Node | string | null | undefined | false

let pressed: () => void = () => {}
/** What happens at every press of a button: its sound. */
export function onPress(then: () => void): void {
  pressed = then
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; text?: string; label?: string; on?: () => void; disabled?: boolean; attrs?: Record<string, string> } = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props.class) el.className = props.class
  if (props.text !== undefined) el.textContent = props.text
  if (props.label) el.setAttribute("aria-label", props.label)
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) el.setAttribute(k, v)
  if (el instanceof HTMLButtonElement) {
    el.type = "button"
    if (props.disabled) el.disabled = true
  }
  if (props.on) {
    const on = props.on
    el.addEventListener("click", (event) => {
      event.stopPropagation()
      pressed()
      on()
    })
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    el.append(child)
  }
  return el
}

/** A small canvas with a picture drawn by `paint` at device resolution. */
export function picture(className: string, w: number, hgt: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.className = className
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  c.width = Math.round(w * dpr)
  c.height = Math.round(hgt * dpr)
  // Its size, unless the style sheet sets --pic-w and --pic-h for a smaller screen.
  c.style.width = `var(--pic-w, ${w}px)`
  c.style.height = `var(--pic-h, ${hgt}px)`
  c.setAttribute("aria-hidden", "true")
  const g = c.getContext("2d")
  if (g) {
    g.scale(dpr, dpr)
    // Left as it was found: a picture that lives is drawn again in the same frame of its own.
    g.save()
    paint(g, w, hgt)
    g.restore()
  }
  return c
}

/** Three stars as marks: met and not. */
export function starRow(bits: number, label: string | null = null): HTMLElement {
  const row = h("span", { class: "stars", ...(label ? { label } : {}) })
  for (let i = 0; i < 3; i++) row.append(h("span", { class: (bits >> i) & 1 ? "star on" : "star" }))
  return row
}

/** Where an element stands in the screen, in pixels: its place in the layout, whatever it is doing just now (rising, glowing, bobbing). */
export function boxOf(el: HTMLElement): { x: number; y: number; w: number; h: number } {
  let x = 0
  let y = 0
  for (let at: HTMLElement | null = el; at; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft
    y += at.offsetTop
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight }
}
