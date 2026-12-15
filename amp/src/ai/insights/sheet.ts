/** The records an Insights question is answered from, as one numbered table.
 * People are "Student 1", "Student 2": names never leave AMP. Every number
 * the answer shows comes from a row here, put in by AMP. */
export type SheetPerson = { label: string; name: string };
export type SheetFact = {
  id: string;
  /** A person's label, or "Class" / "Family". */
  who: string;
  what: string;
  value: string;
  /** Fewer than this many answers behind it: say so, conclude nothing. */
  thin?: boolean;
};
export type SheetSkill = {
  id: string;
  title: string;
  standards: readonly string[];
  grade: string;
};
/** Something the adult can open. The model picks from these; it makes none. */
export type SheetAction = { id: string; label: string };
export type Sheet = {
  scope: "family" | "class";
  today: string;
  people: readonly SheetPerson[];
  skills: readonly SheetSkill[];
  facts: readonly SheetFact[];
  actions: readonly SheetAction[];
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** First names that are also everyday words: only the capitalized form is a
 * name, so "will she finish?" keeps its verb. */
const words = new Set(
  "will may mark grace hope faith joy rose art grant chase hunter drew bill sue pat summer autumn april june august king major rich frank dean miles reed rain sky star angel jack".split(
    " ",
  ),
);
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** Names become labels, longest first so "Ann Marie" is not read as "Ann".
 * First names count too, unless two people share one. */
export function hideNames(text: string, people: readonly SheetPerson[]) {
  const forms = new Map<string, string | null>();
  for (const { name, label } of people) {
    const full = name.trim().toLowerCase();
    const first = full.split(/\s+/)[0]!;
    for (const form of new Set([full, first]))
      if (form)
        forms.set(
          form,
          forms.has(form) && forms.get(form) !== label ? null : label,
        );
  }
  return [...forms]
    .filter((entry): entry is [string, string] => entry[1] !== null)
    .sort((a, b) => b[0].length - a[0].length)
    .reduce(
      (out, [form, label]) =>
        out.replace(
          new RegExp(
            `(?<![\\p{L}\\p{N}])${escape(words.has(form) ? capital(form) : form)}(?![\\p{L}\\p{N}])`,
            words.has(form) ? "gu" : "giu",
          ),
          label,
        ),
      text,
    );
}

const cell = (text: string) => text.replace(/[|\n]/g, " ").trim();

/** The table as the model reads it. Values that could hold a name (a skill's
 * title never does) come only from AMP's own words. */
export function sheetText(sheet: Sheet): string {
  return [
    `Today: ${sheet.today}. Scope: ${sheet.scope}. ${sheet.people.length} ${
      sheet.scope === "family" ? "children" : "students"
    }: ${sheet.people.map((person) => person.label).join(", ") || "none"}.`,
    "Skills (id | title | standards | grade):",
    ...sheet.skills.map(
      (s) =>
        `${s.id} | ${cell(s.title)} | ${s.standards.join(" ") || "-"} | ${s.grade}`,
    ),
    "Facts (id | who | what | value | note):",
    ...sheet.facts.map(
      (f) =>
        `${f.id} | ${f.who} | ${cell(f.what)} | ${cell(f.value)} |${f.thin ? " few answers" : ""}`,
    ),
    "Actions (id | label):",
    ...sheet.actions.map((a) => `${a.id} | ${cell(a.label)}`),
  ].join("\n");
}
