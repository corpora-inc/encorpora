import { z } from "zod";

/** One learner, or every child of the family that activates it (docs/complimentary-access.md). */
export const giftCoversSchema = z.enum(["learner", "family"]);
export const availableGiftSchema = z.object({
  id: z.uuid(),
  months: z.union([z.literal(1), z.literal(12)]),
  claimBy: z.string().nullable(),
  /** Absent means one learner. */
  covers: giftCoversSchema.optional(),
});
export const giftActivationSchema = z.object({
  id: z.uuid(),
  /** The learner it was activated for; null once that learner is deleted. */
  learnerId: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
});
export const issueGiftSchema = z.strictObject({
  email: z
    .email()
    .max(320)
    .transform((email) => email.trim().toLowerCase()),
  months: z.union([z.literal(1), z.literal(12)]),
  // `research` is study access's own (grantStudyAccess): an operator gift
  // is always made out to an address, with a term.
  source: z
    .string()
    .min(1)
    .max(80)
    .refine((source) => source !== "research", "Reserved for study access")
    .default("manual"),
  reference: z.string().min(1).max(160),
  campaign: z.string().min(1).max(160).optional(),
  claimBy: z.iso.datetime({ offset: true }).optional(),
  covers: giftCoversSchema.default("learner"),
});
/** Study access has no term (docs/research-join.md): its gift and grants are
 * stored ending here, and no screen shows this date. Nothing else ends this
 * late, so an access entry ending here is study access. */
export const STUDY_ACCESS_ENDS = new Date("2100-01-01T00:00:00Z");
export const isStudyAccessEnd = (ends: Date | string) =>
  new Date(ends).getTime() >= STUDY_ACCESS_ENDS.getTime();
export class AccessGiftError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
  ) {
    super(code);
  }
}
