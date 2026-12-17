import type { FacetMapping } from "./coverage";

const scope = (templateIds: string[], facetId: string) =>
  templateIds.map((templateId) => ({
    templateId,
    facetId,
    extent: "partial" as const,
  }));
export const decimalFacetMappings: readonly FacetMapping[] = [
  ...scope(
    ["decimal-grid-read", "tenths-as-hundredths", "decimal-line-point"],
    "decimal-fractions.tenths-hundredths-notation",
  ),
  ...scope(
    ["compare-decimals-hundredths"],
    "compare-decimals.hundredths-comparison",
  ),
  ...scope(
    [
      "decimal-digit-value",
      "expanded-decimal",
      "compare-decimals-thousandths",
      "round-decimal",
      "inverse-round-decimal",
    ],
    "decimal-place-value.thousandths-read-compare-round",
  ),
  ...scope(
    [
      "multidigit-decimal-sum",
      "multidigit-decimal-product",
      "multidigit-decimal-quotient",
    ],
    "decimal-algorithms.multidigit-decimal-operations",
  ),
];
