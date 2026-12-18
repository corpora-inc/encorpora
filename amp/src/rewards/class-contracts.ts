import { z } from "zod";
import { rewardSettingsSchema } from "./settings.js";

/** A student of the class, by their roster person, as the class's lists name
 * them, and whether their adult left them off rewards. */
const rewardStudent = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  leftOff: z.boolean(),
});
export type RewardStudent = z.infer<typeof rewardStudent>;

/**
 * `GET /school/classes/:class/rewards`: a class's reward controls, or only
 * that rewards aren't open to it (`AMP_REWARDS`), in which case its adults
 * see nothing of them.
 */
export const rewardClassResource = z.discriminatedUnion("available", [
  z.strictObject({ available: z.literal(false) }),
  z.strictObject({
    available: z.literal(true),
    /** This reader may change them (a teacher, the family's holder). */
    canEdit: z.boolean(),
    settings: rewardSettingsSchema,
    students: z.array(rewardStudent),
  }),
]);
export type RewardClass = z.infer<typeof rewardClassResource>;
export type RewardClassOpen = Extract<RewardClass, { available: true }>;

/** `POST /school/classes/:class/rewards/students/:student`. */
export const rewardLeaveOffSchema = z.strictObject({ leftOff: z.boolean() });

/** `GET /school/classes/:class/rewards/students?from&to`: per student over
 * the range, in their own days. */
export const rewardReportResource = z.strictObject({
  range: z.strictObject({ from: z.string(), to: z.string() }),
  settings: rewardSettingsSchema,
  students: z.array(
    z.strictObject({
      personId: z.uuid(),
      name: z.string(),
      leftOff: z.boolean(),
      earned: z.number(),
      spent: z.number(),
      balance: z.number(),
      /** The whole visit's clock, games included. */
      marketMinutes: z.number(),
      gameMinutes: z.number(),
      practiceMinutes: z.number(),
      /** Market over market plus practice; null before either. */
      rewardShare: z.number().nullable(),
    }),
  ),
});
export type RewardReport = z.infer<typeof rewardReportResource>;
