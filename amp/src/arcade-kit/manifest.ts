// Generated from arcade/kit/src/manifest.ts by `npm run vendor` in arcade/kit. Do not edit.
// `game.json`: what a game is, and the only way to get a typed one.
//
// A game registers itself by having this file. Nothing else in the repository
// lists games, so many people can add games at once without touching a shared
// file. The parser reports every problem rather than the first, and refuses
// unknown fields so that a typo cannot pass as a setting.

import { isSemver } from "./wire.ts"
import type { BurnRate, Feature, ProblemReason } from "./contract.ts"
import { IDLE_MAX_SECONDS, PROBLEM_REASONS } from "./contract.ts"

export const MANIFEST_SCHEMA = 1

/** A game id, an sku, an award, an event, a field or an enum value. */
export const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

export const PLAY_KINDS = ["rounds", "levels", "endless", "idle"] as const
export const CATEGORIES = ["action", "racing", "puzzle", "calm", "building", "math", "strategy"] as const
export const BANDS = ["k-2", "3-5", "6-8", "9-12"] as const
export const CONTENT_NOTES = ["cartoon-combat", "mild-peril", "flashing-lights", "loud-sounds", "time-pressure"] as const
export const MULTIPLAYER = ["none", "optional", "required"] as const
/**
 * Who may see a game: `sample`, the template every game starts from, on no
 * shelf; `internal`, the people building it; `panel`, a tester panel;
 * `released`, everyone; `retired`, no one new (saves and purchases stay).
 */
export const STAGES = ["sample", "internal", "panel", "released", "retired"] as const
/** The stages a host's shelf may carry. A sample and a retired game are on none. */
export const SHELF_STAGES = ["internal", "panel", "released"] as const satisfies readonly (typeof STAGES)[number][]
/**
 * How the screen must be held to play: `any`, either way; `landscape` or
 * `portrait`, that way only. The host reads it; a game never turns the screen.
 */
export const ORIENTATIONS = ["any", "landscape", "portrait"] as const
export const BURN_CLASSES = { standard: 1, half: 0.5, free: 0 } as const satisfies Record<string, BurnRate>
export const REPEATS = ["once", "daily", "session"] as const

/** What the first load and everything together may weigh, compressed (gzip). */
export const DEFAULT_BUDGET = { initial: 1_500_000, total: 8_000_000 } as const
/** The most a budget may be raised to, with a reason. */
export const BUDGET_CEILING = { initial: 8_000_000, total: 64_000_000 } as const

export const MAX_SKUS = 32
export const MAX_AWARDS = 32
export const MAX_EVENTS = 32
export const MAX_FIELDS = 8
export const MAX_SKU_PRICE = 3_600
export const MAX_AWARD_AMOUNT = 600
export const MAX_SMALL_TARGETS = 8

const IMAGE = /\.(png|webp|jpg|svg)$/
const CLIP = /\.(webm|mp4)$/

export type FieldSpec =
  | { readonly type: "integer" | "number"; readonly min: number; readonly max: number }
  | { readonly type: "enum"; readonly values: readonly string[] }

export type GameManifest = {
  readonly schema: 1
  readonly id: string
  readonly version: string
  readonly title: string
  readonly pitch: { readonly child: string; readonly adult: string }
  readonly play: (typeof PLAY_KINDS)[number]
  readonly categories: readonly (typeof CATEGORIES)[number][]
  readonly bands: readonly (typeof BANDS)[number][]
  readonly math: boolean
  readonly contentNotes: readonly (typeof CONTENT_NOTES)[number][]
  readonly roundSeconds: number
  readonly inputs: { readonly touch: boolean; readonly mouse: boolean; readonly keyboard: boolean; readonly reason?: string }
  readonly saves: boolean
  readonly multiplayer: (typeof MULTIPLAYER)[number]
  readonly stage: (typeof STAGES)[number]
  readonly orientation: (typeof ORIENTATIONS)[number]
  readonly problems: readonly ProblemReason[]
  /** Price in seconds of play. The host shows it in its own points. */
  readonly skus: Readonly<Record<string, { readonly price: number }>>
  /** Amount in seconds of play, paid at most as often as `repeat` allows. */
  readonly awards: Readonly<Record<string, { readonly amount: number; readonly repeat: (typeof REPEATS)[number] }>>
  readonly events: Readonly<Record<string, Readonly<Record<string, FieldSpec>>>>
  /** Paths inside the game's directory. */
  readonly media: { readonly image: string; readonly clip?: string }
  readonly burn: keyof typeof BURN_CLASSES
  /**
   * The game has a heaviest-representative-load mode, entered when the host's
   * `settings.stress` is true. The acceptance check times frames in it too.
   * Written out either way.
   */
  readonly stress: boolean
  /**
   * The game can play itself, when the host's `settings.pilot` is true: real
   * rounds at the level of a middling child, losing some and trying again.
   * The acceptance check watches it play. Left out: it cannot.
   */
  readonly pilot?: boolean
  /**
   * The game is held to the bar: the check's newer rules (`idle-life`,
   * `monkey`, `sound`, `targets`, `soak`, `reload`, `held`, `pilot`,
   * `career`) fail it. Left
   * out: what they find is reported and fails nothing.
   */
  readonly bar?: boolean
  /**
   * The game has a score that plays through its rounds: the check then holds
   * its silence in play to a fifth. Left out: only its effects are listened for.
   */
  readonly music?: boolean
  /**
   * Controls smaller than 44 px on purpose, each with why: `label` is its
   * words or `aria-label` as the check prints them, or the start of them.
   */
  readonly smallTargets?: readonly { readonly label: string; readonly reason: string }[]
  /**
   * Seconds with no input before the host pauses the game as idle, when this
   * game needs longer than the host's own (an idle builder, where watching is
   * play). At most `IDLE_MAX_SECONDS`. Left out: the host's.
   */
  readonly idleSeconds?: number
  /**
   * The game may be on the web, open to anyone, with no account
   * (`onPublicShelf`). Said game by game, never implied by a stage. Left
   * out: it is not.
   */
  readonly public?: boolean
  /** Raised size limits, in compressed bytes, with the reason. */
  readonly budget?: { readonly initial?: number; readonly total?: number; readonly reason: string }
}

export type ManifestResult =
  | { readonly ok: true; readonly manifest: GameManifest }
  | { readonly ok: false; readonly problems: readonly string[] }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max

const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max

/** A relative path that cannot leave the game's directory. */
export function isInsidePath(value: string): boolean {
  if (value.length === 0 || value.length > 200 || value.startsWith("/") || value.includes("\\")) return false
  return value.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..")
}

/** Parse and validate. The only constructor of a `GameManifest`. */
export function parseManifest(input: unknown): ManifestResult {
  const problems: string[] = []
  const fail = (message: string) => problems.push(message)

  if (!isRecord(input)) return { ok: false, problems: ["game.json is not an object"] }

  const only = (where: string, value: Record<string, unknown>, allowed: readonly string[]) => {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) fail(where === "" ? `unknown field ${key}` : `${where} has an unknown field ${key}`)
    }
  }
  const subset = <T extends string>(field: string, value: unknown, allowed: readonly T[], nonEmpty: boolean) => {
    if (!Array.isArray(value) || (nonEmpty && value.length === 0)) {
      fail(`${field} must be ${nonEmpty ? "a non-empty" : "an"} array of: ${allowed.join(", ")}`)
      return
    }
    for (const entry of value) if (!allowed.includes(entry as T)) fail(`${field}: ${String(entry)} is not one of ${allowed.join(", ")}`)
    if (new Set(value).size !== value.length) fail(`${field} names something twice`)
  }
  const oneOf = <T extends string>(field: string, value: unknown, allowed: readonly T[]) => {
    if (!allowed.includes(value as T)) fail(`${field} must be one of: ${allowed.join(", ")}`)
  }
  // skus, awards and events are required even when empty, so that "sells
  // nothing" is a statement a reviewer reads, not an omission nobody notices:
  // the kit grants a game only what it declares.
  const NONE: Record<string, string> = {
    skus: "the game sells nothing",
    awards: "the game pays no awards",
    events: "the game reports no events",
  }
  const named = (field: string, value: unknown, max: number, each: (name: string, entry: unknown) => void) => {
    if (value === undefined) {
      fail(`${field} is missing: write "${field}": {} if ${NONE[field] ?? "there are none"}`)
      return
    }
    if (!isRecord(value)) {
      fail(`${field} must be an object, {} for none`)
      return
    }
    const names = Object.keys(value)
    if (names.length > max) fail(`${field} holds at most ${max}`)
    for (const name of names) {
      if (!NAME.test(name) || name.length > 32) fail(`${field} name ${name} must be lower-case words joined by hyphens`)
      each(name, value[name])
    }
  }

  only("", input, [
    "schema", "id", "version", "title", "pitch", "play", "categories", "bands", "math", "contentNotes",
    "roundSeconds", "inputs", "saves", "multiplayer", "stage", "orientation", "problems", "skus", "awards", "events",
    "media", "burn", "stress", "pilot", "bar", "music", "smallTargets", "budget", "idleSeconds", "public",
  ])

  if (input["schema"] !== MANIFEST_SCHEMA) fail(`schema must be ${MANIFEST_SCHEMA}`)

  const id = input["id"]
  if (typeof id !== "string" || !NAME.test(id) || id.length < 2 || id.length > 40) {
    fail("id must be 2 to 40 characters of lower-case words joined by hyphens, the same as the game's directory")
  }
  if (typeof input["version"] !== "string" || !isSemver(input["version"])) fail("version must be a semantic version")
  if (!text(input["title"], 40)) fail("title must be 1 to 40 characters")

  const pitch = input["pitch"]
  if (!isRecord(pitch)) {
    fail("pitch must be { child, adult }")
  } else {
    only("pitch", pitch, ["child", "adult"])
    if (!text(pitch["child"], 80)) fail("pitch.child must be one line for a child, at most 80 characters")
    if (!text(pitch["adult"], 160)) fail("pitch.adult must be one line for an adult, at most 160 characters")
  }

  oneOf("play", input["play"], PLAY_KINDS)
  subset("categories", input["categories"], CATEGORIES, true)
  subset("bands", input["bands"], BANDS, true)
  if (typeof input["math"] !== "boolean") fail("math must say whether the game itself contains math")
  subset("contentNotes", input["contentNotes"], CONTENT_NOTES, false)
  if (!isInt(input["roundSeconds"], 5, 3600)) fail("roundSeconds must be a whole number of seconds, 5 to 3600")

  const inputs = input["inputs"]
  if (!isRecord(inputs)) {
    fail("inputs must be { touch, mouse, keyboard }")
  } else {
    only("inputs", inputs, ["touch", "mouse", "keyboard", "reason"])
    for (const kind of ["touch", "mouse", "keyboard"]) {
      if (typeof inputs[kind] !== "boolean") fail(`inputs.${kind} must be true or false`)
    }
    const missing = ["touch", "mouse", "keyboard"].some((kind) => inputs[kind] === false)
    if (missing && !text(inputs["reason"], 200)) fail("inputs.reason must say why an input is not supported")
    if (!missing && inputs["reason"] !== undefined) fail("inputs.reason is only for a missing input")
  }

  if (typeof input["saves"] !== "boolean") fail("saves must be true or false")
  oneOf("multiplayer", input["multiplayer"], MULTIPLAYER)
  oneOf("stage", input["stage"], STAGES)
  // Written out like stress: "any" is a statement too.
  if (input["orientation"] === undefined) fail('orientation is missing: write "orientation": "any" if the game plays either way')
  else oneOf("orientation", input["orientation"], ORIENTATIONS)
  subset("problems", input["problems"], PROBLEM_REASONS, false)

  named("skus", input["skus"], MAX_SKUS, (name, entry) => {
    if (!isRecord(entry)) {
      fail(`skus.${name} must be { price }`)
      return
    }
    only(`skus.${name}`, entry, ["price"])
    if (!isInt(entry["price"], 1, MAX_SKU_PRICE)) fail(`skus.${name}.price must be whole seconds, 1 to ${MAX_SKU_PRICE}`)
  })
  named("awards", input["awards"], MAX_AWARDS, (name, entry) => {
    if (!isRecord(entry)) {
      fail(`awards.${name} must be { amount, repeat }`)
      return
    }
    only(`awards.${name}`, entry, ["amount", "repeat"])
    if (!isInt(entry["amount"], 1, MAX_AWARD_AMOUNT)) fail(`awards.${name}.amount must be whole seconds, 1 to ${MAX_AWARD_AMOUNT}`)
    oneOf(`awards.${name}.repeat`, entry["repeat"], REPEATS)
  })
  named("events", input["events"], MAX_EVENTS, (name, fields) => {
    if (!isRecord(fields)) {
      fail(`events.${name} must map field names to field specs`)
      return
    }
    const names = Object.keys(fields)
    if (names.length > MAX_FIELDS) fail(`events.${name} has at most ${MAX_FIELDS} fields`)
    for (const field of names) {
      const where = `events.${name}.${field}`
      if (!NAME.test(field)) fail(`${where}: a field name is lower-case words joined by hyphens`)
      const spec = fields[field]
      if (!isRecord(spec)) {
        fail(`${where} must be { type, min, max } or { type: "enum", values }`)
      } else if (spec["type"] === "integer" || spec["type"] === "number") {
        only(where, spec, ["type", "min", "max"])
        const { min, max } = spec
        if (typeof min !== "number" || typeof max !== "number" || !Number.isFinite(min) || !Number.isFinite(max) || min > max) {
          fail(`${where} needs finite min and max, min no more than max`)
        }
      } else if (spec["type"] === "enum") {
        only(where, spec, ["type", "values"])
        const values = spec["values"]
        if (
          !Array.isArray(values) ||
          values.length === 0 ||
          values.length > 32 ||
          !values.every((value) => typeof value === "string" && NAME.test(value) && value.length <= 32) ||
          new Set(values).size !== values.length
        ) {
          fail(`${where}.values must be 1 to 32 different names (lower-case words joined by hyphens)`)
        }
      } else {
        fail(`${where}.type must be integer, number or enum: no free text`)
      }
    }
  })

  const media = input["media"]
  if (!isRecord(media)) {
    fail("media must be { image, clip? }")
  } else {
    only("media", media, ["image", "clip"])
    const image = media["image"]
    if (typeof image !== "string" || !isInsidePath(image) || !IMAGE.test(image)) {
      fail("media.image must be a .png, .webp, .jpg or .svg inside the game's directory")
    }
    const clip = media["clip"]
    if (clip !== undefined && (typeof clip !== "string" || !isInsidePath(clip) || !CLIP.test(clip))) {
      fail("media.clip must be a .webm or .mp4 inside the game's directory")
    }
  }

  if (!Object.hasOwn(BURN_CLASSES, input["burn"] as string)) fail(`burn must be one of: ${Object.keys(BURN_CLASSES).join(", ")}`)

  // Written out like skus, awards and events: false is a statement too.
  if (input["stress"] === undefined) fail('stress is missing: write "stress": false if the game has no heaviest-load mode')
  else if (typeof input["stress"] !== "boolean") fail("stress must be true or false")

  if (input["pilot"] !== undefined && typeof input["pilot"] !== "boolean") fail("pilot must be true or false")

  if (input["bar"] !== undefined && typeof input["bar"] !== "boolean") fail("bar must be true or false")

  if (input["music"] !== undefined && typeof input["music"] !== "boolean") fail("music must be true or false")

  const excused = input["smallTargets"]
  if (excused !== undefined) {
    if (!Array.isArray(excused) || excused.length === 0 || excused.length > MAX_SMALL_TARGETS) {
      fail(`smallTargets must be a list of { label, reason }, 1 to ${MAX_SMALL_TARGETS}; leave it out for none`)
    } else {
      excused.forEach((entry: unknown, i) => {
        if (!isRecord(entry)) {
          fail(`smallTargets[${i}] must be { label, reason }`)
          return
        }
        only(`smallTargets[${i}]`, entry, ["label", "reason"])
        if (!text(entry["label"], 80)) fail(`smallTargets[${i}].label must be the control's words or aria-label`)
        if (!text(entry["reason"], 200)) fail(`smallTargets[${i}].reason must say why the control is smaller than 44 px`)
      })
    }
  }

  const idle = input["idleSeconds"]
  if (idle !== undefined && !isInt(idle, 1, IDLE_MAX_SECONDS)) {
    fail(`idleSeconds must be a whole number of seconds, 1 to ${IDLE_MAX_SECONDS}`)
  }

  if (input["public"] !== undefined && typeof input["public"] !== "boolean") fail("public must be true or false")

  const budget = input["budget"]
  if (budget !== undefined) {
    if (!isRecord(budget)) {
      fail("budget must be { initial?, total?, reason }")
    } else {
      only("budget", budget, ["initial", "total", "reason"])
      if (!text(budget["reason"], 200)) fail("budget.reason must say why the default limits are not enough")
      for (const kind of ["initial", "total"] as const) {
        const value = budget[kind]
        if (value !== undefined && !isInt(value, 1, BUDGET_CEILING[kind])) {
          fail(`budget.${kind} must be whole bytes, at most ${BUDGET_CEILING[kind]}`)
        }
      }
      if (budget["initial"] === undefined && budget["total"] === undefined) fail("budget raises initial, total or both")
    }
  }

  if (problems.length > 0) return { ok: false, problems }
  return { ok: true, manifest: input as unknown as GameManifest }
}

/** Whether a host's shelf may carry this game: not the sample, not retired. */
export function onShelf(manifest: GameManifest): boolean {
  return (SHELF_STAGES as readonly string[]).includes(manifest.stage)
}

/**
 * Whether anyone on the web may play this game with no account: it says so
 * (`"public": true`) and a shelf carries it, so never the sample.
 */
export function onPublicShelf(manifest: GameManifest): boolean {
  return manifest.public === true && onShelf(manifest)
}

/** What a game may use, from what it declares. */
export function featuresOf(manifest: GameManifest): Feature[] {
  const features: Feature[] = []
  if (manifest.problems.length > 0) features.push("problems")
  if (Object.keys(manifest.skus).length + Object.keys(manifest.awards).length > 0) features.push("wallet")
  if (manifest.saves) features.push("saves")
  if (Object.keys(manifest.events).length > 0) features.push("events")
  if (manifest.multiplayer !== "none") features.push("rooms")
  return features
}

export function budgetOf(manifest: GameManifest): { initial: number; total: number } {
  return {
    initial: manifest.budget?.initial ?? DEFAULT_BUDGET.initial,
    total: manifest.budget?.total ?? DEFAULT_BUDGET.total,
  }
}

export function burnRateOf(manifest: GameManifest): BurnRate {
  return BURN_CLASSES[manifest.burn]
}
