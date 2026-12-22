// Emit a spreadsheet-friendly review ledger without importing the engine.
import {
  breakouts,
  indiana,
  releasedParts,
  sources,
} from "../src/curriculum/aqr-audit";
import { guide } from "../src/curriculum/aqr";
import { investigationGroups } from "../src/curriculum/aqr-evidence";

function row(...cells: (number | string)[]) {
  console.log(cells.map((x) => String(x).replace(/[\n\t\r]/g, " ")).join("\t"));
}
const edition = process.argv[2] ?? "texas";
switch (edition) {
  case "texas":
    row(
      "Breakout",
      "Source",
      "Demand",
      "Related practice",
      "Review separately",
      "Related classroom units",
    );
    for (const r of breakouts) {
      const units = guide.units
        .filter((u) => r.templateIds.some((t) => u.templateIds.includes(t)))
        .map((u) => u.title);
      row(
        r.id,
        `${sources.breakouts.url}#page=${r.page}`,
        r.demand,
        r.templateIds.join(" "),
        r.teacher ?? "",
        units.join(" / "),
      );
    }
    break;
  case "released":
    row(
      "Part",
      "Question",
      "Scoring guide",
      "Demand",
      "Linked subset",
      "Group",
      "Boundary",
    );
    for (const r of releasedParts) {
      const types = r.group === undefined ? [] : investigationGroups[r.group]!;
      row(
        r.part,
        `${sources.stats.url}#page=${r.page}`,
        `${sources["stats-sg"].url}#page=${r.scoringStarts}`,
        r.criterion,
        r.templateIds.join(" "),
        types.join(" "),
        r.scope,
      );
    }
    break;
  case "indiana":
    row(
      "2026 code",
      "Essential",
      "Source",
      "Demand",
      "Related Texas expectations",
      "Prompt for comparison",
    );
    for (const r of indiana)
      row(
        r.id,
        r.essential ? "Yes" : "",
        `${sources["in-qr"].url}#page=${r.page}`,
        r.demand,
        r.benchmarks.join(" "),
        r.probe,
      );
    break;
  default:
    throw new Error("Choose texas, released or indiana.");
}
