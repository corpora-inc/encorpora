// The pretend AMP behind the development host: sample problems, a wallet with
// award rules, saves with revisions, and bots for rooms. No DOM here, so it is
// tested in Node; `page.ts` draws it.

import type { Json, RoomScope, Save } from "../../kit/src/contract.ts"
import type { RoomLink } from "../../kit/src/host.ts"
import type { RoomHub } from "../../kit/src/rooms.ts"

export type StorageLike = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

// ─── Problems ────────────────────────────────────────────────────────────────

export type SampleProblem = { readonly text: string; readonly answer: number }

/** A few simple problems, enough to play a game's math hook end to end. */
export function sampleProblem(random: () => number): SampleProblem {
  const pick = (low: number, high: number) => low + Math.floor(random() * (high - low + 1))
  const kind = pick(0, 2)
  if (kind === 0) {
    const a = pick(2, 19)
    const b = pick(2, 19)
    return { text: `${a} + ${b}`, answer: a + b }
  }
  if (kind === 1) {
    const a = pick(10, 30)
    const b = pick(1, a)
    return { text: `${a} − ${b}`, answer: a - b }
  }
  const a = pick(2, 9)
  const b = pick(2, 9)
  return { text: `${a} × ${b}`, answer: a * b }
}

export function grade(problem: SampleProblem, typed: string): boolean {
  return /^\d{1,4}$/.test(typed) && Number(typed) === problem.answer
}

// ─── Wallet ──────────────────────────────────────────────────────────────────

export type Repeat = "once" | "daily" | "session"

/**
 * One point a second, as the coordinator's defaults have it: a price of 30
 * seconds shows as 30 points.
 */
export function createPretendWallet(options: { storage: StorageLike; gameId: string; balance: number; today: () => string }) {
  const key = `arcade-devhost:awards:${options.gameId}`
  let balance = options.balance
  /** The server's daily cap on awards, reached: every award is refused. */
  let capped = false
  const thisSession = new Set<string>()
  const history = (): Record<string, string[]> => {
    try {
      return JSON.parse(options.storage.getItem(key) ?? "{}") as Record<string, string[]>
    } catch (error) {
      console.error("[devhost] the award history was not JSON; starting it again", error)
      return {}
    }
  }
  const bought = (): string[] => {
    try {
      const kept = JSON.parse(options.storage.getItem(ownedKey(options.gameId)) ?? "[]") as unknown
      return Array.isArray(kept) ? kept.filter((sku): sku is string => typeof sku === "string") : []
    } catch (error) {
      console.error("[devhost] the purchases kept were not JSON; starting them again", error)
      return []
    }
  }
  return {
    get balance() {
      return balance
    },
    setBalance(points: number) {
      balance = Math.max(0, Math.floor(points))
    },
    /** Spend, and record the sku as bought, as AMP's server does. */
    spend(input: { sku: string; seconds: number }): { ok: true; balance: number; owned: string[] } | { ok: false; code: "insufficient" } {
      if (balance < input.seconds) return { ok: false, code: "insufficient" }
      balance -= input.seconds
      const owned = [...new Set([...bought(), input.sku])]
      options.storage.setItem(ownedKey(options.gameId), JSON.stringify(owned))
      return { ok: true, balance, owned }
    },
    /** Every sku of this game with a spend on record. */
    owned: () => bought(),
    forgetPurchases() {
      options.storage.removeItem(ownedKey(options.gameId))
    },
    setCapped(value: boolean) {
      capped = value
    },
    award(input: { name: string; seconds: number; repeat: Repeat }): { ok: true; balance: number } | { ok: false; code: "repeat" | "capped" } {
      if (capped) return { ok: false, code: "capped" }
      const past = history()
      const days = past[input.name] ?? []
      const repeated =
        (input.repeat === "once" && days.length > 0) ||
        (input.repeat === "daily" && days.includes(options.today())) ||
        (input.repeat === "session" && thisSession.has(input.name))
      if (repeated) return { ok: false, code: "repeat" }
      thisSession.add(input.name)
      options.storage.setItem(key, JSON.stringify({ ...past, [input.name]: [...days, options.today()] }))
      balance += input.seconds
      return { ok: true, balance }
    },
    clearAwards() {
      options.storage.removeItem(key)
      thisSession.clear()
    },
  }
}

// ─── Saves ───────────────────────────────────────────────────────────────────

/** One save per game, kept by the host page. */
export function createPretendSaves(options: { storage: StorageLike; gameId: string }) {
  const key = saveKey(options.gameId)
  const read = (): Save | null => {
    const raw = options.storage.getItem(key)
    if (raw === null) return null
    try {
      return JSON.parse(raw) as Save
    } catch (error) {
      console.error("[devhost] the kept save was not JSON; dropping it", error)
      return null
    }
  }
  return {
    load: read,
    store(input: { data: Json; base: number }): { ok: true; revision: number } | { ok: false; save: Save } {
      const current = read()
      if (current && input.base !== current.revision) return { ok: false, save: current }
      // With no save kept (cleared from the panel), any base starts again at 1.
      const revision = (current?.revision ?? 0) + 1
      options.storage.setItem(key, JSON.stringify({ data: input.data, revision }))
      return { ok: true, revision }
    },
    /** As if another device saved: same data, one revision newer. */
    bump() {
      const current = read()
      options.storage.setItem(key, JSON.stringify({ data: current?.data ?? null, revision: (current?.revision ?? 0) + 1 }))
    },
    /** Put a save in place, one revision newer than the one kept: as a game on another device would. */
    seed(data: Json): number {
      const revision = (read()?.revision ?? 0) + 1
      options.storage.setItem(key, JSON.stringify({ data, revision }))
      return revision
    },
    clear() {
      options.storage.removeItem(key)
    },
  }
}

/** Where the host page keeps a game's save: `localStorage`, under this key. */
export const saveKey = (gameId: string) => `arcade-devhost:save:${gameId}`

/** Where the host page keeps what was bought in a game, beside its save. */
export const ownedKey = (gameId: string) => `arcade-devhost:owned:${gameId}`

// ─── Bots ────────────────────────────────────────────────────────────────────

export const BOT_AVATARS: readonly (readonly string[])[] = [
  ["skin-1", "hair-3", "top-2"],
  ["skin-4", "hair-1", "top-5"],
  ["skin-2", "hair-6", "top-1"],
  ["skin-5", "hair-2", "top-4"],
  ["skin-3", "hair-4", "top-3"],
]

/**
 * Bots that replay the player's own state messages, each a little later than
 * the last. A game's state means nothing to the host, so a bot cannot play the
 * game; replaying a real player is the honest stand-in, and it keeps a race or
 * an arena populated with members who move like people.
 */
export function startGhostBots(options: {
  hub: RoomHub
  scope: RoomScope
  count: number
  /** The player's own link, whose messages the bots replay. */
  player: RoomLink
  /** Seconds behind the player for the first bot; each next bot one more. */
  delay?: number
  now?: () => number
}): { readonly links: readonly RoomLink[]; stop(): void } {
  const now = options.now ?? (() => Date.now())
  const delay = options.delay ?? 1
  const links: RoomLink[] = []
  const history: { at: number; state: readonly number[] }[] = []
  const sent: number[] = []
  for (let i = 0; i < options.count; i++) {
    const link = options.hub.join(options.scope, {
      avatar: BOT_AVATARS[i % BOT_AVATARS.length] ?? null,
      label: options.scope === "class" ? `Bot ${i + 1}` : null,
    })
    links.push(link)
    sent.push(-1)
  }
  const first = links[0]
  first?.onState((from, state) => {
    if (from !== options.player.self) return
    history.push({ at: now(), state })
    if (history.length > 600) history.shift()
  })
  const timer = setInterval(() => {
    const at = now()
    links.forEach((link, i) => {
      const behind = (delay + i) * 1000
      let index = -1
      for (let h = history.length - 1; h >= 0; h--) {
        if ((history[h]?.at ?? Number.POSITIVE_INFINITY) <= at - behind) {
          index = h
          break
        }
      }
      const entry = history[index]
      if (index >= 0 && entry && entry.at !== sent[i]) {
        sent[i] = entry.at
        link.send(entry.state)
      }
    })
  }, 100)
  return {
    links,
    stop() {
      clearInterval(timer)
      for (const link of links) link.leave()
    },
  }
}
