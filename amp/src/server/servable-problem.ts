import { randomUUID } from "node:crypto";
import {
  generatedProblemSchema,
  type GeneratedProblem,
} from "../math/contracts";

/** Draws before a template counts as broken for this request. */
const TRIES = 3;

/**
 * A freshly generated problem that keeps the problem contract, drawn from a
 * new seed each try. The contract is what makes every served problem
 * answerable: a choice offers 2 to 4 labelled options, a multi-select more
 * labelled options than it asks for. A draw that breaks it is never served.
 * It is logged loudly with its template, seed and the broken rules, and the
 * learner gets another draw of the same template. A template that breaks it
 * every time is a server error (logged by the app's error handler), not a
 * request error: the contract's own ZodError would read as a bad request
 * and go unlogged.
 */
export function servableProblem(
  templateId: string,
  draw: (seed: string) => GeneratedProblem,
  seed: () => string = randomUUID,
): GeneratedProblem {
  for (let i = 0; i < TRIES; i++) {
    const at = seed();
    const parsed = generatedProblemSchema.safeParse(draw(at));
    if (parsed.success) return parsed.data;
    console.error(
      `AMP generated a problem that breaks the problem contract; drawing again: ${templateId} seed ${at}`,
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  throw new Error(
    `AMP template ${templateId} broke the problem contract on ${TRIES} draws`,
  );
}
