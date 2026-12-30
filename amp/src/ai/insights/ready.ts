import { z } from "zod";

/*
 * Questions AMP writes itself: the ready one on Today and on a child's page,
 * and the ones an empty conversation starts from. The browser sends which
 * one, and who and what it is about by id; the server writes the sentence,
 * with the label in place of the name (docs/ai-help.md). A sentence from the
 * browser could hold a name the child no longer goes by, which `hideNames`
 * cannot know. Pure and small: the browser writes the same words, with the
 * name, to show.
 */
const learner = z.string().min(1).max(200);
export const readySchema = z.discriminatedUnion("ready", [
  z.strictObject({ ready: z.literal("everyone") }),
  /** A family's week ahead, a child at a time. */
  z.strictObject({ ready: z.literal("plan") }),
  /** A class's: who to sit down with. */
  z.strictObject({ ready: z.literal("pull-aside") }),
  z.strictObject({
    ready: z.enum(["next", "this-week", "how", "strong", "lately"]),
    learner,
  }),
  /** Help with one skill they keep missing. */
  z.strictObject({
    ready: z.literal("help"),
    learner,
    skill: z.string().min(1).max(200),
  }),
]);
export type ReadyQuestion = z.infer<typeof readySchema>;

/** The question in words: `name` is the child's on a screen, and their label
 * in what is sent; `skill` is the title, as it stands in a sentence. */
export function readyWords(
  question: ReadyQuestion,
  name: string,
  skill = "",
): string {
  switch (question.ready) {
    case "everyone":
      return "How is everyone doing?";
    case "plan":
      return "What should we do this week?";
    case "pull-aside":
      return "Which three students should I pull aside, and why?";
    case "next":
      return `What should ${name} work on next?`;
    case "this-week":
      return `What should ${name} work on this week?`;
    case "how":
      return `How is ${name} doing?`;
    case "strong":
      return `Which skills is ${name} Strong on?`;
    case "lately":
      return `How has ${name} been doing lately?`;
    case "help":
      return `How can I help ${name} with ${skill}?`;
  }
}
