/**
 * The arcade's three pages behind the title: the map of waters, the divers
 * (with their trails and first lights), and the book of creatures. Everything
 * not found yet is there as a shape, with what would bring it.
 */
import { type Deep, DIVERS, divers, HATS, hats, LAMPS, lanterns, pagesOf, TRAILS, trails } from "../game/deep.ts"
import type { WeaponKey } from "../game/loadout.ts"
import { clearsOf, isOpen, KINDS, lightAt, opensAt, WATERS } from "../game/waters.ts"
import { BOOK_ART, CLOSE_ART, lightArt, MAP_ART } from "./icons.ts"

export type Page = "map" | "divers" | "book"

export type TitleInfo = {
  readonly best: number
  readonly water: number
  readonly depth: number
  readonly deep: Deep
  readonly weapons: readonly { readonly key: WeaponKey; readonly name: string; readonly unlocked: boolean; readonly chosen: boolean }[]
}

export type Portrait = (key: string, size: number) => HTMLCanvasElement | null

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

/** A trail's colour, for a dot on a page. */
export const trailPaint = (t: (typeof TRAILS)[number]): string =>
  t.id === "rainbow" ? "conic-gradient(#ff5a5a,#ffd84a,#5aff8a,#5ac8ff,#b06aff,#ff5a5a)" : `rgb(${t.col.map((x) => Math.round(x * 255)).join(",")})`

export class Shelf {
  readonly row: HTMLElement
  readonly sheet: HTMLElement
  private readonly body: HTMLElement
  private readonly heading: HTMLElement
  private readonly buttons = new Map<Page, HTMLButtonElement>()
  private readonly cache = new Map<string, HTMLCanvasElement | null>()
  private info: TitleInfo | null = null
  private page: Page | null = null
  /** Lights on the divers' page when it was last looked at in this visit. What else is new is in the save (`Deep.seen`). */
  private lights = -1

  /** Things to wear seen before this page was opened: the newer ones keep their dot for as long as it is open. */
  private worn = 0

  portrait: Portrait = () => null
  onOpen: (open: boolean) => void = () => {}
  onWater: (i: number) => void = () => {}
  onDiver: (id: string) => void = () => {}
  onTrail: (id: string) => void = () => {}
  onHat: (id: string) => void = () => {}
  /** A page was opened: what is on it has been seen. */
  onSeen: (page: Page) => void = () => {}
  onLight: (key: string) => void = () => {}

  constructor() {
    this.row = el("div", "hz-shelf")
    for (const [page, art, name] of [["map", MAP_ART, "MAP"], ["divers", "", "DIVERS"], ["book", BOOK_ART, "BOOK"]] as const) {
      const b = el("button", "hz-tab")
      b.type = "button"
      b.innerHTML = `<span class="hz-tabart">${art}</span><span>${name}</span>`
      b.onclick = (e) => {
        e.stopPropagation()
        this.open(page)
      }
      this.buttons.set(page, b)
      this.row.appendChild(b)
    }
    this.sheet = el("div", "hz-sheet")
    this.sheet.setAttribute("role", "region")
    this.sheet.setAttribute("data-modal", "")
    // A press between two buttons keeps the keyboard on the page.
    this.sheet.tabIndex = -1
    const head = el("div", "hz-sheethead")
    this.heading = el("div", "hz-sheettitle")
    const close = el("button", "hz-close")
    close.type = "button"
    close.innerHTML = CLOSE_ART
    close.setAttribute("aria-label", "Back")
    close.onclick = () => this.close()
    head.append(this.heading, close)
    this.body = el("div", "hz-sheetbody")
    this.sheet.append(head, this.body)
    this.sheet.onclick = (e) => e.stopPropagation()
    this.sheet.onkeydown = (e) => {
      e.stopPropagation()
      if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault()
      if (e.key === "Escape") return this.close()
      const by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0
      if (by === 0) return
      e.preventDefault()
      // The book has nothing to choose: its arrows turn it, a good half page at a time.
      if (this.page === "book") this.body.scrollTop += by * this.body.clientHeight * 0.6
      else moveFocus(this.sheet, by)
    }
  }

  private picture(key: string, size = 112): HTMLElement {
    if (!this.cache.has(key)) this.cache.set(key, this.portrait(key, size))
    const from = this.cache.get(key)
    const c = el("canvas", "hz-portrait")
    c.width = c.height = size
    if (from) c.getContext("2d")?.drawImage(from, 0, 0)
    return c
  }

  /** The same picture for elsewhere: the end card's news. */
  pictureOf(key: string): HTMLElement {
    return this.picture(key)
  }

  private isFresh(page: Page, i: TitleInfo): boolean {
    const now = pagesOf(i.deep)
    if (now[page] > i.deep.seen[page]) return true
    return page === "divers" && (now.hats > i.deep.seen.hats || i.weapons.filter((w) => w.unlocked).length > this.lights)
  }

  set(info: TitleInfo): void {
    this.info = info
    if (this.lights < 0 || this.page === "divers") this.lights = info.weapons.filter((w) => w.unlocked).length
    const art = this.buttons.get("divers")?.querySelector(".hz-tabart")
    art?.replaceChildren(this.picture(info.deep.diver))
    for (const page of ["map", "divers", "book"] as const) this.buttons.get(page)?.classList.toggle("hz-fresh", this.page !== page && this.isFresh(page, info))
    if (this.page) this.fill(this.page)
  }

  open(page: Page): void {
    if (!this.info) return
    this.page = page
    this.worn = this.info.deep.seen.hats
    this.buttons.get(page)?.classList.remove("hz-fresh")
    this.fill(page)
    if (page === "divers") this.lights = this.info.weapons.filter((w) => w.unlocked).length
    this.sheet.classList.add("hz-open")
    this.body.scrollTop = 0
    const worn = this.body.querySelector<HTMLElement>(".hz-peg.hz-fresh")
    const at = worn ?? this.sheet.querySelector<HTMLElement>(".hz-tile.hz-chosen") ?? this.sheet.querySelector<HTMLElement>("button")
    at?.focus({ preventScroll: true })
    this.onOpen(true)
    this.onSeen(page)
  }

  /** Back to the screen it was opened from. Does nothing when none is open. */
  close(): void {
    if (!this.page) return
    const from = this.page
    this.page = null
    this.sheet.classList.remove("hz-open")
    this.buttons.get(from)?.focus({ preventScroll: true })
    this.onOpen(false)
  }

  /** A choice redraws the page: the keyboard stays where it was. */
  private fill(page: Page): void {
    const tiles = () => [...this.body.querySelectorAll<HTMLElement>("button")]
    const at = tiles().indexOf(document.activeElement as HTMLElement)
    this.body.textContent = ""
    this.heading.textContent = page === "map" ? "THE WATERS" : page === "divers" ? "DIVERS" : "THE BOOK"
    if (page === "map") this.map()
    else if (page === "divers") this.crew()
    else this.book()
    if (at >= 0) tiles()[at]?.focus({ preventScroll: true })
  }

  private map(): void {
    const i = this.info as TitleInfo
    const grid = el("div", "hz-grid hz-gridmap")
    WATERS.forEach((w, k) => {
      const open = isOpen(i.deep.cleared, k)
      const b = el("button", `hz-tile hz-water${k === i.water ? " hz-chosen" : ""}${open ? "" : " hz-locked"}`)
      b.type = "button"
      b.disabled = !open
      const hour = lightAt(k, (i.deep.cleared[k] ?? 0) + 1)
      const c = (v: readonly number[], m: number) => `rgb(${v.map((x) => Math.round(Math.min(1, x * m) * 255)).join(",")})`
      b.style.background = `radial-gradient(90% 90% at 50% 0%, ${c(hour.glow, 0.95)}, ${c(hour.deep, 1.9)} 75%)`
      const pic = this.picture(w.guardian)
      if ((i.deep.lit[w.guardian] ?? 0) === 0) pic.classList.add("hz-unmet")
      b.appendChild(pic)
      b.appendChild(el("b", "", open ? w.name : "???"))
      const depth = i.deep.cleared[k] ?? 0
      const more = opensAt(k) - clearsOf(i.deep.cleared)
      b.appendChild(el("span", "", open ? `DEPTH ${depth + 1}` : more === 1 ? "CLEAR ONE MORE DEPTH" : `CLEAR ${more} MORE DEPTHS`))
      b.onclick = () => {
        this.onWater(k)
        this.close()
      }
      grid.appendChild(b)
    })
    this.body.appendChild(grid)
  }

  private crew(): void {
    const i = this.info as TitleInfo
    // Something new to wear comes first; the divers are on the same screen, under it.
    const news = hats(i.deep).length > this.worn
    if (news) this.wardrobe(i)
    const have = divers(i.deep)
    const grid = el("div", "hz-grid")
    for (const d of DIVERS) {
      const open = have.includes(d)
      const b = el("button", `hz-tile${d.id === i.deep.diver ? " hz-chosen" : ""}${open ? "" : " hz-locked"}`)
      b.type = "button"
      b.disabled = !open
      const pic = this.picture(d.id)
      if (!open) pic.classList.add("hz-unmet")
      b.append(pic, el("b", "", open ? d.name : "???"), el("span", "", open ? d.line : `AFTER ${d.at} DEPTHS`))
      b.onclick = () => this.onDiver(d.id)
      grid.appendChild(b)
    }
    this.body.appendChild(grid)

    const lights = i.weapons.filter((w) => w.unlocked)
    if (lights.length > 0) {
      this.body.appendChild(el("div", "hz-sheetline", "DIVES WITH YOU"))
      const row = el("div", "hz-chips")
      for (const w of i.weapons) {
        const b = el("button", `hz-chipbtn${w.chosen ? " hz-chosen" : ""}`)
        b.type = "button"
        b.disabled = !w.unlocked
        b.innerHTML = w.unlocked ? `${lightArt(w.key)}<span>${w.name}</span>` : "?"
        b.setAttribute("aria-pressed", String(w.chosen))
        if (!w.unlocked) b.setAttribute("aria-label", "Not found yet")
        b.onclick = () => this.onLight(w.key)
        row.appendChild(b)
      }
      this.body.appendChild(row)
    }

    if (!news) this.wardrobe(i)
    this.trailsRow(i)
  }

  private wardrobe(i: TitleInfo): void {
    this.body.appendChild(el("div", "hz-sheetline", "THINGS TO WEAR, FOR LANTERNS IN THE BOOK"))
    const pegs = el("div", "hz-chips")
    const mine = hats(i.deep)
    for (const [n, x] of HATS.entries()) {
      const open = mine.includes(x)
      const on = x.id === i.deep.hat
      const b = el("button", `hz-peg${on ? " hz-chosen" : ""}${open && n >= this.worn ? " hz-fresh" : ""}`, open ? "" : "?")
      b.type = "button"
      b.disabled = !open
      b.setAttribute("aria-label", open ? x.name : "Not found yet")
      b.setAttribute("aria-pressed", String(on))
      if (open) b.appendChild(this.picture(x.id))
      // The one it wears comes off again.
      b.onclick = () => this.onHat(on ? "" : x.id)
      pegs.appendChild(b)
    }
    this.body.appendChild(pegs)
  }

  private trailsRow(i: TitleInfo): void {
    this.body.appendChild(el("div", "hz-sheetline", "TRAILS, ONE FOR EVERY FEW WISHES"))
    const row = el("div", "hz-chips")
    const got = trails(i.deep)
    for (const t of TRAILS) {
      const open = got.includes(t)
      const b = el("button", `hz-dot${t.id === i.deep.trail ? " hz-chosen" : ""}`, open ? "" : "?")
      b.type = "button"
      b.disabled = !open
      b.setAttribute("aria-label", open ? t.name : "Not found yet")
      if (open) b.style.background = trailPaint(t)
      if (open && t.of) b.replaceChildren(this.picture(t.of))
      b.onclick = () => this.onTrail(t.id)
      row.appendChild(b)
    }
    this.body.appendChild(row)
  }

  private book(): void {
    const i = this.info as TitleInfo
    const grid = el("div", "hz-grid hz-gridbook")
    for (const k of KINDS) {
      const lit = i.deep.lit[k.key] ?? 0
      const met = lit > 0
      const b = el("div", `hz-tile hz-page${met ? "" : " hz-locked"}`)
      const pic = this.picture(k.key)
      if (!met) pic.classList.add("hz-unmet")
      const lamps = el("div", "hz-lamps")
      const on = lanterns(k.key, lit)
      for (let n = 0; n < LAMPS; n++) lamps.appendChild(el("i", n < on ? "hz-lit" : ""))
      b.append(pic, el("b", "", met ? k.name : "???"), el("span", "", met ? k.manner : "Out there somewhere"), lamps)
      grid.appendChild(b)
    }
    this.body.appendChild(grid)
  }
}

/** Move the keyboard to the next or last button in a panel, around the end. */
export function moveFocus(panel: HTMLElement, by: number): void {
  const all = [...panel.querySelectorAll<HTMLElement>("button:not(:disabled):not([hidden])")]
  if (all.length === 0) return
  const at = all.indexOf(document.activeElement as HTMLElement)
  const to = all[(at + by + all.length) % all.length] as HTMLElement
  to.focus({ preventScroll: true })
  to.scrollIntoView({ block: "nearest" })
}
