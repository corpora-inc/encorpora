/** Study access has no term (docs/research-join.md): its gift and grants are
 * stored ending here, and no screen shows this date. Nothing else ends this
 * late, so an access entry ending here is study access. A leaf, so a screen
 * that shows an access date reads it without the gift contracts. */
export const STUDY_ACCESS_ENDS = new Date("2100-01-01T00:00:00Z");
export const isStudyAccessEnd = (ends: Date | string) =>
  new Date(ends).getTime() >= STUDY_ACCESS_ENDS.getTime();
