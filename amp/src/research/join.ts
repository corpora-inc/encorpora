/** Joining the AMP study (docs/research-join.md): an account's application,
 * its data-sharing choice, its study access, and taking the choice back.
 * Access and sharing are separate: the choice enrols the account's learners
 * (`amp_research_participants`, which the export reads); study access is an
 * access gift that keeps practice free while the account shares. Stopping
 * sharing ends enrolment and, minutes later, study access (an answer in
 * flight is never refused); agreeing again restores both, while the study
 * has a place free (`places.ts`). */
import type { Pool, PoolClient } from "pg";
import {
  endStudyAccess,
  grantStudyAccess,
} from "../access-grants/repository.js";
import type { FamilyRepository } from "../family/repository.js";
import { bindAdClickToStudyJoin } from "../advertising/click-evidence.js";
import { failureShape } from "../server/failure-shape.js";
import { JoinError } from "./join-error.js";
import { barDataUse } from "./data-use.js";
import { endConsent, enrollParticipant, ownLearners } from "./participants.js";
import {
  ACCEPTED_CONSENT_VERSIONS,
  JOIN_STUDY,
  STUDY_PLACES,
  joinRequestSchema,
  mayAgree,
  type JoinApplication,
} from "./join-terms.js";
import {
  closePlaceNotices,
  placeStanding,
  type PlaceStanding,
} from "./place.js";
import { dropPlacePractice } from "./place-practice.js";
import { holdsPlace, mayTakePlace } from "./places.js";

type Database = Pick<Pool | PoolClient, "query">;

export { JoinError };

/** The account's place in the study, for `/me` and the page: its newest
 * choice. Null when it never agreed. */
export type StudyState = {
  study: string;
  sharing: boolean;
  since: string;
  stoppedAt: string | null;
  access: boolean;
  /** The place rule's word to the account while it shares: told that its
   * place is held through a day, or that it lapsed on one (`place.ts`).
   * Absent when there is nothing to say. */
  place?: PlaceStanding;
};

export async function studyState(
  db: Database,
  accountId: string,
  study = JOIN_STUDY,
): Promise<StudyState | null> {
  const row = (
    await db.query<{
      consented_at: Date;
      withdrawn_at: Date | null;
      access: boolean;
    }>(
      `SELECT c.consented_at,c.withdrawn_at,EXISTS(SELECT 1 FROM amp_access_gifts g
         WHERE g.account_id=$1 AND g.source='research' AND g.revoked_at IS NULL AND g.ends_at>now()) AS access
       FROM amp_research_consents c WHERE c.account_id=$1 AND c.study=$2
       ORDER BY c.consented_at DESC,c.id DESC LIMIT 1`,
      [accountId, study],
    )
  ).rows[0];
  if (!row) return null;
  const place =
    row.withdrawn_at === null
      ? await placeStanding(db, accountId, study)
      : null;
  return {
    study,
    sharing: row.withdrawn_at === null,
    since: row.consented_at.toISOString(),
    stoppedAt: row.withdrawn_at?.toISOString() ?? null,
    access: row.access,
    ...(place ? { place } : {}),
  };
}

/** What joining comes to. `full: true` when every place is taken and the
 * account holds none: an answer, not a failure. Nothing is granted and no
 * choice is recorded; the application is kept with the time it first
 * waited. Otherwise the account is in the study: `joined` is false when it
 * already was. */
export type JoinOutcome =
  | { full: true; places: number }
  | {
      full: false;
      joined: boolean;
      application: JoinApplication;
      state: StudyState;
    };

/**
 * Records the application and the choice, enrols the account's learners and
 * grants study access, in one transaction under the account's lock. Joining
 * while already sharing changes nothing and returns the choice in force.
 * Refused: a learner under 18 or of unknown age (`adult_required`), words
 * other than those accepted (`consent_version_stale`,
 * `ACCEPTED_CONSENT_VERSIONS`), a school or trial account
 * (`join_unavailable`). A new choice records the version it was sent with.
 *
 * The study has `STUDY_PLACES` places (docs/research-join.md, "Places"). An
 * account that holds one is never turned away. Any other is counted in
 * under the study's lock (`mayTakePlace`); with every place taken it gets
 * `full: true`, and its application is kept as its place in the line
 * (`waiting_since`), cleared when it joins.
 *
 * A new join also binds the Google ad click it came from, if any
 * (`bindAdClickToStudyJoin`): `adClick` is the browser's acquisition
 * reference, undefined when it has none, or null under Global Privacy
 * Control, which binds nothing. A failed binding never fails the join.
 */
export async function joinStudy(
  families: FamilyRepository,
  accountId: string,
  raw: unknown,
  adClick: string | null | undefined = null,
): Promise<JoinOutcome> {
  if (!accountId.startsWith("amp|"))
    throw new JoinError(403, "join_unavailable");
  const { application, consent } = joinRequestSchema.parse(raw);
  // A learner under 18, or who gave no age, never agrees for themselves:
  // a parent or guardian applies for them.
  if (!mayAgree(application.role, application.age)) {
    // The holder has said they are under 18: the standing use ends too.
    await barDataUse(families, accountId);
    throw new JoinError(403, "adult_required");
  }
  if (!ACCEPTED_CONSENT_VERSIONS.includes(consent.version))
    throw new JoinError(409, "consent_version_stale");
  const study = JOIN_STUDY;
  return families.transaction(accountId, async (client) => {
    const full = !(await mayTakePlace(client, accountId, study, STUDY_PLACES));
    // Waiting keeps the time it first waited; joining clears it.
    await client.query(
      `INSERT INTO amp_research_applications(account_id,study,role,learners,bands,setting,place,tests,source,waiting_since)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $10::boolean THEN now() END)
       ON CONFLICT(account_id,study) DO UPDATE SET role=EXCLUDED.role,learners=EXCLUDED.learners,
         bands=EXCLUDED.bands,setting=EXCLUDED.setting,place=EXCLUDED.place,tests=EXCLUDED.tests,
         source=COALESCE(EXCLUDED.source,amp_research_applications.source),updated_at=now(),
         waiting_since=CASE WHEN $10::boolean THEN COALESCE(amp_research_applications.waiting_since,now()) END`,
      [
        accountId,
        study,
        application.role,
        application.learners,
        application.bands,
        application.setting,
        application.place,
        application.tests,
        application.source ?? null,
        full,
      ],
    );
    if (full) return { full: true, places: STUDY_PLACES };
    const existing = (
      await client.query<{ id: string }>(
        "SELECT id FROM amp_research_consents WHERE account_id=$1 AND study=$2 AND withdrawn_at IS NULL",
        [accountId, study],
      )
    ).rows[0];
    const consentId =
      existing?.id ??
      (
        await client.query<{ id: string }>(
          `INSERT INTO amp_research_consents(account_id,study,version,role)
           VALUES($1,$2,$3,$4) RETURNING id`,
          [accountId, study, consent.version, application.role],
        )
      ).rows[0]!.id;
    if (!existing && adClick !== null) {
      await client.query("SAVEPOINT study_join_click");
      try {
        await bindAdClickToStudyJoin(client, accountId, adClick, consentId);
        await client.query("RELEASE SAVEPOINT study_join_click");
      } catch (error) {
        await client.query("ROLLBACK TO SAVEPOINT study_join_click");
        console.warn("Study join ad click not bound.", failureShape(error));
      }
    }
    // Every learner on the account from now; a learner added later is
    // enrolled as they are added (migration 0177's trigger).
    for (const learnerId of await ownLearners(client, accountId))
      await enrollParticipant(client, {
        study,
        learnerId,
        consentRef: `research-consent:${consentId}`,
      });
    await grantStudyAccess(client, accountId, study);
    // Joining again on the page takes a lapsed place back too (it was
    // counted in above, as any account without a place). Not when an
    // operator revoked its study access: nothing was given back.
    if (await holdsPlace(client, accountId, study))
      await closePlaceNotices(client, accountId, study, "restored");
    return {
      full: false,
      joined: !existing,
      application,
      state: (await studyState(client, accountId, study))!,
    };
  });
}

/** Stops sharing, now: the choice is marked withdrawn (kept, with its time)
 * and every learner on the account leaves the study, so no later extract
 * holds them. Free study access ends too, after `STUDY_STOP_GRACE_MS`, so
 * a problem already open can be answered (docs/research-join.md, "Stopping
 * sharing"). Stopping twice keeps the first time. */
export async function stopSharing(
  families: FamilyRepository,
  accountId: string,
) {
  const study = JOIN_STUDY;
  return families.transaction(accountId, async (client) => {
    await endConsent(client, { study, accountId });
    // Free study access is part of taking part: it ends too.
    await endStudyAccess(client, accountId, study);
    // A notice about the place it had is over with it.
    await closePlaceNotices(client, accountId, study, "left");
    await dropPlacePractice(client, accountId);
    const state = await studyState(client, accountId, study);
    if (!state) throw new JoinError(404, "not_in_study");
    return state;
  });
}

/** An account holder who gives their own birth year (own practice) and may
 * be under 18 can't have agreed for themselves: the choice says "I'm 18 or
 * older", and research with a minor asks a parent. Any sharing in force
 * stops, recorded as a stop, exactly as "Stop sharing" does. Returns
 * whether it stopped. */
export async function stopSharingUnder18(
  families: FamilyRepository,
  accountId: string,
  birthYear: number,
  year = new Date().getUTCFullYear(),
) {
  // Born in `year - 19` or earlier: 18 on 1 January this year at the latest.
  if (birthYear <= year - 19) return false;
  // The standing use rests on the account holder being an adult too, by the
  // terms or by their yes (docs/data-use.md).
  await barDataUse(families, accountId);
  const sharing = await families.pool.query(
    "SELECT 1 FROM amp_research_consents WHERE account_id=$1 AND study=$2 AND withdrawn_at IS NULL",
    [accountId, JOIN_STUDY],
  );
  if (!sharing.rowCount) return false;
  await stopSharing(families, accountId);
  console.warn(
    "Research sharing stopped: own practice began with a birth year under 18",
  );
  return true;
}
