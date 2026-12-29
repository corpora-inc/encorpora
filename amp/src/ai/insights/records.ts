import type { Pool } from "pg";
import { skills } from "../../curriculum/catalog";
import { practiceCatalog } from "../../family/dashboard";
import { isEarned } from "../../learning/earned";
import { gradeNumber } from "../../curriculum/grade-number";
import {
  gradeSize,
  levelRange,
  RANGE_SD_MULTIPLIER,
  SAID_CHANGE_SD,
} from "../../learning/level-check";
import type { ActivityTotals, LevelEstimate } from "../../schools/evidence";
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
>;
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
  before: { level: number; low: number; high: number } | null;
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
/** Its place on the grade axis levels are on. */
export const skillLevel = (id: string) => {
  const skill = byId.get(id);
  return skill ? gradeNumber[skill.gradeBand] : NaN;
};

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
      /\{(?:s(\d+)|f\d+?[1-9](\d{3}))\}/gi,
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

/** The level as the teacher's screens show it, with its range. */
export function levelOf(stored: LevelEstimate) {
  const [low, high] = levelRange(stored);
  return { level: stored.level, low, high, answered: stored.answered };
}
/** The level a month ago, unless practice was reset since. */
export const beforeReset = (reset: boolean, stored?: LevelEstimate) =>
  reset || !stored ? null : levelOf(stored);

type Ranged = { level: number; low: number; high: number };
/** An estimate's sd, from its likely range: the wider side, since a range
 * stops at the ends of the scale. */
const sdOf = ({ level, low, high }: Ranged) =>
  Math.max(high - level, level - low) / RANGE_SD_MULTIPLIER;
/** How a level moved over 28 days, as every screen says a level: in grade
 * words to the nearest half grade ("up about half a grade"), and only where
 * the two estimates themselves show it. `way` is 0 where it is about the
 * same, and where it is too early to know. Null with nothing to compare. */
export function levelMove(
  now: Ranged,
  before: Ranged | null,
): { way: 1 | -1 | 0; by: number; words: string; early: boolean } | null {
  if (!before) return null;
  const change = now.level - before.level;
  const by = Math.abs(change);
  const sd = Math.hypot(sdOf(now), sdOf(before));
  const size = gradeSize(change);
  if (sd > SAID_CHANGE_SD || (size && by <= sd))
    return {
      way: 0,
      by: 0,
      words:
        sd > SAID_CHANGE_SD
          ? "too uncertain to say whether it has moved"
          : "not clearly up or down",
      early: true,
    };
  if (!size) return { way: 0, by: 0, words: "about the same", early: false };
  return {
    way: change > 0 ? 1 : -1,
    by,
    words: `${change > 0 ? "up" : "down"} about ${size}`,
    early: false,
  };
}
/** Of the last answers to a skill, how many were right without help. */
export const rightLately = (recent: NonNullable<SkillRecord["recent"]>) =>
  `${recent.filter((r) => r.correct && !r.assisted && (r.evidenceWeight ?? 1) >= 1).length} of the last ${recent.length}`;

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
