// The development host's page: a game mounted exactly as AMP mounts it, with
// a panel for every dial AMP and its server would set, the host's own overlays
// (problems, spend confirmation), and a log of every message on the wire.
//
// Scripts drive it through `window.devhost` (see the README).

import type { HostSettings, Json, ProblemOutcome, ProblemReason, Save, Settings, WarningSeconds } from "../../kit/src/contract.ts"
import { MAX_BURN_RATE, ROOM_SCOPES, type BurnRate } from "../../kit/src/contract.ts"
import { type ArcadeSession, createSession, type HostServices, type MountedGame, mountGame, type RoomLink, type WireEntry } from "../../kit/src/host.ts"
import { burnRateOf, type GameManifest, parseManifest } from "../../kit/src/manifest.ts"
import { createRoomHub } from "../../kit/src/rooms.ts"
import { type Config, configFrom, DEFAULTS, wantsPlay, withDials } from "./config.ts"
import { createPretendSaves, createPretendWallet, grade, sampleProblem, startGhostBots } from "./pretend.ts"
import { VIEWPORTS, viewportNamed } from "./viewports.ts"

const STORED = "arcade-devhost:config"
const LOG_MAX = 2000
/** A sample avatar: catalog ids, opaque to the game. */
const AVATAR = ["skin-2", "hair-5", "top-3", "hat-1"]

type LogEntry = { readonly at: number; readonly from: "game" | "host" | "note"; readonly data: unknown }

const params = new URLSearchParams(location.search)
const playMode = wantsPlay(params)
/** No developer panel: the frame alone (scripts), or the player's page. */
const frameOnly = params.get("layout") === "frame" || playMode
const stored = (() => {
  if (frameOnly) return undefined
  try {
    return JSON.parse(localStorage.getItem(STORED) ?? "null") as unknown
  } catch (error) {
    console.error("[devhost] the stored panel was not JSON; using the defaults", error)
    return undefined
  }
})()
const start = configFrom({ stored, params })
const config: Config = start.config

const panel = document.getElementById("panel") as HTMLElement
const stage = document.getElementById("stage") as HTMLElement
const main = document.getElementById("main") as HTMLElement
const logBox = document.getElementById("log") as HTMLElement
const bar = document.getElementById("bar") as HTMLElement
document.body.classList.toggle("frame-only", frameOnly && !playMode)
document.body.classList.toggle("play", playMode)

const started = performance.now()
const log: LogEntry[] = []
/** How many entries the log has ever had: its oldest are dropped past LOG_MAX. */
let logged = 0
let manifest: GameManifest | null = null
let session: ArcadeSession | null = null
let mounted: MountedGame | null = null
let bots: { stop(): void } | null = null
let overlay: HTMLElement | null = null
let connectedOnce: () => void = () => {}
let connected = new Promise<void>((done) => {
  connectedOnce = done
})

const wallet = () => {
  if (!manifest) return null
  const made = createPretendWallet({ storage: localStorage, gameId: manifest.id, balance: config.balance, today })
  made.setCapped(config.capped)
  return made
}
let pretendWallet: ReturnType<typeof wallet> = null
let pretendSaves: ReturnType<typeof createPretendSaves> | null = null

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

// ─── Small DOM helpers ───────────────────────────────────────────────────────

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Record<string, string>> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) if (value !== undefined) el.setAttribute(key, value)
  el.append(...children)
  return el
}

function buttonEl(label: string, action: () => void, className = ""): HTMLButtonElement {
  const el = h("button", { type: "button", class: className }, label)
  el.addEventListener("click", action)
  return el
}

// ─── The log ─────────────────────────────────────────────────────────────────

function note(text: string): void {
  addEntry({ at: Date.now(), from: "note", data: text })
}

let lastClockRow: HTMLElement | null = null

function addEntry(entry: LogEntry): void {
  log.push(entry)
  logged++
  if (log.length > LOG_MAX) log.shift()
  if (frameOnly) return
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  const data = entry.data as { event?: unknown } | null
  const isClock = entry.from === "host" && data?.event === "clock"
  const text = typeof entry.data === "string" ? entry.data : JSON.stringify(entry.data)
  const row = h(
    "div",
    { class: `entry ${entry.from}` },
    h("span", { class: "at" }, `${seconds} `),
    h("span", { class: "dir" }, entry.from === "game" ? "game → " : entry.from === "host" ? "host → " : "· "),
    text,
  )
  // The clock ticks every second: keep only its latest line in a run of them.
  if (isClock && lastClockRow?.isConnected && logBox.lastElementChild === lastClockRow) lastClockRow.replaceWith(row)
  else logBox.append(row)
  lastClockRow = isClock ? row : null
  while (logBox.childElementCount > 400) logBox.firstElementChild?.remove()
  logBox.scrollTop = logBox.scrollHeight
}

// ─── Overlays: the host's own, drawn over the paused game ────────────────────

function showOverlay(card: HTMLElement): void {
  overlay?.remove()
  overlay = h("div", { class: "overlay", role: "dialog", "aria-modal": "true" }, card)
  stage.append(overlay)
  // Focus without scrolling: #main clips the stage, and a scrolled #main
  // stays scrolled after the sheet closes, moving the game.
  ;(card.querySelector("input") ?? card.querySelector("button.primary"))?.focus({ preventScroll: true })
}

function closeOverlay(): void {
  overlay?.remove()
  overlay = null
  // Back to the game, without scrolling anything to show it.
  mounted?.frame.focus({ preventScroll: true })
}

const REASONS: Record<ProblemReason, string> = {
  revive: "Solve one to keep going",
  boost: "Solve one for a boost",
  chest: "Solve one to open the chest",
  "between-levels": "One problem before the next level",
  "extend-time": "Solve one for more time",
}

function askProblem(reason: ProblemReason): Promise<{ outcome: ProblemOutcome; secondsAdded: number }> {
  const added = (outcome: ProblemOutcome) => ({
    outcome,
    secondsAdded: outcome === "correct" && config.metered ? config.secondsPerRight : 0,
  })
  if (config.next !== "ask") {
    const outcome = config.next
    note(`problem (${reason}) answered by the panel: ${outcome}`)
    return new Promise((done) => setTimeout(() => done(added(outcome)), 200))
  }
  return new Promise((done) => {
    const problem = sampleProblem(Math.random)
    const input = h("input", { inputmode: "numeric", autocomplete: "off", "aria-label": "Answer", maxlength: "4" })
    const finish = (outcome: "correct" | "incorrect" | "declined") => {
      closeOverlay()
      done(added(outcome))
    }
    const check = () => {
      if (input.value.trim() === "") return
      if (grade(problem, input.value.trim())) {
        const gain = config.metered && config.secondsPerRight > 0 ? `+${config.secondsPerRight} s` : ""
        showOverlay(h("div", { class: "card" }, h("div", { class: "big" }, "Right!"), gain))
        setTimeout(() => finish("correct"), 700)
      } else {
        showOverlay(
          h(
            "div",
            { class: "card" },
            h("div", {}, "Not this time."),
            h("div", { class: "big" }, `${problem.text} = ${problem.answer}`),
            h("div", { class: "buttons" }, buttonEl("Continue", () => finish("incorrect"), "primary")),
          ),
        )
      }
    }
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") check()
    })
    showOverlay(
      h(
        "div",
        { class: "card" },
        h("div", {}, REASONS[reason]),
        h("div", { class: "big" }, problem.text),
        input,
        h("div", { class: "buttons" }, buttonEl("Not now", () => finish("declined")), buttonEl("Check", check, "primary")),
      ),
    )
  })
}

function confirmSpend(sku: string, points: number): Promise<boolean> {
  if (config.confirm !== "ask") {
    note(`spend ${sku} answered by the panel: ${config.confirm}`)
    return Promise.resolve(config.confirm === "yes")
  }
  return new Promise((done) => {
    const finish = (yes: boolean) => {
      closeOverlay()
      done(yes)
    }
    showOverlay(
      h(
        "div",
        { class: "card" },
        h("div", {}, `Use ${points} points?`),
        h("div", { class: "big" }, sku),
        h("div", { class: "buttons" }, buttonEl("No", () => finish(false)), buttonEl("Yes", () => finish(true), "primary")),
      ),
    )
  })
}

// ─── The pretend services ────────────────────────────────────────────────────

function services(): HostServices {
  const hub = createRoomHub()
  return {
    askProblem: ({ reason }) => askProblem(reason),
    confirmSpend: ({ sku, points }) => confirmSpend(sku, points),
    async spend({ sku, seconds }) {
      if (!pretendWallet) return { ok: false, code: "unavailable" }
      const result = pretendWallet.spend({ sku, seconds })
      config.balance = pretendWallet.balance
      renderPanel()
      return result
    },
    async award(input) {
      if (!pretendWallet) return { ok: false, code: "unavailable" }
      const result = pretendWallet.award(input)
      if (!result.ok) note(`award ${input.name} refused: ${result.code}`)
      config.balance = pretendWallet.balance
      renderPanel()
      return result
    },
    async loadSave() {
      if (config.loadDelay > 0) await new Promise((done) => setTimeout(done, config.loadDelay))
      return pretendSaves?.load() ?? null
    },
    async storeSave(input) {
      if (!pretendSaves) throw new Error("saves are off in the panel")
      const result = pretendSaves.store(input)
      renderSave()
      return result
    },
    report({ name, fields }) {
      note(`event ${name} ${JSON.stringify(fields)}`)
    },
    async joinRoom({ scope, avatar }) {
      const link: RoomLink = hub.join(scope, { avatar, label: scope === "class" ? "Player" : null })
      bots?.stop()
      let ghosts: { stop(): void } | null = null
      // The bots arrive a moment after the player, as people would.
      const arriving = setTimeout(() => {
        if (config.bots === 0) return
        ghosts = startGhostBots({ hub, scope, count: config.bots, player: link })
        bots = ghosts
      }, 400)
      note(`joined a ${scope} room; ${config.bots} bot${config.bots === 1 ? "" : "s"} on the way`)
      return {
        room: link.room,
        self: link.self,
        get members() {
          return link.members
        },
        send: (state) => link.send(state),
        onMembers: (listener) => link.onMembers(listener),
        onState: (listener) => link.onState(listener),
        leave() {
          clearTimeout(arriving)
          ghosts?.stop()
          if (bots === ghosts) bots = null
          link.leave()
        },
      }
    },
    ended(reason) {
      note(`the game ended play: ${reason}`)
      renderStatus()
    },
  }
}

// ─── Mounting ────────────────────────────────────────────────────────────────

function viewportSettings(): Settings["safeArea"] {
  // The player's page: the device's own insets, less the top one, which the
  // host bar already stands clear of. The game gets the area under the bar.
  if (playMode) return { ...deviceInsets(), top: 0 }
  return config.viewport === "fill" ? { top: 0, right: 0, bottom: 0, left: 0 } : viewportNamed(config.viewport).insets
}

function settings(): HostSettings {
  return {
    sound: config.sound,
    reducedMotion: config.reducedMotion,
    scheme: config.scheme,
    locale: config.locale,
    safeArea: viewportSettings(),
    // The player's page draws the time left in its bar, as AMP does.
    hostClock: playMode,
  }
}

function rate(): BurnRate {
  if (config.rate === "manifest") return manifest ? burnRateOf(manifest) : 1
  return config.rate
}

function teardown(): void {
  bots?.stop()
  bots = null
  closeOverlay()
  mounted?.dispose()
  mounted = null
  session = null
}

function mount(): void {
  teardown()
  if (!manifest) return
  connected = new Promise<void>((done) => {
    connectedOnce = done
  })
  pretendWallet = config.wallet ? wallet() : null
  pretendSaves = config.saves ? createPretendSaves({ storage: localStorage, gameId: manifest.id }) : null
  const allowed = manifest.multiplayer === "none" ? [] : config.rooms
  const current = createSession({
    manifest,
    services: services(),
    settings: settings(),
    // The development host is a checking host: `?stress=1` and `?pilot=1` reach a game
    // that declares it, and then nothing the game does counts.
    checkOnly: { stress: config.stress, pilot: config.pilot },
    avatar: config.avatar ? AVATAR : null,
    remaining: config.metered ? config.remaining : null,
    rate: rate(),
    balance: pretendWallet ? pretendWallet.balance : null,
    owned: pretendWallet ? pretendWallet.owned() : null,
    saves: config.saves,
    problems: { enabled: config.problems, cap: config.cap > 0 ? config.cap : null },
    rooms: allowed,
    graceSeconds: config.grace,
    observe: (entry: WireEntry) => {
      addEntry(entry)
      const data = entry.data as { event?: unknown } | null
      if (entry.from === "host" && data?.event === "connect") connectedOnce()
    },
    onChange: () => scheduleStatus(),
  })
  session = current
  const src = `/game/index.html${config.slow > 1 ? `?slow=${config.slow}` : ""}`
  mounted = mountGame({
    container: stage,
    src,
    title: manifest.title,
    session: current,
    onError: (reason) => note(`the game did not start: ${reason}`),
  })
  if (document.hidden) current.pause("hidden")
  layoutStage()
  renderPanel()
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) session?.pause("hidden")
  else session?.resume("hidden")
})

// ─── The stage: the viewport, scaled to fit ──────────────────────────────────

function layoutStage(): void {
  if (frameOnly || config.viewport === "fill") {
    const whole = frameOnly && !playMode
    stage.style.width = whole ? "100vw" : "100%"
    stage.style.height = whole ? "100vh" : "100%"
    stage.style.transform = ""
    return
  }
  const { width, height } = viewportNamed(config.viewport)
  stage.style.width = `${width}px`
  stage.style.height = `${height}px`
  const room = main.getBoundingClientRect()
  const scale = Math.min(1, (room.width - 24) / width, (room.height - 24) / height)
  stage.style.transform = scale < 1 ? `scale(${scale})` : ""
}
new ResizeObserver(layoutStage).observe(main)

// ─── Changing a dial ─────────────────────────────────────────────────────────

/** Dials a running session takes live; every other dial restarts the game. */
const LIVE: readonly (keyof Config)[] = [
  "metered",
  "remaining",
  "rate",
  "grace",
  "balance",
  "confirm",
  "capped",
  "problems",
  "cap",
  "next",
  "secondsPerRight",
  "sound",
  "reducedMotion",
  "scheme",
  "locale",
  "viewport",
]

function save(): void {
  if (frameOnly) return
  const { layout: _layout, ...rest } = config
  localStorage.setItem(STORED, JSON.stringify(rest))
}

function set(partial: Partial<Config>): void {
  const merged = withDials(config, partial)
  for (const problem of merged.problems) note(problem)
  const before = { ...config }
  Object.assign(config, merged.config, { layout: before.layout })
  save()
  const changed = (Object.keys(partial) as (keyof Config)[]).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(config[key]))
  if (changed.length === 0) return
  if (!session || changed.some((key) => !LIVE.includes(key))) {
    mount()
    return
  }
  const live = session
  if (changed.includes("metered") || changed.includes("remaining")) live.setRemaining(config.metered ? config.remaining : null)
  if (changed.includes("rate")) live.setRate(rate())
  if (changed.includes("grace")) live.setGrace(config.grace)
  if (changed.includes("capped")) pretendWallet?.setCapped(config.capped)
  if (changed.includes("balance") && pretendWallet) {
    pretendWallet.setBalance(config.balance)
    live.setBalance(pretendWallet.balance)
  }
  if (changed.includes("problems") || changed.includes("cap")) {
    live.setProblems({ enabled: config.problems, cap: config.cap > 0 ? config.cap : null })
  }
  if (changed.some((key) => ["sound", "reducedMotion", "scheme", "locale", "viewport"].includes(key))) live.setSettings(settings())
  if (changed.includes("viewport")) layoutStage()
  renderPanel()
}

// ─── The panel ───────────────────────────────────────────────────────────────

const statusBox = h("div", { id: "status" })
const saveBox = h("div", { id: "save" })
let statusQueued = false

function scheduleStatus(): void {
  if (statusQueued) return
  statusQueued = true
  requestAnimationFrame(() => {
    statusQueued = false
    renderStatus()
    renderBar()
  })
}

function renderStatus(): void {
  if (frameOnly) return
  const state = session?.state()
  if (!state || !manifest) {
    statusBox.textContent = manifest ? "Starting…" : "No game."
    return
  }
  const clock = state.clock.remaining === null ? "unmetered" : `${state.clock.remaining} s at ${state.clock.rate}×${state.clock.grace ? " (grace)" : ""}`
  const lines = [
    `${manifest.title} ${manifest.version}`,
    `connected  ${state.connected ? "yes" : "no"}`,
    `clock      ${clock}`,
    `paused     ${state.paused.length ? state.paused.join(", ") : "no"}`,
    `over       ${state.over ? "time is up" : "no"}${state.ended ? `, game ended: ${state.ended}` : ""}`,
    `round      ${state.round.open ? "open" : "closed"}  begun ${state.round.begun}  ended ${state.round.ended}  last score ${state.round.lastScore ?? "–"}`,
    `balance    ${state.balance ?? "no wallet"}`,
    `owned      ${state.balance === null ? "no wallet" : state.owned === null ? "unknown" : state.owned.join(", ") || "nothing"}`,
    `problems   ${state.problems.available ? "available" : "unavailable"}  asked ${state.problems.asked}  left ${state.problems.remaining ?? "no cap"}`,
    `room       ${state.room ? `${state.room.scope}, ${state.room.members.length} members` : "none"}`,
  ]
  statusBox.textContent = lines.join("\n")
}

function renderSave(): void {
  if (frameOnly) return
  const kept: Save | null = pretendSaves?.load() ?? null
  saveBox.textContent = config.saves ? (kept ? `revision ${kept.revision}\n${JSON.stringify(kept.data)}` : "no save yet") : "saves are off"
}

function row(label: string, control: HTMLElement): HTMLElement {
  return h("label", { class: "row" }, h("span", {}, label), control)
}

function numberInput(key: "remaining" | "balance" | "grace" | "cap" | "secondsPerRight" | "bots" | "loadDelay"): HTMLInputElement {
  const el = h("input", { type: "number", value: String(config[key]), min: "0" })
  el.addEventListener("change", () => set({ [key]: Number(el.value) }))
  return el
}

function checkbox(key: "metered" | "wallet" | "capped" | "problems" | "sound" | "reducedMotion" | "avatar" | "saves" | "pilot"): HTMLInputElement {
  const el = h("input", { type: "checkbox" })
  el.checked = config[key]
  el.addEventListener("change", () => set({ [key]: el.checked }))
  return el
}

/** The burn rate: any number from 0 to 4, and the game's own and three presets a click away. */
function burnRateControl(): HTMLElement {
  const field = h("input", { type: "number", value: String(rate()), min: "0", max: String(MAX_BURN_RATE), step: "0.05" })
  field.addEventListener("change", () => {
    set({ rate: field.value.trim() === "" ? Number.NaN : Number(field.value) })
    // A rate outside 0 to 4 is noted in the log and not taken: show the one in force.
    field.value = String(rate())
  })
  const preset = (label: string, value: Config["rate"]) => {
    const el = buttonEl(label, () => set({ rate: value }))
    el.setAttribute("aria-pressed", String(config.rate === value))
    return el
  }
  return h(
    "div",
    {},
    row("Burn rate", field),
    h(
      "div",
      { class: "buttons" },
      preset(`Game's own (${manifest ? burnRateOf(manifest) : 1}×)`, "manifest"),
      preset("1×", 1),
      preset("½×", 0.5),
      preset("Free", 0),
    ),
  )
}

function select<K extends "confirm" | "next" | "scheme" | "locale" | "viewport" | "slow">(
  key: K,
  options: readonly (readonly [string, string])[],
): HTMLSelectElement {
  const el = h("select", {})
  for (const [value, label] of options) el.append(h("option", { value }, label))
  el.value = String(config[key])
  el.addEventListener("change", () => set({ [key]: key === "slow" ? Number(el.value) : el.value } as Partial<Config>))
  return el
}

function renderPanel(): void {
  if (frameOnly) return
  const scopes = h("div", { class: "buttons" })
  for (const scope of ROOM_SCOPES) {
    const box = h("input", { type: "checkbox" })
    box.checked = config.rooms.includes(scope)
    box.addEventListener("change", () =>
      set({ rooms: box.checked ? [...config.rooms, scope] : config.rooms.filter((item) => item !== scope) }),
    )
    scopes.append(h("label", {}, box, ` ${scope}`))
  }
  panel.replaceChildren(
    h("h2", {}, "Now"),
    statusBox,
    h("div", { class: "buttons" }, buttonEl("Reload game", mount)),

    h("h2", {}, "Clock"),
    row("Metered", checkbox("metered")),
    row("Seconds left", numberInput("remaining")),
    burnRateControl(),
    row("Grace seconds", numberInput("grace")),
    h(
      "div",
      { class: "buttons" },
      buttonEl("Pause", () => session?.pause("host")),
      buttonEl("Resume", () => session?.resume("host")),
      buttonEl("Warn 60", () => session?.warn(60)),
      buttonEl("Warn 10", () => session?.warn(10)),
      buttonEl("Time up", () => session?.timeUp()),
    ),

    h("h2", {}, "Wallet"),
    row("Wallet", checkbox("wallet")),
    row("Points", numberInput("balance")),
    row(
      "Spend asks",
      select("confirm", [
        ["ask", "show the question"],
        ["yes", "always yes"],
        ["no", "always no"],
      ]),
    ),
    row("Award cap hit", checkbox("capped")),
    h(
      "div",
      { class: "buttons" },
      buttonEl("Forget awards paid", () => pretendWallet?.clearAwards()),
      buttonEl("Forget purchases", () => {
        pretendWallet?.forgetPurchases()
        if (pretendWallet) session?.setOwned([])
        note("purchases forgotten")
      }),
    ),

    h("h2", {}, "Problems"),
    row("Available", checkbox("problems")),
    row("Cap (0 none)", numberInput("cap")),
    row(
      "Next one",
      select("next", [
        ["ask", "show a problem"],
        ["correct", "correct"],
        ["incorrect", "incorrect"],
        ["declined", "declined"],
        ["unavailable", "unavailable"],
      ]),
    ),
    row("Seconds if right", numberInput("secondsPerRight")),

    h("h2", {}, "Settings"),
    row("Sound", checkbox("sound")),
    row("Reduced motion", checkbox("reducedMotion")),
    row(
      "Scheme",
      select("scheme", [
        ["dark", "dark"],
        ["light", "light"],
      ]),
    ),
    row(
      "Locale",
      select("locale", [
        ["en", "en"],
        ["es", "es"],
        ["fr", "fr"],
        ["ar", "ar"],
        ["zh-Hans", "zh-Hans"],
      ]),
    ),
    row("Avatar", checkbox("avatar")),
    // Only for a game that can: a dial that does nothing is no dial.
    ...(manifest?.pilot === true ? [row("Plays itself", checkbox("pilot"))] : []),

    h("h2", {}, "Screen"),
    row("Viewport", select("viewport", [...VIEWPORTS.map((v) => [v.name, v.name] as const), ["fill", "fill the stage"]])),
    row(
      "Slow device",
      select("slow", [
        ["1", "off"],
        ["2", "2× slower"],
        ["4", "4× slower"],
        ["6", "6× slower"],
      ]),
    ),

    h("h2", {}, "Saves"),
    row("Saves", checkbox("saves")),
    row("Loads after (ms)", numberInput("loadDelay")),
    saveBox,
    h(
      "div",
      { class: "buttons" },
      buttonEl("Another device saved", () => {
        pretendSaves?.bump()
        renderSave()
      }),
      buttonEl("Clear save", () => {
        pretendSaves?.clear()
        renderSave()
      }),
    ),

    h("h2", {}, "Rooms"),
    scopes,
    row("Bots", numberInput("bots")),

    h("h2", {}, "Log"),
    h("div", { class: "buttons" }, buttonEl("Clear log", () => logBox.replaceChildren())),
  )
  renderStatus()
  renderSave()
}

// ─── The player's page: the host bar ─────────────────────────────────────────
//
// What AMP's own bar will do, plainly: time left, pause, sound, close. The bar
// sits in the device's top safe area and the game gets everything under it,
// with the device's other insets passed on as its safe area.

let insetProbe: HTMLElement | null = null

/** The device's safe-area insets, read from a probe the host page owns. */
function deviceInsets(): Settings["safeArea"] {
  if (!insetProbe) {
    insetProbe = h("div", { id: "inset-probe", "aria-hidden": "true" })
    document.body.append(insetProbe)
  }
  const style = getComputedStyle(insetProbe)
  const px = (value: string) => Math.max(0, Math.round(Number.parseFloat(value) || 0))
  return { top: px(style.paddingTop), right: px(style.paddingRight), bottom: px(style.paddingBottom), left: px(style.paddingLeft) }
}

const clockText = h("span", { class: "time", "aria-live": "off" }, "–:––")
const pauseButton = buttonEl("Pause", () => {
  const state = session?.state()
  if (!state || state.over) return
  if (state.paused.includes("host")) session?.resume("host")
  else session?.pause("host")
  renderBar()
})
const soundButton = buttonEl("Sound on", () => {
  set({ sound: !config.sound })
  renderBar()
})
const closeButton = buttonEl("Close", () => endVisit())
closeButton.classList.add("close")
let playedSeconds = 0
let visitTimer: ReturnType<typeof setInterval> | null = null
let afterTimeUp: ReturnType<typeof setTimeout> | null = null

function mmss(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

function renderBar(): void {
  if (!playMode) return
  const state = session?.state()
  const remaining = state?.clock.remaining ?? null
  // No session: the visit is over and the played card says so. Only Sound stays.
  clockText.textContent = !state ? "" : state.over ? "Time's up" : remaining === null ? "Free play" : `${mmss(remaining)} left`
  pauseButton.hidden = !state
  closeButton.hidden = !state
  const held = state?.paused.includes("host") === true
  pauseButton.textContent = held ? "Resume" : "Pause"
  pauseButton.setAttribute("aria-pressed", String(held))
  pauseButton.disabled = !state || state.over
  soundButton.textContent = config.sound ? "Sound on" : "Sound off"
  soundButton.setAttribute("aria-pressed", String(!config.sound))
  if (state?.over && !afterTimeUp && session) {
    // The game's own last card first, then the visit is over.
    afterTimeUp = setTimeout(() => endVisit(), 6000)
  }
}

/** Close: the game is taken down, as AMP's close would, and a card says so. */
function endVisit(): void {
  if (afterTimeUp) clearTimeout(afterTimeUp)
  afterTimeUp = null
  if (visitTimer) clearInterval(visitTimer)
  visitTimer = null
  teardown()
  renderBar()
  const card = h(
    "div",
    { class: "card played" },
    h("div", { class: "big" }, "Played"),
    h("div", {}, `${manifest?.title ?? "The game"} · ${mmss(playedSeconds)}`),
    h(
      "div",
      { class: "buttons" },
      buttonEl(
        "Play again",
        () => {
          config.remaining = start.config.remaining
          startVisit()
        },
        "primary",
      ),
    ),
  )
  showOverlay(card)
}

function startVisit(): void {
  playedSeconds = 0
  mount()
  if (visitTimer) clearInterval(visitTimer)
  visitTimer = setInterval(() => {
    const state = session?.state()
    if (state?.connected && state.paused.length === 0 && !state.over) playedSeconds++
  }, 1000)
  renderBar()
}

if (playMode) {
  bar.replaceChildren(clockText, h("span", { class: "spacer" }), pauseButton, soundButton, closeButton)
  // A turn of the device moves its insets: pass them on.
  const reinset = () => {
    session?.setSettings({ safeArea: viewportSettings() })
    layoutStage()
  }
  window.addEventListener("resize", reinset)
  window.addEventListener("orientationchange", reinset)
}

// ─── The scripting surface ───────────────────────────────────────────────────

const devhost = {
  /** Resolves when the game has connected (again, after a reload). */
  connected: () => connected,
  state: () => session?.state() ?? null,
  /** Every message both ways and every host note, oldest first. */
  log: () => log.map((entry) => ({ ...entry })),
  /** The entries after the first `count` ever logged, and the new count: to follow a long run without missing any. */
  logSince: (count: number) => ({ entries: log.slice(Math.max(0, log.length - (logged - count))).map((entry) => ({ ...entry })), count: logged }),
  config: () => ({ ...config, rooms: [...config.rooms] }),
  /** Change dials; the ones a session cannot take live restart the game. */
  set,
  reload: mount,
  pause: () => session?.pause("host"),
  resume: () => session?.resume("host"),
  warn: (seconds: WarningSeconds) => session?.warn(seconds),
  timeUp: () => session?.timeUp(),
  save: () => pretendSaves?.load() ?? null,
  anotherDeviceSaved: () => pretendSaves?.bump(),
  clearSave: () => pretendSaves?.clear(),
  /** Put `data` in place as the kept save, then restart the game so it loads it. */
  seedSave: (data: Json) => {
    if (!pretendSaves) throw new Error("devhost: saves are off; turn them on before seeding one")
    const revision = pretendSaves.seed(data)
    mount()
    return revision
  },
  frame: () => mounted?.frame ?? null,
  defaults: () => ({ ...DEFAULTS }),
}
declare global {
  interface Window {
    devhost: typeof devhost
  }
}
window.devhost = devhost

// ─── Start ───────────────────────────────────────────────────────────────────

for (const problem of start.problems) note(problem)
new EventSource("/events").addEventListener("reload", () => location.reload())

try {
  const response = await fetch("/game.json", { cache: "no-store" })
  const parsed = parseManifest(await response.json())
  if (parsed.ok) {
    manifest = parsed.manifest
    document.title = playMode ? manifest.title : `${manifest.title} · arcade development host`
    if (playMode) startVisit()
    else mount()
  } else {
    for (const problem of parsed.problems) note(`game.json: ${problem}`)
    renderPanel()
  }
} catch (error) {
  console.error("[devhost] could not read the game's game.json", error)
  note(`could not read game.json: ${String(error)}`)
  renderPanel()
}
