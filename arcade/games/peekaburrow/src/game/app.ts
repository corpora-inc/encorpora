// Peekaburrow: the screens, and the kit's events wired to them.
//
// Home (Play, Hills, Friends, Walk, Today, Village, Looks) → a hill → its
// card → the next. The save, rounds, offers and the shop live in `seam.ts`,
// tested against a fake Arcade; the hill in play lives in `play.ts`; this
// file draws the screens around them and carries the friends' turns.

import type { Arcade } from "../../../../kit/src/index.ts"
import { drawFolk, type Mood } from "../art/folk.ts"
import { drawGardenThing, drawProp } from "../art/garden.ts"
import { drawHouse, houseTop, silhouette } from "../art/house.ts"
import { drawDaisy, drawNod, type IconName, paintIcon } from "../art/icons.ts"
import { drawPic } from "../art/pictures.ts"
import { type Errand, errandText } from "../core/errands.ts"
import { FRIENDS, type Friend, folkIndex, friendById, matchSetup, YARDS, type YardId } from "../core/friends.ts"
import { type Doing, flowersToThing, gardenOf, isLoved, loves, outToday, thingName, whereIs } from "../core/garden.ts"
import { Game, type Setup, type Stir, type Turned } from "../core/game.ts"
import { dailyHill, daisiesFor, dealt, type Hill, hillAt, LANTERNS, type Look, PER_WORLD, petalsLeft, walkSetup, WORLDS } from "../core/hills.ts"
import { Mind } from "../core/mind.ts"
import { CHILDREN } from "../core/players.ts"
import { type Folk, FOLK, type Pic, SETS, setOf, sizeOf } from "../core/pictures.ts"
import { Rng } from "../core/rng.ts"
import { aboutFolk, familyName, nextTier, TIER_NAMES, tierOf } from "../core/village.ts"
import { bookCount, bookFound, bookHas, bookTotal, familiesIn, friendOpen, hillOpen, moonOpen, nextHill, opened, OPENS, keptGame, newestGame, type Ref, type Resume, today, totalDaisies } from "../save.ts"
import { type Item, progressOf, type Shelf } from "../wardrobe.ts"
import { h, icon } from "./dom.ts"
import type { Welcome } from "./fx.ts"
import { cellCenter, type Insets, layoutFor, titleLayout } from "./layout.ts"
import { type FriendMoment, Lines, type Moment } from "./lines.ts"
import { MISS_S, PlayView } from "./play.ts"
import { drawDoor, flower, paintHill, paletteOf, type Scheme } from "./scene.ts"
import { type OfferAnswer, RELIT, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"

type Screen = "home" | "hills" | "friends" | "village" | "looks" | "play" | "result" | "moment" | "end"
type VillageTab = "village" | "book" | "errands"

/** What is being played. */
type Current = { ref: Ref; name: string; look: Look; host: number; hill: Hill | null; friend: Friend | null }

const SHELVES: readonly (readonly [Shelf, string])[] = [["doors", "Doors"], ["hill", "Hills"], ["welcome", "Welcomes"]]
/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_S = 1.4
const SEEN_KNOCK = 1
const SEEN_NOD = 2
const WALK = { mode: "walk", seed: 0, stage: 0, pairs: 0, lanterns: LANTERNS, was: 0 } as const

export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

export function startPeekaburrow(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Peekaburrow", attrs: { role: "img" } })
  const hudEl = h("div", { class: "hud", attrs: { hidden: "" } })
  const screenEl = h("div", { class: "screen" })
  const sheetEl = h("div", { class: "sheet", attrs: { hidden: "", "data-modal": "" } })
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("peekaburrow needs a 2D canvas")

  const sound = new Sound(() => arcade.audio(), () => arcade.settings.sound)
  const seam = new Seam(arcade)
  const lines = new Lines()
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const scheme = (): Scheme => (arcade.settings.scheme === "dark" ? "dark" : "light")

  let screen: Screen = "home"
  let current: Current | null = null
  let game: Game | null = null
  let mind: Mind | null = null
  let sheetOpen = false
  let hillsWorld = 0
  let hillsMoon = false
  let shelf: Shelf = "doors"
  let villageTab: VillageTab = "village"
  let bookPage = 0
  /** Which friend the page shows: the newest, until one is picked. */
  let friendAt = -1
  let quality = 1
  /** What this hill has brought, for its card. */
  let moved: { family: number; rose: boolean }[] = []
  let errandsMet: Errand[] = []
  /** How many things there were for the gardens when this began: what comes since is told on the card. */
  let thingsBefore = 0

  root.replaceChildren(canvas, hudEl, screenEl, sheetEl)

  const view = new PlayView(canvas, context, sound, { onTurned, onStir, onDim: () => nodSays("dark", 0.3) }, () => ({ doors: seam.wearing("doors"), hill: seam.wearing("hill"), welcome: seam.wearing("welcome") as Welcome }))

  // ─── Time: everything that waits, waits in the loop ────────────────────────

  let waits: { t: number; run: () => void; key: string }[] = []
  const after = (seconds: number, run: () => void, key = "") => {
    if (key) waits = waits.filter((w) => w.key !== key)
    waits.push({ t: seconds, run, key })
  }
  const cancelWaits = () => {
    waits = []
  }

  // ─── Size ──────────────────────────────────────────────────────────────────

  const insets = (): Insets => {
    const forced = (globalThis as { peekaburrowInsets?: Insets }).peekaburrowInsets
    if (!forced) return arcade.settings.safeArea
    const s = document.documentElement.style
    for (const side of ["top", "right", "bottom", "left"] as const) s.setProperty(`--arcade-safe-${side}`, `${forced[side]}px`)
    return forced
  }

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    const dpr = Math.max(0.75, Math.min(2, window.devicePixelRatio || 1) * quality)
    const cw = Math.max(1, Math.round(w * dpr))
    const ch = Math.max(1, Math.round(hh * dpr))
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw
      canvas.height = ch
    }
    const inset = insets()
    root.classList.toggle("wide", w - inset.left - inset.right > (hh - inset.top - inset.bottom) * 1.12)
    root.classList.toggle("short", hh < 460)
    // The title's doors: as many as its room holds.
    if (view.titleCells !== demoCells && screen === "home") demo()
    view.resize(dpr, inset)
    const l = screen === "home" ? titleLayout(w, hh, inset) : layoutFor(w, hh, inset, game?.setup.cells ?? 12)
    const rs = root.style
    for (const [name, r] of [["bar", l.bar], ["strip", l.strip]] as const) {
      rs.setProperty(`--${name}-x`, `${r.x}px`)
      rs.setProperty(`--${name}-y`, `${r.y}px`)
      rs.setProperty(`--${name}-w`, `${r.w}px`)
      rs.setProperty(`--${name}-h`, `${r.h}px`)
    }
    fitLogo()
    view.draw()
  }

  /** The name fills its room in whatever font the device has: some are a third wider. */
  const fitLogo = () => {
    const logo = screenEl.querySelector<HTMLElement>(".logo")
    const room = logo?.parentElement?.clientWidth ?? 0
    if (!logo || room === 0) return
    logo.style.fontSize = ""
    const over = (logo.offsetWidth * 1.02) / room
    if (over > 1) logo.style.fontSize = `${Number.parseFloat(getComputedStyle(logo).fontSize) / over}px`
  }

  // A slow device draws fewer pixels, then fewer petals.
  let frameTime = 1 / 60
  let lastFrameAt = 0
  let slowFor = 0
  let fastFor = 0
  const govern = (now: number) => {
    const gap = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 0
    lastFrameAt = now
    if (gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    if (frameTime > 1 / 48) {
      slowFor += gap
      fastFor = 0
    } else if (frameTime < 1 / 56) {
      fastFor += gap
      slowFor = 0
    } else slowFor = fastFor = 0
    if (slowFor > 0.9) {
      slowFor = 0
      frameTime = 1 / 50
      if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.25)
        resize()
      } else view.fx.budget = Math.max(0.3, view.fx.budget - 0.25)
    } else if (fastFor > 6 && view.fx.budget < 1) {
      fastFor = 0
      view.fx.budget = Math.min(1, view.fx.budget + 0.25)
    }
  }

  // ─── Small parts ───────────────────────────────────────────────────────────

  const ink = () => (scheme() === "dark" ? "#ffefd2" : "#4a2c26")
  const ic = (name: IconName, size = 24, color?: string) => icon(size, (g, s) => paintIcon(g, name, s, color ?? ink()))
  const lit = (name: IconName, size = 24) => ic(name, size, "#fffaf0")
  const face = (who: number, size: number, mood: Mood = "open", cls = "icon") => icon(size, (g, s) => {
    g.translate(s / 2, s / 2)
    g.scale(s * 0.42, s * 0.42)
    drawFolk(g, FOLK[who] as Folk, mood)
  }, cls)
  const picture = (pic: Pic, size: number, cls = "icon") => icon(size, (g, s) => {
    g.translate(s / 2, s / 2)
    drawPic(g, pic, s * 0.42, "open")
  }, cls)
  const closeX = (on: () => void) => h("button", { class: "round-btn close-x", label: "Close", on: () => (sound.click(), on()) }, ic("close", 20))
  const badge = (name: IconName, value: string, label: string) => h("div", { class: "badge", label: `${label}: ${value}`, attrs: { role: "img" } }, ic(name, 20), h("span", { text: value }))
  const daisies = (n: number, size: number, color?: string) => h("span", { class: "daisies", label: `${n} of 3 daisies`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => paleDaisy(i < n, size, color)))
  const paleDaisy = (on: boolean, size: number, color?: string) => ic(on ? "daisy" : "daisy-off", size, color)

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    // Whatever was open over the last screen went with it.
    closeSheet()
    screen = next
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary, .chosen, .close-x")?.focus({ preventScroll: true })
  }
  /** A screen that covers the hill. */
  const covered = () => screen === "hills" || screen === "friends" || screen === "village" || screen === "looks"

  // ─── The title ─────────────────────────────────────────────────────────────

  let demoCells = 0
  let demoSeed = Math.floor(Math.random() * 1000)
  const demo = () => {
    demoCells = view.titleCells
    demoSeed += 1
    const cells = demoCells
    const setup: Setup = { cells, group: cells % 2 === 0 ? 2 : 3, set: "folk", near: 0, twists: {}, hello: 0, seed: demoSeed, lanterns: null, versus: false }
    const at = nextHill(seam.save)
    view.interactive = false
    view.setGame(new Game(setup), { look: (WORLDS[Math.floor(at.index / PER_WORLD)] as (typeof WORLDS)[number]).look, host: 0, demo: true })
  }

  const resumeName = (r: Ref): string => {
    if (r.mode === "hill") return `${r.moon ? "Moon hill" : "Hill"} ${r.index + 1}`
    if (r.mode === "walk") return `Lantern walk, hill ${r.stage + 1}`
    if (r.mode === "daily") return "Today"
    return friendById(r.who)?.name ?? "A friend"
  }

  function showHome(keepHill = false): void {
    cancelWaits()
    closeSheet()
    hudEl.hidden = true
    game = null
    current = null
    mind = null
    screen = "home"
    if (!keepHill) demo()
    const s = seam.save
    const r = newestGame(s)
    const at = nextHill(s)
    const hill = hillAt(at.index, at.moon) as Hill
    const friendsOpen = opened(s, "friends")
    const dailyOpen = opened(s, "daily")
    const walkOpen = opened(s, "walk")
    const tile = (name: IconName, label: string, on: () => void, sub: string | null = null, lock: number | null = null) =>
      h(
        "button",
        { class: `tile ${name}${lock === null ? "" : " locked"}`, label: lock === null ? (sub ? `${label}: ${sub}` : label) : `${label}: opens after hill ${lock}`, disabled: lock !== null, on: () => (sound.click(), on()) },
        ic(name, 34),
        h("span", { class: "tile-name", text: label }),
        lock === null ? (sub ? h("span", { class: "tile-sub", text: sub }) : null) : h("span", { class: "tile-sub tile-lock" }, ic("lock", 12), h("span", { text: `Hill ${lock}` })),
      )
    const word = "Peekaburrow"
    setScreen(
      "home",
      h("div", { class: "home-head" }, h("div", { class: "logo", attrs: { role: "img", "aria-label": word } }, ...[...word].map((c, i) => h("span", { class: `l l${i}`, text: c, attrs: { "aria-hidden": "true" } })))),
      h(
        "div",
        { class: "home-foot" },
        h("button", { class: "primary play", on: () => playNext() }, lit("play", 26), h("span", { class: "play-text" }, h("span", { class: "play-label", text: r ? "Keep going" : "Play" }), h("span", { class: "play-sub", text: r ? resumeName(r.ref) : `${hill.moon ? "Moon hill" : "Hill"} ${hill.number} · ${hill.name}` }))),
        h(
          "div",
          { class: "tiles" },
          tile("hills", "Hills", () => showHills(hill.world, hill.moon), totalDaisies(s) > 0 ? `${totalDaisies(s)} daisies` : null),
          tile("friends", "Friends", () => showFriends(), null, friendsOpen ? null : OPENS.friends),
          tile("today", "Today", () => startDaily(), keptGame(s, { mode: "daily", date: today() }) ? "Go on" : dailyOpen && s.daily.date === today() ? "Done" : dailyOpen && s.daily.streak > 1 ? `${s.daily.streak} days` : null, dailyOpen ? null : OPENS.daily),
          tile("walk", "Walk", () => startWalk(), walkTile(s), walkOpen ? null : OPENS.walk),
          tile("village", "Village", () => showVillage(), seam.things > s.things ? "New thing" : familiesIn(s) > 0 ? `${familiesIn(s)} of ${FOLK.length}` : null),
          tile("looks", "Looks", () => showLooks()),
        ),
      ),
    )
    view.stageChanged()
    resize()
  }

  /** How far a walk left in progress has come; or the best there has been. */
  const walkTile = (s: Seam["save"]): string | null => {
    const kept = keptGame(s, WALK)
    if (kept?.ref.mode === "walk") return `${kept.ref.pairs + kept.game.done.filter((d) => d > 0).length / 2} so far`
    return s.walk.best > 0 ? `Best ${s.walk.best}` : null
  }

  // ─── Setting out ───────────────────────────────────────────────────────────

  const freshSeed = () => Math.floor(Math.random() * 0x7fffffff) + 1

  /** Everything about a round, from what the save keeps of it. */
  function plan(ref: Ref): { current: Current; setup: Setup } | null {
    if (ref.mode === "hill") {
      const hill = hillAt(ref.index, ref.moon)
      if (!hill) return null
      return { setup: dealt(hill.setup, ref.seed), current: { ref, name: hill.name, look: (WORLDS[hill.world] as (typeof WORLDS)[number]).look, host: helpNext(ref.seed), hill, friend: null } }
    }
    if (ref.mode === "walk") {
      const setup = walkSetup(ref.seed, ref.stage, ref.lanterns)
      return { setup, current: { ref, name: "Lantern walk", look: (WORLDS[ref.stage % WORLDS.length] as (typeof WORLDS)[number]).look, host: helpNext(ref.seed + ref.stage), hill: null, friend: null } }
    }
    if (ref.mode === "daily") {
      const d = dailyHill(ref.date)
      return { setup: d.setup, current: { ref, name: d.name, look: d.look, host: d.host, hill: null, friend: null } }
    }
    const friend = friendById(ref.who)
    if (!friend) return null
    return { setup: matchSetup(friend, ref.yard, ref.seed), current: { ref, name: friend.name, look: (WORLDS[ref.seed % WORLDS.length] as (typeof WORLDS)[number]).look, host: folkIndex(friend), hill: null, friend } }
  }
  /** Whose hill it is, where the pictures are of things: one of the four families helped least. */
  const helpNext = (seed: number) => {
    const order = seam.save.village.map((n, i) => [n, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1])
    return (order[seed % 4] as readonly [number, number])[1]
  }

  function start(ref: Ref, kept: Resume | null = null): boolean {
    if (arcade.over) return false
    const p = plan(ref)
    if (!p) return false
    const g = new Game(p.setup)
    if (kept && !g.restore(kept.game)) return false
    cancelWaits()
    closeSheet()
    seam.dropOffer()
    current = p.current
    game = g
    if (!kept && ref.mode === "friend") g.turn = ref.first
    mind = null
    if (current.friend) {
      mind = new Mind(current.friend.traits, ref.mode === "friend" ? ref.seed ^ 0x77 : 1)
      if (kept) mind.restore(kept.mind, g.setup.cells)
    }
    card = null
    if (kept || ref.mode !== "walk" || ref.stage === 0) {
      moved = []
      errandsMet = []
      thingsBefore = seam.things
    }
    nodYawns = false
    screen = "play"
    screenEl.replaceChildren()
    screenEl.hidden = true
    const first: number = g.turn
    view.interactive = first === 0
    view.setGame(g, { look: current.look, host: current.host })
    sound.song(p.setup.seed)
    buildHud()
    resize()
    seam.beginRound()
    keep()
    canvas.focus({ preventScroll: true })
    if (current.friend) {
      bubble(lines.friend(current.friend.id, "start"))
      if (first === 1) after(1.1, friendTurn, "friend")
    } else if (!teaching()) bubble(lines.nod("hello"))
    teach()
    return true
  }

  /** The game as it stands, kept: it is there to go on with whatever is played next. */
  const keep = () => {
    if (!game || !current || game.over) return
    if (current.ref.mode === "walk") seam.reached(current.ref.pairs + game.found)
    seam.keep({ ref: current.ref, game: game.toData(), mind: mind?.toData() ?? null })
  }
  /** Go on with this game if it was left in progress; or begin it. */
  const goOn = (ref: Ref): boolean => {
    const kept = keptGame(seam.save, ref)
    if (kept) {
      if (start(kept.ref, kept)) return true
      seam.forget(ref)
    }
    return start(ref)
  }

  function playNext(): void {
    sound.click()
    const r = newestGame(seam.save)
    if (r && start(r.ref, r)) return
    if (r) seam.forget(r.ref)
    const at = nextHill(seam.save)
    startHill(at.index, at.moon)
  }
  const startHill = (index: number, moon: boolean) => goOn({ mode: "hill", index, moon, seed: freshSeed() })
  const startWalk = () => goOn({ ...WALK, seed: freshSeed(), was: seam.save.walk.best })
  const startDaily = () => goOn({ mode: "daily", date: today() })
  const startMatch = (who: string, yard: YardId) => {
    const r = seam.save.friends[who]
    // They take turns going first.
    goOn({ mode: "friend", who, yard, seed: freshSeed(), first: ((r?.w ?? 0) + (r?.l ?? 0)) % 2 === 1 ? 1 : 0 })
  }

  /** Leave for a menu: what was matched is kept. */
  function leave(to: "home" | "hills" | "friends"): void {
    const c = current
    seam.dropOffer()
    if (game && c && !game.over) seam.leave(c.ref.mode === "walk" ? c.ref.pairs + game.found : 0)
    else seam.endRound(0)
    if (to === "hills" && c?.hill) showHills(c.hill.world, c.hill.moon)
    else if (to === "friends") showFriends()
    else showHome()
  }

  // ─── The bar and the strip ─────────────────────────────────────────────────

  type Hud = { score: HTMLElement; left: HTMLElement; say: HTMLElement; nod: HTMLButtonElement | null; art: HTMLCanvasElement | null }
  let hud: Hud | null = null

  function buildHud(): void {
    const c = current as Current
    const g = game as Game
    const score = h("div", { class: "hud-score" })
    const left = h("div", { class: "hud-left" })
    const say = h("div", { class: "bubble", attrs: { "aria-live": "polite" } })
    let nod: HTMLButtonElement | null = null
    let art: HTMLCanvasElement | null = null
    let strip: HTMLElement
    if (c.friend) {
      art = h("canvas", { class: "friend-art", attrs: { width: "192", height: "192", "aria-hidden": "true" } })
      strip = h("div", { class: "strip versus" }, h("div", { class: "friend-seat" }, art), say)
    } else {
      art = h("canvas", { class: "nod-art", attrs: { width: "240", height: "160", "aria-hidden": "true" } })
      nod = h("button", { class: "nod", label: "Nod the dormouse: wake for a peek", on: () => wakeNod() }, art, h("span", { class: "nod-dots" }))
      strip = h("div", { class: "strip" }, nod, say)
    }
    const title = c.ref.mode === "walk" ? `Hill ${c.ref.stage + 1}` : c.name
    hudEl.className = `hud${c.friend ? " with-friend" : ""}`
    hudEl.replaceChildren(
      h("div", { class: "bar" }, h("button", { class: "round-btn menu-btn", label: "Menu", on: () => openMenu() }, ic("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: title }), left), score),
      strip,
    )
    hudEl.hidden = false
    hud = { score, left, say, nod, art }
    nodMood = ""
    friendMood = ""
    if (g.setup.versus) paintFriend("open")
    refreshHud(true)
  }

  let shownScore = ""
  function refreshHud(all = false): void {
    if (!hud || !game || !current) return
    const g = game
    const c = current
    const what = g.setup.versus ? "versus" : g.lanterns !== null ? "lanterns" : "daisies"
    const key = `${what} ${g.scores} ${g.lanterns} ${g.slips} ${g.turn} ${scheme()}`
    if (all || key !== shownScore) {
      shownScore = key
      if (what === "versus") {
        const f = c.friend as Friend
        hud.score.replaceChildren(
          h("span", { class: `tally you${g.turn === 0 ? " on" : ""}`, label: `You: ${g.scores[0]}`, attrs: { role: "img" } }, h("span", { class: "tally-who", text: "You" }), h("strong", { text: String(g.scores[0]) })),
          h("span", { class: `tally them${g.turn === 1 ? " on" : ""}`, label: `${f.name}: ${g.scores[1]}`, attrs: { role: "img" } }, face(folkIndex(f), 26), h("strong", { text: String(g.scores[1]) })),
        )
      } else if (what === "lanterns") {
        hud.score.setAttribute("aria-label", `${g.lanterns} lanterns lit`)
        hud.score.replaceChildren(...Array.from({ length: LANTERNS }, (_, i) => (i < (g.lanterns as number) ? ic("lantern", 24) : paleLantern(24))))
      } else {
        hud.score.setAttribute("aria-label", `${daisiesFor(g.setup, g.slips)} daisies`)
        hud.score.replaceChildren(...petals(g))
      }
    }
    const pairs = c.ref.mode === "walk" ? `${c.ref.pairs + g.found} found` : g.left === 0 ? "All home" : `${g.left} to find`
    // The host shows the time in its bar; a host that does not, gets it here.
    const line = arcade.settings.hostClock || arcade.clock.remaining === null ? pairs : g.setup.versus ? clockText(arcade.clock.remaining) : `${pairs} · ${clockText(arcade.clock.remaining)}`
    if (hud.left.textContent !== line) hud.left.textContent = line
    paintNod()
  }

  /** Three daisies, each with the petals it has left. */
  function petals(g: Game): HTMLCanvasElement[] {
    return petalsLeft(g.setup, g.slips).map((keep) => icon(28, (q, s) => {
      q.translate(s / 2, s / 2)
      q.scale(s / 2.2, s / 2.2)
      drawDaisy(q, keep, ink())
    }))
  }
  /** What a slip cost, over the door that did it: a petal let go, or a lantern gone out. */
  function tell(g: Game, card: number): void {
    if (g.lanterns !== null) {
      view.lose(card, (q, t) => {
        q.translate(-1.1, -1.1)
        paintIcon(q, t < 0.3 ? "lantern" : "lantern-off", 2.2, "#fff6e0")
      })
      return
    }
    const was = petalsLeft(g.setup, g.slips - 1)
    const now = petalsLeft(g.setup, g.slips)
    // The daisy that lost it; or, where a daisy has more slips in it than petals, the one going.
    const lost = now.findLastIndex((n, i) => n < (was[i] as number))
    const which = lost >= 0 ? lost : Math.max(0, now.findLastIndex((n) => n > 0))
    view.lose(card, (q, t) => drawDaisy(q, now[which] as number, "#fff6e0", Math.max(0, (t - 0.12) / 0.7)))
  }

  let nodMood = ""
  let nodYawns = false
  function paintNod(): void {
    if (!hud?.nod || !hud.art || !game) return
    const mood = nodYawns ? "yawn" : game.canWake ? "ready" : "asleep"
    const key = `${mood} ${game.naps}`
    if (key === nodMood) return
    nodMood = key
    const g = hud.art.getContext("2d")
    if (!g) return
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, 240, 160)
    g.translate(120, 84)
    g.scale(106, 106)
    drawNod(g, mood)
    hud.nod.classList.toggle("ready", mood === "ready")
    // Naps left, one dot for each match he still sleeps through.
    hud.nod.lastElementChild?.replaceChildren(...(mood === "ready" ? [] : Array.from({ length: game.naps }, () => h("i"))))
  }
  let friendMood = ""
  function paintFriend(mood: Mood): void {
    if (!hud?.art || !current?.friend || friendMood === mood) return
    friendMood = mood
    const g = hud.art.getContext("2d")
    if (!g) return
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, 192, 192)
    g.translate(96, 100)
    g.scale(80, 80)
    drawFolk(g, current.friend.folk, mood)
  }

  let bubbleLeft = 0
  function bubble(text: string, seconds = 3.2): void {
    if (!hud) return
    hud.say.textContent = text
    hud.say.classList.add("on")
    bubbleLeft = seconds
    quiet = 0
  }
  let quiet = 0
  /** Nod speaks up now and then, not at everything. */
  function nodSays(moment: Moment, chance = 1): void {
    if (current?.friend || Math.random() > chance) return
    bubble(lines.nod(moment))
  }
  function friendSays(moment: FriendMoment, chance = 1): void {
    if (!current?.friend || Math.random() > chance) return
    bubble(lines.friend(current.friend.id, moment))
  }

  function wakeNod(): void {
    if (!game || screen !== "play" || sheetOpen || arcade.paused) return
    if (!game.canWake) {
      bubble(lines.nod("tired"))
      sound.click()
      return
    }
    const cards = game.wake()
    view.glimpse(cards, 1.5)
    sound.yawn()
    nodYawns = true
    nodMood = ""
    bubble(lines.nod("yawn"))
    after(1.3, () => {
      nodYawns = false
      nodMood = ""
      paintNod()
    }, "yawn")
    seam.see(SEEN_NOD)
    keep()
    paintNod()
  }

  // ─── Teaching by play ──────────────────────────────────────────────────────

  const teaching = () => current?.hill?.index === 0 && !current.hill.moon && !seam.seen(SEEN_KNOCK)
  let idleFor = 0
  /** On the first hill, a hand: any door, then (its mate having been seen in the good morning) the one that matches. */
  function teach(): void {
    if (!game || !teaching() || game.over) {
      view.hand = null
      return
    }
    const g = game
    if (g.open.length === 0) view.hand = g.cardAt.find((c) => g.done[c] === 0) ?? null
    else view.hand = g.closed().find((c) => g.mateOf[c] === g.mateOf[g.open[0] as number]) ?? null
  }

  // ─── What the hill says back ───────────────────────────────────────────────

  function onTurned(t: Turned): void {
    if (!game || !current) return
    if (screen !== "play") return
    idleFor = 0
    if (mind) mind.saw(t.card)
    canvas.setAttribute("aria-label", `${t.by === 1 ? current.friend?.name : "You"}: ${setOf(t.pic.set).name}, ${sayOf(t.pic)}${t.kind === "match" ? ", a match" : ""}`)
    if (t.kind === "match") {
      sound.match(game.found, game.groups, game.streak)
      if (t.by === 0) {
        const s = seam.matched(t.pic, current.host, game.streak)
        if (!moved.some((m) => m.family === s.family)) moved.push({ family: s.family, rose: s.rose })
        else if (s.rose) for (const m of moved) if (m.family === s.family) m.rose = true
        errandsMet.push(...s.errands)
        if (s.errands.length > 0) nodSays("errand")
        else if (s.rose && s.tier > 1) nodSays("rose")
        else if (game.left === 1 && game.groups > 4) nodSays("last", 0.6)
        else if (game.streak >= 2) nodSays("streak", 0.75)
        else nodSays(game.turns > game.groups && Math.random() < 0.4 ? "late" : "match", 0.65)
        friendSays("theirs", 0.6)
        if (current.friend) paintFriend("wide")
        if (teaching() && game.found >= 2) seam.see(SEEN_KNOCK)
      } else {
        friendSays("mine", 0.75)
        paintFriend("happy")
      }
    } else if (t.kind === "miss") {
      sound.miss()
      if (t.by === 0) {
        if (t.slip) {
          if (game.lanterns !== null) sound.puff()
          tell(game, t.card)
          nodSays("slip", 0.7)
        } else nodSays("near", 0.35)
        friendSays("missYou", 0.4)
      } else {
        friendSays("miss", 0.6)
        paintFriend("oops")
      }
    }
    refreshHud()
    teach()
    if (t.over === "done") {
      // A walk's next hill is kept already: nothing is lost if the page goes away now.
      const on = nextStage()
      if (on) {
        seam.reached(on.pairs)
        seam.keep({ ref: on, game: new Game(walkSetup(on.seed, on.stage, on.lanterns)).toData(), mind: null })
      }
      view.interactive = false
      after(1.45, finish, "finish")
    } else if (t.over === "dark") {
      view.interactive = false
      seam.reached(current.ref.mode === "walk" ? current.ref.pairs + game.found : 0)
      seam.forget(current.ref)
      after(MISS_S + 0.1, showDark, "finish")
    } else {
      if (t.kind !== "more") keep()
      if (game.setup.versus && game.turn === 1) {
        view.interactive = false
        after(t.kind === "miss" ? MISS_S + 0.1 : t.kind === "match" ? 1.05 : (current.friend as Friend).pace, friendTurn, "friend")
      }
    }
  }
  const sayOf = (p: Pic) => {
    const set = setOf(p.set)
    const n = set.b.length
    return set.say(set.a[Math.floor(p.i / n)] as string, set.b[p.i % n] as string)
  }

  function onStir(s: Stir): void {
    if (s.kind === "swap") {
      mind?.stirred(s.cards)
      nodSays("swap", 0.5)
    } else {
      for (const c of s.cards) mind?.saw(c)
      nodSays("gust", 0.5)
    }
  }

  // ─── The friend's turn: thinks, walks a paw to the door, knocks ────────────

  function friendTurn(): void {
    if (!game || !current?.friend || !mind || screen !== "play" || game.over || game.turn !== 1) return
    const f = current.friend
    const card = mind.pick(game)
    paintFriend("think")
    const from = view.paw ?? { x: view.layout.strip.x + 40, y: view.layout.strip.y + view.layout.strip.h * 0.5 }
    view.paw = { x: from.x, y: from.y, card, t: 0, folk: folkIndex(f) }
    after(0.35 + f.pace * (0.55 + Math.random() * 0.5), () => {
      if (!game || game.over || game.turn !== 1) return
      view.open(card)
      const next: number = game.turn
      if (next === 0) view.interactive = true
      if (next === 0 || game.over) view.paw = null
    }, "friend")
  }

  // ─── The end of a hill ─────────────────────────────────────────────────────

  /** Where a walk goes from a hill that is done; `null` for anything else. */
  const nextStage = () => {
    const r = current?.ref
    if (!game || r?.mode !== "walk") return null
    return { mode: "walk", seed: r.seed, stage: r.stage + 1, pairs: r.pairs + game.found, lanterns: Math.min(LANTERNS, (game.lanterns as number) + (game.slips > 0 ? 0 : 1)), was: r.was } as const
  }
  function finish(): void {
    if (!game || !current || arcade.over) return
    const g = game
    const c = current
    view.paw = null
    const on = nextStage()
    if (on) {
      const slipped = g.slips > 0
      errandsMet.push(...seam.walkOn(on.pairs, slipped))
      if (!slipped) sound.light()
      const relit = g.relit
      const ok = start(on)
      if (ok && game) game.relit = relit
      keep()
      return
    }
    seam.forget(c.ref)
    if (c.friend && c.ref.mode === "friend") {
      const r = seam.finishMatch(c.friend.id, c.ref.yard, g.scores[0], g.scores[1])
      errandsMet.push(...r.errands)
      seam.offerParcel()
      if (r.result === "won") sound.win()
      else sound.rest()
      showCard({ kind: "match", result: r.result, first: r.first })
      return
    }
    const n = daisiesFor(g.setup, g.slips)
    if (c.hill) {
      const r = seam.finishHill(c.hill, n, g.slips)
      errandsMet.push(...r.errands)
    } else if (c.ref.mode === "daily") errandsMet.push(...seam.finishDaily(c.ref.date, n, g.slips).errands)
    seam.offerParcel()
    sound.win()
    showCard({ kind: "hill", daisies: n })
  }

  type Card = { kind: "hill"; daisies: 1 | 2 | 3 } | { kind: "match"; result: "won" | "lost" | "tied"; first: boolean } | { kind: "walk"; pairs: number; best: boolean }
  let card: Card | null = null
  let cardAnswer: OfferAnswer | null = null

  function showCard(next: Card): void {
    card = next
    cardAnswer = null
    renderCard(true)
  }

  const movedRow = () => {
    if (moved.length === 0) return null
    const most = moved.sort((a, b) => Number(b.rose) - Number(a.rose)).slice(0, 4)
    return h(
      "div",
      { class: `moved${most.length < 4 ? " few" : ""}${most.every((m) => tierOf(seam.save.village[m.family] ?? 0) < 2) ? " low" : ""}` },
      ...most.map((m) => {
        const pairs = seam.save.village[m.family] ?? 0
        const next = nextTier(pairs)
        const name = `${familyName(m.family)}: ${TIER_NAMES[tierOf(pairs) - 1] ?? ""}`
        const bar = h("span", { class: "grow" }, h("i"))
        ;(bar.firstElementChild as HTMLElement).style.width = `${next ? Math.max(9, Math.round(((pairs - next.from) / (next.need - next.from)) * 100)) : 100}%`
        return h("div", { class: `mover${m.rose ? " rose" : ""}`, label: name, attrs: { role: "img" } }, house(m.family, tierOf(pairs), 88), bar)
      }),
    )
  }
  /** A house alone; or, in the village, with what stands in its garden and whoever is out of doors. */
  const house = (family: number, tier: number, size: number, cls = "house", garden: readonly (number | null)[] = [], doing: Doing | null = null) => icon(size, (g, s) => {
    // Each as large as its height allows; all of them stand on one line.
    const k = s * Math.min(0.46, 0.94 / (0.94 - houseTop(family, tier)))
    g.save()
    g.translate(s / 2, s * 0.965 - k * 0.92)
    g.scale(k, k)
    drawHouse(g, family, tier, doing !== null)
    g.restore()
    garden.forEach((thing, i) => {
      if (thing === null) return
      g.save()
      g.translate(s * (i === 0 ? 0.85 : 0.15), s * 0.845)
      g.scale(s * 0.14, s * 0.14)
      drawGardenThing(g, thing)
      g.restore()
    })
    if (doing) outside(g, family, doing, s * 0.36, s * 0.87, s * 0.115)
  }, cls)
  /** Someone out in the garden with whatever the day has brought. */
  const outside = (g: CanvasRenderingContext2D, family: number, doing: Doing, x: number, y: number, r: number) => {
    g.save()
    g.translate(x, y)
    g.scale(r, r)
    drawFolk(g, FOLK[family] as Folk, "happy")
    g.translate(1.05, 0.2)
    g.scale(0.62, 0.62)
    drawProp(g, doing.prop)
    g.restore()
  }
  const thingIcon = (thing: number, size: number, cls = "icon") => icon(size, (g, s) => {
    g.translate(s / 2, s / 2)
    g.scale(s * 0.46, s * 0.46)
    drawGardenThing(g, thing)
  }, cls)

  const cleanTitles = ["All home!", "What a day!", "Every door found!", "Full house!", "Sweet dreams, hill!", "Kettles on!", "Everyone’s in!"]
  let titleAt = Math.floor(Math.random() * 7)
  let cardTitle = ""

  function renderCard(fresh: boolean): void {
    const c = current
    const k = card
    if (!c || !k || !game) return
    hudEl.hidden = true
    view.interactive = false
    if (fresh) {
      titleAt = (titleAt + 1 + Math.floor(Math.random() * 2)) % cleanTitles.length
      cardTitle = cleanTitles[titleAt] as string
    }
    const main: (HTMLElement | null)[] = []
    if (k.kind === "hill") {
      const row = h("div", { class: "big-daisies", label: `${k.daisies} of 3 daisies`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => paleDaisy(i < k.daisies, 62)))
      if (!fresh) row.classList.add("still")
      main.push(h("div", { class: "card-title", text: cardTitle }), row)
      if (fresh) for (let i = 0; i < k.daisies; i++) after(0.25 + i * 0.2, () => sound.daisy(i), `daisy${i}`)
    } else if (k.kind === "match") {
      const f = c.friend as Friend
      const title = k.result === "won" ? (k.first ? `${f.name} is impressed!` : "You found more!") : k.result === "tied" ? "A tie!" : "Good match!"
      const said = fresh ? lines.friend(f.id, k.result === "won" ? "lost" : k.result === "lost" ? (game.scores[1] - game.scores[0] <= 2 && Math.random() < 0.7 ? "wonClose" : "won") : "tied") : cardSaid
      cardSaid = said
      main.push(
        h("div", { class: "card-title", text: title }),
        h("div", { class: "match-score" }, h("span", { class: "side you" }, h("span", { class: "side-name", text: "You" }), h("strong", { text: String(game.scores[0]) })), face(folkIndex(f), 84, k.result === "lost" ? "happy" : "wide"), h("span", { class: "side them" }, h("span", { class: "side-name", text: f.name }), h("strong", { text: String(game.scores[1]) }))),
        h("div", { class: "card-said", text: said }),
      )
    } else {
      main.push(h("div", { class: "card-title", text: k.best ? "Your longest walk!" : "Home by moonlight" }), h("div", { class: "big-number" }, ic("lantern", 40), h("strong", { text: format(k.pairs) }), h("span", { text: k.pairs === 1 ? "pair" : "pairs" })), k.best ? null : h("div", { class: "card-said", text: `Longest: ${format(seam.save.walk.best)}` }))
    }
    main.push(movedRow())
    const met = errandsMet.slice(0, 2)
    if (met.length > 0) main.push(h("div", { class: "met" }, ...met.map((e) => h("span", { class: "chip" }, ic("flower", 20), h("span", { text: errandText(e) })))))
    if (cardAnswer?.gift) main.push(h("div", { class: "met" }, h("span", { class: "chip gift" }, ic("parcel", 20), h("span", { text: cardAnswer.gift.name }))))

    if (seam.things > thingsBefore) main.push(h("div", { class: "met" }, h("span", { class: "chip gift" }, thingIcon(seam.things - 1, 26), h("span", { text: `${thingName(seam.things - 1)} for the village` }))))
    const go = nextUp()
    const actions = h(
      "div",
      { class: "card-actions" },
      h("button", { class: "secondary round", label: "Home", on: () => (sound.click(), leave("home")) }, ic("home", 24)),
      go.again ? null : h("button", { class: "secondary round", label: "Play again", on: () => (sound.click(), again()) }, ic("again", 24)),
      h("button", { class: "primary", on: () => (sound.click(), go.run()) }, h("span", { text: go.text }), lit("next", 20)),
    )
    setScreen("result", h("div", { class: `card ${k.kind}${fresh ? "" : " still"}` }, h("div", { class: "card-main" }, ...main), h("div", { class: "card-side" }, actions)))
    refreshOffer()
  }
  /** The parcel is on the card while it can be opened. The rest of the card is left alone. */
  function refreshOffer(): void {
    const side = screenEl.querySelector(".card:not(.dark-card) .card-side")
    if (!side) return
    const shown = side.querySelector(".offer")
    const can = seam.pending === "chest" && seam.canAsk
    if (!can) shown?.remove()
    else if (!shown) side.prepend(h("button", { class: "offer", on: () => void openParcel() }, ic("parcel", 34), h("span", { text: "Open the parcel" })))
  }
  let cardSaid = ""

  function again(): void {
    const r = current?.ref
    if (!r) return
    if (r.mode === "hill") startHill(r.index, r.moon)
    else if (r.mode === "daily") startDaily()
    else if (r.mode === "walk") startWalk()
    else startMatch(r.who, r.yard)
  }
  /** What the big button does from a card; `again`: it plays the same again, so no other button need. */
  function nextUp(): { text: string; run: () => void; again?: boolean } {
    const c = current as Current
    if (c.ref.mode === "walk") return { text: "Walk again", run: again, again: true }
    if (c.ref.mode === "friend") {
      const i = FRIENDS.indexOf(c.friend as Friend)
      if (card?.kind === "match" && card.first && i + 1 < FRIENDS.length) return { text: `Meet ${FRIENDS[i + 1]?.name}`, run: () => {
        friendAt = i + 1
        leave("friends")
      } }
      return { text: "Rematch", run: again, again: true }
    }
    if (c.hill && (c.hill.index + 1) % PER_WORLD !== 0 && hillOpen(seam.save, c.hill.index + 1, c.hill.moon)) {
      const n = c.hill
      return { text: "Next hill", run: () => void startHill(n.index + 1, n.moon) }
    }
    const at = nextHill(seam.save)
    return { text: "Next hill", run: () => void startHill(at.index, at.moon) }
  }

  // ─── The lanterns are out ──────────────────────────────────────────────────

  function showDark(): void {
    if (!game || !current || arcade.over) return
    if (current.ref.mode !== "walk") return
    if (!seam.canRelight(game.relit)) {
      endWalk()
      return
    }
    hudEl.hidden = true
    const pairs = current.ref.pairs + game.found
    if (screen !== "result") sound.rest()
    setScreen(
      "result",
      h(
        "div",
        { class: "card dark-card" },
        h("div", { class: "card-main" }, h("div", { class: "card-title", text: "The lanterns are out" }), h("div", { class: "lantern-row", attrs: { "aria-hidden": "true" } }, ...Array.from({ length: LANTERNS }, () => paleLantern())), h("div", { class: "big-number small" }, h("strong", { text: format(pairs) }), h("span", { text: pairs === 1 ? "pair so far" : "pairs so far" }))),
        h("div", { class: "card-side" }, h("button", { class: "offer primary", on: () => void relight() }, ic("lantern", 32), h("span", { text: `Light ${RELIT} again` })), h("div", { class: "card-actions" }, h("button", { class: "secondary", on: () => (sound.click(), endWalk()) }, h("span", { text: "Head home" })))),
      ),
    )
  }
  const paleLantern = (size = 40) => ic("lantern-off", size)

  function endWalk(): void {
    if (!game || current?.ref.mode !== "walk") return
    const pairs = current.ref.pairs + game.found
    const r = seam.finishWalk(pairs, current.ref.was)
    errandsMet.push(...r.errands)
    if (r.best) sound.win()
    else sound.rest()
    showCard({ kind: "walk", pairs, best: r.best })
  }

  // ─── After a problem ───────────────────────────────────────────────────────

  async function openParcel(): Promise<void> {
    const answer = await seam.ask("chest")
    if (arcade.over) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      refreshOffer()
      return
    }
    cardAnswer = answer
    if (answer.gift) view.repaint()
    showMoment(answer, () => renderCard(false))
  }
  async function relight(): Promise<void> {
    const answer = await seam.ask("revive")
    if (arcade.over || !game) return
    if (!answer || answer.outcome === "declined" || answer.outcome === "unavailable") {
      // The lanterns wait, as they were, unless there is no more asking.
      if (!seam.canRelight(game.relit)) endWalk()
      return
    }
    if (answer.outcome === "correct") {
      // Lit already, under the moment: the save is safe if the page goes away now.
      game.relight(RELIT)
      keep()
    } else game.relit = true
    showMoment(answer, () => {
      if (!game || arcade.over) return
      if (answer.outcome !== "correct") {
        endWalk()
        return
      }
      screen = "play"
      screenEl.replaceChildren()
      screenEl.hidden = true
      hudEl.hidden = false
      view.interactive = true
      refreshHud(true)
      bubble(lines.nod("hello"))
      canvas.focus({ preventScroll: true })
    })
  }

  /** The moon in its own patch of night. */
  const nightMoon = (size: number) => icon(size, (g, s) => {
    g.beginPath()
    g.arc(s / 2, s / 2, s * 0.47, 0, Math.PI * 2)
    g.fillStyle = "#3d3468"
    g.fill()
    g.lineWidth = s * 0.025
    g.strokeStyle = "#3b2420"
    g.stroke()
    for (const [x, y, r] of [[0.24, 0.36, 0.014], [0.74, 0.26, 0.018], [0.8, 0.6, 0.012], [0.33, 0.76, 0.016]] as const) {
      g.beginPath()
      g.arc(x * s, y * s, r * s, 0, Math.PI * 2)
      g.fillStyle = "#fff6e0"
      g.fill()
    }
    g.translate(s * 0.2, s * 0.2)
    paintIcon(g, "moon", s * 0.6)
  })

  /** What a problem's answer meant, in the hill's own way: a moment, then on. A tap skips it. */
  function showMoment(answer: OfferAnswer, then: () => void): void {
    const good = answer.outcome === "correct"
    if (good) {
      if (answer.kind === "revive") for (let i = 0; i < RELIT; i++) sound.light(i)
      else sound.good()
    } else sound.soft()
    const word = answer.kind === "revive" ? (good ? "Light!" : "Moonlight will do") : good ? (answer.gift ? "A present!" : "Two flowers!") : "It stays wrapped"
    let done = false
    const go = () => {
      if (done || arcade.over) return
      done = true
      waits = waits.filter((w) => w.key !== "moment")
      then()
    }
    const art =
      answer.kind === "revive"
        ? h("div", { class: "lantern-row lit" }, ...(good ? Array.from({ length: RELIT }, () => ic("lantern", 64)) : [nightMoon(112)]))
        : answer.gift
          ? swatch(answer.gift, 150)
          : icon(130, (g, s) => {
              if (good) {
                paintIcon(g, "flower", s)
                return
              }
              paintIcon(g, "parcel", s)
            })
    hudEl.hidden = true
    setScreen(
      "moment",
      h(
        "button",
        { class: `moment-card ${good ? "good" : "soft"}`, label: word, on: go },
        art,
        h("span", { class: "moment-word", text: word }),
        answer.gift ? h("span", { class: "moment-sub", text: `${answer.gift.name} ${{ doors: "doors", hill: "hill", welcome: "welcome" }[answer.gift.shelf]}` }) : null,
        answer.secondsAdded > 0 ? h("span", { class: "chip more-time", label: "More time" }, ic("clock", 18), h("span", { text: `+${clockText(answer.secondsAdded)}` })) : null,
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".moment-card")?.focus({ preventScroll: true })
    after(MOMENT_S + (answer.gift ? 0.6 : 0), go, "moment")
  }

  // ─── Hills ─────────────────────────────────────────────────────────────────

  function showHills(world = hillsWorld, moon = hillsMoon): void {
    cancelWaits()
    hudEl.hidden = true
    const s = seam.save
    hillsWorld = world
    hillsMoon = moon && moonOpen(s, world)
    const w = WORLDS[world] as (typeof WORLDS)[number]
    const tabs = h(
      "div",
      { class: "tabs worlds", attrs: { role: "tablist" } },
      ...WORLDS.map((x, i) => {
        const open = hillOpen(s, i * PER_WORLD, false)
        return h(
          "button",
          { class: `tab${i === world ? " on" : ""}`, label: open ? x.name : `${x.name}, locked`, attrs: { role: "tab", "aria-selected": String(i === world) }, on: () => {
            sound.click()
            showHills(i, hillsMoon)
            screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
          } },
          h("span", { text: String(i + 1) }),
          open ? null : ic("lock", 11),
        )
      }),
    )
    const canMoon = moonOpen(s, world)
    const toggle = canMoon
      ? h("button", { class: `moon-toggle${hillsMoon ? " on" : ""}`, label: hillsMoon ? "By day" : "By moonlight", on: () => (sound.click(), showHills(world, !hillsMoon)) }, ic(hillsMoon ? "sun" : "moon", 24))
      : null
    const list = hillsMoon ? s.moon : s.day
    const next = nextHill(s)
    const cells = Array.from({ length: PER_WORLD }, (_, i) => {
      const index = world * PER_WORLD + i
      const hill = hillAt(index, hillsMoon) as Hill
      const open = hillOpen(s, index, hillsMoon)
      const n = list[index] ?? 0
      const chosen = open && index === next.index && hillsMoon === next.moon
      const half = keptGame(s, { mode: "hill", index, moon: hillsMoon, seed: 0 }) !== null
      return h(
        "button",
        { class: `hill-door${open ? "" : " locked"}${chosen ? " chosen" : ""}`, disabled: !open, label: open ? `Hill ${hill.number}, ${hill.name}, ${n} of 3 daisies${half ? ", go on" : ""}` : `Hill ${hill.number}, locked`, on: () => startHill(index, hillsMoon) },
        doorCard(hill, open),
        h("span", { class: "hill-name", text: hill.name }),
        // The one to play next lies on gold in both schemes.
        daisies(n, 17, chosen ? "#4a2c26" : undefined),
        // Someone is still waiting behind these doors.
        half ? h("span", { class: "tick half" }, ic("ajar", 26)) : null,
      )
    })
    setScreen("hills", h("div", { class: "topbar" }, tabs, closeX(() => showHome())), h("div", { class: "world-head" }, h("div", { class: "world-name", text: hillsMoon ? `${w.name} by moonlight` : w.name }), toggle, badge("daisy", String(totalDaisies(s)), "Daisies")), h("div", { class: "fill" }, h("div", { class: "hill-grid" }, ...cells)))
  }

  /** A hill's own door: open on one of its pictures, shut while locked. */
  const doorCard = (hill: Hill, open: boolean) => icon(92, (g, s) => {
    g.translate(s / 2, s / 2)
    const w = s * 0.72
    const hh = s * 0.86
    if (!open) {
      g.globalAlpha = 0.55
      drawDoor(g, "painted", hill.index, w, hh)
      g.globalAlpha = 1
      g.translate(-s * 0.16, s * 0.02)
      paintIcon(g, "lock", s * 0.32, "#fff6e0")
      return
    }
    const rng = new Rng(hill.setup.seed)
    const set = setOf(hill.setup.set)
    drawDoor(g, "painted", hill.index, w, hh)
    g.beginPath()
    g.ellipse(0, -hh * 0.04, w * 0.4, w * 0.4, 0, 0, Math.PI * 2)
    g.fillStyle = hill.moon ? "#ffe2a0" : "#fff0c8"
    g.fill()
    g.lineWidth = s * 0.02
    g.strokeStyle = "#3b2420"
    g.stroke()
    g.translate(0, -hh * 0.04)
    drawPic(g, { set: hill.setup.set, i: rng.int(sizeOf(set)), tone: rng.int(5) }, w * 0.29)
  }, "door-card")

  // ─── Friends ───────────────────────────────────────────────────────────────

  function showFriends(at = friendAt): void {
    cancelWaits()
    hudEl.hidden = true
    const s = seam.save
    friendAt = at >= 0 && friendOpen(s, at) ? at : Math.max(0, FRIENDS.findLastIndex((_, i) => friendOpen(s, i)))
    const f = FRIENDS[friendAt] as Friend
    const r = s.friends[f.id] ?? { w: 0, l: 0, y: 0 }
    const row = h(
      "div",
      { class: "friend-row" },
      ...FRIENDS.map((x, i) => {
        const open = friendOpen(s, i)
        return h(
          "button",
          { class: `friend-pick${i === friendAt ? " chosen" : ""}${open ? "" : " locked"}`, disabled: !open, label: open ? x.name : `Someone new: win with ${FRIENDS[i - 1]?.name} first`, on: () => {
            sound.click()
            sound.voice(folkIndex(x), 0.08, 0)
            showFriends(i)
          } },
          open
            ? face(folkIndex(x), 48)
            : icon(48, (g, z) => {
                g.translate(z / 2, z / 2)
                g.scale(z * 0.4, z * 0.4)
                silhouette(g, x.folk, scheme() === "dark" ? "rgba(255,240,210,0.3)" : "rgba(96,58,44,0.35)")
              }),
          (s.friends[x.id]?.w ?? 0) > 0 ? h("span", { class: "tick" }, ic("daisy", 16)) : null,
        )
      }),
    )
    const yards = h(
      "div",
      { class: "yards" },
      ...YARDS.map((y, i) =>
        h("button", { class: `yard${i === 0 ? " primary" : " primary alt"}`, label: `${y.name}: ${y.cells} doors`, on: () => (sound.click(), startMatch(f.id, y.id)) }, h("span", { class: "yard-name", text: y.name }), h("span", { class: "yard-doors", text: keptGame(s, { mode: "friend", who: f.id, yard: y.id, seed: 0, first: 0 }) ? "Go on" : `${y.cells} doors` }), (r.y & (1 << i)) !== 0 ? h("span", { class: "tick" }, ic("daisy", 18)) : null),
      ),
    )
    setScreen(
      "friends",
      h("div", { class: "topbar" }, h("div", { class: "bar-title", text: "Friends" }), closeX(() => showHome())),
      h(
        "div",
        { class: "fill friend-stage" },
        h("div", { class: "friend-big" }, icon(200, (g, z) => {
          drawDoorway(g, z)
          g.translate(z / 2, z * 0.56)
          g.scale(z * 0.34, z * 0.34)
          drawFolk(g, f.folk, "happy")
        }, "friend-portrait"), h("div", { class: "friend-words" }, h("div", { class: "friend-name", text: f.name }), h("div", { class: "friend-manner", text: f.manner }), h("div", { class: "friend-tally" }, h("span", { class: "chip", text: r.w + r.l === 0 ? "New here" : `You ${r.w} · ${f.name} ${r.l}` })))),
        yards,
        row,
      ),
    )
  }
  /** A warm doorway behind a portrait. */
  const drawDoorway = (g: CanvasRenderingContext2D, z: number) => {
    const fill = g.createRadialGradient(z / 2, z * 0.42, z * 0.05, z / 2, z / 2, z * 0.6)
    fill.addColorStop(0, "#fff3cf")
    fill.addColorStop(1, "#edba70")
    g.beginPath()
    g.moveTo(z * 0.1, z * 0.96)
    g.lineTo(z * 0.1, z * 0.44)
    g.ellipse(z / 2, z * 0.44, z * 0.4, z * 0.41, 0, Math.PI, 0)
    g.lineTo(z * 0.9, z * 0.96)
    g.closePath()
    g.fillStyle = fill
    g.fill()
    g.lineWidth = z * 0.03
    g.strokeStyle = "#8a5a3c"
    g.stroke()
    g.clip()
  }

  // ─── The village, the picture book, the errands ────────────────────────────

  const villageArt = h("canvas", { class: "village-art", attrs: { "aria-hidden": "true" } })
  function showVillage(tab: VillageTab = villageTab): void {
    cancelWaits()
    hudEl.hidden = true
    villageTab = tab
    const s = seam.save
    const names: Record<VillageTab, [string, IconName]> = { village: ["Village", "village"], book: ["Pictures", "book"], errands: ["Errands", "flower"] }
    const tabs = h(
      "div",
      { class: "tabs named", attrs: { role: "tablist" } },
      ...(["village", "book", "errands"] as const).map((t) =>
        h("button", { class: `tab${t === tab ? " on" : ""}`, attrs: { role: "tab", "aria-selected": String(t === tab) }, label: names[t][0], on: () => {
          sound.click()
          showVillage(t)
          screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
        } }, ic(names[t][1], 22), h("span", { class: "tab-word", text: names[t][0] })),
      ),
    )
    const top = h("div", { class: "topbar" }, tabs, closeX(() => showHome()))
    if (tab === "village") {
      const out = outToday(today(), s.village)
      seam.sawThings()
      const plots = FOLK.map((_, i) => {
        const pairs = s.village[i] ?? 0
        const doing = out.get(i) ?? null
        const b = h("button", { class: "plot", label: pairs > 0 ? `${familyName(i)}, ${TIER_NAMES[tierOf(pairs) - 1]}` : "An empty plot", on: () => (pairs > 0 ? sound.voice(i, 0.09, 0) : sound.click(), visit(i)) }, house(i, tierOf(pairs), 150, "house", gardenOf(s.garden, i), doing), isLoved(s.garden, i) ? ic("heart", 22) : null)
        return b
      })
      setScreen("village", villageArt, top, h("div", { class: "plots" }, ...plots))
      placeVillage()
      return
    }
    if (tab === "book") {
      const set = SETS[bookPage] as (typeof SETS)[number]
      const n = sizeOf(set)
      const turn = (d: number) => {
        sound.click()
        bookPage = (bookPage + d + SETS.length) % SETS.length
        showVillage("book")
        screenEl.querySelector<HTMLButtonElement>(d < 0 ? ".turn.prev" : ".turn.nxt")?.focus({ preventScroll: true })
      }
      const grid = h("div", { class: `pages n${n > 25 ? "big" : n > 20 ? "mid" : "small"}` })
      for (let i = 0; i < n; i++) {
        const met = bookHas(s, set.id, i)
        grid.append(h("span", { class: `leaf${met ? "" : " blank"}` }, met ? picture({ set: set.id, i, tone: i % 5 }, 64, "leaf-art") : h("i")))
      }
      setScreen(
        "village",
        top,
        h("div", { class: "page-head" }, h("button", { class: "round-btn turn prev", label: "Page before", on: () => turn(-1) }, flip(ic("next", 22))), h("div", { class: "page-title" }, h("div", { class: "page-name", text: set.name }), h("div", { class: "page-count", text: `${bookCount(s, set.id)} of ${n}` })), h("button", { class: "round-btn turn nxt", label: "Next page", on: () => turn(1) }, ic("next", 22))),
        h("div", { class: "fill" }, grid),
        h("div", { class: "page-foot", text: `${bookFound(s)} of ${bookTotal} pictures met` }),
      )
      return
    }
    const more = flowersToThing(s.flowers)
    const rows = s.errands.map((e) => {
      const bar = h("span", { class: "grow" }, h("i"))
      ;(bar.firstElementChild as HTMLElement).style.width = `${Math.round((e.have / e.need) * 100)}%`
      const art = e.k === "folk" ? face(e.who, 48) : ic(({ pairs: "pair", streak: "streak", clean: "daisy", friend: "friends", walk: "walk" } as const)[e.k], 44)
      return h("div", { class: `errand${e.have >= e.need ? " met" : ""}` }, art, h("div", { class: "errand-words" }, h("div", { class: "errand-text", text: errandText(e) }), h("div", { class: "errand-line" }, bar, h("span", { class: "errand-count", text: `${e.have}/${e.need}` }))))
    })
    setScreen(
      "village",
      top,
      h("div", { class: "fill" }, h("div", { class: "errands" }, h("div", { class: "errand-head" }, garden(s.flowers), h("div", { class: "errand-words" }, h("div", { class: "errand-flowers", text: s.flowers === 1 ? "1 flower planted" : `${format(s.flowers)} flowers planted` }), h("div", { class: "errand-note", text: more === null ? "Each errand plants one more." : more === 1 ? "One more brings a new thing" : `${more} more bring a new thing` }))), ...rows)),
    )
  }
  /** Every flower planted so far, up to a meadow full: each keeps its place as more come. */
  const garden = (planted: number) => {
    const w = 440
    const hh = 128
    const c = h("canvas", { class: "garden", attrs: { width: String(w * 2), height: String(hh * 2), "aria-hidden": "true" } })
    const g = c.getContext("2d")
    if (!g) return c
    g.scale(2, 2)
    paintHill(g, { w, h: hh, wide: false, bar: { x: 0, y: 0, w: 0, h: 0 }, strip: { x: 0, y: 0, w: 0, h: 0 }, board: { x: 0, y: 40, w, h: 84 }, cols: 6, rows: 2, cw: w / 6, ch: 42, dw: 30, dh: 34 }, { palette: paletteOf(seam.wearing("hill"), scheme()), look: "meadow", scheme: scheme(), seed: 5, holes: false })
    const rng = new Rng(19)
    const beds = Array.from({ length: Math.min(150, planted) }, () => ({ x: 12 + rng.next() * (w - 24), y: 66 + rng.next() * 56, c: rng.pick(["#ff9ec2", "#ffffff", "#ffd84a", "#c49cff", "#ff8f7a"]) }))
    for (const b of beds.sort((a, z) => a.y - z.y)) flower(g, b.x, b.y, 15 + (b.y - 66) * 0.2, b.c, "#3f7f3f")
    return c
  }
  const flip = (el: HTMLElement) => {
    el.style.transform = "scaleX(-1)"
    return el
  }

  /** The village's hill, its plots on the terraces, and every flower planted. */
  function placeVillage(): void {
    if (screen !== "village" || villageTab !== "village") return
    const w = screenEl.clientWidth
    const hh = screenEl.clientHeight
    if (w < 10 || hh < 10) return
    const inset = insets()
    const top = inset.top + 66
    const area = { top, right: inset.right, bottom: inset.bottom + 4, left: inset.left }
    const W = w - area.left - area.right - 12
    const H = hh - area.top - area.bottom
    // The street plan that lets the houses stand biggest.
    const room = (n: number) => Math.min((W / n) * 1.12, ((H - 8) / Math.ceil(20 / n)) * 1.02)
    const cols = [4, 5, 7, 10].reduce((a, b) => (room(b) > room(a) ? b : a))
    const rows = Math.ceil(20 / cols)
    const l = { w, h: hh, wide: false, bar: { x: 0, y: 0, w: 0, h: 0 }, strip: { x: 0, y: 0, w: 0, h: 0 }, board: { x: area.left + 6, y: area.top + 8, w: W, h: H - 8 }, cols, rows, cw: W / cols, ch: (H - 8) / rows, dw: 40, dh: 46 }
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    villageArt.width = Math.round(w * dpr)
    villageArt.height = Math.round(hh * dpr)
    const g = villageArt.getContext("2d")
    if (!g) return
    g.scale(dpr, dpr)
    const palette = paletteOf(seam.wearing("hill"), scheme())
    paintHill(g, l, { palette, look: "meadow", scheme: scheme(), seed: 41, holes: false })
    const size = Math.min(l.cw * 1.12, l.ch * 1.02, 215)
    const rng = new Rng(77)
    for (let i = 0; i < Math.min(160, seam.save.flowers); i++) {
      const row = rng.int(rows)
      flower(g, l.board.x + rng.next() * W, l.board.y + (row + 0.9 + rng.next() * 0.12) * l.ch, 6 + rng.next() * 5, rng.pick(["#ff9ec2", "#ffffff", "#ffd84a", "#c49cff", "#ff8f7a"]), "#3f7f3f")
    }
    const plots = screenEl.querySelectorAll<HTMLElement>(".plot")
    // Seven to a row leaves one short: the last row stands in the middle.
    const short = rows * cols - 20
    plots.forEach((el, i) => {
      const c = cellCenter(l, i)
      const shift = Math.floor(i / cols) === rows - 1 ? (short * l.cw) / 2 : 0
      const bw = Math.max(44, l.cw - 2)
      const bh = Math.max(44, l.ch - 2)
      Object.assign(el.style, { left: `${c.x + shift - bw / 2}px`, top: `${l.board.y + Math.floor(i / cols) * l.ch + 1}px`, width: `${bw}px`, height: `${bh}px` })
      el.style.setProperty("--s", `${size}px`)
    })
  }

  /** Things to a page of the basket. */
  const PAGE = 10
  let basketPage = 0
  /** A visit: the house and its garden, what they are up to today, and the basket of things to set out. */
  function visit(i: number, fresh = true, said: string | null = null, glad = false): void {
    const s = seam.save
    const pairs = s.village[i] ?? 0
    const tier = tierOf(pairs)
    const next = nextTier(pairs)
    const doing = outToday(today(), s.village).get(i) ?? null
    const garden = gardenOf(s.garden, i)
    const W = 330
    const H = 190
    const scene = h("canvas", { class: "scene", attrs: { width: String(W * 2), height: String(H * 2), "aria-hidden": "true" } })
    const g = scene.getContext("2d")
    if (g) {
      g.scale(2, 2)
      paintHill(g, { w: W, h: H, wide: false, bar: { x: 0, y: 0, w: 0, h: 0 }, strip: { x: 0, y: 0, w: 0, h: 0 }, board: { x: 0, y: 70, w: W, h: 100 }, cols: 3, rows: 1, cw: W / 3, ch: 100, dw: 40, dh: 46 }, { palette: paletteOf(seam.wearing("hill"), scheme()), look: "meadow", scheme: scheme(), seed: 31 + i, holes: false })
      const k = Math.min(64, 164 / (0.94 - houseTop(i, tier)))
      g.save()
      g.translate(W / 2, 178 - k * 0.92)
      g.scale(k, k)
      drawHouse(g, i, tier, glad || doing !== null)
      g.restore()
      garden.forEach((thing, n) => {
        const x = W * (n === 0 ? 0.86 : 0.14)
        g.save()
        g.translate(x, 148)
        g.scale(33, 33)
        if (thing === null) {
          g.beginPath()
          g.ellipse(0, 0.62, 0.86, 0.3, 0, 0, Math.PI * 2)
          g.fillStyle = "rgba(255,250,235,0.2)"
          g.fill()
          g.setLineDash([0.2, 0.16])
          g.lineWidth = 0.07
          g.strokeStyle = "rgba(255,250,235,0.85)"
          g.stroke()
        } else drawGardenThing(g, thing)
        g.restore()
      })
      if (glad) {
        const n = garden.findIndex((t) => t !== null && loves(i, t))
        const x = W * (n === 0 ? 0.68 : 0.32)
        g.save()
        g.translate(x, 158)
        g.scale(21, 21)
        drawFolk(g, FOLK[i] as Folk, "happy")
        g.restore()
      } else if (doing) outside(g, i, doing, W * 0.34, 158, 20)
    }
    const put = (thing: number) => {
      const r = seam.setOut(i, thing)
      if (!r) return
      if (r === "loved") {
        sound.good()
        sound.voice(i, 0.12, 0.2)
      } else if (r === "set") sound.shut()
      else sound.click()
      visit(i, false, r === "loved" ? lines.loved(familyName(i)) : r === "set" ? lines.placed(thingName(thing)) : "Back in the basket.", r === "loved")
    }
    // Here, then in the basket, then in someone else's garden.
    const rank = (t: number) => {
      const at = whereIs(s.garden, t)
      return at === i ? 0 : at === null ? 1 : 2
    }
    const things = Array.from({ length: seam.things }, (_, t) => t)
    if (fresh) {
      basketOrder = [...things].sort((a, b) => rank(a) - rank(b) || b - a)
      basketPage = 0
    }
    const pages = Math.max(1, Math.ceil(basketOrder.length / PAGE))
    basketPage = Math.min(basketPage, pages - 1)
    const spots = pairs === 0 ? [] : garden.map((thing, n) => (thing === null ? null : h("button", { class: `spot s${n}`, label: `${thingName(thing)}: take it in`, on: () => put(thing) })))
    const turn = (d: number) => {
      sound.click()
      basketPage = (basketPage + d + pages) % pages
      visit(i, false, said, glad)
      sheetEl.querySelector<HTMLButtonElement>(d < 0 ? ".turn.prev" : ".turn.nxt")?.focus({ preventScroll: true })
    }
    const basket = pairs === 0 ? null : basketOrder.length === 0 ? h("div", { class: "basket-none", text: "Plant flowers with errands, and things will come." }) : h(
      "div",
      { class: "basket" },
      ...basketOrder.slice(basketPage * PAGE, basketPage * PAGE + PAGE).map((t) => {
        const at = whereIs(s.garden, t)
        return h("button", { class: `thing${at === i ? " chosen" : ""}`, label: `${thingName(t)}${at === i ? ": take it in" : at === null ? ": set it out" : `, with ${familyName(at)}: bring it here`}`, attrs: { "data-thing": String(t) }, on: () => {
          put(t)
          sheetEl.querySelector<HTMLButtonElement>(`[data-thing="${t}"]`)?.focus({ preventScroll: true })
        } }, thingIcon(t, 44), at !== null && at !== i ? face(at, 20, "open", "icon at") : null)
      }),
    )
    const bar = h("span", { class: "grow" }, h("i"))
    ;(bar.firstElementChild as HTMLElement).style.width = `${next ? Math.round(((pairs - next.from) / (next.need - next.from)) * 100) : 100}%`
    const say = said ?? (doing ? `${doing.say}.` : pairs > 0 ? aboutFolk(i) : "Match a pair for them and they will come.")
    const content = h(
      "div",
      { class: `sheet-card visit${fresh ? "" : " still"}` },
      h("div", { class: "scene-box" }, scene, ...spots, glad ? h("div", { class: "hearts" }, ic("heart", 30), ic("heart", 22), ic("heart", 26)) : null),
      closeX(() => closeSheet()),
      h(
        "div",
        { class: "visit-side" },
        h("div", { class: "family-name", text: pairs > 0 ? familyName(i) : "Not moved in yet" }),
        h("div", { class: "family-about", text: said ? say : pairs > 0 && doing ? `${say} ${aboutFolk(i)}` : say }),
        basket,
        h(
          "div",
          { class: "visit-foot" },
          pages > 1 ? h("button", { class: "round-btn turn prev", label: "Page before", on: () => turn(-1) }, flip(ic("next", 20))) : null,
          h("div", { class: "visit-next" }, h("div", { class: "errand-line" }, bar, h("span", { class: "errand-count", text: next ? `${pairs}/${next.need}` : format(pairs) })), h("div", { class: "family-next", text: next ? `Next: ${(TIER_NAMES[tier] as string).toLowerCase()}` : "As fine as a house can be" })),
          pages > 1 ? h("button", { class: "round-btn turn nxt", label: "Next page", on: () => turn(1) }, ic("next", 20)) : null,
        ),
      ),
    )
    if (fresh) {
      openSheet(content)
      onSheetClosed = () => {
        if (screen !== "village") return
        showVillage("village")
        screenEl.querySelectorAll<HTMLButtonElement>(".plot")[i]?.focus({ preventScroll: true })
      }
    } else sheetEl.replaceChildren(content)
  }
  let basketOrder: number[] = []

  // ─── Looks ─────────────────────────────────────────────────────────────────

  const swatch = (item: Item, size: number) => icon(size, (g, s) => {
    if (item.shelf !== "welcome") {
      // Out to the edges: on a small phone every pixel of a sample counts.
      g.translate(s / 2, s / 2)
      g.scale(1.16, 1.16)
      g.translate(-s / 2, -s / 2)
    }
    if (item.shelf === "doors") {
      for (const [x, tone, k] of [[0.28, 0, 0.84], [0.72, 1, 0.84], [0.5, 2, 1]] as const) {
        g.save()
        g.translate(x * s, s * (0.5 + (1 - k) * 0.2))
        drawDoor(g, item.id, tone, s * 0.44 * k, s * 0.56 * k)
        g.restore()
      }
    } else if (item.shelf === "hill") {
      g.beginPath()
      g.roundRect(s * 0.08, s * 0.14, s * 0.84, s * 0.72, s * 0.12)
      g.save()
      g.clip()
      g.translate(s * 0.08, s * 0.14)
      paintHill(g, { w: s * 0.84, h: s * 0.72, wide: false, bar: { x: 0, y: 0, w: 0, h: 0 }, strip: { x: 0, y: 0, w: 0, h: 0 }, board: { x: 0, y: s * 0.3, w: s * 0.84, h: s * 0.44 }, cols: 3, rows: 2, cw: s * 0.28, ch: s * 0.21, dw: s * 0.12, dh: s * 0.15 }, { palette: paletteOf(item.id, scheme()), look: "meadow", scheme: scheme(), seed: 12, holes: false })
      for (const [x, y, tone] of [[0.22, 0.42, 0], [0.62, 0.4, 1], [0.42, 0.6, 2]] as const) {
        g.save()
        g.translate(x * s, y * s)
        drawDoor(g, "painted", tone, s * 0.13, s * 0.16)
        g.restore()
      }
      g.restore()
      g.lineWidth = s * 0.02
      g.strokeStyle = "#3b2420"
      g.beginPath()
      g.roundRect(s * 0.08, s * 0.14, s * 0.84, s * 0.72, s * 0.12)
      g.stroke()
    } else {
      // On the hill, where it will be seen: bubbles and pale petals are lost on paper.
      const p = paletteOf("green", scheme())
      g.beginPath()
      g.roundRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96, s * 0.14)
      const fill = g.createLinearGradient(0, 0, 0, s)
      fill.addColorStop(0, p.grass[0])
      fill.addColorStop(1, p.grass[1])
      g.fillStyle = fill
      g.fill()
      g.lineWidth = s * 0.02
      g.strokeStyle = "#3b2420"
      g.stroke()
      g.translate(s * 0.06, s * 0.06)
      view.fx.sample(g, item.id as Welcome, s * 0.88)
    }
  }, "swatch-art")

  const EARN_ICON: Record<string, IconName> = { daisies: "daisy", families: "village", flowers: "flower", walk: "walk", daily: "today", wins: "friends" }
  function showLooks(at: Shelf = shelf): void {
    cancelWaits()
    hudEl.hidden = true
    shelf = at
    const tabs = h(
      "div",
      { class: "tabs named", attrs: { role: "tablist" } },
      ...SHELVES.map(([id, name]) => h("button", { class: `tab${id === shelf ? " on" : ""}`, attrs: { role: "tab", "aria-selected": String(id === shelf) }, on: () => {
        sound.click()
        showLooks(id)
        screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
      } }, h("span", { text: name }))),
    )
    const wearing = seam.wearing(shelf)
    const cells = seam.shop(shelf).map((e) => look(e, wearing))
    const balance = arcade.wallet.balance
    setScreen("looks", h("div", { class: "topbar" }, tabs, closeX(() => showHome())), balance === null ? null : h("div", { class: "wallet" }, h("div", { class: "badge", label: `${format(balance)} points`, attrs: { role: "img" } }, h("span", { class: "coin" }), h("span", { text: format(balance) }))), h("div", { class: "fill" }, h("div", { class: "look-grid" }, ...cells)))
  }
  function look(e: ShopItem, wearing: string): HTMLElement {
    const { item } = e
    const on = item.id === wearing
    const goal = !e.have && item.earn ? progressOf(seam.save, item.earn) : null
    const kind = item.earn ? (Object.keys(item.earn)[0] as string) : ""
    const label = on ? `${item.name}, up now` : e.have ? `${item.name}: put up` : `${item.name}: ${goal?.[0]} of ${goal?.[1]} ${kind}${e.price !== null ? `, or ${e.price} points` : ""}`
    return h(
      "button",
      { class: `look${on ? " chosen" : ""}${e.have ? "" : " locked"}`, label, disabled: e.action === null, on: () => void takeLook(e) },
      swatch(item, 104),
      h("span", { class: "look-name", text: item.name }),
      on
        ? h("span", { class: "look-foot" }, ic("check", 18, "#4a2c26"))
        : e.have
          ? h("span", { class: "look-foot" })
          : h("span", { class: "look-foot" }, goal ? h("span", { class: "earn" }, ic(EARN_ICON[kind] ?? "daisy", 18), h("span", { text: `${goal[0]}/${goal[1]}` })) : null, e.price === null ? null : h("span", { class: `price${e.action === "buy" ? "" : " short"}` }, h("span", { class: "coin" }), h("span", { text: format(e.price) }))),
    )
  }
  async function takeLook(e: ShopItem): Promise<void> {
    if (e.action === "wear") {
      seam.wear(e.item.shelf, e.item.id)
      sound.good()
    } else if (e.action === "buy") {
      const r = await seam.buy(e.item.shelf, e.item.id)
      if (arcade.over) return
      if (r === "bought") sound.good()
    }
    view.repaint()
    if (screen === "looks") {
      showLooks()
      screenEl.querySelector<HTMLButtonElement>(".look.chosen")?.focus({ preventScroll: true })
    }
  }

  // ─── The end of the visit ──────────────────────────────────────────────────

  function showEnd(): void {
    hudEl.hidden = true
    closeSheet()
    const v = seam.visit
    const rows: HTMLElement[] = []
    const row = (name: IconName, text: string, n: number) => {
      if (n > 0) rows.push(h("div", { class: "end-row" }, ic(name, 26), h("span", { text }), h("strong", { text: format(n) })))
    }
    row("pair", v.pairs === 1 ? "Pair found" : "Pairs found", v.pairs)
    row("daisy", "New daisies", v.daisies)
    row("village", "Families moved in", v.moved)
    row("book", "New pictures", v.pictures)
    row("friends", "Matches won", v.wins)
    setScreen(
      "end",
      h("div", { class: "card end-card" }, h("div", { class: "card-main" }, h("div", { class: "card-title", text: "Lights out on the hill" }), icon(150, (g, s) => {
        g.translate(s / 2, s * 0.56)
        g.scale(s * 0.45, s * 0.45)
        drawNod(g, "asleep")
      }, "end-nod"), ...rows.slice(0, 4), newestGame(seam.save) ? h("div", { class: "card-said", text: "Your doors will wait just as they are." }) : null)),
    )
  }

  // ─── Sheets ────────────────────────────────────────────────────────────────

  let focusBefore: Element | null = null
  /** What the screen under a sheet does once it has gone. */
  let onSheetClosed: (() => void) | null = null
  function openSheet(content: HTMLElement): void {
    focusBefore = document.activeElement
    sheetOpen = true
    sheetEl.hidden = false
    sheetEl.replaceChildren(content)
    content.querySelector<HTMLButtonElement>("button.primary, .close-x")?.focus({ preventScroll: true })
  }
  function closeSheet(): void {
    if (!sheetOpen) return
    sheetOpen = false
    const after = onSheetClosed
    onSheetClosed = null
    sheetEl.hidden = true
    sheetEl.replaceChildren()
    if (focusBefore instanceof HTMLElement && focusBefore.isConnected) focusBefore.focus({ preventScroll: true })
    else canvas.focus({ preventScroll: true })
    after?.()
  }
  function openMenu(): void {
    if (screen !== "play" || !game || arcade.over || sheetOpen) return
    // The last door is open and the card on its way: let it come.
    if (game.over) {
      hurry()
      return
    }
    sound.click()
    const c = current as Current
    const s = seam.save.errands.find((e) => e.have < e.need)
    openSheet(
      h(
        "div",
        { class: "sheet-card menu" },
        h("div", { class: "menu-title", text: c.name }),
        h("button", { class: "primary", on: () => (sound.click(), closeSheet()) }, lit("play", 22), h("span", { text: "Back to the doors" })),
        h("button", { class: "secondary", on: () => (sound.click(), restart()) }, ic("again", 22), h("span", { text: c.ref.mode === "walk" ? "New walk" : "Start again" })),
        h("button", { class: "secondary", on: () => (sound.click(), leave(c.hill ? "hills" : c.friend ? "friends" : "home")) }, ic(c.hill ? "hills" : c.friend ? "friends" : "home", 24), h("span", { text: c.hill ? "Hills" : c.friend ? "Friends" : "Home" })),
        s ? h("div", { class: "menu-errand" }, ic("flower", 20), h("span", { text: errandText(s) }), h("strong", { text: `${s.have}/${s.need}` })) : null,
      ),
    )
  }
  function restart(): void {
    const c = current
    if (!c || !game) return
    if (c.ref.mode === "walk" && c.ref.pairs + game.found > 0) seam.finishWalk(c.ref.pairs + game.found, c.ref.was)
    else seam.leave()
    seam.forget(c.ref)
    closeSheet()
    again()
  }
  sheetEl.addEventListener("click", (event) => {
    if (event.target === sheetEl) closeSheet()
  })

  // ─── Input ─────────────────────────────────────────────────────────────────

  canvas.tabIndex = -1
  const spot = (event: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: event.clientX - r.left, y: event.clientY - r.top }
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (arcade.over || arcade.paused || (event.pointerType === "mouse" && event.button !== 0)) return
    if (screen === "home") {
      // On the title, the whole hill is a Play button.
      playNext()
      return
    }
    if (screen !== "play" || sheetOpen) return
    const p = spot(event)
    hurry()
    if (view.interactive) view.touch(p.x, p.y)
  })
  canvas.addEventListener("pointermove", (event) => {
    if (screen !== "play" || arcade.paused || !view.interactive || event.pointerType !== "mouse") return
    const p = spot(event)
    view.hover(p.x, p.y)
  })
  /** A touch while the hill is finishing, or a friend is thinking: get on with it. */
  function hurry(): void {
    for (const w of waits) {
      if (w.key === "finish" && w.t < 0.9) w.t = 0
      if (w.key === "friend") w.t = Math.min(w.t, 0.18)
    }
  }

  window.addEventListener("pointerdown", () => document.documentElement.removeAttribute("data-keys"), true)
  window.addEventListener("keydown", (event) => {
    document.documentElement.setAttribute("data-keys", "")
    if (arcade.over || arcade.paused || event.metaKey || event.ctrlKey || event.altKey) return
    const onButton = event.target instanceof HTMLButtonElement
    if (event.key === "Escape") {
      if (sheetOpen) closeSheet()
      else if (screen === "play") openMenu()
      else if (covered()) showHome()
      return
    }
    if (screen === "play" && !sheetOpen) {
      if (onButton && (event.key === " " || event.key === "Enter")) return
      if (event.key === "n" || event.key === "N" || event.key === "h") {
        wakeNod()
        return
      }
      if (event.key === " " || event.key === "Enter") hurry()
      if (view.interactive ? view.key(event.key) : event.key.startsWith("Arrow") || event.key === " ") {
        event.preventDefault()
        if (onButton) canvas.focus({ preventScroll: true })
      }
      return
    }
    if (event.key.startsWith("Arrow")) {
      event.preventDefault()
      steer(event.key)
      return
    }
    if ((event.key === " " || event.key === "Enter") && !onButton) {
      event.preventDefault()
      if (screen === "home") playNext()
      else (sheetOpen ? sheetEl : screenEl).querySelector<HTMLButtonElement>("button.primary, .moment-card, .chosen")?.click()
    }
  })

  /** On the menus the arrows go to the nearest button that way. */
  function steer(key: string): void {
    const list = [...(sheetOpen ? sheetEl : screenEl).querySelectorAll<HTMLButtonElement>("button:not(:disabled)")]
    const at = document.activeElement
    if (!(at instanceof HTMLButtonElement) || !list.includes(at)) {
      list[0]?.focus({ preventScroll: true })
      return
    }
    const a = at.getBoundingClientRect()
    const dx = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0
    const dy = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0
    let best: HTMLButtonElement | null = null
    let cost = Number.POSITIVE_INFINITY
    for (const b of list) {
      if (b === at) continue
      const r = b.getBoundingClientRect()
      const x = r.left + r.width / 2 - a.left - a.width / 2
      const y = r.top + r.height / 2 - a.top - a.height / 2
      const along = x * dx + y * dy
      if (along < 8) continue
      const c = along + (Math.abs(x * dy) + Math.abs(y * dx)) * 2.2
      if (c < cost) {
        cost = c
        best = b
      }
    }
    if (best) {
      best.focus({ preventScroll: true })
      sound.step()
    }
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  // For the checks (tools/layout.ts, tools/shots.ts): a pilot that plays, and ways to far places.
  type Test = {
    pilot?: "perfect" | "young" | null
    pace?: number
    relayout?: () => void
    hill?: (n: number, moon?: boolean) => void
    walk?: () => void
    friend?: (who: string, yard: YardId) => void
    /** Where each card is, and which go together: for a script's own taps. */
    peek?: () => { mates: readonly number[]; done: readonly number[]; open: readonly number[]; over: string | null; turn: number; at: { x: number; y: number }[]; settled: boolean; reach: { w: number; h: number; foot: number } } | null
  }
  const holder = globalThis as { peekaburrowTest?: Test }
  const test: Test = holder.peekaburrowTest ?? {}
  holder.peekaburrowTest = test
  test.relayout = () => {
    resize()
    placeVillage()
  }
  // Always dealt fresh.
  test.hill = (n, moon = false) => {
    const ref: Ref = { mode: "hill", index: n - 1, moon, seed: freshSeed() }
    seam.forget(ref)
    start(ref)
  }
  test.walk = () => {
    seam.forget(WALK)
    startWalk()
  }
  test.friend = (who, yard) => {
    seam.forget({ mode: "friend", who, yard, seed: 0, first: 0 })
    startMatch(who, yard)
  }
  test.peek = () => (game ? { mates: game.mateOf, done: game.done, open: game.open, over: game.over, turn: game.turn, at: game.at.map((_, c) => view.doorAt(c)), settled: view.settled, reach: { w: view.layout.cw, h: view.layout.ch, foot: view.foot } } : null)
  let pilotMind: Mind | null = null
  let pilotGame: Game | null = null
  let pilotClock = 0
  const fly = (dt: number) => {
    if (!test.pilot || !game || screen !== "play" || sheetOpen || game.over || !view.interactive || game.turn === 1) return
    if (pilotGame !== game) {
      pilotGame = game
      pilotMind = new Mind(CHILDREN[test.pilot], 9)
    }
    pilotClock += dt
    if (pilotClock < (test.pace ?? 0.3)) return
    pilotClock = 0
    const pick = (pilotMind as Mind).pick(game)
    pilotMind?.saw(pick)
    view.open(pick)
  }

  let hudClock = 0
  arcade.loop((dt) => {
    // With the menu open the hill holds its breath: no one plays on behind it.
    if (sheetOpen && screen === "play") {
      lastFrameAt = 0
      return
    }
    for (const w of [...waits]) {
      if (!waits.includes(w)) continue
      w.t -= dt
      if (w.t > 0) continue
      waits = waits.filter((x) => x !== w)
      w.run()
    }
    if (bubbleLeft > 0) {
      bubbleLeft -= dt
      if (bubbleLeft <= 0) hud?.say.classList.remove("on")
    }
    if (covered()) {
      lastFrameAt = 0
      return
    }
    fly(dt)
    view.update(dt)
    view.draw()
    govern(performance.now())
    if (screen !== "play" || !game) return
    idleFor += dt
    quiet += dt
    if (idleFor > 14 && quiet > 14 && !current?.friend && view.interactive) nodSays("idle")
    hudClock += dt
    if (hudClock > 0.2) {
      hudClock = 0
      refreshHud()
    }
  })

  // ─── Host events ───────────────────────────────────────────────────────────

  function applySettings(): void {
    const el = document.documentElement
    el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    el.setAttribute("data-scheme", scheme())
    view.calm = arcade.settings.reducedMotion
    view.fx.calm = arcade.settings.reducedMotion
    view.scheme = scheme()
  }
  /** Draw the screen up again as it is: the colors changed, or the points did. */
  function redraw(): void {
    if (screen === "home") showHome(true)
    else if (screen === "hills") showHills()
    else if (screen === "friends") showFriends()
    else if (screen === "village") showVillage()
    else if (screen === "looks") showLooks()
    else if (screen === "result") {
      if (card) renderCard(false)
      else showDark()
    } else if (screen === "play") {
      const said = hud?.say.textContent ?? ""
      const on = hud?.say.classList.contains("on") ?? false
      buildHud()
      if (hud) {
        hud.say.textContent = said
        hud.say.classList.toggle("on", on)
      }
    } else if (screen === "end") showEnd()
  }
  let schemeWas = ""
  arcade.on("settings", () => {
    applySettings()
    resize()
    if (schemeWas !== scheme()) {
      schemeWas = scheme()
      redraw()
      view.repaint()
      view.draw()
    }
    placeVillage()
  })
  arcade.on("wallet", () => {
    if (screen === "looks") showLooks()
  })
  arcade.on("owned", () => {
    if (screen === "looks") showLooks()
  })
  arcade.on("problems", () => {
    // An offer shows only while it can be taken.
    if (screen !== "result" || !game) return
    if (card) refreshOffer()
    else if (game.over === "dark" && !seam.asking && !seam.canRelight(game.relit)) endWalk()
  })
  arcade.on("warning", (seconds) => {
    if (seconds === 60 && screen === "play") bubble("Nearly bedtime for the hill.")
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play" && !graceSaid) {
      graceSaid = true
      bubble("Last few doors!", 4)
    }
    if (!arcade.clock.grace) graceSaid = false
  })
  let graceSaid = false
  arcade.on("pause", () => document.documentElement.setAttribute("data-paused", ""))
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
    lastFrameAt = 0
  })
  arcade.on("time-up", () => {
    cancelWaits()
    // A hill in progress is kept, and comes back next visit; its round ends here.
    if (game && current && !game.over) {
      keep()
      seam.endRound(current.ref.mode === "walk" ? current.ref.pairs + game.found : 0)
    } else if (game?.over && current && screen === "play") {
      // Finished as the time ran out: it still counts.
      seam.forget(current.ref)
      if (current.ref.mode === "walk") {
        const slipped = game.slips > 0
        if (game.over === "done") seam.walkOn(current.ref.pairs + game.found, slipped)
        seam.finishWalk(current.ref.pairs + game.found, current.ref.was)
      } else if (current.friend && current.ref.mode === "friend") seam.finishMatch(current.friend.id, current.ref.yard, game.scores[0], game.scores[1])
      else if (current.hill) seam.finishHill(current.hill, daisiesFor(game.setup, game.slips), game.slips)
      else if (current.ref.mode === "daily") seam.finishDaily(current.ref.date, daisiesFor(game.setup, game.slips), game.slips)
    } else if (game?.over === "dark" && current?.ref.mode === "walk" && seam.inRound) seam.finishWalk(current.ref.pairs + game.found, current.ref.was)
    else seam.endRound(0)
    seam.timeUp()
    view.interactive = false
    view.paw = null
    view.hand = null
    showEnd()
    view.draw()
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  applySettings()
  schemeWas = scheme()
  if (arcade.settings.stress) {
    const setup: Setup = { cells: 36, group: 2, set: "folk", near: 0, twists: { night: true }, hello: 0, seed: 7, lanterns: null, versus: false }
    game = new Game(setup)
    current = { ref: { mode: "hill", index: 47, moon: true, seed: 7 }, name: "The Great Muddle", look: "hollow", host: 0, hill: hillAt(47, true) as Hill, friend: null }
    screen = "play"
    screenEl.hidden = true
    view.interactive = false
    view.setGame(game, { look: "hollow", host: 0, stress: true })
    buildHud()
    resize()
    new ResizeObserver(() => resize()).observe(canvas)
    seam.beginRound()
    return
  }
  showHome()
  new ResizeObserver(() => {
    resize()
    placeVillage()
  }).observe(canvas)

  void (async () => {
    if ((await seam.load()) && screen === "home") {
      view.repaint()
      showHome(true)
    }
  })().catch((error: unknown) => console.error("[peekaburrow] could not load the save", error))
}
