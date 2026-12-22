import { financialCoursePages } from "../financial-evidence";
import index from "../../web/features/pathways/lesson-index.json" with { type: "json" };
import { guide } from "../financial-algebra";
import { highSchoolIds, highSchoolRows } from "./discrete";
import type { FloridaRow } from "./types";
import { floridaHsRows } from "./hs";

// Page numbers refer to the 234-page July 2025 PDF in sources.ts.
// The separate outline for course 1200384 also lists data and algebra codes.
const pages: readonly [number, string[]][] = [
  [147, ["1.1", "1.2", "1.3", "2.1"]],
  [148, ["2.2", "2.3", "2.4", "2.5"]],
  [149, ["2.6", "3.1", "3.2", "3.3", "3.4"]],
  [150, ["3.5", "3.6", "3.7"]],
  [151, ["3.8", "3.9", "3.10"]],
  [152, ["3.11", "3.12", "4.1", "4.2"]],
  [153, ["4.3", "4.4", "4.5", "4.6"]],
];
const sourcePages = new Map(
  pages.flatMap(([page, ids]) =>
    ids.map((code) => ["MA.912.FL." + code, page] as const),
  ),
);

// Reuse the template owners in Pathways without loading the catalog.
const lessons: Readonly<Record<string, readonly string[]>> = index;
// A benchmark shared with Discrete Mathematics can also have separate
// limitations for its Precalculus tasks. Preserve both sets of limits.
const originalLimits = new Map(floridaHsRows.map((row) => [row[0], row[7]]));
const existing = new Map(highSchoolRows.map((row) => [row[0], row]));
const union = (a: readonly string[] = [], b: readonly string[] = []) => [
  ...new Set([...a, ...b]),
];
export const financialRows: FloridaRow[] = guide.benchmarks.map((b) => {
  const old = existing.get(b.id);
  const evidence = b.teacherEvidence!;
  const strand = sourcePages.get(b.id);
  const page = financialCoursePages.get(b.id);
  const locator = [
    old?.[1],
    !old && strand ? `pdf p.${strand}; Financial Literacy` : undefined,
    page
      ? `Mathematics for Data and Financial Literacy 1200384 p.${page}`
      : undefined,
  ]
    .filter(Boolean)
    .join(". ");
  return [
    b.id,
    locator,
    old?.[2] ?? b.goal,
    [old?.[3], "Financial Algebra.", b.goal, evidence]
      .filter(Boolean)
      .join(" "),
    "related",
    union(old?.[5], b.templateIds),
    union(
      old?.[6],
      b.templateIds.flatMap((id) => lessons[id]?.slice(1, 2) ?? []),
    ),
    Array.from(
      new Set([
        originalLimits.get(b.id),
        old?.[7],
        "Additional teacher assessment is required.",
        evidence,
      ]),
    )
      .filter(Boolean)
      .join(" "),
    old?.[8] || "finance-transfer-" + b.id.slice(7).replaceAll(".", "-"),
    old?.[9] || evidence,
  ];
});
const updated = new Map(financialRows.map((row) => [row[0], row]));
export const financialHighSchoolRows = [
  ...highSchoolRows.map((r) => updated.get(r[0]) ?? r),
  ...financialRows.filter((row) => !existing.has(row[0])),
];
export const financialHighSchoolIds = union(highSchoolIds, [
  ...sourcePages.keys(),
  ...financialCoursePages.keys(),
]);
