/** The records an Insights question is answered from, as one numbered table.
 * People are "Student 1", "Student 2": names never leave AMP. Every number
 * the answer shows comes from a row here, put in by AMP. */
export type SheetPerson = {
  label: string;
  /** What AMP calls them, and puts back in an answer. */
  name: string;
  /** Their full name, where they go by another: hidden too. */
  also?: string;
};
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

/** Names that are also everyday words. One counts as a name when it is
 * capitalized, beside another part of the name, or where a name would stand
 * ("is mark ready?"); "will she finish?" keeps its verb. */
const words = new Set(
  "will may mark grace hope faith joy rose art grant chase hunter drew bill sue pat summer autumn april june august king major rich frank dean miles reed rain sky star angel jack".split(
    " ",
  ),
);
/** Surnames that are everyday words, "Strong" above all. Alone they say
 * nothing about anyone, so they count only beside another part. */
const surnameWords = new Set(
  "strong long young day week best price short small little brown white black green gray wise bright page ball wood stone field hill park ford north west case read".split(
    " ",
  ),
);
const beforeName =
  /\b(?:is|are|was|were|does|do|did|has|have|had|for|about|with|and|or|than|how['’]?s|what['’]?s|how about)\s+$/i;

/** One letter, lower case, no accent; always one character, so positions in
 * the folded text are positions in the text. */
const foldText = (text: string) =>
  [...text.normalize("NFC")]
    .map((c) => {
      const bare = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      return bare.length === c.length ? bare : c;
    })
    .join("");
const parts = (name: string): string[] =>
  foldText(name).match(/\p{L}+/gu) ?? [];

/** Typed contact details and dates. No question about practice needs one. */
const personal =
  /[^\s@]+@[^\s@]+\.[^\s@.,;?!]+|(?:\+?\d[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b|\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b|\b(?:19|20)\d\d\b/g;

/** Names become labels, in any case, with or without accents, first or last
 * name first. Every part of a name counts, alone too; a part several people
 * share becomes all their labels. Emails, phone numbers, dates and years go. */
export function hideNames(typed: string, people: readonly SheetPerson[]) {
  const text = typed.normalize("NFC").replace(personal, "[removed]");
  const folded = foldText(text);
  const named = people.map((person) => ({
    ...person,
    parts: [...parts(person.name), ...parts(person.also ?? "")],
  }));
  type Word = { text: string; start: number; end: number };
  const tokens: Word[] = [...folded.matchAll(/\p{L}+/gu)].map((m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }));
  const having = (token: Word | undefined, among = named) =>
    token ? among.filter((person) => person.parts.includes(token.text)) : [];
  let out = "";
  let at = 0;
  for (let i = 0; i < tokens.length; i++) {
    const first = tokens[i]!;
    let who = having(first);
    if (!who.length) continue;
    let last = i;
    while (
      tokens[last + 1] &&
      /^[\s,.'’-]{1,3}$/.test(
        folded.slice(tokens[last]!.end, tokens[last + 1]!.start),
      )
    ) {
      const both = having(tokens[last + 1], who);
      if (!both.length) break;
      who = both;
      last++;
    }
    if (last === i) {
      const word = first.text;
      // "Plan a week" is no one's initial.
      if (word.length === 1 && !who.some((p) => p.parts.length === 1)) continue;
      if (surnameWords.has(word) && who.every((p) => p.parts[0] !== word))
        continue;
      if (
        words.has(word) &&
        text[first.start] === folded[first.start] &&
        !beforeName.test(folded.slice(0, first.start))
      )
        continue;
    }
    const run = tokens
      .slice(i, last + 1)
      .map((token) => token.text)
      .join(" ");
    const exact = who.filter((p) =>
      [p.name, p.also ?? ""].some((name) => parts(name).join(" ") === run),
    );
    out +=
      text.slice(at, first.start) +
      (exact.length ? exact : who).map((p) => p.label).join(" or ");
    at = tokens[last]!.end;
    i = last;
  }
  return out + text.slice(at);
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
