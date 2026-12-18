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

  // A heavy frame: twelve baseline loops of script, about 12 ms on the
  // reference and over the check's 8.3 on every machine. Counted in work, not
  // in wall time: a throttled CPU stretches work, but a wait on the clock
  // stays the same length.
  const heavy = broken === "frame-rate" || (broken === "frame-rate-stress" && arcade.settings.stress)
  const workPerFrame = heavy ? 12 * BASELINE_ROUNDS : 0
  const layers = broken === "frame-rate-draw" ? drawLayers(root) : null

  const own = broken === "pause" || broken === "time-up"
  const step = (dt: number) => {
    t += dt
    if (playing && t - started >= (broken === "frame-rate-idle" ? 1 : ROUND_SECONDS)) endRound()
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
