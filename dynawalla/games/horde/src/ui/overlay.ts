/**
 * Everything that is text lives in the DOM: crisp at any density, selectable
 * by a screen reader, and free. The canvas keeps the swarm.
 */
import type { Card } from "../game/loadout.ts"
import type { Moment } from "../game/returns.ts"
import type { Question } from "../contract.ts"
import type { Shell } from "../shell.ts"
import type { DeckCard } from "../game/deck.ts"
import { type News, TRAILS } from "../game/deep.ts"
import { CACHE_ART, cardArt, HAND_ART, lightArt } from "./icons.ts"
import { moveFocus, type Portrait, Shelf, type TitleInfo, trailPaint } from "./shelf.ts"
import { WATERS } from "../game/waters.ts"
import { applyCardVars } from "./cards.ts"
import { applyChromeVars, watchChromeVars } from "./layout.ts"
import { shuffleWithAnswer } from "./shuffle.ts"

const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K, cls?: string, text?: string,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

const rgb = (c: [number, number, number]) =>
  `rgb(${Math.round(Math.min(1, c[0]) * 255)},${Math.round(Math.min(1, c[1]) * 255)},${Math.round(Math.min(1, c[2]) * 255)})`

export type SealedResult = { correct: boolean; ms: number; answered: string }

/**
 * The fourth card where the game does not draw the arithmetic itself (the
 * arcade). `offer`: open it by solving the host's problem. `carry`: take it in
 * place of a plain card, and it opens on its own as the run goes on.
 */
export type SealOffer = { kind: "offer" | "carry" }

/** What the arcade's end-of-run panel adds to the plain one. */
export type OverExtras = {
  /** What is new, the best first. */
  news?: readonly News[]
  /** What else this dive brought, as small pictures. */
  more?: readonly News[]
  /** One true thing about this dive. */
  line?: string
  /** Offer a revive through the host's problem. */
  revive?: boolean
  /** The free restart. `null` when play is over and nothing restarts. */
  again?: string | null
  /** It takes the place of the moment after a problem: its dim is up at once, no fade over the bright water. */
  swap?: boolean
}

export class Overlay {
  readonly root: HTMLElement
  private xpFill: HTMLElement
  private clock: HTMLElement
  private lvl: HTMLElement
  private kills: HTMLElement
  private life: HTMLElement
  private lifeFill: HTMLElement
  private lifeText: HTMLElement
  private weps: HTMLElement
  private banner: HTMLElement
  private subBanner: HTMLElement
  private fps: HTMLElement

  private cardModal: HTMLElement
  private cardRow: HTMLElement
  private cardTitle: HTMLElement

  private riftModal: HTMLElement
  private riftBox: HTMLElement
  private riftCharges: HTMLElement
  private riftPrompt: HTMLElement
  private riftAnswers: HTMLElement
  private riftClock: HTMLElement
  private riftNote: HTMLElement

  private overModal: HTMLElement
  private overStats: HTMLElement
  private overTitle: HTMLElement
  private bannerHeld = 0

  private titleModal: HTMLElement

  private soundBtn: HTMLButtonElement
  private pauseBtn: HTMLButtonElement
  private unwatch: () => void = () => {}
  /** How many cards are on screen, so a rotation can re-cut them to fit. */
  private dealt = 3
  private sealedDealt = false
  private shell: Shell
  /** The arcade: no sound or pause of our own, offers instead of sums. */
  private arcade: boolean

  private overNews: HTMLElement
  private overLine: HTMLElement
  private titleName: HTMLElement
  private overButtons: HTMLElement
  private againBtn: HTMLButtonElement
  private reviveBtn: HTMLButtonElement
  private titleWhere: HTMLElement
  private titleGo: HTMLButtonElement
  private shelf: Shelf
  private wish: HTMLElement
  private water: HTMLElement
  private teach: HTMLElement
  private cache: HTMLElement
  private cacheFill: HTMLElement
  private sealCard: HTMLButtonElement | null = null
  /** The arcade's moment after the host's problem: what it meant in the water. */
  private momentEl: HTMLElement

  onPickCard: (i: number) => void = () => {}
  onSealed: (r: SealedResult) => void = () => {}
  onRiftAnswer: (r: SealedResult) => void = () => {}
  onStart: () => void = () => {}
  onRestart: () => void = () => {}
  onToggleSound: () => void = () => {}
  onTogglePause: () => void = () => {}
  /** The arcade's sealed card was chosen. */
  onSealOffer: () => void = () => {}
  onRevive: () => void = () => {}
  onChooseLoadout: (key: string) => void = () => {}
  onChooseWater: (i: number) => void = () => {}
  onChooseDiver: (id: string) => void = () => {}
  onChooseTrail: (id: string) => void = () => {}
  /** What the diver wears; "" takes it off. */
  onChooseHat: (id: string) => void = () => {}
  onPage: (page: "map" | "divers" | "book") => void = () => {}
  /** A page behind the title was opened or closed. */
  onShelf: (open: boolean) => void = () => {}
  onPortrait: Portrait = () => null
  /** The moment was tapped: end it sooner. */
  onMomentSkip: () => void = () => {}

  constructor(root: HTMLElement, shell: Shell, arcade = false) {
    this.root = root
    this.shell = shell
    this.arcade = arcade
    root.dataset["hzHost"] = arcade ? "arcade" : "dynawalla"

    // The stylesheet is a static file and cannot be asserted about, so the
    // numbers that keep this HUD out of the host's two corners live in
    // `layout.ts` and are handed to the CSS here. One source, and the tests
    // read the same one.
    //
    // That includes the safe area itself. `env(safe-area-inset-*)` resolves to
    // zero inside a pack — it is a property of the top-level document and a
    // pack is a cross-origin child — so the whole HUD was laid out against
    // zeros on precisely the devices that have a notch. The host's measurement
    // arrives through `safeInsets()`; `watchChromeVars` keeps it current
    // through a rotation.
    applyChromeVars(root, shell.insets.current(), shell.chromeTop, shell.publish)
    applyCardVars(root, 3, false, shell.insets.current(), shell.chromeTop)
    this.unwatch = watchChromeVars(root, shell.insets, shell.publish)

    const hud = h("div", "hz-hud")
    const xp = h("div", "hz-xpbar")
    this.xpFill = h("i", "hz-xpfill")
    xp.appendChild(this.xpFill)

    const top = h("div", "hz-top")
    this.lvl = h("div", "hz-chip hz-lvl")
    this.lvl.innerHTML = "LV <b>1</b>"
    this.clock = h("div", "hz-clock", "0:00")
    this.kills = h("div", "hz-chip")
    this.kills.innerHTML = `<b>0</b> ${arcade ? "AWAKE" : "SLAIN"}`
    top.append(this.lvl, this.clock, this.kills)

    const life = h("div", "hz-life")
    life.setAttribute("role", "meter")
    life.setAttribute("aria-label", "Life")
    this.lifeFill = h("i", "hz-lifefill")
    this.lifeText = h("div", "hz-lifetext", "100 / 100")
    life.append(this.lifeFill, this.lifeText)
    this.life = life

    this.weps = h("div", "hz-weps")
    this.banner = h("div", "hz-banner")
    this.subBanner = h("div", "hz-sub")
    this.fps = h("div", "hz-fps")

    const corner = h("div", "hz-corner")
    this.soundBtn = h("button", "hz-icon")
    this.soundBtn.type = "button"
    this.soundBtn.textContent = "♪"
    this.soundBtn.setAttribute("aria-label", "Sound")
    this.soundBtn.setAttribute("aria-pressed", "true")
    this.soundBtn.onclick = (e) => { e.stopPropagation(); this.onToggleSound() }
    this.pauseBtn = h("button", "hz-icon")
    this.pauseBtn.type = "button"
    this.pauseBtn.textContent = "II"
    this.pauseBtn.setAttribute("aria-label", "Pause")
    this.pauseBtn.onclick = (e) => { e.stopPropagation(); this.onTogglePause() }
    corner.append(this.soundBtn, this.pauseBtn)

    // A sealed cache the child chose to carry, filling as the run goes on.
    this.cache = h("div", "hz-cache")
    this.cache.appendChild(h("span", "", "CACHE"))
    const cacheBar = h("i", "hz-cachebar")
    this.cacheFill = h("b")
    cacheBar.appendChild(this.cacheFill)
    this.cache.appendChild(cacheBar)
    this.cache.hidden = true

    // The arcade's host owns sound and pausing: two buttons of our own would
    // be a mute that disagrees with the host's and a pause that the play clock
    // does not honour.
    hud.append(xp, top, life, this.weps, this.banner, this.subBanner, this.fps, this.cache)
    if (!arcade) hud.appendChild(corner)
    this.wish = h("div", "hz-wish")
    this.wish.append(h("span"), h("i"))
    this.wish.lastElementChild?.appendChild(h("b"))
    this.wish.hidden = true
    this.water = h("div", "hz-where")
    this.teach = h("div", "hz-teach")
    this.teach.setAttribute("aria-hidden", "true")
    this.teach.innerHTML =
      `<i class="hz-teach-ring"></i><i class="hz-teach-knob"></i><span class="hz-teach-hand">${HAND_ART}</span>` +
      `<span class="hz-teach-keys"><i>▲</i><i>◀</i><i>▼</i><i>▶</i></span>`
    if (arcade) hud.append(this.wish, this.water, this.teach)

    /* ---- level-up ---- */
    // `hz-picks` is what carries the host-chrome clearance and the computed
    // lettering. The other three panels are short and narrow and keep the
    // design's own sizes — see `style.css`.
    this.cardModal = h("div", "hz-modal hz-picks")
    this.cardModal.setAttribute("data-modal", "")
    this.cardTitle = h("div", "hz-title", "CHOOSE")
    this.cardRow = h("div", "hz-cards")
    this.cardModal.append(this.cardTitle, this.cardRow)

    /* ---- rift ---- */
    this.riftModal = h("div", "hz-modal hz-rift")
    const riftBox = h("div", "hz-riftbox")
    const riftTitle = h("div", "hz-title", "THE RIFT")
    this.riftCharges = h("div", "hz-charges")
    this.riftPrompt = h("div", "hz-prompt", "")
    this.riftAnswers = h("div", "hz-answers")
    this.riftClock = h("div", "hz-riftclock")
    this.riftClock.appendChild(h("i"))
    this.riftNote = h("div", "hz-riftnote", "CHARGE THE RIFT TO COME BACK")
    // Focusable, so opening the panel can move the keyboard into it without
    // landing that focus on one of the four answers. See `showRift`.
    riftBox.tabIndex = -1
    riftBox.append(riftTitle, this.riftCharges, this.riftPrompt, this.riftAnswers, this.riftClock, this.riftNote)
    this.riftBox = riftBox
    this.riftModal.appendChild(riftBox)

    /* ---- over ---- */
    this.overModal = h("div", "hz-modal")
    this.overTitle = h("div", "hz-big", "THE DARK TOOK YOU")
    this.overStats = h("div", "hz-stats")
    const again = h("button", "hz-btn", "DIVE AGAIN")
    again.type = "button"
    again.onclick = () => this.onRestart()
    this.againBtn = again
    this.overNews = h("div", "hz-news")
    // It asks for a problem, and looks it: the sealed cache's wood, and the arcade's mark (`useMark`). The free way on comes first.
    this.reviveBtn = h("button", "hz-btn hz-ask")
    this.reviveBtn.appendChild(h("span", "", "RISE AGAIN"))
    this.reviveBtn.type = "button"
    this.reviveBtn.onclick = () => this.onRevive()
    this.reviveBtn.hidden = true
    this.overButtons = h("div", "hz-overbtns")
    this.overButtons.append(again, this.reviveBtn)
    this.overLine = h("div", "hz-overline")
    this.overLine.hidden = true
    if (arcade) this.overModal.append(this.overTitle, this.overStats, this.overLine, this.overNews, this.overButtons)
    else this.overModal.append(this.overTitle, this.overStats, again)

    /* ---- title ---- */
    this.titleModal = h("div", "hz-modal hz-open")
    const big = h("div", "hz-big", "DEEPSWARM")
    this.titleName = big
    const tag = h("div", "hz-tagline", "THE LIGHT IS YOURS. THE DARK IS EVERYTHING ELSE.")
    const go = h("button", "hz-btn", "DIVE")
    go.type = "button"
    go.onclick = () => this.onStart()
    this.titleGo = go
    const hint = h("div", "hz-hint")
    this.titleWhere = h("div", "hz-goto")
    this.shelf = new Shelf()
    this.shelf.portrait = (key, size) => this.onPortrait(key, size)
    this.shelf.onOpen = (open) => this.onShelf(open)
    this.shelf.onWater = (i) => this.onChooseWater(i)
    this.shelf.onDiver = (id) => this.onChooseDiver(id)
    this.shelf.onTrail = (id) => this.onChooseTrail(id)
    this.shelf.onHat = (id) => this.onChooseHat(id)
    this.shelf.onSeen = (page) => this.onPage(page)
    this.shelf.onLight = (key) => this.onChooseLoadout(key)
    if (arcade) {
      // No reading needed to start: the whole screen is the DIVE button, and
      // the one line under it, where there are keys, is how to move.
      hint.innerHTML = "SWIM WITH <b>ARROWS</b> OR <b>WASD</b>, OR <b>DRAG</b>"
      root.classList.add("hz-attitle")
      this.titleModal.classList.add("hz-tapstart")
      this.titleModal.onclick = (e) => {
        if ((e.target as HTMLElement).closest(".hz-shelf, .hz-sheet")) return
        this.onStart()
      }
      go.onclick = null
      // The diver swims in the space between the name and the button.
      const sea = h("div", "hz-titlesea")
      this.titleModal.append(big, sea, go, this.titleWhere, hint, this.shelf.row)
    } else {
      hint.innerHTML =
        "<b>DRAG</b> anywhere to swim &nbsp;·&nbsp; <b>WASD</b> or <b>ARROWS</b> on a keyboard<br>" +
        "Your weapons fire themselves. All you do is move.<br>" +
        "Swim into a golden <b>CORE</b> — time slows, three numbers ring the spot, and the one you swim to decides what happens next."
      this.titleModal.append(big, tag, go, hint)
    }

    /* ---- the moment after a problem (the arcade) ---- */
    // Over everything, and the whole screen is its tap target: a tap ends it,
    // and nothing under it can be reached while it is up.
    this.momentEl = h("div", "hz-moment")
    this.momentEl.setAttribute("role", "status")
    this.momentEl.setAttribute("data-modal", "")
    this.momentEl.setAttribute("aria-live", "polite")
    this.momentEl.onclick = (e) => {
      e.stopPropagation()
      this.onMomentSkip()
    }

    root.append(hud, this.cardModal, this.riftModal, this.overModal, this.titleModal, this.momentEl)
    if (arcade) root.appendChild(this.shelf.sheet)
  }

  /* ------------------------------------------------------------------ hud */

  setClock(seconds: number): void {
    const m = Math.floor(seconds / 60)
    const s = Math.floor(seconds % 60)
    this.clock.textContent = `${m}:${s < 10 ? "0" : ""}${s}`
  }

  setXp(frac: number): void {
    this.xpFill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`
  }

  setLevel(n: number): void {
    this.lvl.innerHTML = `LV <b>${n}</b>`
  }

  setKills(n: number): void {
    this.kills.innerHTML = `<b>${n}</b> ${this.arcade ? "AWAKE" : "SLAIN"}`
  }

  setLife(hp: number, max: number): void {
    const f = Math.max(0, Math.min(1, hp / max))
    this.lifeFill.style.width = `${f * 100}%`
    this.lifeText.textContent = `${Math.max(0, Math.ceil(hp))} / ${max}`
    this.life.classList.toggle("hz-low", f <= 0.25)
  }

  setWeapons(rows: string[]): void {
    // Rebuilt only when the build changes, not per frame.
    this.weps.textContent = ""
    for (const r of rows) {
      const d = h("div", "hz-wep")
      d.innerHTML = r
      this.weps.appendChild(d)
    }
  }

  setFps(text: string): void {
    this.fps.textContent = text
  }

  /**
   * Show a banner. While one said with `holdMs` is up, others wait their turn
   * out (they are dropped): the finale's words are not cut by a kill it made.
   */
  say(text: string, sub: string, colour: string, holdMs = 0): void {
    const now = performance.now()
    if (holdMs === 0 && now < this.bannerHeld) return
    this.bannerHeld = holdMs > 0 ? now + holdMs : 0
    this.banner.textContent = text
    this.banner.style.color = colour
    this.banner.classList.remove("hz-on")
    void this.banner.offsetWidth
    this.banner.classList.add("hz-on")
    this.subBanner.textContent = sub
    this.subBanner.classList.remove("hz-on")
    void this.subBanner.offsetWidth
    if (sub) this.subBanner.classList.add("hz-on")
  }

  setSound(on: boolean): void {
    this.soundBtn.setAttribute("aria-pressed", String(on))
    this.soundBtn.textContent = on ? "♪" : "✕"
  }

  setPaused(on: boolean): void {
    this.pauseBtn.textContent = on ? "▶" : "II"
  }

  /* --------------------------------------------------------------- cards */

  showCards(cards: Card[], sealed: Question | SealOffer | null, level: number): void {
    this.cardTitle.textContent = `LEVEL ${level}`
    this.cardRow.textContent = ""
    this.sealCard = null
    // How tall a card may be depends on how many are being dealt and on the
    // band the host's chrome leaves behind, so the sizes are worked out here
    // and not by the stylesheet. Kept for the rotation: see `relayout`.
    this.dealt = cards.length + (sealed ? 1 : 0)
    this.sealedDealt = sealed !== null
    this.relayout()

    cards.forEach((c, i) => {
      if (this.arcade) {
        this.cardRow.appendChild(this.buildPicture(c as DeckCard, i))
        return
      }
      const el = h("button", `hz-card hz-card-r${c.rarity}`)
      el.type = "button"
      el.style.setProperty("--hue", rgb(c.hue))
      el.appendChild(h("div", "hz-card-rarity", c.rarity === 2 ? "RARE" : "GOOD"))
      el.appendChild(h("div", "hz-card-title", c.title))
      el.appendChild(h("div", "hz-card-tag", c.tag))
      const head = h("div", "hz-card-head")
      head.innerHTML = `<b>${c.head}</b><span>${c.sub}</span>`
      el.appendChild(head)
      const math = h("div", "hz-card-math")
      math.innerHTML = `<span class="hz-was">${c.before}</span> → <span class="hz-now">${c.after}</span>`
      el.appendChild(math)
      el.onclick = () => this.onPickCard(i)
      this.cardRow.appendChild(el)
    })

    if (sealed) this.cardRow.appendChild("prompt" in sealed ? this.buildSealed(sealed) : this.buildOffer(sealed))
    this.cardModal.classList.add("hz-open")
    this.root.classList.add("hz-choosing")
    const first = this.cardRow.querySelector("button")
    if (first) (first as HTMLElement).focus({ preventScroll: true })
  }

  /** The arcade's card: a picture, a name, one plain change, and how far it has grown. */
  private buildPicture(c: DeckCard, i: number): HTMLElement {
    const el = h("button", "hz-card hz-pic")
    el.type = "button"
    el.style.setProperty("--hue", rgb(c.hue))
    const art = h("div", "hz-pic-art")
    art.innerHTML = cardArt(c)
    const text = h("div", "hz-pic-text")
    text.append(h("div", "hz-card-title", c.title), h("div", "hz-card-tag", c.tag))
    if (c.before) text.appendChild(h("div", "hz-pic-line", c.before))
    else if (c.max > 0 && c.max < 20) {
      const pips = h("div", "hz-pips")
      pips.setAttribute("aria-label", `${c.rank + 1} of ${c.max}`)
      for (let k = 0; k < c.max; k++) pips.appendChild(h("i", k < c.rank ? "hz-lit" : k === c.rank ? "hz-next" : ""))
      text.appendChild(pips)
    }
    el.append(art, text)
    el.onclick = () => this.onPickCard(i)
    return el
  }

  /** The keyboard to the next card, or the one before. */
  moveFocus(by: number): void {
    moveFocus(this.cardRow, by)
  }

  private buildSealed(q: Question): HTMLElement {
    const el = h("div", "hz-card hz-sealed hz-card-r2")
    el.appendChild(h("div", "hz-card-rarity", "SEALED"))
    el.appendChild(h("div", "hz-card-title", "SEALED CACHE"))
    el.appendChild(h("div", "hz-seal-prompt", q.prompt))
    const orbs = h("div", "hz-seal-orbs")
    const options = shuffleWithAnswer(q)
    const t0 = performance.now()
    let done = false
    for (const opt of options) {
      const b = h("button", "hz-orb", opt)
      b.type = "button"
      b.onclick = () => {
        if (done) return
        done = true
        const correct = opt === q.answer
        b.classList.add(correct ? "hz-ok" : "hz-no")
        if (!correct) {
          // Show where the light actually was. No red X, no lecture.
          for (const o of Array.from(orbs.children) as HTMLElement[]) {
            if (o.textContent === q.answer) o.classList.add("hz-ok")
          }
        }
        this.onSealed({ correct, ms: performance.now() - t0, answered: opt })
      }
      orbs.appendChild(b)
    }
    el.appendChild(orbs)
    el.appendChild(h("div", "hz-seal-note", "OPEN IT, OR IGNORE IT"))
    return el
  }

  /** The mark of a button that asks for a problem: the same in every game of the arcade. */
  useMark(mark: (button: HTMLElement, words: string) => void): void {
    this.mark = mark
    mark(this.reviveBtn, "Rise again")
  }
  private mark: (button: HTMLElement, words: string) => void = () => {}

  /** No problem follows any more: the mark goes, and the name says what does. */
  private unmark(el: HTMLElement, name: string): void {
    el.querySelector("[data-problem-mark]")?.remove()
    el.setAttribute("aria-label", name)
  }

  /** The arcade's sealed card: a card like the others, with one word to press. */
  private buildOffer(offer: SealOffer): HTMLElement {
    const el = h("button", `hz-card hz-pic hz-sealed hz-card-r2 hz-seal-${offer.kind}`)
    el.type = "button"
    const art = h("div", "hz-pic-art")
    art.innerHTML = CACHE_ART
    const text = h("div", "hz-pic-text")
    text.append(
      h("div", "hz-card-title", "SEALED CACHE"),
      h("div", "hz-seal-note", offer.kind === "offer" ? "SOMETHING RARE INSIDE" : "OPENS AS YOU SWIM"),
      h("span", "hz-seal-action", offer.kind === "offer" ? "OPEN" : "KEEP"),
    )
    el.append(art, text)
    if (offer.kind === "offer") this.mark(el, "Open the sealed cache")
    el.onclick = () => this.onSealOffer()
    this.sealCard = el
    return el
  }

  /** The child tried the seal and it stayed shut: no penalty, no second ask. */
  shutSeal(): void {
    const el = this.sealCard
    if (!el) return
    el.disabled = true
    el.classList.add("hz-shut")
    const action = el.querySelector(".hz-seal-action")
    if (action) action.textContent = "SHUT"
    this.unmark(el, "Sealed cache, shut")
    const note = el.querySelector(".hz-seal-note")
    if (note) note.textContent = "PICK A CARD"
    const first = this.cardRow.querySelector<HTMLElement>("button:not(:disabled)")
    first?.focus({ preventScroll: true })
  }

  /** The host could not show a problem: the sealed card becomes a cache to keep. */
  sealAsCache(): void {
    const el = this.sealCard
    if (!el) return
    el.classList.replace("hz-seal-offer", "hz-seal-carry")
    const action = el.querySelector(".hz-seal-action")
    if (action) action.textContent = "KEEP"
    this.unmark(el, "Keep the sealed cache: it opens as you swim")
    const note = el.querySelector(".hz-seal-note")
    if (note) note.textContent = "OPENS AS YOU SWIM"
    this.turn(el)
  }

  /** The child closed the problem: the seal is offered again, as it was. */
  releaseSeal(): void {
    const el = this.sealCard
    if (!el) return
    this.turn(el)
    el.focus({ preventScroll: true })
  }

  /** A card that changed under the child's eyes catches the light once. */
  private turn(el: HTMLElement): void {
    el.classList.remove("hz-turned")
    void el.offsetWidth
    el.classList.add("hz-turned")
  }

  /**
   * The seal stayed shut: it leaves the hand, and the three plain cards are
   * cut to the frame again. Called while the panel is hidden, so nothing
   * moves under the child's eyes; `reopenCards` deals them back in.
   */
  dropSeal(): void {
    this.sealCard?.remove()
    this.sealCard = null
    this.dealt = this.cardRow.childElementCount
    this.sealedDealt = false
    this.relayout()
  }

  /**
   * The panel again, as it stands, in the moment's place: its dim is up at
   * once (no fade, so the bright water never shows between the two), and the
   * cards deal in over it. The first takes focus.
   */
  reopenCards(): void {
    this.cardModal.classList.add("hz-open", "hz-swap")
    const first = this.cardRow.querySelector<HTMLElement>("button:not(:disabled)")
    first?.focus({ preventScroll: true })
  }

  hideCards(): void {
    this.cardModal.classList.remove("hz-open", "hz-swap")
    this.root.classList.remove("hz-choosing")
  }

  /**
   * Re-cut the cards to the frame.
   *
   * A phone turned on its side while the panel is open has a different band to
   * put the cards in — shorter, and side by side rather than stacked — and a
   * card sized for the old one is either clipped or lost. `game.ts` calls this
   * from the same `ResizeObserver` that resizes the canvas.
   */
  relayout(): void {
    applyCardVars(this.root, this.dealt, this.sealedDealt, this.shell.insets.current(), this.shell.chromeTop)
    this.fitName()
  }

  /** The game's name is one line at every width, in whatever letters the device has: measured, and made to fit. */
  private fitName(): void {
    if (!this.arcade) return
    this.titleName.style.fontSize = ""
    const room = this.titleName.clientWidth
    const wide = this.titleName.scrollWidth
    if (room <= 0 || wide <= room) return
    const size = Number.parseFloat(getComputedStyle(this.titleName).fontSize)
    this.titleName.style.fontSize = `${Math.floor((size * room * 98) / wide) / 100}px`
  }

  /* ---------------------------------------------------------------- rift */

  showRift(q: Question, charges: number, needed: number): void {
    this.riftCharges.textContent = ""
    for (let i = 0; i < needed; i++) {
      const c = h("div", `hz-charge${i < charges ? " hz-lit" : ""}`)
      this.riftCharges.appendChild(c)
    }
    this.riftPrompt.textContent = q.prompt
    this.riftAnswers.textContent = ""
    const options = shuffleWithAnswer(q)
    const t0 = performance.now()
    let done = false
    for (const opt of options) {
      const b = h("button", "hz-answer", opt)
      b.type = "button"
      b.onclick = () => {
        if (done) return
        done = true
        const correct = opt === q.answer
        b.classList.add(correct ? "hz-ok" : "hz-no")
        if (!correct) {
          for (const o of Array.from(this.riftAnswers.children) as HTMLElement[]) {
            if (o.textContent === q.answer) o.classList.add("hz-ok")
          }
        }
        this.onRiftAnswer({ correct, ms: performance.now() - t0, answered: opt })
      }
      this.riftAnswers.appendChild(b)
    }
    this.riftNote.textContent =
      needed === 1 ? "ONE ANSWER AND YOU ARE BACK" : `${needed} ANSWERS AND YOU ARE BACK`
    this.riftModal.classList.add("hz-open")
    // The panel takes focus, NOT the first answer. Focusing the leftmost button
    // painted a ring on it — a founder playtest read that as "the answer on the
    // left appears highlighted". It never tracked which one was correct; it was
    // always seat zero. A keyboard player still Tabs straight into the row from
    // here, and `style.css` keeps the ring for `:focus-visible` only, so
    // arriving by Tab is still visible and arriving by script is not.
    this.riftBox.focus({ preventScroll: true })
  }

  setRiftClock(frac: number): void {
    const i = this.riftClock.firstElementChild as HTMLElement
    i.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`
  }

  hideRift(): void {
    this.riftModal.classList.remove("hz-open")
  }

  /* ---------------------------------------------------------------- over */

  showOver(stats: { label: string; value: string }[], title: string, extras?: OverExtras): void {
    this.overTitle.textContent = title
    this.overStats.textContent = ""
    for (const s of stats) {
      const d = h("div", "hz-stat")
      d.innerHTML = `<b>${s.value}</b><span>${s.label}</span>`
      this.overStats.appendChild(d)
    }
    if (extras) {
      // No news given: what the card already says stays (time-up after a run
      // was counted keeps that run's news).
      if (extras.news !== undefined) this.showNews(extras.news, extras.more ?? [])
      this.overLine.textContent = extras.line ?? ""
      this.overLine.hidden = !extras.line
      this.reviveBtn.hidden = extras.revive !== true
      this.reviveBtn.disabled = false
      this.againBtn.hidden = extras.again === null
      if (extras.again) this.againBtn.textContent = extras.again
      // The pages are between dives too: the row moves to the card that is up.
      if (this.arcade) {
        if (extras.again) this.overModal.appendChild(this.shelf.row)
        else {
          this.shelf.close()
          this.shelf.row.remove()
        }
      }
    }
    this.overModal.classList.toggle("hz-swap", extras?.swap === true)
    this.overModal.classList.add("hz-open")
    this.root.classList.add("hz-ended")
  }

  /** What the dive brought: the best of it in words, the rest as small pictures. */
  showNews(news: readonly News[], more: readonly News[]): void {
    this.overNews.textContent = ""
    for (const n of news) {
      const line = h("div", "hz-newsline")
      const art = this.pictureFor(n)
      if (art) line.appendChild(art)
      line.appendChild(h("span", "", n.says))
      this.overNews.appendChild(line)
    }
    if (more.length > 0) {
      const row = h("div", "hz-more")
      row.setAttribute("role", "img")
      row.setAttribute("aria-label", more.map((n) => n.says).join(", "))
      for (const n of more) row.appendChild(this.pictureFor(n) ?? h("span", "hz-newsart"))
      this.overNews.appendChild(row)
    }
    this.overNews.hidden = this.overNews.childElementCount === 0
  }

  /** How many lines of news the end card holds at this size. */
  newsRoom(): number {
    const tall = this.root.clientHeight
    return tall < 330 ? 1 : tall < 440 ? 2 : tall < 640 ? 3 : 4
  }

  /** The picture beside a line of news: its creature, its light, its trail, its water's guardian. */
  private pictureFor(n: News): HTMLElement | null {
    if (n.kind === "creature" || n.kind === "guardian" || n.kind === "diver" || n.kind === "hat" || n.kind === "wish" || n.kind === "best") return this.shelf.pictureOf(n.id)
    if (n.kind === "lantern") return this.shelf.pictureOf(n.id.split(":")[0] as string)
    if (n.kind === "water" || n.kind === "depth" || n.kind === "manner") {
      const w = WATERS.find((x) => x.id === n.id.split(":")[0])
      return w ? this.shelf.pictureOf(w.guardian) : null
    }
    if (n.kind === "light") {
      const el = h("span", "hz-newsart")
      el.innerHTML = lightArt(n.id as Parameters<typeof lightArt>[0])
      return el
    }
    if (n.kind === "trail") {
      const el = h("span", "hz-newsart hz-newsdot")
      const t = TRAILS.find((x) => x.id === n.id)
      if (t?.of) return this.shelf.pictureOf(t.of)
      if (t) el.style.background = trailPaint(t)
      return el
    }
    return null
  }

  /**
   * Whether the end card may be pressed. A child still tapping when the diver
   * falls means the water and not the card: until this says so nothing on it
   * hears a tap or a key, and then the free way on has the keyboard.
   */
  setOverReady(ready: boolean): void {
    this.overModal.inert = !ready
    if (!ready) return
    const on = this.againBtn.hidden ? this.overButtons.querySelector<HTMLElement>("button:not([hidden])") : this.againBtn
    on?.focus({ preventScroll: true })
  }

  /** The revive was tried, taken or declined: it is not offered again this run. */
  withdrawRevive(): void {
    this.reviveBtn.hidden = true
    if (!this.againBtn.hidden) this.againBtn.focus({ preventScroll: true })
  }

  /** While the host's problem is up, the button cannot be pressed twice. */
  holdRevive(): void {
    this.reviveBtn.disabled = true
  }

  /** The host could not show a problem: the revive is offered again. */
  releaseRevive(): void {
    this.reviveBtn.disabled = false
    this.reviveBtn.focus({ preventScroll: true })
  }

  get overOpen(): boolean {
    return this.overModal.classList.contains("hz-open")
  }

  /* -------------------------------------------------------------- arcade */

  /** The play clock: time left to play, from the host. `null` shows the run's own clock. */
  setTimeLeft(seconds: number | null, warn: boolean): void {
    this.clock.classList.toggle("hz-left", seconds !== null)
    this.clock.classList.toggle("hz-warn", warn)
    if (seconds !== null) this.setClock(seconds)
  }

  /** The host's bar shows the time left: ours is not drawn beside it. Its place in the row stays. */
  setClockHidden(hidden: boolean): void {
    this.clock.classList.toggle("hz-hosted", hidden)
    this.clock.setAttribute("aria-hidden", String(hidden))
  }

  /**
   * What the host's problem meant in the water, over everything: an emblem
   * (the cache bursting or settling, the light rising or holding), a word, a
   * line, and the time the host added. The game ends it.
   */
  showMoment(m: Moment): void {
    const el = this.momentEl
    el.className = `hz-moment hz-moment-${m.tone}`
    el.textContent = ""
    const emblem = h("div", "hz-moment-emblem")
    emblem.setAttribute("aria-hidden", "true")
    emblem.append(h("i", "hz-moment-rays"), h("i", "hz-moment-ring"), h("i", "hz-moment-core"))
    el.appendChild(emblem)
    if (m.kicker) el.appendChild(h("div", "hz-moment-kicker", m.kicker))
    el.appendChild(h("div", "hz-moment-title", m.title))
    if (m.sub) el.appendChild(h("div", "hz-moment-sub", m.sub))
    if (m.time) {
      const time = h("div", "hz-moment-time", m.time)
      time.setAttribute("aria-label", `${m.time.slice(1)} more play time`)
      el.appendChild(time)
    }
    void el.offsetWidth
    el.classList.add("hz-on")
  }

  hideMoment(): void {
    this.momentEl.classList.remove("hz-on")
    this.momentEl.textContent = ""
  }

  /** A right answer added time: the clock glows for a moment. */
  celebrateTime(): void {
    this.clock.classList.remove("hz-gain")
    void this.clock.offsetWidth
    this.clock.classList.add("hz-gain")
  }

  /** What the title says about the next dive, and what is on the pages behind it. */
  setTitleInfo(info: TitleInfo): void {
    const w = WATERS[info.water]
    this.titleWhere.textContent = w ? `${w.name}, DEPTH ${info.depth}` : ""
    this.shelf.set(info)
  }

  /** DIVE was heard, and is waiting for the child's save. */
  setWaiting(on: boolean): void {
    this.titleGo.classList.toggle("hz-waiting", on)
    this.titleGo.setAttribute("aria-busy", String(on))
  }

  /** The dive's wish and how near it is; `null` for none. */
  setWish(says: string | null, have: number, goal: number): void {
    this.wish.hidden = says === null
    if (says === null) return
    const [label, bar] = this.wish.children as unknown as [HTMLElement, HTMLElement]
    if (label.textContent !== says) label.textContent = says
    const width = `${Math.round((100 * have) / Math.max(1, goal))}%`
    const fill = bar.firstElementChild as HTMLElement
    if (fill.style.width !== width) fill.style.width = width
    this.wish.classList.toggle("hz-done", have >= goal)
  }

  /** Show a hand pressing and pulling toward `angle` (0 right, up is positive); `null` for none. */
  setTeach(angle: number | null): void {
    this.teach.classList.toggle("hz-on", angle !== null)
    if (angle === null) return
    this.teach.style.setProperty("--hz-pull-x", `${Math.round(Math.cos(angle) * 44)}px`)
    this.teach.style.setProperty("--hz-pull-y", `${Math.round(-Math.sin(angle) * 44)}px`)
  }

  setWater(name: string, depth: number): void {
    this.water.textContent = `${name} ${depth}`
  }

  showTitle(): void {
    this.titleModal.classList.add("hz-open")
  }

  /** A carried cache, 0 to 1 full; `null` when there is none. */
  setCache(frac: number | null): void {
    this.cache.hidden = frac === null
    if (frac !== null) this.cacheFill.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`
  }

  hideOver(): void {
    this.overModal.classList.remove("hz-open", "hz-swap")
    this.root.classList.remove("hz-ended")
  }

  hideTitle(): void {
    this.root.classList.remove("hz-attitle")
    this.titleModal.classList.remove("hz-open")
  }

  destroy(): void {
    this.unwatch()
    this.unwatch = () => {}
    this.root.textContent = ""
  }
}
