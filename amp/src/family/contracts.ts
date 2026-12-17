import type { PurchaseMeasurement } from "../advertising/permission-contracts.js";
import { RETENTION } from "../privacy/retention-periods.js";
import type { FreeAllowance } from "../learning/free-allowance.js";
import type { AdultStart } from "../learning/starting-point.js";
export interface FamilyLearner {
  id: string;
  name: string;
  birthYear?: number | null;
  satMathFocus?: boolean;
  deletedAt: string | null;
  access: {
    channel: string;
    status: string;
    startsAt: string;
    endsAt: string;
    /** Study access (docs/research-join.md): it has no term, so no date
     * is shown for it. */
    study?: true;
  }[];
  stripeLinked: boolean;
  /** A card plan: whether it renews at the end of the period paid for. Absent
   * without one. */
  cardRenews?: boolean;
  /** Server-clock capability; absent on older/native providers. Authorization is still enforced on each request. */
  canPractice?: boolean;
  /** Permission to collect learning data, independently of the allowance. */
  learningAllowed?: boolean;
  /** Actual current grant coverage, separate from the free allowance. */
  hasAccess?: boolean;
  namePending?: boolean;
  /** Goes by their number ("Child 2"): no nickname has been chosen. */
  defaultName?: true;
  /** Nothing yet in their name (no problem shown, no purchase): a parent's
   * setup can still take them back out. */
  removable?: true;
  freeAllowance?: FreeAllowance;
  /** The account holder's own learner (docs/families.md), not a child. */
  adult?: true;
  /** The adult's own learner: where their practice starts. */
  start?: AdultStart | null;
  /** One of the adult's practice profiles (docs/families.md): marked adult as
   * well, never a child and never the adult's own learner. */
  simulation?: true;
}
export interface FamilySummary {
  purchaseMeasurement?: PurchaseMeasurement;
  metaPurchaseMeasurement?: PurchaseMeasurement;
  openaiPurchaseMeasurement?: PurchaseMeasurement;
  consent: {
    status: "active" | "withdrawn" | "not-recorded" | "development";
    policyVersion: string | null;
    recordedAt: string | null;
    withdrawnAt: string | null;
  };
  learners: FamilyLearner[];
  retained: {
    identity: string;
    financial: string;
    backups: string;
    privacyAuditDays: number;
  };
}
export interface DeletionReceipt {
  requestId: string;
  deletedLearners: number;
  retainedBillingReferences: number;
  billingManagementRequired: boolean;
  consentWithdrawn: boolean;
}
export class FamilyError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(code);
  }
}
export const retentionNotice: FamilySummary["retained"] = {
  identity:
    "Your parent sign-in account stays available for billing, exports and support. This action does not delete your identity-provider account.",
  financial:
    "Order, payment, license and refund records are retained separately for billing reconciliation. Deletion removes the learner profile name and learning history. A student name required on a verified financial invoice remains with that invoice. Deleting learning data does not cancel renewal.",
  backups:
    "This action removes learning records from the live application database. Backup deletion follows the deployment’s documented retention schedule; contact support for that schedule and any external copies.",
  privacyAuditDays: RETENTION.privacyAuditDays,
};
