import { bars, ledger, type QuantitativeTask } from "./aqr-kit";

export const risks: QuantitativeTask[] = [
  {
    id: "aq-alert",
    skill: "aq-risk-decisions",
    level: -1,
    title: "How reliable is an alert?",
    goal: "Find the share of real problems or false alarms among all alerts.",
    transfer: "Distinguish catching most defects from having few false alarms.",
    opening:
      "A conditional probability restricts the group under consideration. The question “Given a flag, was the parcel damaged?” starts with every flagged parcel. Reversing the question to “Given damage, was it flagged?” starts with every damaged parcel.",
    headline: "Catching every damaged box",
    bridge:
      "A scanner flags all 5 damaged boxes and 15 intact ones. It catches every damaged box, yet only $5/(5+15)=1/4$ of flags indicate damage. Even a small false alarm rate among intact boxes can produce many alerts when most boxes are intact.",
    method: [
      "Collect the flagged items from both the damaged and intact groups.",
      "Use the sum of the flagged groups as the denominator. Select the requested group for the numerator.",
      "Convert the fraction to a percent and check that the two shares among flags add to 100%.",
    ],
    watch:
      "Name the group after the word given before forming a fraction. It sets the denominator.",
    limit:
      "A result from one warehouse may change at another warehouse with a different damage rate, even with the same scanner.",
    rule: "If $F$ means flagged and $D$ means damaged, then $P(D\\mid F)=P(D\\cap F)/P(F)$ for $P(F)>0$. The two directions of conditioning generally have different denominators.",
    coach:
      "Ask for a table with damage across the rows and flag status across the columns. Point to each denominator in turn.",
    targets: ["damaged", "intact"],
    make(r, intact) {
      const scale = r(1, 6),
        percent = r(12, 88),
        hit = scale * percent,
        falseAlarm = scale * (100 - percent),
        flags = hit + falseAlarm,
        missed = r(2, 26),
        damage = hit + missed + Number(missed === falseAlarm),
        safe = falseAlarm + r(7, 22) * 100,
        part = intact ? falseAlarm : hit,
        answer = intact ? 100 - percent : percent;
      return {
        prompt: `A scanner flags ${hit} of ${damage} damaged parcels and ${falseAlarm} of ${safe} intact parcels. Of all flagged parcels, what percent are ${intact ? "intact" : "damaged"}?`,
        label: "Percent of flags",
        answer,
        hint: `Combine the ${hit} flags on damaged parcels with the ${falseAlarm} flags on intact ones. Which group have you counted?`,
        explanation: [
          `There are $${hit}+${falseAlarm}=${flags}$ flags. Unflagged parcels are outside the question.`,
          `Of those flags, ${part} are on ${intact ? "intact" : "damaged"} parcels. Their share is $${part}\\div${flags}\\times100=${answer}$ percent.`,
          `The ${percent}% damaged and ${100 - percent}% intact account for all flags. Dividing ${hit} by ${damage} would measure detection among damaged parcels.`,
        ],
        walkthrough: ledger(
          "Which parcels triggered a flag?",
          "Parcel",
          ["All", "Flagged", "Share"],
          [
            ["Damaged", damage, hit, `${percent}%`],
            ["Intact", safe, falseAlarm, `${100 - percent}%`],
            ["Total", damage + safe, flags, "100%"],
          ],
          [
            "Start with both groups of parcels.",
            "Keep only flagged parcels and total that column.",
            "Divide each flagged count by all flags.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-cover",
    skill: "aq-risk-decisions",
    level: 1,
    title: "The break-even price of protection",
    goal: "Calculate the expected cost of a loss and the fee that balances two choices.",
    transfer:
      "Explain how a family could rationally prefer a smaller worst-case loss.",
    opening:
      "Expected cost is the long-run average cost over many repetitions. A protection plan can replace a rare, large expense with a fixed fee plus a smaller expense if the loss occurs. The deductible is the part of the loss the buyer still pays.",
    headline: "One loss in ten rentals",
    bridge:
      "A lost tool costs 200 dollars. At a 10% loss rate the average cost is 20 dollars per rental. A plan reduces the loss payment to 50 dollars, an average of 5 dollars before its fee. A fee of $20-5=15$ dollars makes the average costs equal.",
    method: [
      "Find the cost of a loss with and without protection.",
      "Multiply each loss amount by the loss probability. Their difference is the fee that equalizes the averages.",
      "To price a particular plan, add its certain fee once to the expected deductible.",
    ],
    watch:
      "Only the deductible depends on a loss. The fee applies on every rental.",
    limit:
      "An average hides the worst possible bill. State whether the decision depends on average cost or ability to pay for a single loss.",
    rule: "At loss probability $p$, loss cost $L$, deductible $D$ and fee $f$, expected costs are $pL$ and $f+pD$. They agree when $f=p(L-D)$.",
    coach:
      "Ask how much cash a renter would need if the tool went missing under each plan.",
    targets: ["fee", "average"],
    make(r, average) {
      const rate = 5 * r(1, 7),
        deduct = 20 * r(2, 9),
        loss = deduct + 20 * r(5, 26),
        fee = r(4, 29),
        bare = (loss * rate) / 100,
        covered = (deduct * rate) / 100;
      return {
        prompt: `A rental tool has a ${rate}% chance of being lost. A loss costs ${loss} dollars without protection or ${deduct} dollars with protection. There is no loss payment if it is returned. ${average ? `Protection also costs ${fee} dollars on every rental. What is the expected total cost of the fee and any loss payment in dollars per protected rental?` : "What protection fee in dollars per rental would make the expected costs equal?"}`,
        label: "Dollars per rental",
        answer: average ? covered + fee : bare - covered,
        hint: `Multiply the loss payment of ${deduct} dollars by the ${rate}% chance of loss. Which part of the protected cost does that estimate?`,
        explanation: [
          `Without protection the expected loss payment is $${rate}\\times${loss}/100=${bare}$ dollars per rental.`,
          `With protection that part falls to $${rate}\\times${deduct}/100=${covered}$ dollars.`,
          average
            ? `The ${fee} dollar fee applies every time. The expected cost is $${fee}+${covered}=${fee + covered}$ dollars.`
            : `The expected saving before fees is $${bare}-${covered}=${bare - covered}$ dollars. A fee of that amount brings both averages to ${bare} dollars.`,
        ],
        walkthrough: ledger(
          "Loss payments and fees in dollars",
          "Plan",
          ["Loss", "Mean", "Fee", "Total"],
          [
            ["None", loss, bare, 0, bare],
            [
              "Cover",
              deduct,
              covered,
              average ? fee : bare - covered,
              average ? fee + covered : bare,
            ],
          ],
          [
            "Read each payment if a loss occurs.",
            "Weight the payments by the chance of a loss.",
            "Include the fee on every rental.",
            "Add the fee to the mean loss payment for the expected total.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-margin",
    skill: "aq-survey-uncertainty",
    level: -1,
    title: "Planning seats from a survey",
    goal: "Turn a survey margin into a range of possible head counts.",
    transfer:
      "Select the relevant endpoint for an overbooking or underbooking decision.",
    opening:
      "A margin of error describes sampling uncertainty around an estimate. A margin of three percentage points around 40% gives a range from 37% to 43%. The three points are added to and subtracted from the estimate directly.",
    headline: "Will 200 seats cover the range?",
    bridge:
      "Among 500 students a survey estimates 40% will attend, with a margin of 3 points. The central estimate gives 200 attendees. The upper endpoint gives $0.43\\times500=215$. Planning for that endpoint requires 15 more seats.",
    method: [
      "Subtract and add the margin in percentage points to form the two endpoints.",
      "Multiply each endpoint as a decimal by the size of the population the survey represents.",
      "Use the high end to plan capacity and the low end to check whether a minimum attendance goal holds throughout the range.",
    ],
    watch:
      "Apply the survey percentage to the full target population. Sample size helps determine the margin of error. The school enrollment sets the number to multiply by.",
    limit:
      "At 95% confidence, about 95% of intervals built this way in repeated random samples would cover the true value under the survey assumptions. Chance alone can cause a miss. Nonresponse and changed plans add further uncertainty.",
    rule: "For a population of size $N$, an estimated percentage $p$ and margin $m$ in points, the corresponding endpoints are $N(p-m)/100$ and $N(p+m)/100$.",
    coach:
      "Ask whether a larger margin should raise or lower a cautious estimate of ticket revenue.",
    targets: ["high", "low"],
    make(r, low) {
      const size = r(5, 38) * 100,
        estimate = r(25, 75),
        margin = r(2, 9),
        lo = estimate - margin,
        hi = estimate + margin,
        a = (size * lo) / 100,
        b = (size * hi) / 100;
      return {
        prompt: `In a school of ${size} students, a survey estimates that ${estimate}% plan to attend a fair, with a margin of ${margin} percentage points. ${low ? "How many students correspond to the low end of the reported range?" : "How many seats would cover the high end of the reported range, one per student?"}`,
        label: low ? "Students" : "Seats",
        answer: low ? a : b,
        hint: `Start with ${estimate}%. Move ${margin} percentage points ${low ? "down" : "up"} before finding a head count.`,
        explanation: [
          `The percentage endpoints are $${estimate}-${margin}=${lo}$ and $${estimate}+${margin}=${hi}$.`,
          `At the low end this gives $${size}\\times${lo}/100=${a}$ students. The high end gives $${size}\\times${hi}/100=${b}$.`,
          low
            ? `The low end of the reported range corresponds to ${a} students. Actual attendance can fall outside the range.`
            : `Plan ${b} seats to cover that range. Even a well-run random survey can miss the true proportion by chance.`,
        ],
        walkthrough: bars(
          "Students planning to attend",
          [
            ["Low", a],
            ["Center", (size * estimate) / 100],
            ["High", b],
          ],
          [
            "Apply the reduced percentage to every student.",
            "Compare with the estimate.",
            "Use the high endpoint to plan seating for this range.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-contrast",
    skill: "aq-survey-uncertainty",
    level: 1,
    title: "Comparing two uncertain percentages",
    goal: "Bound a change assuming both reported ranges contain the true percentages.",
    transfer:
      "Explain why overlapping intervals alone cannot settle whether a change is statistically significant.",
    opening:
      "To compare a later percentage with an earlier one, subtract earlier from later. If each can vary inside a range, the lowest signed value pairs a low later value with a high earlier value. Pairing the other two ends gives the highest signed value.",
    headline: "A rise in the estimates",
    bridge:
      "Support moves from 40% to 45%, each with a margin of 3 points. If both ranges hold, the lowest value of later minus earlier is $42-43=-1$ point and the highest is $48-37=11$ points. A decline fits those bounds even though the estimates rose.",
    method: [
      "Find low and high endpoints separately for each survey.",
      "For the lowest value subtract the earlier high from the later low. For the highest value subtract the earlier low from the later high.",
      "Keep the sign and report the difference in percentage points. Check that the change in the estimates lies between the bounds.",
    ],
    watch:
      "Subtract in time order, later minus earlier, even if the result is negative.",
    limit:
      "Overlap by itself cannot tell whether a difference is statistically significant. A confidence interval for the change needs its own uncertainty calculation and information about how the samples were drawn.",
    rule: "If the first value lies in $[a,b]$ and the second in $[c,d]$, their difference lies in $[c-b,d-a]$. These bounds assume both ranges hold at once.",
    coach:
      "Write the four endpoints on cards. Ask which two could tell the most optimistic story about a gain.",
    targets: ["minimum", "maximum"],
    make(r, maximum) {
      const before = r(30, 60),
        after = before + r(-10, 16),
        a = r(2, 7),
        b = r(2, 8),
        min = after - b - (before + a),
        max = after + b - (before - a);
      return {
        prompt: `Approval was estimated at ${before}% with a margin of ${a} percentage points in May and ${after}% with a margin of ${b} points in June. Assume each true percentage can be anywhere in its range. What is the ${maximum ? "highest" : "lowest"} possible value of June minus May in percentage points? A drop is negative.`,
        label: "Percentage points",
        answer: maximum ? max : min,
        hint: `Find both endpoints around ${before}% using ${a} points, then both around ${after}% using ${b} points. Which May value should be subtracted?`,
        explanation: [
          `May runs from $${before}-${a}=${before - a}$ to $${before}+${a}=${before + a}$ percent.`,
          `June runs from $${after}-${b}=${after - b}$ to $${after}+${b}=${after + b}$ percent.`,
          maximum
            ? `To maximize June minus May, subtract the lowest May value from the highest June value. That gives $${after + b}-${before - a}=${max}$ percentage points.`
            : `To minimize June minus May, subtract the highest May value from the lowest June value. That gives $${after - b}-${before + a}=${min}$ percentage points.`,
          "These are endpoint comparisons. A statistical test for a change requires the sampling design.",
        ],
        walkthrough: ledger(
          "Approval in percent",
          "Month",
          ["Estimate", "Low", "High"],
          [
            ["May", before, before - a, before + a],
            ["June", after, after - b, after + b],
          ],
          [
            "Keep the surveys in time order.",
            "Subtract each survey’s own margin.",
            maximum
              ? "Pair June’s high with May’s low."
              : "Pair June’s low with May’s high.",
          ],
        ),
      };
    },
  },
];
