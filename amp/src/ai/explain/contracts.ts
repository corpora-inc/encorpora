import { z } from "zod";

/** What the client and the server share. The learner's client sends only
 * what is here: a problem, and which button was tapped. Never text. */
export const explainQuestions = {
  "why-wrong": "Why is mine wrong?",
  "why-works": "Why does it work?",
  "smaller-steps": "Show me smaller steps.",
} as const;
export type ExplainQuestionId = keyof typeof explainQuestions;
const questionIds = Object.keys(explainQuestions) as [
  ExplainQuestionId,
  ...ExplainQuestionId[],
];

export const explainAskSchema = z.strictObject({
  problemId: z.string().min(1).max(160),
  ask: z.union([
    z.strictObject({ question: z.enum(questionIds) }),
    /** The numbered follow-up of an earlier reply. */
    z.strictObject({
      replyId: z.uuid(),
      next: z.number().int().min(0).max(2),
    }),
  ]),
});
export type ExplainAsk = z.infer<typeof explainAskSchema>;

/** The explanation so far, while it is being written. */
export type ExplainPart = { text: string };

/** `reply: null`: no AI answer this time; the worked steps stand in. */
export const explainAnswerSchema = z.object({
  reply: z
    .object({ id: z.string(), text: z.string(), next: z.array(z.string()) })
    .nullable(),
});
export type ExplainAnswer = z.infer<typeof explainAnswerSchema>;

export const explainReportReasons = {
  wrong: "The math is wrong",
  confusing: "It’s confusing",
  "not-okay": "It’s not okay",
} as const;
export type ExplainReportReason = keyof typeof explainReportReasons;
export const explainReportSchema = z.strictObject({
  replyId: z.uuid(),
  reason: z.enum(
    Object.keys(explainReportReasons) as [
      ExplainReportReason,
      ...ExplainReportReason[],
    ],
  ),
});
export type ExplainReport = z.infer<typeof explainReportSchema>;
