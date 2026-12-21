import { ledger, type QuantitativeTask } from "./aqr-kit";
import { drawing, line, mark } from "./discrete-visual";
import { act, lessonStep, scene } from "./scene/author";
import type { Element } from "./scene/spec";

function attendance(a: number, b: number, base: number, solved: boolean) {
  const bottom = solved ? 0 : base,
    top = 180,
    project = (v: number) => (top * (v - bottom)) / (b - bottom);
  const title = solved ? "Attendance from zero" : "Reported attendance";
  const parts: Element[] = [
    line([-10, 0], [220, 0], "baseline"),
    mark([-39, 0], String(bottom), "ink", "tick"),
  ];
  for (const [i, value] of [a, b].entries()) {
    const x = 50 + 104 * i,
      h = project(value);
    parts.push(
      {
        type: "rect",
        id: "bar" + i,
        at: [x - 32, 0],
        size: [64, h],
        fill: i ? "warm-fill" : "accent-fill",
        stroke: i ? "warm" : "accent",
        width: 2,
      },
      mark([x, h + 21], String(value), "ink", "count" + i),
      mark([x, -24], i ? "June" : "May"),
    );
  }
  const note = `The bars start at ${bottom} people. May has ${a} attendees and June has ${b}.`;
  if (!solved)
    return scene(...parts).build({ title, width: 360, maxHeight: 292, note });
  return drawing(
    title,
    parts,
    [
      lessonStep(
        "Redraw from zero. Each height now measures an actual count.",
        act.highlight("tick"),
      ),
      lessonStep(
        "Compare the two counts. Moving the baseline changed the visible ratio and left the counts fixed.",
        act.highlight("count0"),
        act.highlight("count1"),
      ),
    ],
    note,
  );
}

export const comparisons: QuantitativeTask[] = [
  {
    id: "aq-truncated-axis",
    skill: "aq-evidence-scales",
    level: -1,
    diagram: true,
    title: "When the bars exaggerate a change",
    goal: "Compare an actual percent increase with the apparent ratio of bar heights.",
    transfer:
      "Explain why a shifted baseline preserves differences but distorts ratios.",
    opening:
      "A bar represents a quantity by its length. A chart starting above zero cuts the same amount off each bar. The difference in their lengths stays the same in chart units, but the shorter bar loses a larger share of its height.",
    headline: "Twice the height for ten percent more",
    bridge:
      "A chart starts at 90 and shows 100 and 110 visitors. Its bars have heights 10 and 20. The second looks twice as tall. Actual attendance rose by $10/100=0.10$, or 10%.",
    method: [
      "Subtract the chart baseline from each count. Divide the later height by the earlier height to find the visible ratio.",
      "For actual growth, subtract the earlier count from the later one. Divide the difference by the original count and multiply by 100.",
      "Redraw from zero and check which ratio matches the original counts.",
    ],
    watch:
      "A ratio of bar heights uses lengths above the baseline. A percentage increase uses the original count as its denominator.",
    limit:
      "A zoomed line plot can show small changes clearly. If lengths encode amounts, give the reader a zero baseline.",
    rule: "For counts $a<b$ and baseline $0<c<a$, the visible ratio $(b-c)/(a-c)$ exceeds $b/a$. Both displays have difference $b-a$ in the original units.",
    coach:
      "Move the baseline nearer the first value. Ask what happens to the height ratio and to the actual attendance.",
    targets: ["actual", "visible"],
    make(r, visible) {
      const multiple = r(2, 5),
        unit = r(2, 14),
        step = r(2, 8),
        a = unit * 100,
        b = a + unit * step * (multiple - 1),
        base = a - unit * step,
        percent = step * (multiple - 1);
      return {
        prompt: `Attendance went from ${a} people in May to ${b} in June. The chart starts both bars at ${base}. ${visible ? "How many times as tall is the June bar as the May bar on the original chart?" : "By what percent did actual attendance increase?"}`,
        label: visible ? "Height ratio" : "Percent increase",
        answer: visible ? multiple : percent,
        hint: visible
          ? `Subtract the chart baseline of ${base} from each count before comparing the lengths.`
          : `How many more people attended in June than the ${a} who attended in May? Compare that gain with May’s attendance.`,
        explanation: [
          `Above the original baseline, the May height was $${a}-${base}=${a - base}$. The June height was $${b}-${base}=${b - base}$.`,
          `The original chart made June look $${b - base}\\div${a - base}=${multiple}$ times as tall.`,
          `The gain was $${b}-${a}=${b - a}$ people, so the true increase was $${b - a}\\div${a}\\times100=${percent}$ percent.`,
          visible
            ? `Redrawing from zero gives a height ratio of $${b}/${a}=${b / a}$ instead of ${multiple}.`
            : `The zero-based chart shows ${percent}% growth. The original bar heights suggested ${100 * (multiple - 1)}% growth.`,
        ],
        diagram: attendance(a, b, base, false),
        walkthrough: attendance(a, b, base, true),
      };
    },
  },
  {
    id: "aq-pooled",
    skill: "aq-evidence-scales",
    level: 0,
    title: "Two groups become one distribution",
    goal: "Find a combined median or range from two ordered lists.",
    transfer:
      "Explain why averaging the two group medians can give the wrong center.",
    opening:
      "Pooling means joining all the observations into one data set. A median depends on positions in the ordered data. Sorting the combined list can put both middle observations in the same original group.",
    headline: "A small group at the high end",
    bridge:
      "One line has waits of 2, 3, 5 and 6 minutes. Another has waits of 12 and 16. Their medians are 4 and 14. The six waits together have middle values 5 and 6, so the pooled median is 5.5 minutes. Averaging 4 and 14 would give 9.",
    method: [
      "Combine the observations and sort from least to greatest. Keep repeated values.",
      "For an even number of observations average the two middle values for the median.",
      "For the range subtract the smallest value anywhere in the combined data from the largest value anywhere.",
    ],
    watch:
      "Keep every observation. Counting each distinct value once can change which values occupy the middle.",
    limit:
      "Group medians and ranges alone generally do not determine the combined median. Ask for the observations or enough information about their order.",
    rule: "If $2n$ observations in order are $x_1,\\ldots,x_{2n}$, their median is $(x_n+x_{n+1})/2$ and their range is $x_{2n}-x_1$.",
    coach:
      "Ask which statistic changes when the longest wait doubles. Check that the middle positions stay in place.",
    targets: ["median", "range"],
    make(r, range) {
      const low = r(2, 14),
        a = low + r(1, 4),
        b = a + r(0, 4),
        c = b + r(1, 5),
        d = c + r(0, 6),
        e = d + r(2, 6),
        f = e + r(2, 6),
        high = f + r(5, 10);
      const first = [low, a, b, c, d, e, f, high],
        second: number[] = [];
      while (second.length < 3)
        second.push(first.splice(r(0, first.length - 1), 1)[0]!);
      second.sort((x, y) => x - y);
      const median = (c + d) / 2,
        groupAvg = (first[2]! + second[1]!) / 2;
      return {
        prompt: `Morning waits were ${first.join(", ")} minutes. Afternoon waits were ${second.join(", ")} minutes. What is the ${range ? "range" : "median"} of all the waits together in minutes?`,
        label: "Minutes",
        answer: range ? high - low : median,
        hint: range
          ? `Compare the two group minima, ${first[0]} and ${second[0]}, then compare the maxima.`
          : `Start by comparing ${first[0]} and ${second[0]}. Merge the lists in order and count each occurrence separately.`,
        explanation: [
          `The eight waits in order are ${[low, a, b, c, d, e, f, high].join(", ")} minutes.`,
          `Positions four and five contain ${c} and ${d}. Their average is $(${c}+${d})/2=${median}$ minutes.`,
          `The full range is $${high}-${low}=${high - low}$ minutes.`,
          range
            ? `Use both lists when choosing the extremes. The range across both is ${high - low} minutes.`
            : `Averaging the separate medians gives $(${first[2]}+${second[1]})/2=${groupAvg}$ minutes. ${groupAvg === median ? "Here the two methods happen to agree. The middle positions in the combined order establish the median." : "That misses the pooled median of " + median + " minutes."}`,
        ],
        walkthrough: ledger(
          "Waiting times in minutes",
          "Group",
          ["Low", "Median", "High"],
          [
            ["Morning", first[0]!, first[2]!, first[4]!],
            ["Later", second[0]!, second[1]!, second[2]!],
            ["All", low, median, high],
          ],
          [
            "Find the smallest wait across both groups.",
            "Use middle positions within each ordered list.",
            "Find the largest wait, then compare the extremes.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-grid-sample",
    skill: "aq-study-variables",
    level: 1,
    title: "Equal chances, different samples",
    goal: "Compute inclusion probabilities when taking a random sample within every class.",
    transfer:
      "Explain why sampling one whole class can miss variation across classes.",
    opening:
      "A stratified sample draws separately from every group. A cluster sample draws whole groups. Either design can give every student the same chance of selection while giving pairs of students very different chances of appearing together.",
    headline: "Two ways to select twenty",
    bridge:
      "Four classes each have 20 students. Select one entire class at random or select 5 students at random within each class. A particular student has a 25% chance in either design. Two friends in different classes can never appear together in the first design. In the second, independent draws across classes give a chance of $1/4\\times1/4=1/16$.",
    method: [
      "Divide the number selected in a class by its enrollment to get one student’s chance.",
      "For two named students in different classes, multiply their chances when class selections are independent.",
      "For a sample of one entire class, ask whether that class could include both students. Compare the designs on the same sample size.",
    ],
    watch:
      "Students in the same class share a draw without replacement. The independent product here is for separate classes.",
    limit:
      "Equal individual chances do not guarantee the same precision. If classes differ greatly, sampling within each class keeps every class represented.",
    rule: "With $k$ equal classes of size $n$, independently sampling $s$ students from each gives a specified cross-class pair probability $(s/n)^2$. Sampling one whole class gives zero for that pair.",
    coach:
      "Ask which design guarantees representation from every class and which might be faster to administer.",
    targets: ["pair", "single"],
    make(r, single) {
      const k = r(4, 10),
        denom = [2, 4, 5][r(0, 2)]!,
        size = denom * r(Math.ceil(17 / denom), Math.floor(32 / denom)),
        take = size / denom,
        one = 100 / denom,
        two = (one * one) / 100;
      return {
        prompt: `There are ${k} classes of ${size} students each. Independently in each class, choose ${take} students uniformly at random without replacement. Lee and Sam are in different classes. What is the percent chance ${single ? "that Lee is selected" : "that both Lee and Sam are selected"}?`,
        label: "Percent chance",
        answer: single ? one : two,
        hint: `Within Lee’s class, compare the ${take} students chosen with the ${size} available.`,
        explanation: [
          `Every student in Lee’s class has chance $${take}/${size}=1/${denom}$ of selection, or ${one}%.`,
          `Sam’s class makes an independent selection. The chance both are selected is $1/${denom}\\times1/${denom}=1/${denom * denom}$, or ${two}%.`,
          single
            ? `For Lee alone only the first probability matters, ${one}%.`
            : `Choosing one entire class would give Lee a chance of $1/${k}$ and could never select this pair together.`,
        ],
        walkthrough: ledger(
          "Who can appear together?",
          "Class",
          ["Count", "Lee", "Both"],
          [
            ["Each", take * k, `${one}%`, `${two}%`],
            ["One", size, `1/${k}`, "0%"],
          ],
          [
            "Compare sampling within each class with taking one whole class. The sample sizes can differ.",
            "For Lee, compare the fraction taken in each class with the chance of selecting Lee’s class.",
            "Only independent draws across classes can include this pair under these two designs.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-sampling-gradient",
    skill: "aq-study-variables",
    level: 1,
    title: "An unbiased plan can miss by a lot",
    goal: "Measure a selected cluster’s error and the probability that a random cluster understates a population rate.",
    transfer:
      "Distinguish an error in one sample from the long-run bias of a sampling procedure.",
    opening:
      "A cluster is a group sampled as a whole. Suppose clusters have equal size and one is selected uniformly. The average of all possible cluster rates then equals the population rate. Any one cluster can give a poor estimate.",
    headline: "Equal chances with unequal errors",
    bridge:
      "Three equal sections of a riverbank have damage rates of 10%, 10% and 40%. Their combined rate is 20%. Two sections underestimate by 10 percentage points each. The third overestimates by 20 points. The errors cancel on average even though an underestimate is more likely.",
    method: [
      "Find the population rate. For groups of equal size, take the ordinary mean of their rates.",
      "Subtract the population rate from each group’s rate. A negative difference is an underestimate.",
      "For a probability, count the groups with the requested sign and divide by the number of equally likely groups. Check that all signed errors sum to zero.",
    ],
    watch:
      "The frequency of underestimates and their size answer different questions. A few large errors can balance many smaller ones.",
    limit:
      "For unequal group sizes, a simple average of group rates can differ from the population rate. Use the counts of units in each group as weights.",
    rule: "For equally sized groups with rates $r_i$ and mean rate $m$, the signed errors satisfy $\\sum_i(r_i-m)=0$. Uniformly selecting one group gives expected error zero.",
    coach:
      "Compare choosing one bed by chance with always taking the bed beside the gate. Which procedure samples every location over repeated draws?",
    targets: ["error", "chance"],
    make(r, chance) {
      const a = r(4, 18),
        scale = r(2, 6),
        pattern = [
          [0, 1, 2, 9],
          [0, 2, 7, 11],
          [0, 7, 8, 9],
        ][r(0, 2)]!,
        rates = pattern.map((x) => a + x * scale);
      if (r(0, 1)) rates.reverse();
      const beds = ["A", "B", "C", "D"],
        index = r(0, 3),
        mean = rates.reduce((s, x) => s + x, 0) / 4,
        errors = rates.map((x) => x - mean),
        below = errors.filter((x) => x < 0).length,
        selected = rates[index]!,
        error = errors[index]!;
      return {
        prompt: `A greenhouse has four beds of equal size with the same number of plants. From the door to the back, the percentages of plants with blooms in beds $A$, $B$, $C$ and $D$ are ${rates.join("%, ")}%. A survey selects one whole bed uniformly at random and reports its bloom rate. ${chance ? "What is the percent chance that the survey underestimates the whole greenhouse rate?" : `If it selects bed $${beds[index]}$, what is the signed error in percentage points, reported rate minus whole greenhouse rate?`}`,
        answer: chance ? 25 * below : error,
        label: chance ? "Percent chance" : "Percentage points",
        hint: `Each bed contributes equally. Average ${rates.join(", ")} and compare each rate with that average.`,
        explanation: [
          `The whole greenhouse rate is $(${rates.join("+")})/4=${mean}$ percent because the beds contain equal numbers of plants.`,
          `Subtract ${mean} from each rate. In order from the door the signed errors are ${errors.join(", ")} percentage points.`,
          `The errors sum to zero. This design has no average bias, even though every bed gives an error.`,
          chance
            ? `Negative errors occur in ${below} of the four beds. The chance of underestimating is $${below}/4\\times100=${25 * below}$ percent.`
            : `Bed $${beds[index]}$ gives an error of $${selected}-${mean}=${error}$ percentage points, an ${error < 0 ? "underestimate" : "overestimate"}.`,
        ],
        walkthrough: ledger(
          "Bloom rates and signed errors",
          "Bed",
          ["Rate", "Mean", "Error"],
          rates.map((rate, i) => [
            beds[i]!,
            `${rate}%`,
            `${mean}%`,
            errors[i]!,
          ]),
          [
            "Each bed is equally likely.",
            "The whole greenhouse rate is the mean of the bed rates.",
            "Read the signed differences in percentage points. A negative value marks an underestimate.",
          ],
        ),
      };
    },
  },
];
