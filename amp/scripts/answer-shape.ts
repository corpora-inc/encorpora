/** How an Insights answer reads once AMP has put its values in, and where
 * its figures come from: what the live checks assert (docs/ai-help.md).
 * Only a check of the table and the instructions. Nothing a reader sees goes
 * through it: a live answer is shown as it is written. */
import type { InsightReply } from "../src/ai/insights/contracts";
import type { Sheet } from "../src/ai/insights/sheet";

type Shown = { records: string; suggestion: string | null };

const sentences = (text: string) =>
  text.split(/(?<=[.!?])\s+(?=[\p{Lu}{“"])|\n+/u).filter((s) => s.trim());
const inOrder = (text: string, names: readonly string[]) =>
  names
    .flatMap((name) =>
      text
        .split(name)
        .slice(1)
        .map(() => name),
    )
    .filter(Boolean);
/** A question that asks for the class put into groups. */
const asksForGroups = (question: string) =>
  /\b(?:make|put|split|divide|form|sort|pair)\b.*\b(?:groups|pairs|teams|up)\b/i.test(
    question,
  );

/** What reads wrong. `names` are the class's, or the family's. */
export function shapeFaults(
  question: string,
  { records, suggestion }: Shown,
  names: readonly string[],
): string[] {
  const faults: string[] = [];
  const all = [records, suggestion ?? ""].join("\n");
  const flag = (what: string, found: RegExpMatchArray | null) =>
    found && faults.push(`${what}: ${found[0]}`);
  flag("a raw id", /[{}]|\b(?:as|[fsa])\d+\b/i.exec(all));
  flag("a raw label", /\bStudents? \d+/.exec(all));
  flag("a line of nothing", /^[^\p{L}\p{N}\n]+$/mu.exec(all));
  for (const found of all.matchAll(/\b([\p{L}\p{N}’']+)\s+\1\b/giu))
    if (!/^(?:that|had)$/i.test(found[1]!))
      faults.push(`a doubled word: ${found[0]}`);
  flag(
    "not a sentence",
    /\b(?:has|have|had|with) Grade \d|\bclass (?:has|have|had) (?:\d+ of|all \d|no student)|, who\b[:)]|\d+ skills? and \d+ skills?\b(?! (?:Strong|Earned|Tried))|\(\s*\)|\b(?:has|have|had|is|are|did) (?:has|have|had|is|are|did|got|keeps?)\b|\b(?:with|a|of|at|since|as|because) (?:did|has|keeps|got)\b/i.exec(
      all,
    ),
  );

  // The same words again straight after: "have a level above Grade 5 who
  // have a level above Grade 5".
  const said = all.toLowerCase().match(/[\p{L}\p{N}’'-]+/gu) ?? [];
  for (let i = 0; i < said.length; i++)
    for (const gap of [4, 5, 6, 7, 8, 9, 10])
      if (
        [0, 1, 2, 3].every(
          (n) =>
            /^\D+$/.test(said[i + n] ?? "") &&
            said[i + n] === said[i + n + gap],
        )
      ) {
        faults.push(`the same words again: ${said.slice(i, i + 4).join(" ")}`);
        i += gap;
        break;
      }

  const groups = asksForGroups(question);
  const lists: string[][] = [];
  for (const sentence of sentences(all)) {
    const its = sentence.toLowerCase().match(/[\p{L}\p{N}’'-]+/gu) ?? [];
    // "10 problems in 13 minutes" can be so of two students.
    const runs = its
      .slice(4)
      .map((_, i) => its.slice(i, i + 5).join(" "))
      .filter((words) => !/\d/.test(words));
    const run = runs.find((words, i) => runs.indexOf(words) !== i);
    if (run) faults.push(`says it twice in a sentence: ${run}`);
    const named = inOrder(sentence, names);
    const twice = named.find((name, i) => named.indexOf(name) !== i);
    if (twice) faults.push(`named twice in a sentence: ${twice}`);
    const again = /\b(this week|the last 28 days|today)\b.*\b\1\b/i.exec(
      sentence,
    );
    if (again && named.length < 2)
      faults.push(`says it twice in a sentence: ${again[1]}`);
    const list = [...new Set(named)];
    if (
      list.length > 2 &&
      lists.some((l) => l.filter((n) => list.includes(n)).length > 2)
    )
      faults.push(`a list of names again: ${list.join(", ")}`);
    lists.push(list);
  }
  if (groups)
    for (const name of names) {
      const times = inOrder(records, [name]).length;
      if (times !== 1)
        faults.push(
          `${name} is in ${times || "no"} group${times > 1 ? "s" : ""}`,
        );
    }

  const words = (text: string) =>
    names
      .reduce((left, name) => left.replaceAll(name, ""), text)
      .split(/\s+/)
      .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  // A list with a line each is AMP's own, and as long as it is.
  const prose = records.split("\n")[0]!;
  // Two students side by side take two sentences each.
  const both = new Set(inOrder(prose, names)).size === 2 ? 2 : 0;
  if (sentences(prose).length > 3 + both || words(prose) > 65 + 15 * both)
    faults.push(
      `long: ${sentences(prose).length} sentences, ${words(prose)} words of records`,
    );
  if (
    suggestion &&
    (sentences(suggestion).length > 2 || words(suggestion) > 45)
  )
    faults.push(
      `long: ${sentences(suggestion).length} sentences, ${words(suggestion)} words of suggestion`,
    );
  return faults;
}

const NUMBER =
  /\d[\d,.]*|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|dozen)\b/gi;
/** What Strong means, and the period a level's change is over. */
const DEFINED =
  /4 of (?:the|their) last 5|four of (?:the|their) last five|28 days/gi;

/** Where a reply's figures come from: how many facts it cites, each one
 * cited for someone it does not belong to (or a student no one asked
 * about), and each number in its records
 * that no fact put there. */
export function sourceFaults(
  question: string,
  reply: Pick<InsightReply, "records" | "suggestion">,
  sheet: Sheet,
  /** Who this conversation is about, when the question names someone. */
  asked: readonly string[] = [],
): { facts: number; misplaced: string[]; numbers: string[] } {
  const facts = new Map(sheet.facts.map((fact) => [fact.id, fact]));
  const misplaced: string[] = [];
  let cited = 0;
  for (const sentence of [reply.records, reply.suggestion ?? ""].flatMap(
    sentences,
  )) {
    let about: string | undefined;
    for (const [token] of sentence.matchAll(/Student \d+|\b[fF]\d+\b/g)) {
      if (token.startsWith("Student")) {
        about = token;
        if (asked.length && !asked.includes(token))
          misplaced.push(`${token} was not asked about: ${sentence}`);
        continue;
      }
      cited++;
      const fact = facts.get(token.toLowerCase());
      const list = fact?.what.endsWith(", who");
      if (!fact) misplaced.push(`${token} is not on the sheet: ${sentence}`);
      else if (fact.who.startsWith("Student") && fact.who !== about)
        misplaced.push(
          `${fact.who}'s “${fact.value}” for ${about ?? "no one named"}: ${sentence}`,
        );
      else if (!fact.who.startsWith("Student") && about && !list)
        misplaced.push(
          `the class's “${fact.value}” beside ${about}: ${sentence}`,
        );
    }
  }
  const own = reply.records
    .replace(/\{[^{}]*\}|Students? \d+/g, "")
    .replace(/\b(?:as|[fsa])\d+\b/gi, "")
    .replace(DEFINED, "");
  // "Make three groups": said back, not made up.
  const said = question.toLowerCase();
  return {
    facts: cited,
    misplaced,
    numbers: (own.match(NUMBER) ?? []).filter(
      (number) => !said.includes(number.toLowerCase()),
    ),
  };
}
