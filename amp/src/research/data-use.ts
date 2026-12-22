/** Research use of practice records (docs/data-use.md): the standing study
 * beside the pilot. An account opened on or after the effective date, from a
 * screen that showed the terms, has it by the terms (`acceptShownTerms`); any
 * other only by an adult's yes, because records collected under an earlier promise can't be put
 * to a materially different use without consent (FTC Act section 5(a),
 * 15 U.S.C. 45(a); In re Gateway Learning Corp., FTC File No. 042 3047,
 * complaint para. 13 (2004)). Turning it off is also a parent's right to
 * refuse further use (16 CFR 312.6(a)(2)). The pilot (`rr3`) and its free
 * access are never touched here. */
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import type { FamilyRepository } from "../family/repository.js";
import { DATA_USE_STUDY, dataUse, effectiveAt } from "../policy/data-use.js";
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

/** SQL: the account's holder gave an age under 18, so it can't agree: both
 * bases rest on an adult (docs/data-use.md). */
export const barredSql = (account: string) =>
  `EXISTS(SELECT 1 FROM amp_research_consents barred
     WHERE barred.account_id=${account} AND barred.study='${DATA_USE_STUDY}' AND barred.basis='barred')`;

/** Null for an account this doesn't apply to: a school's, one that can't
 * agree, or one with no learner of its own and nothing recorded. */
export async function dataUseState(
  db: Database,
  accountId: string,
): Promise<DataUseState | null> {
  if (!accountId.startsWith("amp|")) return null;
  const row = (
    await db.query<{
      staff: boolean;
      barred: boolean;
      learners: boolean;
      children_wait: boolean;
      basis: string | null;
      in_force: boolean | null;
    }>(
      `SELECT ${schoolStaffOnlySql("$1")} AS staff,${barredSql("$1")} AS barred,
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
  if (row.staff || row.barred || (!row.learners && row.basis === null))
    return null;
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

/** Records a basis and enrols the account's learners. The floor comes from
 * the account's own row, whatever was recorded before: opened on or after the
 * effective date, its opening; earlier, none. The terms basis starts no
 * earlier than `shownAt`, when the terms the screen showed arrived: an account
 * made from a page that showed none, which later signs in on one that does,
 * has agreed to nothing before that (FTC Act section 5(a), as the yes rule). */
async function enrolAccount(
  client: PoolClient,
  accountId: string,
  basis: "terms" | "choice",
  shownAt: Date | null = null,
) {
  const consent = (
    await client.query<{ id: string; covers_from: string }>(
      `INSERT INTO amp_research_consents(account_id,study,version,basis,covers_from)
       SELECT $1,$2,$3,$4,CASE WHEN o.at>=$5 THEN GREATEST(o.at,COALESCE($6::timestamptz,o.at)) ELSE '-infinity' END
       FROM (SELECT COALESCE(
         (SELECT u."createdAt" FROM amp_auth_users u WHERE 'amp|'||u.id=$1),
         (SELECT i.created_at FROM amp_provider_principals i WHERE i.account_id=$1)) AS at) o
       RETURNING id,covers_from::text`,
      [accountId, DATA_USE_STUDY, dataUse.version, basis, effectiveAt, shownAt],
    )
  ).rows[0]!;
  // A learner added later is enrolled as they are added (0197's trigger).
  for (const learnerId of await ownLearners(client, accountId))
    await enrollParticipant(client, {
      study: DATA_USE_STUDY,
      learnerId,
      consentRef: `research-consent:${consent.id}`,
      coversFrom: consent.covers_from,
    });
}

export const shownTermsRequest = z.strictObject({
  version: z.string().min(1).max(80),
});

/** The terms this tab's sign-up screen showed, sent once it is signed in.
 * The account has the `terms` basis only if it opened on or after the
 * effective date, under these words, isn't a school's, and has answered
 * nothing yet. Otherwise nothing is recorded, and it is asked. */
export async function acceptShownTerms(
  families: FamilyRepository,
  accountId: string,
  raw: unknown,
  now = new Date(),
): Promise<{ granted: boolean }> {
  const shown = shownTermsRequest.parse(raw);
  if (!accountId.startsWith("amp|") || shown.version !== dataUse.version)
    return { granted: false };
  return families.transaction(accountId, async (client) => {
    const eligible = await client.query(
      `SELECT 1 FROM amp_auth_users u WHERE 'amp|'||u.id=$1 AND u."createdAt">=$2
         AND NOT ${schoolStaffOnlySql("$1")}
         AND NOT EXISTS(SELECT 1 FROM amp_research_consents c WHERE c.account_id=$1 AND c.study=$3)`,
      [accountId, effectiveAt, DATA_USE_STUDY],
    );
    if (!eligible.rowCount) return { granted: false };
    await enrolAccount(client, accountId, "terms", now);
    return { granted: true };
  });
}

/** An adult's answer, from the ask or the switch, in one transaction under
 * the account's lock. A yes enrols the account's learners, earlier records
 * included; on an account opened on or after the effective date, from the day
 * it opened, as the notice says (`enrolAccount`). A yes over the terms basis
 * replaces it: the adult has now been told and agreed, which a child under 13
 * needs. A no ends what is in force, or, with nothing recorded, is kept so the
 * ask isn't shown again. Repeating an answer changes nothing. */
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
    if (input.on) {
      const chosen = await client.query(
        "SELECT 1 FROM amp_research_consents WHERE account_id=$1 AND study=$2 AND basis='choice' AND withdrawn_at IS NULL",
        [accountId, DATA_USE_STUDY],
      );
      if (!chosen.rowCount) {
        await endConsent(client, { study: DATA_USE_STUDY, accountId });
        await enrolAccount(client, accountId, "choice");
      }
    } else if (before.on)
      await endConsent(client, { study: DATA_USE_STUDY, accountId });
    else if (before.ask)
      await client.query(
        `INSERT INTO amp_research_consents(account_id,study,version,basis,withdrawn_at)
         VALUES($1,$2,$3,'declined',now())`,
        [accountId, DATA_USE_STUDY, dataUse.version],
      );
    return (await dataUseState(client, accountId))!;
  });
}

/** The holder gave an age under 18: research use ends, and this account can't
 * agree again. Only that is kept, never the age. */
export async function barDataUse(
  families: FamilyRepository,
  accountId: string,
) {
  if (!accountId.startsWith("amp|")) return;
  await families.transaction(accountId, async (client) => {
    await endConsent(client, { study: DATA_USE_STUDY, accountId });
    await client.query(
      `INSERT INTO amp_research_consents(account_id,study,version,basis,withdrawn_at)
       SELECT $1,$2,$3,'barred',now() WHERE NOT ${barredSql("$1")}`,
      [accountId, DATA_USE_STUDY, dataUse.version],
    );
  });
}
