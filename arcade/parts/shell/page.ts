// Just enough of a page for tests of screens, with no browser: elements,
// attributes, classes, focus, clicks and keys. It lays nothing out; give an
// element a `spot` to say where it is. For tests only.
//
//     const page = fakePage()
//     const shell = new Shell(arcade, page.root, ...)
//     page.press("ArrowDown")

type Listener = (event: FakeEvent) => void
export type FakeEvent = { type: string; key: string; detail: number; clientX: number; clientY: number; pointerId: number; target: FakeElement; metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean; prevented: boolean; stopped: boolean; preventDefault(): void; stopPropagation(): void; stopImmediatePropagation(): void }

/** One simple selector: `tag`, `.class`, `[attr]`, `:not(:disabled)`, joined. */
function matches(el: FakeElement, selector: string): boolean {
  if (selector.includes(":not(:disabled)") && el.disabled) return false
  const bare = selector.replace(":not(:disabled)", "")
  const tag = /^[a-z]+/.exec(bare)?.[0]
  if (tag && el.tagName !== tag.toUpperCase()) return false
  for (const [, cls] of bare.matchAll(/\.([a-z0-9-]+)/g)) if (!el.classList.contains(cls as string)) return false
  for (const [, attr] of bare.matchAll(/\[([a-z-]+)\]/g)) if (!el.attributes.has(attr as string)) return false
  return true
}

export class FakeElement {
  readonly tagName: string
  readonly attributes = new Map<string, string>()
  readonly dataset: Record<string, string> = {}
  readonly style: Record<string, unknown> & { setProperty(k: string, v: string): void }
  readonly listeners = new Map<string, Listener[]>()
  children: FakeElement[] = []
  parentElement: FakeElement | null = null
  className = ""
  text = ""
  disabled = false
  type = ""
  tabIndex = 0
  width = 0
  height = 0
  clientWidth = 0
  clientHeight = 0
  offsetWidth = 0
  spot = { left: 0, top: 0, width: 0, height: 0 }
  constructor(tag: string) {
    this.tagName = tag.toUpperCase()
    const style: Record<string, unknown> = {}
    this.style = Object.assign(style, {
      setProperty: (k: string, v: string) => {
        style[k] = v
      },
    })
  }
  get hidden(): boolean {
    return this.attributes.has("hidden")
  }
  set hidden(on: boolean) {
    this.toggleAttribute("hidden", on)
  }
  get textContent(): string {
    return this.text + this.children.map((c) => c.textContent).join("")
  }
  set textContent(text: string) {
    this.children = []
    this.text = text
  }
  get isConnected(): boolean {
    let el: FakeElement = this
    while (el.parentElement) el = el.parentElement
    return el.attributes.has("data-root")
  }
  readonly classList = {
    contains: (c: string) => this.className.split(" ").includes(c),
    toggle: (c: string, on: boolean) => {
      this.className = [...this.className.split(" ").filter((x) => x && x !== c), ...(on ? [c] : [])].join(" ")
    },
    add: (c: string) => this.classList.toggle(c, true),
    remove: (c: string) => this.classList.toggle(c, false),
  }
  setAttribute(k: string, v: string): void {
    this.attributes.set(k, v)
  }
  getAttribute(k: string): string | null {
    return this.attributes.get(k) ?? null
  }
  hasAttribute(k: string): boolean {
    return this.attributes.has(k)
  }
  removeAttribute(k: string): void {
    this.attributes.delete(k)
  }
  toggleAttribute(k: string, on: boolean): void {
    if (on) this.attributes.set(k, "")
    else this.attributes.delete(k)
  }
  append(...nodes: (FakeElement | string)[]): void {
    this.insert(nodes, this.children.length)
  }
  prepend(...nodes: (FakeElement | string)[]): void {
    this.insert(nodes, 0)
  }
  private insert(nodes: (FakeElement | string)[], at: number): void {
    const made = nodes.map((n) => {
      const el = typeof n === "string" ? Object.assign(new FakeElement("span"), { text: n }) : n
      el.parentElement = this
      return el
    })
    this.children.splice(at, 0, ...made)
  }
  remove(): void {
    const from = this.parentElement
    if (from) from.children = from.children.filter((c) => c !== this)
    this.parentElement = null
  }
  replaceChildren(...nodes: (FakeElement | string)[]): void {
    for (const c of [...this.children]) c.remove()
    this.append(...nodes)
  }
  querySelectorAll(selector: string): FakeElement[] {
    const any = selector.split(",").map((s) => s.trim())
    return this.children.flatMap((c) => [...(any.some((s) => matches(c, s)) ? [c] : []), ...c.querySelectorAll(selector)])
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null
  }
  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }
  getBoundingClientRect() {
    return this.spot
  }
  getContext(): null {
    return null
  }
  focus(): void {
    ;(globalThis as unknown as { document: { activeElement: FakeElement } }).document.activeElement = this
  }
  click(): void {
    if (!this.disabled) send(this, "click")
  }
}
class FakeButton extends FakeElement {}

/** The window's own listeners, those that hear first and those that hear last. */
let heard = { first: new Map<string, Listener[]>(), last: new Map<string, Listener[]>() }

function send(target: FakeElement, type: string, more: Partial<FakeEvent> = {}): FakeEvent {
  const event: FakeEvent = {
    type,
    key: "",
    target,
    detail: 0,
    pointerId: 0,
    clientX: 0,
    clientY: 0,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    repeat: false,
    prevented: false,
    stopped: false,
    preventDefault() {
      this.prevented = true
    },
    stopPropagation() {
      this.stopped = true
    },
    stopImmediatePropagation() {
      this.stopped = true
    },
    ...more,
  }
  for (const l of heard.first.get(type) ?? []) if (!event.stopped) l(event)
  for (let el: FakeElement | null = target; el && !event.stopped; el = el.parentElement) for (const l of el.listeners.get(type) ?? []) l(event)
  if (!event.stopped) for (const l of heard.last.get(type) ?? []) l(event)
  return event
}

/** Puts `document` and `window` in place for the tests of one file. */
export function fakePage() {
  heard = { first: new Map(), last: new Map() }
  const make = (tag: string) => (tag === "button" ? new FakeButton(tag) : new FakeElement(tag))
  const html = make("html")
  html.setAttribute("data-root", "")
  const root = make("div")
  html.append(root)
  /** What Space went down on: it is pressed only if it comes up there too. */
  let spaceOn: FakeElement | null = null
  const document = { createElement: make, createElementNS: (_: string, tag: string) => make(tag), documentElement: html, activeElement: null as FakeElement | null }
  Object.assign(globalThis, {
    document,
    window: { innerWidth: 390, innerHeight: 844, addEventListener: (type: string, l: Listener, first = false) => {
      const list = first ? heard.first : heard.last
      list.set(type, [...(list.get(type) ?? []), l])
    } },
    HTMLElement: FakeElement,
    HTMLButtonElement: FakeButton,
  })
  return {
    root: root as unknown as HTMLElement,
    html,
    get focused(): FakeElement | null {
      return document.activeElement
    },
    /** A key, where the focus is: down, and up again unless it is held (`repeat`, or `held`). A focused button is pressed by Enter as it goes down and by Space as it comes up, as a browser does. */
    press(key: string, more: Partial<FakeEvent> & { readonly held?: boolean } = {}): FakeEvent {
      const at = () => (document.activeElement?.isConnected ? document.activeElement : html)
      const { held, ...rest } = more
      const target = at()
      const event = send(target, "keydown", { key, ...rest })
      if (!event.prevented && key === "Enter" && target instanceof FakeButton) target.click()
      if (key === " " && !event.repeat) spaceOn = event.prevented ? null : target
      if (!held && !event.repeat) this.lift(key)
      return event
    },
    /** A held key comes up. */
    lift(key: string): void {
      const target = document.activeElement?.isConnected ? document.activeElement : html
      send(target, "keyup", { key })
      if (key === " " && spaceOn === target && target instanceof FakeButton) target.click()
      if (key === " ") spaceOn = null
    },
    touch(): void {
      send(html, "pointerdown")
      send(html, "pointerup")
    },
    /** A finger on an element: down, up, and the click a browser makes of it. `lift`: what happens before it lifts. */
    tap(on: FakeElement, at: { readonly x: number; readonly y: number; readonly id?: number }, lift: () => void = () => {}): void {
      const where = { clientX: at.x, clientY: at.y, pointerId: at.id ?? 0 }
      send(on, "pointerdown", where)
      lift()
      send(on, "pointerup", where)
      if (!on.disabled) send(on, "click", { ...where, detail: 1 })
    },
    /** The second tap of a double tap, as the pack SDK's guard makes it: a real press, and a script's click, which a browser takes even to a disabled button. */
    tapAgain(on: FakeElement, at: { readonly x: number; readonly y: number; readonly id?: number }): void {
      const where = { clientX: at.x, clientY: at.y, pointerId: at.id ?? 0 }
      send(on, "pointerdown", where)
      send(on, "pointerup", where)
      send(on, "click", { clientX: at.x, clientY: at.y, pointerId: undefined as unknown as number, detail: 1 })
    },
    all: (selector: string) => root.querySelectorAll(selector),
    one: (selector: string) => root.querySelector(selector),
  }
}
