import index from "../pathways/lesson-index.json";
import {
  books,
  lessonCount,
  type Grade,
} from "../../../curriculum/alignment/original-guide";
export { books, lessonCount, type Grade };
function activity(id: keyof typeof index) {
  const [title, skill] = index[id];
  return { id, title, skill };
}

/** Addresses name a lesson, never a person. A typo must not silently lead
 * teachers to a different mathematical task. */
export function lessonFor(key = "5-3-3") {
  const parts = /^([45])-([1-7])-([1-9]\d?)$/.exec(key);
  if (!parts) return null;
  const grade = Number(parts[1]) as Grade;
  const unit = Number(parts[2]);
  const lesson = Number(parts[3]);
  const book = books[grade][unit - 1];
  if (!book) return null;
  const at = book.groups.findIndex(([last]) => lesson <= last);
  if (at < 0) return null;
  const [last, target, review, question, explanation, teachingStep] =
    book.groups[at];
  return {
    grade,
    unit,
    lesson,
    book,
    first: (book.groups[at - 1]?.[0] ?? 0) + 1,
    last,
    target: activity(target),
    review: activity(review),
    question,
    explanation,
    teachingStep,
  };
}
