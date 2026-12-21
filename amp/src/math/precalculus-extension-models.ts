import { act, f, graph, lessonStep } from "./scene/author";
import { grid, signed, tex, type Task } from "./precalculus-extension-kit";

export const models: Task[] = [
  {
    id: "pcx-rate-table",
    title: "When the rate itself changes",
    skill: "pcx-rate-patterns",
    archetype: "function.concavity",
    shown: true,
    goal: "Predict the next average rate or output of a quadratic from equally spaced measurements.",
    reasoning: "Explain why a rising graph can bend down.",
    summary:
      "A train can move forward while slowing down. Its position keeps increasing, but each second it covers less ground. Comparing changes helps separate those two facts.",
    question: "Does a smaller gain mean a loss?",
    intuition:
      "At 0, 2 and 4 seconds a train is 0, 12 and 20 meters from a marker. It gains 12 then 8 meters. Divide each gain by the 2 seconds it took. The average speeds are 6 then 4 meters per second. Both are positive, yet the second is smaller. On a graph of position against time, the segment joining the last two points is less steep.",
    method: [
      "Check that the inputs are equally spaced. Divide each change in output by that spacing to get the average rate.",
      "Subtract the first rate from the second. For a quadratic, a rule with highest power two, the same change repeats over equal steps.",
      "Add that signed change to the last rate. To predict the next output, multiply the new rate by the spacing and add the result to the last output.",
    ],
    watch:
      "A negative change in rate means the slope has decreased. Inspect the slope itself to decide whether the output is decreasing.",
    contrast:
      "Three observations can fit many curves. Extending this pattern needs the assumption that the rule stays quadratic.",
    rule: tex`For $f(x)=ax^2+bx+c$ and step $h>0$, the slope between inputs $x$ and $x+h$ is $2ax+ah+b$. Moving the start ahead by $h$ adds $2ah$ to this slope. Increasing slopes mean the parabola bends up (concave up). Decreasing slopes mean it bends down (concave down).`,
    coach:
      "Ask for a sketch of a graph that rises more slowly over each interval. Have the learner mark two slopes as evidence.",
    targets: ["rate", "output"],
    make(r, output) {
      const h = r(2, 6),
        start = r(3, 16),
        a = r(6, 14),
        d = r(1, 4) * (r(0, 1) ? 1 : -1);
      const rates = [a, a + d, a + 2 * d];
      const y = [
        start,
        start + h * a,
        start + h * (2 * a + d),
        start + h * (3 * a + 3 * d),
      ];
      const explanation = [
        tex`From $x=0$ to $x=${h}$ the gain is $${y[1]}-${start}=${a * h}$. Dividing by ${h} gives an average rate of ${a}.`,
        tex`The next rate is $(${y[2]}-${y[1]})/${h}=${a + d}$. The change in rate is $${a + d}-${a}=${d}$.`,
        tex`Equal steps along a quadratic give equal changes in rate. The next rate is $${a + d}${signed(d)}=${a + 2 * d}$.`,
        ...(output
          ? [
              tex`Multiply this rate by the input step. The next output is $${y[2]}+${h}(${a + 2 * d})=${y[3]}$.`,
            ]
          : []),
      ];
      return {
        prompt: tex`The table gives a quadratic function at intervals of ${h}. ${output ? tex`What is the output at $x=${3 * h}$?` : tex`What is the average rate of change from $x=${2 * h}$ to $x=${3 * h}$?`}`,
        answer: output ? y[3]! : rates[2]!,
        hint: tex`Divide each increase in the table by ${h}. Compare the two rates before extending the pattern to $x=${3 * h}$.`,
        explanation,
        given: grid(
          "Measured outputs",
          ["x", "Output"],
          y.slice(0, 3).map((v, i) => [i * h, v]),
        ),
        walkthrough: grid(
          "Rates on equal input steps",
          ["Interval", "Start", "Gain", "Rate"],
          rates.map((v, i) => [`${i * h} to ${(i + 1) * h}`, y[i]!, h * v, v]),
          [
            tex`Each interval has width ${h}. Read the output at its start.`,
            tex`The first two gains differ by $${h * (a + d)}-${h * a}=${h * d}$. Repeat this change for the last gain.`,
            tex`Divide each gain by ${h}. ${explanation.at(-1)}`,
          ],
        ),
      };
    },
  },
  {
    id: "pcx-hole",
    title: "The point a simplified rule leaves out",
    skill: "rational-function-behavior",
    archetype: "nonlinear.rational-representations",
    offset: -1,
    goal: "Locate a missing point from a quotient and use it to complete the graph.",
    reasoning:
      "Explain why a canceled factor leaves a restriction on the input.",
    summary:
      "Two rules can agree at every input they share and still have different graphs. A single missing input is enough.",
    question: "What does dividing by itself require?",
    intuition: tex`The rule $x/x$ gives 1 at every nonzero input. At zero it asks for $0/0$, which has no defined value. Its graph is a horizontal line with an open circle at $(0,1)$. That one missing point is called a hole. A table using only nonzero inputs cannot distinguish this rule from the constant 1.`,
    method: [
      "Record every input that makes the original bottom of the fraction zero.",
      "Cancel a shared factor only where it is nonzero. Check whether the simplified rule is defined at the excluded input.",
      "When it is defined there, substitute the excluded input into that simpler rule to locate the open circle. Keep the original input excluded unless the question asks you to fill the hole.",
    ],
    watch:
      "Cancel factors, quantities multiplied together. Terms separated by addition cannot be crossed out this way.",
    contrast: tex`In $(x-2)/(x-2)^2$ one factor stays in the bottom. The values grow without bound in size near 2, so there is no finite point to fill.`,
    rule: tex`If $f(x)=(x-a)g(x)/(x-a)$ with $g$ a polynomial, then $f(x)=g(x)$ only for $x\ne a$. The domain, the allowed inputs, excludes $a$. The hole is at $(a,g(a))$. Filling it with $g(a)$ makes the graph continuous there.`,
    coach:
      "Ask for the value at the excluded input twice, once using each rule. Have the learner explain the two different replies.",
    targets: ["height", "shifted-height"],
    make(r, shift) {
      const a = r(2, 6),
        m = r(2, 4),
        b = r(1, 6),
        k = shift ? r(1, 7) : 0,
        y = m * a + b;
      const explanation = [
        tex`At $x=${a}$ the original bottom is zero. Keep $x\ne ${a}$ even after canceling the shared factor.`,
        tex`The remaining line is $y=${m}x+${b}$. Its height at the excluded input would be $${m}(${a})+${b}=${y}$.`,
        shift
          ? tex`Shifting up by ${k} moves the hole to $(${a},${y + k})$. Its input stays the same.`
          : tex`The open circle is at $(${a},${y})$. Assigning the value ${y} there fills the hole.`,
      ];
      const walk = graph({
        id: "g",
        x: [-1, a + 2],
        y: [-2, y + k + 2 * m],
        grid: 1,
      })
        .curve(f.poly(m, b + k))
        .point(a, y + k, undefined, { open: true, color: "warm" })
        .scene({
          title: shift
            ? "The shifted graph with the excluded input"
            : "An open circle marks the hole",
          steps: [
            lessonStep(
              tex`${explanation[0]} Draw the line $y=${m}x+${b + k}$${shift ? ` after adding ${k} to every allowed output` : ""}.`,
              act.trace("g.curve.0"),
            ),
            lessonStep(explanation[2]!, act.appear("g.point.0")),
          ],
        });
      return {
        prompt: tex`Let $f(x)=\frac{(x-${a})(${m}x+${b})}{x-${a}}$. ${shift ? tex`The graph of $f$ shifts up ${k} ${k === 1 ? "unit" : "units"}. What is the height of its hole after the shift?` : "What value would fill the hole so that the graph becomes an unbroken line?"}`,
        answer: y + k,
        hint: tex`Which input makes $x-${a}$ zero? Keep track of it while you simplify the rest of the rule.${shift ? ` Save the shift of ${k} for last.` : ""}`,
        explanation,
        walkthrough: walk,
      };
    },
  },
  {
    id: "pcx-model-window",
    title: "When a prediction stops making sense",
    skill: "model-validation",
    archetype: "function.model-assumptions",
    shown: true,
    goal: "Use two measurements and a capacity limit to bound a linear forecast.",
    reasoning: "Distinguish the final valid sample from the first invalid one.",
    summary:
      "A straight line can match every measurement so far and still predict an impossible amount tomorrow. A physical limit gives a way to test it.",
    question: "Does the filling rule work forever?",
    intuition:
      "A 50-liter vessel starts with 10 liters and gains 8 liters per minute. It reaches 50 liters after 5 minutes. A straight line predicts 58 at minute 6. Water may keep flowing in, but the vessel cannot store that much. The line models stored water only until the vessel fills.",
    method: [
      "Subtract the first measurement from the second and divide by the elapsed time to find the assumed gain per minute.",
      "Subtract the initial amount from the capacity. Divide that space by the rate to find the exact time the vessel fills.",
      "For readings taken at whole minutes, test the last whole minute at or before filling and the next reading. Equality with capacity is allowed.",
    ],
    watch:
      "Use the amount already present. Dividing the entire capacity by the rate assumes an empty vessel.",
    contrast:
      "A measurement at the exact filling time is possible. After that, the formula counts the starting water plus all inflow, including any overflow.",
    rule: tex`If a vessel starts with $b$ liters, fills at $m>0$ liters per minute and holds $C$ liters, then $b+mt$ models storage only for $0\le t\le(C-b)/m$. With constant inflow and overflow, the stored amount thereafter is $C$.`,
    coach:
      "Ask which claim is contradicted by overflow. Could the pump still be operating at the original rate?",
    targets: ["first-invalid", "last-valid-volume"],
    make(r, volume) {
      const b = r(7, 28),
        m = r(3, 12),
        h = r(2, 4),
        n = r(6, 15),
        cap = b + m * n + r(0, m - 1);
      const amount = (i: number) => b + i * m;
      const explanation = [
        tex`The stored amount grows by $${amount(h)}-${b}=${h * m}$ liters in ${h} minutes. The rate is $${h * m}/${h}=${m}$ liters per minute.`,
        tex`The starting space is $${cap}-${b}=${cap - b}$ liters. Divide by the rate of ${m} liters per minute. That allows ${n} complete minutes at this rate with ${cap - amount(n)} ${cap - amount(n) === 1 ? "liter" : "liters"} of space left.`,
        tex`Minute ${n} gives $${b}+${m}(${n})=${amount(n)}$ liters. Minute ${n + 1} predicts ${amount(n + 1)} liters, over the limit. ${volume ? `The last valid whole-minute forecast is ${amount(n)} liters.` : `The first impossible forecast is at minute ${n + 1}.`}`,
      ];
      return {
        prompt: `A tank holds at most ${cap} liters. Extend the table's trend at a constant rate. ${volume ? "How many liters does the model predict at the last whole minute when its forecast fits?" : "At which whole minute does the forecast first exceed capacity?"}`,
        answer: volume ? amount(n) : n + 1,
        hint: `Find the gain per minute from both readings. How much of the ${cap} liters was free at the start?`,
        explanation,
        given: grid(
          "Tank readings",
          ["Minute", "Liters"],
          [
            [0, b],
            [h, amount(h)],
          ],
        ),
        walkthrough: grid(
          "Check both whole minutes",
          ["Minute", "Liters", "Fits?"],
          [
            [0, b, "Yes"],
            [h, amount(h), "Yes"],
            [n, amount(n), "Yes"],
            [n + 1, amount(n + 1), "No"],
          ],
          [explanation[0]! + " " + explanation[1]!, explanation[2]!],
        ),
      };
    },
  },
  {
    id: "pcx-log-scale",
    title: "Calibrating a logarithmic scale",
    skill: "pcx-log-models",
    archetype: "logarithm.context",
    shown: true,
    goal: "Fit a logarithmic response to two readings and predict a new reading.",
    reasoning: "Explain the effect of multiplying the input by a fixed factor.",
    summary:
      "Imagine a dial that advances 3 marks whenever the input doubles. Moving from 1 to 2 and moving from 50 to 100 cause the same change on the dial.",
    question: "How many multiplications took place?",
    intuition: tex`Starting at 1, three doublings give $1,2,4,8$. The logarithm $\log_2 8=3$ counts those doublings. If the dial starts at 10, the reading at 8 is $10+3(3)=19$. A different starting reading shifts the whole scale without changing the size of each step.`,
    method: [
      tex`At $x=1$ the logarithm is zero, so the reading gives the starting value.`,
      "Write the second input as a power of the base, the multiplier in each step. Divide the change in readings by the number of steps.",
      "For a new input, count the steps from 1, multiply by the gain per step and add the initial reading.",
    ],
    watch:
      "Use the number of multiplication steps as the divisor. The difference between inputs measures an additive change.",
    contrast:
      "An input of zero has no place on this scale. Every real power of the positive base gives a positive input.",
    rule: tex`For $L(x)=a+b\log_c x$, take $x>0$, $c>0$ and $c\ne 1$. Since $\log_c(cx)=1+\log_c x$, multiplying the input by $c$ adds $b$ to the reading. The coefficient $b$ can be negative.`,
    coach:
      "Ask why changing the input from 8 to 16 gives the same gain as changing it from 1 to 2.",
    targets: ["gain", "reading"],
    make(r, reading) {
      const base = r(2, 4),
        a = r(5, 18),
        b = r(2, 9),
        steps = r(2, 4),
        x = base ** steps,
        end = x * base;
      const explanation = [
        tex`The reading at 1 gives $a=${a}$ because $\log_{${base}}1=0$.`,
        tex`From 1 to ${x} takes ${steps} multiplications by ${base}. The gain per step is $b=(${a + steps * b}-${a})/${steps}=${b}$.`,
        reading
          ? tex`Going from ${x} to ${end} takes one more step. The new reading is $${a + steps * b}+${b}=${a + (steps + 1) * b}$.`
          : tex`Check the fit. Starting at ${a}, adding ${b} in each of ${steps} steps reaches ${a + steps * b}. The coefficient is $b=${b}$.`,
      ];
      return {
        prompt: tex`A sensor follows $L(x)=a+b\log_{${base}}x$. It was tested at inputs 1 and ${x}. ${reading ? tex`What is $L(${end})$?` : tex`What is the coefficient $b$?`}`,
        answer: reading ? a + (steps + 1) * b : b,
        hint: tex`Count how many times you multiply 1 by ${base} to reach ${x}.${reading ? ` Compare that count with the one for ${end}.` : ""}`,
        explanation,
        given: grid(
          "Calibration readings",
          ["Input", "Reading"],
          [
            [1, a],
            [x, a + steps * b],
          ],
        ),
        walkthrough: grid(
          "A fixed gain per multiplication",
          ["Input", "Steps", "Reading"],
          Array.from({ length: steps + (reading ? 2 : 1) }, (_, i) => [
            base ** i,
            i,
            a + b * i,
          ]),
          [explanation[1]!, explanation[2]!],
        ),
      };
    },
  },
  {
    id: "pcx-semilog",
    title: "From a straight line to exponential growth",
    skill: "pcx-log-models",
    archetype: "exponential.context",
    shown: true,
    goal: "Recover a growth factor or a count from a plot of its logarithm.",
    reasoning:
      "Explain why a straight line on a semilog plot means equal ratios in the original data.",
    summary:
      "On a scale labeled 1, 10, 100, 1000 at equal distances, going up one mark multiplies by ten. The height counts factors of ten.",
    question: "What does the slope measure?",
    intuition: tex`On a semilog plot, one axis uses a logarithmic scale. If height measures $\log_2 N$, then heights 2 and 5 represent $2^2=4$ and $2^5=32$. A rise of 3 represents a factor of $2^3=8$. The same rise gives the same factor wherever the line starts.`,
    method: [
      "Read the horizontal units and the base of the logarithm on the vertical scale. Choose two points on the line. If the scale shows original counts, take their logarithms before finding the rise.",
      "Divide rise by run to find the gain in logged height per input unit. Raise the base to that gain for the original growth factor.",
      "To recover a count at one time, raise the base to the full height at that time.",
    ],
    watch:
      "A rise over several hours measures change over that whole interval. Divide by elapsed hours before finding an hourly factor.",
    contrast:
      "Only positive counts have a real logarithm. A plotted height of zero stands for a count of one.",
    rule: tex`If $\log_b N=a+mt$, then $N=b^a(b^m)^t$ for $b>0$ and $b\ne1$. The intercept gives the logarithm of the starting amount, and the slope gives the logarithm of the per-unit multiplier.`,
    coach:
      "Cover the original vertical labels. Have the learner replace heights 0, 1 and 2 with counts and explain the spacing.",
    targets: ["factor", "count"],
    make(r, count) {
      const b = r(2, 5),
        a = r(1, 4),
        m = r(1, 3),
        h = r(2, 4),
        y = a + h * m;
      const explanation = [
        tex`The plotted height goes from ${a} to ${y} in ${h} hours. Its hourly increase is $(${y}-${a})/${h}=${m}$.`,
        tex`A gain of ${m} in the logarithm means multiplying the count by $${b}^{${m}}=${b ** m}$ per hour.`,
        count
          ? tex`At hour 1 the height is $${a}+${m}=${a + m}$. The count there is $${b}^{${a + m}}=${b ** (a + m)}$.`
          : tex`Check the first hour. The ratio of the counts is $${b}^{${a + m}}/${b}^{${a}}=${b ** m}$, the required hourly factor.`,
      ];
      const plot = () =>
        graph({ id: "g", x: [-1, h + 1], y: [-1, y + 1], grid: 1 })
          .curve(f.poly(m, a), { domain: [0, h], ends: ["none", "none"] })
          .point(0, a, `(0, ${a})`)
          .point(h, y, `(${h}, ${y})`);
      const title = `Hours and log base ${b} of the count`;
      return {
        prompt: tex`Time runs from 0 to ${h} hours. The vertical coordinate is $\log_{${b}} N$ for a count $N$. ${count ? "What is the count at hour 1?" : "By what factor does the count grow each hour?"}`,
        answer: count ? b ** (a + m) : b ** m,
        hint: tex`Find the rise over ${h} hours in the plotted heights. The base ${b} tells how to recover counts.`,
        explanation,
        given: plot().scene({ title }),
        walkthrough: plot()
          .point(1, a + m, undefined, { color: "warm" })
          .scene({
            title,
            steps: [
              lessonStep(
                explanation[0]!,
                act.highlight("g.point.0"),
                act.highlight("g.point.1"),
              ),
              lessonStep(explanation[1]!, act.trace("g.curve.0")),
              lessonStep(explanation[2]!, act.appear("g.point.2")),
            ],
          }),
      };
    },
  },
];
