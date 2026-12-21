import { gradeName } from "../../learning/level-check";
import { medianOf } from "../../schools/practice-rules";
import { inSentence, joinNames } from "../../schools/today";
import type { StudentRecords } from "./class-sheet";
import {
  count,
  FEW,
  levelChange,
  minutes,
  skillLevel,
  skillTitle,
  standing,
} from "./records";

/** Groups of a class a teacher can use as they stand (class-sheet.ts puts
 * each on the sheet as one fact): the model never puts one together. */
export type Gaps = ReadonlyMap<string, readonly string[]>;
type Named = (student: StudentRecords) => string;
/** Grades between a skill and the group it is for. */
const NEAR = 1.5;

const names = (who: readonly StudentRecords[], name: Named) =>
  joinNames(who.map(name), who.length);

const NUMBERS = "two three four five six seven eight nine ten".split(" ");
const NUMBER = `(${NUMBERS.join("|")}|\\d{1,2})`;
/** How many groups a teacher asks for: "four groups", "groups of three",
 * "pairs". Three when they don't say. */
export function groupsAskedFor(question: string, students: number): number {
  const find = (pattern: string) => {
    const word = new RegExp(`\\b${pattern}\\b`, "i").exec(question)?.[1];
    if (!word) return 0;
    const at = NUMBERS.indexOf(word.toLowerCase());
    return at < 0 ? Number(word) : at + 2;
  };
  const size = /\b(?:pairs?|partners?)\b/i.test(question)
    ? 2
    : find(`(?:groups?|teams?) of ${NUMBER}`);
  const asked = size
    ? // No one is left alone: eleven in pairs is four pairs and a three.
      size === 2
      ? Math.floor(students / size)
      : Math.round(students / size)
    : find(`${NUMBER} (?:[a-z]+ )?(?:groups|teams)`) || 3;
  return Math.max(1, Math.min(asked, Math.ceil(students / 2)));
}

/** What the most of a group still need: a skill they keep missing, or have
 * tried and not yet got right without help, near their own level. */
function need(
  group: readonly StudentRecords[],
  gaps: Gaps,
  used: ReadonlySet<string>,
) {
  const middle = medianOf(group.map((s) => s.level!.level))!;
  const tally = new Map<string, number>();
  for (const { personId, evidence } of group)
    for (const e of evidence)
      if (
        !used.has(e.skillId) &&
        Math.abs(skillLevel(e.skillId) - middle) <= NEAR &&
        (standing(e) === "Tried" || gaps.get(e.skillId)?.includes(personId))
      )
        tally.set(e.skillId, (tally.get(e.skillId) ?? 0) + 1);
  return [...tally]
    .filter(([, n]) => n > 1)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0];
}

/** The class in groups of a size, by likely level, each with what to work
 * on: a line each, and every student in one of them. */
export function levelGroups(
  students: readonly StudentRecords[],
  wanted: number,
  gaps: Gaps,
  name: Named,
): string {
  const placed = students
    .filter((s) => (s.level?.answered ?? 0) >= FEW)
    .sort((a, b) => a.level!.level - b.level!.level);
  const rest = students.filter((s) => !placed.includes(s));
  const groups = Math.min(wanted, placed.length);
  const used = new Set<string>();
  const lines = Array.from({ length: groups }, (_, i) => {
    const cut = (at: number) => Math.round((at * placed.length) / groups);
    const group = placed.slice(cut(i), cut(i + 1));
    // In the class's own order: by level would rank them.
    const listed = students.filter((s) => group.includes(s));
    const span = [
      ...new Set(
        [group[0]!, group.at(-1)!].map((s) => gradeName(s.level!.level)),
      ),
    ].join(" to ");
    const [skill, still] = need(group, gaps, used) ?? [];
    if (skill) used.add(skill);
    return `Group ${i + 1}, ${span}: ${names(listed, name)}.${skill ? ` Work on ${inSentence(skillTitle(skill))}, which ${still} of them still need.` : ""}`;
  });
  if (rest.length)
    lines.push(`Too few answers to place yet: ${names(rest, name)}.`);
  return lines.join("\n");
}

/** Small groups by a skill they keep missing, the largest first, each
 * student in one; then everyone else. Null when no two share one. */
export function gapGroups(
  students: readonly StudentRecords[],
  gaps: Gaps,
  name: Named,
): string | null {
  let left = [...students];
  const lines: string[] = [];
  const largest = [...gaps].sort(([, a], [, b]) => b.length - a.length);
  for (const [skill, who] of largest) {
    const group = left.filter((s) => who.includes(s.personId));
    if (group.length < 2) continue;
    lines.push(`${skillTitle(skill)}: ${names(group, name)}.`);
    left = left.filter((s) => !group.includes(s));
  }
  if (!lines.length) return null;
  if (left.length) lines.push(`Everyone else: ${names(left, name)}.`);
  return lines.join("\n");
}

/** "10 problems in 27 minutes"; without the time where none was kept. */
export const workWords = (problems: number, active: number) =>
  `${count(problems, "problem")}${active ? ` in ${minutes(active)}` : ""}`;

/** The skills several students keep missing, a line each with who, the most
 * students first. Null when no two share one. */
export function sharedGaps(
  students: readonly StudentRecords[],
  gaps: Gaps,
  name: Named,
): string | null {
  const lines = [...gaps]
    .filter(([, who]) => who.length > 1)
    .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))
    .slice(0, SHOWN)
    .map(
      ([skill, who]) =>
        `${skillTitle(skill)} (${count(who.length, "student")}): ${names(
          students.filter((s) => who.includes(s.personId)),
          name,
        )}.`,
    );
  return lines.length ? lines.join("\n") : null;
}

const SHOWN = 5;
/** Who did little this week, a line for those with no answers yet and one
 * for the least of the others, and who did the most. */
export function practiceEnds(students: readonly StudentRecords[], name: Named) {
  const none = students.filter((s) => !s.week.problems);
  const did = students
    .filter((s) => s.week.problems)
    .sort(
      (a, b) =>
        a.week.problems - b.week.problems ||
        a.week.activeMinutes - b.week.activeMinutes,
    );
  const list = (who: readonly StudentRecords[]) =>
    joinNames(
      who
        .slice(0, SHOWN)
        .map(
          (s) =>
            `${name(s)} (${workWords(s.week.problems, s.week.activeMinutes)})`,
        ),
      SHOWN,
    );
  return {
    little: [
      ...(none.length
        ? [
            `No answers yet (${count(none.length, "student")}): ${names(none, name)}.`,
          ]
        : []),
      ...(did.length
        ? [
            `${none.length ? "The least of the others" : "The least"}: ${list(did)}.`,
          ]
        : []),
    ].join("\n"),
    most: did.length
      ? `these did the most this week: ${list([...did].reverse())}`
      : null,
  };
}

/** Who to look at first, a line each with why: more than one of no answers
 * this week, a level that went down, and skills they keep missing. */
export function toCheckIn(
  students: readonly StudentRecords[],
  gaps: Gaps,
  name: Named,
): string {
  return students
    .map((s) => {
      const change =
        (s.level?.answered ?? 0) >= FEW
          ? levelChange(s.level!.level, s.before)
          : null;
      const [first, ...more] = [...gaps]
        .filter(([, who]) => who.includes(s.personId))
        .map(([skill]) => inSentence(skillTitle(skill)));
      const why = [
        ...(s.week.problems ? [] : ["no answers yet this week"]),
        ...(change !== null && change < 0
          ? [`level ${gradesMoved(change)} in 28 days`]
          : []),
        ...(first
          ? [
              `keeps missing ${first}${more.length ? ` and ${count(more.length, "more skill")}` : ""}`,
            ]
          : []),
      ];
      return { s, why, missed: more.length + (first ? 1 : 0) };
    })
    .filter(({ why }) => why.length > 1)
    .sort((a, b) => b.why.length - a.why.length || b.missed - a.missed)
    .slice(0, SHOWN)
    .map(({ s, why }) => `${name(s)}: ${why.join("; ")}.`)
    .join("\n");
}

/** "up 0.3 of a grade", "down 1 grade", "up 1.2 grades". */
export function gradesMoved(change: number): string {
  const by = Math.abs(change);
  return `${change > 0 ? "up" : "down"} ${by < 1 ? `${by} of a grade` : count(by, "grade")}`;
}
