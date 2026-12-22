import { act, f, graph, lessonStep } from "./scene/author";
import { grid, signed, tex, type Task } from "./precalculus-extension-kit";

export const representations: Task[] = [
  {
    id: "pcx-composition",
    skill: "function-composition",
    title: "One rule feeds another",
    archetype: "function.composition",
    shown: true,
    offset: 1,
    goal: "Use a point or a row as the input to a second rule.",
    reasoning: "Explain which coordinate belongs in the outer function.",
    summary:
      "A store weighs a parcel, then uses the weight to find the price. The price rule needs the result of the weighing step. Two functions can pass a number from one to the other in just this way.",
    question: "Which number enters the next rule?",
    intuition: tex`A point $(2,5)$ on the graph of $f$ means $f(2)=5$. Suppose $g(x)=x^2-1$. To evaluate the composition $g(f(2))$, work from the inside out. Replace $f(2)$ by 5 to get $g(5)=25-1=24$. Evaluating $g(2)$ would skip the first step.`,
    method: [
      "Find the requested input on the horizontal axis or in the input column. Read its paired output.",
      "Write that output in parentheses wherever the input appears in the outer rule.",
      "Evaluate powers before multiplying and subtracting. Check that your result comes from the outer rule.",
    ],
    watch: tex`Read $g(f(x))$ as $f$ first, then $g$. The outside letter names the last operation.`,
    contrast:
      "An input that works for the first rule can give an output that the second rule cannot accept. Check both domains.",
    rule: tex`The composition $(g\circ f)(x)=g(f(x))$ is defined exactly where $x$ belongs to the domain of $f$ and $f(x)$ belongs to the domain of $g$. A domain is the set of allowed inputs.`,
    coach:
      "Ask the learner to say which number each function receives. Then cover the first output and ask what information is missing.",
    targets: ["graph", "table"],
    make(r, tabular) {
      const x = r(2, 6),
        y = r(2, 7),
        a = r(2, 6),
        b = r(3, 14),
        answer = a * y ** 3 - b;
      const explanation = [
        tex`At $x=${x}$, read the paired output $f(${x})=${y}$.`,
        tex`That output becomes the input to $g$. Substitute ${y} into $g(x)=${a}x^3-${b}$.`,
        tex`Cube first. The result is $${a}(${y})^3-${b}=${a}(${y ** 3})-${b}=${answer}$.`,
      ];
      const points = [
        [x - 1, y + 2],
        [x, y],
        [x + 1, y + 1],
      ] as const;
      const plot = () =>
        graph({
          id: "g",
          x: [-1, x + 2],
          y: [Math.min(-1, y - x - 1), y + 3],
          grid: 1,
        })
          .curve(f.poly(1, y - x), {
            domain: [0, x + 1],
            ends: ["none", "none"],
          })
          .point(x, y, `(${x}, ${y})`);
      return {
        prompt: tex`The ${tabular ? "table" : "graph"} gives $f$. Let $g(x)=${a}x^3-${b}$. What is $g(f(${x}))$?`,
        answer,
        hint: tex`Start at input ${x}. Read the output of $f$ before using the multiplier ${a} and subtracting ${b}.`,
        explanation,
        given: tabular
          ? grid(
              "Inputs and outputs of the first rule",
              ["x", "f(x)"],
              points.map(([u, v]) => [u, v]),
            )
          : plot().scene({ title: "The first function" }),
        walkthrough: tabular
          ? grid(
              "Carry one output into the next rule",
              ["Input", "f(x)", "Cube", "g(f(x))"],
              points.map(([u, v]) => [u, v, v ** 3, a * v ** 3 - b]),
              explanation,
            )
          : plot()
              .segment([x, 0], [x, y], { dash: "dash" })
              .segment([x, y], [0, y], { dash: "dash" })
              .scene({
                title: "From the input axis to the next input",
                steps: [
                  lessonStep(explanation[0]!, act.trace("g.segment.0")),
                  lessonStep(explanation[1]!, act.trace("g.segment.1")),
                  lessonStep(explanation[2]!, act.highlight("g.point.0")),
                ],
              }),
      };
    },
  },
  {
    id: "pcx-preimages",
    skill: "inverse-functions",
    title: "Two inputs at one height",
    archetype: "function.inverse",
    shown: true,
    offset: 1,
    goal: "Find both inputs of a given output and report their sum or separation.",
    reasoning:
      "Use a repeated output to disprove the existence of an inverse function on a full domain.",
    summary:
      "A graph can pass the vertical line test and still fail when read backward. One height may belong to two different inputs.",
    question: "Why can a function fail in reverse?",
    intuition: tex`The rule $f(x)=|x-4|$ measures distance from 4. Both 1 and 7 give a distance of 3. A horizontal line at height 3 meets the graph twice. An inverse function would need to send 3 to one input, but there are two. Restricting the graph to $x\ge 4$ keeps the right-hand answer, 7.`,
    method: [
      "Place a horizontal line at the specified output. Compare that height with the vertex, the point where the two arms meet.",
      "For each unit of rise on these arms, move one unit left or right of the vertex. Check both inputs on the graph.",
      "Add the inputs for their sum. For their distance, subtract the smaller input from the larger.",
    ],
    watch:
      "Read the horizontal coordinates at the intersections. Their shared vertical coordinate is the given output.",
    contrast:
      "One horizontal line meeting the graph just once proves uniqueness only at that height. One repeated output disproves uniqueness for the whole function.",
    rule: tex`A function is one-to-one if equal outputs require equal inputs. For $f(x)=|x-h|+k$ and $c>k$, the equation $f(x)=c$ has two solutions $h-(c-k)$ and $h+(c-k)$. Either arm alone is one-to-one.`,
    coach:
      "Ask which branch to keep if the inverse should always return the smaller input. Check what happens at the vertex.",
    targets: ["sum", "distance"],
    make(r, distance) {
      const h = r(2, 6),
        k = r(1, 4),
        d = r(2, 6),
        c = k + d,
        left = h - d,
        right = h + d;
      const plot = () =>
        graph({
          id: "g",
          x: [Math.min(-1, left - 2), right + 2],
          y: [-1, c + 2],
          grid: 1,
        })
          .segment([left - 1, c + 1], [h, k])
          .segment([h, k], [right + 1, c + 1])
          .point(h, k, `(${h}, ${k})`);
      const explanation = [
        tex`The height ${c} sits $${c}-${k}=${d}$ units above the vertex. Draw the horizontal line $y=${c}$.`,
        tex`Move ${d} units left and right of ${h}. The inputs are $${h}-${d}=${left}$ and $${h}+${d}=${right}$. This repeated output rules out an inverse on the entire graph.`,
        distance
          ? tex`Their distance is $${right}-${left < 0 ? `(${left})` : left}=${2 * d}$.`
          : tex`Their sum is $${left}+${right}=${2 * h}$.`,
      ];
      return {
        prompt: tex`Each arm rises one unit per unit away from the vertex. Find the two inputs with output ${c}. What is ${distance ? "the distance between the inputs" : "the sum of the inputs"}?`,
        answer: distance ? 2 * d : 2 * h,
        hint: tex`Compare output ${c} with the height of the vertex. Move the same horizontal distance in both directions.`,
        explanation,
        given: plot().scene({ title: "Two straight arms meeting at a vertex" }),
        walkthrough: plot()
          .segment([left - 1, c], [right + 1, c], {
            dash: "dash",
            color: "warm",
          })
          .point(left, c)
          .point(right, c)
          .scene({
            title: "One height meets two inputs",
            steps: [
              lessonStep(explanation[0]!, act.trace("g.segment.2")),
              lessonStep(
                explanation[1]!,
                act.appear("g.point.1"),
                act.appear("g.point.2"),
              ),
              lessonStep(
                explanation[2]!,
                act.highlight("g.point.1"),
                act.highlight("g.point.2"),
              ),
            ],
          }),
      };
    },
  },
  {
    id: "pcx-quotient-line",
    skill: "pcx-rational-asymptotes",
    title: "When a quotient follows a slanted line",
    archetype: "function.end-behavior",
    goal: "Find the intercept of a slant asymptote and the signed gap from that line.",
    reasoning:
      "Explain why a nonzero remainder matters nearby and fades far away.",
    summary:
      "Dividing a polynomial can separate a straight line from a small correction. Far from the origin the correction can shrink even while the function grows.",
    question: "Why does the gap shrink?",
    intuition: tex`Consider $f(x)=2x+3+6/(x-1)$. The line $y=2x+3$ misses the graph by 3 at $x=3$, by 1 at $x=7$, and by only $0.1$ at $x=61$. The numerator of the correction stays fixed while its denominator grows. On the left of 1 the correction is negative, placing the graph below the line.`,
    method: [
      "Divide the leading term of the numerator by the leading term of the denominator. Multiply back and subtract.",
      "Repeat with the remaining linear term. The resulting quotient gives the line.",
      "Divide the remainder by the original denominator at the requested input. Keep the sign when finding function value minus line value.",
    ],
    watch:
      "The constant in the original numerator is rarely the intercept of the line. Use the constant in the quotient.",
    contrast:
      "At the excluded input the correction has a zero denominator. Its size grows without bound nearby when the remainder is nonzero.",
    rule: tex`A slant asymptote is a nonhorizontal line whose vertical difference from the graph tends to zero along a tail. If $f(x)=mx+b+R/(x-h)$ with $m\ne0$, the signed difference $R/(x-h)$ approaches zero as $x$ tends to either infinity.`,
    coach:
      "Ask how doubling the distance from the excluded input changes the size of the gap. Then move to the other side and compare signs.",
    targets: ["intercept", "gap"],
    make(r, gap) {
      const h = r(3, 7),
        m = r(2, 5),
        b = r(2, 8),
        d = b + m * h,
        error = r(2, 8) * (r(0, 1) ? 1 : -1),
        rem = 2 * error,
        c = rem - h * d;
      const explanation = [
        tex`The first quotient term is $${m}x$. Subtract $${m}x(x-${h})$ from the numerator. This leaves $${d}x${signed(c)}$.`,
        tex`Subtract $${d}(x-${h})$. The remainder is $${c}+${d * h}=${rem}$, so the line is $y=${m}x+${d}$.`,
        gap
          ? tex`At $x=${h + 2}$ the signed gap is $${rem}/(${h + 2}-${h})=${error}$.`
          : tex`The correction $${rem}/(x-${h})$ tends to zero on both tails. The line crosses the vertical axis at $y=${d}$.`,
      ];
      return {
        prompt: tex`For $f(x)=\frac{${m}x^2+${b}x${signed(c)}}{x-${h}}$, let $L$ be the slant asymptote. ${gap ? tex`What is $f(${h + 2})-L(${h + 2})$?` : tex`What is the $y$-intercept of $L$?`}`,
        answer: gap ? error : d,
        hint: tex`Multiply $${m}x$ by $x-${h}$ and subtract that product from $${m}x^2+${b}x${signed(c)}$.`,
        explanation,
        walkthrough: grid(
          "Coefficients remaining after subtraction",
          ["Power", "Start", "Step 1", "Step 2"],
          [
            ["Squared", m, 0, 0],
            ["Linear", b, d, 0],
            ["Constant", c, c, rem],
          ],
          [
            tex`Line up equal powers before subtracting.`,
            explanation[0]!,
            explanation[1]! + " " + explanation[2]!,
          ],
        ),
      };
    },
  },
  {
    id: "pcx-canceled-zero",
    skill: "rational-function-behavior",
    title: "A zero, a hole and an asymptote",
    archetype: "nonlinear.rational-representations",
    offset: 1,
    goal: "Factor both quadratics in a quotient and identify which apparent root survives.",
    reasoning:
      "Distinguish a missing point from a vertical asymptote using the remaining denominator.",
    summary:
      "A zero on top usually makes a fraction zero. If the bottom is also zero at that input, the fraction has no value there. Factoring both parts exposes the difference.",
    question: "Which inputs does the original rule permit?",
    intuition: tex`The quotient $(x-2)(x-5)/((x-2)(x-7))$ excludes 2 and 7. Canceling the shared factor leaves $(x-5)/(x-7)$ at all allowed inputs. At 5 this equals zero. At 2 the simpler rule gives $3/5$, marking the height of a hole. At 7 the simpler bottom still vanishes, so the graph has a vertical asymptote.`,
    method: [
      "For each monic quadratic, find two numbers whose sum is the opposite of the linear coefficient and whose product is the constant.",
      "Write the two factors and list every zero of the original denominator. Cancel the common factor only on the allowed inputs.",
      "Test the remaining numerator root in the original denominator. Test the remaining denominator root in the simplified numerator.",
    ],
    watch:
      "Check the domain before reporting zeros. A shared factor can make an apparent zero a hole.",
    contrast:
      "If the bottom has more copies of a factor than the top, one survives in the denominator. That input gives a vertical asymptote.",
    rule: tex`For a rational function $P/Q$, exclude every input where $Q=0$. A root of $P$ is a zero of the function only where $Q\ne0$. At an excluded input, complete cancellation of the denominator factor gives a hole. A surviving denominator factor gives a vertical asymptote.`,
    coach:
      "Have the learner classify all three candidate inputs before calculating any heights. Ask which calculation changes after cancellation.",
    targets: ["zero", "vertical"],
    make(r, vertical) {
      const h = r(2, 9),
        choices = [2, 3, 4, 5, 6, 7, 8, 9].filter((x) => x !== h),
        a = choices.splice(r(0, 6), 1)[0]!,
        b = choices[r(0, 5)]!;
      const explanation = [
        tex`The top factors as $(x-${h})(x-${a})$ because $${h}+${a}=${h + a}$ and $${h}(${a})=${h * a}$.`,
        tex`The bottom is $(x-${h})(x-${b})$. Exclude ${h} and ${b}. Cancel the common factor to get $(x-${a})/(x-${b})$ elsewhere. There is a hole at input ${h}.`,
        vertical
          ? tex`The remaining bottom vanishes at ${b}, where the top is nonzero. The vertical asymptote is $x=${b}$.`
          : tex`The remaining top vanishes at ${a}, an allowed input. The only zero is $x=${a}$.`,
      ];
      return {
        prompt: tex`For $f(x)=\frac{x^2-${h + a}x+${h * a}}{x^2-${h + b}x+${h * b}}$, what is ${vertical ? tex`the $x$-coordinate of the vertical asymptote` : "the only zero"}?`,
        answer: vertical ? b : a,
        hint: tex`Which pair of positive factors of ${h * a} adds to ${h + a}? Repeat with product ${h * b} and sum ${h + b} before deciding.`,
        explanation,
        walkthrough: grid(
          "The three candidate inputs",
          ["Input", "Top", "Bottom", "Feature"],
          [
            [h, 0, 0, "Hole"],
            [a, 0, (a - h) * (a - b), "Zero"],
            [b, (b - h) * (b - a), 0, "Asymptote"],
          ],
          explanation,
        ),
      };
    },
  },
  {
    id: "pcx-focus-rule",
    skill: "conic-sections",
    title: "Writing an equation from vertices and foci",
    archetype: "conic.standard-form",
    shown: true,
    offset: 1,
    goal: "Recover the missing denominator in a translated ellipse or hyperbola from its axis points.",
    reasoning:
      "Explain how the order of vertices and foci determines the sign between the squared terms.",
    summary:
      "An ellipse and a hyperbola each have two fixed points called foci. On the line through the foci an ellipse reaches past both of them. A hyperbola has two branches that begin closer to the center.",
    question: "Do you reach a focus or a vertex first?",
    intuition: tex`Suppose vertices are at $(2,3)$ and $(12,3)$ and foci at $(4,3)$ and $(10,3)$. Their common midpoint is $(7,3)$. From there the distance to a vertex is 5 and the distance to a focus is 3. The foci lie inside the two vertices, so this is an ellipse. The square of the short radius is $5^2-3^2=16$. Its equation is $(x-7)^2/25+(y-3)^2/16=1$.`,
    method: [
      "Take the midpoint of the vertices. Verify that the foci have the same midpoint.",
      "Measure from the center along the axis. Call the distance to a vertex $a$ and the distance to a focus $c$. Compare them before choosing a sign.",
      "Subtract the smaller squared distance from the larger. Use that positive difference as the denominator of the perpendicular term.",
    ],
    watch:
      "The separation of the vertices is twice the distance used in the equation. Halve it before squaring.",
    contrast:
      "The first squared term measures displacement along the line of foci. For a vertical line write the vertical displacement first.",
    rule: tex`Let $u$ be displacement along the axis of the foci and $v$ the perpendicular displacement. For an ellipse the two focal distances sum to $2a$, and $u^2/a^2+v^2/(a^2-c^2)=1$. For a hyperbola the distances differ by $2a$ in absolute value, and $u^2/a^2-v^2/(c^2-a^2)=1$. Here $a$ is the center-to-vertex distance and $c$ is the center-to-focus distance.`,
    coach:
      "Have the learner exchange the pairs of points. Ask which denominator changes and why the sign changes.",
    targets: ["ellipse", "hyperbola"],
    make(r, hyperbola) {
      const small = r(2, 6),
        large = small + r(1, 6),
        a = hyperbola ? small : large,
        c = hyperbola ? large : small,
        h = r(1, 7),
        k = r(1, 7),
        vertical = Boolean(r(0, 1));
      const pt = (d: number): [number, number] =>
        vertical ? [h, k + d] : [h + d, k];
      const u = vertical ? `(y-${k})` : `(x-${h})`,
        v = vertical ? `(x-${h})` : `(y-${k})`,
        D = large ** 2 - small ** 2;
      const explanation = [
        tex`The vertices and foci share midpoint $(${h},${k})$. Their line is ${vertical ? "vertical" : "horizontal"}, so the first square is $${u}^2$.`,
        tex`From the center the vertices are ${a} units away and the foci are ${c} units away. The foci are ${hyperbola ? "farther, so use subtraction for a hyperbola" : "closer, so use addition for an ellipse"}.`,
        tex`The other denominator is $${large}^2-${small}^2=${D}$. The equation is $\frac{${u}^2}{${a * a}}${hyperbola ? "-" : "+"}\frac{${v}^2}{${D}}=1$.`,
      ];
      return {
        prompt: tex`The vertices lie on the line through the foci. Write the conic in standard form with right side 1. What positive denominator belongs under $${v}^2$?`,
        answer: D,
        hint: tex`The term $${v}^2$ measures displacement across the focal axis. Find the midpoint of the vertices and compare both pairs of distances from it.`,
        explanation,
        given: grid(
          "Points on the focal axis",
          ["Point", "x", "y"],
          [
            ["Vertex 1", ...pt(-a)],
            ["Vertex 2", ...pt(a)],
            ["Focus 1", ...pt(-c)],
            ["Focus 2", ...pt(c)],
          ],
        ),
        walkthrough: grid(
          "Compare the half lengths",
          ["Pair", "Separation", "Half", "Square"],
          [
            ["Vertices", 2 * a, a, a * a],
            ["Foci", 2 * c, c, c * c],
          ],
          explanation,
        ),
      };
    },
  },
  {
    id: "pcx-polar-circle",
    skill: "polar-coordinates",
    title: "A circle through the pole",
    archetype: "coordinate.polar-graph",
    offset: 1,
    goal: "Convert a sum of sine and cosine terms into a circle and read its radius or center.",
    reasoning:
      "Explain why multiplying by the radius preserves the pole for this family.",
    summary:
      "A circle can look like a wave when its radius is plotted against the angle. To see the circle in the plane, convert the radius and angle into horizontal and vertical coordinates.",
    question: "Why multiply both sides by the radius?",
    intuition: tex`For $r=6\cos\theta+8\sin\theta$, multiplication by $r$ gives $r^2=6r\cos\theta+8r\sin\theta$. Replace those three quantities by $x^2+y^2$, $x$ and $y$. Completing both squares gives $(x-3)^2+(y-4)^2=25$. The circle has center $(3,4)$ and radius 5, so it passes through the origin.`,
    method: [
      "Multiply by the signed radius. Replace the two products with their rectangular coordinates.",
      "Move the linear terms to the left. Add the square of half each coefficient to both sides to complete the squares.",
      "Read the center from the shifts and take the positive square root for the radius. Check that the origin lies on the circle.",
    ],
    watch:
      "A negative coefficient shifts the center left or down. The sign inside the corresponding square is opposite the center coordinate.",
    contrast:
      "Multiplying an equation by the radius can add the origin. Here the original rule already reaches zero at angles perpendicular to the line from the origin to the center.",
    rule: tex`Using $x=r\cos\theta$ and $y=r\sin\theta$, the curve $r=2h\cos\theta+2k\sin\theta$ becomes $(x-h)^2+(y-k)^2=h^2+k^2$. The center is $(h,k)$, so its distance to the pole is the radius.`,
    coach:
      "Ask for the point opposite the pole on this diameter. Its coordinates double those of the center.",
    targets: ["radius", "ordinate"],
    make(r, ordinate) {
      const [a, b, c] = (
        [
          [3, 4, 5],
          [5, 12, 13],
          [8, 15, 17],
          [7, 24, 25],
        ] as const
      )[r(0, 3)]!;
      const scale = r(1, 3),
        swap = Boolean(r(0, 1)),
        x = (swap ? a : b) * scale,
        y = (swap ? b : a) * scale * (r(0, 1) ? 1 : -1),
        R = c * scale;
      const explanation = [
        tex`Multiply by $r$ and convert. This gives $x^2+y^2=${2 * x}x${signed(2 * y)}y$.`,
        tex`Complete both squares to get $(x-${x})^2+(y${signed(-y)})^2=${x * x}+${y * y}=${R * R}$.`,
        tex`The center is $(${x},${y})$ and the radius is $\sqrt{${R * R}}=${R}$. The requested ${ordinate ? "vertical coordinate" : "radius"} is ${ordinate ? y : R}.`,
      ];
      return {
        prompt: tex`The polar rule $r=${2 * x}\cos\theta${signed(2 * y)}\sin\theta$ traces a circle. What is its ${ordinate ? "center’s vertical coordinate" : "radius"}?`,
        answer: ordinate ? y : R,
        hint: tex`Multiply both sides by $r$. Use $r\cos\theta=x$ and $r\sin\theta=y$ before halving the coefficients ${2 * x} and ${2 * y}.`,
        explanation,
        walkthrough: graph({
          id: "g",
          x: [x - 1.25 * R, x + 1.25 * R],
          y: [y - 1.25 * R, y + 1.25 * R],
          grid: [R / 5, R / 5],
        })
          .circle([x, y], R)
          .segment([0, 0], [2 * x, 2 * y], { dash: "dash" })
          .point(x, y, `(${x}, ${y})`)
          .segment([0, 0], [x, y], { color: "warm" })
          .scene({
            title: "A diameter from the pole through the center",
            steps: [
              lessonStep(explanation[0]!, act.trace("g.segment.0")),
              lessonStep(explanation[1]!, act.appear("g.point.0")),
              lessonStep(explanation[2]!, act.trace("g.segment.1")),
            ],
          }),
      };
    },
  },
];
