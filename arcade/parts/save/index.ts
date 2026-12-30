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

/**
 * One thing kept. `merge` keeps the better of two devices; `mine` is this one.
 * It is asked only when both have changed the thing since the last save they
 * shared (`join3`). `join` is the same with that save in hand: for what can go
 * down or away on purpose (a count that is spent, a game that is finished),
 * which `merge` alone would bring back.
 */
export type Field<T> = {
  empty(): T
  /** Whatever came back from the host. Never throws. */
  read(value: unknown): T
  merge(mine: T, theirs: T): T
  join?(base: T, mine: T, theirs: T): T
}

/** The same value, in whatever order its keys were set. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>]
  const names = Object.keys(x).filter((k) => x[k] !== undefined)
  return names.length === Object.keys(y).filter((k) => y[k] !== undefined).length && names.every((k) => same(x[k], y[k]))
}
/**
 * One thing on two devices, and as they last both had it. Whoever has not
 * touched it follows the other, whatever it is; only what both have changed is
 * for the field to settle.
 */
function join3<T>(f: Field<T>, base: T, mine: T, theirs: T): T {
  if (same(mine, base) || same(mine, theirs)) return theirs
  if (same(theirs, base)) return mine
  return f.join ? f.join(base, mine, theirs) : f.merge(mine, theirs)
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

/** A count or a best. It grows; if a game sets it back on purpose (rounds toward a box, once the box is opened), that is kept too. */
export const tally = (max = 1e9): Field<number> => ({
  empty: () => 0,
  read: (v) => readInt(v, max),
  merge: Math.max,
  join: (base, mine, theirs) => {
    const back = [mine, theirs].filter((n) => n < base)
    return Math.max(...(back.length > 0 ? back : [mine, theirs]))
  },
})

/** A row of them: stars by level, visits by place. */
export const tallies = (length: number, max: number): Field<number[]> => ({
  empty: () => new Array<number>(length).fill(0),
  read: (v) => readInts(v, length, max),
  merge: (a, b) => a.map((n, i) => Math.max(n, b[i] ?? 0)),
})

/** Bits: hints seen, ways won. `max`: the highest there can be (7 for three of them); bits above it, from a newer build, are left out and the rest kept. */
export const flags = (max = 0x7fffffff): Field<number> => {
  const mask = 2 ** Math.ceil(Math.log2(max + 1)) - 1
  return { empty: () => 0, read: (v) => readInt(v, 0x7fffffff) & mask, merge: (a, b) => a | b, join: (base, a, b) => (a | b) & ~(base & ~(a & b)) }
}

/** A set of keys: skus bought, gifts given, or a list of what has not been shown yet, struck off as it is. More than `limit` is a mistake in a save, not a child's. */
export const keys = (limit = 1000): Field<string[]> => ({
  empty: () => [],
  read: (v) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9:-]{1,40}$/.test(x)))].slice(0, limit) : []),
  merge: (a, b) => [...new Set([...a, ...b])],
  // Struck off by one is struck off.
  join: (base, a, b) => [...new Set([...a, ...b])].filter((k) => !base.includes(k) || (a.includes(k) && b.includes(k))),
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
    // Each part by itself: a new hat here does not undo a new coat there.
    join: (base, a, b) => each((k, f) => join3(f, base[k], a[k], b[k])),
  }
}

/** One of `of` for each of these ids the child has met; ids not in the list are dropped. */
export function table<T>(ids: readonly string[], of: Field<T>): Field<Record<string, T>> {
  const rows = (settle: (id: string) => T | undefined) => {
    const out: Record<string, T> = {}
    for (const id of ids) {
      const row = settle(id)
      if (row !== undefined) out[id] = row
    }
    return out
  }
  return {
    empty: () => ({}),
    read: (v) => {
      const o = readObject(v)
      const out: Record<string, T> = {}
      // A row of the wrong kind reads as an empty one, and an empty one was never met.
      if (o) for (const id of ids) if (o[id] !== undefined && o[id] !== null && (typeof o[id] === "object" ? !Array.isArray(o[id]) === !Array.isArray(of.empty()) : typeof o[id] === typeof of.empty())) out[id] = of.read(o[id])
      return out
    },
    // A row only one of them has is that row, never weighed against an empty one.
    merge: (a, b) => rows((id) => (a[id] === undefined ? b[id] : b[id] === undefined ? a[id] : of.merge(a[id], b[id]))),
    join: (base, a, b) => rows((id) => (a[id] === undefined ? b[id] : b[id] === undefined ? a[id] : join3(of, base[id] ?? of.empty(), a[id], b[id]))),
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
      if (a.date === b.date) return make(a.date, Math.max(a[best], b[best]), Math.max(a.streak, b.streak), Math.max(a.days, b.days))
      const [early, late] = a.date < b.date ? [a, b] : [b, a]
      if (early.date === "") return { ...late, days: Math.max(a.days, b.days) }
      // The later one's days in a row reach back to the earlier one's: they are one run. A tablet that slept through
      // yesterday says 1 today, and the phone knows better.
      const apart = daysBetween(early.date, late.date)
      const run = apart <= late.streak ? Math.max(late.streak, early.streak + apart) : late.streak
      return make(late.date, late[best], run, Math.max(late.days, early.days + 1))
    },
  }
}
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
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
    // A game both had and one has no more was finished there: it does not come back, unless the other has played on since.
    join: (base, mine, theirs) => {
      const like = (list: readonly T[], one: T) => list.find((k) => of.same(k, one))
      const live = (list: readonly T[], other: readonly T[]) => list.filter((k) => like(other, k) !== undefined || !same(like(base, k), k))
      const ours = live(mine, theirs)
      const others = live(theirs, mine)
      // Of a game both have, the one that was played on: this device's, if both were.
      const chosen = ours.map((k) => (same(like(base, k), k) ? (like(others, k) ?? k) : k))
      return [...chosen].reverse().reduce<T[]>((list, one) => put(list, one), others)
    },
    put,
    drop,
  }
}

// ─── The whole save ──────────────────────────────────────────────────────────

export type SaveKind<S> = {
  readonly empty: () => S
  readonly read: (data: unknown) => S
  readonly merge: (mine: S, theirs: S) => S
  /** With the last save both had. Use `reconcile`. */
  readonly join?: (base: S, mine: S, theirs: S) => S
}
export type SaveData<F extends Fields> = { v: number } & Values<F>
export type SaveOf<K> = K extends SaveKind<infer S> ? S : never

export function defineSave<F extends Fields>(spec: {
  /** Raise it when a field changes its meaning, and say in `migrate` how the last shape becomes this one. A new field needs neither. */
  readonly version: number
  readonly fields: F
  /** From version n to n + 1, for each n below `version`. */
  readonly migrate?: Readonly<Record<number, (old: Record<string, unknown>) => Record<string, unknown>>>
  /** What depends on more than one field, after they are merged. It settles only fields both devices changed. */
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
    join: (base, mine, theirs) => {
      const out = whole(all.join?.(base, mine, theirs) ?? all.merge(mine, theirs))
      if (!spec.join) return out
      const settled = { ...out }
      spec.join(settled, mine, theirs)
      const both = Object.keys(spec.fields).filter((k) => !same(mine[k], base[k]) && !same(theirs[k], base[k]))
      return { ...out, ...Object.fromEntries(both.map((k) => [k, settled[k]])) }
    },
  }
}

/**
 * The two saves of one child. `base` is the last save both had (the empty one,
 * before anything was loaded). What one of them has not touched since follows
 * the other, down to the parts of a record and the rows of a table; what both
 * have changed is settled by its field. So a chosen coat, a losing streak or a
 * game in progress is never lost to a default nobody chose, and what was
 * finished or spent does not come back.
 */
export const reconcile = <S extends object>(kind: SaveKind<S>, base: S, mine: S, theirs: S): S => (kind.join ? kind.join(base, mine, theirs) : kind.merge(mine, theirs))

/**
 * What a save would lose, for the game's own test. `full` must have every
 * field set to something other than its default, or it proves nothing: that is
 * a fault too. `[]` when all is well.
 */
export function saveFaults<S extends object>(kind: SaveKind<S>, full: S): string[] {
  const empty = kind.empty()
  const faults: string[] = []
  const equal = (what: string, got: S) => {
    for (const k of new Set([...Object.keys(full), ...Object.keys(got)]) as Set<keyof S>) {
      const [a, b] = [JSON.stringify(full[k]), JSON.stringify(got[k])]
      if (a !== b) faults.push(`${String(k)}: ${what}: ${a} became ${b}`)
    }
  }
  for (const k of Object.keys(empty) as (keyof S)[]) if (k !== "v" && JSON.stringify(full[k]) === JSON.stringify(empty[k])) faults.push(`${String(k)}: the test leaves it at its default`)
  const kept = () => kind.read(JSON.parse(JSON.stringify(full)))
  equal("read back", kept())
  equal("loaded into a new visit", reconcile(kind, empty, kind.empty(), kept()))
  // The host refused a store: another device had changed one thing, this one another.
  for (const k of Object.keys(empty) as (keyof S)[]) {
    if (k === "v") continue
    const touched = { ...kind.empty(), [k]: kept()[k] }
    equal(`changed here while another device changed the rest (${String(k)})`, reconcile(kind, empty, touched, { ...kept(), [k]: kind.empty()[k] }))
    equal(`changed elsewhere while this device changed the rest (${String(k)})`, reconcile(kind, empty, { ...kept(), [k]: kind.empty()[k] }, touched))
    // Set back on purpose by one of them.
    const cleared = { ...kept(), [k]: kind.empty()[k] }
    for (const [who, got] of [["here", reconcile(kind, kept(), cleared, kept())], ["elsewhere", reconcile(kind, kept(), kept(), cleared)]] as const) if (!same(got[k], cleared[k])) faults.push(`${String(k)}: set back ${who}, it came back`)
  }
  equal("merged with itself", kind.merge(kept(), kept()))
  return faults
}

/** The host refuses more than 32 KB; this leaves room for its own envelope. */
export const SAVE_BUDGET = 30_000
/** As the host counts: bytes, not characters. */
const bytesOf = (save: unknown): number => new TextEncoder().encode(JSON.stringify(save)).length
/**
 * A save that may outgrow the host's limit (replays, drawings): `shed` drops
 * the least dear thing it can from the copy and says whether it could.
 */
export function fitSave<S>(save: S, shed: (copy: S) => boolean, budget = SAVE_BUDGET): S {
  if (bytesOf(save) <= budget) return save
  const copy = JSON.parse(JSON.stringify(save)) as S
  while (bytesOf(copy) > budget) if (!shed(copy)) break
  return copy
}
