import { generateProblem, templates } from "../../src/math/engine";
import {
  clauseFamilies,
  clauseRevisions,
} from "../../src/math/clause-variants";
import { clauseExtensions } from "../../src/math/clause-extensions";
import { advancedAlgebraGapEntries } from "../../src/math/advanced-algebra-gap-variants";
import {
  beforeTestGapMetadata,
  testGapEntries,
} from "../../src/math/test-gaps";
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
  const current =
    catalog && beforeCircleGapMetadata(beforeTestGapMetadata(catalog));
  return generateProblem(
    id,
    seed,
    version ??
      ((clauseFamilies[id] || clauseExtensions[id]) && current
        ? current.version -
          1 -
          (clauseRevisions[id] ?? 0) -
          // A wording revision raises the catalog without moving `since`.
          // The stored surface is still the version below the clause.
          (clauseExtensions[id]?.wording ?? 0)
        : advancedAlgebraGapEntries[id]
          ? advancedAlgebraGapEntries[id]!.since - 1
          : circleGapEntries[id]
            ? current?.version
            : testGapEntries[id]
              ? testGapEntries[id]!.since - 1
              : undefined),
  );
}
