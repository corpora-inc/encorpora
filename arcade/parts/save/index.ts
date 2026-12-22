// The save: what a child keeps from one visit to the next. A game describes
// each thing it keeps once, as a field; the part makes the empty save, the
// reader and the merge from that, so the three can never disagree.
//
//   * Read defensively: a damaged save, or one from a newer build, never
//     breaks the game. What cannot be read is dropped, never thrown on.
//   * Merged field by field when two devices saved: the better of each.
//   * Versioned: an older shape is brought up to date step by step first.
//
// Plain JSON, up to 32 KB (the host's limit).

/** One thing kept. `merge` keeps the better of two devices; `mine` is this one. */
export type Field<T> = {
  empty(): T
  /** Whatever came back from the host. Never throws. */
  read(value: unknown): T
  merge(mine: T, theirs: T): T
}
export type Fields = Record<string, Field<unknown>>
type Values<F extends Fields> = { -readonly [K in keyof F]: ReturnType<F[K]["empty"]> }

// ─── Reading anything ────────────────────────────────────────────────────────

/** A whole number from 0 to `max`; anything else is 0. */
export const readInt = (v: unknown, max = 1e9): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0)
/** A short id of small letters, digits and hyphens. */
export const readId = (v: unknown, fallback: string): string => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : fallback)
/** A calendar day, or "". */
export const readDay = (v: unknown): string => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "")
export const readObject = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
export const readInts = (v: unknown, length: number, max: number): number[] => Array.from({ length }, (_, i) => (Array.isArray(v) ? readInt(v[i], max) : 0))

// ─── Fields ──────────────────────────────────────────────────────────────────

export const field = <T>(f: Field<T>): Field<T> => f

/** A count or a best that only grows. */
export const tally = (max = 1e9): Field<number> => ({ empty: () => 0, read: (v) => readInt(v, max), merge: Math.max })

/** A row of them: stars by level, visits by place. */
export const tallies = (length: number, max: number): Field<number[]> => ({
  empty: () => new Array<number>(length).fill(0),
  read: (v) => readInts(v, length, max),
  merge: (a, b) => a.map((n, i) => Math.max(n, b[i] ?? 0)),
})

/** Bits set once and never cleared: hints seen, ways won. */
export const flags = (max = 2 ** 30): Field<number> => ({ empty: () => 0, read: (v) => readInt(v, max), merge: (a, b) => a | b })

/** A set of keys that only grows: skus bought, gifts given. */
export const keys = (limit = 64): Field<string[]> => ({
  empty: () => [],
  read: (v) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, limit) : []),
  merge: (a, b) => [...new Set([...a, ...b])],
})

/** What the child chose, by id: this device's choice stands. */
export const choice = (first: string): Field<string> => ({ empty: () => first, read: (v) => readId(v, first), merge: (mine) => mine })

/** Several fields under one name. */
export function record<F extends Fields>(fields: F): Field<Values<F>> {
  const each = (make: (key: string, f: Field<unknown>) => unknown) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, make(k, f)])) as Values<F>
  return {
    empty: () => each((_, f) => f.empty()),
    read: (v) => {
      const o = readObject(v)
      return each((k, f) => f.read(o?.[k]))
    },
    merge: (a, b) => each((k, f) => f.merge(a[k], b[k])),
  }
}

/** One of `of` for each of these ids the child has met; ids not in the list are dropped. */
export function table<T>(ids: readonly string[], of: Field<T>): Field<Record<string, T>> {
  return {
    empty: () => ({}),
    read: (v) => {
      const o = readObject(v)
      const out: Record<string, T> = {}
      if (o) for (const id of ids) if (readObject(o[id]) || typeof o[id] === "number") out[id] = of.read(o[id])
      return out
    },
    merge: (a, b) => {
      const out: Record<string, T> = {}
      for (const id of ids) {
        const mine = a[id]
        const theirs = b[id]
        if (mine !== undefined || theirs !== undefined) out[id] = of.merge(mine ?? of.empty(), theirs ?? of.empty())
      }
      return out
    },
  }
}

/** Today's puzzle: the best of the last day played, days in a row, and days in all. `best`: the name the score is kept under. */
export type Streak<K extends string = "best"> = { date: string; streak: number; days: number } & { [P in K]: number }
export function streak<K extends string = "best">(max: number, best: K = "best" as K): Field<Streak<K>> {
  const make = (date: string, score: number, run: number, days: number) => ({ date, [best]: score, streak: run, days }) as Streak<K>
  return {
    empty: () => make("", 0, 0, 0),
    read: (v) => {
      const o = readObject(v)
      return make(readDay(o?.["date"]), readInt(o?.[best], max), readInt(o?.["streak"], 9999), readInt(o?.["days"], 99999))
    },
    merge: (a, b) => {
      const days = Math.max(a.days, b.days)
      if (a.date === b.date) return make(a.date, Math.max(a[best], b[best]), Math.max(a.streak, b.streak), days)
      return { ...(a.date > b.date ? a : b), days }
    },
  }
}
/** Today's done. The streak grows if yesterday's was; `before` is `dayBefore(day)`. Whether it was the first time today. */
export function playedToday<K extends string = "best">(s: Streak<K>, day: string, before: string, score: number, best: K = "best" as K): boolean {
  const kept = s as Record<string, number | string>
  if (s.date === day) {
    kept[best] = Math.max(s[best], score)
    return false
  }
  Object.assign(s, { streak: s.date === before ? s.streak + 1 : 1, days: s.days + 1, date: day, [best]: score })
  return true
}

/** A book of things met, a bit each, by page: kept as hexadecimal, as small as it can be. */
export const book = (pages: readonly string[]): Field<Record<string, string>> => ({
  empty: () => ({}),
  read: (v) => {
    const o = readObject(v)
    const out: Record<string, string> = {}
    for (const p of pages) {
      const bits = o?.[p]
      if (typeof bits === "string" && /^[0-9a-f]{1,16}$/.test(bits)) out[p] = bits
    }
    return out
  },
  merge: (a, b) => {
    const out: Record<string, string> = {}
    for (const p of pages) {
      const bits = bitsOf(a, p) | bitsOf(b, p)
      if (bits > 0n) out[p] = bits.toString(16)
    }
    return out
  },
})
const bitsOf = (b: Readonly<Record<string, string>>, page: string) => BigInt(`0x${b[page] ?? "0"}`)
export const bookHas = (b: Readonly<Record<string, string>>, page: string, i: number): boolean => ((bitsOf(b, page) >> BigInt(i)) & 1n) === 1n
export function bookCount(b: Readonly<Record<string, string>>, page: string): number {
  let n = 0
  for (let bits = bitsOf(b, page); bits > 0n; bits >>= 1n) if ((bits & 1n) === 1n) n += 1
  return n
}
/** One more met. True the first time. */
export function bookAdd(b: Record<string, string>, page: string, i: number): boolean {
  if (bookHas(b, page, i)) return false
  b[page] = (bitsOf(b, page) | (1n << BigInt(i))).toString(16)
  return true
}

/**
 * Games left in progress, the newest first, one of each: a game is there to
 * go on with whatever is played next. `same`: two that a child would call the
 * same game (this level, this friend).
 */
export function kept<T>(of: { readonly max: number; readonly same: (a: T, b: T) => boolean; readonly read: (v: unknown) => T | null }): Field<T[]> & {
  readonly put: (list: readonly T[], one: T) => T[]
  readonly drop: (list: readonly T[], like: T) => T[]
} {
  const drop = (list: readonly T[], like: T) => list.filter((k) => !of.same(k, like))
  const put = (list: readonly T[], one: T) => [one, ...drop(list, one)].slice(0, of.max)
  return {
    empty: () => [],
    read: (v) => {
      let list: T[] = []
      for (const x of (Array.isArray(v) ? v : []).slice(0, of.max).reverse()) {
        const one = of.read(x)
        if (one !== null) list = put(list, one)
      }
      return list
    },
    merge: (mine, theirs) => [...mine].reverse().reduce<T[]>((list, one) => put(list, one), [...theirs]),
    put,
    drop,
  }
}

// ─── The whole save ──────────────────────────────────────────────────────────

export type SaveKind<S> = {
  readonly empty: () => S
  readonly read: (data: unknown) => S
  readonly merge: (mine: S, theirs: S) => S
}
export type SaveData<F extends Fields> = { v: number } & Values<F>
export type SaveOf<K> = K extends SaveKind<infer S> ? S : never

export function defineSave<F extends Fields>(spec: {
  /** Raise it when a field changes its meaning, and say in `migrate` how the last shape becomes this one. A new field needs neither. */
  readonly version: number
  readonly fields: F
  /** From version n to n + 1, for each n below `version`. */
  readonly migrate?: Readonly<Record<number, (old: Record<string, unknown>) => Record<string, unknown>>>
  /** What depends on more than one field, after they are merged. */
  readonly join?: (out: SaveData<F>, mine: SaveData<F>, theirs: SaveData<F>) => void
}): SaveKind<SaveData<F>> {
  for (let v = 1; v < spec.version; v++) if (!spec.migrate?.[v]) throw new Error(`the save is at version ${spec.version}: say how version ${v} becomes ${v + 1}`)
  const all = record(spec.fields)
  const upToDate = (data: unknown): unknown => {
    let d = readObject(data)
    if (!d) return data
    for (let v = Math.max(1, readInt(d["v"])); v < spec.version; v++) {
      try {
        d = readObject(spec.migrate?.[v]?.(d)) ?? d
      } catch (error) {
        console.error(`the save could not be brought from version ${v} to ${v + 1}: reading what can be read`, error)
      }
    }
    return d
  }
  const whole = (values: Values<F>) => ({ v: spec.version, ...values }) as SaveData<F>
  return {
    empty: () => whole(all.empty()),
    read: (data) => whole(all.read(upToDate(data))),
    merge: (mine, theirs) => {
      const out = whole(all.merge(mine, theirs))
      spec.join?.(out, mine, theirs)
      return out
    },
  }
}

/**
 * The two saves of one child, a field at a time. What this device has not
 * touched since `base` (the last save both had, or the empty one) follows the
 * other's; what it has touched is merged as its own. So a chosen coat, a
 * losing streak or a game in progress is never lost to a default nobody
 * chose. `first`: nothing has been loaded yet, so an untouched field is the
 * host's exactly as it came, whatever its merge would make of an empty one.
 */
export function reconcile<S extends object>(kind: SaveKind<S>, base: S, mine: S, theirs: S, first: boolean): S {
  const ours = kind.merge(mine, theirs)
  const others = first ? theirs : kind.merge(theirs, mine)
  const touched = (k: keyof S) => JSON.stringify(mine[k]) !== JSON.stringify(base[k])
  return Object.fromEntries((Object.keys(ours) as (keyof S)[]).map((k) => [k, touched(k) ? ours[k] : others[k]])) as S
}

/**
 * What a save would lose, for the game's own test. `full` must have every
 * field set to something other than its default, or it proves nothing: that is
 * a fault too. `[]` when all is well.
 */
export function saveFaults<S extends object>(kind: SaveKind<S>, full: S): string[] {
  const empty = kind.empty()
  const faults: string[] = []
  const same = (what: string, got: S) => {
    for (const k of new Set([...Object.keys(full), ...Object.keys(got)]) as Set<keyof S>) {
      const [a, b] = [JSON.stringify(full[k]), JSON.stringify(got[k])]
      if (a !== b) faults.push(`${String(k)}: ${what}: ${a} became ${b}`)
    }
  }
  for (const k of Object.keys(empty) as (keyof S)[]) if (k !== "v" && JSON.stringify(full[k]) === JSON.stringify(empty[k])) faults.push(`${String(k)}: the test leaves it at its default`)
  const kept = () => kind.read(JSON.parse(JSON.stringify(full)))
  same("read back", kept())
  same("loaded into a new visit", reconcile(kind, empty, kind.empty(), kept(), true))
  same("merged with itself", kind.merge(kept(), kept()))
  return faults
}

/** The host refuses more than 32 KB; this leaves room for its own envelope. */
export const SAVE_BUDGET = 30_000
/**
 * A save that may outgrow the host's limit (replays, drawings): `shed` drops
 * the least dear thing it can from the copy and says whether it could.
 */
export function fitSave<S>(save: S, shed: (copy: S) => boolean, budget = SAVE_BUDGET): S {
  if (JSON.stringify(save).length <= budget) return save
  const copy = JSON.parse(JSON.stringify(save)) as S
  while (JSON.stringify(copy).length > budget) if (!shed(copy)) break
  return copy
}
