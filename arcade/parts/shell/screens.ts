// The pieces screens are made of. Each lays out what it is given; the game
// gives the pictures and the words, and its own CSS the look. The class names
// are the ones `shell.css` lays out.

import type { Shell } from "./index.ts"
import { type Child, h } from "./dom.ts"

// biome-ignore lint/suspicious/noExplicitAny: any game's screens
type AnyShell = Shell<any>

/** Seconds as a clock: 75 is "1:15". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

/** A picture and a number that go together, said as one: "Stars: 12". */
export const badge = (art: Child, value: string, label: string): HTMLElement => h("div", { class: "badge", label: `${label}: ${value}`, attrs: { role: "img" } }, art, h("span", { text: value }))
/** The child's points, as the host shows them; nothing with no wallet. */
export const points = (balance: number | null, format: (n: number) => string): HTMLElement | null =>
  balance === null ? null : h("div", { class: "badge", label: `${format(balance)} points`, attrs: { role: "img" } }, h("span", { class: "coin" }), h("span", { text: format(balance) }))
export const chip = (cls: string, ...children: Child[]): HTMLElement => h("span", { class: `chip${cls ? ` ${cls}` : ""}` }, ...children)
/** How far along: 0 to 1. `least`: a little always shows once begun. */
export function progressBar(share: number, least = 0): HTMLElement {
  const fill = h("i")
  fill.style.width = `${Math.round(Math.max(least, Math.min(1, share)) * 100)}%`
  return h("span", { class: "grow" }, fill)
}

// ─── The title ───────────────────────────────────────────────────────────────

/** The game's name, a letter at a time so the CSS can set each one its own way (`.l0`, `.l1`…). */
export const wordmark = (word: string): HTMLElement => h("div", { class: "home-head" }, h("div", { class: "logo", attrs: { role: "img", "aria-label": word } }, ...[...word].map((c, i) => h("span", { class: `l l${i}`, text: c, attrs: { "aria-hidden": "true" } }))))
/** The name fills its room in whatever font the device has: some are a third wider. After every resize. */
export function fitWordmark(within: HTMLElement): void {
  const logo = within.querySelector<HTMLElement>(".logo")
  const room = logo?.parentElement?.clientWidth ?? 0
  if (!logo || room === 0) return
  logo.style.fontSize = ""
  const over = (logo.offsetWidth * 1.02) / room
  if (over > 1) logo.style.fontSize = `${Number.parseFloat(getComputedStyle(logo).fontSize) / over}px`
}

/** The one big button. `sub`: what it will play. */
export const playButton = (shell: AnyShell, p: { readonly art: Child; readonly text: string; readonly sub: string; readonly quiet?: boolean; readonly on: () => void }): HTMLElement =>
  shell.button("primary play", { on: p.on, quiet: p.quiet ?? false }, p.art, h("span", { class: "play-text" }, h("span", { class: "play-label", text: p.text }), h("span", { class: "play-sub", text: p.sub })))

/** A way in from the title. `locked`: what opens it, in a word or two beside a lock, and how that is said aloud. */
export function tile(shell: AnyShell, p: { readonly id: string; readonly art: Child; readonly name: string; readonly sub?: string | null; readonly locked?: { readonly art: Child; readonly text: string; readonly said: string } | null; readonly on: () => void }): HTMLElement {
  const { locked, sub } = p
  return shell.button(
    `tile ${p.id}${locked ? " locked" : ""}`,
    { label: locked ? `${p.name}: ${locked.said}` : sub ? `${p.name}: ${sub}` : p.name, disabled: Boolean(locked), on: p.on },
    p.art,
    h("span", { class: "tile-name", text: p.name }),
    locked ? h("span", { class: "tile-sub tile-lock" }, locked.art, h("span", { text: locked.text })) : sub ? h("span", { class: "tile-sub", text: sub }) : null,
  )
}
export const homeFoot = (play: HTMLElement, tiles: readonly HTMLElement[]): HTMLElement => h("div", { class: "home-foot" }, play, h("div", { class: "tiles" }, ...tiles))

// ─── Pages ───────────────────────────────────────────────────────────────────

export type Tab<Id> = { readonly id: Id; /** Said aloud, when what is in it does not say it. */ readonly label?: string; readonly content: readonly Child[] }
/** Tabs keep the focus as they change. */
export function tabs<Id>(shell: AnyShell, cls: string, list: readonly Tab<Id>[], on: Id, pick: (id: Id) => void): HTMLElement {
  return h(
    "div",
    { class: `tabs ${cls}`, attrs: { role: "tablist" } },
    ...list.map((t) =>
      shell.button(`tab${t.id === on ? " on" : ""}`, { ...(t.label ? { label: t.label } : {}), attrs: { role: "tab", "aria-selected": String(t.id === on) }, on: () => shell.again(() => pick(t.id), ".tab.on") }, ...t.content),
    ),
  )
}
export const closeButton = (shell: AnyShell, art: Child, on: () => void): HTMLElement => shell.button("round-btn close-x", { label: "Close", on }, art)
/** The top of a page: its tabs or its name, and the way out. */
export const topbar = (left: HTMLElement | string, close: HTMLElement): HTMLElement => h("div", { class: "topbar" }, typeof left === "string" ? h("div", { class: "bar-title", text: left }) : left, close)
/** What fills the rest of a page, sized by its room (`@container`). */
export const fill = (cls: string, ...children: Child[]): HTMLElement => h("div", { class: `fill${cls ? ` ${cls}` : ""}` }, ...children)

/** A level on its page: open, locked, or the one to play next (`chosen`). */
export const level = (shell: AnyShell, p: { readonly cls: string; readonly open: boolean; readonly chosen: boolean; readonly label: string; readonly on: () => void }, ...content: Child[]): HTMLElement =>
  shell.button(`level ${p.cls}${p.open ? "" : " locked"}${p.chosen ? " chosen" : ""}`, { disabled: !p.open, label: p.label, quiet: true, on: p.on }, ...content)

/** Pages of a book: round and round. */
export function pager(shell: AnyShell, p: { readonly prev: Child; readonly next: Child; readonly title: string; readonly sub: string; readonly turn: (by: 1 | -1) => void }): HTMLElement {
  return h("div", { class: "page-head" }, turnButton(shell, -1, p.prev, p.turn), h("div", { class: "page-title" }, h("div", { class: "page-name", text: p.title }), h("div", { class: "page-count", text: p.sub })), turnButton(shell, 1, p.next, p.turn))
}
export const turnButton = (shell: AnyShell, by: 1 | -1, art: Child, turn: (by: 1 | -1) => void): HTMLElement => {
  const cls = by < 0 ? "prev" : "nxt"
  return shell.button(`round-btn turn ${cls}`, { label: by < 0 ? "Page before" : "Next page", on: () => shell.again(() => turn(by), `.turn.${cls}`) }, art)
}

/** A page of a collection: `art` for each thing met, `null` for one that is not yet. */
export const collection = (things: readonly (Child | null)[]): HTMLElement =>
  h("div", { class: `pages n${things.length > 25 ? "big" : things.length > 20 ? "mid" : "small"}` }, ...things.map((art) => h("span", { class: `leaf${art ? "" : " blank"}` }, art ?? h("i"))))

// ─── The wardrobe's shelf ────────────────────────────────────────────────────

/** A look on its shelf: what it is, whether it is on, how near it is, what it costs. Prices show only where they can be paid. */
export function lookCard(
  shell: AnyShell,
  p: {
    readonly name: string
    /** The look itself, painted. */
    readonly art: Child
    readonly on: boolean
    readonly have: boolean
    readonly check: () => Child
    /** What play still needs: "12/30", with its picture. */
    readonly goal: { readonly art: Child; readonly have: number; readonly need: number; readonly what: string } | null
    readonly price: number | null
    readonly action: "wear" | "buy" | null
    readonly format: (n: number) => string
    /** "up now", "put up": what wearing is called here. */
    readonly words: { readonly on: string; readonly wear: string }
    readonly take: () => void
  },
): HTMLElement {
  const { goal, price } = p
  const label = p.on ? `${p.name}, ${p.words.on}` : p.have ? `${p.name}: ${p.words.wear}` : `${p.name}: ${goal ? `${goal.have} of ${goal.need} ${goal.what}` : "locked"}${price !== null ? `, or ${price} points` : ""}`
  const foot = p.on
    ? [p.check()]
    : p.have
      ? []
      : [
          goal ? h("span", { class: "earn" }, goal.art, h("span", { text: `${goal.have}/${goal.need}` })) : null,
          price === null ? null : h("span", { class: `price${p.action === "buy" ? "" : " short"}` }, h("span", { class: "coin" }), h("span", { text: p.format(price) })),
        ]
  return shell.button(`look${p.on ? " chosen" : ""}${p.have ? "" : " locked"}`, { label, disabled: p.action === null, quiet: true, on: p.take }, p.art, h("span", { class: "look-name", text: p.name }), h("span", { class: "look-foot" }, ...foot))
}

// ─── Cards ───────────────────────────────────────────────────────────────────

/** After a round. `still`: drawn again as it was, with no entrance. */
export const resultCard = (cls: string, main: readonly Child[], side: readonly Child[], still = false): HTMLElement =>
  h("div", { class: `card ${cls}${still ? " still" : ""}` }, h("div", { class: "card-main" }, ...main), side.length > 0 ? h("div", { class: "card-side" }, ...side) : null)
export const cardTitle = (text: string): HTMLElement => h("div", { class: "card-title", text })
export const cardSaid = (text: string): HTMLElement => h("div", { class: "card-said", text })
export const cardActions = (...buttons: Child[]): HTMLElement => h("div", { class: "card-actions" }, ...buttons)

/** The offer is on the card while it can be taken, and gone while it cannot. The rest of the card is left alone. */
export function syncOffer(side: Element | null, can: boolean, make: () => HTMLElement): void {
  if (!side) return
  const shown = side.querySelector(".offer")
  if (!can) shown?.remove()
  else if (!shown) side.prepend(make())
}

/** What a problem's answer meant (`shell.moment`). A miss is never scolded: say what is still so in the game. */
export const momentCard = (p: { readonly good: boolean; readonly word: string; readonly sub?: string | null; readonly art: Child; /** Time the host added. */ readonly secondsAdded: number; readonly clock: () => Child; readonly skip: () => void }): HTMLElement =>
  h(
    "button",
    { class: `moment-card ${p.good ? "good" : "soft"}`, label: p.word, on: p.skip },
    p.art,
    h("span", { class: "moment-word", text: p.word }),
    p.sub ? h("span", { class: "moment-sub", text: p.sub }) : null,
    p.secondsAdded > 0 ? h("span", { class: "chip more-time", label: "More time" }, p.clock(), h("span", { text: `+${clockText(p.secondsAdded)}` })) : null,
  )

/** The end of the visit: what was done today, the first `most` that are not nothing. */
export const endRows = (rows: readonly { readonly art: Child; readonly text: string; readonly n: number }[], format: (n: number) => string, most = 4): HTMLElement[] =>
  rows.filter((r) => r.n > 0).slice(0, most).map((r) => h("div", { class: "end-row" }, r.art, h("span", { text: r.text }), h("strong", { text: format(r.n) })))

/** The menu over play. The first button goes back to it. */
export const menuSheet = (title: string, ...content: Child[]): HTMLElement => h("div", { class: "sheet-card menu" }, h("div", { class: "menu-title", text: title }), ...content)

// ─── How to play, by picture ─────────────────────────────────────────────────

/**
 * How to play without a word: a small moving picture, or with reduced motion
 * its key moments side by side. `paint` draws one moment in a w × h box, `t`
 * from 0 to 1; `stills` are the moments that tell it. Call the returned
 * `update` from the loop while it is up.
 */
export function howTo(p: { readonly w: number; readonly h: number; readonly seconds: number; readonly label: string; readonly stills: readonly [number, number, number]; readonly calm: boolean; readonly paint: (g: CanvasRenderingContext2D, t: number) => void }): { readonly el: HTMLElement; readonly update: (dt: number) => void } {
  const panels = p.calm ? p.stills : [0]
  const canvases = panels.map(() => h("canvas", { class: "how-panel", attrs: { width: String(p.w * 2), height: String(p.h * 2), "aria-hidden": "true" } }))
  const draw = (c: HTMLCanvasElement, t: number) => {
    const g = c.getContext("2d")
    if (!g) return
    g.setTransform(2, 0, 0, 2, 0, 0)
    g.clearRect(0, 0, p.w, p.h)
    p.paint(g, t)
  }
  canvases.forEach((c, i) => {
    draw(c, panels[i] as number)
  })
  let t = 0
  return {
    el: h("div", { class: "how", label: p.label, attrs: { role: "img" } }, ...canvases),
    update: (dt) => {
      if (p.calm) return
      t = (t + dt / p.seconds) % 1
      draw(canvases[0] as HTMLCanvasElement, t)
    },
  }
}
