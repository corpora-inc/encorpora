import { generateProblem, templates } from "../../src/math/engine";
import {
  clauseFamilies,
  clauseRevisions,
} from "../../src/math/clause-variants";
import { clauseExtensions } from "../../src/math/clause-extensions";
import {
  beforeCircleGapMetadata,
  circleGapEntries,
} from "../../src/math/circle-gap-variants";

/** Regression tests for the previously published surfaces keep exercising
 * their stored catalog version. Clause tests exercise the current version. */
export function generateBeforeClauses(
  id: string,
  seed: string,
  version?: number,
) {
  const catalog = templates.find((t) => t.id === id);
  const current = catalog && beforeCircleGapMetadata(catalog);
  return generateProblem(
    id,
    seed,
    version ??
      ((clauseFamilies[id] || clauseExtensions[id]) && current
        ? current.version - 1 - (clauseRevisions[id] ?? 0)
        : circleGapEntries[id]
          ? current?.version
          : undefined),
  );
}
