import { createHash } from "node:crypto";
import type { GeneratedProblem } from "../../src/math/contracts";

/** A digest of whole problems that is the same on every machine. Points drawn
 * from a sine or a square root can differ between processors in the last
 * binary digit, so numbers are compared to nine decimals. Text is exact. */
export function replayDigest(problems: Iterable<GeneratedProblem>): string {
  const hash = createHash("sha256");
  for (const problem of problems)
    hash.update(
      JSON.stringify(problem, (_, value: unknown) =>
        typeof value === "number" ? Number(value.toFixed(9)) : value,
      ),
    );
  return hash.digest("hex").slice(0, 16);
}
