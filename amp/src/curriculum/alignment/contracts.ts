/** Data shared between course authors, school controls and the server.
 * A node ID is unique within an edition. A mapping revision never changes
 * the meaning of an existing ID. No publisher-specific hierarchy is assumed. */
export type Relationship = "target" | "prerequisite" | "related" | "extension";
export type PracticeLink = {
  skillId: string;
  templateIds?: readonly string[];
  role: Relationship;
  distance: number;
};
/** Relative instructional emphasis among explicitly named targets. */
export type TargetShares = Readonly<Record<string, number>>;
export type CurriculumGoal = {
  targetShares?: TargetShares;
  revision: string;
  links: readonly PracticeLink[];
  /** Request-local independent results for specifically named problem types.
   * Never attached to the shared catalog. */
  familyOutcomes?: ReadonlyMap<string, readonly boolean[]>;
  /** Last five observations per unscoped skill, in the current practice epoch. */
  skillOutcomes?: ReadonlyMap<string, readonly boolean[]>;
  /** Target attempts in ingestion order, once per attempt within this goal.
   * The transition to review can span more than five observations. */
  targetOutcomes?: readonly {
    skillId: string;
    templateId: string;
    independent: boolean;
  }[];
};

export type CatalogLink = Omit<PracticeLink, "distance"> & {
  coverage: "direct" | "partial";
  facetId?: string;
  note?: string;
};
export type StandardRef = {
  framework: string;
  version: string;
  id: string;
  role: Relationship;
};
export type CourseNode = {
  id: string;
  parentId: string | null;
  kind: string;
  label: string;
  order: number;
  instructional: boolean;
};
export type MappedNode = CourseNode & {
  targetShares?: TargetShares;
  links: readonly CatalogLink[];
  standards?: readonly StandardRef[];
  source: string;
  review: "candidate" | "range" | "reviewed" | "gap" | "non-instructional";
  reviewRef?: string;
};
export type CourseSummary = {
  id: string;
  label: string;
  gradeBands: readonly string[];
  /** A name for this course and its neighbours in an edition with many
   * courses, shown once over them in the picker. */
  group?: string;
  /** Optional reference book for confirming a specific edition. */
  editionCheck?: string;
  /** Each lesson has a unique number in its module, even across topics. */
  lessonNumbering?: "module";
};
export type MappedCourse = CourseSummary & {
  nodes: readonly MappedNode[];
  /** Independently inventoried instructional leaves, including known gaps. */
  expectedLessons: readonly string[];
  source: string;
};
export type EditionSummary = {
  id: string;
  label: string;
  revision: string;
  courses: readonly CourseSummary[];
  preview: boolean;
  attribution: string;
};
export type MappedEdition = Omit<EditionSummary, "courses" | "preview"> & {
  curriculumId: string;
  publisher: string;
  year: number;
  jurisdiction: string;
  language: string;
  license: string;
  source: string;
  expectedCourses: readonly string[];
  courses: readonly MappedCourse[];
  inventoryVerified: boolean;
};
export type CurriculumManifest = { editions: readonly EditionSummary[] };
export type CurriculumCourse = CourseSummary & {
  nodes: readonly (CourseNode & { selectable: boolean })[];
};
export type CurriculumPreview = {
  targetShares?: TargetShares;
  node: CourseNode;
  links: readonly (CatalogLink & {
    title: string;
    examples: readonly { id: string; title: string }[];
  })[];
  standards: readonly StandardRef[];
};
export type CurriculumWrite = {
  /** null = explicitly None. "inherit" removes this scope's override. */
  edition: string | null;
  /** Only a class sets a focus, within the effective edition. */
  focus: {
    edition: string;
    course: string;
    node: string;
    paused: boolean;
  } | null;
};
export type CurriculumView = CurriculumWrite & {
  version: string;
  effectiveEdition: string | null;
  inheritedEdition: string | null;
  canWrite: boolean;
  updatedAt: string | null;
};
