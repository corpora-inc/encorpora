import type { GradeBand } from "./types";

export interface CourseSkill {
  id: string;
  title: string;
  description: string;
  gradeBand: GradeBand;
  strand: string;
  prerequisites: string[];
}

export interface CourseUnit {
  title: string;
  semester: 1 | 2;
  /** The decision or mathematical question students learn to answer. */
  question: string;
  templateIds: readonly string[];
  /** Entry review. Skill IDs in the shared graph. */
  review: readonly string[];
  /** A transfer task, teacher solution and scoring criteria. */
  task: string;
  solution: string;
  rubric: readonly string[];
}

export interface CourseBenchmark {
  id: string;
  goal: string;
  templateIds: readonly string[];
  /** What the teacher must observe in addition to machine-scored answers. */
  teacherEvidence?: string;
}

export interface CourseGuide {
  title: string;
  source: string;
  sourceUrl: string;
  units: readonly CourseUnit[];
  benchmarks: readonly CourseBenchmark[];
}
