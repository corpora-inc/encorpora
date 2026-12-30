# Four upper-level mathematics courses

## Find a course in AMP

In Pathways, choose **Browse skills** and select a course. In Inventory, use **By grade** or search by name. Search accepts **AQR**, **Financial Algebra**, **Discrete Mathematics** and **Precalculus**. Open a lesson to see an example or select a problem type for focused practice. Return to mixed practice to work across the graph.

Each course draws from several levels. A student comparing investment returns may need to revisit signed numbers and percentage change. A student working on polar graphs may need to revisit angle measure. A prerequisite identifies earlier reasoning that can help. A unit groups related questions for teaching. The first unit is one possible starting point.

| Course guide | What to check beyond a scored answer |
| --- | --- |
| [Advanced Quantitative Reasoning](../src/curriculum/aqr.ts) | Use the Texas expectations to examine sampling, modeling assumptions, data displays and a written defense of a decision. |
| [Financial Algebra](../src/curriculum/financial-algebra.ts) | Use Florida’s financial literacy benchmarks to check dates, fees, assumptions and the consequences of changing a condition. Dollar amounts and rates are hypothetical. |
| [Discrete Mathematics](../src/curriculum/discrete-guide.ts) | Use Florida’s Discrete Mathematics Honors benchmarks to check constructions, explanations and proofs. Compare the [assessment evidence](discrete/assessment.md) with the questions a student has actually answered. |
| [Precalculus](../src/curriculum/precalculus-extension.ts) | Connect a table, a graph and an equation. The guide distinguishes the three AP exam units from additional topics and extensions. |

The guides link objectives to related problem types. A match identifies a practice opportunity. Use the separate transfer tasks and scoring criteria to evaluate independent reasoning. The size of a collection gives no information about how often a topic appears on an exam.

## Try an investigation

Open a lesson in Pathways and expand a question under **Investigate on your own**. Work on paper or in a spreadsheet. Open **Check your reasoning** to review your assumptions and calculations. For example, the trail problem asks for two maps. On one, a traveler needs a short trip between two stops. On the other, a construction crew needs to connect every stop. Explain how you know each choice is best.

The same questions appear at the end of each unit in the student book. Some Precalculus lessons also link to independent investigations for drawing, fitting and justifying models. A teacher can use the worked solutions and scoring criteria in the teacher guide. Opening a question or reviewing a check does not record mastery.

## Focus a class

In the class curriculum settings, choose **AMP · Upper-level mathematics**, then choose a course. Select a whole-course review, a unit or a single lesson. A student can work on any of these without completing the preceding units. Pausing a focus keeps the selection for later. The ordinary mixed practice queue also works without a course.

A class focus gives selected work and its prerequisites a larger chance of appearing. For example, reaching every stop at minimum cost requires comparing available edges. If the learner struggles to trace connections, AMP can return to identifying endpoints and counting links. The learner can also keep seeing other mathematics. The [readiness rules](../src/learning/lesson-readiness.ts) follow the prerequisite graph, even when a prerequisite belongs to the same course. Independent answers move each problem type toward review separately in a course or unit. A hint-assisted answer cannot count as an independent win. Selecting a course awards no mastery.

### How to read the weights

The [practice plans](../src/curriculum/alignment/upper-math.ts) give the initial relative shares among eligible targets. The actual probabilities also depend on the learner’s recent answers, available problem formats and the distance to each skill. The following choices describe AMP’s instructional design. They cannot predict a student's test score.

- **Advanced Quantitative Reasoning.** Split each Texas content expectation’s share among its linked problems. Evaluate mathematical processes throughout the course. The [component audit](../src/curriculum/aqr-audit.ts) separates short responses from tasks requiring explanation or investigation. The statistics review divides attention equally among four task groups drawn from the [2025 AP Statistics free response](https://apcentral.collegeboard.org/media/pdf/ap25-frq-statistics.pdf). It covers comparing distributions, sampling, repeated events and weighted summaries. It omits formal inference.
- **Financial Algebra.** Use one share per content code across Florida course 1200384 and the additional financial literacy benchmarks. The [financial decisions review](financial-algebra/README.md) uses the midpoints of the four content ranges in [OECD’s PISA framework, Table 3.1](https://www.oecd.org/en/publications/pisa-2022-assessment-and-analytical-framework_dfe0bf9c-en/full-report/component-4.html). The initial shares are 30% for money and transactions, 25% for planning, 25% for risk and 20% for the financial landscape. The spreadsheet lab tests whether students can build and defend a model.
- **Discrete Mathematics.** Each skill has a baseline. [Six marked papers](discrete/assessment.md) inform the relative emphasis for overlapping operations. Problem types for the same skill share its weight. The Florida course defines the core content. Use the [extension tasks](discrete/extensions.md) to compare alternative algorithms and proofs.
- **Precalculus.** The course includes all four [AP units](https://apcentral.collegeboard.org/courses/ap-precalculus) and additional AMP topics. The AP review targets only Units 1–3. The [exam structure](https://apcentral.collegeboard.org/courses/ap-precalculus/exam) allocates 62.5% to multiple choice and 37.5% to free response. For multiple choice, distribute 35%, 32.5% and 32.5% of that section over the three respective units, then equally across topics within each unit. For free response, use one equal share for each of [72 scoring points](../src/curriculum/precalculus-evidence.ts) across three annual releases. Divide each point’s share among the linked exercises. The teacher evaluates the written argument and the justification for modeling choices.

For a unit, divide an expectation’s share among just the examples in that unit. A problem can support multiple expectations. Enrichment outside those expectations shares one additional allocation. Discrete uses its skill weights within units. A complete inventory refers to the AMP guide. Independent observations and written work are necessary for the broader standards.

## Print the native lessons

With the [course library prerequisites](../books/course-library/README.md) installed, run these commands from the AMP directory.

```sh
uni exec -- node --import tsx scripts/course-library/companion.tsx "$HOME/Documents/AMP-courses"
uni exec -- node --import tsx --test tests/course-guides.test.ts
```

Each student book pairs a worked example with a practice problem. The teacher guide uses matching page numbers, supplies worked answers and ends with an evidence map. For a single course append `aqr`, `discrete`, `precalculus` or `financial-algebra` to the first command. The CSV files give recording outlines, a standards map and a practice plan. The practice plan lists each lesson’s problem type, version, book page, immediate prerequisites, editorial entry level and fraction of each review. Each review column sums to one. Entry levels are starting estimates on AMP’s grade scale. Learner data is needed to estimate actual difficulty. The [illustrated editions](../books/course-library/README.md) provide additional investigations, tests, workshops and instructor resources.

When editing a course, run `npm run build:lesson-index` to refresh the search and Inventory lists. The course tests check those lists, replay generated problems and compare answers with independent calculations from the student prompts.

## Plan a sequence

Use these study sequences to plan mixed practice and choose problems for discussion. Each row pairs an investigation with skills already in the [AMP catalog](../src/curriculum/catalog.ts). The investigations are teacher-led tasks. The linked skills supply practice with parts of each task. They do not establish complete coverage of a course.

Begin a unit with the investigation. Ask students to record their first prediction and what assumptions it depends on. Mix the relevant skills with earlier skills, then return to the prediction. On a second example, change a quantity or a condition and ask students to explain which conclusions survive.

## Precalculus

Students need algebraic fluency with equations and graphs, including domain restrictions, the inputs a rule allows.

| Investigation | Practice skills | Evidence of understanding |
| --- | --- | --- |
| How can two formulas agree at every shared input and have different graphs? | `polynomial-behavior`, `rational-function-behavior` | Cancel a shared factor and mark the missing point on the simplified graph. Explain the restriction using the original denominator. |
| When is growth reversible? | `inverse-functions`, `logarithms`, `exponential-equations` | Recover the time needed to double at a fixed growth rate. Check by substituting into the original model. |
| When does a rotating point reach a given height? | `radians-unit-circle`, `trigonometric-graphs`, `inverse-trigonometry`, `trigonometric-equations` | Give every time in one revolution and explain why an inverse function alone may give only one. |
| Which wind lets a boat reach a given destination? | `vector-modeling`, `parametric-models`, `polar-coordinates` | Combine velocities, predict arrival time and check both coordinates at that time. |

For a final investigation, model a point on the rim of a wheel rolling along a line. Describe its horizontal and vertical motion with the same time variable. Check the predicted displacement after one full turn.

## Financial Algebra

Both semesters use percent change, linear models and evaluation of formulas. Either semester can come first. Use invented contracts with explicit rates and timing.

| Semester and investigation | Practice skills | Evidence of understanding |
| --- | --- | --- |
| Borrowing and housing • How does a fixed payment reduce debt? | `percent-change`, `function-composition`, especially [How a second loan payment splits](../src/families/loan-payment.ts) | Reconcile two months of payments. Show how much went to interest and how much reduced the debt. |
| Borrowing and housing • Does the lower monthly payment cost less overall? | `linear-models`, `piecewise-functions` | Include fees and term length in total costs. Explain the effect of an early payoff rule. |
| Saving and risk • When does saving earlier beat saving more? | `exponential-models`, `sequence-sums` | Compare two contribution schedules at the same end date. State whether deposits earn interest in their first period. |
| Saving and risk • How does a deductible change the cost of insurance? | `piecewise-functions`, `expected-value` | Given a premium and the amount paid by the policyholder before coverage begins, graph total cost against loss. Compare average and worst-case costs. |

A useful check for borrowing is that total payments equal the reduction in principal plus total interest when there are no fees. Have students find one error in a payment table by testing this identity across several months.

## Discrete Mathematics

Either semester can come first. See the [illustrated course and teacher guide](../books/course-library/README.md) for investigations, assessments, mixed practice and printable forms.

| Semester and investigation | Practice skills | Evidence of understanding |
| --- | --- | --- |
| Networks • Can a crew inspect each road exactly once? | `graph-structure` | Draw the network, check the sum of the degrees and use the odd degrees to justify endpoints or explain why one trail cannot work. |
| Networks • Does a cheapest network give a shortest trip? | `network-optimization` | Label the links used for each goal. Compare the total construction cost with the length of a single trip. |
| Networks • How many ways can a group fill three posts? | `permutations-combinations` | Compare a group of three with three different officers. Explain when exchanging people changes the outcome. |
| Networks • Does taking the largest coin always work? | `finite-algorithms` | Make 6 with coins worth 1, 3 and 4. Compare largest-first with two 3s. Explain why one coin cannot work. |
| Decisions • Does reversing a true rule preserve truth? | `logical-arguments` | Reverse a rule about multiples. Give one input that meets the new condition and fails its conclusion. |
| Decisions • Can the voting rule change the winner? | `voting-methods` | Recount identical ballots under two rules. Account for every voter after each transfer. |
| Decisions • Which group gets the last seat? | `seat-allocation` | Show exact quotas, allocate by largest remainders and check the total. Compare with rounding each quota separately. |
| Decisions • Can a fair split give one person more time? | `fair-division` | Use each person's own values to test proportionality and envy separately. |

For the network investigation, let the only roads be Oak–Mill 2 km, Oak–Hill 3 km, Hill–Lake 4 km, Oak–Lake 5 km and Mill–Lake 7 km. The shortest Oak–Lake trip is the direct 5 km road. The other simple routes cost 7 and 9 km. Connecting all four stops requires at least three roads. The three cheapest connect them, so 2 + 3 + 4 = 9 km attains the lower bound. This network sends an Oak–Lake traveler 7 km via Hill.



## Advanced Quantitative Reasoning

Students use rates, graphs and proportions to evaluate claims about data. Require the units, population and time period for every comparison.

| Investigation | Practice skills | Evidence of understanding |
| --- | --- | --- |
| Can a larger count hide a lower rate? | `two-way-tables`, `conditional-probability` | Compare transit delays per trip on two routes. Explain how different trip totals affect the conclusion. |
| What can a sample tell us? | `study-design`, `sampling-margin-error` | Contrast a voluntary poll with a random sample and identify a bias that a larger poll cannot remove. |
| Which prediction deserves more trust? | `residuals-correlation`, `model-validation` | Compare predicted and observed demand on data withheld from fitting. Identify a pattern in the errors. |
| Is the observed difference unusual? | `randomization-tests`, `statistical-inference` | Shuffle treatment labels under a no-effect assumption, compare differences and explain which claims the design supports. |

For a final investigation, evaluate a proposal to add a bus to a route. Use delay rates, passenger counts and uncertainty. Give a recommendation and identify a plausible change in the data that would reverse it.

## Review entry estimates

For an approved study snapshot, [first-attempts.sql](../scripts/course-library/first-attempts.sql) reports independent first-answer rates by problem type and generator version. Use a read-only connection. Set the minimum number of learners per reported group according to the study’s disclosure policy. Pass a JSON array of problem type IDs, for example the array under `discrete` in [the course index](../src/curriculum/course-index.json).

```sh
psql -X -v ON_ERROR_STOP=1 -v types="$(jq -c '.discrete' src/curriculum/course-index.json)" \
  -v min_cell="$STUDY_MIN_CELL" -f scripts/course-library/first-attempts.sql
```

The query uses ingestion order. An assisted first answer excludes the learner for that version even if the next answer is independent. Paper results and lower-weight evidence are outside this analysis. A missing row means there is insufficient eligible evidence to report. The 95% Wilson interval describes sampling uncertainty among students who attempted the item. Adaptive selection affects which students see a problem. Compare results in comparable cohorts, inspect the items and check a held-out sample before changing a difficulty estimate.
