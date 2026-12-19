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
      on()
    })
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    el.append(child)
  }
  return el
}

/** Stars as text: filled and hollow. */
export function starRow(stars: number, of = 3): HTMLElement {
  const row = h("span", { class: "stars", label: `${stars} of ${of} stars` })
  for (let i = 0; i < of; i++) row.append(h("span", { class: i < stars ? "star on" : "star", text: "★" }))
  return row
}

/** Play time the host added, as a clock reads it: 60 is "+1:00". "" for none. */
export function gainText(seconds: number): string {
  const s = Math.floor(seconds)
  if (!(s > 0)) return ""
  return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

export function timeText(seconds: number): string {
  const tenths = Math.floor(seconds * 10)
  const m = Math.floor(tenths / 600)
  const s = Math.floor((tenths % 600) / 10)
  const t = tenths % 10
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}.${t}` : `${s}.${t}`
}
