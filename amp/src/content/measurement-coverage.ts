import { measurementDefinitions } from "./measurement-definitions.js";
import { skills } from "../curriculum/catalog.js";
import { templates } from "../math/engine.js";
import { measurementAlignments } from "../../books/measure-border-cover/alignments.js";
import {
  measurementPracticeBindings,
  validateMeasurementPracticeBindings,
} from "../../books/measure-border-cover/practice.js";
export function validateMeasurementCoverage() {
  validateMeasurementPracticeBindings(templates);
  for (const d of measurementDefinitions) {
    if (!d.domain.trim() || !skills.some((s) => s.id === d.skillId))
      throw new Error(`Invalid measurement domain/skill: ${d.id}`);
    if (
      !measurementPracticeBindings.some(
        (b) =>
          b.templateId === d.id &&
          b.skillId === d.skillId &&
          b.pageIds.includes(d.pageId),
      )
    )
      throw new Error(`Missing measurement teaching page: ${d.id}`);
    if (
      !measurementAlignments.some(
        (a) =>
          a.skillId === d.skillId &&
          a.templateIds.includes(d.id) &&
          a.pageIds.includes(d.pageId),
      )
    )
      throw new Error(`Missing measurement editorial alignment: ${d.id}`);
  }
}
