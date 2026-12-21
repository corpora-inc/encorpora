import { grid, tex, type Task } from "./precalculus-extension-kit";

export const vectors: Task[] = [
  {
    id: "pcx-velocity",
    title: "The two components of average velocity",
    skill: "parametric-models",
    archetype: "parametric.vector-rate",
    goal: "Use the same pair of times to find the average horizontal or vertical velocity of a moving point.",
    reasoning: "Distinguish velocity from the slope of a path.",
    summary:
      "A moving point can travel right and down at the same time. One number for each direction keeps the two motions separate.",
    question: "What goes below the fraction bar?",
    intuition: tex`A point moves from $(1,5)$ to $(7,2)$ in 3 seconds. The changes are 6 meters right and 3 meters down. Dividing each by 3 gives the average velocity $(2,-1)$ in meters per second. The slope of the segment is $-3/6=-1/2$ because it compares vertical change to horizontal change instead of to elapsed time.`,
    method: [
      "Insert the same starting time into both coordinate rules. Record both positions at the ending time as well.",
      "Subtract each starting coordinate from its ending coordinate. Keep the sign to preserve direction.",
      "Divide each change by elapsed time. Report the component and units requested.",
    ],
    watch:
      "A negative component describes motion toward smaller coordinates on average. The object may have turned during the interval.",
    contrast:
      "The straight-line distance between endpoints may be shorter than the path traveled. The size of average velocity can therefore be smaller than average speed.",
    rule: tex`A vector-valued position function assigns a pair $p(t)=(x(t),y(t))$ to each time $t$. Its average velocity over $[a,b]$ for $a<b$ is $(p(b)-p(a))/(b-a)$. The numerator is displacement, the directed change in position.`,
    coach:
      "Ask how a runner who completes one lap can have zero average velocity and positive average speed.",
    targets: ["horizontal", "vertical"],
    make(r, vertical) {
      const a = r(1, 5),
        b = a + r(2, 6),
        x0 = r(2, 13),
        v = r(3, 12),
        y0 = r(8, 32);
      const x = (t: number) => t * t + x0,
        y = (t: number) => y0 - v * t;
      const explanation = [
        tex`At $t=${a}$ the position is $(${x(a)},${y(a)})$. At $t=${b}$ it is $(${x(b)},${y(b)})$. Both coordinates use the same times.`,
        tex`Ending position minus starting position gives a displacement of $(${x(b) - x(a)},${y(b) - y(a)})$ meters.`,
        tex`Divide each change by $${b}-${a}=${b - a}$ seconds. The average velocity is $(${a + b},${-v})$ meters per second. Its ${vertical ? "vertical" : "horizontal"} component is ${vertical ? -v : a + b}.`,
      ];
      return {
        prompt: tex`A marker has position $p(t)=(t^2+${x0},${y0}-${v}t)$ in meters after $t$ seconds. From $t=${a}$ to $t=${b}$ seconds, what is its average ${vertical ? "vertical" : "horizontal"} velocity in meters per second?`,
        answer: vertical ? -v : a + b,
        hint: tex`Find the positions at ${a} and ${b} seconds using the two rules $t^2+${x0}$ and $${y0}-${v}t$. Which coordinate tracks the requested direction?`,
        explanation,
        walkthrough: grid(
          "Positions, changes and component rates",
          ["Axis", "Start", "End", "Change", "m/s"],
          [
            ["Horizontal", x(a), x(b), x(b) - x(a), a + b],
            ["Vertical", y(a), y(b), y(b) - y(a), -v],
          ],
          [
            tex`Use $t=${a}$ in both coordinates.`,
            explanation[0]!,
            explanation[1]!,
            explanation[2]!,
          ],
        ),
      };
    },
  },
  {
    id: "pcx-compose",
    title: "Two matrices in a specified order",
    skill: "pcx-matrix-models",
    archetype: "matrix.transformation",
    offset: -1,
    goal: "Apply a shear and a reflection in order and report the final horizontal coordinate.",
    reasoning:
      "Show with one point why switching the order changes a matrix product.",
    summary:
      "Suppose a rule slides each point sideways according to its height. Flipping a point upside down first reverses the direction of that slide.",
    question: "Which operation receives the original height?",
    intuition: tex`A shear is a slide that depends on position. Take the rule $S(x,y)=(x+2y,y)$. Reflecting across the horizontal axis gives $R(x,y)=(x,-y)$. Start at $(1,3)$. Sliding first gives $(7,3)$, then reflecting gives $(7,-3)$. Reflecting first gives $(1,-3)$, then sliding gives $(-5,-3)$. Both images have the same height but different horizontal positions.`,
    method: [
      "Read the requested order. When a product acts on a column vector, the rightmost matrix acts first.",
      "Multiply each row of the matrix next to the vector by the column of coordinates and add its two products to get a coordinate.",
      "Use that new column as the input to the matrix that acts next. Check the final horizontal position against the sign of the height at the time of the slide.",
    ],
    watch:
      "Using the original point in both matrices loses the effect of the first operation.",
    contrast:
      "A point on the horizontal axis stays fixed under both maps. Agreement at one point does not establish equality of two maps.",
    rule: tex`For matrices $A$ and $B$ and a column vector $v$ of compatible sizes, $(AB)v=A(Bv)$. In general $AB\ne BA$. A single input with different outputs proves the two products differ.`,
    coach:
      "Ask for an input on which both orders agree and another on which they disagree. Which one settles the equality question?",
    targets: ["reflect-first", "slide-first"],
    make(r, slide) {
      const x = r(1, 14),
        y = r(2, 9),
        m = r(2, 6),
        answer = slide ? x + m * y : x - m * y;
      const first = slide ? [x + m * y, y] : [x, -y];
      const explanation = [
        tex`The matrix $S$ sends $(x,y)$ to $(x+${m}y,y)$. The matrix $R$ keeps the first coordinate and reverses the second.`,
        tex`Apply the rightmost matrix $${slide ? "S" : "R"}$ first. The point $(${x},${y})$ goes to $(${first[0]},${first[1]})$.`,
        tex`Apply $${slide ? "R" : "S"}$ to this new pair. The final position is $(${answer},${-y})$, so its horizontal coordinate is ${answer}.`,
      ];
      return {
        prompt: tex`Use $S=\begin{pmatrix}1&${m}\\0&1\end{pmatrix}$ and $R=\begin{pmatrix}1&0\\0&-1\end{pmatrix}$. A column vector $v$ has coordinates $(${x},${y})$. What is the first coordinate of $${slide ? "RS" : "SR"}v$?`,
        answer,
        hint: tex`Start with $(${x},${y})$ and the matrix next to $v$. The top row of $S$ uses ${m} times the second coordinate at that step.`,
        explanation,
        walkthrough: grid(
          "Follow the changing column",
          ["Axis", "Start", slide ? "After S" : "After R", "Final"],
          [
            ["Horizontal", x, first[0]!, answer],
            ["Vertical", y, first[1]!, -y],
          ],
          explanation,
        ),
      };
    },
  },
  {
    id: "pcx-transition",
    title: "Two rounds of movement between groups",
    skill: "pcx-matrix-models",
    archetype: "matrix.transition",
    offset: 1,
    goal: "Predict a count after two rounds of simultaneous movement between two groups.",
    reasoning:
      "Construct a matrix whose columns account for every member of a starting group.",
    summary:
      "Some bikes change stations while others stay. To count bikes at one station tomorrow, combine the ones staying there with the ones arriving from the other station.",
    question: "Can a bike move twice in one round?",
    intuition:
      "At the start there are 40 bikes in town and 20 by the park. A quarter of the town bikes and half of the park bikes change stations at once. Ten leave each station, so both counts stay unchanged. If we used the new arrivals to calculate departures in that same round, some bikes would get two chances to move.",
    method: [
      "Make one column for each starting station and one row for each destination. Put the moving share in the other station’s row and the staying share in its own row.",
      "Compute both next counts from the same pair of starting counts. Check that the sum is unchanged.",
      "Use that new pair for the next round. Read the count at the requested station.",
    ],
    watch:
      "Taking a percentage of the combined total assumes the same fraction of each station’s bikes ends up at that destination. Apply each percentage only to its own starting group.",
    contrast:
      "A stable count need not mean all bikes stayed. Equal flows in opposite directions cancel in the counts.",
    rule: tex`Let $p$ and $q$ be the fractions leaving town and park. With town first, the transition matrix is $T=\begin{pmatrix}1-p&q\\p&1-q\end{pmatrix}$. Every column sums to 1 because every bike has one destination. If the same rule repeats, a count column $v$ becomes $T^2v=T(Tv)$ after two rounds.`,
    coach:
      "Ask which starting counts would make the flows equal. Then double both counts and test the prediction again.",
    targets: ["town", "park"],
    make(r, park) {
      // Avoid steady states and matrices that settle after one step.
      // Both rounds must matter. Multiples of 16 keep each transfer integral.
      const a = 16 * r(2, 10);
      const p = 25 * r(1, 3);
      const returnRates = [25, 50, 75].filter((rate) => rate + p !== 100);
      const q = returnRates[r(0, 1)]!;
      const initialPark = 16 * r(1, 8);
      const b = a * p === initialPark * q ? initialPark + 16 : initialPark;
      const next = (v: number) =>
        (v * (100 - p)) / 100 + ((a + b - v) * q) / 100;
      const c = next(a),
        d = a + b - c,
        e = next(c),
        f = a + b - e;
      const explanation = [
        tex`For town, keep ${100 - p}% of the ${a} bikes and add ${q}% of the ${b} park bikes. That gives $${(a * (100 - p)) / 100}+${(b * q) / 100}=${c}$ bikes.`,
        tex`There are $${a}+${b}=${a + b}$ bikes altogether, so the park has $${a + b}-${c}=${d}$ bikes after one round.`,
        tex`Repeat with the new counts. Town gets $${(c * (100 - p)) / 100}+${(d * q) / 100}=${e}$ bikes and the park gets $${a + b}-${e}=${f}$. The requested count is ${park ? f : e}.`,
      ];
      return {
        prompt: tex`Town starts with ${a} bikes and the park with ${b}. In each round, ${p}% of town bikes move to the park and ${q}% of park bikes move to town, simultaneously. All others stay. How many bikes are ${park ? "at the park" : "in town"} after two rounds?`,
        answer: park ? f : e,
        hint: tex`Start with the ${a} town bikes and the ${b} park bikes separately. Combine the town bikes that stay after ${p}% leave with the ${q}% arriving from the park. Subtract from the total for the park count, then repeat with both new counts.`,
        explanation,
        walkthrough: grid(
          "The same bikes after each round",
          ["Station", "Start", "Round 1", "Round 2"],
          [
            ["Town", a, c, e],
            ["Park", b, d, f],
            ["Total", a + b, a + b, a + b],
          ],
          [
            tex`There are ${a} bikes in town and ${b} at the park before movement.`,
            explanation[0]!,
            explanation[2]!,
          ],
        ),
      };
    },
  },
];
