// Star Catch: the view, the inputs and every use of the kit.
//
// Read this file as the template. Each part of the interface appears once:
// settings and safe area (draw, theme), avatar (the basket's colour), clock
// (the HUD, warnings, grace, time-up), rounds, problems (revive, chest),
// wallet (magnet, award), saves (best score), events (round-over), rooms
// (other players' scores), end (Escape) and the pilot (the game playing itself
// for the acceptance check).

import type { Arcade, Room, Save } from "../../../kit/src/index.ts"
import { createPilot } from "./pilot.ts"
import { markOffer } from "../../../parts/offer/index.ts"
import { BASKET_Y, type World, basketWidth, newWorld, revive, seeded, step } from "./world.ts"

type Phase = "ready" | "playing" | "down" | "over" | "ended"
type Ending = "missed" | "finished" | "time-up"

/** One round's stars that earn the declared award. */
const BIG_CATCH = 25
const KEY_SPEED = 1.4

const PALETTE = {
  dark: { top: "#0b1026", bottom: "#1d2a5c", star: "#ffd84d", text: "#f3f5ff", soft: "#aab4e8", accent: "#ff9f6b" },
  light: { top: "#cfe9ff", bottom: "#ffffff", star: "#f0a000", text: "#18203a", soft: "#4a5680", accent: "#d4572a" },
} as const

export function startStarCatch(arcade: Arcade, root: HTMLElement, options: { roundSeconds: number }): void {
  const canvas = document.createElement("canvas")
  canvas.className = "sky"
  canvas.setAttribute("aria-label", "Falling stars")
  const panel = document.createElement("div")
  panel.className = "panel"
  root.replaceChildren(canvas, panel)
  const context = canvas.getContext("2d")
  if (!context) throw new Error("star catch needs a 2D canvas")
  const ctx: CanvasRenderingContext2D = context

  let phase: Phase = "ready"
  let world: World = newWorld({ roundSeconds: options.roundSeconds, magnet: false, wide: false, random: seeded(Date.now()) })
  let next = { magnet: false, wide: false }
  let best = 0
  let rounds = 0
  let revision = 0
  let lastScore: number | null = null
  /**
   * What the last problem meant here, for the panel the child comes back to:
   * never that panel again unchanged with choices that do nothing.
   */
  let said = { revive: [] as string[], chest: [] as string[] }
  let warnUntil = 0
  let dirty = true
  const held = { left: false, right: false }
  const hue = hueOf(arcade.avatar)
  const others = new Map<string, { score: number; label: string | null; hue: number }>()
  let room: Room | null = null
  let lastSent = 0
  /** Seconds the loop has run: what drifts behind the menus drifts by it. */
  let drift = 0
  const pilot = arcade.settings.pilot ? createPilot(seeded(Date.now())) : null
  let pilotWait = 0

  // ─── Saves ───────────────────────────────────────────────────────────────

  const adopt = (save: Save | null) => {
    const data = save?.data as { best?: unknown; rounds?: unknown } | null | undefined
    best = Math.max(best, typeof data?.best === "number" ? data.best : 0)
    rounds = Math.max(rounds, typeof data?.rounds === "number" ? data.rounds : 0)
    revision = save?.revision ?? revision
  }

  const store = async () => {
    if (!arcade.saves.available) return
    let result = await arcade.saves.store({ best, rounds }, revision)
    // Another device saved first: keep the better of both and store over it.
    if (!result.ok && result.code === "stale") {
      adopt(result.save)
      result = await arcade.saves.store({ best, rounds }, revision)
    }
    if (result.ok) revision = result.revision
    else console.error(`[star-catch] the save was not kept (${result.code})`)
  }

  // ─── Sound ───────────────────────────────────────────────────────────────

  const blip = (from: number, to: number, seconds: number) => {
    const audio = arcade.audio()
    if (!audio || !arcade.settings.sound) return
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    const at = audio.currentTime
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + seconds)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.18, at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    osc.connect(gain).connect(audio.destination)
    osc.start(at)
    osc.stop(at + seconds + 0.02)
  }

  // ─── Rounds ──────────────────────────────────────────────────────────────

  const play = () => {
    if (arcade.over || phase === "playing") return
    world = newWorld({ roundSeconds: options.roundSeconds, magnet: next.magnet, wide: next.wide, random: seeded(Date.now()) })
    world.basket = world.target = 0.5
    next = { magnet: false, wide: false }
    said = { revive: [], chest: [] }
    phase = "playing"
    arcade.round.begin()
    showPanel()
  }

  const finish = (ending: Ending) => {
    const score = world.caught
    lastScore = score
    rounds += 1
    best = Math.max(best, score)
    arcade.round.end(score)
    arcade.report("round-over", { stars: Math.min(score, 9999), ending })
    // No wallet, no award: an adult trying the game, or the check watching it.
    if (score >= BIG_CATCH && arcade.wallet.balance !== null) {
      void arcade.wallet.award("big-catch").then((result) => {
        // Paid before, or the day's awards are used up: expected, not errors.
        if (!result.ok && result.code !== "repeat" && result.code !== "capped") {
          console.error(`[star-catch] the award was not paid (${result.code})`)
        }
      })
    }
    void store()
    phase = ending === "time-up" ? "ended" : "over"
    showPanel()
  }

  // After a problem, the panel says what it meant in the game (the round goes
  // on, the chest opens or stays shut, the time added), or, when the child
  // closed it or none could be shown, offers the same choices again, each one
  // that still works.
  const added = (seconds: number) => (seconds > 0 ? [`+${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} more time`] : [])

  const keepGoing = async () => {
    const result = await arcade.problems.ask("revive")
    if (phase !== "down") return
    if (result.outcome === "correct") {
      // Straight back to play: the stars falling again say it.
      revive(world)
      phase = "playing"
      showPanel()
    } else if (result.outcome === "incorrect") {
      finish("missed")
      said.revive = ["The stars stay down this round.", ...added(result.secondsAdded)]
      showPanel()
    } else {
      showPanel()
    }
  }

  const openChest = async () => {
    const result = await arcade.problems.ask("chest")
    if (phase !== "over") return
    if (result.outcome === "correct") {
      next.wide = true
      said.chest = ["The chest opens: a wide basket for the next round.", ...added(result.secondsAdded)]
    } else if (result.outcome === "incorrect") {
      said.chest = ["The chest stays shut.", ...added(result.secondsAdded)]
    }
    showPanel()
  }

  const buyMagnet = async () => {
    const result = await arcade.wallet.spend("magnet")
    if (result.ok) next.magnet = true
    showPanel()
  }

  // ─── The panel: every menu is real buttons ───────────────────────────────

  const button = (label: string, action: () => void, primary = false, disabled = false) => {
    const el = document.createElement("button")
    el.type = "button"
    el.textContent = label
    el.disabled = disabled
    if (primary) el.className = "primary"
    el.addEventListener("click", action)
    return el
  }

  function showPanel(): void {
    dirty = true
    const parts: HTMLElement[] = []
    const line = (text: string, className = "") => {
      const el = document.createElement("p")
      el.textContent = text
      if (className) el.className = className
      parts.push(el)
    }
    const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)

    if (phase === "ready") {
      line("Star Catch", "title")
      line("Catch the falling stars.")
      parts.push(button("Play", play, true))
    } else if (phase === "down") {
      line("Three stars fell.", "title")
      if (arcade.problems.available) parts.push(markOffer(button("Solve one to keep going", () => void keepGoing(), true), "Keep going"))
      parts.push(button("End the round", () => finish("missed")))
    } else if (phase === "over") {
      const stars = lastScore ?? 0
      line(`${format(stars)} ${stars === 1 ? "star" : "stars"}`, "title")
      line(`Best: ${format(best)}`)
      for (const text of [...said.revive, ...said.chest]) line(text)
      parts.push(button("Play again", play, true))
      const chestDone = said.chest.length > 0
      if (next.wide) {
        if (!chestDone) line("A wide basket is ready.")
      } else if (!chestDone && arcade.problems.available) parts.push(markOffer(button("Open the chest", () => void openChest())))
      const price = arcade.wallet.price("magnet")
      const balance = arcade.wallet.balance
      if (next.magnet) line("A magnet is ready.")
      else if (price !== null && balance !== null) {
        parts.push(button(`Magnet · ${format(price)}`, () => void buyMagnet(), false, balance < price))
      }
    }
    panel.replaceChildren(...parts)
    panel.hidden = parts.length === 0
    panel.querySelector<HTMLButtonElement>("button.primary")?.focus()
  }

  // ─── Rooms: other players' scores, when the adults allow it ──────────────

  const joinRoom = async () => {
    // The widest scope the adults allow: more players, more stars.
    const scope = arcade.rooms.scopes.at(-1)
    if (scope === undefined) return
    room = await arcade.rooms.join(scope)
    if (!room) return
    const joined = room
    const seat = (members: readonly { id: string; avatar: readonly string[] | null; label: string | null }[]) => {
      for (const id of [...others.keys()]) if (!members.some((m) => m.id === id)) others.delete(id)
      for (const member of members) {
        if (member.id === joined.self) continue
        const known = others.get(member.id)
        others.set(member.id, { score: known?.score ?? 0, label: member.label, hue: hueOf(member.avatar) })
      }
      dirty = true
    }
    seat(joined.members)
    joined.onMembers(seat)
    joined.onState((from, state) => {
      const other = others.get(from)
      if (other && typeof state[0] === "number") other.score = Math.max(0, Math.floor(state[0]))
      dirty = true
    })
    joined.onClosed(() => {
      others.clear()
      room = null
      dirty = true
    })
  }

  // ─── Drawing ─────────────────────────────────────────────────────────────

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientHeight * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    dirty = true
    // A resize while paused still has to show the right frame.
    if (arcade.paused || arcade.over) render(performance.now())
  }

  function render(now: number): void {
    dirty = false
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const colors = PALETTE[arcade.settings.scheme]
    const inset = arcade.settings.safeArea
    const unit = Math.min(w, h)

    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, colors.top)
    sky.addColorStop(1, colors.bottom)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)

    // Behind the title and the results a few faint stars fall, so no screen is
    // dead. With reduced motion they hang where they are.
    if (phase !== "playing" && phase !== "ended") {
      ctx.globalAlpha = 0.35
      for (let i = 0; i < 9; i++) {
        const x = ((i * 0.618) % 1) * w
        const y = (((i * 0.381 + drift * (0.03 + (i % 3) * 0.012)) % 1.1) - 0.05) * h
        drawStar(ctx, x, y, unit * (0.018 + (i % 3) * 0.006), drift * 0.6 + i, colors.star)
      }
      ctx.globalAlpha = 1
    }

    // The play area sits inside the safe area.
    const area = { x: inset.left, y: inset.top, w: w - inset.left - inset.right, h: h - inset.top - inset.bottom }
    const turn = arcade.settings.reducedMotion ? 0 : now / 900
    for (const star of world.stars) {
      drawStar(ctx, area.x + star.x * area.w, area.y + star.y * area.h, unit * 0.035, turn, colors.star)
    }

    if (phase !== "ready") {
      const bw = basketWidth(world) * area.w
      const bx = area.x + world.basket * area.w - bw / 2
      const by = area.y + BASKET_Y * area.h
      ctx.fillStyle = `hsl(${hue} 70% ${arcade.settings.scheme === "dark" ? 62 : 45}%)`
      roundRect(ctx, bx, by, bw, unit * 0.04, unit * 0.012)
      ctx.fill()
    }

    // HUD: stars and misses on the left; clock and balance on the right.
    const pad = unit * 0.035
    const size = Math.max(14, unit * 0.045)
    ctx.font = `600 ${size}px system-ui, sans-serif`
    ctx.textBaseline = "top"
    ctx.fillStyle = colors.text
    ctx.textAlign = "left"
    ctx.fillText(`★ ${world.caught}`, area.x + pad, area.y + pad)
    ctx.fillStyle = colors.soft
    ctx.fillText("✕".repeat(world.missed), area.x + pad, area.y + pad + size * 1.3)

    ctx.textAlign = "right"
    const clock = arcade.clock
    // The host's bar shows the time left where it says so: one clock, not two.
    if (clock.remaining !== null && !arcade.settings.hostClock) {
      ctx.fillStyle = now < warnUntil ? colors.accent : colors.text
      const rate = clock.rate === 0.5 ? "  ½" : clock.rate === 0 ? "  free" : ""
      ctx.fillText(`${clockText(clock.remaining)}${rate}`, area.x + area.w - pad, area.y + pad)
    }
    if (arcade.wallet.balance !== null) {
      ctx.fillStyle = colors.soft
      ctx.fillText(`${arcade.wallet.balance} pts`, area.x + area.w - pad, area.y + pad + size * 1.3)
    }
    if (clock.grace && phase === "playing") {
      ctx.textAlign = "center"
      ctx.fillStyle = colors.accent
      ctx.fillText("Last round", area.x + area.w / 2, area.y + pad)
    }

    // Other players, as coloured dots with their scores.
    let x = area.x + pad
    const y = area.y + pad + size * 2.8
    ctx.textAlign = "left"
    ctx.font = `500 ${size * 0.75}px system-ui, sans-serif`
    for (const other of others.values()) {
      const text = `${other.label ? `${other.label} ` : ""}${other.score}`
      ctx.fillStyle = `hsl(${other.hue} 70% 55%)`
      ctx.beginPath()
      ctx.arc(x + size * 0.3, y + size * 0.38, size * 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = colors.soft
      ctx.fillText(text, x + size * 0.75, y)
      x += size * 0.75 + ctx.measureText(text).width + size * 0.8
      if (x > area.x + area.w - size * 4) break
    }

    if (phase === "ended") {
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.font = `700 ${size * 1.4}px system-ui, sans-serif`
      ctx.fillStyle = colors.text
      ctx.fillText("Time's up", area.x + area.w / 2, area.y + area.h / 2)
    }
  }

  // ─── The loop: runs only while play runs ─────────────────────────────────

  /**
   * The pilot's hand on the menus: it reads for as long as a child would, then
   * presses the button a child would, through the button itself.
   */
  const pilotPress = (dt: number) => {
    pilotWait += dt
    if (phase === "playing" || phase === "ended" || pilotWait < (phase === "ready" ? 1 : 2.5)) {
      if (phase === "playing") pilotWait = 0
      return
    }
    pilotWait = 0
    const buttons = panel.querySelectorAll<HTMLButtonElement>("button:enabled")
    // After three misses it lets the round go: the last button. A problem waits for a person.
    ;(phase === "down" ? buttons[buttons.length - 1] : panel.querySelector<HTMLButtonElement>("button.primary"))?.click()
  }

  arcade.loop((dt) => {
    if (pilot) pilotPress(dt)
    if (!arcade.settings.reducedMotion && phase !== "playing") {
      drift += dt
      dirty = true
    }
    if (phase === "playing") {
      if (pilot) world.target = pilot.steer(world, dt)
      world.target = Math.min(1, Math.max(0, world.target + (Number(held.right) - Number(held.left)) * KEY_SPEED * dt))
      const happened = step(world, dt)
      if (happened.caught > 0) blip(880, 1320, 0.09)
      if (happened.missed > 0) blip(220, 150, 0.16)
      if (world.ending === "finished") finish("finished")
      else if (world.ending === "missed") {
        phase = arcade.problems.available ? "down" : "over"
        if (phase === "over") finish("missed")
        else showPanel()
      }
      const now = performance.now()
      if (room && now - lastSent > 500) {
        lastSent = now
        room.send([world.caught])
      }
      dirty = true
    }
    if (dirty || performance.now() < warnUntil) render(performance.now())
  })

  // ─── Host events ─────────────────────────────────────────────────────────

  arcade.on("settings", () => {
    dirty = true
    showPanel()
  })
  arcade.on("clock", () => {
    dirty = true
  })
  arcade.on("wallet", () => showPanel())
  arcade.on("problems", () => {
    if (phase !== "playing") showPanel()
  })
  arcade.on("warning", () => {
    warnUntil = performance.now() + 3000
    dirty = true
  })
  arcade.on("time-up", () => {
    if (phase === "playing" || phase === "down") finish("time-up")
    phase = "ended"
    showPanel()
    // The loop has stopped; draw the last frame once.
    render(performance.now())
  })

  // ─── Input: touch, mouse and keyboard ────────────────────────────────────

  const steer = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    const inset = arcade.settings.safeArea
    const width = box.width - inset.left - inset.right
    world.target = Math.min(1, Math.max(0, (event.clientX - box.left - inset.left) / Math.max(1, width)))
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (phase === "ready") play()
    steer(event)
  })
  canvas.addEventListener("pointermove", (event) => {
    if (phase === "playing") steer(event)
  })
  window.addEventListener("keydown", (event) => {
    // One press is one act: a key held down repeats, and each repeat would
    // press whatever button has the focus by then, on a card just come up too.
    if (event.repeat && (event.key === " " || event.key === "Enter")) {
      event.preventDefault()
      return
    }
    if (event.key === "Escape") {
      arcade.end("quit")
      return
    }
    if (event.key === "ArrowLeft" || event.key === "a") held.left = true
    else if (event.key === "ArrowRight" || event.key === "d") held.right = true
    else if ((event.key === " " || event.key === "Enter") && phase === "ready" && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault()
      play()
    }
  })
  window.addEventListener("keyup", (event) => {
    if (event.key === "ArrowLeft" || event.key === "a") held.left = false
    if (event.key === "ArrowRight" || event.key === "d") held.right = false
  })

  new ResizeObserver(resize).observe(canvas)
  showPanel()

  void (async () => {
    if (arcade.saves.available) {
      const loaded = await arcade.saves.load()
      if (loaded.ok) adopt(loaded.save)
    }
    await joinRoom()
  })().catch((error: unknown) => console.error("[star-catch] could not load the save or join a room", error))
}

function clockText(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = String(seconds % 60).padStart(2, "0")
  return `${m}:${s}`
}

/** An avatar's item ids are opaque; a hue from them is all a game should take. */
function hueOf(avatar: readonly string[] | null): number {
  if (!avatar || avatar.length === 0) return 210
  let hash = 0
  for (const char of avatar.join("|")) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return hash % 360
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, color: string): void {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const angle = turn + (i * Math.PI) / 5 - Math.PI / 2
    const radius = i % 2 === 0 ? r : r * 0.45
    ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}
