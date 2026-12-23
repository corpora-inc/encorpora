// Eightowl: the screens, and the parts wired together.
//
// Title (Play, Places, Keepsakes, Looks) → a round → its card → the next.

import type { Arcade } from "../../../../kit/src/index.ts"
import { listen, meaning } from "../../../../parts/input/index.ts"
import { Governor, runLoop, Waits } from "../../../../parts/loop/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { take, wireHost } from "../../../../parts/seam/index.ts"
import { cardActions, cardTitle, clockText, closeButton, endRows, fill, fitWordmark, h, homeFoot, icon, level, lookCard, menuSheet, momentCard, pager, playButton, points, progressBar, resultCard, Shell, syncOffer, tabs, tile, titleRooms, topbar, wordmark } from "../../../../parts/shell/index.ts"
import { type Habit, missed } from "../core/mind.ts"
import { homeSitting, OWLS, PLACES, tableOf } from "../core/places.ts"
import { childMove, roundFrom, wonBy } from "../core/round.ts"
import { DECK, HAND_MOST, lay, type Move, moves, play, type Power, POWER_LIST, POWERS, start, type Way, WAYS, winner } from "../core/rules.ts"
import { keepsOf, nextPlace, placesOpen, wayOn } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { CREAM, dot, drawBack, drawFace, drawPower, drawSuit, INK } from "./cards.ts"
import { drawOwl, REST } from "./owls.ts"
import { drawKeep, drawLight, drawMark, drawPlace, type Mark } from "./scenes.ts"
import { BOX_EVERY, type BoxAnswer, type Playing, type Result, Seam } from "./seam.ts"
import { Sound } from "./sound.ts"
import { SAYS, Table } from "./table.ts"
import { TITLES, Voice } from "./words.ts"

type Screen = "home" | "places" | "keeps" | "looks" | "play" | "result" | "moment" | "end"
/** Bits of `save.seen`: the first lesson; then one for each card that does something. */
const TAUGHT = 1
const NEW: readonly (Power | Way)[] = [...POWER_LIST, ...WAYS]
const met = (p: Power | Way): number => 2 << NEW.indexOf(p)
const OWLS_A_PAGE = 4

export function startGame(arcade: Arcade, root: HTMLElement): void {
  const waits = new Waits()
  const sound = new Sound(arcade)
  const seam = new Seam(arcade)
  const shell = new Shell<Screen>(arcade, root, { label: "Owls at a card table", first: "home", pages: ["places", "keeps", "looks"], waits, sounds: { press: () => sound.press(), step: () => sound.step() } })
  const context = shell.canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("eightowl needs a 2D canvas")
  const g = context

  const format = (n: number) => new Intl.NumberFormat(arcade.settings.locale).format(n)
  const ink = () => (arcade.settings.scheme === "dark" ? "#fbf1da" : INK)
  const calm = () => arcade.settings.reducedMotion
  const mark = (name: Mark, size = 24, color = ink()) => icon(size, (c, s) => drawMark(c, name, s, color))
  const owlArt = (owl: number, size: number, cls = "icon", pose = REST) => icon(size, (c, s) => {
    c.translate(s / 2, s * 0.54)
    drawOwl(c, owl, s * 0.42, pose)
  }, cls)
  const close = () => closeButton(shell, mark("close", 20), showHome)
  const seed = () => Math.floor(Math.random() * 2 ** 31)

  // ─── A round ───────────────────────────────────────────────────────────────

  let playing: Playing | null = null
  const table = new Table(sound, (asked) => make("take" in asked ? asked.take : lay(asked.card, asked.named)))
  /** Cards that do something and ways to play that have not been met: shown one after another before the first move. */
  let toMeet: (Power | Way)[] = []
  /** Seconds before the owl whose turn it is begins to think: each at its own pace. */
  let slow = 0

  function make(m: Move): void {
    if (!playing?.round.play(m)) return
    if (!m.startsWith("take") && !seam.seen(TAUGHT) && playing.round.moves.length >= 4) {
      table.teach = false
      seam.see(TAUGHT)
    }
    moved()
  }
  /** Somebody moved: it is shown, kept, and looked at. */
  function moved(oops = false): void {
    if (!playing) return
    const { round } = playing
    table.show(round.state.happened, oops)
    slow = tempoOf(playing)
    const least = Math.min(...round.state.hands.map((x) => x.length))
    sound.feel(round.state.hands.length, least)
    if (round.over !== null) {
      finish(playing)
      return
    }
    sound.to(least === 1 ? "close" : "play")
    seam.keep(playing)
  }
  const tempoOf = ({ sitting, round }: Playing): number => {
    const owl = OWLS[sitting.owls[round.state.seat - 1] ?? -1]
    return owl ? Math.max(0, owl.mind.tempo * 0.9 - 0.5) : 0
  }

  const sit = (next: () => Playing & { readonly resumed?: boolean }) => seam.startRound(() => {
    waits.cancel()
    seam.dropOffer()
    const now = next()
    playing = now
    const s = now.round.state
    toMeet = [...s.table.ways, ...s.table.powers].filter((p) => !seam.seen(met(p)))
    slow = tempoOf(now)
    const { back, lamp } = looks()
    table.looks = { back, lamp }
    drawHud(now)
    shell.play("play", { settle: true })
    table.begin(now, now.resumed ?? false)
    table.teach = !seam.seen(TAUGHT)
    resize()
    if (!now.resumed) table.begin(now, false)
    sound.feel(s.hands.length, 5)
    sound.to("play")
    if (!now.resumed) for (let i = 0; i < 5; i++) waits.after(i * 0.11, () => sound.deal(), `deal${i}`)
  })
  const looks = () => ({ back: seam.rack.wearing("back"), lamp: seam.rack.wearing("lamp") })
  const playNext = () => sit(() => seam.goOn(seed()))
  /** To a place: its half-played round goes on. */
  const playAt = (place: number) => sit(() => seam.goTo(place, seed()))
  const dealAgain = (place: number) => sit(() => seam.sit(place, seed()))

  const clock = h("span", { class: "hud-clock" })
  function drawHud(now: Playing): void {
    const powers = POWER_LIST.filter((p) => now.sitting.powers.includes(p))
    const chips = powers.map((p) => h("span", { class: "power", label: `${POWERS[p]}: ${SAYS[p]}`, attrs: { role: "img" } }, h("b", { text: String(POWERS[p]) }), icon(20, (c, s) => {
      c.translate(s / 2, s / 2)
      drawPower(c, p, s, ink())
    })))
    shell.hud.replaceChildren(
      h("div", { class: "bar" }, shell.button("round-btn menu-btn", { label: "Menu", on: openMenu }, mark("menu", 22)), h("div", { class: "hud-mid" }, h("div", { class: "hud-title", text: (PLACES[now.sitting.place] as (typeof PLACES)[number]).name }), h("div", { class: "hud-left" }, ...chips, clock)), shell.button("round-btn hint-btn", { label: "Show me a card", quiet: true, on: () => table.help() }, mark("hint", 26))),
    )
    tellTime()
  }
  /** The host's bar shows the time; a host that does not, gets it here. */
  function tellTime(): void {
    shell.hud.querySelector(".hint-btn")?.classList.toggle("spent", !table.sees)
    const text = arcade.settings.hostClock || arcade.clock.remaining === null ? "" : clockText(arcade.clock.remaining)
    if (clock.textContent !== text) clock.textContent = text
  }

  const ruleArt = (p: Power | Way, size: number) => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    const two = (a: number, b: number) => {
      for (const [i, card] of [a, b].entries()) {
        c.save()
        c.translate((i - 0.5) * s * 0.42, 0)
        c.rotate((i - 0.5) * 0.2)
        drawFace(c, card, s * 0.52, { power: null, named: null, awake: 1 })
        c.restore()
      }
    }
    if (p === "open") two(DECK.card(0, 3), DECK.card(3, 6))
    else if (p === "pairs") two(DECK.card(1, 4), DECK.card(2, 4))
    else drawFace(c, DECK.card(1, POWERS[p]), s * 0.68, { power: p, named: null, awake: 1 })
  })
  function openMenu(): void {
    if (!playing || playing.round.over !== null || arcade.over) return
    const { sitting } = playing
    const leave = (to: () => void) => () => {
      seam.endRound(0)
      to()
    }
    shell.openSheet(
      menuSheet(
        (PLACES[sitting.place] as (typeof PLACES)[number]).name,
        sitting.powers.length + sitting.ways.length > 0 ? h("div", { class: "rules" }, ...[...sitting.ways, ...sitting.powers].map((p) => h("div", { class: "rule" }, ruleArt(p, 46), h("span", { text: SAYS[p] })))) : null,
        shell.button("primary wide-one", { on: () => shell.closeSheet() }, h("span", { text: "Keep playing" })),
        shell.button("secondary", { on: leave(() => dealAgain(sitting.place)) }, h("span", { text: "Deal again" })),
        // The round is kept: Play goes on with it.
        shell.button("secondary", { on: leave(showHome) }, h("span", { text: "Home" })),
      ),
    )
  }

  // ─── After it ──────────────────────────────────────────────────────────────

  type Last = { readonly result: Result; readonly title: string; readonly place: number; readonly left: readonly number[]; readonly owls: readonly number[]; readonly winner: number | "draw"; readonly news: readonly string[] }
  let last: Last | null = null
  const voice = new Voice()
  /** The last card is down, and it is kept now; the card comes when that has been seen. */
  function finish(done: Playing): void {
    if (arcade.over) return
    const winner = wonBy(done.round) ?? "draw"
    seam.win(
      () => seam.finish(done),
      (result) => {
        last = { result, title: voice.title(result !== "draw" && done.round.state.hands[winner as number]?.length !== 0 ? "fewest" : result), place: done.sitting.place, left: done.round.state.hands.map((x) => x.length), owls: done.sitting.owls, winner, news: seam.save.news.slice(0, 3) }
        table.finish(winner)
        sound.over(result === "won")
        waits.after(1.5, () => {
          showCard(false)
          if (pilot) waits.after(3, playNext, "pilot")
        }, "finish")
      },
    )
  }

  /** What a key of `news` is: its picture and its name. */
  function newsOf(key: string): HTMLElement | null {
    const [kind, id = ""] = key.split(":") as [string, string?]
    const row = (art: HTMLElement, name: string) => h("div", { class: "found" }, art, h("span", { text: name }))
    if (kind === "place") {
      const p = PLACES[Number(id)]
      return p ? row(placeArt(Number(id), 64, true), p.name) : null
    }
    if (kind === "keep") {
      const [owl = 0, k = 0] = id.split("-").map(Number)
      const o = OWLS[owl]
      return o ? row(icon(58, (c, s) => drawKeep(c, owl, k, s)), o.gives[k] ?? o.name) : null
    }
    const item = kind === "back" || kind === "lamp" ? WARDROBE.find(kind, id) : null
    return item ? row(lookArt(item.shelf, item.id, 58), item.name) : null
  }
  function showCard(still: boolean): void {
    if (!last) return
    const { result, title, place, left, owls, winner, news } = last
    sound.to("shelf")
    const seat = (i: number, art: HTMLElement) => h("span", { class: `seat${winner === i ? " first" : ""}`, label: `${i === 0 ? "You" : (OWLS[owls[i - 1] as number] as (typeof OWLS)[number]).name}: ${left[i]} left`, attrs: { role: "img" } }, art, h("b", { text: String(left[i]) }))
    const seats = [seat(0, mark(winner === 0 ? "trophy" : "looks", 40)), ...owls.map((o, i) => seat(i + 1, owlArt(o, 46, "icon", winner === i + 1 ? { ...REST, wing: 1 } : REST)))]
    // Won or not, the round was a step along the path.
    const way = wayOn(seam.save)
    const path = way ? h("div", { class: "way", label: `On the way to the next place: ${Math.round(way.far * 100)} of 100`, attrs: { role: "img" } }, mark("places", 26), progressBar(way.far, 0.04), placeArt(way.place, 40, false)) : null
    const found = news.map(newsOf).filter((x) => x !== null)
    shell.show(
      "result",
      resultCard(
        "round-card",
        [cardTitle(title), h("div", { class: "seats" }, ...seats), found.length > 0 ? h("div", { class: "founds" }, ...found) : null, path],
        [
          cardActions(
            shell.button("secondary round", { label: "Home", on: showHome }, mark("home", 24)),
            result === "won" ? shell.button("secondary round", { label: "Play here again", on: () => playAt(place) }, mark("again", 24)) : null,
            // After a loss the big button is the same table again: two taps, and no walk.
            shell.button("primary", { on: () => (result === "won" ? sit(() => seam.goTo(nextPlace(seam.save), seed())) : playAt(place)) }, h("span", { text: result === "won" ? "Next" : "Again" })),
          ),
        ],
        still,
      ),
    )
    seam.shown(news)
    refreshOffer()
  }
  const refreshOffer = () => syncOffer(shell.el.querySelector(".card-side"), seam.onOffer, () => shell.button("offer", { on: () => void openBox() }, mark("nest", 30, INK), h("span", { text: "Look in the nest" })))
  const openBox = () => {
    sound.to("problem")
    return take(seam, () => seam.openBox(), {
      back: () => {
        sound.to("shelf")
        refreshOffer()
      },
      meant: showMoment,
    })
  }
  function showMoment({ outcome, given: gift, secondsAdded }: BoxAnswer): void {
    const good = outcome === "correct"
    if (good) sound.gift()
    else sound.soft()
    const art = gift ? lookArt(gift.shelf as "back" | "lamp", gift.id, 130) : good ? owlArt(0, 130, "icon", { ...REST, wing: 1 }) : mark("nest", 110)
    shell.moment("moment", (skip) => momentCard({ good, word: gift ? `${gift.name}!` : good ? "Hoo-ray!" : "The nest stays full", art, secondsAdded, clock: () => mark("clock", 18), skip }), 1.7, () => showCard(true))
  }
  function showEnd(): void {
    const { visit } = seam
    const rows = endRows([{ art: mark("round", 26), text: visit.rounds === 1 ? "Round" : "Rounds", n: visit.rounds }, { art: mark("trophy", 26), text: "Won", n: visit.wins }, { art: mark("keeps", 26), text: "New things", n: visit.finds }], format)
    shell.show("end", resultCard("end-card", [cardTitle("The owls wave"), owlArt(0, 84, "icon", { ...REST, wing: 1.2 }), ...rows], []))
  }

  // ─── The title and its pages ───────────────────────────────────────────────

  let titled = { place: 0, owls: [0, 1, 2] as readonly number[] }
  function showHome(): void {
    waits.cancel()
    playing = null
    table.leave()
    table.looks = looks()
    const s = seam.save
    const going = s.going[0]
    const place = going?.sitting.place ?? nextPlace(s)
    // The owls who will be there, and a friend or two to fill the table.
    const there = going?.sitting.owls ?? (PLACES[place] as (typeof PLACES)[number]).owls
    titled = { place, owls: [...there, ...[0, 1, 2].filter((o) => !there.includes(o))].slice(0, 3) }
    sound.to("title")
    const keeps = OWLS.reduce((n, _, o) => n + keepsOf(s, o), 0)
    shell.show(
      "home",
      wordmark("Eightowl"),
      homeFoot(playButton(shell, { art: mark("play", 26, INK), text: going ? "Go on" : "Play", sub: (PLACES[place] as (typeof PLACES)[number]).name, on: playNext }), [
        tile(shell, { id: "places", art: mark("places", 34), name: "Places", sub: `${placesOpen(s)}/${PLACES.length}`, on: () => seam.whenLoaded(showPlaces) }),
        tile(shell, { id: "keeps", art: mark("keeps", 34), name: "Keepsakes", sub: keeps > 0 ? `${keeps}/${OWLS.length * 3}` : null, on: () => seam.whenLoaded(() => showKeeps(0)) }),
        tile(shell, { id: "looks", art: mark("looks", 34), name: "Looks", on: () => seam.whenLoaded(() => showLooks("back")) }),
      ]),
    )
    resize()
    if (pilot) waits.after(1.5, playNext, "pilot")
  }

  const placeArt = (i: number, size: number, open: boolean) => icon(size, (c, s) => {
    c.beginPath()
    c.arc(s / 2, s / 2, s * 0.48, 0, Math.PI * 2)
    c.clip()
    drawPlace(c, i, s, s, { x: s * 0.06, y: s * 0.62, w: s * 0.88, h: s * 0.34 }, arcade.settings.scheme !== "dark")
    if (open) {
      c.translate(s / 2, s * 0.55)
      drawOwl(c, (PLACES[i] as (typeof PLACES)[number]).owls[0] as number, s * 0.27)
    } else {
      c.fillStyle = "rgba(20,20,44,0.6)"
      c.fillRect(0, 0, s, s)
    }
  }, "place-art")
  function showPlaces(): void {
    sound.to("shelf")
    const s = seam.save
    const open = placesOpen(s)
    const next = nextPlace(s)
    const cells = PLACES.map((p, i) => level(shell, { cls: "place", open: i < open, chosen: i === next, label: i < open ? `${p.name}, ${s.won[i]} won` : `${p.name}, not open yet`, on: () => playAt(i) }, placeArt(i, 96, i < open), s.going.some((k) => k.sitting.place === i) ? h("span", { class: "place-going", label: "A round to go on with", attrs: { role: "img" } }, mark("round", 20, INK)) : null, h("span", { class: "place-name", text: i < open ? p.name.replace(/^The /, "") : "" }), i < open ? null : h("span", { class: "place-lock" }, mark("lock", 22, "#fbf1da"))))
    shell.show("places", topbar("Places", close()), fill("", h("div", { class: "place-grid" }, ...cells)))
  }

  /** What an owl is known for, once it has been beaten: a clue for next time. */
  const habitArt = (habit: Habit) => icon(24, (c, z) => {
    c.translate(z / 2, z / 2)
    if (habit.is === "suit") {
      dot(c, 0, 0, z / 2, CREAM)
      drawSuit(c, habit.suit, z * 0.32)
      return
    }
    const card = habit.is === "small" ? DECK.card(1, 1) : habit.is === "big" ? DECK.card(1, 9) : habit.is === "eager" ? DECK.card(1, 8) : null
    if (card !== null) {
      drawFace(c, card, z * 0.7, { power: null, named: null, awake: 1 })
      return
    }
    dot(c, 0, 0, z / 2, "#ffd46e")
    if (habit.is === "show" || habit.is === "sly") drawPower(c, habit.is === "show" ? "flock" : "nap", z * 0.75)
    else if (habit.is === "restless" || habit.is === "steady") drawPower(c, habit.is === "steady" ? "echo" : "wind", z * 0.75)
    else drawSuit(c, 0, z * 0.3, INK, "#ffd46e")
  }, "habit")
  let keepPage = 0
  function showKeeps(page: number): void {
    sound.to("shelf")
    const pages = Math.ceil(OWLS.length / OWLS_A_PAGE)
    keepPage = (page + pages) % pages
    const s = seam.save
    const rows = OWLS.slice(keepPage * OWLS_A_PAGE, (keepPage + 1) * OWLS_A_PAGE).map((owl, i) => {
      const o = keepPage * OWLS_A_PAGE + i
      const have = keepsOf(s, o)
      const known = PLACES.slice(0, placesOpen(s)).some((p) => p.owls.includes(o))
      return h("div", { class: "keeper", label: known ? `${owl.name}: ${have} of 3` : "An owl you have not met", attrs: { role: "img" } }, h("span", { class: `who${known ? "" : " unmet"}` }, owlArt(o, 84, "who-art"), h("b", { text: known ? owl.name : "?" }), have > 0 ? habitArt(owl.mind.habit) : null), ...owl.gives.map((name, k) => h("span", { class: `gave${k < have ? "" : " blank"}` }, k < have ? icon(56, (c, z) => drawKeep(c, o, k, z), "gave-art") : h("i"), h("small", { text: k < have ? name : "" }))))
    })
    shell.show("keeps", topbar("Keepsakes", close()), pager(shell, { prev: icon(22, (c, z) => {
      c.translate(z, 0)
      c.scale(-1, 1)
      drawMark(c, "play", z, ink())
    }), next: mark("play", 22), title: `${keepPage + 1} of ${pages}`, sub: "", turn: (by) => showKeeps(keepPage + by) }), fill("", h("div", { class: "keepers" }, ...rows)))
  }

  const lookArt = (shelf: "back" | "lamp", id: string, size: number) => icon(size, (c, s) => {
    c.translate(s / 2, s / 2)
    if (shelf === "back") drawBack(c, id, s * 0.64)
    else {
      c.beginPath()
      c.arc(0, 0, s * 0.48, 0, Math.PI * 2)
      c.fillStyle = "#252a50"
      c.fill()
      c.clip()
      drawLight(c, id, s * 0.2, 1.2)
    }
  }, "swatch-art")
  let shelf: "back" | "lamp" = "back"
  function showLooks(on: "back" | "lamp"): void {
    sound.to("shelf")
    shelf = on
    const wearing = seam.rack.wearing(on)
    const cells = seam.rack.shop(on).map((e) => {
      const { item } = e
      const [have, need] = item.earn ? WARDROBE.progress(seam.save, item.earn) : [0, 0]
      const wins = item.earn !== null && "wins" in item.earn
      const goal = item.earn && !e.have ? { art: mark(wins ? "trophy" : "round", 18), have, need, what: wins ? "rounds won" : "rounds" } : null
      return lookCard(shell, { name: item.name, art: lookArt(on, item.id, 104), on: item.id === wearing, have: e.have, check: () => mark("check", 18), goal, price: e.price, action: e.action, format, words: { on: "in use", wear: "use it" }, take: () => void takeLook(item.id, e.action) })
    })
    const purse = points(arcade.wallet.balance, format)
    const shelves = tabs(shell, "named", [{ id: "back" as const, content: ["Cards"] }, { id: "lamp" as const, content: ["Lights"] }], on, showLooks)
    shell.show("looks", topbar(shelves, close()), purse ? h("div", { class: "wallet" }, purse) : null, fill("", h("div", { class: `look-grid ${on}` }, ...cells)))
  }
  async function takeLook(id: string, action: "wear" | "buy" | null): Promise<void> {
    const got = action === "wear" ? seam.rack.wear(shelf, id) : action === "buy" && (await seam.rack.buy(shelf, id)) === "bought"
    if (arcade.over || shell.name !== "looks") return
    // Declined, nothing happened: nothing to celebrate.
    if (got) sound.lay(5, true, 0)
    shell.again(() => showLooks(shelf), ".look.chosen")
  }

  // ─── Size, quality, the loop ───────────────────────────────────────────────

  let title = titleRooms(390, 844, { top: 0, right: 0, bottom: 0, left: 0 })
  const resize = () => {
    const scale = governor.scale(window.devicePixelRatio)
    const { w, h: hh, inset } = shell.size(scale)
    title = titleRooms(w, hh, inset)
    table.day = arcade.settings.scheme !== "dark"
    table.resize({ w, h: hh, inset }, scale)
    if (shell.name === "home") shell.place(title)
    else shell.place({ bar: table.at.bar, strip: title.strip })
    fitWordmark(shell.el)
    draw()
  }
  const governor = new Governor({ first: "effects", least: { pixels: 0.5, effects: 0.25 }, pixelsReturn: false, onPixels: () => resize(), onEffects: (share) => {
    table.share = share
  } })
  function draw(): void {
    const scale = governor.scale(window.devicePixelRatio)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    if (shell.name === "home") table.drawTitle(g, titled.place, titled.owls, title.area)
    else table.draw(g)
  }

  /** The game playing itself, for the checks (kit README, `settings.pilot`). */
  const pilot = arcade.settings.pilot ? { rng: new Rng(5), wait: 0 } : null

  runLoop(arcade, {
    waits,
    governor,
    held: () => shell.sheetOpen && shell.name === "play",
    covered: () => shell.covered,
    update: (dt) => {
      table.calm = calm()
      table.keys = document.documentElement.hasAttribute("data-keys")
      table.update(dt)
      if (shell.name !== "play" || !playing) return
      tellTime()
      if (playing.round.over !== null) return
      // The cards are dealt; then what is new is shown; then play.
      if (table.intro === null && toMeet.length > 0 && !table.dealing) {
        const p = toMeet.shift() as Power | Way
        table.introduce(p)
        seam.see(met(p))
        return
      }
      if (table.intro !== null) {
        // The game playing itself goes on by itself.
        if (pilot) {
          pilot.wait += dt
          if (pilot.wait > 1) {
            pilot.wait = 0
            table.dismiss()
          }
        }
        return
      }
      if (playing.round.mine) {
        // A wing that is full, with nothing that fits: the turn goes by.
        if (!waits.has("rest") && moves(playing.round.state)[0] === "rest") waits.after(0.9, () => make("rest"), "rest")
        if (!pilot || table.busy) return
        pilot.wait += dt
        if (pilot.wait < 0.5) return
        pilot.wait = 0
        make(childMove(playing.round, "careless", pilot.rng))
      } else if (!table.busy) {
        slow -= dt
        if (slow > 0) return
        const before = playing.round.state
        const m = playing.round.tick(dt, 4)
        if (m !== null) moved(missed(before, m))
      }
    },
    draw,
  })

  // ─── Hands ─────────────────────────────────────────────────────────────────

  listen(
    arcade,
    shell.canvas,
    (act) => {
      if (shell.name === "home") {
        if (act.kind === "press") playNext()
        return
      }
      if (shell.name !== "play" || shell.sheetOpen) return
      if (act.kind === "press") table.press(act.x, act.y)
      else if (act.kind === "move") table.move(act.x, act.y)
      else if (act.kind === "release") table.release(act.y, act.as === "tap", act.as === "up")
      else if (act.kind === "cancel") table.cancel()
    },
    { capture: true },
  )
  shell.keys({
    playing: () => shell.name === "play",
    play: ({ key }) => {
      if (key === "h" || key === "H") {
        table.help()
        return true
      }
      const what = meaning(key)
      if (what === null || what === "back") return false
      table.key(what)
      return true
    },
    back: () => {
      if (shell.name === "play") {
        if (table.picking !== null) table.unpick()
        else openMenu()
      } else if (shell.covered) showHome()
    },
  })

  // ─── The host ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (shell.name === "home") showHome()
    else if (shell.name === "places") showPlaces()
    else if (shell.name === "keeps") showKeeps(keepPage)
    else if (shell.name === "looks") showLooks(shelf)
    else if (shell.name === "result") showCard(true)
    else if (shell.name === "play" && playing) drawHud(playing)
  }
  let scheme = arcade.settings.scheme
  wireHost(arcade, seam, {
    settings: () => {
      if (scheme !== arcade.settings.scheme) redraw()
      scheme = arcade.settings.scheme
      resize()
    },
    wallet: () => {
      if (shell.name === "looks") showLooks(shelf)
    },
    problems: refreshOffer,
    timeUp: () => {
      waits.cancel()
      // A round cut short is already in the save: it goes on next time. Once more, for a visit in which nothing else was kept.
      seam.endRound(0)
      void seam.store()
      showEnd()
      draw()
    },
  })

  /** For tools/layout.ts and the tests: what is drawn to be touched, and ways to far places. */
  const test = {
    relayout: resize,
    touch: () => (shell.name === "play" && playing ? table.touch() : null),
    /** Play the round to its end, the child's side well and the owls' badly, until the child wins. */
    win: () => {
      const rng = new Rng(1)
      for (let i = 0; i < 40 && playing; i++) {
        const { round } = playing
        while (round.over === null) {
          if (round.mine) round.play(childMove(round, "careful", rng))
          else round.tick(9, 4)
        }
        if (wonBy(round) === 0) break
        playing = seam.sit(playing.sitting.place, i + 1)
        table.begin(playing, true)
      }
      moved()
    },
    round: () => playing?.round ?? null,
    table,
    /** The fullest a table gets: a wing of twelve, three owls, or a suit to name. */
    full: () => {
      if (!playing) return
      const sitting = homeSitting(PLACES.length - 1)
      for (let seed = 1; seed < 3000; seed++) {
        let state = start(tableOf(sitting), seed)
        const made: Move[] = []
        while (made.length < 200 && winner(state) === null && (state.seat !== 0 || (state.hands[0]?.length ?? 0) < HAND_MOST)) {
          const can = moves(state)
          // Whatever leaves the most in the hand.
          const seat = state.seat
          const left = (x: Move) => play(state, x).hands[seat]?.length ?? 0
          const m = can.includes("take") ? "take" : can.reduce((a, b) => (left(b) > left(a) ? b : a))
          made.push(m)
          state = play(state, m)
        }
        if (state.seat !== 0 || state.hands[0]?.length !== HAND_MOST || winner(state) !== null) continue
        const round = roundFrom(sitting, { seed, side: 0, ease: 0, moves: made, undone: 0, hints: 0 })
        if (!round) continue
        playing = { sitting, round }
        table.begin(playing, true)
        resize()
        return
      }
      throw new Error("no seed fills a wing here")
    },
    /** The most a card after a round can hold: the longest title, four at the table, three finds with long names, the path, the nest. */
    crowd: () => {
      const title = Object.values(TITLES).flat().reduce((a, b) => (b.length > a.length ? b : a))
      last = { result: "won", title, place: 0, left: [0, HAND_MOST, HAND_MOST, HAND_MOST], owls: [11, 8, 9], winner: 0, news: [`place:${PLACES.length - 1}`, "keep:9-1", "lamp:chimes"] }
      seam.save.rests = BOX_EVERY
      seam.offer("chest")
      showCard(true)
    },
    /** A long visit, for the end card. */
    visited: () => Object.assign(seam.visit, { rounds: 28, wins: 24, finds: 36 }),
    pick: (on: boolean) => {
      table.picking = on ? (playing?.round.state.hands[0]?.[0] ?? null) : null
    },
  }
  Object.assign(globalThis, { arcadeTest: test })

  showHome()
  shell.onSize(resize)
  void seam.load().then(
    (changed) => {
      if (changed && shell.name === "home") showHome()
    },
    (error: unknown) => console.error("[eightowl] could not load the save", error),
  )
}
