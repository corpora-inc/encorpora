import { skills } from "../../catalog.js";
import type {
  CatalogLink,
  MappedCourse,
  MappedEdition,
  MappedNode,
} from "../contracts.js";
import courses from "./source/courses.json";
import units from "./source/units.json";
import counts from "./lesson-counts.json";
import suggestions from "./targets.json";
import { checked } from "./review.js";

const source = "https://im.kendallhunt.com/";
const bySkill = new Map(skills.map((s) => [s.id, s]));
const targets: Record<string, string[][]> = suggestions;
const unitIndexes: Record<
  string,
  { name: string; titles: Record<string, string> }
> = units;
const scope: Record<string, number[]> = counts;
const courseIndexes: Record<string, string[]> = courses;

// These support activities are numbered to match the main Algebra 1 course.
// The source skips 6–8 in unit 1 and 13 in unit 6.
const skips: Record<string, number[]> = {
  "algebra-1-supports-u1": [6, 7, 8],
  "algebra-1-supports-u6": [13],
};
function gradeBands(id: string) {
  if (id === "accelerated-6") return ["6", "7"];
  if (id === "accelerated-7") return ["7", "8"];
  if (id === "algebra-1-supports") return ["algebra-1"];
  return /^g[k1-8]$/.test(id) ? [id.slice(1).toUpperCase()] : [id];
}

function linksFor(id: string): CatalogLink[] {
  return (targets[id] ?? []).map(([skillId, ...templateIds]) => {
    const skill = bySkill.get(skillId);
    if (!skill) throw new Error("Unknown IM practice skill at " + id);
    const audit = checked[id];
    return {
      skillId,
      role: "target",
      ...(templateIds.length ? { templateIds } : {}),
      coverage: audit?.coverage ?? "partial",
      note: audit?.note ?? skill.description + ".",
    };
  });
}

function course(id: string): MappedCourse {
  const [label, path] = courseIndexes[id];
  const url = source + path;
  const prefix = url.slice(0, url.lastIndexOf("/") + 1);
  const elementary = path.startsWith("k5/");
  const nodes: MappedNode[] = [];
  const expectedLessons: string[] = [];
  scope[id].forEach((count, index) => {
    const order = index + 1;
    const parentId = id + "-u" + order;
    const { name, titles } = unitIndexes[parentId];
    const root = prefix + (elementary ? "unit-" : "") + order + "/";
    const missing = skips[parentId] ?? [];
    for (let n = 1; n <= count + missing.length; n++) {
      if (!missing.includes(n)) expectedLessons.push(parentId + "-l" + n);
    }
    nodes.push({
      id: parentId,
      kind: "unit",
      label: "Unit " + order + " · " + name,
      order,
      parentId: null,
      source: root + (elementary ? "lessons" : "index") + ".html",
      instructional: true,
      review: "candidate",
      links: [],
    });
    for (const [num, title] of Object.entries(titles)) {
      const lessonId = parentId + "-l" + num;
      const links = linksFor(lessonId);
      const audit = checked[lessonId];
      const lessonUrl =
        root + (elementary ? "lesson-" : "") + num + "/preparation.html";
      nodes.push({
        id: lessonId,
        parentId,
        kind: "lesson",
        label: "Lesson " + num + " · " + title,
        order: Number(num),
        source: lessonUrl,
        instructional: true,
        links,
        review: links.length === 0 ? "gap" : audit ? "reviewed" : "candidate",
        ...(audit
          ? {
              reviewRef: lessonUrl,
              standards: [
                {
                  framework: "CCSS",
                  version: "2010",
                  id: audit.standard,
                  role: "target" as const,
                },
              ],
            }
          : {}),
      });
    }
  });
  return {
    id,
    label,
    gradeBands: gradeBands(id),
    nodes,
    expectedLessons,
    source: url,
  };
}

export const im: MappedEdition = {
  id: "im-k12-2021",
  curriculumId: "im-k12",
  revision: "1",
  label: "IM® K–12 Math · first edition",
  publisher: "Kendall Hunt",
  year: 2021,
  language: "en",
  jurisdiction: "US",
  license: "CC-BY-4.0",
  source,
  attribution:
    "Based on IM® K–12 Math by Illustrative Mathematics® (© 2019–2021), https://im.kendallhunt.com/. Grades 6–8 © 2017–2019 Open Up Resources, adapted © 2019 Illustrative Mathematics. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. AMP adapts lesson indexes and adds independent practice suggestions.",
  inventoryVerified: true,
  expectedCourses: Object.keys(scope),
  courses: Object.keys(courseIndexes).map(course),
};
