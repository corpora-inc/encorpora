#!/usr/bin/env node
// Every button that asks for a problem, pressed for real in the built game and
// answered every way there is; and a page closed in the middle of a dive.
//
//     node tools/play.ts          (builds first)

import { type Walk, walkGame } from "../../../parts/layout-tool/index.ts"

const ANSWERS = ["correct", "incorrect", "declined", "unavailable"] as const

/** A dive with nothing in the water, and nothing that hurts: what comes is what the script brings. */
async function dive(w: Walk): Promise<void> {
  await w.see(".hz-tapstart.hz-open .hz-btn", 60)
  await w.tap(".hz-tapstart .hz-btn")
  await w.see(".hz-hud .hz-life", 60)
  await w.rest(600)
  await w.test("const g = T.game; g.swum = true; g.dive.lesson = false; g.director = () => {}; g.invuln = 1e9")
  // What the game asks of its host, written down as it asks.
  await w.test("const play = T.game.play; const offer = play.offer; T.asked = []; play.offer = (reason) => { T.asked.push(reason); return offer(reason) }")
}
/** The press asked for one problem, and no more: a card that looks the same afterwards proves nothing. */
const askedOnce = async (w: Walk, reason: string) => (await w.read<string>("globalThis.arcadeTest.asked.join()")) === reason

/** The words on the screens that are up. */
const says = (w: Walk) => w.read<string>("[...document.querySelectorAll('.hz-modal.hz-open, .hz-moment')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\\s+/g, ' ')).join(' ')")
const mode = (w: Walk) => w.read<string>("globalThis.arcadeTest.game.mode")
/** Wait for it to be so, 12 seconds at most. */
async function until(w: Walk, so: () => Promise<boolean>): Promise<boolean> {
  for (let i = 0; i < 60; i++) {
    if (await so()) return true
    await w.rest(200)
  }
  return false
}

await walkGame({ dir: new URL("..", import.meta.url), name: "play", query: "remaining=3000&hostClock=1" }, async (w) => {
  for (const next of ANSWERS) {
    await w.seed(null)
    await dive(w)
    await w.host(`set({ next: "${next}" })`)
    // Every third choice has the sealed cache.
    for (let i = 0; i < 8 && !(await w.has(".hz-picks.hz-open .hz-seal-offer")); i++) {
      if (await w.has(".hz-picks.hz-open .hz-card")) await w.test("const g = T.game; g.wallT += 1; g.pickCard(0)")
      await w.test("T.game.levels.earned()")
      await w.rest(900)
    }
    await w.see(".hz-picks.hz-open .hz-seal-offer")
    await w.tap(".hz-seal-offer")
    const wanted = {
      correct: async () => /CACHE OPEN/.test(await says(w)),
      incorrect: async () => /STILL SEALED/.test(await says(w)),
      declined: async () => /SEALED CACHE.*OPEN/.test(await says(w)) && (await w.has(".hz-seal-offer [data-problem-mark]")),
      unavailable: async () => /OPENS AS YOU SWIM/.test(await says(w)) && !(await w.has(".hz-picks [data-problem-mark]")),
    }[next]
    w.check(`the cache, ${next}`, (await until(w, () => askedOnce(w, "chest"))) && (await until(w, wanted)), await says(w))
    if (next === "incorrect") w.check("the cache, incorrect: then the plain cards, and no cache", await until(w, async () => (await w.has(".hz-picks.hz-open .hz-card")) && !(await w.has(".hz-sealed"))), await says(w))
  }

  for (const next of ANSWERS) {
    await w.seed(null)
    await dive(w)
    await w.host(`set({ next: "${next}" })`)
    await w.test("const g = T.game; g.kills = 32; g.dive.lit.drifter = 32; g.invuln = 0; g.hurt(1e6)")
    await w.see(".hz-ended .hz-ask", 20)
    await w.rest(900)
    await w.tap(".hz-ask")
    const wanted = {
      correct: async () => (await mode(w)) === "play" && (await w.read<number>("globalThis.arcadeTest.game.kills")) >= 32,
      incorrect: async () => /32 AWAKE.*DIVE AGAIN/.test(await says(w)) && !/RISE AGAIN/.test(await says(w)),
      declined: async () => /32 AWAKE.*DIVE AGAIN.*RISE AGAIN/.test(await says(w)),
      unavailable: async () => /32 AWAKE.*DIVE AGAIN.*RISE AGAIN/.test(await says(w)),
    }[next]
    w.check(`the revive, ${next}`, (await until(w, () => askedOnce(w, "revive"))) && (await until(w, wanted)), `${await mode(w)}: ${await says(w)}`)
  }

  // Closed on the first crowd. The count is kept every three seconds, so the page
  // may lose those woken since; everyone awake four seconds before is in the save.
  await w.seed(null)
  await dive(w)
  const woken = "globalThis.arcadeTest.game.kills"
  await until(w, async () => (await w.read<number>(woken)) > 0)
  await w.rest(2000)
  const before = await w.read<number>(woken)
  await w.rest(4000)
  const awake = await w.read<number>(woken)
  await w.reload()
  await w.see(".hz-tapstart.hz-open .hz-btn", 60)
  await until(w, async () => (await w.read<number>("globalThis.arcadeTest.game.progress.slain")) > 0)
  const kept = await w.read<number>("globalThis.arcadeTest.game.progress.slain")
  w.check("a page closed in the middle of a dive keeps everyone it woke, but for the last seconds'", before > 0 && kept >= before, `${before} awake, ${awake} four seconds later, ${kept} kept`)
})
