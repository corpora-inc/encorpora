# Teaching and reviewing Advanced Quantitative Reasoning

AMP uses [Texas §111.44](https://tea.texas.gov/laws-and-rules/sboe-rules-tac/sboe-tac-currently-effect/ch111c.pdf#page=20) as the reference for this course. The state lists Geometry and Algebra II as prerequisites. In AMP each skill has its own prerequisites, so a student can start with an accessible task and work back through earlier skills when needed.

## What to assign

Use the AQR selection for breadth. The planning weight is equal for each of the 36 content expectations, divided among its linked problem types. A type used by several expectations receives a contribution from each. Actual encounters depend on readiness and practice history. Collect the seven process expectations through work across topics. The eight [classroom tasks, worked solutions and scoring criteria](../src/curriculum/aqr.ts) can be used in any order.

The [Texas instructional materials breakouts](https://tea.texas.gov/curriculum-and-instruction/instructional-materials/review-and-adoption-process/breakout-documents/advanced-quantitative-reasoning.pdf) separate the expectations into 177 components. For example, 4C distinguishes two kinds of probability in each of four representations. A correct calculation from a Venn diagram supplies little evidence about reading a tree. Use the following probes to check transfer.

| Decision | Practice | Evidence to collect separately |
| --- | --- | --- |
| Can the instrument be trusted? | Compare the range and signed mean error of repeated measurements. Round a small mass. | Show a zero inside a measurement and a trailing zero indicating precision. Ask for 0.003972 g to two significant figures. A written answer of 0.0040 g communicates both digits. Numeric entry alone cannot distinguish it from 0.004 g. |
| Can one operation update all locations? | Translate point columns, undo the translation and calculate a truck load after dispatch. | Rotate a drawing and explain why multiplying a matrix changes the directions of segments while adding the same displacement to every point preserves them. |
| Which offer meets the target? | Compare payment dates and reverse a withdrawal. | Write the balance rule, build a schedule, change one rate and trace the result. Require comparable dates for both investments. |
| Who belongs in the denominator? | Compare joint and conditional chances with a tree, two circles and an area model. | Map the same population onto all three diagrams. Ask why conditioning can change the denominator and when area alone supports probability. |
| Does a study justify its claim? | Examine a shifted chart baseline, pooled waits, cluster errors, independent sampling within groups and survey margins. | Collect data, build a labeled display, defend the sampling frame and state the limits of the conclusion orally and in writing for two audiences. |

A linked type indicates related practice. Some demands require a product only the learner can supply, such as choosing a physical tool, gathering observations, constructing a figure in dynamic geometry software or defending a sampling procedure. The ledger gives a separate prompt for these. Evidence from a single numerical answer cannot establish performance on the entire expectation.

## Independent statistics review

The [Texas assessment FAQ](https://tea2.tea.texas.gov/data-reports/student-assessment-overview/texas-assessment-program-faqs.pdf#page=4) lists the statewide end-of-course assessments. AQR has no entry there. The AQR weighting is an instructional choice.

The optional statistics review gives each of four related tasks from the [2025 AP Statistics free response](https://apcentral.collegeboard.org/media/pdf/ap25-frq-statistics.pdf) equal planning weight. The [scoring guide](https://apcentral.collegeboard.org/media/pdf/ap25-sg-statistics.pdf) helps identify what a written explanation must add. AMP uses original practice. The evidence ledger records all six tasks, including excluded parts.

| Task | Related work | Limits of the link |
| --- | --- | --- |
| 1 | Compare distributions, inspect skew and pool observations. | A feasible median from incomplete summaries requires an additional argument. |
| 2 | Analyze a sampling frame, study a realized cluster and sample within groups. | Have the learner give a reproducible protocol and explain bias in context. |
| 3 | Compute independent event chances and expected counts. | Specifying a complete distribution and interpreting a binomial tail are outside the selection. |
| 5 | Weight outcomes by relative frequency. | A complete response also needs cumulative probability, hypotheses, error interpretation and a test from an interval. |

Tasks 4 and 6 require formal inference or standardized effects. Neither contributes a weight. Do not use the review to predict an AP score.

### A transfer task for the sampling review

Four equal benches each contain 100 seedlings. The counts already sprouted are 8, 12, 20 and 56, in order from a cold window. A worker draws one bench label at random and reports that bench’s percentage. Is the method biased? How often would it understate the greenhouse rate? Compare always inspecting the first bench with inspecting 25 randomly selected seedlings from each bench.

The greenhouse rate is 96 out of 400, or 24%. The four possible errors in percentage points are −16, −12, −4 and +32. Each is equally likely, so their mean is zero. Three of the four outcomes underestimate. The fixed first bench gives a systematic error of −16 points. Sampling within all four benches guarantees representation of every temperature zone. Label plants 1 through 100 separately on each bench, draw 25 distinct numbers uniformly and independently on each bench and combine the four counts. With equal bench sizes the sample proportion estimates the greenhouse rate without weighting adjustments.

Credit separately the population calculation, the distinction between frequency and average size of errors, the critique of fixed-location sampling and a reproducible design. Ask how the weighting would change if bench sizes differed.

## Cross-state comparisons

The [Indiana 2026 Quantitative Reasoning standards](https://www.in.gov/doe/students/indiana-academic-standards/files/2026%20Indiana%20Academic%20Standards%20-%20Quantitative%20Reasoning.pdf#page=8) provide a second view of priorities. The ledger records each content code and the state's essential markers. A link identifies a related Texas demand. It does not certify an Indiana alignment.

For additional work, prioritize compound unit conversions (QR.N.7, marked essential), simulation (QR.P.2) and fitting a normal curve (QR.S.9). For QR.S.3, use software to split a scatterplot by a third variable. For QR.S.10, check whether combining several rare categories could expose an individual's identity before publishing a display. These extensions do not change Texas weights.

### Extension prompts and checks

- **Compound units.** A van needs to cover 315 miles. It averages 28 miles per gallon. Fuel is priced at 0.90 dollars per liter. Use 3.785 liters per gallon. Estimate, then calculate the fuel cost to the nearest cent. Dividing distance by fuel economy gives 11.25 gallons. Multiplying by 3.785 then 0.90 gives 38.32 dollars. Using 4 liters per gallon gives a quick upper estimate of 40.50 dollars.
- **Simulation.** Generate 200 independent random integers from 1 through 4 to select the greenhouse benches. Mark each underestimate with 1 and other outcomes with 0. Average those indicators and repeat with 2,000 draws. Expect values near 0.75. A larger run usually reduces sampling variability, although it can land farther from 0.75 on a particular trial.
- **Model fit.** Two classes have the same mean of 70 and standard deviation of 5. One histogram has a single symmetric bell shape. The other has distinct peaks at 65 and 75. Which group could reasonably use a normal model? For the first group the model predicts about 68% between 65 and 75. Compare that prediction and the tails with the observations. Two peaks give a reason to question the same model for the second group despite identical parameters.

The [Dana Center's edition notes](https://www.utdanacenter.org/sites/default/files/2021-07/amdm_for_aqr-books-errata_2021_7pp.pdf#page=2) distinguish the 2017 AQR revision of Advanced Mathematical Decision Making from earlier editions. Use those notes when comparing sequences, especially probability, finance and logical reasoning.

## Export the evidence

From the AMP directory with dependencies installed, export tab-separated files for a spreadsheet.

```sh
node --import tsx scripts/aqr-audit.ts texas > /tmp/aqr-texas.tsv
node --import tsx scripts/aqr-audit.ts released > /tmp/aqr-released.tsv
node --import tsx scripts/aqr-audit.ts indiana > /tmp/aqr-indiana.tsv
```

The [source ledger](../src/curriculum/aqr-audit.ts) includes PDF fingerprints and page numbers. If a publisher replaces a PDF, check the edition and locators before changing mappings. The [statistics groups](../src/curriculum/aqr-evidence.ts) contain only the selected AMP problem types. Tests reconcile the groups with the linked public tasks and the Texas breakouts with the course guide.
