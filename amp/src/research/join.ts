/** Joining the AMP study (docs/research-join.md): an account's application,
 * its data-sharing choice, its study access, and taking the choice back.
 * Access and sharing are separate: the choice enrols the account's learners
 * (`amp_research_participants`, which the export reads); study access is an
 * access gift that keeps practice free while the account shares. Stopping
 * sharing ends enrolment and, minutes later, study access (an answer in
 * flight is never refused); agreeing again restores both. */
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
  JOIN_STUDY,
  joinRequestSchema,
  mayAgree,
  researchConsent,
} from "./join-terms.js";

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
  return {
    study,
    sharing: row.withdrawn_at === null,
    since: row.consented_at.toISOString(),
    stoppedAt: row.withdrawn_at?.toISOString() ?? null,
    access: row.access,
  };
}

/** "Do you teach math, too?", kept with the application just written. Only
 * recorded: nothing else reads it here. No answer keeps an earlier one; an
 * educator has none. Until the column exists (its migration may land after
 * this code) nothing is written and joining goes on. */
async function recordTeaches(
  client: PoolClient,
  accountId: string,
  study: string,
  application: { role: string; teaches?: boolean | undefined },
) {
  const educator = application.role === "educator";
  if (!educator && application.teaches === undefined) return;
  const column = await client.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='amp_research_applications' AND column_name='teaches'",
  );
  if (!column.rowCount) {
    if (!educator)
      console.warn("Study application: an answer has no column yet; not kept");
    return;
  }
  await client.query(
    "UPDATE amp_research_applications SET teaches=$3 WHERE account_id=$1 AND study=$2",
    [accountId, study, educator ? null : application.teaches],
  );
}

/**
 * Records the application and the choice, enrols the account's learners and
 * grants study access, in one transaction under the account's lock. Joining
 * while already sharing changes nothing and returns the choice in force.
 * Refused: a learner under 18 or of unknown age (`adult_required`), words
 * other than those in force (`consent_version_stale`), a school or trial
 * account (`join_unavailable`).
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
) {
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
  if (consent.version !== researchConsent.version)
    throw new JoinError(409, "consent_version_stale");
  const study = JOIN_STUDY;
  return families.transaction(accountId, async (client) => {
    await client.query(
      `INSERT INTO amp_research_applications(account_id,study,role,learners,bands,setting,place,tests,source)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT(account_id,study) DO UPDATE SET role=EXCLUDED.role,learners=EXCLUDED.learners,
         bands=EXCLUDED.bands,setting=EXCLUDED.setting,place=EXCLUDED.place,tests=EXCLUDED.tests,
         source=COALESCE(EXCLUDED.source,amp_research_applications.source),updated_at=now()`,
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
      ],
    );
    await recordTeaches(client, accountId, study, application);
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
    return {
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
