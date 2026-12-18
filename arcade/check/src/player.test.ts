// The development host's player's page (`?play=1`), in a real browser at a
// phone's size and a laptop's. It lives here, beside the check, because this
// package holds the arcade's Playwright.

import assert from "node:assert/strict"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { fileURLToPath } from "node:url"

import { type Browser, chromium, type Page } from "playwright"

import { type Devhost, startDevhost } from "../../devhost/src/server.ts"
import { build } from "./check.ts"

const hello = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "games", "hello")
const BAR = 44

let host: Devhost
let browser: Browser

before(async () => {
  assert.deepEqual(build(hello), [])
  host = await startDevhost({ gameDir: hello, port: 0 })
  browser = await chromium.launch()
})

after(async () => {
  await browser?.close()
  await host?.close()
})

type Devhosted = {
  devhost: {
    connected(): Promise<void>
    state(): { connected: boolean; paused: string[]; over: boolean; balance: number | null; problems: { available: boolean } }
    config(): { sound: boolean; balance: number; remaining: number; metered: boolean; saves: boolean; next: string }
    save(): unknown
    seedSave(data: unknown): number
  }
}

async function openPlayer(width: number, height: number): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on("pageerror", (error) => assert.fail(`the page threw: ${error.message}`))
  await page.goto(`${host.url}?play=1`)
  await page.waitForFunction(() => (window as unknown as Devhosted).devhost?.state()?.connected === true, null, { timeout: 10_000 })
  return page
}

const rect = (page: Page, selector: string) =>
  page.$eval(selector, (el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height, shown: getComputedStyle(el).display !== "none" }
  })

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const) {
  test(`at ${width}x${height}: only the game, under the host's bar, with a child's defaults`, { timeout: 60_000 }, async () => {
    const page = await openPlayer(width, height)
    assert.equal((await rect(page, "#panel")).shown, false)
    assert.equal((await rect(page, "#log")).shown, false)
    assert.deepEqual(await rect(page, "#bar"), { x: 0, y: 0, width, height: BAR, shown: true })
    const frame = await rect(page, "#stage > iframe")
    assert.deepEqual(frame, { x: 0, y: BAR, width, height: height - BAR, shown: true })

    const state = await page.evaluate(() => {
      const { devhost } = window as unknown as Devhosted
      return { config: devhost.config(), state: devhost.state() }
    })
    assert.equal(state.config.metered, true)
    assert.equal(state.config.remaining, 600)
    assert.equal(state.config.balance, 3000)
    assert.equal(state.config.saves, true)
    assert.equal(state.config.next, "ask")
    assert.equal(state.state.problems.available, true)
    assert.match((await page.textContent("#bar .time")) ?? "", /^(10:00|9:5\d) left$/)

    // Every control on one line, inside the window.
    for (const name of ["Pause", "Sound on", "Close"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox()
      assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= BAR, `${name} at ${JSON.stringify(box)}`)
    }
    await page.screenshot({ path: join(hello, ".check", `player-${width}x${height}.png`) })
    await page.close()
  })
}

test("pause and sound are the bar's, and reach the game", { timeout: 60_000 }, async () => {
  const page = await openPlayer(390, 844)
  const devhost = () => page.evaluate(() => {
    const { devhost } = window as unknown as Devhosted
    return { paused: devhost.state().paused, sound: devhost.config().sound }
  })
  await page.getByRole("button", { name: "Pause", exact: true }).click()
  assert.deepEqual((await devhost()).paused, ["host"])
  await page.getByRole("button", { name: "Resume", exact: true }).click()
  assert.deepEqual((await devhost()).paused, [])
  await page.getByRole("button", { name: "Sound on", exact: true }).click()
  assert.equal((await devhost()).sound, false)
  await page.getByRole("button", { name: "Sound off", exact: true }).waitFor()
  await page.close()
})

test("close ends the visit with a played card, and play again starts a new one", { timeout: 60_000 }, async () => {
  const page = await openPlayer(1280, 800)
  await page.getByRole("button", { name: "Close", exact: true }).click()
  await page.getByText("Played", { exact: true }).waitFor()
  assert.equal(await page.$("#stage > iframe"), null)
  assert.equal(await page.textContent("#bar .time"), "")
  assert.equal(await page.getByRole("button", { name: "Pause", exact: true }).isVisible(), false)
  assert.equal(await page.getByRole("button", { name: "Close", exact: true }).isVisible(), false)
  await page.getByRole("button", { name: "Play again", exact: true }).click()
  await page.waitForFunction(() => (window as unknown as Devhosted).devhost.state()?.connected === true, null, { timeout: 10_000 })
  assert.notEqual(await page.$("#stage > iframe"), null)
  assert.equal(await page.getByRole("button", { name: "Close", exact: true }).isVisible(), true)
  assert.match((await page.textContent("#bar .time")) ?? "", /^(10:00|9:5\d) left$/)
  await page.close()
})

test("the save is kept in the page's own storage, so progress survives a reload", { timeout: 60_000 }, async () => {
  const page = await openPlayer(390, 844)
  await page.evaluate(() => (window as unknown as Devhosted).devhost.seedSave({ best: 7, rounds: 1 }))
  await page.reload()
  await page.waitForFunction(() => (window as unknown as Devhosted).devhost?.state()?.connected === true, null, { timeout: 10_000 })
  const kept = await page.evaluate(() => (window as unknown as Devhosted).devhost.save())
  assert.deepEqual((kept as { data: unknown }).data, { best: 7, rounds: 1 })
  await page.close()
})

test("the device's insets, less the top the bar stands in, reach the game as its safe area", { timeout: 60_000 }, async () => {
  const page = await openPlayer(390, 844)
  // Headless Chromium has no notch: stand one in on the probe the host reads.
  await page.addStyleTag({ content: "#inset-probe { padding: 47px 0 34px 0 !important; }" })
  await page.setViewportSize({ width: 390, height: 843 })
  const game = page.frames().find((frame) => frame.url().includes("/game/"))
  assert.ok(game, "no game frame")
  await game.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue("--arcade-safe-bottom").trim() === "34px", null, {
    timeout: 5_000,
  })
  const top = await game.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--arcade-safe-top").trim())
  assert.equal(top, "0px")
  await page.close()
})
