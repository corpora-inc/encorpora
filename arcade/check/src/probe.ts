// What the check runs inside the game's frame before the game's own code:
// a record of policy violations, peer connections, and every sound source.
// It runs in every frame and does nothing in the host page.

export type Probe = {
  readonly violations: string[]
  readonly rtc: number
  /** Audio contexts running, plus media elements playing with sound. */
  sounding(): number
}

export const PROBE_SCRIPT = `(() => {
  if (window === window.top) return;
  const probe = { violations: [], rtc: 0, contexts: [], media: new Set() };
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
    const interactive = el.matches("button, a[href], input, select, textarea, [role=button], [tabindex]:not([tabindex='-1'])")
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
