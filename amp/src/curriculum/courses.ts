import { guide as aqr } from "./aqr";
import { guide as financial } from "./financial-algebra";
import { guide as discrete } from "./discrete-guide";
import { guide as precalculus } from "./precalculus-extension";
import type { CourseGuide } from "./course-types";

/** Suggested routes. Unit order is never an adaptive prerequisite. */
export const courses: Record<
  "discrete" | "financial-algebra" | "aqr" | "precalculus",
  CourseGuide
> = {
  discrete,
  "financial-algebra": financial,
  aqr,
  precalculus,
};
export function courseIndex() {
  return Object.fromEntries(
    Object.entries(courses).map(([id, guide]) => [
      id,
      guide.units.flatMap((unit) => unit.templateIds),
    ]),
  );
}
