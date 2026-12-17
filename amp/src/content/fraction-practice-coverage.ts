import { fractionPracticeDefinitions } from "../math/fraction-practice.js";
import { fractionFieldGuide } from "../../books/fraction-field-guide/book.js";
import { skills } from "../curriculum/catalog.js";
import { fractionPracticeTemplates } from "../math/fraction-practice.js";
import { fractionDivisionExpressionTemplate } from "../math/fraction-division-expression.js";

export interface FractionPracticeBinding {
  templateId: string;
  bookId: "fraction-field-guide";
  pageIds: string[];
  skillId: string;
  instructionalGrade: "3" | "4" | "5" | "6";
  assessedResponse:
    "numeric-result-only" | "single-choice-selection" | "mixed-response";
  unassessedRequirements: string[];
}
export const fractionPracticeBindings: readonly FractionPracticeBinding[] = [
  ...fractionPracticeDefinitions.map((definition) => ({
    templateId: definition.id,
    bookId: "fraction-field-guide" as const,
    pageIds: [definition.pageId],
    skillId: definition.skillId,
    instructionalGrade: definition.grade,
    assessedResponse:
      definition.id === "fraction-line-position"
        ? ("mixed-response" as const)
        : ("numeric-result-only" as const),
    unassessedRequirements: [
      definition.id === "fraction-line-position"
        ? "Learner-drawn partitions and fractional hops, and independent written explanations."
        : "Independent explanation, construction, and representation choice.",
      "Delayed retention, fluent recall, and transfer beyond this bounded family.",
    ],
  })),
  {
    templateId: fractionDivisionExpressionTemplate.id,
    bookId: "fraction-field-guide" as const,
    pageIds: ["sharing"],
    skillId: "fraction-as-division",
    instructionalGrade: "5",
    assessedResponse: "single-choice-selection",
    unassessedRequirements: [
      "Constructing the expression without choices, creating a sharing model, and estimating a quotient between whole numbers.",
    ],
  },
];
export function validateFractionPracticeCoverage(
  bindings: readonly FractionPracticeBinding[] = fractionPracticeBindings,
): void {
  const pageIds = new Set(fractionFieldGuide.pages.map((page) => page.id));
  const skillIds = new Set(skills.map((skill) => skill.id));
  const templates = new Map(
    [...fractionPracticeTemplates, fractionDivisionExpressionTemplate].map(
      (template) => [template.id, template],
    ),
  );
  if (
    new Set(bindings.map((binding) => binding.templateId)).size !==
    bindings.length
  )
    throw new Error("Duplicate template binding");
  for (const binding of bindings) {
    const template = templates.get(binding.templateId);
    if (
      !template ||
      template.skillId !== binding.skillId ||
      !skillIds.has(binding.skillId)
    )
      throw new Error(
        `Unknown/mismatched template skill: ${binding.templateId}`,
      );
    if (
      binding.bookId !== fractionFieldGuide.id ||
      !binding.pageIds.length ||
      binding.pageIds.some((id) => !pageIds.has(id))
    )
      throw new Error(`Unknown book/page: ${binding.templateId}`);
    const expectedResponse =
      binding.templateId === "fraction-line-position"
        ? "mixed-response"
        : binding.templateId === fractionDivisionExpressionTemplate.id
          ? "single-choice-selection"
          : "numeric-result-only";
    if (
      binding.assessedResponse !== expectedResponse ||
      !binding.unassessedRequirements.length
    )
      throw new Error("Unsupported coverage claim");
  }
  if (bindings.length !== templates.size)
    throw new Error("Every fraction family needs exactly one book binding");
}
