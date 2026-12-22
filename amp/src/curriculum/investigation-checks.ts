import type { CourseUnit } from "./course-types";

/** Student checks point to reasoning the learner can verify. Specific
 * results and point awards belong to the teacher rubric. */
const checks: Record<string, readonly string[]> = {
  "Links and conflicts": [
    "Does each shared membership join the right pair of clubs?",
    "Can you rule out every smaller schedule, both before and after removing the conflict?",
  ],
  "Routes, networks and schedules": [
    "Does your trip have the requested endpoints? Does your network reach every stop?",
    "How can you rule out a cheaper choice before and after the distance changes?",
  ],
  "Plans under constraints": [
    "Does each proposed plan fit both resource limits?",
    "For each possible number of boxes, how many trays could you still make?",
  ],
  "Repeated rules": [
    "Did you track the marked corner separately from the outline?",
    "Does your total distance in corner steps agree with your count of full revolutions?",
  ],
  "Statements and proof": [
    "What combination on the two sides would break the rule?",
    "For each card you left alone, could any hidden face give that combination?",
  ],
  "Sets and relations": [
    "Can one integer belong to two different remainder groups?",
    "If one number belongs with two others, must those two belong together under each rule?",
  ],
  "Counting and chance": [
    "Is the second draw taken from the remaining students?",
    "How often does each unordered pair appear in your ordered list?",
  ],
  "Collective decisions": [
    "Do your totals account for every ballot after the transfer?",
    "For each head-to-head vote, did you use the relative order of just those two candidates?",
  ],
  "Records that justify a payment": [
    "Does your average hourly rate reproduce the full pay when multiplied by total hours?",
    "Reconcile the statement and register after every pending item. How could you verify the message without relying on its sender?",
  ],
  "Setting prices and meeting costs": [
    "Are your price and quantity both feasible?",
    "Compare the entries on either side of each proposed maximum. Where did you include the booth charge?",
  ],
  "Earnings and deductions": [
    "At the sales amount where the offers tie, do the pay rules agree?",
    "Which part of income is taxed at each rate?",
  ],
  "Budgets and cash on hand": [
    "Have you distinguished what the household owns and owes from what flows in and out this month?",
    "Does the balance stay at or above the required minimum after each transaction, even before payday?",
  ],
  "Cash, cards and deferred debt": [
    "How much cash did the borrower actually receive?",
    "Do your costs account for every fee and the date it is paid?",
  ],
  "Car payments and payoff plans": [
    "Did you check monthly affordability separately from total cost?",
    "Can you reconcile the final loan balance with your principal payments?",
  ],
  "Housing and mortgage choices": [
    "Which amount is the base for each percentage fee?",
    "Can you trace each interest charge to the balance at the start of that year?",
  ],
  "Premiums, deductibles and insurance risk": [
    "Who pays which portion of each claim?",
    "At your break-even amount, do both policies cost the same including premiums?",
  ],
  "Interest over different time intervals": [
    "Do your growth factors use the same time interval as your exponents?",
    "Is the balance still below the target one period before the date you chose?",
  ],
  "Prices, jobs and production": [
    "Which weights and denominators belong to each indicator?",
    "Would changing the base period change your interpretation?",
  ],
  "Payment alerts and evidence": [
    "Do your branches, tables and bars describe the same population?",
    "For each conditional percentage, who is included in the denominator?",
  ],
  "Growth and present value": [
    "Which balance earns interest in each model?",
    "Starting with your proposed deposit, does a forward calculation reach the goal?",
  ],
  "Regular deposits and purchasing power": [
    "How many interest periods does each deposit earn?",
    "Are your target and savings expressed in dollars of the same year?",
  ],
  "Investment purchases and income": [
    "Can you reconcile purchases, cash left over, dividends, fees and sale proceeds?",
    "What amount did you use as the base of your return?",
  ],
  "Portfolio risk and evidence": [
    "Did you apply each annual return to the correct starting balance?",
    "Does your claim distinguish the observed period from a forecast?",
  ],
  "Retirement contributions and taxes": [
    "Did you apply the match only to contributions that qualify?",
    "Which amounts are taxed in each comparison, and when?",
  ],
  "Retirement income and withdrawals": [
    "Can you trace the spending gap to the budget categories?",
    "Does your plan work through the final withdrawal, including any partial payment?",
  ],
  "Measuring the inaccessible": [
    "Do the heights and shadows appear in matching positions in your ratios?",
    "What precision can the original measurements support?",
  ],
  "What counts as a win?": [
    "Would exchanging the two selected designs change the outcome?",
    "How does the ranking respond to the change in weights?",
  ],
  "Organizing a network": [
    "Do the row and column labels explain what each matrix product measures?",
    "Can the installer follow your rule and check why a shorter network cannot work?",
  ],
  "Models that fit and models that fail": [
    "Where would your model predict an impossible attendance?",
    "How well does your model predict the observation you held back?",
  ],
  "Comparing financial choices": [
    "Have you compared the same periods for both offers?",
    "Does every interest charge use the balance that actually earned or incurred it?",
  ],
  "Risk and evidence": [
    "Do all representations account for every parcel exactly once?",
    "How does inspection cost compare with the loss it prevents? Can the data disprove the claim about flagged parcels?",
  ],
  "Who is represented?": [
    "How much influence should each group have in the district estimate?",
    "Could another student reproduce your sampling and identify who was missed?",
  ],
  "Defending a public claim": [
    "What uncertainty belongs to the difference between the surveys?",
    "Which part of the headline goes beyond the evidence?",
  ],
  "Rates and polynomial graphs": [
    "Have you distinguished position from change in position per second?",
    "Which parts of your graph are observations and which are assumptions?",
  ],
  "Polynomial roots and the complex plane": [
    "Have you accounted for every root, including repeated roots?",
    "Can you justify the sign of the product throughout the real line?",
  ],
  "Rational functions and limits of models": [
    "Which inputs did the original denominator exclude?",
    "What happens on either side of each excluded input after simplifying?",
  ],
  "Sequences and sums": [
    "Does each proposed rule predict the third deposit?",
    "How would you bound the amount still to be deposited after a given pass?",
  ],
  "Competing growth models": [
    "Did you keep the last measurement out of both fits?",
    "Are your residuals in the original units and calculated in the same direction?",
  ],
  "Composition and inverse functions": [
    "Does feeding your recovered strength into the original rule reproduce the reading?",
    "Which values are allowed at each stage of the calculation?",
  ],
  "Logarithmic scales": [
    "What does a one-unit change on the logarithmic axis mean for the original signal?",
    "Does the signal meet the requested condition one second earlier?",
  ],
  "Circular motion and periodic models": [
    "Does the height agree with the wheel at the start and half a turn later?",
    "Is the seat above the threshold at the endpoints you included?",
  ],
  "Trigonometric equations and identities": [
    "Which angles are forbidden before you simplify?",
    "Does every candidate work in the original equation and fall inside the interval?",
  ],
  "Triangles and indirect measurement": [
    "How is the perpendicular height related to the angle between the paths?",
    "How does the joining segment change when the angle changes?",
  ],
  "Polar and parametric curves": [
    "Did you plot each radius with its sign and in the given order?",
    "Can you verify the center and radius using rectangular coordinates?",
  ],
  "Vectors, matrices and transitions": [
    "Do both transfers use the same starting counts, and is the total preserved?",
    "How can you tell if the starting counts are uniquely determined?",
  ],
  "Decisions under uncertainty": [
    "Have you counted all possible pairs without replacement?",
    "Does your proposed reward make the long-run average score fair?",
  ],
};

export function studentChecks(unit: CourseUnit): readonly string[] {
  const questions = checks[unit.title];
  if (!questions) throw new Error(`Missing learner checks for ${unit.title}`);
  return questions;
}
