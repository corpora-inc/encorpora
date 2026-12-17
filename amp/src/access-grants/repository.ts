import { accessGrantsFor, grantReserved } from "../account/adult-access.js";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { refreshAdultAccess } from "../account/adult-access.js";
import {
  lockLearningAccount,
  purchaseConsentSatisfied,
} from "../server/account-access.js";
import {
  AccessGiftError,
  issueGiftSchema,
  STUDY_ACCESS_ENDS,
} from "./contracts.js";
import { pendingAccessAtLimit } from "../funding-purchase/pending-access.js";

type Database = Pool | PoolClient;
/** Only the authenticated identity store supplies the recipient, never a request body. */
async function verifiedEmail(db: Database, accountId: string, lock = true) {
  if (!accountId.startsWith("amp|")) return null;
  if (
    !(await db.query("SELECT to_regclass('amp_auth_users') AS relation"))
      .rows[0].relation
  )
    return null;
  const row = (
    await db.query(
      'SELECT lower(btrim(email)) AS email FROM amp_auth_users WHERE id=$1 AND "emailVerified"=true' +
        (lock ? " FOR SHARE" : ""),
      [accountId.slice(4)],
    )
  ).rows[0];
  return (row?.email as string | undefined) ?? null;
}
async function installed(db: Database) {
  return !!(
    await db.query("SELECT to_regclass('amp_access_gifts') AS relation")
  ).rows[0].relation;
}
export async function availableGift(db: Database, accountId: string) {
  if (!(await installed(db))) return undefined;
  const email = await verifiedEmail(db, accountId, false);
  if (!email) return undefined;
  const row = (
    await db.query(
      `SELECT id,months,claim_by,covers FROM amp_access_gifts WHERE recipient_email=$1
     AND source<>'funded-pending' AND activated_at IS NULL AND revoked_at IS NULL AND (claim_by IS NULL OR claim_by>now())
     ORDER BY issued_at,id LIMIT 1`,
      [email],
    )
  ).rows[0];
  return row
    ? {
        id: row.id as string,
        months: row.months as 1 | 12,
        claimBy: row.claim_by?.toISOString() ?? null,
        covers: row.covers as "learner" | "family",
      }
    : undefined;
}

/** Calendar months in UTC, clamped to the last day of the destination month. */
export function giftEnd(start: Date, months: number) {
  const end = new Date(start);
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  const last = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0),
  ).getUTCDate();
  end.setUTCDate(Math.min(start.getUTCDate(), last));
  return end;
}

/** Learning writers share the account lock, so this exclusive one orders an
 * account's gift activations, revocations and new children: a child added
 * while a family gift starts or ends is never missed. */
async function lockAccountGifts(db: PoolClient, accountId: string) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    `access-gifts:${accountId}`,
  ]);
}
/** A learner gift has one grant; a family gift has one per child. */
const familyGrantId = (giftId: string, learnerId: string) =>
  `email-gift:${giftId}:${learnerId}`;
async function grantFamilyChild(
  db: PoolClient,
  accountId: string,
  giftId: string,
  learnerId: string,
  starts: Date | null,
  ends: Date,
) {
  // Retries are idempotent; a child's other grants are left as they are.
  await db.query(
    `INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at)
     SELECT $1,id,'pilot',$1,'active',COALESCE($4,now()),$5 FROM amp_learners
     WHERE id=$2 AND account_id=$3 AND NOT adult AND deleted_at IS NULL
     ON CONFLICT DO NOTHING`,
    [familyGrantId(giftId, learnerId), learnerId, accountId, starts, ends],
  );
}
/** A parent practices free while a child has access (docs/families.md). */
async function refreshFamilyAdult(db: PoolClient, accountId: string) {
  const adult = (
    await db.query<{ id: string }>(
      "SELECT id FROM amp_learners WHERE account_id=$1 AND adult AND NOT simulation AND deleted_at IS NULL",
      [accountId],
    )
  ).rows[0];
  if (adult) await refreshAdultAccess(db, accountId, adult.id);
}
/** A paid enrollment waiting for its learner is assigned before any gift. */
async function paidAssignmentWaiting(db: PoolClient, accountId: string) {
  if (
    !(
      await db.query(
        "SELECT to_regclass('amp_account_entitlements') AS relation",
      )
    ).rows[0].relation
  )
    return false;
  return !!(
    await db.query(
      `SELECT 1 FROM amp_stripe_checkouts c JOIN amp_account_entitlements e ON e.checkout_id=c.id AND e.namespace=c.namespace
       WHERE c.account_id=$1 AND c.learner_id IS NULL AND c.assigned_learner_id IS NULL
       AND e.status='active' AND e.ends_at>now()
       AND NOT EXISTS(SELECT 1 FROM amp_enrollment_cancellations x WHERE x.checkout_id=c.id) LIMIT 1`,
      [accountId],
    )
  ).rowCount;
}

/** A child who joins an account while its family gift is in force is covered
 * to that gift's end, in the transaction that adds them. The account owns an
 * activated gift, so its address no longer matters. The caller holds the
 * account lock and has checked consent. Null when no family gift is in force,
 * or while a paid enrollment waits for its learner. */
export async function coverWithFamilyGift(
  db: PoolClient,
  accountId: string,
  learnerId: string,
) {
  if (!(await installed(db))) return null;
  await lockAccountGifts(db, accountId);
  if (await paidAssignmentWaiting(db, accountId)) return null;
  return (
    (await familyCover(db, accountId, learnerId)) ??
    shareParentGiftWithChild(db, accountId, learnerId)
  );
}
async function familyCover(
  db: PoolClient,
  accountId: string,
  learnerId: string,
) {
  const gifts = (
    await db.query<{ id: string; activated_at: Date; ends_at: Date }>(
      `SELECT id,activated_at,ends_at FROM amp_access_gifts WHERE account_id=$1 AND covers='family'
       AND activated_at IS NOT NULL AND revoked_at IS NULL AND ends_at>now() ORDER BY ends_at DESC,id`,
      [accountId],
    )
  ).rows;
  // Each gift in force, so revoking one leaves the others' cover.
  for (const gift of gifts)
    await grantFamilyChild(
      db,
      accountId,
      gift.id,
      learnerId,
      null,
      gift.ends_at,
    );
  if (!gifts[0]) return null;
  await refreshFamilyAdult(db, accountId);
  return {
    id: gifts[0].id,
    learnerId,
    startsAt: gifts[0].activated_at.toISOString(),
    endsAt: gifts[0].ends_at.toISOString(),
  };
}

/** Study access (docs/research-join.md): a family gift made out to the
 * account itself, activated as it is made, with no term (`STUDY_ACCESS_ENDS`;
 * no screen shows it). Its reference says it is research: source `research`,
 * reference `<study>:<account>`, campaign the study. Every live child gets a
 * grant now; a child added later is covered by `familyCover`, as with any
 * family gift; the adult's own practice is covered by it directly
 * (`adultPracticeEnd`). Idempotent: joining again finds the same gift, and
 * after a stop (`endStudyAccess`) gives it and every grant it made their
 * horizon back. A gift an operator revoked stays revoked, so joining again
 * grants nothing. The caller holds the account's learning lock in a
 * transaction. */
export async function grantStudyAccess(
  db: PoolClient,
  accountId: string,
  study: string,
) {
  await lockAccountGifts(db, accountId);
  const now = (await db.query<{ now: Date }>("SELECT now() AS now")).rows[0]!
    .now;
  await db.query(
    `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
     VALUES($1,NULL,NULL,'research',$2,$3,'family',$4,$5,$6) ON CONFLICT(source,reference) DO NOTHING`,
    [
      randomUUID(),
      `${study}:${accountId}`,
      study,
      accountId,
      now,
      STUDY_ACCESS_ENDS,
    ],
  );
  const gift = (
    await db.query<{
      id: string;
      account_id: string;
      activated_at: Date;
      ends_at: Date;
      revoked_at: Date | null;
    }>(
      "SELECT id,account_id,activated_at,ends_at,revoked_at FROM amp_access_gifts WHERE source='research' AND reference=$1 FOR UPDATE",
      [`${study}:${accountId}`],
    )
  ).rows[0]!;
  if (gift.revoked_at || gift.account_id !== accountId) return null;
  // Ended by a stop: the account agreed again, so the study's access is back.
  if (gift.ends_at.getTime() < STUDY_ACCESS_ENDS.getTime()) {
    await db.query("UPDATE amp_access_gifts SET ends_at=$2 WHERE id=$1", [
      gift.id,
      STUDY_ACCESS_ENDS,
    ]);
    await db.query(
      "UPDATE amp_grants SET ends_at=$2 WHERE starts_with(id,$1) AND status='active'",
      [`email-gift:${gift.id}:`, STUDY_ACCESS_ENDS],
    );
    gift.ends_at = STUDY_ACCESS_ENDS;
  }
  // A paid enrollment waiting for its learner is assigned first; the gift
  // covers children from their next addition on.
  if (!(await paidAssignmentWaiting(db, accountId))) {
    const children = (
      await db.query<{ id: string }>(
        "SELECT id FROM amp_learners WHERE account_id=$1 AND NOT adult AND deleted_at IS NULL ORDER BY created_at,id FOR UPDATE",
        [accountId],
      )
    ).rows;
    for (const child of children)
      await grantFamilyChild(
        db,
        accountId,
        gift.id,
        child.id,
        now,
        gift.ends_at,
      );
  }
  await refreshFamilyAdult(db, accountId);
  return { id: gift.id, startsAt: gift.activated_at.toISOString() };
}

/** How long study access lasts after sharing stops: a problem already open
 * can still be answered (docs/research-join.md, "Stopping"). */
export const STUDY_STOP_GRACE_MS = 10 * 60_000;

/** Sharing stopped: the study's access ends for the account, every child's
 * grant and the adult's own practice, `STUDY_STOP_GRACE_MS` from now so an
 * answer in flight is never refused. Ended, not revoked: agreeing again
 * restores it (`grantStudyAccess`). The account then has what any account
 * without a license has. The caller holds the account's learning lock in a
 * transaction. */
export async function endStudyAccess(
  db: PoolClient,
  accountId: string,
  study: string,
) {
  await lockAccountGifts(db, accountId);
  const gift = (
    await db.query<{ id: string; ends_at: Date }>(
      `UPDATE amp_access_gifts
       SET ends_at=LEAST(ends_at,now()+make_interval(secs=>$3::double precision/1000))
       WHERE source='research' AND reference=$1 AND account_id=$2 AND revoked_at IS NULL
       RETURNING id,ends_at`,
      [`${study}:${accountId}`, accountId, STUDY_STOP_GRACE_MS],
    )
  ).rows[0];
  if (!gift) return null;
  await db.query(
    "UPDATE amp_grants SET ends_at=GREATEST(starts_at+interval '1 millisecond',LEAST(ends_at,$2)) WHERE starts_with(id,$1)",
    [`email-gift:${gift.id}:`, gift.ends_at],
  );
  await refreshFamilyAdult(db, accountId);
  return { id: gift.id, endsAt: gift.ends_at.toISOString() };
}

/** Grants every live child of the account and the parent's own practice. The
 * gift records the learner it was activated for (the first child when none
 * was chosen) and that learner's grant. */
async function activateFamilyGift(
  db: PoolClient,
  accountId: string,
  gift: { id: string; months: number },
  learnerId: string | undefined,
) {
  const children = (
    await db.query<{ id: string }>(
      "SELECT id FROM amp_learners WHERE account_id=$1 AND NOT adult AND deleted_at IS NULL ORDER BY created_at,id FOR UPDATE",
      [accountId],
    )
  ).rows.map((row) => row.id);
  if (!children.length)
    throw new AccessGiftError(409, "family_learner_required");
  const first =
    learnerId && children.includes(learnerId) ? learnerId : children[0]!;
  // The transaction's own time, so the parent's refresh below sees these
  // grants as started.
  const now = (await db.query<{ now: Date }>("SELECT now() AS now")).rows[0]!
    .now;
  const ends = giftEnd(now, gift.months);
  for (const child of children)
    await grantFamilyChild(db, accountId, gift.id, child, now, ends);
  await db.query(
    `UPDATE amp_access_gifts SET account_id=$2,learner_id=$3,grant_id=$4,activated_at=$5,ends_at=$6 WHERE id=$1`,
    [gift.id, accountId, first, familyGrantId(gift.id, first), now, ends],
  );
  await refreshFamilyAdult(db, accountId);
  return {
    id: gift.id,
    learnerId: first,
    startsAt: now.toISOString(),
    endsAt: ends.toISOString(),
  };
}

/** A learner gift the parent took for their own practice before any child
 * was added also covers the first child added without access, to the same
 * end: the parent keeps their grant, and the child gets their own
 * `email-gift:<gift>:<learner>` grant beside it. Once per gift. A gift the
 * parent chose while a child already existed stays theirs alone. Funded
 * bridges and paid grants never extend. The caller holds the account and
 * gift locks. Null when there is nothing to share. */
async function shareParentGiftWithChild(
  db: PoolClient,
  accountId: string,
  learnerId: string,
) {
  const child = await db.query(
    "SELECT 1 FROM amp_learners WHERE id=$1 AND account_id=$2 AND NOT adult AND NOT simulation AND deleted_at IS NULL",
    [learnerId, accountId],
  );
  if (!child.rowCount) return null;
  const access = await accessGrantsFor(db, [learnerId]);
  if (access.grants.some((g) => grantReserved(g, access.now))) return null;
  const gift = (
    await db.query<{ id: string; ends_at: Date }>(
      `SELECT g.id,g.ends_at FROM amp_access_gifts g
       JOIN amp_learners l ON l.id=g.learner_id AND l.account_id=$1 AND l.adult AND NOT l.simulation
       JOIN amp_grants r ON r.id=g.grant_id AND r.learner_id=l.id AND r.status='active' AND r.ends_at>now()
       WHERE g.account_id=$1 AND g.covers='learner' AND g.source<>'funded-pending'
         AND g.activated_at IS NOT NULL AND g.revoked_at IS NULL
         AND NOT EXISTS(SELECT 1 FROM amp_learners c WHERE c.account_id=$1 AND NOT c.adult
           AND NOT c.simulation AND c.id<>$2 AND c.created_at<=g.activated_at)
         AND NOT EXISTS(SELECT 1 FROM amp_grants x WHERE starts_with(x.id,'email-gift:'||g.id||':'))
       ORDER BY g.ends_at DESC,g.id LIMIT 1`,
      [accountId, learnerId],
    )
  ).rows[0];
  if (!gift) return null;
  const now = (await db.query<{ now: Date }>("SELECT now() AS now")).rows[0]!
    .now;
  await grantFamilyChild(db, accountId, gift.id, learnerId, now, gift.ends_at);
  await refreshFamilyAdult(db, accountId);
  return {
    id: gift.id,
    learnerId,
    startsAt: now.toISOString(),
    endsAt: gift.ends_at.toISOString(),
  };
}

/** Caller holds the account lock in a transaction. Also used by learner
 * creation/adoption, where a family gift in force covers the new child first. */
export async function activateGiftInTransaction(
  db: PoolClient,
  accountId: string,
  learnerId: string | undefined,
  options: {
    giftId?: string;
    development?: boolean;
    fundingInvoiceId?: string;
  } = {},
) {
  if (!(await installed(db))) {
    if (options.giftId) throw new AccessGiftError(404, "gift_unavailable");
    return null;
  }
  await lockAccountGifts(db, accountId);
  if (!options.giftId) {
    // Do not consume or extend a gift while assigning a paid enrollment to
    // this learner.
    if (await paidAssignmentWaiting(db, accountId)) return null;
    const covered = await familyCover(db, accountId, learnerId!);
    if (covered) return covered;
  }
  // A gift is addressed to an email and found by it, so only an account that
  // has confirmed that address may take it: without this, signing up with
  // someone else's address would claim their gift. This binds the gift to its
  // recipient; it is not a consent step.
  const email = await verifiedEmail(db, accountId);
  if (!email) {
    if (options.giftId) throw new AccessGiftError(403, "email_unconfirmed");
    return null;
  }
  // Access is not data collection. The learner takes the gift on the basis
  // they already learn on: the account's own adult, a learner 13 or older, an
  // unnamed child on the restricted internal-operations basis (16 CFR
  // 312.5(c)(7)), or verified consent. Only a withdrawn or lapsed consent for
  // a named child under 13 refuses it (16 CFR 312.6(a)(2)).
  if (
    learnerId !== undefined &&
    !(await purchaseConsentSatisfied(
      db,
      accountId,
      learnerId,
      options.development,
    ))
  )
    throw new AccessGiftError(403, "consent_required");
  if (learnerId !== undefined) {
    const learner = await db.query(
      // A practice profile has no access of its own: the account's covers it.
      "SELECT id FROM amp_learners WHERE id=$1 AND account_id=$2 AND deleted_at IS NULL AND NOT simulation FOR UPDATE",
      [learnerId, accountId],
    );
    if (!learner.rowCount)
      throw new AccessGiftError(404, "gift_learner_unavailable");
  }
  const gift = (
    await db.query(
      options.giftId
        ? "SELECT * FROM amp_access_gifts WHERE id=$1 AND (recipient_email=$2 OR account_id=$3) FOR UPDATE"
        : `SELECT * FROM amp_access_gifts WHERE recipient_email=$1 AND source<>'funded-pending' AND activated_at IS NULL AND revoked_at IS NULL
         AND (claim_by IS NULL OR claim_by>now()) ORDER BY issued_at,id LIMIT 1 FOR UPDATE`,
      options.giftId ? [options.giftId, email, accountId] : [email],
    )
  ).rows[0];
  if (!gift) {
    if (options.giftId) throw new AccessGiftError(404, "gift_unavailable");
    return options.fundingInvoiceId || learnerId === undefined
      ? null
      : shareParentGiftWithChild(db, accountId, learnerId);
  }
  if (
    gift.source === "funded-pending" &&
    gift.funding_invoice_id !== options.fundingInvoiceId
  )
    throw new AccessGiftError(409, "invoice_claim_required");
  if (gift.revoked_at) throw new AccessGiftError(409, "gift_unavailable");
  if (gift.covers === "family" && gift.activated_at) {
    if (gift.account_id !== accountId)
      throw new AccessGiftError(409, "gift_already_assigned");
    return {
      id: gift.id,
      learnerId: (gift.learner_id as string | null) ?? null,
      startsAt: gift.activated_at.toISOString(),
      endsAt: gift.ends_at.toISOString(),
    };
  }
  if (gift.activated_at) {
    if (
      gift.account_id !== accountId ||
      gift.learner_id !== learnerId ||
      !gift.grant_id
    )
      throw new AccessGiftError(409, "gift_already_assigned");
    return {
      id: gift.id,
      learnerId,
      startsAt: gift.activated_at.toISOString(),
      endsAt: gift.ends_at.toISOString(),
    };
  }
  const now = new Date();
  // The temporary access window can end before the invoice's payment window.
  // Keep an otherwise valid invoice assignable without restarting free access.
  if (
    gift.claim_by &&
    gift.claim_by <= now &&
    gift.source === "funded-pending" &&
    options.fundingInvoiceId
  )
    return null;
  if (gift.claim_by && gift.claim_by <= now)
    throw new AccessGiftError(409, "gift_unavailable");
  if (gift.covers === "family")
    return activateFamilyGift(db, accountId, gift, learnerId);
  if (learnerId === undefined)
    throw new AccessGiftError(400, "invalid_gift_request");
  const pending = gift.source === "funded-pending";
  // Future paid terms also reserve this learner; gifts neither replace nor
  // stack on subscriptions. An invoice's access is the exception: it starts
  // beside paid access too, so a renewal keeps practice going while the
  // program pays (founder, 2026-12-07; docs/funded-purchases.md). It is its
  // own grant, ends on its own date and never moves a paid term.
  const access = pending
    ? null
    : await accessGrantsFor(db, learnerId === null ? [] : [learnerId]);
  const licensed = {
    rowCount: !!access?.grants.some((g) => grantReserved(g, access.now)),
  };
  const stripeLinked =
    !pending &&
    (await db.query("SELECT to_regclass('amp_stripe_checkouts') AS relation"))
      .rows[0].relation
      ? await db.query(
          "SELECT 1 FROM amp_stripe_checkouts WHERE account_id=$1 AND (learner_id=$2 OR assigned_learner_id=$2) AND NOT closed LIMIT 1",
          [accountId, learnerId],
        )
      : null;
  if (licensed.rowCount || stripeLinked?.rowCount) {
    if (options.giftId)
      throw new AccessGiftError(409, "learner_already_licensed");
    return null;
  }
  const ends = pending ? new Date(gift.claim_by) : giftEnd(now, gift.months);
  // Record the access with its grant, in one transaction, unless the account
  // and its address are at the limit of unpaid ones for this program
  // (funding-purchase/pending-access.ts). A lock on the address and program
  // serializes concurrent claims, siblings included. The record has no child
  // reference and survives individual learning deletion.
  if (pending) {
    const programId = (
      await db.query<{ program: string | null }>(
        "SELECT offer_snapshot->>'programId' AS program FROM amp_funding_invoice_intents WHERE id=$1",
        [options.fundingInvoiceId],
      )
    ).rows[0]?.program;
    if (!programId) return null;
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,11))", [
      `${email}\n${programId}`,
    ]);
    if (
      await pendingAccessAtLimit(db, { accountId, email, programId, learnerId })
    )
      return null;
    const started = await db.query(
      `INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id,invoice_id)
       VALUES($1,$2,$3,$4) ON CONFLICT (invoice_id) DO NOTHING RETURNING account_id`,
      [accountId, email, programId, options.fundingInvoiceId],
    );
    if (!started.rowCount) return null;
  }
  // Each invoice owns its bridge; the unpaid count, not a learner UUID,
  // limits use.
  const grantId = pending
    ? `funded-pending:${gift.id}`
    : `email-gift:${gift.id}`;
  await db.query(
    `INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at)
     VALUES($1,$2,'pilot',$1,'active',$3,$4)`,
    [grantId, learnerId, now, ends],
  );
  await db.query(
    `UPDATE amp_access_gifts SET account_id=$2,learner_id=$3,grant_id=$4,activated_at=$5,ends_at=$6 WHERE id=$1`,
    [gift.id, accountId, learnerId, grantId, now, ends],
  );
  return {
    id: gift.id,
    learnerId,
    startsAt: now.toISOString(),
    endsAt: ends.toISOString(),
  };
}

export class AccessGiftRepository {
  constructor(
    private pool: Pool,
    private development = false,
  ) {}
  private async transaction<T>(run: (db: PoolClient) => Promise<T>) {
    const db = await this.pool.connect();
    try {
      await db.query("BEGIN");
      const result = await run(db);
      await db.query("COMMIT");
      return result;
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  }
  async activate(accountId: string, giftId: string, learnerId?: string) {
    return this.transaction(async (db) => {
      await lockLearningAccount(db, accountId);
      return activateGiftInTransaction(db, accountId, learnerId, {
        giftId,
        development: this.development,
      });
    });
  }
  /** Operator-only. A stable award reference makes imports safe to retry. */
  async issue(input: unknown) {
    const value = issueGiftSchema.parse(input);
    return this.transaction(async (db) => {
      await db.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,claim_by,covers)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(source,reference) DO NOTHING`,
        [
          randomUUID(),
          value.email,
          value.months,
          value.source,
          value.reference,
          value.campaign ?? null,
          value.claimBy ?? null,
          value.covers,
        ],
      );
      const row = (
        await db.query(
          "SELECT * FROM amp_access_gifts WHERE source=$1 AND reference=$2",
          [value.source, value.reference],
        )
      ).rows[0];
      if (
        row.recipient_email !== value.email ||
        row.months !== value.months ||
        row.covers !== value.covers ||
        row.campaign !== (value.campaign ?? null) ||
        (row.claim_by?.toISOString() ?? null) !==
          (value.claimBy ? new Date(value.claimBy).toISOString() : null)
      )
        throw new AccessGiftError(409, "gift_reference_conflict");
      return {
        id: row.id as string,
        covers: row.covers as "learner" | "family",
        status: row.revoked_at
          ? "revoked"
          : row.activated_at
            ? "activated"
            : "reserved",
      };
    });
  }
  async revoke(id: string) {
    // Account before gift before grant, matching the privacy deletion order.
    // A pending gift can become bound while we acquire locks; retry once with
    // that immutable account binding rather than invert the lock order.
    for (;;) {
      const result = await this.transaction(async (db) => {
        const owner = (
          await db.query(
            "SELECT account_id FROM amp_access_gifts WHERE id=$1",
            [id],
          )
        ).rows[0];
        if (!owner) throw new AccessGiftError(404, "gift_unavailable");
        if (owner.account_id) {
          await lockLearningAccount(db, owner.account_id);
          await lockAccountGifts(db, owner.account_id);
        }
        const gift = (
          await db.query(
            "SELECT account_id,grant_id,covers FROM amp_access_gifts WHERE id=$1 FOR UPDATE",
            [id],
          )
        ).rows[0];
        if (gift.account_id !== owner.account_id) return null;
        await db.query(
          "UPDATE amp_access_gifts SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1",
          [id],
        );
        // A gift ends every child's grant it made, kept as revoked: a family
        // gift's, and the child a parent's own gift was shared with.
        await db.query(
          "UPDATE amp_grants SET status='revoked' WHERE starts_with(id,$1)",
          [`email-gift:${id}:`],
        );
        if (gift.covers !== "family" && gift.grant_id)
          await db.query("UPDATE amp_grants SET status='revoked' WHERE id=$1", [
            gift.grant_id,
          ]);
        if (gift.account_id) await refreshFamilyAdult(db, gift.account_id);
        return { id, status: "revoked" };
      });
      if (result) return result;
    }
  }
}
