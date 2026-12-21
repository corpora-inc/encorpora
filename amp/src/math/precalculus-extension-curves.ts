import { act, graph, lessonStep } from "./scene/author";
import { grid, tex, type Task } from "./precalculus-extension-kit";

export const curves: Task[] = [
  {
    id: "pcx-tangent",
    title: "Where tangent and cotangent break",
    skill: "pcx-reciprocal-trig",
    archetype: "trig.quotient-graphs",
    offset: -1,
    goal: "Find the first vertical break to the right of a given angle and the spacing between breaks.",
    reasoning:
      "Explain why a half turn restores a quotient of sine and cosine.",
    summary:
      "On a circle, divide a point’s height by its horizontal coordinate to get the slope from the center. A vertical line has no such slope. That is where the tangent graph breaks.",
    question: "Which coordinate becomes zero?",
    intuition: tex`Measure the angle from the rightward ray in degrees. On a circle of radius 1, the point has coordinates $(\cos x,\sin x)$. Tangent divides height by horizontal position, so it breaks at $90^\circ$ and $270^\circ$. Cotangent reverses the division and breaks at $0^\circ$ and $180^\circ$. Half a turn flips both signs, keeping each defined quotient unchanged.`,
    method: [
      "Identify which coordinate is below the fraction bar. Find two consecutive angles where it is zero.",
      "Divide each inside angle by the multiplier on the input. Add the shift to get the corresponding angles on the horizontal axis.",
      "Choose the first angle strictly past the stated boundary. Subtract successive angles to check the spacing.",
    ],
    watch:
      "For cotangent the shift itself is a break. A question asking for the next break excludes that one.",
    contrast:
      "A half turn repeats tangent, whereas sine and cosine need a whole turn. Their signs both reverse after half a turn.",
    rule: tex`In degrees, $\tan u=\sin u/\cos u$ has vertical asymptotes, lines near which the outputs grow without bound in size, at $u=90^\circ+180^\circ k$. For $\cot u=\cos u/\sin u$ the lines are at $u=180^\circ k$. Here $k$ is any integer. For $u=m(x-h)$ with $m>0$ both periods are $180^\circ/m$.`,
    coach:
      "Ask why a zero of sine is a zero of tangent but a break in cotangent. Draw a point on the horizontal axis.",
    targets: ["tan", "cot"],
    make(r, cot) {
      const h = r(3, 24),
        m = [2, 3, 5, 6, 9, 10][r(0, 5)]!,
        name = cot ? "\\cot" : "\\tan",
        inside = cot ? 180 : 90,
        step = 180 / m,
        x = h + inside / m;
      const explanation = [
        tex`For $${name}$ the bottom of the ratio is ${cot ? "sine" : "cosine"}. Just after the shift of ${h} degrees the inside angle starts increasing from zero.`,
        tex`The first positive inside angle where ${cot ? "sine" : "cosine"} vanishes is $${inside}^\circ$. Solve $${m}(x-${h})=${inside}$.`,
        tex`The first such input is $x=${h}+${inside}/${m}=${x}$ degrees. The next one is $180/${m}=${step}$ degrees farther on.`,
      ];
      return {
        prompt: tex`Measure every angle in degrees. For $y=${name}(${m}(x-${h}))$, at what value of $x$ is the first vertical asymptote strictly to the right of $x=${h}$?`,
        answer: x,
        hint: tex`Start at $x=${h}$. Which positive angle first makes the bottom of the ratio zero? Divide that inside angle by ${m} before applying the shift.`,
        explanation,
        walkthrough: grid(
          "Consecutive breaks in degrees",
          ["Break", "Inside", "Input"],
          [
            ["First", inside, x],
            ["Next", inside + 180, x + step],
          ],
          [explanation[1]!, explanation[2]!],
        ),
      };
    },
  },
  {
    id: "pcx-reciprocal",
    title: "Secant and cosecant of a multiplied angle",
    skill: "pcx-reciprocal-trig",
    archetype: "trig.quotient-graphs",
    goal: "Locate a peak or trough of a reciprocal trigonometric graph.",
    reasoning:
      "Explain why an underlying zero produces a break, while a value of one stays one.",
    summary:
      "Taking a reciprocal means dividing 1 by a nonzero number. As a positive number shrinks toward zero, its reciprocal grows. That reversal turns a rounded peak into the bottom of a branch.",
    question: "What happens to one crest?",
    intuition: tex`Cosecant is 1 divided by sine. At $30^\circ$, $90^\circ$ and $150^\circ$ the sine values are $1/2$, 1 and $1/2$. The corresponding cosecant values are 2, 1 and 2. At $0^\circ$ and $180^\circ$ division by zero makes the graph break. Secant uses cosine in the same way.`,
    method: [
      "Replace secant by one over cosine or cosecant by one over sine. Determine the value required of that bottom function.",
      "Find the first positive inside angle with that value. If zero also works, check whether the question allows zero.",
      "Undo the multiplier on the angle. Test your input in the original rule.",
    ],
    watch:
      "The reciprocal of cosine is secant. An inverse cosine instead asks for an angle.",
    contrast:
      "The breaks repeat after half a turn, but the sign reverses. A whole turn is needed to return to the same signed value.",
    rule: tex`Where the divisions are defined, $\sec u=1/\cos u$ and $\csc u=1/\sin u$. Their values satisfy $|y|\ge1$. On each positive branch the smallest value is 1, and on each negative branch the greatest value is $-1$.`,
    coach:
      "Have the learner sketch one positive hump of sine and explain why the corresponding cosecant branch never crosses the horizontal axis.",
    targets: ["sec", "csc"],
    make(r, csc) {
      const m = [2, 3, 5, 6, 9, 10, 15, 18][r(0, 7)]!,
        a = r(2, 15),
        inside = csc ? 270 : 180,
        answer = inside / m;
      const name = csc ? "\\csc" : "\\sec",
        base = csc ? "sine" : "cosine";
      const explanation = [
        tex`Divide the target $-${a}$ by ${a}. The reciprocal must equal $-1$, so the ${base} must also be $-1$.`,
        tex`In one turn, ${base} first reaches $-1$ at $${inside}^\circ$. The angle inside the rule is $${m}x$.`,
        tex`Solve $${m}x=${inside}$. This gives $x=${answer}$ degrees and the original value $${a}/(-1)=-${a}$.`,
      ];
      return {
        prompt: tex`Measure angles in degrees. What is the smallest positive $x$ for which $${a}${name}(${m}x)=-${a}$?`,
        answer,
        hint: tex`Divide both sides by ${a}. Which value of ${base} has that reciprocal? Work with the inside angle $${m}x$ first.`,
        explanation,
        walkthrough: grid(
          "Samples through one full turn",
          ["Inside", csc ? "Sine" : "Cosine", "Output", "Input"],
          [0, 90, 180, 270, 360].map((u, i) => {
            const s = (csc ? [0, 1, 0, -1, 0] : [1, 0, -1, 0, 1])[i]!;
            return [`${u}°`, s, s === 0 ? "Undefined" : a / s, `${u / m}°`];
          }),
          explanation,
        ),
      };
    },
  },
  {
    id: "pcx-identity",
    title: "Seeing a double angle in two squares",
    skill: "trigonometric-identities",
    archetype: "trig.expression-rewrite",
    offset: 1,
    goal: "Rewrite a sum of squared expressions as a constant plus a multiple of sine of twice the angle.",
    reasoning: "Justify the rewrite for every angle.",
    summary:
      "When two squares differ only in a plus or minus sign, their outer terms match. Their middle terms point in opposite directions. Keep the signs visible as you expand.",
    question: "What stays the same after the sign changes?",
    intuition: tex`Write $s=\sin x$ and $c=\cos x$. Squaring $s+c$ gives $s^2+2sc+c^2$. The point $(c,s)$ is one unit from the center of the unit circle, so $s^2+c^2=1$. Also, $\sin(x+x)=sc+cs=2sc$ by the sine addition rule. Together these give $(s+c)^2=1+\sin(2x)$. Squaring $s-c$ gives $1-\sin(2x)$.`,
    method: [
      "Expand each square by multiplying its two factors. Collect sine squared and cosine squared together.",
      "Replace their sum by one. Replace twice the product of sine and cosine by sine of twice the angle.",
      "Distribute the outside multipliers. Add constants separately from the signed coefficients of the sine term.",
    ],
    watch: tex`The middle terms of $(s-c)^2$ are both negative. A positive last term does not make the middle term positive.`,
    contrast: tex`Checking $x=0$ tests the constant alone. Use $x=\pi/4$ to check the sign of the sine term, then use algebra for the full proof.`,
    rule: tex`An identity is an equality that holds throughout its domain. For all real $x$, $a(\sin x+\cos x)^2+b(\sin x-\cos x)^2$ equals $(a+b)+(a-b)\sin(2x)$. This proof uses no division, so it excludes no angles.`,
    coach:
      "Ask why equal multipliers make the expression independent of the angle. Have the learner confirm with two different angles.",
    targets: ["double-angle", "constant"],
    make(r, constant) {
      const a = r(2, 14),
        b = r(2, 14);
      const explanation = [
        tex`Each square contains $\sin^2 x+\cos^2 x=1$. The two constant contributions sum to $${a}+${b}=${a + b}$.`,
        tex`The middle terms are $2\sin x\cos x$ and its negative. Since $\sin(2x)=2\sin x\cos x$, their weighted coefficient is $${a}-${b}=${a - b}$.`,
        tex`Thus $A=${a + b}$ and $B=${a - b}$. The requested ${constant ? "constant" : "coefficient"} is ${constant ? a + b : a - b}.`,
      ];
      return {
        prompt: tex`Write $${a}(\sin x+\cos x)^2+${b}(\sin x-\cos x)^2$ as $A+B\sin(2x)$ for all $x$. What is $${constant ? "A" : "B"}$?`,
        answer: constant ? a + b : a - b,
        hint: tex`Expand each square before using the multipliers ${a} and ${b}. Which terms change sign?`,
        explanation,
        walkthrough: grid(
          "Contributions after expanding",
          ["Square", "Constant", "sin(2x) factor"],
          [
            ["Sum", a, a],
            ["Difference", b, -b],
            ["Total", a + b, a - b],
          ],
          [explanation[0]!, explanation[1]! + " " + explanation[2]!],
        ),
      };
    },
  },
  {
    id: "pcx-polar-distance",
    title: "A negative radius and the distance from the pole",
    skill: "pcx-polar-change",
    archetype: "coordinate.polar-rate-of-change",
    shown: true,
    goal: "Compare the average change of a signed radius with the average change of distance from the origin.",
    reasoning: "Locate a point with a negative radius on the opposite ray.",
    summary:
      "Stand at a marker and face east. Walking backward 5 steps puts you 5 steps from the marker. The signed step count is negative, but the distance is positive.",
    question: "Can the radius rise while the point gets closer?",
    intuition: tex`Polar coordinates $(r,\theta)$ specify an angle and a signed radius. The pole is the starting point. A negative radius places the point on the opposite ray. When the radius goes from $-8$ to $-3$, the signed change is $+5$ while distance to the pole changes from 8 to 3, a decrease of 5.`,
    method: [
      "Read the two angles and find the positive width of the interval. Keep the units of angle.",
      "For a signed radius, keep both signs. For distance from the pole, take the absolute value of each radius separately.",
      "Subtract the starting value from the ending value. Divide the result by the angle change to find the average rate.",
    ],
    watch:
      "The absolute value of the difference is always nonnegative. Distance from the pole can decrease, giving a negative rate.",
    contrast:
      "Distance from the pole measures separation from a fixed point. It cannot tell you the length of the path traveled.",
    rule: tex`At angle $\theta$ the distance from the pole is $d(\theta)=|r(\theta)|$. The average rate of change of distance on $[a,b]$ with $b>a$ is $(|r(b)|-|r(a)|)/(b-a)$. If the radius stays negative, this is the opposite of the average rate of change of the radius.`,
    coach:
      "Ask for two points with opposite signed radii but equal distances from the origin. Compare the two rates.",
    targets: ["distance", "radius"],
    make(r, radius) {
      const start = r(1, 8),
        w = r(2, 6),
        changesSign = r(0, 1) === 1,
        a = changesSign ? w * r(1, 5) : r(4, 14),
        gain = r(2, 8),
        b = a + gain * w;
      const grows = r(0, 1) === 1;
      const u = grows ? -a : -b;
      const v = (changesSign ? 1 : -1) * (grows ? b : a);
      const s = (v - u) / w;
      const first = Math.abs(u),
        last = Math.abs(v);
      const distanceRate = (last - first) / w;
      const explanation = [
        tex`The angle changes by $${start + w}-${start}=${w}$ degrees. The signed radii are ${u} and ${v}.`,
        tex`The distances from the pole are $|${u}|=${first}$ and $|${v}|=${last}$. Their average rate is $(${last}-${first})/${w}=${distanceRate}$ units per degree.`,
        tex`The average rate for signed radius is $(${v}-(${u}))/${w}=${s}$ units per degree. The question asks about ${radius ? "signed radius" : "distance from the pole"}, so use ${radius ? s : distanceRate} units per degree.`,
      ];
      return {
        prompt: tex`The table gives a polar function from ${start} to ${start + w} degrees. What is the average rate of change of ${radius ? "the signed radius" : "the distance from the pole"} in units per degree?`,
        answer: radius ? s : distanceRate,
        hint: tex`Use ${start} and ${start + w} to get the angle change. Decide whether the two radii need absolute values before subtracting.`,
        explanation,
        given: grid(
          "Polar readings",
          ["Degrees", "Radius"],
          [
            [start, u],
            [start + w, v],
          ],
        ),
        walkthrough: grid(
          "Signed radius and distance",
          ["Degrees", "Radius", "Distance"],
          [
            [start, u, first],
            [start + w, v, last],
          ],
          [explanation[0]!, explanation[1]! + " " + explanation[2]!],
        ),
      };
    },
  },
  {
    id: "pcx-circle",
    title: "One circle, two heights",
    skill: "pcx-implicit-curves",
    archetype: "coordinate.circle-branches",
    goal: "Find the correct height on a specified half of a circle.",
    reasoning:
      "Explain why one parameter can trace the entire circle while one function of horizontal position cannot.",
    summary:
      "A vertical line through the middle of a circle reaches a top point and a bottom point. To name one height, specify which half you want.",
    question: "Why are there two signs?",
    intuition: tex`A point 3 units right of the center of a circle of radius 5 is 4 units above or below it because $3^2+4^2=5^2$. If the center is at height 7, the two heights are 11 and 3. The lower one can be positive. What matters is its position relative to the center.`,
    method: [
      "Read the center and radius. Subtract the center’s horizontal coordinate from the given horizontal position.",
      "Subtract the squared horizontal offset from the squared radius. If the result is negative, no point exists at that input.",
      "Take the nonnegative square root to get the vertical distance. Add it to the center height for the upper branch or subtract it for the lower branch.",
    ],
    watch:
      "The square root gives the distance from the horizontal line through the center. Restore the center height to get the coordinate.",
    contrast:
      "At the far left and far right, the vertical distance is zero. The upper and lower branches agree at those two inputs.",
    rule: tex`An implicit equation relates coordinates without specifying a single output. For $(x-h)^2+(y-k)^2=R^2$ with $R>0$, the two branches are $y=k\pm\sqrt{R^2-(x-h)^2}$ on $[h-R,h+R]$. A single angle $t$ traces both using $x=h+R\cos t$ and $y=k+R\sin t$. The sum of the squared offsets is $R^2$ because $\cos^2 t+\sin^2 t=1$.`,
    coach:
      "Ask how the angle decides which sign to use. Have the learner point to the places where the sign changes.",
    targets: ["upper", "lower"],
    make(r, lower) {
      const h = r(1, 6),
        k = r(1, 8),
        dx = r(0, 1) ? 3 : 4,
        dy = 7 - dx,
        x = h + dx,
        y = k + (lower ? -dy : dy);
      const explanation = [
        tex`The center is $(${h},${k})$, the radius is 5 and the horizontal offset is $${x}-${h}=${dx}$.`,
        tex`The squared vertical distance is $25-${dx}^2=${dy ** 2}$. Both points are ${dy} units from the center line $y=${k}$.`,
        tex`Use the ${lower ? "lower" : "upper"} branch. Its height is $y=${k}${lower ? "-" : "+"}${dy}=${y}$.`,
      ];
      return {
        prompt: tex`A circle has equation $(x-${h})^2+(y-${k})^2=25$. At $x=${x}$, what is the $y$-coordinate on the ${lower ? "lower" : "upper"} half?`,
        answer: y,
        hint: tex`Find the horizontal distance between $x=${x}$ and the center at $(${h},${k})$. Compare its square with 25.`,
        explanation,
        walkthrough: graph({
          id: "g",
          x: [h - 6, h + 6],
          y: [k - 6, k + 6],
          grid: 1,
        })
          .circle([h, k], 5, { showCenter: true })
          .segment([h, k], [x, k], { dash: "dash" })
          .segment([x, k - dy], [x, k + dy], { dash: "dash" })
          .point(x, y, undefined, { color: "warm" })
          .scene({
            title: "A vertical line meets both branches",
            steps: [
              lessonStep(explanation[0]!, act.trace("g.segment.0")),
              lessonStep(explanation[1]!, act.trace("g.segment.1")),
              lessonStep(explanation[2]!, act.appear("g.point.0")),
            ],
          }),
      };
    },
  },
];
