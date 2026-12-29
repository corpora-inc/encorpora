/**
 * The steps shown after an answer that was not right: what was wrong with
 * that answer first, then how to work the problem. Each line says something
 * the ones before it did not. Many choices have no reason of their own and
 * carry the whole working as their feedback (clause-support.ts `choice`):
 * then the working is shown once, step by step. A step that is the feedback
 * word for word is said once too.
 */
export function stepsAfter(
  feedback: string,
  steps: readonly string[],
): string[] {
  if (steps.every((step) => feedback.includes(step))) return [...steps];
  return [feedback, ...steps.filter((step) => step !== feedback)];
}
