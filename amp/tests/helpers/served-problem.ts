import { generateProblemFor } from "../../src/math/engine.js";

/** What a test client told the server it can draw and answer. */
export type TestClient = {
  figureCapabilities?: readonly string[];
  responseCapabilities?: readonly string[];
};

/**
 * The private problem behind one the server sent to `client`.
 *
 * The server generates for the formats the client declared
 * (server/practice-serve.ts), so a task that needs a figure or a response
 * format the client lacks is sent on its earlier surface. Regenerating with
 * bare `generateProblem(templateId, seed)` ignores that and returns the
 * newest surface: a different problem, with a different key, for every seed
 * that draws such a task. Regenerate the way the server did.
 */
export function servedProblem(
  sent: { templateId: string; seed: string },
  client: TestClient = {},
) {
  return generateProblemFor(
    sent.templateId,
    sent.seed,
    client.figureCapabilities ?? [],
    undefined,
    client.responseCapabilities ?? [],
  );
}
