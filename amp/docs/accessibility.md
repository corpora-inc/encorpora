# AMP accessibility report

AMP measured against the [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/), levels A and AA: 55 success criteria.

**Self-assessment, no outside tester.** An AI agent working for Corpora Inc. ran the checks, read the code and wrote this. No screen-reader user has tested AMP for this report, and no screen reader was run. The checks read the names, roles and announcements the browser hands to one.

| Status | Level A | Level AA | Together |
|---|---|---|---|
| Supports | 16 | 14 | 30 |
| Partially supports | 11 | 8 | 19 |
| Does not support | 2 | 1 | 3 |
| Not applicable | 2 | 1 | 3 |

## What was tested

| | |
|---|---|
| Product | AMP's web app, `main` at `b8ed59e2e`, served locally with made-up people. Failures fixed in the change that added this report are named as fixed |
| Date | December 22, 2026 |
| Browser | Chromium, headless, through Playwright |
| Sizes | 1280 × 800; 320 × 568; 320 × 256, which is a 1280 × 1024 window at 400% zoom |
| Themes | By hand in light. Text contrast in light and dark, and in both of AMP's looks (Calm and Colorful) |
| Screens by hand | The landing page, sign-in, sign-up, the start of the free try, the public skill map; a family's home, menu, a child's page, workbooks, settings and account; the first problem without an account; practice and its result with typed, choice, card, step, dropdown, grid, trend line and shape answers; a lesson film; a class's today, students, gradebook and workbooks |
| Text contrast | `npm run test:contrast` measures the text of the family's screens, the child's practice and its results at 390 and 1280 px, with hover, press and focus. It passed in CI on `0ea96237e`. With axe's other rules added, it was run in light at 390 px and in dark at 1280 px: 44 states each |
| Math and figures | One problem of each of AMP's 1,617 problem types |

How: **automated** is [axe-core](https://github.com/dequelabs/axe-core) 4.14 with its rules for WCAG 2.0 to 2.2, A and AA, or a measurement; **by hand** is the keyboard alone, the names and roles read out of the browser, a narrow window and wider text spacing, driven by a script and read by the agent; **code** is reading the source.

Not tested: VoiceOver, NVDA, JAWS or TalkBack; a person with a disability; Safari and Firefox; the iPhone, iPad and Android apps; the arcade's games; the open library's pages, except their film transcript in the code; paying on Stripe's own page; every seed of a problem type; workbook PDFs, and marking a workbook on screen; answers by peg board, line plot and counters, which were read in the code only.

Terms: **Supports**, no failure was found by the method named. **Partially supports**, some part fails or was not checked. **Does not support**, most of what the criterion covers fails. **Not applicable**, AMP has nothing it applies to.

## Perceivable

| Criterion | Level | Status | What was seen |
|---|---|---|---|
| 1.1.1 Non-text Content | A | Partially supports | All 5,165 formulas in one problem of each type carry MathML, a text form of the math (automated), and practice exposes it as math (by hand). Figures carry a sentence saying what they show, but 15 of the 363 problem types drawn with the scene kit say only the labels in the picture: `figure-text`. |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | Not applicable | AMP's films have both picture and narration (code). |
| 1.2.2 Captions (Prerecorded) | A | Does not support | The lesson film player has no captions: `film-captions`. The film on the landing page has them, on from the start (code). |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A | Does not support | No film has an audio description. A film's public page prints its narration, which does not say what the picture shows: `film-description` (code). |
| 1.2.4 Captions (Live) | AA | Not applicable | AMP has no live audio or video. |
| 1.2.5 Audio Description (Prerecorded) | AA | Does not support | No film has an audio description: `film-description` (code). |
| 1.3.1 Info and Relationships | A | Partially supports | Headings, main regions, labels, lists, fieldsets and math are marked up as such on the screens tested (by hand). Some boxes were named without a role: a chart's days, since fixed, and `practice-box-role` (automated). |
| 1.3.2 Meaningful Sequence | A | Supports | The browser's reading order follows the screen's order on the screens tested (by hand). |
| 1.3.3 Sensory Characteristics | A | Supports | The app's own instructions name controls by their words (code). In one problem of each type, 12 with a figure use a word such as "top" or "below"; each names a labeled or described part, not a control (automated search, then read). |
| 1.3.4 Orientation | AA | Supports | The web app works upright and sideways; no screen asks for the device to be turned (code). |
| 1.3.5 Identify Input Purpose | AA | Supports | Email, password, new password, one-time code, given name, family name, phone and organization fields carry their autocomplete purpose (code). |
| 1.4.1 Use of Color | A | Partially supports | A right, wrong or skipped answer has a mark and words, a field's error an icon and words (by hand and code). No problem's wording asks for a color: 3 name one, as a thing's name (automated search, then read). Colors that tell parts of a figure or a chart apart were not checked. |
| 1.4.2 Audio Control | A | Supports | No film or sound longer than three seconds starts by itself (code). |
| 1.4.3 Contrast (Minimum) | AA | Partially supports | No text below 4.5:1, or 3:1 when large, on the screens and states of the contrast check, in both themes (automated). Text over a gradient is not measured, which takes in a problem's words in the Colorful look: `colorful-gradient`. |
| 1.4.4 Resize Text | AA | Supports | At 400% zoom, twice what the criterion asks, the screens tested keep their text and controls, except the full product name beside "AMP" in the free try's header (by hand). |
| 1.4.5 Images of Text | AA | Supports | Formulas, figure labels and film titles are drawn as text. The landing page's slides are pictures of AMP's own screens, shown as pictures (code). |
| 1.4.10 Reflow | AA | Partially supports | At 320 px wide every screen tested scrolls one way only; at 320 × 256 a practice answer is reached by scrolling, and entered in its own sheet (by hand). The free try's header cuts the full product name: `try-header-name`. |
| 1.4.11 Non-text Contrast | AA | Partially supports | A field's edge has 3.4:1 against the page in light and 4.4:1 in dark (computed from the colors). Icons, chart marks and figure lines were not measured. |
| 1.4.12 Text Spacing | AA | Partially supports | With WCAG's spacing set, one text is cut on the family's home: `area-title-spacing`. No other was newly cut on the screens tested, practice and class screens among them (by hand). |
| 1.4.13 Content on Hover or Focus | AA | Partially supports | Definitions, information notes and menus open on a press (code). A chart's tip opens under the mouse and closes when the mouse moves onto it: `chart-tips` (code). Escape closes it. |

## Operable

| Criterion | Level | Status | What was seen |
|---|---|---|---|
| 2.1.1 Keyboard | A | Supports | Eight kinds of answer were given, checked and left for the next problem with the keyboard alone: typed, choice, cards, lines put in order, dropdowns, a grid of points, a trend line and the shape builder (by hand). Tab reached every control of the other screens tested. Peg board, line plot and counters have keys for each step (code). |
| 2.1.2 No Keyboard Trap | A | Supports | Tab left every screen and answer kind tested at its end, the coordinate grid too, and Escape closed the menu and the film's speed list (by hand). |
| 2.1.4 Character Key Shortcuts | A | Supports | The one place found with letter keys, the shape builder's R and F, listens only while focus is in it (code). |
| 2.2.1 Timing Adjustable | A | Partially supports | Practice sets no time limit, and an error stays until it is dismissed (code). Time earned for the games runs down, and was not assessed. |
| 2.2.2 Pause, Stop, Hide | A | Partially supports | The landing page's moving pictures have a Pause button (by hand). A class's live board has none for its updates: `live-board-pause` (code). |
| 2.3.1 Three Flashes or Below Threshold | A | Supports | The one flash found, on a right answer in the Colorful look, plays once in half a second (code). |
| 2.4.1 Bypass Blocks | A | Supports | There is no "skip" link. The screens tested have a main region and headings to jump by, and few stops come before them (by hand). |
| 2.4.2 Page Titled | A | Partially supports | Each public, family and practice screen tested has its own title, such as "Today" or "Math Practice" (by hand). A class's screens shared one title, since fixed; a school's other screens still do: `school-titles`. |
| 2.4.3 Focus Order | A | Supports | Focus follows the reading order. A new problem puts it on the question or its answer field, and a checked answer on Next (by hand). A dialog returns it to what opened it (code). |
| 2.4.4 Link Purpose (In Context) | A | Supports | Each link on the screens tested says where it goes, alone or with its sentence (by hand). |
| 2.4.5 Multiple Ways | AA | Partially supports | Skills are reached by the map, by search and by grade (by hand on the public map). Other pages are reached by tabs, the menu and links (by hand); a second way to each was not checked. |
| 2.4.6 Headings and Labels | AA | Supports | Headings and labels name their subject on the screens tested (by hand). |
| 2.4.7 Focus Visible | AA | Supports | A picture of each control with and without focus, with motion stopped, differed at every stop on the screens tested (by hand). |
| 2.4.11 Focus Not Obscured (Minimum) | AA | Supports | No stop was wholly covered on the screens tested at 1280 × 800, nor on the family's home and account at 320 × 568 (by hand). |
| 2.5.1 Pointer Gestures | A | Supports | Slides change by buttons as well as by a swipe, and no answer needs a path or two fingers (code). |
| 2.5.2 Pointer Cancellation | A | Partially supports | Controls act when the press ends, and a dragged piece let go outside its place goes back (code). The calculator closes as a press outside it starts: `calculator-press` (code). |
| 2.5.3 Label in Name | A | Partially supports | Axe names four kinds of control whose name leaves out or rewords words they show: `composer-step-name`, `level-row-name`, `blank-name`, `select-name` (automated). |
| 2.5.4 Motion Actuation | A | Not applicable | Nothing is worked by moving the device (code). |
| 2.5.7 Dragging Movements | AA | Supports | Every answer that can be dragged can also be tapped: cards tap into boxes, rows have up and down buttons, points and pieces are placed with a tap, a line's handles have arrow buttons (code). |
| 2.5.8 Target Size (Minimum) | AA | Supports | Every control reached on the screens tested is at least 24 px high and wide, and nearly all 44. The links that are smaller, such as "Terms", stand in a line of text, or clear of others (by hand and automated). |

## Understandable

| Criterion | Level | Status | What was seen |
|---|---|---|---|
| 3.1.1 Language of Page | A | Supports | Each screen tested is marked as English (by hand). |
| 3.1.2 Language of Parts | AA | Supports | AMP is in English only (code). |
| 3.2.1 On Focus | A | Supports | Moving focus through the screens tested changed no screen (by hand). |
| 3.2.2 On Input | A | Partially supports | Choosing an answer does not send it; Check does (code). Choosing a birth year saves a child being added, and not every field was tried. |
| 3.2.3 Consistent Navigation | AA | Supports | One bar and one menu serve the family's screens and one the class's, each in one order (by hand). |
| 3.2.4 Consistent Identification | AA | Supports | Close, Check, Next, Hint and the menu are one shared control each (code). |
| 3.2.6 Consistent Help | A | Supports | Where the support address shows, it is at the end of the page (by hand on the landing, sign-in and sign-up pages, otherwise code). |
| 3.3.1 Error Identification | A | Supports | A field left wrong says so in words beside it, and its message is tied to it. An answer that cannot be read as a number is said above its field (code). |
| 3.3.2 Labels or Instructions | A | Supports | Each field on the screens tested has a label; a password's length is said before it is typed (by hand). |
| 3.3.3 Error Suggestion | AA | Supports | Messages say what to enter, such as "Enter a number, decimal, or fraction such as 3/4." (code). |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | Partially supports | An answer can be changed until Check (code). Paying and deleting a record were not walked. |
| 3.3.7 Redundant Entry | A | Partially supports | An email typed at sign-in is kept on the way to sign-up and the reset (code). The longer forms were not walked. |
| 3.3.8 Accessible Authentication (Minimum) | AA | Supports | Password fields take a password manager and a paste, and a passkey or another account signs in without one (by hand and code). There is no puzzle. |

## Robust

| Criterion | Level | Status | What was seen |
|---|---|---|---|
| 4.1.2 Name, Role, Value | A | Partially supports | Every control on the screens tested has a name and a role; math reads as math, a grid says its range and its keys, and a blank says whether it is filled (by hand). Some boxes have a name and no role: `practice-box-role` (automated). |
| 4.1.3 Status Messages | AA | Partially supports | Counts, a placed point or piece, and waits are written into live regions as they change. An answer's result arrives with its region: `result-region` (by hand, by recording what each region received). |

## Known failures

One list, held in [`scripts/accessibility-known.ts`](../scripts/accessibility-known.ts).

| Id | Criteria | What fails | Where |
|---|---|---|---|
| `film-captions` | 1.2.2 | The lesson film player has no captions. | film/player.ts |
| `film-description` | 1.2.3, 1.2.5 | Lesson films have no audio description, and the transcript holds the narration only. | film/player.ts, src/library/watch-page.tsx |
| `figure-text` | 1.1.1 | Some problem figures say only their labels, not what is drawn. | src/math/scene/layout.ts (describeScene) and each figure's generator |
| `composer-step-name` | 2.5.3 | The shape builder's step buttons have a name that leaves out the words they show. | src/web/ShapeComposerInput.tsx:347 |
| `level-row-name` | 2.5.3 | A row of a level chart shows its scale's grades, which the row's name words differently. | src/web/ui/level-range/LevelRange.tsx:555 |
| `chart-tips` | 1.4.13 | A chart's tip that a mouse opens goes away when the mouse moves onto it. | src/web/features/school/classes/teacher-shared.tsx:177 (TipZone) |
| `area-title-spacing` | 1.4.12 | "Number & operations" is cut short on the family's home with WCAG's text spacing set. | src/web/features/learners/AreaRows.module.css:72 |
| `calculator-press` | 2.5.2 | The calculator closes when a press outside it starts, not when it ends. | src/web/Calculator.tsx:79 |
| `live-board-pause` | 2.2.2 | A teacher's live class board updates itself with no way to pause it, short of ending the session. | src/web/features/live/useLiveClass.ts:44 |
| `blank-name` | 2.5.3 | A blank to choose from (a step's reason, a digit) has a name that leaves out the word it shows. | src/web/StructuredWorkInput.tsx:203, src/web/MultiPartChoiceInput.tsx (BlankPicker) |
| `select-name` | 2.5.3 | A dropdown's button is named by its label alone; the value it shows is its description, not in its name. | src/web/ui/Select.tsx:140, src/web/ui/YearField.tsx |
| `try-header-name` | 1.4.10 | The free try's header cuts the full product name at 320 px. | src/web/features/try/TryScreen.tsx:417 |
| `result-region` | 4.1.3 | The result of an answer arrives together with its live region, which some screen readers do not announce. | src/web/PracticeWorkspace.tsx:1553 (feedback-head) |
| `practice-box-role` | 4.1.2 | Boxes in practice carry a name but no role: the problem, the keypad, a data set, the explanation. | src/web/PracticeWorkspace.tsx:1374 and 2028, src/web/Figure.tsx:254 |
| `colorful-gradient` | 1.4.3 | In the Colorful look a problem's words lie on a gradient, whose contrast no check measures. | scripts/verify-contrast.ts:152 |
| `school-titles` | 2.4.2 | A school's own screens, outside its classes, share one page title. | src/analytics/page-titles.ts (appPageTitle) |

## What keeps this true

`tests/accessibility-report.test.ts` fails when a criterion is missing, when the counts are wrong, when this page and the list disagree, or when a criterion with a known failure is reported as "Supports". `npm run test:contrast`, which measures text contrast on every screen and state it visits, also runs axe's other WCAG A and AA rules there, and fails on a finding that is not in the list above.

When you fix a failure, delete it from the list and from this page, and change the criterion's row to what you then saw.
