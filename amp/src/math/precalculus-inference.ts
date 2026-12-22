import { act, f, graph, lessonStep } from "./scene/author";
import { grid, signed, tex, type Task } from "./precalculus-extension-kit";

export const inference: Task[] = [
  {
    id: "pcx-secant",
    skill: "pcx-secant-estimates",
    title: "A straight estimate on a curved path",
    archetype: "function.average-rate-change",
    shown: true,
    goal: "Estimate an interior value from the line through two observations, then measure the signed error.",
    reasoning:
      "Use the direction of bending to explain whether the estimate is too high or too low.",
    summary:
      "Two readings tell you the average change between them. Extending that average across the gap traces a straight line. A third reading can show how much detail the line missed.",
    question: "Why can a correct average give a poor estimate?",
    intuition: tex`A tank contains 10 liters at minute 2 and 26 liters at minute 6. The average gain is $(26-10)/(6-2)=4$ liters per minute. One minute after the first reading, the line predicts 14 liters. If the actual amount is 17, the estimate is low by 3. The signed error, estimate minus actual, is $14-17=-3$.`,
    method: [
      "Subtract endpoint outputs in the same order as their inputs. Divide the two differences to find the slope of the secant, the line through the endpoints.",
      "Multiply the slope by the time since the first reading. Add the first output.",
      "For signed error, subtract the observed value from the estimate. Check that a positive answer means the line lies above the observed point.",
    ],
    watch:
      "Use the elapsed time from the initial reading. Using time from zero shifts the estimate unless the first reading is at zero.",
    contrast:
      "The sign comparison depends on the graph bending the same way throughout the interval. Three readings alone cannot prove how it bends between them.",
    rule: tex`For $a<x<b$, linear interpolation estimates $f(x)$ by $L(x)=f(a)+(x-a)(f(b)-f(a))/(b-a)$. On an interval of strict concavity up the graph lies below the secant, so $L(x)>f(x)$. With strict concavity down the inequality reverses.`,
    coach:
      "Ask the learner to draw two possible curves through the endpoints. Which makes the straight estimate too high?",
    targets: ["estimate", "signed-error"],
    make(r, error) {
      const a = r(1, 5),
        d = r(3, 7),
        b = a + d,
        x = a + r(1, d - 1),
        h = r(7, 16),
        m = r(2, 5),
        k = r(0, 1) ? 1 : -1;
      const end = h + m * d,
        estimate = h + m * (x - a),
        gap = k * (x - a) * (x - b),
        actual = estimate + gap;
      const explanation = [
        tex`Between minutes ${a} and ${b}, the average rate is $(${end}-${h})/(${b}-${a})=${m}$ liters per minute.`,
        tex`Minute ${x} is $${x}-${a}=${x - a}$ ${x - a === 1 ? "minute" : "minutes"} after the first reading. Use that elapsed time for the straight line.`,
        error
          ? tex`The estimate is $${h}+${m}(${x - a})=${estimate}$ liters. The signed error is $${estimate}-${actual}=${-gap}$ liters, so the line lies ${gap > 0 ? "below" : "above"} the observation.`
          : tex`Add the estimated gain to the first reading. At minute ${x} the estimate is $${h}+${m}(${x - a})=${estimate}$ liters.`,
      ];
      const publicRows: [number, number][] = [
        [a, h],
        [b, end],
      ];
      if (error) publicRows.splice(1, 0, [x, actual]);
      let plot = graph({
        id: "g",
        x: [0, b + 1],
        y: [0, Math.max(end, actual) + 4],
        grid: [1, 5],
        axisNames: ["Minutes", "Liters"],
      })
        .point(a, h)
        .point(b, end)
        .segment([a, h], [b, end], { color: "warm" })
        .point(x, estimate, undefined, { color: "warm" });
      if (error)
        plot = plot
          .point(x, actual)
          .segment([x, actual], [x, estimate], { dash: "dash" });
      return {
        prompt: tex`A tank was measured from minute ${a} to minute ${b}. Use the line through the first and last readings. ${error ? `At minute ${x}, what is the line's estimate minus the observed amount in liters?` : `How many liters does the line predict at minute ${x}?`}`,
        answer: error ? -gap : estimate,
        hint: tex`Find the change in liters from minute ${a} to minute ${b}. How far is minute ${x} from the first reading?`,
        explanation,
        given: grid("Measured amounts", ["Minute", "Liters"], publicRows),
        walkthrough: plot.scene({
          title: error
            ? "Compare the straight estimate with the middle reading"
            : "A line joins two readings",
          steps: [
            lessonStep(explanation[0]!, act.trace("g.segment.0")),
            lessonStep(explanation[1]!, act.appear("g.point.2")),
            lessonStep(
              explanation[2]!,
              ...(error
                ? [act.appear("g.point.3"), act.trace("g.segment.1")]
                : [act.highlight("g.point.2")]),
            ),
          ],
        }),
      };
    },
  },
  {
    id: "pcx-exp-fit",
    skill: "pcx-exponential-fit",
    title: "Finding the growth factor without a starting value",
    archetype: "exponential.context",
    shown: true,
    goal: "Infer the percent change per interval or the original amount from two later readings.",
    reasoning:
      "Explain why the quotient of two readings removes the unknown starting amount.",
    summary:
      "A doubling over two hours and a doubling every hour are different growth laws. The time between readings tells you how many copies of the hourly factor acted.",
    question: "What if nobody measured at time zero?",
    intuition: tex`A reading is 18 after one hour and 72 after three. Multiplying the same way each hour gives $72/18=4$ over two hours. The positive factor that acts twice is $\sqrt{4}=2$. Going backward one hour means dividing by 2, so the start was 9. Multiplying by 2 three times returns 72.`,
    method: [
      "Divide the later value by the earlier value. Subtract the times to count how many growth steps occurred.",
      "Take the positive root of that ratio whose index is the number of steps. Subtract one from the factor and multiply by 100 for signed percent change.",
      "For the starting amount, divide the earlier reading by the factor raised to the earlier time. Check against the other reading.",
    ],
    watch:
      "The ratio of readings covers the full gap. It is the one-step factor only when the readings are one step apart.",
    contrast:
      "A factor below one represents decay. For example, multiplying by 0.8 keeps 80% and changes the amount by −20%.",
    rule: tex`For $P(t)=Ab^t$ with $A,b>0$ and $u<v$, division gives $P(v)/P(u)=b^{v-u}$. Thus $b=(P(v)/P(u))^{1/(v-u)}$ and $A=P(u)/b^u$. These two measurements determine the exponential model but cannot establish that the process stays exponential.`,
    coach:
      "Ask why subtracting the two readings would leave the unknown starting amount in the equation.",
    targets: ["percent", "start"],
    make(r, start) {
      const [p, q] = (
        [
          [1, 2],
          [3, 4],
          [4, 5],
          [6, 5],
          [5, 4],
          [3, 2],
        ] as const
      )[r(0, 5)]!;
      const u = r(1, 3),
        steps = r(2, 3),
        v = u + steps,
        z = r(2, 7),
        initial = z * q ** v,
        first = z * q ** steps * p ** u,
        last = z * p ** v,
        factor = p / q,
        rate = (100 * p) / q - 100;
      const explanation = [
        tex`The readings are ${steps} hours apart. Dividing their equations gives $b^{${steps}}=${last}/${first}$.`,
        tex`Take the positive root. The hourly factor is $b=\sqrt[${steps}]{\frac{${last}}{${first}}}=${factor}$.`,
        start
          ? tex`At hour ${u}, $Ab^{${u}}=${first}$. Divide to find $A=${first}/${factor}^{${u}}=${initial}$. Substitution at hour ${v} gives ${last} as required.`
          : tex`The signed hourly percent change is $100(${factor}-1)=${rate}$. That means a ${rate > 0 ? "rise" : "drop"} of ${Math.abs(rate)}%.`,
      ];
      return {
        prompt: tex`A positive amount follows $P(t)=Ab^t$ with $b>0$. The table gives hours ${u} and ${v}. ${start ? "What was the amount at hour zero?" : "What is the signed percent change per hour? Enter a negative number for a decrease."}`,
        answer: start ? initial : rate,
        hint: tex`Divide the amount at hour ${v} by the amount at hour ${u}. Count the hours between those readings before finding the hourly factor.`,
        explanation,
        given: grid(
          "Two later readings",
          ["Hour", "Amount"],
          [
            [u, first],
            [v, last],
          ],
        ),
        walkthrough: grid(
          "Follow each hourly multiplication",
          ["Hour", "Exponent", "Amount"],
          Array.from({ length: v + 1 }, (_, i) => [
            i,
            i,
            z * p ** i * q ** (v - i),
          ]),
          [explanation[0]!, explanation[1]! + " " + explanation[2]!],
        ),
      };
    },
  },
  {
    id: "pcx-log-fit",
    skill: "pcx-log-models",
    title: "Fitting a shifted natural logarithm",
    archetype: "logarithm.context",
    shown: true,
    offset: 1,
    goal: "Fit the starting level and the coefficient of a shifted logarithm using two measurements.",
    reasoning:
      "Explain why subtracting two readings turns their shifted inputs into a ratio.",
    summary:
      "Some instruments can record a reading at time zero even when their model uses a logarithm. Adding one inside the logarithm turns the initial input into one, whose logarithm is zero.",
    question: "What cancels when the readings are subtracted?",
    intuition: tex`The natural logarithm $\ln x$ is the exponent on the number $e$ that gives $x$. For $L(t)=a+b\ln(t+1)$, the values at times 1 and 3 are $a+b\ln 2$ and $a+b\ln 4$. Subtracting cancels $a$. Since $\ln 4-\ln 2=\ln 2$, a gain of 6 over those readings gives $b=6/\ln 2$, about 8.66.`,
    method: [
      "Add one to each time before taking its logarithm. Write both equations using the same two unknowns.",
      "Subtract the earlier equation from the later one. Divide the change in readings by the difference of the logarithms.",
      "Use the exact coefficient in the first equation to recover the starting level. Round only the requested final value.",
    ],
    watch:
      "The difference of two logarithms is the logarithm of a quotient. Subtracting inside the logarithm changes the model.",
    contrast:
      "A zero input is allowed here because of the shift. Negative one is excluded because it makes the logarithm’s argument zero.",
    rule: tex`For $L(t)=a+b\ln(t+1)$ with $t>-1$, two distinct times $u<v$ give $b=(L(v)-L(u))/\ln((v+1)/(u+1))$ and $a=L(u)-b\ln(u+1)$. Since $\ln 1=0$, the value at time zero is $a$.`,
    coach:
      "Ask which two quantities have doubled and which have increased by equal amounts. Have the learner explain why the shift matters.",
    targets: ["coefficient", "initial"],
    make(r, initial) {
      const i = r(1, 4),
        step = r(1, 2),
        u = 2 ** i - 1,
        v = 2 ** (i + step) - 1,
        base = r(6, 21),
        gain = r(3, 12),
        first = base + i * gain,
        last = first + step * gain,
        b = Math.round(gain / Math.LN2);
      const explanation = [
        tex`The two equations are $${first}=a+b\ln ${u + 1}$ and $${last}=a+b\ln ${v + 1}$.`,
        tex`Subtract. The difference is $${last - first}=b\ln(${v + 1}/${u + 1})=b\ln ${2 ** step}$. ${step === 2 ? tex`Since $\ln 4=2\ln 2$, divide by $2\ln 2$` : tex`Divide by $\ln 2$`} to get $b=${gain}/\ln 2$.`,
        initial
          ? tex`Use $b\ln ${u + 1}=(${gain}/\ln 2)(${i === 1 ? "" : i}\ln 2)=${gain * i}$. The first equation gives $a=${first}-${gain}(${i})=${base}$. This is the reading at time zero.`
          : tex`Using $\ln 2\approx 0.693147$, divide ${gain} by $\ln 2$ and round only at the end. The nearest integer to $b$ is ${b}.`,
      ];
      return {
        prompt: tex`A meter follows $L(t)=a+b\ln(t+1)$. The table gives times ${u} and ${v}. ${initial ? tex`What is $L(0)$?` : tex`Using a calculator, what is $b$ rounded to the nearest integer?`}`,
        answer: initial ? base : b,
        hint: tex`Add one to each time, ${u} and ${v}. Subtract the two equations to eliminate $a$.`,
        explanation,
        given: grid(
          "Two meter readings",
          ["Time", "Reading"],
          [
            [u, first],
            [v, last],
          ],
        ),
        walkthrough: grid(
          "Doublings of the shifted input",
          ["Time", "Time + 1", "Doublings", "Reading"],
          [
            [0, 1, 0, base],
            [u, u + 1, i, first],
            [v, v + 1, i + step, last],
          ],
          explanation,
        ),
      };
    },
  },
  {
    id: "pcx-constraint",
    skill: "pcx-model-constraints",
    title: "When a cumulative forecast must stop",
    archetype: "function.model-assumptions",
    goal: "Find the last valid time or largest count for a quadratic model of a running total.",
    reasoning:
      "Explain why a decreasing prediction contradicts a quantity that accumulates.",
    summary:
      "A running total counts everything recorded so far. Even when new arrivals slow down, earlier arrivals still count. A prediction that starts subtracting them has crossed a boundary.",
    question: "Does a positive prediction always make sense?",
    intuition: tex`The rule $N(t)=10t-t^2$ gives 24 arrivals by hour 4, 25 by hour 5 and 24 by hour 6. All three predictions are positive. The last change is impossible for total arrivals. The model must stop by its peak, even though it stays positive for several more hours.`,
    method: [
      "Identify the quantity that cannot decrease. Locate the input of the highest point of the downward-opening parabola.",
      "Substitute that time into the original rule. Compare the value with the next prediction.",
      "Report the time if asked for a domain boundary or the output if asked for the largest predicted total.",
    ],
    watch:
      "The later zero comes after the graph has started falling. Stopping there would already allow impossible decreases.",
    contrast:
      "The number present can fall as people leave. Total arrivals since opening cannot. The meaning of the output decides whether a decline is allowed.",
    rule: tex`For $N(t)=-at^2+bt+c$ with $a,b>0$, completing the square gives $N(t)=-a(t-b/(2a))^2+c+b^2/(4a)$. The rule increases until $t=b/(2a)$ and decreases afterward. A model of cumulative arrivals starting at zero time must end no later than that turning time.`,
    coach:
      "Ask whether the same restriction would apply to the number of people currently inside a building. Which word changes the conclusion?",
    targets: ["cutoff", "maximum"],
    make(r, max) {
      const h = r(3, 11),
        a = r(2, 5),
        b = 2 * a * h,
        c = r(4, 21),
        peak = a * h * h + c;
      const explanation = [
        tex`Total arrivals cannot fall. In $N(t)=-${a}t^2+${b}t+${c}$, the negative leading term makes the parabola open down.`,
        tex`The turning time is $${b}/(2\cdot ${a})=${h}$ hours. One hour later the prediction drops by ${a} arrivals.`,
        max
          ? tex`Substitute the turning time. The largest total is $-${a}(${h})^2+${b}(${h})+${c}=${peak}$.`
          : tex`The running total first stops rising at $t=${h}$. The latest allowed endpoint is ${h} hours.`,
      ];
      return {
        prompt: tex`The cumulative number of arrivals by hour $t$ is modeled by $N(t)=-${a}t^2+${b}t+${c}$ for $t\ge0$. Stop the model before it starts decreasing. ${max ? "What is the largest predicted total?" : "At what time in hours does the model reach that boundary?"}`,
        answer: max ? peak : h,
        hint: tex`The negative coefficient $-${a}$ means the graph bends down. Use the linear coefficient ${b} to locate the turning time.`,
        explanation,
        walkthrough: grid(
          "Why a running total must stop at the peak",
          ["Hour", "Prediction", "Change"],
          [
            [h - 1, peak - a, "—"],
            [h, peak, `+${a}`],
            [h + 1, peak - a, `−${a}`],
          ],
          [explanation[0]!, explanation[1]! + " " + explanation[2]!],
        ),
      };
    },
  },
  {
    id: "pcx-drift",
    skill: "pcx-model-constraints",
    title: "A widening gap between data and forecast",
    archetype: "function.model-assumptions",
    shown: true,
    offset: -1,
    goal: "Calculate an overestimate or its rate of growth when the model and observations move in opposite directions.",
    reasoning: "Use signs to explain why the errors grow.",
    summary:
      "Suppose a forecast agrees with the initial count. If the forecast rises by 3 while the actual count drops by 2, a gap of 5 opens. Both changes push in the same direction when you measure how far the forecast is above the observation.",
    question: "Whose change should be subtracted?",
    intuition: tex`Start with a forecast and a count both equal to 40. A day later they are 43 and 38. The overestimate is $43-38=5$. If both trends continue for a second day, the gap becomes $46-36=10$. A perfect initial fit says little about later accuracy.`,
    method: [
      "Keep the order forecast minus observed throughout. Compute that difference at the start and end.",
      "Subtract the initial gap from the final gap. Divide by the time elapsed for the average increase per day.",
      "Check whether each change made the forecast farther above the observed count. A fall in the observation contributes positively to this gap.",
    ],
    watch:
      "A residual usually means observed minus predicted. An overestimate expressed as forecast minus observed has the opposite sign.",
    contrast:
      "The table describes an average change across the interval. A prediction beyond it requires an assumption that the trends continue.",
    rule: tex`If $E(t)=M(t)-A(t)$, then the change in error is $\Delta E=\Delta M-\Delta A$. When the model rises and the observations fall, $\Delta M>0$ and $\Delta A<0$, so $\Delta E>0$. Starting at agreement, continued changes of those signs increase the absolute error.`,
    coach:
      "Ask how far apart the numbers would be if only the forecast changed. Then restore the fall in the actual count.",
    targets: ["overestimate", "rate"],
    make(r, rate) {
      const a = r(3, 12),
        n = r(2, 7),
        b = a + n,
        s = r(52, 97),
        up = r(2, 7),
        down = r(2, 6),
        m = s + up * n,
        y = s - down * n,
        gap = m - y;
      const explanation = [
        tex`The forecast rises from ${s} to ${m}, a gain of $${m}-${s}=${up * n}$.`,
        tex`The count starts at ${s} too, so the gap begins at zero. The fall in the count of $${s}-${y}=${down * n}$ adds to the gap.`,
        rate
          ? tex`Divide the gap increase by elapsed time. The average is $(${m}-${y})/(${b}-${a})=${up + down}$ per day.`
          : tex`The final overestimate is $${m}-${y}=${gap}$.`,
      ];
      return {
        prompt: tex`Compare the forecast with the observed count from day ${a} to day ${b}. ${rate ? "By how much per day did the overestimate grow on average?" : `How far above the observation is the forecast on day ${b}?`}`,
        answer: rate ? up + down : gap,
        hint: tex`Subtract observed from forecast on day ${a} and again on day ${b}. Keep the order the same.`,
        explanation,
        given: grid(
          "Forecast and observed count",
          ["Day", "Forecast", "Observed"],
          [
            [a, s, s],
            [b, m, y],
          ],
        ),
        walkthrough: grid(
          "How the gap changes",
          ["Day", "Forecast", "Observed", "Gap"],
          [
            [a, s, s, 0],
            [b, m, y, gap],
          ],
          explanation,
        ),
      };
    },
  },
];
