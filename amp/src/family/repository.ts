import { renewsSql } from "../billing/stripe/renewal.js";
import { isStudyAccessEnd } from "../access-grants/contracts.js";
import {
  purchaseMeasurementView,
  revokeAdvertisingPermission,
} from "../advertising/permission.js";
import { accessGrantsFor, grantInForce } from "../account/adult-access.js";
import { profilesCovered } from "../account/practice-profiles.js";
import {
  ensureFamilyClass,
  practiceHere,
  syncFamilyGrade,
} from "./family-class.js";
import { cancelPendingConsent } from "../parent-consent/lifecycle.js";
import {
  learningConsentActive,
  namingConsentActive,
} from "../server/account-access.js";
import { freeAllowance } from "../learning/free-allowance.js";
import { adultStartOrDefault } from "../learning/starting-point.js";
import {
  goesByNumber,
  numberedName,
  PARENT_ENTRY,
} from "../learning/nickname.js";
import { allocateLabel } from "../server/learner-label.js";
import { pastCoppaAge } from "../privacy/coppa-age.js";
import { removableChildren } from "./setup-child.js";
import {
  keepPlaceDeletion,
  keepPlacePractice,
} from "../research/place-practice.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  FamilyError,
  retentionNotice,
  type FamilySummary,
  type DeletionReceipt,
} from "./contracts.js";
const iso = (value: Date | null): string | null => value?.toISOString() ?? null;
export class FamilyRepository {
  constructor(
    readonly pool: Pool,
    readonly development = false,
  ) {}
  private async ownedTrialsAvailable(client: PoolClient): Promise<boolean> {
    return !!(
      await client.query(`SELECT 1 FROM information_schema.columns
      WHERE table_schema=current_schema() AND table_name='amp_trials' AND column_name='owner_account_id'`)
    ).rowCount;
  }
  async transaction<T>(
    accountId: string,
    action: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout='5s'");
      await client.query("SET LOCAL statement_timeout='30s'");
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        [accountId],
      );
      const result = await action(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  /** A consistent snapshot without mutation locks or write permission. */
  async read<T>(action: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await client.query("SET LOCAL statement_timeout='30s'");
      const result = await action(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async audit(
    client: PoolClient,
    accountId: string,
    action: string,
    learnerId: string | null,
    count = 0,
  ): Promise<string> {
    const id = randomUUID();
    await client.query(
      "INSERT INTO amp_privacy_events(id,account_id,action,learner_id,affected_learners) VALUES($1,$2,$3,$4,$5)",
      [id, accountId, action, learnerId, count],
    );
    return id;
  }
  private async stripeTable(client: PoolClient): Promise<boolean> {
    return !!(
      await client.query(
        "SELECT to_regclass('amp_stripe_checkouts') AS relation",
      )
    ).rows[0].relation;
  }
  async summary(accountId: string): Promise<FamilySummary> {
    return this.read(async (client) => {
      const consent = (
        await client.query(
          "SELECT policy_version,recorded_at,withdrawn_at FROM amp_parent_consents WHERE account_id=$1",
          [accountId],
        )
      ).rows[0];
      const learners = (
        await client.query(
          "SELECT l.id,l.name,l.birth_year,l.starting_band,l.sat_math_focus,l.deleted_at,l.name_pending,l.identity_scope,l.label_number,l.free_online_used,l.free_workbooks_used,COALESCE(to_jsonb(l)->'adult'='true'::jsonb,false) AS adult,COALESCE((to_jsonb(l)->>'simulation')::boolean,false) AS simulation FROM amp_learners l WHERE l.account_id=$1 AND NOT (COALESCE((to_jsonb(l)->>'simulation')::boolean,false) AND l.deleted_at IS NOT NULL) ORDER BY l.created_at,l.id",
          [accountId],
        )
      ).rows;
      const access = await accessGrantsFor(
        client,
        learners.map((row) => row.id),
      );
      const grants = access.grants;
      for (const row of learners)
        row.has_access = grants.some(
          (g) => g.learner_id === row.id && grantInForce(g, access.now),
        );
      if (learners.some((row) => row.simulation)) {
        const covered = await profilesCovered(client, accountId);
        for (const row of learners)
          if (row.simulation) row.has_access = covered;
      }
      // Children a setup can still take back out (nothing yet in their name).
      const removable = await removableChildren(client, accountId);
      const linked = (await this.stripeTable(client))
        ? (
            await client.query(
              "SELECT DISTINCT learner_id FROM amp_stripe_checkouts WHERE account_id=$1 AND NOT closed",
              [accountId],
            )
          ).rows.map((row) => row.learner_id as string)
        : [];
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_purchase_consents') AS relation",
          )
        ).rows[0]?.relation
      ) {
        const assigned = await client.query(
          "SELECT assigned_learner_id FROM amp_stripe_checkouts WHERE account_id=$1 AND NOT closed AND assigned_learner_id IS NOT NULL",
          [accountId],
        );
        linked.push(
          ...assigned.rows.map((row) => row.assigned_learner_id as string),
        );
      }
      // Whether each card plan renews, for the date beside it. Read through
      // to_jsonb, as in billing, for a schema from before purchase assignment.
      const cardRenews = new Map<string, boolean>();
      if (
        linked.length &&
        (
          await client.query(
            "SELECT to_regclass('amp_stripe_subscription_events') AS relation",
          )
        ).rows[0]?.relation
      ) {
        const plans = await client.query<{ learner: string; renews: boolean }>(
          `SELECT COALESCE(c.learner_id,to_jsonb(c)->>'assigned_learner_id') AS learner,
             ${renewsSql("c")} AS renews
           FROM amp_stripe_checkouts c
           WHERE c.account_id=$1 AND NOT c.closed AND c.subscription_id IS NOT NULL`,
          [accountId],
        );
        for (const plan of plans.rows)
          if (plan.learner) cardRenews.set(plan.learner, plan.renews);
      }
      const effectiveConsent = await learningConsentActive(
        client,
        accountId,
        this.development,
        undefined,
        false,
      );
      const permitted = new Set<string>();
      for (const row of learners) {
        if (
          !row.deleted_at &&
          (row.adult ||
            effectiveConsent ||
            pastCoppaAge(row.birth_year) ||
            (row.name_pending &&
              (await learningConsentActive(
                client,
                accountId,
                this.development,
                row.id,
                false,
              ))))
        )
          permitted.add(row.id);
      }
      return {
        purchaseMeasurement: await purchaseMeasurementView(
          client,
          accountId,
          "google",
          false,
        ),
        metaPurchaseMeasurement: await purchaseMeasurementView(
          client,
          accountId,
          "meta",
          false,
        ),
        openaiPurchaseMeasurement: await purchaseMeasurementView(
          client,
          accountId,
          "openai",
          false,
        ),
        consent: {
          status: consent
            ? consent.withdrawn_at
              ? "withdrawn"
              : effectiveConsent
                ? "active"
                : "not-recorded"
            : this.development
              ? "development"
              : "not-recorded",
          policyVersion: consent?.policy_version ?? null,
          recordedAt: iso(consent?.recorded_at ?? null),
          withdrawnAt: iso(consent?.withdrawn_at ?? null),
        },
        learners: learners.map((row) => ({
          id: row.id,
          name: row.name,
          birthYear: row.birth_year ?? null,
          namePending: row.name_pending,
          ...(goesByNumber(row) ? { defaultName: true as const } : {}),
          ...(removable.has(row.id) ? { removable: true as const } : {}),
          freeAllowance: freeAllowance(
            row.free_online_used,
            row.free_workbooks_used,
          ),
          hasAccess: row.has_access,
          learningAllowed: permitted.has(row.id),
          satMathFocus: row.sat_math_focus,
          deletedAt: iso(row.deleted_at),
          stripeLinked: linked.includes(row.id),
          ...(cardRenews.has(row.id)
            ? { cardRenews: cardRenews.get(row.id)! }
            : {}),
          // An adult, or a learner 13 or older, learns on the account's own
          // terms; a child under 13 on the restricted basis or consent.
          canPractice:
            !row.deleted_at &&
            permitted.has(row.id) &&
            (this.development || row.has_access || row.free_online_used < 100),
          ...(row.adult ? { adult: true as const } : {}),
          // Where the adult's own practice starts: theirs to correct.
          ...(row.adult && !row.simulation
            ? {
                start: adultStartOrDefault(row.starting_band),
              }
            : {}),
          ...(row.simulation ? { simulation: true as const } : {}),
          access: grants
            .filter((g) => g.learner_id === row.id)
            .map((g) => ({
              channel: g.channel,
              status: g.status,
              startsAt: iso(g.starts_at)!,
              endsAt: iso(g.ends_at)!,
              // No term to show (docs/research-join.md).
              ...(isStudyAccessEnd(g.ends_at) ? { study: true as const } : {}),
            })),
        })),
        retained: retentionNotice,
      };
    });
  }
  /** "Let Maya practice here": a shared-mode student session for one child,
   * when that child can practice now. */
  async practiceHere(
    accountId: string,
    learnerId: string,
    startedBy = accountId,
  ) {
    return this.transaction(accountId, async (client) => {
      const canPractice =
        (await learningConsentActive(
          client,
          accountId,
          this.development,
          learnerId,
        )) &&
        (this.development ||
          !!(
            await client.query(
              `SELECT 1 FROM amp_learners l WHERE l.id=$1 AND l.account_id=$2 AND l.deleted_at IS NULL AND NOT l.adult
               AND (l.free_online_used<100 OR EXISTS(SELECT 1 FROM amp_grants g WHERE g.learner_id=l.id
                 AND g.status='active' AND g.starts_at<=now() AND g.ends_at>now()))`,
              [learnerId, accountId],
            )
          ).rowCount);
      return practiceHere(
        client,
        this.pool,
        accountId,
        learnerId,
        canPractice,
        startedBy,
      );
    });
  }
  async rename(
    accountId: string,
    learnerId: string,
    /** Absent: back to their number ("Child 2"). */
    name: string | undefined,
  ): Promise<void> {
    await this.transaction(accountId, async (client) => {
      const learner = (
        await client.query<{
          name_pending: boolean;
          adult: boolean;
          identity_scope: string | null;
          label_number: number | null;
        }>(
          "SELECT name_pending,adult,identity_scope,label_number FROM amp_learners WHERE id=$1 AND account_id=$2 AND deleted_at IS NULL FOR UPDATE",
          [learnerId, accountId],
        )
      ).rows[0];
      if (!learner) throw new FamilyError(404, "learner_not_found");
      // The parent names their own child, with or without verified consent
      // (docs/parent-consent.md#childrens-names); the basis is recorded.
      // Blank returns a child to their number in the family ("Child 2").
      let label: { number: number; scope: string; name: string } | null = null;
      if (name === undefined) {
        if (learner.adult) throw new FamilyError(400, "name_required");
        label =
          learner.label_number !== null &&
          learner.identity_scope === `family:${accountId}`
            ? {
                number: learner.label_number,
                scope: learner.identity_scope,
                name: numberedName(
                  learner.identity_scope,
                  learner.label_number,
                ),
              }
            : await allocateLabel(client, `family:${accountId}`);
      }
      // A name entered with verified consent leaves the restricted basis, as
      // it always has. A parent may correct a name after withdrawal without
      // resuming collection.
      const consented =
        learner.name_pending &&
        (await namingConsentActive(
          client,
          accountId,
          this.development,
          learnerId,
        ));
      const result = await client.query(
        `UPDATE amp_learners SET name=$3,
           name_pending=name_pending AND NOT $4::boolean,
           label_number=COALESCE($5,label_number),identity_scope=COALESCE($6,identity_scope),
           name_basis=$7,name_basis_version=$8,name_basis_at=CASE WHEN $7::text IS NULL THEN NULL ELSE now() END
         WHERE id=$1 AND account_id=$2 AND deleted_at IS NULL RETURNING id`,
        [
          learnerId,
          accountId,
          name ?? label!.name,
          consented && name !== undefined,
          label?.number ?? null,
          label?.scope ?? null,
          name === undefined ? null : PARENT_ENTRY.method,
          name === undefined ? null : PARENT_ENTRY.version,
        ],
      );
      if (!result.rowCount) throw new FamilyError(404, "learner_not_found");
      // Names follow by trigger (0098); maintain the family's year and roster
      // on this explicit parent write as well.
      await ensureFamilyClass(client, this.pool, accountId, {
        converting: true,
      });
      await this.audit(client, accountId, "learner.renamed", learnerId, 1);
    });
  }
  /**
   * Corrects a child's birth year (docs/families.md). The year sets where
   * practice starts (`initialLevel`) and the grade every family class shows
   * for them, so the roster follows here. Their answers, evidence and
   * workbooks are untouched: the level is read again from the same answers
   * with the new start. An adult's own learner has no birth year.
   */
  async setBirthYear(
    accountId: string,
    learnerId: string,
    birthYear: number,
  ): Promise<{ birthYear: number }> {
    return this.transaction(accountId, async (client) => {
      const learner = (
        await client.query<{ adult: boolean; birth_year: number | null }>(
          "SELECT adult,birth_year FROM amp_learners WHERE id=$1 AND account_id=$2 AND deleted_at IS NULL FOR UPDATE",
          [learnerId, accountId],
        )
      ).rows[0];
      if (!learner) throw new FamilyError(404, "learner_not_found");
      if (learner.adult) throw new FamilyError(409, "adult_has_no_birth_year");
      await ensureFamilyClass(client, this.pool, accountId, {
        converting: true,
      });
      if (learner.birth_year === birthYear) return { birthYear };
      await client.query("UPDATE amp_learners SET birth_year=$2 WHERE id=$1", [
        learnerId,
        birthYear,
      ]);
      await syncFamilyGrade(client, learnerId);
      await this.audit(
        client,
        accountId,
        "learner.birth-year-changed",
        learnerId,
        1,
      );
      return { birthYear };
    });
  }
  private async withdrawInside(
    client: PoolClient,
    accountId: string,
  ): Promise<void> {
    await client.query(
      `INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference,withdrawn_at)
      VALUES($1,'withdrawn-without-record','parent-withdrawal','self-service',now()) ON CONFLICT(account_id) DO UPDATE SET withdrawn_at=COALESCE(amp_parent_consents.withdrawn_at,now())`,
      [accountId],
    );
    await cancelPendingConsent(client, accountId);
    await revokeAdvertisingPermission(client, accountId);
  }
  async withdraw(accountId: string): Promise<void> {
    await this.transaction(accountId, async (client) => {
      await this.withdrawInside(client, accountId);
      await this.audit(client, accountId, "consent.withdrawn", null);
    });
  }
  async deleteLearning(
    accountId: string,
    learnerId?: string,
  ): Promise<DeletionReceipt> {
    return this.transaction(accountId, (client) =>
      this.deleteLearningInside(client, accountId, learnerId),
    );
  }
  /** Caller holds the account transaction lock. Retention uses the same path. */
  async deleteLearningInside(
    client: PoolClient,
    accountId: string,
    learnerId?: string,
    action?: "learner.retention-deleted",
  ): Promise<DeletionReceipt> {
    // Events have no learner identifier; erase the account's diagnostic history
    // on either whole-family or individual learning-data deletion.
    if (
      (
        await client.query(
          "SELECT to_regclass('amp_visitor_journeys') AS relation",
        )
      ).rows[0]?.relation
    ) {
      await client.query(
        "INSERT INTO amp_journey_generations(account_id,generation) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET generation=EXCLUDED.generation",
        [accountId, randomUUID()],
      );
      await client.query(
        "DELETE FROM amp_visitor_journeys WHERE account_id=$1",
        [accountId],
      );
    }
    // Activation milestones are account-linked measurement with no learner
    // in them: the whole family's learning data takes them; one learner's
    // leaves the account's first run as it was.
    if (
      !learnerId &&
      (
        await client.query(
          "SELECT to_regclass('amp_activation_milestones') AS relation",
        )
      ).rows[0]?.relation
    )
      await client.query(
        "DELETE FROM amp_activation_milestones WHERE account_id=$1",
        [accountId],
      );
    if (!learnerId && (await this.ownedTrialsAvailable(client)))
      await client.query(
        `DELETE FROM amp_learners l USING amp_trials t
       WHERE l.id=t.learner_id AND l.account_id='trial:'||t.id
       AND t.owner_account_id=$1 AND t.adopted_at IS NULL`,
        [accountId],
      );
    const rows = (
      await client.query(
        "SELECT id,deleted_at FROM amp_learners WHERE account_id=$1 AND ($2::text IS NULL OR id=$2) ORDER BY id FOR UPDATE",
        [accountId, learnerId ?? null],
      )
    ).rows;
    if (learnerId && !rows.length)
      throw new FamilyError(404, "learner_not_found");
    if (
      (await client.query("SELECT to_regclass('amp_ai_usage') AS relation"))
        .rows[0]?.relation
    )
      await client.query("DELETE FROM amp_ai_usage WHERE owner=ANY($1)", [
        rows.map((row) => row.id),
      ]);
    await revokeAdvertisingPermission(client, accountId);
    const invoiceIntents = !!(
      await client.query(
        "SELECT to_regclass('amp_funding_invoice_intents') AS relation",
      )
    ).rows[0]?.relation;
    if (
      invoiceIntents &&
      (
        await client.query(
          "SELECT to_regclass('amp_funding_invoice_outbox') AS relation",
        )
      ).rows[0]?.relation
    ) {
      await client.query(
        `DELETE FROM amp_funding_invoice_outbox o USING amp_funding_invoice_intents i
         WHERE o.invoice_id=i.id AND (
           (i.claimed_account_id=$1 AND ($2::text IS NULL OR EXISTS (
             SELECT 1 FROM amp_funding_requests r WHERE r.id=i.claimed_request_id AND r.learner_id=$2)))
           OR ($2::text IS NULL AND i.claimed_account_id IS NULL AND EXISTS (
             SELECT 1 FROM amp_auth_users u WHERE 'amp|' || u.id=$1 AND u."emailVerified" AND lower(trim(u.email))=i.parent_email)))`,
        [accountId, learnerId ?? null],
      );
      // Remove the reservation before cascading learner/grant deletions. Its
      // trigger revokes access even when a payment receipt retains the invoice.
      await client.query(
        `DELETE FROM amp_access_gifts g USING amp_funding_invoice_intents i
         WHERE g.funding_invoice_id=i.id AND (
           (i.claimed_account_id=$1 AND ($2::text IS NULL OR EXISTS (
             SELECT 1 FROM amp_funding_requests r WHERE r.id=i.claimed_request_id AND r.learner_id=$2)))
           OR ($2::text IS NULL AND i.claimed_account_id IS NULL AND EXISTS (
             SELECT 1 FROM amp_auth_users u WHERE 'amp|' || u.id=$1 AND u."emailVerified" AND lower(trim(u.email))=i.parent_email)))`,
        [accountId, learnerId ?? null],
      );
    }
    if (!learnerId && invoiceIntents)
      await client.query(
        `DELETE FROM amp_funding_invoice_intents i WHERE i.received_payment_at IS NULL AND (i.claimed_account_id=$1 OR (i.claimed_account_id IS NULL AND EXISTS (SELECT 1 FROM amp_auth_users u WHERE 'amp|' || u.id=$1 AND u."emailVerified" AND lower(trim(u.email))=i.parent_email)))`,
        [accountId],
      );
    const stripe = await this.stripeTable(client);
    const funding = !!(
      await client.query(
        "SELECT to_regclass('amp_funding_requests') AS relation",
      )
    ).rows[0]?.relation;
    const offline = !!(
      await client.query("SELECT to_regclass('amp_offline_packs') AS relation")
    ).rows[0]?.relation;
    const purchases = !!(
      await client.query(
        "SELECT to_regclass('amp_purchase_consents') AS relation",
      )
    ).rows[0]?.relation;
    const practice = !!(
      await client.query(
        "SELECT to_regclass('amp_practice_settings') AS relation",
      )
    ).rows[0]?.relation;
    const flags = !!(
      await client.query("SELECT to_regclass('amp_problem_flags') AS relation")
    ).rows[0]?.relation;
    const filmFlags = !!(
      await client.query("SELECT to_regclass('amp_film_flags') AS relation")
    ).rows[0]?.relation;
    const workbooks = !!(
      await client.query("SELECT to_regclass('amp_workbooks') AS relation")
    ).rows[0]?.relation;
    // Unnamed-learner columns (migration 0101). Fixtures that build an older
    // schema delete learners too.
    const unnamedColumns = !!(
      await client.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='amp_learners' AND column_name='name_pending'",
      )
    ).rowCount;
    // Number labels and the name's basis (migration 0109).
    const labelColumns = !!(
      await client.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='amp_learners' AND column_name='label_number'",
      )
    ).rowCount;
    const roster = !!(
      await client.query("SELECT to_regclass('amp_people') AS relation")
    ).rows[0]?.relation;
    // Help events and their day rollup (migration 0111).
    const help = !!(
      await client.query("SELECT to_regclass('amp_help_events') AS relation")
    ).rows[0]?.relation;
    // Practice rollups by day and week. A deleted learner's go by cascade; a
    // retained billing reference keeps none of them either.
    const rollups: string[] = [];
    for (const table of [
      "amp_active_days",
      "amp_adult_activity",
      "amp_adult_checkins",
      "amp_class_session_students",
      "amp_learner_activity",
      "amp_learner_weeks",
      "amp_level_days",
      "amp_skill_days",
      // Rewards (docs/rewards.md), children before the ledger they name.
      "amp_reward_equipped",
      "amp_reward_inventory",
      "amp_game_purchases",
      "amp_game_saves",
      "amp_game_sessions",
      "amp_market_visits",
      "amp_reward_sessions",
      "amp_reward_ledger",
      "amp_reward_policy_assignments",
    ])
      if (
        (await client.query("SELECT to_regclass($1) AS relation", [table]))
          .rows[0]?.relation
      )
        rollups.push(table);
    // A game an adult left this child off (migration 0195) names their
    // roster person, who can outlive the learner.
    const gameChoices = !!(
      await client.query(
        "SELECT to_regclass('amp_reward_game_choices') AS relation",
      )
    ).rows[0]?.relation;
    let retained = 0,
      linked =
        !learnerId && stripe
          ? !!(
              await client.query(
                "SELECT 1 FROM amp_stripe_checkouts WHERE account_id=$1 AND NOT closed LIMIT 1",
                [accountId],
              )
            ).rowCount
          : false,
      deleted = 0;
    for (const row of rows) {
      // The place rule counts this learner's answers, and they are about to
      // go: only the time of the newest is kept, for a study account it
      // kept a place for (research/place-practice.ts).
      await keepPlacePractice(client, accountId, row.id);
      const subscription = stripe
        ? await client.query(
            "SELECT 1 FROM amp_stripe_checkouts WHERE learner_id=$1 AND account_id=$2 LIMIT 1",
            [row.id, accountId],
          )
        : { rowCount: 0 };
      const financial = await client.query(
        `SELECT 1 FROM amp_grants WHERE learner_id=$1 AND channel<>'pilot'
          UNION ALL SELECT 1 FROM amp_commerce_orders WHERE learner_id=$1
          ${invoiceIntents ? "UNION ALL SELECT 1 FROM amp_funding_invoice_intents i JOIN amp_funding_requests r ON r.id=i.claimed_request_id WHERE r.learner_id=$1 AND i.received_payment_at IS NOT NULL" : ""}
          LIMIT 1`,
        [row.id],
      );
      const assigned = purchases
        ? await client.query(
            "SELECT closed FROM amp_stripe_checkouts WHERE assigned_learner_id=$1 AND account_id=$2",
            [row.id, accountId],
          )
        : { rows: [] };
      const preserve =
        !!subscription.rowCount ||
        !!financial.rowCount ||
        assigned.rows.length > 0;
      linked ||= assigned.rows.some((r) => !r.closed);
      if (stripe) {
        const open = await client.query(
          "SELECT 1 FROM amp_stripe_checkouts WHERE learner_id=$1 AND account_id=$2 AND NOT closed LIMIT 1",
          [row.id, accountId],
        );
        linked ||= !!open.rowCount;
      }
      if (funding)
        await client.query(
          invoiceIntents
            ? "DELETE FROM amp_funding_requests WHERE learner_id=$1 AND account_id=$2 AND order_id IS NULL AND NOT EXISTS (SELECT 1 FROM amp_funding_invoice_intents i WHERE i.claimed_request_id=amp_funding_requests.id AND i.received_payment_at IS NOT NULL)"
            : "DELETE FROM amp_funding_requests WHERE learner_id=$1 AND account_id=$2 AND order_id IS NULL",
          [row.id, accountId],
        );
      if (offline)
        await client.query(
          "DELETE FROM amp_offline_packs WHERE learner_id=$1",
          [row.id],
        );
      if (!row.deleted_at) deleted++;
      if (practice) {
        await client.query(
          "DELETE FROM amp_practice_changes WHERE learner_id=$1",
          [row.id],
        );
        await client.query(
          "DELETE FROM amp_practice_settings WHERE learner_id=$1",
          [row.id],
        );
      }
      await client.query("DELETE FROM amp_skill_evidence WHERE learner_id=$1", [
        row.id,
      ]);
      await client.query(
        "DELETE FROM amp_frontier_states WHERE learner_id=$1",
        [row.id],
      );
      // Workbooks name the learner's problems; a retained billing tombstone
      // keeps none of them.
      if (workbooks)
        await client.query("DELETE FROM amp_workbooks WHERE learner_id=$1", [
          row.id,
        ]);
      await client.query("DELETE FROM amp_instances WHERE learner_id=$1", [
        row.id,
      ]);
      // Help names the problems and lessons opened; a retained tombstone
      // keeps none of it.
      if (help) {
        await client.query("DELETE FROM amp_help_events WHERE learner_id=$1", [
          row.id,
        ]);
        await client.query("DELETE FROM amp_help_days WHERE learner_id=$1", [
          row.id,
        ]);
      }
      for (const table of rollups)
        await client.query(`DELETE FROM ${table} WHERE learner_id=$1`, [
          row.id,
        ]);
      if (gameChoices)
        await client.query(
          "DELETE FROM amp_reward_game_choices WHERE person_id IN (SELECT id FROM amp_people WHERE learner_id=$1)",
          [row.id],
        );
      // Reports outlive the learner only as notes-free reports on content.
      if (flags)
        await client.query(
          "UPDATE amp_problem_flags SET learner_id=NULL,note=NULL WHERE learner_id=$1",
          [row.id],
        );
      if (filmFlags)
        await client.query(
          "UPDATE amp_film_flags SET learner_id=NULL,note=NULL WHERE learner_id=$1",
          [row.id],
        );
      if (preserve) {
        // The family's roster lets go of the learner, and the schools
        // trigger scrubs the child's name from it, as a deleted learner does.
        if (roster)
          await client.query(
            "UPDATE amp_people SET learner_id=NULL WHERE learner_id=$1",
            [row.id],
          );
        await client.query(
          `UPDATE amp_learners SET name='Deleted learner',${unnamedColumns ? "name_pending=false,picture_identity=NULL,picture_number=NULL,identity_scope=NULL," : ""}${labelColumns ? "label_number=NULL,name_basis=NULL,name_basis_version=NULL,name_basis_at=NULL," : ""}birth_year=NULL,starting_band=NULL,starting_policy=NULL,starting_excluded_strands=NULL,deleted_at=COALESCE(deleted_at,now()),created_at=CASE WHEN deleted_at IS NULL THEN now() ELSE created_at END WHERE id=$1`,
          [row.id],
        );
        retained++;
      } else
        await client.query("DELETE FROM amp_learners WHERE id=$1", [row.id]);
    }
    if (!learnerId) {
      await this.withdrawInside(client, accountId);
      // All of the family's learning data: no answer's time stays either.
      await keepPlaceDeletion(client, accountId);
    }
    const requestId = await this.audit(
      client,
      accountId,
      action ??
        (learnerId ? "learner.learning-deleted" : "account.learning-deleted"),
      learnerId ?? null,
      deleted,
    );
    return {
      requestId,
      deletedLearners: deleted,
      retainedBillingReferences: retained,
      billingManagementRequired: linked,
      consentWithdrawn: !learnerId,
    };
  }
  async issueExportTicket(accountId: string): Promise<string> {
    const ticket = randomBytes(32).toString("base64url");
    await this.pool.query(
      "INSERT INTO amp_export_tickets(digest,account_id) VALUES($1,$2)",
      [createHash("sha256").update(ticket).digest("hex"), accountId],
    );
    return ticket;
  }
  async revokeExportTicket(ticket: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(ticket)) return;
    await this.pool.query("DELETE FROM amp_export_tickets WHERE digest=$1", [
      createHash("sha256").update(ticket).digest("hex"),
    ]);
  }
  async consumeExportTicket(ticket: string): Promise<string> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(ticket))
      throw new FamilyError(401, "export_ticket_invalid");
    const result = await this.pool.query(
      "DELETE FROM amp_export_tickets WHERE digest=$1 AND expires_at>now() RETURNING account_id",
      [createHash("sha256").update(ticket).digest("hex")],
    );
    if (!result.rowCount) throw new FamilyError(401, "export_ticket_expired");
    return result.rows[0].account_id;
  }
  /** Streaming snapshot: each fetch is bounded; no complete history is loaded into JS. */
  async *export(
    accountId: string,
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    const client = await this.pool.connect();
    let began = false;
    try {
      await this.audit(client, accountId, "export.started", null);
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      began = true;
      await client.query("SET LOCAL statement_timeout='15s'");
      await client.query("SET LOCAL idle_in_transaction_session_timeout='30s'");
      yield JSON.stringify({
        type: "manifest",
        version: 1,
        exportedAt: new Date().toISOString(),
        format: "NDJSON",
        retained: retentionNotice,
      }) + "\n";
      const datasets: [string, string][] = [
        [
          "consent",
          "SELECT jsonb_build_object('policyVersion',policy_version,'recordedAt',recorded_at,'withdrawnAt',withdrawn_at) AS value FROM amp_parent_consents WHERE account_id=$1",
        ],
        [
          "learner",
          "SELECT to_jsonb(l) - 'account_id' AS value FROM amp_learners l WHERE (account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY id",
        ],
        [
          "problem",
          "SELECT to_jsonb(i) AS value FROM amp_instances i JOIN amp_learners l ON l.id=i.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY i.id",
        ],
        [
          "attempt",
          "SELECT to_jsonb(a) AS value FROM amp_attempts a JOIN amp_learners l ON l.id=a.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY a.id",
        ],
        [
          "derived-skill-evidence",
          "SELECT jsonb_build_object('learnerId',e.learner_id,'evidence',e.state) AS value FROM amp_skill_evidence e JOIN amp_learners l ON l.id=e.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY e.learner_id,e.skill_id",
        ],
        [
          "derived-level-estimate",
          "SELECT jsonb_build_object('learnerId',s.learner_id,'updatedAt',s.updated_at,'state',s.state) AS value FROM amp_frontier_states s JOIN amp_learners l ON l.id=s.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY s.learner_id",
        ],
        [
          "license",
          "SELECT l.id AS learner_id FROM amp_learners l WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY l.id",
        ],
        [
          "order",
          "SELECT order_state AS value FROM amp_commerce_orders WHERE account_id=$1 ORDER BY id",
        ],
        [
          "commerce-event",
          "SELECT e.payload AS value FROM amp_commerce_events e JOIN amp_commerce_orders o ON o.id=e.order_id WHERE o.account_id=$1 ORDER BY e.order_id,e.sequence",
        ],
        [
          "privacy-event",
          "SELECT to_jsonb(p) - 'account_id' AS value FROM amp_privacy_events p WHERE account_id=$1 ORDER BY occurred_at,id",
        ],
      ];
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_account_profiles') AS relation",
          )
        ).rows[0]?.relation
      ) {
        datasets.push([
          "account-profile",
          "SELECT to_jsonb(p) - 'account_id' AS value FROM amp_account_profiles p WHERE account_id=$1",
        ]);
        datasets.push([
          "funded-program",
          "SELECT jsonb_build_object('program',program,'source',source,'updatedAt',updated_at) AS value FROM amp_account_programs WHERE account_id=$1",
        ]);
        datasets.push([
          "family-identity",
          "SELECT jsonb_build_object('familyId',id,'displayName',display_name) AS value FROM amp_family_spaces WHERE account_id=$1",
        ]);
      }
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_practice_settings') AS relation",
          )
        ).rows[0]?.relation
      ) {
        for (const [type, table, order] of [
          ["practice-settings", "amp_practice_settings", "p.learner_id"],
          [
            "practice-change",
            "amp_practice_changes",
            "p.learner_id,p.created_at,p.request_id",
          ],
        ])
          datasets.push([
            type!,
            `SELECT to_jsonb(p) AS value FROM ${table} p JOIN amp_learners l ON l.id=p.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY ${order}`,
          ]);
      }
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_help_events') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push(
          [
            "help-event",
            "SELECT jsonb_build_object('learnerId',h.learner_id,'at',h.at,'day',h.day,'kind',h.kind,'source',h.source,'skillId',h.skill_id,'ref',h.ref,'problemId',h.problem_id,'step',h.step) AS value FROM amp_help_events h JOIN amp_learners l ON l.id=h.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY h.learner_id,h.at",
          ],
          [
            "help-day",
            "SELECT jsonb_build_object('learnerId',h.learner_id,'day',h.day,'kind',h.kind,'skillId',h.skill_id,'opened',h.opened) AS value FROM amp_help_days h JOIN amp_learners l ON l.id=h.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY h.learner_id,h.day,h.kind,h.skill_id",
          ],
        );
      // The time bank: its ledger, items, sessions and the terms each row
      // was written under (migrations 0188, 0189), and what was bought in
      // a game and each game's save (0190).
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_reward_ledger') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push(
          [
            "reward-ledger",
            "SELECT to_jsonb(x) AS value FROM amp_reward_ledger x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.created_at,x.id",
          ],
          [
            "reward-item",
            "SELECT to_jsonb(x) AS value FROM amp_reward_inventory x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.acquired_at,x.item_id",
          ],
          [
            "reward-equipped",
            "SELECT to_jsonb(x) AS value FROM amp_reward_equipped x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.slot",
          ],
          [
            "market-visit",
            "SELECT to_jsonb(x) AS value FROM amp_market_visits x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.started_at,x.id",
          ],
          [
            "game-session",
            "SELECT to_jsonb(x) AS value FROM amp_game_sessions x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.started_at,x.id",
          ],
          [
            "reward-session",
            "SELECT to_jsonb(x) AS value FROM amp_reward_sessions x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.started_at,x.id",
          ],
          [
            "reward-terms",
            "SELECT to_jsonb(x) AS value FROM amp_reward_terms x WHERE x.id IN (SELECT r.terms_id FROM amp_reward_ledger r JOIN amp_learners l ON l.id=r.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) UNION SELECT s.terms_id FROM amp_reward_sessions s JOIN amp_learners l ON l.id=s.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1))) ORDER BY x.id",
          ],
          [
            "game-purchase",
            "SELECT to_jsonb(x) AS value FROM amp_game_purchases x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.acquired_at,x.game_id,x.sku",
          ],
          [
            "game-save",
            "SELECT to_jsonb(x) AS value FROM amp_game_saves x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.game_id",
          ],
          [
            "reward-policy",
            "SELECT to_jsonb(x) AS value FROM amp_reward_policy_assignments x JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,x.assigned_at,x.id",
          ],
        );
      // Which games their adults chose (migration 0195): the family's own
      // choices, and any of a child's classes that left them off one.
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_reward_game_choices') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "game-choice",
          "SELECT jsonb_build_object('classId',x.class_id,'gameId',x.game_id,'learnerId',l.id,'allowed',x.allowed,'updatedAt',x.updated_at) AS value FROM amp_reward_game_choices x LEFT JOIN amp_people p ON p.id=x.person_id LEFT JOIN amp_learners l ON l.id=p.learner_id WHERE (x.person_id IS NULL AND x.class_id IN (SELECT f.class_id FROM amp_families f WHERE f.account_id=$1)) OR l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1) ORDER BY x.game_id,l.id NULLS FIRST,x.class_id",
        ]);
      // The account's own rewards: its switch, limits and games (migration
      // 0203).
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_reward_own_settings') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "reward-own-settings",
          "SELECT to_jsonb(x) - 'account_id' AS value FROM amp_reward_own_settings x WHERE x.account_id=$1",
        ]);
      // When a parent or a teacher checked in on a child (migration 0145).
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_adult_checkins') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "adult-checkin",
          "SELECT jsonb_build_object('learnerId',c.learner_id,'at',c.at,'role',c.role,'kind',c.kind) AS value FROM amp_adult_checkins c JOIN amp_learners l ON l.id=c.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY c.learner_id,c.at",
        ]);
      // A child's rows in their class's stopped live sessions (migration 0149).
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_class_session_students') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "class-session",
          "SELECT jsonb_build_object('learnerId',x.learner_id,'sessionId',x.session_id,'startedAt',s.started_at,'endedAt',s.ended_at,'problems',x.problems,'correct',x.correct,'independent',x.independent,'assisted',x.assisted,'hints',x.hints,'lessons',x.lessons,'examples',x.examples,'videos',x.videos,'skills',x.skills,'skillId',x.skill_id,'level',x.level,'firstSeenAt',x.first_seen_at,'firstAnswerAt',x.first_answer_at,'lastAnswerAt',x.last_answer_at,'status',x.status) AS value FROM amp_class_session_students x JOIN amp_class_sessions s ON s.id=x.session_id JOIN amp_learners l ON l.id=x.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY x.learner_id,s.started_at,x.session_id",
        ]);
      if (
        (await client.query("SELECT to_regclass('amp_workbooks') AS relation"))
          .rows[0]?.relation
      )
        datasets.push([
          "workbook",
          "SELECT to_jsonb(w) AS value FROM amp_workbooks w JOIN amp_learners l ON l.id=w.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY w.learner_id,w.workbook_date,w.number,w.minutes",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_access_gifts') AS relation",
          )
        ).rows[0]?.relation
      ) {
        const authPresent = (
          await client.query("SELECT to_regclass('amp_auth_users') AS relation")
        ).rows[0]?.relation;
        const pending = authPresent
          ? ` OR (account_id IS NULL AND $1 LIKE 'amp|%' AND recipient_email IN
          (SELECT lower(btrim(email)) FROM amp_auth_users WHERE id=substring($1 from 5) AND "emailVerified"=true))`
          : "";
        datasets.push([
          "complimentary-access",
          "SELECT jsonb_build_object('id',id,'months',months,'issuedAt',issued_at,'claimBy',claim_by,'activatedAt',activated_at,'endsAt',ends_at,'learnerId',learner_id,'revokedAt',revoked_at) AS value FROM amp_access_gifts WHERE account_id=$1" +
            pending +
            " ORDER BY issued_at,id",
        ]);
      }
      // The study (migration 0177): the application and every data-sharing
      // choice, with the words' version and its times.
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_research_consents') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push(
          [
            "research-application",
            "SELECT jsonb_build_object('study',study,'role',role,'learners',learners,'bands',bands,'setting',setting,'place',place,'tests',tests,'source',source,'waitingSince',waiting_since,'createdAt',created_at,'updatedAt',updated_at) AS value FROM amp_research_applications WHERE account_id=$1 ORDER BY study",
          ],
          [
            "research-sharing",
            "SELECT jsonb_build_object('study',study,'version',version,'basis',basis,'role',role,'agreedAt',consented_at,'stoppedAt',withdrawn_at) AS value FROM amp_research_consents WHERE account_id=$1 ORDER BY consented_at,id",
          ],
        );
      // The place rule's record (migration 0212): each notice that the
      // study place would lapse, and what became of it.
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_study_place_notices') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "research-place-notices",
          "SELECT jsonb_build_object('study',study,'quietSince',quiet_since,'toldBy',channel,'timeZone',zone,'createdAt',created_at,'toldAt',noticed_at,'remindedAt',reminded_at,'lapsedAt',lapsed_at,'takenBackAt',restored_at,'closedAt',closed_at,'closedBecause',closed_reason) AS value FROM amp_study_place_notices WHERE account_id=$1 ORDER BY created_at,id",
        ]);
      // What is kept of practice whose learner was removed (migration
      // 0213): a time, and nothing else.
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_study_place_practice') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "research-place-practice",
          "SELECT jsonb_build_object('lastPracticeKeptAt',practiced_at) AS value FROM amp_study_place_practice WHERE account_id=$1",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_ad_collection_withdrawals') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "ad-collection-withdrawal",
          "SELECT jsonb_build_object('provider',provider,'collectionAllowed',false) AS value FROM amp_ad_collection_withdrawals WHERE account_id=$1 ORDER BY provider",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_advertising_permissions') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "purchase-measurement-permission",
          "SELECT to_jsonb(p) - 'account_id' - 'email_digest' AS value FROM amp_advertising_permissions p WHERE account_id=$1",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_ad_click_evidence') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "ad-acquisition",
          "SELECT jsonb_build_object('provider',c.provider,'identifiers',c.identifiers,'firstObservedAt',c.first_observed_at,'capturedAt',c.observed_at,'expiresAt',j.expires_at,'sourceUrl',c.source_url,'campaignLabels',c.campaign_labels) AS value FROM amp_ad_click_evidence c JOIN amp_ad_click_journeys j ON j.id=c.journey_id WHERE j.account_id=$1 ORDER BY c.observed_at,c.sequence",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_ga_signup_exports') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "signup-web-analytics",
          "SELECT to_jsonb(g)-'user_id' AS value FROM amp_ga_signup_exports g WHERE 'amp|'||user_id=$1",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_provider_signup_exports') AS relation",
          )
        ).rows[0]?.relation
      ) {
        datasets.push(
          [
            "signup-ad-measurement",
            "SELECT jsonb_build_object('provider',provider,'signupAt',occurred_at,'state',state,'attempts',attempts,'httpStatus',http_status,'stoppedReason',stopped_reason) AS value FROM amp_provider_signup_exports WHERE 'amp|'||user_id=$1 ORDER BY occurred_at,id",
          ],
          [
            "signup-browser-context",
            "SELECT jsonb_build_object('userAgent',user_agent,'expiresAt',expires_at) AS value FROM amp_signup_browser_contexts WHERE 'amp|'||user_id=$1",
          ],
        );
      }
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_google_milestone_exports') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "milestone-ad-measurement",
          "SELECT jsonb_build_object('provider','google','milestone',milestone,'occurredAt',payload->>'occurredAt','attempts',attempts,'processing',processing,'stoppedReason',stopped_reason) AS value FROM amp_google_milestone_exports WHERE 'amp|'||user_id=$1 ORDER BY created_at,id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_meta_advertising_permissions') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "meta-purchase-measurement-permission",
          "SELECT to_jsonb(p) - 'account_id' - 'email_digest' AS value FROM amp_meta_advertising_permissions p WHERE account_id=$1",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_openai_advertising_permissions') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "openai-purchase-measurement-permission",
          "SELECT to_jsonb(p) - 'account_id' - 'email_digest' AS value FROM amp_openai_advertising_permissions p WHERE account_id=$1",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_openai_purchase_queue') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "openai-purchase-measurement-delivery",
          "SELECT jsonb_build_object('provider','OpenAI','purchaseAt',occurred_at,'amountMinor',amount_minor,'currency','USD','state',state,'attempts',attempt_count,'lastHttpStatus',last_http_status,'updatedAt',updated_at) AS value FROM amp_openai_purchase_queue WHERE account_id=$1 ORDER BY occurred_at,event_id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_meta_purchase_contexts') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "meta-purchase-context",
          "SELECT jsonb_build_object('provider','Meta','purchaseAt',occurred_at,'observedAt',observed_at,'expiresAt',expires_at,'noticeVersion',permission_notice,'eventSourceUrl',event_source_url,'clientUserAgent',client_user_agent) AS value FROM amp_meta_purchase_contexts WHERE account_id=$1 ORDER BY occurred_at,payment_id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_google_purchase_queue') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "purchase-measurement-preparation",
          "SELECT jsonb_build_object('provider','Google','purchaseAt',occurred_at,'amountMinor',original_minor,'netMinor',net_minor,'currency',currency,'state',state,'holdReason',hold_reason,'cancellationReason',cancellation_reason,'noticeVersion',permission_notice,'permissionGrantedAt',permission_granted_at,'permissionExpiresAt',permission_expires_at,'createdAt',created_at,'updatedAt',updated_at) AS value FROM amp_google_purchase_queue WHERE account_id=$1 ORDER BY occurred_at,transaction_id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_google_delivery_attempts') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "purchase-measurement-delivery",
          "SELECT jsonb_build_object('provider','Google','purchaseAt',q.occurred_at,'kind',a.kind,'amountMinor',a.amount_minor,'currency',q.currency,'state',a.state,'processing',a.processing,'errorCode',a.error_code,'diagnostics',a.diagnostics,'createdAt',a.created_at,'completedAt',a.completed_at) AS value FROM amp_google_delivery_attempts a JOIN amp_google_purchase_queue q USING(transaction_id) WHERE q.account_id=$1 ORDER BY a.created_at,a.id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_offline_packs') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push(
          [
            "offline-pack",
            "SELECT to_jsonb(p) - 'signed_pack' - 'request_digest' - 'consent_revision' - 'binding' AS value FROM amp_offline_packs p JOIN amp_learners l ON l.id=p.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY p.id",
          ],
          [
            "offline-problem",
            "SELECT to_jsonb(i) AS value FROM amp_offline_instances i JOIN amp_offline_packs p ON p.id=i.pack_id JOIN amp_learners l ON l.id=p.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY i.id",
          ],
          [
            "offline-provisional-attempt",
            "SELECT to_jsonb(a) AS value FROM amp_offline_attempts a JOIN amp_offline_packs p ON p.id=a.pack_id JOIN amp_learners l ON l.id=p.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY a.id",
          ],
          [
            "offline-receipt",
            "SELECT to_jsonb(r) - 'input_digest' AS value FROM amp_offline_receipts r JOIN amp_offline_packs p ON p.id=r.pack_id JOIN amp_learners l ON l.id=p.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY r.pack_id,r.request_id",
          ],
        );
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_meta_purchase_queue') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "meta-purchase-measurement-preparation",
          "SELECT jsonb_build_object('provider','Meta','purchaseAt',occurred_at,'originalAmountMinor',original_minor,'currency','USD','state',state,'noticeVersion',permission_notice,'createdAt',created_at) AS value FROM amp_meta_purchase_queue WHERE account_id=$1 ORDER BY occurred_at,event_id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_meta_delivery_attempts') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "meta-purchase-measurement-delivery",
          "SELECT jsonb_build_object('provider','Meta','purchaseAt',q.occurred_at,'amountMinor',a.amount_minor,'currency','USD','state',a.state,'errorCode',a.error_code,'messageCount',a.receipt->'messageCount','createdAt',a.created_at,'completedAt',a.completed_at) AS value FROM amp_meta_delivery_attempts a JOIN amp_meta_purchase_queue q USING(event_id) WHERE q.account_id=$1 ORDER BY a.created_at,a.id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_problem_flags') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "problem-report",
          "SELECT to_jsonb(f) AS value FROM amp_problem_flags f JOIN amp_learners l ON l.id=f.learner_id WHERE (l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY f.created_at,f.id",
        ]);
      if (
        (await client.query("SELECT to_regclass('amp_film_flags') AS relation"))
          .rows[0]?.relation
      )
        datasets.push([
          "film-report",
          "SELECT to_jsonb(f) AS value FROM amp_film_flags f WHERE f.account_id=$1 OR f.learner_id IN (SELECT l.id FROM amp_learners l WHERE l.account_id=$1 OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)) ORDER BY f.created_at,f.id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_funding_invoice_intents') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "funding-invoice",
          `SELECT jsonb_build_object('id',i.id,'parentEmail',i.parent_email,'studentBillingName',i.student_billing_name,'createdAt',i.created_at,'expiresAt',i.expires_at,'state',i.state,'claimedRequestId',i.claimed_request_id,'campaignAttribution',i.campaign_attribution) AS value FROM amp_funding_invoice_intents i WHERE i.claimed_account_id=$1 OR (i.claimed_account_id IS NULL AND EXISTS (SELECT 1 FROM amp_auth_users u WHERE 'amp|' || u.id=$1 AND u."emailVerified" AND lower(trim(u.email))=i.parent_email)) ORDER BY i.created_at,i.id`,
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_funding_requests') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "funding-request",
          "SELECT jsonb_build_object('id',id,'learnerId',learner_id,'createdAt',created_at,'expiresAt',expires_at,'status',status,'orderId',order_id,'campaignAttribution',campaign_attribution,'studentBillingName',student_billing_name,'offer',offer_snapshot - 'approvals' - 'enabled' - 'documentPolicyReference' - 'creditAgreementReference') AS value FROM amp_funding_requests WHERE account_id=$1 ORDER BY created_at,id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_consent_requests') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "consent-enrollment",
          "SELECT jsonb_build_object('id',id,'phase',phase,'notice',notice,'noticeDigest',notice_digest,'createdAt',created_at,'initialAt',initial_at,'completedAt',completed_at,'withdrawnAt',withdrawn_at,'expiresAt',expires_at,'purgeAfter',purge_after) AS value FROM amp_consent_requests WHERE account_id=$1 ORDER BY created_at,id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_purchase_consents') AS relation",
          )
        ).rows[0]?.relation
      ) {
        datasets.push([
          "purchase-consent",
          "SELECT jsonb_build_object('purchaseId',checkout_id,'notice',notice,'noticeDigest',notice_digest,'acknowledgedAt',acknowledged_at,'consentAt',consent_at,'withdrawnAt',revoked_at,'expiresAt',expires_at,'purgeAfter',purge_after) AS value FROM amp_purchase_consents WHERE account_id=$1 ORDER BY acknowledged_at,checkout_id",
        ]);
        datasets.push([
          "account-license",
          "SELECT jsonb_build_object('purchaseId',c.id,'learnerId',c.assigned_learner_id,'invoiceId',e.invoice_id,'status',e.status,'endsAt',e.ends_at) AS value FROM amp_account_entitlements e JOIN amp_stripe_checkouts c ON c.id=e.checkout_id WHERE c.account_id=$1 ORDER BY c.created_at,e.invoice_id",
        ]);
      }
      if (await this.stripeTable(client)) {
        datasets.push([
          "stripe-purchase",
          "SELECT jsonb_build_object('id',id,'learnerId',learner_id,'customerId',customer_id,'subscriptionId',subscription_id,'sessionId',session_id,'closed',closed,'createdAt',created_at) AS value FROM amp_stripe_checkouts WHERE account_id=$1 ORDER BY created_at,id",
        ]);
      }
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_payment_records') AS relation",
          )
        ).rows[0]?.relation
      ) {
        datasets.push([
          "payment-record",
          "SELECT jsonb_build_object('id',id,'learnerReference',learner_id,'studentName',student_name,'studentNameRecordedAt',student_name_recorded_at,'baseline',baseline,'status',status,'observedAt',observed_at) AS value FROM amp_payment_records WHERE account_id=$1 ORDER BY observed_at,id",
        ]);
        datasets.push([
          "payment-reconciliation-hold",
          "SELECT jsonb_build_object('recordId',r.id,'creditNoteId',h.credit_note_id,'observedAt',h.observed_at) AS value FROM amp_payment_holds h JOIN amp_payment_records r ON r.namespace=h.namespace AND r.invoice_id=h.invoice_id WHERE r.account_id=$1 ORDER BY h.observed_at,h.credit_note_id",
        ]);
        datasets.push([
          "payment-observation",
          "SELECT jsonb_build_object('id',o.id,'recordId',o.record_id,'observation',o.observation,'observedAt',o.observed_at) AS value FROM amp_payment_observations o JOIN amp_payment_records r ON r.id=o.record_id WHERE r.account_id=$1 ORDER BY o.sequence",
        ]);
      }
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_visitor_journeys') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "journey-event",
          "SELECT jsonb_build_object('event',event,'props',props,'clientAt',client_at,'receivedAt',received_at) AS value FROM amp_visitor_journeys WHERE account_id=$1 ORDER BY client_at,event_id",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_activation_milestones') AS relation",
          )
        ).rows[0]?.relation
      )
        datasets.push([
          "activation-milestone",
          "SELECT jsonb_build_object('step',step,'persona',persona,'firstAt',first_at) AS value FROM amp_activation_milestones WHERE account_id=$1 ORDER BY first_at,step",
        ]);
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_acquisition_contacts') AS relation",
          )
        ).rows[0]?.relation
      ) {
        datasets.push([
          "acquisition-contact",
          "SELECT jsonb_build_object('nextContactAt',next_contact_at,'timeZone',time_zone,'timeZoneBasis',time_zone_basis,'holdReason',hold_reason,'suppressedAt',suppressed_at,'suppressionReason',suppression_reason,'mailboxCheckedAt',mailbox_checked_at) AS value FROM amp_acquisition_contacts WHERE 'amp|'||user_id=$1",
        ]);
        datasets.push([
          "acquisition-message",
          "SELECT jsonb_build_object('purpose',purpose,'sender',sender,'recipient',recipient,'subject',subject,'body',body,'status',status,'createdAt',created_at,'sentAt',sent_at) AS value FROM amp_acquisition_messages WHERE 'amp|'||user_id=$1 ORDER BY created_at,id",
        ]);
        datasets.push([
          "acquisition-contact-event",
          "SELECT jsonb_build_object('kind',kind,'occurredAt',occurred_at,'recordedAt',recorded_at) AS value FROM amp_acquisition_contact_events WHERE 'amp|'||user_id=$1 ORDER BY occurred_at,id",
        ]);
      }
      if (
        (
          await client.query(
            "SELECT to_regclass('amp_account_classifications') AS relation",
          )
        ).rows[0]?.relation
      ) {
        datasets.push(
          [
            "account-classification",
            "SELECT jsonb_build_object('category',category,'note',note,'updatedAt',updated_at) AS value FROM amp_account_classifications WHERE 'amp|'||user_id=$1",
          ],
          [
            "account-classification-event",
            "SELECT jsonb_build_object('category',category,'note',note,'recordedAt',recorded_at) AS value FROM amp_account_classification_events WHERE 'amp|'||user_id=$1 ORDER BY recorded_at,event_key",
          ],
        );
      }
      const ownedTrials = await this.ownedTrialsAvailable(client);
      for (const [type, source] of datasets) {
        const query = ownedTrials
          ? source
          : source.replaceAll(
              " OR EXISTS (SELECT 1 FROM amp_trials t WHERE t.learner_id=l.id AND t.owner_account_id=$1)",
              "",
            );
        if (signal?.aborted) throw new Error("Export canceled");
        await client.query(
          `DECLARE export_rows NO SCROLL CURSOR FOR ${query}`,
          [accountId],
        );
        while (true) {
          if (signal?.aborted) throw new Error("Export canceled");
          const rows = (
            await client.query("FETCH FORWARD 100 FROM export_rows")
          ).rows;
          if (!rows.length) break;
          const values =
            type === "license"
              ? (
                  await accessGrantsFor(
                    client,
                    rows.map((row) => row.learner_id),
                  )
                ).grants.map((value) => ({ value }))
              : rows;
          for (const row of values) {
            if (signal?.aborted) throw new Error("Export canceled");
            yield JSON.stringify({ type, data: row.value }) + "\n";
          }
        }
        await client.query("CLOSE export_rows");
      }
      await client.query("COMMIT");
      began = false;
      await this.audit(client, accountId, "export.completed", null);
      yield JSON.stringify({ type: "complete" }) + "\n";
    } finally {
      if (began) await client.query("ROLLBACK").catch(() => {});
      client.release();
    }
  }
}
