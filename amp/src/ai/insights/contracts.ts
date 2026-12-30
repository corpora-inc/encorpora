import { z } from "zod";
import { readySchema } from "./ready";

export const MAX_QUESTION_LENGTH = 500;
export const FAMILY_QUESTIONS_A_DAY = 20;
/** Without a plan: questions ever. */
export const FREE_QUESTIONS = 3;
/** Questions in one conversation; then a new one starts. */
export const MAX_INSIGHT_TURNS = 10;

/** What the model writes: labels and record ids, never a name or a number. */
export const insightReplySchema = z.strictObject({
  /** From records. */
  records: z.string().min(1).max(8000),
  /** AI suggestion, or null when the records do not support one. */
  suggestion: z.string().min(1).max(8000).nullable(),
  actions: z.array(z.string()).max(20),
  next: z.array(z.string().min(1).max(1000)).max(20),
});
export type InsightReply = z.infer<typeof insightReplySchema>;

/** What is asked: words someone typed; a question AMP wrote, by its kind
 * (ready.ts); or one of the last answer's own next questions, by its place.
 * Only typed words travel as words. */
export const insightQuestionSchema = z.union([
  z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  readySchema,
  z.strictObject({ follow: z.number().int().min(0).max(2) }),
]);
export type InsightQuestion = z.infer<typeof insightQuestionSchema>;

/** The conversation lives in the reader's tab: AMP stores none of it, so
 * the tab sends back what came before. */
export const insightAskSchema = z.strictObject({
  question: insightQuestionSchema,
  earlier: z
    .array(
      z.strictObject({
        /** `asked` of its answer: labels can be longer than names. */
        question: z
          .string()
          .min(1)
          .max(4 * MAX_QUESTION_LENGTH),
        reply: insightReplySchema.extend({
          // An action is an id from the sheet: "a1", "as336".
          actions: z.array(z.string().max(8)).max(20),
        }),
        /** Who its "Student 1" was: `people` of its answer. */
        people: z.string().max(40),
      }),
    )
    .max(MAX_INSIGHT_TURNS - 1),
});
export type InsightAsk = z.infer<typeof insightAskSchema>;

export const insightStatusSchema = z.object({
  /** Questions left today, or of the free ones; null: no limit. */
  left: z.number().int().nonnegative().nullable(),
  /** Why none are: the free ones are used, today's are, or AI answers are
   * paused for everyone until tomorrow (the daily budget). */
  none: z.enum(["free", "today", "paused"]).nullable(),
});
export type InsightStatus = z.infer<typeof insightStatusSchema>;

/** The answer's words so far, while it is being written. */
export type InsightPart = { records: string; suggestion: string };

export const insightAnswerSchema = insightStatusSchema.extend({
  /** As the model wrote it, to send back; null: AMP's own records only. */
  reply: insightReplySchema.nullable(),
  /** The question as the model read it, labels for names, where that is not
   * just as it was typed: what a later question sends back, so a name changed
   * since never travels in it. */
  asked: z.string().nullable(),
  /** Stands for the people the answer numbered, in order. */
  people: z.string(),
  records: z.string(),
  suggestion: z.string().nullable(),
  actions: z.array(
    z.object({
      label: z.string(),
      to: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("child"), learner: z.string() }),
        z.object({ kind: z.literal("student"), person: z.string() }),
        z.object({ kind: z.literal("skill"), skill: z.string() }),
      ]),
    }),
  ),
  next: z.array(z.string()),
});
export type InsightAnswer = z.infer<typeof insightAnswerSchema>;
export type InsightTarget = InsightAnswer["actions"][number];
