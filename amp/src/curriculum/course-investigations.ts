import { studentChecks } from "./investigation-checks";
import { courses } from "./courses";
import { objectives } from "./precalculus-audit";
import { labs } from "./precalculus-labs";

/** The student's assignment. Teacher solutions stay in the guide. */
export type Investigation = {
  course: string;
  title: string;
  prompt: string;
  checks: readonly string[];
};

const byType = new Map<string, Investigation[]>();
function attach(ids: readonly string[], assignment: Investigation) {
  for (const id of new Set(ids)) {
    const group = byType.get(id) ?? [];
    group.push(assignment);
    byType.set(id, group);
  }
}

// Start with the construction or investigation that completes a particular
// objective. A unit task then connects it to other skills in the course.
for (const lab of labs) {
  const objective = objectives.find((o) => o.id === lab.id);
  if (!objective) throw new Error(`Missing objective for ${lab.id}`);
  attach(objective.templateIds, {
    course: courses.precalculus.title,
    title: lab.title,
    prompt: lab.prompt,
    checks: [lab.check],
  });
}

for (const guide of Object.values(courses))
  for (const unit of guide.units)
    attach(unit.templateIds, {
      course: guide.title,
      title: unit.question,
      prompt: unit.task,
      checks: studentChecks(unit),
    });

/** A shared skill can be applied in more than one course. */
export const investigationsFor = (templateId: string) => byType.get(templateId);
