import assert from "node:assert/strict"
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { request } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { OFFERS_SHIM, SAYS_PROBLEM } from "./offers.ts"
import { isLoopback, startDevhost } from "./server.ts"

const hello = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "games", "hello")

/** A game directory of this test's own: the sample game's manifest and one
 * built file. The sample's own `dist/` exists only after its build, and this
 * suite runs before any game is built. */
const builtGame = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "devhost-game-"))
  copyFileSync(join(hello, "game.json"), join(dir, "game.json"))
  mkdirSync(join(dir, "dist"))
  writeFileSync(join(dir, "dist", "index.html"), "<!doctype html><head><title>game</title></head>")
  return dir
}

/** A raw request, so the Host header can be one no browser would send. */
const get = (port: number, host: string, path = "/") =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, headers: { host }, setHost: false }, (res) => {
      let body = ""
      res.on("data", (chunk) => (body += chunk))
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }))
    })
    req.on("error", reject)
    req.end()
  })

test("a malformed request is answered 400, and the host keeps serving", async (t) => {
  const gameDir = builtGame()
  const host = await startDevhost({ gameDir, port: 0 })
  t.after(async () => {
    await host.close()
    rmSync(gameDir, { recursive: true, force: true })
  })
  const port = Number(new URL(host.url).port)
  const bad = await get(port, "exa mple:%%")
  assert.equal(bad.status, 400)
  for (const path of ["/", "/game.json", "/game/index.html"]) {
    assert.equal((await get(port, `127.0.0.1:${port}`, path)).status, 200, path)
  }
})

test("only a loopback address keeps the page to this machine", () => {
  for (const address of ["127.0.0.1", "localhost", "::1", "127.0.0.2"]) assert.equal(isLoopback(address), true, address)
  for (const address of ["0.0.0.0", "::", "192.0.2.10"]) assert.equal(isLoopback(address), false, address)
})

test("the watch on offers runs before the game's own code, and what it asks for reads as plain words", async (t) => {
  const gameDir = builtGame()
  const host = await startDevhost({ gameDir, port: 0 })
  t.after(async () => {
    await host.close()
    rmSync(gameDir, { recursive: true, force: true })
  })
  const port = Number(new URL(host.url).port)
  const page = await get(port, `127.0.0.1:${port}`, "/game/index.html")
  assert.match(page.body, new RegExp(`^<!doctype html><head><script src="./${OFFERS_SHIM}"></script><title>`))
  // However the page is written.
  for (const [html, before] of [['<!doctype html><html lang="en"><head lang="en"><title>x</title>', '<head lang="en">'], ["<!doctype html><title>x</title>", "<!doctype html>"], ["<!-- no <head> yet --><head><title>x</title>", "--><head>"], ["<p>x</p>", ""]]) {
    writeFileSync(join(gameDir, "dist", "index.html"), html as string)
    const { body } = await get(port, `127.0.0.1:${port}`, "/game/index.html")
    assert.ok(body.includes(`${before}<script src="./${OFFERS_SHIM}"></script>`), body)
  }
  const shim = await get(port, `127.0.0.1:${port}`, `/game/${OFFERS_SHIM}`)
  assert.equal(shim.status, 200)
  assert.doesNotThrow(() => new Function(shim.body))
  for (const name of ["Open the basket: solve a problem", "Solve one problem to go on"]) assert.match(name, SAYS_PROBLEM)
  for (const name of ["Open the crate", "RISE AGAIN", "No problem!", "Solve one to keep running"]) assert.doesNotMatch(name, SAYS_PROBLEM)
})
