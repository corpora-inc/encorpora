# Financial Algebra in AMP

Use the [course guide](../../src/curriculum/financial-algebra.ts) to select a topic. The two semesters have independent entry points. Household decisions begin with records, prices, budgets and borrowing. Saving and investing use growth, data and risk. Both draw on earlier mathematics in the shared skill graph.

## What to assess

Start with the [component ledger](components.tsv). Each row gives the source page, a representative practice type, what an answer demonstrates, a separate teacher task and a decision rule. A blank page column means that code belongs only to the other outline. The [course tasks](../../src/curriculum/financial-algebra-transfer.ts) include worked answers and scoring criteria. Use simulated records for all personal data.

- [Florida course 1200384, Mathematics for Data and Financial Literacy](https://cdn.fldoe.org/core/fileparse.php/7576/urlt/MathDataFinancialLit.pdf#page=6) includes 39 mathematics content benchmarks. Twenty-two address financial literacy. The other 17 address numbers, algebra, functions and data. The ledger uses PDF pages including the cover.
- The [July 2025 Florida B.E.S.T. mathematics standards](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=147) list 27 financial literacy benchmarks. Five extend the named course. They cover economic indicators (FL.2.3), time value (FL.3.3), growth patterns (FL.3.4), break-even volume (FL.3.12) and warranties (FL.4.2). The combined guide addresses 44 distinct content codes.
- [Florida’s seven mathematical process expectations](https://cdn.fldoe.org/core/fileparse.php/7576/urlt/MathDataFinancialLit.pdf#page=2) apply across topics. Observe them during the spreadsheet work below. Language and communication requirements in the course description also depend on classroom observation. Neither is counted as a separate machine-scored problem.

The code-to-skill links identify related practice. A correct calculation on a given payment schedule supplies evidence about that calculation. Independent spreadsheet construction, interpretation, research and an explanation of the decision require student work. The [statewide inventory](../../src/curriculum/florida/financial-algebra.ts) preserves the source limits for overlapping Algebra 1, Algebra 2 and Discrete Mathematics benchmarks.

## Set a review emphasis

Use the full course for algebra and data modeling. Equal weight per distinct content code is an editorial allocation. A review centered on personal financial decisions uses the [OECD PISA 2022 framework, Table 3.1](https://www.oecd.org/en/publications/pisa-2022-assessment-and-analytical-framework_dfe0bf9c-en/full-report/component-4.html). These are suggested score-point ranges for a financial literacy assessment of 15-year-olds. They provide an external comparison for the decision tasks. They do not specify Florida exam weights or a passing score.

| Content area | OECD range | Review midpoint | Sample evidence |
| --- | --- | --- | --- |
| Money and transactions | 25–35% | 30% | Correct an invoice, interpret a payslip or reconcile two records. |
| Planning and managing finances | 20–30% | 25% | Weigh a payment schedule against the cash available on each date. |
| Risk and reward | 20–30% | 25% | Compare an uncertain repair cost with the largest affordable loss. |
| Financial landscape | 15–25% | 20% | Examine financial terms, misleading reports, tax models or credit offers. |

The [review groups](../../src/curriculum/financial-evidence.ts) assign a practice type to one primary content area. A group’s midpoint is its share of the review budget. Adding another problem type within a group does not raise that share. The process dimension matters too. Require students to identify a relevant figure, analyze relationships, judge a decision and perform a calculation. A numeric response alone provides limited evidence about the first three.

The [item comparison](assessment.tsv) links operations in released questions to original AMP tasks. It also records what to ask separately. Source identifiers refer to the following public materials.

- [OECD2012](https://www.oecd.org/en/publications/pisa-2022-results-volume-iv_5a849c2a-en/full-report/component-24.html) uses the earlier released examples reproduced in the PISA 2022 results appendix. The examples motivate work with financial documents and decisions. Their frequency in the appendix does not estimate test frequency.
- [NY2021](https://www.nysedregents.org/algebraone/621/algone-v202-examlt.pdf#page=11) and [NY2024](https://www.nysedregents.org/algebraone/624/algone62024-exam.pdf#page=4) refer to the June New York Algebra I Regents examinations. The [written regression item](https://www.nysedregents.org/algebraone/624/algone62024-exam.pdf#page=17) and [two-order problem](https://www.nysedregents.org/algebraone/624/algone62024-exam.pdf#page=20) require work beyond entering a single value.

## Compare expectations across states

| External emphasis | Practice | Evidence to collect separately |
| --- | --- | --- |
| [Utah General Financial Literacy, strand 4, standards 1 and 4](https://schools.utah.gov/cte/_cte/gfl/GeneralFinancialLiteracyStrands.pdf#page=4) | Reconcile bank records, monitor interim balances, compare protection plans. | Ask the learner to choose banking services, evaluate an account shortfall and explain what a policy excludes. |
| [Utah strand 5, standards 3 and 5](https://schools.utah.gov/cte/_cte/gfl/GeneralFinancialLiteracyStrands.pdf#page=6) | Compare quoted credit terms and locate a statement discrepancy. | Explain what affects a credit record. Describe how to verify a suspicious request independently. |
| [New York Algebra I, June 2024](https://www.nysedregents.org/algebraone/624/algone62024-exam.pdf) | Compare pay models, infer trends and read invoice data. | Ask for an equation, a graph or a regression interpretation. Supply a second independent order to make both unit prices identifiable. |

The Utah standards emphasize account management and consumer protection. The New York items test algebraic modeling in money contexts. These comparisons guide task selection. Neither establishes a complete alignment to that state.

## Three transfer checks

Give the learner one problem without the teacher key. Require a labeled model, a check against the records and a sentence explaining the conclusion.

1. **Two invoices.** A store charges 8 dollars for delivery per order. Three boxes and two bins cost 86 dollars delivered. Two boxes and five bins cost 115 dollars delivered. Prices are fixed and there is no tax. Recover both unit prices. Could a second order of six boxes and four bins have told you as much?
2. **A lower payment.** The current loan has 24 monthly payments of 420 dollars left. A replacement loan pays it off today. It requires an immediate 120-dollar fee and 26 monthly payments of 390 dollars. Both schedules start next month. Assume no other payments, fees or discounting. Compare cash spent by month 24 and by month 26. Explain why the comparison changes.
3. **Pay and experience.** A sample of five workers with 1, 2, 4, 6 and 7 years of experience reports weekly pay of 124, 136, 180, 216 and 244 dollars, respectively. Use a spreadsheet to draw a scatterplot, fit a least-squares line and find the correlation. Compute the residual for year 6. Does the fit justify promising a specific raise next year?

### Teacher key

1. Subtract delivery once per order. With box price x and bin price y, the system is 3x + 2y = 78 and 2x + 5y = 107. Multiply the first equation by 5 and the second by 2. Subtract to obtain 11x = 176. The prices are 16 and 15 dollars. They reproduce both delivered totals. Doubling the first quantities doubles the goods cost but gives no independent equation for the prices.
2. At month 24 the current loan is paid off at 10,080 dollars. The replacement has cost 9,480 dollars including the fee, with two payments left. Their 780 dollars turn a temporary 600-dollar cash advantage into a 180-dollar excess cost. Accept a cash-flow comparison only if it includes the payment dates and the full obligation.
3. Weekly pay in dollars is estimated by 100 + 20x, where x is experience in years. The observed pay at year 6 is 216, so the residual is 216 − 220 = −4 dollars. The correlation is about 0.997. Comparing different workers gives limited evidence for one worker’s future pay. Year 8 also lies outside the sample. The fitted slope describes an association and cannot establish a contractual raise.

## Spreadsheet lab

Import [financial-lab.csv](financial-lab.csv) into a blank sheet starting at A1, with commas as separators and formulas enabled. The formulas use cell arithmetic only. Keep an untouched copy. For an independent assessment, clear the formulas in B5:B8, B14:B17, B23:B26 and B32:B35 before giving the sheet to the learner. Ask for a prediction before each input change, then compare the model with the prediction.

| Study | Input change | Teacher check |
| --- | --- | --- |
| Hourly pay | Move two hours from packing to delivery, keeping the hourly rates fixed. | Initial pay is 440 dollars and the average is 22 per hour. The move adds 20 dollars without changing total time. The new average is 23. |
| Business costs | Hold demand fixed and raise the booth fee by 100. | At 35 dollars per unit, demand is 25 and revenue is 875. Cost increases from 475 to 575. Profit falls from 400 to 300. Vary price and verify that the maximizing price stays at 35. |
| Screening | Halve fraud prevalence while retaining the two flagging rates. | At 5% prevalence the 280 alerts include 90 true cases. At 2.5% prevalence the 240 alerts include 45 true cases. The share of alerts that represent fraud falls from about 32.14% to 18.75%. |
| Mortgage reset | Change the reset rate from 7% to 6.5%. | The fixed schedule costs 15,000 dollars in interest. Adjustable interest falls from 15,600 to 15,000. Compare opening principal totals on the two sides of the reset. |

Use the seven process expectations to observe the learner as they work. Record an independent attempt and a revision after collaboration (MTR.1.1), a second representation of a formula (2.1), an accurate calculation without a supplied formula (3.1), an explanation and response to a peer (4.1), a pattern that generalizes across rows (5.1), a reasonableness check (6.1) and a decision supported by the model and its assumptions (7.1). Retain the sheet and the explanation together.
