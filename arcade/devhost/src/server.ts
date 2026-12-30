// The development host's server. No dependencies: Node's own http, and Node's
// own type stripping for the page's TypeScript.
//
//   /                     the host page (panel, stage, overlays, log)
//   /src/<path>           the page's modules, from arcade/ and the pack SDK,
//                         TypeScript served as JavaScript with its types removed
//   /game.json            the game's manifest, as the page validates it
//   /game/<path>          the game's built files (dist/), under the same policy
//                         AMP serves a game with: its own directory and nothing else
//   /events               server-sent events: "reload" after the game rebuilt
//
// The game's frame is sandboxed with an opaque origin, so its module scripts
// are cross-origin requests: they need `Access-Control-Allow-Origin: *`, and
// `Cross-Origin-Resource-Policy: cross-origin` lets the page embed them.

import { type ChildProcess, spawn } from "node:child_process"
import { existsSync, type FSWatcher, readFileSync, statSync, watch } from "node:fs"
import { createServer, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import { networkInterfaces } from "node:os"
import { stripTypeScriptTypes } from "node:module"
import { extname, join, normalize, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { gamePolicy } from "../../kit/src/host.ts"
import { OFFERS_SHIM, offersShim } from "./offers.ts"

/** The repository root: every module the page loads lives under it. */
export const ROOT = resolve(fileURLToPath(new URL("../../..", import.meta.url)))
/** The only directories the page's modules may come from. */
export const MODULE_DIRS = ["arcade/kit/src", "arcade/devhost/src", "dynawalla/packs/sdk/src"] as const
const MODULE_ROOTS = MODULE_DIRS.map((dir) => join(ROOT, dir))
const PAGE = fileURLToPath(new URL("./page.html", import.meta.url))

/** A query string on a game's URL that asks for the slow-device shim. */
export const SLOW_SHIM = "__devhost/slow.js"

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".ts": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
}

export type DevhostOptions = {
  /** The game's directory: its game.json and, once built, dist/. */
  readonly gameDir: string
  /** 0 picks a free port. */
  readonly port?: number
  /** Rebuild on change (`npm run build -- --watch`) and reload the page. */
  readonly watch?: boolean
  /**
   * The address to listen on. 127.0.0.1 (the default) is this machine only;
   * 0.0.0.0 is every network this machine is on, so a phone on the same Wi-Fi
   * can open it. Nothing here is private, but anyone on that network can play.
   */
  readonly host?: string
  /** `/` is the player's page (`?play=1`); the developer's page stays at `/?play=0`. */
  readonly play?: boolean
}

export type Devhost = {
  readonly url: string
  /** Where to open it from other devices, when it listens beyond this machine. */
  readonly lanUrls: readonly string[]
  close(): Promise<void>
}

/** Whether an address keeps the page to this machine. */
export function isLoopback(address: string): boolean {
  return address === "localhost" || address === "::1" || /^127\./.test(address)
}

/** This machine's addresses on its networks, for a phone to open. */
export function lanAddresses(): string[] {
  const found: string[] = []
  for (const list of Object.values(networkInterfaces())) {
    for (const entry of list ?? []) if (entry.family === "IPv4" && !entry.internal) found.push(entry.address)
  }
  return found
}

/** `dir` inside `root`, or null when a request tries to climb out. */
function inside(root: string, path: string): string | null {
  const full = normalize(join(root, path))
  return full === root || full.startsWith(root + sep) ? full : null
}

function send(res: ServerResponse, status: number, body: string | Buffer, headers: Record<string, string> = {}): void {
  res.writeHead(status, { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers })
  res.end(body)
}

/**
 * A busy-wait after every animation frame, sized to the time the game's own
 * frame took, so the game runs as on a device `factor` times slower. Only an
 * approximation: the acceptance check throttles the CPU itself instead.
 */
function slowShim(factor: number): string {
  return `// The development host's slow-device shim: ${factor}x.
(() => {
  const factor = ${factor};
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => raf((time) => {
    const start = performance.now();
    callback(time);
    const spent = Math.max(1, performance.now() - start);
    const until = performance.now() + spent * (factor - 1);
    while (performance.now() < until) {}
  });
})();
`
}

export async function startDevhost(options: DevhostOptions): Promise<Devhost> {
  const gameDir = resolve(options.gameDir)
  const dist = join(gameDir, "dist")
  const reloaders = new Set<ServerResponse>()
  let builder: ChildProcess | null = null
  let watcher: FSWatcher | null = null

  const game = (res: ServerResponse, url: URL, origin: string) => {
    const path = decodeURIComponent(url.pathname.slice("/game/".length)) || "index.html"
    const headers = {
      "Content-Security-Policy": gamePolicy(`${origin}/game/`),
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
    }
    if (path === SLOW_SHIM) {
      const factor = Math.min(10, Math.max(1, Number(url.searchParams.get("factor")) || 1))
      send(res, 200, slowShim(factor), { ...headers, "Content-Type": TYPES[".js"] as string })
      return
    }
    if (path === OFFERS_SHIM) {
      send(res, 200, offersShim(), { ...headers, "Content-Type": TYPES[".js"] as string })
      return
    }
    const file = inside(dist, path)
    if (!file || !existsSync(file) || !statSync(file).isFile()) {
      send(res, 404, `not in the game's dist/: ${path}`, { ...headers, "Content-Type": TYPES[".txt"] as string })
      return
    }
    let body: Buffer | string = readFileSync(file)
    const slow = Number(url.searchParams.get("slow"))
    if (extname(file) === ".html") {
      // The shims must run before the game's own scripts.
      const shims = [OFFERS_SHIM, ...(slow > 1 ? [`${SLOW_SHIM}?factor=${slow}`] : [])]
      const tags = shims.map((src) => `<script src="./${src}"></script>`).join("")
      const page = body.toString("utf8")
      // A page may leave its head out, or its html: then as early as it can be.
      const bare = page.replace(/<!--[\s\S]*?-->/g, (comment) => " ".repeat(comment.length))
      const at = /<head\b[^>]*>/i.exec(bare) ?? /<html\b[^>]*>/i.exec(bare) ?? /^\s*<!doctype[^>]*>/i.exec(bare)
      const after = at ? at.index + at[0].length : 0
      body = page.slice(0, after) + tags + page.slice(after)
    }
    send(res, 200, body, { ...headers, "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" })
  }

  const module = (res: ServerResponse, url: URL) => {
    const path = decodeURIComponent(url.pathname.slice("/src/".length))
    const file = inside(ROOT, path)
    if (!file || !MODULE_ROOTS.some((root) => file.startsWith(root + sep)) || !existsSync(file)) {
      send(res, 404, `no module ${path}`, { "Content-Type": TYPES[".txt"] as string })
      return
    }
    const source = readFileSync(file, "utf8")
    try {
      const body = extname(file) === ".ts" ? stripTypeScriptTypes(source, { mode: "strip" }) : source
      send(res, 200, body, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" })
    } catch (error) {
      console.error(`[devhost] could not strip the types from ${relative(ROOT, file)}`, error)
      send(res, 500, String(error), { "Content-Type": TYPES[".txt"] as string })
    }
  }

  const server = createServer((req, res) => {
    const origin = `http://${req.headers.host ?? "localhost"}`
    let url: URL
    try {
      url = new URL(req.url ?? "/", origin)
    } catch (error) {
      // A Host header or path no URL can be made of: the request's fault, not the host's.
      console.warn(`[devhost] a malformed request was refused: ${error instanceof Error ? error.message : String(error)}`)
      send(res, 400, "bad request", { "Content-Type": TYPES[".txt"] as string })
      return
    }
    try {
      if (url.pathname === "/" || url.pathname === "/index.html") {
        if (options.play && url.search === "") {
          send(res, 302, "", { Location: "/?play=1" })
          return
        }
        send(res, 200, readFileSync(PAGE), { "Content-Type": TYPES[".html"] as string })
      } else if (url.pathname === "/game.json") {
        send(res, 200, readFileSync(join(gameDir, "game.json")), { "Content-Type": TYPES[".json"] as string })
      } else if (url.pathname.startsWith("/game/")) {
        game(res, url, origin)
      } else if (url.pathname.startsWith("/src/")) {
        module(res, url)
      } else if (url.pathname === "/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" })
        res.write(": connected\n\n")
        reloaders.add(res)
        req.on("close", () => reloaders.delete(res))
      } else if (url.pathname === "/favicon.ico") {
        send(res, 204, "")
      } else {
        send(res, 404, "not found", { "Content-Type": TYPES[".txt"] as string })
      }
    } catch (error) {
      console.error(`[devhost] ${req.method} ${url.pathname} failed`, error)
      send(res, 500, String(error), { "Content-Type": TYPES[".txt"] as string })
    }
  })

  await new Promise<void>((done, fail) => {
    server.once("error", fail)
    server.listen(options.port ?? 4400, options.host ?? "127.0.0.1", () => done())
  })
  const { port } = server.address() as AddressInfo
  const listening = options.host ?? "127.0.0.1"
  const everywhere = listening === "0.0.0.0" || listening === "::"
  const lanUrls = everywhere
    ? lanAddresses().map((address) => `http://${address}:${port}/`)
    : isLoopback(listening)
      ? []
      : [`http://${listening}:${port}/`]

  if (options.watch) {
    builder = spawn("npm", ["run", "build", "--", "--watch"], { cwd: gameDir, stdio: "inherit" })
    builder.on("error", (error) => console.error("[devhost] the watching build did not start", error))
    let pending: ReturnType<typeof setTimeout> | null = null
    const arm = () => {
      if (!existsSync(dist)) return setTimeout(arm, 500)
      watcher = watch(dist, { recursive: true }, () => {
        if (pending) clearTimeout(pending)
        pending = setTimeout(() => {
          for (const client of reloaders) client.write("event: reload\ndata: built\n\n")
        }, 250)
      })
      return null
    }
    arm()
  }

  return {
    url: `http://127.0.0.1:${port}/`,
    lanUrls,
    async close() {
      watcher?.close()
      builder?.kill()
      for (const client of reloaders) client.end()
      reloaders.clear()
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
    },
  }
}
