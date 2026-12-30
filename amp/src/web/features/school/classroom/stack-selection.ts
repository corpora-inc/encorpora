import type {
  StackSet,
  StackView,
} from "../../../../schools/classroom-contracts";

/** A stored workbook is identified by date, number and length, independently
 * of its original focus. New issuance uses the separate workbook allowance. */
export function printableStudents(
  students: StackView["students"],
  sets: StackSet[],
  date: string,
  number: number,
  minutes: number,
) {
  const issued = new Set(
    sets
      .filter(
        (set) =>
          set.date === date && set.number === number && set.minutes === minutes,
      )
      .flatMap((set) => set.studentIds ?? []),
  );
  return students.filter(
    (student) =>
      (student.canMakeWorkbook ?? student.seated) ||
      (issued.has(student.id) && (student.canReadWorkbooks ?? student.seated)),
  );
}

/** What printing gives, after how long each is: which of the chosen get the
 * very workbook they were given before, and which a new one. */
export function reprintWords(
  chosen: readonly { id: string; name: string }[],
  /** The sets already made for this date, number and length, whatever skill
   * each leaned on. */
  sets: readonly StackSet[],
) {
  if (!sets.length || !chosen.length) return "";
  // A set that doesn't say who has it (an older answer): it was printed.
  const had = new Set(sets.flatMap((set) => set.studentIds ?? []));
  const same = sets.some((set) => !set.studentIds)
    ? chosen
    : chosen.filter((one) => had.has(one.id));
  if (!same.length) return "";
  if (same.length === chosen.length)
    return chosen.length === 1
      ? " The same one as last time."
      : " The same ones as last time.";
  const rest = chosen.length - same.length;
  const whose =
    same.length <= 2
      ? `${same.map((one) => `${one.name}’s`).join(" and ")}`
      : `${same.length} of them`;
  return ` ${whose} ${same.length === 1 ? "is the same as last time" : "are the same as last time"}; the other${rest === 1 ? " is" : "s are"} new.`;
}

/** Out of new workbooks: no seat or grant, and the five free ones are used.
 * Issued ones stay printable and markable. */
export const freeWorkbooksUsed = (student: StackView["students"][number]) =>
  !student.seated &&
  student.canReadWorkbooks !== false &&
  student.canMakeWorkbook === false &&
  student.freeAllowance?.workbooks.available === 0;
