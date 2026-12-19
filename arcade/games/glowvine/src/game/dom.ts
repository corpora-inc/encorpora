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

/** Moon drops as marks: taken and not. */
export function dropRow(bits: number, label = true): HTMLElement {
  const row = h("span", { class: "drops", ...(label ? { label: `${countBits(bits)} of 3 moon drops` } : {}) })
  for (let i = 0; i < 3; i++) row.append(h("span", { class: (bits >> i) & 1 ? "moon on" : "moon" }))
  return row
}

export function countBits(n: number): number {
  let c = 0
  for (let v = n; v > 0; v >>= 1) c += v & 1
  return c
}

export function timeText(seconds: number): string {
  const tenths = Math.floor(seconds * 10)
  const m = Math.floor(tenths / 600)
  const s = Math.floor((tenths % 600) / 10)
  const t = tenths % 10
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}.${t}` : `${s}.${t}`
}
