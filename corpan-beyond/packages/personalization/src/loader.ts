/**
 * Loads transfer cells from the data directory and validates every file —
 * a cell that fails the schema never reaches the merge.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validateCell, type TransferCell } from "@corpan-beyond/schema";

export function loadCells(dir: string): TransferCell[] {
  const cells: TransferCell[] = [];
  const problems: string[] = [];
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".json")) continue;
    const cell = JSON.parse(readFileSync(join(dir, file), "utf8")) as TransferCell;
    const errors = validateCell(cell);
    if (errors.length > 0) {
      problems.push(`${file}: ${errors.join("; ")}`);
    } else {
      cells.push(cell);
    }
  }
  if (problems.length > 0) {
    throw new Error(`invalid transfer cells:\n${problems.join("\n")}`);
  }
  return cells;
}
