// What the check runs inside the game's frame before the game's own code:
// a record of policy violations, peer connections, every sound source, what
// listens for a tap, what scrolled that should not, and the intervals running.
// It runs in every frame and does nothing in the host page.

export type Probe = {
  readonly violations: string[]
  readonly rtc: number
  /** Draw calls the game has made, WebGL and 2D canvas: to tell a held game from one still drawing. */
  readonly draws: number
  /** Audio contexts running, plus media elements playing with sound. */
  sounding(): number
  /** Whether the game listens for a tap or a press on this element itself. */
  listens(element: Element): boolean
  /** Scrolls no one should be able to make: the page's own, or of a box whose overflow is hidden. */
  readonly scrolled: readonly { readonly at: number; readonly what: string }[]
  /** Intervals set and not cleared. */
  readonly intervals: number
}

export const PROBE_SCRIPT = `(() => {
  if (window === window.top) return;
  const probe = { violations: [], rtc: 0, draws: 0, contexts: [], media: new Set() };
  const count = (proto, names) => {
    if (!proto) return;
    for (const name of names) {
      const real = proto[name];
      if (typeof real !== "function") continue;
      proto[name] = function (...args) { probe.draws++; return real.apply(this, args); };
    }
  };
  for (const gl of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    count(gl && gl.prototype, ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements", "clear"]);
  }
  const c2d = window.CanvasRenderingContext2D;
  count(c2d && c2d.prototype, ["fillRect", "clearRect", "strokeRect", "fill", "stroke", "fillText", "strokeText", "drawImage", "putImageData"]);
  Object.defineProperty(window, "__arcadeProbe", { value: probe });
  document.addEventListener("securitypolicyviolation", (event) => {
    probe.violations.push(event.violatedDirective + " " + (event.blockedURI || "(inline)"));
  });
  for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection"]) {
    const Real = window[name];
    if (typeof Real !== "function") continue;
    window[name] = new Proxy(Real, { construct(target, args, next) { probe.rtc++; return Reflect.construct(target, args, next); } });
  }
  for (const name of ["AudioContext", "webkitAudioContext"]) {
    const Real = window[name];
    if (typeof Real !== "function") continue;
    window[name] = new Proxy(Real, {
      construct(target, args, next) { const context = Reflect.construct(target, args, next); probe.contexts.push(context); return context; },
    });
  }
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) { probe.media.add(this); return play.apply(this, args); };
  const TAPS = new Set(["click", "pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend"]);
  const listening = new WeakMap();
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (listener && TAPS.has(type) && this instanceof Element) {
      const kept = listening.get(this) ?? new Map();
      kept.set(type, (kept.get(type) ?? new Set()).add(listener));
      listening.set(this, kept);
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    if (TAPS.has(type) && this instanceof Element) listening.get(this)?.get(type)?.delete(listener);
    return remove.call(this, type, listener, options);
  };
  probe.listens = (element) => [...(listening.get(element)?.values() ?? [])].some((set) => set.size > 0) || typeof element.onclick === "function";
  probe.scrolled = [];
  const label = (el) => "<" + el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\\s+/).join(".") : "") + ">";
  add.call(document, "scroll", (event) => {
    const page = event.target === document || event.target === document.documentElement || event.target === document.body;
    const el = page ? document.scrollingElement : event.target;
    if (!(el instanceof Element) || (el.scrollLeft === 0 && el.scrollTop === 0)) return;
    // A box that scrolls one way on purpose often hides the other: only the hidden way counts.
    const style = getComputedStyle(el);
    if (!page && !((/hidden|clip/.test(style.overflowX) && el.scrollLeft !== 0) || (/hidden|clip/.test(style.overflowY) && el.scrollTop !== 0))) return;
    if (probe.scrolled.length < 50) probe.scrolled.push({ at: Date.now(), what: (page ? "the page" : label(el)) + " scrolled to " + Math.round(el.scrollLeft) + "," + Math.round(el.scrollTop) });
  }, true);
  const intervals = new Set();
  const set = window.setInterval, clear = window.clearInterval, clearTimer = window.clearTimeout;
  window.setInterval = function (...args) { const id = set.apply(window, args); intervals.add(id); return id; };
  window.clearInterval = function (id) { intervals.delete(id); return clear.call(window, id); };
  window.clearTimeout = function (id) { intervals.delete(id); return clearTimer.call(window, id); };
  Object.defineProperty(probe, "intervals", { get: () => intervals.size });
  probe.sounding = () =>
    probe.contexts.filter((context) => context.state === "running").length +
    [...probe.media].filter((media) => !media.paused && !media.muted && media.volume > 0).length;
})();`

/** Run inside the game's frame: every element a child might need to see or touch, outside where it can be seen. */
export function clippingInFrame(insets: { top: number; right: number; bottom: number; left: number }): string[] {
  const problems: string[] = []
  const width = window.innerWidth
  const height = window.innerHeight
  const root = document.documentElement
  if (root.scrollWidth > width + 1) problems.push(`the page is ${root.scrollWidth}px wide in a ${width}px frame`)
  if (root.scrollHeight > height + 1) problems.push(`the page is ${root.scrollHeight}px tall in a ${height}px frame`)
  const name = (el: Element) => {
    const text = (el.textContent ?? "").trim().slice(0, 30)
    return `<${el.tagName.toLowerCase()}>${text ? ` "${text}"` : ""}`
  }
  for (const el of Array.from(document.querySelectorAll("body *"))) {
    if (!(el instanceof HTMLElement) || el.closest("[hidden]")) continue
    const style = getComputedStyle(el)
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue
    const box = el.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) continue
    // A canvas over the whole frame is the stage, even one that takes the keyboard's focus.
    const stage = el.tagName === "CANVAS" && box.width >= width - 1 && box.height >= height - 1
    const interactive = !stage && el.matches("button, a[href], input, select, textarea, [role=button], [tabindex]:not([tabindex='-1'])")
    const ownText = Array.from(el.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() !== "")
    if (!interactive && !ownText) continue
    // Something to touch must clear the notch and the host's chrome; text must at least be on screen.
    const area = interactive
      ? { left: insets.left, top: insets.top, right: width - insets.right, bottom: height - insets.bottom }
      : { left: 0, top: 0, right: width, bottom: height }
    if (box.left < area.left - 0.5 || box.top < area.top - 0.5 || box.right > area.right + 0.5 || box.bottom > area.bottom + 0.5) {
      const where = interactive ? "the safe area" : "the frame"
      problems.push(
        `${name(el)} at ${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}×${Math.round(box.height)} reaches outside ${where}`,
      )
    } else if (ownText && style.overflow !== "visible" && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
      problems.push(`${name(el)} cuts its text off`)
    }
  }
  return problems
}

/** Run inside the game's frame: animation frame intervals over `ms`. */
export function frameTimesInFrame(ms: number): Promise<number[]> {
  return new Promise((done) => {
    const times: number[] = []
    let last = performance.now()
    const end = last + ms
    const tick = (time: number) => {
      times.push(time - last)
      last = time
      if (time < end) requestAnimationFrame(tick)
      else done(times)
    }
    requestAnimationFrame(tick)
  })
}

/**
 * Milliseconds a fixed amount of work takes in the game's frame. With no
 * `rounds`, finds how many rounds take about `ms` here and now. Run before and
 * after the CPU is slowed, the ratio is the slowdown the game itself feels.
 * One synchronous loop: nothing else runs on the thread while it is timed.
 */
export function workInFrame(arg: { rounds?: number; ms: number }): { rounds: number; ms: number } {
  const work = (rounds: number) => {
    let x = 1
    for (let i = 0; i < rounds; i++) x = (x * 1_103_515_245 + 12_345) % 2_147_483_648
    return x
  }
  const time = (rounds: number) => {
    const start = performance.now()
    ;(globalThis as { __sink?: number }).__sink = work(rounds)
    return performance.now() - start
  }
  // The best of three: anything else on the thread (a timer, a frame) only
  // ever adds. Each loop is long enough to span many of the throttler's
  // slices, so a slowed thread cannot run one whole between them.
  const best = (rounds: number) => Math.min(time(rounds), time(rounds), time(rounds))
  if (arg.rounds !== undefined) return { rounds: arg.rounds, ms: best(arg.rounds) }
  let rounds = 10_000
  for (;;) {
    const spent = time(rounds)
    if (spent >= arg.ms / 4) {
      const scaled = Math.round((rounds * arg.ms) / spent)
      return { rounds: scaled, ms: best(scaled) }
    }
    rounds *= 2
  }
}

/**
 * Run inside the game's frame: a fixed drawing load, and the frame rate it
 * holds. A canvas over the whole frame, and `layers` blended quads the size of
 * the frame each animation frame, through a fragment shader of the kind games
 * draw glows with. It measures the machine's drawing, not the game's, so the
 * game should be held while it runs. The canvas is removed after.
 */
export function drawLoadInFrame(arg: { layers: number; ms: number }): Promise<{ fps: number; frames: number } | { error: string }> {
  return new Promise((done) => {
    const canvas = document.createElement("canvas")
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2147483647;pointer-events:none"
    canvas.width = Math.round(window.innerWidth * (window.devicePixelRatio || 1))
    canvas.height = Math.round(window.innerHeight * (window.devicePixelRatio || 1))
    document.documentElement.append(canvas)
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true })
    if (!gl) {
      canvas.remove()
      done({ error: "no WebGL 2" })
      return
    }
    const shader = (type: number, source: string) => {
      const s = gl.createShader(type) as WebGLShader
      gl.shaderSource(s, source)
      gl.compileShader(s)
      return s
    }
    const program = gl.createProgram() as WebGLProgram
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `#version 300 es
      out vec2 v_uv;
      void main() {
        vec2 p = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
        v_uv = p * 2.0 - 1.0;
        gl_Position = vec4(v_uv, 0.0, 1.0);
      }`))
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `#version 300 es
      precision mediump float;
      in vec2 v_uv;
      uniform float u_layer;
      uniform float u_time;
      out vec4 o_col;
      void main() {
        vec2 c = vec2(sin(u_time + u_layer), cos(u_time * 0.7 + u_layer)) * 0.4;
        float r = length(v_uv - c);
        float a = pow(max(0.0, 1.0 - r), 1.9) * 0.08 + smoothstep(0.02, 0.0, abs(r - 0.5)) * 0.05;
        o_col = vec4(vec3(0.3, 0.8, 1.0) * a, a);
      }`))
    gl.linkProgram(program)
    gl.useProgram(program)
    const layer = gl.getUniformLocation(program, "u_layer")
    const time = gl.getUniformLocation(program, "u_time")
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.viewport(0, 0, canvas.width, canvas.height)
    const start = performance.now()
    let frames = 0
    const frame = (now: number) => {
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(time, (now - start) / 1000)
      for (let i = 0; i < arg.layers; i++) {
        gl.uniform1f(layer, i)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      frames++
      if (now - start < arg.ms) requestAnimationFrame(frame)
      else {
        canvas.remove()
        done({ fps: (frames * 1000) / (now - start), frames })
      }
    }
    requestAnimationFrame(frame)
  })
}
