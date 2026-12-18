import assert from "node:assert/strict"
import { request } from "node:http"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { isLoopback, startDevhost } from "./server.ts"

const hello = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "games", "hello")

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
  const host = await startDevhost({ gameDir: hello, port: 0 })
  t.after(() => host.close())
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
