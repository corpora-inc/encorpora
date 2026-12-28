import {
  guessMapping,
  mappingHasName,
  namedStudentId,
  tableFromRows,
  type FieldKey,
  type Table,
} from "../../../../schools/sources/csv";
import {
  looksLikeEmail,
  nameKey,
  splitName,
  type RosterRow,
} from "../../../../schools/sources/rows";

/** What a list says of a student beside their name. */
export type Listed = { name: string; identifier?: string; email?: string };
/** One class's students, first name first, as a file or a paste lists them. */
export type ClassList = { label: string; names: string[]; listed: Listed[] };

/** The list's IDs and addresses for the students a class was made with, as
 * the class's own import takes them. A name changed since, or one that two
 * students share, matches no one and is left out. */
export function listedRows(
  names: readonly string[],
  listed: readonly Listed[],
): RosterRow[] {
  const once = (all: readonly string[]) => {
    const seen = new Map<string, number>();
    for (const name of all)
      seen.set(nameKey(name), (seen.get(nameKey(name)) ?? 0) + 1);
    return (name: string) => seen.get(nameKey(name)) === 1;
  };
  const inClass = once(names);
  const inList = once(listed.map(({ name }) => name));
  return listed.flatMap(({ name, identifier, email }, index) => {
    if ((!identifier && !email) || !inClass(name) || !inList(name)) return [];
    const parts = splitName(name);
    return [
      {
        line: index + 1,
        role: "student" as const,
        sourcedId:
          identifier ?? namedStudentId(parts.givenName, parts.familyName),
        ...parts,
        ...(identifier ? { identifier } : {}),
        ...(email ? { email } : {}),
        classes: [],
      },
    ];
  });
}

/** Rows a report prints above its own heading ("Class roster, Fall"). */
const TITLE_ROWS = 8;

/** The table from its heading down: a school's export often opens with its
 * title and a date. */
function fromHeading(table: Table): Table {
  if (table.headed) return table;
  for (let skip = 1; skip <= Math.min(TITLE_ROWS, table.rows.length); skip++) {
    const below = tableFromRows(table.rows.slice(skip));
    if (below.headed && mappingHasName(guessMapping(below))) return below;
  }
  return table;
}

/** The students in a table, one list a class it names. Teachers and parents
 * in it are left out, and a student listed twice under one ID is one. */
export function classLists(input: Table, label: string): ClassList[] {
  const table = fromHeading(input);
  const mapping = guessMapping(table);
  const column = (field: FieldKey) => {
    const found = Object.entries(mapping).find(([, value]) => value === field);
    return found ? Number(found[0]) : -1;
  };
  const at = {
    name: column("name"),
    given: column("givenName"),
    family: column("familyName"),
    id: column("id"),
    email: column("email"),
    class: column("class"),
    role: column("role"),
  };
  // No heading, and names in two columns side by side: one name in two parts.
  const looksName = (index: number) =>
    index < table.headers.length &&
    table.rows.length > 0 &&
    table.rows.every((row) =>
      /^\p{L}[\p{L} .'’-]*$/u.test((row[index] ?? "").trim()),
    );
  const second =
    !table.headed && at.name >= 0 && looksName(at.name + 1) ? at.name + 1 : -1;
  const lists = new Map<string, { listed: Listed[]; ids: Set<string> }>();
  for (const row of table.rows) {
    const read = (index: number) =>
      index < 0 ? "" : (row[index] ?? "").replace(/\s+/g, " ").trim();
    const role = read(at.role).toLowerCase();
    if (role && !/^(student|learner|pupil)/.test(role)) continue;
    const whole = [read(at.name), read(second)].filter(Boolean).join(" ");
    const parts = whole
      ? splitName(whole)
      : { givenName: read(at.given), familyName: read(at.family) };
    const name = [parts.givenName, parts.familyName].filter(Boolean).join(" ");
    if (!name) continue;
    const key = read(at.class) || label;
    const list = lists.get(key) ?? { listed: [], ids: new Set<string>() };
    lists.set(key, list);
    const id = read(at.id);
    if (id && list.ids.has(id)) continue;
    if (id) list.ids.add(id);
    const email = read(at.email).toLowerCase();
    list.listed.push({
      name,
      ...(id && id.length <= 100 ? { identifier: id } : {}),
      ...(looksLikeEmail(email) ? { email } : {}),
    });
  }
  return [...lists].map(([key, { listed }]) => ({
    label: key,
    names: listed.map(({ name }) => name),
    listed,
  }));
}
