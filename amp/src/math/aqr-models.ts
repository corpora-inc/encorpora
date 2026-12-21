import { powerPlot } from "./aqr-scatter";
import { bars, ledger, type QuantitativeTask } from "./aqr-kit";

export const models: QuantitativeTask[] = [
  {
    id: "aq-logistic",
    skill: "aq-growth-limits",
    level: -1,
    title: "Growth with limited space",
    goal: "Use the fraction of capacity left to predict one step of logistic growth.",
    transfer: "Explain how the model changes near capacity.",
    opening:
      "Carrying capacity is the level that available resources can sustain. In a logistic model, the current population supplies potential growth while crowding reduces the fraction of that growth realized.",
    headline: "Only a quarter of the space is free",
    bridge:
      "Algae cover 60 of 80 square centimeters. Without crowding, the colony could add 12 square centimeters today. The unused fraction is $(80-60)/80=1/4$. Scaling the gain gives $12\\times1/4=3$ more square centimeters and a new area of $60+3=63$.",
    method: [
      "Compute the free space and divide by the full capacity.",
      "Find the unrestricted gain by multiplying the current size by the growth rate. Multiply this gain by the free fraction.",
      "For the next size, add the adjusted gain to the current size. Check the result against capacity.",
    ],
    watch:
      "Apply the free fraction to new growth only. The area already covered stays in the colony.",
    limit:
      "For a second step, recompute the free fraction. The next gain depends on the new size.",
    rule: "At size $N$ with capacity $K$ and unrestricted rate $r$, a discrete logistic step adds $rN(1-N/K)$. For $0\\le N\\le K$ and $0\\le r\\le1$, the gain is nonnegative and fits in the available space.",
    coach:
      "Ask what happens at zero and at capacity. In the model both have zero growth, for different reasons.",
    targets: ["next", "gain"],
    make(r, gainOnly) {
      const scale = r(2, 18),
        capacity = 100 * scale,
        parts = r(1, 4),
        now = 20 * scale * parts,
        rate = 25 * r(1, 4),
        raw = (now * rate) / 100,
        space = capacity - now,
        gain = (raw * space) / capacity;
      return {
        prompt: `A colony covers ${now} square centimeters in a tray with capacity ${capacity} square centimeters. Unrestricted daily growth would add ${rate}% of the current area. Multiply that gain by the fraction of space still free. How many square centimeters will ${gainOnly ? "be added today" : "the colony cover after today’s growth"}?`,
        label: "Square centimeters",
        answer: gainOnly ? gain : now + gain,
        hint: `Subtract the ${now} occupied square centimeters from ${capacity}. What fraction of the tray is free?`,
        explanation: [
          `There are $${capacity}-${now}=${space}$ square centimeters free, a fraction of $${space}/${capacity}=${space / capacity}$ of the tray.`,
          `Without crowding the gain would be $${now}\\times${rate}/100=${raw}$ square centimeters.`,
          `Crowding reduces that gain to $${raw}\\times${space / capacity}=${gain}$ square centimeters.`,
          `The new area is $${now}+${gain}=${now + gain}$ square centimeters, below the capacity of ${capacity}.`,
        ],
        walkthrough: bars(
          "Areas in square centimeters",
          [
            ["Start", now],
            ["Free", space],
            ["Gain", gain],
            ["End", now + gain],
          ],
          [
            "The colony starts here. The dashed line shows full capacity.",
            "Compare the free area with the full tray.",
            "Only a fraction of unrestricted growth fits the model.",
            "Add the reduced gain to the starting area.",
          ],
          capacity,
        ),
      };
    },
  },
  {
    id: "aq-peak",
    skill: "aq-growth-limits",
    level: 1,
    title: "When is the gain largest?",
    goal: "Compare logistic gains at three population sizes.",
    transfer:
      "Explain why equally distant sizes on either side of half capacity give the same gain.",
    opening:
      "A small colony has room to spread but few organisms to do it. A large one has many organisms but little space. In a logistic model the product of size and the free fraction balances those effects.",
    headline: "Two different starts, the same gain",
    bridge:
      "For capacity 100 and unrestricted growth of 100%, a start of 20 gives $20\\times0.8=16$ more. A start of 80 gives $80\\times0.2=16$ more. At 50 the gain is $50\\times0.5=25$. These are gains in one step, before adding the starting sizes.",
    method: [
      "Subtract each starting size from capacity to get unused space.",
      "Multiply each starting size by the unused fraction and compare the three products.",
      "For an advantage in growth, subtract the smaller gain from the largest gain.",
    ],
    watch:
      "Compare gains over equal time intervals. A larger final population can have a smaller gain.",
    limit:
      "Symmetry requires the same capacity and unrestricted growth rate in every trial.",
    rule: "For capacity $K$ and size $N$, the gain at unrestricted rate 100% is $N(K-N)/K$. Rewriting it as $K/4-(N-K/2)^2/K$ shows the largest gain occurs at half capacity.",
    coach:
      "Have the learner pick any two starting sizes adding to capacity. Ask why swapping occupied and free space preserves the product.",
    targets: ["advantage", "maximum"],
    make(r, maximum) {
      const scale = r(2, 35),
        capacity = 100 * scale,
        low = r(1, 4) * 10 * scale,
        high = capacity - low,
        mid = capacity / 2,
        side = (low * high) / capacity,
        peak = capacity / 4;
      return {
        prompt: `Three cultures start with ${low}, ${mid} and ${high} cells. Each has capacity ${capacity} cells. In one hour each adds its starting count times the fraction of capacity unused at the start. ${maximum ? "What is the largest hourly gain in cells among these cultures?" : "What is the difference in cells between the largest and smallest hourly gains?"}`,
        label: "Cells",
        answer: maximum ? peak : peak - side,
        hint: `For the culture with ${low} cells, divide the unused places by ${capacity} to get the free fraction. Repeat for the other two.`,
        explanation: [
          `Starting at ${low}, the unused space is $${capacity}-${low}=${high}$. The gain is $${low}\\times${high}/${capacity}=${side}$ cells.`,
          `Starting at ${high} swaps the factors. Its gain is also ${side} cells.`,
          `The middle culture is half full. It adds $${mid}\\div2=${peak}$ cells, the largest gain.`,
          `In the chart, the left labels are starting counts and the bars measure gains. The difference is $${peak}-${side}=${peak - side}$ cells.`,
        ],
        walkthrough: bars(
          "Cells added in one hour",
          [
            [String(low), side],
            [String(mid), peak],
            [String(high), side],
          ],
          [
            `Start with ${low} cells. Many places are free.`,
            `Start with ${mid} cells. Half of the places are free.`,
            `Start with ${high} cells. Few places are free.`,
            "Labels show starting counts. The longest bar marks the largest gain.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-tier",
    skill: "aq-model-decisions",
    level: -1,
    title: "Where a price rule changes",
    goal: "Compare a tiered price with a flat rate beyond a cutoff.",
    transfer:
      "Find the first whole quantity for which the tiered plan saves money.",
    opening:
      "A piecewise price uses a different rule on each range of quantities. A lower rate for extra units applies only after the cutoff. The first units keep their original cost.",
    headline: "When do the savings catch up?",
    bridge:
      "Printing costs 5 cents per page for the first 10 pages, then 2 cents per extra page. A rival charges 4 cents throughout. At 10 pages the first plan trails by $50-40=10$ cents. Each extra page recovers $4-2=2$ cents. The plans tie at 15 pages. Page 16 makes the first plan cheaper.",
    method: [
      "At the cutoff, multiply the number of units by each plan’s first rate and subtract to find the initial disadvantage.",
      "Find how much of that gap disappears per additional unit. Divide the gap by this saving to find how many extras bring a tie.",
      "Add the cutoff to return to total units. For a strict saving after an exact tie, include one more unit.",
    ],
    watch:
      "The extra count starts at the cutoff. Include the units already purchased.",
    limit:
      "An exact tie saves nothing. If the crossing lies between whole numbers, the next whole quantity is already cheaper.",
    rule: "For a cutoff $c$, initial rate $a$, lower extra rate $b$ and flat competitor rate $f$ with $b<f<a$, the plans tie after $c(a-f)/(f-b)$ extra units.",
    coach:
      "Ask for both bills at the proposed crossing and one page beyond. Use cents throughout.",
    targets: ["strict", "tie"],
    make(r, tie) {
      const flat = r(6, 14),
        drop = r(1, 4),
        premium = r(1, 6),
        first = flat + premium,
        later = flat - drop,
        limit = r(5, 28) * drop,
        deficit = limit * premium,
        extra = deficit / drop,
        total = limit + extra,
        cost = total * flat;
      return {
        prompt: `A shop charges ${first} cents per page for the first ${limit} pages and ${later} cents for each additional page. A rival charges ${flat} cents per page throughout. ${tie ? "At what positive number of pages do the bills match?" : "What is the smallest whole number of pages for which the shop is cheaper?"}`,
        label: "Total pages",
        answer: tie ? total : total + 1,
        hint: `Compare the two bills at ${limit} pages using ${first} and ${flat} cents per page. Which shop has to catch up?`,
        explanation: [
          `The shop starts behind by $${limit}\\times(${first}-${flat})=${deficit}$ cents at the cutoff.`,
          `Each extra page cuts the gap by $${flat}-${later}=${drop}$ cent${drop === 1 ? "" : "s"}. A tie takes $${deficit}\\div${drop}=${extra}$ extra pages.`,
          `That makes $${limit}+${extra}=${total}$ pages in all. Each bill is ${cost} cents.`,
          tie
            ? `The gap shrinks at a constant rate after the cutoff, so this is the only positive tie.`
            : `At ${total + 1} pages the shop charges ${cost + later} cents and the rival ${cost + flat}. This is the first strict saving.`,
        ],
        walkthrough: ledger(
          "Total cost in cents",
          "Pages",
          ["Shop", "Rival"],
          [
            [String(limit), limit * first, limit * flat],
            [String(total), cost, cost],
            [String(total + 1), cost + later, cost + flat],
          ],
          [
            "Use the shop’s two rates on their own ranges.",
            "Compare with the flat rate at the cutoff, tie and next page.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-curve",
    skill: "aq-model-decisions",
    level: 1,
    title: "A pattern with zero correlation",
    goal: "Use errors in a constant prediction to detect a curved relationship.",
    transfer:
      "Explain why zero linear correlation can coexist with a strong pattern.",
    opening:
      "Linear correlation measures how closely two quantities move together along a straight line. A fall followed by a matching rise can cancel in this measure. A residual is the observed value minus the predicted value. When correlation is zero and both variables vary, the straight line that minimizes the sum of squared residuals is flat at the mean response. Check what that line misses.",
    headline: "A flat forecast misses the turn",
    bridge:
      "At three equally spaced temperatures a building uses 12, 6 and 12 units of power. The mean is 10. A forecast of 10 misses by $+2,-4,+2$ in order. The model is too low at both ends and too high in the middle. Distance from the middle temperature might help predict demand.",
    method: [
      "Compute the mean response and use it as the flat prediction.",
      "Subtract that prediction from the requested observation. Keep the sign.",
      "Compare the ends with the middle. Equal responses at opposite distances contribute opposite terms to the linear trend.",
    ],
    watch:
      "Subtract predicted from observed. A negative residual means the prediction was too high.",
    limit:
      "This pattern describes the observations. It cannot establish that changing the temperature alone caused the differences.",
    rule: "For every pair equally spaced around the mean input with equal responses, the terms $(x-\\bar{x})(y-\\bar{y})$ cancel. If both variables vary and all points pair this way apart from a possible center, Pearson correlation is zero.",
    coach:
      "Plot the pairs, then fold the graph down the middle. Ask which points coincide and what a horizontal line misses.",
    targets: ["middle", "last"],
    make(r, last) {
      const center = r(16, 26),
        base = r(10, 45),
        d = r(2, 12),
        high = base + 4 * d,
        low = base + d,
        mean = base + 2 * d,
        y = last ? high : base;
      return {
        prompt: `At ${center - 2}, ${center - 1}, ${center}, ${center + 1} and ${center + 2} degrees Celsius, power use is ${high}, ${low}, ${base}, ${low} and ${high} kilowatts in order. A flat model predicts the mean for all five readings. What is the residual (observed minus predicted) in kilowatts at ${last ? center + 2 : center} degrees?`,
        label: "Residual in kilowatts",
        answer: y - mean,
        hint: `Add the five power readings, including both readings of ${high} kilowatts and both of ${low}. What is their mean?`,
        explanation: [
          `The mean power is $(${high}+${low}+${base}+${low}+${high})/5=${mean}$ kilowatts.`,
          `The observation at ${last ? center + 2 : center} degrees is ${y} kilowatts. Its residual is $${y}-${mean}=${y - mean}$ kilowatts.`,
          `Power is above the prediction at both ends and below it in the center. The matching pairs around ${center} degrees give zero linear correlation even though power follows a clear curve.`,
        ],
        walkthrough: powerPlot(
          center,
          [high, low, base, low, high],
          last ? 4 : 2,
        ),
      };
    },
  },
];
