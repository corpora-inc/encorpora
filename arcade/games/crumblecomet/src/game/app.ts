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
import { CLOUD_Y, HZ, Round, type Told, W } from "../core/round.ts"
import { HAND, nextWall, picOpen, picsDone, skyOpen, type Wall, wallOf } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { drawBird, drawComet, drawHat, drawMark, drawSprinkle, drawWall, INK, type Mark } from "./art.ts"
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
  let sky = 0
  let moved = false
  let blocks = 0
  let kept = { hits: "", at: 0 }

  const demoAgain = () => {
    const next = nextWall(seam.save, 7)
    sky = next.sky
    const pic = PICTURES.filter((p, i) => p.sky === Math.min(sky, 7) && picOpen(seam.save, i))
    const one = pic[Math.floor(Math.random() * pic.length)] ?? PICTURES[0]
    demo = { round: new Round({ rows: (one as (typeof PICTURES)[number]).rows, sky: SKIES[sky] as Sky, seed: seedNow(), ease: 0 }), hand: new Follower(CHILDREN.careful, seedNow()) }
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
        sound.bite()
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
        seam.caughtMore(round.bites - counted)
        reveal()
        break
      case "cold":
        finish()
        break
      case "missed":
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

  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    const wear = { cloud: seam.rack.wearing("cloud"), comet: seam.rack.wearing("comet"), bird: seam.rack.wearing("bird") }
    const on = shell.name === "home" ? (demo?.round ?? null) : round
    table.draw(g, sky, on, wear, { hand: shell.name === "play" && ((!moved && !seam.seen(HAND)) || (round?.waiting ?? false)), aim: shell.name === "play" && (sky === 0 || seam.save.ease >= 2) })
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
    demoAgain()
    const next = nextWall(seam.save, 7)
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
  const titleOf = (w: Wall) => (w.sky === 9 && w.picture !== null && !seam.save.pics[w.picture] ? "What is it?" : w.name)
  const crumbs = h("span", { class: "count" })
  const birds = h("span", { class: "count" })
  /** From the title, before the save has come: the wall is chosen once it has. */
  const playNext = () => seam.whenLoaded(() => start(seam.next(seedNow())))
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
      h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: titleOf(next) }), h("div", { class: "hud-left" }, h("span", { class: "tally" }, mark("crumb", 20), crumbs), round.fetches === null ? null : h("span", { class: "tally" }, mark("bird", 22), birds), clock))),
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

  type Done = { readonly how: "clear"; readonly won: Cleared; readonly line: string } | { readonly how: "cold"; readonly wall: Wall; readonly line: string }
  let last: Done | null = null
  let news: string[] = []
  /** Pieces caught before the wall was won, and so already kept. */
  let counted = 0
  /** On the card. */
  let caughtNow = 0
  /** When what ended the round has been seen: the card. */
  const reveal = () => {
    caughtNow = round?.bites ?? 0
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
    counted = done.bites
    seam.win(() => seam.clear(on, done), (won) => {
      last = { how: "clear", won, line: line(linesFor(won), LINES.map((l) => l.text)) }
      sound.win()
    })
  }
  /** The oven is cold: kept, and the card. */
  function finish(): void {
    const [done, on] = [round, wall]
    if (!done || !on || arcade.over) return
    seam.win(() => seam.cold(on, done), () => {
      last = { how: "cold", wall: on, line: line(COLD, COLD) }
      sound.cold()
      reveal()
    })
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
    }, "card-wall")
    shell.show(
      "result",
      resultCard(
        "round-card",
        [cardTitle(done.line), cleared ? h("div", { class: "won-row" }, buns(cleared.buns, 52), caughtNow > 0 ? h("span", { class: "chip caught", label: `Caught on the hat: ${caughtNow}`, attrs: { role: "img" } }, mark("basket", 24), h("span", { text: format(caughtNow) })) : null) : null, news.length > 0 && !(cleared?.first && on.sky === 9) ? h("div", { class: "news" }, ...news.map(newsRow)) : art, cleared?.first && on.sky === 9 ? cardSaid(`It was ${on.name.charAt(0).toLowerCase()}${on.name.slice(1)}!`) : cleared?.first && news.length === 0 ? cardSaid(`${on.name}, for your book`) : null],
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
    else if (id === "flock") drawBird(c, "heron", 0.04)
    else drawWallBlock(c, id === "rink" ? "i" : id === "pop" ? "p" : "k")
  }
  /** What is new in a sky. */
  function drawKind(c: CanvasRenderingContext2D, at: number): void {
    const rows = [["b"], ["c"], ["i"], ["p"], ["O"], ["k"], null, null, ["i"], ["T"]][at]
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
      return [level(shell, { cls: "page-wall", open: can, chosen: i === up, label: can ? `${secret ? "What is it?" : p.name}, ${got} of 3 buns` : "A picture still to come", on: () => start(wallAgain(p.id)) }, can ? (secret ? mark("wall", 46) : wallArt(p.rows)) : mark("lock", 26), h("span", { class: "wall-name", text: can ? (secret ? "What is it?" : p.name) : "" }), can ? buns(got, 18) : null)]
    })
    const own = `wild-${at}`
    if (at < 8) cells.push(level(shell, { cls: "page-wall own", open, chosen: false, label: open ? "The baker's own: a new wall each time" : "Still to come", on: () => start(wallAgain(own)) }, open ? mark("wall", 46) : mark("lock", 26), h("span", { class: "wall-name", text: open ? "Baker's own" : "" })))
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
  const wallArt = (rows: readonly string[]) => icon(96, (c, s) => {
    c.translate(0, s * 0.2)
    drawWall(c, rows, s, s * 0.6)
  }, "wall-art")

  // ─── Looks ─────────────────────────────────────────────────────────────────

  function lookArt(shelf: Shelf, id: string, size: number): HTMLElement {
    return icon(size, (c, s) => {
      c.translate(s / 2, s / 2)
      if (shelf === "cloud") {
        c.scale(s / 28, s / 28)
        c.translate(0, -4)
        drawHat(c, id, 11.5)
      } else if (shelf === "comet") drawComet(c, id, s * 0.26, 0.3, false)
      else {
        c.scale(s / 21, s / 21)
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
      return lookCard(shell, { name: item.name, art: lookArt(shelf, item.id, 96), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal, price: e.price, action: e.action, format, words: { on: "on now", wear: "choose it" }, take: () => void takeLook(shelf, item.id, e.action) })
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
    const rows = endRows([{ art: mark("wall", 26), text: visit.walls === 1 ? "Wall crumbled" : "Walls crumbled", n: visit.walls }, { art: mark("bun", 26), text: "Buns", n: visit.buns }, { art: mark("crumb", 26), text: "Crumbs", n: visit.crumbs }], format)
    const waiting = seam.save.left.length > 0
    shell.show("end", resultCard("end-card", [cardTitle("The baker waves"), ...rows, waiting ? cardSaid("Your wall waits as it is") : null], []))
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
    /** The bar at its fullest. */
    fill: () => {
      if (!round) return
      round.crumbs = 888
      refreshHud()
    },
    /** `bites`: pieces the hat had caught. */
    win: (bites = 0) => {
      if (!round) return
      round.bites += bites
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
