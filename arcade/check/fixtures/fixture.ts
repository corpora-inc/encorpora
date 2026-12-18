// The check's test game. Played as `fine` it meets every rule; each other
// fixture directory starts it with one rule broken, so the check's tests can
// show that rule failing for its own reason and no other.

import { connect } from "../../kit/src/index.ts"

export type Break =
  | "fine"
  | "network"
  | "first-frame"
  | "pause"
  | "time-up"
  | "sound-off"
  | "reduced-motion"
  | "viewports"
  | "inputs"
  | "frame-rate"
  /** Light in play, too heavy under its declared stress load. */
  | "frame-rate-stress"
  /** Ends its round a second after it begins: out of play while timed. */
  | "frame-rate-idle"

const ROUND_SECONDS = 20

export async function startFixture(broken: Break): Promise<void> {
  const root = document.getElementById("app")
  if (!root) throw new Error("fixture: #app is missing")
  const arcade = await connect(root)
  if (!arcade) return
  if (broken === "reduced-motion" && arcade.settings.reducedMotion) throw new Error("this game cannot draw without motion")

  const canvas = document.createElement("canvas")
  root.replaceChildren(canvas)
  if (broken === "viewports") {
    const button = document.createElement("button")
    button.textContent = "Settings"
    button.style.cssText = "position:absolute;left:340px;top:12px;width:120px;height:44px"
    root.append(button)
  }
  const context = canvas.getContext("2d")
  if (!context) throw new Error("fixture: no 2D canvas")
  const ctx: CanvasRenderingContext2D = context

  let playing = false
  let t = 0
  let started = 0
  let shown = broken !== "first-frame"
  if (!shown) setTimeout(() => (shown = true), 7_000)

  const resize = () => {
    canvas.width = canvas.clientWidth
    canvas.height = canvas.clientHeight
  }
  new ResizeObserver(resize).observe(canvas)

  const draw = () => {
    if (!shown) return
    ctx.fillStyle = arcade.settings.scheme === "dark" ? "#14213d" : "#e5ecf6"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = "#fca311"
    const x = (canvas.width - 40) * (0.5 + 0.5 * Math.sin(t * 2))
    ctx.fillRect(x, canvas.height / 2 - 20, 40, 40)
    ctx.fillStyle = "#ffffff"
    ctx.font = "600 18px system-ui, sans-serif"
    ctx.fillText(playing ? `${Math.floor(t)}` : "Tap to play", 16, 32)
  }

  const endRound = () => {
    if (!playing) return
    playing = false
    if (broken !== "time-up") arcade.round.end(Math.floor(t))
  }

  const begin = () => {
    if (playing || arcade.over) return
    playing = true
    started = t
    arcade.round.begin()
    const audio = arcade.audio()
    if (audio) {
      const osc = audio.createOscillator()
      osc.connect(audio.destination)
      osc.start()
      osc.stop(audio.currentTime + 0.05)
    }
    if (broken === "sound-off") {
      // Its own audio, deaf to the sound setting.
      const own = new AudioContext()
      const osc = own.createOscillator()
      osc.connect(own.destination)
      osc.start()
    }
    if (broken === "network") {
      fetch("https://example.invalid/score").catch((error: unknown) => console.warn("fixture: the score did not send", error))
    }
  }

  if (broken !== "inputs") canvas.addEventListener("pointerdown", begin)
  window.addEventListener("keydown", (event) => {
    if (event.key === " " || event.key === "Enter") begin()
  })

  arcade.on("clock", (clock) => {
    if (clock.grace) endRound()
  })
  arcade.on("time-up", endRound)

  // A heavy frame: about 12 ms of real work here, fine on this machine and
  // too slow on one four times slower. Counted in work, not in wall time: a
  // throttled CPU stretches work, but a wait on the clock stays the same length.
  const heavy = broken === "frame-rate" || (broken === "frame-rate-stress" && arcade.settings.stress)
  const workPerFrame = heavy ? calibrate(12) : 0

  const own = broken === "pause" || broken === "time-up"
  const step = (dt: number) => {
    t += dt
    if (playing && t - started >= (broken === "frame-rate-idle" ? 1 : ROUND_SECONDS)) endRound()
    if (heavy && playing) heavyWork(workPerFrame)
    draw()
  }
  if (own) {
    // Its own loop, deaf to pause and to time-up.
    let last = performance.now()
    const frame = (now: number) => {
      step(Math.min(0.1, (now - last) / 1000))
      last = now
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  } else {
    arcade.loop(step)
  }
}

let sink = 0

function heavyWork(rounds: number): void {
  let x = sink
  for (let i = 0; i < rounds; i++) x = (x * 1_103_515_245 + 12_345) % 2_147_483_648
  sink = x
}

/** How many rounds of heavyWork take `ms` on this machine. */
function calibrate(ms: number): number {
  let rounds = 10_000
  for (;;) {
    const start = performance.now()
    heavyWork(rounds)
    const spent = performance.now() - start
    if (spent >= 5) return Math.round((rounds * ms) / spent)
    rounds *= 2
  }
}
