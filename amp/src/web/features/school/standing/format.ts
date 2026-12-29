/** A number on the curve's axis: signed, with a true minus. */
export function signed(value: number, digits = 1) {
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits);
  return rounded > 0
    ? `+${rounded.toFixed(digits)}`
    : `−${Math.abs(rounded).toFixed(digits)}`;
}
/** A grade's short name: K, 1 … 12. */
const gradeName = (grade: number) =>
  grade < 0 ? "Pre-K" : grade === 0 ? "K" : String(grade);
export const gradesWords = (grades: readonly number[]) =>
  grades.length === 0
    ? ""
    : grades.length === 1
      ? grades[0] === 0
        ? "Kindergarten"
        : `Grade ${gradeName(grades[0]!)}`
      : `Grades ${gradeName(grades[0]!)}–${gradeName(grades.at(-1)!)}`;

export const students = (count: number) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? "student" : "students"}`;
