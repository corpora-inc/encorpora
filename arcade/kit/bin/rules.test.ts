import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { checkManifest, checkSource } from "./rules.ts"

const rules = (source: string, file = "x.ts") => checkSource(file, source).map((finding) => finding.rule)

test("a browser dialog is refused", () => {
  assert.deepEqual(rules('alert("hi")'), ["no-dialog"])
  assert.deepEqual(rules("window.confirm('sure?')"), ["no-dialog"])
  assert.deepEqual(rules("globalThis.prompt()"), ["no-dialog"])
  assert.deepEqual(rules("services.confirmSpend({ sku })"), [])
  assert.deepEqual(rules("host.confirm(x)"), [])
})

test("a catch that does not log is refused", () => {
  assert.deepEqual(rules("try { a() } catch { }"), ["catch-logs"])
  assert.deepEqual(rules("try { a() } catch (error) { retry() }"), ["catch-logs"])
  assert.deepEqual(rules("p.catch(() => {})"), ["catch-logs"])
  assert.deepEqual(rules('try { a() } catch (error) { console.error("a failed", error) }'), [])
  assert.deepEqual(rules("try { a() } catch (error) { throw new Error('wrapped', { cause: error }) }"), [])
  assert.deepEqual(rules('p.catch((error) => console.error("p failed", error))'), [])
  assert.deepEqual(rules("try { a() } catch (error) { if (x) { console.error(error) } }"), [])
})

test("a host's own page may read the device's insets; it is held to every other rule", () => {
  const css = "#bar { padding-top: env(safe-area-inset-top, 0px); }"
  assert.deepEqual(checkSource("page.html", css, "host"), [])
  assert.deepEqual(checkSource("page.html", css).map((finding) => finding.rule), ["safe-area-env"])
  assert.deepEqual(checkSource("page.ts", "alert(1)", "host").map((finding) => finding.rule), ["no-dialog"])
})

test("reading env(safe-area-inset-*) is refused, in code and in styles, but not in a comment", () => {
  assert.deepEqual(rules("body { padding-top: env(safe-area-inset-top); }", "a.css"), ["safe-area-env"])
  assert.deepEqual(rules('el.style.top = "env(safe-area-inset-top, 0px)"'), ["safe-area-env"])
  assert.deepEqual(rules("// never read env(safe-area-inset-top) in a frame"), [])
  assert.deepEqual(rules("/* env(safe-area-inset-top) is zero here */"), [])
  assert.deepEqual(rules("padding-top: var(--arcade-safe-top);", "a.css"), [])
})

test("a finding names its line", () => {
  const [finding] = checkSource("x.ts", "const a = 1\n\nalert(a)\n")
  assert.equal(finding?.line, 3)
})

test("a game.json the host would refuse is refused by the lint, with every reason; a directory with none is not", () => {
  const starter = join(import.meta.dirname, "..", "..", "games", "hello")
  assert.deepEqual(checkManifest(starter), [])
  assert.deepEqual(checkManifest(import.meta.dirname), [])
  const dir = mkdtempSync(join(tmpdir(), "arcade-rules-"))
  try {
    const manifest = JSON.parse(readFileSync(join(starter, "game.json"), "utf8")) as { pitch: { child: string } }
    manifest.pitch.child = "x".repeat(91)
    writeFileSync(join(dir, "game.json"), JSON.stringify(manifest))
    assert.deepEqual(checkManifest(dir).map((finding) => `${finding.rule} ${finding.message}`), ["manifest pitch.child must be one line for a child, at most 80 characters"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
