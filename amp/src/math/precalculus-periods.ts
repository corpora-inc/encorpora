import { act, f, graph, lessonStep } from "./scene/author";
import { grid, tex, type Task } from "./precalculus-extension-kit";

export const periods: Task[] = [
  {
    id: "pcx-cycle",
    skill: "pcx-periodic-motion",
    title: "Timing a rotating marker",
    archetype: "trig.sinusoid-model",
    offset: -1,
    goal: "Locate a specified midline crossing after observing the top or bottom of a rotation.",
    reasoning:
      "Use the direction of motion to distinguish two equal heights in one period.",
    summary:
      "A rotating wheel carries a marker past the center height twice in each turn. On one pass the marker rises. On the other it falls. Its starting point determines which pass happens first.",
    question: "Why does the direction matter?",
    intuition: tex`A wheel takes 12 seconds per turn. Starting at the top, a marker reaches the center height after 3 seconds, the bottom after 6, and the center height again after 9. The first crossing goes down. The second goes up. A quarter turn always takes 3 seconds if angular speed stays constant.`,
    method: [
      "Divide the period, the time for one turn, by four. Record the observation time separately.",
      "Step through the top, center, bottom and center in order, starting at the observed position. Mark the direction at each crossing.",
      "Count the quarter turns to the requested crossing. Add their duration to the observation time.",
    ],
    watch:
      "Half a turn from the top reaches the bottom. Both midline crossings are a quarter turn from an extreme height.",
    contrast:
      "Elapsed time and clock time agree only if the observation was made at time zero. Add the time already on the clock.",
    rule: tex`For center height $d$, radius $a>0$, period $T>0$ and a top at time $u$, height is $h(t)=d+a\cos(2\pi(t-u)/T)$. A bottom at time $u$ changes the plus to a minus. The next two midline times are $u+T/4$ and $u+3T/4$.`,
    coach:
      "Ask how the graph changes if the wheel turns in the opposite direction from the same top position. The height pattern stays the same.",
    targets: ["rising", "falling"],
    make(r, down) {
      const top = Boolean(r(0, 1)),
        start = r(2, 12),
        step = r(2, 7),
        T = 4 * step,
        index = top === down ? 1 : 3,
        time = start + index * step;
      const label = top ? "top" : "bottom";
      const explanation = [
        tex`A turn takes ${T} seconds. Each quarter takes $${T}/4=${step}$ seconds.`,
        tex`Starting at the ${label}, the first midline crossing goes ${top ? "down" : "up"} and the second goes ${top ? "up" : "down"}. Choose the crossing after ${index === 1 ? "one quarter turn" : "three quarter turns"}.`,
        tex`Add the elapsed time to the clock reading. The crossing occurs at $t=${start}+${index}(${step})=${time}$ seconds.`,
      ];
      const plot = graph({
        id: "g",
        x: [start - 1, start + T + 1],
        y: [-1.5, 1.5],
        grid: [step, 1],
        axisNames: ["Seconds", "Height"],
      })
        .curve(f.cos(top ? 1 : -1, (2 * Math.PI) / T, { h: start }), {
          domain: [start, start + T],
          ends: ["none", "none"],
        })
        .point(start, top ? 1 : -1)
        .point(start + step, 0, `t = ${start + step}`)
        .point(start + 3 * step, 0, `t = ${start + 3 * step}`);
      return {
        prompt: tex`A wheel turns at constant speed once every ${T} seconds. At $t=${start}$ seconds a marker is at the ${label}. At what clock time in seconds does it next pass the center height moving ${down ? "down" : "up"}?`,
        answer: time,
        hint: tex`Divide the ${T} seconds into quarter turns. Start counting from the ${label} at $t=${start}$ and track which way the marker moves.`,
        explanation,
        walkthrough: plot.scene({
          title: "Height above the center in units of one radius",
          steps: [
            lessonStep(
              explanation[0]!,
              act.trace("g.curve.0"),
              act.appear("g.point.0"),
            ),
            lessonStep(
              explanation[1]!,
              act.appear("g.point.1"),
              act.appear("g.point.2"),
            ),
            lessonStep(
              explanation[2]!,
              act.highlight(index === 1 ? "g.point.1" : "g.point.2"),
            ),
          ],
        }),
      };
    },
  },
  {
    id: "pcx-wave-rates",
    skill: "pcx-periodic-motion",
    title: "Which way is the slope of a wave changing?",
    archetype: "function.concavity",
    shown: true,
    goal: "Compare two average rates on a sinusoidal arc using the actual interval widths.",
    reasoning:
      "Explain how a wave can fall while its rate of change increases.",
    summary:
      "A point moving along a wave has a height and a direction. Its direction can stay the same while the graph gets steeper or flatter. Comparing slopes tells you which.",
    question: "Can equal changes mean unequal rates?",
    intuition: tex`A height increases from 0 to 6 in one second, then from 6 to 12 in two more seconds. Both gains are 6, but the average rates are 6 and 3 units per second. The wave rises more slowly during the second interval. On a rising quarter wave ending at its crest, the curve flattens as it approaches the crest.`,
    method: [
      "Read the three labeled heights in time order. Subtract consecutive times to get the two interval widths.",
      "Divide each signed height change by its own interval width. Keep the minus sign when the height falls.",
      "For change in rate, subtract the earlier rate from the later one. For a comparison of steepness only, compare their absolute values.",
    ],
    watch:
      "The sign of the height tells which side of the midline the point occupies when that midline is zero. The sign of the slope tells whether the height rises or falls.",
    contrast:
      "A negative slope moving toward zero is increasing. A wave can fall while its rate of change increases.",
    rule: tex`A sinusoid bends down above its midline and up below it. On an arc entirely on one side of that line, successive secant slopes decrease for downward bending and increase for upward bending. A secant slope is the change in height divided by elapsed time.`,
    coach:
      "Have the learner reflect the arc across the horizontal axis. Ask which rates change sign and whether the interval widths change.",
    targets: ["second-rate", "change"],
    make(r, change) {
      const step = r(1, 4),
        a = r(2, 7),
        amp = 4 * a * step,
        s = r(0, 1) ? 1 : -1,
        start = r(1, 9),
        b = start + step,
        c = start + 3 * step,
        mid = (s * amp) / 2,
        end = s * amp;
      const first = s * 2 * a,
        last = s * a;
      const explanation = [
        tex`From ${start} to ${b} seconds, the signed height change is ${mid}. The average rate is $${mid}/${step}=${first}$ units per second.`,
        tex`From ${b} to ${c} seconds, the height changes by ${mid} again, but ${2 * step} seconds elapse. The rate is $${mid}/${2 * step}=${last}$ units per second.`,
        change
          ? tex`Later minus earlier gives $${last}-${first < 0 ? `(${first})` : first}=${last - first}$ units per second. The rate ${s > 0 ? "decreases as the wave bends down" : "increases as the wave bends up"}.`
          : tex`The second interval lasts twice as long for the same change. Its average rate is ${last} units per second.`,
      ];
      const plot = () =>
        graph({
          id: "g",
          x: [start - 1, c + 1],
          y: s > 0 ? [-amp / 4, amp * 1.25] : [-amp * 1.25, amp / 4],
          grid: [step, amp / 4],
          axisNames: ["Seconds", "Height"],
        })
          .curve(f.sin(s * amp, Math.PI / (6 * step), { h: start }), {
            domain: [start, c],
            ends: ["none", "none"],
          })
          .point(start, 0, `(${start}, 0)`)
          .point(b, mid, `(${b}, ${mid})`)
          .point(c, end, `(${c}, ${end})`);
      const title = "Three points on a quarter wave";
      return {
        prompt: tex`A wave has midline $y=0$. Compare the intervals from ${start} to ${b} seconds and from ${b} to ${c} seconds. What is ${change ? "the second average rate minus the first" : "the average rate of change on the second interval"} in units per second?`,
        answer: change ? last - first : last,
        hint: tex`Compare the time from ${start} to ${b} seconds with the time from ${b} to ${c} seconds. Divide each change in height by its own duration.`,
        explanation,
        given: plot().scene({ title }),
        walkthrough: plot()
          .segment([start, 0], [b, mid], { color: "warm", dash: "dash" })
          .segment([b, mid], [c, end], { color: "warm", dash: "dash" })
          .scene({
            title,
            steps: [
              lessonStep(explanation[0]!, act.trace("g.segment.0")),
              lessonStep(explanation[1]!, act.trace("g.segment.1")),
              lessonStep(explanation[2]!, act.highlight("g.segment.1")),
            ],
          }),
      };
    },
  },
  {
    id: "pcx-angle-set",
    skill: "trigonometric-equations",
    title: "Every solution of a squared tangent equation",
    archetype: "trig.equation",
    offset: 1,
    goal: "Find a complete set of angles on a bounded interval and give its size or final member.",
    reasoning:
      "Explain why both signs are needed and how the angle multiplier changes the spacing.",
    summary:
      "Squaring hides a sign. When a square equals one, the original number may be one or negative one. A trigonometric equation can repeat both possibilities many times.",
    question: "Why are the answers closer together than one tangent period?",
    intuition: tex`In degrees, $\tan u=1$ first at $45^\circ$ and $\tan u=-1$ first at $135^\circ$ among positive angles. Each pattern repeats every $180^\circ$. Together they give $45^\circ,135^\circ,225^\circ,315^\circ$ in one turn. For $\tan^2(3x)=1$, divide every inside angle by 3, including the spacing between successive answers.`,
    method: [
      "Take both square roots and write the two tangent equations. Multiply the input interval by the positive angle multiplier.",
      "Start the inside angles at 45 degrees and count by 90 degrees. Stop at the transformed upper bound, observing whether it is included.",
      "Divide each inside solution by the multiplier. Check that the next candidate falls outside the original interval.",
    ],
    watch:
      "Tangent itself repeats every 180 degrees. Its square takes the same value after 90 degrees in this equation because the sign of a value of magnitude one reverses.",
    contrast:
      "Tangent is undefined where cosine is zero. Those breaks are 90 degrees plus whole multiples of 180 degrees and never solve the equation.",
    rule: tex`In degrees, $\tan^2(mx)=1$ for $m>0$ exactly when $mx=45+90k$ for an integer $k$. Restrict $x=(45+90k)/m$ to the requested interval. In radians replace 45 by $\pi/4$ and 90 by $\pi/2$.`,
    coach:
      "Ask the learner to generate just the positive-tangent family. Have them show where the other solutions fit between consecutive members.",
    targets: ["count", "last"],
    make(r, last) {
      const m = ([3, 5, 9, 15] as const)[r(0, 3)]!,
        count = r(2, 6),
        first = 45 / m,
        step = 90 / m,
        upper = (count - 1) * step + first + r(1, first),
        end = first + (count - 1) * step;
      const explanation = [
        tex`The tangent must be 1 or $-1$. The inside angles begin at 45 degrees and recur every 90 degrees.`,
        tex`Divide by ${m}. The inputs start at ${first} degrees and differ by ${step} degrees. The last one below ${upper} is ${end}, because the next is ${end + step}.`,
        last
          ? tex`The greatest solution is $x=${end}$ degrees. Its inside angle is $${m}(${end})=${m * end}$ degrees.`
          : tex`The number of gaps is $(${end}-${first})/${step}=${count - 1}$. Include the first input to get ${count} solutions.`,
      ];
      return {
        prompt: tex`In degrees, solve $\tan^2(${m}x)=1$ on $0\le x<${upper}$. ${last ? "What is the greatest solution?" : "How many solutions are there?"}`,
        answer: last ? end : count,
        hint: tex`Keep both signs of the tangent. Multiply the bound ${upper} by ${m} to get the bound for the inside angle.`,
        explanation,
        walkthrough: grid(
          "All allowed angles in degrees",
          ["Solution", "Tangent", "Inside", "Input"],
          Array.from({ length: count }, (_, i) => [
            i + 1,
            i % 2 ? -1 : 1,
            45 + 90 * i,
            first + step * i,
          ]),
          explanation,
        ),
      };
    },
  },
  {
    id: "pcx-exp-roots",
    skill: "pcx-composed-equations",
    title: "A quadratic hidden inside an exponential",
    archetype: "logarithm.solve",
    goal: "Recognize a squared exponential, solve a quadratic and recover a valid real input.",
    reasoning:
      "Explain why a negative quadratic root does not give a real exponential solution.",
    summary:
      "A repeated expression can be treated as one unknown. Solving for that unknown is only half the work. Its value must also be possible in the original expression.",
    question: "Why can two factors give one real solution?",
    intuition: tex`Let $u=2^x$. Then $4^x=(2^x)^2=u^2$. The equation $4^x-5(2^x)-6=0$ becomes $(u-6)(u+1)=0$. The roots are 6 and $-1$. A positive base raised to a real power is always positive, so only $2^x=6$ survives. The solution is $x=\log_2 6$.`,
    method: [
      "Name the smaller exponential. Check that squaring it gives the other power, including any shift inside the exponent.",
      "Move everything to one side and factor the quadratic. List both roots and discard any that are not positive.",
      "Set the original exponential equal to the surviving root. Take a logarithm or match powers of the base, then undo any shift.",
    ],
    watch:
      "A root of the quadratic is a value of the exponential expression. Solve for the exponent before reporting the input.",
    contrast:
      "The positivity restriction is on the value of the exponential. Its exponent can be negative.",
    rule: tex`With $b>0$ and $b\ne1$, set $u=b^{x+h}$ so $b^{2(x+h)}=u^2$. For every positive quadratic root $u$, exactly one real input satisfies $x=\log_b u-h$. Nonpositive roots supply no real input.`,
    coach:
      "Ask the learner to explain why a negative exponent is allowed. Check by evaluating two raised to negative one.",
    targets: ["ordinary", "shifted"],
    make(r, shifted) {
      const b = r(2, 4),
        k = r(3, 7 - b),
        u = b ** k,
        n = r(2, 6),
        h = shifted ? r(1, 7) : 0,
        exp = shifted ? `x+${h}` : "x",
        term = shifted ? `2(x+${h})` : "2x";
      const explanation = [
        tex`Let $u=${b}^{${exp}}$. Its square is $${b}^{${term}}$. The equation becomes $u^2-${u - n}u-${u * n}=0$.`,
        tex`Factor to get $(u-${u})(u+${n})=0$. Reject $u=-${n}$ because a positive base raised to a real exponent cannot be negative.`,
        tex`The surviving root gives $${b}^{${exp}}=${u}=${b}^{${k}}$. Match the exponents${shifted ? ` and subtract ${h}` : ""} to obtain $x=${k - h}$.`,
      ];
      return {
        prompt: tex`Find the real solution of $${b}^{${term}}-${u - n}(${b}^{${exp}})-${u * n}=0$.`,
        answer: k - h,
        hint: tex`Use $u=${b}^{${exp}}$. Which two factors of ${u * n} differ by ${u - n}?`,
        explanation,
        walkthrough: grid(
          "Check both roots before taking a logarithm",
          ["Root", "Positive?", "Input"],
          [
            [u, "Yes", k - h],
            [-n, "No", "None"],
          ],
          [explanation[1]!, explanation[2]!],
        ),
      };
    },
  },
];
