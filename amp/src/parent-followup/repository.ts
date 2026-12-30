import { eraseAccountAdClicks } from "../advertising/click-evidence.js";
import { rememberArrivalProgram } from "../account/program.js";
import { acquisitionToken } from "../advertising/acquisition.js";
import { signupUserAgent } from "../advertising/provider-signups.js";
import { advertisingOptOut } from "../advertising/permission-contracts.js";
import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  accountNotice,
  explicitNewsletterNotice,
  quietSignupNotice,
  signupIntentSchema,
  type SignupIntent,
} from "./contracts.js";
export const signupCookie = "amp.parent-signup";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function intentToken(cookie: string | null | undefined) {
  const found = (cookie ?? "")
    .split(";")
    .map((v) => v.trim())
    .filter((v) => v.startsWith(`${signupCookie}=`));
  const value =
    found.length === 1 ? found[0]!.slice(signupCookie.length + 1) : "";
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export async function createSignupIntent(
  pool: Pool,
  intent: SignupIntent,
  cookie?: string,
) {
  const token = randomBytes(32).toString("hex");
  // From the children's games, the browser's ad click is not read.
  const clickToken = intent.fromGames
    ? undefined
    : acquisitionToken({ cookie });
  await pool.query(
    `INSERT INTO amp_parent_signup_intents(token_hash,context,expires_at,acquisition_journey_id)
    VALUES ($1,$2,now()+interval '30 minutes',(SELECT id FROM amp_ad_click_journeys WHERE token_digest=$3 AND expires_at>now() AND account_id IS NULL))`,
    [
      hash(token),
      signupIntentSchema.parse(intent),
      clickToken ? hash(clickToken) : null,
    ],
  );
  return token;
}
/** Every account has one follow-up row, whatever path made it: the teacher
 * from /schools, an invited adult and a provider sign-in that skipped the
 * pitch record no intent. Without the row the account has no unsubscribe
 * token, so owned email can't reach it, and no acquisition contact (the
 * 0072 trigger makes one for a new account). No outbox rows: the planner
 * queues mail (planner.ts). A no-op once the row exists. */
export async function ensureAccountFollowup(
  db: Pool | PoolClient,
  userId: string,
) {
  await db.query(
    `INSERT INTO amp_parent_followups(user_id,email,newsletter,notice_version,unsubscribe_token,new_account)
    SELECT id,email,true,$2,$3,true FROM amp_auth_users
    WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM amp_parent_followups WHERE user_id=$1)
    ON CONFLICT(user_id) DO NOTHING`,
    [userId, accountNotice, randomBytes(32).toString("hex")],
  );
}
/** Called by successful account/session creation, never from a client email. */
export async function completeSignup(
  pool: Pool,
  cookie: string | null | undefined,
  userId: string,
  headers: Record<string, unknown> = {},
) {
  const token = intentToken(cookie);
  if (!token) return ensureAccountFollowup(pool, userId);
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      `amp|${userId}`,
    ]);
    const pending = (
      await db.query(
        "SELECT context,acquisition_journey_id,created_at FROM amp_parent_signup_intents WHERE token_hash=$1 AND expires_at>now() AND used_by IS NULL FOR UPDATE",
        [hash(token)],
      )
    ).rows[0];
    if (!pending) {
      await ensureAccountFollowup(db, userId);
      await db.query("COMMIT");
      return;
    }
    const intent = signupIntentSchema.parse(pending.context);
    const journey = pending.acquisition_journey_id
      ? (
          await db.query(
            "SELECT id FROM amp_ad_click_journeys WHERE id=$1 AND expires_at>now() AND (account_id IS NULL OR account_id=$2) FOR UPDATE",
            [pending.acquisition_journey_id, `amp|${userId}`],
          )
        ).rows[0]?.id
      : null;
    const inserted = await db.query(
      `INSERT INTO amp_parent_followups(user_id,email,program,campaign,newsletter,notice_version,unsubscribe_token,acquisition_journey_id,new_account,entry_label)
      SELECT id,email,$2,$3,$4,$5,$6,$7,("createdAt">=$8::timestamptz-$10::interval),$9 FROM amp_auth_users WHERE id=$1
      ON CONFLICT(user_id) DO UPDATE SET program=excluded.program,campaign=excluded.campaign,
        newsletter=excluded.newsletter AND amp_parent_followups.unsubscribed_at IS NULL,
        notice_version=excluded.notice_version,acquisition_journey_id=excluded.acquisition_journey_id,
        entry_label=excluded.entry_label
      -- The row an account got without an intent (a late intent, or a teacher
      -- who later signs in through a campaign): the first intent fills in its
      -- attribution, once. An intent that finds the account already made
      -- (fresh false) is a sign-in, never a signup conversion.
      -- One from a screen that said nothing about email fills in only a
      -- just-made account's row: a returning account keeps its own.
      WHERE amp_parent_followups.notice_version=$11
        AND (excluded.new_account OR excluded.notice_version<>$12)
      RETURNING user_id,(SELECT "createdAt">=$8::timestamptz-$10::interval FROM amp_auth_users WHERE id=$1) AS fresh`,
      [
        userId,
        intent.program ?? null,
        intent.campaign ?? null,
        intent.newsletter,
        intent.notice,
        randomBytes(32).toString("hex"),
        journey ?? null,
        pending.created_at,
        intent.entry ?? null,
        // A late intent (recorded after the account it is for) still marks
        // an account made in the last half hour as new.
        intent.late ? "30 minutes" : "0",
        accountNotice,
        quietSignupNotice,
      ],
    );
    if (inserted.rowCount) {
      const fresh = inserted.rows[0].fresh === true;
      await db.query(
        "UPDATE amp_ad_click_journeys SET account_id=$2 WHERE id=$1 AND account_id IS NULL",
        [pending.acquisition_journey_id, `amp|${userId}`],
      );
      if (fresh && intent.analytics && !advertisingOptOut(headers))
        await db.query(
          `INSERT INTO amp_ga_signup_exports(user_id,client_id,session_id,captured_at)
           SELECT user_id,$2,$3,$4 FROM amp_parent_followups
           WHERE user_id=$1 AND new_account ON CONFLICT DO NOTHING`,
          [
            userId,
            intent.analytics.clientId,
            intent.analytics.sessionId,
            pending.created_at,
          ],
        );
      const agent = signupUserAgent.safeParse(headers["user-agent"]);
      if (fresh && !advertisingOptOut(headers) && agent.success)
        await db.query(
          `INSERT INTO amp_signup_browser_contexts(user_id,evidence_id,user_agent)
          SELECT p.user_id,c.id,$2 FROM amp_parent_followups p
          JOIN LATERAL (SELECT id FROM amp_ad_click_evidence WHERE journey_id=p.acquisition_journey_id AND provider='meta'
            ORDER BY first_observed_at DESC,sequence DESC LIMIT 1) c ON true
          WHERE p.user_id=$1 AND p.new_account ON CONFLICT DO NOTHING`,
          [userId, agent.data],
        );
      // No mail is queued here: the follow-up job's planner queues the
      // welcome when the account is ready (planner.ts).
    } else if (
      intent.newsletter &&
      intent.notice === explicitNewsletterNotice
    ) {
      // A fresh checkbox opt-in changes the subscription, never restarts the
      // trial sequence. The default opt-in never overrides an unsubscribe.
      await db.query(
        "UPDATE amp_parent_followups SET newsletter=true,unsubscribed_at=NULL WHERE user_id=$1",
        [userId],
      );
    }
    if (advertisingOptOut(headers))
      await db.query(
        `INSERT INTO amp_ad_collection_withdrawals(account_id,provider)
        SELECT $1,unnest(ARRAY['google','meta','openai']) ON CONFLICT DO NOTHING`,
        [`amp|${userId}`],
      );
    const withdrawals = await db.query(
      "SELECT provider FROM amp_ad_collection_withdrawals WHERE account_id=$1",
      [`amp|${userId}`],
    );
    for (const row of withdrawals.rows)
      await eraseAccountAdClicks(db, `amp|${userId}`, row.provider);
    // The program the sign-up arrived with, kept for the account
    // (account/program.ts): it fills only an empty row.
    await rememberArrivalProgram(db, `amp|${userId}`, intent.program);
    // A sign-in never restarts the sequence or overrides an unsubscribe.
    await db.query(
      "UPDATE amp_parent_signup_intents SET used_by=$2,context=context-'analytics' WHERE token_hash=$1",
      [hash(token), userId],
    );
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
/** Whether this account's sign-up came from the children's games: joining the
 * study right after it binds no ad click either (research/join-routes.ts).
 * Known for as long as the sign-up's own record is kept. */
export async function signedUpFromGames(
  pool: Pick<Pool, "query">,
  accountId: string,
) {
  if (!accountId.startsWith("amp|")) return false;
  const { rowCount } = await pool.query(
    "SELECT 1 FROM amp_parent_signup_intents WHERE used_by=$1 AND context->>'fromGames'='true' LIMIT 1",
    [accountId.slice(4)],
  );
  return !!rowCount;
}
export async function unsubscribe(pool: Pool, token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return;
  await pool.query(
    `WITH stopped AS (UPDATE amp_parent_followups SET unsubscribed_at=COALESCE(unsubscribed_at,now()),newsletter=false WHERE unsubscribe_token=$1 RETURNING user_id)
    UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason='unsubscribed',lease_until=NULL
    WHERE user_id IN (SELECT user_id FROM stopped) AND accepted_at IS NULL AND stopped_at IS NULL
      -- Not the two notices about a study place's standing: they are about
      -- the account's access, not optional mail (study-place/mail.ts).
      AND stage NOT LIKE 'study-place-notice-%' AND stage NOT LIKE 'study-place-lapsed-%'`,
    [token],
  );
}

/** Verification is an observed identity event, never a practice or paid event. */
export async function markSignupVerified(pool: Pool, userId: string) {
  await pool.query(
    `UPDATE amp_parent_followups p SET verified_at=COALESCE(p.verified_at,now())
    FROM amp_auth_users u WHERE p.user_id=$1 AND u.id=p.user_id AND u."emailVerified" AND u.email=p.email`,
    [userId],
  );
}
