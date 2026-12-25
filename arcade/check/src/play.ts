// The play probe: plays a game headless, by random input, by a script or not
// at all, and brings back what there was to see and hear. `bin/play.ts` is its
// command; the acceptance check's `monkey`, `sound`, `soak` and `targets`
// rules run it too.

import { appendFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import type { Config } from "../../devhost/src/config.ts"
import { VIEWPORTS, type Viewport } from "../../devhost/src/viewports.ts"
import { type Control, controlsInFrame, matchControl, smallestSide, textInFrame } from "./controls.ts"
import { type Hands, handsOn } from "./hands.ts"
import { createMonkey, type Interruption } from "./monkey.ts"
import { colours, decodePng, difference, type Image } from "./png.ts"
import type { Probe } from "./probe.ts"
import { seeded } from "./random.ts"
import type { Recorder, Taken } from "./recorder.ts"
import type { Step } from "./script.ts"
import { assemble, type SoundReport, soundReport, wav } from "./sound.ts"
import { gameFrame, type Session, sleep, type Stand, until } from "./stand.ts"
import { longestStill, type Look, type Message, type Timeline, timelineOf } from "./timeline.ts"

export const MODES = ["monkey", "idle", "script", "pilot"] as const
export type Mode = (typeof MODES)[number]

export type PlayOptions = {
  readonly stand: Stand
  /** The game's id, for the sound report. */
  readonly game: string
  readonly mode: Mode
  readonly seconds: number
  readonly seed: number
  readonly viewport: Viewport
  readonly steps?: readonly Step[]
  /** The host's dials at the start, as its page address takes them. */
  readonly params?: Readonly<Record<string, string>>
  /** Keep the sound: sound.wav and sound.json. */
  readonly record: boolean
  /** Seconds between stills. */
  readonly every: number
  readonly out: string
  readonly say?: (line: string) => void
  /** When to read the memory, in seconds; always at the end too. Left out: the start and the middle. */
  readonly memoryAt?: readonly number[]
  /** What the host does to the game now and then while a monkey plays. Left out: everything. */
  readonly interruptions?: readonly Interruption[]
  /** Before the session closes: the check asks its last questions here. */
  readonly atEnd?: (session: Session, hands: Hands) => Promise<void>
}

export type Memory = {
  /** Seconds into the run. */
  readonly at: number
  /** The JavaScript heap after a forced collection, in megabytes. */
  readonly heapMb: number
  readonly nodes: number
  readonly listeners: number
  /** Web Audio nodes alive; the recorder's own three among them. */
  readonly audioNodes: number
  readonly intervals: number
}

export type Small = { readonly label: string; readonly tag: string; readonly width: number; readonly height: number; readonly at: number; readonly viewport: string }

export type Summary = {
  readonly game: string
  readonly mode: Mode
  readonly seed: number
  readonly viewport: string
  readonly seconds: number
  readonly rounds: { readonly begun: number; readonly ended: number; readonly scores: readonly (number | null)[]; readonly playSeconds: number }
  readonly problems: number
  /** Why each problem was asked for, in order. */
  readonly asked: readonly string[]
  readonly spends: number
  readonly saves: number
  readonly errors: readonly string[]
  /** The longest play went with no pixel changed, to the nearest `every` seconds. */
  readonly longestStillSeconds: number
  readonly memory: readonly Memory[]
  /** The smallest control seen, by its hit box, and every one under 44 px. */
  readonly smallestControl: Small | null
  readonly smallControls: readonly Small[]
  readonly scrolled: readonly { readonly at: number; readonly what: string }[]
  readonly blank: readonly number[]
  /** Script steps that could not be done, or notes on the run. */
  readonly notes: readonly string[]
  readonly acts: number
  readonly sound: Omit<SoundReport, "game" | "fingerprint"> | null
}

export type Played = { readonly summary: Summary; readonly sound: SoundReport | null; readonly timeline: Timeline; readonly controls: readonly Control[]; readonly out: string }

/** A size by name or as WIDTHxHEIGHT; one the host does not know has no safe-area insets. */
export function viewportOf(width: number, height: number): Viewport {
  const known = VIEWPORTS.find((viewport) => viewport.width === width && viewport.height === height)
  return known ?? { name: "fill", width, height, insets: { top: 0, right: 0, bottom: 0, left: 0 } }
}

const sizeName = (viewport: { width: number; height: number }) => `${viewport.width}x${viewport.height}`

/** Below this many px in either direction a finger misses. */
export const TARGET_PX = 44

/** From a collection until the audio thread has let go of what it freed. */
const SETTLE_MS = 350
let saidShared = false
/** What the game's process holds, after a forced garbage collection. */
export async function readMemory(session: Session, at: number): Promise<Memory> {
  // A frame in a process of its own has a session of its own; else the page's is the game's.
  const cdp = await session.context.newCDPSession(session.game.frame).catch((error: unknown) => {
    // Playwright refuses one for a frame that shares the page's process.
    if (!saidShared) console.warn("[play] the game shares the page's process, so the host page's memory counts with it:", error instanceof Error ? error.message.split("\n")[0] : error)
    saidShared = true
    return session.context.newCDPSession(session.page)
  })
  try {
    await cdp.send("Performance.enable")
    await cdp.send("HeapProfiler.collectGarbage")
    // The audio thread lets go of finished nodes a moment after the collection:
    // read at once, a game at rest counted 445, and 113 a third of a second later.
    await sleep(SETTLE_MS)
    await cdp.send("HeapProfiler.collectGarbage")
    const { metrics } = await cdp.send("Performance.getMetrics")
    const read = (name: string) => metrics.find((metric) => metric.name === name)?.value ?? 0
    const intervals = await session.game.frame.evaluate(() => (window as unknown as { __arcadeProbe?: Probe }).__arcadeProbe?.intervals ?? 0)
    return {
      at,
      heapMb: Number((read("JSHeapUsedSize") / 1e6).toFixed(2)),
      nodes: read("Nodes"),
      listeners: read("JSEventListeners"),
      audioNodes: read("AudioHandlers"),
      intervals,
    }
  } finally {
    await cdp.detach()
  }
}

/** The host started the game again: wait for it, and find its new frame. */
export async function rejoin(session: Session): Promise<void> {
  if (!(await until(15_000, () => session.page.evaluate(() => window.devhost.state()?.connected === true)))) throw new Error("the game did not connect again within 15 s")
  session.game = gameFrame(session.page)
}

export async function play(options: PlayOptions): Promise<Played> {
  const { stand, mode, out } = options
  const say = options.say ?? (() => {})
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  const messagesFile = join(out, "messages.jsonl")
  const consoleFile = join(out, "console.jsonl")
  writeFileSync(messagesFile, "")
  writeFileSync(consoleFile, "")

  let viewport = options.viewport
  const touch = viewport.width < 1_000
  // Long enough that the clock never ends a run that did not ask for it.
  const params = { ...(mode === "pilot" ? { pilot: "1" } : {}), remaining: String(Math.max(600, Math.ceil(options.seconds) + 300)), next: "correct", confirm: "yes", balance: "3000", ...options.params }
  const session = await stand.open(params, viewport, { hasTouch: touch, record: options.record })
  const hands = await handsOn(session, touch)
  const start = Date.now()
  const elapsed = () => (Date.now() - start) / 1000
  const stamp = (at: number) => Number(((at - start) / 1000).toFixed(2))

  const messages: Message[] = []
  const takes: Taken[] = []
  const looks: Look[] = []
  const blank: number[] = []
  const notes: string[] = []
  const memory: Memory[] = []
  /** Every control seen, at each size of screen, as large as it was ever seen. */
  const small = new Map<string, Small>()
  const scrolled = new Map<string, { at: number; what: string }>()
  let acts = 0
  let logCount = 0
  let consoleCount = 0
  let lastImage: Image | null = null
  let running = true
  const note = (text: string) => {
    notes.push(`${elapsed().toFixed(1)} s: ${text}`)
    say(text)
  }

  // ─── Reading ───────────────────────────────────────────────────────────────

  /** Take what the page has kept since last time: messages, sound, scrolls, the console. */
  const collect = async () => {
    const { entries, count } = await session.page.evaluate((since) => window.devhost.logSince(since), logCount)
    logCount = count
    messages.push(...entries)
    if (entries.length > 0) appendFileSync(messagesFile, `${entries.map((entry) => JSON.stringify({ t: stamp(entry.at), from: entry.from, data: entry.data })).join("\n")}\n`)
    const fresh = session.console.slice(consoleCount)
    consoleCount += fresh.length
    if (fresh.length > 0) appendFileSync(consoleFile, `${fresh.map((entry) => JSON.stringify({ t: stamp(entry.at), type: entry.type, text: entry.text })).join("\n")}\n`)
    const read = await session.game.frame.evaluate(() => {
      const from = window as unknown as { __arcadeProbe?: Probe; __arcadeSound?: Recorder }
      return { sound: from.__arcadeSound?.take() ?? null, scrolled: from.__arcadeProbe?.scrolled ?? [] }
    })
    if (read.sound) takes.push(read.sound)
    for (const scroll of read.scrolled) scrolled.set(`${scroll.at} ${scroll.what}`, { at: stamp(scroll.at), what: scroll.what })
  }

  const listControls = async (): Promise<Control[]> => {
    const controls = await session.game.frame.evaluate(controlsInFrame)
    for (const control of controls) {
      // Cut by a list's edge, covered or greyed out: not this one's true size, or nothing to press.
      if (control.cut || control.covered || control.disabled) continue
      const seen: Small = { label: control.label || `<${control.tag}>`, tag: control.tag, width: control.hit.width, height: control.hit.height, at: Number(elapsed().toFixed(1)), viewport: sizeName(viewport) }
      const key = `${seen.viewport} ${seen.tag} ${seen.label}`
      // Its best showing counts: a card sliding over it for a moment is not its size.
      const known = small.get(key)
      if (!known || smallestSide(control) > Math.min(known.width, known.height)) small.set(key, seen)
    }
    return controls
  }

  const look = async (name?: string) => {
    const at = Date.now()
    const png = await session.page.screenshot({ animations: "allow", timeout: 15_000 })
    const file = name ? `${name}.png` : `t${stamp(at).toFixed(1).padStart(6, "0")}.png`
    writeFileSync(join(out, file), png)
    const image = decodePng(png)
    if (colours(image, 2) < 2) blank.push(stamp(at))
    looks.push({ at, changed: lastImage === null || difference(lastImage, image) > 0 })
    lastImage = image
  }

  const setDials = (dials: Partial<Config>) => session.page.evaluate((given) => window.devhost.set(given), dials)
  const resize = async (next: Viewport) => {
    viewport = next
    await session.page.setViewportSize({ width: next.width, height: next.height })
    await setDials({ viewport: next.name })
  }

  // Stills and collecting run beside the playing, on their own time.
  const watch = async () => {
    let stillAt = 0
    while (running) {
      try {
        if (elapsed() >= stillAt) {
          stillAt = Math.max(stillAt + options.every, elapsed())
          await look()
          await listControls()
        }
        await collect()
      } catch (error) {
        // A game restarted under the read: the next round finds the new frame.
        if (running) console.warn("[play] a look was missed", error instanceof Error ? error.message.split("\n")[0] : error)
      }
      await sleep(250)
    }
  }

  // ─── Playing ───────────────────────────────────────────────────────────────

  const done = () => elapsed() >= options.seconds
  const holdUntil = async (seconds: number) => {
    while (elapsed() < seconds && !done()) await sleep(Math.min(200, Math.max(1, (seconds - elapsed()) * 1000)))
  }

  const actsFile = join(out, "acts.jsonl")
  const logAct = (act: object) => {
    acts++
    appendFileSync(actsFile, `${JSON.stringify({ t: Number(elapsed().toFixed(2)), ...act })}\n`)
  }

  const monkeyPlay = async () => {
    const monkey = createMonkey(seeded(options.seed), options.interruptions)
    const answers = seeded(options.seed + 1)
    const home = viewport
    let controls: Control[] = []
    let listedAt = Number.NEGATIVE_INFINITY
    let answerAt = 0
    while (!done()) {
      const state = await session.page.evaluate(() => window.devhost.state())
      if (state?.over || state?.ended) {
        // The child quit from inside, or time ran out: the host would take over. Come back in.
        note(state.over ? "time was up; the game was started again" : `the game ended play (${state.ended}); it was started again`)
        await sleep(400)
        await collect()
        await session.page.evaluate(() => window.devhost.reload())
        await rejoin(session)
      }
      if (elapsed() >= answerAt) {
        // How the host's own problems and questions will come out for a while.
        answerAt = elapsed() + 6
        const [outcome, yes] = [answers(), answers()]
        await setDials({ next: outcome < 0.5 ? "correct" : outcome < 0.8 ? "incorrect" : "declined", confirm: yes < 0.7 ? "yes" : "no" })
      }
      if (elapsed() - listedAt > 0.5) {
        controls = await listControls()
        listedAt = elapsed()
      }
      const { act, restMs } = monkey.next(controls, viewport, elapsed())
      logAct(act)
      if (act.do === "tap") {
        await hands.tap(act.at, act.holdMs)
        if (act.on !== undefined) listedAt = Number.NEGATIVE_INFINITY
      } else if (act.do === "double-tap") {
        await hands.tap(act.at)
        await sleep(70)
        await hands.tap(act.at)
      } else if (act.do === "drag") await hands.drag(act.from, act.to, act.ms)
      else if (act.do === "key") await hands.key(act.key, act.holdMs)
      else if (act.do === "pause") {
        await session.page.evaluate(() => window.devhost.pause())
        await sleep(act.ms)
        await session.page.evaluate(() => window.devhost.resume())
      } else if (act.do === "sound-off") {
        await setDials({ sound: false })
        await sleep(act.ms)
        await setDials({ sound: options.params?.["sound"] !== "0" })
      } else if (act.do === "motion-off") {
        const was = options.params?.["reducedMotion"] === "1"
        await setDials({ reducedMotion: !was })
        await sleep(act.ms)
        await setDials({ reducedMotion: was })
      } else {
        // Turned on its side for a moment, then back.
        await resize(viewportOf(home.height, home.width))
        await sleep(act.ms + 1_000)
        await listControls()
        await resize(home)
        listedAt = Number.NEGATIVE_INFINITY
      }
      await sleep(restMs)
    }
  }

  const tapText = async (text: string, press: boolean) => {
    const found = await until(3_000, async () => {
      // The host's own dialogs lie over the game: look there first.
      const inHost = await session.page.evaluate(() => document.querySelector("#stage > .overlay") !== null)
      if (inHost) {
        const control = matchControl(await session.page.evaluate(controlsInFrame), text)
        if (control) return { x: control.press.x, y: control.press.y, label: control.label, disabled: control.disabled }
      }
      const control = matchControl(await listControls(), text)
      if (control) return { x: control.press.x, y: control.press.y, label: control.label, disabled: control.disabled }
      const words = await session.game.frame.evaluate(textInFrame, text)
      return words ? { ...words, disabled: false } : null
    }, 250)
    if (!found) {
      const seen = (await listControls()).map((control) => control.label || `<${control.tag}>`)
      return `nothing on screen says "${text}"; the controls are: ${seen.slice(0, 40).join(" | ") || "none the page can name"}`
    }
    if (found.disabled) return `"${found.label}" is greyed out`
    if (press) await hands.tap(found)
    return null
  }

  const scriptPlay = async () => {
    for (const [i, step] of (options.steps ?? []).entries()) {
      if (step.at !== undefined) await holdUntil(step.at)
      if (done()) {
        note(`the run reached ${options.seconds} s with ${(options.steps ?? []).length - i} steps left (raise --seconds)`)
        return
      }
      say(`${elapsed().toFixed(1)} s  ${step.line}`)
      logAct({ do: step.line })
      const at = (x: number, y: number) => ({ x: x * (viewport.width - 1), y: y * (viewport.height - 1) })
      let failed: string | null = null
      if (step.do === "tap") await hands.tap(at(step.x, step.y))
      else if (step.do === "double-tap") {
        await hands.tap(at(step.x, step.y))
        await sleep(70)
        await hands.tap(at(step.x, step.y))
      } else if (step.do === "press") await hands.tap(at(step.x, step.y), step.seconds * 1000)
      else if (step.do === "drag") await hands.drag(at(step.x, step.y), at(step.toX, step.toY), step.seconds * 1000)
      else if (step.do === "key") {
        failed = await hands.key(step.key, step.seconds * 1000).then(
          () => null,
          (error: unknown) => {
            console.error(`[play] the key ${step.key} was not pressed`, error)
            return `no key ${step.key}`
          },
        )
      } else if (step.do === "wait") await holdUntil(elapsed() + step.seconds)
      else if (step.do === "tapText") failed = await tapText(step.text, true)
      else if (step.do === "waitText") failed = await tapText(step.text, false)
      else if (step.do === "screenshot") await look(step.name)
      else if (step.do === "controls") writeFileSync(join(out, `${step.name}.controls.json`), `${JSON.stringify(await listControls(), null, 2)}\n`)
      else if (step.do === "resize") await resize(viewportOf(step.width, step.height))
      else if (step.do === "pause") await session.page.evaluate(() => window.devhost.pause())
      else if (step.do === "resume") await session.page.evaluate(() => window.devhost.resume())
      else if (step.do === "time-up") await session.page.evaluate(() => window.devhost.timeUp())
      else {
        // Each of these may start the game again: keep what it had to say first.
        await collect()
        if (step.do === "set") await setDials(step.dials)
        else if (step.do === "seedSave") await session.page.evaluate((text) => void window.devhost.seedSave(JSON.parse(text)), JSON.stringify(step.data))
        else await session.page.evaluate(() => window.devhost.reload())
        await rejoin(session)
      }
      if (failed) note(`step ${i + 1} (${step.line}): ${failed}`)
      await sleep(80)
    }
  }

  let controls: Control[] = []
  const watching = watch()
  try {
    // A script's length is not known until it ends: no middle.
    const moments = [...(options.memoryAt ?? (mode === "script" ? [0] : [0, options.seconds / 2]))]
    const measure = (async () => {
      while (running && moments.length > 0) {
        if (elapsed() >= (moments[0] as number)) {
          moments.shift()
          memory.push(await readMemory(session, stamp(Date.now())))
        } else await sleep(200)
      }
    })().catch((error: unknown) => console.error("[play] the memory was not read during the run", error))
    // A pilot is never touched, and a browser starts sound only after a gesture:
    // one key that means nothing to any game.
    if (mode === "pilot") await hands.key("Shift")
    if (mode === "monkey") await monkeyPlay()
    else if (mode === "script") await scriptPlay()
    else await holdUntil(options.seconds)
    running = false
    await Promise.all([watching, measure])
    if (options.atEnd) await options.atEnd(session, hands)
    controls = await listControls()
    writeFileSync(join(out, "controls.json"), `${JSON.stringify(controls, null, 2)}\n`)
    memory.push(await readMemory(session, stamp(Date.now())))
    await look()
    await collect()
  } finally {
    running = false
    await watching
    await stand.close(session)
  }

  // ─── What it came to ───────────────────────────────────────────────────────

  const end = Date.now()
  const timeline = timelineOf(messages, end)
  let sound: SoundReport | null = null
  if (options.record) {
    const recording = assemble(takes, { from: start, to: end })
    sound = soundReport(options.game, recording, timeline.audible)
    writeFileSync(join(out, "sound.wav"), wav(recording))
    writeFileSync(join(out, "sound.json"), `${JSON.stringify(sound, null, 2)}\n`)
  }
  const calls = (method: string) => messages.filter((message) => message.from === "game" && (message.data as { method?: unknown } | null)?.method === method).length
  const side = (control: Small) => Math.min(control.width, control.height)
  const bySize = [...small.values()].sort((a, b) => side(a) - side(b))
  const summary: Summary = {
    game: options.game,
    mode,
    seed: options.seed,
    viewport: sizeName(options.viewport),
    seconds: Number(((end - start) / 1000).toFixed(1)),
    rounds: {
      begun: timeline.rounds.length,
      ended: timeline.rounds.filter((round) => round.endedAt !== null).length,
      scores: timeline.rounds.filter((round) => round.endedAt !== null).map((round) => round.score),
      playSeconds: Number((timeline.play.reduce((sum, span) => sum + span.to - span.from, 0) / 1000).toFixed(1)),
    },
    problems: calls("problem.ask"),
    asked: messages.flatMap((message) => {
      const { method, params } = (message.data ?? {}) as { method?: unknown; params?: { reason?: unknown } }
      return message.from === "game" && method === "problem.ask" ? [String(params?.reason)] : []
    }),
    spends: calls("wallet.spend"),
    saves: calls("save.store"),
    errors: [...new Set(session.errors)],
    longestStillSeconds: Number((longestStill(looks, timeline.play) / 1000).toFixed(1)),
    memory,
    smallestControl: bySize[0] ?? null,
    smallControls: bySize.filter((control) => side(control) < TARGET_PX - 1),
    scrolled: [...scrolled.values()],
    blank,
    notes,
    acts,
    sound: sound ? (({ game: _game, fingerprint: _print, ...rest }) => rest)(sound) : null,
  }
  writeFileSync(join(out, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`)
  return { summary, sound, timeline, controls, out }
}

/** The summary as a person reads it. */
export function formatSummary(summary: Summary): string {
  const { rounds, sound, smallestControl: least, memory } = summary
  const list = (items: readonly string[], most = 5) => [...items.slice(0, most).map((item) => `    - ${item}`), ...(items.length > most ? [`    … and ${items.length - most} more`] : [])]
  const heap = memory.map((reading) => `${reading.heapMb} MB at ${reading.at.toFixed(0)} s`).join(", ")
  return [
    `${summary.game}: ${summary.mode}, seed ${summary.seed}, ${summary.viewport}, ${summary.seconds} s, ${summary.acts} acts`,
    `  rounds      ${rounds.begun} begun, ${rounds.ended} ended, ${rounds.playSeconds} s of play; scores ${rounds.scores.map((score) => score ?? "none").join(", ") || "none"}`,
    `  asked       ${summary.problems} problems, ${summary.spends} spends, ${summary.saves} saves`,
    `  errors      ${summary.errors.length}`,
    ...list(summary.errors),
    `  picture     ${summary.blank.length === 0 ? "never blank" : `blank at ${summary.blank.slice(0, 5).join(", ")} s`}; ${summary.scrolled.length === 0 ? "never scrolled" : "scrolled:"}`,
    ...list(summary.scrolled.map((scroll) => `${scroll.at} s: ${scroll.what}`)),
    `              longest with nothing moving in play: ${summary.longestStillSeconds} s`,
    `  controls    ${least ? `smallest "${least.label}", ${least.width}×${least.height} px at ${least.viewport}` : "none the page can name (drawn on a canvas)"}; ${summary.smallControls.length} under ${TARGET_PX} px`,
    `  memory      ${heap}`,
    sound
      ? `  sound       ${sound.lufs === null ? "nothing heard" : `${sound.lufs} LUFS`}, peak ${sound.peakDb} dB, ${sound.clippedSamples} clipped samples, silent ${(sound.silentShare * 100).toFixed(0)}% of ${sound.playSeconds} s of play`
      : "  sound       not recorded",
    ...(summary.notes.length > 0 ? ["  notes", ...list(summary.notes, 20)] : []),
  ].join("\n")
}
