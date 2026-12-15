import { z } from "zod";

export const MAX_QUESTION_LENGTH = 500;
export const FAMILY_QUESTIONS_A_DAY = 20;
/** Without a plan: questions ever. */
export const FREE_QUESTIONS = 3;
/** Questions in one conversation; then a new one starts. */
export const MAX_INSIGHT_TURNS = 10;

/** What the model writes: labels and record ids, never a name or a number. */
export const insightReplySchema = z.strictObject({
  /** From records. */
  records: z.string().min(1).max(1200),
  /** AI suggestion, or null when the records do not support one. */
  suggestion: z.string().min(1).max(800).nullable(),
  actions: z.array(z.string()).max(3),
  next: z.array(z.string().min(1).max(100)).max(3),
});
export type InsightReply = z.infer<typeof insightReplySchema>;

/** The conversation lives in the reader's tab: AMP stores none of it, so
 * the tab sends back what came before. */
export const insightAskSchema = z.strictObject({
  question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  earlier: z
    .array(
      z.strictObject({
        question: z.string().min(1).max(MAX_QUESTION_LENGTH),
        reply: insightReplySchema,
      }),
    )
    .max(MAX_INSIGHT_TURNS - 1),
});
export type InsightAsk = z.infer<typeof insightAskSchema>;

export const insightStatusSchema = z.object({
  /** Questions left today, or of the free ones; null: no limit. */
  left: z.number().int().nonnegative().nullable(),
  /** Whether those are the free questions, not a plan's. */
  free: z.boolean(),
});
export type InsightStatus = z.infer<typeof insightStatusSchema>;

export const insightAnswerSchema = insightStatusSchema.extend({
  /** As the model wrote it, to send back; null: AMP's own records only. */
  reply: insightReplySchema.nullable(),
  records: z.string(),
  suggestion: z.string().nullable(),
  actions: z.array(
    z.object({
      label: z.string(),
      to: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("child"), learner: z.string() }),
        z.object({ kind: z.literal("skill"), skill: z.string() }),
      ]),
    }),
  ),
  next: z.array(z.string()),
});
export type InsightAnswer = z.infer<typeof insightAnswerSchema>;
export type InsightTarget = InsightAnswer["actions"][number];
