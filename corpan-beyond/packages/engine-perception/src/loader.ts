/** Loads and validates perception-contrast files from a data directory. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContrast, type PerceptionContrast } from "./contrast.js";

export function loadContrasts(dir: string): PerceptionContrast[] {
  const contrasts: PerceptionContrast[] = [];
  const problems: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const parsed = JSON.parse(readFileSync(join(dir, file), "utf8")) as PerceptionContrast[];
    for (const contrast of parsed) {
      for (const error of validateContrast(contrast)) {
        problems.push(`${file}: ${error}`);
      }
      contrasts.push(contrast);
    }
  }
  if (problems.length > 0) {
    throw new Error(`invalid contrast data:\n${problems.join("\n")}`);
  }
  return contrasts;
}
