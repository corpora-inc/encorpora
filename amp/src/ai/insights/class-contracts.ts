import { z } from "zod";

/** The teacher chooses a task. No free text or student record enters the request. */
export const classQuestion = z.discriminatedUnion("task", [
  z.strictObject({
    task: z.literal("reteach"),
    skill: z.string().min(1).max(120),
  }),
  z.strictObject({
    task: z.literal("check"),
    skill: z.string().min(1).max(120),
  }),
  z.strictObject({ task: z.literal("practice") }),
  z.strictObject({ task: z.literal("reflect") }),
]);
export type ClassQuestion = z.infer<typeof classQuestion>;

export const teachingIdea = z.strictObject({
  try: z.string().trim().min(1).max(800),
  listen: z.string().trim().min(1).max(600),
});
export const classAnswer = z.discriminatedUnion("status", [
  z.object({ status: z.literal("answered"), idea: teachingIdea }),
  z.object({ status: z.enum(["limit", "budget", "unavailable"]) }),
]);
export type ClassAnswer = z.infer<typeof classAnswer>;
