import type { Pool } from "pg";
import { skills } from "../../curriculum/catalog";
import { practiceCatalog } from "../../family/dashboard";
import { isEarned } from "../../learning/earned";
import { gradeName } from "../../learning/level-check";
import type { ActivityTotals } from "../../schools/evidence";
import type { InsightTurn } from "./answer";
import type { InsightTarget } from "./contracts";
import {
  hideNames,
  type Sheet,
  type SheetAction,
  type SheetFact,
  type SheetPerson,
  type SheetSkill,
} from "./sheet";

/** What a family's sheet and a class's share: one person's records as rows,
 * and which people and skills a conversation is about. Ids stay the same
 * from question to question, so an earlier reply still cites what it cited:
 * a fact's is its person and its row, a skill's its place in the catalog. */
type Skill = (typeof skills)[number];
export type SkillRecord = {
  skillId: string;
  attempts: number;
  independentCorrect: number;
  status: string | null;
  /** The last five answers, oldest first. */
  recent:
    | readonly {
        correct: boolean;
        assisted: boolean;
        /** Under 1 for paper marked by hand, which is not independent work
         * (server/evidence.ts). */
        evidenceWeight?: number;
      }[]
    | null;
  lastPracticed: string | null;
};
export type Activity = Pick<
  ActivityTotals,
  "problems" | "independent" | "activeMinutes" | "daysActive"
> &
  Partial<Pick<ActivityTotals, "review" | "reviewIndependent">>;
export type PersonRecords = {
  learnerId: string;
  name: string;
  gradeShown: boolean;
  week: Activity;
  month: Activity;
  daily: readonly { day: string; problems: number; minutes: number }[];
  level: { level: number; low: number; high: number; answered: number } | null;
  /** The level 28 days ago; null when there was none, or it has been reset
   * since. */
  before: number | null;
  areas: readonly { title: string; level: number | null }[];
  evidence: readonly SkillRecord[];
};
export type Conversation = {
  question: string;
  earlier: readonly InsightTurn[];
};
export type RecordsSheet = {
  sheet: Sheet;
  /** Where each action goes, by its id in the sheet. */
  targets: ReadonlyMap<string, InsightTarget>;
};

/** Fewer answers than this behind a figure, and it says so. */
export const FEW = 20;
/** A skill's place in the catalog. */
export const order = new Map(skills.map((skill, i) => [skill.id, i + 1]));
const asked = new Set(practiceCatalog.map((skill) => skill.id));
const byId = new Map(skills.map((skill) => [skill.id, skill]));
export const skillSheetId = (id: string) => `s${order.get(id)}`;
export const skillTitle = (id: string) => byId.get(id)?.title ?? id;

export const number = (n: number) => n.toLocaleString("en-US");
export const count = (n: number, one: string) =>
  `${number(n)} ${n === 1 ? one : `${one}s`}`;
export const outOf = (n: number, all: number) =>
  `${number(n)} of ${number(all)}`;
export const minutes = (value: number) =>
  value > 0 && value < 1
    ? "under 1 minute"
    : count(Math.round(value), "minute");
export const dayName = (day: string, style: "long" | "date") =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    ...(style === "long"
      ? { weekday: "long" }
      : { weekday: "long", month: "long", day: "numeric" }),
  }).format(new Date(`${day}T00:00:00Z`));
export const shiftDay = (day: string, by: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000)
    .toISOString()
    .slice(0, 10);
const gradeLabel = (band: string) =>
  /^\d$/.test(band) ? `Grade ${band}` : band;

export const standings = ["Strong", "Earned", "Tried"] as const;
export type Standing = (typeof standings)[number] | "Not asked yet";
/** In the dashboard's words and by its rule (`family/dashboard.ts`). */
export const standing = (e: SkillRecord | undefined): Standing =>
  !e?.attempts
    ? "Not asked yet"
    : e.status === "review-ready"
      ? "Strong"
      : isEarned(e)
        ? "Earned"
        : "Tried";

/** Skills a question names: by a standard's code, or by two words of a
 * title ("comparing decimals" finds "Comparing decimals to hundredths"), or
 * by one where someone has practiced it. */
function namedSkills(text: string, practiced: ReadonlySet<string>): Skill[] {
  const codes = (text.match(/\b[A-Z\d]+[.-][A-Z\d.-]*[A-Z\d]\b/gi) ?? []).map(
    (code) => code.toUpperCase(),
  );
  const stem = (word: string) => word.toLowerCase().replace(/(?:ing|s)$/, "");
  const words = new Set((text.match(/\p{L}{5,}/gu) ?? []).map(stem));
  const score = (skill: Skill) => {
    if (
      skill.alignments.some(({ standardId }) =>
        codes.some(
          (code) =>
            standardId.toUpperCase() === code ||
            standardId.toUpperCase().startsWith(`${code}.`),
        ),
      )
    )
      return 10;
    const hits = new Set((skill.title.match(/\p{L}{5,}/gu) ?? []).map(stem));
    const shared = [...hits].filter((word) => words.has(word)).length;
    return shared >= 2 || (shared && practiced.has(skill.id))
      ? shared + (practiced.has(skill.id) ? 2 : 0)
      : 0;
  };
  return skills
    .filter((skill) => asked.has(skill.id))
    .map((skill) => ({ skill, score: score(skill) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((entry) => entry.skill);
}

const latestFirst = ({ earlier }: Conversation) => [...earlier].reverse();

/** The skills the conversation is about: what this question names, then what
 * earlier turns cited or named, the latest turn first. */
export function skillsAskedAbout(
  conversation: Conversation,
  people: readonly PersonRecords[],
): string[] {
  const practiced = new Set(
    people.flatMap(({ evidence }) => evidence.map((e) => e.skillId)),
  );
  const about = new Set(
    namedSkills(conversation.question, practiced).map((s) => s.id),
  );
  for (const turn of latestFirst(conversation)) {
    const cited = `${turn.reply.records} ${turn.reply.suggestion ?? ""} ${turn.reply.next.join(" ")}`;
    // A fact's last four digits are its row; from 1000 on, a skill's.
    for (const [, skill, row] of cited.matchAll(
      /\{(?:s(\d+)|f\d+?[1-9](\d{3}))\}/g,
    )) {
      const found = skills[Number(skill ?? row) - 1];
      if (found) about.add(found.id);
    }
    for (const skill of namedSkills(turn.question, practiced))
      about.add(skill.id);
  }
  return [...about];
}

/** The people the conversation is about, by label: those this question
 * names, then earlier turns', the latest first. `read` is a text with what
 * it cites put in: a fact can name a group. */
export function peopleAskedAbout(
  conversation: Conversation,
  people: readonly SheetPerson[],
  read: (text: string) => string = (text) => text,
): string[] {
  return [
    ...new Set(
      [
        conversation.question,
        ...latestFirst(conversation).map(
          (t) => t.question + JSON.stringify(t.reply),
        ),
      ].flatMap(
        (text) => read(hideNames(text, people)).match(/Student \d+/g) ?? [],
      ),
    ),
  ];
}

/** One person's latest skills: some still to get, some Strong. */
export function latestSkills(
  { evidence }: PersonRecords,
  working: number,
  strong: number,
): string[] {
  const latest = evidence
    .filter((e) => e.attempts > 0 && order.has(e.skillId))
    .sort((a, b) =>
      (b.lastPracticed ?? "").localeCompare(a.lastPracticed ?? ""),
    );
  return [
    ...latest.filter((e) => e.status !== "review-ready").slice(0, working),
    ...latest.filter((e) => e.status === "review-ready").slice(0, strong),
  ].map((e) => e.skillId);
}

/** The rows of a sheet as they are written. */
export function sheetRows() {
  const facts: SheetFact[] = [];
  const actions: SheetAction[] = [];
  const targets = new Map<string, InsightTarget>();
  return {
    facts,
    actions,
    targets,
    /** `person` 0 is the whole class. */
    fact(
      person: number,
      row: number,
      what: string,
      value: string,
      thin = false,
    ) {
      facts.push({
        id: `f${person}${String(row).padStart(4, "0")}`,
        who: person ? `Student ${person}` : "Class",
        what,
        value,
        ...(thin ? { thin } : {}),
      });
    },
    action(id: string, label: string, target: InsightTarget) {
      actions.push({ id, label });
      targets.set(id, target);
    },
  };
}
export type SheetRows = ReturnType<typeof sheetRows>;

const MONTH = "in the last 28 days";
export function rightRow(
  { fact }: SheetRows,
  person: number,
  row: number,
  period: string,
  { problems, independent }: Pick<Activity, "problems" | "independent">,
) {
  if (problems)
    fact(
      person,
      row,
      `right without help ${period}`,
      outOf(independent, problems),
      problems < FEW,
    );
}
export function reviewRow(
  { fact }: SheetRows,
  person: number,
  { review = 0, reviewIndependent = 0 }: Partial<Activity>,
) {
  if (review)
    fact(
      person,
      14,
      `review right without help ${MONTH}`,
      outOf(reviewIndependent, review),
      review < FEW,
    );
}
export function levelRows(
  { fact }: SheetRows,
  person: number,
  { level: estimate, gradeShown, before }: PersonRecords,
  whole = true,
) {
  if (!estimate || !gradeShown) return;
  const { level, low, high, answered } = estimate;
  const few = answered < FEW;
  fact(person, 30, "likely level", gradeName(level), few);
  const range = [gradeName(low), gradeName(high)];
  if (whole && range[0] !== range[1])
    fact(person, 31, "level could be anywhere in", range.join(" to "), few);
  const change = levelChange(level, before);
  if (change !== null)
    fact(
      person,
      32,
      "level change in 28 days",
      change
        ? `${change > 0 ? "up" : "down"} ${Math.abs(change)} of a grade`
        : "no change",
      few,
    );
}
/** To a tenth of a grade; null with nothing to compare. */
export const levelChange = (level: number, before: number | null) =>
  before === null ? null : Math.round((level - before) * 10) / 10;
export function standingRows(
  { fact }: SheetRows,
  person: number,
  { evidence }: PersonRecords,
) {
  const mine = evidence.map(standing);
  standings.forEach((word, at) =>
    fact(
      person,
      50 + at,
      `skills ${word}`,
      count(mine.filter((s) => s === word).length, "skill"),
    ),
  );
}

/** All of one person's records. `about` are the skills the conversation is
 * about: each has a line even when it was never asked, so that can be said. */
export function personRows(
  rows: SheetRows,
  person: number,
  records: PersonRecords,
  listed: readonly string[],
  about: ReadonlySet<string>,
) {
  const add = (row: number, what: string, value: string, thin = false) =>
    rows.fact(person, row, what, value, thin);
  for (const [start, period, activity] of [
    [0, "this week", records.week],
    [10, MONTH, records.month],
  ] as const) {
    add(start, `days practiced ${period}`, count(activity.daysActive, "day"));
    add(start + 1, `time ${period}`, minutes(activity.activeMinutes));
    add(start + 2, `problems ${period}`, count(activity.problems, "problem"));
    rightRow(rows, person, start + 3, period, activity);
  }
  reviewRow(rows, person, records.month);
  records.daily.forEach((day, at) =>
    add(
      20 + at,
      `practice on ${dayName(day.day, "long")}`,
      day.problems || day.minutes
        ? `${count(day.problems, "problem")} in ${minutes(day.minutes)}`
        : "none",
    ),
  );
  levelRows(rows, person, records);
  if (records.level && records.gradeShown)
    records.areas.forEach((area, at) => {
      if (area.level !== null)
        add(60 + at, `level in ${area.title}`, gradeName(area.level));
    });
  standingRows(rows, person, records);
  const mine = new Map(records.evidence.map((e) => [e.skillId, e]));
  for (const skill of listed) {
    const at = order.get(skill)!;
    const evidence = mine.get(skill);
    if (!evidence?.attempts && !about.has(skill)) continue;
    const id = skillSheetId(skill);
    add(1000 + at, `${id} state`, standing(evidence));
    const recent = evidence?.recent ?? [];
    if (recent.length)
      add(
        2000 + at,
        `${id} latest answers right without help`,
        `${recent.filter((r) => r.correct && !r.assisted && (r.evidenceWeight ?? 1) >= 1).length} of the last ${recent.length}`,
        recent.length < 5,
      );
  }
}

/** Skills in the catalog's order. */
export const inOrder = (ids: Iterable<string>) =>
  [...new Set(ids)]
    .filter((id) => order.has(id))
    .sort((a, b) => order.get(a)! - order.get(b)!);

/** The skills the sheet lists, each with the action that opens it. */
export function skillRows(
  rows: SheetRows,
  listed: readonly string[],
): SheetSkill[] {
  return listed.map((skillId) => {
    const skill = byId.get(skillId)!;
    const id = skillSheetId(skillId);
    rows.action(`a${id}`, `Open ${id}: its lesson, practice`, {
      label: skill.title,
      to: { kind: "skill", skill: skillId },
    });
    return {
      id,
      title: skill.title,
      standards: skill.alignments
        .map((a) => a.standardId)
        .filter((standard) => !standard.startsWith("SAT"))
        .slice(0, 3),
      grade: gradeLabel(skill.gradeBand),
    };
  });
}

/** Every skill's stored evidence, by learner. */
export async function skillRecords<Recent = SkillRecord["recent"]>(
  pool: Pool,
  learners: readonly string[],
) {
  type Row = Omit<SkillRecord, "recent"> & { recent: Recent };
  const { rows } = await pool.query<Row & { learnerId: string }>(
    `SELECT learner_id AS "learnerId",skill_id AS "skillId",
       COALESCE((state->>'attempts')::int,0) AS attempts,
       COALESCE((state->>'independentCorrect')::int,0) AS "independentCorrect",
       state->>'status' AS status, state->'recentOutcomes' AS recent,
       state->>'lastPracticedAt' AS "lastPracticed"
     FROM amp_skill_evidence WHERE learner_id=ANY($1::text[])`,
    [learners],
  );
  const found = new Map<string, Row[]>(learners.map((id) => [id, []]));
  for (const { learnerId, ...row } of rows)
    found.get(learnerId)?.push(row as unknown as Row);
  return found;
}

/** Whose level was reset since `from`: the level starts again, so across a
 * reset the difference is the reset, not practice. */
export async function resetSince(
  pool: Pool,
  learners: readonly string[],
  from: string,
): Promise<ReadonlySet<string>> {
  const { rows } = await pool.query<{ learner: string }>(
    `SELECT DISTINCT learner_id AS learner FROM amp_practice_changes
     WHERE learner_id=ANY($1::text[]) AND change->>'kind'='reset'
       AND (created_at AT TIME ZONE amp_learner_zone(learner_id))::date>$2::date`,
    [learners, from],
  );
  return new Set(rows.map((row) => row.learner));
}
