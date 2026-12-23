// Shared by the kit's own tests. Not part of the kit's surface.

import type { AwardRefusal, Json, ProblemOutcome, Save, Settings } from "./contract.ts"
import type { HostServices, RoomLink, SessionOptions } from "./host.ts"
import type { GameManifest } from "./manifest.ts"
import { parseManifest } from "./manifest.ts"
import { createRoomHub } from "./rooms.ts"

export const SETTINGS: Settings = {
  sound: true,
  reducedMotion: false,
  scheme: "dark",
  locale: "en-US",
  safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
  stress: false,
  pilot: false,
  hostClock: false,
}

export function testManifest(overrides: Record<string, unknown> = {}): GameManifest {
  const result = parseManifest({
    schema: 1,
    id: "test-game",
    version: "1.0.0",
    title: "Test",
    pitch: { child: "Play.", adult: "A test game." },
    play: "rounds",
    categories: ["action"],
    bands: ["3-5"],
    math: false,
    contentNotes: [],
    roundSeconds: 30,
    inputs: { touch: true, mouse: true, keyboard: true },
    saves: true,
    multiplayer: "optional",
    stage: "internal",
    orientation: "any",
    problems: ["revive", "extend-time"],
    skus: { magnet: { price: 30 } },
    awards: { "first-clear": { amount: 20, repeat: "once" } },
    events: {
      "round-over": {
        stars: { type: "integer", min: 0, max: 100 },
        ending: { type: "enum", values: ["missed", "time"] },
      },
    },
    media: { image: "media/card.svg" },
    burn: "standard",
    stress: false,
    ...overrides,
  })
  if (!result.ok) throw new Error(`test manifest is invalid: ${result.problems.join("; ")}`)
  return result.manifest
}

/** Services that record what they were asked and answer as told. */
export function recordingServices() {
  const calls: { method: string; input: unknown }[] = []
  const answers = {
    problem: { outcome: "correct" as ProblemOutcome, secondsAdded: 60 },
    confirm: true,
    award: { ok: true as const, balance: 0 } as { ok: true; balance: number } | { ok: false; code: AwardRefusal },
    /** What the spend service says is owned after a spend; left out, it says nothing. */
    owned: undefined as readonly string[] | undefined,
  }
  let save: Save | null = null
  let balance = 100
  const hub = createRoomHub()
  let lastLink: RoomLink | null = null
  const services: HostServices = {
    async askProblem(input) {
      calls.push({ method: "askProblem", input })
      return answers.problem
    },
    async confirmSpend(input) {
      calls.push({ method: "confirmSpend", input })
      return answers.confirm
    },
    async spend(input) {
      calls.push({ method: "spend", input })
      balance -= input.seconds
      return answers.owned === undefined ? { ok: true, balance } : { ok: true, balance, owned: answers.owned }
    },
    async award(input) {
      calls.push({ method: "award", input })
      if (!answers.award.ok) return answers.award
      balance += input.seconds
      return { ok: true, balance }
    },
    async loadSave() {
      calls.push({ method: "loadSave", input: null })
      return save
    },
    async storeSave(input: { data: Json; base: number }) {
      calls.push({ method: "storeSave", input })
      const current = save?.revision ?? 0
      if (input.base !== current && save) return { ok: false, save }
      save = { data: input.data, revision: current + 1 }
      return { ok: true, revision: save.revision }
    },
    report(input) {
      calls.push({ method: "report", input })
    },
    async joinRoom(input) {
      calls.push({ method: "joinRoom", input })
      lastLink = hub.join(input.scope, { avatar: input.avatar, label: null })
      return lastLink
    },
    ended(reason) {
      calls.push({ method: "ended", input: reason })
    },
  }
  return {
    services,
    calls,
    answers,
    hub,
    setSave: (value: Save | null) => {
      save = value
    },
    link: () => lastLink,
  }
}

/** A port that records what the session posts. */
export function recordingPort() {
  const posted: unknown[] = []
  const port = {
    onmessage: null as ((event: MessageEvent) => void) | null,
    postMessage: (message: unknown) => posted.push(message),
    start: () => {},
    close: () => {},
  }
  return { port: port as unknown as MessagePort, posted, events: () => posted.filter((m) => typeof m === "object" && m !== null && "event" in m) }
}

export function sessionOptions(overrides: Partial<SessionOptions> & { services: HostServices }): SessionOptions {
  return {
    manifest: testManifest(),
    settings: SETTINGS,
    avatar: ["skin-2", "hair-5"],
    remaining: 300,
    balance: 100,
    saves: true,
    problems: { enabled: true, cap: 3 },
    rooms: ["class", "everyone"],
    ...overrides,
  }
}

/** Let queued microtasks and message deliveries run. */
export const flush = () => new Promise<void>((resolve) => setImmediate(resolve))
