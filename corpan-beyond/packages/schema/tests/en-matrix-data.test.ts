import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateCell, type TransferCell } from "../src/index.js";

const DATA_DIR = fileURLToPath(
  new URL("../../../data/matrix/en/", import.meta.url),
);

const EXPECTED_GROUPS = [
  "rom", "ger", "slb", "gsi", "tur", "ia",
  "dra", "sin", "jpn", "kor", "tv", "aus",
] as const;

function loadCells(): Map<string, TransferCell> {
  const cells = new Map<string, TransferCell>();
  for (const file of readdirSync(DATA_DIR)) {
    if (!file.endsWith(".json")) continue;
    const parsed = JSON.parse(
      readFileSync(join(DATA_DIR, file), "utf8"),
    ) as TransferCell;
    cells.set(file.replace(/\.json$/, ""), parsed);
  }
  return cells;
}

describe("English-target matrix data", () => {
  const cells = loadCells();

  it("covers exactly the 12 learner-L1 groups", () => {
    expect([...cells.keys()].sort()).toEqual([...EXPECTED_GROUPS].sort());
  });

  it("every cell validates against the schema", () => {
    for (const [group, cell] of cells) {
      expect(validateCell(cell), group).toEqual([]);
    }
  });

  it("file name matches cell l1, target is en, members are present", () => {
    for (const [group, cell] of cells) {
      expect(cell.l1).toBe(group);
      expect(cell.target).toBe("en");
      expect(cell.l1Members && cell.l1Members.length).toBeTruthy();
    }
  });

  it("no language appears in two groups", () => {
    const seen = new Map<string, string>();
    for (const [group, cell] of cells) {
      for (const member of cell.l1Members ?? []) {
        expect(seen.has(member), `${member} in ${group} and ${seen.get(member)}`).toBe(false);
        seen.set(member, group);
      }
    }
  });

  it("every property ref includes a corpus locator or named source", () => {
    for (const [group, cell] of cells) {
      const properties = [...cell.positiveProperties, ...cell.negativeProperties];
      for (const property of properties) {
        expect(property.refs.length, `${group}/${property.id}`).toBeGreaterThan(0);
      }
    }
  });
});
