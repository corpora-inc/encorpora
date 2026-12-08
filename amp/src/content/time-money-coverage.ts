import type { FacetMapping } from "./coverage";

const scope = (templateIds: string[], facetId: string) =>
  templateIds.map((templateId) => ({
    templateId,
    facetId,
    extent: "partial" as const,
  }));
export const timeMoneyFacetMappings: readonly FacetMapping[] = [
  ...scope(
    ["read-clock-hour-half", "clock-hour-read", "match-clock-half-hour"],
    "clock-half-hours.hour-half-hour-reading",
  ),
  ...scope(
    [
      "read-clock-five-minutes",
      "minutes-past-hour",
      "match-clock-five-minutes",
      "clock-am-pm",
    ],
    "clock-five-minutes.five-minute-reading",
  ),
  ...scope(
    [
      "coin-total",
      "money-total-dollars",
      "make-a-dollar",
      "pay-exact-coins",
      "money-left-story",
    ],
    "money-values.coin-bill-totals",
  ),
];
