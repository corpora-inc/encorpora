import { STARTER_ANSWERS } from "../analytics/events.js";
import { availableGiftSchema } from "../access-grants/contracts.js";
import { purchaseMeasurementSchema } from "../advertising/measurement-view.js";
import { z } from "zod";
import { freeAllowanceSchema } from "../learning/free-allowance.js";
import { practiceProfileSchema } from "../learning/practice-profiles.js";
import { adultStarts } from "../learning/starting-point.js";
export const familySummarySchema = z.object({
  purchaseMeasurement: purchaseMeasurementSchema.optional(),
  metaPurchaseMeasurement: purchaseMeasurementSchema.optional(),
  openaiPurchaseMeasurement: purchaseMeasurementSchema.optional(),
  consent: z.object({
    status: z.enum(["active", "withdrawn", "not-recorded", "development"]),
    policyVersion: z.string().nullable(),
    recordedAt: z.string().nullable(),
    withdrawnAt: z.string().nullable(),
  }),
  learners: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      birthYear: z.number().int().nullable().optional(),
      satMathFocus: z.boolean().optional(),
      deletedAt: z.string().nullable(),
      access: z.array(
        z.object({
          channel: z.string(),
          status: z.string(),
          startsAt: z.string(),
          endsAt: z.string(),
          /** Study access: no term, so no date is shown. */
          study: z.literal(true).optional(),
        }),
      ),
      stripeLinked: z.boolean(),
      /** A card plan: whether it renews. Absent without one. */
      cardRenews: z.boolean().optional(),
      canPractice: z.boolean().optional(),
      learningAllowed: z.boolean().optional(),
      hasAccess: z.boolean().optional(),
      namePending: z.boolean().optional(),
      /** Goes by their number ("Child 2"): no nickname chosen yet. */
      defaultName: z.literal(true).optional(),
      /** Nothing yet in their name (no problem shown, no purchase): a
       * parent's setup can still take them back out. */
      removable: z.literal(true).optional(),
      freeAllowance: freeAllowanceSchema.optional(),
      /** The account holder's own learner (docs/families.md), not a child. */
      adult: z.literal(true).optional(),
      /** The adult's own learner: where their practice starts. */
      start: z.enum(adultStarts).nullable().optional(),
      /** A practice profile: the adult practicing as someone else. */
      simulation: z.literal(true).optional(),
    }),
  ),
  retained: z.object({
    identity: z.string(),
    financial: z.string(),
    backups: z.string(),
    privacyAuditDays: z.number(),
  }),
});
/** A family's child as `/me` lists them. */
const childSchema = z.object({
  id: z.string(),
  name: z.string(),
  birthYear: z.number().nullable(),
  namePending: z.boolean().optional(),
  defaultName: z.literal(true).optional(),
  /** Nothing yet in their name: setup can take them back out. */
  removable: z.literal(true).optional(),
  freeAllowance: freeAllowanceSchema.optional(),
  entitlement: z.object({
    /** Permission for online practice, including a free allowance. */
    active: z.boolean(),
    /** Actual grant coverage; absent on older providers. */
    licensed: z.boolean().optional(),
    plan: z.string().nullable(),
    endsAt: z.string().nullable(),
  }),
});
/** Every program AMP sells through (web `lib/program-choice.ts`
 * `PROGRAM_CHOICES`, `lib/funded-entry.ts` ids). */
export const ACCOUNT_PROGRAMS = ["ar-efa", "az-esa", "nh-efa"] as const;
export type AccountProgramId = (typeof ACCOUNT_PROGRAMS)[number];
export const ACCOUNT_PROGRAM_SOURCES = [
  "arrival",
  "invoice",
  "account",
] as const;
export type AccountProgramSource = (typeof ACCOUNT_PROGRAM_SOURCES)[number];
/** The education-funds program the account pays with (account/program.ts):
 * `id` null is the account's own "none". */
export const accountProgramSchema = z.object({
  id: z.enum(ACCOUNT_PROGRAMS).nullable(),
  source: z.enum(ACCOUNT_PROGRAM_SOURCES),
});
export type AccountProgram = z.infer<typeof accountProgramSchema>;
const accountSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  emailVerified: z.boolean(),
  givenName: z.string().nullable().optional(),
  familyName: z.string().nullable().optional(),
  displayName: z.string().nullable().optional(),
  /** The parent must confirm the address before consent or purchase. The
   * account works meanwhile: sign-in, the free trial and Family. */
  confirmationRequired: z.boolean().optional(),
  /** Set for a school student, whose token and learner the school manages.
   * Staff are ordinary accounts: one person can be a teacher and a parent. */
  kind: z.enum(["student", "provider"]).optional(),
  /** A school-only (Clever) account's district, by Clever's name for it:
   * shown with whose session this is. */
  districtName: z.string().optional(),
  /** Which asks to buy this account sees (features/ask): `none` for an
   * account the operator marked internal or friends and family, `school`
   * (only the school ask) for one marked school staff. Absent: all that
   * apply. */
  asks: z.enum(["none", "school"]).optional(),
});
export const meSchema = z.discriminatedUnion("signedIn", [
  z.object({ signedIn: z.literal(false), next: z.literal("sign-in") }),
  z.object({
    signedIn: z.literal(true),
    account: accountSchema,
    consent: z.object({
      status: z.enum(["none", "pending", "active", "withdrawn"]),
      method: z.string().nullable(),
    }),
    learners: z.array(childSchema),
    family: familySummarySchema,
    availableAccessGrant: availableGiftSchema.optional(),
    unassignedPurchase: z
      .object({
        id: z.string(),
        interval: z.enum(["month", "year"]),
        endsAt: z.string(),
      })
      .optional(),
    /** The school a student belongs to, and how it shows them their levels. */
    school: z
      .object({
        orgName: z.string(),
        /** A family's child, in the family's class: not a school's
         * student. */
        family: z.literal(true).optional(),
        className: z.string().optional(),
        levels: z.enum(["hidden", "choice", "shown"]),
        /** Why this student can't practice now: they're in no class yet,
         * their teacher hasn't started practice, it has ended, or they need
         * a seat. */
        practice: z.enum(["noClass", "waiting", "ended", "seat"]).optional(),
        /** A current class has a board this student can open. */
        standings: z.boolean().optional(),
      })
      .optional(),
    /** Schools this account works at. A teacher can also be a parent, so this
     * sits beside learners rather than replacing them. */
    staffOf: z
      .array(
        z.object({
          orgId: z.string(),
          orgName: z.string(),
          role: z.enum(["admin", "teacher", "aide", "viewer"]),
          /** This admin hasn't finished the school's guided setup. */
          setupPending: z.literal(true).optional(),
          /** A demo place: made-up students, there to explore. */
          demo: z.literal(true).optional(),
        }),
      )
      .optional(),
    /** The family's class (docs/families.md): the parent teaches it, and
     * their children are its students. The family side opens on it. */
    familyClass: z
      .object({
        orgId: z.string(),
        classId: z.string(),
        className: z.string(),
        /** Show the line about how the children sign in now. */
        notice: z.boolean(),
      })
      .optional(),
    /** A link from another family's teacher (docs/families.md, step 5) this
     * parent opened and hasn't approved yet. */
    familyApproval: z.object({ id: z.string() }).optional(),
    /** Families this account is the second parent of (docs/families.md): their
     * class, which she teaches, and their children, whose progress she reads
     * and whom she can let practice on her device. Their purchases, consent
     * and names stay the account holder's. */
    secondParentOf: z
      .array(
        z.object({
          orgId: z.string(),
          classId: z.string(),
          className: z.string(),
          learners: z.array(childSchema),
        }),
      )
      .optional(),
    /** The adult's own practice, with a free allowance and access supplied by
     * their children or school. It is separate from the family's children. */
    adultPractice: z
      .object({
        /** May practice now: their access is active, or they may start. */
        eligible: z.boolean(),
        learner: z
          .object({
            id: z.string(),
            name: z.string(),
            active: z.boolean(),
          })
          .nullable(),
        /** Rewards are open to their own learner (docs/rewards.md, "Your own
         * rewards"), so Settings has their controls. Absent: they are not. */
        rewards: z.literal(true).optional(),
      })
      .optional(),
    /** Practice profiles (docs/families.md): the adult practicing as someone
     * else, newest first, each with its label and starting levels. */
    practiceProfiles: z.array(practiceProfileSchema).optional(),
    /** `start`: the account has no place yet, so it answers "What brings you
     * to AMP?". `practice`: it has one, and `/` opens it. `add-learner`: a
     * paid purchase no learner holds yet. `accept-gift`: an invitation's
     * access to accept. */
    next: z.enum(["start", "add-learner", "practice", "accept-gift"]),
    /** The first run (docs/product-model.md, "First run"): the answer given
     * to "What brings you to AMP?" and whether that first run is done. The
     * one owner of first-run progress; absent from older providers. */
    setup: z
      .object({
        persona: z.enum(STARTER_ANSWERS).nullable(),
        done: z.boolean(),
      })
      .optional(),
    /** The AMP study (docs/research-join.md): the account's newest
     * data-sharing choice and whether its study access is in force. Absent
     * when it never joined. */
    research: z
      .object({
        study: z.string(),
        sharing: z.boolean(),
        since: z.string(),
        stoppedAt: z.string().nullable(),
        access: z.boolean(),
        /** The place rule's word (docs/research-join.md, "Keeping a
         * place"): held through a day, or lapsed on one. `unseen`: a
         * notice in the app that no screen has shown yet; the card that
         * shows it says so, and its days run from then. */
        place: z
          .union([
            z.object({
              held: z.string(),
              unseen: z.literal(true).optional(),
            }),
            z.object({ lapsed: z.string() }),
          ])
          .optional(),
      })
      .optional(),
    /** Research use of the account's practice records (docs/data-use.md):
     * whether it is on, whether the one-time ask is due, and whether a child
     * waits on the parent's verified consent. Absent for a school's account
     * and before there is a learner. */
    dataUse: z
      .object({
        on: z.boolean(),
        ask: z.boolean(),
        childrenWait: z.boolean(),
      })
      .optional(),
    /** The education-funds program the account pays with
     * (account/program.ts); null when nothing is known. Absent from older
     * providers. */
    fundedProgram: accountProgramSchema.nullable().optional(),
    /** Nothing to tell about games starting on (account/told.ts): the
     * account has seen it, on any device, or no games start on yet. Absent
     * until then, and from older providers. */
    gamesTold: z.literal(true).optional(),
  }),
]);
export type Me = z.infer<typeof meSchema>;
export type SignedInMe = Extract<Me, { signedIn: true }>;
