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
  /** An axe rule that reports it, and the opening tag it names. */
  axe?: { rule: string; html: RegExp };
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
    axe: {
      rule: "label-content-name-mismatch",
      html: /aria-label="Step \d: /,
    },
  },
  {
    id: "level-row-name",
    criteria: ["2.5.3"],
    what: "A row of a level chart shows its scale's grades, which the row's name words differently.",
    where: "src/web/ui/level-range/LevelRange.tsx:555",
    axe: { rule: "label-content-name-mismatch", html: /data-level-row=/ },
  },
  {
    id: "chart-tips",
    criteria: ["1.4.13"],
    what: "A chart's tip that a mouse opens goes away when the mouse moves onto it.",
    where: "src/web/features/school/classes/teacher-shared.tsx:177 (TipZone)",
  },
  {
    id: "area-title-spacing",
    criteria: ["1.4.12"],
    what: "\"Number & operations\" is cut short on the family's home with WCAG's text spacing set.",
    where: "src/web/features/learners/AreaRows.module.css:72",
  },
  {
    id: "calculator-press",
    criteria: ["2.5.2"],
    what: "The calculator closes when a press outside it starts, not when it ends.",
    where: "src/web/Calculator.tsx:79",
  },
  {
    id: "live-board-pause",
    criteria: ["2.2.2"],
    what: "A teacher's live class board updates itself with no way to pause it, short of ending the session.",
    where: "src/web/features/live/useLiveClass.ts:44",
  },
  {
    id: "blank-name",
    criteria: ["2.5.3"],
    what: "A blank to choose from (a step's reason, a digit) has a name that leaves out the word it shows.",
    where: "src/web/StructuredWorkInput.tsx:203, src/web/MultiPartChoiceInput.tsx (BlankPicker)",
    axe: { rule: "label-content-name-mismatch", html: /id="radix-/ },
  },
  {
    id: "select-name",
    criteria: ["2.5.3"],
    what: "A dropdown's button is named by its label alone; the value it shows is its description, not in its name.",
    where: "src/web/ui/Select.tsx:140, src/web/ui/YearField.tsx",
    axe: { rule: "label-content-name-mismatch", html: /aria-haspopup="listbox"/ },
  },
  {
    id: "device-name",
    criteria: ["2.5.3"],
    what: "On a phone, the child page's \"On another device\" button shows shorter words than its name holds.",
    where: "src/web/features/family/Child.tsx:373",
    axe: {
      rule: "label-content-name-mismatch",
      html: /aria-label="Practice on another device/,
    },
  },
  {
    id: "try-header-name",
    criteria: ["1.4.10"],
    what: "The free try's header cuts the full product name at 320 px.",
    where: "src/web/features/try/TryScreen.tsx:417",
  },
  {
    id: "result-region",
    criteria: ["4.1.3"],
    what: "The result of an answer arrives together with its live region, which some screen readers do not announce.",
    where: "src/web/PracticeWorkspace.tsx:1553 (feedback-head)",
  },
  {
    id: "practice-box-role",
    criteria: ["4.1.2"],
    what: "Boxes in practice carry a name but no role: the problem, the keypad, a data set, the explanation.",
    where: "src/web/PracticeWorkspace.tsx:1374 and 2028, src/web/Figure.tsx:254",
  },
  {
    id: "colorful-gradient",
    criteria: ["1.4.3"],
    what: "In the Colorful look a problem's words lie on a gradient, whose contrast no check measures.",
    where: "scripts/verify-contrast.ts:152",
  },
  {
    id: "school-titles",
    criteria: ["2.4.2"],
    what: "A school's own screens, outside its classes, share one page title.",
    where: "src/analytics/page-titles.ts (appPageTitle)",
  },
];

/** Whether an axe finding is one the report already records as open. */
export const isKnownAxeFinding = (rule: string, html: string) =>
  knownFailures.some(
    ({ axe }) => axe?.rule === rule && axe.html.test(html),
  );
