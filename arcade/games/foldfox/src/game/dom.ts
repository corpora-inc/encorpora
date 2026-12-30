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

const SVG = "http://www.w3.org/2000/svg"
/** Marks drawn as lines and shapes on a 24 by 24 sheet. */
const MARKS = {
  /** Round and back again, with a head on the arrow. */
  again: { line: "M19.2 13.2A7.4 7.4 0 1 1 16.6 6.2", fill: "M21.6 1.6 21 10.4 13.4 6.4Z" },
  /** A paw print: metres run. */
  paw: { line: "", fill: "M12 11.6c-3.2 0-6 3-6 5.8 0 2 1.4 3 3 3 1.2 0 2-.6 3-.6s1.8.6 3 .6c1.6 0 3-1 3-3 0-2.8-2.8-5.8-6-5.8ZM4.4 8.2a2.1 2.7 0 1 0 .01 0ZM9 3.4a2.2 2.9 0 1 0 .01 0ZM15 3.4a2.2 2.9 0 1 0 .01 0ZM19.6 8.2a2.1 2.7 0 1 0 .01 0Z" },
  /** Something new: a four-pointed twinkle. */
  twinkle: { line: "", fill: "M12 1.5 14.6 9.4 22.5 12 14.6 14.6 12 22.5 9.4 14.6 1.5 12 9.4 9.4Z" },
} as const

export function mark(name: keyof typeof MARKS): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("class", `mark ${name}`)
  svg.setAttribute("aria-hidden", "true")
  const { line, fill } = MARKS[name]
  if (line) {
    const path = document.createElementNS(SVG, "path")
    path.setAttribute("d", line)
    path.setAttribute("class", "mark-line")
    svg.append(path)
  }
  const path = document.createElementNS(SVG, "path")
  path.setAttribute("d", fill)
  path.setAttribute("class", "mark-fill")
  svg.append(path)
  return svg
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
