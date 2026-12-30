# Curriculum-guided mixed practice

Teachers can choose the unit, topic or lesson their class is studying. AMP adjusts new mixed practice for each learner, balancing earlier skills, the current lesson and general practice. Teachers can check the suggested matches against their own materials before saving. The suggestions are under review.

## Set the class focus

1. In school **Settings**, choose a **Curriculum default**. A class can follow it, choose a different edition or choose **None** to opt out. The default alone leaves practice unchanged.
2. On a class’s **Today** page, open **Current math**. Choose the edition and course. Pick the whole module or unit, or narrow the focus to a topic or lesson. Check the suggested skills, problem types and any partial matches before saving.
3. Use **Prev** and **Next** to move between mapped items at the same level, including across units. They step over a lesson with no practice (an unmatched lesson, an assessment, a number the index omits) to the nearest one that has it, and the bar names the lesson reached. Pause to suspend guidance and resume to restore it. Choose **No current lesson** to clear the focus while keeping the curriculum.
4. The focus applies to new mixed practice on any device, new mixed offline packs and new mixed workbooks. It persists until changed or the class term ends. Already served items, downloaded packs and reprints keep their original content.

[Phone view](reviews/class-curriculum/editor-390-light.png) · [Class page](reviews/class-curriculum/today-1280-dark.png) · [School settings](reviews/class-curriculum/school.png)

## Edition coverage

A listed lesson has a known address. A candidate indicates a proposed component skill. A range suggestion uses a skill chosen for a group of lessons. Teachers can check its fit before saving. A reviewed entry has a recorded task check. A gap has no suitable target. The table counts lesson addresses, including repeated activities and alternate courses. The recorded IM checks are AI-assisted. No independent educator verification or learning effect is implied.

| US curriculum | Courses | Listed | Task checked | Candidates | Range suggestions | Gaps among listed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Eureka Math, original 2015 | 13 | 1,766 | 0 | 1,766 | 0 | 0 |
| Eureka Math², second edition 2027 | 9 | 1,001 | 0 | 188 | 807 | 6 |
| IM® K–12 Math, 2019–2021 | 15 | 2,123 | 87 | 2,006 | 0 | 30 |
| Saxon Math, 21 books | 21 | 2,698 | 0 | 2,488 | 20 | 190 |

- **Original Eureka** uses [Online Math Learning](https://www.onlinemathlearning.com/common-core-math-worksheets.html) course indexes and [UnboundEd](https://lessons.unbounded.org/math/precalculus) for precalculus. The [grade 4 and 5 guide](lesson-practice.md) supplies 302 specific practice and review pairs. Other courses use proposed lesson ranges. The K–8 courses list 1,314 lessons. Four high school courses account for the other 452. Confirm combined and non-instructional lessons against the exact edition.
- **Eureka Math²** combines lesson examples from [EdReports](https://edreports.org/reports/overview/great-minds-pbc-eureka-math-2nd-edition-2027/) with [numbered references in 2027 state guides](../src/curriculum/alignment/squared-scope.ts). Teachers can select 995 of the 1,001 listed lessons, including all 142 listed for grade 4 and 135 for grade 5. Kindergarten and grade 1 have only scattered examples. State versions can differ. Check the Module 1 Teach ISBN in the picker and compare the suggested skill with the local lesson. Within a module, pick a lesson directly by number. Topic choices include only lessons with a documented topic. Prev and Next follow lesson numbers across topics and step over a number the index omits.
- **IM** includes the numbered English lessons for the original course series, accelerated courses and Algebra 1 Supports. See the [source credits and gap list](../src/curriculum/alignment/im/README.md). [Illustrative Mathematics](https://illustrativemathematics.org/licensing-information/) identifies this series as CC BY 4.0 and requires separate permission for commercial use of v.360 titles.
- **Saxon Math** lists Math K, 1, 2 and 3, Math 5/4, 6/5, 7/6 and 8/7, Algebra 1/2, Algebra 1 (3rd and 4th editions), Geometry, Algebra 2 (3rd and 4th editions), Advanced Mathematics, Intermediate 3, 4 and 5 and Course 1, 2 and 3 by lesson number, in tens, each ten with its investigation where the book has one. The picker names four runs of books: homeschool K to 3, Math 5/4 to Algebra 1/2, Algebra 1 and up, and the school editions. A lesson the book titles only "Assessment" is listed and gets no practice. Matches were proposed from the lesson titles alone. A range suggestion borrows the skill of the lesson before it. See the [source credits, coverage per book and gap list](../src/curriculum/alignment/saxon/README.md). AMP is not affiliated with or endorsed by the publisher.

## How selection works

The catalog compiler validates a course tree and aggregates links from descendants. An explicit target names an AMP skill and can narrow practice to particular problem types. The compiler follows prerequisites recursively and adds immediate successors and connected skills. It caches that expansion per node. Inferred links never establish lesson coverage or confer credit.

After placement, AMP recalculates [lesson readiness](../src/learning/lesson-readiness.ts) for each new mixed-practice request. The [practice policy](../src/learning/practice-policy.ts) sets probabilities for eligible draws. A short session can vary.

| Evidence | How practice changes |
| --- | --- |
| The student needs earlier skills | About 80% of practice can go toward the lesson and its prerequisites combined. AMP favors the earlier skills when the lesson is difficult for the learner. |
| The student answers earlier questions independently | More of that share moves to the lesson. As the learner approaches readiness, the lesson itself can receive about 80% of practice. |
| The student shows consistent success across the lesson | Lesson practice gradually falls toward 20%. A reachable next step can receive up to 10%, with the rest going to general practice. |

AMP estimates readiness from the distance to the student’s working level and the most recent five answers on each relevant skill or problem type. More recent answers carry more weight. Each unfinished target can pass part of its share to its own prerequisites. A correct lesson answer never awards credit for earlier skills.

To start reducing lesson practice, every target needs at least four independent successes in its last five attempts, including its latest attempt. Five further independent successes across the qualified targets complete the transition to review. Help and partial credit do not count as independent success. Mistakes can bring the focus back. Evidence follows the learner’s current practice history and resets when that history is reset.

Distinct goals from active classes share attention equally. If no match is eligible, AMP uses the ordinary mix. Placement, warm-ups, recovery after a skip, explicit skill choices and SAT practice keep their own selection rules. New offline packs respect working-level limits and avoid duplicate problem types. Paper workbooks use a separate seeded preference within eligible bands and preserve explicit choices. See the [selection model](pathway-selection.md) for how AMP estimates working levels.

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

The last command returns a nonzero status for an incomplete edition. Set `inventoryVerified` only after reconciling the independent inventory. Missing courses, uncovered instructional leaves, unresolved targets and absent review references keep the review flag visible. No publisher content is fetched during practice.

## Configure the catalog

The teacher controls are included by default. When `AMP_CURRICULUM_EDITIONS` is unset, the server offers the editions above as suggestions. To limit the list, set it to comma-separated IDs from `eureka-original-2015`, `eureka-squared-2027`, `im-k12-2021`, `amp-upper-math` and `saxon-math`. Use `off` to disable the catalog and guidance for new work without erasing class choices. A build with `VITE_AMP_CURRICULUM=0` hides the controls only.

For local development, follow the [AMP setup](../README.md) with a school database. Development authentication or test mode allows `AMP_CURRICULUM_PREVIEW=1` to include additional editions for review. An edition with unreviewed lessons and outside the suggested set stays out of production even when `AMP_CURRICULUM_EDITIONS` names it.

## Storage and verification

School and class choices use `amp_scope_settings`. A saved focus binds to the class session, effective edition, selection generation and mapping revision. An edition switch cannot silently move a class to another edition’s identically numbered lesson. A stale write returns HTTP 409. Rollover carries curriculum defaults and drops the focus. Only active enrollments count, in the school’s timezone. One query resolves the learner’s classes per new batch. If there are active goals, one additional query gathers the relevant outcomes for all of them. No class lookup runs with guidance disabled.

The manifest, course tree and lesson details have separate read endpoints below `/api/v1/curricula`. School settings use the existing role checks for `GET` and `PUT` at `/api/v1/school/orgs/:org/curriculum` and `/api/v1/school/classes/:class/curriculum`. A write sends the last read version, an edition ID, `inherit` or null, and the focus or null. The change log contains the scope and settings. No student roster is copied into the catalog.

Use a disposable local PostgreSQL test database named by `AMP_TEST_DATABASE_URL`. The browser test also needs Playwright Chromium.

```sh
node --import tsx --test tests/curriculum-*.test.ts tests/im-alignment.test.ts tests/lesson-guide.test.ts
node --import tsx --test tests/schools-curriculum.integration.ts
npm run test:class-curriculum-ui
```
