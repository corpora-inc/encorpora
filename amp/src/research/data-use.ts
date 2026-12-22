/** Research use of practice records (docs/data-use.md): the standing study
 * beside the pilot. An account opened on or after the effective date has it
 * by the terms (migration 0197's trigger); an earlier one only by an adult's
 * yes here, because records collected under an earlier promise can't be put
 * to a materially different use without consent (FTC Act section 5(a),
 * 15 U.S.C. 45(a); In re Gateway Learning Corp., FTC File No. 042 3047,
 * complaint para. 13 (2004)). Turning it off is also a parent's right to
 * refuse further use (16 CFR 312.6(a)(2)). The pilot (`rr3`) and its free
 * access are never touched here. */
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import type { FamilyRepository } from "../family/repository.js";
import { DATA_USE_STUDY, dataUse } from "../policy/data-use.js";
import { pastCoppaAgeSql } from "../privacy/coppa-age.js";
import { schoolStaffOnlySql } from "../schools/staff-account.js";
import { recordedConsentActiveSql } from "../server/account-access.js";
import { JoinError } from "./join-error.js";
import { endConsent, enrollParticipant, ownLearners } from "./participants.js";

type Database = Pick<Pool | PoolClient, "query">;

/** The parent direct-notice versions (`notice.version` in the consent
 * policy, kept on each consent as `policy_version`) whose text states the
 * research use. None does yet. A version goes here once its text covers it
 * (16 CFR 312.4(c)(1)(iii)); until then a child who may be under 13 is in an
 * extract only by an adult's yes. */
export const RESEARCH_NOTICES: readonly string[] = [];

export type DataUseState = {
  on: boolean;
  /** Never answered, with practice to ask about. */
  ask: boolean;
  /** Said yes, and a child who may be under 13 has no verified consent. */
  childrenWait: boolean;
};

/** Null for an account this doesn't apply to: a school's, or one with no
 * learner of its own and nothing recorded. */
export async function dataUseState(
  db: Database,
  accountId: string,
): Promise<DataUseState | null> {
  if (!accountId.startsWith("amp|")) return null;
  const row = (
    await db.query<{
      staff: boolean;
      learners: boolean;
      children_wait: boolean;
      basis: string | null;
      in_force: boolean | null;
    }>(
      `SELECT ${schoolStaffOnlySql("$1")} AS staff,
         EXISTS(SELECT 1 FROM amp_learners l WHERE l.account_id=$1 AND l.deleted_at IS NULL AND NOT l.simulation) AS learners,
         EXISTS(SELECT 1 FROM amp_learners l WHERE l.account_id=$1 AND l.deleted_at IS NULL AND NOT l.simulation
             AND NOT l.adult AND NOT ${pastCoppaAgeSql("l.birth_year")})
           AND NOT EXISTS(SELECT 1 FROM amp_parent_consents c
             WHERE c.account_id=$1 AND ${recordedConsentActiveSql("c")}) AS children_wait,
         newest.basis,newest.in_force
       FROM (SELECT 1) one LEFT JOIN LATERAL (
         SELECT u.basis,u.withdrawn_at IS NULL AS in_force FROM amp_research_consents u
         WHERE u.account_id=$1 AND u.study=$2
         ORDER BY u.withdrawn_at IS NULL DESC,u.consented_at DESC LIMIT 1) newest ON true`,
      [accountId, DATA_USE_STUDY],
    )
  ).rows[0]!;
  if (row.staff || (!row.learners && row.basis === null)) return null;
  const on = row.in_force === true;
  return {
    on,
    ask: row.basis === null,
    childrenWait: on && row.basis === "choice" && row.children_wait,
  };
}

export const dataUseRequest = z.discriminatedUnion("on", [
  /** A yes, to the words shown. */
  z.strictObject({
    on: z.literal(true),
    version: z.string().min(1).max(80),
  }),
  z.strictObject({ on: z.literal(false) }),
]);

/** An adult's answer, from the ask or the switch, in one transaction under
 * the account's lock. A yes enrols the account's learners, earlier records
 * included (`covers_from`). A no ends what is in force, or, with nothing
 * recorded, is kept so the ask isn't shown again. Repeating an answer changes
 * nothing. */
export async function setDataUse(
  families: FamilyRepository,
  accountId: string,
  raw: unknown,
): Promise<DataUseState> {
  const input = dataUseRequest.parse(raw);
  if (input.on && input.version !== dataUse.version)
    throw new JoinError(409, "consent_version_stale");
  return families.transaction(accountId, async (client) => {
    const before = await dataUseState(client, accountId);
    if (!before) throw new JoinError(403, "join_unavailable");
    if (input.on && !before.on) {
      const consent = await client.query<{ id: string }>(
        `INSERT INTO amp_research_consents(account_id,study,version,basis,covers_from)
         VALUES($1,$2,$3,'choice','-infinity') RETURNING id`,
        [accountId, DATA_USE_STUDY, dataUse.version],
      );
      // A learner added later is enrolled as they are added (0197's trigger).
      for (const learnerId of await ownLearners(client, accountId))
        await enrollParticipant(client, {
          study: DATA_USE_STUDY,
          learnerId,
          consentRef: `research-consent:${consent.rows[0]!.id}`,
          coversFrom: "-infinity",
        });
    } else if (!input.on && before.on)
      await endConsent(client, { study: DATA_USE_STUDY, accountId });
    else if (!input.on && before.ask)
      await client.query(
        `INSERT INTO amp_research_consents(account_id,study,version,basis,withdrawn_at)
         VALUES($1,$2,$3,'declined',now())`,
        [accountId, DATA_USE_STUDY, dataUse.version],
      );
    return (await dataUseState(client, accountId))!;
  });
}

/** Ends the standing use when it is in force; records nothing otherwise. */
export async function endDataUse(
  families: FamilyRepository,
  accountId: string,
) {
  const on = await families.pool.query(
    "SELECT 1 FROM amp_research_consents WHERE account_id=$1 AND study=$2 AND withdrawn_at IS NULL",
    [accountId, DATA_USE_STUDY],
  );
  if (!on.rowCount) return;
  await families.transaction(accountId, (client) =>
    endConsent(client, { study: DATA_USE_STUDY, accountId }),
  );
}
