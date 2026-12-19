// Sparkscale Springs: the screens, and the kit's events wired to them.
//
// The title → the springs (the scene, the pearls and goals on top, the
// station panel below or beside) → the end card when time is up. Sheets open
// over the springs: goals, the Dragon Book, decor, a nest's friend, the move
// to a new mountain, the welcome back, a crate's offer and a problem's
// moment. The model is in ../model, the save and offers in seam.ts.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Advice, advise } from "../model/advisor.ts"
import { friendship, SPECIES, type Species, speciesById } from "../model/dragons.ts"
import {
  CHARMS,
  earnedForScales,
  GEYSERS,
  geyserLump,
  geyserPeriod,
  MOVE_MIN_SCALES,
  mountainLook,
  mountainName,
  nextLevelMilestone,
  SCALE_BONUS,
  STATIONS,
} from "../model/economy.ts"
import { goalProgress, goalText } from "../model/goals.ts"
import { duration, short } from "../model/numbers.ts"
import {
  awayEarnings,
  type BuyId,
  buy,
  buyKey,
  canMove,
  greet,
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
  type State,
  type TickEvent,
  tick,
} from "../model/state.ts"
import { earned, earnText, ITEMS, type Item, nearness, type Shelf } from "../model/wardrobe.ts"
import type { DragonLook } from "./dragon.ts"
import { type Hit, Scene, type SceneInput, type Target } from "./scene.ts"
import { type OfferAnswer, Seam } from "./seam.ts"
import { Sound } from "./sound.ts"
import { LANTERNS, PIPS, ROOFS } from "./theme.ts"
import {
  h,
  paintAway,
  paintCrate,
  paintDragon,
  paintGeyser,
  paintMountain,
  paintNest,
  paintScale,
  paintStation,
  pearlIcon,
  picture,
  setText,
  starShape,
  toggle,
} from "./ui.ts"

type Screen = "title" | "play" | "end"
type Sheet = "goals" | "book" | "decor" | "move" | "nest" | "welcome" | "crate" | "moment" | null

/** Things shown once, as bits of the save's `seen`. */
const SEEN_OTTER = 1
const SEEN_VISITOR = 2
const SEEN_CRATE = 4
const SEEN_GEYSER = 8
const SEEN_NEST = 16

/** How long a problem's answer shows before play goes on (a tap ends it). */
const MOMENT_MS = 1400

const AREAS = ["Baths", "Geysers", "Nests"] as const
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

  const sound = new Sound(
    () => arcade.audio(),
    () => arcade.settings.sound,
  )
  const seam = new Seam(arcade)
  const scene = new Scene()
  scene.onLeave = () => sound.chime()
  const stress = arcade.settings.stress
  const calm = () => arcade.settings.reducedMotion
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const st = (): State => seam.state

  let screen: Screen = "title"
  let sheet: Sheet = null
  let area = 0
  const selected = [0, 0, 0]
  let wide = false
  let dpr = 1
  let pendingTaps = 0
  const pendingGeyser = [0, 0, 0]
  let rt: Rates = rates(st())
  let advice: Advice[] = []
  let adviceAt = 0
  let ready = false
  let readyAt = 0
  let earnedItems = new Set<string>()
  let lastSplashSound = 0

  const look = () => mountainLook(st().mountain)
  const pipLook = (): DragonLook => {
    const p = PIPS[seam.wearing("pip")] ?? (PIPS["teal"] as (typeof PIPS)[string])
    return { body: p.body, belly: p.belly, wing: p.wing, horn: "#fff6e0", feature: seam.wearing("pip") === "galaxy" ? "stars" : "fin" }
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
    rushBadge.style.top = `${Math.round(rect.y + 6)}px`
    rushBadge.style.right = `${Math.round(w - rect.x - rect.w + 8)}px`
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
    const top = advice[0]
    if (top && top.price <= s.run.pearls && teach === null) arrow = top.id.kind === "geyser" ? { area: 1, index: top.id.geyser } : { area: 0, index: top.id.station }
    if (arrow && arrow.area === 1 && (s.run.gl[arrow.index] as number) <= 0) arrow = null
    if (arrow && arrow.area === 0 && top?.id.kind === "open") arrow = { area: 0, index: arrow.index }
    return { arrow, teach }
  }

  const sceneInput = (): SceneInput => {
    const s = st()
    const t = target()
    return {
      state: s,
      rates: rt,
      look: look(),
      roof: seam.wearing("roof"),
      lantern: seam.wearing("lantern"),
      pip: seam.wearing("pip"),
      rooms: roomCount(s),
      crate: seam.crateOffered && screen === "play",
      arrow: t.arrow,
      teach: t.teach,
      selected: screen === "play" ? { area, index: selected[area] as number } : null,
      calm: calm(),
    }
  }

  function draw(): void {
    if (still) return
    scene.draw(ctx, sceneInput())
    if (screen === "end") still = true
  }

  // ─── Toasts ────────────────────────────────────────────────────────────────

  const toast = (text: string, kind = "") => {
    if (stress) return
    const el = h("div", { class: `toast ${kind}` }, kind === "pearls" ? pearlIcon() : null, h("span", { text }))
    toastEl.append(el)
    while (toastEl.children.length > 3) toastEl.firstElementChild?.remove()
    let shown = 0
    const timer = setInterval(() => {
      if (arcade.paused) return
      shown += 100
      if (shown >= 2400) {
        clearInterval(timer)
        el.remove()
      }
    }, 100)
  }

  // ─── The HUD: pearls, the goal, the move ───────────────────────────────────

  const purseNum = h("span", { class: "purse-num" })
  const purseRate = h("span", { class: "purse-rate" })
  const purse = h("div", { class: "purse", label: "Pearls" }, pearlIcon("pearl big"), h("span", { class: "purse-text" }, purseNum, purseRate))
  const rushFill = h("span", { class: "rush-fill" })
  const rushBadge = h("div", { class: "rush", attrs: { hidden: "" } }, h("span", { class: "rush-word", text: "Rush ×2" }), h("span", { class: "rush-bar" }, rushFill))
  const bookBtn = h("button", { class: "round-btn", label: "Dragon Book", on: () => openSheet("book") }, h("span", { class: "icon book-icon" }))
  const decorDot = h("span", { class: "dot", attrs: { hidden: "" } })
  const decorBtn = h("button", { class: "round-btn", label: "Decor", on: () => openSheet("decor") }, h("span", { class: "icon roof-icon" }), decorDot)
  const goalText1 = h("span", { class: "goal-text" })
  const goalCount = h("span", { class: "goal-count" })
  const goalFill = h("span", { class: "goal-fill" })
  const goalBtn = h(
    "button",
    { class: "goal-ribbon", label: "Goals", on: () => openSheet("goals") },
    h("span", { class: "icon flag-icon" }),
    h("span", { class: "goal-body" }, h("span", { class: "goal-line" }, goalText1, goalCount), h("span", { class: "goal-bar" }, goalFill)),
  )
  const moveScales = h("span", { class: "move-num" })
  const moveFill = h("span", { class: "move-fill" })
  const moveBtn = h(
    "button",
    { class: "move-bar", label: "New mountain", on: () => openSheet("move") },
    picture(22, "scale-pic", paintScale),
    h("span", { class: "move-body" }, moveScales, h("span", { class: "move-track" }, moveFill)),
  )
  /** The goal and the move: under the pearls on a tall screen, at the foot of the panel on a wide one. */
  const goalsRow = h("div", { class: "hud-row goals-row" }, goalBtn, moveBtn)
  hudEl.append(h("div", { class: "hud-row" }, purse, h("div", { class: "hud-meta" }, bookBtn, decorBtn)), goalsRow)
  // The rush shows in the springs' top corner, over the scene.
  root.insertBefore(rushBadge, toastEl)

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
    if (item) return { text: earnText(item.earn), have: nearness(seam.save, item.earn), need: 1, count: "" }
    return { text: "Move to a new mountain", have: Math.min(1, s.run.earned / earnedForScales(MOVE_MIN_SCALES)), need: 1, count: "" }
  }

  const nextItem = (): Item | null => {
    let best: Item | null = null
    let near = -1
    for (const item of ITEMS) {
      if (item.earn === null || seam.has(item)) continue
      const n = nearness(seam.save, item.earn)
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
    setText(purseNum, short(s.run.pearls))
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
    setText(goalCount, g.count)
    goalFill.style.width = `${Math.round(Math.min(1, g.have / Math.max(1e-9, g.need)) * 100)}%`
    // The move: scales it would bring, or how near the first three are.
    const gain = scalesNow(s)
    setText(moveScales, canMove(s) ? `+${short(gain)}` : `${short(s.scales)}`)
    moveFill.style.width = `${Math.round(Math.min(1, s.run.earned / earnedForScales(Math.max(MOVE_MIN_SCALES, gain + 1))) * 100)}%`
    toggle(moveBtn, "ready", moveIsReady)
  }

  // ─── The panel: the area's stations and what they cost ─────────────────────

  type BuyRef = { el: HTMLButtonElement; price: HTMLElement; gain: HTMLElement; fill: HTMLElement; id: () => BuyId; label: HTMLElement; word: () => string }
  let buys: BuyRef[] = []
  let cardUpdate: () => void = () => {}
  let cardKey = ""

  const tabs = AREAS.map((name, i) =>
    h("button", { class: "tab", label: name, on: () => setArea(i) }, h("span", { class: "tab-word", text: name }), h("span", { class: "dot", attrs: { hidden: "" } })),
  )
  const tabsEl = h("div", { class: "tabs" }, ...tabs)
  const chipsEl = h("div", { class: "chips" })
  const cardEl = h("div", { class: "card" })
  panelEl.append(tabsEl, chipsEl, cardEl)

  const areaOpen = (i: number): boolean => {
    const s = st()
    if (i === 0) return true
    if (i === 1) return (s.run.gl[0] as number) > 0 || s.run.earned >= (GEYSERS[0] as { open: number }).open * 0.25 || s.mountain > 0
    return roomCount(s) > 0
  }

  function setArea(i: number): void {
    if (!areaOpen(i)) return
    area = i
    scene.setArea(i, calm())
    if (i === 1) seam.see(SEEN_GEYSER)
    if (i === 2) seam.see(SEEN_NEST)
    buildChips()
    buildCard()
  }

  function select(i: number): void {
    selected[area] = i
    buildCard()
    updatePanel()
  }

  /** A buy button: tap buys one; holding buys again and again, faster. */
  function buyButton(word: () => string, id: () => BuyId, cls = ""): BuyRef {
    const label = h("span", { class: "buy-word" })
    const gain = h("span", { class: "buy-gain" })
    const price = h("span", { class: "buy-price-num" })
    const fill = h("span", { class: "buy-fill" })
    const el = h("button", { class: `buy ${cls}` }, fill, h("span", { class: "buy-text" }, label), h("span", { class: "buy-price" }, pearlIcon(), price, gain))
    let timer = 0
    let held = false
    let delay = 380
    const stop = () => {
      held = false
      clearTimeout(timer)
    }
    const repeat = () => {
      if (!held) return
      if (!purchase(id())) {
        stop()
        return
      }
      delay = Math.max(60, delay * 0.8)
      timer = window.setTimeout(repeat, delay)
    }
    let fromPointer = false
    el.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return
      fromPointer = true
      held = true
      delay = 380
      purchase(id())
      timer = window.setTimeout(repeat, 420)
    })
    for (const ev of ["pointerup", "pointercancel", "pointerleave"] as const) el.addEventListener(ev, stop)
    el.addEventListener("click", (event) => {
      event.stopPropagation()
      // A tap already bought on pointerdown; a click from a key buys here.
      if (fromPointer) {
        fromPointer = false
        return
      }
      purchase(id())
    })
    const ref = { el, price, gain, fill, id, label, word }
    return ref
  }

  function updateBuy(b: BuyRef): void {
    const s = st()
    const id = b.id()
    const price = priceOf(s, id)
    setText(b.label, b.word())
    if (price === null) {
      if (!b.el.hidden) b.el.hidden = true
      return
    }
    if (b.el.hidden) b.el.hidden = false
    const can = s.run.pearls >= price
    setText(b.price, short(price))
    toggle(b.el, "can", can)
    b.el.setAttribute("aria-disabled", can ? "false" : "true")
    b.fill.style.width = `${Math.round(Math.min(1, s.run.pearls / price) * 100)}%`
    const a = advice.find((x) => buyKey(x.id) === buyKey(id))
    setText(b.gain, a && a.gain > 0 ? `+${short(a.gain, true)}/s` : "")
    const top = advice[0]
    toggle(b.el, "best", can && top !== undefined && buyKey(top.id) === buyKey(id))
    // The first otter, until it is hired: a finger on the button.
    toggle(b.el, "teach", can && id.kind === "otter" && !seam.seen(SEEN_OTTER))
  }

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
    } else {
      const rooms = roomCount(s)
      for (let i = 0; i < rooms; i++) {
        const sp = speciesById(s.nests[i] ?? "")
        chips.push(h("button", { class: "chip", label: sp ? `Nest ${i + 1}: ${sp.name}` : `Nest ${i + 1}`, on: () => select(i), attrs: { "data-i": String(i) } }, picture(30, "chip-pic", (g, sz) => paintNest(g, sz, sp))))
      }
    }
    chipsEl.replaceChildren(...chips)
    const count = chips.length
    if ((selected[area] as number) >= count + (area === 0 ? 0 : 0)) selected[area] = Math.max(0, count - 1)
    updateChips()
  }

  function updateChips(): void {
    const s = st()
    const top = advice[0]
    for (const el of chipsEl.children) {
      const i = Number((el as HTMLElement).dataset["i"])
      toggle(el, "on", i === selected[area])
      let best = false
      if (top && top.price <= s.run.pearls) {
        if (area === 0 && top.id.kind !== "geyser" && top.id.station === i) best = true
        if (area === 1 && top.id.kind === "geyser" && top.id.geyser === i) best = true
      }
      toggle(el, "best", best)
      const num = el.querySelector(".chip-num")
      if (num && area === 0 && (s.run.lv[i] as number) > 0) setText(num as HTMLElement, String(s.run.lv[i]))
      if (num && area === 1 && (s.run.gl[i] as number) > 0) setText(num as HTMLElement, String(s.run.gl[i]))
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
          () => "Hire otter",
          () => ({ kind: "otter", station: i }),
          "otter-buy",
        )
        buys.push(lvl, otter)
        const lvText = h("span", { class: "card-lv" })
        cardEl.replaceChildren(h("div", { class: "card-head" }, name, lvText), h("div", { class: "card-row" }, info, wait), h("div", { class: "card-buys" }, lvl.el, otter.el))
        cardUpdate = () => {
          const s2 = st()
          const lv = s2.run.lv[i] as number
          const ot = s2.run.ot[i] as number
          setText(lvText, `Lv ${lv}`)
          const next = nextLevelMilestone(lv)
          setText(info, `${ot} ${ot === 1 ? "otter" : "otters"} · ×2 at Lv ${next}`)
          const waiting = rt.slowest === i && s2.run.lv.filter((x) => x > 0).length > 1
          if (wait.hidden === waiting) wait.hidden = !waiting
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
        const period = geyserPeriod(def, shown) / rt.mults.geyserSpeed
        const lump = geyserLump(def, shown) * rt.mults.geyserLump * rt.mults.all
        setText(info, `Every ${duration(period)}: +${short(lump)} & a rush`)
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
          h("div", { class: "card-row" }, h("span", { class: "card-info", text: sp.perkText })),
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
      const top = advice[0]
      if (i !== area && top && top.price <= s.run.pearls) flag = i === 1 ? top.id.kind === "geyser" : i === 0 ? top.id.kind !== "geyser" : false
      if (i === 1 && !seam.seen(SEEN_GEYSER) && open) flag = true
      if (i === 2 && !seam.seen(SEEN_NEST) && open) flag = true
      if (dot.hidden === flag) dot.hidden = !flag
    })
    const showTabs = openCount > 1
    if (tabsEl.hidden === showTabs) {
      tabsEl.hidden = !showTabs
      layout()
    }
    // The card follows what can be bought: rebuild when a station opens.
    const i = selected[area] as number
    const key = area === 0 ? `0:${i}:${(s.run.lv[i] as number) > 0}` : area === 1 ? `1:${i}:${(s.run.gl[i] as number) > 0}` : `2:${i}:${s.nests[i] ?? ""}`
    if (key !== cardKey) {
      buildChips()
      buildCard()
      return
    }
    for (const b of buys) updateBuy(b)
    cardUpdate()
    updateChips()
  }

  // ─── Buying ────────────────────────────────────────────────────────────────

  function purchase(id: BuyId): boolean {
    if (screen !== "play" || sheet !== null || arcade.over || arcade.paused) return false
    const s = st()
    const wasOpen = id.kind === "open" || (id.kind === "geyser" && (s.run.gl[id.geyser] as number) <= 0)
    if (!buy(s, id)) return false
    seam.visit.bought += 1
    rt = rates(s)
    advice = advise(s)
    adviceAt = performance.now()
    if (id.kind === "geyser") scene.bought("geyser", id.geyser)
    else scene.bought(id.kind, id.station)
    if (id.kind === "otter") seam.see(SEEN_OTTER)
    if (wasOpen) {
      sound.open()
      const name = id.kind === "geyser" ? (GEYSERS[id.geyser] as { name: string }).name : (STATIONS[id.station] as { name: string }).name
      toast(`${name} is open!`, "big")
      buildChips()
      void seam.store(true)
    } else sound.buy(Math.min(4, Math.floor(Math.log10(Math.max(1, priceOf(s, id) ?? 1)) / 3)))
    updatePanel()
    return true
  }

  // ─── Taps on the scene ─────────────────────────────────────────────────────

  function onSceneTap(x: number, y: number): void {
    const s = st()
    const hit: Hit = scene.hit(x, y)
    switch (hit.kind) {
      case "visitor":
        greetVisitor()
        return
      case "crate":
        if (seam.crateOffered) openSheet("crate")
        return
      case "pip":
        scene.cheerPip()
        sound.pop()
        return
      case "station":
        if (area === 0 && selected[0] !== hit.index) select(hit.index)
        splash(x, y)
        return
      case "geyser":
        if (selected[1] !== hit.index) select(hit.index)
        if ((s.run.gl[hit.index] as number) > 0) {
          pendingGeyser[hit.index] = (pendingGeyser[hit.index] as number) + 1
          scene.splash(x, y)
          sound.pop()
        }
        return
      case "nest":
        if (selected[2] !== hit.index) select(hit.index)
        if (hit.index < roomCount(s) && !(s.nests[hit.index] ?? "")) openSheet("nest")
        return
      case "ground":
        if (area === 0) splash(x, y)
        return
    }
  }

  function splash(x: number, y: number): void {
    pendingTaps += 1
    scene.splash(x, y)
    if ((st().run.ot[0] as number) <= 0) scene.manualTap()
    const now = performance.now()
    if (now - lastSplashSound > 90) {
      lastSplashSound = now
      sound.splash()
    }
  }

  function greetVisitor(): void {
    const s = st()
    const g = greet(s)
    if (!g) return
    seam.see(SEEN_VISITOR)
    const sp = speciesById(g.species)
    scene.greeted()
    sound.bell()
    toast(`+${short(g.pearls)}`, "pearls")
    if (sp) toast(g.first ? `${sp.name}: new in your book!` : `${sp.name} says thank you!`, "big")
    void seam.store(true)
  }

  // ─── Model events ──────────────────────────────────────────────────────────

  function onEvent(e: TickEvent): number {
    switch (e.kind) {
      case "burst":
        scene.burst(e.geyser, e.pearls)
        if (area === 1) sound.burst()
        return e.pearls
      case "goal":
        toast(`Goal! +${short(e.pearls)}`, "pearls")
        sound.good()
        scene.cheerPip()
        return e.pearls
      case "goals":
        toast("New goals!")
        return 0
      case "visitor": {
        const sp = speciesById(e.species)
        sound.bell()
        if (sp) toast(`${sp.name} is at the gate!`, "big")
        return 0
      }
      case "crate":
        if (!seam.seen(SEEN_CRATE)) toast("A crate floated in!")
        return 0
      case "met": {
        const sp = speciesById(e.species)
        if (sp) toast(`New in your book: ${sp.name}`)
        return 0
      }
    }
  }

  /** Decor earned by play, as it happens. */
  function checkEarned(): void {
    for (const item of ITEMS) {
      if (item.earn === null || earnedItems.has(item.id + item.shelf)) continue
      if (earned(seam.save, item.earn)) {
        earnedItems.add(item.id + item.shelf)
        toast(`New ${SHELF_NAMES[item.shelf].toLowerCase()}: ${item.name}!`, "big")
        decorDot.hidden = false
      }
    }
  }

  const resetEarned = () => {
    earnedItems = new Set(ITEMS.filter((i) => i.earn !== null && earned(seam.save, i.earn)).map((i) => i.id + i.shelf))
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  let panelAt = 0
  let earnAt = 0
  let moveIsReady = false
  let stressBurst = 0

  function step(dt: number, now: number): void {
    const s = st()
    if (stress) {
      s.run.rush = 30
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
    seam.visit.dragons += s.life.dragons - dragons
    seam.visit.pearls += s.run.earned - earnedBefore
    scene.income(s.run.earned - earnedBefore - eventPearls)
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
    if (now - panelAt > 100) {
      panelAt = now
      updatePanel()
    }
    void seam.store()
  }

  arcade.loop((dt) => {
    const now = performance.now()
    if (screen === "play") step(dt, now)
    else if (screen === "title") scene.update(dt, sceneInput())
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
      ...(returning ? [h("div", { class: "title-where" }, h("span", { text: mountainName(s.mountain) }), h("span", { class: "title-pearls" }, pearlIcon(), h("span", { text: short(s.run.pearls) })))] : []),
      h("button", { class: "primary open-btn", on: () => openSprings() }, h("span", { class: "play-icon" }), h("span", { text: "Open" })),
    )
    titleEl.hidden = false
  }

  function openSprings(): void {
    if (screen !== "title" || arcade.over) return
    screen = "play"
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

  // ─── Sheets ────────────────────────────────────────────────────────────────

  function closeSheet(): void {
    if (sheet === null) return
    sheet = null
    sheetEl.hidden = true
    sheetEl.className = "sheet"
    sheetEl.replaceChildren()
    canvas.focus({ preventScroll: true })
  }

  function setSheet(kind: Exclude<Sheet, null>, card: HTMLElement, dismiss = true): void {
    sheet = kind
    sheetEl.hidden = false
    sheetEl.className = `sheet ${kind}`
    sheetEl.dataset["dismiss"] = dismiss ? "1" : "0"
    sheetEl.replaceChildren(card)
    ;(sheetEl.querySelector<HTMLButtonElement>("button.primary") ?? sheetEl.querySelector<HTMLButtonElement>("button"))?.focus({ preventScroll: true })
  }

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
        h("span", { class: "goal-row-body" }, h("span", { class: "goal-row-text", text: goalText(g) }), h("span", { class: "goal-bar" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round((p.have / p.need) * 100)}%` } }))),
        h("span", { class: "goal-reward" }, pearlIcon(), h("span", { text: short(g.reward) })),
      )
    })
    const items = ITEMS.filter((i) => i.earn !== null && !seam.has(i))
      .sort((a, b) => nearness(seam.save, b.earn) - nearness(seam.save, a.earn))
      .slice(0, 1)
      .map((item) =>
        h(
          "div",
          { class: "goal-row" },
          decorSwatch(item, 34),
          h("span", { class: "goal-row-body" }, h("span", { class: "goal-row-text", text: `${item.name} ${SHELF_NAMES[item.shelf].toLowerCase()}: ${earnText(item.earn)}` }), h("span", { class: "goal-bar" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round(nearness(seam.save, item.earn) * 100)}%` } }))),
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
  function showBook(page = bookPage): void {
    bookPage = page
    const s = st()
    const met = metSpecies(s).length
    const shown = SPECIES.filter((sp) => sp.rare === (page === 1))
    const cards = shown.map((sp) => {
      const visits = s.book[sp.id] ?? 0
      const known = visits >= 1
      return h(
        "div",
        { class: `book-card${known ? "" : " unknown"}${sp.rare ? " rare" : ""}` },
        portrait(sp, known, 48),
        h("span", { class: "book-name", text: known ? sp.name : "???" }),
        known ? hearts(friendship(sp, visits)) : h("span", { class: "book-where", text: sp.rare ? "Visits sometimes" : sp.from > s.mountain ? mountainName(sp.from) : "Soon!" }),
      )
    })
    const pageTabs = ["Bathers", "Visitors"].map((name, i) => h("button", { class: `tab${i === page ? " on" : ""}`, on: () => showBook(i) }, h("span", { class: "tab-word", text: name })))
    setSheet(
      "book",
      h(
        "div",
        { class: "sheet-card wide-card book-sheet" },
        closeX(),
        h("div", { class: "sheet-head" }, h("h2", { text: `Dragon Book ${met}/${SPECIES.length}` }), h("div", { class: "tabs" }, ...pageTabs)),
        h("div", { class: "book-grid" }, ...cards),
      ),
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
            sound.pop()
            closeSheet()
            buildChips()
            buildCard()
            void seam.store(true)
          },
        },
        portrait(sp, true, 44),
        h("span", { class: "friend-text" }, h("span", { class: "friend-name", text: sp.name }), h("span", { class: "friend-perk", text: sp.perkText }), hearts(k)),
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
        paintDragon(g, s, { body: p.body, belly: p.belly, wing: p.wing, horn: "#fff6e0", feature: item.id === "galaxy" ? "stars" : "fin" })
      }
    })

  let decorShelf: Shelf = "roof"
  function showDecor(shelf: Shelf = decorShelf): void {
    decorShelf = shelf
    const balance = arcade.wallet.balance
    const shelfTabs = (["roof", "lantern", "pip"] as const).map((sh) => h("button", { class: `tab${sh === shelf ? " on" : ""}`, on: () => showDecor(sh) }, h("span", { class: "tab-word", text: SHELF_NAMES[sh] })))
    const wearing = seam.wearing(shelf)
    const items = seam.shop(shelf).map((entry) => {
      const { item, have, price, action } = entry
      const on = item.id === wearing
      const status = on
        ? h("span", { class: "item-status on", text: "Wearing" })
        : have
          ? h("span", { class: "item-status", text: "Wear" })
          : price !== null
            ? h("span", { class: `item-price${action === "buy" ? "" : " short"}` }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(price) }))
            : null
      const earnLine = !have && item.earn !== null ? h("span", { class: "item-earn" }, h("span", { class: "item-earn-text", text: earnText(item.earn) }), h("span", { class: "goal-bar" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round(nearness(seam.save, item.earn) * 100)}%` } }))) : null
      return h(
        "button",
        {
          class: `item${on ? " on" : ""}${have ? "" : " locked"}`,
          label: `${item.name}${on ? ", wearing" : have ? "" : `, ${earnText(item.earn)}`}`,
          disabled: action === null && !on,
          on: () => {
            if (action === "wear") {
              seam.wear(shelf, item.id)
              sound.pop()
              still = false
              showDecor(shelf)
            } else if (action === "buy") {
              void seam.buy(shelf, item.id).then((result) => {
                if (result === "bought") sound.good()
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
        h("div", { class: "item-grid" }, ...items),
      ),
    )
  }

  // ─── The move to a new mountain ────────────────────────────────────────────

  let charmPick = ""
  function showMove(): void {
    const s = st()
    const next = s.mountain + 1
    const gain = scalesNow(s)
    const art = picture(120, "mountain-pic", (g, sz) => paintMountain(g, sz, sz, mountainLook(next)))
    if (!canMove(s)) {
      const need = earnedForScales(MOVE_MIN_SCALES)
      setSheet(
        "move",
        h(
          "div",
          { class: "sheet-card move-card" },
          closeX(),
          h("h2", { text: `Next: ${mountainName(next)}` }),
          art,
          h("p", { class: "move-line" }, h("span", { text: `Earn ${short(need)} pearls here to move.` })),
          h("span", { class: "goal-bar big" }, h("span", { class: "goal-fill", attrs: { style: `width:${Math.round(Math.min(1, s.run.earned / need) * 100)}%` } })),
          h("p", { class: "move-line small" }, h("span", { text: `${short(s.run.earned)} / ${short(need)}` })),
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
        h("span", { class: "charm-name", text: c.name }),
        h("span", { class: "charm-text", text: c.text }),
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
        h("h2", { text: `Move to ${mountainName(next)}?` }),
        h(
          "div",
          { class: "move-cols" },
          h(
            "div",
            { class: "move-left" },
            h("div", { class: "move-top" }, art, h("div", { class: "move-gain" }, h("span", { class: "move-gain-row" }, picture(40, "scale-pic big", paintScale), h("span", { class: "move-gain-num", text: `+${short(gain)}` })), h("span", { class: "move-gain-text", text: after < 100 ? `Dragons pay +${after}%` : `Dragons pay ×${short(1 + after / 100, true)}` }))),
            h("div", { class: "move-keep" }, h("span", { class: "keep" }, h("span", { class: "check on" }), h("span", { text: "Keep friends, book, decor" })), h("span", { class: "keep" }, h("span", { class: "again-icon" }), h("span", { text: "Start the springs again" }))),
            h("div", { class: "move-buttons" }, h("button", { class: "secondary", on: () => closeSheet() }, h("span", { text: "Stay" })), h("button", { class: "primary", on: () => doMove() }, h("span", { text: "Move!" }))),
          ),
          charmCards.length > 0 ? h("div", { class: "charms" }, ...charmCards) : null,
        ),
      ),
    )
  }

  function doMove(): void {
    if (!seam.move(charmPick)) return
    closeSheet()
    sound.move()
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
    toast(`Welcome to ${mountainName(st().mountain)}!`, "big")
  }

  /** A fresh scene for a new place (a move, or a save loaded). */
  function resetScene(): void {
    const old = scene.rect
    scene.reset()
    scene.setRect(old, scene.full, dpr)
    scene.fill(st())
  }

  // ─── Welcome back ──────────────────────────────────────────────────────────

  function showWelcome(): void {
    const away = seam.away
    if (!away) return
    const num = h("span", { class: "away-num", text: calm() ? short(away.pearls) : "0" })
    const offer = seam.boostOffered
      ? h("button", { class: "secondary boost", on: () => void takeBoost() }, h("span", { class: "star-icon" }), h("span", { text: "Double them" }))
      : null
    setSheet(
      "welcome",
      h(
        "div",
        { class: "sheet-card welcome-card" },
        h("h2", { text: "Welcome back!" }),
        picture(120, "away-pic", (g, s) => paintAway(g, s, false, pipLook())),
        h("p", { class: "away-line", text: `Your otters washed ${short(away.dragons)} dragons` }),
        h("div", { class: "away-pearls" }, pearlIcon("pearl big"), num),
        h(
          "div",
          { class: "move-buttons" },
          offer,
          h(
            "button",
            {
              class: "primary",
              on: () => {
                const got = seam.collectAway(1)
                closeSheet()
                if (got > 0) {
                  toast(`+${short(got)}`, "pearls")
                  sound.good()
                }
              },
            },
            h("span", { text: "Collect" }),
          ),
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
    const answer = await seam.ask("boost").finally(() => {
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
        picture(110, "crate-pic", (g, s) => paintCrate(g, s, false)),
        h(
          "div",
          { class: "move-buttons" },
          h("button", { class: "secondary", on: () => closeSheet() }, h("span", { text: "Later" })),
          h("button", { class: "primary", on: () => void takeCrate() }, h("span", { class: "star-icon dark" }), h("span", { text: "Open it" })),
        ),
      ),
    )
  }

  async function takeCrate(): Promise<void> {
    sheetEl.inert = true
    const answer = await seam.ask("chest").finally(() => {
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
    if (good) sound.good()
    else sound.soft()
    const word =
      answer.kind === "chest" ? (good ? `+${short(answer.pearls)}` : "Next time!") : good ? "Doubled!" : "Collected!"
    const art =
      answer.kind === "chest"
        ? picture(110, "moment-art", (g, s) => paintCrate(g, s, good))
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
    const hours = rates(s).mults.awayHours
    setSheet(
      "moment",
      h(
        "div",
        { class: "sheet-card end-card" },
        h("h2", { text: "Time to rest!" }),
        picture(110, "away-pic", (g, sz) => paintAway(g, sz, false, pipLook())),
        h(
          "div",
          { class: "end-stats" },
          h("span", { class: "end-stat" }, h("span", { class: "end-num", text: short(v.dragons) }), h("span", { class: "end-word", text: "dragons washed" })),
          h("span", { class: "end-stat" }, h("span", { class: "end-num", text: short(v.bought) }), h("span", { class: "end-word", text: "things built" })),
        ),
        h("p", { class: "away-line", text: `The otters keep washing for ${hours} hours` }),
      ),
      false,
    )
    sheet = "moment"
    still = false
    draw()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  canvas.tabIndex = -1
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    if (arcade.over || arcade.paused) return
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

  window.addEventListener("keydown", (event) => {
    if (arcade.over) return
    if (event.key === "Escape") {
      if (sheet !== null && sheetEl.dataset["dismiss"] === "1") closeSheet()
      return
    }
    const onButton = event.target instanceof HTMLButtonElement
    if ((event.key === " " || event.key === "Enter") && !onButton) {
      if (screen === "title") {
        event.preventDefault()
        openSprings()
      } else if (screen === "play" && sheet === null && area === 0) {
        event.preventDefault()
        const p = scene.stationPos(selected[0] as number)
        splash(p.x, p.y - scene.stationSize * 0.3)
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
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") toast("Almost time!")
  })
  arcade.on("clock", (clock) => {
    if (!clock.grace || screen !== "play") return
    // In the grace nothing can be asked: no card keeps an offer that would do nothing.
    if (sheet === "crate") closeSheet()
    else if (sheet === "welcome") showWelcome()
  })
  arcade.on("pause", () => {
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
  void CHARMS
}
