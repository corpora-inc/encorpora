// The game itself, on a page with no browser: what a quick child, a held key,
// a sliding finger and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult, Settings } from "../../../../kit/src/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import type { Rect } from "../../../../parts/shell/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import type { Line } from "../core/logic.ts"
import { kindsOf, type Picture, PICTURES } from "../core/pictures.ts"
import { type Hint, pictureFor } from "../core/round.ts"
import { SAVE, type SaveData, TAUGHT } from "../save.ts"
import { startGame } from "./app.ts"
import { Sound } from "./sound.ts"
import { CLEAN, NEW, UNAIDED, WOKEN } from "./words.ts"

type Hook = { plant: (cell: number) => void; win: () => void; card: (id: string, line: string, news: readonly string[]) => void; start: (id: string) => void; state: () => { told: number; manner: string; glow: number; stirs: number; asleep: number; lesson: readonly number[] | null; shows: number | null; two: boolean; tool: string; troupe: { x: number; y: number; hop: number }[] | null; lit: Line | null; looks: number; leans: number; cells: string; id: string; hint: Hint | null; box: Rect | null; tight: boolean } }

function open(load?: Promise<LoadResult>, save?: SaveData, settings: Partial<Settings> = {}) {
  const page = fakePage()
  // Drawing goes nowhere; whatever is made of the pen is another pen.
  const pen: unknown = new Proxy(() => {}, { get: (_, k) => (k === "width" ? 10 : () => pen), set: () => true, apply: () => pen })
  /** What the pen on the pond is told, word for word, in the frame that is looked at. */
  let ink: string[] | null = null
  const told = (a: unknown) => (typeof a === "number" ? a.toFixed(2) : typeof a === "string" ? a : "")
  const paper: unknown = new Proxy({}, {
    get: (_, k) => (...args: unknown[]) => {
      ink?.push(`${String(k)} ${args.map(told).join(" ")}`)
      return { addColorStop: () => {} }
    },
    set: (_, k, v) => {
      ink?.push(`${String(k)} ${told(v)}`)
      return true
    },
  })
  FakeElement.prototype.getContext = function () {
    return ((this as unknown as FakeElement).className === "stage" ? paper : pen) as null
  }
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade({ settings })
  if (load) fake.arcade.saves.load = () => load
  if (save) fake.answers.load.push({ ok: true, save: { data: save as unknown as Json, revision: 1 } })
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  const canvas = page.one("canvas") as FakeElement
  /** A finger through the middles of these squares. */
  const drag = (cells: readonly number[], pointerType = "touch") => {
    const { box, cells: all } = hook().state()
    const n = Math.sqrt(all.length)
    const at = (i: number) => ({ clientX: (box?.x ?? 0) + ((i % n) + 0.5) * ((box?.w ?? 0) / n), clientY: (box?.y ?? 0) + (Math.floor(i / n) + 0.5) * ((box?.h ?? 0) / n) })
    const send = (type: string, i: number) => {
      for (const l of canvas.listeners.get(type) ?? []) l({ ...at(i), pointerId: 1, pointerType, button: 0, buttons: 1, timeStamp: 0 } as never)
    }
    send("pointerdown", cells[0] as number)
    for (const c of cells.slice(1)) send("pointermove", c)
    send("pointerup", cells[cells.length - 1] as number)
  }
  /** The next frame, as it is drawn. */
  const frame = () => {
    ink = []
    fake.frames(1 / 60)
    const drawn = ink.join("\n")
    ink = null
    return drawn
  }
  const send = (type: string, cell: number, pointerType = "touch") => {
    const { box, cells: all } = hook().state()
    const n = Math.sqrt(all.length)
    for (const l of canvas.listeners.get(type) ?? []) l({ clientX: (box?.x ?? 0) + ((cell % n) + 0.5) * ((box?.w ?? 0) / n), clientY: (box?.y ?? 0) + (Math.floor(cell / n) + 0.5) * ((box?.h ?? 0) / n), pointerId: 1, pointerType, button: 0, buttons: 1, timeStamp: 0 } as never)
  }
  return { ...fake, page, settle, hook, drag, canvas, frame, send }
}
const later = (more: Partial<SaveData> = {}): SaveData => ({ ...SAVE.empty(), met: { spark: 3, shell: 3 }, rounds: 2, seen: TAUGHT, ...more })

test("Play tapped before the save has come starts the child's own next pond, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, hook, stored } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  release({ ok: true, save: { data: later({ pad: "moon", gifts: ["pad:moon"] }) as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(hook().state().id, "minnow")
  assert.ok(!stored<SaveData>() || stored<SaveData>()?.pad === "moon")
})

test("the first pond: a new child follows the hand, and a wrong square first spoils nothing", async () => {
  const { page, settle, hook, drag, frames, stored } = open()
  await settle()
  page.one(".play")?.click()
  assert.equal(hook().state().id, "spark")
  assert.equal(page.all(".tool").length, 0)
  drag([0])
  assert.equal(hook().state().cells[0], "3")
  for (let k = 0; k < 9 && hook().state().hint; k++) drag(hook().state().hint?.found ?? [])
  frames(4)
  await settle()
  assert.ok(page.one(".met-card"))
  assert.ok(!(CLEAN as readonly string[]).includes(page.one(".card-said")?.textContent ?? ""), "the hand showed it: not all by yourself")
  assert.equal(stored<SaveData>()?.met["spark"], 3)
})

test("one stroke plants a run along its line: straying plants nothing beside it, and a slip ends it", async () => {
  const { settle, hook, drag, page } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  // Minnow's third row is all pads. The finger is quick, and wanders to the next row at the end.
  drag([10, 14, 19])
  assert.equal(hook().state().cells.slice(10, 15), "11111")
  assert.equal(hook().state().cells[19], "0")
  // Its first row: water, water, pad, pad, water.
  drag([0, 4])
  assert.equal(hook().state().cells.slice(0, 5), "33000", "the second column was finished already, so its water is still")
})

test("on a phone's ten by ten the first touch only looks; a mouse plants at once", async () => {
  const { settle, hook, drag, page } = open(undefined, later())
  await settle()
  hook().start("otter")
  assert.equal(hook().state().tight, true)
  drag([0])
  assert.ok(!/[13]/.test(hook().state().cells[0] ?? ""), "looked")
  drag([0])
  assert.equal(hook().state().cells[0], "3")
  drag([10, 19], "mouse")
  assert.equal(hook().state().cells.slice(10, 12), "30")
  assert.ok(page.one(".tool.hint"))
})

test("the hint lights a line, then shows a square, then points there again: only the square counts, and the child plants it", async () => {
  const { settle, hook, page, drag } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  const before = hook().state().cells
  const press = () => page.one(".tool.hint")?.click()
  press()
  assert.deepEqual([hook().state().told, hook().state().leans, hook().state().cells], [1, 0, before])
  assert.ok(hook().state().lit)
  press()
  assert.deepEqual([hook().state().told, hook().state().leans, hook().state().cells], [2, 1, before])
  for (let i = 0; i < 5; i++) press()
  assert.deepEqual([hook().state().told, hook().state().leans, hook().state().cells], [2, 1, before])
  const { hint } = hook().state()
  drag([hint?.cell as number])
  assert.equal(hook().state().cells[hint?.cell as number], "1")
  assert.equal(hook().state().told, 0)
})

test("the hint button pressed for ever plants nothing, in one kind and in two, and points at the tool that is wanted", async () => {
  const { settle, hook, page } = open(undefined, later({ seen: 7 }))
  await settle()
  for (const id of ["minnow", "grebe", "ladybird"]) {
    hook().start(id)
    for (let i = 0; i < 200; i++) page.one(".tool.hint")?.click()
    assert.doesNotMatch(hook().state().cells, /[14]/, id)
  }
  // The other kind in hand, and a plain pad is shown.
  page.one(".tool.other")?.click()
  assert.equal(hook().state().hint?.kind, "pad")
  assert.ok(page.one(".tool.pad")?.classList.contains("beckon"))
})

test("a visit with nothing planted is stored when time runs out: a new child's save is there to come back to", async () => {
  const { settle, page, emit, stored } = open()
  await settle()
  page.one(".play")?.click()
  emit("time-up")
  await settle()
  assert.deepEqual(stored<SaveData>()?.met, {})
})

test("the walk's longest card shows what it is given", async () => {
  const { settle, hook, page } = open(undefined, later())
  await settle()
  hook().card("emperor", "Hello down there!", ["pond:deep", "swim:tower"])
  assert.equal(page.one(".card-title")?.textContent, "Emperor dragonfly")
  assert.equal(page.all(".news").length, 2)
})

test("what the hint showed is done by hand: the next press is a new hint, and puts nothing back", async () => {
  const { settle, hook, page, drag } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  const press = (name: string) => page.one(`.tool.${name}`)?.click()
  // Minnow's third square belongs to it: a pebble there is wrong.
  press("pebble")
  drag([2])
  press("hint")
  press("hint")
  drag([2])
  assert.equal(hook().state().cells[2], "0")
  assert.equal(hook().state().told, 0)
  press("hint")
  assert.equal(hook().state().cells[2], "0", "the pebble does not come back")
  assert.equal(hook().state().leans, 1)
  // The same with a pad: planted by hand after it was shown.
  press("pad")
  press("hint")
  const shown = hook().state().hint?.cell as number
  drag([shown])
  const { cells, leans } = hook().state()
  press("hint")
  assert.deepEqual([hook().state().cells, hook().state().leans, hook().state().told], [cells, leans, 1])
})

test("following the light for every pad is not all by yourself; with no help it is said", async () => {
  for (const helped of [true, false]) {
    const { settle, hook, page, drag, frames } = open(undefined, later())
    await settle()
    page.one(".play")?.click()
    for (let k = 0; k < 40 && hook().state().hint; k++) {
      if (helped) page.one(".tool.hint")?.click()
      const next = hook().state().hint
      if (next?.kind === "pad") drag([next.cell])
      else if (next) {
        page.one(".tool.pebble")?.click()
        drag([next.cell])
        page.one(".tool.pad")?.click()
      }
    }
    frames(4)
    const said = page.one(".card-said")?.textContent ?? ""
    assert.ok(said !== "")
    assert.equal(([...CLEAN, ...UNAIDED] as readonly string[]).includes(said), !helped, said)
  }
})

test("two slips close together light a line that can be worked out", async () => {
  const { settle, hook, page, drag } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  drag([0])
  assert.equal(hook().state().lit, null)
  drag([1])
  assert.ok(hook().state().lit)
  assert.equal(hook().state().told, 0)
})

test("a finger on a number lights its line and plants nothing", async () => {
  const { settle, hook, page, canvas } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  const { box, cells } = hook().state()
  for (const l of canvas.listeners.get("pointerdown") ?? []) l({ clientX: (box?.x ?? 0) - 8, clientY: (box?.y ?? 0) + 5, pointerId: 1, pointerType: "touch", button: 0, buttons: 1, timeStamp: 0 } as never)
  assert.equal(hook().state().cells, cells)
  assert.deepEqual(hook().state().lit, { axis: "row", at: 0 })
})

test("on a small phone's ten a stroke is laid out, and planted where it lifts: one square too far is drawn back", async () => {
  const { settle, hook, drag } = open(undefined, later())
  await settle()
  hook().start("otter")
  // Its third row: water, a run of eight, water.
  drag([21])
  drag([21, 25, 29, 28])
  assert.equal(hook().state().cells.slice(20, 30), "0111111110".replace(/0/g, "3"))
  assert.equal(hook().state().looks, 0)
})

test("a pond left half planted is there again: by the menu, by time, and with nothing lost", async () => {
  for (const how of ["menu", "time"] as const) {
    const { settle, hook, page, stored, drag, emit } = open(undefined, later())
    await settle()
    page.one(".play")?.click()
    drag([10, 14])
    const { cells } = hook().state()
    if (how === "time") emit("time-up")
    else {
      page.one(".menu-btn")?.click()
      page.all("button").find((b) => b.textContent === "Home")?.click()
      page.one(".play")?.click()
      assert.equal(hook().state().cells, cells)
    }
    await settle()
    assert.equal(stored<SaveData>()?.open[0]?.cells, cells)
  }
})

test("the last pad and time up a moment later: the creature is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8]) {
    const { page, of, settle, stored, emit, frames, hook } = open()
    await settle()
    page.one(".play")?.click()
    hook().win()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.met["spark"], 3, `${wait} s`)
    assert.equal(stored<SaveData>()?.rounds, 1)
    assert.deepEqual(of("round.end").map((c) => c.input), [3])
    assert.ok(page.one(".end-card"))
  }
})

test("Enter held from the title starts one pond, and presses nothing after it", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  assert.equal(hook().state().cells, "000000000")
  hook().win()
  frames(4)
  held()
  assert.ok(page.one(".met-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("by keys alone: a whole pond, a pebble and the hint", async () => {
  const { page, settle, hook, frames } = open(undefined, later())
  await settle()
  page.press("Enter")
  assert.equal(hook().state().id, "minnow")
  await new Promise((resolve) => setTimeout(resolve, 480))
  let at = 0
  page.press("ArrowRight")
  const go = (to: number) => {
    for (; at % 5 < to % 5; at++) page.press("ArrowRight")
    for (; at % 5 > to % 5; at--) page.press("ArrowLeft")
    for (; at < to; at += 5) page.press("ArrowDown")
    for (; at > to; at -= 5) page.press("ArrowUp")
  }
  page.press("x")
  assert.equal(hook().state().cells[0], "2")
  page.press("h")
  page.press("h")
  for (let k = 0; k < 40; k++) {
    const h = hook().state().hint
    if (!h) break
    go(h.cell)
    page.press(h.kind === "pad" ? " " : "x")
  }
  frames(4)
  assert.ok(page.one(".met-card"))
})

test("every page opens, and a basket is opened and shown", async () => {
  const { page, settle, frames, hook } = open(undefined, later({ rests: 2, met: { spark: 3, shell: 2, koi: 1 }, koi: 2 }))
  await settle()
  for (const [tile, screen] of [["book", ".leaves"], ["strangers", ".sizes-grid"], ["looks", ".look-grid"]] as const) {
    page.one(`.tile.${tile}`)?.click()
    assert.ok(page.one(screen), tile)
    page.press("Escape")
  }
  page.one(".tile.strangers")?.click()
  page.all(".size")[2]?.click()
  assert.equal(hook().state().id, "v1x10")
  hook().win()
  frames(4)
  page.one(".offer")?.click()
  await settle()
  assert.ok(page.one(".moment-card"))
  frames(3)
  assert.ok(page.one(".met-card"))
  // The stranger is a friend now, with a page in the book.
  page.all("button").find((b) => b.getAttribute("aria-label") === "Home")?.click()
  page.one(".tile.book")?.click()
  page.all(".tab")[4]?.click()
  assert.equal(page.all(".leafing").length, 1)
})

test("tired of this one: someone else comes, no larger, and this one waits", async () => {
  const { page, settle, hook, drag } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  drag([10, 14])
  const press = (text: string) => page.all("button").find((b) => b.textContent === text)?.click()
  page.one(".menu-btn")?.click()
  press("Someone else")
  assert.equal(hook().state().id, "v1x5")
  drag([12])
  page.one(".menu-btn")?.click()
  press("Home")
  page.one(".play")?.click()
  assert.equal(hook().state().id, "v1x5", "Play does not go back to it by itself")
  hook().start("minnow")
  assert.equal(hook().state().cells.slice(10, 15), "11111")
})

test("it plays itself for the checks: ponds begin, end with a score, and the next begins", async () => {
  const { settle, frames, of } = open(undefined, undefined, { pilot: true })
  await settle()
  for (let i = 0; i < 150; i++) {
    frames(1)
    if (i % 10 === 0) await settle()
  }
  assert.ok(of("round.end").length >= 5, `${of("round.end").length} ponds`)
  assert.ok(of("round.end").every((c) => c.input === 3))
})

test("random hands: no error, no pond that cannot be gone on with, and a pond always begins again", async () => {
  for (let seed = 1; seed <= 6; seed++) {
    const rng = new Rng(seed)
    const { page, settle, hook, drag, frames, emit, state } = open(undefined, later({ rests: seed % 4, rounds: 10 * seed, met: { spark: 3, koi: 2, otter: 1 } }))
    await settle()
    for (let i = 0; i < 700; i++) {
      const roll = rng.next()
      const n = hook().state().cells.length
      if (roll < 0.35 && n > 0) drag(Array.from({ length: 1 + rng.int(4) }, () => rng.int(n)), rng.chance(0.5) ? "touch" : "mouse")
      else if (roll < 0.6) rng.pick(page.all("button:not(:disabled)"))?.click()
      else if (roll < 0.8) page.press(rng.pick(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Enter", "x", "h", "Escape"]))
      else if (roll < 0.83) {
        emit("pause")
        if (n > 0) drag([0, 1])
        emit("resume")
      } else frames(rng.next() * 2)
      if (i % 20 === 0) await settle()
      assert.equal(state.over, false)
    }
    page.press("Escape")
    for (let k = 0; k < 40 && hook().state().id === ""; k++) {
      const next = page.one(".play") ?? page.one("button.primary") ?? page.one(".moment-card") ?? page.one(".close-x")
      next?.click()
      await settle()
      frames(0.5)
    }
    assert.notEqual(hook().state().id, "", `seed ${seed}`)
    if (page.one(".menu")) page.press("Escape")
    hook().win()
    frames(4)
    assert.ok(page.one(".met-card"), `seed ${seed}`)
  }
})

test("a child who waits is shown where to look, and is never told of a wrong pebble unasked", async () => {
  const { settle, hook, page, drag, frames } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  page.one(".tool.pebble")?.click()
  drag([2])
  frames(12)
  assert.equal(hook().state().hint?.kind, "lift")
  assert.equal(hook().state().lit, null)
  drag([2])
  frames(12)
  assert.ok(hook().state().lit)
})

test("what a pebble is for is shown once, on water the numbers prove, and not again after one is put down", async () => {
  const { settle, page, hook, frames, drag, stored } = open(undefined, later({ rounds: 5 }))
  await settle()
  hook().start("dragonfly")
  assert.ok(page.one(".tool.beckon"))
  drag([0, 4])
  frames(3)
  assert.equal(hook().state().shows, null, "there is time to think first")
  frames(4)
  const { shows } = hook().state()
  assert.ok(shows !== null)
  page.one(".tool.pebble")?.click()
  drag([shows as number])
  assert.equal(hook().state().cells[shows as number], "2")
  assert.equal(page.one(".tool.beckon"), null)
  frames(6)
  assert.equal(hook().state().shows, null)
  await settle()
  assert.equal((stored<SaveData>()?.seen ?? 0) & 2, 2)
})

test("by keys the hint button keeps the focus, so pressing it again asks again and plants nothing", async () => {
  const { settle, page, hook } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  const button = page.one(".tool.hint")
  button?.focus()
  button?.click()
  assert.equal(page.focused, button)
  assert.ok(button?.isConnected)
  button?.click()
  assert.equal(hook().state().told, 2)
  assert.ok(!hook().state().cells.includes("1"))
})

test("the first pond of two kinds: the tool that is wanted beckons, and a child who follows it learns both", async () => {
  const { settle, page, hook, drag, frames, stored } = open(undefined, later({ seen: 3, rounds: 20 }))
  await settle()
  hook().start("ladybird")
  assert.equal(page.all(".tool").length, 4)
  // Its second row is two, a spot, two: the hand shows one run of one kind.
  assert.deepEqual(hook().state().lesson, [5, 6])
  const used = new Set<string>()
  for (let k = 0; k < 30 && hook().state().hint; k++) {
    const beckons = page.one(".tool.beckon")
    beckons?.click()
    used.add(hook().state().tool)
    drag([hook().state().hint?.cell as number])
  }
  assert.ok(used.has("pad") && used.has("other"))
  frames(4)
  await settle()
  assert.ok(page.one(".met-card"))
  assert.equal(stored<SaveData>()?.met["ladybird"], 3)
  assert.equal((stored<SaveData>()?.seen ?? 0) & 4, 4)
})

test("the wrong kind sinks and the right one comes up; a stroke of one kind ends there", async () => {
  const { settle, hook, drag, page } = open(undefined, later({ seen: 7 }))
  await settle()
  hook().start("ladybird")
  // Its second row is pad, pad, spot, pad, pad.
  drag([5, 9])
  assert.equal(hook().state().cells.slice(5, 10), "11400")
  page.one(".tool.other")?.click()
  drag([12])
  assert.equal(hook().state().cells[12], "4")
})

test("friends together: those still to come are waited for, the whole company answers a finger, and the way out works", async () => {
  const save = later({ met: { spark: 3, shell: 3, frog: 1, toad: 1, treefrog: 1, duck: 1 } })
  const { settle, page, hook, frames, canvas } = open(undefined, save)
  await settle()
  page.one(".tile.swim")?.click()
  assert.equal(page.one(".swim-name")?.textContent, "Frog song")
  assert.equal(hook().state().troupe?.length, 3)
  frames(1)
  for (const l of canvas.listeners.get("pointerdown") ?? []) l({ clientX: 100, clientY: 300, pointerId: 1, pointerType: "touch", button: 0, buttons: 1, timeStamp: 0 } as never)
  frames(0.2)
  assert.ok(hook().state().troupe?.some((p) => p.hop > 0.5))
  page.all(".turn")[1]?.click()
  assert.match(page.one(".swim-name")?.textContent ?? "", /1 of 5/)
  for (let i = 0; i < 20; i++) {
    page.all(".turn")[1]?.click()
    frames(0.3)
  }
  page.press("Escape")
  assert.ok(page.one(".play"))
})

test("one first touch on small squares sounds once, however it is held; another square sounds again", async () => {
  const { settle, hook, drag } = open(undefined, later())
  await settle()
  const { lift } = Sound.prototype
  let heard = 0
  Sound.prototype.lift = () => {
    heard += 1
  }
  try {
    hook().start("otter")
    drag([21])
    assert.equal(heard, 1)
    drag([45, 45, 45])
    assert.equal(heard, 2)
  } finally {
    Sound.prototype.lift = lift
  }
})

test("ten ponds with long pauses and never a pebble: its lesson comes twice in all, and what was done alone is said to be", async () => {
  const { settle, hook, page, drag, frames } = open(undefined, later({ rounds: 10, seen: 125 & ~2 & ~24 }))
  await settle()
  let shown = 0
  let clean = 0
  /** Lines that say nobody helped, after a pond in which a square was shown. */
  const untrue: string[] = []
  for (const id of ["minnow", "frog", "crab", "turtle", "swan", "clam", "beetle", "jelly", "tadpole", "moth"]) {
    hook().start(id)
    let was: number | null = null
    const before = shown
    for (let k = 0; k < 60 && hook().state().hint; k++) {
      frames(8)
      const { shows, hint } = hook().state()
      if (shows !== null && was === null) shown += 1
      was = shows
      if (hint?.kind === "pad") for (const cell of hint.found) drag([cell])
      else if (hint) {
        // Worked out with no pebble: what follows from this water is planted.
        const next = Array.from(hook().state().cells).findIndex((c, i) => c === "0" && answerOf(id)[i])
        drag([next])
      }
    }
    frames(4)
    const line = page.one(".card-said")?.textContent ?? ""
    if (([...CLEAN, ...UNAIDED] as readonly string[]).includes(line)) clean += 1
    if (shown > before && (UNAIDED as readonly string[]).includes(line)) untrue.push(line)
  }
  assert.equal(shown, 2)
  assert.equal(clean, 10)
  assert.deepEqual(untrue, [])
})
const answerOf = (id: string) => kindsOf(pictureFor(id) as Picture)

test("on a small phone's ten a finger that slides from its first touch plants the run it lays, and back where it began it only looks", async () => {
  const { settle, hook, drag } = open(undefined, later())
  await settle()
  hook().start("otter")
  // Its third row: water, a run of eight, water.
  drag([21, 24, 29, 28])
  assert.equal(hook().state().cells.slice(20, 30), "3111111113")
  assert.equal(hook().state().glow, 3)
  const before = hook().state().cells
  drag([31, 35, 31])
  assert.equal(hook().state().cells, before)
})

test("forty reveals: a dozen ways to go home and more, and never two alike running", async () => {
  const { settle, hook, frames } = open(undefined, later())
  await settle()
  const seen: string[] = []
  for (const id of [...PICTURES.slice(0, 32).map((p) => p.id), ...Array.from({ length: 8 }, (_, i) => `v${i + 1}x8`)]) {
    hook().start(id)
    hook().win()
    seen.push(hook().state().manner)
    frames(4)
  }
  const [comes, goes] = [0, 1].map((k) => seen.map((s) => s.split(" ")[k] as string)) as [string[], string[]]
  assert.ok(new Set(goes).size >= 12, [...new Set(goes)].join())
  assert.equal(new Set(comes).size, 5)
  for (const list of [comes, goes]) for (const [i, s] of list.entries()) assert.notEqual(s, list[i + 1])
  // A new child's first four, all told apart.
  assert.equal(new Set(goes.slice(0, 4)).size, 4)
})

test("a creature met again is not a new friend on the card or at the end, and a locked pad counts friends", async () => {
  const { settle, hook, page, frames, emit } = open(undefined, later({ met: { spark: 3, shell: 3, frog: 2 } }))
  await settle()
  const lines = new Set<string>()
  for (let i = 0; i < 12; i++) {
    hook().start("frog")
    // Wrong ones first, so that the card speaks of who came.
    for (const cell of [1, 2, 3, 15, 19, 22]) hook().plant(cell)
    hook().win()
    frames(4)
    lines.add(page.one(".card-said")?.textContent ?? "")
  }
  assert.ok(lines.size > 5 && [...lines].every((l) => !(NEW as readonly string[]).includes(l)), [...lines].join(" "))
  page.all("button").find((b) => b.getAttribute("aria-label") === "Home")?.click()
  page.one(".tile.looks")?.click()
  assert.ok(page.all(".look").some((b) => /of 28 friends/.test(b.getAttribute("aria-label") ?? "")))
  emit("time-up")
  const rows = page.all(".end-row").map((r) => r.textContent)
  assert.ok(rows.some((r) => r === "Friends seen again12") && !rows.some((r) => r.startsWith("Friends found")), rows.join())
})

test("a firefly that wakes is seen to wake, and the card says so", async () => {
  const { settle, hook, page, frames } = open(undefined, later({ seen: 127, rounds: 30 }))
  await settle()
  hook().start("grebe")
  const water = (kindsOf(pictureFor("grebe") as Picture)).flatMap((on, i) => (on ? [] : [i]))
  for (const cell of water.slice(0, 2)) hook().plant(cell)
  assert.equal(hook().state().glow, 2)
  for (let k = 0; k < 40 && hook().state().glow < 3; k++) {
    const h = hook().state().hint
    if (h?.kind === "pad") hook().plant(h.cell)
    else if (h) for (let i = 0; i < 3; i++) page.one(".tool.hint")?.click()
  }
  assert.equal(page.all(".hud-flies .woke, .woke").length, 1)
  hook().win()
  frames(4)
  assert.ok((WOKEN as readonly string[]).includes(page.one(".card-said")?.textContent ?? ""))
})

test("the first pond with a number asleep, and the first with one in a ring, are shown a run at a time", async () => {
  const { settle, hook } = open(undefined, later({ seen: 7, rounds: 40 }))
  await settle()
  for (const id of ["s1x5", "r2x5"]) {
    hook().start(id)
    assert.ok((hook().state().lesson?.length ?? 0) > 0, id)
    hook().win()
    hook().start(id)
    assert.equal(hook().state().lesson, null, id)
  }
})

test("a press shows in the very next frame: a pad, a slip, a look, a number, a pebble lifted, and each square of a stroke", async () => {
  /** The same pond, twice, to the same moment: in one of them the hand does something. */
  const differs = async (id: string, before: (g: ReturnType<typeof open>) => void, hand: (g: ReturnType<typeof open>) => void) => {
    const drawn: string[] = []
    for (const does of [false, true]) {
      const g = open(undefined, later({ seen: 127, rounds: 30 }))
      await g.settle()
      g.hook().start(id)
      before(g)
      for (let i = 0; i < 5; i++) g.frame()
      if (does) hand(g)
      drawn.push(g.frame())
    }
    return drawn[0] !== drawn[1]
  }
  const none = () => {}
  assert.equal(await differs("grebe", none, none), false, "the two are the same when nothing is done")
  assert.ok(await differs("frog", none, (g) => g.send("pointerdown", 5)), "a pad")
  assert.ok(await differs("frog", none, (g) => g.send("pointerdown", 1)), "a slip")
  assert.ok(await differs("otter", none, (g) => g.send("pointerdown", 45)), "a look on small squares")
  assert.ok(await differs("frog", (g) => g.send("pointerdown", 5), (g) => g.send("pointermove", 6)), "the next square of a stroke")
  assert.ok(await differs("otter", (g) => g.send("pointerdown", 21), (g) => g.send("pointermove", 25)), "a stroke laid out by sliding")
  assert.ok(await differs("frog", none, (g) => {
    const { box } = g.hook().state()
    for (const l of g.canvas.listeners.get("pointerdown") ?? []) l({ clientX: (box?.x ?? 0) - 8, clientY: (box?.y ?? 0) + 5, pointerId: 1, pointerType: "touch", button: 0, buttons: 1, timeStamp: 0 } as never)
  }), "a number")
  assert.ok(await differs("frog", (g) => {
    g.page.one(".tool.pebble")?.click()
    g.drag([1])
  }, (g) => g.send("pointerdown", 1)), "a pebble lifted")
})

test("a sleeping firefly is seen to stir before it wakes", async () => {
  const { settle, hook, page } = open(undefined, later({ seen: 127, rounds: 30 }))
  await settle()
  hook().start("grebe")
  const water = kindsOf(pictureFor("grebe") as Picture).flatMap((on, i) => (on ? [] : [i]))
  for (const cell of water) if (hook().state().glow === 3) hook().plant(cell)
  assert.equal(page.all(".stirs").length, 0)
  let [stirred, woke] = [0, 0]
  for (let k = 0; k < 60 && woke === 0; k++) {
    const h = hook().state().hint
    if (h?.kind === "pad") hook().plant(h.cell)
    else if (h) for (let i = 0; i < 3; i++) page.one(".tool.hint")?.click()
    stirred += page.all(".stirs").length
    woke = page.all(".woke").length
  }
  assert.ok(stirred > 0 && woke === 1, `${stirred}, ${woke}`)
})

test("a whole visit with nothing but keys: title, a pond with its hint, the card, the next, the book, a stranger's page, the pads, and out", async () => {
  const g = open(undefined, later({ seen: 127, rounds: 30, glow: 40, met: { spark: 3, shell: 3, minnow: 2, frog: 2 }, wilds: 2, friends: ["v2x5", "v1x5"] }))
  const { page, settle, hook, frames, stored } = g
  await settle()
  /** A key is not taken twice by two screens: as a child does, it waits for the new one. */
  const wait = () => new Promise((resolve) => setTimeout(resolve, 480))
  /** With arrows alone, to a button on the screen that is up. The page lays nothing out, so they are put in one row. */
  const to = (find: (b: FakeElement) => boolean, what: string) => {
    const list = page.all("button:not(:disabled)").filter((b) => !b.className.startsWith("tool"))
    list.forEach((b, i) => {
      b.spot = { left: i * 60, top: 100, width: 50, height: 50 }
    })
    const at = list.findIndex(find)
    assert.ok(at >= 0, `${what} is not on the screen`)
    for (let k = 0; k < 200 && page.focused !== list[at]; k++) {
      const now = list.indexOf(page.focused as FakeElement)
      page.press(now > at ? "ArrowLeft" : "ArrowRight")
    }
    assert.equal(page.focused, list[at], `the arrows do not come to ${what}`)
  }
  const go = async (find: (b: FakeElement) => boolean, what: string) => {
    to(find, what)
    page.press("Enter")
    await settle()
    await wait()
  }
  const has = (cls: string) => (b: FakeElement) => b.className.split(" ").includes(cls)
  await wait()
  page.press("Enter")
  await settle()
  const first = hook().state().id
  assert.notEqual(first, "", "Enter on the title plays")
  await wait()
  /** The pond, by arrows, Space, X and H. */
  const pond = () => {
    const n = Math.sqrt(hook().state().cells.length)
    page.press("ArrowRight")
    let at = 0
    page.press("h")
    page.press("h")
    for (let k = 0; k < 200; k++) {
      const h = hook().state().hint
      if (!h) return
      for (; at % n < h.cell % n; at++) page.press("ArrowRight")
      for (; at % n > h.cell % n; at--) page.press("ArrowLeft")
      for (; at < h.cell; at += n) page.press("ArrowDown")
      for (; at > h.cell; at -= n) page.press("ArrowUp")
      page.press(h.kind === "still" ? "x" : hook().state().two && kindsOf(pictureFor(hook().state().id) as Picture)[h.cell] === 2 ? "c" : " ")
    }
  }
  pond()
  frames(4)
  await settle()
  assert.ok(page.one(".met-card"), "the pond is done and its card is up")
  await wait()
  await go(has("primary"), "Next")
  assert.notEqual(hook().state().id, first)
  // The menu, and home from it.
  page.press("Escape")
  await wait()
  await go((b) => b.textContent === "Home", "Home")
  await go(has("book"), "the Book")
  assert.ok(page.one(".leaves"))
  await go((b) => b.getAttribute("aria-label") === "Strangers met", "the strangers' page")
  assert.equal(page.all(".leafing").length, 2)
  await go(has("leafing"), "a stranger")
  assert.match(hook().state().id, /^v[12]x5$/)
  page.press("Escape")
  await wait()
  await go((b) => b.textContent === "Home", "Home")
  await go(has("looks"), "the pads")
  await go((b) => /Heart leaf: plant it/.test(b.getAttribute("aria-label") ?? ""), "the heart leaf")
  await settle()
  assert.equal(stored<SaveData>()?.pad, "heart")
  await go(has("close-x"), "the way out")
  await go(has("swim"), "Together")
  await go(has("nxt"), "the next gathering")
  page.press("Escape")
  assert.ok(page.one(".play"), "home again")
})
