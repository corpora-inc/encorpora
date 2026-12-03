import {
  studyApplicationSchema,
  studyErrors,
  type StudyApplication,
  type StudyField,
} from "../../../research/school-application";
import type { StudyDraft } from "./draft";

/** The order the form asks: the first field with a message is the one the
 * page brings into view. */
export const FIELD_ORDER: StudyField[] = [
  "name",
  "role",
  "email",
  "phone",
  "applyingFor",
  "institution",
  "state",
  "sector",
  "bands",
  "students",
  "teachers",
  "program",
  "minutes",
  "devices",
  "tests",
  "frequency",
  "shareScores",
  "startLater",
  "canSign",
  "signer",
  "start",
  "why",
  "understood",
];

const count = (typed: string | undefined) => {
  const clean = (typed ?? "").replace(/[,\s]/g, "");
  return clean ? Number(clean) : Number.NaN;
};
const filled = (value: string | undefined) => {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : undefined;
};

/** The answers as the server takes them, checked by the server's own rule,
 * or the message for each answer that won't do. */
export function readAnswers(
  answers: StudyDraft,
):
  | { application: StudyApplication; errors?: undefined }
  | { application?: undefined; errors: Partial<Record<StudyField, string>> } {
  const phone = filled(answers.phone);
  const signer = answers.canSign === "no" ? filled(answers.signer) : undefined;
  const candidate = {
    name: (answers.name ?? "").trim(),
    role: answers.role,
    email: (answers.email ?? "").trim(),
    ...(phone ? { phone } : {}),
    applyingFor: answers.applyingFor,
    institution: (answers.institution ?? "").trim(),
    state: answers.state,
    sector: answers.sector,
    bands: answers.bands ?? [],
    students: count(answers.students),
    teachers: count(answers.teachers),
    program: (answers.program ?? "").trim(),
    minutes: answers.minutes,
    devices: answers.devices,
    tests: answers.tests ?? [],
    frequency: answers.frequency,
    shareScores: answers.shareScores,
    startLater: answers.startLater,
    canSign:
      answers.canSign === undefined ? undefined : answers.canSign === "yes",
    ...(signer ? { signer } : {}),
    start: answers.start,
    why: (answers.why ?? "").trim(),
    understood: answers.understood === true ? true : undefined,
  };
  const parsed = studyApplicationSchema.safeParse(candidate);
  if (parsed.success) return { application: candidate as StudyApplication };
  const errors: Partial<Record<StudyField, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as StudyField | undefined;
    if (field && field in studyErrors) errors[field] = studyErrors[field];
  }
  return { errors };
}
