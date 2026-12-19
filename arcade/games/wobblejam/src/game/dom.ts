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
