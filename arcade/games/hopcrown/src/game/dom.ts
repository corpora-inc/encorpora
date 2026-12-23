// A very small element builder: the screens are plain DOM, with real buttons.

type Child = Node | string | null | undefined | false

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
      // A click a script sends reaches a disabled button too: the second of two quick taps is one (packs/sdk/src/tapzoom.ts).
      if (!(el instanceof HTMLButtonElement && el.disabled)) on()
    })
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    el.append(child)
  }
  return el
}

/** A small canvas painted once, at twice its CSS size. */
export function icon(size: number, paint: (g: CanvasRenderingContext2D, s: number) => void, cls = "icon"): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.className = cls
  c.width = size * 2
  c.height = size * 2
  // Its natural size; a screen's CSS may set --s to draw it larger or smaller.
  c.style.setProperty("--n", `${size}px`)
  c.dataset["icon"] = ""
  c.setAttribute("aria-hidden", "true")
  const g = c.getContext("2d")
  if (g) {
    g.scale(2, 2)
    paint(g, size)
  }
  return c
}

/** A canvas that is painted again while its screen is open: `paint` gets the seconds since. */
export function living(size: number, paint: (g: CanvasRenderingContext2D, s: number, t: number) => void, cls = "icon"): { el: HTMLCanvasElement; draw: (t: number) => void } {
  const el = icon(size, (g, s) => paint(g, s, 0), cls)
  const g = el.getContext("2d")
  return {
    el,
    draw: (t) => {
      if (!g) return
      g.clearRect(0, 0, size, size)
      paint(g, size, t)
    },
  }
}
