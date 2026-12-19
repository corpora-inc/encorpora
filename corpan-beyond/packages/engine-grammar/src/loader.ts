/** Loads and validates capsule files from a data directory. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validateCapsule, type GrammarCapsule } from "./capsule.js";

export function loadCapsules(dir: string): GrammarCapsule[] {
  const capsules: GrammarCapsule[] = [];
  const problems: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const capsule = JSON.parse(readFileSync(join(dir, file), "utf8")) as GrammarCapsule;
    for (const error of validateCapsule(capsule)) {
      problems.push(`${file}: ${error}`);
    }
    capsules.push(capsule);
  }
  if (problems.length > 0) {
    throw new Error(`invalid capsule data:\n${problems.join("\n")}`);
  }
  return capsules;
}
