// Flip Canyon: the screens and every use of the kit.
//
// Home (Play, Levels, Garage) → a level → its results card → the next. The
// kit's clock, warnings, grace and time-up; rounds (one per level attempt
// sequence); problems as offers between levels only; the wallet for paints
// and wheels; the save; declared events; rooms, where classmates on the
// same level appear as live ghosts.

import type { Arcade, Json, Member, ProblemResult, Room } from "../../../../kit/src/index.ts"
import { LEVELS, LEVELS_PER_WORLD, type LevelRef, trackOf, WORLDS } from "../levels.ts"
import { levelAfter, levelOpen, nextLevel, nextVehicle, starsFor, totalStars, vehicleOpen, WORLD_STARS, worldOpen } from "../progress.ts"
import { emptySave, fitSave, mergeSaves, readSave, recordFinish, recordsOf, type SaveData } from "../save.ts"
import { TICK_HZ } from "../sim/sim.ts"
import { decodeTape, PHYSICS_VERSION } from "../sim/tape.ts"
import { VEHICLES, type Vehicle, vehicleById } from "../sim/vehicles.ts"
import { drawSprite, ProceduralArt } from "./art.ts"
import { type Backdrop, makeBackdrop } from "./backdrop.ts"
import type { Frame } from "./camera.ts"
import { h, starRow, timeText } from "./dom.ts"
import { Hud } from "./hud.ts"
import { createControls } from "./input.ts"
import { type Finish, type Ghost, LevelRun, type Look3, type Stunt } from "./play.ts"
import { emptyPose, type Rider } from "./scene.ts"
import { Sound } from "./sound.ts"
import { DECALS, PAINTS, type Paint, paletteOf, WHEELS, type WheelSet } from "./theme.ts"

type Screen = "home" | "map" | "garage" | "play" | "results" | "end"

const HINT_DRIVE = 1
const HINT_AIR = 2
/** Levels between offers of a problem (a chest, or more time). */
const OFFER_EVERY = 3
const START_BOOST = 1.5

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
  const sound = new Sound(
    () => arcade.audio(),
    () => arcade.settings.sound,
  )
  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)

  let screen: Screen = "home"
  let save: SaveData = emptySave()
  let revision = 0
  let run: LevelRun | null = null
  let attract: LevelRun | null = null
  let menuOpen = false
  let roundOpen = false
  let finishedRound = false
  let mapWorld = 0
  let dpr = 1
  let frame: Frame = { width: 1, height: 1, safeTop: 0, safeBottom: 0 }
  const backdrops = new Map<string, Backdrop>()

  // This visit, for the end card.
  const visit = { finished: 0, stars: 0, flips: 0, perfects: 0, bestLevel: -1 }
  let sinceOffer = 1
  let extendPending = false
  let extendOffered = false
  let chestsOpened = 0
  let lastResult: { level: LevelRef; finish: Finish; stars: number; best: boolean; previous: number | null; secondsAdded: number; reward: string | null } | null = null

  const records = () => recordsOf(save)

  // ─── Saves ─────────────────────────────────────────────────────────────────

  let storing = false
  let storeAgain = false
  const store = async (): Promise<void> => {
    if (!arcade.saves.available) return
    if (storing) {
      storeAgain = true
      return
    }
    storing = true
    try {
      save = fitSave(save)
      let result = await arcade.saves.store(save as unknown as Json, revision)
      if (!result.ok && result.code === "stale") {
        // Another device saved first: keep the better of each and store over it.
        save = mergeSaves(save, readSave(result.save.data))
        revision = result.save.revision
        result = await arcade.saves.store(save as unknown as Json, revision)
      }
      if (result.ok) revision = result.revision
      else console.error(`[flip-canyon] the save was not kept (${result.code})`)
    } finally {
      storing = false
      if (storeAgain) {
        storeAgain = false
        void store()
      }
    }
  }

  // ─── Choices: buggy, paint, wheels, sticker ───────────────────────────────

  const owned = (sku: string | null) => sku === null || save.own.includes(sku)
  const currentVehicle = (): Vehicle => {
    const v = vehicleById(save.car)
    return vehicleOpen(records(), v) ? v : (VEHICLES[0] as Vehicle)
  }
  const currentPaint = (): Paint => {
    const p = PAINTS.find((x) => x.id === save.paint)
    return p && owned(p.sku) ? p : (PAINTS[0] as Paint)
  }
  const currentWheels = (): WheelSet => {
    const w = WHEELS.find((x) => x.id === save.wheels)
    return w && owned(w.sku) ? w : (WHEELS[0] as WheelSet)
  }
  const currentLook = (): Look3 => ({ paint: currentPaint(), wheels: currentWheels(), decal: save.decals.includes(save.decal) ? save.decal : "none" })

  // ─── Drawing ───────────────────────────────────────────────────────────────

  const backdropFor = (level: LevelRef): Backdrop => {
    const look = level.worldData.look
    const key = `${look}:${arcade.settings.scheme}:${Math.round(frame.width * dpr)}x${Math.round(frame.height * dpr)}`
    let b = backdrops.get(key)
    if (!b) {
      if (backdrops.size > 6) backdrops.clear()
      b = makeBackdrop(look, arcade.settings.scheme, frame.width * dpr, frame.height * dpr)
      backdrops.set(key, b)
    }
    return b
  }

  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = canvas.clientWidth || window.innerWidth
    const hh = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(hh * dpr))
    const inset = arcade.settings.safeArea
    frame = { width: w, height: hh, safeTop: inset.top, safeBottom: inset.bottom + padSpace() }
    for (const r of [run, attract]) r?.snapCamera(frame)
    draw(performance.now())
  }

  /** Room for the control pads at the bottom while playing. */
  const padSpace = () => (frame.height > frame.width ? Math.min(110, frame.height * 0.13) : 70)

  const scene = () => run ?? attract

  function draw(now: number): void {
    const r = scene()
    if (!r) return
    r.render(ctx, dpr, frame, backdropFor(r.level), art, r.level.index + 1)
    void now
  }

  // ─── The attract scene behind menus ────────────────────────────────────────

  const showAttract = (level: LevelRef) => {
    if (attract?.level.index === level.index) return
    attract = new LevelRun(level, currentVehicle(), currentLook(), 0, null, noHooks, sound, settings)
    attract.camera.lower = 0.2
    attract.snapCamera(frame)
  }
  const settings = { reducedMotion: () => arcade.settings.reducedMotion }
  const noHooks = {
    onFinish: () => {},
    onStunt: () => {},
    onCrash: () => {},
    onCheckpoint: () => {},
    onStart: () => {},
    others: () => [] as readonly Rider[],
  }

  // ─── Rounds and levels ─────────────────────────────────────────────────────

  const beginRound = () => {
    if (arcade.over || roundOpen) return
    arcade.round.begin()
    roundOpen = true
    finishedRound = false
  }
  const endRound = (score: number) => {
    if (!roundOpen) return
    arcade.round.end(score)
    roundOpen = false
  }

  const ghostFor = (level: LevelRef): Ghost | null => {
    const kept = save.lv[String(level.index)]
    if (!kept?.g || kept.gv !== PHYSICS_VERSION) return null
    const tape = decodeTape(kept.g)
    if (!tape) return null
    const paint = PAINTS.find((p) => p.id === kept.gp) ?? (PAINTS[0] as Paint)
    const wheels = WHEELS.find((w) => w.id === kept.gw) ?? (WHEELS[0] as WheelSet)
    return { tape, vehicle: vehicleById(kept.gc ?? "scout"), look: { paint, wheels, decal: kept.gd ?? "none" }, startBoost: kept.gb ?? 0 }
  }

  const startLevel = (level: LevelRef) => {
    if (arcade.over) return
    settleOffer()
    closeMenu()
    const boost = save.boost
    if (boost > 0) {
      save.boost = 0
      void store()
    }
    run = new LevelRun(level, currentVehicle(), currentLook(), boost, ghostFor(level), runHooks, sound, settings)
    run.snapCamera(frame)
    attract = null
    screen = "play"
    screenEl.replaceChildren()
    screenEl.hidden = true
    hud.show(`${level.number}`)
    if (boost > 0) hud.say("Start boost ready!", performance.now())
    controls.release()
    beginRound()
    sendRoomNow()
  }

  const leaveLevel = (to: "map" | "home") => {
    settleOffer()
    if (run) {
      endRound(0)
      mapWorld = run.level.world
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
    onStunt: (stunt: Stunt) => {
      const now = performance.now()
      const flip = stunt.flips === 0 ? "" : `${stunt.flips === 1 ? "" : stunt.flips === 2 ? "Double " : stunt.flips === 3 ? "Triple " : `${stunt.flips}× `}${stunt.back ? "Backflip" : "Frontflip"}`
      const text = flip && stunt.perfect ? `${flip} + Perfect!` : flip ? `${flip}!` : "Perfect landing!"
      hud.shout(text, now, stunt.flips >= 2)
      visit.flips += stunt.flips
      if (stunt.perfect) visit.perfects += 1
    },
    onCrash: () => {},
    onCheckpoint: () => hud.say("Checkpoint", performance.now(), 1400),
    onStart: () => {},
    others: () => roomRiders(),
  }

  function onFinish(finish: Finish): void {
    const r = run
    if (!r) return
    const level = r.level
    const stars = starsFor(level, finish.ticks)
    const before = save.lv[String(level.index)]
    const previous = before ? before.t : null
    const starsBefore = totalStars(records())
    const look = currentLook()
    const best = recordFinish(save, level.index, stars, finish.ticks, {
      tape: finish.tape,
      car: currentVehicle().id,
      paint: look.paint.id,
      wheels: look.wheels.id,
      decal: look.decal,
      boost: finish.startBoost,
    })
    const gained = totalStars(records()) - starsBefore
    visit.finished += 1
    visit.stars += gained
    visit.bestLevel = Math.max(visit.bestLevel, level.index)
    void store()
    arcade.report("level-finished", {
      level: level.number,
      seconds: Math.round((finish.ticks / TICK_HZ) * 10) / 10,
      stars,
      attempts: Math.min(999, finish.attempts),
    })
    endRound(stars)
    finishedRound = true
    sinceOffer += 1
    lastResult = { level, finish, stars, best, previous, secondsAdded: 0, reward: null }
    if (arcade.over) return
    showResults()
  }

  // ─── Offers: a problem between levels, never during one ────────────────────

  const offerKind = (): "chest" | "extend-time" | null => {
    if (!arcade.problems.available || arcade.over || arcade.clock.grace) return null
    // More time, once, when the minute warning has come; never straight after another offer.
    if (extendPending && !extendOffered && sinceOffer >= 1) return "extend-time"
    if (sinceOffer >= OFFER_EVERY) return "chest"
    return null
  }

  /** An offer on the results card not yet taken: leaving the card without it is a "declined". */
  let pendingOffer: "chest" | "extend-time" | null = null
  const settleOffer = () => {
    if (pendingOffer) arcade.report("offer", { reason: pendingOffer, outcome: "declined" })
    pendingOffer = null
  }

  let asking = false
  const takeOffer = async (kind: "chest" | "extend-time") => {
    if (asking || pendingOffer !== kind) return
    asking = true
    pendingOffer = null
    let result: ProblemResult
    try {
      result = await arcade.problems.ask(kind)
    } finally {
      asking = false
    }
    arcade.report("offer", { reason: kind, outcome: result.outcome })
    if (!lastResult) return
    lastResult.secondsAdded = result.secondsAdded
    if (result.outcome === "correct") {
      sound.chest()
      if (kind === "chest") {
        chestsOpened += 1
        const missing = DECALS.find((d) => !save.decals.includes(d.id))
        if (missing && chestsOpened % 2 === 1) {
          save.decals.push(missing.id)
          save.decal = missing.id
          lastResult.reward = `New sticker: ${missing.name}`
        } else {
          save.boost = START_BOOST
          lastResult.reward = "Start boost for your next level"
        }
        void store()
      }
    }
    if (screen === "results") showResults(true)
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  const setScreen = (next: Screen, ...children: (HTMLElement | null)[]) => {
    screen = next
    screenEl.hidden = false
    screenEl.className = `screen ${next}`
    screenEl.replaceChildren(...children.filter((c): c is HTMLElement => c !== null))
    screenEl.querySelector<HTMLButtonElement>("button.primary")?.focus({ preventScroll: true })
  }

  const wallet = () => {
    const balance = arcade.wallet.balance
    return balance === null ? null : h("div", { class: "wallet", label: "Your points" }, h("span", { class: "coin" }), h("span", { text: format(balance) }))
  }

  const starBadge = () => h("div", { class: "badge", label: "Stars" }, h("span", { class: "star on", text: "★" }), h("span", { text: format(totalStars(records())) }))

  function showHome(): void {
    const level = nextLevel(records())
    showAttract(level)
    const play = h("button", { class: "primary play", on: () => startLevel(level) }, h("span", { class: "play-icon" }), h("span", { class: "play-label", text: "Play" }))
    setScreen(
      "home",
      h("div", { class: "home-top" }, starBadge()),
      h("div", { class: "logo", attrs: { role: "img", "aria-label": "Flip Canyon" } }, h("span", { class: "logo-flip", text: "FLIP" }), h("span", { class: "logo-canyon", text: "CANYON" })),
      h("div", { class: "home-play" }, play, h("div", { class: "home-level", text: `Level ${level.number}` })),
      h(
        "div",
        { class: "home-row" },
        h("button", { class: "tile", on: () => showMap(level.world) }, h("span", { class: "icon map-icon" }), h("span", { text: "Levels" })),
        h("button", { class: "tile", on: () => showGarage() }, h("span", { class: "icon car-icon" }), h("span", { text: "Garage" })),
      ),
    )
  }

  const thumbs = new Map<string, HTMLCanvasElement>()
  const thumbnail = (level: LevelRef): HTMLCanvasElement => {
    const key = `${level.index}:${arcade.settings.scheme}`
    const known = thumbs.get(key)
    if (known) return copyCanvas(known)
    const track = trackOf(level)
    const c = document.createElement("canvas")
    const w = 160
    const hh = 52
    c.width = w * 2
    c.height = hh * 2
    const g = c.getContext("2d")
    if (g) {
      const p = paletteOf(level.worldData.look, arcade.settings.scheme)
      // The surface's own range: cliffs reach far down and would flatten the picture.
      let lo = Number.POSITIVE_INFINITY
      let hi = Number.NEGATIVE_INFINITY
      for (const chain of track.chains) {
        for (let i = 1; i < chain.points.length; i += 2) {
          const py = chain.points[i] as number
          lo = Math.min(lo, py)
          hi = Math.max(hi, py)
        }
      }
      const x0 = -4
      const x1 = track.finishX + 4
      const y0 = lo - Math.max(3, (hi - lo) * 0.25)
      const y1 = Math.max(hi + 3, y0 + 14)
      const sky = g.createLinearGradient(0, 0, 0, hh * 2)
      sky.addColorStop(0, p.sky[0])
      sky.addColorStop(1, p.sky[2])
      g.fillStyle = sky
      g.fillRect(0, 0, w * 2, hh * 2)
      const sx = (w * 2) / (x1 - x0)
      const sy = Math.min(sx * 2.5, (hh * 2 - 8) / (y1 - y0))
      const X = (x: number) => (x - x0) * sx
      const Y = (y: number) => hh * 2 - 4 - (y - y0) * sy
      for (const chain of track.chains) {
        g.beginPath()
        const pts = chain.points
        for (let i = 0; i < pts.length; i += 2) {
          const x = X(pts[i] as number)
          const y = Y(pts[i + 1] as number)
          if (i === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        if (chain.kind === "ground") {
          g.lineTo(X(pts[pts.length - 2] as number), hh * 2)
          g.lineTo(X(pts[0] as number), hh * 2)
          g.closePath()
          g.fillStyle = p.ground
          g.fill()
        }
        g.lineWidth = 4
        g.strokeStyle = p.crust
        g.stroke()
      }
      for (const m of track.movers) {
        g.fillStyle = "#ffcf3f"
        g.fillRect(X(m.x), Y(m.y) - 2, m.width * sx, 5)
      }
      for (const p2 of track.planks) {
        g.fillStyle = "#b77b45"
        g.fillRect(X(p2.ax), Y(p2.y) - 2, (p2.bx - p2.ax) * sx - 1, 5)
      }
      for (const saw of track.seesaws) {
        g.strokeStyle = "#c98a4b"
        g.lineWidth = 5
        g.beginPath()
        g.moveTo(X(saw.px - saw.half), Y(saw.py - saw.half * saw.limit))
        g.lineTo(X(saw.px + saw.half), Y(saw.py + saw.half * saw.limit))
        g.stroke()
      }
      g.fillStyle = "#ffffff"
      g.fillRect(X(track.finishX) - 2, Y(track.finishY) - 22, 4, 22)
    }
    thumbs.set(key, c)
    return copyCanvas(c)
  }

  function showMap(world = mapWorld): void {
    mapWorld = world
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
      h("div", { class: "bar" }, h("button", { class: "back", label: "Back", on: () => showHome() }), starBadge()),
      tabs,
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
    const scale = (height * 2) / 2.6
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
    drawSprite(g, art.head(vehicle, look.paint), -0.04, y + 0.7)
    return c
  }

  function showGarage(): void {
    const recs = records()
    const stars = totalStars(recs)
    const look = currentLook()
    const choose = (patch: Partial<SaveData>) => {
      Object.assign(save, patch)
      sound.click()
      void store()
      attract = null
      showGarage()
    }
    const buy = async (sku: string, then: Partial<SaveData>) => {
      const result = await arcade.wallet.spend(sku)
      if (result.ok) {
        save.own.push(sku)
        sound.chest()
        choose(then)
      } else if (result.code !== "declined") {
        console.warn(`[flip-canyon] could not buy ${sku} (${result.code})`)
        showGarage()
      }
    }
    const cars = h(
      "div",
      { class: "shelf cars" },
      ...VEHICLES.map((v) => {
        const open = stars >= v.unlock
        const on = currentVehicle().id === v.id
        return h(
          "button",
          { class: `car${on ? " on" : ""}${open ? "" : " locked"}`, disabled: !open, on: () => choose({ car: v.id }), label: open ? `${v.name}: ${v.blurb}` : `${v.name}: ${v.unlock} stars` },
          preview(v, look, 70, 46),
          h("span", { class: "car-name", text: v.name }),
          open ? null : h("span", { class: "need" }, h("span", { class: "lock" }), h("span", { text: `${v.unlock}★` })),
        )
      }),
    )
    const priced = (sku: string | null) => (sku === null ? null : arcade.wallet.price(sku))
    const swatches = h(
      "div",
      { class: "shelf swatches" },
      ...PAINTS.map((p) => {
        const have = owned(p.sku)
        const price = priced(p.sku)
        const balance = arcade.wallet.balance
        const can = have || (price !== null && balance !== null)
        const on = look.paint.id === p.id
        return h(
          "button",
          {
            class: `swatch${on ? " on" : ""}${have ? "" : " shop"}`,
            disabled: !can,
            on: () => (have ? choose({ paint: p.id }) : void buy(p.sku as string, { paint: p.id })),
            label: have ? p.name : `${p.name}: ${price ?? ""} points`,
          },
          h("span", { class: `chip ${p.pattern ?? ""}`, attrs: { style: `--a:${p.body};--b:${p.stripe};--c:${p.trim}` } }),
          have ? null : h("span", { class: "price", text: price === null ? "" : format(price) }),
        )
      }),
    )
    const rims = h(
      "div",
      { class: "shelf swatches" },
      ...WHEELS.map((w) => {
        const have = owned(w.sku)
        const price = priced(w.sku)
        const can = have || (price !== null && arcade.wallet.balance !== null)
        const on = look.wheels.id === w.id
        return h(
          "button",
          { class: `swatch${on ? " on" : ""}${have ? "" : " shop"}`, disabled: !can, on: () => (have ? choose({ wheels: w.id }) : void buy(w.sku as string, { wheels: w.id })), label: have ? w.name : `${w.name}: ${price ?? ""} points` },
          h("span", { class: `rim ${w.style}`, attrs: { style: `--a:${w.hub};--b:${w.tyre}` } }),
          have ? null : h("span", { class: "price", text: price === null ? "" : format(price) }),
        )
      }),
    )
    const stickers = h(
      "div",
      { class: "shelf swatches" },
      ...DECALS.map((d) => {
        const have = save.decals.includes(d.id)
        return h(
          "button",
          { class: `swatch${look.decal === d.id ? " on" : ""}${have ? "" : " chest-only"}`, disabled: !have, on: () => choose({ decal: d.id }), label: have ? d.name : `${d.name}: from a chest` },
          h("span", { class: `sticker ${d.id}` }),
        )
      }),
    )
    const next = nextVehicle(recs)
    setScreen(
      "garage",
      h("div", { class: "bar" }, h("button", { class: "back", label: "Back", on: () => showHome() }), wallet() ?? starBadge()),
      h("div", { class: "garage-hero" }, preview(currentVehicle(), look, 150, 96), h("div", { class: "hero-name", text: currentVehicle().name }), h("div", { class: "hero-blurb", text: currentVehicle().blurb })),
      cars,
      next ? h("p", { class: "hint", text: `${next.unlock - stars} more ★ for ${next.name}` }) : null,
      h("div", { class: "shelf-label", text: "Paint" }),
      swatches,
      h("div", { class: "shelf-label", text: "Wheels" }),
      rims,
      h("div", { class: "shelf-label", text: "Stickers" }),
      stickers,
    )
    screenEl.querySelector<HTMLButtonElement>(".back")?.focus({ preventScroll: true })
  }

  function showResults(refresh = false): void {
    const result = lastResult
    if (!result) return
    hud.hide()
    const { level, finish, stars, best, previous } = result
    const seconds = finish.ticks / TICK_HZ
    const recs = records()
    const after = levelAfter(recs, level)
    const offer = refresh ? null : offerKind()
    if (offer) {
      sinceOffer = 0
      if (offer === "extend-time") extendOffered = true
      pendingOffer = offer
    }
    const starsEl = h("div", { class: `big-stars${refresh ? " still" : ""}` })
    for (let i = 0; i < 3; i++) starsEl.append(h("span", { class: `big-star${i < stars ? " on" : ""}`, text: "★", attrs: { style: `--i:${i}` } }))
    const delta = previous !== null && previous !== finish.ticks ? (finish.ticks - previous) / TICK_HZ : null
    const targets = level.data.stars
    const nextStar = stars === 3 ? null : stars === 2 ? targets[0] : targets[1]
    const card = h(
      "div",
      { class: "result-card" },
      h("div", { class: "result-level", text: `Level ${level.number} · ${level.data.name}` }),
      starsEl,
      h("div", { class: "result-time", text: timeText(seconds) }),
      best && previous !== null ? h("div", { class: "result-best", text: "New best!" }) : delta !== null ? h("div", { class: "result-delta", text: `${delta > 0 ? "+" : "−"}${timeText(Math.abs(delta))} vs best` }) : null,
      nextStar !== null ? h("div", { class: "result-next", text: `★ at ${timeText(nextStar)}` }) : null,
      finish.flips + finish.perfects > 0
        ? h(
            "div",
            { class: "result-stunts" },
            finish.flips > 0 ? h("span", { class: "chip-stat", text: `${finish.flips} flip${finish.flips === 1 ? "" : "s"}` }) : null,
            finish.perfects > 0 ? h("span", { class: "chip-stat", text: `${finish.perfects} perfect` }) : null,
          )
        : null,
      result.reward ? h("div", { class: "reward", text: result.reward }) : null,
      result.secondsAdded > 0 ? h("div", { class: "reward time", text: `+${format(result.secondsAdded)} s of play` }) : null,
      h(
        "div",
        { class: "result-actions" },
        h("button", { class: "secondary round", on: () => leaveLevel("map"), label: "Levels" }, h("span", { class: "icon map-icon small" })),
        h("button", { class: after ? "secondary" : "primary", on: () => startLevel(level), label: "Again" }, h("span", { class: "again-icon" }), h("span", { text: "Again" })),
        after ? h("button", { class: "primary", on: () => startLevel(after) }, h("span", { text: "Next" }), h("span", { class: "play-icon small" })) : null,
      ),
      offer
        ? h(
            "button",
            { class: `offer ${offer}`, on: () => void takeOffer(offer) },
            h("span", { class: offer === "chest" ? "chest-icon" : "clock-icon" }),
            h("span", { text: offer === "chest" ? "Open the chest" : "Solve one for more time" }),
          )
        : null,
    )
    setScreen("results", card)
    if (!refresh) for (let i = 0; i < stars; i++) setTimeout(() => sound.star(i), 260 + i * 220)
  }

  function showEnd(): void {
    settleOffer()
    hud.hide()
    closeMenu()
    const next = nextLevel(records())
    const lines: HTMLElement[] = []
    if (visit.finished > 0) lines.push(h("p", { text: `${visit.finished} level${visit.finished === 1 ? "" : "s"} finished` }))
    if (visit.stars > 0) lines.push(h("p", { text: `+${visit.stars} ★` }))
    if (visit.flips > 0) lines.push(h("p", { text: `${visit.flips} flip${visit.flips === 1 ? "" : "s"}` }))
    if (visit.perfects > 0) lines.push(h("p", { text: `${visit.perfects} perfect landing${visit.perfects === 1 ? "" : "s"}` }))
    setScreen(
      "end",
      h(
        "div",
        { class: "result-card end-card" },
        h("div", { class: "end-title", text: "Time’s up. Great driving!" }),
        ...lines,
        h("div", { class: "end-next" }, h("span", { text: "Next time:" }), h("strong", { text: `Level ${next.number} · ${next.data.name}` })),
      ),
    )
  }

  // ─── The in-level menu ─────────────────────────────────────────────────────

  function openMenu(): void {
    if (screen !== "play" || !run || arcade.over) return
    menuOpen = true
    controls.release()
    menuEl.hidden = false
    menuEl.replaceChildren(
      h(
        "div",
        { class: "menu-card" },
        h("button", { class: "primary", on: () => closeMenu() }, h("span", { class: "play-icon small" }), h("span", { text: "Resume" })),
        h(
          "button",
          {
            class: "secondary",
            on: () => {
              closeMenu()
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

  function closeMenu(): void {
    menuOpen = false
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
    startLevel(nextLevel(records()))
  })

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (screen === "play") {
        if (menuOpen) closeMenu()
        else openMenu()
      } else if (screen === "home") arcade.end("quit")
      else if (screen === "map" || screen === "garage") showHome()
      return
    }
    if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      if (screen === "home") {
        event.preventDefault()
        startLevel(nextLevel(records()))
      } else if (screen === "results" && lastResult) {
        event.preventDefault()
        startLevel(levelAfter(records(), lastResult.level) ?? lastResult.level)
      } else if (screen === "play" && event.key === "Enter" && run?.status === "crashed") run.restart()
    }
    if (screen === "play" && (event.key === "r" || event.key === "R") && !menuOpen) run?.restart()
  })

  // ─── Rooms: classmates on the same level, as live ghosts ───────────────────

  let room: Room | null = null
  const others = new Map<string, Other>()
  let lastSent = 0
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
    const scopes = arcade.rooms.scopes
    if (scopes.length === 0) return
    const scope = scopes.includes("class") ? "class" : (scopes.at(-1) as (typeof scopes)[number])
    room = await arcade.rooms.join(scope)
    if (!room) return
    const joined = room
    seat(joined.members)
    joined.onMembers(seat)
    joined.onState((from, state) => {
      const other = others.get(from)
      if (!other || state.length < 5) return
      const level = Math.round(state[0] as number)
      if (level !== other.level) other.samples = []
      other.level = level
      other.samples.push({ at: performance.now(), x: state[1] as number, y: state[2] as number, c: state[3] as number, s: state[4] as number })
      if (other.samples.length > 8) other.samples.shift()
    })
    joined.onClosed(() => {
      others.clear()
      room = null
    })
  }
  const sendRoomNow = () => {
    if (!room || !run) return
    const s = run.state
    room.send([run.level.index, round3(s.x), round3(s.y), round3(s.c), round3(s.s)])
    lastSent = performance.now()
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

  let lastClockShown = -1
  arcade.loop((dt) => {
    const now = performance.now()
    if (screen === "play" && run) {
      const input = menuOpen ? 0 : controls.bits()
      if (!menuOpen) run.update(dt, input, now, frame)
      const remaining = arcade.clock.remaining
      hud.update(now, run.seconds, run.level.data.stars, run.progress, run.ghostProgress, remaining, arcade.clock.grace)
      const teach = (save.hint & HINT_DRIVE) === 0 && !run.started
      hud.pads((input & 2) !== 0, (input & 1) !== 0, run.airborne, teach, controls.last === "key")
      if (run.started && (save.hint & HINT_DRIVE) === 0) {
        save.hint |= HINT_DRIVE
        void store()
      }
      if (run.airborne && run.airTicks > 30 && (save.hint & HINT_AIR) === 0) {
        save.hint |= HINT_AIR
        hud.say("In the air: ◀ ▶ to flip", now, 2600)
        void store()
      }
      if (remaining !== null && remaining <= 10 && !arcade.clock.grace) {
        hud.countdown(remaining)
        if (remaining !== lastClockShown) {
          lastClockShown = remaining
          sound.tick()
        }
      } else hud.countdown(null)
      if (room && now - lastSent >= 100) sendRoomNow()
    } else if (attract) {
      attract.update(dt, 0, now, frame)
    }
    draw(now)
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
  arcade.on("problems", () => {
    if (screen === "results") showResults(true)
  })
  arcade.on("warning", (seconds) => {
    const now = performance.now()
    if (seconds === 60) {
      extendPending = true
      if (screen === "play") hud.say("One minute left", now, 3000)
    }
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
    // A level still running ends its round now; the host takes over after this frame.
    if (roundOpen) endRound(finishedRound ? (lastResult?.stars ?? 0) : 0)
    controls.release()
    sound.hush()
    if (run && screen === "play") run = null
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
    if (arcade.saves.available) {
      const loaded = await arcade.saves.load()
      if (loaded.ok && loaded.save) {
        save = mergeSaves(readSave(loaded.save.data), save)
        revision = loaded.save.revision
        if (screen === "home") {
          attract = null
          showHome()
        }
      }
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
