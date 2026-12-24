import type { CatalogMath } from "../compiler.js";
import type {
  CatalogLink,
  MappedCourse,
  MappedEdition,
  MappedNode,
} from "../contracts.js";
import { books, shelves, type Book, type Targets } from "./books.js";

/** A Saxon book is one numbered run of daily lessons. Many books add an
 * investigation after every tenth lesson. The tree groups each ten lessons
 * and their investigation so a class can choose the block or one lesson.
 * Lesson numbers and titles come from the public lists named in each book's
 * `source`. No problem, explanation or other text of a book is used. */
const block = 10;

const rangeNote =
  "Suggested from the lesson before this one. Check the skill against your lesson before saving.";

function course(
  id: string,
  book: Book,
  targets: Targets,
  math: CatalogMath,
): MappedCourse {
  const titles = new Map(math.skills.map((s) => [s.id, s.title]));
  const nodes: MappedNode[] = [];
  const expectedLessons: string[] = [];
  const explicit = (key: string): CatalogLink[] => {
    const rows = targets[key];
    if (!Array.isArray(rows)) return [];
    return rows.map(([skillId, ...templateIds]) => {
      if (!titles.has(skillId!))
        throw new Error("Unknown Saxon practice skill at " + id + "-" + key);
      return {
        skillId: skillId!,
        role: "target",
        ...(templateIds.length ? { templateIds } : {}),
        coverage: "partial",
        note:
          "Matched from the lesson title: " +
          titles.get(skillId!) +
          ". Check it against your lesson before saving.",
      };
    });
  };
  // A lesson whose title does not settle a match borrows the nearest earlier
  // lesson's first match: a class on lesson N has met every lesson before it.
  let latest: CatalogLink | undefined;
  const sections = Math.ceil(book.lessonCount / block);
  for (let s = 1; s <= sections; s++) {
    const first = (s - 1) * block + 1;
    const last = Math.min(s * block, book.lessonCount);
    const parentId = id + "-s" + s;
    nodes.push({
      id: parentId,
      parentId: null,
      kind: "section",
      label: "Lessons " + first + "–" + last,
      order: s,
      source: book.source,
      instructional: true,
      review: "candidate",
      links: [],
    });
    const leaves: [key: string, label: string][] = [];
    for (let n = first; n <= last; n++) leaves.push(["l" + n, "Lesson " + n]);
    // An investigation closes each ten, and a short last section too.
    if (s <= book.investigationCount)
      leaves.push(["i" + s, "Investigation " + s]);
    leaves.forEach(([key, label], index) => {
      const nodeId = id + "-" + key;
      const title =
        key[0] === "l"
          ? book.lessons[key.slice(1)]
          : book.investigations?.[key.slice(1)];
      // A numbered assessment keeps its place in the tree and gets no
      // practice.
      if (key[0] === "l" && book.assessments?.includes(+key.slice(1))) {
        nodes.push({
          id: nodeId,
          parentId,
          kind: "lesson",
          label: label + " · " + title,
          order: index + 1,
          source: book.source,
          instructional: false,
          review: "non-instructional",
          links: [],
        });
        return;
      }
      expectedLessons.push(nodeId);
      // A number with no public title stays out of the tree and in the
      // audit's unresolved list.
      if (!title) return;
      let links = explicit(key);
      let review: MappedNode["review"] = links.length ? "candidate" : "gap";
      if (links.length && key[0] === "l") latest = links[0];
      if (targets[key] === "range" && latest) {
        links = [{ ...latest, note: rangeNote }];
        review = "range";
      }
      nodes.push({
        id: nodeId,
        parentId,
        kind: "lesson",
        label: label + " · " + title,
        order: index + 1,
        source: book.source,
        instructional: true,
        review,
        links,
      });
    });
  }
  return {
    id,
    label: book.label,
    gradeBands: book.gradeBands,
    editionCheck: book.editionCheck,
    source: book.source,
    nodes,
    expectedLessons,
  };
}

export function saxon(math: CatalogMath): MappedEdition {
  let shelf: string | undefined;
  return {
    id: "saxon-math",
    curriculumId: "saxon-math",
    revision: "1",
    label: "Saxon Math",
    publisher: "HMH Education Company",
    // The books span several editions. Each course label names its own. This
    // is the year the public lists were read.
    year: 2026,
    language: "en",
    jurisdiction: "US",
    license: "AMP-authored crosswalk only",
    source: "https://www.hmhco.com/programs/saxon-math",
    // The name says which book a pathway follows. The second sentence keeps
    // that use from suggesting sponsorship: New Kids on the Block v. News
    // America Publishing, 971 F.2d 302, 308 (9th Cir. 1992).
    attribution:
      "Independent AMP practice suggestions keyed to Saxon Math lesson numbers. AMP is not affiliated with or endorsed by the publisher of Saxon Math.",
    inventoryVerified: false,
    expectedCourses: Object.keys(books),
    courses: Object.entries(books).map(([id, [book, targets]]) => {
      shelf = shelves[id] ?? shelf;
      return { ...course(id, book, targets, math), group: shelf };
    }),
  };
}
