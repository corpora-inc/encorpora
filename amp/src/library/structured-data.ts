import { absoluteUrl, filmPath, hasPage, type SkillPage } from "./catalog";
import { breadcrumbData } from "./shell";

/*
 * Each library page's structured data: one `@graph` (design §3.2). Every
 * page has a `BreadcrumbList` matching its visible breadcrumbs and names
 * Corpora as publisher, by the `@id` the home document defines
 * (scripts/build-home-document.ts). A skill page is a `LearningResource`,
 * with its films' watch pages as its parts (each a `LearningResource` of
 * its own, library/watch-page.tsx). No `VideoObject` anywhere: the films
 * are drawn in the browser, not played from a video file.
 */

export const ORGANIZATION_ID = "https://corpora.inc/#organization";

/** A standard's framework, for its `AlignmentObject`. */
const framework = (standardId: string) =>
  standardId.startsWith("SAT")
    ? "SAT Suite of Assessments"
    : "Common Core State Standards for Mathematics";

export function skillPageData(page: SkillPage) {
  const url = absoluteUrl(page.path);
  const watchPages = page.films
    .map((film) => filmPath(film.slug))
    .filter(hasPage);
  const teaches = [
    ...new Set(page.lessons.flatMap((lesson) => lesson.objectives)),
  ]
    // Plain words only: an objective written in TeX reads as code.
    .filter((objective) => !objective.includes("\\"))
    .map((objective) => objective.replace(/\$/g, ""));
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LearningResource",
        "@id": `${url}#lesson`,
        name: page.heading,
        description: page.description,
        url,
        inLanguage: "en",
        isAccessibleForFree: true,
        educationalLevel: page.gradeLabel,
        learningResourceType: ["Lesson", "Worked example", "Practice problem"],
        ...(teaches.length ? { teaches } : {}),
        educationalAlignment: page.skill.alignments.map((alignment) => ({
          "@type": "AlignmentObject",
          alignmentType: "teaches",
          educationalFramework: framework(alignment.standardId),
          targetName: alignment.standardId,
        })),
        ...(watchPages.length
          ? {
              hasPart: watchPages.map((path) => ({
                "@id": `${absoluteUrl(path)}#film`,
              })),
            }
          : {}),
        publisher: { "@id": ORGANIZATION_ID },
      },
      breadcrumbData(page),
    ],
  };
}
