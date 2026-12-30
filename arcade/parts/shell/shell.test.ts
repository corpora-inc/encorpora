import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { Waits } from "../loop/index.ts"
import { fakeArcade } from "../seam/fake.ts"
import { bestGrid, cardActions, cardTitle, clockText, closeButton, endRows, h, howTo, lookCard, momentCard, pager, playRooms, progressBar, type Rect, resultCard, Shell, syncOffer, tabs, tile, titleRooms, topbar } from "./index.ts"
import { type FakeElement, fakePage } from "./page.ts"
import { missingTokens, TOKENS } from "./tokens.ts"

type Name = "home" | "play" | "looks" | "result" | "moment"

function setup() {
  const page = fakePage()
  const fake = fakeArcade()
  const waits = new Waits()
  const said: string[] = []
  const shell = new Shell<Name>(fake.arcade, page.root, { label: "The pond", first: "home", pages: ["looks"], waits, sounds: { press: () => said.push("press"), step: () => said.push("step") } })
  const button = (text: string, on = () => {}, cls = "secondary") => shell.button(cls, { text, on })
  const text = () => page.focused?.textContent
  return { page, ...fake, waits, said, shell, button, text }
}
const el = (e: HTMLElement) => e as unknown as FakeElement

// ─── Screens and sheets ──────────────────────────────────────────────────────

test("one screen at a time: the HUD goes, the main button has the focus, a page says so", () => {
  const { shell, button, text } = setup()
  shell.play("play")
  assert.deepEqual([shell.el.hidden, shell.hud.hidden, shell.covered], [true, false, false])
  shell.show("result", button("Home"), button("Next", () => {}, "primary"))
  assert.deepEqual([shell.el.hidden, shell.hud.hidden, shell.name], [false, true, "result"])
  assert.equal(shell.el.className, "screen result")
  assert.equal(text(), "Next")
  shell.show("looks", null, button("One"), false)
  assert.equal(shell.el.className, "screen page looks")
  assert.equal(shell.covered, true)
  assert.equal(shell.el.children.length, 1)
})

test("a sheet takes the focus and gives it back; a tap beside it closes it; what is under it is told once", () => {
  const { shell, button, text, page } = setup()
  shell.show("home", button("Play", () => {}, "primary"))
  let told = 0
  shell.openSheet(h("div", { class: "sheet-card" }, button("Back", () => {}, "primary")), () => (told += 1))
  assert.equal(text(), "Back")
  el(shell.sheet).click()
  assert.equal(shell.sheetOpen, false)
  assert.equal(text(), "Play")
  shell.closeSheet()
  assert.equal(told, 1)
  shell.openSheet(h("div", {}, button("Inside")))
  ;(page.all("button").at(-1) as FakeElement).click()
  assert.equal(shell.sheetOpen, true, "a tap on the sheet itself does not")
  shell.show("home", button("Play", () => {}, "primary"))
  assert.equal(shell.sheetOpen, false, "a new screen takes the sheet with it")
})

test("play takes an open sheet away: a round begun from the menu is not behind it", () => {
  const { shell, button } = setup()
  let told = 0
  shell.play("play")
  shell.openSheet(h("div", {}, button("Start again", () => shell.play("play"), "primary")), () => (told += 1))
  ;(el(shell.sheet).querySelector("button") as FakeElement).click()
  assert.deepEqual([shell.sheetOpen, shell.sheet.hidden, told, shell.el.hidden, shell.hud.hidden], [false, true, 1, true, false])
})

test("a button sounds, unless it has a sound of its own; a locked one does nothing", () => {
  const { shell, said } = setup()
  let n = 0
  const on = () => (n += 1)
  el(shell.button("a", { on })).click()
  el(shell.button("a", { on, quiet: true })).click()
  el(shell.button("a", { on, disabled: true })).click()
  assert.deepEqual([n, said], [2, ["press"]])
})

// ─── The keyboard ────────────────────────────────────────────────────────────

function keyed() {
  const all = setup()
  const log: string[] = []
  all.shell.keys({
    playing: () => all.shell.name === "play",
    play: (event) => {
      log.push(`play ${event.key}`)
      return event.key.startsWith("Arrow")
    },
    back: () => log.push("back"),
    go: () => all.shell.name === "home" && log.push("go") > 0,
  })
  return { ...all, log }
}

test("the ring shows once a key is used, and goes at a touch", () => {
  const { page } = keyed()
  page.press("q")
  assert.equal(page.html.attributes.has("data-keys"), true)
  page.touch()
  assert.equal(page.html.attributes.has("data-keys"), false)
})

test("in play the game has the keys; a HUD button keeps its Enter; an arrow takes the focus back to the play", () => {
  const { shell, page, log } = keyed()
  shell.play("play")
  let menus = 0
  const menu = shell.button("menu-btn", { on: () => (menus += 1) })
  shell.hud.append(menu)
  page.press("n")
  menu.focus()
  page.press("Enter")
  assert.deepEqual([log, menus], [["play n"], 1])
  assert.equal(page.press("ArrowUp").prevented, true)
  assert.equal(page.focused, el(shell.canvas))
  assert.deepEqual(log, ["play n", "play ArrowUp"])
})

test("Escape closes a sheet, else goes back; with a sheet up the play has no keys", () => {
  const { shell, page, log, button } = keyed()
  shell.play("play")
  shell.openSheet(h("div", {}, button("Back", () => {}, "primary")))
  page.press("ArrowUp")
  page.press("Escape")
  assert.deepEqual([log, shell.sheetOpen], [[], false])
  page.press("Escape")
  assert.deepEqual(log, ["back"])
})

test("the arrows walk the buttons that can be pressed; Enter with nothing in focus presses the main one", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, said, button, log, text } = keyed()
  let next = 0
  const list = [button("a"), button("b"), button("c", () => (next += 1), "primary")]
  list.forEach((b, i) => {
    el(b).spot = { left: i * 60, top: 0, width: 50, height: 50 }
  })
  ;(list[1] as HTMLButtonElement).disabled = true
  shell.show("result", ...list)
  list[0]?.focus()
  page.press("ArrowRight")
  assert.equal(text(), "c")
  page.press("ArrowRight")
  assert.deepEqual(said, ["step"], "nothing further: no sound")
  shell.canvas.focus()
  page.press(" ")
  assert.equal(next, 1)
  page.press("ArrowLeft")
  assert.equal(text(), "a", "from nowhere, to the first")
  shell.show("home")
  shell.canvas.focus()
  // A child who has seen the new screen.
  now += 1000
  page.press("Enter")
  assert.deepEqual(log, ["go"])
})

test("no key works while the host holds the game, after time is up, or with a shortcut's key down", () => {
  const { shell, page, emit, log } = keyed()
  shell.play("play")
  page.press("r", { metaKey: true })
  emit("pause")
  page.press("Escape")
  emit("resume")
  emit("time-up")
  page.press("Escape")
  assert.deepEqual(log, [])
})

// ─── After a problem ─────────────────────────────────────────────────────────

const moment = (over: ReturnType<typeof setup>, then: () => void, secondsAdded = 0) =>
  over.shell.moment("moment", (skip) => momentCard({ good: true, word: "A present!", art: null, secondsAdded, clock: () => null, skip }), 1.4, then)

test("the moment goes on by itself, or at a tap or a key, and only once", () => {
  for (const how of ["waits", "tap", "key"] as const) {
    const over = setup()
    over.shell.keys({ playing: () => false, play: () => false, back: () => {} })
    let went = 0
    moment(over, () => (went += 1))
    over.waits.run(1)
    assert.equal(went, 0)
    if (how === "tap") over.page.one(".moment-card")?.click()
    if (how === "key") over.page.press("Enter")
    over.waits.run(1)
    over.waits.run(5)
    assert.equal(went, 1, how)
  }
})

test("after time is up a moment leads nowhere; time added is shown as time", () => {
  const over = setup()
  moment(over, () => assert.fail("the end card has the screen"), 75)
  assert.equal(over.page.one(".more-time")?.textContent, "+1:15")
  over.state.over = true
  over.waits.run(2)
  over.page.one(".moment-card")?.click()
})

// ─── Pieces ──────────────────────────────────────────────────────────────────

test("tabs and pages keep the focus on themselves as the page is drawn again", () => {
  const { shell, page } = setup()
  const draw = (on: number): void => {
    shell.show("looks", topbar(tabs(shell, "named", [0, 1, 2].map((id) => ({ id, content: [`tab ${id}`] })), on, draw), closeButton(shell, "x", () => {})), pager(shell, { prev: "<", next: ">", title: "Fish", sub: "2 of 9", turn: () => draw(on) }))
  }
  draw(0)
  page.all(".tab")[2]?.click()
  assert.equal(page.focused?.textContent, "tab 2")
  assert.equal(page.focused?.getAttribute("aria-selected"), "true")
  page.one(".turn.nxt")?.click()
  assert.equal(page.focused?.getAttribute("aria-label"), "Next page")
})

test("a locked tile says what opens it, and cannot be pressed", () => {
  const { shell } = setup()
  const t = el(tile(shell, { id: "walk", art: null, name: "Walk", sub: "Best 9", locked: { art: null, text: "Hill 6", said: "opens after hill 6" }, on: () => assert.fail() }))
  t.click()
  assert.equal(t.getAttribute("aria-label"), "Walk: opens after hill 6")
  assert.equal(t.textContent, "WalkHill 6")
})

test("a look says what it needs and what it costs, and offers only what can be done", () => {
  const { shell } = setup()
  const look = (more: object) => el(lookCard(shell, { name: "Oak", art: null, on: false, have: false, check: () => "✓", goal: { art: null, have: 3, need: 10, what: "daisies" }, price: 100, action: null, format: String, words: { on: "up now", wear: "put up" }, take: () => {}, ...more }))
  assert.equal(look({}).getAttribute("aria-label"), "Oak: 3 of 10 daisies, or 100 points")
  assert.equal(look({}).disabled, true)
  assert.equal(look({}).querySelector(".price")?.classList.contains("short"), true)
  assert.equal(look({ action: "buy" }).querySelector(".price")?.classList.contains("short"), false)
  assert.equal(look({ price: null }).querySelector(".price"), null)
  assert.equal(look({ have: true, on: true, action: "wear" }).getAttribute("aria-label"), "Oak, up now")
  assert.equal(look({ have: true, action: "wear" }).querySelector(".look-foot")?.children.length, 0)
})

test("the offer comes and goes on the card, and the rest of the card is left alone", () => {
  const { shell, button } = setup()
  const card = resultCard("won", [cardTitle("All home!")], [cardActions(button("Next"))])
  const side = el(card).querySelector(".card-side")
  const sync = (can: boolean) => syncOffer(side as unknown as Element, can, () => shell.button("offer", { text: "Open it" }))
  const actions = side?.children[0]
  sync(true)
  sync(true)
  assert.deepEqual(side?.children.map((c) => c.className), ["card-actions", "offer"], "the free way on first")
  sync(false)
  assert.deepEqual(side?.children, [actions])
})

test("the end card shows what was done, and leaves out what was not", () => {
  setup()
  const rows = endRows([{ art: null, text: "Pairs", n: 12 }, { art: null, text: "Wins", n: 0 }, { art: null, text: "Hills", n: 2 }], (n) => `${n}!`)
  assert.deepEqual(rows.map((r) => r.textContent), ["Pairs12!", "Hills2!"])
})

test("clocks and bars", () => {
  setup()
  assert.deepEqual([0, 9, 75, 59.2, -4].map(clockText), ["0:00", "0:09", "1:15", "1:00", "0:00"])
  const width = (share: number, least?: number) => ((progressBar(share, least) as unknown as FakeElement).children[0] as FakeElement).style["width"]
  assert.deepEqual([width(0.5), width(0.02, 0.09), width(3)], ["50%", "9%", "100%"])
})

test("how to play is one moving picture, or its three moments side by side with reduced motion", () => {
  setup()
  const at: number[] = []
  const make = (calm: boolean) => howTo({ w: 100, h: 60, seconds: 2, label: "Match two", stills: [0.1, 0.5, 0.9], calm, paint: (_, t) => at.push(t) })
  assert.equal(make(false).el.children.length, 1)
  assert.equal(make(true).el.children.length, 3)
})

// ─── Rooms ───────────────────────────────────────────────────────────────────

const FRAMES = [[320, 568], [390, 844], [768, 1024], [1280, 800], [1366, 768], [568, 276], [832, 384]] as const

test("at every size the rooms are inside the safe area and clear of each other", () => {
  const inset = { top: 47, right: 20, bottom: 34, left: 20 }
  const inside = (r: Rect, w: number, hh: number) => r.w > 0 && r.h > 0 && r.x >= inset.left && r.y >= inset.top && r.x + r.w <= w - inset.right + 0.5 && r.y + r.h <= hh - inset.bottom + 0.5
  const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5
  for (const [w, hh] of FRAMES) {
    for (const [name, make] of [["play", playRooms], ["title", titleRooms]] as const) {
      const r = make(w, hh, inset)
      for (const which of ["bar", "strip", "area"] as const) assert.ok(inside(r[which], w, hh), `${name} ${which} ${w}x${hh} ${JSON.stringify(r[which])}`)
      assert.ok(apart(r.area, r.bar) && apart(r.area, r.strip), `${name} ${w}x${hh}`)
    }
  }
})

test("a grid takes the shape that makes its things biggest", () => {
  const room = (w: number, hh: number) => ({ x: 0, y: 0, w, h: hh })
  assert.deepEqual(bestGrid(12, room(400, 300)), { cols: 4, rows: 3, size: 100 })
  assert.deepEqual(bestGrid(12, room(300, 400)), { cols: 3, rows: 4, size: 100 })
  assert.deepEqual(bestGrid(7, room(700, 100)), { cols: 7, rows: 1, size: 100 })
})

// ─── The style sheet ─────────────────────────────────────────────────────────

const css = readFileSync(new URL("./shell.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")

test("the shell has no look: no color, no shadow, no font, no motion of its own", () => {
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|gradient\(|box-shadow|text-shadow|@keyframes|font-weight/)
  for (const [, value] of css.matchAll(/(?:^|[\s;])(?:color|background|font-family):\s*([^;]+);/g)) assert.match(value as string, /^(inherit|none|var\(--[a-z-]+\))$/)
})

test("every token it uses is one a game is told to set, and a theme that forgets one is found", () => {
  const own = new Set([...css.matchAll(/(--[a-z-]+)\s*:/g)].map((m) => m[1]))
  const used = new Set([...css.matchAll(/var\((--[a-z-]+)(,)?/g)].filter((m) => !m[2]).map((m) => m[1] as string))
  // Set by the shell itself: a room's place, an icon's own size.
  const placed = /^--((bar|strip)-[xywh]|n)$/
  assert.deepEqual([...used].filter((t) => !own.has(t) && !placed.test(t)).sort(), [...TOKENS].sort())
  assert.deepEqual(missingTokens(":root { --font: a; }").length, TOKENS.length - 1)
})

test("nothing reads env(), which is zero in a frame", () => assert.doesNotMatch(css, /env\(/))

test("a key held, or pressed again as a new screen comes up, does not go through it", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, log, button } = keyed()
  let next = 0
  const card = () => shell.show("result", button("Next", () => (next += 1), "primary"))
  shell.play("play")
  page.press("Enter")
  now += 60
  card()
  assert.equal(page.press("Enter", { repeat: true }).prevented, true)
  now += 100
  assert.equal(page.press("Enter").prevented, true, "tapped again, 100 ms after the card came")
  assert.equal(page.press(" ").prevented, true)
  assert.equal(next, 0)
  now += 500
  page.press("Enter", { repeat: true })
  assert.equal(next, 0, "a key still held presses nothing, however long")
  page.press("Enter")
  assert.equal(next, 1, "then it is meant")
  // The same screen drawn again takes a key at once, and so does one no key brought.
  card()
  page.press("Enter")
  assert.equal(next, 2)
  now += 3000
  shell.play("play")
  card()
  page.press("Enter")
  assert.equal(next, 3)
  // In play too: only a way repeats.
  shell.play("play")
  now += 1000
  page.press("Enter")
  const seen = log.length
  assert.equal(page.press("Enter", { repeat: true }).prevented, true)
  page.press("n", { repeat: true })
  assert.equal(log.length, seen)
  page.press("ArrowUp", { repeat: true })
  assert.equal(log.at(-1), "play ArrowUp")
})

test("Enter or Space held from the title goes no further than the first thing it pressed, through every screen", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button } = keyed()
  const pressed: string[] = []
  const chain = ["home", "result", "moment", "looks"] as const
  const show = (i: number): void => shell.show(chain[i % 4] as Name, button(`${i}`, () => {
    pressed.push(chain[i % 4] as string)
    show(i + 1)
  }, "primary"))
  for (const key of ["Enter", " "]) {
    show(1)
    now += 2000
    pressed.length = 0
    page.press(key, { held: true })
    for (let i = 0; i < 200; i++) {
      now += 33
      page.press(key, { repeat: true })
    }
    page.lift(key)
    assert.deepEqual(pressed, ["result"], key)
    now += 2000
  }
})

test("a double tap presses one thing: the second falls on the new screen, on a sheet, and on what a closed sheet uncovers", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button } = setup()
  const at = { x: 200, y: 400 }
  const front = () => page.one("button.primary") as FakeElement
  let next = 0
  const result = () => shell.show("result", button("Next", () => (next += 1), "primary"))
  shell.show("home", button("Play", result, "primary"))
  now += 1000
  page.tap(front(), at)
  now += 200
  page.tap(front(), at)
  assert.equal(next, 0)
  page.tap(front(), { x: 60, y: 60 })
  assert.equal(next, 1, "somewhere else is meant")
  now += 500
  page.tap(front(), at)
  assert.equal(next, 2)
})

test("a locked button does nothing, however the click came: a script's click reaches a disabled one", () => {
  const { shell, page, said } = setup()
  let opened = 0
  const locked = shell.button("rival", { on: () => (opened += 1), disabled: true })
  shell.show("result", locked)
  page.tapAgain(el(locked), { x: 200, y: 400 })
  assert.deepEqual([opened, said], [0, []])
  locked.disabled = false
  page.tapAgain(el(locked), { x: 20, y: 20 })
  assert.equal(opened, 1, "unlocked, it opens")
})

test("the click the pack SDK makes of a quick second tap falls on a new screen too", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button } = setup()
  const at = { x: 200, y: 400, id: 5 }
  const front = () => page.one("button.primary") as FakeElement
  let next = 0
  shell.show("home", button("Play", () => shell.show("result", button("Next", () => (next += 1), "primary")), "primary"))
  now += 1000
  page.tap(front(), at)
  now += 200
  page.tapAgain(front(), { ...at, id: 6 })
  assert.equal(next, 0)
  now += 1000
  page.tapAgain(front(), { ...at, id: 7 })
  assert.equal(next, 1)
})

test("the first move of play is the child's, wherever and however soon it comes: a finger, a hold, a key", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button, log } = keyed()
  const at = { x: 200, y: 400 }
  const front = () => page.one("button.primary") as FakeElement
  const canvas: string[] = []
  for (const type of ["pointerdown", "pointerup"]) el(shell.canvas).addEventListener(type, () => canvas.push(type))
  const title = (settle = false) => {
    shell.show("home", button("Play", () => shell.play("play", { settle }), "primary"))
    now += 1000
    canvas.length = 0
    log.length = 0
  }
  title()
  page.tap(front(), at)
  now += 60
  page.tap(el(shell.canvas), at)
  assert.deepEqual(canvas, ["pointerdown", "pointerup"], "in the very place Play was")
  // By key: Enter on Play, then Space to jump.
  title()
  front().focus()
  page.press("Enter", { held: true })
  now += 30
  page.press("Enter", { repeat: true })
  assert.deepEqual(log, [], "the Enter that pressed Play is still down")
  page.lift("Enter")
  now += 30
  page.press("Enter")
  page.press(" ")
  assert.deepEqual(log, ["play Enter", "play  "])
  // Out of the menu, the same.
  now += 1000
  shell.openSheet(h("div", {}, button("Keep going", () => shell.closeSheet(), "primary")))
  now += 1000
  canvas.length = 0
  page.tap(front(), at)
  now += 60
  page.tap(el(shell.canvas), at)
  assert.equal(canvas.length, 2)
  // A game may ask for the wait, where a stray tap would cost something.
  title(true)
  page.tap(front(), at)
  now += 60
  page.tap(el(shell.canvas), at)
  assert.deepEqual(canvas.filter((c) => c === "pointerdown"), [])
  now += 500
  page.tap(el(shell.canvas), at)
  assert.ok(canvas.includes("pointerdown"))
})

test("a finger that was down as play began does not press it, and the other thumb does", () => {
  const { shell, page, button } = setup()
  let clicks = 0
  el(shell.canvas).addEventListener("click", () => (clicks += 1))
  shell.show("home", button("Play"))
  page.tap(el(shell.canvas), { x: 50, y: 500, id: 1 }, () => shell.play("play"))
  assert.equal(clicks, 0)
  page.tap(el(shell.canvas), { x: 50, y: 500, id: 2 })
  assert.equal(clicks, 1)
})

test("a new card is a new card under the same name; the same one drawn again is not", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button } = keyed()
  let next = 0
  const card = (still: boolean) => shell.show("result", resultCard("walk", [], [button("Next", () => (next += 1), "primary")], still))
  shell.show("result", resultCard("dark", [], [button("Head home", () => card(false), "primary")]))
  now += 1000
  page.press("Enter")
  now += 100
  page.press("Enter")
  assert.equal(next, 0, "what the new card says is seen first")
  now += 500
  card(true)
  page.press("Enter")
  assert.equal(next, 1)
})

test("Space presses as it comes up: held long, then tapped again, it does not go through the card it brought", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button } = keyed()
  let next = 0
  shell.show("home", button("Play", () => shell.show("result", button("Next", () => (next += 1), "primary")), "primary"))
  now += 1000
  page.press(" ", { held: true })
  now += 700
  page.lift(" ")
  assert.equal(shell.name, "result")
  now += 100
  page.press(" ")
  assert.equal(next, 0)
  now += 500
  page.press(" ")
  assert.equal(next, 1)
})

test("a finger down as a card comes up under it does not press the card", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button } = setup()
  let next = 0
  shell.play("play")
  const over = button("Next", () => (next += 1), "primary")
  page.tap(el(over), { x: 10, y: 10 }, () => shell.show("result", over))
  assert.equal(next, 0)
  now += 500
  page.tap(el(over), { x: 300, y: 10 })
  assert.equal(next, 1)
})

test("a child still tapping about the play as a card comes up presses nothing on it", (t) => {
  let now = 1000
  t.mock.method(performance, "now", () => now)
  const { shell, page, button } = setup()
  let asked = 0
  shell.play("play")
  page.tap(el(shell.canvas), { x: 60, y: 60 })
  now += 20
  shell.show("result", h("div", { class: "card" }, button("Light", () => (asked += 1), "offer")))
  for (const [x, wait] of [[200, 250], [330, 300], [210, 300]] as const) {
    now += wait
    page.tap(page.one(".offer") as FakeElement, { x, y: 500 })
  }
  assert.equal(asked, 0)
  now += 600
  page.tap(page.one(".offer") as FakeElement, { x: 200, y: 500 })
  assert.equal(asked, 1)
})
