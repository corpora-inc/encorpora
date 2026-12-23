import { randomUUID } from "node:crypto";
import {
  generatedProblemSchema,
  type GeneratedProblem,
} from "../math/contracts";

/** Draws before a template counts as broken for this request. */
const TRIES = 3;
/** Other types tried for one problem before the request fails. */
const SUBSTITUTES = 3;

/**
 * A freshly generated problem that keeps the problem contract, drawn from a
 * new seed each try. The contract is what makes every served problem
 * answerable: a choice offers 2 to 4 labelled options, a multi-select more
 * labelled options than it asks for. A draw that breaks it is never served,
 * and neither is a draw whose generator throws (a type can fail on one seed
 * in thousands). Each is logged loudly with its template and seed, and the
 * learner gets another draw of the same template. A template that fails
 * every time is a server error (logged by the app's error handler), not a
 * request error: the contract's own ZodError would read as a bad request
 * and go unlogged. `servableChoice` keeps that error from the learner.
 */
export function servableProblem(
  templateId: string,
  draw: (seed: string) => GeneratedProblem,
  seed: () => string = randomUUID,
): GeneratedProblem {
  for (let i = 0; i < TRIES; i++) {
    const at = seed();
    let drawn: GeneratedProblem;
    try {
      drawn = draw(at);
    } catch (cause) {
      console.error(
        `AMP generator threw; drawing again: ${templateId} seed ${at}`,
        cause,
      );
      continue;
    }
    const parsed = generatedProblemSchema.safeParse(drawn);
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
    `AMP template ${templateId} gave no servable problem on ${TRIES} draws`,
  );
}

/**
 * A servable problem for a choice of the planner's, or for the choice made
 * in its place. A type that gives no servable problem on any draw gives way:
 * `another` is asked for a choice that is none of the broken types, up to
 * `SUBSTITUTES` times, and the swap is logged. So one broken type costs the
 * learner nothing they can see. Only when every substitute fails too, or
 * there is none, does the request fail as a server error.
 * `broken` is the request's: a type found broken for one problem of a batch
 * is not drawn again for the next.
 */
export function servableChoice<C extends { template: { id: string } }>(
  first: C,
  draw: (choice: C, seed: string) => GeneratedProblem,
  another: (broken: ReadonlySet<string>) => C | undefined,
  seed: () => string = randomUUID,
  broken: Set<string> = new Set(),
): { choice: C; problem: GeneratedProblem } {
  let choice = first;
  for (let substitutes = 0; ; substitutes++) {
    const current = choice;
    let failure: unknown;
    if (broken.has(current.template.id))
      failure = new Error(
        `AMP template ${current.template.id} gave no servable problem earlier in this request`,
      );
    else
      try {
        return {
          choice: current,
          problem: servableProblem(
            current.template.id,
            (at) => draw(current, at),
            seed,
          ),
        };
      } catch (cause) {
        failure = cause;
        broken.add(current.template.id);
      }
    const next = substitutes < SUBSTITUTES ? another(broken) : undefined;
    if (!next || broken.has(next.template.id)) throw failure;
    console.error(
      `AMP serves ${next.template.id} in place of ${current.template.id}, which gave no servable problem`,
    );
    choice = next;
  }
}
