import { equalGroupsDefinitions } from "./equal-groups-definitions.js";
import { templates } from "../math/engine.js";
import {
  equalGroupsPracticeBindings,
  validateEqualGroupsPracticeBindings,
} from "../../books/equal-groups-workshop/practice.js";
export function validateEqualGroupsCoverage(): void {
  validateEqualGroupsPracticeBindings(templates);
  for (const d of equalGroupsDefinitions) {
    if (!d.domain?.trim()) throw new Error(`Missing numeric domain: ${d.id}`);
    if (
      !equalGroupsPracticeBindings.some(
        (b) => b.templateId === d.id && b.skillId === d.skillId,
      )
    )
      throw new Error(`Missing book binding: ${d.id}`);
  }
}
