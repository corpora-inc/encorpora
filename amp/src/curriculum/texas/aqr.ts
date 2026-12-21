import { guide } from "../aqr";
import index from "../../web/features/pathways/lesson-index.json" with { type: "json" };
import { texasInventory, type RequirementRow, type TaskRow } from "./builder";

// §111.44(c)(1)(A)–(G) is the cross-cutting group in the Texas inventory.
// The course guide preserves the seven distinct classroom expectations.
const content = guide.benchmarks.filter((row) => !row.id.startsWith("1"));
const lessons: Readonly<Record<string, readonly string[]>> = index;

const rows: RequirementRow[] = [];
const tasks: TaskRow[] = [];
for (const { id, goal, templateIds, teacherEvidence } of content) {
  const ref = id[0] + "." + id[1];
  const page = id[0] === "2" ? 21 : id[0] === "3" || id[1]! <= "J" ? 22 : 23;
  const scope =
    id[0] === "2"
      ? "Apply numerical reasoning to a practical decision."
      : id[0] === "3"
        ? "Build or analyze a model, interpret its predictions and check its assumptions."
        : "Use evidence to evaluate risk or to design, analyze and communicate a study.";
  rows.push([
    ref,
    page,
    goal,
    teacherEvidence ? scope + " " + teacherEvidence : scope,
  ]);
  // Use the same generated ownership data as Pathways. The engine builds that
  // index without importing this state report. Reconciliation checks it against
  // the registered problem types and flags any stale or missing link.
  const skills = new Set<string>();
  for (const type of templateIds) {
    const owner = lessons[type]?.[1];
    if (owner) skills.add(owner);
  }
  tasks.push([
    "tx-aqr-" + id.toLowerCase(),
    [ref],
    [...skills],
    templateIds,
    goal,
    teacherEvidence
      ? "Related practice supports part of the expectation. Collect separate evidence. " +
        teacherEvidence
      : "Related practice addresses the indicated calculation or interpretation. Other representations and independent justification need separate review.",
  ]);
}

export const texasAqrInventory = texasInventory({
  key: "AQR",
  grade: guide.title,
  slug: "advanced-quantitative-reasoning",
  subchapter: "C",
  citation: "§111.44(c)",
  processPage: 21,
  reviewedAt: "2026-12-21",
  // Counted from the printed chapter independently of the guide's mappings.
  outline: [
    [1, 7],
    [2, 8],
    [3, 8],
    [4, 20],
  ],
  rows,
  tasks,
  limitations: [
    "Texas §111.44(a) lists Geometry and Algebra II as course prerequisites. The adaptive skill graph uses the prior skills needed for each problem.",
    "The identifier inventory groups the seven process expectations and lists all 36 content expectations separately. Use the course guide for the individual process goals and teacher assessments.",
    "These links identify related practice. They do not establish component-level coverage, exam frequencies or performance on an original investigation, construction or presentation.",
  ],
});
