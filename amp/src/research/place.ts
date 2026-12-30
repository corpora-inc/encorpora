/** An account's side of the place rule (docs/research-join.md, "Keeping a
 * place"): what its screens say about its place (`placeStanding`), that a
 * screen showed it (`placeShown`), taking a lapsed place back
 * (`restorePlace`), and what leaving does to a notice
 * (`closePlaceNotices`). The rule itself is `place-rule.ts`; the job that
 * tells and lapses is parent-followup/study-place/run.ts. */
import type { Pool, PoolClient } from "pg";
import { grantStudyAccess } from "../access-grants/repository.js";
import type { FamilyRepository } from "../family/repository.js";
import { JoinError } from "./join-error.js";
import { OTHER_ACCESS } from "../parent-followup/audience.js";
import {
  JOIN_STUDY,
  PLACE_RULE_FRESH_HOURS,
  STUDY_PLACES,
} from "./join-terms.js";
import { PLACE_HELD, dayIn, decidePlace, readPlaces } from "./place-rule.js";
import { holdsPlace, mayTakePlace } from "./places.js";

type Database = Pick<Pool | PoolClient, "query">;

/** What an account's screens say about its place, as calendar days where
 * the account is (`dayIn`): told and held through `held`, or lapsed on
 * `lapsed`. `unseen`: a notice in the app that no screen has shown yet;
 * the day is the one it names if shown now. */
export type PlaceStanding =
  { held: string; unseen?: true } | { lapsed: string };

/** The account's standing, or null: nothing to say. One index probe for an
 * account with no open notice, which is nearly every account; the rule is
 * read only for one that was told.
 *
 * "Held until" is said only while it is true and the rule is at work: the
 * last run had the rule on, within `PLACE_RULE_FRESH_HOURS` (a run that
 * finds it off clears the lane's clock), the operator's hold is off, and
 * the day is not past. With the rule switched off or held
 * nothing lapses, so no screen names a day. "Lapsed" is said from the
 * moment of the lapse until the place is taken back, and not to an account
 * that has since bought access: it has nothing to take back.
 *
 * An account with no confirmed address is told here alone. Its notice
 * counts from when its card is first shown (`placeShown`), so until then
 * the day is the one the notice names if shown now, marked `unseen`. */
export async function placeStanding(
  db: Database,
  accountId: string,
  study = JOIN_STUDY,
): Promise<PlaceStanding | null> {
  const notice = (
    await db.query<{
      noticed_at: Date | null;
      lapsed_at: Date | null;
      channel: "mail" | "app";
      zone: string;
      at_work: boolean;
      other_access: boolean;
    }>(
      `SELECT n.noticed_at,n.lapsed_at,n.channel,n.zone,
         (NOT ${PLACE_HELD} AND EXISTS(SELECT 1 FROM amp_study_place_lane l WHERE l.study=n.study
           AND l.ran_at>now()-make_interval(hours=>$3::int))) AS at_work,
         ${OTHER_ACCESS("n.account_id")} AS other_access
       FROM amp_study_place_notices n WHERE n.account_id=$1 AND n.study=$2 AND n.closed_at IS NULL`,
      [accountId, study, PLACE_RULE_FRESH_HOURS],
    )
  ).rows[0];
  if (!notice) return null;
  // Lapsed, from the moment it lapsed (the mail's link is opened in the
  // minutes study access still runs); taking the place back closes the
  // notice.
  if (notice.lapsed_at)
    return notice.other_access
      ? null
      : { lapsed: dayIn(notice.lapsed_at, notice.zone) };
  if (!notice.at_work) return null;
  // A mail the provider has not taken yet says nothing here either.
  const unseen = !notice.noticed_at;
  if (unseen && notice.channel !== "app") return null;
  const row = (await readPlaces(db, study, { accountId }))[0];
  if (!row) return null;
  const decision = decidePlace(unseen ? { ...row, noticed_at: row.now } : row);
  return (decision.action === "held" || decision.action === "remind") &&
    dayIn(row.now, row.zone) <= decision.day
    ? { held: decision.day, ...(unseen ? { unseen: true as const } : {}) }
    : null;
}

/** A screen showed the signed-in account its place card. For a notice in
 * the app that no screen had shown, this is when the account was told: its
 * days run from now (`decidePlace`), never from when the row was made, and
 * an account that has not seen the card is never lapsed. Asked by the card
 * itself once it is on the screen (web StudyPlaceCard), under the account's
 * lock; only when the card has something to say (`placeStanding`: the rule
 * at work, the operator's hold off). Asking again changes nothing. */
export async function placeShown(
  families: FamilyRepository,
  accountId: string,
  study = JOIN_STUDY,
) {
  if (!accountId.startsWith("amp|"))
    throw new JoinError(403, "join_unavailable");
  await families.transaction(accountId, async (client) => {
    const standing = await placeStanding(client, accountId, study);
    if (standing && "held" in standing && standing.unseen)
      await client.query(
        `UPDATE amp_study_place_notices SET noticed_at=now()
         WHERE account_id=$1 AND study=$2 AND channel='app' AND noticed_at IS NULL
           AND closed_at IS NULL AND lapsed_at IS NULL`,
        [accountId, study],
      );
  });
}

/** Closes the account's open notice: `restored` for a lapsed place taken
 * back (only a lapsed notice closes: taking part again is not practice),
 * `left` when sharing stops. The caller holds the account's lock. */
export async function closePlaceNotices(
  db: Database,
  accountId: string,
  study: string,
  reason: "restored" | "left",
) {
  await db.query(
    `UPDATE amp_study_place_notices SET closed_at=now(),closed_reason=$3,
       restored_at=CASE WHEN $3='restored' THEN now() ELSE restored_at END
     WHERE account_id=$1 AND study=$2 AND closed_at IS NULL AND ($3='left' OR lapsed_at IS NOT NULL)`,
    [accountId, study, reason],
  );
}

/** What taking a place back answers: the place is the account's again, or
 * every place is taken (the same answer joining gives). */
export type RestoreOutcome = { full: true; places: number } | { full: false };

/**
 * Takes a lapsed place back: one click, signed in. The choice to share
 * never ended, so nothing is agreed again; study access is granted again
 * through the same count joining uses (`mayTakePlace`), under the account's
 * lock and the study's. With every place taken the answer is `full`, the
 * account keeps its place in the line, and nothing else changes. An account
 * that is not sharing (it never joined, or stopped) is refused
 * `not_in_study`: it joins on the study page. An account whose place never
 * lapsed keeps it; asking twice changes nothing.
 */
export async function restorePlace(
  families: FamilyRepository,
  accountId: string,
  study = JOIN_STUDY,
): Promise<RestoreOutcome> {
  if (!accountId.startsWith("amp|"))
    throw new JoinError(403, "join_unavailable");
  return families.transaction(accountId, async (client) => {
    const sharing = await client.query(
      "SELECT 1 FROM amp_research_consents WHERE account_id=$1 AND study=$2 AND withdrawn_at IS NULL",
      [accountId, study],
    );
    if (!sharing.rowCount) throw new JoinError(404, "not_in_study");
    const full = !(await mayTakePlace(client, accountId, study, STUDY_PLACES));
    // Waiting keeps the time it first waited; a place taken clears it.
    await client.query(
      `UPDATE amp_research_applications SET waiting_since=CASE WHEN $3::boolean THEN COALESCE(waiting_since,now()) END
       WHERE account_id=$1 AND study=$2`,
      [accountId, study, full],
    );
    if (full) return { full: true, places: STUDY_PLACES };
    await grantStudyAccess(client, accountId, study);
    // Study access an operator revoked is not given back by a click.
    if (!(await holdsPlace(client, accountId, study)))
      throw new JoinError(403, "join_unavailable");
    await closePlaceNotices(client, accountId, study, "restored");
    return { full: false };
  });
}
