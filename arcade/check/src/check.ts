// The acceptance check: builds a game, mounts it in the development host as
// AMP mounts it, and tries every rule a game must meet. Each rule reports
// what it saw; nothing here passes a rule it did not try.

import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { type Browser, type BrowserContext, chromium, type Frame, type Page } from "playwright"

import type { Insets } from "../../kit/src/contract.ts"
import { budgetOf, type GameManifest } from "../../kit/src/manifest.ts"
// For window.devhost's type: the page declares it.
import type {} from "../../devhost/src/page.ts"
import { startDevhost } from "../../devhost/src/server.ts"
import { VIEWPORTS, type Viewport, viewportNamed } from "../../devhost/src/viewports.ts"
import { type Finding, gzipBytes, isFile, kb, readManifest, safeArea, totalSize } from "./files.ts"
import { colours, decodePng, difference } from "./png.ts"
import { clippingInFrame, frameTimesInFrame, type Probe, PROBE_SCRIPT, workInFrame } from "./probe.ts"

export const RULES = [
  "manifest",
  "size",
  "network",
  "first-frame",
  "pause",
  "time-up",
  "sound-off",
  "reduced-motion",
  "viewports",
  "inputs",
  "frame-rate",
  "safe-area",
] as const
export type Rule = (typeof RULES)[number]

export const LIMITS = {
  /** From the page starting to load to the game's first drawn frame. */
  firstFrameMs: 5_000,
  /** Under a CPU four times slower. */
  throttle: 4,
  minFps: 30,
  /** How long an input has to start play. */
  startMs: 2_500,
  /** Under stress, how long the load has to build before frames are timed. */
  stressWarmUpMs: 5_000,
  /** The share of the slowdown the game's own thread must be measured to feel. */
  throttleFelt: 0.75,
} as const

export type Result = { readonly rule: Rule; readonly ok: boolean; readonly detail: string; readonly problems: readonly string[] }
export type Report = { readonly game: string; readonly results: readonly Result[]; readonly out: string }

const CHECK_DIR = fileURLToPath(new URL("..", import.meta.url))
const VITE = join(CHECK_DIR, "node_modules", "vite", "bin", "vite.js")

type GameFrame = { frame: Frame; probe: () => Promise<{ violations: string[]; rtc: number; sounding: number }> }

type Session = {
  context: BrowserContext
  page: Page
  game: GameFrame
  /** Errors the game threw or logged, and requests it made off its directory. */
  errors: string[]
  /** Paths under /game/ the frame fetched, with when. */
  fetched: { path: string; at: number }[]
  startedAt: number
}

/** Build the game: its own `npm run build`, or the check's Vite for a bare directory. */
export function build(gameDir: string): string[] {
  const pkg = join(gameDir, "package.json")
  const own = isFile(pkg) && typeof (JSON.parse(readFileSync(pkg, "utf8")) as { scripts?: { build?: unknown } }).scripts?.build === "string"
  const run = own
    ? spawnSync("npm", ["run", "build"], { cwd: gameDir, encoding: "utf8" })
    : spawnSync(process.execPath, [VITE, "build", "--base", "./", "--outDir", "dist", "--emptyOutDir", "--logLevel", "warn"], {
        cwd: gameDir,
        encoding: "utf8",
      })
  if (run.error) {
    console.error("[check] the build did not start", run.error)
    return [`the build did not start: ${run.error.message}`]
  }
  if (run.status !== 0) return [`the build failed:\n${`${run.stdout}\n${run.stderr}`.trim().split("\n").slice(-15).join("\n")}`]
  if (!isFile(join(gameDir, "dist", "index.html"))) return ["the build wrote no dist/index.html"]
  return []
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

async function until<T>(ms: number, read: () => Promise<T | null | undefined | false>, every = 100): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const value = await read()
    if (value) return value
    if (Date.now() >= end) return null
    await sleep(every)
  }
}

export async function runCheck(options: { gameDir: string; only?: readonly Rule[]; log?: (line: string) => void }): Promise<Report> {
  const gameDir = resolve(options.gameDir)
  const say = options.log ?? (() => {})
  const wanted = new Set<Rule>(options.only && options.only.length > 0 ? options.only : RULES)
  const out = join(gameDir, ".check")
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })

  const results = new Map<Rule, Result>()
  const record = (rule: Rule, finding: Finding) => {
    if (wanted.has(rule)) results.set(rule, { rule, ok: finding.ok && finding.problems.length === 0, detail: finding.detail, problems: finding.problems })
  }
  const blockAll = (why: string) => {
    for (const rule of wanted) if (!results.has(rule)) record(rule, { ok: false, detail: "", problems: [why] })
  }
  const finish = (): Report => ({
    game: gameDir,
    results: RULES.filter((rule) => wanted.has(rule)).map((rule) => results.get(rule) as Result),
    out,
  })

  // ─── Files ─────────────────────────────────────────────────────────────────

  say("reading game.json")
  const read = readManifest(gameDir)
  record("manifest", read.finding)
  const manifest = read.manifest
  if (!manifest) {
    blockAll("not checked: game.json is not valid")
    return finish()
  }

  say("building")
  const buildProblems = build(gameDir)
  if (buildProblems.length > 0) {
    blockAll(buildProblems.join("\n"))
    return finish()
  }
  const dist = join(gameDir, "dist")
  const budget = budgetOf(manifest)
  const total = totalSize(dist, budget.total)
  record("safe-area", safeArea(gameDir))

  const browserRules = RULES.filter((rule) => rule !== "manifest" && rule !== "safe-area" && wanted.has(rule))
  if (browserRules.length === 0) return finish()

  // ─── The browser ───────────────────────────────────────────────────────────

  const host = await startDevhost({ gameDir, port: 0 })
  const origin = new URL(host.url).origin
  let browser: Browser | null = null
  /** Off-directory requests and policy violations, from every session. */
  const network: string[] = []

  try {
    say("starting a browser")
    browser = await chromium.launch({ args: ["--autoplay-policy=user-gesture-required"] })

    const open = async (params: Record<string, string>, viewport: Viewport, extra: { hasTouch?: boolean; video?: boolean } = {}): Promise<Session> => {
      if (!browser) throw new Error("no browser")
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        ...(extra.hasTouch ? { hasTouch: true } : {}),
        ...(extra.video ? { recordVideo: { dir: out, size: { width: viewport.width, height: viewport.height } } } : {}),
      })
      await context.addInitScript({ content: PROBE_SCRIPT })
      const page = await context.newPage()
      const errors: string[] = []
      const fetched: { path: string; at: number }[] = []
      const startedAt = Date.now()
      const inGame = (url: string) => url.startsWith(`${origin}/game/`)
      page.on("pageerror", (error) => errors.push(`the game threw: ${error.message}`))
      page.on("console", (message) => {
        if (message.type() === "error" && inGame(message.location().url)) errors.push(`the game logged an error: ${message.text().slice(0, 300)}`)
      })
      page.on("request", (request) => {
        const frame = request.frame()
        const fromGame = frame !== page.mainFrame() || inGame(request.url())
        if (!fromGame) return
        const url = request.url()
        if (inGame(url)) fetched.push({ path: new URL(url).pathname.slice("/game/".length) || "index.html", at: Date.now() })
        else if (!url.startsWith("data:") && !url.startsWith("blob:")) network.push(`the game requested ${url}`)
      })
      const query = new URLSearchParams({ layout: "frame", viewport: viewport.name, ...params })
      await page.goto(`${host.url}?${query}`)
      const connected = await until(15_000, () => page.evaluate(() => window.devhost?.state()?.connected === true))
      if (!connected) throw new Error("the game did not connect to the host within 15 s")
      const frame = page.frames().find((candidate) => candidate.url().startsWith(`${origin}/game/`))
      if (!frame) throw new Error("the game's frame is missing")
      const game: GameFrame = {
        frame,
        probe: async () => {
          const read = await frame.evaluate(() => {
            const probe = (window as unknown as { __arcadeProbe?: Probe }).__arcadeProbe
            return probe ? { violations: [...probe.violations], rtc: probe.rtc, sounding: probe.sounding() } : null
          })
          // Without the probe, the sound and network rules would pass on nothing.
          if (!read) throw new Error("the check's probe did not run in the game's frame")
          return read
        },
      }
      return { context, page, game, errors, fetched, startedAt }
    }

    const close = async (session: Session) => {
      const probe = await session.game.probe().catch((error: unknown) => {
        console.error("[check] could not read the probe", error)
        return null
      })
      if (probe) {
        for (const violation of probe.violations) network.push(`the frame's policy blocked: ${violation}`)
        if (probe.rtc > 0) network.push("the game opened a peer connection (RTCPeerConnection)")
      }
      await session.context.close()
    }

    const shot = (session: Session) => session.page.screenshot({ animations: "allow" })
    const drawn = async (session: Session) => colours(decodePng(await shot(session))) > 1
    const gameCalls = (session: Session, method: string) =>
      session.page.evaluate(
        (name) => window.devhost.log().filter((entry) => entry.from === "game" && (entry.data as { method?: unknown })?.method === name).length,
        method,
      )
    const begun = (session: Session) => session.page.evaluate(() => window.devhost.state()?.round.begun ?? 0)

    type Input = "touch" | "mouse" | "keyboard"
    const press = async (session: Session, input: Input, viewport: Viewport) => {
      const x = viewport.width / 2
      const y = viewport.height / 2
      if (input === "touch") await session.page.touchscreen.tap(x, y)
      else if (input === "mouse") await session.page.mouse.click(x, y)
      else {
        await session.page.keyboard.press("Space")
        if (await until(1_000, async () => (await begun(session)) > 0)) return
        await session.page.keyboard.press("Enter")
      }
    }
    const startPlay = async (session: Session, viewport: Viewport): Promise<boolean> => {
      for (const input of ["mouse", "keyboard"] as const) {
        await press(session, input, viewport)
        if (await until(LIMITS.startMs, async () => (await begun(session)) > 0)) return true
      }
      return false
    }

    const phone = viewportNamed("390x844")
    const desktop = viewportNamed("1280x800")

    // ─── First frame, initial size and a short capture ──────────────────────

    if (wanted.has("first-frame") || wanted.has("size") || wanted.has("network")) {
      say("loading the game: first frame and size")
      const session = await open({}, phone, { video: true })
      const first = await until(10_000, async () => ((await drawn(session)) ? Date.now() : null), 50)
      const firstMs = first === null ? null : first - session.startedAt
      await sleep(500)
      const initialFiles = new Map<string, number>()
      for (const { path, at } of session.fetched) {
        if (first !== null && at > first + 500) continue
        const file = join(dist, path)
        if (!initialFiles.has(path) && isFile(file)) initialFiles.set(path, gzipBytes(file))
      }
      const initial = [...initialFiles.values()].reduce((sum, bytes) => sum + bytes, 0)
      const started = await startPlay(session, phone)
      await sleep(4_000)
      const errors = [...session.errors]
      const video = session.page.video()
      await close(session)
      if (video) renameSync(await video.path(), join(out, "play.webm"))

      record("first-frame", {
        ok: firstMs !== null && firstMs <= LIMITS.firstFrameMs,
        detail: firstMs === null ? "" : `${(firstMs / 1000).toFixed(1)} s`,
        problems: [
          ...(firstMs === null
            ? ["nothing was drawn within 10 s (the frame stayed one colour)"]
            : firstMs > LIMITS.firstFrameMs
              ? [`the first frame took ${(firstMs / 1000).toFixed(1)} s; the limit is ${LIMITS.firstFrameMs / 1000} s`]
              : []),
          ...(started ? [] : ["neither a click nor Space or Enter started play"]),
          ...errors,
        ],
      })
      const initialOk = initial <= budget.initial
      record("size", {
        ok: initialOk && total.ok,
        detail:
          `initial ${kb(initial)} of ${kb(budget.initial)} (fetched by the first frame); ${total.detail}` +
          `${initial === total.bytes ? "; the game loads all of dist/ before its first frame" : ""}` +
          "; the card's media count in neither",
        problems: [
          ...(initialOk
            ? []
            : [`what loads before the first frame is ${kb(initial)} compressed, over the ${kb(budget.initial)} budget (raise it in game.json with a reason)`]),
          ...total.problems,
        ],
      })
    }

    // ─── Each input starts play ──────────────────────────────────────────────

    if (wanted.has("inputs")) {
      const problems: string[] = []
      const worked: string[] = []
      for (const input of ["touch", "mouse", "keyboard"] as const) {
        if (!manifest.inputs[input]) {
          worked.push(`${input} not offered`)
          continue
        }
        say(`starting play with ${input}`)
        const viewport = input === "touch" ? phone : desktop
        const session = await open({}, viewport, { hasTouch: input === "touch" })
        await until(5_000, () => drawn(session))
        await press(session, input, viewport)
        const ok = await until(LIMITS.startMs, async () => (await begun(session)) > 0)
        if (ok) worked.push(input)
        else
          problems.push(
            input === "keyboard"
              ? "Space and Enter did not start play (no round.begin)"
              : `a ${input === "touch" ? "tap" : "click"} in the middle of the screen did not start play (no round.begin)`,
          )
        problems.push(...session.errors)
        await close(session)
      }
      record("inputs", { ok: problems.length === 0, detail: worked.join(", "), problems })
    }

    // ─── Pause stops drawing and sound ───────────────────────────────────────

    if (wanted.has("pause")) {
      say("pausing")
      const session = await open({}, phone)
      await until(5_000, () => drawn(session))
      const problems: string[] = []
      if (!(await startPlay(session, phone))) problems.push("play could not be started to try pausing it")
      await sleep(1_500)
      await session.page.evaluate(() => window.devhost.pause())
      await sleep(400)
      const a = decodePng(await shot(session))
      await sleep(1_000)
      const b = decodePng(await shot(session))
      const changed = difference(a, b)
      if (changed > 0) problems.push(`the frame kept changing while paused (${(changed * 100).toFixed(1)}% of pixels in 1 s)`)
      const probe = await session.game.probe()
      if (probe.sounding > 0) problems.push(`${probe.sounding} sound source${probe.sounding === 1 ? " was" : "s were"} still running while paused`)
      await session.page.evaluate(() => window.devhost.resume())
      problems.push(...session.errors)
      await close(session)
      record("pause", { ok: problems.length === 0, detail: "", problems })
    }

    // ─── Time-up ends play; the round is reported ────────────────────────────

    if (wanted.has("time-up")) {
      say("running out the clock")
      const session = await open({ remaining: "4", grace: "3" }, phone)
      await until(5_000, () => drawn(session))
      const problems: string[] = []
      if (!(await startPlay(session, phone))) problems.push("play could not be started to run out its time")
      const over = await until(15_000, () => session.page.evaluate(() => window.devhost.state()?.over === true))
      if (!over) problems.push("the host never reached time-up")
      await sleep(1_500)
      const state = await session.page.evaluate(() => window.devhost.state())
      const ends = await gameCalls(session, "round.end")
      if (ends === 0) problems.push("the game never reported its round (no round.end)")
      else if (state?.round.open) problems.push("the round was still open after time-up")
      const a = decodePng(await shot(session))
      await sleep(1_000)
      const b = decodePng(await shot(session))
      const changed = difference(a, b)
      if (changed > 0) problems.push(`the frame kept changing after time-up (${(changed * 100).toFixed(1)}% of pixels in 1 s)`)
      const probe = await session.game.probe()
      if (probe.sounding > 0) problems.push("sound kept playing after time-up")
      const begins = await gameCalls(session, "round.begin")
      const late = await session.page.evaluate(() => {
        const log = window.devhost.log()
        const at = log.findIndex((entry) => entry.from === "host" && (entry.data as { event?: unknown })?.event === "time-up")
        return log.slice(at + 1).filter((entry) => entry.from === "game" && (entry.data as { method?: unknown })?.method === "round.begin").length
      })
      if (late > 0) problems.push("the game tried to begin a round after time-up")
      problems.push(...session.errors)
      await close(session)
      record("time-up", { ok: problems.length === 0, detail: `${begins} round${begins === 1 ? "" : "s"} begun, ${ends} ended`, problems })
    }

    // ─── Sound off, reduced motion ───────────────────────────────────────────

    if (wanted.has("sound-off")) {
      say("playing with sound off")
      const session = await open({ sound: "0" }, phone)
      await until(5_000, () => drawn(session))
      const problems: string[] = []
      if (!(await startPlay(session, phone))) problems.push("play could not be started with sound off")
      let loudest = 0
      for (let i = 0; i < 16; i++) {
        loudest = Math.max(loudest, (await session.game.probe()).sounding)
        await sleep(250)
      }
      if (loudest > 0) problems.push("sound played with sound turned off")
      problems.push(...session.errors)
      await close(session)
      record("sound-off", { ok: problems.length === 0, detail: "", problems })
    }

    if (wanted.has("reduced-motion")) {
      say("playing with reduced motion")
      const session = await open({ reducedMotion: "1" }, phone)
      const problems: string[] = []
      if (!(await until(5_000, () => drawn(session)))) problems.push("nothing was drawn with reduced motion on")
      if (!(await startPlay(session, phone))) problems.push("play could not be started with reduced motion on")
      await sleep(3_000)
      problems.push(...session.errors)
      await close(session)
      record("reduced-motion", { ok: problems.length === 0, detail: "", problems })
    }

    // ─── Every viewport, with screenshots ────────────────────────────────────

    if (wanted.has("viewports")) {
      const problems: string[] = []
      for (const viewport of VIEWPORTS) {
        say(`viewport ${viewport.name}`)
        const session = await open({}, viewport)
        if (!(await until(5_000, () => drawn(session)))) problems.push(`${viewport.name}: nothing was drawn`)
        await sleep(300)
        await session.page.screenshot({ path: join(out, `${viewport.name}.png`) })
        const insets: Insets = viewport.insets
        const clipped = await session.game.frame.evaluate(clippingInFrame, insets)
        problems.push(...clipped.map((problem) => `${viewport.name}: ${problem}`))
        problems.push(...session.errors.map((error) => `${viewport.name}: ${error}`))
        await close(session)
      }
      record("viewports", { ok: problems.length === 0, detail: VIEWPORTS.map((v) => v.name).join(", "), problems })
    }

    // ─── Frame rate on a slow device ─────────────────────────────────────────

    if (wanted.has("frame-rate")) {
      // Timed twice when the game declares a stress mode: the first seconds of
      // ordinary play, and then its heaviest representative load after a
      // warm-up. Both must hold the rate.
      const sample = async (label: string, params: Record<string, string>, warmUpMs: number) => {
        const session = await open(params, phone)
        await until(5_000, () => drawn(session))
        const problems: string[] = []
        if (!(await startPlay(session, phone))) problems.push(`${label}: play could not be started to time its frames`)
        // The baseline for the slowdown, before slowing: the best of three
        // runs of a fixed loop in the game's own frame.
        const before = await session.game.frame.evaluate(workInFrame, { ms: 100 })
        const cdp = await session.context.newCDPSession(session.page)
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: LIMITS.throttle })
        // A game frame in a process of its own would need its own session.
        // Playwright refuses one for a frame that shares the page's process,
        // and then the page's throttle is the game's; the loop below says which.
        const ownProcess = await session.context.newCDPSession(session.game.frame).then(
          async (own) => {
            await own.send("Emulation.setCPUThrottlingRate", { rate: LIMITS.throttle })
            return "a process of its own, throttled on its own session"
          },
          (error: unknown) => `the page's process (${error instanceof Error ? error.message.split("\n")[0] : String(error)})`,
        )
        await sleep(warmUpMs)
        // What the main thread did over the timed window, whatever the game is.
        await cdp.send("Performance.enable")
        const busy = async () => {
          const { metrics } = await cdp.send("Performance.getMetrics")
          return (metrics.find((metric) => metric.name === "TaskDuration")?.value ?? 0) * 1000
        }
        const round = () => session.page.evaluate(() => window.devhost.state()?.round ?? null)
        const roundBefore = await round()
        const busyBefore = await busy()
        const times = await session.game.frame.evaluate(frameTimesInFrame, 3_000)
        const busyMs = (await busy()) - busyBefore
        const roundAfter = await round()
        // A game must be in play while it is timed: a round that ended (the
        // diver fell, a menu came up) would time a lighter screen.
        if (!roundAfter?.open) problems.push(`${label}: no round was open at the end of the timed window`)
        else if (roundBefore && roundAfter.ended !== roundBefore.ended) problems.push(`${label}: a round ended while frames were timed`)
        // The slowed loop only now, after the frames: it holds the game's thread.
        const after = await session.game.frame.evaluate(workInFrame, { rounds: before.rounds, ms: 0 })
        const felt = after.ms / Math.max(before.ms, 0.001)
        if (felt < LIMITS.throttle * LIMITS.throttleFelt) {
          problems.push(
            `${label}: the game's frame ran ${felt.toFixed(1)}× slower, not ${LIMITS.throttle}×: the CPU slowdown did not reach it ` +
              `(the game's frame is in ${ownProcess})`,
          )
        }
        const seconds = times.reduce((sum, time) => sum + time, 0) / 1000
        const fps = times.length / Math.max(seconds, 0.001)
        const sorted = [...times].sort((a, b) => a - b)
        const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0
        if (fps < LIMITS.minFps) {
          problems.push(`${label}: ${fps.toFixed(0)} frames a second on a CPU ${LIMITS.throttle}× slower; at least ${LIMITS.minFps}`)
        }
        problems.push(...session.errors.map((error) => `${label}: ${error}`))
        await close(session)
        const perFrame = busyMs / Math.max(times.length, 1)
        return {
          problems,
          felt,
          perFrame,
          detail:
            `${label} ${fps.toFixed(0)} fps, 90th percentile frame ${p90.toFixed(0)} ms, ` +
            `main thread busy ${perFrame.toFixed(1)} ms a frame, CPU ${felt.toFixed(1)}× slower in the game`,
        }
      }
      say(`playing on a CPU ${LIMITS.throttle}× slower`)
      const runs = [await sample("play", {}, 500)]
      if (manifest.stress === true) {
        say(`playing under stress on a CPU ${LIMITS.throttle}× slower`)
        runs.push(await sample("stress", { stress: "1" }, LIMITS.stressWarmUpMs))
      }
      const problems = runs.flatMap((run) => run.problems)
      const [play, stress] = runs
      // Shown, not judged: a stress mode no heavier than play is the reviewer's to see.
      const heavier =
        play && stress ? `; stress is ${(stress.perFrame / Math.max(play.perFrame, 0.001)).toFixed(1)}× play's main-thread work` : ""
      record("frame-rate", { ok: problems.length === 0, detail: runs.map((run) => run.detail).join("; ") + heavier, problems })
    }

    record("network", { ok: network.length === 0, detail: "", problems: [...new Set(network)] })
  } catch (error) {
    console.error("[check] the browser check stopped", error)
    blockAll(`the check stopped: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    await browser?.close()
    await host.close()
  }
  return finish()
}

export function formatReport(report: Report, manifest: GameManifest | null): string {
  const lines: string[] = [`arcade check: ${manifest ? `${manifest.title} (${manifest.id} ${manifest.version})` : report.game}`]
  const width = Math.max(...report.results.map((result) => result.rule.length))
  for (const result of report.results) {
    lines.push(`  ${result.ok ? "pass" : "FAIL"}  ${result.rule.padEnd(width)}  ${result.detail}`.trimEnd())
    for (const problem of result.problems) {
      const [head, ...rest] = problem.split("\n")
      lines.push(`          - ${head}`)
      for (const line of rest) lines.push(`            ${line}`)
    }
  }
  const failed = report.results.filter((result) => !result.ok).length
  lines.push("")
  lines.push(
    failed === 0
      ? `${report.results.length} rules: all passed.`
      : `${report.results.length} rules: ${failed} failed, ${report.results.length - failed} passed.`,
  )
  if (existsSync(report.out)) lines.push(`Screenshots and a play capture: ${report.out}`)
  return lines.join("\n")
}
