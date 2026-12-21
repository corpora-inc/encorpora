import { ledger, type QuantitativeTask } from "./aqr-kit";

export const studies: QuantitativeTask[] = [
  {
    id: "aq-response",
    skill: "aq-population-claims",
    level: -1,
    title: "What can missing replies change?",
    goal: "Bound the share of supporters in an entire group when some people did not answer.",
    transfer:
      "Judge whether a majority claim can survive every pattern of missing answers.",
    opening:
      "The response rate is the fraction of invited people who reply. If supporters answer more often, the share among replies can exaggerate support across the group. You can check the extremes without guessing how anyone would have answered.",
    headline: "A majority of whom?",
    bridge:
      "All 20 members are asked. Of 12 who reply, 9 support a change. That is 75% of replies. Among all members, support could be as low as $9/20=0.45$ or as high as $17/20=0.85$ because 8 people were silent. A majority is possible and unproven.",
    method: [
      "Subtract the reply count from the whole group to find how many answers are missing.",
      "For the minimum count, keep the confirmed supporters. For the maximum, include all missing people too.",
      "Divide by the entire group size and multiply by 100. Compare both bounds with the claim.",
    ],
    watch:
      "A missing reply is an unknown answer. Count it as opposition only when testing the lowest possible support.",
    limit:
      "This method bounds support among those invited. Extending the result to people outside that group requires a sampling argument.",
    rule: "With $y$ confirmed supporters and $m$ missing replies among $N$ people, the support fraction lies from $y/N$ through $(y+m)/N$.",
    coach:
      "Ask how many additional yes replies would make a majority certain, even if everyone else opposed the idea.",
    targets: ["least", "greatest"],
    make(r, greatest) {
      const k = r(1, 12),
        size = k * 100,
        yes = k * r(20, 56),
        missing = k * r(8, 34),
        replies = size - missing,
        low = yes / k,
        high = (yes + missing) / k;
      return {
        prompt: `All ${size} club members are invited to vote on a proposal. Of ${replies} members who reply, ${yes} support it and the others oppose it. What is the ${greatest ? "greatest" : "least"} possible percentage of all members who support it?`,
        label: "Percent of all members",
        answer: greatest ? high : low,
        hint: `Of ${size} members, ${replies} replied. How many members’ views are missing?`,
        explanation: [
          `There are $${size}-${replies}=${missing}$ missing responses.`,
          `If none support it, only ${yes} members do. That is $${yes}/${size}\\times100=${low}$ percent.`,
          `If all support it, then $${yes}+${missing}=${yes + missing}$ members do. That is $${yes + missing}/${size}\\times100=${high}$ percent.`,
          `The ${greatest ? "upper" : "lower"} bound is ${greatest ? high : low}% of all members. The replies alone cannot locate support within these bounds.`,
        ],
        walkthrough: ledger(
          "Support among all members",
          "Case",
          ["Known", "Extra", "Share"],
          [
            ["Low", yes, 0, `${low}%`],
            ["High", yes, missing, `${high}%`],
          ],
          [
            "Keep the confirmed yes votes in both cases.",
            "Add either none or all of the missing replies.",
            "Use the full membership in both denominators.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-strata",
    skill: "aq-population-claims",
    level: 1,
    title: "Putting the population back together",
    goal: "Combine group estimates in proportion to actual group sizes.",
    transfer: "Explain why equal sample sizes need not justify equal weights.",
    opening:
      "A stratum is a group within a population. A stratified survey draws a sample separately from each group. Equal sample sizes give a small group a strong voice, so a district estimate must restore the real population proportions.",
    headline: "Two schools of different sizes",
    bridge:
      "At a 300-pupil school, 80% of a random sample walk to school. At a 100-pupil school, 40% do. Estimate $0.8\\times300=240$ walkers and $0.4\\times100=40$ walkers. The combined estimate is $280/400=0.7$, or 70%. Equal weighting would give only 60%.",
    method: [
      "Find the support fraction in each sample separately.",
      "Multiply each fraction by the population size of its own group. Add the estimated counts.",
      "For an overall percent, divide the combined count by the full population and multiply by 100.",
    ],
    watch:
      "Weight each rate by the number of people it represents. A large sample from a small school does not make that school larger.",
    limit:
      "Correct group weights cannot repair a biased sample within a school. Check the selection method in every group.",
    rule: "If two strata have sizes $A,B$ and estimated proportions $p,q$, the combined proportion is $(Ap+Bq)/(A+B)$.",
    coach:
      "Ask for a prediction before computing. Which school’s sample rate should be closer to the district estimate?",
    targets: ["percent", "count"],
    make(r, count) {
      const size = 200 * r(6, 15),
        proportion = r(6, 9),
        big = (size * proportion) / 10,
        small = size - big,
        a = r(11, 18) * 5,
        b = r(2, 9) * 5,
        num = (big * a) / 100 + (small * b) / 100;
      return {
        prompt: `A district has ${big} students at East and ${small} at West. In separate random samples of 100 from each school, ${a} at East and ${b} at West favor a later start. Apply each sample rate to its school. ${count ? "How many students in the district do you estimate favor it?" : "What percent of the district’s students do you estimate favor it?"}`,
        label: count ? "Students" : "Percent of students",
        answer: count ? num : (num * 100) / size,
        hint: `If ${a} of 100 sampled at East favor the change, what count would that rate predict among ${big} at East?`,
        explanation: [
          `East contributes an estimated $${big}\\times${a}/100=${(big * a) / 100}$ supporters and West $${small}\\times${b}/100=${(small * b) / 100}$.`,
          `Together that is $${(big * a) / 100}+${(small * b) / 100}=${num}$ out of $${big}+${small}=${size}$ students.`,
          `The district estimate is $${num}/${size}\\times100=${(num * 100) / size}$ percent. East has more students, so the estimate is closer to ${a}% than to ${b}%.`,
        ],
        walkthrough: ledger(
          "Estimate by school",
          "School",
          ["Size", "Yes", "Rate"],
          [
            ["East", big, (big * a) / 100, `${a}%`],
            ["West", small, (small * b) / 100, `${b}%`],
            ["All", size, num, `${(num * 100) / size}%`],
          ],
          [
            "Use each school’s enrollment.",
            "Estimate each school’s yes count and add the counts.",
            "Divide yes counts by enrollment in each row.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-pairs",
    skill: "aq-study-variables",
    level: -1,
    title: "Comparing methods in matched pairs",
    goal: "Measure the average time saved by comparing each worker with the same worker.",
    transfer: "Distinguish a faster average from a method that helps everyone.",
    opening:
      "A paired design records two measurements on each person. Each person serves as a comparison for themselves, reducing variation from differences in baseline speed. The explanatory variable here is the method. The response is the time a task takes.",
    headline: "One worker takes longer",
    bridge:
      "A change cuts one worker’s time from 20 to 14 minutes but raises another’s from 10 to 12. Time saved is 6 and $-2$ minutes. The average saving is $(6-2)/2=2$ minutes even though one worker slowed down.",
    method: [
      "Keep the two times for each worker together. Subtract the new time from the original for time saved.",
      "Retain negative savings when a worker took longer. Add the signed changes.",
      "Divide the total by the number of pairs for the average. Compare the individual changes with that average.",
    ],
    watch:
      "Count workers when averaging changes. Each worker contributes two measurements and one change.",
    limit:
      "If everyone tries the new method second, practice can affect the results. Randomizing the order helps separate the method from practice.",
    rule: "For paired measurements $a_i$ and $b_i$, the mean of $a_i-b_i$ equals $\\bar a-\\bar b$. This identity requires averaging over the same complete pairs.",
    coach:
      "Ask for a case with a positive average saving even though most workers slow down.",
    targets: ["mean", "total"],
    make(r, total) {
      const a = r(35, 66),
        b = r(25, 58),
        c = r(40, 72),
        x = r(4, 10),
        y = r(2, 6),
        avg = r(4, 9),
        z = 3 * avg - x + y;
      return {
        prompt: `Three workers each try two packing methods in random order. Times in minutes, listed as original method then new method, are ${a} and ${a - x} for Lee, ${b} and ${b + y} for Sam, and ${c} and ${c - z} for Kim. What is the ${total ? "total net time saved across the three workers" : "mean time saved per worker"} in minutes, original minus new?`,
        label: "Minutes",
        answer: total ? avg * 3 : avg,
        hint: `For Lee, subtract the new time of ${a - x} minutes from ${a}. Keep that subtraction order for each worker.`,
        explanation: [
          `Lee saves $${a}-${a - x}=${x}$ minutes. Sam saves $${b}-${b + y}=-${y}$ minutes because the new method takes longer.`,
          `Kim saves $${c}-${c - z}=${z}$ minutes. The total saving is $${x}-${y}+${z}=${avg * 3}$ minutes.`,
          `The mean saving is $${avg * 3}\\div3=${avg}$ minutes per worker. Sam’s time increased despite the positive average.`,
        ],
        walkthrough: ledger(
          "Minutes per worker",
          "Worker",
          ["Old", "New", "Saved"],
          [
            ["Lee", a, a - x, x],
            ["Sam", b, b + y, -y],
            ["Kim", c, c - z, z],
          ],
          [
            "Start with each worker’s original time.",
            "Match the new time to the same worker.",
            "Subtract within each row and keep the sign.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-mix",
    skill: "aq-study-variables",
    level: 1,
    title: "When a comparison reverses",
    goal: "Compare success rates before and after giving two groups the same mix of cases.",
    transfer:
      "Explain why an overall advantage can disappear inside every category.",
    opening:
      "A confounding variable is related to both the group being compared and the outcome. A repair shop that takes mostly difficult jobs might have a lower overall success rate even if it does better on each kind of job. A common mix gives both shops the same weights.",
    headline: "Which shop does better?",
    bridge:
      "Oak fixes 90% of simple jobs and 50% of complex ones. Elm fixes 80% and 40%. With only 10 simple jobs and 90 complex jobs, Oak fixes $9+45=54$. With 90 simple and 10 complex jobs, Elm fixes $72+4=76$. Oak leads in both categories but Elm leads overall. This reversal is called Simpson’s paradox.",
    method: [
      "For the observed comparison, add each shop’s successes across both categories and divide by its total jobs.",
      "For a common mix, apply each shop’s category rates to the same numbers of simple and complex jobs.",
      "Subtract the two overall percentages in the requested order. A change of sign marks a reversal.",
    ],
    watch:
      "A common mix compares like with like. To reproduce the observed rates, retain each shop’s own case counts.",
    limit:
      "Adjusting for job type cannot control every difference between shops. Even within one category the jobs may differ in difficulty.",
    rule: "With simple-job share $w$ and category success rates $s$ and $c$, the overall rate is $ws+(1-w)c$. Different weights can reverse the ranking of two averages.",
    coach:
      "Ask why Oak must lead under any common mix if its success rate is higher in both categories.",
    targets: ["observed", "balanced"],
    make(r, balanced) {
      const hard = r(2, 6) * 5,
        delta = r(1, 3) * 5,
        easy = hard + r(7, 10) * 5,
        small = 20 * r(1, 2),
        big = 200 - small,
        oak = (small * (easy + delta) + big * (hard + delta)) / 100,
        elm = (big * easy + small * hard) / 100;
      return {
        prompt: `Oak gets ${small} simple and ${big} complex repairs, fixing ${easy + delta}% and ${hard + delta}% respectively. Elm gets ${big} simple and ${small} complex repairs, fixing ${easy}% and ${hard}% respectively. ${balanced ? "Give each shop 100 of each type at its stated rates." : "Use the actual mix of repairs at each shop."} What is the overall success rate difference in percentage points, Oak minus Elm? Keep the sign.`,
        label: "Percentage points",
        answer: balanced ? delta : (oak - elm) / 2,
        hint: `Oak fixes ${easy + delta}% of simple jobs and ${hard + delta}% of complex jobs. Apply those rates to ${balanced ? "100 of each type" : `${small} and ${big} jobs respectively`}.`,
        explanation: [
          `With the original mix Oak fixes $${small}\\times${easy + delta}/100+${big}\\times${hard + delta}/100=${oak}$ jobs. Elm fixes $${big}\\times${easy}/100+${small}\\times${hard}/100=${elm}$.`,
          `Each shop gets 200 jobs. The original difference in points is $${oak}/2-${elm}/2=${(oak - elm) / 2}$.`,
          `With 100 of each type, Oak fixes $${easy + delta}+${hard + delta}=${easy + hard + 2 * delta}$ and Elm $${easy}+${hard}=${easy + hard}$. The equal-mix difference is $${(easy + hard) / 2 + delta}-${(easy + hard) / 2}=${delta}$ points.`,
          `Elm has the easier original mix. ${balanced ? "With the same mix, Oak leads by " + delta + " points." : "With the actual mix, Oak trails by " + (elm - oak) / 2 + " points."}`,
        ],
        walkthrough: ledger(
          "Success rates in percent",
          "Shop",
          ["Actual", "Balanced"],
          [
            ["Oak", oak / 2, (easy + hard) / 2 + delta],
            ["Elm", elm / 2, (easy + hard) / 2],
            ["Gap", (oak - elm) / 2, delta],
          ],
          [
            "Calculate each rate using the shop’s own mix. The gap is Oak minus Elm.",
            "Give both shops equal numbers of each type. The sign reverses.",
          ],
        ),
      };
    },
  },
];
