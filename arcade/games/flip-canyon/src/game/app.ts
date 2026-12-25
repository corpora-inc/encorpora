// Flip Canyon: the screens, and the kit's events wired to them.
//
// Home (Play, Levels, Garage) → a level → its results card → the next. The
// save, rounds, offers of a problem and the shop live in `seam.ts`, tested
// against a fake Arcade; this file draws them. Rooms show classmates on the
// same level as live ghosts.

import type { Arcade, Member, Room } from "../../../../kit/src/index.ts"
import { LEVELS, LEVELS_PER_WORLD, type LevelRef, trackOf, WORLDS } from "../levels.ts"
import { levelOpen, nextVehicle, totalStars, WORLD_STARS, worldOpen } from "../progress.ts"
import { TICK_HZ } from "../sim/sim.ts"
import { decodeTape, PHYSICS_VERSION } from "../sim/tape.ts"
import { VEHICLES, type Vehicle, vehicleById } from "../sim/vehicles.ts"
import { drawSprite, headAt, ProceduralArt } from "./art.ts"
import { type Backdrop, makeBackdrop } from "./backdrop.ts"
import { type Frame, LOGO_PX } from "./camera.ts"
import { gainText, h, starRow, timeText } from "./dom.ts"
import { CardGuard } from "./guard.ts"
import { Hud } from "./hud.ts"
import { Calls } from "./calls.ts"
import { Settle } from "../../../../parts/input/index.ts"
import { markOffer } from "../../../../parts/offer/index.ts"
import { findAt, isWild, prepareWild } from "../wild.ts"
import { createControls } from "./input.ts"
import { drawThumbnail, signature } from "./thumbnail.ts"
import { createPilot } from "./pilot.ts"
import { type Finish, type Ghost, LevelRun, type Look3, type Stunt } from "./play.ts"
import { emptyPose, type Rider } from "./scene.ts"
import { type Earn, type FinishResult, type OfferAnswer, readPeer, RoomPacer, roomScope, Seam, type ShopItem } from "./seam.ts"
import { Sound } from "./sound.ts"
import { PAINTS, type Paint, paletteOf, WHEELS, type WheelSet } from "./theme.ts"

type GarageShelf = "buggy" | "paint" | "wheels" | "stickers"
const GARAGE_SHELVES: readonly (readonly [GarageShelf, string])[] = [
  ["buggy", "Buggy"],
  ["paint", "Paint"],
  ["wheels", "Wheels"],
  ["stickers", "Stickers"],
]

type Screen = "home" | "map" | "garage" | "play" | "results" | "end"

/** How many new things one card has room to name: the rest wait for the next. */
const cardNews = (height: number) => (height < 300 ? 2 : height < 560 ? 3 : 4)
const HINT_DRIVE = 1
const HINT_FLIP = 4

type Other = {
  level: number
  hue: number
  label: string | null
  avatar: readonly string[] | null
  samples: { at: number; x: number; y: number; c: number; s: number }[]
  pose: ReturnType<typeof emptyPose>
}

export function startFlipCanyon(arcade: Arcade, root: HTMLElement): void {
  const canvas = h("canvas", { class: "stage", label: "Flip Canyon" })
  const screenEl = h("div", { class: "screen" })
  const hud = new Hud(() => openMenu())
  const menuEl = h("div", { class: "menu", attrs: { hidden: "" } })
  root.replaceChildren(canvas, hud.root, screenEl, menuEl)
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("flip canyon needs a 2D canvas")
  const ctx: CanvasRenderingContext2D = context

  const art = new ProceduralArt()
  const sound = Sound.of(arcade)
  /** The scene behind the title drives in silence. */
  const silent = new Sound(null)
  const seam = new Seam(arcade)
  const calls = new Calls()
  const guard = new CardGuard()
  /** One press, one act: the second of a double tap never lands on the screen the first one brought. */
  const settle = new Settle()
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)

  let screen: Screen = "home"
  let run: LevelRun | null = null
  let attract: LevelRun | null = null
  let menuOpen = false
  let mapWorld = 0
  let dpr = 1
  let frame: Frame = { width: 1, height: 1, safeTop: 0, safeBottom: 0 }
  const backdrops = new Map<string, Backdrop>()

  let lastResult: { level: LevelRef; finish: Finish; result: FinishResult; answer: OfferAnswer | null } | null = null
  /** Until when the card's answer is news: it pops in once, not on every refresh after. */
  let answerFreshUntil = 0

  const records = () => seam.records()
  const currentVehicle = () => seam.currentVehicle()
  const currentLook = (): Look3 => ({ paint: seam.currentPaint(), wheels: seam.currentWheels(), decal: seam.currentDecal() })

  // ─── Drawing ───────────────────────────────────────────────────────────────

  const backdropFor = (level: LevelRef): Backdrop => {
    const look = level.worldData.look
    const key = `${look}:${level.place ?? ""}:${arcade.settings.scheme}:${Math.round(frame.width * dpr)}x${Math.round(frame.height * dpr)}`
    let b = backdrops.get(key)
    if (!b) {
      if (backdrops.size > 6) backdrops.clear()
      b = makeBackdrop(look, arcade.settings.scheme, frame.width * dpr, frame.height * dpr, level.place)
      backdrops.set(key, b)
    }
    return b
  }

  // ─── Quality: a slow device draws fewer pixels ─────────────────────────────
  //
  // Drawing is most of a frame's cost and grows with the canvas's pixels. When
  // frames run slow for a second, on any screen, the canvas drops a step in
  // resolution (down to half); when they run fast for a few seconds it climbs
  // back. A starved page could not take the host's pause promptly.

  let quality = 1
  let lastFrameAt = 0
  let frameTime = 1 / 60
  let slowFor = 0
  let fastFor = 0
  const govern = (now: number) => {
    const gap = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 0
    lastFrameAt = now
    // A pause, a hidden page or the first frame says nothing about drawing.
    if (gap <= 0 || gap > 0.25) return
    frameTime += (gap - frameTime) * 0.1
    if (frameTime > 1 / 40) {
      slowFor += gap
      fastFor = 0
    } else if (frameTime < 1 / 55) {
      fastFor += gap
      slowFor = 0
    } else slowFor = fastFor = 0
    if (slowFor > 1 && quality > 0.5) {
      quality = Math.max(0.5, quality - 0.25)
      slowFor = 0
      frameTime = 1 / 50
      resize()
    } else if (fastFor > 4 && quality < 1) {
      quality = Math.min(1, quality + 0.25)
      fastFor = 0
      resize()
    }
  }

  const resize = () => {
    const room = cardNews(frame.height)
    dpr = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * quality)
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    const inset = arcade.settings.safeArea
    frame = { width: w, height: hh, safeTop: inset.top, safeBottom: inset.bottom + padSpace(), safeLeft: inset.left }
    if (attract) attract.camera.ceiling = frame.height <= 460 ? LOGO_PX : 0
    for (const r of [run, attract]) r?.snapCamera(frame)
    still = null
    // Turned on its side, the card has room for fewer.
    if (screen === "results" && cardNews(frame.height) !== room) showResults(true)
    draw(performance.now())
  }

  /** Room for the control pads at the bottom while playing. */
  const padSpace = () => (frame.height > frame.width ? Math.min(110, frame.height * 0.13) : 70)

  const scene = () => run ?? attract

  /** A scene drawn behind a still screen, which nothing moves until the screen or the size changes. */
  let still: LevelRun | null = null

  function draw(now: number): void {
    const r = scene()
    if (!r) return
    // Behind the map, the garage and the cards, the level alone: nothing behind them reads as content.
    r.scenery = screen === "map" || screen === "garage" || screen === "results" || screen === "end"
    if (r.scenery && still === r) return
    r.render(ctx, dpr, frame, backdropFor(r.level), art, r.level.index + 1)
    still = r.scenery ? r : null
    void now
  }

  // ─── The attract scene behind menus ────────────────────────────────────────

  /** Seconds the title's drive has waited, and since it ended. */
  let attractAge = 0
  let attractDone = 0
  const attractDriver = createPilot()
  const showAttract = (level: LevelRef) => {
    if (attract?.level.index === level.index) return
    attractAge = attractDone = 0
    attract = new LevelRun(level, currentVehicle(), currentLook(), 0, null, noHooks, silent, settings)
    attract.camera.lower = 0.2
    // On a short frame the name is at the top: the buggy keeps under it.
    attract.camera.ceiling = frame.height <= 460 ? LOGO_PX : 0
    attract.snapCamera(frame)
  }
  const settings = { reducedMotion: () => arcade.settings.reducedMotion }
  const noHooks = {
    onFinish: () => {},
    onSettled: () => {},
    onStunt: () => {},
    onCrash: () => {},
    onCheckpoint: () => {},
    onGate: () => {},
    onStart: () => {},
    others: () => [] as readonly Rider[],
  }

  // ─── Rounds and levels ─────────────────────────────────────────────────────

  const upNext = () => seam.upNext()
  const titleOf = (level: LevelRef) => (isWild(level) ? `${level.data.name} · Wild canyon ${level.number}` : `Level ${level.number} · ${level.data.name}`)

  const ghostFor = (level: LevelRef): Ghost | null => {
    const kept = seam.save.lv[String(level.index)]
    if (!kept?.g || kept.gv !== PHYSICS_VERSION) return null
    const tape = decodeTape(kept.g)
    if (!tape) return null
    const paint = PAINTS.find((p) => p.id === kept.gp) ?? (PAINTS[0] as Paint)
    const wheels = WHEELS.find((w) => w.id === kept.gw) ?? (WHEELS[0] as WheelSet)
    return { tape, vehicle: vehicleById(kept.gc ?? "scout"), look: { paint, wheels, decal: kept.gd ?? "none" }, startBoost: kept.gb ?? 0, misses: kept.gm ?? 0 }
  }

  const startLevel = (level: LevelRef) => {
    if (arcade.over) return
    seam.dropOffer()
    closeMenu()
    // A run kept at a flag goes on, in the buggy it was in; with another chosen since, the level starts fresh.
    const mid = seam.save.mid?.i === level.index && seam.save.mid.gc === currentVehicle().id ? seam.save.mid : null
    const tape = mid ? decodeTape(mid.g) : null
    const boost = tape && mid ? mid.gb : seam.takeStartBoost()
    run = new LevelRun(level, currentVehicle(), currentLook(), boost, ghostFor(level), runHooks, sound, settings, tape && mid ? { tape, attempts: mid.n, before: mid.gv !== PHYSICS_VERSION } : null, tape && mid ? mid.m : seam.save.miss)
    // The flag is not on this road any more: the child is told once, by a sign, and starts it afresh.
    if (run.newRoad) seam.dropRun()
    run.snapCamera(frame)
    attract = null
    attractAge = 0
    screen = "play"
    sound.state(isWild(level) ? "wild" : level.worldData.look === "canyon" ? "play" : level.worldData.look)
    screenEl.replaceChildren()
    screenEl.hidden = true
    hud.show(`${level.number}`)
    // A second tap is already the first press of the drive.
    settle.began()
    const find = isWild(level) && !tape ? findAt(level.number) : null
    if (boost > 0 && !tape) hud.say("Start boost ready!", performance.now())
    else if (find) hud.say(find.name, performance.now(), 3000)
    controls.release()
    seam.beginRound()
    sendRoom(true)
  }

  /** Play: what comes next for this child. A tap before the save is in waits for it, so nobody starts over. */
  const playNext = () => {
    if (seam.ready) {
      startLevel(upNext())
      return
    }
    void seam.whenLoaded().then(() => {
      if (screen === "home") startLevel(upNext())
    })
  }

  const leaveLevel = (to: "map" | "home") => {
    seam.dropOffer()
    closeMenu()
    if (run) {
      seam.dropRun()
      seam.endRound(0)
      if (!isWild(run.level)) mapWorld = run.level.world
      showAttract(run.level)
    }
    run = null
    hud.hide()
    sound.hush()
    if (to === "map") showMap()
    else showHome()
  }

  const runHooks = {
    onFinish: (finish: Finish) => onFinish(finish),
    onSettled: () => {
      if (arcade.over || screen !== "play") return
      seam.offerAfterFinish()
      showResults()
    },
    onStunt: (stunt: Stunt) => {
      const now = performance.now()
      const text = calls.stunt(stunt)
      if (text) hud.shout(text, now, stunt.flips >= 2)
      if (stunt.flips > 0 && (seam.save.hint & HINT_FLIP) === 0) {
        seam.save.hint |= HINT_FLIP
        void seam.store()
      }
      seam.stunt(stunt)
    },
    onCrash: () => {},
    onCheckpoint: (n: number) => {
      hud.say(calls.flag(n), performance.now(), 1400)
      if (run) seam.keepRun(run.level, run.tape, run.vehicleId, run.boostAtStart, run.attempts, run.missesAtStart)
    },
    onStart: () => {},
    onGate: (open: boolean, misses: number) => {
      seam.misses(misses)
      // A shut gate says nothing: the hand, and the buggy that turns over beside the child's own, show the way.
      if (open) hud.say(calls.open(), performance.now(), 1400)
    },
    others: () => roomRiders(),
  }

  function onFinish(finish: Finish): void {
    const r = run
    if (!r) return
    const look = currentLook()
    const result = seam.finish(r.level, finish, { car: r.vehicleId, paint: look.paint.id, wheels: look.wheels.id, decal: look.decal })
    lastResult = { level: r.level, finish, result, answer: null }
  }

  // ─── Offers: a problem between levels, never during one ────────────────────

  const takeOffer = async () => {
    sound.state("problem")
    const answer = await seam.takeOffer()
    sound.state("results")
    if (!answer) return
    // What the problem meant here, on the card the child asked from: the chest
    // opened and what it gave, or it stayed shut; the time the host added.
    // Closed or never shown, the offer is back as it was.
    if (answer.outcome === "correct") sound.chest()
    else if (answer.outcome === "incorrect") sound.latch()
    if (lastResult) lastResult.answer = answer
    answerFreshUntil = performance.now() + 700
    if (screen === "results") showResults(true)
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    // A refresh of the same card leaves the guard as it is.
    if (next !== screen) {
      guard.lower()
      settle.turned(performance.now(), screen === "play")
    }
    screen = next
    still = null
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  /** The host's balance: its bare number beside the coin mark. */
  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "wallet" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(balance) }))
  }

  const starBadge = () => h("div", { class: "badge", label: "Stars" }, h("span", { class: "star on", text: "★" }), h("span", { text: format(totalStars(records())) }))

  function showHome(): void {
    const level = upNext()
    showAttract(level)
    sound.state("title")
    const play = h("button", { class: "primary play", on: () => playNext() }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: "Play" }))
    setScreen(
      "home",
      h("div", { class: "home-top" }, starBadge()),
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Flip Canyon" } }, h("span", { class: "logo-flip", text: "FLIP" }), h("span", { class: "logo-canyon", text: "CANYON" })),
      h("div", { class: "home-play" }, play, h("div", { class: "home-level", text: isWild(level) ? level.data.name : `Level ${level.number}` })),
      h(
        "div",
        { class: "home-row" },
        h("button", { class: "tile", on: () => { sound.choose(); showMap(isWild(level) ? mapWorld : level.world) } }, h("span", { class: "icon map-icon" }), h("span", { text: "Levels" })),
        h("button", { class: "tile", on: () => { sound.choose(); showGarage() } }, h("span", { class: "icon car-icon" }), h("span", { text: "Garage" })),
        seam.wildOpen() ? h("button", { class: "tile", label: "Wild canyon", on: () => startLevel(seam.nextWild()) }, h("span", { class: "icon wild-icon" }), h("span", { text: "Wild" })) : null,
      ),
    )
  }

  const thumbs = new Map<string, HTMLCanvasElement>()
  const thumbnail = (level: LevelRef): HTMLCanvasElement => {
    const key = `${level.index}:${arcade.settings.scheme}`
    const known = thumbs.get(key)
    if (known) return copyCanvas(known)
    const c = document.createElement("canvas")
    const w = 160
    const hh = 52
    c.width = w * 2
    c.height = hh * 2
    const g = c.getContext("2d")
    if (g) drawThumbnail(g, trackOf(level), signature(level), paletteOf(level.worldData.look, arcade.settings.scheme), art, w * 2, hh * 2)
    thumbs.set(key, c)
    return copyCanvas(c)
  }

  function showMap(world = mapWorld): void {
    mapWorld = world
    sound.state("shelf")
    const recs = records()
    const total = totalStars(recs)
    const firstOfWorld = LEVELS[world * LEVELS_PER_WORLD] as LevelRef
    showAttract(firstOfWorld)
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...WORLDS.map((w, i) => {
        const open = worldOpen(recs, i)
        const tab = h(
          "button",
          { class: `tab ${w.look}${i === world ? " on" : ""}`, on: () => showMap(i), label: open ? w.name : `${w.name}: ${WORLD_STARS[i]} stars to open`, attrs: { role: "tab", "aria-selected": String(i === world) } },
          h("span", { class: "tab-name", text: w.name }),
          open ? null : h("span", { class: "tab-lock" }, h("span", { class: "lock" }), h("span", { text: `${WORLD_STARS[i]}★` })),
        )
        return tab
      }),
    )
    const grid = h("div", { class: "grid" })
    const worldIsOpen = worldOpen(recs, world)
    for (const level of LEVELS.filter((l) => l.world === world)) {
      const open = levelOpen(recs, level)
      const rec = recs[level.index]
      const thumb = thumbnail(level)
      const card = h(
        "button",
        { class: `card${open ? "" : " locked"}${rec ? " done" : ""}`, disabled: !open, on: () => startLevel(level), label: `Level ${level.number}: ${level.data.name}` },
        h("span", { class: "card-num", text: String(level.number) }),
        thumb,
        h("span", { class: "card-name", text: level.data.name }),
        open ? starRow(rec?.stars ?? 0) : h("span", { class: "lock" }),
        rec ? h("span", { class: "card-time", text: timeText(rec.ticks / TICK_HZ) }) : null,
      )
      grid.append(card)
    }
    const need = (WORLD_STARS[world] ?? 0) - total
    setScreen(
      "map",
      h("div", { class: "bar" }, starBadge(), tabs, h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      worldIsOpen ? grid : h("div", { class: "locked-world" }, h("span", { class: "lock big" }), h("p", { text: `${need} more ★` })),
    )
    if (worldIsOpen) grid.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true })
  }

  const preview = (vehicle: Vehicle, look: Look3, width: number, height: number): HTMLCanvasElement => {
    const c = document.createElement("canvas")
    c.width = width * 2
    c.height = height * 2
    const g = c.getContext("2d")
    if (!g) return c
    const scale = (height * 2) / 2.95
    g.setTransform(scale, 0, 0, -scale, width, height * 2 - 0.15 * scale)
    const y = 0.95
    const wy = y - 0.43
    for (let i = 0; i < 2; i++) {
      const [mx] = vehicle.mounts[i] as readonly [number, number]
      g.strokeStyle = "#1f1a2e"
      g.lineWidth = 0.18
      g.beginPath()
      g.moveTo(mx, y - 0.05)
      g.lineTo(mx, wy)
      g.stroke()
      drawSprite(g, art.wheel(vehicle, i as 0 | 1, look.wheels), mx, wy + (vehicle.wheelRadius[i] as number) - 0.45, Math.cos(i), Math.sin(i))
    }
    drawSprite(g, art.body(vehicle, look.paint, look.decal), 0, y)
    const seat = headAt(vehicle.look.shape, "calm", 0, 0, true)
    drawSprite(g, art.head(vehicle, look.paint, "calm"), -0.04 + seat.x, y + 0.7 + seat.y, Math.cos(seat.tilt), Math.sin(seat.tilt))
    return c
  }

  /** What play earns an item by, short, for its swatch. */
  const earnText = (earn: Earn) => ("stars" in earn ? `${format(earn.stars)}★` : "levels" in earn ? `${format(earn.levels)} 🏁` : "wilds" in earn ? `${format(earn.wilds)}★ ⛰` : `${format(earn.stunts)} ↻`)
  const earnLabel = (earn: Earn) =>
    "stars" in earn ? `${format(earn.stars)} stars` : "levels" in earn ? `${format(earn.levels)} levels finished` : "wilds" in earn ? `${format(earn.wilds)} stars in the wild canyons` : `${format(earn.stunts)} stunts landed`

  /** A shop item: chosen with a tap when the child has it, bought sooner where it can be, else what play earns it. */
  const swatch = (item: ShopItem, on: boolean, face: HTMLElement, pick: () => void, purchase: () => void) => {
    const label = item.have ? item.name : [item.name, item.earn ? earnLabel(item.earn) : null, item.price !== null ? format(item.price) : null].filter((x) => x !== null).join(", ")
    const props = { class: `swatch${on ? " on" : ""}${item.have ? "" : " shop"}`, label }
    const parts = [
      face,
      item.have || item.price === null ? null : h("span", { class: "price" }, h("span", { class: "coin", attrs: { "aria-hidden": "true" } }), h("span", { text: format(item.price) })),
      item.have || !item.earn ? null : h("span", { class: "earn", text: earnText(item.earn) }),
    ]
    if (item.action === null) return h("div", { ...props, attrs: { role: "img" } }, ...parts)
    return h("button", { ...props, on: item.action === "choose" ? pick : purchase }, ...parts)
  }

  let garageShelf: GarageShelf = "buggy"
  /** The page of paints in view; `null`: the one with the paint on the buggy. */
  let paintPage: number | null = null
  /** How many swatches one page holds in this frame: a full shelf is over fifty, and every one has to be on screen. */
  const paintsPerPage = () => {
    const short = frame.height <= 460
    const wide = (frame.width >= 900 && frame.height >= 600) || (frame.width >= 700 && frame.height >= 740) ? 1.6 : 1
    const width = Math.min(560, (short ? frame.width - 230 : frame.width) / wide - 34)
    const height = (frame.height - (short ? 122 : 296)) / wide
    return Math.max(4, Math.floor((width + 6) / 58) * Math.max(1, Math.floor((height + 6) / 64)))
  }

  function showGarage(): void {
    showAttract(upNext())
    sound.state("shelf")
    const recs = records()
    const stars = totalStars(recs)
    const look = currentLook()
    const shop = seam.shop()
    const choose = (kind: "car" | "paint" | "wheels" | "sticker", id: string) => {
      if (!seam.choose(kind, id)) return
      sound.choose()
      attract = null
      showGarage()
    }
    const buy = async (kind: "paint" | "wheels", id: string) => {
      const answer = await seam.buy(kind, id)
      if (answer === "bought") sound.chest()
      else if (answer !== null && answer !== "declined") console.warn(`[flip-canyon] the host did not sell ${id} (${answer})`)
      if (screen === "garage") showGarage()
      // Spends come back once the purchase is kept.
      await seam.settled()
      if (screen === "garage") showGarage()
    }
    const cars = h(
      "div",
      { class: "shelf cars" },
      ...VEHICLES.map((v) => {
        const open = stars >= v.unlock
        const on = currentVehicle().id === v.id
        return h(
          "button",
          { class: `car${on ? " on" : ""}${open ? "" : " locked"}`, disabled: !open, on: () => choose("car", v.id), label: open ? `${v.name}: ${v.blurb}` : `${v.name}: ${v.unlock} stars` },
          preview(v, look, 144, 96),
          h("span", { class: "car-name", text: v.name }),
          // Its price in stars stands under it: the buggy itself can be seen.
          open ? null : h("span", { class: "need" }, h("span", { class: "lock" }), h("span", { text: `${v.unlock}★` })),
        )
      }),
    )
    const perPage = paintsPerPage()
    const pages = Math.ceil(shop.paints.length / perPage)
    const page = Math.max(0, Math.min(pages - 1, paintPage ?? Math.floor(Math.max(0, shop.paints.findIndex((p) => p.id === look.paint.id)) / perPage)))
    const turn = (by: number) => {
      paintPage = page + by
      sound.choose()
      showGarage()
      screenEl.querySelector<HTMLButtonElement>(by < 0 ? ".page.back:not(:disabled)" : ".page.on:not(:disabled)")?.focus({ preventScroll: true })
    }
    const pager =
      pages < 2
        ? null
        : h(
            "div",
            { class: "pager" },
            h("button", { class: "page back", label: "Paints before", disabled: page === 0, on: () => turn(-1) }),
            h("span", { class: "page-at", text: `${format(page + 1)} / ${format(pages)}` }),
            h("button", { class: "page on", label: "More paints", disabled: page === pages - 1, on: () => turn(1) }),
          )
    const paints = h(
      "div",
      { class: "shelf swatches" },
      ...shop.paints.slice(page * perPage, (page + 1) * perPage).map((item) => {
        const p = PAINTS.find((x) => x.id === item.id) as Paint
        const face = h("span", { class: `chip ${p.pattern ?? ""}`, attrs: { style: `--a:${p.body};--b:${p.stripe};--c:${p.trim}` } })
        return swatch(item, look.paint.id === p.id, face, () => choose("paint", p.id), () => void buy("paint", p.id))
      }),
    )
    const rims = h(
      "div",
      { class: "shelf swatches" },
      ...shop.wheels.map((item) => {
        const w = WHEELS.find((x) => x.id === item.id) as WheelSet
        const face = h("span", { class: `rim ${w.style}`, attrs: { style: `--a:${w.hub};--b:${w.tyre}` } })
        return swatch(item, look.wheels.id === w.id, face, () => choose("wheels", w.id), () => void buy("wheels", w.id))
      }),
    )
    const stickers = h(
      "div",
      { class: "shelf swatches" },
      ...shop.stickers.map((item) =>
        swatch(
          item,
          look.decal === item.id,
          h("span", { class: `sticker ${item.id}` }),
          () => choose("sticker", item.id),
          () => {},
        ),
      ),
    )
    const next = nextVehicle(recs)
    // One shelf at a time, chosen by tabs in the header: every item is on screen at any size.
    const shelves: Record<GarageShelf, HTMLElement> = {
      buggy: h("div", { class: "shelf-group" }, cars, next ? h("p", { class: "hint", text: `${next.unlock - stars} more ★ for ${next.name}` }) : null),
      paint: h("div", { class: "shelf-group" }, paints, pager),
      wheels: rims,
      stickers,
    }
    const tabs = h(
      "div",
      { class: "tabs", attrs: { role: "tablist" } },
      ...GARAGE_SHELVES.map(([id, name]) =>
        h("button", { class: `tab${id === garageShelf ? " on" : ""}`, on: () => openShelf(id), attrs: { role: "tab", "aria-selected": String(id === garageShelf) } }, h("span", { class: "tab-name", text: name })),
      ),
    )
    setScreen(
      "garage",
      h("div", { class: "bar" }, wallet() ?? starBadge(), tabs, h("button", { class: "close-x", label: "Close", on: () => showHome() })),
      h(
        "div",
        { class: "garage-body" },
        h(
          "div",
          { class: "garage-hero" },
          preview(currentVehicle(), look, 150, 96),
          h("div", { class: "hero-text" }, h("div", { class: "hero-name", text: `${currentVehicle().driver} and the ${currentVehicle().name}` }), h("div", { class: "hero-blurb", text: currentVehicle().blurb })),
        ),
        shelves[garageShelf],
      ),
    )
    screenEl.querySelector<HTMLButtonElement>(".close-x")?.focus({ preventScroll: true })
  }

  const openShelf = (shelf: GarageShelf) => {
    if (shelf === garageShelf) return
    garageShelf = shelf
    paintPage = null
    sound.choose()
    showGarage()
    screenEl.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true })
  }

  function showResults(refresh = false): void {
    const shown = lastResult
    if (!shown) return
    hud.hide()
    const { level, finish, answer } = shown
    const { stars, best, previous } = shown.result
    const seconds = finish.ticks / TICK_HZ
    const following = seam.after(level)
    // The card renders from the pending offer: a problems event never takes it away.
    const offer = seam.pending
    const won = shown.result.won.slice(0, cardNews(frame.height))
    if (!refresh) seam.told(won)
    const starsEl = h("div", { class: `big-stars${refresh ? " still" : ""}` })
    for (let i = 0; i < 3; i++) starsEl.append(h("span", { class: `big-star${i < stars ? " on" : ""}`, text: "★", attrs: { style: `--i:${i}` } }))
    const delta = previous !== null && previous !== finish.ticks ? (finish.ticks - previous) / TICK_HZ : null
    const targets = level.data.stars
    const nextStar = stars === 3 ? null : stars === 2 ? targets[0] : targets[1]
    const reward = answer?.reward ? (answer.reward.kind === "sticker" ? `New sticker: ${answer.reward.sticker.name}` : "Start boost for your next level") : null
    const gained = answer ? gainText(answer.secondsAdded) : ""
    const fresh = performance.now() < answerFreshUntil ? " fresh" : ""
    const stayed = answer?.outcome === "incorrect" ? (answer.kind === "chest" ? "The chest stays shut" : "The clock runs on as it was") : null
    const card = h(
      "div",
      { class: "result-card" },
      h(
        "div",
        { class: "result-main" },
      h("div", { class: "result-level", text: titleOf(level) }),
      starsEl,
      h("div", { class: "result-time", text: timeText(seconds) }),
      best && previous !== null ? h("div", { class: "result-best", text: "New best!" }) : delta !== null ? h("div", { class: "result-delta", text: `${delta > 0 ? "+" : "−"}${timeText(Math.abs(delta))} vs best` }) : null,
      nextStar !== null ? h("div", { class: "result-next", text: `★ at ${timeText(nextStar)}` }) : null,
      finish.flips + finish.perfects > 0
        ? h(
            "div",
            { class: "result-stunts" },
            finish.flips > 0 ? h("span", { class: "chip-stat", text: `${finish.flips} flip${finish.flips === 1 ? "" : "s"}` }) : null,
            finish.perfects > 0 ? h("span", { class: "chip-stat", text: `${finish.perfects} clean` }) : null,
          )
        : null,
      ),
      h(
        "div",
        { class: "result-side" },
      ...won.map((name) => h("div", { class: `reward${refresh ? "" : " fresh"}`, text: `New: ${name}` })),
      h(
        "div",
        { class: "result-actions" },
        h("button", { class: "secondary round", on: () => leaveLevel("map"), label: "Levels" }, h("span", { class: "icon map-icon small" })),
        h("button", { class: `again ${following ? "secondary" : "primary"}`, on: () => startLevel(level), label: "Again" }, h("span", { class: "again-icon" }), h("span", { class: "again-text", text: "Again" })),
        following ? h("button", { class: "primary", on: () => startLevel(following) }, h("span", { text: "Next" }), h("span", { class: "play-icon small" })) : null,
      ),
      // The answer stands where the offer stood, in the same room, so the buttons above it stay under the thumb.
      offer || reward || gained || stayed
        ? h(
            "div",
            { class: "result-answer" },
            ...(offer
              ? [
                  markOffer(
                    h(
                      "button",
                      { class: `offer ${offer}`, on: () => void takeOffer() },
                      h("span", { class: offer === "chest" ? "chest-icon" : "clock-icon" }),
                      h("span", { text: offer === "chest" ? "Open the chest" : "Solve one for more time" }),
                    ),
                    offer === "chest" ? "Open the chest" : "More time",
                  ),
                ]
              : [
                  reward ? h("div", { class: `reward${fresh}`, text: reward }) : null,
                  gained ? h("div", { class: `reward time${fresh}` }, h("span", { class: "clock-icon", attrs: { "aria-hidden": "true" } }), h("span", { text: `${gained} more time` })) : null,
                  stayed ? h("div", { class: `offer-result${fresh}`, text: stayed }) : null,
                ]),
          )
        : null,
      ),
    )
    setScreen("results", card)
    if (!refresh) {
      guard.raise()
      sound.state("results")
      // Each star rings as it lights (the same times as its pop in style.css).
      for (let i = 0; i < stars; i++) {
        setTimeout(() => {
          if (screen === "results" && !arcade.over) sound.star(i)
        }, 260 + i * 220)
      }
    }
  }

  function showEnd(): void {
    hud.hide()
    closeMenu()
    const next = upNext()
    // The card stands on the level's own scene, whatever was being driven.
    showAttract(next)
    // Time is up: the score has stopped by itself and is not begun again.
    if (!arcade.over) sound.state("over")
    const visit = seam.visit
    const lines: HTMLElement[] = []
    // Won, and time ran out before a card could say so.
    const news = seam.save.news.slice(0, 3)
    seam.told(news)
    if (visit.finished > 0) lines.push(h("p", { text: `${visit.finished} level${visit.finished === 1 ? "" : "s"} finished` }))
    if (visit.stars > 0) lines.push(h("p", { text: `+${visit.stars} ★` }))
    if (visit.flips > 0) lines.push(h("p", { text: `${visit.flips} flip${visit.flips === 1 ? "" : "s"}` }))
    if (visit.perfects > 0) lines.push(h("p", { text: `${visit.perfects} clean landing${visit.perfects === 1 ? "" : "s"}` }))
    setScreen(
      "end",
      h(
        "div",
        { class: "result-card end-card" },
        // Two halves: one over the other, or side by side where the frame is short.
        h("div", { class: "result-main" }, h("div", { class: "end-title", text: calls.timeUp(visit.finished, seam.save.mid !== null) }), ...lines),
        h(
          "div",
          { class: "result-side" },
          ...news.map((name) => h("div", { class: "reward", text: `New: ${name}` })),
          h("div", { class: "end-next" }, h("span", { text: "Next time:" }), h("strong", { text: titleOf(next) })),
        ),
      ),
    )
  }

  // ─── The in-level menu ─────────────────────────────────────────────────────

  // Hosts own pause. This menu is the child's own: Restart or Levels, opened
  // only when asked, the engine hushed while it is open.
  function openMenu(): void {
    // Past the flag the card is on its way: nothing to restart or leave.
    if (screen !== "play" || !run || run.status === "finished" || arcade.over || menuOpen) return
    menuOpen = true
    settle.turned(performance.now(), true)
    hud.root.classList.add("menu-open")
    controls.release()
    sound.hush()
    menuEl.hidden = false
    menuEl.replaceChildren(
      h(
        "div",
        { class: "menu-card" },
        h("button", { class: "close-x", label: "Close", on: () => closeMenu() }),
        h(
          "button",
          {
            class: "primary",
            on: () => {
              closeMenu()
              seam.dropRun()
              run?.restart()
            },
          },
          h("span", { class: "again-icon" }),
          h("span", { text: "Restart" }),
        ),
        h("button", { class: "secondary", on: () => leaveLevel("map") }, h("span", { class: "icon map-icon small" }), h("span", { text: "Levels" })),
      ),
    )
    menuEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  menuEl.addEventListener("click", (event) => {
    if (event.target === menuEl) closeMenu()
  })

  function closeMenu(): void {
    if (menuOpen) settle.began()
    menuOpen = false
    hud.root.classList.remove("menu-open")
    menuEl.hidden = true
    menuEl.replaceChildren()
  }

  // ─── Controls ──────────────────────────────────────────────────────────────

  const controls = createControls(
    canvas,
    () => screen === "play" && !menuOpen && !arcade.paused && !arcade.over,
    () => {},
  )

  // On the home screen the whole scene is a Play button.
  canvas.addEventListener("pointerdown", (event) => {
    if (screen !== "home" || arcade.over) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    playNext()
  })

  const swallow = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  // What the settling refuses never reaches a button, nor the title's scene. In play every press is the child's.
  const settling = () => screen !== "play" || menuOpen
  window.addEventListener("pointerdown", (event) => settle.press(event.clientX, event.clientY, performance.now(), event.pointerId) && settling() && swallow(event), true)
  for (const up of ["pointerup", "pointercancel"] as const) window.addEventListener(up, (event) => settle.release(event.pointerId), true)
  window.addEventListener("click", (event) => event.isTrusted && event.detail > 0 && settle.click() && settling() && swallow(event), true)
  const presses = (key: string) => key === "Enter" || key === " "
  window.addEventListener("keydown", (event) => presses(event.key) && settle.key(event.repeat, performance.now()) && settling() && swallow(event), true)
  window.addEventListener("keyup", (event) => presses(event.key) && settle.keyUp(performance.now()), true)
  window.addEventListener("keydown", (event) => guard.keydown(event.key, event.repeat) && swallow(event), true)
  window.addEventListener("keyup", (event) => guard.keyup(event.key) && swallow(event), true)
  screenEl.addEventListener("click", (event) => event.isTrusted && guard.press() && swallow(event), true)
  window.addEventListener("blur", () => guard.forget())

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (screen === "play") {
        if (menuOpen) closeMenu()
        else openMenu()
      } else if (screen === "map" || screen === "garage") showHome()
      // On home, Escape does nothing: closing the game belongs to the host's bar.
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "home") {
        event.preventDefault()
        playNext()
      } else if (screen === "results" && lastResult) {
        event.preventDefault()
        startLevel(seam.after(lastResult.level) ?? lastResult.level)
      } else if (screen === "play" && event.key === "Enter" && run?.status === "crashed") run.restart()
    }
    if (screen === "play" && (event.key === "r" || event.key === "R") && !event.repeat && !menuOpen && run?.status !== "finished") {
      seam.dropRun()
      run?.restart()
    }
  })

  // ─── Rooms: classmates on the same level, as live ghosts ───────────────────

  let room: Room | null = null
  const others = new Map<string, Other>()
  const pacer = new RoomPacer()
  const hueOf = (avatar: readonly string[] | null) => {
    if (!avatar || avatar.length === 0) return 200
    let hash = 0
    for (const ch of avatar.join("|")) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
    return hash % 360
  }
  const seat = (members: readonly Member[]) => {
    if (!room) return
    for (const id of [...others.keys()]) if (!members.some((m) => m.id === id)) others.delete(id)
    for (const m of members) {
      if (m.id === room.self) continue
      const known = others.get(m.id)
      others.set(m.id, known ?? { level: -1, hue: hueOf(m.avatar), label: m.label, avatar: m.avatar, samples: [], pose: emptyPose() })
    }
  }
  const joinRoom = async () => {
    const scope = roomScope(arcade.rooms.scopes)
    if (!scope) return
    room = await arcade.rooms.join(scope)
    if (!room) return
    const joined = room
    seat(joined.members)
    joined.onMembers(seat)
    joined.onState((from, state) => {
      const other = others.get(from)
      const peer = readPeer(state)
      if (!other || !peer) return
      if (peer.level !== other.level) other.samples = []
      other.level = peer.level
      other.samples.push({ at: performance.now(), x: peer.x, y: peer.y, c: peer.c, s: peer.s })
      if (other.samples.length > 8) other.samples.shift()
    })
    joined.onClosed(() => {
      others.clear()
      room = null
    })
  }
  /** Our position to the room: paced, and at once (within the limit) on a level start. */
  const sendRoom = (urgent = false) => {
    if (!room || !run || isWild(run.level) || !pacer.take(performance.now(), urgent)) return
    const s = run.state
    room.send([run.level.index, round3(s.x), round3(s.y), round3(s.c), round3(s.s)])
  }
  const roomPaints = PAINTS.slice(0, 6)
  const roomRiders = (): Rider[] => {
    if (!run || others.size === 0) return []
    const riders: Rider[] = []
    const now = performance.now() - 150
    for (const other of others.values()) {
      if (other.level !== run.level.index || other.samples.length === 0) continue
      const samples = other.samples
      let a = samples[0] as Other["samples"][number]
      let b = a
      for (let i = 1; i < samples.length; i++) {
        const sample = samples[i] as Other["samples"][number]
        if (sample.at <= now) a = sample
        b = sample
        if (sample.at > now) break
      }
      const t = b.at > a.at ? Math.max(0, Math.min(1, (now - a.at) / (b.at - a.at))) : 1
      const pose = other.pose
      pose.x = a.x + (b.x - a.x) * t
      pose.y = a.y + (b.y - a.y) * t
      const c = a.c + (b.c - a.c) * t
      const s = a.s + (b.s - a.s) * t
      const n = Math.sqrt(c * c + s * s) || 1
      pose.c = c / n
      pose.s = s / n
      const v = VEHICLES[0] as Vehicle
      for (let i = 0; i < 2; i++) {
        const [mx, my] = v.mounts[i] as readonly [number, number]
        const lx = mx
        const ly = my - 0.42
        const w = pose.wheels[i] as Rider["pose"]["wheels"][number]
        w.x = pose.x + pose.c * lx - pose.s * ly
        w.y = pose.y + pose.s * lx + pose.c * ly
        w.spin = -pose.x / 0.45
      }
      const paint = roomPaints[other.hue % roomPaints.length] as Paint
      riders.push({ pose, vehicle: v, paint, wheels: WHEELS[0] as WheelSet, decal: "none", alpha: 0.5, marker: `hsl(${other.hue} 80% 60%)` })
    }
    return riders
  }

  // ─── The loop ──────────────────────────────────────────────────────────────

  // The game playing itself, when the check or an auditor asks: it presses what a child presses.
  const pilot = arcade.settings.pilot ? createPilot() : null
  let pilotWait = 0
  const pilotPress = (dt: number) => {
    if (screen === "play" || arcade.over) {
      pilotWait = 0
      return
    }
    pilotWait += dt
    if (pilotWait < (screen === "results" ? 3.5 : 1.5)) return
    pilotWait = 0
    screenEl.querySelector<HTMLButtonElement>("button.primary, .close-x")?.click()
  }

  arcade.loop((dt) => {
    const now = performance.now()
    if (pilot) pilotPress(dt)
    // The next wild canyon is made a little each frame, ahead of being asked for.
    if (seam.wildOpen()) prepareWild(seam.save.wild + (run && isWild(run.level) ? 2 : 1), 40)
    if (screen === "play" && run) {
      const input = menuOpen ? 0 : pilot ? pilot.pedals(run.world) : controls.bits()
      if (!menuOpen) run.update(dt, input, now, frame)
      hud.update(now, run.seconds, run.level.data.stars, run.progress, run.ghostProgress)
      const save = seam.save
      const first = ((save.hint & HINT_DRIVE) === 0 && !run.started) || run.held
      const keys = controls.last === "key"
      hud.pads((input & 2) !== 0, (input & 1) !== 0, run.airborne, keys)
      if (run.started && (save.hint & HINT_DRIVE) === 0) {
        save.hint |= HINT_DRIVE
        void seam.store()
      }
      // Gas to set off; then, in the air, the pad that turns the buggy over: until the first flip, and wherever a gate is shut.
      hud.hand(first ? "right" : run.lesson((save.hint & HINT_FLIP) !== 0), now, arcade.settings.reducedMotion, run.world.backHeld)
      sendRoom()
    } else if (attract && !attract.scenery) {
      // Behind the title the child's own buggy drives the next level, over and over; with reduced motion it waits.
      attractAge += dt
      if (attract.status === "finished" || attract.status === "crashed") attractDone += dt
      if (attractDone > 2) {
        attractDone = attractAge = 0
        attract.restart()
        attract.snapCamera(frame)
      }
      attract.update(dt, attractAge > 1 && !arcade.settings.reducedMotion ? attractDriver.pedals(attract.world) : 0, now, frame)
    }
    draw(now)
    govern(now)
  })

  function applySettings(): void {
    const root = document.documentElement
    root.toggleAttribute("data-calm", arcade.settings.reducedMotion)
    root.setAttribute("data-scheme", arcade.settings.scheme)
  }

  // ─── Host events ───────────────────────────────────────────────────────────

  arcade.on("settings", () => {
    applySettings()
    resize()
    thumbs.clear()
    if (screen === "map") showMap()
    else if (screen === "garage") showGarage()
  })
  arcade.on("wallet", () => {
    if (screen === "garage") showGarage()
  })
  // The host's record of what was bought changed (a spend here or on another device).
  arcade.on("owned", () => {
    if (screen === "garage") showGarage()
  })
  arcade.on("problems", () => {
    // The card draws from the pending offer, so this only refreshes it.
    if (screen === "results") showResults(true)
  })
  arcade.on("warning", (seconds) => {
    seam.warning(seconds)
    if (seconds === 60 && screen === "play") hud.say("Almost time!", performance.now(), 3000)
  })
  arcade.on("clock", () => {
    if (arcade.clock.grace && screen === "play") hud.say("Last run — finish it!", performance.now(), 3500)
  })
  arcade.on("pause", () => {
    controls.release()
    document.documentElement.setAttribute("data-paused", "")
  })
  arcade.on("resume", () => {
    document.documentElement.removeAttribute("data-paused")
  })
  arcade.on("time-up", () => {
    // A run past its flag was kept as it crossed. Any open round ends with nothing.
    seam.timeUp()
    closeMenu()
    controls.release()
    sound.hush()
    run = null
    showEnd()
    draw(performance.now())
  })

  // ─── Start ─────────────────────────────────────────────────────────────────

  new ResizeObserver(resize).observe(canvas)
  applySettings()
  resize()
  showHome()
  draw(performance.now())

  void (async () => {
    if ((await seam.load()) && screen === "home") {
      attract = null
      showHome()
    }
    await joinRoom()
  })().catch((error: unknown) => console.error("[flip-canyon] could not load the save or join a room", error))
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

function copyCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = source.width
  c.height = source.height
  c.getContext("2d")?.drawImage(source, 0, 0)
  return c
}
