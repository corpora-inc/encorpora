// What a game keeps through being saved, started again and saved again. Pure.
//
// A second save is not the first one word for word: a visit counts itself, a
// day turns. What must never happen is a thing the child had going back to
// what a new child has. So a field is lost when the first save had something
// other than a new child's value and the second has the new child's value
// again, or has no such field at all.

type Fields = ReadonlyMap<string, string>

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

/** Every field by its path; a list is one field. */
export function fieldsOf(value: unknown, path = ""): Fields {
  if (!isRecord(value) || (Object.keys(value).length === 0 && path !== "")) return new Map([[path || "the save", JSON.stringify(value)]])
  return new Map(Object.entries(value).flatMap(([key, entry]) => [...fieldsOf(entry, path ? `${path}.${key}` : key)]))
}

const short = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text)

/** What `second` lost of `first`, given what a new child's save holds. */
export function lost(first: unknown, second: unknown, fresh: unknown): string[] {
  const after = fieldsOf(second)
  const blank = fieldsOf(fresh)
  const gone: string[] = []
  for (const [path, was] of fieldsOf(first)) {
    const now = after.get(path)
    if (now === was) continue
    // An empty box that filled up is no loss.
    if ((was === "{}" || was === "[]") && now === undefined) continue
    if (now === undefined && ![...after.keys()].some((key) => key.startsWith(`${path}.`))) gone.push(`${path} was ${short(was)} and is gone`)
    else if (now !== undefined && now === blank.get(path)) gone.push(`${path} was ${short(was)} and is ${short(now)} again`)
  }
  return gone
}
