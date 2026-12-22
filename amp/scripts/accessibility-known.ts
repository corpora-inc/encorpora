/**
 * AMP's known accessibility failures, each with its WCAG 2.2 success
 * criterion: the one list. docs/accessibility.md reports the same ids
 * (tests/accessibility-report.test.ts holds them together), and the route
 * sweep (scripts/verify-contrast.ts) passes an axe finding only when an
 * entry here names its rule and element. Fix a failure, then delete its
 * entry and its row in the report.
 */
export type KnownFailure = {
  id: string;
  /** Success criteria of WCAG 2.2, levels A and AA. */
  criteria: readonly string[];
  what: string;
  /** Where to fix it, from `amp/`. */
  where: string;
  /** An axe rule that reports it, and the elements it may name. */
  axe?: { rule: string; target: RegExp };
};

export const knownFailures: readonly KnownFailure[] = [
  {
    id: "film-captions",
    criteria: ["1.2.2"],
    what: "The lesson film player has no captions.",
    where: "film/player.ts",
  },
  {
    id: "film-description",
    criteria: ["1.2.3", "1.2.5"],
    what: "Lesson films have no audio description, and the transcript holds the narration only.",
    where: "film/player.ts, src/library/watch-page.tsx",
  },
  {
    id: "figure-text",
    criteria: ["1.1.1"],
    what: "Some problem figures say only their labels, not what is drawn.",
    where: "src/math/scene/layout.ts (describeScene) and each figure's generator",
  },
  {
    id: "composer-step-name",
    criteria: ["2.5.3"],
    what: "The shape builder's step buttons have a name that leaves out the words they show.",
    where: "src/web/ShapeComposerInput.tsx:347",
    axe: { rule: "label-content-name-mismatch", target: /aria-label="Step |aria-current="step"|shape-stage-tabs/ },
  },
  {
    id: "week-line-name",
    criteria: ["2.5.3"],
    what: "The lines under a child on the family's home have a name that leaves out words they show.",
    where: "src/web/features/family (data-focus-line)",
    axe: { rule: "label-content-name-mismatch", target: /data-focus-line/ },
  },
];
