import { algebraDefinitions } from "./algebra-definitions.js";
import { skills } from "../curriculum/catalog.js";
import { templates } from "../math/engine.js";
import { balanceAlignments } from "../../books/balance-and-change/alignments.js";
import {
  balancePracticeBindings,
  validateBalancePracticeBindings,
} from "../../books/balance-and-change/practice.js";
export function validateAlgebraCoverage() {
  validateBalancePracticeBindings(templates);
  for (const d of algebraDefinitions) {
    if (!d.domain.trim() || !skills.some((s) => s.id === d.skillId))
      throw new Error(`Invalid algebra domain/skill: ${d.id}`);
    if (
      !balancePracticeBindings.some(
        (b) =>
          b.templateId === d.id &&
          b.skillId === d.skillId &&
          b.pageIds.includes(d.pageId),
      )
    )
      throw new Error(`Missing algebra teaching page: ${d.id}`);
    if (
      !balanceAlignments.some(
        (a) =>
          a.skillId === d.skillId &&
          a.templateIds.includes(d.id) &&
          a.pageIds.includes(d.pageId),
      )
    )
      throw new Error(`Missing algebra editorial alignment: ${d.id}`);
  }
}
