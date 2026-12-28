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
export type ClassList = {
  label: string;
  names: string[];
  listed: Listed[];
  /** IDs the list gives to more than one name, and the file's rows. Those
   * students are in the list without the ID: whose it is, no one knows. */
  conflicts: IdConflict[];
};
export type IdConflict = {
  id: string;
  rows: { row: number; name: string }[];
};

/** The names in the box that the list didn't put there: typed by hand, or
 * the list's own that the teacher has corrected since. */
export function typedBeside(text: string, listed: readonly Listed[]) {
  const left = new Map<string, number>();
  for (const { name } of listed) left.set(name, (left.get(name) ?? 0) + 1);
  return text
    .split(/\r?\n/)
    .filter((line) => {
      const count = left.get(line.trim()) ?? 0;
      if (count) left.set(line.trim(), count - 1);
      return !count;
    })
    .join("\n")
    .trim();
}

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
    const below = tableFromRows(
      table.rows.slice(skip),
      table.lines.slice(skip),
    );
    if (below.headed && mappingHasName(guessMapping(below))) return below;
  }
  return table;
}

/** The students in a table, one list a class it names. Teachers and parents
 * in it are left out. A student listed twice, by the same ID and name, is
 * one; an ID on two different names is a conflict, and both students stay. */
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
  const lists = new Map<
    string,
    { listed: Listed[]; ids: Map<string, IdConflict["rows"]> }
  >();
  for (const [index, row] of table.rows.entries()) {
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
    const list: {
      listed: Listed[];
      ids: Map<string, IdConflict["rows"]>;
    } = lists.get(key) ?? { listed: [], ids: new Map() };
    lists.set(key, list);
    const id = read(at.id);
    if (id) {
      const same = list.ids.get(id) ?? [];
      if (same.some((entry) => nameKey(entry.name) === nameKey(name))) continue;
      list.ids.set(id, [...same, { row: table.lines[index]!, name }]);
    }
    const email = read(at.email).toLowerCase();
    list.listed.push({
      name,
      ...(id && id.length <= 100 ? { identifier: id } : {}),
      ...(looksLikeEmail(email) ? { email } : {}),
    });
  }
  return [...lists].map(([key, { listed, ids }]) => {
    const conflicts = [...ids].flatMap(([id, rows]) =>
      rows.length > 1 ? [{ id, rows }] : [],
    );
    const unsure = new Set(conflicts.map(({ id }) => id));
    return {
      label: key,
      names: listed.map(({ name }) => name),
      listed: listed.map(({ identifier, ...student }) =>
        identifier && !unsure.has(identifier)
          ? { ...student, identifier }
          : student,
      ),
      conflicts,
    };
  });
}
