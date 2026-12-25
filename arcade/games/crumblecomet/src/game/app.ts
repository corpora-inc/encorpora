// Crumblecomet: the screens, and the parts wired together.
//
// Title (Play, Pictures, Looks) → a wall → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Held, listen, meaning } from "../../../../parts/input/index.ts"
import { FixedStep, Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Fresh } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { badge, cardActions, cardSaid, cardTitle, clockText, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, pager, playButton, playRooms, points, resultCard, Shell, syncOffer, tabs, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { PICTURES, SKIES, type Sky, TURNS } from "../core/bakes.ts"
import { CHILDREN, Follower } from "../core/players.ts"
import { CLOUD_Y, HZ, type Round, type Told, W } from "../core/round.ts"
import { HAND, isSecret, nextWall, picOpen, picsDone, skyOpen, titleWall, type Wall, wallOf } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { BIRD_ROOM, drawArrows, drawBaker, drawBasket, drawBird, drawBlock, drawComet, drawFetched, drawHeart, drawMark, drawSprinkle, drawWall, INK, type Mark } from "./art.ts"
import { type Baked, type Cleared, type OvenAnswer, Seam, type Shelf } from "./seam.ts"
import { Sound } from "./sound.ts"
import { Table } from "./table.ts"
import { COLD, LINES, linesFor } from "./words.ts"

type Screen = "home" | "book" | "looks" | "play" | "result" | "moment" | "end"
const SHELVES: readonly { readonly id: Shelf; readonly name: string; readonly art: Mark }[] = [
  { id: "cloud", name: "Hats", art: "hat" },
  { id: "comet", name: "Comets", art: "comet" },
  { id: "bird", name: "Birds", art: "bird" },
]
/** The hat's pace on the keys, units a second: a tap is a nudge, and a held key is soon quick. */
const KEY_PACE = { from: 55, to: 150, over: 0.22 } as const

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "A baker with a cloud for a hat, a comet, and a wall of biscuits in the sky", first: "home", pages: ["book", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("crumblecomet needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const calm = () => arcade.settings.reducedMotion
  const mark = (name: Mark, size = 24, color = INK) => icon(size, (c, s) => drawMark(c, name, s, color))
  const buns = (n: number, size: number) => h("span", { class: "buns", label: `${n} of 3 buns`, attrs: { role: "img" } }, ...[0, 1, 2].map((i) => mark(i < n ? "bun" : "bun-off", size)))
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const seedNow = () => Math.floor(Math.random() * 2 ** 31)
  const said = new Fresh(20)
  /** For tools/layout.ts: a card says its longest line, not whichever comes up. */
  let longest = false
  const line = (lines: readonly string[], all: readonly string[]) => (longest ? all.reduce((a, b) => (b.length > a.length ? b : a)) : said.from(lines))

  // ─── The play ──────────────────────────────────────────────────────────────

  const table = new Table()
  const steps = new FixedStep(HZ, 12)
  const held = new Held()
  let wall: Wall | null = null
  let round: Round | null = null
  /** The baker by herself, on the title. */
  let demo: { round: Round; hand: Follower } | null = null
  /** The next made wall is chosen by this, on the title and by Play. */
  let demoSeed = Math.floor(Math.random() * 2 ** 31)
  let sky = 0
  let moved = false
  let blocks = 0
  let kept = { hits: "", at: 0 }

  const demoAgain = () => {
    // The wall that Play leads to, as it stands: only a secret stays one.
    const seed = demoSeed
    sky = nextWall(seam.save, seed).sky
    demo = { round: seam.glance(titleWall(seam.save, seed)), hand: new Follower(CHILDREN.careful, seedNow()) }
    table.reset()
  }
  const pan = (x: number) => (x / W - 0.5) * 0.7
  /** What happened in a step: seen, and in play heard, at once. */
  function tell(e: Told, loud: boolean): void {
    table.tell(e)
    if (!loud || !round) return
    switch (e.t) {
      case "break":
        sound.crumble(e.chain, pan(e.block.x), e.block.kind === "p" || e.block.kind === "k" || e.block.kind === "O")
        break
      case "crack":
        sound.crack(pan(e.block.x))
        break
      case "ting":
        sound.ting(pan(e.block.x))
        break
      case "slide":
        sound.slide(pan(e.block.x))
        break
      case "loose":
        sound.loose(e.of, pan(e.block.x))
        break
      case "bite":
        if (e.gold) sound.gold(round.gold)
        else sound.bite()
        break
      case "wish":
        sound.wish()
        break
      case "spoiled":
        sound.spoiled(pan(e.x))
        break
      case "met":
        sound.met(pan(e.x))
        break
      case "full":
        sound.full()
        break
      case "toss":
        sound.toss(e.of)
        break
      case "cloud":
        sound.hat(e.at)
        if (round.hits !== kept.hits && round.time - kept.at > 2.5) keep()
        break
      case "throw":
        sound.throw()
        break
      case "wall":
        sound.wall(pan(e.x))
        break
      case "puff":
        sound.puff()
        break
      case "caught":
        sound.taste()
        break
      case "fell":
        sound.fell(e.twin)
        if (!e.twin) keep()
        break
      case "back":
      case "peck":
      case "lift":
        sound.wing()
        break
      case "won":
        win()
        break
      case "clear":
        if (last?.how === "clear") last = { how: "clear", won: seam.landed(last.won, round) }
        reveal()
        break
      case "cold":
        finish()
        break
      case "missed":
        sound.missed(pan(e.x))
        break
    }
    refreshHud()
  }
  /** As it stands, kept: closing the page or time running out loses no crumb of it. */
  function keep(): void {
    if (!wall || !round || round.over || round.won) return
    kept = { hits: round.hits, at: round.time }
    seam.keep(wall, round)
  }
  let keyed = 0
  /** In the rules' own steps, so that it is as quick on every screen. */
  function byKeys(r: Round, step: number): void {
    const { x } = held.steer
    if (x !== 0) {
      keyed += step
      const pace = KEY_PACE.from + (KEY_PACE.to - KEY_PACE.from) * Math.min(1, keyed / KEY_PACE.over)
      r.nudge(x * pace * step)
    } else if (keyed > 0) {
      keyed = 0
      r.nudge(0)
    }
  }
  const advance = (r: Round, dt: number, loud: boolean) => {
    steps.run(dt, (step) => {
      if (loud) byKeys(r, step)
      r.step()
      for (const e of r.told.splice(0)) tell(e, loud)
    })
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  /** The hand is up: nobody has steered yet, or nobody is there. */
  const teaching = () => (!moved && !seam.seen(HAND)) || (round?.waiting ?? false)
  let glides = 0
  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    const wear = { cloud: seam.rack.wearing("cloud"), comet: seam.rack.wearing("comet"), bird: seam.rack.wearing("bird") }
    const on = shell.name === "home" ? (demo?.round ?? null) : round
    table.draw(g, sky, on, wear, { hand: shell.name === "play" && teaching(), aim: shell.name === "play" && (sky === 0 || seam.save.ease >= 2) })
  }
  const resize = () => {
    const { w, h: hh, inset } = shell.size(governor.scale(window.devicePixelRatio))
    const home = shell.name === "home"
    const rooms = (home ? titleRooms : playRooms)(w, hh, inset)
    table.place(rooms.area, w, hh)
    shell.place(rooms)
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: true, onPixels: resize, onEffects: (share) => {
    table.bits.budget = share
  } })
  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  let pilot: Follower | null = null
  const piloted = Boolean(arcade.settings.pilot)

  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    update: (dt) => {
      table.calm = calm()
      if (shell.name === "home") {
        if (!demo) demoAgain()
        if (demo) {
          // A calm device shows her waiting.
          if (!calm()) {
            demo.hand.update(demo.round, Math.min(dt, 0.05))
            advance(demo.round, dt, false)
          }
          if (demo.round.over && !waits.has("demo")) waits.after(2, demoAgain, "demo")
        }
      } else if (round && shell.name === "play" && !round.over) {
        pilot?.update(round, dt)
        // To and fro, and the hand with her, until a hand is there. A calm device shows them still.
        if (!pilot && teaching() && !round.won && !calm()) {
          glides += dt
          round.glide(W / 2 + Math.sin(glides * 1.7) * 13)
        }
        advance(round, dt, true)
        const low = Math.max(0, ...round.comets.map((c) => (c.how === "fly" && c.vy > 0 && c.y > 70 && Math.abs(c.x - (round?.cloud ?? 0)) > (round?.half ?? 0) ? (c.y - 70) / 40 : 0)))
        sound.feel(1 - round.left / Math.max(1, blocks), Math.min(1, low))
      }
      table.update(dt, shell.name === "home" ? (demo?.round ?? null) : round)
    },
    draw,
  })
  // ─── The title ─────────────────────────────────────────────────────────────

  function showHome(): void {
    waits.cancel()
    round = null
    wall = null
    held.clear()
    demoSeed = seedNow()
    demoAgain()
    const next = nextWall(seam.save, demoSeed)
    const waiting = seam.save.left.length > 0
    const done = picsDone(seam.save)
    shell.show(
      "home",
      wordmark("Crumblecomet"),
      homeFoot(playButton(shell, { art: mark("play", 26), text: "Play", sub: waiting ? `${titleOf(next)}, half crumbled` : titleOf(next), on: playNext }), [
        tile(shell, { id: "book", art: mark("book", 34), name: "Pictures", sub: done > 0 ? `${done} of ${PICTURES.length}` : null, on: () => seam.whenLoaded(() => showBook(pageOf(nextWall(seam.save, 7)))) }),
        tile(shell, { id: "looks", art: mark("hat", 34), name: "Looks", on: () => seam.whenLoaded(() => showLooks("cloud")) }),
      ]),
    )
    sound.to("title")
    resize()
    if (piloted) waits.after(1.5, playNext, "pilot")
  }

  // ─── A wall ────────────────────────────────────────────────────────────────

  /** What a cutter is, nobody says until the dough is gone. */
  const titleOf = (w: Wall) => (isSecret(seam.save, w) ? "What is it?" : w.name)
  const crumbs = h("span", { class: "count" })
  const birds = h("span", { class: "count" })
  const gold = h("span", { class: "count" })
  const goldTally = h("span", { class: "tally gold", attrs: { role: "img" } }, mark("basket", 21), gold)
  /** From the title, before the save has come: the wall is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(seam.next(shell.name === "home" ? demoSeed : seedNow())))
  const start = (next: Wall) => seam.startRound(() => {
    waits.cancel()
    seam.dropOffer()
    held.clear()
    steps.clear()
    wall = next
    round = seam.round(next)
    sky = next.sky
    blocks = round.blocks.length
    kept = { hits: round.hits, at: 0 }
    moved = false
    pilot = piloted ? new Follower(CHILDREN.careless, next.seed) : null
    table.reset()
    shell.hud.replaceChildren(
      h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-head" }, h("div", { class: "hud-title", text: titleOf(next) }), clock), h("div", { class: "hud-left" }, goldTally, h("span", { class: "tally" }, mark("crumb", 20), crumbs), round.fetches === null ? null : h("span", { class: "tally" }, mark("bird", 22), birds)))),
    )
    shell.play("play")
    sound.to("play")
    sound.feel(0, 0)
    resize()
    refreshHud()
    // A wall kept with nothing left on it is won already.
    if (round.over) {
      win()
      reveal()
    }
  })
  const clock = h("span", { class: "tally" })
  function refreshHud(): void {
    if (!round) return
    crumbs.textContent = format(round.crumbs)
    gold.textContent = `${format(Math.min(round.gold, round.basket))}/${format(round.basket)}`
    goldTally.setAttribute("aria-label", `Wished for and caught: ${round.gold} of ${round.basket}`)
    goldTally.classList.toggle("full", round.full)
    birds.textContent = String(round.fetches ?? "")
    // The host's bar shows the time; a host that does not, gets it here.
    clock.textContent = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
  }
  function openMenu(): void {
    if (!round || !wall || round.over || round.won || arcade.over) return
    keep()
    held.clear()
    const again = wall
    shell.openSheet(
      menuSheet(
        titleOf(wall),
        shell.button("primary", { on: () => shell.closeSheet() }, h("span", { text: "Keep going" })),
        shell.button("secondary", { on: () => {
          seam.endRound(round?.crumbs ?? 0)
          seam.again(again)
          start(again)
        } }, h("span", { text: "Bake it again" })),
        shell.button("secondary", { on: () => {
          seam.endRound(round?.crumbs ?? 0)
          showHome()
        } }, h("span", { text: "Home" })),
      ),
    )
  }

  type Done = { readonly how: "clear"; readonly won: Cleared } | { readonly how: "cold"; readonly wall: Wall }
  let last: Done | null = null
  let news: string[] = []
  /** What the card says: chosen when all that it speaks of is done. */
  let saying = ""
  /** When what ended the round has been seen: the card. */
  const reveal = () => {
    if (last) saying = last.how === "clear" ? line(linesFor(last.won), LINES.map((l) => l.text)) : line(COLD, COLD)
    waits.after(1, () => {
      // A cutter just out has the card to itself; what else is new is on the next.
      news = last?.how === "clear" && last.won.first && last.won.wall.sky === 9 ? [] : seam.save.fresh.slice(0, 2)
      showCard(false)
      for (const key of news) seam.shown(key)
      if (piloted) waits.after(3, playNext, "pilot")
    }, "finish")
  }
  /** Nothing is left standing: it is kept now, while the last pieces are still coming down. */
  function win(): void {
    const [done, on] = [round, wall]
    if (!done || !on || arcade.over) return
    seam.see(HAND)
    seam.win(() => seam.clear(on, done), (won) => {
      last = { how: "clear", won }
      sound.win()
    })
  }
  /** The oven is cold: kept, and the card. */
  function finish(): void {
    const [done, on] = [round, wall]
    if (!done || !on || arcade.over) return
    seam.win(() => seam.cold(on, done), () => {
      last = { how: "cold", wall: on }
      sound.cold()
      reveal()
    })
  }
  /** Three buns, and under each what it is for: the wall down, the comet looked after, the basket full. */
  const bunsWon = (c: Cleared) => {
    // Drawn 68 by 30 in the middle of a square, which the CSS cuts to its picture.
    const reason = (draw: (g: CanvasRenderingContext2D) => void) => icon(68, (g) => {
      g.translate(0, 19)
      draw(g)
    }, "won-for")
    const one = (won: boolean, art: HTMLElement) => h("span", { class: "won-bun" }, mark(won ? "bun" : "bun-off", 52), art)
    return h(
      "div",
      { class: "buns won-row", label: `${c.buns} of 3 buns. The wall is down. Birds that fetched the comet: ${c.fell}. In the basket: ${Math.min(c.gold, c.basket)} of ${c.basket}`, attrs: { role: "img" } },
      one(true, reason((g) => {
        g.translate(17, -2)
        drawMark(g, "crumbs", 34, INK)
      })),
      one(c.safe, reason((g) => drawFetched(g, c.fell, seam.rack.wearing("bird"), seam.rack.wearing("comet")))),
      one(c.full, reason((g) => drawBasket(g, c.gold, c.basket))),
    )
  }
  function showCard(still: boolean): void {
    if (!last) return
    const done = last
    const cleared = done.how === "clear" ? done.won : null
    const on = done.how === "clear" ? done.won.wall : done.wall
    const art = icon(120, (c, s) => {
      c.translate(0, s * 0.12)
      // Not what a cutter is, before it is out.
      if (on.sky === 9 && !cleared) drawMark(c, "wall", s * 0.76, INK)
      else drawWall(c, on.rows, s, s * 0.76)
    }, "icon card-wall")
    shell.show(
      "result",
      resultCard(
        "round-card",
        [cardTitle(saying), cleared ? bunsWon(cleared) : null, news.length > 0 && !(cleared?.first && on.sky === 9) ? h("div", { class: "news" }, ...news.map(newsRow)) : art, cleared?.first && on.sky === 9 ? cardSaid(`It was ${on.name.charAt(0).toLowerCase()}${on.name.slice(1)}!`) : cleared?.first && news.length === 0 ? cardSaid(`${on.name}, for your book`) : null],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            cleared ? shell.button("secondary round", { label: "Bake it again", on: () => start(wallOf(on.id, on.seed) as Wall) }, mark("again", 24)) : null,
            shell.button("primary", { on: playNext }, h("span", { text: cleared ? "Next" : "Go on" })),
          ),
        ],
        still,
      ),
    )
    refreshOffer()
  }
  /** Something new, with its picture. */
  function newsRow(key: string): HTMLElement {
    const [kind = "", id = ""] = key.split(":")
    if (kind === "sky") {
      const at = SKIES.findIndex((s) => s.id === id)
      const place = SKIES[at] as Sky
      return h("div", { class: "news-row" }, icon(58, (c, s) => {
        c.translate(s / 2, s / 2)
        c.scale(s / 13, s / 13)
        drawKind(c, at)
      }), h("span", { text: place.name }))
    }
    if (kind === "turn") {
      return h("div", { class: "news-row" }, icon(58, (c, s) => {
        c.translate(s / 2, s / 2)
        c.scale(s / 15, s / 15)
        drawTurn(c, id)
      }), h("span", { text: TURNS.find((t) => t.id === id)?.name ?? "" }))
    }
    return h("div", { class: "news-row" }, lookArt(kind as Shelf, id, 58), h("span", { text: WARDROBE.find(kind as Shelf, id)?.name ?? "" }))
  }
  function drawTurn(c: CanvasRenderingContext2D, id: string): void {
    if (id === "pair") for (const x of [-3.2, 3.2]) {
      c.save()
      c.translate(x, x * 0.4)
      drawComet(c, seam.rack.wearing("comet"), 2.7, 0.3, false)
      c.restore()
    }
    else if (id === "feast") for (const [x, what] of [[-3.3, "wide"], [3.3, "two"]] as const) {
      c.save()
      c.translate(x, 0)
      c.scale(0.8, 0.8)
      drawSprinkle(c, what, 0)
      c.restore()
    }
    else if (id === "wishes") drawHeart(c, 0, 0, 1.3)
    else if (id === "flock") drawBird(c, "heron", 0.04)
    else drawWallBlock(c, id === "rink" ? "i" : id === "pop" ? "p" : "k")
  }
  /** What is new in a sky. */
  function drawKind(c: CanvasRenderingContext2D, at: number): void {
    if (at === 8) {
      // The wall that will not stand still.
      c.save()
      c.scale(0.4, 0.4)
      for (const [x, y] of [[-5, -3.6], [5, -3.6], [0, 3.6]] as const) {
        c.save()
        c.translate(x, y)
        drawBlock(c, "b", 1, 0, 0)
        c.restore()
      }
      c.restore()
      drawArrows(c)
      return
    }
    const rows = [["b"], ["c"], ["i"], ["p"], ["O"], ["k"], null, null, null, ["T"]][at]
    if (rows) {
      if (rows[0] === "O") c.scale(0.7, 0.7)
      drawWallBlock(c, rows[0] as string)
    } else drawSprinkle(c, at === 6 ? "hot" : "sticky", 0)
  }
  const drawWallBlock = (c: CanvasRenderingContext2D, k: string) => {
    c.translate(-5, -3.5)
    drawWall(c, [`${k}.........`], 100, 7)
  }

  // ─── The oven ──────────────────────────────────────────────────────────────

  const refreshOffer = () => syncOffer(shell.el.querySelector(".card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openOven() }, mark("oven", 34), h("span", { text: "Open the oven" })))
  async function openOven(): Promise<void> {
    sound.to("problem")
    await take(seam, () => seam.openOven(), {
      back: () => {
        sound.to("play")
        refreshOffer()
      },
      meant: showMoment,
    })
  }
  function showMoment({ outcome, given, secondsAdded }: OvenAnswer): void {
    const good = outcome === "correct"
    sound.to("play")
    if (good) sound.gift()
    const art = given === null ? mark("oven", 120) : given === "treat" ? mark("treat", 110) : lookArt(given.shelf as Shelf, given.id, 130)
    // One the oven gave is news here, and not again on the next card.
    shell.moment("moment", (skip) => momentCard({ good, word: wordFor(given), sub: given === null ? "Still baking" : given === "treat" ? "It starts your next new wall" : "It's in your Looks", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.8, () => showCard(true))
  }
  const wordFor = (given: Baked | null) => (given === null ? "Not yet!" : given === "treat" ? "A sprinkle!" : `${given.name}!`)

  // ─── The book of pictures ──────────────────────────────────────────────────

  /** Five pictures to a page: the later skies have two. */
  const BOOK = PICTURES.flatMap((p, i) => (i % 5 === 0 ? [{ sky: p.sky, from: i }] : []))
  const pageOf = (w: Wall) => (w.picture === null ? BOOK.findIndex((b) => b.sky === w.sky) : Math.floor(w.picture / 5))
  function showBook(page: number): void {
    const s = seam.save
    const { sky: at, from } = BOOK[page] as (typeof BOOK)[number]
    const place = SKIES[at] as Sky
    const open = skyOpen(s, at)
    const up = nextWall(s, 7).picture
    const cells = PICTURES.flatMap((p, i) => {
      if (i < from || i >= from + 5) return []
      const got = s.pics[i] ?? 0
      const can = picOpen(s, i)
      const secret = at === 9 && got === 0
      return [level(shell, { cls: "page-wall", open: can, chosen: i === up, label: can ? `${secret ? "What is it?" : p.name}, ${got} of 3 buns` : "A picture still to come", on: () => start(wallAgain(p.id)) }, can ? (secret ? mark("wall", 46) : wallArt(p.rows)) : mark("lock", 26), can ? h("span", { class: "wall-words" }, h("span", { class: "wall-name", text: secret ? "What is it?" : p.name }), buns(got, 18)) : null)]
    })
    const own = `wild-${at}`
    if (at < 8) cells.push(level(shell, { cls: "page-wall own", open, chosen: false, label: open ? "The baker's own: a new wall each time" : "Still to come", on: () => start(wallAgain(own)) }, open ? mark("wall", 46) : mark("lock", 26), open ? h("span", { class: "wall-words" }, h("span", { class: "wall-name", text: "Baker's own" })) : null))
    shell.show(
      "book",
      topbar("Pictures", close()),
      h("div", { class: "row" }, badge(mark("bun", 20), format(s.buns), "Buns baked")),
      pager(shell, { prev: mark("prev", 22), next: mark("next", 22), title: place.name, sub: `${page + 1} of ${BOOK.length}`, turn: (by) => showBook((page + by + BOOK.length) % BOOK.length) }),
      fill("", h("div", { class: "levels walls" }, ...cells)),
    )
    sound.to("shelf")
  }
  /** The one put down, if there is one; else whole. */
  const wallAgain = (id: string): Wall => {
    const left = seam.save.left.find((l) => l.id === id)
    return wallOf(id, left?.seed ?? seedNow()) as Wall
  }
  const wallArt = (rows: readonly string[]) => icon(180, (c, s) => {
    c.translate(0, s * 0.2)
    drawWall(c, rows, s, s * 0.6)
  }, "icon wall-art")

  // ─── Looks ─────────────────────────────────────────────────────────────────

  function lookArt(shelf: Shelf, id: string, size: number): HTMLElement {
    return icon(size, (c, s) => {
      c.translate(s / 2, s / 2)
      if (shelf === "cloud") {
        // On her head, as it will be.
        c.scale(s / 25, s / 25)
        c.translate(0, -7)
        drawBaker(c, id, 11.5, { gazeX: 0, gazeY: -0.7, blink: false, mood: "glad", sticky: false, t: 0 })
      } else if (shelf === "comet") drawComet(c, id, s * 0.24, 0.3, false)
      else {
        const room = BIRD_ROOM[id] ?? 23
        c.scale(s / room, s / room)
        c.translate(-0.6, 0.6)
        drawBird(c, id, 0.04)
      }
    }, "swatch-art")
  }
  function showLooks(shelf: Shelf): void {
    const wearing = seam.rack.wearing(shelf)
    const cells = seam.rack.shop(shelf).map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const goal = item.earn && !e.have ? { art: mark("buns" in item.earn ? "bun" : "caught" in item.earn ? "basket" : "wall", 20), have, need, what: Object.keys(item.earn)[0] as string } : null
      return lookCard(shell, { name: item.name, art: lookArt(shelf, item.id, 200), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal, price: e.price, action: e.action, format, words: { on: "on now", wear: "choose it" }, take: () => void takeLook(shelf, item.id, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    shell.show("looks", topbar(tabs<Shelf>(shell, "shelves", SHELVES.map((t) => ({ id: t.id, label: t.name, content: [mark(t.art, 28), h("span", { class: "tab-name", text: t.name })] })), shelf, (id: Shelf) => showLooks(id)), close()), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: "look-grid" }, ...cells)))
    shelfUp = shelf
    sound.to("shelf")
  }
  let shelfUp: Shelf = "cloud"
  async function takeLook(shelf: Shelf, id: string, action: "wear" | "buy" | null): Promise<void> {
    const got = action === "wear" ? seam.rack.wear(shelf, id) : action === "buy" && (await seam.rack.buy(shelf, id)) === "bought"
    if (arcade.over || shell.name !== "looks") return
    // Declined, nothing happened: nothing to celebrate.
    if (got) sound.taste()
    shell.again(() => showLooks(shelfUp), ".look.chosen")
  }

  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([{ art: mark("wall", 26), text: visit.walls === 1 ? "Wall crumbled" : "Walls crumbled", n: visit.walls }, { art: mark("bun", 26), text: "Buns", n: visit.buns }, { art: mark("biscuit", 26), text: "Biscuits down", n: visit.blocks }, { art: mark("crumb", 26), text: "Crumbs", n: visit.crumbs }], format)
    const waiting = seam.save.left[0]
    const on = waiting ? wallOf(waiting.id, waiting.seed) : null
    // The wall as it stands: what has gone is a shadow, and is still gone tomorrow.
    const art = waiting && on ? icon(120, (c, s) => {
      c.translate(0, s * 0.12)
      drawWall(c, on.rows, s, s * 0.76, waiting.hits)
    }, "icon card-wall") : null
    shell.show("end", resultCard("end-card", [cardTitle("The baker waves"), ...rows], art ? [art, cardSaid("Your wall waits as it is")] : []))
  }

  // ─── Hands ─────────────────────────────────────────────────────────────────

  const follow = (x: number) => {
    round?.steer(table.toSky(x))
    moved = true
  }
  listen(arcade, shell.canvas, (act) => {
    if (shell.name === "home") {
      if (act.kind === "press") playNext()
      return
    }
    if (shell.name !== "play" || !round || shell.sheetOpen) return
    if (act.kind === "press") {
      follow(act.x)
      round.throw()
    } else if (act.kind === "move" || act.kind === "hover") follow(act.x)
    // Held by honey under a finger that was down already: it goes as the finger lifts.
    else if (act.kind === "release" && round.for.sticky > 0) round.throw()
  }, { capture: true })
  shell.keys({
    playing: () => shell.name === "play",
    play: (event) => {
      const what = meaning(event.key)
      if (what === "left" || what === "right") {
        held.press(event.key)
        moved = true
        return true
      }
      if (what === "go" || what === "up") {
        if (!event.repeat) round?.throw()
        moved = true
        return true
      }
      return false
    },
    back: () => {
      if (shell.name === "play") openMenu()
      else if (shell.covered) showHome()
    },
  })
  window.addEventListener("keyup", (event) => held.release(event.key))

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "looks") showLooks(shelfUp)
    else if (shell.name === "result") showCard(true)
  }
  wireHost(arcade, seam, {
    settings: resize,
    save: redraw,
    wallet: () => {
      if (shell.name === "looks") showLooks(shelfUp)
    },
    problems: refreshOffer,
    pause: () => {
      held.clear()
      if (shell.name === "play") keep()
    },
    timeUp: () => {
      waits.cancel()
      // A wall cut short still counts for what it reached, and waits as it is.
      keep()
      seam.endRound(round?.crumbs ?? 0)
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: ways to far places. */
  const test = {
    relayout: resize,
    touch: () => null,
    round: () => round,
    start: (id: string, seed = 5) => start(wallOf(id, seed) as Wall),
    hat: () => (round ? { x: table.x + round.cloud * table.s, y: table.y + CLOUD_Y * table.s } : null),
    longest: () => {
      longest = true
    },
    /** Some of the wall down, by a comet that knew where to go. */
    half: (seconds = 15) => {
      if (!round) return
      round.throw()
      const hand = new Follower(CHILDREN.careful, 3)
      for (let i = 0; i < seconds * HZ && !round.won; i++) {
        hand.update(round, 1 / HZ)
        round.step()
      }
      round.told.length = 0
      keep()
      refreshHud()
    },
    /** The wish as it goes to a comet with no shine: the round stops just after. */
    spoil: () => {
      if (!round) return
      round.throw()
      const hand = new Follower(CHILDREN.careful, 5)
      for (let i = 0; i < 60 * HZ && !round.won; i++) {
        hand.update(round, 1 / HZ)
        round.step()
        const told = round.told.splice(0)
        table.update(1 / HZ, round)
        for (const e of told) table.tell(e)
        if (told.some((e) => e.t === "spoiled")) break
      }
      for (let i = 0; i < 24; i++) table.update(1 / HZ, round)
      refreshHud()
    },
    /** The bar at its fullest. */
    fill: () => {
      if (!round) return
      round.crumbs = 888
      round.gold = round.basket
      refreshHud()
    },
    /** `bites`: pieces the hat had caught. */
    win: (bites = 0) => {
      if (!round) return
      round.bites += bites
      round.steer(round.want + 1)
      if (bites > 0) round.gold = round.basket
      for (const b of round.blocks) if (b.kind !== "O") b.alive = false
      round.left = 0
      round.step()
      for (const e of round.told.splice(0)) tell(e, true)
    },
    cold: () => {
      if (!round) return
      round.fell = round.fellNow = 9
      round.over = "cold"
      finish()
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[crumblecomet] could not load the save", error),
  )
}
