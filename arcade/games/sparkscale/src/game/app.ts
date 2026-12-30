// Sparkscale Springs: the screens, and the kit's events wired to them.
//
// The title → the springs (the scene, the pearls and goals on top, the
// station panel below or beside) → the end card when time is up. Sheets open
// over the springs: goals, the Dragon Book, decor, a nest's friend, the move
// to a new mountain, the welcome back, a crate's offer and a problem's
// moment. The model is in ../model, the save and offers in seam.ts.

import { markOffer } from "../../../../parts/offer/index.ts"
import type { Arcade } from "../../../../kit/src/index.ts"
import { type Advice, advise, POINT_AFTER } from "../model/advisor.ts"
import { friendship, SPECIES, type Species, sparkleAt, sparkleProgress, sparkling, speciesById } from "../model/dragons.ts"
import {
  CHARMS,
  GEYSERS,
  geyserLump,
  moveEarned,
  nextLevelMilestone,
  SCALE_BONUS,
  STATION_TIERS,
  STATIONS,
} from "../model/economy.ts"
import { goalProgress, goalText } from "../model/goals.ts"
import { nameAt, short, stepOf } from "../model/numbers.ts"
import { type Card, CARDS, cardsOf, hasCard } from "../model/cards.ts"
import { awake, bundleOf, loosePart, scrubSleeper } from "../model/state.ts"
import { mountainLook, mountainName, placeAt, SLEEPER_AT, starsUp } from "../model/places.ts"
import {
  awayEarnings,
  type BuyId,
  buy,
  buyKey,
  canMove,
  catchFirework,
  greet,
  makeWish,
  incomeNow,
  metSpecies,
  moveChoices,
  moveReady,
  priceOf,
  type Rates,
  rates,
  roomCount,
  scalesNow,
  setNest,
  sparklingSpecies,
  nestCalls,
  newHelp,
  newState,
  SMOOTH_ENOUGH,
  type State,
  type TickEvent,
  tick,
} from "../model/state.ts"
import { earned, earnText, ITEMS, type Item, nearness, type Shelf } from "../model/wardrobe.ts"
import { found, foundWings, WING_TIERS, WINGS } from "../model/wings.ts"
import type { DragonLook } from "./dragon.ts"
import { chipFit, chipWindow, decorPerPage } from "./chips.ts"
import { SheetGuard } from "./guard.ts"
import { Hold } from "./hold.ts"
import { PressKeys } from "./keys.ts"
import { say } from "./lines.ts"
import { type Hit, sameHit, Scene, type SceneInput, type Target } from "./scene.ts"
import { PIPS_SHOWN, pipFills } from "./pips.ts"
import { dressRoof } from "./roofs.ts"
import { PIP_SHAPE } from "./shapes.ts"
import { silhouettes } from "./silhouettes.ts"
import { type OfferAnswer, Seam } from "./seam.ts"
import { type Light, moodOf, Sound } from "./sound.ts"
import { paintSite } from "./garden.ts"
import { paletteOf } from "./looks.ts"
import { paintStationBack, paintStationFront } from "./stations.ts"
import { LANTERNS, PIPS, ROOFS } from "./theme.ts"
import {
  h,
  paintAway,
  paintCard,
  paintCharm,
  paintGoal,
  paintOtter,
  paintPerk,
  paintUp,
  paintWingHelp,
  paintTwist,
  paintCrate,
  paintDragon,
  paintGeyser,
  paintMountain,
  paintNest,
  paintScale,
  paintStation,
  paintWing,
  pearlIcon,
  picture,
  setText,
  starShape,
  toggle,
} from "./ui.ts"

type Screen = "title" | "play" | "end"
type Sheet = "card" | "goals" | "book" | "decor" | "move" | "nest" | "welcome" | "crate" | "moment" | null

/** What is said as each part of the Sleeper comes clean. */
const PART_LINES = ["That was a tail!", "It has a wing!", "The whole ridge is a back!", "It has a very long neck", "Those were not trees. Horns!", "Hello, big face"]

/** Things shown once, as bits of the save's `seen`. */
const SEEN_OTTER = 1
const SEEN_VISITOR = 2
const SEEN_CRATE = 4
const SEEN_GEYSER = 8
const SEEN_NEST = 16
const SEEN_GARDEN = 32
const SEEN_SLEEPER = 64

/** How long a problem's answer shows before play goes on (a tap ends it). */
const MOMENT_MS = 1400

/** What ends a press, wherever on the page it happens. */
const LIFTS = ["pointerup", "pointercancel", "blur"] as const

const AREAS = ["Baths", "Geysers", "Nests", "Garden"] as const
const SHELF_NAMES: Readonly<Record<Shelf, string>> = { roof: "Roof", lantern: "Lamps", pip: "Pip" }

export function startSparkscale(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Sparkscale Springs" })
  const hudEl = h("div", { class: "hud", attrs: { hidden: "" } })
  const panelEl = h("div", { class: "panel", attrs: { hidden: "" } })
  const toastEl = h("div", { class: "toasts", attrs: { "aria-live": "polite" } })
  const titleEl = h("div", { class: "title-screen" })
  const sheetEl = h("div", { class: "sheet", attrs: { hidden: "" } })
  const coverEl = h("div", { class: "cover", attrs: { hidden: "" } })
  root.replaceChildren(canvas, hudEl, panelEl, toastEl, titleEl, sheetEl, coverEl)
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("sparkscale needs a 2D canvas")
  const ctx: CanvasRenderingContext2D = context

  const sound = Sound.of(arcade)
  const seam = new Seam(arcade)
  const scene = new Scene()
  scene.onLeave = () => sound.act("leave", 0.4, Math.min(4, Math.floor(stepOf(rt.perDragon) / 3)))
  const stress = arcade.settings.stress
  const calm = () => arcade.settings.reducedMotion
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const st = (): State => seam.state

  let screen: Screen = "title"
  let sheet: Sheet = null
  let area = 0
  const selected = [0, 0, 0, 0]
  let wide = false
  let dpr = 1
  let pendingTaps = 0
  const pendingGeyser = [0, 0, 0]
  let rt: Rates = rates(st())
  let advice: Advice[] = []
  let adviceAt = 0
  /** Seconds with the best purchase within reach and nothing bought. */
  let idle = 0
  /**
   * The purchase the game points at (the arrow, the glow), if any. What to buy
   * is the child's to work out: it points only in the first steps, and when a
   * child has bought nothing for a while.
   */
  const pointed = (): Advice | null => {
    const s = st()
    const top = advice[0]
    if (!top || top.price > s.run.pearls) return null
    const firstSteps = s.mountain === 0 && s.life.goals < 3
    return firstSteps || idle >= POINT_AFTER ? top : null
  }
  let ready = false
  let readyAt = 0
  let earnedItems = new Set<string>()
  /** What the keyboard points at in the scene. */
  let cursor: Hit | null = null

  const look = () => mountainLook(st().mountain, st().moon)
  const nameOf = (m: number) => mountainName(m, st().moon)
  const pipLook = (): DragonLook => {
    const p = PIPS[seam.wearing("pip")] ?? (PIPS["teal"] as (typeof PIPS)[string])
    return { body: p.body, belly: p.belly, wing: p.wing, horn: "#fff6e0", feature: seam.wearing("pip") === "galaxy" ? "stars" : "fin", shape: PIP_SHAPE }
  }

  // ─── Layout: the scene fills what the HUD and panel leave ──────────────────

  const sceneRect = () => {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const inset = arcade.settings.safeArea
    if (screen !== "play") {
      const top = wide ? hh * 0.34 : hh * 0.4
      return { x: inset.left, y: top, w: w - inset.left - inset.right, h: hh - top - inset.bottom - (wide ? 0 : hh * 0.04) }
    }
    const hud = hudEl.getBoundingClientRect()
    const panel = panelEl.getBoundingClientRect()
    const top = hud.bottom + 2
    if (wide) return { x: inset.left, y: top, w: Math.max(40, panel.left - inset.left), h: Math.max(40, hh - top - inset.bottom) }
    return { x: inset.left, y: top, w: w - inset.left - inset.right, h: Math.max(40, panel.top - top - 2) }
  }

  const layout = () => {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    wide = w / hh >= 1.15
    document.documentElement.setAttribute("data-shape", wide ? "wide" : "tall")
    const home = wide ? panelEl : hudEl
    if (goalsRow.parentElement !== home) home.append(goalsRow)
    const rect = sceneRect()
    scene.setRect(rect, { w, h: hh }, dpr)
    if (screen === "play" && chipsFor > 0 && chipFit(chipsWidth()) !== chipsFor) buildChips()
    toastEl.style.top = screen === "play" ? `${Math.round(scene.toastY)}px` : ""
    if (sheet === "decor" && decorPerPage(window.innerHeight) !== decorPer) showDecor()
    still = false
  }

  // ─── Quality: a slow device draws fewer pixels, then fewer particles ───────

  let quality = 1
  let effects = 1
  let lastFrameAt = 0
  let frameTime = 1 / 60
  let slowFor = 0
  let fastFor = 0
  const govern = (now: number) => {
    const gap = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 0
    lastFrameAt = now
    if (gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    if (frameTime > 1 / 42) {
      slowFor += gap
      fastFor = 0
    } else if (frameTime < 1 / 56) {
      fastFor += gap
      slowFor = 0
    } else slowFor = fastFor = 0
    if (slowFor > 0.8) {
      slowFor = 0
      frameTime = 1 / 50
      if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.25)
        resize()
      } else effects = Math.max(0.35, effects - 0.25)
    } else if (fastFor > 4) {
      fastFor = 0
      if (effects < 1) effects = Math.min(1, effects + 0.25)
      else if (quality < 1) {
        quality = Math.min(1, quality + 0.25)
        resize()
      }
    }
    scene.effects = effects
    scene.particles.budget = effects
  }

  const resize = () => {
    dpr = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * quality)
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    layout()
    draw()
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  /** The end card is still: the scene behind it is drawn once. */
  let still = false

  const target = (): { arrow: Target; teach: Target } => {
    const s = st()
    if (screen !== "play") return { arrow: null, teach: null }
    let teach: Target = null
    if (!seam.seen(SEEN_OTTER) && (s.run.ot[0] as number) <= 0 && s.run.pearls < (priceOf(s, { kind: "otter", station: 0 }) ?? 0)) teach = { area: 0, index: 0 }
    let arrow: Target = null
    const top = pointed()
    if (top && teach === null) {
      const id = top.id
      arrow = id.kind === "geyser" ? { area: 1, index: id.geyser } : id.kind === "wing" ? { area: 3, index: id.wing } : { area: 0, index: id.station }
    }
    return { arrow, teach }
  }

  /** A first visit's title shows what the springs can become, washing away; the first place is a pool and a path. */
  const demo = newState(7)
  demo.run.lv = [42, 30, 26, 12, 10]
  demo.run.ot = [12, 10, 8, 6, 5]
  const demoRates = rates(demo)
  const showing0 = () => screen === "title" && st().life.dragons === 0 && !stress

  const sceneInput = (): SceneInput => {
    const s = showing0() ? demo : st()
    const t = target()
    return {
      state: s,
      rates: s === demo ? demoRates : rt,
      look: look(),
      roof: seam.wearing("roof"),
      lantern: seam.wearing("lantern"),
      pip: seam.wearing("pip"),
      rooms: roomCount(s),
      nestCalls: nestCalls(s),
      crate: seam.crateOffered && screen === "play",
      arrow: t.arrow,
      teach: t.teach,
      selected: screen === "play" ? { area, index: selected[area] as number } : null,
      cursor: screen === "play" && sheet === null ? cursor : null,
      calm: calm(),
    }
  }

  function draw(): void {
    if (still) return
    scene.draw(ctx, sceneInput())
    if (screen === "end") still = true
  }

  // ─── Toasts ────────────────────────────────────────────────────────────────

  /** One at a time, so the springs stay in view: the rest wait their turn, and the small ones give way when many wait. */
  const waiting: { text: string; kind: string }[] = []
  let shownFor = 0
  let showing: HTMLElement | null = null
  const toast = (text: string, kind = "") => {
    if (stress) return
    if (waiting.length >= 3) {
      const small = waiting.findIndex((t) => t.kind !== "big")
      if (small < 0 && kind !== "big") return
      waiting.splice(Math.max(0, small), 1)
    }
    waiting.push({ text, kind })
  }
  const stepToasts = (dt: number) => {
    if (showing) {
      shownFor += dt
      if (shownFor < (waiting.length > 0 ? 1.5 : 2.4)) return
      showing.remove()
      showing = null
    }
    const next = waiting.shift()
    if (!next) return
    shownFor = 0
    showing = h("div", { class: `toast ${next.kind}` }, next.kind === "pearls" ? pearlIcon() : null, h("span", { text: next.text }))
    toastEl.replaceChildren(showing)
  }

  // ─── The HUD: pearls, the goal, the move ───────────────────────────────────

  const purseNum = h("span", { class: "purse-num" })
  const purseRate = h("span", { class: "purse-rate" })
  const purse = h("div", { class: "purse", label: "Pearls" }, pearlIcon("pearl big"), h("span", { class: "purse-text" }, purseNum, purseRate))
  const rushFill = h("span", { class: "rush-fill" })
  const rushBadge = h("div", { class: "rush", attrs: { hidden: "" } }, h("span", { class: "rush-word" }, h("span", { class: "rush-name", text: "Rush " }), "×2"), h("span", { class: "rush-bar" }, rushFill))
  const bookBtn = h("button", { class: "round-btn", label: "Dragon Book", on: () => openSheet("book") }, h("span", { class: "icon book-icon" }))
  const decorDot = h("span", { class: "dot", attrs: { hidden: "" } })
  const decorBtn = h("button", { class: "round-btn", label: "Decor", on: () => openSheet("decor") }, h("span", { class: "icon roof-icon" }), decorDot)
  const goalText1 = h("span", { class: "goal-text" })
  const goalCount = h("span", { class: "goal-count" })
  const goalFill = h("span", { class: "goal-fill" })
  /** The ribbon's picture: the goal's own, or a flag when there is none. */
  const goalIcon = h("span", { class: "goal-icon", attrs: { "aria-hidden": "true" } }, h("span", { class: "icon flag-icon" }))
  let goalIconKey = ""
  const updateGoalIcon = () => {
    const g = st().goals.find((x) => !x.done)
    const key = g ? `${g.kind}:${g.at}:${seam.wearing("pip")}` : ""
    if (key === goalIconKey) return
    goalIconKey = key
    goalIcon.replaceChildren(g ? picture(26, "goal-pic", (c, sz) => paintGoal(c, sz, g, pipLook())) : h("span", { class: "icon flag-icon" }))
  }
  const goalBtn = h(
    "button",
    { class: "goal-ribbon", label: "Goals", on: () => openSheet("goals") },
    goalIcon,
    h("span", { class: "goal-body" }, h("span", { class: "goal-line" }, goalText1, goalCount), h("span", { class: "goal-bar" }, goalFill)),
  )
  const moveScales = h("span", { class: "move-num" })
  const moveFill = h("span", { class: "move-fill" })
  const pips = Array.from({ length: PIPS_SHOWN }, () => h("span", { class: "move-pip-fill" }))
  const moveBtn = h(
    "button",
    { class: "move-bar", label: "New mountain", on: () => openSheet("move") },
    picture(22, "scale-pic", paintScale),
    h("span", { class: "move-body" }, moveScales, h("span", { class: "move-track" }, moveFill)),
    // For a phone on its side, where there is no room for the number: beads along the button's foot.
    h("span", { class: "move-pips" }, ...pips.map((fill) => h("span", { class: "move-pip" }, fill))),
  )
  /** The goal and the move: under the pearls on a tall screen, at the foot of the panel on a wide one. */
  const goalsRow = h("div", { class: "hud-row goals-row" }, goalBtn, moveBtn)
  hudEl.append(h("div", { class: "hud-row" }, purse, h("div", { class: "hud-meta" }, bookBtn, decorBtn)), goalsRow)
  // The rush shows at the end of the purse: it is what the purse is filling faster for.
  purse.append(rushBadge)

  /** The goal on the ribbon: the first open one; then a decor piece being earned; then the move. */
  const ribbonGoal = (): { text: string; have: number; need: number; count: string } => {
    const s = st()
    const open = s.goals.find((g) => !g.done)
    if (open) {
      const p = goalProgress(s, open)
      const done = s.goals.filter((g) => g.done).length
      return { text: goalText(open), have: p.have, need: p.need, count: `${done}/${s.goals.length}` }
    }
    const item = nextItem()
    if (item) return { text: earnText(item.earn), have: nearness(st(), item.earn), need: 1, count: "" }
    return { text: "Move to a new mountain", have: Math.min(1, s.run.earned / moveEarned(s.mountain, s.run.toll)), need: 1, count: "" }
  }

  const nextItem = (): Item | null => {
    let best: Item | null = null
    let near = -1
    for (const item of ITEMS) {
      if (item.earn === null || seam.has(item)) continue
      const n = nearness(st(), item.earn)
      if (n > near) {
        near = n
        best = item
      }
    }
    return best
  }

  let lastRateText = ""
  const updateHud = () => {
    const s = st()
    const pearls = short(s.run.pearls)
    setText(purseNum, pearls)
    toggle(purseNum, "long", pearls.length > 9)
    const now = incomeNow(s, rt) + rt.geysers
    const text = `+${short(now, true)}/s`
    if (text !== lastRateText) {
      lastRateText = text
      purseRate.textContent = text
    }
    toggle(purseRate, "boosted", s.run.hurry > 0.05 || s.run.rush > 0)
    const rush = s.run.rush > 0
    if (rushBadge.hidden === rush) rushBadge.hidden = !rush
    if (rush) rushFill.style.width = `${Math.min(100, (s.run.rush / 15) * 100)}%`
    const g = ribbonGoal()
    setText(goalText1, g.text)
    toggle(goalText1.parentElement as HTMLElement, "long", g.text.length > 18)
    updateGoalIcon()
    setText(goalCount, g.count)
    goalFill.style.width = `${Math.round(Math.min(1, g.have / Math.max(1e-9, g.need)) * 100)}%`
    // The move: scales it would bring, or how near the first three are.
    const gain = scalesNow(s)
    setText(moveScales, canMove(s) ? `+${short(gain)}` : `${short(s.scales)}`)
    const near = Math.min(1, s.run.earned / moveEarned(s.mountain, s.run.toll))
    moveFill.style.width = `${Math.round(near * 100)}%`
    pipFills(near).forEach((k, i) => {
      const fill = pips[i]
      const width = `${Math.round(k * 100)}%`
      if (fill && fill.style.width !== width) fill.style.width = width
    })
    toggle(moveBtn, "can", canMove(s))
    toggle(moveBtn, "ready", moveIsReady)
  }

  // ─── The panel: the area's stations and what they cost ─────────────────────

  type BuyRef = { el: HTMLButtonElement; price: HTMLElement; unit: HTMLElement; many: HTMLElement; gain: HTMLElement; fill: HTMLElement; id: () => BuyId; label: HTMLElement; word: () => string }
  let buys: BuyRef[] = []
  let cardUpdate: () => void = () => {}
  let cardKey = ""

  const tabs = AREAS.map((name, i) =>
    h("button", { class: "tab", label: name, on: () => setArea(i) }, h("span", { class: "tab-word", text: name }), h("span", { class: "dot", attrs: { hidden: "" } })),
  )
  const tabsEl = h("div", { class: "tabs" }, ...tabs)
  const chipsEl = h("div", { class: "chips" })
  const cardEl = h("div", { class: "card" })
  /** On a wide screen the panel has room: the thing chosen, as it will look next, and how near that is. */
  const artEl = h("div", { class: "panel-art" })
  let artKey = ""
  const updateArt = () => {
    if (!wide) return
    const s = st()
    const i = selected[area] as number
    const lv = area === 0 ? (s.run.lv[i] ?? 0) : area === 3 ? (s.run.wl[i] ?? 0) : area === 1 ? (s.run.gl[i] ?? 0) : 0
    const tiers: readonly number[] = area === 3 ? WING_TIERS : STATION_TIERS
    const next = tiers.find((m) => lv < m)
    const tier = next === undefined ? tiers.length : tiers.indexOf(next) + 1
    const key = `${area}:${i}:${tier}:${look()}:${area === 2 ? s.nests[i] : ""}`
    if (key !== artKey) {
      artKey = key
      const pal = paletteOf(look())
      const art =
        area === 0
          ? picture(220, "art-pic", (g) => {
              g.translate(110, 172)
              paintStationBack(g, i, tier, 1, 128, pal, seam.wearing("roof"))
              paintStationFront(g, i, tier, 128, pal, seam.wearing("roof"))
            })
          : area === 3 && WINGS[i]
            ? picture(220, "art-pic", (g) => {
                g.translate(110, 178)
                paintSite(g, (WINGS[i] as { id: string }).id, tier, 150, pal, metSpecies(st()))
              })
            : area === 1
              ? picture(220, "art-pic", (g) => paintGeyser(g, 220, i))
              : picture(220, "art-pic", (g) => paintNest(g, 220, speciesById(s.nests[i] ?? "")))
      artEl.replaceChildren(art, ...(area === 0 || area === 3 ? [h("span", { class: "art-word", text: next === undefined ? "As grand as can be" : `New look at Lv ${next}` }), h("span", { class: "goal-bar big" }, h("span", { class: "goal-fill" }))] : []))
    }
    const fill = artEl.querySelector<HTMLElement>(".goal-fill")
    if (fill) fill.style.width = `${Math.round(next === undefined ? 100 : (lv / next) * 100)}%`
  }
  panelEl.append(tabsEl, chipsEl, cardEl, artEl)

  const areaOpen = (i: number): boolean => {
    const s = st()
    if (i === 0) return true
    if (i === 1) return (s.run.gl[0] as number) > 0 || s.run.earned >= (GEYSERS[0] as { open: number }).open * 0.25 || s.mountain > 0
    if (i === 3) return foundWings(s.mountain).length > 0
    return roomCount(s) > 0
  }

  function setArea(i: number): void {
    if (!areaOpen(i)) return
    area = i
    scene.setArea(i, calm())
    cursor = null
    if (i === 1) seam.see(SEEN_GEYSER)
    if (i === 1 && loosePart(st()) >= 0 && !seam.seen(SEEN_SLEEPER)) {
      seam.see(SEEN_SLEEPER)
      toast("Is that ridge... snoring? Scrub it!", "big")
    }
    if (screen === "play") sound.act("press", 0.2)
    if (i === 2) seam.see(SEEN_NEST)
    if (i === 3) seam.see(SEEN_GARDEN)
    buildChips()
    buildCard()
  }

  function select(i: number): void {
    selected[area] = i
    if (!chipsEl.querySelector(`[data-i="${i}"]`)) buildChips()
    buildCard()
    updatePanel()
  }

  /** A buy button: tap buys one; holding buys again and again, faster. */
  function buyButton(word: () => string, id: () => BuyId, cls = ""): BuyRef {
    const b0 = id()
    const art = picture(30, "buy-pic", (g, sz) => {
      if (b0.kind === "otter") paintOtter(g, sz)
      else if (b0.kind === "open") paintStation(g, sz, b0.station)
      else if (b0.kind === "geyser" && (st().run.gl[b0.geyser] ?? 0) <= 0) paintGeyser(g, sz, b0.geyser)
      else if (b0.kind === "wing" && (st().run.wl[b0.wing] ?? 0) <= 0) paintWing(g, sz, b0.wing)
      else paintUp(g, sz, "#fff4e0")
    })
    const unit = h("span", { class: "buy-unit" })
    const many = h("span", { class: "buy-many", attrs: { hidden: "" } })
    const label = h("span", { class: "buy-word" })
    const gain = h("span", { class: "buy-gain" })
    const price = h("span", { class: "buy-price-num" })
    const fill = h("span", { class: "buy-fill" })
    const el = h("button", { class: `buy ${cls}` }, fill, art, h("span", { class: "buy-text" }, label), h("span", { class: "buy-price" }, pearlIcon(), price, unit, gain), many)
    const hold = new Hold({
      buy: () => purchase(id()),
      there: () => el.isConnected,
      wait: (run, ms) => window.setTimeout(run, ms),
      stop: (timer) => clearTimeout(timer),
    })
    const lift = (event: Event) => {
      // The window losing the page ends a press; a button inside it losing focus does not.
      if (event.type === "blur" && event.target !== window) return
      hold.release()
      for (const ev of LIFTS) window.removeEventListener(ev, lift, true)
    }
    el.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return
      for (const ev of LIFTS) window.addEventListener(ev, lift, true)
      tooShort(id())
      hold.press()
      if (!el.isConnected) lift(event)
    })
    el.addEventListener("pointerleave", lift)
    el.addEventListener("click", (event) => {
      event.stopPropagation()
      // A pointer bought as it went down (its click has a count); this is a key, or a reader's press.
      if (event.detail === 0) purchase(id())
    })
    const ref = { el, price, unit, many, gain, fill, id, label, word }
    return ref
  }

  function updateBuy(b: BuyRef): void {
    const s = st()
    const id = b.id()
    const price = priceOf(s, id)
    const n = price === null ? 1 : bundleOf(s, id)
    setText(b.label, b.word())
    // How many one tap buys, on the button's corner, where nothing can cut it off.
    setText(b.many, `×${n}`)
    if (b.many.hidden === n > 1) b.many.hidden = n <= 1
    if (price === null) {
      if (!b.el.hidden) b.el.hidden = true
      return
    }
    if (b.el.hidden) b.el.hidden = false
    const can = s.run.pearls >= price
    const [num = "", unit = ""] = short(price).split(" ")
    setText(b.price, num)
    setText(b.unit, unit)
    const says = `${b.word()}${id.kind === "otter" ? " an otter" : ""}${n > 1 ? ` ×${n}` : ""}, ${short(price)} pearls`
    if (b.el.getAttribute("aria-label") !== says) b.el.setAttribute("aria-label", says)
    toggle(b.el, "can", can)
    b.el.setAttribute("aria-disabled", can ? "false" : "true")
    b.fill.style.width = `${Math.round(Math.min(1, s.run.pearls / price) * 100)}%`
    const a = advice.find((x) => buyKey(x.id) === buyKey(id))
    setText(b.gain, a && a.gain > 0 ? `+${short(a.gain, true)}/s` : "")
    const top = pointed()
    toggle(b.el, "best", can && top !== null && buyKey(top.id) === buyKey(id))
    // The first otter, until it is hired: a finger on the button.
    toggle(b.el, "teach", can && id.kind === "otter" && !seam.seen(SEEN_OTTER))
  }

  /** How many chips the row was last laid out for: the frame turned or resized lays it out again. */
  let chipsFor = 0
  const chipsWidth = () => chipsEl.clientWidth || panelEl.clientWidth - 16 || 300

  function buildChips(): void {
    const s = st()
    const chips: HTMLElement[] = []
    if (area === 0) {
      STATIONS.forEach((def, i) => {
        const open = (s.run.lv[i] as number) > 0
        const next = !open && priceOf(s, { kind: "open", station: i }) !== null
        if (!open && !next) return
        chips.push(
          h(
            "button",
            { class: `chip${open ? "" : " next"}`, label: def.name, on: () => select(i), attrs: { "data-i": String(i) } },
            picture(30, "chip-pic", (g, sz) => paintStation(g, sz, i)),
            h("span", { class: "chip-num", text: open ? String(s.run.lv[i]) : "+" }),
          ),
        )
      })
    } else if (area === 1) {
      GEYSERS.forEach((def, i) => {
        const built = (s.run.gl[i] as number) > 0
        const next = !built && priceOf(s, { kind: "geyser", geyser: i }) !== null
        if (!built && !next) return
        chips.push(
          h(
            "button",
            { class: `chip${built ? "" : " next"}`, label: def.name, on: () => select(i), attrs: { "data-i": String(i) } },
            picture(30, "chip-pic", (g, sz) => paintGeyser(g, sz, i)),
            h("span", { class: "chip-num", text: built ? String(s.run.gl[i]) : "+" }),
          ),
        )
      })
    } else if (area === 3) {
      WINGS.forEach((def, i) => {
        if (!found(def, s.mountain)) return
        const lv = s.run.wl[i] ?? 0
        chips.push(
          h(
            "button",
            { class: `chip${lv > 0 ? "" : " next"}`, label: def.name, on: () => select(i), attrs: { "data-i": String(i) } },
            picture(30, "chip-pic", (g, sz) => paintWing(g, sz, i)),
            h("span", { class: "chip-num", text: lv > 0 ? String(lv) : "+" }),
          ),
        )
      })
    } else {
      const rooms = roomCount(s)
      for (let i = 0; i < rooms; i++) {
        const sp = speciesById(s.nests[i] ?? "")
        chips.push(h("button", { class: "chip", label: sp ? `Nest ${i + 1}: ${sp.name}` : `Nest ${i + 1}`, on: () => select(i), attrs: { "data-i": String(i) } }, picture(30, "chip-pic", (g, sz) => paintNest(g, sz, sp))))
      }
    }
    // More than fit: a few at a time, with arrows, the chosen one among them.
    const width = chipsWidth()
    chipsFor = chipFit(width)
    let row = chips
    const at = Math.max(0, chips.findIndex((c) => Number(c.dataset["i"]) === selected[area]))
    const { from, count, arrows } = chipWindow(chips.length, at, width)
    if (arrows) {
      const go = (d: number) => () => {
        const to = chips[Math.max(0, Math.min(chips.length - 1, at + d))]
        if (!to) return
        select(Number(to.dataset["i"]))
        buildChips()
        // The arrow pressed was replaced: its place keeps the keyboard, or the other one at an end.
        const arrow = (cls: string) => chipsEl.querySelector<HTMLButtonElement>(`.page-btn.${cls}:not(:disabled)`)
        ;(arrow(d < 0 ? "prev" : "next") ?? arrow(d < 0 ? "next" : "prev"))?.focus({ preventScroll: true })
      }
      row = [
        h("button", { class: "page-btn prev", label: "The one before", disabled: at === 0, on: go(-1) }),
        ...chips.slice(from, from + count),
        h("button", { class: "page-btn next", label: "The one after", disabled: at === chips.length - 1, on: go(1) }),
      ]
    }
    chipsEl.replaceChildren(...row)
    // The selection is a chip shown: the first one if it is not.
    const shown = chips.map((c) => Number(c.dataset["i"]))
    if (!shown.includes(selected[area] as number)) selected[area] = shown[0] ?? 0
    updateChips()
  }

  function updateChips(): void {
    const s = st()
    const top = pointed()
    for (const el of chipsEl.querySelectorAll(".chip")) {
      const i = Number((el as HTMLElement).dataset["i"])
      toggle(el, "on", i === selected[area])
      let best = false
      if (top) {
        const id = top.id
        if (area === 0 && (id.kind === "level" || id.kind === "otter" || id.kind === "open") && id.station === i) best = true
        if (area === 1 && id.kind === "geyser" && id.geyser === i) best = true
        if (area === 3 && id.kind === "wing" && id.wing === i) best = true
      }
      toggle(el, "best", best)
      const num = el.querySelector(".chip-num")
      if (num && area === 0 && (s.run.lv[i] as number) > 0) setText(num as HTMLElement, String(s.run.lv[i]))
      if (num && area === 1 && (s.run.gl[i] as number) > 0) setText(num as HTMLElement, String(s.run.gl[i]))
      if (num && area === 3 && (s.run.wl[i] ?? 0) > 0) setText(num as HTMLElement, String(s.run.wl[i]))
    }
  }

  function buildCard(): void {
    const s = st()
    const i = selected[area] as number
    buys = []
    cardUpdate = () => {}
    if (area === 0) {
      const def = STATIONS[i] as (typeof STATIONS)[number]
      const open = (s.run.lv[i] as number) > 0
      cardKey = `0:${i}:${open}`
      const name = h("span", { class: "card-name", text: def.name })
      const info = h("span", { class: "card-info" })
      const wait = h("span", { class: "card-wait", text: "Dragons wait here", attrs: { hidden: "" } })
      const flows = h("span", { class: "card-wait flows", attrs: { hidden: "" } })
      if (!open) {
        const b = buyButton(
          () => "Open",
          () => ({ kind: "open", station: i }),
          "wide-buy",
        )
        buys.push(b)
        cardEl.replaceChildren(h("div", { class: "card-head" }, name), h("div", { class: "card-row" }, h("span", { class: "card-info", text: "Every dragon pays more" })), h("div", { class: "card-buys" }, b.el))
      } else {
        const lvl = buyButton(
          () => "Level up",
          () => ({ kind: "level", station: i }),
        )
        const otter = buyButton(
          () => "Hire",
          () => ({ kind: "otter", station: i }),
          "otter-buy",
        )
        buys.push(lvl, otter)
        const lvText = h("span", { class: "card-lv" })
        cardEl.replaceChildren(h("div", { class: "card-head" }, name, lvText), h("div", { class: "card-row" }, info, wait, flows), h("div", { class: "card-buys" }, lvl.el, otter.el))
        cardUpdate = () => {
          const s2 = st()
          const lv = s2.run.lv[i] as number
          const ot = s2.run.ot[i] as number
          setText(lvText, `Lv ${lv}`)
          const next = nextLevelMilestone(lv)
          setText(info, `${ot} ${ot === 1 ? "otter" : "otters"} · ×2 at Lv ${next}`)
          const waiting = rt.slowest === i && s2.run.lv.filter((x) => x > 0).length > 1 && rt.smooth < SMOOTH_ENOUGH
          if (wait.hidden === waiting) wait.hidden = !waiting
          // Nobody held up: the dragons tip, and the card says how much.
          const flowing = rt.smooth >= SMOOTH_ENOUGH
          setText(flows, `Smooth line ×${(Math.floor(rt.smooth * 10) / 10).toFixed(1).replace(".0", "")}`)
          if (flows.hidden === flowing) flows.hidden = !flowing
        }
      }
    } else if (area === 1) {
      const def = GEYSERS[i] as (typeof GEYSERS)[number]
      if (!def) {
        cardEl.replaceChildren()
        return
      }
      const built = (s.run.gl[i] as number) > 0
      cardKey = `1:${i}:${built}`
      const lvText = h("span", { class: "card-lv" })
      const info = h("span", { class: "card-info" })
      const b = buyButton(
        () => ((st().run.gl[i] as number) > 0 ? "Level up" : "Build"),
        () => ({ kind: "geyser", geyser: i }),
        "wide-buy",
      )
      buys.push(b)
      cardEl.replaceChildren(h("div", { class: "card-head" }, h("span", { class: "card-name", text: def.name }), lvText), h("div", { class: "card-row" }, info), h("div", { class: "card-buys" }, b.el))
      cardUpdate = () => {
        const s2 = st()
        const lv = s2.run.gl[i] as number
        setText(lvText, lv > 0 ? `Lv ${lv}` : "")
        const shown = Math.max(1, lv)
        const lump = geyserLump(def, shown) * rt.mults.geyserLump * rt.mults.all
        setText(info, `Each burst: +${short(lump)} and a rush`)
      }
    } else if (area === 3) {
      const def = WINGS[i]
      if (!def || !found(def, s.mountain)) {
        cardEl.replaceChildren()
        return
      }
      const lv0 = s.run.wl[i] ?? 0
      cardKey = `3:${i}:${lv0 > 0}`
      const lvText = h("span", { class: "card-lv" })
      const b = buyButton(
        () => ((st().run.wl[i] ?? 0) > 0 ? "Level up" : "Open"),
        () => ({ kind: "wing", wing: i }),
        "wide-buy",
      )
      buys.push(b)
      cardEl.replaceChildren(
        h("div", { class: "card-head" }, h("span", { class: "card-name", text: def.name }), lvText),
        h("div", { class: "card-row help-row" }, picture(24, "help-pic", (g, sz) => paintWingHelp(g, sz, def.kind)), h("span", { class: "card-info", text: def.text })),
        h("div", { class: "card-buys" }, b.el),
      )
      cardUpdate = () => {
        const lv = st().run.wl[i] ?? 0
        setText(lvText, lv > 0 ? `Lv ${lv}` : "")
      }
    } else {
      const rooms = roomCount(s)
      if (rooms <= 0) {
        cardEl.replaceChildren()
        return
      }
      const sp = speciesById(s.nests[i] ?? "")
      cardKey = `2:${i}:${sp?.id ?? ""}`
      const choose = h("button", { class: sp ? "secondary small" : "primary small", on: () => openSheet("nest") }, h("span", { text: sp ? "Change" : "Choose a friend" }))
      if (sp) {
        const k = friendship(sp, s.book[sp.id] ?? 0)
        cardEl.replaceChildren(
          h("div", { class: "card-head" }, h("span", { class: "card-name", text: sp.name }), hearts(k)),
          h("div", { class: "card-row help-row" }, picture(24, "help-pic", (g, sz) => paintPerk(g, sz, sp.perk)), h("span", { class: "card-info", text: sp.perkText })),
          h("div", { class: "card-buys" }, choose),
        )
      } else {
        cardEl.replaceChildren(
          h("div", { class: "card-head" }, h("span", { class: "card-name", text: `Nest ${i + 1}` })),
          h("div", { class: "card-row" }, h("span", { class: "card-info", text: "A friend here helps the springs" })),
          h("div", { class: "card-buys" }, choose),
        )
      }
    }
    updatePanel()
  }

  const hearts = (k: number): HTMLElement => {
    const n = Math.min(5, Math.max(0, Math.ceil((k + 1) / 2)))
    const el = h("span", { class: "hearts", label: `Friendship ${n} of 5` })
    for (let j = 0; j < 5; j++) el.append(h("span", { class: j < n ? "heart on" : "heart" }))
    return el
  }

  function updatePanel(): void {
    const s = st()
    // Tabs: only once there is more than the baths.
    let openCount = 0
    tabs.forEach((tab, i) => {
      const open = areaOpen(i)
      if (open) openCount++
      if (tab.hidden === open) tab.hidden = !open
      toggle(tab, "on", i === area)
      const dot = tab.querySelector(".dot") as HTMLElement
      let flag = false
      const top = pointed()
      if (i !== area && top) {
        const k = top.id.kind
        flag = i === 1 ? k === "geyser" : i === 0 ? k === "level" || k === "otter" || k === "open" : i === 3 ? k === "wing" : false
      }
      if (i === 1 && open && (!seam.seen(SEEN_GEYSER) || (loosePart(s) >= 0 && i !== area))) flag = true
      toggle(tab, "glow", flag && i !== area)
      if (i === 2 && !seam.seen(SEEN_NEST) && open) flag = true
      if (i === 3 && !seam.seen(SEEN_GARDEN) && open) flag = true
      if (dot.hidden === flag) dot.hidden = !flag
    })
    const showTabs = openCount > 1
    if (tabsEl.hidden === showTabs) {
      tabsEl.hidden = !showTabs
      layout()
    }
    // The card follows what can be bought: rebuild when a station opens.
    const i = selected[area] as number
    const key =
      area === 0 ? `0:${i}:${(s.run.lv[i] as number) > 0}` : area === 1 ? `1:${i}:${(s.run.gl[i] as number) > 0}` : area === 3 ? `3:${i}:${(s.run.wl[i] ?? 0) > 0}` : `2:${i}:${s.nests[i] ?? ""}`
    if (key !== cardKey) {
      buildChips()
      buildCard()
      return
    }
    for (const b of buys) updateBuy(b)
    updateArt()
    cardUpdate()
    updateChips()
  }

  // ─── Buying ────────────────────────────────────────────────────────────────

  /** A press that cannot be paid for yet: a soft knock, once a press. */
  function tooShort(id: BuyId): void {
    const price = priceOf(st(), id)
    if (price !== null && st().run.pearls < price) sound.act("short", 0.2)
  }

  function purchase(id: BuyId): boolean {
    if (screen !== "play" || sheet !== null || arcade.over || arcade.paused) return false
    const s = st()
    const wasOpen = id.kind === "open" || (id.kind === "geyser" && (s.run.gl[id.geyser] as number) <= 0) || (id.kind === "wing" && (s.run.wl[id.wing] ?? 0) <= 0)
    const count = () => (id.kind === "geyser" ? s.run.gl[id.geyser] : id.kind === "wing" ? s.run.wl[id.wing] : id.kind === "otter" ? s.run.ot[id.station] : s.run.lv[id.station]) ?? 0
    const had = count()
    // Hired just where the dragons were waiting.
    const helped = id.kind === "otter" && rt.slowest === id.station && s.run.lv.filter((lv) => lv > 0).length > 1
    if (!buy(s, id)) return false
    idle = 0
    if (helped) scene.lineHurries(id.station)
    seam.visit.bought += 1
    rt = rates(s)
    advice = advise(s)
    adviceAt = performance.now()
    if (id.kind === "geyser") scene.bought("geyser", id.geyser)
    else if (id.kind === "wing") scene.wingBought(id.wing)
    else scene.bought(id.kind, id.station)
    if (id.kind === "otter") seam.see(SEEN_OTTER)
    if (wasOpen) {
      sound.act("open", 1, "station" in id ? id.station : 0)
      const name =
        id.kind === "geyser" ? (GEYSERS[id.geyser] as { name: string }).name : id.kind === "wing" ? (WINGS[id.wing] as { name: string }).name : (STATIONS[id.station] as { name: string }).name
      toast(`${name} is open!`, "big")
      buildChips()
      void seam.store(true)
    } else {
      const at = id.kind === "geyser" ? id.geyser : id.kind === "wing" ? id.wing : id.station
      const newLook = (id.kind === "wing" ? WING_TIERS : STATION_TIERS).some((m) => had < m && count() >= m)
      // A new look, a full crew: a bell on top.
      sound.act("buy", newLook ? 1 : 0.4, at + (id.kind === "otter" ? 3 : 0))
    }
    updatePanel()
    return true
  }

  // ─── Taps on the scene ─────────────────────────────────────────────────────

  function onSceneTap(x: number, y: number): void {
    actOn(scene.hit(x, y), x, y)
  }

  function actOn(hit: Hit, x: number, y: number): void {
    const s = st()
    switch (hit.kind) {
      case "firework": {
        const pearls = catchFirework(s)
        if (pearls > 0) {
          scene.fireworkCaught(hit.index, pearls)
          sound.act("firework", 0.7)
        }
        return
      }
      case "sleeper": {
        const step = s.scrub
        const w = scrubSleeper(s)
        if (!w) return
        scene.scrubbed(w.clean, w.woke, x, y)
        if (!w.clean) {
          sound.act("scrub", 0.5, step)
          return
        }
        scene.pop(x, y - 20, `+${short(w.pearls)}`, true, "#fff6c8")
        sound.act(w.woke ? "wake" : "part", 1)
        toast(w.woke ? "The Great Sleeper is awake!" : PART_LINES[w.part] ?? "Squeaky clean!", "big")
        if (w.woke) toast("It will carry the springs to the Moon!", "big")
        void seam.store(true)
        return
      }
      case "wing": {
        if (area === 3 && selected[3] !== hit.index) select(hit.index)
        const def = WINGS[hit.index]
        if (def?.kind === "well" && s.wish && (s.run.wl[hit.index] ?? 0) > 0) wish()
        else if ((s.run.wl[hit.index] ?? 0) <= 0) {
          tooShort({ kind: "wing", wing: hit.index })
          purchase({ kind: "wing", wing: hit.index })
        } else {
          scene.splash(x, y)
          sound.act("splash", 0.3)
        }
        return
      }
      case "visitor":
        greetVisitor()
        return
      case "crate":
        if (seam.crateOffered) openSheet("crate")
        return
      case "pip":
        s.counts.pips += 1
        scene.cheerPip()
        sound.act("press", 0.3)
        return
      case "station":
        // A place that is not next yet: nothing there to choose.
        if ((s.run.lv[hit.index] as number) <= 0 && priceOf(s, { kind: "open", station: hit.index }) === null) {
          splash(x, y, -1)
          return
        }
        if (area === 0 && selected[0] !== hit.index) select(hit.index)
        // The "+" of the next station: a tap opens it when the pearls are there.
        if ((s.run.lv[hit.index] as number) <= 0) {
          tooShort({ kind: "open", station: hit.index })
          purchase({ kind: "open", station: hit.index })
          return
        }
        splash(x, y, hit.index)
        return
      case "geyser":
        if (priceOf(s, { kind: "geyser", geyser: hit.index }) === null) return
        if (selected[1] !== hit.index) select(hit.index)
        if ((s.run.gl[hit.index] as number) > 0) {
          pendingGeyser[hit.index] = (pendingGeyser[hit.index] as number) + 1
          scene.splash(x, y)
          sound.act("splash", 0.4)
        } else {
          tooShort({ kind: "geyser", geyser: hit.index })
          purchase({ kind: "geyser", geyser: hit.index })
        }
        return
      case "nest":
        if (hit.index >= roomCount(s)) return
        if (selected[2] !== hit.index) select(hit.index)
        if (!(s.nests[hit.index] ?? "")) openSheet("nest")
        else {
          scene.splash(x, y)
          sound.act("press", 0.3)
        }
        return
      case "ground":
        if (area === 0) splash(x, y, -1)
        return
    }
  }

  function splash(x: number, y: number, station: number): void {
    pendingTaps += 1
    scene.splash(x, y)
    // A dragon under it: heard in the way it takes it.
    const washed = scene.washTap(station)
    sound.act(washed && scene.lastReaction ? scene.lastReaction : "splash", 0.4, Math.max(0, station))
  }

  function wish(): void {
    const s = st()
    const w = makeWish(s)
    if (!w) return
    sound.act("wish", 0.8)
    if (w.kind === "sparkle") {
      const sp = speciesById(w.species)
      scene.wished(w.species)
      if (w.sparkled) onEvent({ kind: "sparkle", species: w.species })
      else if (sp) toast(`${sp.name}: nearer to sparkling!`, "big")
    } else {
      scene.wished(null)
      toast(`+${short(w.pearls)}`, "pearls")
    }
    if (w.kind === "sparkle" && w.card) {
      newThings.push(`card:${w.card.id}`)
      showCard(w.card, true)
    }
    void seam.store(true)
  }

  function greetVisitor(): void {
    const s = st()
    const g = greet(s)
    if (!g) return
    if (g.first) newThings.push(`dragon:${g.species}`)
    if (g.card) newThings.push(`card:${g.card.id}`)
    seam.see(SEEN_VISITOR)
    const sp = speciesById(g.species)
    scene.greeted()
    sound.act("greet", 0.7)
    scene.pop(scene.rect.x + scene.rect.w * 0.2, scene.rect.y + scene.rect.h * 0.45, `+${short(g.pearls)}`, true, "#fff6c8")
    if (g.sparkled) onEvent({ kind: "sparkle", species: g.species })
    else if (sp) toast(g.first ? say("met", sp.name) : say("thanks", sp.name), "big")
    if (g.card) showCard(g.card, true)
    void seam.store(true)
  }

  // ─── Model events ──────────────────────────────────────────────────────────

  function onEvent(e: TickEvent): number {
    switch (e.kind) {
      case "burst":
        scene.burst(e.geyser, e.pearls)
        if (area === 1) sound.act("burst", 0.8, e.geyser)
        return e.pearls
      case "goal":
        toast(`${say("goal")} +${short(e.pearls)}`, "pearls")
        sound.act("goal", 0.8)
        scene.cheerPip()
        return e.pearls
      case "goals":
        toast(say("goals"))
        return 0
      case "visitor": {
        const sp = speciesById(e.species)
        sound.act("visitor", 0.6)
        if (sp) toast(say("gate", sp.name), "big")
        return 0
      }
      case "crate":
        sound.act("crate", 0.5)
        if (!seam.seen(SEEN_CRATE)) toast("A crate floated in!")
        return 0
      case "met": {
        const sp = speciesById(e.species)
        newThings.push(`dragon:${e.species}`)
        if (sp) toast(say("met", sp.name))
        return 0
      }
      case "sparkle": {
        const sp = speciesById(e.species)
        scene.sparkled(e.species)
        sound.act("sparkle", 1)
        if (sp) toast(`${sp.name} sparkles! A statue for the springs`, "big")
        return 0
      }
      case "festival":
        scene.festivalStarted()
        sound.act("burst", 1, 4)
        toast(say("festival"), "big")
        return 0
      case "wish":
        sound.act("visitor", 0.4)
        toast(say("wish"))
        return 0
    }
  }

  /** Decor earned by play, as it happens. */
  function checkEarned(): void {
    for (const item of ITEMS) {
      if (item.earn === null || earnedItems.has(item.id + item.shelf)) continue
      if (earned(st(), item.earn)) {
        earnedItems.add(item.id + item.shelf)
        toast(`New ${SHELF_NAMES[item.shelf].toLowerCase()}: ${item.name}!`, "big")
        sound.act("card", 0.6)
        decorDot.hidden = false
        newThings.push(`decor:${item.shelf}:${item.id}`)
      }
    }
  }

  /** What was new this visit, for the end card: a kind, a card, a piece of decor. */
  const newThings: string[] = []

  const resetEarned = () => {
    earnedItems = new Set(ITEMS.filter((i) => i.earn !== null && earned(st(), i.earn)).map((i) => i.id + i.shelf))
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  let panelAt = 0
  let earnAt = 0
  let moveIsReady = false
  let stressBurst = 0

  const LIGHT_OF: Readonly<Record<string, Light>> = { dawn: "dawn", snow: "snow", bloom: "bloom" }
  /** What the springs are doing, for the score: one word, and the light they are in. */
  /** A problem is open; and once answered, how, while its moment shows. */
  let asking = false
  let moment: "right" | "wrong" | null = null
  function tellScore(): void {
    const s = st()
    const light: Light = look() === "moon" ? "moon" : (LIGHT_OF[look().split(":")[1] ?? ""] ?? "night")
    const mood = moodOf({ screen, asking, moment, sheet: sheet !== null, festival: s.festival > 0, area, rush: s.run.rush > 0, stations: s.run.lv.filter((lv) => lv > 0).length })
    sound.state(mood, light)
    if (screen !== "play") return
    // How much is built and at work; a rush lifts it. And how near the move is.
    const open = s.run.lv.filter((lv) => lv > 0).length
    const crews = s.run.ot.reduce((n, ot) => n + Math.min(20, ot), 0) / 100
    sound.levels(open * 0.09 + crews * 0.4 + (s.run.rush > 0 ? 0.2 : 0), s.run.earned / moveEarned(s.mountain, s.run.toll))
  }

  function step(dt: number, now: number): void {
    const s = st()
    if (stress) {
      s.run.rush = 30
      s.festival = Math.max(s.festival, 6)
      s.fireworks = Math.max(s.fireworks, 6)
      pendingTaps += dt * 3
      stressBurst += dt
      if (stressBurst > 2.5) {
        stressBurst = 0
        s.run.gf[Math.floor(Math.random() * 3)] = 0.999
      }
    }
    rt = rates(s)
    const dragons = s.life.dragons
    const earnedBefore = s.run.earned
    const events = sheet === "moment" ? [] : tick(s, dt, { taps: pendingTaps, geyserTaps: pendingGeyser, crates: seam.canAsk() }, rt)
    pendingTaps = 0
    pendingGeyser.fill(0)
    let eventPearls = 0
    for (const e of events) eventPearls += onEvent(e)
    // What came while away (a kind met, a kind come to sparkle), once the welcome is closed.
    if (sheet === null && seam.awayEvents.length > 0) for (const e of seam.awayEvents.splice(0)) onEvent(e)
    seam.visit.dragons += s.life.dragons - dragons
    seam.visit.pearls += s.run.earned - earnedBefore
    scene.income(s.run.earned - earnedBefore - eventPearls)
    idle = advice[0] && advice[0].price <= s.run.pearls && sheet === null ? idle + dt : idle
    if (now - adviceAt > 500) {
      adviceAt = now
      advice = advise(s)
    }
    if (now - earnAt > 1000) {
      earnAt = now
      moveIsReady = moveReady(s)
      checkEarned()
    }
    scene.update(dt, sceneInput())
    updateHud()
    stepToasts(dt)
    tellScore()
    if (now - panelAt > 100) {
      panelAt = now
      updatePanel()
    }
    void seam.store()
  }

  arcade.loop((dt) => {
    const now = performance.now()
    if (screen === "play") step(dt, now)
    else if (screen === "title") {
      scene.update(dt, sceneInput())
      tellScore()
    }
    draw()
    govern(now)
  })

  // ─── Title ─────────────────────────────────────────────────────────────────

  function showTitle(): void {
    const s = st()
    const returning = s.life.dragons > 0
    titleEl.replaceChildren(
      h(
        "div",
        { class: "logo", attrs: { role: "img", "aria-label": "Sparkscale Springs" } },
        h("span", { class: "logo-top", text: "Sparkscale" }),
        h("span", { class: "logo-bottom", text: "Springs" }),
      ),
      ...(returning ? [h("div", { class: "title-where" }, h("span", { text: nameOf(s.mountain) }), h("span", { class: "title-pearls" }, pearlIcon(), h("span", { text: short(s.run.pearls) })))] : []),
      h("button", { class: "primary open-btn", on: () => openSprings() }, h("span", { class: "play-icon" }), h("span", { text: "Open" })),
    )
    titleEl.hidden = false
  }

  function openSprings(): void {
    if (screen !== "title" || arcade.over) return
    const fresh = showing0()
    screen = "play"
    if (fresh) resetScene()
    titleEl.hidden = true
    titleEl.replaceChildren()
    hudEl.hidden = false
    panelEl.hidden = false
    seam.beginRound()
    resetEarned()
    advice = advise(st())
    adviceAt = performance.now()
    buildChips()
    buildCard()
    layout()
    updateHud()
    if (seam.away && !stress) openSheet("welcome")
  }

  const guard = new SheetGuard()
  const keys = new PressKeys()

  // ─── Sheets ────────────────────────────────────────────────────────────────

  function closeSheet(): void {
    if (sheet === null) return
    sheet = null
    guard.closed()
    moment = null
    sheetEl.hidden = true
    sheetEl.className = "sheet"
    sheetEl.replaceChildren()
    canvas.focus({ preventScroll: true })
  }

  function setSheet(kind: Exclude<Sheet, null>, card: HTMLElement, dismiss = true): void {
    // A second tap meant for what was here before must not land on a choice, nor shut the card.
    if (guard.shown(kind, performance.now())) keys.opened()
    sheet = kind
    sheetEl.hidden = false
    sheetEl.className = `sheet ${kind}`
    sheetEl.dataset["dismiss"] = dismiss ? "1" : "0"
    sheetEl.replaceChildren(card)
    ;(sheetEl.querySelector<HTMLButtonElement>("button.primary") ?? sheetEl.querySelector<HTMLButtonElement>("button"))?.focus({ preventScroll: true })
  }

  sheetEl.addEventListener(
    "click",
    (event) => {
      if (!guard.takes(event.detail, performance.now())) {
        event.stopPropagation()
        event.preventDefault()
      }
    },
    true,
  )
  sheetEl.addEventListener("click", (event) => {
    if (event.target === sheetEl && sheetEl.dataset["dismiss"] === "1") closeSheet()
  })

  const closeX = () => h("button", { class: "close-x", label: "Close", on: () => closeSheet() })

  function openSheet(kind: Exclude<Sheet, null>): void {
    if (screen !== "play" || arcade.over) return
    if (kind === "goals") showGoals()
    else if (kind === "book") showBook()
    else if (kind === "decor") {
      decorDot.hidden = true
      showDecor("roof")
    } else if (kind === "move") showMove()
    else if (kind === "nest") showNestPicker()
    else if (kind === "welcome") showWelcome()
    else if (kind === "crate") showCrate()
  }

  function showGoals(): void {
    const s = st()
    const rows = s.goals.map((g) => {
      const p = goalProgress(s, g)
      return h(
        "div",
        { class: `goal-row${g.done ? " done" : ""}` },
        h("span", { class: g.done ? "check on" : "check" }),
        picture(32, "goal-pic big", (c, sz) => paintGoal(c, sz, g, pipLook())),
        h("span", { class: "goal-row-body" }, h("span", { class: "goal-row-text", text: goalText(g) }), h("span", { class: "goal-bar" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round((p.have / p.need) * 100)}%` } }))),
        h("span", { class: "goal-reward" }, pearlIcon(), h("span", { text: short(g.reward) })),
      )
    })
    const items = ITEMS.filter((i) => i.earn !== null && !seam.has(i))
      .sort((a, b) => nearness(st(), b.earn) - nearness(st(), a.earn))
      .slice(0, 1)
      .map((item) =>
        h(
          "div",
          { class: "goal-row" },
          decorSwatch(item, 34),
          h("span", { class: "goal-row-body" }, h("span", { class: "goal-row-text", text: `${item.name} ${SHELF_NAMES[item.shelf].toLowerCase()}: ${earnText(item.earn)}` }), h("span", { class: "goal-bar" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round(nearness(st(), item.earn) * 100)}%` } }))),
        ),
      )
    setSheet(
      "goals",
      h(
        "div",
        { class: "sheet-card" },
        closeX(),
        h("h2", { text: "Goals" }),
        h("div", { class: "goal-list" }, ...rows, ...items),
      ),
    )
  }

  // ─── The Dragon Book ───────────────────────────────────────────────────────

  const portraits = new Map<string, HTMLCanvasElement>()
  const portrait = (sp: Species, known: boolean, size = 64): HTMLCanvasElement => {
    const key = `${sp.id}:${known}:${size}`
    const cached = portraits.get(key)
    if (cached) return copyCanvas(cached)
    const c = picture(size, "portrait", (g, s) => paintDragon(g, s, sp, "happy", known))
    portraits.set(key, c)
    return copyCanvas(c)
  }
  const copyCanvas = (c: HTMLCanvasElement): HTMLCanvasElement => {
    const out = h("canvas", { class: c.className, attrs: { "aria-hidden": "true" } })
    out.width = c.width
    out.height = c.height
    out.getContext("2d")?.drawImage(c, 0, 0)
    return out
  }

  let bookPage = 0
  /** Kinds on one page of the book: as many as fit the smallest screen without scrolling. */
  const BOOK_PER_PAGE = 8
  let bookAt = 0
  function showBook(page = bookPage, at = page === bookPage ? bookAt : 0): void {
    bookPage = page
    bookAt = at
    const s = st()
    const met = metSpecies(s).length
    const shine = sparklingSpecies(s).length
    const posted = cardsOf(s.book).length
    const pageTabs = ["Bathers", "Visitors", "Cards", "Sizes"].map((name, i) => h("button", { class: `tab${i === page ? " on" : ""}`, on: () => showBook(i, 0) }, h("span", { class: "tab-word", text: name })))
    let body: HTMLElement
    let pager: HTMLElement | null = null
    if (page === 3) body = sizeLadder()
    else if (page === 2) {
      const per = 6
      const pages = Math.ceil(CARDS.length / per)
      const on = Math.max(0, Math.min(pages - 1, at))
      bookAt = on
      pager = h("div", { class: "pager book-pager" }, h("button", { class: "page-btn prev", label: "Back a page", disabled: on === 0, on: () => showBook(page, on - 1) }), h("span", { class: "page-num", text: `${on + 1}/${pages}` }), h("button", { class: "page-btn next", label: "Next page", disabled: on === pages - 1, on: () => showBook(page, on + 1) }))
      body = h(
        "div",
        { class: "card-grid" },
        ...CARDS.slice(on * per, (on + 1) * per).map((c) => {
          const from = speciesById(c.from)
          const got = hasCard(c, s.book)
          return h("button", { class: `post${got ? "" : " unknown"}`, label: got ? `Postcard from ${from?.name ?? ""}` : "A card still to come", disabled: !got, on: () => showCard(c, false) }, picture(96, "post-pic", (g) => paintCard(g, 96, 64, got ? c : null, from ?? undefined), 64))
        }),
        pager,
      )
    }
    else {
      const all = SPECIES.filter((sp) => sp.rare === (page === 1))
      const pages = Math.max(1, Math.ceil(all.length / BOOK_PER_PAGE))
      const on = Math.max(0, Math.min(pages - 1, at))
      bookAt = on
      const shown = all.slice(on * BOOK_PER_PAGE, (on + 1) * BOOK_PER_PAGE)
      if (pages > 1)
        pager = h(
          "div",
          { class: "pager book-pager" },
          h("button", { class: "page-btn prev", label: "Back a page", disabled: on === 0, on: () => showBook(page, on - 1) }),
          h("span", { class: "page-num", text: `${on + 1}/${pages}` }),
          h("button", { class: "page-btn next", label: "Next page", disabled: on === pages - 1, on: () => showBook(page, on + 1) }),
        )
      const cards = shown.map((sp) => {
        const visits = s.book[sp.id] ?? 0
        const known = visits >= 1
        const shines = known && sparkling(sp, visits)
        // The second layer: once every kind is met, each one can come to sparkle.
        const toward = known && !shines && met >= SPECIES.length ? h("span", { class: "shine-bar" }, h("span", { class: "shine-fill", attrs: { style: `width:${Math.round(sparkleProgress(sp, visits) * 100)}%` } })) : null
        return h(
          "div",
          { class: `book-card${known ? "" : " unknown"}${sp.rare ? " rare" : ""}${shines ? " shines" : ""}`, ...(shines ? { label: `${sp.name}, sparkling` } : {}) },
          portrait(sp, known, 48),
          h("span", { class: "book-name", text: known ? sp.name : "???" }),
          known ? hearts(friendship(sp, visits)) : h("span", { class: "book-where", text: sp.rare ? "Visits sometimes" : sp.from > s.mountain ? nameOf(sp.from) : "Soon!" }),
          toward,
          shines ? h("span", { class: "shine-star" }) : null,
        )
      })
      // The pager is the grid's last cell, so a page never needs a row of its own.
      body = h("div", { class: "book-grid" }, ...cards, pager)
    }
    const title = page === 2 ? `Postcards ${posted}/${CARDS.length}` : met >= SPECIES.length ? `Dragon Book ✦ ${shine}/${SPECIES.length}` : `Dragon Book ${met}/${SPECIES.length}`
    setSheet("book", h("div", { class: "sheet-card wide-card book-sheet" }, closeX(), h("div", { class: "sheet-head" }, h("h2", { text: title }), h("div", { class: "tabs" }, ...pageTabs)), body))
  }

  /** A postcard, big, with what the visitor wrote. New: it has just come. */
  function showCard(c: Card, fresh: boolean): void {
    const from = speciesById(c.from)
    if (fresh) sound.act("card", 1)
    setSheet(
      "card",
      h(
        "div",
        { class: "sheet-card post-card" },
        fresh ? h("h2", { text: `A postcard from ${from?.name ?? ""}!` }) : h("h2", { text: from?.name ?? "" }),
        picture(288, "post-big", (g) => paintCard(g, 288, 192, c), 192),
        h("p", { class: "post-text", text: c.text }),
        h("div", { class: "move-buttons" }, h("button", { class: "primary", on: () => (fresh ? closeSheet() : showBook(2)) }, h("span", { text: fresh ? "Keep it" : "Back" }))),
      ),
    )
  }

  /** The ladder of big numbers, each a thousand times the last, with the springs' place on it. */
  function sizeLadder(): HTMLElement {
    const s = st()
    const top = Math.max(s.life.earned, s.run.pearls)
    const here = stepOf(top)
    // The round the springs are in: K, M, B, T and the eight words, then the words again with a star more.
    const round = here < 13 ? 0 : Math.floor((here - 5) / 8)
    const first = round === 0 ? 1 : 5 + round * 8
    const steps: number[] = []
    for (let i = first; i < 13 + round * 8; i++) steps.push(i)
    const chips = steps.map((i) =>
      h("span", { class: `size-chip${i === here ? " here" : i < here ? " past" : ""}` }, h("span", { class: "size-word", text: nameAt(i).long.replace(/^(thousand|million|billion|trillion)$/, (w) => nameAt(i).short || w) })),
    )
    const prev = round > 0 ? nameAt(first - 1).long : ""
    return h(
      "div",
      { class: "size-ladder" },
      h("p", { class: "size-line", text: round > 0 ? `Each is 1,000 times the one before. ${nameAt(first).long} is 1,000 ${prev}.` : "Each is 1,000 times the one before." }),
      h("div", { class: "size-chips" }, ...chips),
      h("p", { class: "size-line" }, h("span", { class: "size-here" }, pearlIcon(), h("span", { text: `Most pearls: ${short(top)}` }))),
    )
  }

  // ─── Nests ─────────────────────────────────────────────────────────────────

  const FRIENDS_PER_PAGE = 6
  function showNestPicker(page = 0): void {
    const s = st()
    const room = selected[2] as number
    if (room >= roomCount(s)) return
    seam.see(SEEN_NEST)
    const friends = metSpecies(s)
    const pages = Math.max(1, Math.ceil(friends.length / FRIENDS_PER_PAGE))
    const at = Math.max(0, Math.min(pages - 1, page))
    const cards = friends.slice(at * FRIENDS_PER_PAGE, (at + 1) * FRIENDS_PER_PAGE).map((sp) => {
      const k = friendship(sp, s.book[sp.id] ?? 0)
      const where = s.nests.indexOf(sp.id)
      return h(
        "button",
        {
          class: `friend-card${where === room ? " on" : ""}`,
          label: `${sp.name}: ${sp.perkText}`,
          on: () => {
            setNest(st(), room, sp.id)
            sound.act("press", 0.3)
            closeSheet()
            buildChips()
            buildCard()
            void seam.store(true)
          },
        },
        portrait(sp, true, 44),
        // It would help in a way no nest does yet.
        newHelp(s, sp) ? h("span", { class: "new-help", label: "A new way to help" }) : null,
        h("span", { class: "friend-text" }, h("span", { class: "friend-name", text: sp.name }), h("span", { class: "friend-perk", text: sp.perkText }), hearts(k)),
        picture(28, "perk-pic", (g, sz) => paintPerk(g, sz, sp.perk)),
        where >= 0 && where !== room ? h("span", { class: "friend-at", text: String(where + 1) }) : null,
      )
    })
    const pager =
      pages > 1
        ? h(
            "div",
            { class: "pager" },
            h("button", { class: "page-btn prev", label: "Back a page", disabled: at === 0, on: () => showNestPicker(at - 1) }),
            h("span", { class: "page-num", text: `${at + 1}/${pages}` }),
            h("button", { class: "page-btn next", label: "Next page", disabled: at === pages - 1, on: () => showNestPicker(at + 1) }),
          )
        : null
    setSheet("nest", h("div", { class: "sheet-card wide-card" }, closeX(), h("div", { class: "sheet-head" }, h("h2", { text: `Nest ${room + 1}` }), pager), h("div", { class: "friend-grid" }, ...cards)))
  }

  // ─── Decor ─────────────────────────────────────────────────────────────────

  const decorSwatch = (item: Item, size: number): HTMLCanvasElement =>
    picture(size, "swatch-pic", (g, s) => {
      if (item.shelf === "roof") {
        const r = ROOFS[item.id] ?? (ROOFS["cedar"] as (typeof ROOFS)[string])
        g.fillStyle = r.tile
        g.beginPath()
        g.moveTo(s * 0.05, s * 0.7)
        g.quadraticCurveTo(s * 0.2, s * 0.62, s * 0.25, s * 0.35)
        g.lineTo(s * 0.75, s * 0.35)
        g.quadraticCurveTo(s * 0.8, s * 0.62, s * 0.95, s * 0.7)
        g.closePath()
        g.fill()
        g.fillStyle = r.edge
        g.fillRect(s * 0.15, s * 0.66, s * 0.7, s * 0.08)
        g.fillStyle = r.trim
        g.fillRect(s * 0.28, s * 0.3, s * 0.44, s * 0.07)
        dressRoof(g, r.cut, s * 0.12, s * 0.88, s * 0.34, s * 0.7, s * 0.14, r.edge, r.trim)
      } else if (item.shelf === "lantern") {
        const l = LANTERNS[item.id] ?? (LANTERNS["paper"] as (typeof LANTERNS)[string])
        if (l.kind === "star") starShape(g, s / 2, s / 2, s * 0.3, l.body)
        else {
          g.fillStyle = l.kind === "rainbow" ? "#ff8ab0" : l.body
          g.beginPath()
          g.ellipse(s / 2, s / 2, s * 0.24, s * 0.3, 0, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = "rgba(60,20,10,0.5)"
          g.fillRect(s * 0.36, s * 0.18, s * 0.28, s * 0.06)
          g.fillRect(s * 0.36, s * 0.76, s * 0.28, s * 0.06)
        }
      } else {
        const p = PIPS[item.id] ?? (PIPS["teal"] as (typeof PIPS)[string])
        paintDragon(g, s, { body: p.body, belly: p.belly, wing: p.wing, horn: "#fff6e0", feature: item.id === "galaxy" ? "stars" : "fin", shape: PIP_SHAPE })
      }
    })

  let decorShelf: Shelf = "roof"
  let decorAt = 0
  /** What the page was laid out for: a frame turned lays it out again. */
  let decorPer = 0
  function showDecor(shelf: Shelf = decorShelf, at = shelf === decorShelf ? decorAt : 0): void {
    decorShelf = shelf
    // As many as fit the screen without scrolling; the pager is the grid's last cell.
    const per = decorPerPage(window.innerHeight)
    decorPer = per
    const pages = Math.max(1, Math.ceil(ITEMS.filter((i) => i.shelf === shelf).length / per))
    const on0 = Math.max(0, Math.min(pages - 1, at))
    decorAt = on0
    const balance = arcade.wallet.balance
    const shelfTabs = (["roof", "lantern", "pip"] as const).map((sh) => h("button", { class: `tab${sh === shelf ? " on" : ""}`, on: () => showDecor(sh) }, h("span", { class: "tab-word", text: SHELF_NAMES[sh] })))
    const wearing = seam.wearing(shelf)
    const items = seam.shop(shelf).slice(on0 * per, (on0 + 1) * per).map((entry) => {
      const { item, have, price, action } = entry
      const on = item.id === wearing
      const status = on
        ? h("span", { class: "item-status on", text: "Wearing" })
        : have
          ? h("span", { class: "item-status", text: "Wear" })
          : price !== null
            ? h("span", { class: `item-price${action === "buy" ? "" : " short"}` }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(price) }))
            : null
      const earnLine = !have && item.earn !== null ? h("span", { class: "item-earn" }, h("span", { class: "item-earn-text", text: earnText(item.earn) }), h("span", { class: "goal-bar" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round(nearness(st(), item.earn) * 100)}%` } }))) : null
      return h(
        "button",
        {
          class: `item${on ? " on" : ""}${have ? "" : " locked"}`,
          label: `${item.name}${on ? ", wearing" : have ? "" : `, ${earnText(item.earn)}`}`,
          disabled: action === null && !on,
          on: () => {
            if (action === "wear") {
              seam.wear(shelf, item.id)
              sound.act("press", 0.3)
              still = false
              showDecor(shelf)
            } else if (action === "buy") {
              void seam.buy(shelf, item.id).then((result) => {
                if (result === "bought") sound.act("card", 1)
                if (sheet === "decor") showDecor(shelf)
              })
            }
          },
        },
        decorSwatch(item, 48),
        h("span", { class: "item-name", text: item.name }),
        status,
        earnLine,
      )
    })
    setSheet(
      "decor",
      h(
        "div",
        { class: "sheet-card wide-card" },
        closeX(),
        h(
          "div",
          { class: "sheet-head" },
          h("h2", { text: "Decor" }),
          balance !== null ? h("div", { class: "wallet", label: "Points" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) })) : null,
          h("div", { class: "tabs shelf-tabs" }, ...shelfTabs),
        ),
        h(
          "div",
          { class: "item-grid" },
          ...items,
          pages > 1
            ? h(
                "div",
                { class: "pager book-pager" },
                h("button", { class: "page-btn prev", label: "Back a page", disabled: on0 === 0, on: () => showDecor(shelf, on0 - 1) }),
                h("span", { class: "page-num", text: `${on0 + 1}/${pages}` }),
                h("button", { class: "page-btn next", label: "Next page", disabled: on0 === pages - 1, on: () => showDecor(shelf, on0 + 1) }),
              )
            : null,
        ),
      ),
    )
  }

  // ─── The move to a new mountain ────────────────────────────────────────────

  let charmPick = ""
  function showMove(): void {
    const s = st()
    const next = s.mountain + 1
    const gain = scalesNow(s)
    const art = picture(120, "mountain-pic", (g, sz) => paintMountain(g, sz, sz, mountainLook(next, s.moon)))
    // What the next mountain brings that is new: the nests, then a garden place.
    const brings = next === 1 ? { name: "Nests for friends", icon: picture(18, "keep-pic", (g, sz) => paintNest(g, sz, null)) } : null
    const wingThere = WINGS.findIndex((w) => w.at === next)
    const bringsWing = wingThere >= 0 ? { name: (WINGS[wingThere] as { name: string }).name, icon: picture(18, "keep-pic", (g, sz) => paintWing(g, sz, wingThere)) } : null
    // Past the garden's places, the high mountains bring new kinds of guest.
    const guest = SPECIES.find((sp) => sp.from === next && !sp.rare && sp.pool === undefined && next > 10)
    const bringsGuest = guest ? { name: guest.name, icon: picture(18, "keep-pic", (g, sz) => paintDragon(g, sz, guest, "happy", false)) } : null
    const place = placeAt(next, s.moon)
    const twist = h("p", { class: "move-line twist" }, picture(26, "twist-pic", (g, sz) => paintTwist(g, sz, place.icon)), h("span", { text: place.text }))
    const nextStars = starsUp(next, s.moon)
    const bringsStars = s.moon > 0 && nextStars.length === next - s.moon && nextStars.length > 0 ? { name: "a picture in the stars", icon: picture(18, "keep-pic", (g, sz) => starShape(g, sz / 2, sz / 2, sz * 0.4, "#e8b020")) } : null
    const newThere = brings ?? bringsWing ?? bringsGuest ?? bringsStars
    const newLine = newThere ? h("span", { class: "keep new" }, newThere.icon, h("span", { text: `New: ${newThere.name}` })) : null
    if (!canMove(s)) {
      const need = moveEarned(s.mountain, s.run.toll)
      setSheet(
        "move",
        h(
          "div",
          { class: "sheet-card move-card" },
          closeX(),
          h("h2", { text: `Next: ${nameOf(next)}` }),
          art,
          twist,
          newLine ? h("p", { class: "move-line" }, newLine) : null,
          h("p", { class: "move-line" }, h("span", { text: `Earn ${short(need)} pearls here to move.` })),
          h("span", { class: "goal-bar big" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round(Math.min(1, s.run.earned / need) * 100)}%` } })),
          h("p", { class: "move-line small held-line" }, h("span", { text: `${short(s.run.earned)} / ${short(need)}` }), s.scales > 0 ? h("span", { class: "held", label: "Golden scales you have" }, picture(18, "keep-pic", paintScale), h("span", { text: short(s.scales) })) : null),
        ),
      )
      return
    }
    const choices = moveChoices(s)
    if (!choices.some((c) => c.id === charmPick)) charmPick = choices[0]?.id ?? ""
    const charmCards = choices.map((c) =>
      h(
        "button",
        {
          class: `charm${c.id === charmPick ? " on" : ""}`,
          label: `${c.name}: ${c.text}`,
          on: () => {
            charmPick = c.id
            showMove()
          },
        },
        picture(40, "charm-pic", (g, sz) => paintCharm(g, sz, c.id)),
        h("span", { class: "charm-words" }, h("span", { class: "charm-name", text: c.name }), h("span", { class: "charm-text", text: c.text })),
        (s.charms[c.id] ?? 0) > 0 ? h("span", { class: "charm-have", text: `×${(s.charms[c.id] ?? 0) + 1}` }) : null,
      ),
    )
    const after = Math.round((s.scales + gain) * SCALE_BONUS * 100)
    setSheet(
      "move",
      h(
        "div",
        { class: "sheet-card move-card" },
        closeX(),
        h("h2", { text: `Move to ${nameOf(next)}?` }),
        h(
          "div",
          { class: "move-cols" },
          h(
            "div",
            { class: "move-left" },
            h("div", { class: "move-top" }, art, h("div", { class: "move-gain" }, h("span", { class: "move-gain-row" }, picture(40, "scale-pic big", paintScale), h("span", { class: "move-gain-num", text: `+${short(gain)}` })), h("span", { class: "move-gain-text", text: after < 100 ? `Dragons pay +${after}%` : `Dragons pay ×${times(1 + after / 100)}` }))),
            h("div", { class: "move-keep" }, h("span", { class: "keep" }, h("span", { class: "check on" }), h("span", { text: "Keep friends, book, decor" })), h("span", { class: "keep" }, h("span", { class: "again-icon" }), h("span", { text: "Build again, one otter comes too" })), newLine),
            twist,
            h("div", { class: "move-buttons" }, h("button", { class: "secondary", on: () => closeSheet() }, h("span", { text: "Stay" })), h("button", { class: "primary", on: () => doMove() }, h("span", { text: "Move!" }))),
          ),
          charmCards.length > 0 ? h("div", { class: "charms" }, ...charmCards) : null,
        ),
      ),
    )
  }

  /** A multiplier a child can say: ×2.5, ×21.6, ×340. */
  const times = (x: number): string => (x < 100 ? String(Math.floor(x * 10) / 10) : short(x))

  function doMove(): void {
    if (!seam.move(charmPick)) return
    closeSheet()
    sound.act("move", 1)
    if (!calm()) {
      coverEl.hidden = false
      coverEl.classList.remove("go")
      void coverEl.offsetWidth
      coverEl.classList.add("go")
      setTimeout(() => {
        coverEl.hidden = true
      }, 1200)
    }
    scene.particles.clear()
    area = 0
    selected.fill(0)
    scene.setArea(0, true)
    resetScene()
    rt = rates(st())
    advice = advise(st())
    buildChips()
    buildCard()
    layout()
    toast(`Welcome to ${nameOf(st().mountain)}!`, "big")
    const stars = starsUp(st().mountain, st().moon)
    const hung = stars[stars.length - 1]
    if (hung && stars.length === st().mountain - st().moon) toast(`New stars tonight: ${hung.name}`, "big")
    if (st().mountain >= SLEEPER_AT && !awake(st())) toast("Something big is on the ridge...", "big")
  }

  /** A fresh scene for a new place (a move, or a save loaded). */
  function resetScene(): void {
    const old = scene.rect
    scene.reset()
    scene.setRect(old, scene.full, dpr)
    scene.fill(st())
  }

  // ─── Welcome back ──────────────────────────────────────────────────────────

  let hello = ""
  function showWelcome(): void {
    const away = seam.away
    if (!away) return
    hello ||= say("hello")
    const num = h("span", { class: "away-num", text: calm() ? short(away.pearls) : "0" })
    const offer = seam.boostOffered
      ? markOffer(h("button", { class: "secondary boost", on: () => void takeBoost() }, h("span", { class: "star-icon" }), h("span", { text: "Double them" })))
      : null
    setSheet(
      "welcome",
      h(
        "div",
        { class: "sheet-card welcome-card" },
        h("h2", { text: hello }),
        picture(120, "away-pic", (g, s) => paintAway(g, s, false, pipLook())),
        h("p", { class: "away-line", text: `Your otters washed ${short(away.dragons)} dragons` }),
        h("div", { class: "away-pearls" }, pearlIcon("pearl big"), num),
        h(
          "div",
          { class: "move-buttons" },
          h(
            "button",
            {
              class: "primary",
              on: () => {
                const got = seam.collectAway(1)
                closeSheet()
                if (got > 0) {
                  toast(`+${short(got)}`, "pearls")
                  sound.act("card", 0.6)
                }
              },
            },
            h("span", { text: "Collect" }),
          ),
          offer,
        ),
      ),
      false,
    )
    if (!calm()) {
      const start = performance.now()
      const target = away.pearls
      const grow = () => {
        if (sheet !== "welcome") return
        const k = Math.min(1, (performance.now() - start) / 900)
        num.textContent = short(target * (1 - (1 - k) ** 3))
        if (k < 1) requestAnimationFrame(grow)
      }
      requestAnimationFrame(grow)
    }
  }

  async function takeBoost(): Promise<void> {
    sheetEl.inert = true
    asking = true
    tellScore()
    const answer = await seam.ask("boost").finally(() => {
      asking = false
      sheetEl.inert = false
    })
    if (arcade.over) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      // Nothing happened: back to the card, every choice on it one that works.
      showWelcome()
      return
    }
    showMoment(answer)
  }

  // ─── The crate ─────────────────────────────────────────────────────────────

  function showCrate(): void {
    if (!seam.crateOffered) return
    seam.see(SEEN_CRATE)
    setSheet(
      "crate",
      h(
        "div",
        { class: "sheet-card crate-card" },
        closeX(),
        h("h2", { text: "A crate!" }),
        picture(110, "crate-pic", (g, s) => paintCrate(g, s, "waiting")),
        h(
          "div",
          { class: "move-buttons" },
          h("button", { class: "primary", on: () => closeSheet() }, h("span", { text: "Later" })),
          markOffer(h("button", { class: "secondary open", on: () => void takeCrate() }, h("span", { class: "star-icon" }), h("span", { text: "Open it" })), "Open the crate"),
        ),
      ),
    )
  }

  async function takeCrate(): Promise<void> {
    sheetEl.inert = true
    asking = true
    tellScore()
    const answer = await seam.ask("chest").finally(() => {
      asking = false
      sheetEl.inert = false
    })
    if (arcade.over) return
    if (!answer || answer.outcome === "declined") {
      if (seam.crateOffered) showCrate()
      else closeSheet()
      return
    }
    if (answer.outcome === "unavailable") {
      closeSheet()
      return
    }
    showMoment(answer)
  }

  /** What a problem's answer meant, in the springs: a moment, then on. A tap ends it. */
  function showMoment(answer: OfferAnswer): void {
    const good = answer.outcome === "correct"
    sound.act(good ? "right" : "wrong", 0.8)
    const word =
      answer.kind === "chest" ? (good ? `+${short(answer.pearls)}` : say("shut")) : good ? "Doubled!" : "Collected!"
    const art =
      answer.kind === "chest"
        ? picture(110, "moment-art", (g, s) => paintCrate(g, s, good ? "open" : "asleep"))
        : picture(110, "moment-art", (g, s) => paintAway(g, s, good, pipLook()))
    if (answer.kind === "chest" && good) scene.crateOpened(answer.pearls)
    let done = false
    const go = () => {
      if (done) return
      done = true
      clearInterval(timer)
      if (sheet === "moment" && screen === "play") closeSheet()
    }
    const card = h(
      "button",
      { class: `moment-card ${good ? "good" : "soft"}`, label: word, on: go },
      art,
      h("span", { class: "moment-word" }, good && answer.pearls > 0 && answer.kind === "chest" ? pearlIcon("pearl big") : null, h("span", { text: word })),
      answer.kind === "boost" ? h("span", { class: "moment-sub" }, pearlIcon(), h("span", { text: `+${short(seam.awayTaken)}` })) : null,
      answer.kind === "chest" && !good ? h("span", { class: "moment-sub soft", text: "The crate stays shut" }) : null,
      answer.seconds > 0 ? h("span", { class: "more-time" }, h("span", { class: "clock-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: `+${clockText(answer.seconds)}` })) : null,
    )
    moment = good ? "right" : "wrong"
    setSheet("moment", card, false)
    let shown = 0
    const length = MOMENT_MS + (answer.seconds > 0 ? 400 : 0)
    const timer = setInterval(() => {
      if (arcade.paused) return
      shown += 100
      if (shown >= length) go()
    }, 100)
  }

  const clockText = (seconds: number) => {
    const s = Math.round(seconds)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
  }

  // ─── The end ───────────────────────────────────────────────────────────────

  function showEnd(): void {
    screen = "end"
    closeSheet()
    hudEl.hidden = true
    panelEl.hidden = true
    titleEl.hidden = true
    rushBadge.hidden = true
    toastEl.replaceChildren()
    const v = seam.visit
    const s = st()
    const news = [...new Set(newThings)].slice(-4).map((key) => {
      const [kind, a = "", b = ""] = key.split(":")
      if (kind === "dragon") {
        const sp = speciesById(a)
        return sp ? portrait(sp, true, 56) : null
      }
      if (kind === "card") {
        const c = CARDS.find((x) => x.id === a)
        return c ? picture(56, "end-pic", (g, sz) => paintCard(g, sz, sz, c)) : null
      }
      const item = ITEMS.find((i) => i.shelf === a && i.id === b)
      return item ? decorSwatch(item, 56) : null
    })
    setSheet(
      "moment",
      h(
        "div",
        { class: "sheet-card end-card" },
        h("h2", { text: say("rest") }),
        picture(110, "away-pic", (g, sz) => paintAway(g, sz, v.dragons > 200, pipLook())),
        h(
          "div",
          { class: "end-stats" },
          h("span", { class: "end-stat" }, h("span", { class: "end-num", text: short(v.dragons) }), h("span", { class: "end-word", text: "dragons washed" })),
          v.bought > 0 ? h("span", { class: "end-stat" }, h("span", { class: "end-num", text: short(v.bought) }), h("span", { class: "end-word", text: "things built" })) : null,
        ),
        news.length > 0 ? h("div", { class: "end-news" }, h("span", { class: "end-word", text: "New today" }), h("span", { class: "end-pics" }, ...news)) : null,
        h("p", { class: "away-line", text: `${nameOf(s.mountain)} is in good paws` }),
      ),
      false,
    )
    sheet = "moment"
    still = false
    draw()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  canvas.tabIndex = 0
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    if (arcade.over || arcade.paused) return
    cursor = null
    if (screen === "title") {
      openSprings()
      return
    }
    if (screen !== "play" || sheet !== null) return
    const r = canvas.getBoundingClientRect()
    onSceneTap(event.clientX - r.left, event.clientY - r.top)
  })
  titleEl.addEventListener("pointerdown", (event) => {
    if (event.target instanceof HTMLButtonElement) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    openSprings()
  })

  /** The arrow keys move a ring between the things in the scene, nearest first that way. */
  function point(dx: number, dy: number): void {
    const all = scene.targets()
    if (all.length === 0) return
    const c = cursor
    const from = c ? all.find((t) => sameHit(t.hit, c)) : undefined
    if (!from) {
      cursor = (all[0] as (typeof all)[number]).hit
      return
    }
    let best: (typeof all)[number] | null = null
    let near = Number.POSITIVE_INFINITY
    for (const t of all) {
      const along = (t.x - from.x) * dx + (t.y - from.y) * dy
      if (t === from || along <= 4) continue
      const off = Math.abs((t.x - from.x) * dy) + Math.abs((t.y - from.y) * dx)
      if (along + off * 1.6 < near) {
        near = along + off * 1.6
        best = t
      }
    }
    if (best) cursor = best.hit
  }

  const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

  // Before anything hears a key: a held Space or Enter is one press, for the scene and for buttons.
  window.addEventListener(
    "keydown",
    (event) => {
      if (keys.press(event.key, event.repeat)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )
  window.addEventListener("keyup", (event) => keys.lift(event.key), true)
  window.addEventListener("blur", (event) => {
    if (event.target === window) keys.clear()
  })

  window.addEventListener("keydown", (event) => {
    if (arcade.over) return
    const arrow = ARROWS[event.key]
    if (arrow && screen === "play" && sheet === null) {
      event.preventDefault()
      canvas.focus({ preventScroll: true })
      point(arrow[0], arrow[1])
      return
    }
    if (event.key === "Escape") {
      if (sheet !== null && sheetEl.dataset["dismiss"] === "1") closeSheet()
      return
    }
    const onButton = event.target instanceof HTMLButtonElement
    if ((event.key === " " || event.key === "Enter") && !onButton) {
      if (screen === "title") {
        event.preventDefault()
        openSprings()
      } else if (screen === "play" && sheet === null) {
        event.preventDefault()
        const c = cursor
        const at = c ? scene.targets().find((t) => sameHit(t.hit, c)) : undefined
        if (at) actOn(at.hit, at.x, at.y)
        else if (area === 0) {
          const p = scene.stationPos(selected[0] as number)
          splash(p.x, p.y - scene.stationSize * 0.3, selected[0] as number)
        } else point(1, 0)
      }
      return
    }
    if (screen === "play" && sheet === null && /^[1-5]$/.test(event.key)) {
      const i = Number(event.key) - 1
      if (area === 0 && chipsEl.querySelector(`[data-i="${i}"]`)) select(i)
    }
  })

  // ─── Settings and host events ──────────────────────────────────────────────

  function applySettings(): void {
    const el = document.documentElement
    el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    el.setAttribute("data-scheme", arcade.settings.scheme)
  }

  arcade.on("settings", () => {
    applySettings()
    resize()
  })
  arcade.on("wallet", () => {
    if (sheet === "decor") showDecor()
  })
  arcade.on("owned", () => {
    if (sheet === "decor") showDecor()
    still = false
  })
  arcade.on("problems", () => {
    if (sheet === "welcome") showWelcome()
    if (sheet === "crate" && !seam.crateOffered) closeSheet()
  })
  arcade.on("clock", (clock) => {
    if (!clock.grace || screen !== "play") return
    // In the grace nothing can be asked: no card keeps an offer that would do nothing.
    if (sheet === "crate") closeSheet()
    else if (sheet === "welcome") showWelcome()
  })
  // Held, looked away from or closed: there may be no later, so what has come so far is kept now.
  const keepNow = () => void (screen === "play" && !arcade.over && seam.store(true))
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && keepNow())
  window.addEventListener("pagehide", keepNow)
  arcade.on("pause", () => {
    keepNow()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    seam.timeUp()
    showEnd()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()

  if (stress) {
    stressState(st())
    screen = "title"
    openSprings()
    scene.fill(st())
    return
  }
  showTitle()
  if (showing0()) scene.fill(demo)
  readyAt = performance.now()

  void (async () => {
    const had = await seam.load()
    ready = true
    if (had) {
      resetScene()
      scene.setArea(0, true)
      rt = rates(st())
      if (screen === "title") showTitle()
      else {
        resetEarned()
        buildChips()
        buildCard()
        layout()
        if (seam.away) openSheet("welcome")
      }
    }
  })().catch((error: unknown) => console.error("[sparkscale] could not load the save", error))
  void ready
  void readyAt

  // ─── Debug hooks, for the layout tool and the screenshots ──────────────────

  ;(window as unknown as { sparkscale?: unknown }).sparkscale = {
    state: () => st(),
    seam,
    open: () => openSprings(),
    sheet: (kind: Exclude<Sheet, null>) => openSheet(kind),
    close: () => closeSheet(),
    area: (i: number) => setArea(i),
    select: (i: number) => select(i),
    buy: (id: BuyId) => purchase(id),
    price: (id: BuyId) => priceOf(st(), id),
    cursor: () => (cursor ? cursor.kind + ("index" in cursor ? cursor.index : "") : "none"),
    point: (kind: Hit["kind"]) => {
      cursor = scene.targets().find((t) => t.hit.kind === kind)?.hit ?? null
      canvas.focus({ preventScroll: true })
    },
    where: (kind: Hit["kind"]) => {
      const at = scene.targets().find((t) => t.hit.kind === kind)
      return at ? { x: at.x, y: at.y } : null
    },
    card: (id: string) => {
      const c = CARDS.find((x) => x.id === id)
      if (c) showCard(c, true)
    },
    refresh: () => {
      rt = rates(st())
      advice = advise(st())
      resetScene()
      buildChips()
      buildCard()
      layout()
    },
    moment: (answer: OfferAnswer) => showMoment(answer),
    away: (hours: number) => {
      seam.away = awayEarnings(st(), Date.now() - hours * 3_600_000, Date.now())
      openSheet("welcome")
    },
    end: () => showEnd(),
    /** What the layout tool measures in the scene, which is drawn, not laid out. */
    drawn: () => scene.drawn(),
    silhouettes: () => silhouettes(),
    /** `n` splashes on the first dragon found at a station, and how each was taken; none if there is no dragon yet. */
    splashes: (n: number) => {
      const at = [0, 1, 2, 3, 4].find((i) => scene.washTap(i))
      return at === undefined ? [] : Array.from({ length: n }, () => (scene.washTap(at) ? scene.lastReaction : null))
    },
    /** A new child's springs, nothing earned: the decor's cells are at their tallest. */
    fresh: () => {
      seam.save.state = newState(5)
      seam.save.own = []
      resetScene()
    },
  }
}

/** The fullest scene there is: late game, every station busy, a rush on, nests full. */
export function stressState(s: State): void {
  s.mountain = 7
  s.scales = 900
  s.charms = { soap: 3, paws: 3, rocks: 2, nest: 2 }
  s.run.lv = [320, 260, 210, 160, 120]
  s.run.ot = [72, 70, 68, 66, 64]
  s.run.bought = [...s.run.ot]
  s.run.gl = [120, 90, 60]
  s.run.gf = [0.5, 0.3, 0.8]
  // Enough for the next of everything, so every button is lit.
  s.run.pearls = 3 * Math.max(...[0, 1, 2, 3, 4].flatMap((i) => [priceOf(s, { kind: "level", station: i }) ?? 0, priceOf(s, { kind: "otter", station: i }) ?? 0]))
  s.run.earned = s.run.pearls * 10
  s.run.rush = 30
  for (const sp of SPECIES) s.book[sp.id] = 400
  s.nests = ["golden", "moss", "frost", "cloud", "rainbow", "crystal", "storm", "night", "prince"].slice(0, roomCount(s))
  s.visitor = { species: "thunder" }
  s.life.dragons = 2e9
  // The garden found so far, grown; a festival night on; kinds sparkling, with their statues.
  s.run.wl = WINGS.map((w, i) => (found(w, s.mountain) ? 60 - i * 5 : 0))
  s.festival = 14
  s.fireworks = 8
  for (const sp of SPECIES.slice(0, 6)) s.book[sp.id] = sparkleAt(sp)
  void CHARMS
}
