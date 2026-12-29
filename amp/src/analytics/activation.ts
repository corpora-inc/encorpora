import type { Pool, PoolClient } from "pg";
import { STARTER_ANSWERS } from "./events.js";
import { RETENTION } from "../privacy/retention-periods.js";

/*
 * Activation milestones (docs/engagement-measurement.md#activation-milestones).
 * The server writes the first time an account reaches each step of its first
 * run, where the step really happens, so an ad blocker or a closed tab cannot
 * drop it. One row per account and step (`amp_activation_milestones`); a
 * repeat is a no-op on the primary key. Rows hold no names, learners or
 * answers, and work done inside a demo org never counts.
 *
 * A failure here is logged and swallowed: measurement never fails the
 * learner's or teacher's real action.
 */

export type Persona = (typeof STARTER_ANSWERS)[number];

export const ACTIVATION_STEPS = [
  /** Every persona. */
  "account_created",
  "persona_chosen",
  /** Parent and tutor: a child or student; the first problem any of the
   * account's learners answers; 20 answers; a workbook opened or printed. */
  "learner_added",
  "first_answer",
  "answers_20",
  "workbook_opened",
  /** Teacher: a real class, its first student, the first answer in it and
   * 20 answers in it; and that the account made its first class itself. */
  "class_created",
  "class_made",
  "student_joined",
  "class_first_answer",
  "class_answers_20",
  /** School: the school, its first added teacher, and the demo opened. */
  "school_created",
  "teacher_added",
  "demo_opened",
  /** A family's account, past its first run: its learners practiced on a
   * second day; five of them have answered. Never a school's class. */
  "second_day",
  "learners_5",
] as const;
export type ActivationStep = (typeof ACTIVATION_STEPS)[number];

/** Each persona's first run, in order. The report reads these columns. */
export const PERSONA_STEPS = {
  parent: [
    "account_created",
    "persona_chosen",
    "learner_added",
    "first_answer",
    "answers_20",
    "workbook_opened",
  ],
  tutor: [
    "account_created",
    "persona_chosen",
    "learner_added",
    "first_answer",
    "answers_20",
    "workbook_opened",
  ],
  myself: ["account_created", "persona_chosen", "first_answer", "answers_20"],
  teacher: [
    "account_created",
    "persona_chosen",
    "class_created",
    "student_joined",
    "class_first_answer",
    "class_answers_20",
  ],
  school: [
    "account_created",
    "persona_chosen",
    "demo_opened",
    "school_created",
    "teacher_added",
  ],
} as const satisfies Record<Persona, readonly ActivationStep[]>;

/** Answers that make the "20 problems" milestone. */
export const ACTIVATION_ANSWERS = 20;
/** Learners with an answer that make `learners_5`. */
export const ACTIVATION_LEARNERS = 5;

type Db = Pick<Pool | PoolClient, "query">;

export type Activation = {
  step: ActivationStep;
  /** When the caller knows it; otherwise the persona the account chose. */
  persona?: Persona | null;
  /** The org the step happened in. A demo org never counts, and a school
   * step (`school`) never counts in a family's org. */
  orgId?: string | null;
  school?: boolean;
} & (
  | {
      /** A sign-in account (`amp|…`). Trials, school student sign-ins and
       * anything else are not people starting AMP, and are ignored. */
      accountId: string | null | undefined;
      personId?: never;
    }
  | {
      /** A roster person: their sign-in account, if they have one. */
      personId: string | null | undefined;
      accountId?: never;
    }
);

/** The persona the account chose, for a row recorded without one. */
const CHOSEN = (account: string) =>
  `(SELECT c.persona FROM amp_activation_milestones c WHERE c.account_id=${account} AND c.step='persona_chosen')`;
/** Whether org `org` sits in a demo, or (`family`) in a family's org. */
const EXCLUDED_ORG = (org: string, family: string) =>
  `EXISTS(SELECT 1 FROM amp_orgs o JOIN amp_orgs r ON r.id=o.path[1]
     WHERE o.id=${org} AND (r.demo OR (${family} AND r.kind='family')))`;

/**
 * Record a milestone once. Inside a transaction it runs in a savepoint, so a
 * failure cannot abort the caller's work.
 */
export async function recordActivation(
  db: Db,
  activation: Activation,
): Promise<void> {
  const { step, persona, orgId, school } = activation;
  if (!activation.accountId && !activation.personId) return;
  if (activation.accountId && !activation.accountId.startsWith("amp|")) return;
  await guarded(db, step, () =>
    db.query(
      `INSERT INTO amp_activation_milestones(account_id,step,persona)
       SELECT a.id,$2,COALESCE($3,${CHOSEN("a.id")})
       FROM (SELECT COALESCE($1::text,(SELECT p.account_id FROM amp_people p WHERE p.id=$5::uuid AND p.deleted_at IS NULL)) AS id) a
       WHERE a.id LIKE 'amp|%' AND ($4::uuid IS NULL OR NOT ${EXCLUDED_ORG("$4::uuid", "$6::boolean")})
       ON CONFLICT (account_id,step) DO NOTHING`,
      [
        activation.accountId ?? null,
        step,
        persona ?? null,
        orgId ?? null,
        activation.personId ?? null,
        school === true,
      ],
    ),
  );
}

/**
 * A new enrollment in a real school class (never a family's or a demo's): a
 * teacher's means they have a class (`class_created`); a student's is the
 * class's first student for each of its teachers (`student_joined`).
 */
export async function recordEnrollmentActivation(
  db: Db,
  classId: string,
  personId: string,
  role: string,
): Promise<void> {
  if (role !== "teacher" && role !== "student") return;
  await guarded(db, "enrollment", () =>
    db.query(
      `WITH klass AS (
         SELECT c.id FROM amp_classes c WHERE c.id=$1::uuid AND NOT ${EXCLUDED_ORG("c.org_id", "true")}
       ), who AS (
         SELECT p.account_id,'class_created'::text AS step FROM klass, amp_people p
         WHERE $3='teacher' AND p.id=$2::uuid AND p.deleted_at IS NULL
         UNION
         SELECT t.account_id,'student_joined' FROM klass k
         JOIN amp_enrollments te ON te.class_id=k.id AND te.role='teacher' AND te.end_on IS NULL
         JOIN amp_people t ON t.id=te.person_id AND t.deleted_at IS NULL
         WHERE $3='student'
       )
       INSERT INTO amp_activation_milestones(account_id,step,persona)
       SELECT w.account_id,w.step,${CHOSEN("w.account_id")} FROM who w
       WHERE w.account_id LIKE 'amp|%'
       ON CONFLICT (account_id,step) DO NOTHING`,
      [classId, personId, role],
    ),
  );
}

/**
 * A real school class that `accountId` teaches now counts as theirs: its
 * `class_created`, and `student_joined` once it holds a student. For a class
 * that reached its teacher's account after it was made (a roster or Clever
 * sync before they signed in), where no enrollment of theirs fired.
 */
export async function recordClassActivation(
  db: Db,
  accountId: string,
  classId: string,
): Promise<void> {
  if (!accountId.startsWith("amp|")) return;
  await guarded(db, "class", () =>
    db.query(
      `WITH klass AS (
         SELECT c.id FROM amp_classes c WHERE c.id=$2::uuid AND NOT ${EXCLUDED_ORG("c.org_id", "true")}
       ), due(step) AS (
         SELECT 'class_created' FROM klass
         UNION ALL SELECT 'student_joined' FROM klass k WHERE EXISTS(
           SELECT 1 FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id AND p.deleted_at IS NULL
           WHERE e.class_id=k.id AND e.role='student' AND e.end_on IS NULL)
       )
       INSERT INTO amp_activation_milestones(account_id,step,persona)
       SELECT $1,d.step,${CHOSEN("$1::text")} FROM due d
       ON CONFLICT (account_id,step) DO NOTHING`,
      [accountId, classId],
    ),
  );
}

/**
 * The account made a real school class that it teaches, and had no class
 * before it (`class_made`): the teacher's own act, where `class_created`
 * also counts a class an admin or a roster sync gave them. Its time is the
 * class's creation. Called where an account makes a class and is enrolled as
 * its teacher, in that transaction. An earlier class is known by its
 * `class_created` row, for the 90 days that row lives: longer than the 30
 * days after signup in which Google may be told.
 *
 * It reads the class's own row, its org (never a demo's or a family's) and
 * the maker's person row: no roster, no student and no answer. Google may be
 * told this step (docs/signup-conversions.md#google-milestone-conversions),
 * so it must stay that way: the Student data agreement
 * (src/schools/agreement.ts, section 2) keeps student data out of any
 * advertising.
 */
export async function recordClassMade(
  db: Db,
  classId: string,
  personId: string,
): Promise<void> {
  await guarded(db, "class_made", () =>
    db.query(CLASS_MADE, [classId, personId]),
  );
}
const CLASS_MADE = `
INSERT INTO amp_activation_milestones(account_id,step,persona,first_at)
SELECT p.account_id,'class_made',${CHOSEN("p.account_id")},c.created_at
FROM amp_classes c, amp_people p
WHERE c.id=$1::uuid AND NOT ${EXCLUDED_ORG("c.org_id", "true")}
  AND p.id=$2::uuid AND p.deleted_at IS NULL AND p.account_id LIKE 'amp|%'
  AND NOT EXISTS(SELECT 1 FROM amp_activation_milestones m
    WHERE m.account_id=p.account_id AND m.step='class_created' AND m.first_at<c.created_at)
ON CONFLICT (account_id,step) DO NOTHING`;

/**
 * The milestones a learner's new answer, or new workbook, can complete for
 * the people it counts for: the account that owns the learner (a parent's
 * child, an adult's own practice) and the teacher of a family org's class (a
 * tutor's or co-op's students) reach `first_answer`, `answers_20` and
 * `workbook_opened`; each teacher of a real school class the learner is in
 * reaches `class_first_answer` and `class_answers_20`. Demo orgs and
 * simulated learners never count. Cheap once recorded: a target that has its
 * milestones is skipped before any counting.
 *
 * An answer can also complete the steps past the first run, `second_day` and
 * `learners_5` (`LATER_MILESTONES`), once for each of the accounts it counts
 * for the family way: never for the teacher of a school's class. They are
 * counted in a statement of their own, so a failure there never costs the
 * steps above, and only for an account that can still reach one
 * (`ANSWER_MILESTONES` says which). What an answer costs beyond the one
 * statement it always ran:
 * - an account past its 90 days, or with both steps: nothing but index
 *   probes in that statement;
 * - an account with its second day and fewer than five learners (nearly
 *   every family, from its second day of practice): the same, and a count
 *   of at most five learners;
 * - an account still on its first day of practice, or with five learners or
 *   more of whom fewer than five have answered: the second statement.
 */
export async function recordLearnerActivation(
  db: Db,
  learnerId: string,
  done: "answer" | "workbook",
): Promise<void> {
  let open: string[] = [];
  await guarded(db, done, async () => {
    if (done === "workbook") return db.query(WORKBOOK_MILESTONE, [learnerId]);
    const { rows } = await db.query<{ account_id: string }>(ANSWER_MILESTONES, [
      learnerId,
      ACTIVATION_ANSWERS,
      RETENTION.funnelEventDays,
      ACTIVATION_LEARNERS,
    ]);
    open = rows.map((row) => row.account_id);
  });
  if (open.length)
    await guarded(db, "later", () =>
      db.query(LATER_MILESTONES, [open, ACTIVATION_LEARNERS]),
    );
}

/* NO SCHOOL CLASS, EVER, in a step Google may be told
   (docs/signup-conversions.md#google-milestone-conversions): `first_answer`,
   `answers_20`, `second_day` and `learners_5`. The Student data agreement a
   school accepts (src/schools/agreement.ts, section 2) says "Corpora does
   not use student data for targeted or behavioral advertising, or for any
   other advertising." A school student's answers are student data, in a
   teacher's solo school as in a district's. So those steps count a class
   only where its root org is a family's (`kind='family'`), and leave out any
   learner on a roster anywhere else (`ELSEWHERE`), even one a family's
   account owns. Do not widen either: a teacher's steps are `class_made`,
   which reads no student, and `class_first_answer` and `class_answers_20`,
   which Google is never told. */

/** Whether learner `learner` is on a roster that is not a family's: a demo's
 * or a school's. */
const ELSEWHERE = (learner: string) =>
  `EXISTS(SELECT 1 FROM amp_people rp
     JOIN amp_orgs rg ON rg.id=rp.tenant_id JOIN amp_orgs rr ON rr.id=rg.path[1]
     WHERE rp.learner_id=${learner} AND (rr.demo OR rr.kind<>'family'))`;

/* The learners who count for a family account's later steps, for each
   account of `holders(account_id,made)`, a relation the statement around it
   names: the account's own learners, and the students of a family org's live
   class it teaches (a tutor's or a co-op's), each with when their answers
   start to count (`made` is when the account was made). A learner both ways
   is two rows. */
const FAMILY_LEARNERS = `
  SELECT h.account_id,fx.id AS learner_id,h.made AS since
  FROM holders h
  JOIN amp_learners fx ON fx.account_id=h.account_id AND fx.deleted_at IS NULL AND NOT fx.simulation
  WHERE NOT ${ELSEWHERE("fx.id")}
  UNION ALL
  SELECT h.account_id,fx.id,GREATEST(fe.created_at,h.made)
  FROM holders h
  JOIN amp_people ft ON ft.account_id=h.account_id AND ft.deleted_at IS NULL
  JOIN amp_enrollments fte ON fte.person_id=ft.id AND fte.role='teacher' AND fte.end_on IS NULL
  JOIN amp_classes fc ON fc.id=fte.class_id
  JOIN amp_orgs fg ON fg.id=fc.org_id
  JOIN amp_orgs fr ON fr.id=fg.path[1] AND NOT fr.demo AND fr.kind='family'
  JOIN amp_enrollments fe ON fe.class_id=fc.id AND fe.role='student' AND fe.end_on IS NULL
  JOIN amp_people fp ON fp.id=fe.person_id AND fp.deleted_at IS NULL
  JOIN amp_learners fx ON fx.id=fp.learner_id AND fx.deleted_at IS NULL AND NOT fx.simulation`;

/* Who a learner's work counts for: its own account, and each teacher of a
   live class it is in, with the class whose answers count (none: every
   learner the account owns) and whether that class is a family org's. A
   learner on a demo's or a school's roster counts for no account of its own
   (`ELSEWHERE`), only for the teachers of its class. */
const TARGETS = `
learner AS (
  SELECT l.id,l.account_id FROM amp_learners l
  WHERE l.id=$1::text AND l.deleted_at IS NULL AND NOT l.simulation
), targets AS (
  SELECT l.account_id,true AS family,NULL::uuid AS class_id
  FROM learner l WHERE l.account_id LIKE 'amp|%' AND NOT ${ELSEWHERE("l.id")}
  UNION
  SELECT t.account_id,r.kind='family',c.id
  FROM learner l
  JOIN amp_people p ON p.learner_id=l.id
  JOIN amp_enrollments e ON e.person_id=p.id AND e.role='student' AND e.end_on IS NULL
  JOIN amp_classes c ON c.id=e.class_id
  JOIN amp_orgs o ON o.id=c.org_id JOIN amp_orgs r ON r.id=o.path[1] AND NOT r.demo
  JOIN amp_enrollments te ON te.class_id=c.id AND te.role='teacher' AND te.end_on IS NULL
  JOIN amp_people t ON t.id=te.person_id AND t.deleted_at IS NULL AND t.account_id LIKE 'amp|%'
)`;

const ANSWER_MILESTONES = `
WITH ${TARGETS}, steps AS (
  SELECT t.account_id,t.class_id,
    CASE WHEN t.family THEN 'first_answer' ELSE 'class_first_answer' END AS first,
    CASE WHEN t.family THEN 'answers_20' ELSE 'class_answers_20' END AS twenty
  FROM targets t
), open AS (
  SELECT s.*,
    EXISTS(SELECT 1 FROM amp_activation_milestones m WHERE m.account_id=s.account_id AND m.step=s.first) AS has_first,
    EXISTS(SELECT 1 FROM amp_activation_milestones m WHERE m.account_id=s.account_id AND m.step=s.twenty) AS has_twenty
  FROM steps s
), counted AS (
  SELECT o.*, CASE WHEN o.has_twenty THEN 0 WHEN o.class_id IS NULL THEN (
      SELECT count(*) FROM (SELECT 1 FROM amp_learners x JOIN amp_attempts a ON a.learner_id=x.id
        WHERE x.account_id=o.account_id AND x.deleted_at IS NULL AND NOT x.simulation
          AND NOT ${ELSEWHERE("x.id")} LIMIT $2) n)
    ELSE (
      -- Answers in the class: each student's from when they joined it.
      SELECT count(*) FROM (SELECT 1 FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
        JOIN amp_attempts a ON a.learner_id=p.learner_id AND a.created_at>=e.created_at
        WHERE e.class_id=o.class_id AND e.role='student' LIMIT $2) n)
    END AS answers
  FROM open o WHERE NOT (o.has_first AND o.has_twenty)
), due(account_id,step) AS (
  SELECT account_id,first FROM counted WHERE NOT has_first
  UNION SELECT account_id,twenty FROM counted WHERE NOT has_twenty AND answers>=$2
), written AS (
  INSERT INTO amp_activation_milestones(account_id,step,persona)
  SELECT d.account_id,d.step,${CHOSEN("d.account_id")} FROM due d
  ON CONFLICT (account_id,step) DO NOTHING
), holders AS (
  -- The accounts the learner counts for the family way, made in the last $3
  -- days: the days a milestone row lives.
  SELECT DISTINCT t.account_id,u."createdAt" AS made FROM targets t
  JOIN amp_auth_users u ON u.id=substr(t.account_id,5) AND u."createdAt">now()-$3::int*interval '1 day'
  WHERE t.family
), family_learners AS (${FAMILY_LEARNERS})
-- Those of them that can still reach a later step, so that an answer for any
-- other runs no statement more: without its second day; or without its five
-- learners while it has five ($4) who could count. A family of fewer never
-- reaches that step, so it is not looked for, and the learners are counted
-- only where both other questions leave it open.
SELECT h.account_id FROM holders h
WHERE CASE
  WHEN NOT EXISTS(SELECT 1 FROM amp_activation_milestones m
    WHERE m.account_id=h.account_id AND m.step='second_day') THEN true
  WHEN EXISTS(SELECT 1 FROM amp_activation_milestones m
    WHERE m.account_id=h.account_id AND m.step='learners_5') THEN false
  ELSE (SELECT count(DISTINCT f.learner_id) FROM family_learners f
    WHERE f.account_id=h.account_id)>=$4
END`;

/* The steps past the first run, for the accounts an answer counts for that
   can still reach one (`$1`, from `ANSWER_MILESTONES`): each once, in the
   days a milestone row lives after the account was made (later nothing is
   counted, so nothing a purge removed is written again).

   Who counts (`FAMILY_LEARNERS`): the account's own learners, and the
   students of a family org's live class it teaches, each learner once
   however many ways they count. Never a school's class (the note above
   `ELSEWHERE`).
   A student who moved to their parent's account still counts for the tutor
   while enrolled. An answer is a row of `amp_attempts`, as for `answers_20`:
   a result entered from a printed workbook is one, a skip writes none. It
   counts from when the account was made, and a class student's from when
   they joined the class.

   - `second_day`: those learners, taken together, answered on two different
     calendar dates. The dates are those where the learner who answered first
     is (`amp_learner_zone`), so learners in two zones who answer minutes
     apart are one day. Its time is the first answer after that first date
     ends.
   - `learners_5` (`$2`, the five): five of those learners have answered. Its
     time is the fifth learner's first answer.

   Each row's `first_at` is that answer's time, not the time of writing, so an
   account that passed a step before this code ran gets the step at its next
   answer with the time it really happened. Nothing is read for a step the
   account has. Two first answers saved at the same moment do not see each
   other: the step is then written at the account's next answer, with the
   same time. */
const LATER_MILESTONES = `
WITH open AS (
  SELECT a.account_id,u."createdAt" AS made,
    NOT EXISTS(SELECT 1 FROM amp_activation_milestones m WHERE m.account_id=a.account_id AND m.step='second_day') AS day,
    NOT EXISTS(SELECT 1 FROM amp_activation_milestones m WHERE m.account_id=a.account_id AND m.step='learners_5') AS learners
  FROM unnest($1::text[]) a(account_id)
  JOIN amp_auth_users u ON u.id=substr(a.account_id,5)
), holders AS (
  SELECT o.account_id,o.made FROM open o
), who AS (${FAMILY_LEARNERS}
), firsts AS (
  -- Each learner once, with their first answer that counts.
  SELECT w.account_id,w.learner_id,w.since,f.at
  FROM (SELECT account_id,learner_id,min(since) AS since FROM who GROUP BY account_id,learner_id) w
  CROSS JOIN LATERAL (SELECT min(a.created_at) AS at FROM amp_attempts a
    WHERE a.learner_id=w.learner_id AND a.created_at>=w.since) f
  WHERE f.at IS NOT NULL
), day_one AS (
  -- When the date of the account's first answer ends, where its learner is.
  SELECT d.account_id,((d.at AT TIME ZONE z.zone)::date+1)::timestamp AT TIME ZONE z.zone AS ends
  FROM (
    SELECT DISTINCT ON (f.account_id) f.account_id,f.learner_id,f.at
    FROM firsts f JOIN open o ON o.account_id=f.account_id AND o.day
    ORDER BY f.account_id,f.at,f.learner_id
  ) d
  CROSS JOIN LATERAL (SELECT amp_learner_zone(d.learner_id) AS zone) z
), second AS (
  -- The first answer by any of them after it.
  SELECT f.account_id,min(n.at) AS at
  FROM firsts f JOIN day_one d ON d.account_id=f.account_id
  CROSS JOIN LATERAL (SELECT min(a.created_at) AS at FROM amp_attempts a
    WHERE a.learner_id=f.learner_id AND a.created_at>=GREATEST(f.since,d.ends)) n
  GROUP BY f.account_id
), ranked AS (
  SELECT f.account_id,f.at,row_number() OVER (PARTITION BY f.account_id ORDER BY f.at,f.learner_id) AS n
  FROM firsts f JOIN open o ON o.account_id=f.account_id AND o.learners
), due(account_id,step,at) AS (
  SELECT s.account_id,'second_day',s.at FROM second s WHERE s.at IS NOT NULL
  UNION ALL SELECT r.account_id,'learners_5',r.at FROM ranked r WHERE r.n=$2::int
)
INSERT INTO amp_activation_milestones(account_id,step,persona,first_at)
SELECT d.account_id,d.step,${CHOSEN("d.account_id")},d.at FROM due d
ON CONFLICT (account_id,step) DO NOTHING`;

const WORKBOOK_MILESTONE = `
WITH ${TARGETS}, due AS (
  SELECT DISTINCT t.account_id FROM targets t WHERE t.family
    AND NOT EXISTS(SELECT 1 FROM amp_activation_milestones m WHERE m.account_id=t.account_id AND m.step='workbook_opened')
)
INSERT INTO amp_activation_milestones(account_id,step,persona)
SELECT d.account_id,'workbook_opened',${CHOSEN("d.account_id")} FROM due d
ON CONFLICT (account_id,step) DO NOTHING`;

const log = (error: unknown, step: string) =>
  console.error(
    JSON.stringify({
      level: "error",
      msg: "activation milestone not recorded",
      step,
      error: error instanceof Error ? error.message : String(error),
    }),
  );

let savepoints = 0;
async function guarded(
  db: Db,
  step: string,
  write: () => Promise<unknown>,
): Promise<void> {
  // A Pool runs the write alone. A client may be inside the caller's
  // transaction, where a savepoint keeps a failure from aborting it; outside
  // one, Postgres refuses the savepoint (25P01) and the write runs alone.
  let savepoint: string | null = null;
  if (!("totalCount" in db)) {
    const name = `amp_activation_${++savepoints % 1_000_000}`;
    try {
      await db.query(`SAVEPOINT ${name}`);
      savepoint = name;
    } catch (error) {
      if ((error as { code?: string }).code !== "25P01")
        return log(error, step);
    }
  }
  try {
    await write();
    if (savepoint) await db.query(`RELEASE SAVEPOINT ${savepoint}`);
  } catch (error) {
    log(error, step);
    if (savepoint)
      await db
        .query(`ROLLBACK TO SAVEPOINT ${savepoint}`)
        .catch((rollback) => log(rollback, step));
  }
}
