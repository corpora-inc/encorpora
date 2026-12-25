// Peekaburrow: the screens, and the kit's events wired to them.
//
// Home (Play, Hills, Friends, Walk, Today, Village, Looks) → a hill → its
// card → the next. The save, rounds, offers and the shop live in `seam.ts`,
// tested against a fake Arcade; the hill in play lives in `play.ts`; this
// file draws the screens around them, out of arcade/parts/shell, and carries
// the friends' turns.

import type { Arcade } from "../../../../kit/src/index.ts"
import { listen } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh, Rng } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { badge, cardActions, cardSaid, cardTitle, chip, clockText, closeButton, collection, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, pager, playButton, points, progressBar, resultCard, Shell, syncOffer, tabs, tile, topbar, turnButton, wordmark } from "../../../../parts/shell/index.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { drawFolk, type Mood } from "../art/folk.ts"
import { drawGardenThing, drawProp, drawTrip } from "../art/garden.ts"
import { drawHouse, houseTop, silhouette } from "../art/house.ts"
import { drawDaisy, drawNod, type IconName, paintIcon } from "../art/icons.ts"
import { drawPic } from "../art/pictures.ts"
import { askedFor, type Errand, errandText } from "../core/errands.ts"
import { eased, FRIENDS, type Friend, folkIndex, friendById, matchSetup, YARDS, type YardId } from "../core/friends.ts"
import { type Doing, flowersToThing, landmarksBetween, gardenOf, isLoved, loves, outToday, thingName, THINGS, whereIs } from "../core/garden.ts"
import { Game, type Setup, type Stir, type Turned } from "../core/game.ts"
import { dailyHill, daisiesFor, GENTLE, type Gentle, type Hill, hillAt, LANTERNS, type Look, PER_WORLD, petalsLeft, seedWith, setupFor, walkSetup, WORLDS } from "../core/hills.ts"
import { Mind } from "../core/mind.ts"
import { CHILDREN } from "../core/players.ts"
import { type Folk, FOLK, type Pic, SETS, setOf, sizeOf } from "../core/pictures.ts"
import { newWay, type Way, waysFor } from "../core/ways.ts"
import { aboutFolk, familyName, nextTier, TIER_NAMES, tierOf } from "../core/village.ts"
import { bookCount, bookFound, bookHas, bookTotal, familiesIn, findsItLong, friendOpen, goldAt, helpNext, hillOpen, hostKept, moonOpen, type Next, nextHill, nextPlay, opened, OPENS, keptGame, newestGame, type Ref, type Resume, sameGame, today, totalDaisies } from "../save.ts"
import { type Item, progressOf, type Shelf } from "../wardrobe.ts"
import { Fx, type Welcome } from "./fx.ts"
import { cellCenter, layoutFor, titleLayout } from "./layout.ts"
import { afterMiss, ALL_LINES, type FriendMoment, Lines, type Moment } from "./lines.ts"
import { moodOf } from "./mood.ts"
import { CHEER_WAIT, MISS_S, PlayView } from "./play.ts"
import { drawDoor, flower, paintHill, paletteOf, type Scheme } from "./scene.ts"
import { type Offer, type OfferAnswer, RELIT, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"

type Screen = "home" | "hills" | "friends" | "village" | "looks" | "play" | "result" | "moment" | "end"
type VillageTab = "village" | "book" | "errands"

/** What is being played. */
type Current = { ref: Ref; name: string; look: Look; host: number; hill: Hill | null; friend: Friend | null }

const SHELVES: readonly (readonly [Shelf, string])[] = [["doors", "Doors"], ["hill", "Hills"], ["welcome", "Welcomes"]]
/** How long a problem's answer shows before play goes on (a tap skips it). */
const MOMENT_S = 1.4
/** Come back to a hill on another day, and its doors open for so long, to look again. */
const LOOK_AGAIN_S = 2.4
const SEEN_KNOCK = 1
const SEEN_NOD = 2
const WALK = { mode: "walk", seed: 0, stage: 0, pairs: 0, lanterns: LANTERNS, was: 0 } as const

export function startPeekaburrow(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = Sound.of(arcade)
  const shell = new Shell<Screen>(arcade, root, {
    label: "Peekaburrow",
    first: "home",
    pages: ["hills", "friends", "village", "looks"],
    waits,
    sounds: { press: () => sound.click(), step: () => sound.step() },
  })
  const { canvas, hud: hudEl, el: screenEl, sheet: sheetEl } = shell
  /** A new screen: one press does one thing, which the shell sees to. */
  const show: typeof shell.show = (name, ...children) => {
    shell.show(name, ...children)
    tellScore()
    if (shell.covered) perk()
  }
  /** A page is never quite still: now and then someone on it gives a hop. */
  const perk = () => {
    if (arcade.settings.reducedMotion) return
    waits.after(0.7 + Math.random() * 1.1, () => {
      const all = screenEl.querySelectorAll(".plot .house, .door-card, .swatch-art, .leaf-art, .friend-pick .icon, .friend-portrait, .errand > canvas")
      const one = all[Math.floor(Math.random() * all.length)]
      screenEl.querySelector(".perk")?.classList.remove("perk")
      one?.classList.add("perk")
      perk()
    }, "perk")
  }
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("peekaburrow needs a 2D canvas")

  const seam = new Seam(arcade)
  const lines = new Lines()
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const scheme = (): Scheme => (arcade.settings.scheme === "dark" ? "dark" : "light")

  let current: Current | null = null
  /** Every game played since the page opened, the last one at the end: what a child may still have in mind. */
  let sitting: Ref[] = []
  let game: Game | null = null
  let mind: Mind | null = null
  let hillsWorld = 0
  let hillsMoon = false
  let shelf: Shelf = "doors"
  let villageTab: VillageTab = "village"
  let bookPage = 0
  /** Which friend the page shows: the newest, until one is picked. */
  let friendAt = -1
  /** What this hill has brought, for its card. */
  let moved: { family: number; rose: boolean }[] = []
  let errandsMet: Errand[] = []
  /** How many things there were for the gardens when this began: what comes since is told on the card. */
  let thingsBefore = 0

  const view = new PlayView(canvas, context, sound, { onTurned, onStir, onDim: () => nodSays("dark", 0.3), onCheer: (i, n, pic) => sound.cheer(i, n, pic) }, () => ({ doors: seam.wearing("doors"), hill: seam.wearing("hill"), welcome: seam.wearing("welcome") as Welcome, trip: goHome }))

  // ─── Size ──────────────────────────────────────────────────────────────────

  const resize = () => {
    const scale = governor.scale(window.devicePixelRatio)
    const { w, h: hh, inset } = shell.size(scale)
    // The title's doors: as many as its room holds.
    if (view.titleCells !== demoCells && shell.name === "home") demo()
    view.resize(scale, inset)
    shell.place(shell.name === "home" ? titleLayout(w, hh, inset) : layoutFor(w, hh, inset, game?.setup.cells ?? 12))
    fitWordmark(screenEl)
    view.draw()
  }
  // A slow device draws fewer pixels, then fewer petals.
  const governor = new Governor({
    first: "pixels",
    least: { pixels: 0.5, effects: 0.3 },
    pixelsReturn: false,
    onPixels: resize,
    onEffects: (share) => {
      view.fx.budget = share
    },
  })

  /** What the play feels like, for a score: worked out here and nowhere else. */
  function tellScore(): void {
    const world = shell.name === "home" ? (WORLDS[Math.floor(nextHill(seam.save).index / PER_WORLD)] as (typeof WORLDS)[number]).look : (current?.look ?? "meadow")
    sound.tell(moodOf({ screen: shell.name, game, world, asking: seam.asking, won: card && (card.kind === "hill" || (card.kind === "match" ? card.result === "won" : card.best)) }))
  }

  /** How the next family goes home: the way that has just come, the first time; else any there is, none again soon. */
  const trips = new Fresh<Way>(4)
  let arriving: Way | null = null
  /** The way that came on this hill, for its card. */
  let wayMet: Way | null = null
  function goHome(): Way {
    const way = arriving ?? trips.from(waysFor(seam.save.pairs))
    arriving = null
    return way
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
  const closeX = (on: () => void) => closeButton(shell, ic("close", 20), on)
  const daisies = (n: number, size: number, color?: string, gold = false) => h("span", { class: "daisies", label: gold ? "3 golden daisies" : `${n} of 3 daisies`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => (gold ? ic("daisy-gold", size) : paleDaisy(i < n, size, color))))
  const paleDaisy = (on: boolean, size: number, color?: string) => ic(on ? "daisy" : "daisy-off", size, color)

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

  const nextName = (n: Next, hill: Hill): string => {
    if (n.mode === "friend") return `${friendById(n.who)?.name} is at the gate`
    if (n.mode === "daily") return `Today · ${dailyHill(today()).name}`
    if (n.mode === "walk") return "Lantern walk"
    return `${hill.moon ? "Moon hill" : "Hill"} ${hill.number} · ${hill.name}`
  }

  function showHome(keepHill = false): void {
    waits.cancel()
    shell.closeSheet()
    hudEl.hidden = true
    game = null
    current = null
    mind = null
    if (shell.name !== "home") sound.hello()
    if (!keepHill) demo()
    const s = seam.save
    const r = newestGame(s)
    const at = nextHill(s)
    const hill = hillAt(at.index, at.moon) as Hill
    const next = nextPlay(s)
    const friendsOpen = opened(s, "friends")
    const dailyOpen = opened(s, "daily")
    const walkOpen = opened(s, "walk")
    const way = (id: IconName, name: string, on: () => void, sub: string | null = null, lock: number | null = null) =>
      tile(shell, { id, art: ic(id, 34), name, sub, locked: lock === null ? null : { art: ic("lock", 12), text: `Hill ${lock}`, said: `opens after hill ${lock}` }, on })
    show(
      "home",
      wordmark("Peekaburrow"),
      homeFoot(playButton(shell, { art: lit("play", 26), text: r ? "Keep going" : "Play", sub: r ? resumeName(r.ref) : nextName(next, hill), quiet: true, on: playNext }), [
        way("hills", "Hills", () => showHills(hill.world, hill.moon), totalDaisies(s) > 0 ? `${totalDaisies(s)} daisies` : null),
        way("friends", "Friends", () => showFriends(), null, friendsOpen ? null : OPENS.friends),
        way("today", "Today", () => startDaily(), keptGame(s, { mode: "daily", date: today() }) ? "Go on" : dailyOpen && s.daily.date === today() ? "Done" : dailyOpen && s.daily.days > 1 ? `${s.daily.days} so far` : null, dailyOpen ? null : OPENS.daily),
        way("walk", "Walk", () => startWalk(), walkTile(s), walkOpen ? null : OPENS.walk),
        way("village", "Village", () => showVillage(), seam.things > s.things ? "New thing" : familiesIn(s) > 0 ? `${familiesIn(s)} of ${FOLK.length}` : null),
        way("looks", "Looks", () => showLooks()),
      ]),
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
      return { setup: setupFor(hill, ref.seed, ref.gentle), current: { ref, name: hill.name, look: (WORLDS[hill.world] as (typeof WORLDS)[number]).look, host: helpNext(seam.save, ref.seed), hill, friend: null } }
    }
    if (ref.mode === "walk") {
      const setup = walkSetup(ref.seed, ref.stage, ref.lanterns)
      return { setup, current: { ref, name: "Lantern walk", look: (WORLDS[ref.stage % WORLDS.length] as (typeof WORLDS)[number]).look, host: helpNext(seam.save, ref.seed + ref.stage), hill: null, friend: null } }
    }
    if (ref.mode === "daily") {
      const d = dailyHill(ref.date)
      return { setup: d.setup, current: { ref, name: d.name, look: d.look, host: askedFor(seam.save.errands) ?? d.host, hill: null, friend: null } }
    }
    const friend = friendById(ref.who)
    if (!friend) return null
    return { setup: matchSetup(friend, ref.yard, ref.seed), current: { ref, name: friend.name, look: (WORLDS[ref.seed % WORLDS.length] as (typeof WORLDS)[number]).look, host: folkIndex(friend), hill: null, friend } }
  }
  function start(ref: Ref, kept: Resume | null = null): boolean {
    if (arcade.over) return false
    const p = plan(ref)
    if (!p) return false
    const g = new Game(p.setup)
    if (kept && !g.restore(kept.game)) return false
    // Straight back from the menu, all is as it was. Another day, or another game
    // since, and what was seen then has gone from every mind: the child's, and a friend's.
    const mindful = kept !== null && sitting.length > 0 && sameGame(sitting.at(-1) as Ref, ref)
    const before = sitting.some((r) => sameGame(r, ref))
    if (kept && !mindful) g.forget()
    sitting = [...sitting.filter((r) => !sameGame(r, ref)), ref]
    const back = kept !== null && !before && !p.current.friend && g.turns > 0
    waits.cancel()
    shell.closeSheet()
    seam.dropOffer()
    current = { ...p.current, host: hostKept(kept, p.current.host) }
    game = g
    if (!kept && ref.mode === "friend") g.turn = ref.first
    mind = null
    if (current.friend) {
      mind = new Mind(eased(current.friend, seam.save.friends[current.friend.id]?.run ?? 0), ref.mode === "friend" ? ref.seed ^ 0x77 : 1)
      if (kept && mindful) mind.restore(kept.mind, g.setup.cells)
    }
    card = null
    won = null
    if (back) g.looked = true
    if (kept || ref.mode !== "walk" || ref.stage === 0) {
      moved = []
      wayMet = null
      errandsMet = []
      thingsBefore = seam.things
    }
    nodYawns = false
    pinned = false
    shell.play("play")
    const first: number = g.turn
    view.interactive = first === 0
    view.setGame(g, { look: current.look, host: current.host, teach: teaching(), shown: kept?.game.shown, ...(back ? { again: LOOK_AGAIN_S } : {}) })
    buildHud()
    resize()
    seam.beginRound()
    keep()
    if (current.friend) {
      bubble(lines.friend(current.friend.id, "start"))
      if (first === 1) waits.after(1.1, friendTurn, "friend")
    } else if (!teaching()) bubble(lines.nod(back ? "back" : "hello"))
    teach()
    return true
  }

  /** The game as it stands, kept: it is there to go on with whatever is played next. */
  const keep = () => {
    if (!game || !current || game.over) return
    if (current.ref.mode === "walk") seam.reached(current.ref.pairs + game.found)
    const shown = view.unshown
    seam.keep({ ref: current.ref, game: { ...game.toData(), host: current.host, ...(shown ? { shown } : {}) }, mind: mind?.toData() ?? null })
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

  /** On the child's own hills: what is asked for before the save has come waits for it. */
  const playNext = () => seam.whenLoaded(goOnNext)
  function goOnNext(): void {
    sound.click()
    const r = newestGame(seam.save)
    if (r && start(r.ref, r)) return
    if (r) seam.forget(r.ref)
    begin(nextPlay(seam.save))
  }
  /** Whatever Play leads to. */
  const begin = (n: Next) => {
    if (n.mode === "hill") startHill(n.index, n.moon)
    else if (n.mode === "friend") startMatch(n.who, n.yard)
    else if (n.mode === "daily") startDaily()
    else startWalk()
  }
  const startHill = (index: number, moon: boolean) =>
    seam.whenLoaded(() => {
      const gentle: { gentle?: Gentle } = findsItLong(seam.save, index, moon) ? { gentle: GENTLE } : {}
      // The animal an errand asks for lives on the next hill that has animals.
      const seed = seedWith(askedFor(seam.save.errands), freshSeed(), (n) => setupFor(hillAt(index, moon) as Hill, n, gentle.gentle))
      void goOn({ mode: "hill", index, moon, seed, ...gentle })
    })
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
      h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", quiet: true, on: openMenu }, ic("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: title }), left), score),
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
      hud.score.classList.toggle("lanterns", what === "lanterns")
      if (what === "versus") {
        const f = c.friend as Friend
        // For the layout walk: as wide as a score can be.
        const [mine, theirs] = pinned ? [18, 18] : g.scores
        hud.score.replaceChildren(
          h("span", { class: `tally you${g.turn === 0 ? " on" : ""}`, label: `You: ${mine}`, attrs: { role: "img" } }, h("span", { class: "tally-who", text: "You" }), h("strong", { text: String(mine) })),
          h("span", { class: `tally them${g.turn === 1 ? " on" : ""}`, label: `${f.name}: ${theirs}`, attrs: { role: "img" } }, face(folkIndex(f), 26), h("strong", { text: String(theirs) })),
        )
      } else if (what === "lanterns") {
        hud.score.setAttribute("aria-label", `${g.lanterns} lanterns lit`)
        hud.score.replaceChildren(...Array.from({ length: LANTERNS }, (_, i) => (i < (g.lanterns as number) ? ic("lantern", 44) : paleLantern(44))))
      } else {
        hud.score.setAttribute("aria-label", `${daisiesFor(g.setup, g.slips)} daisies`)
        hud.score.replaceChildren(...petals(g))
      }
    }
    const pairs = c.ref.mode === "walk" ? `${pinned ? 288 : c.ref.pairs + g.found} found` : g.left === 0 ? "All home" : `${g.left} to find`
    // The host shows the time in its bar; a host that does not, gets it here.
    const line = arcade.settings.hostClock || arcade.clock.remaining === null ? pairs : g.setup.versus ? clockText(arcade.clock.remaining) : `${pairs} · ${clockText(arcade.clock.remaining)}`
    if (hud.left.textContent !== line) hud.left.replaceChildren(...line.split(" · ").flatMap((part, i) => [...(i > 0 ? [h("span", { class: "dot", text: " · " })] : []), h("span", { class: "part", text: part })]))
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

  /** The same doors a first time again cost nothing yet: over the door a petal trembles, slips a little way out, and holds. */
  function warn(g: Game, card: number): void {
    const keep = petalsLeft(g.setup, g.slips).findLast((n) => n > 0) ?? 1
    view.lose(card, (q, t) => drawDaisy(q, keep, "#fff6e0", null, t < 0.15 || t > 0.8 ? 0 : 0.55 + 0.45 * Math.sin(t * 34)))
  }

  let nodMood = ""
  let nodYawns = false
  function paintNod(): void {
    if (!hud?.nod || !hud.art || !game) return
    // Nobody sleeps through a full hill.
    const mood = nodYawns ? "yawn" : game.canWake || game.over === "done" ? "ready" : "asleep"
    const key = `${mood} ${game.naps} ${game.over}`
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
  /** For the layout walk: what is said stays said. */
  let pinned = false
  function bubble(text: string, seconds = 3.2): void {
    if (!hud || pinned) return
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
    if (!game || shell.name !== "play" || shell.sheetOpen || arcade.paused) return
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
    waits.after(1.3, () => {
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
    if (shell.name !== "play") return
    idleFor = 0
    if (mind) mind.saw(t.card)
    canvas.setAttribute("aria-label", `${t.by === 1 ? current.friend?.name : "You"}: ${setOf(t.pic.set).name}, ${sayOf(t.pic)}${t.kind === "match" ? ", a match" : ""}`)
    if (t.kind === "match") {
      sound.match(game.found, game.streak)
      if (t.by === 0) {
        const s = seam.matched(t.pic, current.host, game.streak)
        const way = newWay(seam.save.pairs)
        if (way) arriving = wayMet = way
        if (!moved.some((m) => m.family === s.family)) moved.push({ family: s.family, rose: s.rose })
        else if (s.rose) for (const m of moved) if (m.family === s.family) m.rose = true
        errandsMet.push(...s.errands)
        // The first time a walk comes this far, there is something beside the road.
        const place = current.ref.mode === "walk" ? landmarksBetween(Math.max(current.ref.was, current.ref.pairs + game.found - 1), current.ref.pairs + game.found)[0] : undefined
        if (place) {
          bubble(`${place.name}!`, 4)
          waits.after(0.5, () => sound.good(), "place")
        } else if (s.errands.length > 0) nodSays("errand")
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
      sound.miss(view.along(t.card), t.slip)
      if (t.by === 0) {
        if (t.slip) {
          if (game.lanterns !== null) sound.puff()
          tell(game, t.card)
        } else if (t.again === "same" && game.lanterns === null) warn(game, t.card)
        const say = afterMiss(t)
        nodSays(say, { same: 1, met: 0.5, slip: 0.7, near: 0.35 }[say])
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
        seam.keep({ ref: on, game: { ...new Game(walkSetup(on.seed, on.stage, on.lanterns)).toData(), relit: game.relit }, mind: null })
      } else record()
      view.interactive = false
      if (!on) nodSays("full")
      finishIn = view.celebrate(on !== null) + (on ? 0 : 0.25)
      waits.after(finishIn, finish, "finish")
    } else if (t.over === "dark") {
      view.interactive = false
      record()
      finishIn = MISS_S + 0.1
      waits.after(finishIn, showDark, "finish")
    } else {
      if (t.kind !== "more") keep()
      if (game.setup.versus && game.turn === 1) {
        view.interactive = false
        waits.after(t.kind === "miss" ? MISS_S + 0.1 : t.kind === "match" ? 1.05 : (current.friend as Friend).pace, friendTurn, "friend")
      }
    }
  }
  /** How long the end of this hill was to take, when it began. */
  let finishIn = 0
  const sayOf = (p: Pic) => {
    const set = setOf(p.set)
    const n = set.b.length
    return set.say(set.a[Math.floor(p.i / n)] as string, set.b[p.i % n] as string)
  }

  function onStir(s: Stir): void {
    if (s.kind === "swap") {
      mind?.stirred(s.cards)
      keep()
      nodSays("swap", 0.5)
    } else {
      for (const c of s.cards) mind?.saw(c)
      nodSays("gust", 0.5)
    }
  }

  // ─── The friend's turn: thinks, walks a paw to the door, knocks ────────────

  function friendTurn(): void {
    if (!game || !current?.friend || !mind || shell.name !== "play" || game.over || game.turn !== 1) return
    const f = current.friend
    const card = mind.pick(game)
    paintFriend("think")
    const from = view.paw ?? { x: view.layout.strip.x + 40, y: view.layout.strip.y + view.layout.strip.h * 0.5 }
    view.paw = { x: from.x, y: from.y, card, t: 0, folk: folkIndex(f) }
    waits.after(0.35 + f.pace * (0.55 + Math.random() * 0.5), () => {
      if (!game || game.over || game.turn !== 1) return
      view.open(card)
      const next: number = game.turn
      if (next === 0) {
        view.interactive = true
        // A tap that hurried the friend along is not the child's own turn.
        view.hold()
      }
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
    seam.close()
    seam.offerParcel()
    if (won?.kind === "match") {
      if (won.result === "won") sound.win()
      else sound.rest()
    }
    if (won) showCard(won)
  }
  /** What the hill came to, kept the moment it is full; its card waits for `finish`. */
  function record(): void {
    if (!game || !current) return
    const g = game
    const c = current
    seam.held = true
    seam.forget(c.ref)
    if (c.ref.mode === "walk") {
      const pairs = c.ref.pairs + g.found
      const r = seam.finishWalk(pairs, c.ref.was)
      errandsMet.push(...r.errands)
      won = { kind: "walk", pairs, best: r.best }
      return
    }
    if (c.friend && c.ref.mode === "friend") {
      const r = seam.finishMatch(c.friend.id, c.ref.yard, g.scores[0], g.scores[1])
      errandsMet.push(...r.errands)
      won = { kind: "match", result: r.result, first: r.first }
      return
    }
    const n = daisiesFor(g.setup, g.slips)
    let gold = false
    if (c.hill) {
      const r = seam.finishHill(c.hill, n, g.slips, g)
      gold = r.gold
      errandsMet.push(...r.errands)
    } else if (c.ref.mode === "daily") errandsMet.push(...seam.finishDaily(c.ref.date, n, g.slips).errands)
    won = { kind: "hill", daisies: n, gold }
  }

  type Card = { kind: "hill"; daisies: 1 | 2 | 3; gold: boolean } | { kind: "match"; result: "won" | "lost" | "tied"; first: boolean } | { kind: "walk"; pairs: number; best: boolean }
  let card: Card | null = null
  let won: Card | null = null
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
        const share = next ? (pairs - next.from) / (next.need - next.from) : 1
        return h("div", { class: `mover${m.rose ? " rose" : ""}`, label: name, attrs: { role: "img" } }, house(m.family, tierOf(pairs), 88), progressBar(share, 0.09))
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
  const wayIcon = (way: Way, size: number) => icon(size, (g, s) => {
    g.translate(s / 2, s / 2)
    g.scale(s * 0.42, s * 0.42)
    if (way.prop) drawTrip(g, way.prop)
  })
  const thingIcon = (thing: number, size: number, cls = "icon") => icon(size, (g, s) => {
    g.translate(s / 2, s / 2)
    g.scale(s * 0.46, s * 0.46)
    drawGardenThing(g, thing)
  }, cls)

  
  let title = ""

  function renderCard(fresh: boolean): void {
    const c = current
    const k = card
    if (!c || !k || !game) return
    view.interactive = false
    const main: (HTMLElement | null)[] = []
    if (k.kind === "hill") {
      const row = h("div", { class: "big-daisies", label: `${k.daisies} of 3 daisies`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => (k.gold ? ic("daisy-gold", 62) : paleDaisy(i < k.daisies, 62))))
      if (fresh) title = lines.title()
      main.push(cardTitle(title), row)
      if (fresh) for (let i = 0; i < k.daisies; i++) waits.after(0.25 + i * 0.2, () => sound.daisy(i), `daisy${i}`)
      if (fresh && k.gold) waits.after(0.95, () => sound.gold(), "gold")
      if (k.gold) {
        if (fresh) saidOnCard = lines.gold()
        // Why they are golden: he was never woken.
        main.push(h("div", { class: "gold-why" }, icon(40, (g, s) => {
          g.translate(s / 2, s * 0.56)
          g.scale(s * 0.46, s * 0.46)
          drawNod(g, "asleep")
        }), cardSaid(saidOnCard)))
      }
    } else if (k.kind === "match") {
      const f = c.friend as Friend
      if (fresh) title = k.result === "won" && k.first ? `${f.name} is impressed!` : lines.match(k.result)
      const said = fresh ? lines.onCard(f.id, k.result === "won" ? "lost" : k.result === "lost" ? (game.scores[1] - game.scores[0] <= 2 && Math.random() < 0.7 ? "wonClose" : "won") : "tied") : saidOnCard
      saidOnCard = said
      main.push(
        cardTitle(title),
        h("div", { class: "match-score" }, h("span", { class: "side you" }, h("span", { class: "side-name", text: "You" }), h("strong", { text: String(game.scores[0]) })), face(folkIndex(f), 84, k.result === "lost" ? "happy" : "wide"), h("span", { class: "side them" }, h("span", { class: "side-name", text: f.name }), h("strong", { text: String(game.scores[1]) }))),
        cardSaid(said),
      )
    } else {
      main.push(cardTitle(k.best ? "Your longest walk!" : "Home by moonlight"), h("div", { class: "big-number" }, ic("lantern", 40), h("strong", { text: format(k.pairs) }), h("span", { text: k.pairs === 1 ? "pair" : "pairs" })), k.best ? null : cardSaid(`Longest: ${format(seam.save.walk.best)}`))
    }
    if (k.kind === "walk") {
      const places = landmarksBetween(c.ref.mode === "walk" ? c.ref.was : k.pairs, k.pairs).slice(-2)
      if (places.length > 0) main.push(h("div", { class: "met" }, ...places.map((l) => chip("gift", thingIcon(THINGS.indexOf(l.thing), 30), h("span", { text: l.name })))))
    }
    main.push(movedRow())
    const met = errandsMet.slice(0, 2)
    if (met.length > 0) main.push(h("div", { class: "met" }, ...met.map((e) => chip("", ic("flower", 20), h("span", { text: errandText(e) })))))
    // The layout walk asks for the longest there is, so what fits does not hang on what came up.
    const thing = lines.longest ? THINGS.reduce((most, _, i) => (thingName(i).length > thingName(most).length ? i : most), 0) : seam.things > thingsBefore ? seam.things - 1 : null
    if (thing !== null) main.push(h("div", { class: "met" }, chip("gift", thingIcon(thing, 26), h("span", { text: `${thingName(thing)} for the village` }))))
    if (wayMet) main.push(h("div", { class: "met" }, chip("gift", wayIcon(wayMet, 28), h("span", { text: `Home ${wayMet.name}!` }))))
    if (cardAnswer?.gift) main.push(h("div", { class: "met" }, chip("gift", ic("parcel", 20), h("span", { text: cardAnswer.gift.name }))))
    const go = nextUp()
    const actions = cardActions(
      shell.button("secondary round", { label: "Home", on: () => leave("home") }, ic("home", 24)),
      go.again ? null : shell.button("secondary round", { label: "Play again", on: again }, ic("again", 24)),
      shell.button("primary", { on: go.run }, h("span", { text: go.text }), lit("next", 20)),
    )
    show("result", resultCard(k.kind, main, [actions], !fresh))
    refreshOffer()
  }
  /** The parcel is on the card while it can be opened. */
  function refreshOffer(): void {
    syncOffer(screenEl.querySelector(".card:not(.dark-card) .card-side"), seam.onOffer, () => markOffer(shell.button("offer", { quiet: true, on: () => void openParcel() }, ic("parcel", 34), h("span", { text: "Open the parcel" }))))
  }
  let saidOnCard = ""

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
    const next = nextPlay(seam.save)
    // A round that was not a hill leads on too; the same again has its own button beside it.
    const on = { text: next.mode === "friend" ? `Play ${friendById(next.who)?.name}` : next.mode === "daily" ? "Today’s hill" : next.mode === "walk" ? "Lantern walk" : "Next hill", run: () => begin(next) }
    if (c.ref.mode === "walk") return on.text === "Lantern walk" ? { text: "Walk again", run: again, again: true } : on
    if (c.ref.mode === "friend") {
      const i = FRIENDS.indexOf(c.friend as Friend)
      if (card?.kind === "match" && card.first && i + 1 < FRIENDS.length) return { text: `Meet ${FRIENDS[i + 1]?.name}`, run: () => {
        friendAt = i + 1
        leave("friends")
      } }
      // Beaten, or beaten twice running, there is somewhere else to be.
      if ((card?.kind === "match" && card.result === "won") || (seam.save.friends[c.ref.who]?.run ?? 0) >= 2) return on
      return { text: "Rematch", run: again, again: true }
    }
    if (next.mode !== "hill") return on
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
    const pairs = current.ref.pairs + game.found
    if (shell.name !== "result") sound.rest()
    show(
      "result",
      resultCard(
        "dark-card",
        [cardTitle("The lanterns are out"), h("div", { class: "lantern-row", attrs: { "aria-hidden": "true" } }, ...Array.from({ length: LANTERNS }, () => paleLantern())), h("div", { class: "big-number small" }, h("strong", { text: format(pairs) }), h("span", { text: pairs === 1 ? "pair so far" : "pairs so far" }))],
        [cardActions(shell.button("secondary", { on: endWalk, attrs: { "data-main": "" } }, h("span", { text: "Head home" }))), markOffer(shell.button("offer", { quiet: true, on: () => void relight() }, ic("lantern", 32), h("span", { text: `Light ${RELIT} again` })))],
      ),
    )
  }
  const paleLantern = (size = 40) => ic("lantern-off", size)

  function endWalk(): void {
    if (won?.kind !== "walk") return
    seam.close()
    if (won.best) sound.win()
    else sound.rest()
    showCard(won)
  }

  // ─── After a problem ───────────────────────────────────────────────────────

  /** Ask, and let the score know a problem is up. */
  const ask = (kind: Offer) => {
    // The lanterns are lit on the answer, under the moment that shows it: time running out then takes nothing back.
    const answer = seam.ask(kind, {
      right: () => {
        game?.relight(RELIT)
        won = null
        seam.reopen()
        keep()
      },
      wrong: () => {
        if (game) game.relit = true
      },
    })
    tellScore()
    return answer
  }
  const openParcel = () =>
    take(seam, () => ask("chest"), {
      back: refreshOffer,
      meant: (answer) => {
        cardAnswer = answer
        if (answer.gift) view.repaint()
        showMoment(answer, () => renderCard(false))
      },
    })
  const relight = () =>
    take(seam, () => ask("revive"), {
      // The lanterns wait, as they were, unless there is no more asking.
      back: () => {
        if (game && !seam.canRelight(game.relit)) endWalk()
      },
      meant: (answer) => {
        if (!game) return
        showMoment(answer, () => {
          if (!game) return
          if (answer.outcome !== "correct") {
            endWalk()
            return
          }
          shell.play("play")
          view.interactive = true
          view.hold()
          refreshHud(true)
          bubble(lines.nod("hello"))
        })
      },
    })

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
    const word = answer.kind === "revive" ? (good ? "Light!" : "Moonlight will do") : good ? (answer.gift ? "A present!" : "Two flowers!") : "Another will come"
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
    const sub = answer.gift ? `${answer.gift.name} ${{ doors: "doors", hill: "hill", welcome: "welcome" }[answer.gift.shelf]}` : null
    shell.moment("moment", (skip) => momentCard({ good, word, sub, art, secondsAdded: answer.secondsAdded, clock: () => ic("clock", 18), skip }), MOMENT_S + (answer.gift ? 0.6 : 0), then)
  }

  // ─── Hills ─────────────────────────────────────────────────────────────────

  function showHills(world = hillsWorld, moon = hillsMoon): void {
    waits.cancel()
    const s = seam.save
    hillsWorld = world
    hillsMoon = moon && moonOpen(s, world)
    const w = WORLDS[world] as (typeof WORLDS)[number]
    const worlds = WORLDS.map((x, id) => {
      const open = hillOpen(s, id * PER_WORLD, false)
      return { id, label: open ? x.name : `${x.name}, locked`, content: [h("span", { text: String(id + 1) }), open ? (s.gold.slice(goldAt(id * PER_WORLD, hillsMoon), goldAt(id * PER_WORLD, hillsMoon) + PER_WORLD).every(Boolean) ? ic("daisy-gold", 16) : null) : ic("lock", 11)] }
    })
    const canMoon = moonOpen(s, world)
    const toggle = canMoon
      ? shell.button(`moon-toggle${hillsMoon ? " on" : ""}`, { label: hillsMoon ? "By day" : "By moonlight", on: () => showHills(world, !hillsMoon) }, ic(hillsMoon ? "sun" : "moon", 24))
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
      return level(
        shell,
        { cls: "hill-door", open, chosen, label: open ? `Hill ${hill.number}, ${hill.name}, ${n} of 3 daisies${half ? ", go on" : ""}` : `Hill ${hill.number}, locked`, on: () => startHill(index, hillsMoon) },
        doorCard(hill, open),
        h("span", { class: "hill-name", text: hill.name }),
        // The one to play next lies on gold in both schemes.
        daisies(n, 17, chosen ? "#4a2c26" : undefined, (s.gold[goldAt(index, hillsMoon)] ?? 0) > 0),
        // Someone is still waiting behind these doors.
        half ? h("span", { class: "tick half" }, ic("ajar", 26)) : null,
      )
    })
    show(
      "hills",
      topbar(tabs(shell, "worlds", worlds, world, (i) => showHills(i, hillsMoon)), closeX(() => showHome())),
      h("div", { class: "world-head" }, h("div", { class: "world-name", text: hillsMoon ? `${w.name} by moonlight` : w.name }), toggle, badge(ic("daisy", 20), String(totalDaisies(s)), "Daisies")),
      fill("", h("div", { class: "levels" }, ...cells)),
    )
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
    drawPic(g, { set: hill.setup.set, i: hill.setup.star ?? rng.int(sizeOf(set)), tone: rng.int(5) }, w * 0.29)
  }, "door-card")

  // ─── Friends ───────────────────────────────────────────────────────────────

  function showFriends(at = friendAt): void {
    waits.cancel()
    const s = seam.save
    friendAt = at >= 0 && friendOpen(s, at) ? at : Math.max(0, FRIENDS.findLastIndex((_, i) => friendOpen(s, i)))
    const f = FRIENDS[friendAt] as Friend
    const r = s.friends[f.id] ?? { w: 0, l: 0, y: 0, run: 0 }
    // How many doors this friend holds in mind, in little doors: no reading needed.
    const keeps = [1, 2, 2, 3, 4, 5, 6][friendAt] as number
    const row = h(
      "div",
      { class: "friend-row" },
      ...FRIENDS.map((x, i) => {
        const open = friendOpen(s, i)
        return shell.button(
          `friend-pick${i === friendAt ? " chosen" : ""}${open ? "" : " locked"}`,
          { disabled: !open, label: open ? x.name : `Someone new: win with ${FRIENDS[i - 1]?.name} first`, on: () => {
            sound.voice(folkIndex(x))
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
        shell.button(`yard primary${i === 0 ? "" : " alt"}`, { label: `${y.name}: ${y.cells} doors`, on: () => startMatch(f.id, y.id) }, h("span", { class: "yard-name", text: y.name }), h("span", { class: "yard-doors", text: keptGame(s, { mode: "friend", who: f.id, yard: y.id, seed: 0, first: 0 }) ? "Go on" : `${y.cells} doors` }), (r.y & (1 << i)) !== 0 ? h("span", { class: "tick" }, ic("daisy", 18)) : null),
      ),
    )
    show(
      "friends",
      topbar("Friends", closeX(() => showHome())),
      fill(
        "friend-stage",
        h("div", { class: "friend-big" }, icon(200, (g, z) => {
          drawDoorway(g, z)
          g.translate(z / 2, z * 0.56)
          g.scale(z * 0.34, z * 0.34)
          drawFolk(g, f.folk, "happy")
        }, "friend-portrait"), h("div", { class: "friend-words" }, h("div", { class: "friend-name", text: f.name }), h("div", { class: "friend-manner", text: f.manner }), h("div", { class: "friend-keeps", label: `Remembers ${keeps} of 6`, attrs: { role: "img" } }, ...Array.from({ length: 6 }, (_, i) => icon(20, (g, z) => {
          g.translate(z / 2, z / 2)
          g.globalAlpha = i < keeps ? 1 : 0.25
          drawDoor(g, "painted", i, z * 0.74, z * 0.88)
        }))), h("div", { class: "friend-tally" }, chip("", r.w + r.l === 0 ? "New here" : `You ${r.w} · ${f.name} ${r.l}`)))),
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
    waits.cancel()
    villageTab = tab
    const s = seam.save
    const names: Record<VillageTab, [string, IconName]> = { village: ["Village", "village"], book: ["Pictures", "book"], errands: ["Errands", "flower"] }
    const list = (["village", "book", "errands"] as const).map((id) => ({ id, label: names[id][0], content: [ic(names[id][1], 22), h("span", { class: "tab-word", text: names[id][0] })] }))
    const top = topbar(tabs(shell, "named", list, tab, showVillage), closeX(() => showHome()))
    if (tab === "village") {
      const out = outToday(today(), s.village)
      seam.sawThings()
      const plots = FOLK.map((_, i) => {
        const pairs = s.village[i] ?? 0
        const doing = out.get(i) ?? null
        return shell.button("plot", { quiet: true, label: pairs > 0 ? `${familyName(i)}, ${TIER_NAMES[tierOf(pairs) - 1]}` : "An empty plot", on: () => (pairs > 0 ? sound.voice(i) : sound.click(), visit(i)) }, house(i, tierOf(pairs), 150, "house", gardenOf(s.garden, i), doing), isLoved(s.garden, i) ? ic("heart", 22) : null)
      })
      show("village", villageArt, top, h("div", { class: "plots" }, ...plots))
      placeVillage()
      return
    }
    if (tab === "book") {
      const set = SETS[bookPage] as (typeof SETS)[number]
      const n = sizeOf(set)
      const leaves = Array.from({ length: n }, (_, i) => (bookHas(s, set.id, i) ? picture({ set: set.id, i, tone: i % 5 }, 64, "leaf-art") : null))
      const turn = (by: number) => {
        bookPage = (bookPage + by + SETS.length) % SETS.length
        showVillage("book")
      }
      show(
        "village",
        top,
        pager(shell, { prev: flip(ic("next", 22)), next: ic("next", 22), title: set.name, sub: `${bookCount(s, set.id)} of ${n}`, turn }),
        fill("", collection(leaves)),
        h("div", { class: "page-foot", text: `${bookFound(s)} of ${bookTotal} pictures met` }),
      )
      return
    }
    const more = flowersToThing(s.flowers)
    const rows = s.errands.map((e) => {
      const art = e.k === "folk" ? face(e.who, 48) : ic(({ pairs: "pair", streak: "streak", clean: "daisy", friend: "friends", walk: "walk" } as const)[e.k], 44)
      return h("div", { class: `errand${e.have >= e.need ? " met" : ""}` }, art, h("div", { class: "errand-words" }, h("div", { class: "errand-text", text: errandText(e) }), h("div", { class: "errand-line" }, progressBar(e.have / e.need), h("span", { class: "errand-count", text: `${e.have}/${e.need}` }))))
    })
    show(
      "village",
      top,
      fill("", h("div", { class: "errands" }, h("div", { class: "errand-head" }, garden(s.flowers), h("div", { class: "errand-words" }, h("div", { class: "errand-flowers", text: s.flowers === 1 ? "1 flower planted" : `${format(s.flowers)} flowers planted` }), h("div", { class: "errand-note", text: more === null ? "Each errand plants one more." : more === 1 ? "One more brings a new thing" : `${more} more bring a new thing` }))), ...rows)),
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
    if (shell.name !== "village" || villageTab !== "village") return
    const w = screenEl.clientWidth
    const hh = screenEl.clientHeight
    if (w < 10 || hh < 10) return
    const inset = shell.insets()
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
        sound.voice(i, 0.9)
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
    const turn = (by: number) => {
      basketPage = (basketPage + by + pages) % pages
      visit(i, false, said, glad)
    }
    // An empty plot says how a family comes; the way there is right under it.
    const basket = pairs === 0 ? shell.button("primary visit-play", { quiet: true, on: playNext }, lit("play", 22), h("span", { text: "Play" })) : basketOrder.length === 0 ? h("div", { class: "basket-none", text: "Plant flowers with errands, and things will come." }) : h(
      "div",
      { class: "basket" },
      ...basketOrder.slice(basketPage * PAGE, basketPage * PAGE + PAGE).map((t) => {
        const at = whereIs(s.garden, t)
        return h("button", { class: `thing${at === i ? " chosen" : ""}`, label: `${thingName(t)}${at === i ? ": take it in" : at === null ? ": set it out" : `, with ${familyName(at)}: bring it here`}`, attrs: { "data-thing": String(t) }, on: () => shell.again(() => put(t), `[data-thing="${t}"]`) }, thingIcon(t, 44), at !== null && at !== i ? face(at, 20, "open", "icon at") : null)
      }),
    )
    const bar = progressBar(next ? (pairs - next.from) / (next.need - next.from) : 1)
    const say = said ?? (doing ? `${doing.say}.` : pairs > 0 ? aboutFolk(i) : "Match a pair for them and they will come.")
    const content = h(
      "div",
      { class: `sheet-card visit${fresh ? "" : " still"}` },
      h("div", { class: "scene-box" }, scene, ...spots, glad ? h("div", { class: "hearts" }, ic("heart", 30), ic("heart", 22), ic("heart", 26)) : null),
      closeX(() => shell.closeSheet()),
      h(
        "div",
        { class: "visit-side" },
        h("div", { class: "family-name", text: pairs > 0 ? familyName(i) : "Not moved in yet" }),
        h("div", { class: "family-about", text: said ? say : pairs > 0 && doing ? `${say} ${aboutFolk(i)}` : say }),
        basket,
        h(
          "div",
          { class: "visit-foot" },
          pages > 1 ? turnButton(shell, -1, flip(ic("next", 20)), turn) : null,
          h("div", { class: "visit-next" }, h("div", { class: "errand-line" }, bar, h("span", { class: "errand-count", text: next ? `${pairs}/${next.need}` : format(pairs) })), h("div", { class: "family-next", text: next ? `Next: ${(TIER_NAMES[tier] as string).toLowerCase()}` : "As fine as a house can be" })),
          pages > 1 ? turnButton(shell, 1, ic("next", 20), turn) : null,
        ),
      ),
    )
    if (!fresh) {
      sheetEl.replaceChildren(content)
      return
    }
    shell.openSheet(content, () => {
      if (shell.name !== "village") return
      showVillage("village")
      screenEl.querySelectorAll<HTMLButtonElement>(".plot")[i]?.focus({ preventScroll: true })
    })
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
      Fx.sample(g, item.id as Welcome, s * 0.88)
    }
  }, "swatch-art")

  const EARN_ICON: Record<string, IconName> = { daisies: "daisy", families: "village", flowers: "flower", walk: "walk", daily: "today", wins: "friends" }
  function showLooks(at: Shelf = shelf): void {
    waits.cancel()
    shelf = at
    const shelves = SHELVES.map(([id, name]) => ({ id, content: [h("span", { text: name })] }))
    const wearing = seam.wearing(shelf)
    const purse = points(arcade.wallet.balance, format)
    show(
      "looks",
      topbar(tabs(shell, "named", shelves, shelf, showLooks), closeX(() => showHome())),
      purse ? h("div", { class: "wallet" }, purse) : null,
      fill("", h("div", { class: "look-grid" }, ...seam.shop(shelf).map((e) => look(e, wearing)))),
    )
  }
  function look(e: ShopItem, wearing: string): HTMLElement {
    const { item } = e
    const what = item.earn ? (Object.keys(item.earn)[0] as string) : ""
    const goal = !e.have && item.earn ? progressOf(seam.save, item.earn) : null
    return lookCard(shell, {
      name: item.name,
      art: swatch(item, 104),
      on: item.id === wearing,
      have: e.have,
      check: () => ic("check", 18, "#4a2c26"),
      goal: goal ? { art: ic(EARN_ICON[what] ?? "daisy", 18), have: goal[0], need: goal[1], what } : null,
      price: e.price,
      action: e.action,
      format,
      words: { on: "up now", wear: "put up" },
      take: () => void takeLook(e),
    })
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
    if (shell.name === "looks") shell.again(showLooks, ".look.chosen")
  }

  // ─── The end of the visit ──────────────────────────────────────────────────

  function showEnd(): void {
    const v = seam.visit
    const rows = endRows(
      [
        { art: ic("pair", 26), text: v.pairs === 1 ? "Pair found" : "Pairs found", n: v.pairs },
        { art: ic("daisy", 26), text: "New daisies", n: v.daisies },
        { art: ic("village", 26), text: "Families moved in", n: v.moved },
        { art: ic("book", 26), text: "New pictures", n: v.pictures },
        { art: ic("friends", 26), text: "Matches won", n: v.wins },
      ],
      format,
    )
    const asleep = icon(150, (g, s) => {
      g.translate(s / 2, s * 0.56)
      g.scale(s * 0.45, s * 0.45)
      drawNod(g, "asleep")
    }, "end-nod")
    show("end", resultCard("end-card", [cardTitle("Lights out on the hill"), asleep, ...rows, newestGame(seam.save) ? cardSaid("Your doors will wait just as they are.") : null], []))
  }

  // ─── The menu ──────────────────────────────────────────────────────────────

  function openMenu(): void {
    if (shell.name !== "play" || !game || arcade.over || shell.sheetOpen) return
    // The last door is open and the card on its way: let it come.
    if (game.over) {
      hurry()
      return
    }
    sound.click()
    const c = current as Current
    const s = seam.save.errands.find((e) => e.have < e.need)
    const [icon, name, to] = c.hill ? (["hills", "Hills", "hills"] as const) : c.friend ? (["friends", "Friends", "friends"] as const) : (["home", "Home", "home"] as const)
    shell.openSheet(
      menuSheet(
        c.name,
        shell.button("primary", { on: () => shell.closeSheet() }, lit("play", 22), h("span", { text: "Back to the doors" })),
        shell.button("secondary", { on: restart }, ic("again", 22), h("span", { text: c.ref.mode === "walk" ? "New walk" : "Start again" })),
        shell.button("secondary", { on: () => leave(to) }, ic(icon, 24), h("span", { text: name })),
        s ? h("div", { class: "menu-errand" }, ic("flower", 20), h("span", { text: errandText(s) }), h("strong", { text: `${s.have}/${s.need}` })) : null,
      ),
      () => view.hold(),
    )
  }
  function restart(): void {
    const c = current
    if (!c || !game) return
    if (c.ref.mode === "walk" && c.ref.pairs + game.found > 0) seam.finishWalk(c.ref.pairs + game.found, c.ref.was)
    else seam.leave()
    seam.forget(c.ref)
    shell.closeSheet()
    again()
  }

  // ─── Input ─────────────────────────────────────────────────────────────────

  listen(arcade, canvas, (act) => {
    if (act.kind === "press") {
      // On the title, the whole hill is a Play button.
      if (shell.name === "home") playNext()
      else if (shell.name === "play" && !shell.sheetOpen) {
        hurry()
        if (view.interactive) view.touch(act.x, act.y)
      }
    } else if ((act.kind === "hover" || (act.kind === "move" && act.by === "mouse")) && shell.name === "play" && view.interactive) view.hover(act.x, act.y)
  })
  /** A touch while the hill is finishing, or a friend is thinking: get on with it. */
  function hurry(): void {
    // The full hill's moment may be cut short, once it has begun; never by the tap that filled it.
    waits.hurry("finish", 0, finishIn - (game?.over === "done" ? CHEER_WAIT + 0.6 : 0.7))
    waits.hurry("friend", 0.18)
  }
  shell.keys({
    playing: () => shell.name === "play",
    play: ({ key, repeat }) => {
      // One press, one knock: a key held down does nothing more.
      if (repeat && !key.startsWith("Arrow")) return true
      if (key === "n" || key === "N" || key === "h") {
        wakeNod()
        return false
      }
      if (key === " " || key === "Enter") hurry()
      return view.interactive ? view.key(key) : key.startsWith("Arrow") || key === " "
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered) showHome()
    },
    go: () => {
      if (shell.name !== "home") return false
      playNext()
      return true
    },
  })

  // ─── The loop ──────────────────────────────────────────────────────────────

  // For the checks (tools/layout.ts, tools/shots.ts): a pilot that plays, and ways to far places.
  type Test = {
    pilot?: keyof typeof CHILDREN | null
    pace?: number
    relayout?: () => void
    hill?: (n: number, moon?: boolean) => void
    walk?: () => void
    /** Every card says the longest of what it might. */
    longest?: () => void
    /** The longest thing that can be said on this hill is said, and stays. */
    say?: () => void
    /** Knock on this card's door. */
    knock?: (card: number) => void
    friend?: (who: string, yard: YardId) => void
    /** Where each card is, and which go together: for a script's own taps. */
    peek?: () => { mates: readonly number[]; done: readonly number[]; open: readonly number[]; over: string | null; turn: number; at: { x: number; y: number }[]; settled: boolean; opened: readonly boolean[]; slips: number; told: number; telling: boolean } | null
    /** Every door's touch area. */
    touch?: () => readonly Touchable[] | null
  }
  const holder = globalThis as { arcadeTest?: Test }
  const test: Test = holder.arcadeTest ?? {}
  holder.arcadeTest = test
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
  test.longest = () => {
    lines.longest = true
  }
  test.say = () => {
    pinned = false
    bubble(ALL_LINES.reduce((a, b) => (b.length > a.length ? b : a)), 600)
    pinned = true
    refreshHud(true)
  }
  test.knock = (card) => void view.open(card)
  test.walk = () => {
    seam.forget(WALK)
    startWalk()
  }
  test.friend = (who, yard) => {
    seam.forget({ mode: "friend", who, yard, seed: 0, first: 0 })
    startMatch(who, yard)
  }
  test.peek = () => (game ? { mates: game.mateOf, done: game.done, open: game.open, over: game.over, turn: game.turn, at: game.at.map((_, c) => view.doorAt(c)), settled: view.settled, opened: game.at.map((_, c) => view.opened(c)), slips: game.slips, told: game.told, telling: view.telling } : null)
  test.touch = () => {
    const { cw, ch } = view.layout
    return game && shell.name === "play" ? game.at.map((_, c) => ({ name: "a door", x: view.doorAt(c).x - cw / 2, y: view.doorAt(c).y - ch / 2, w: cw, h: ch / 2 + view.foot })) : null
  }
  let pilotMind: Mind | null = null
  let pilotGame: Game | null = null
  let pilotClock = 0
  const fly = (dt: number) => {
    if (!test.pilot || !game || shell.name !== "play" || shell.sheetOpen || game.over || !view.interactive || game.turn === 1) return
    if (pilotGame !== game) {
      pilotGame = game
      pilotMind = new Mind(CHILDREN[test.pilot], 9)
    }
    pilotClock += dt
    // Playing itself it waits as a child would; a script sets its own pace.
    if (pilotClock < (test.pace ?? 0.3) || (arcade.settings.pilot && view.guarded)) return
    pilotClock = 0
    const pick = (pilotMind as Mind).pick(game)
    pilotMind?.saw(pick)
    view.open(pick)
  }

  /**
   * The game playing itself, for the check (`settings.pilot`): a middling
   * child who presses Play, knocks once a second, looks at the card and goes
   * on, and begins as someone who has already met the first friends.
   */
  let restFor = 0
  const pilot = (dt: number) => {
    if (!arcade.settings.pilot || arcade.over || shell.name === "play") return
    restFor += dt
    if (restFor < (shell.name === "home" ? 1.5 : 2.6)) return
    restFor = 0
    if (shell.name === "home") playNext()
    else (screenEl.querySelector<HTMLButtonElement>(".card-actions .primary") ?? screenEl.querySelector<HTMLButtonElement>(".card-actions .secondary, .moment-card, .close-x"))?.click()
  }

  let hudClock = 0
  runLoop(arcade, {
    waits,
    governor,
    // With the menu open the hill holds its breath: no one plays on behind it.
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    always: (dt) => {
      tellScore()
      pilot(dt)
      if (bubbleLeft <= 0) return
      bubbleLeft -= dt
      if (bubbleLeft <= 0) hud?.say.classList.remove("on")
    },
    update: (dt) => {
      fly(dt)
      view.update(dt)
    },
    draw: () => view.draw(),
    late: (dt) => {
      if (shell.name !== "play" || !game) return
      idleFor += dt
      quiet += dt
      if (idleFor > 14 && quiet > 14 && !current?.friend && view.interactive) nodSays("idle")
      hudClock += dt
      if (hudClock > 0.2) {
        hudClock = 0
        refreshHud()
      }
    },
  })

  // ─── Host events ───────────────────────────────────────────────────────────

  function applySettings(): void {
    view.calm = arcade.settings.reducedMotion
    view.fx.calm = arcade.settings.reducedMotion
    view.scheme = scheme()
  }
  /** Draw the screen up again as it is: the colors changed, or the points did. */
  function redraw(): void {
    if (shell.name === "home") showHome(true)
    else if (shell.name === "hills") showHills()
    else if (shell.name === "friends") showFriends()
    else if (shell.name === "village") showVillage()
    else if (shell.name === "looks") showLooks()
    else if (shell.name === "result") {
      if (card) renderCard(false)
      else showDark()
    } else if (shell.name === "play") {
      const said = hud?.say.textContent ?? ""
      const on = hud?.say.classList.contains("on") ?? false
      buildHud()
      if (hud) {
        hud.say.textContent = said
        hud.say.classList.toggle("on", on)
      }
    } else if (shell.name === "end") showEnd()
  }
  let schemeWas = ""
  wireHost(arcade, seam, {
    settings: () => {
      applySettings()
      resize()
      if (schemeWas !== scheme()) {
        schemeWas = scheme()
        redraw()
        view.repaint()
        view.draw()
      }
      placeVillage()
    },
    wallet: () => {
      if (shell.name === "looks") showLooks()
    },
    // The save came late, after a load that failed: every lock and count on screen is out of date.
    save: () => {
      if (shell.name === "play") return
      view.repaint()
      redraw()
    },
    problems: () => {
      // An offer shows only while it can be taken.
      if (shell.name !== "result" || !game) return
      if (card) refreshOffer()
      else if (game.over === "dark" && !seam.asking && !seam.canRelight(game.relit)) endWalk()
    },
    warning: (seconds) => {
      if (seconds === 60 && shell.name === "play") bubble("Nearly bedtime for the hill.")
    },
    grace: () => {
      if (shell.name !== "play") return false
      // Only if it is so: many doors are kept for another day, and none of them hurries.
      bubble(game && game.left <= 2 ? "Last few doors!" : "These doors will keep.", 4)
      return true
    },
    timeUp: () => {
      waits.cancel()
      // A hill in progress is kept, and comes back next visit; its round ends here.
      if (game && current && !game.over) {
        keep()
        seam.endRound(current.ref.mode === "walk" ? current.ref.pairs + game.found : 0)
      } else if (game?.over && current && shell.name === "play") {
        // Finished as the time ran out: it still counts, and was kept as it was shown.
        if (current.ref.mode === "walk" && game.over === "done") seam.walkWaits(current.ref.pairs + game.found, game.slips > 0)
        else seam.close()
      } else if (game?.over === "dark" && current?.ref.mode === "walk" && seam.inRound) seam.close()
      else seam.endRound(0)
      view.interactive = false
      view.paw = null
      view.hand = null
      showEnd()
      view.draw()
    },
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  applySettings()
  schemeWas = scheme()
  if (arcade.settings.stress) {
    const setup: Setup = { cells: 36, group: 2, set: "folk", near: 0, twists: { night: true }, hello: 0, seed: 7, lanterns: null, versus: false }
    game = new Game(setup)
    current = { ref: { mode: "hill", index: 47, moon: true, seed: 7 }, name: "The Great Muddle", look: "hollow", host: 0, hill: hillAt(47, true) as Hill, friend: null }
    shell.play("play")
    view.interactive = false
    view.setGame(game, { look: "hollow", host: 0, stress: true })
    buildHud()
    resize()
    shell.onSize(resize)
    seam.beginRound()
    return
  }
  showHome()
  shell.onSize(() => {
    resize()
    placeVillage()
  })

  if (arcade.settings.pilot) {
    test.pilot = "middle"
    test.pace = 1
    seam.save.day.fill(2, 0, 7)
    seam.save.plays = 1
  }
  void (async () => {
    if ((await seam.load()) && shell.name !== "play") {
      view.repaint()
      redraw()
    }
  })().catch((error: unknown) => console.error("[peekaburrow] could not load the save", error))
}
