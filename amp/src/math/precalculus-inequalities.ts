import { grid, tex, type Task } from "./precalculus-extension-kit";

// A repeated zero and a canceled factor preserve both neighboring signs.
// At the point itself one is zero and the other is undefined.
function chart(rational: boolean): Task["make"] {
  return (r, inclusive) => {
    const a = r(2, 8),
      b = a + r(2, 7),
      c = b + r(2, 7),
      upper = c + r(2, 8);
    const outside = Boolean(r(0, 1));
    const relation = outside
      ? inclusive
        ? "\\ge"
        : ">"
      : inclusive
        ? "\\le"
        : "<";
    const rule = rational
      ? tex`\frac{(x-${a})(x-${b})}{(x-${b})(x-${c})}`
      : tex`(x-${a})(x-${b})^2(x-${c})`;
    const keepA = inclusive,
      keepB = !rational && inclusive,
      keepC = keepB;
    const left = outside ? a : 0,
      right = outside ? upper - c : 0;
    const first = outside ? 0 : b - a - 1,
      second = outside ? 0 : c - b - 1;
    const answer =
      left +
      right +
      first +
      second +
      Number(keepA) +
      Number(keepB) +
      Number(keepC);
    const allowed = outside
      ? tex`[0,${a}${keepA ? "]" : ")"}\cup${keepC ? "[" : "("}${c},${upper}]` +
        (keepB ? tex`\cup\{${b}\}` : "")
      : keepB
        ? tex`[${a},${c}]`
        : tex`${keepA ? "[" : "("}${a},${b})\cup(${b},${c})`;
    const explanation = [
      rational
        ? tex`Exclude ${b} and ${c} from the original denominator. After cancellation $(x-${a})/(x-${c})$ is negative between ${a} and ${c} except at the hole ${b}, and positive outside.`
        : tex`Away from ${b} the square is positive. The factors $x-${a}$ and $x-${c}$ have opposite signs between ${a} and ${c}, and like signs outside. All three roots give zero.`,
      tex`Keep ${outside ? "positive" : "negative"} values. ${inclusive ? (rational ? `Include the zero at ${a}, but neither excluded point.` : `Include all three zeros, even an isolated one.`) : "Exclude every zero."} Within the bounds the real solution set is $${allowed}$.`,
      tex`Count the integers in the selected regions. The four regions away from the marked inputs contribute $${left}+${first}+${second}+${right}$. The marked inputs add ${Number(keepA) + Number(keepB) + Number(keepC)}. The total is ${answer}.`,
    ];
    const yes = (keep: boolean) => (keep ? "Yes" : "No");
    return {
      prompt: tex`How many integers $x$ from 0 through ${upper} satisfy $${rule}${relation}0$?`,
      hint: rational
        ? tex`Mark ${a}, ${b} and ${c} on a line. Which two inputs make the original denominator zero? Cancel only after marking them.`
        : tex`Mark ${a}, ${b} and ${c} on a line. Check the sign of $(x-${b})^2$ just to each side of ${b}.`,
      answer,
      explanation,
      walkthrough: grid(
        "Signs and integer counts",
        ["Inputs", "Value", "Keep?", "Count"],
        [
          [`[0, ${a})`, "+", yes(outside), left],
          [a, "0", yes(keepA), Number(keepA)],
          [`(${a}, ${b})`, "−", yes(!outside), first],
          [b, rational ? "No value" : "0", yes(keepB), Number(keepB)],
          [`(${b}, ${c})`, "−", yes(!outside), second],
          [c, rational ? "No value" : "0", yes(keepC), Number(keepC)],
          [`(${c}, ${upper}]`, "+", yes(outside), right],
        ],
        explanation,
      ),
    };
  };
}

export const inequalities: Task[] = [
  {
    id: "pcx-polynomial-signs",
    skill: "polynomial-zeros",
    title: "When a zero leaves the sign unchanged",
    archetype: "inequality.solve",
    offset: 1,
    goal: "Solve a factored polynomial inequality on a bounded interval and count its integer solutions.",
    reasoning:
      "Explain how a repeated zero can appear by itself in the solution set.",
    summary:
      "A graph can touch the horizontal axis and turn back. The sign is the same on both sides, yet the point of contact matters whenever equality is allowed.",
    question: "Can a single zero join two whole intervals in the answer?",
    intuition: tex`For $(x-1)(x-3)^2(x-5)$, the square makes the value zero at 3 and is positive everywhere else. Between 1 and 5 the other factors have opposite signs. To obtain a nonnegative result on $[0,6]$, take $[0,1]$, the point 3 and $[5,6]$. That gives five integers. Asking for a strictly positive value would leave only 0 and 6 among those integers.`,
    method: [
      "Mark the bounds and all real zeros. Each open interval between them has a constant sign.",
      "Test one point in each interval or track the signs of the individual factors. Check the actual zeros separately for equality.",
      "Write the intervals and any isolated points. Count integers in each piece, checking both ends before adding.",
    ],
    watch:
      "Automatic sign alternation fails at a zero of even multiplicity. Crossing the zero changes an even number of factor signs.",
    contrast:
      "Strict inequalities omit every zero, including a zero surrounded by values of the desired sign.",
    rule: tex`At a real zero $a$ of multiplicity $m$, write $P(x)=(x-a)^m Q(x)$ with $Q(a)\ne0$. Near $a$, $Q$ retains its sign. The power changes sign across $a$ precisely when $m$ is odd. Test equality at $a$ independently of the neighboring signs.`,
    coach:
      "Ask the learner to change a strict inequality to an inclusive one. Have them point to every newly included input.",
    targets: ["strict", "inclusive"],
    make: chart(false),
  },
  {
    id: "pcx-rational-signs",
    skill: "rational-function-behavior",
    title: "A sign chart with a hole and a pole",
    archetype: "inequality.solve",
    offset: 1,
    goal: "Solve a rational inequality without admitting a missing input or multiplying by a denominator of unknown sign.",
    reasoning:
      "Distinguish a hole, a vertical asymptote and a zero when deciding which endpoints to keep.",
    summary:
      "Multiplying an inequality by a denominator can reverse the comparison. A sign chart records where each factor is positive or negative and where the quotient has no value.",
    question: "Which inputs disappear during cancellation?",
    intuition: tex`For $(x-1)(x-3)/((x-3)(x-5))\le0$, exclude 3 and 5 first. The reduced rule $(x-1)/(x-5)$ is negative between 1 and 5 and zero at 1. The hole at 3 splits this into $[1,3)\cup(3,5)$. The integers are 1, 2 and 4.`,
    method: [
      "Exclude every zero of the original denominator. Then cancel common factors and mark the remaining numerator zeros.",
      "Use the signs of numerator and denominator to test each interval. Equal signs yield positive values and opposite signs yield negative values.",
      "Include a zero only if equality is allowed and the original denominator is nonzero. Count the integers after removing all exclusions.",
    ],
    watch:
      "A canceled factor can leave an open point inside an interval of the desired sign. The original quotient has no value there.",
    contrast:
      "A numerator zero with a nonzero denominator can be included. A vertical asymptote or a hole never qualifies.",
    rule: tex`On the domain $Q(x)\ne0$, the signs of $P(x)/Q(x)$ and $P(x)Q(x)$ agree because they differ by the positive factor $Q(x)^2$. The product alone would also vanish at excluded inputs. Remove those inputs even when equality is allowed.`,
    coach:
      "Ask the learner to mark where multiplying by the denominator would reverse the inequality. Compare their intervals with the sign chart.",
    targets: ["strict", "inclusive"],
    make: chart(true),
  },
];
