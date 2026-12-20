# Curriculum-guided mixed practice

A class can choose a current unit, topic or lesson. AMP gives extra weight to relevant work within each learner’s existing practice choices. Students who need earlier skills can practice prerequisites. Students ready for more can see related work and next steps. Everyone continues to get a general mix. No edition is enabled for production.

## Try the teacher controls locally

Use the [AMP development setup](../README.md) with a local school database. Run these in separate terminals from the AMP directory.

```sh
AMP_AUTH_MODE=development AMP_CURRICULUM_PREVIEW=1 npm run dev:api
VITE_AMP_CURRICULUM=1 npm run dev
```

1. In school **Settings**, choose a **Curriculum default**. A class can follow it, choose a different edition or choose **None** to opt out. The default alone leaves practice unchanged.
2. On a class’s **Today** page, open **Current math**. Choose the edition and course. Pick the whole module or unit, or narrow the focus to a topic or lesson. Check the suggested skills, problem types and any partial matches before saving.
3. Use **Prev** and **Next** to move between mapped items at the same level, including across units. Pause to suspend guidance and resume to restore it. Choose **No current lesson** to clear the focus while keeping the curriculum.
4. The focus applies to new mixed practice on any device, new mixed offline packs and new mixed workbooks. It persists until changed or the class term ends. Already served items, downloaded packs and reprints keep their original content.

[Phone view](reviews/class-curriculum/editor-390-light.png) · [Class page](reviews/class-curriculum/today-1280-dark.png) · [School settings](reviews/class-curriculum/school.png)

## Edition coverage

A listed lesson has a known address. A candidate indicates a proposed component skill. A range suggestion uses a skill chosen for a group of lessons. Teachers can check its fit before saving. A reviewed entry has a recorded task check. A gap has no suitable target. The table counts lesson addresses, including repeated activities and alternate courses. The recorded IM checks are AI-assisted. No independent educator verification or learning effect is implied.

| US curriculum | Courses | Listed | Task checked | Candidates | Range suggestions | Gaps among listed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Eureka Math, original 2015 | 13 | 1,766 | 0 | 1,766 | 0 | 0 |
| Eureka Math², second edition 2027 | 9 | 1,001 | 0 | 188 | 807 | 6 |
| IM® K–12 Math, 2019–2021 | 15 | 2,123 | 87 | 2,006 | 0 | 30 |

- **Original Eureka** uses [Online Math Learning](https://www.onlinemathlearning.com/common-core-math-worksheets.html) course indexes and [UnboundEd](https://lessons.unbounded.org/math/precalculus) for precalculus. The [grade 4 and 5 guide](lesson-practice.md) supplies 302 specific practice and review pairs. Other courses use proposed lesson ranges. The K–8 courses list 1,314 lessons. Four high school courses account for the other 452. Confirm combined and non-instructional lessons against the exact edition.
- **Eureka Math²** combines lesson examples from [EdReports](https://edreports.org/reports/overview/great-minds-pbc-eureka-math-2nd-edition-2027/) with [numbered references in 2027 state guides](../src/curriculum/alignment/squared-scope.ts). Teachers can select 995 of the 1,001 listed lessons, including all 142 listed for grade 4 and 135 for grade 5. Kindergarten and grade 1 have only scattered examples. State versions can differ. Check the Module 1 Teach ISBN in the picker and compare the suggested skill with the local lesson. Within a module, pick a lesson directly by number. Topic choices include only lessons with a documented topic. Prev and Next follow lesson numbers across topics and skip gaps.
- **IM** includes the numbered English lessons for the original course series, accelerated courses and Algebra 1 Supports. See the [source credits and gap list](../src/curriculum/alignment/im/README.md). [Illustrative Mathematics](https://illustrativemathematics.org/licensing-information/) identifies this series as CC BY 4.0 and requires separate permission for commercial use of v.360 titles.

## How selection works

The catalog compiler validates a course tree and aggregates links from descendants. An explicit target names an AMP skill and can narrow practice to particular problem types. The compiler follows prerequisites recursively and adds immediate successors and connected skills. It caches that expansion per node. Inferred links never establish lesson coverage or confer credit.

The teacher chooses a lesson or unit. After placement, AMP sets the [focus](../src/learning/lesson-focus.ts) separately for each student on each new mixed-practice request.

| Student evidence | Chance on an eligible draw |
| --- | --- |
| A prerequisite needs work | 80% on reachable prerequisites. AMP starts near the lesson and steps back after repeated trouble or when a skill is above the student's working level. |
| Prerequisites are ready | 80% on the lesson's unfinished skills or specific problem types. |
| All lesson targets are ready for review | 20% on the lesson. Of the other 80%, 10 percentage points favor a reachable next step when available. |

Two consecutive correct answers without help usually clear a prerequisite for lesson practice. If the next step is out of reach, AMP can continue the earlier step until it is ready for review. A skill target uses AMP’s review-ready status. For a specific problem type, AMP looks at the last five answers to that type in the current practice history. At least four, including the latest, must be independently correct. Help and partial credit do not count as independent success. A miss can bring the focus back. Practicing a skill never awards credit for its prerequisites.

The [practice policy](../src/learning/practice-policy.ts) sets probabilities, so short sessions vary. The ordinary mix includes review, support and level checks. Distinct active class goals share attention equally. If there is no suitable match, AMP uses the ordinary mix. Existing problems and saved offline packs keep their original selections. New offline packs also avoid duplicate problem types.

Placement, warm-ups, recovery after a skip, explicit skill choices and SAT practice keep their own selection rules. Paper workbooks use a separate seeded preference within eligible bands and preserve explicit choices. See the [selection model](pathway-selection.md) for how AMP estimates working levels.

## Author and check a mapping

1. Add an edition factory in [catalog.ts](../src/curriculum/alignment/catalog.ts). Supply a stable edition ID, revision, publisher, jurisdiction, language, year, source, rights and attribution. Use new edition IDs if the meaning of a location changes.
2. Inventory the courses and instructional leaves independently of the mapping. Use parent IDs and sibling order for arbitrary nesting. Mark non-instructional locations explicitly. Record known gaps without a target so the picker can skip them.
3. Map actual tasks to active skill and problem type IDs. A shared standard is a lead for review. A partial match must describe the practiced component or teacher step. Record a review reference for each checked match. Check the selected problem generators across their variants.
4. Run the audit. The JSON output includes sources, unresolved lesson addresses, unmapped AMP skills, problem types and standards, and reverse indexes. Skill-level links include every eligible problem type in that skill. Related standards include AMP skill references and Georgia grade 4 associations for explicitly matched problem types. A related standard does not certify lesson coverage.

```sh
npm run audit:curriculum
npm run --silent audit:curriculum -- --edition im-k12-2021 --json > /tmp/amp-im-review.json
npm run audit:curriculum -- --edition im-k12-2021 --require-ready
```

The last command returns a nonzero status for an incomplete edition. Set `inventoryVerified` only after reconciling the independent inventory. Missing courses, uncovered instructional leaves, unresolved targets and absent review references keep an edition in preview. Production requires an explicit comma-separated `AMP_CURRICULUM_EDITIONS` allowlist of ready editions and a web build with `VITE_AMP_CURRICULUM=1`. Removing an edition from the server list disables guidance for new work. Local preview requires development authentication or test mode. No publisher content is fetched during practice.

## Storage and verification

School and class choices use `amp_scope_settings`. A saved focus binds to the class session, effective edition, selection generation and mapping revision. An edition switch cannot silently move a class to another edition’s identically numbered lesson. A stale write returns HTTP 409. Rollover carries curriculum defaults and drops the focus. Only active enrollments count, in the school’s timezone. A single query resolves all of a learner’s classes per new batch. No class lookup runs with guidance disabled.

The manifest, course tree and lesson details have separate read endpoints below `/api/v1/curricula`. School settings use the existing role checks for `GET` and `PUT` at `/api/v1/school/orgs/:org/curriculum` and `/api/v1/school/classes/:class/curriculum`. A write sends the last read version, an edition ID, `inherit` or null, and the focus or null. The change log contains the scope and settings. No student roster is copied into the catalog.

Use a disposable local PostgreSQL test database named by `AMP_TEST_DATABASE_URL`. The browser test also needs Playwright Chromium.

```sh
node --import tsx --test tests/curriculum-*.test.ts tests/im-alignment.test.ts tests/lesson-guide.test.ts
node --import tsx --test tests/schools-curriculum.integration.ts
npm run test:class-curriculum-ui
```
