/** Paid or granted access (SQL, an account id expression): such an account
 * gets no sales line, and no free-start-finished note (worker.ts, planner.ts). */
export const PURCHASED = (account: string) =>
  `(EXISTS(SELECT 1 FROM amp_commerce_orders c WHERE c.account_id=${account} AND c.grant_state IS NOT NULL)
    OR EXISTS(SELECT 1 FROM amp_payment_records r WHERE r.account_id=${account} AND r.status='verified')
    OR EXISTS(SELECT 1 FROM amp_access_gifts g WHERE g.account_id=${account} AND g.activated_at IS NOT NULL))`;

/** Access through the AMP study alone (SQL, an account id expression): in
 * the study now, sharing and with its access running, and nothing bought or
 * otherwise granted (docs/research-join.md, "Study access"). `PURCHASED`
 * counts such an account too; this tells it apart. */
export const STUDY_ONLY = (account: string) =>
  `(EXISTS(SELECT 1 FROM amp_access_gifts sg WHERE sg.account_id=${account} AND sg.source='research'
      AND sg.activated_at<=now() AND sg.ends_at>now() AND sg.revoked_at IS NULL)
    AND EXISTS(SELECT 1 FROM amp_research_consents sc WHERE sc.account_id=${account} AND sc.withdrawn_at IS NULL)
    AND NOT EXISTS(SELECT 1 FROM amp_commerce_orders so WHERE so.account_id=${account} AND so.grant_state IS NOT NULL)
    AND NOT EXISTS(SELECT 1 FROM amp_payment_records sr WHERE sr.account_id=${account} AND sr.status='verified')
    AND NOT EXISTS(SELECT 1 FROM amp_access_gifts og WHERE og.account_id=${account} AND og.source<>'research'
      AND og.activated_at IS NOT NULL))`;

/** A learner's newest step (SQL, a learner id expression; a timestamp or
 * NULL): an attempt in the app or entered from a printed workbook, or a
 * skip. Two index probes, each one row: the newest attempt
 * (`amp_attempts_recent_idx`) and the newest skipped problem
 * (`amp_instances_skipped_idx`; problems are served one at a time, so the
 * newest skipped is the last skip). */
export const LEARNER_LAST_STEP = (learner: string) => `GREATEST(
  (SELECT a.created_at FROM amp_attempts a WHERE a.learner_id=${learner}
    ORDER BY a.created_at DESC LIMIT 1),
  (SELECT (i.content->>'skippedAt')::timestamptz FROM amp_instances i WHERE i.learner_id=${learner}
    AND (i.content->>'skipped')::boolean ORDER BY i.created_at DESC LIMIT 1))`;

/** When an account's real learners last answered (SQL, an account id
 * expression; a timestamp or NULL): the newest step of any of them. A
 * practice profile's are not the learner's. The quiet reminders are timed
 * from it, and stop at a newer one (planner.ts `planReminders`, worker.ts).
 * A few index probes per learner, never a scan of their answers; a scalar,
 * so no query reads from a built fragment (tests/adult-grant-readers.test.ts). */
export const LAST_ACTIVITY = (account: string) =>
  `(SELECT max(${LEARNER_LAST_STEP("al.id")}) FROM amp_learners al
    WHERE al.account_id=${account} AND al.deleted_at IS NULL AND NOT al.simulation)`;

/** A learner's newest step before an instant (SQL: a learner id and a
 * timestamptz expression, `'infinity'` for no bound): `LEARNER_LAST_STEP`
 * with a bound, the same two index probes. */
export const LEARNER_LAST_STEP_BEFORE = (learner: string, before: string) =>
  `GREATEST(
  (SELECT a.created_at FROM amp_attempts a WHERE a.learner_id=${learner} AND a.created_at<${before}
    ORDER BY a.created_at DESC LIMIT 1),
  (SELECT (i.content->>'skippedAt')::timestamptz FROM amp_instances i WHERE i.learner_id=${learner}
    AND (i.content->>'skipped')::boolean AND i.created_at<${before} ORDER BY i.created_at DESC LIMIT 1))`;

/** Until when a teacher's enrollment (SQL, an `amp_enrollments` alias)
 * counts its class's practice for the teacher: always, while it runs; once
 * ended, through the day after its last day (a day's grace for the time
 * zone the date was written in). A roster import can write an end that is
 * already past (schools/source-evidence.ts): the account taught the class
 * in AMP until the import ran, so it counts until then (`end_recorded_at`,
 * migration 0214). A row from before that migration reads the migration's
 * own time there, since its end was written no later: more time than is
 * due, never less. A row with none was ended by the product, on the day. */
export const TAUGHT_UNTIL = (enrollment: string) =>
  `CASE WHEN ${enrollment}.end_on IS NULL THEN 'infinity'::timestamptz
    ELSE GREATEST((${enrollment}.end_on+2)::timestamptz,${enrollment}.end_recorded_at) END`;

/** A removal of learning data, as the product already records one for the
 * account it was done on (`amp_privacy_events`, kept 90 days;
 * family/repository.ts `audit`): one learner's, the whole family's, the
 * retention job's, and a place the account belonged to removed whole
 * (schools/org-delete.ts). The row holds the account and the removal's own
 * time, never an answer's. */
export const PLACE_REMOVALS = [
  "learner.learning-deleted",
  "account.learning-deleted",
  "learner.retention-deleted",
  "place.removed",
] as const;

/** The classes an account teaches or taught, with their students (SQL
 * joins after `FROM amp_people kt`, an account id expression): `kte` the
 * teacher's enrollment, `kp` a student's person row. A demo's class is no
 * class. */
const TAUGHT_STUDENTS = (account: string) =>
  `JOIN amp_enrollments kte ON kte.person_id=kt.id AND kte.role='teacher'
      JOIN amp_classes kc ON kc.id=kte.class_id
      JOIN amp_orgs ko ON ko.id=kc.org_id AND NOT ko.demo
      JOIN amp_enrollments ke ON ke.class_id=kc.id AND ke.role='student'
      JOIN amp_people kp ON kp.id=ke.person_id
      WHERE kt.account_id=${account}`;

/** When anyone a study place covers last answered (SQL, an account id
 * expression; a timestamp or NULL). The newest of:
 * - any learner of the account's newest step. A practice profile's count:
 *   the product calls that practicing, and the mail says one answered
 *   problem keeps the place;
 * - any student's newest step in any class the account teaches or taught,
 *   while it taught it: a class of a family org (a tutor's), of a "Just my
 *   class" school or of a school with many teachers. The study's words say
 *   practice "in an educator's class" keeps the place, so this is wider
 *   than the classes study access holds open (migration 0211, solo schools
 *   only; docs/research-join.md). An answer given while the account taught
 *   the class counts whenever the teaching later ended (leaving a school,
 *   changing classes): what ended is only what counts from then on.
 * A few index probes per learner and student. */
export const PLACE_PRACTICE = (account: string) =>
  `GREATEST(
    (SELECT max(${LEARNER_LAST_STEP("pl.id")}) FROM amp_learners pl
      WHERE pl.account_id=${account}),
    (SELECT max(${LEARNER_LAST_STEP_BEFORE("kp.learner_id", TAUGHT_UNTIL("kte"))})
      FROM amp_people kt ${TAUGHT_STUDENTS(account)}))`;

/** The newest removal of learning data that touched the account (SQL, an
 * account id expression; a timestamp or NULL), on its own time. Removing a
 * learner deletes the answers or cuts the class's link to them, so what
 * was practiced before it can no longer be read. Nothing of an answer is
 * kept for the rule. It reads what the product already records of the
 * removal itself: for the account it was done on, the privacy event
 * (`PLACE_REMOVALS`); for an account that taught the learner, the roster's
 * tombstone, the time the student's person row was scrubbed
 * (`amp_people.deleted_at`, set by the roster's own trigger whichever path
 * removed the learner: a school's Remove student or whole deletion, a
 * tutor removing another family's child, a parent deleting the child's
 * data or the account, the retention job). For a class the account no
 * longer teaches it counts no later than when that teaching ended: what a
 * later removal erased was answered before then. */
export const PLACE_REMOVAL = (account: string) =>
  `GREATEST(
    (SELECT max(pe.occurred_at) FROM amp_privacy_events pe
      WHERE pe.account_id=${account} AND pe.action IN (${PLACE_REMOVALS.map((action) => `'${action}'`).join(",")})),
    (SELECT max(LEAST(kp.deleted_at,${TAUGHT_UNTIL("kte")}))
      FROM amp_people kt ${TAUGHT_STUDENTS(account)} AND kp.deleted_at IS NOT NULL))`;

/** The last activity a study place counts (SQL, an account id expression;
 * a timestamp or NULL), read only for the place rule
 * (research/place-rule.ts; the reminders keep `LAST_ACTIVITY`): the newest
 * answer (`PLACE_PRACTICE`), or a removal on its own day when that is
 * newer (`PLACE_REMOVAL`). Counting the removal itself as activity only
 * ever gives more time, never less, and says nothing of when anyone
 * answered. */
export const PLACE_ACTIVITY = (account: string) =>
  `GREATEST(${PLACE_PRACTICE(account)},${PLACE_REMOVAL(account)})`;

/** Whether the account teaches a class of others now (SQL, an account id
 * expression): a class that is not its own family's, or its family's class
 * with another family's child in it (a tutor's, family/approvals.ts).
 * Never who is an educator: every parent teaches their own family's class
 * (family/family-class.ts), and so does an educator who has only children
 * of their own. The place rule reads it only beside the member's own study
 * role, to say "in your class" (research/place-rule.ts `in_class`). */
export const TEACHES_OTHERS = (account: string) =>
  `EXISTS(SELECT 1 FROM amp_people kt
     JOIN amp_enrollments kte ON kte.person_id=kt.id AND kte.role='teacher'
       AND (kte.end_on IS NULL OR kte.end_on>=current_date-1)
     JOIN amp_classes kc ON kc.id=kte.class_id
     JOIN amp_orgs ko ON ko.id=kc.org_id AND NOT ko.demo
     WHERE kt.account_id=${account} AND kt.deleted_at IS NULL
       AND (NOT EXISTS(SELECT 1 FROM amp_families kf WHERE kf.org_id=kc.org_id)
         OR EXISTS(SELECT 1 FROM amp_family_approvals ka
           JOIN amp_people kap ON kap.id=ka.person_id AND kap.deleted_at IS NULL
           WHERE ka.class_id=kc.id AND ka.approved_at IS NOT NULL AND ka.ended_at IS NULL)))`;

/** Access the account bought or was given apart from the study (SQL, an
 * account id expression): what `STUDY_ONLY` rules out. */
export const OTHER_ACCESS = (account: string) =>
  `(EXISTS(SELECT 1 FROM amp_commerce_orders xo WHERE xo.account_id=${account} AND xo.grant_state IS NOT NULL)
    OR EXISTS(SELECT 1 FROM amp_payment_records xr WHERE xr.account_id=${account} AND xr.status='verified')
    OR EXISTS(SELECT 1 FROM amp_access_gifts xg WHERE xg.account_id=${account} AND xg.source<>'research'
      AND xg.activated_at IS NOT NULL))`;

/** An education-funds invoice started for the account (SQL, an account id
 * and its address): a request made signed in, or a named invoice made out
 * to the address or claimed by the account, unless cancelled. */
export const INVOICE_STARTED = (account: string, address: string) =>
  `(EXISTS(SELECT 1 FROM amp_funding_requests r WHERE r.account_id=${account} AND r.status<>'cancelled')
    OR EXISTS(SELECT 1 FROM amp_funding_invoice_intents i WHERE (i.claimed_account_id=${account}
      OR lower(i.parent_email)=lower(${address})) AND i.state<>'cancelled'))`;
