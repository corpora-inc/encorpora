// Starter: the screens, and the parts wired together.
//
// Title (Play, Levels, Lamps) → a round → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { ease, Particles, Squash } from "../../../../parts/fx/index.ts"
import { listen, meaning, type Way } from "../../../../parts/input/index.ts"
import type { Touchable } from "../../../../parts/layout-tool/measure.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { badge, cardActions, cardTitle, clockText, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, playButton, playRooms, points, type Rect, resultCard, Shell, syncOffer, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { CHILDREN, Hand, LAMPS, LEVELS, LIGHTS, Round } from "../core/rules.ts"
import { levelOpen, nextLevel, totalStars } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { type LampId, drawLamp, drawMark, type Mark, PALETTE } from "./art.ts"
import { type BoxAnswer, Seam } from "./seam.ts"
import { Sound } from "./sound.ts"

type Screen = "home" | "levels" | "looks" | "play" | "result" | "moment" | "end"

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "Nine lamps", first: "home", pages: ["levels", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("starter needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const palette = () => PALETTE[arcade.settings.scheme === "dark" ? "dark" : "light"]
  const calm = () => arcade.settings.reducedMotion
  const mark = (name: Mark, size = 24, color = palette().ink) => icon(size, (c, s) => drawMark(c, name, s, color))
  const stars = (n: number, size: number) => h("span", { class: "stars", label: `${n} of 3 stars`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => mark(i < n ? "star" : "star-off", size)))
  const close = () => closeButton(shell, mark("close", 20), showHome)

  // ─── The lamps ─────────────────────────────────────────────────────────────

  const lamps = Array.from({ length: LAMPS }, () => ({ glow: 0, squash: new Squash(420, 0.35) }))
  const sparks = new Particles(
    {
      spark: {
        colors: ["#ffffff"],
        gravity: 260,
        drag: { x: 1, y: 0 },
        draw: (c, b) => {
          c.beginPath()
          c.arc(0, 0, b.r, 0, Math.PI * 2)
          c.fillStyle = b.color
          c.fill()
        },
      },
    },
    120,
  )
  let round: Round | null = null
  let grid: Rect = { x: 0, y: 0, w: 1, h: 1 }
  let focus = 4
  let time = 0

  const at = (i: number) => ({ x: grid.x + ((i % 3) + 0.5) * (grid.w / 3), y: grid.y + (Math.floor(i / 3) + 0.5) * (grid.h / 3), r: grid.w / 3 })
  const lampAt = (x: number, y: number) => lamps.findIndex((_, i) => Math.abs(x - at(i).x) <= at(i).r / 2 && Math.abs(y - at(i).y) <= at(i).r / 2)

  function draw(): void {
    const p = palette()
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    g.fillStyle = p.ground
    g.fillRect(0, 0, shell.canvas.width, shell.canvas.height)
    lamps.forEach((lamp, i) => {
      const { x, y, r } = at(i)
      g.save()
      g.translate(x, y)
      g.scale(lamp.squash.x, lamp.squash.y)
      drawLamp(g, seam.rack.wearing("lamp") as LampId, r * 0.42, lamp.glow, p)
      if (shell.name === "play" && i === focus && document.documentElement.hasAttribute("data-keys")) {
        g.beginPath()
        g.arc(0, 0, r * 0.47, 0, Math.PI * 2)
        g.strokeStyle = p.ink
        g.lineWidth = 3
        g.stroke()
      }
      g.restore()
    })
    sparks.draw(g)
  }

  function press(i: number): void {
    if (!round || round.over || i < 0 || shell.sheetOpen) return
    const lamp = lamps[i] as (typeof lamps)[number]
    lamp.squash.hit(0.25)
    if (!round.press(i)) {
      sound.dark()
      return
    }
    sound.hit(round.score)
    const { x, y, r } = at(i)
    for (let k = sparks.many(10, 3); k > 0; k--) sparks.add("spark", x, y, (Math.random() - 0.5) * r * 4, -Math.random() * r * 3, 0.5, r * 0.04)
    refreshHud()
    if (round.over) finish()
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    const rooms = (shell.name === "home" ? titleRooms : playRooms)(w, hh, inset)
    const side = Math.min(rooms.area.w, rooms.area.h, 560)
    grid = { x: rooms.area.x + (rooms.area.w - side) / 2, y: rooms.area.y + (rooms.area.h - side) / 2, w: side, h: side }
    shell.place(rooms)
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    sparks.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  const pilot = arcade.settings.pilot ? new Hand(CHILDREN.careless, 5) : null

  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    update: (dt) => {
      time += dt
      if (round && shell.name === "play") {
        const pressed = pilot?.update(round, dt) ?? null
        if (pressed !== null) press(pressed)
        if (round.update(dt)) {
          sound.out()
          refreshHud()
          if (round.over) finish()
        }
      }
      // On the title the lamps breathe by themselves.
      const idle = shell.name === "home" ? Math.floor(time / 0.9) % LAMPS : -1
      lamps.forEach((lamp, i) => {
        const want = i === round?.lit ? 0.35 + 0.65 * ease.out(round.left) : i === idle ? 0.7 : 0
        lamp.glow = calm() ? want : lamp.glow + (want - lamp.glow) * Math.min(1, dt * 14)
        lamp.squash.update(dt, calm())
      })
      sparks.calm = calm()
      sparks.update(dt)
    },
    draw,
  })

  // ─── Screens ───────────────────────────────────────────────────────────────

  function showHome(): void {
    waits.cancel()
    round = null
    const n = nextLevel(seam.save)
    shell.show(
      "home",
      wordmark("Starter"),
      homeFoot(playButton(shell, { art: mark("play", 26, "#ffffff"), text: "Play", sub: `Level ${n + 1}`, on: playNext }), [
        tile(shell, { id: "levels", art: mark("grid", 34), name: "Levels", sub: totalStars(seam.save) > 0 ? `${totalStars(seam.save)} stars` : null, on: () => seam.whenLoaded(showLevels) }),
        tile(shell, { id: "looks", art: mark("lamp", 34), name: "Lamps", on: () => seam.whenLoaded(showLooks) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  const left = h("div", { class: "hud-left" })
  /** From the title, before the save has come: the level is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(nextLevel(seam.save)))
  const start = (i: number) => seam.startRound(() => {
    waits.cancel()
    seam.dropOffer()
    round = new Round(i + 1, Math.floor(Math.random() * 2 ** 31))
    shell.hud.replaceChildren(h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: `Level ${i + 1}` }), left)))
    shell.play("play")
    resize()
    refreshHud()
  })
  function refreshHud(): void {
    if (!round) return
    // The host's bar shows the time; a host that does not, gets it here.
    const clock = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : ` · ${clockText(arcade.clock.remaining)}`
    left.textContent = `${round.score} of ${LIGHTS}${clock}`
  }
  function openMenu(): void {
    if (!round || round.over || arcade.over) return
    const again = round.level - 1
    const leave = (to: () => void) => () => {
      seam.endRound(round?.score ?? 0)
      to()
    }
    shell.openSheet(
      menuSheet(
        `Level ${round.level}`,
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        shell.button("secondary", { on: leave(() => start(again)) }, h("span", { text: "Start again" })),
        shell.button("secondary", { on: leave(showHome) }, h("span", { text: "Home" })),
      ),
    )
  }

  let last: { stars: 0 | 1 | 2 | 3; level: number } | null = null
  /** The round is over and the lamps say so: it is kept now, and the card comes when the last light has been seen. */
  function finish(): void {
    const done = round
    if (!done || arcade.over) return
    seam.win(
      () => seam.finish(done),
      (stars) => {
        last = { stars, level: done.level }
        waits.after(0.6, () => {
          if (stars > 0) sound.win()
          else sound.soft()
          showCard(false)
          if (pilot) waits.after(3, playNext, "pilot")
        }, "finish")
      },
    )
  }
  function showCard(still: boolean): void {
    if (!last) return
    const { stars: n, level: played } = last
    const next = n > 0 && played < LEVELS
    shell.show(
      "result",
      resultCard(
        "round-card",
        [cardTitle(["Nearly!", "Lit!", "Bright!", "Every one!"][n] as string), stars(n, 54)],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            next ? shell.button("secondary round", { label: "Play again", on: () => start(played - 1) }, mark("again", 24)) : null,
            shell.button("primary", { on: () => start(next ? played : played - 1) }, h("span", { text: next ? "Next" : "Again" })),
          ),
        ],
        still,
      ),
    )
    refreshOffer()
  }
  const refreshOffer = () => syncOffer(shell.el.querySelector(".round-card .card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openBox() }, mark("box", 30), h("span", { text: "Open the box" })))

  const openBox = () => take(seam, () => seam.openBox(), { back: refreshOffer, meant: showMoment })
  function showMoment({ outcome, given: gift, secondsAdded }: BoxAnswer): void {
    const good = outcome === "correct"
    if (good) sound.win()
    else sound.soft()
    const art = gift ? lampArt(gift.id as LampId, 130) : mark(good ? "star" : "box", 110)
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? `${gift.name}!` : good ? "Bright!" : "The box stays shut", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.6, () => showCard(true))
  }

  function showLevels(): void {
    const s = seam.save
    const next = nextLevel(s)
    const from = Math.floor(next / 8) * 8
    const cells = Array.from({ length: 8 }, (_, k) => {
      const i = from + k
      const open = levelOpen(s, i)
      return level(shell, { cls: "level-lamp", open, chosen: open && i === next, label: open ? `Level ${i + 1}, ${s.stars[i]} of 3 stars` : `Level ${i + 1}, locked`, on: () => start(i) }, h("strong", { text: String(i + 1) }), open ? stars(s.stars[i] ?? 0, 18) : mark("lock", 18))
    })
    shell.show("levels", topbar("Levels", close()), h("div", { class: "row" }, badge(mark("star", 20), String(totalStars(s)), "Stars")), fill("", h("div", { class: "levels" }, ...cells)))
  }

  const lampArt = (id: LampId, size: number) => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    drawLamp(c, id, s * 0.4, 0.9, palette())
  }, "swatch-art")
  function showLooks(): void {
    const wearing = seam.rack.wearing("lamp")
    const cells = seam.rack.shop("lamp").map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const goal = item.earn && !e.have ? { art: mark("stars" in item.earn ? "star" : "lamp", 18), have, need, what: Object.keys(item.earn)[0] as string } : null
      return lookCard(shell, { name: item.name, art: lampArt(item.id as LampId, 104), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal, price: e.price, action: e.action, format, words: { on: "lit now", wear: "light it" }, take: () => void takeLook(item.id, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    shell.show("looks", topbar("Lamps", close()), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: "look-grid" }, ...cells)))
  }
  async function takeLook(id: string, action: "wear" | "buy" | null): Promise<void> {
    const got = action === "wear" ? seam.rack.wear("lamp", id) : action === "buy" && (await seam.rack.buy("lamp", id)) === "bought"
    if (arcade.over || shell.name !== "looks") return
    // Declined, nothing happened: nothing to celebrate.
    if (got) sound.hit(4)
    shell.again(showLooks, ".look.chosen")
  }

  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([{ art: mark("lamp", 26), text: visit.rounds === 1 ? "Round" : "Rounds", n: visit.rounds }, { art: mark("star", 26), text: "New stars", n: visit.stars }], format)
    shell.show("end", resultCard("end-card", [cardTitle("Lights out"), ...rows], []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  listen(arcade, shell.canvas, (act) => {
    if (act.kind !== "press") return
    if (shell.name === "home") playNext()
    else if (shell.name === "play") press(lampAt(act.x, act.y))
  })
  const MOVE: Readonly<Record<Way, readonly [number, number]>> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
  shell.keys({
    playing: () => shell.name === "play",
    play: ({ key }) => {
      const what = meaning(key)
      if (what === null || what === "back") return false
      if (what === "go") press(focus)
      else {
        const [dx, dy] = MOVE[what]
        focus = ((Math.floor(focus / 3) + dy + 3) % 3) * 3 + (((focus % 3) + dx + 3) % 3)
        sound.step()
      }
      return true
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered) showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "levels") showLevels()
    else if (shell.name === "looks") showLooks()
    else if (shell.name === "result") showCard(true)
  }
  let scheme = arcade.settings.scheme
  wireHost(arcade, seam, {
    settings: () => {
      if (scheme !== arcade.settings.scheme) redraw()
      scheme = arcade.settings.scheme
      resize()
    },
    wallet: () => {
      if (shell.name === "looks") showLooks()
    },
    problems: refreshOffer,
    timeUp: () => {
      waits.cancel()
      // A round cut short still counts for what it reached.
      seam.endRound(round?.score ?? 0)
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: (): readonly Touchable[] | null => (shell.name === "play" ? lamps.map((_, i) => ({ name: "a lamp", x: at(i).x - at(i).r / 2, y: at(i).y - at(i).r / 2, w: at(i).r, h: at(i).r })) : null),
    win: () => {
      while (round && !round.over) round.press(round.lit)
      finish()
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[starter] could not load the save", error),
  )
}
