// The hands that play: touches, a mouse and keys, sent to the page as a
// browser gets them from a person. A touch goes through the DevTools protocol,
// since Playwright's own touch can only tap.

import type { CDPSession } from "playwright"

import { type Session, sleep } from "./stand.ts"

export type Point = { readonly x: number; readonly y: number }

export type Hands = {
  tap(at: Point, holdMs?: number): Promise<void>
  drag(from: Point, to: Point, ms: number): Promise<void>
  key(name: string, holdMs?: number): Promise<void>
  /** Hold a key as a hand resting on it does: down once, then repeating, as a keyboard repeats. */
  hold(name: string, ms: number): Promise<void>
}

export async function handsOn(session: Session, touch: boolean): Promise<Hands> {
  const { page } = session
  const cdp: CDPSession | null = touch ? await session.context.newCDPSession(page) : null
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: Point) => cdp?.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] })
  return {
    async tap(at, holdMs = 40) {
      if (!cdp) {
        await page.mouse.move(at.x, at.y)
        await page.mouse.down()
        await sleep(holdMs)
        await page.mouse.up()
        return
      }
      await send("touchStart", at)
      await sleep(holdMs)
      await send("touchEnd")
    },
    async drag(from, to, ms) {
      const steps = Math.max(2, Math.round(ms / 16))
      const along = (i: number) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps })
      if (cdp) await send("touchStart", from)
      else {
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
      }
      const start = Date.now()
      for (let i = 1; i <= steps; i++) {
        const at = along(i)
        if (cdp) await send("touchMove", at)
        else await page.mouse.move(at.x, at.y)
        // Keep to the drag's own time: the calls themselves take some of it.
        const ahead = start + (ms * i) / steps - Date.now()
        if (ahead > 1) await sleep(ahead)
      }
      if (cdp) await send("touchEnd")
      else await page.mouse.up()
    },
    async key(name, holdMs = 60) {
      await page.keyboard.down(name)
      await sleep(holdMs)
      await page.keyboard.up(name)
    },
    async hold(name, ms) {
      const end = Date.now() + ms
      await page.keyboard.down(name)
      await sleep(400)
      while (Date.now() < end) {
        // Down again with no up between is a repeat.
        await page.keyboard.down(name)
        await sleep(33)
      }
      await page.keyboard.up(name)
    },
  }
}
