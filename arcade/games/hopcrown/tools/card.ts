#!/usr/bin/env node
// The catalog's picture: a real frame of the game, 960×540, in the middle of
// a long hop.
//
//     node tools/card.ts        (after npm run build)

import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { startDevhost } from "../../../devhost/src/server.ts"
import { twentieth } from "../src/career.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const { chromium } = await import(join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs"))
const host = await startDevhost({ gameDir: HERE, port: 0 })
const browser = await chromium.launch()
try {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage()
  await page.goto(`${host.url}?layout=frame&viewport=fill&remaining=900&scheme=light`)
  const connected = () => page.waitForFunction(() => (window as never as { devhost?: { state(): { connected: boolean } } }).devhost?.state().connected === true, null, { timeout: 30_000 })
  await connected()
  const save = { ...twentieth(), frogs: "leaf", ponds: "morning", crowns: "gold" }
  await page.evaluate(new Function(`return window.devhost.seedSave(${JSON.stringify(save)})`))
  await page.waitForTimeout(500)
  await connected()
  const game = page.frames().find((f: unknown) => f !== page.mainFrame())
  await game.waitForSelector(".home .play")
  // A triple hop, with frogs on both logs.
  await game.evaluate(`hopcrownTest.set("${process.argv[2] ?? "rr..r..rr...R.r......r.mm..mmMmm"}", "classic", "tumble")`)
  await page.waitForTimeout(1500)
  await game.evaluate(`hopcrownTest.pilot = "careful"`)
  for (let i = 0; i < 600 && !(await game.evaluate("hopcrownTest.state().busy")); i++) await page.waitForTimeout(30)
  await game.evaluate("hopcrownTest.pilot = null; document.querySelector('.clock').style.display = 'none'")
  await page.waitForTimeout(Number(process.argv[3] ?? 520))
  const png = (await page.screenshot()) as Buffer
  const webp = (await page.evaluate(async (b64: string) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement("canvas")
    c.width = 960
    c.height = 540
    c.getContext("2d")?.drawImage(img, 0, 0)
    return c.toDataURL("image/webp", 0.86).split(",")[1]
  }, png.toString("base64"))) as string
  writeFileSync(join(HERE, "media", "card.webp"), Buffer.from(webp, "base64"))
  writeFileSync(join(HERE, ".check", "card.png"), png)
} finally {
  await browser.close()
  await host.close()
}
