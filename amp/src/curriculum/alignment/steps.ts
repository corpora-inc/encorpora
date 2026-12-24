import type { CurriculumCourse } from "./contracts";

type Node = CurriculumCourse["nodes"][number];

/** Some courses number lessons across an entire module. Teachers can
 * navigate by number even when only some topic assignments are known. */
export function moduleLessons(course: CurriculumCourse) {
  const groups = new Map<string, Node[]>();
  const owners = new Map<string, string>();
  for (const n of course.nodes) {
    if (n.kind === "module") {
      groups.set(n.id, []);
      owners.set(n.id, n.id);
    } else {
      const owner = owners.get(n.parentId ?? "");
      if (!owner) continue;
      owners.set(n.id, owner);
      if (n.kind === "lesson") groups.get(owner)!.push(n);
    }
  }
  for (const lessons of groups.values())
    lessons.sort((a, b) => a.order - b.order);
  return groups;
}

/** Where Prev and Next lead from a node: the nearest node of its kind, each
 * way, that has practice. A lesson with no match, an assessment and a number
 * the index omits are stepped over. The class's bar names the lesson reached,
 * so the step is never silent. */
export function steps(course: CurriculumCourse, node: Node) {
  const all =
    node.kind === "lesson" && course.lessonNumbering === "module"
      ? [...moduleLessons(course).values()].flat()
      : course.nodes.filter((n) => n.kind === node.kind);
  const at = all.indexOf(node);
  const from = (step: 1 | -1) => {
    for (let i = at + step; at >= 0 && i >= 0 && i < all.length; i += step)
      if (all[i]!.instructional && all[i]!.selectable) return all[i];
    return undefined;
  };
  return { previous: from(-1), next: from(1) };
}

/** A course's name on the class's bar: the words before its " · ", so the bar
 * stays short. Two books of an edition that share those words (Algebra 1 in
 * two editions) keep their whole labels, since their lesson numbers differ. */
export function barName(
  course: { id: string; label: string },
  courses: readonly { id: string; label: string }[],
) {
  const short = (label: string) => label.split(" · ")[0]!;
  return courses.some(
    (other) =>
      other.id !== course.id && short(other.label) === short(course.label),
  )
    ? course.label
    : short(course.label);
}
