// The check's test game. Played as `fine` it meets every rule; each other
// fixture directory starts it with one rule broken, so the check's tests can
// show that rule failing for its own reason and no other.

import { connect } from "../../kit/src/index.ts"
import { BASELINE_ROUNDS, baselineWork } from "../src/baseline.ts"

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
  /** Light in script, heavy in drawing: a hundred and twenty blended layers a frame. */
  | "frame-rate-draw"
  /** Nothing on its title moves. */
  | "idle-life"
  /** Any key but Space or Enter ends the round and leaves a screen no tap leaves. */
  | "monkey"
  /** Never makes a sound. */
  | "sound"
  /** Sends the speaker twice what it can play. */
  | "sound-clip"
  /** Keeps everything it ever drew. */
  | "soak"
  /** Loads its save over with a new child's hat. */
  | "reload"
  /** The same fault in a hat no random play could win: only a full save shows it. */
  | "reload-full"
  /** Plays, and stores, before its save has loaded. */
  | "reload-slow"
  /** Takes every repeat of a held key for a press; its rounds last a second. */
  | "held"
  /** "Levels" opens a page whose level starts as a finger comes down, however soon. */
  | "double-tap"
  /** "Swap" is drawn again under other words, taller, and the screen with it: fast taps on it are meant. */
  | "double-tap-again"
  /** A button 30 px high that no one excused. */
  | "targets"
  /** "Open the box" asks for a problem and does not say so. */
  | "offers"
  /** Says it plays itself, and waits for a tap. */
  | "pilot"

const ROUND_SECONDS = 20
/** The fixtures whose rounds are shorter. */
const ROUND: Partial<Record<Break, number>> = { "frame-rate-idle": 1, held: 1, reload: 6, "reload-slow": 6 }

export async function startFixture(broken: Break): Promise<void> {
  const root = document.getElementById("app")
  if (!root) throw new Error("fixture: #app is missing")
  const arcade = await connect(root)
  if (!arcade) return
  if (broken === "reduced-motion" && arcade.settings.reducedMotion) throw new Error("this game cannot draw without motion")

  const canvas = document.createElement("canvas")
  // Focusable, as a game played with keys may be: still the stage, not a control.
  canvas.tabIndex = 0
  root.replaceChildren(canvas)
  if (broken === "viewports") {
    const button = document.createElement("button")
    button.textContent = "Settings"
    button.style.cssText = "position:absolute;left:340px;top:12px;width:120px;height:44px"
    root.append(button)
  }
  const small = (label: string, left: number) => {
    const button = document.createElement("button")
    button.textContent = label
    button.style.cssText = `position:absolute;left:${left}px;top:calc(var(--arcade-safe-top) + 48px);width:60px;height:30px;padding:0`
    root.append(button)
  }
  // One its game.json excuses, in every fixture that does; one it does not.
  if (broken === "fine") small("Tiny", 16)
  if (broken === "targets") small("Hint", 96)
  if (broken === "offers") {
    const box = document.createElement("button")
    box.textContent = "Open the box"
    box.style.cssText = "position:absolute;left:16px;top:calc(var(--arcade-safe-top) + 48px);width:160px;height:60px"
    box.addEventListener("click", () => void arcade.problems.ask("chest"))
    root.append(box)
  }
  if (broken === "double-tap-again") {
    const row = document.createElement("div")
    root.append(row)
    const words = ["Jump three hedges", "Slide under two arches", "Run a long way"]
    let at = 0
    const drawRow = () => {
      const make = (label: string, top: number, height: number) => {
        const button = document.createElement("button")
        button.textContent = label
        button.style.cssText = `position:absolute;left:16px;top:calc(var(--arcade-safe-top) + ${top}px);width:160px;height:${height}px`
        return button
      }
      const swap = make(words[at % words.length] as string, 48, at % 2 === 1 ? 69 : 51)
      swap.addEventListener("click", () => {
        at += 1
        drawRow()
      })
      row.replaceChildren(swap, make("Looks", 140, 50), make("Close", 210, 50))
    }
    drawRow()
  }
  if (broken === "double-tap") {
    const place = "position:absolute;left:16px;top:calc(var(--arcade-safe-top) + 48px);width:160px;height:60px"
    const levels = document.createElement("button")
    levels.textContent = "Levels"
    levels.style.cssText = place
    levels.addEventListener("click", () => {
      const level = document.createElement("button")
      level.textContent = "Level 5"
      level.style.cssText = place
      level.addEventListener("pointerdown", begin)
      levels.replaceWith(level)
    })
    root.append(levels)
  }
  const context = canvas.getContext("2d")
  if (!context) throw new Error("fixture: no 2D canvas")
  const ctx: CanvasRenderingContext2D = context

  let playing = false
  let t = 0
  let started = 0
  let stuck = false
  let nextNote = 0
  const kept: number[][] = []

  // A small save: rounds played, and a hat to win.
  let save = { rounds: 0, hat: "none" }
  let revision = 0
  let loaded = !arcade.saves.available
  let wanted = false
  const store = async () => {
    if (!arcade.saves.available) return
    let result = await arcade.saves.store(save, revision)
    // Someone stored first: this one goes over it. Right only for a game that loaded.
    if (!result.ok && result.code === "stale") result = await arcade.saves.store(save, result.save.revision)
    if (result.ok) revision = result.revision
  }
  const load = async () => {
    const result = await arcade.saves.load()
    if (result.ok && result.save && !(broken === "reload-slow" && playing)) {
      revision = result.save.revision
      save = { ...save, ...(result.save.data as typeof save), ...(broken === "reload" || broken === "reload-full" ? { hat: "none" } : {}) }
    }
    loaded = true
    if (wanted) begin()
  }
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
    const moving = broken === "idle-life" && !playing ? 0 : t
    const x = (canvas.width - 40) * (0.5 + 0.5 * Math.sin(moving * 2))
    ctx.fillRect(x, canvas.height / 2 - 20, 40, 40)
    ctx.fillStyle = "#ffffff"
    ctx.font = "600 18px system-ui, sans-serif"
    ctx.fillText(playing ? `${Math.floor(t)}` : "Tap to play", 16, 32)
  }

  const endRound = () => {
    if (!playing) return
    playing = false
    const ran = Math.floor(t - started)
    started = t
    if (broken !== "time-up") arcade.round.end(ran)
    // Five seconds of a round wins the hat; a round cut short wins nothing.
    save = { rounds: save.rounds + 1, hat: ran >= 5 && broken !== "reload-full" ? "red" : save.hat }
    void store()
  }

  const begin = () => {
    if (playing || stuck || arcade.over) return
    if (!loaded && broken !== "reload-slow") {
      // A tap before the save is in counts, once it is.
      wanted = true
      return
    }
    playing = true
    started = t
    arcade.round.begin()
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

  /** One soft note of a tune: something sounds as long as play goes on. */
  const note = () => {
    const audio = broken === "sound" ? null : arcade.audio()
    if (!audio) return
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    gain.gain.value = broken === "sound-clip" ? 2 : 0.1
    osc.frequency.value = 220 * 2 ** ((Math.floor(t * 2) % 5) / 5)
    osc.connect(gain).connect(audio.destination)
    osc.start()
    osc.stop(audio.currentTime + 0.3)
  }

  if (broken !== "inputs") canvas.addEventListener("pointerdown", begin)
  window.addEventListener("keydown", (event) => {
    // One press is one act: a held key repeats, and only the first counts.
    if (event.repeat && broken !== "held") return
    if (event.key === " " || event.key === "Enter") begin()
    else if (broken === "monkey") {
      endRound()
      stuck = true
    }
  })

  arcade.on("clock", (clock) => {
    if (clock.grace) endRound()
  })
  arcade.on("time-up", endRound)

  // A heavy frame: twelve baseline loops of script, about 12 ms on the
  // reference and over the check's 8.3 on every machine. Counted in work, not
  // in wall time: a throttled CPU stretches work, but a wait on the clock
  // stays the same length.
  const heavy = broken === "frame-rate" || (broken === "frame-rate-stress" && arcade.settings.stress)
  const workPerFrame = heavy ? 12 * BASELINE_ROUNDS : 0
  const layers = broken === "frame-rate-draw" ? drawLayers(root) : null

  if (!loaded) void load()

  const own = broken === "pause" || broken === "time-up"
  const step = (dt: number) => {
    t += dt
    // Playing itself: a new round a second after the last, scored by how long it ran.
    if (arcade.settings.pilot && broken !== "pilot" && !playing && t - started >= 1) begin()
    if (playing && t >= nextNote) {
      nextNote = t + 0.5
      note()
    }
    if (broken === "soak" && playing) kept.push(new Array<number>(Math.ceil(dt * 240_000)).fill(t))
    if (playing && t - started >= (ROUND[broken] ?? ROUND_SECONDS)) endRound()
    if (heavy && playing) sink = baselineWork(workPerFrame, sink)
    if (layers && playing) layers(t)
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

let sink = 1

/**
 * A WebGL canvas over the game that draws `count` blended layers the size of
 * the frame: next to no script, a great deal of drawing.
 */
function drawLayers(root: HTMLElement, count = 120): (t: number) => void {
  const canvas = document.createElement("canvas")
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none"
  root.append(canvas)
  const gl = canvas.getContext("webgl2", { antialias: false })
  if (!gl) throw new Error("fixture: no WebGL 2")
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type) as WebGLShader
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return shader
  }
  const program = gl.createProgram() as WebGLProgram
  gl.attachShader(program, compile(gl.VERTEX_SHADER, `#version 300 es
    out vec2 v_uv;
    void main() {
      vec2 p = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
      v_uv = p * 2.0 - 1.0;
      gl_Position = vec4(v_uv, 0.0, 1.0);
    }`))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision mediump float;
    in vec2 v_uv;
    uniform float u_phase;
    out vec4 o_col;
    void main() {
      float r = length(v_uv - vec2(sin(u_phase), cos(u_phase)) * 0.3);
      float a = pow(max(0.0, 1.0 - r), 1.9) * 0.01;
      o_col = vec4(vec3(1.0, 0.64, 0.07) * a, a);
    }`))
  gl.linkProgram(program)
  gl.useProgram(program)
  const phase = gl.getUniformLocation(program, "u_phase")
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  return (t) => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    for (let i = 0; i < count; i++) {
      gl.uniform1f(phase, t + i * 0.05)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }
}
