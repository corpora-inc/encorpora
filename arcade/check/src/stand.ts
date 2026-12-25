// The stand a game is played on: built, copied aside, served by the
// development host and opened in headless Chromium. The acceptance check
// (`check.ts`) and the play probe (`play.ts`) both stand games up this way, so
// what one sees the other would.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { type Browser, type BrowserContext, chromium, type Frame, type Page } from "playwright"

// For window.devhost's type: the page declares it.
import type {} from "../../devhost/src/page.ts"
import { startDevhost } from "../../devhost/src/server.ts"
import type { Viewport } from "../../devhost/src/viewports.ts"
import { isFile } from "./files.ts"
import { type Probe, PROBE_SCRIPT } from "./probe.ts"
import { RECORDER_SCRIPT } from "./recorder.ts"

const CHECK_DIR = fileURLToPath(new URL("..", import.meta.url))
const VITE = join(CHECK_DIR, "node_modules", "vite", "bin", "vite.js")

export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

export async function until<T>(ms: number, read: () => Promise<T | null | undefined | false>, every = 100): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const value = await read()
    if (value) return value
    if (Date.now() >= end) return null
    await sleep(every)
  }
}

export type GameFrame = {
  frame: Frame
  probe: () => Promise<{ violations: string[]; rtc: number; sounding: number }>
  /** Draw calls the game has made so far. */
  draws: () => Promise<number>
}

export type ConsoleEntry = { readonly at: number; readonly type: "error" | "warning" | "uncaught"; readonly text: string }

export type Session = {
  context: BrowserContext
  page: Page
  game: GameFrame
  /** Errors the game threw or logged. */
  errors: string[]
  /** The same and its warnings, with when. */
  console: ConsoleEntry[]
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

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM is a process of someone else's: alive.
    if ((error as { code?: string }).code === "EPERM") return true
    console.warn(`[check] the build lock's holder (${pid}) is gone; taking the lock`)
    return false
  }
}

/** One build of a game at a time on this machine: two would empty each other's dist/. */
async function lockBuild(gameDir: string): Promise<() => void> {
  const lock = join(tmpdir(), `arcade-build-${createHash("sha256").update(gameDir).digest("hex").slice(0, 16)}`)
  const end = Date.now() + 180_000
  for (;;) {
    try {
      mkdirSync(lock)
      writeFileSync(join(lock, "pid"), String(process.pid))
      return () => rmSync(lock, { recursive: true, force: true })
    } catch (error) {
      if ((error as { code?: string }).code !== "EEXIST") throw error
      const pid = isFile(join(lock, "pid")) ? Number(readFileSync(join(lock, "pid"), "utf8")) : 0
      if ((pid > 0 && !alive(pid)) || Date.now() > end) rmSync(lock, { recursive: true, force: true })
      else {
        console.warn(`[check] another build of this game is running${pid ? ` (process ${pid})` : ""}; waiting`)
        await sleep(1_000)
      }
    }
  }
}

export type Built = {
  /** A copy of the built game: game.json and dist/. A build made later cannot change what is being played. */
  readonly dir: string
  readonly dist: string
  readonly problems: readonly string[]
  remove(): void
}

/** Build the game and set the result aside in a directory of its own. */
export async function buildAside(gameDir: string): Promise<Built> {
  const game = resolve(gameDir)
  const unlock = await lockBuild(game)
  try {
    const problems = build(game)
    const dir = mkdtempSync(join(tmpdir(), "arcade-play-"))
    if (problems.length === 0) {
      cpSync(join(game, "dist"), join(dir, "dist"), { recursive: true })
      cpSync(join(game, "game.json"), join(dir, "game.json"))
    }
    return { dir, dist: join(dir, "dist"), problems, remove: () => rmSync(dir, { recursive: true, force: true }) }
  } finally {
    unlock()
  }
}

export type OpenOptions = {
  hasTouch?: boolean
  /** Where to record a video of the session. */
  videoDir?: string
  /** Record everything the game sends to its audio destination (`recorder.ts`). */
  record?: boolean
  /** The game's `Math.random` gives the same numbers in every session. */
  sameChance?: boolean
}

export type Stand = {
  readonly browser: Browser
  /** Off-directory requests and policy violations, from every session. */
  readonly network: string[]
  /** The contexts opened and not closed yet. */
  readonly contexts: Set<BrowserContext>
  /** The game, connected, in a window the size of `viewport`. `params` are the host's dials. */
  open(params: Record<string, string>, viewport: Viewport, extra?: OpenOptions): Promise<Session>
  /** Read the session's probe into `network`, then close it. */
  close(session: Session): Promise<void>
  shut(): Promise<void>
}

/** The game's own frame: found again after the host restarts the game. */
export function gameFrame(page: Page): GameFrame {
  const frame = page.frames().find((candidate) => new URL(candidate.url() || "about:blank").pathname.startsWith("/game/"))
  if (!frame) throw new Error("the game's frame is missing")
  return {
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
    draws: () => frame.evaluate(() => (window as unknown as { __arcadeProbe?: Probe }).__arcadeProbe?.draws ?? 0),
  }
}

/** A development host for a built game (`buildAside`) and a browser. */
export async function startStand(dir: string): Promise<Stand> {
  const host = await startDevhost({ gameDir: dir, port: 0 })
  const origin = new URL(host.url).origin
  const network: string[] = []
  const contexts = new Set<BrowserContext>()
  const browser = await chromium.launch({ args: ["--autoplay-policy=user-gesture-required"] }).catch(async (error: unknown) => {
    console.error("[check] the browser did not start", error)
    await host.close()
    throw error
  })

  return {
    browser,
    network,
    contexts,
    async open(params, viewport, extra = {}) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        ...(extra.hasTouch ? { hasTouch: true } : {}),
        ...(extra.videoDir ? { recordVideo: { dir: extra.videoDir, size: { width: viewport.width, height: viewport.height } } } : {}),
      })
      contexts.add(context)
      await context.addInitScript({ content: PROBE_SCRIPT })
      if (extra.record) await context.addInitScript({ content: RECORDER_SCRIPT })
      if (extra.sameChance) {
        await context.addInitScript(() => {
          let state = 1
          Math.random = () => {
            state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
            return state / 4_294_967_296
          }
        })
      }
      const page = await context.newPage()
      const errors: string[] = []
      const entries: ConsoleEntry[] = []
      const fetched: { path: string; at: number }[] = []
      const startedAt = Date.now()
      const inGame = (url: string) => url.startsWith(`${origin}/game/`)
      page.on("pageerror", (error) => {
        errors.push(`the game threw: ${error.message}`)
        entries.push({ at: Date.now(), type: "uncaught", text: error.stack ?? error.message })
      })
      page.on("console", (message) => {
        const type = message.type()
        if ((type !== "error" && type !== "warning") || !inGame(message.location().url)) return
        entries.push({ at: Date.now(), type, text: message.text().slice(0, 2_000) })
        if (type === "error") errors.push(`the game logged an error: ${message.text().slice(0, 300)}`)
      })
      page.on("request", (request) => {
        const frame = request.frame()
        const fromGame = frame !== page.mainFrame() || inGame(request.url())
        if (!fromGame) return
        const url = request.url()
        // The host's own shims are no part of the game.
        if (inGame(url) && new URL(url).pathname.startsWith("/game/__devhost/")) return
        if (inGame(url)) fetched.push({ path: new URL(url).pathname.slice("/game/".length) || "index.html", at: Date.now() })
        else if (!url.startsWith("data:") && !url.startsWith("blob:")) network.push(`the game requested ${url}`)
      })
      const query = new URLSearchParams({ layout: "frame", viewport: viewport.name, ...params })
      await page.goto(`${host.url}?${query}`)
      const connected = await until(15_000, () => page.evaluate(() => window.devhost?.state()?.connected === true))
      if (!connected) throw new Error("the game did not connect to the host within 15 s")
      return { context, page, game: gameFrame(page), errors, console: entries, fetched, startedAt }
    },
    async close(session) {
      const probe = await session.game.probe().catch((error: unknown) => {
        console.error("[check] could not read the probe", error)
        return null
      })
      if (probe) {
        for (const violation of probe.violations) network.push(`the frame's policy blocked: ${violation}`)
        if (probe.rtc > 0) network.push("the game opened a peer connection (RTCPeerConnection)")
      }
      await session.context.close()
      contexts.delete(session.context)
    },
    async shut() {
      await browser.close()
      await host.close()
    },
  }
}
