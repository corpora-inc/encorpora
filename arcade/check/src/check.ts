// The acceptance check: builds a game, mounts it in the development host as
// AMP mounts it, and tries every rule a game must meet. Each rule reports
// what it saw; nothing here passes a rule it did not try.

import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { basename, join, resolve } from "node:path"

import type { Insets, Json } from "../../kit/src/contract.ts"
import { budgetOf, type GameManifest } from "../../kit/src/manifest.ts"
import { VIEWPORTS, type Viewport, viewportNamed } from "../../devhost/src/viewports.ts"
import { type Finding, gzipBytes, isFile, kb, readManifest, safeArea, totalSize } from "./files.ts"
import { colours, decodePng, difference, type Image, movement } from "./png.ts"
import { BASELINE_ROUNDS } from "./baseline.ts"
import { clippingInFrame, drawLoadInFrame, frameTimesInFrame, workInFrame } from "./probe.ts"
import { career } from "./career.ts"
import { controlsInFrame } from "./controls.ts"
import { doubleTaps } from "./double-tap.ts"
import { type Hands, handsOn } from "./hands.ts"
import { judgeMonkey, judgeOffers, judgePilot, judgeSoak, judgeSound, judgeTargets, PLAY_LIMITS, pilotSeconds } from "./judge.ts"
import { type Mode, type Played, type PlayOptions, play, rejoin } from "./play.ts"
import { seeded } from "./random.ts"
import { changed, fieldsOf, fullSave, lost, untried } from "./reload.ts"
import { buildAside, type Session, sleep, type Stand, startStand, until } from "./stand.ts"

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
  "idle-life",
  "monkey",
  "sound",
  "targets",
  "offers",
  "soak",
  "reload",
  "held",
  "double-tap",
  "pilot",
  "career",
] as const
export type Rule = (typeof RULES)[number]

/**
 * The rules newer than most games. They fail a game that says `"bar": true` in
 * its game.json; for any other, what they find is reported and fails nothing.
 */
export const BAR_RULES: ReadonlySet<Rule> = new Set<Rule>(["idle-life", "monkey", "sound", "targets", "soak", "reload", "held", "double-tap", "pilot", "career"])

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
  /**
   * Script cost: at most this many baseline loops (`baseline.ts`) of script,
   * style and layout a frame, timed on the same slowed CPU. A frame at 30 fps
   * is 33.3 ms; one loop takes 1.0 ms on the reference, so 4.0 ms on a CPU 4×
   * slower; 33.3 / 4.0 = 8.3.
   */
  scriptLoops: 8.3,
  /** Loops in one timing of the baseline: long enough to span many of the throttler's slices. */
  baselineLoops: 25,
  /** The calibration scene: blended quads the size of the frame, drawn each animation frame. */
  calibrationLayers: 16,
  /** What the calibration scene must hold, on the slowed CPU, for the whole-frame rate to be judged. */
  calibrationFps: 50,
  calibrationMs: 2_000,
  /** How long one screenshot may take before its rule fails. */
  screenshotMs: 15_000,
} as const

export type Result = {
  readonly rule: Rule
  readonly ok: boolean
  readonly detail: string
  readonly problems: readonly string[]
  /** Set when part of the rule could not be judged on this machine: what, and why. Never a pass. */
  readonly partial?: string
}
export type Report = { readonly game: string; readonly results: readonly Result[]; readonly out: string }

/** What a part's trace records: tasks on every thread, the GPU, compositing and frames. */
const TRACE_CATEGORIES = ["toplevel", "gpu", "viz", "cc", "benchmark", "devtools.timeline", "disabled-by-default-devtools.timeline.frame"]

/** A screenshot that did not come: it fails the rule that needed it, and no other. */
class ShotError extends Error {
  /** What holding the game first came to, when it was held. */
  readonly hold: string | null
  constructor(cause: unknown, hold: string | null = null) {
    super(cause instanceof Error ? cause.message.split("\n")[0] : String(cause))
    this.name = "ShotError"
    this.hold = hold
  }
}

export async function runCheck(options: {
  gameDir: string
  only?: readonly Rule[]
  log?: (line: string) => void
  /** For the check's own tests: the calibration scene's rate, instead of running it. */
  calibration?: { readonly fps: number }
  /** For the check's own tests: a shorter random play and pilot. */
  playSeconds?: { readonly monkey: number; readonly pilot: number }
}): Promise<Report> {
  const gameDir = resolve(options.gameDir)
  const say = options.log ?? (() => {})
  const wanted = new Set<Rule>(options.only && options.only.length > 0 ? options.only : RULES)
  const out = join(gameDir, ".check")
  mkdirSync(out, { recursive: true })
  // The play probe's own evidence (`play/`) is not this run's to clear.
  for (const entry of readdirSync(out)) if (entry !== "play") rmSync(join(out, entry), { recursive: true, force: true })

  say("reading game.json")
  const read = readManifest(gameDir)
  const playSeconds = options.playSeconds ?? { monkey: PLAY_LIMITS.monkeySeconds, pilot: pilotSeconds(read.manifest?.roundSeconds ?? 0) }
  const results = new Map<Rule, Result>()
  const record = (rule: Rule, finding: Finding & { partial?: string }, blocked = false) => {
    if (!wanted.has(rule)) return
    const met = finding.ok && finding.problems.length === 0
    // A game that has not taken on the bar yet hears what it would fail. One
    // that does not build has met nothing: that fails whatever was asked.
    const reported = !met && !blocked && BAR_RULES.has(rule) && read.manifest?.bar !== true
    if (reported) {
      const count = finding.problems.length
      results.set(rule, { rule, ok: true, detail: finding.detail, problems: finding.problems, partial: `${rule}: ${count} problem${count === 1 ? "" : "s"} reported, not failed: ${finding.problems[0]?.split("\n")[0] ?? "see the detail"} (game.json has no "bar": true)` })
      return
    }
    const ok = met
    results.set(rule, { rule, ok, detail: finding.detail, problems: finding.problems, ...(finding.partial ? { partial: finding.partial } : {}) })
  }
  const blockAll = (why: string) => {
    for (const rule of wanted) if (!results.has(rule)) record(rule, { ok: false, detail: "", problems: [why] }, true)
  }
  const finish = (): Report => ({
    game: gameDir,
    results: RULES.filter((rule) => wanted.has(rule)).map((rule) => results.get(rule) as Result),
    out,
  })

  // ─── Files ─────────────────────────────────────────────────────────────────

  record("manifest", read.finding)
  const manifest = read.manifest
  if (!manifest) {
    blockAll("not checked: game.json is not valid")
    return finish()
  }

  say("building")
  const built = await buildAside(gameDir)
  if (built.problems.length > 0) {
    blockAll(built.problems.join("\n"))
    built.remove()
    return finish()
  }
  const { dist } = built
  const budget = budgetOf(manifest)
  const total = totalSize(dist, budget.total)
  record("safe-area", safeArea(gameDir))
  if (wanted.has("career")) record("career", career(gameDir, manifest.id))

  const browserRules = RULES.filter((rule) => rule !== "manifest" && rule !== "safe-area" && rule !== "career" && wanted.has(rule))
  if (browserRules.length === 0) {
    built.remove()
    return finish()
  }

  // ─── The browser ───────────────────────────────────────────────────────────

  /** Parts of the check that stopped early, for the network rule to say. */
  const stopped: string[] = []

  let stand: Stand | null = null
  try {
    say("starting a browser")
    stand = await startStand(built.dir)
    const { browser, network, contexts, open, close } = stand

    /**
     * A screenshot, as the frame is now. For rules whose stillness is the
     * measurement (pause, time-up): the check does not hold the game for them.
     */
    const shot = (session: Session) =>
      session.page.screenshot({ animations: "allow", timeout: LIMITS.screenshotMs }).catch((error: unknown) => {
        throw new ShotError(error)
      })
    /**
     * A screenshot of the game held still: a host pause first, so a game
     * drawing as fast as it can never races the capture. Taken before any CPU
     * slowdown or stress mode, which the check only sets after.
     */
    const still = async (session: Session, path?: string) => {
      const asked = Date.now()
      const held = await session.page.evaluate(() => {
        const paused = window.devhost.state()?.paused.includes("host") === true
        if (!paused) window.devhost.pause()
        return !paused
      })
      const holdMs = Date.now() - asked
      // Until the game stops drawing: nothing for 300 ms, or 5 s at most. A
      // game not connected yet cannot be held, and is not waited for.
      const connected = await session.page.evaluate(() => window.devhost.state()?.connected === true)
      let draws = await session.game.draws()
      let quietSince = Date.now()
      const waitEnd = connected ? Date.now() + 5_000 : Date.now()
      while (Date.now() < waitEnd && Date.now() - quietSince < 300) {
        await sleep(100)
        const now = await session.game.draws()
        if (now !== draws) quietSince = Date.now()
        draws = now
      }
      const stillDrawing = connected && Date.now() - quietSince < 300
      const state = await session.page.evaluate(() => window.devhost.state()?.paused ?? null)
      const hold =
        `holding the game took ${(holdMs / 1000).toFixed(1)} s` +
        (stillDrawing ? `, and it was still drawing ${((Date.now() - asked) / 1000).toFixed(1)} s later` : ", and it stopped drawing") +
        `; paused for ${JSON.stringify(state)}`
      try {
        const shotAt = Date.now()
        const png = await session.page.screenshot({ animations: "allow", timeout: LIMITS.screenshotMs, ...(path ? { path } : {}) }).catch((error: unknown) => {
          throw new ShotError(error, hold)
        })
        // A slow still is worth knowing about before one is too slow.
        const shotMs = Date.now() - shotAt
        if (Date.now() - asked > 2_000) say(`a still took ${((Date.now() - asked) / 1000).toFixed(1)} s, the screenshot ${(shotMs / 1000).toFixed(1)} s of it: ${hold}`)
        return { png, asked }
      } finally {
        if (held) await session.page.evaluate(() => window.devhost.resume())
      }
    }
    /** When the frame was asked for, if it shows more than one colour. */
    const drawnAt = async (session: Session) => {
      const { png, asked } = await still(session)
      return colours(decodePng(png)) > 1 ? asked : null
    }
    const drawn = async (session: Session) => (await drawnAt(session)) !== null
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

    /**
     * One part of the check, on its own: what stops it fails its own rules
     * with the reason, closes what it opened, and the check goes on.
     */
    const part = async (rules: readonly Rule[], run: () => Promise<void>, trace = true) => {
      // A trace of the part, kept only if a screenshot does not come: what
      // the page and the GPU were doing instead.
      const tracing = trace ? await browser.startTracing(undefined, { categories: TRACE_CATEGORIES }).then(() => true, (error: unknown) => {
        console.error("[check] tracing did not start", error)
        return false
      }) : false
      const stopTracing = async (keep: boolean) => {
        if (!tracing) return null
        const buffer = await browser.stopTracing()
        if (!keep) return null
        const file = join(out, `trace-${rules.join("-")}.json`)
        writeFileSync(file, buffer)
        return file
      }
      try {
        await run()
        await stopTracing(false)
      } catch (error) {
        console.error(`[check] ${rules.join(", ")}: stopped`, error)
        const kept = await stopTracing(error instanceof ShotError).catch((traceError: unknown) => {
          console.error("[check] the trace was not kept", traceError)
          return null
        })
        const why =
          error instanceof ShotError
            ? `a screenshot could not be taken within ${LIMITS.screenshotMs / 1000} s: the page did not hand over a frame` +
              (error.hold !== null ? ` (${error.hold})` : "") +
              (kept ? `; a trace is in .check/${basename(kept)}` : "")
            : `the check stopped here: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`
        for (const rule of rules) if (!results.has(rule)) record(rule, { ok: false, detail: "", problems: [why] })
        stopped.push(rules.join(", "))
      } finally {
        for (const context of [...contexts]) {
          await context.close().catch((error: unknown) => console.error("[check] a page left open did not close", error))
        }
        contexts.clear()
      }
    }

    const phone = viewportNamed("390x844")
    const desktop = viewportNamed("1280x800")

    // ─── First frame, initial size and a short capture ──────────────────────

    if (wanted.has("first-frame") || wanted.has("size") || wanted.has("network")) {
      await part(["first-frame", "size"], async () => {
        say("loading the game: first frame and size")
        const session = await open({}, phone, { videoDir: out })
        const first = await until(10_000, () => drawnAt(session), 50)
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
      })
    }

    // ─── Each input starts play ──────────────────────────────────────────────

    if (wanted.has("inputs")) {
      await part(["inputs"], async () => {
        const problems: string[] = []
        const worked: string[] = []
        let reports = false
        for (const input of ["touch", "mouse", "keyboard"] as const) {
          if (!manifest.inputs[input]) {
            worked.push(`${input} not offered`)
            continue
          }
          say(`starting play with ${input}`)
          const viewport = input === "touch" ? phone : desktop
          const session = await open({}, viewport, { hasTouch: input === "touch" })
          await until(5_000, () => drawn(session))
          // A game that cannot say there was input is never paused as idle,
          // so a child's bank would run under a screen no one is touching
          // in a host that idles games. The kit says so in its ready.
          if (!reports) {
            reports = true
            if ((await session.page.evaluate(() => window.devhost.state()?.input)) !== true)
              problems.push("the game's ready did not say it reports input: build it with the current arcade kit")
          }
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
      })
    }

    // ─── Pause stops drawing and sound ───────────────────────────────────────

    if (wanted.has("pause")) {
      await part(["pause"], async () => {
        say("pausing")
        const session = await open({}, phone)
        await until(5_000, () => drawn(session))
        const problems: string[] = []
        if (!(await startPlay(session, phone))) problems.push("play could not be started to try pausing it")
        await sleep(1_500)
        await session.page.evaluate(() => window.devhost.pause())
        await sleep(400)
        const pictures = [await shot(session)]
        // At uneven times, so that a blink is not always caught in the same phase.
        for (const wait of [600, 350, 1_100, 750]) {
          await sleep(wait)
          pictures.push(await shot(session))
        }
        const seen = pictures.map(decodePng)
        const moved = movement(seen)
        const late = !moved && difference(seen[0] as Image, seen[1] as Image) > 0
        if (moved || late) for (const [i, picture] of pictures.entries()) writeFileSync(join(out, `paused-${i + 1}.png`), picture)
        if (moved) problems.push(`the frame kept changing while paused (${moved}; the pictures are .check/paused-*.png)`)
        const probe = await session.game.probe()
        if (probe.sounding > 0) problems.push(`${probe.sounding} sound source${probe.sounding === 1 ? " was" : "s were"} still running while paused`)
        await session.page.evaluate(() => window.devhost.resume())
        problems.push(...session.errors)
        await close(session)
        record("pause", { ok: problems.length === 0, detail: late ? "a last trace of the frame came late, and then it was still: .check/paused-*.png" : "", problems })
      })
    }

    // ─── Time-up ends play; the round is reported ────────────────────────────

    if (wanted.has("time-up")) {
      await part(["time-up"], async () => {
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
      })
    }

    // ─── Sound off, reduced motion ───────────────────────────────────────────

    if (wanted.has("sound-off")) {
      await part(["sound-off"], async () => {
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
      })
    }

    if (wanted.has("reduced-motion")) {
      await part(["reduced-motion"], async () => {
        say("playing with reduced motion")
        const session = await open({ reducedMotion: "1" }, phone)
        const problems: string[] = []
        if (!(await until(5_000, () => drawn(session)))) problems.push("nothing was drawn with reduced motion on")
        if (!(await startPlay(session, phone))) problems.push("play could not be started with reduced motion on")
        await sleep(3_000)
        problems.push(...session.errors)
        await close(session)
        record("reduced-motion", { ok: problems.length === 0, detail: "", problems })
      })
    }

    // ─── Every viewport, with screenshots ────────────────────────────────────

    if (wanted.has("viewports")) {
      await part(["viewports"], async () => {
        const problems: string[] = []
        for (const viewport of VIEWPORTS) {
          say(`viewport ${viewport.name}`)
          const session = await open({}, viewport)
          if (!(await until(5_000, () => drawn(session)))) problems.push(`${viewport.name}: nothing was drawn`)
          await sleep(300)
          await still(session, join(out, `${viewport.name}.png`))
          const insets: Insets = viewport.insets
          const clipped = await session.game.frame.evaluate(clippingInFrame, insets)
          problems.push(...clipped.map((problem) => `${viewport.name}: ${problem}`))
          problems.push(...session.errors.map((error) => `${viewport.name}: ${error}`))
          await close(session)
        }
        record("viewports", { ok: problems.length === 0, detail: VIEWPORTS.map((v) => v.name).join(", "), problems })
      })
    }

    // ─── Frame rate on a slow device ─────────────────────────────────────────

    if (wanted.has("frame-rate")) {
      await part(["frame-rate"], async () => {
        // Two measures. The script cost, in baseline loops a frame on the
        // same slowed CPU, means the same on every machine and is always a
        // gate. The whole frame's rate, drawing included, is judged only where
        // the calibration scene shows the machine draws fast enough to judge it.
        let calibration: number | null = options.calibration?.fps ?? null
        const baselineRounds = BASELINE_ROUNDS * LIMITS.baselineLoops
        const sample = async (label: string, params: Record<string, string>, warmUpMs: number) => {
          const session = await open(params, phone)
          const problems: string[] = []
          // No screenshot here: nothing races a game under the slowdown or stress.
          if (!(await startPlay(session, phone))) problems.push(`${label}: play could not be started to time its frames`)
          // The baseline before slowing, best of three, in the game's own frame.
          const before = await session.game.frame.evaluate(workInFrame, { rounds: baselineRounds, ms: 0 })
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
          if (calibration === null) {
            // The machine's drawing, once, in the same frame under the same
            // slowdown, with the game held so it draws nothing of its own.
            await session.page.evaluate(() => window.devhost.pause())
            await sleep(120)
            const scene = await session.game.frame.evaluate(drawLoadInFrame, { layers: LIMITS.calibrationLayers, ms: LIMITS.calibrationMs })
            await session.page.evaluate(() => window.devhost.resume())
            if ("error" in scene) console.error(`[check] the calibration scene did not run: ${scene.error}`)
            calibration = "error" in scene ? 0 : scene.fps
          }
          await sleep(warmUpMs)
          // What the main thread did over the timed window, whatever the game is.
          await cdp.send("Performance.enable")
          const metrics = async () => {
            const { metrics: all } = await cdp.send("Performance.getMetrics")
            const ms = (name: string) => (all.find((metric) => metric.name === name)?.value ?? 0) * 1000
            // Script, style and layout: the game's own work. Not the wait on
            // the GPU, which is the machine's drawing.
            return { busy: ms("TaskDuration"), script: ms("ScriptDuration") + ms("RecalcStyleDuration") + ms("LayoutDuration") }
          }
          const round = () => session.page.evaluate(() => window.devhost.state()?.round ?? null)
          const roundBefore = await round()
          const m0 = await metrics()
          const times = await session.game.frame.evaluate(frameTimesInFrame, 3_000)
          const m1 = await metrics()
          const roundAfter = await round()
          // A game must be in play while it is timed: a round that ended (the
          // diver fell, a menu came up) would time a lighter screen.
          if (!roundAfter?.open) problems.push(`${label}: no round was open at the end of the timed window`)
          else if (roundBefore && roundAfter.ended !== roundBefore.ended) problems.push(`${label}: a round ended while frames were timed`)
          // The slowed baseline only now, after the frames: it holds the game's thread.
          const after = await session.game.frame.evaluate(workInFrame, { rounds: baselineRounds, ms: 0 })
          const felt = after.ms / Math.max(before.ms, 0.001)
          if (felt < LIMITS.throttle * LIMITS.throttleFelt) {
            problems.push(
              `${label}: the game's frame ran ${felt.toFixed(1)}× slower, not ${LIMITS.throttle}×: the CPU slowdown did not reach it ` +
                `(the game's frame is in ${ownProcess})`,
            )
          }
          const frames = Math.max(times.length, 1)
          const loopMs = after.ms / LIMITS.baselineLoops
          const scriptMs = (m1.script - m0.script) / frames
          const loops = scriptMs / Math.max(loopMs, 0.001)
          if (loops > LIMITS.scriptLoops) {
            problems.push(
              `${label}: script costs ${loops.toFixed(1)} baseline loops a frame (${scriptMs.toFixed(1)} ms on a CPU ${LIMITS.throttle}× slower); at most ${LIMITS.scriptLoops}`,
            )
          }
          const seconds = times.reduce((sum, time) => sum + time, 0) / 1000
          const fps = times.length / Math.max(seconds, 0.001)
          const sorted = [...times].sort((a, b) => a - b)
          const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0
          problems.push(...session.errors.map((error) => `${label}: ${error}`))
          await close(session)
          return {
            label,
            problems,
            fps,
            busy: (m1.busy - m0.busy) / frames,
            loops,
            detail:
              `${label}: script ${loops.toFixed(1)} loops a frame (${scriptMs.toFixed(1)} ms), ` +
              `${fps.toFixed(0)} fps, 90th percentile frame ${p90.toFixed(0)} ms, main thread busy ${((m1.busy - m0.busy) / frames).toFixed(1)} ms a frame, ` +
              `CPU ${felt.toFixed(1)}× slower in the game`,
          }
        }
        say(`playing on a CPU ${LIMITS.throttle}× slower`)
        const runs = [await sample("play", {}, 500)]
        if (manifest.stress === true) {
          say(`playing under stress on a CPU ${LIMITS.throttle}× slower`)
          runs.push(await sample("stress", { stress: "1" }, LIMITS.stressWarmUpMs))
        }
        const scene = calibration ?? 0
        const judged = scene >= LIMITS.calibrationFps
        const problems = runs.flatMap((run) => run.problems)
        if (judged) {
          for (const run of runs) {
            if (run.fps < LIMITS.minFps) problems.push(`${run.label}: ${run.fps.toFixed(0)} frames a second on a CPU ${LIMITS.throttle}× slower; at least ${LIMITS.minFps}`)
          }
        }
        const [play, stress] = runs
        // Shown, not judged: a stress mode no heavier than play is the reviewer's to see.
        const heavier = play && stress ? `; stress is ${(stress.busy / Math.max(play.busy, 0.001)).toFixed(1)}× play's main-thread work` : ""
        const mode = judged
          ? `whole frame judged (calibration ${scene.toFixed(0)} fps, needs ${LIMITS.calibrationFps})`
          : `whole frame not judged: this machine draws too slowly (calibration ${scene.toFixed(0)} fps, needs ${LIMITS.calibrationFps}); script cost judged`
        const below = runs.filter((run) => run.fps < LIMITS.minFps).map((run) => `${run.label} ${run.fps.toFixed(0)} fps`)
        record("frame-rate", {
          ok: problems.length === 0,
          detail: `${mode}; ${runs.map((run) => run.detail).join("; ")}${heavier}`,
          problems,
          ...(judged
            ? {}
            : {
                partial:
                  `frame-rate: whole-frame rate not judged, this machine draws too slowly (calibration ${scene.toFixed(0)} fps, needs ${LIMITS.calibrationFps})` +
                  (below.length > 0 ? `; measured here: ${below.join(", ")}` : ""),
              }),
        })
        // Untraced: tracing costs the main thread, and this part takes no screenshot.
      }, false)
    }

    // ─── The title's life ────────────────────────────────────────────────────

    if (wanted.has("idle-life")) {
      await part(["idle-life"], async () => {
        say("watching the title")
        const session = await open({}, phone)
        const problems: string[] = []
        if (!(await until(5_000, () => drawn(session)))) problems.push("nothing was drawn")
        // Past an opening that plays once and stops.
        await sleep(3_000)
        const first = decodePng(await shot(session))
        const from = Date.now()
        const moved = await until(PLAY_LIMITS.idleMs, async () => difference(first, decodePng(await shot(session))) > 0, 200)
        if (!moved) problems.push(`nothing on the title moved in ${PLAY_LIMITS.idleMs / 1000} s with no one touching it`)
        const took = Date.now() - from
        problems.push(...session.errors)
        await close(session)
        record("idle-life", { ok: problems.length === 0, detail: moved ? `something moved within ${(took / 1000).toFixed(1)} s` : "", problems })
      })
    }

    // ─── Played by itself ────────────────────────────────────────────────────

    const probe = (mode: Mode, name: string, options: Partial<PlayOptions>) =>
      play({ stand: stand as Stand, game: manifest.id, mode, seconds: playSeconds.monkey, seed: 1, viewport: phone, record: false, every: 2, out: join(out, name), ...options })
    /** A game that plays itself is heard and soaked deep in play; any other, under the monkey. */
    let piloted: Played | null = null
    if (wanted.has("pilot") || (manifest.pilot === true && (wanted.has("sound") || wanted.has("soak") || wanted.has("offers")))) {
      if (manifest.pilot !== true) record("pilot", { ok: true, detail: "not declared: this game cannot play itself yet", problems: [] })
      else
        await part(["pilot"], async () => {
          say("letting the game play itself")
          // Its own first tap is never made: a gesture is what lets sound start.
          piloted = await probe("pilot", "pilot", { seconds: playSeconds.pilot, record: true, memoryAt: [PLAY_LIMITS.soakFromSeconds] })
          record("pilot", judgePilot(piloted.summary, manifest.roundSeconds, playSeconds.pilot))
        }, false)
    }

    // ─── Random play: a monkey, its sound, its buttons and its memory ─────────

    const byMonkey = (["monkey", "sound", "targets", "offers", "soak", "reload"] as const).filter((rule) => wanted.has(rule) && !(piloted && (rule === "sound" || rule === "soak")))
    let kept: Json | null = null
    if (byMonkey.length > 0) {
      await part(byMonkey, async () => {
        say(`playing at random for ${playSeconds.monkey} s`)
        let after: string | null = null
        const played = await probe("monkey", "monkey", {
          record: true,
          memoryAt: [PLAY_LIMITS.soakFromSeconds],
          atEnd: async (session, hands) => {
            kept = (await session.page.evaluate(() => window.devhost.save()))?.data ?? null
            after = await roundAfter(session, hands, phone)
          },
        })
        record("monkey", judgeMonkey(played.summary, after))
        const runs = [played.summary, ...(piloted ? [(piloted as Played).summary] : [])]
        record("offers", judgeOffers(runs, manifest.problems))
        if (!piloted) {
          record("sound", judgeSound(played, manifest))
          record("soak", judgeSoak(played.summary))
        }
        if (wanted.has("targets")) {
          const smaller = viewportNamed("320x568")
          say(`playing at random at ${smaller.name}`)
          const small = await probe("monkey", "monkey-320", { seconds: PLAY_LIMITS.smallSeconds, seed: 2, viewport: smaller, interruptions: [] })
          const named = [played, small].some((run) => run.summary.smallestControl !== null)
          record("targets", judgeTargets([...played.summary.smallControls, ...small.summary.smallControls], [phone.name, smaller.name], manifest, named))
        }
      }, false)
    }
    const heard: Played | null = piloted
    if (heard) {
      record("sound", judgeSound(heard, manifest))
      record("soak", judgeSoak((heard as Played).summary))
    }
    // ─── The save, saved again ───────────────────────────────────────────────

    if (wanted.has("reload") && !results.has("reload")) {
      await part(["reload"], async () => {
        if (!manifest.saves) return record("reload", { ok: true, detail: "the game keeps no save", problems: [] })
        const declared = fullSave(gameDir)
        const full = declared.full
        const first: Json | null = full?.save ?? kept
        if (first === null || declared.problems.length > 0) {
          const why = "the random play brought about no save to try, and the game prints no full one"
          return record("reload", { ok: true, detail: "", problems: declared.problems, partial: `reload: not judged, ${why}` })
        }
        say(`saving, starting again and saving again${full ? ", with the game's full save" : ""}`)
        /** Start with `save` (none for a new child), do the least that makes the game store, and read what it stored. */
        const again = async (save: Json | null, slow: boolean): Promise<{ stored: Json | null; played: boolean; errors: string[] }> => {
          const session = await open(slow ? { loadDelay: String(PLAY_LIMITS.slowLoadMs) } : {}, phone)
          const stores = () => gameCalls(session, "save.store")
          if (save !== null) {
            // As text: the save's own shape is no business of the page's types.
            await session.page.evaluate((text) => void window.devhost.seedSave(JSON.parse(text)), JSON.stringify(save))
            await rejoin(session)
          }
          const before = await stores()
          const stored = async () => (await stores()) > before
          if (slow) {
            // Play, before the host has answered: the title may not listen at once, so again and again.
            const answered = Date.now() + PLAY_LIMITS.slowLoadMs
            while (Date.now() < answered && (await begun(session)) === 0) {
              await press(session, "mouse", phone)
              await sleep(150)
            }
            await sleep(Math.max(0, answered - Date.now()) + 1_500)
          } else {
            await sleep(1_500)
            if (!(await stored())) await startPlay(session, phone)
            await sleep(1_000)
          }
          const played = (await begun(session)) > 0
          await session.page.evaluate(() => window.devhost.timeUp())
          await until(3_000, stored)
          await sleep(500)
          const text = await session.page.evaluate(() => JSON.stringify(window.devhost.save()?.data ?? null))
          const did = await stored()
          const errors = [...session.errors]
          await close(session)
          return { stored: did ? (JSON.parse(text) as Json) : null, played, errors }
        }
        const fresh = (await again(null, false)).stored
        const problems: string[] = []
        const notJudged: string[] = []
        for (const [name, slow] of [["started again", false], [`played before a load that took ${PLAY_LIMITS.slowLoadMs / 1000} s`, true]] as const) {
          const { stored, played, errors } = await again(first, slow)
          problems.push(...errors.map((error) => `${name}: ${error}`))
          if (stored === null) notJudged.push(`${name}: ${played ? "a round was played and nothing stored" : "no round began and nothing was stored"}`)
          else {
            const gone = full ? changed(full, stored) : lost(first, stored, fresh)
            problems.push(...gone.slice(0, 8).map((field) => `${name}: ${field}`), ...(gone.length > 8 ? [`${name}: and ${gone.length - 8} fields more`] : []))
          }
        }
        const all = fieldsOf(first)
        const blank = fieldsOf(fresh)
        /** Null with no new child's save to compare with. */
        const differ = fresh === null ? null : [...all].filter(([path, value]) => JSON.stringify(value) !== JSON.stringify(blank.get(path))).length
        if (fresh === null) notJudged.push("a new child's visit stored nothing to compare with")
        const same = full && fresh !== null ? untried(full, fresh) : []
        if (same.length > 0) notJudged.push(`the full save holds a new child's value in ${same.slice(0, 6).join(", ")}${same.length > 6 ? ` and ${same.length - 6} more` : ""}`)
        if (!full) notJudged.push(differ === null ? "print a full save" : `only ${differ} of ${all.size} fields differed from a new child's (random play chose them): print a full save`)
        record("reload", {
          ok: problems.length === 0,
          detail: `${full ? "the game's full save" : "the random play's save"}: ${differ === null ? `${all.size} fields` : `${differ} of ${all.size} fields differ from a new child's`}`,
          problems,
          ...(notJudged.length > 0 ? { partial: `reload: ${notJudged.join("; ")}` } : {}),
        })
      })
    }

    // ─── A key held down ─────────────────────────────────────────────────────

    if (wanted.has("held") && !manifest.inputs.keyboard) record("held", { ok: true, detail: "keyboard not offered", problems: [] })
    else if (wanted.has("held")) {
      await part(["held"], async () => {
        const problems: string[] = []
        const seen: string[] = []
        for (const key of ["Space", "Enter"] as const) {
          say(`holding ${key} down`)
          /** What one press brings about: rounds begun, things asked for, screens gone through with no round open. */
          const steps = async (held: boolean) => {
            const session = await open({ next: "correct", confirm: "yes" }, desktop)
            await until(5_000, () => drawn(session))
            const hands = await handsOn(session, false)
            const read = async () => ({
              asked: (await begun(session)) + (await gameCalls(session, "wallet.spend")) + (await gameCalls(session, "problem.ask")),
              open: await session.page.evaluate(() => window.devhost.state()?.round.open === true),
              screen: (await session.game.frame.evaluate(controlsInFrame)).map((control) => control.label.replace(/\d+/g, "#")).join("|"),
            })
            let last = await read()
            let before = last.screen
            let count = 0
            let pressing = true
            const pressed = (held ? hands.hold(key, PLAY_LIMITS.heldMs) : hands.key(key).then(() => sleep(PLAY_LIMITS.heldMs))).finally(() => {
              pressing = false
            })
            while (pressing) {
              await sleep(150)
              const now = await read()
              if (now.asked > last.asked) count += now.asked - last.asked
              else if (!now.open && !last.open && now.screen !== last.screen) {
                // Buttons may arrive one by one: a screen counts once it has held still for two looks.
                const settled = now.screen === before
                before = now.screen
                if (!settled) continue
                count++
              }
              before = now.screen
              last = now
            }
            await pressed
            problems.push(...session.errors)
            await close(session)
            return count
          }
          const tapped = await steps(false)
          const held = await steps(true)
          seen.push(`${key} tapped ${tapped}, held ${held}`)
          if (held > Math.max(1, tapped)) problems.push(`${key} held for ${PLAY_LIMITS.heldMs / 1000} s from the title did ${held} things; one press is one act (tapped, it did ${tapped})`)
        }
        record("held", { ok: problems.length === 0, detail: seen.join("; "), problems })
      })
    }

    // ─── A double tap ────────────────────────────────────────────────────────

    if (wanted.has("double-tap") && !manifest.inputs.touch) record("double-tap", { ok: true, detail: "touch not offered", problems: [] })
    else if (wanted.has("double-tap")) {
      await part(["double-tap"], async () => {
        say("tapping each control twice")
        record("double-tap", await doubleTaps({
          close,
          open: async () => {
            const session = await open({ next: "correct", confirm: "yes" }, phone, { hasTouch: true, sameChance: true })
            await until(5_000, () => drawn(session))
            return session
          },
          asked: async (session) => {
            const rounds = await begun(session)
            return { begun: rounds, asked: rounds + (await gameCalls(session, "wallet.spend")) + (await gameCalls(session, "problem.ask")) }
          },
        }))
      })
    }

    // One place for every game, for `npm run sounds` to compare.
    for (const name of ["pilot", "monkey"]) {
      const from = join(out, name, "sound.json")
      if (!existsSync(from)) continue
      copyFileSync(from, join(out, "sound.json"))
      break
    }

    // Every session's requests, from every part that ran.
    record("network", {
      ok: network.length === 0,
      detail: stopped.length > 0 ? `from the sessions that ran; stopped early: ${stopped.join("; ")}` : "",
      problems: [...new Set(network)],
    })
  } catch (error) {
    console.error("[check] the browser check stopped", error)
    blockAll(`the check stopped: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    await stand?.shut()
    built.remove()
  }
  return finish()
}

/**
 * After the monkey: whether a child can still play. A new round begun by a tap
 * says so; so does a round still open whose picture answers a tap. Null when
 * one of them came, or what is wrong.
 */
async function roundAfter(session: Session, hands: Hands, viewport: Viewport): Promise<string | null> {
  const random = seeded(99)
  await session.page.evaluate(() => window.devhost.resume())
  const begun = () => session.page.evaluate(() => window.devhost.state()?.round.begun ?? 0)
  let before = await begun()
  const end = Date.now() + PLAY_LIMITS.afterSeconds * 1000
  const middle = { x: viewport.width / 2, y: viewport.height / 2 }
  while (Date.now() < end) {
    const state = await session.page.evaluate(() => window.devhost.state())
    if (state?.over || state?.ended) {
      await session.page.evaluate(() => window.devhost.reload())
      await rejoin(session)
      before = 0
    }
    const controls = (await session.game.frame.evaluate(controlsInFrame)).filter((control) => !control.disabled && !control.covered)
    const control = controls[Math.floor(random() * controls.length)]
    const picture = async () => decodePng(await session.page.screenshot({ animations: "allow", timeout: LIMITS.screenshotMs }))
    const open = state?.round.open === true
    const was = open ? await picture() : null
    await hands.tap(control && random() < 0.75 ? control.press : middle)
    await sleep(400)
    if ((await begun()) > before) return null
    if (was && difference(was, await picture()) > 0) return null
  }
  return `a dead end: after the random play, ${PLAY_LIMITS.afterSeconds} s of taps began no round and changed nothing in an open one`
}

/** `part` when a rule passed only what this machine could judge: never shown as a pass. */
export function statusOf(result: Result): "pass" | "FAIL" | "part" {
  if (!result.ok) return "FAIL"
  return result.partial ? "part" : "pass"
}

export function formatReport(report: Report, manifest: GameManifest | null): string {
  const lines: string[] = [`arcade check: ${manifest ? `${manifest.title} (${manifest.id} ${manifest.version})` : report.game}`]
  const width = Math.max(...report.results.map((result) => result.rule.length))
  for (const result of report.results) {
    lines.push(`  ${statusOf(result)}  ${result.rule.padEnd(width)}  ${result.detail}`.trimEnd())
    for (const problem of result.problems) {
      const [head, ...rest] = problem.split("\n")
      lines.push(`          - ${head}`)
      for (const line of rest) lines.push(`            ${line}`)
    }
    if (result.partial) lines.push(`          ! ${result.partial}`)
  }
  const failed = report.results.filter((result) => !result.ok).length
  const partly = report.results.filter((result) => result.ok && result.partial)
  const passed = report.results.length - failed - partly.length
  lines.push("")
  const counts = [
    ...(failed > 0 ? [`${failed} failed`] : []),
    `${passed} passed`,
    ...(partly.length > 0 ? [`${partly.length} partly judged (${partly.map((result) => result.rule).join(", ")}: see above)`] : []),
  ]
  lines.push(failed === 0 && partly.length === 0 ? `${report.results.length} rules: all passed.` : `${report.results.length} rules: ${counts.join(", ")}.`)
  if (existsSync(report.out)) lines.push(`Screenshots and a play capture: ${report.out}`)
  return lines.join("\n")
}
