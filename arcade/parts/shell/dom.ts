// A very small element builder: screens are plain DOM, with real buttons.

export type Child = Node | string | null | undefined | false
export type Props = { class?: string; text?: string; label?: string; on?: () => void; disabled?: boolean; attrs?: Record<string, string> }

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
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
      // A finger never clicks a disabled button; a script's click does reach one.
      if (el instanceof HTMLButtonElement && el.disabled) return
      on()
    })
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    el.append(child)
  }
  return el
}

/** A small canvas painted once, at twice its CSS size. A screen's CSS may set --s to draw it larger or smaller. */
export function icon(size: number, paint: (g: CanvasRenderingContext2D, s: number) => void, cls = "icon"): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.className = cls
  c.width = size * 2
  c.height = size * 2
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
