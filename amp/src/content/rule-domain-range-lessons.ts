import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

const senses = { domain: "domain", range: "range-function" };

/** Domain and range read from a rule. */
export const ruleDomainRangeContent = workContent([
  {
    id: "rule-domain-range",
    title: "Domain and range from a rule",
    goal: "Without a graph, find which inputs a rule accepts or which outputs it can give.",
    summary:
      "A function is a rule that turns each input into one output. The domain is the set of inputs that work. The range is the set of outputs that can come out. You can often find both from the rule alone, by asking which parts can never be negative.",
    senses,
    noLink: ["rule", "rules", "square", "sign", "root"],
    objectives: [
      "Find the domain of a square root or fourth root by keeping the number under the root at 0 or more.",
      "Find the range of $a(x - h)^2 + k$ and $a|x - h| + k$, and choose a rule with a given range.",
    ],
    intuition:
      "Some steps in a rule have limits. A number squared, such as $5^2 = 25$ or $(-5)^2 = 25$, is never negative. An absolute value, written $|x|$, is a distance from 0, so it is never negative either. That limits what can come out. A square root, written $\\sqrt{x}$, asks which number, 0 or more, was squared to get $x$. No real number squares to a negative number. That limits what can go in.",
    terms: [
      "domain",
      ["range-function", "The outputs, written with $y$."],
      "radicand",
      "absolute-value",
    ],
    method: [
      "Decide which set you need. The domain is about inputs, $x$. The range is about outputs, $y$.",
      "For the domain, look for something that can fail. The number under a square root or fourth root must be 0 or more. Write that as an inequality and solve it.",
      "For the range, start with the part that is never negative: the square or the absolute value. Its smallest value is 0.",
      "Multiply by the number in front, then add the number at the end. A positive number in front makes the end number the least output. A negative one makes it the greatest.",
    ],
    watch:
      "In $2(x - 3)^2 + 7$, the 3 is an input and the 7 is an output. The range starts at 7, not at 3.",
    principle:
      "For $f(x) = a(x - h)^2 + k$ or $f(x) = a|x - h| + k$ with $a \\ne 0$, the domain is all real numbers. The range is $y \\ge k$ if $a > 0$ and $y \\le k$ if $a < 0$. For $f(x) = \\sqrt[n]{ax + b}$ with $n$ even, the domain is the solution set of $ax + b \\ge 0$.",
    example: {
      prompt:
        "Find the domain of $g(x) = \\sqrt{6 - 2x}$ and the range of $f(x) = -3(x + 1)^2 + 4$.",
      steps: [
        "For $g$, the number under the square root must be 0 or more: $6 - 2x \\ge 0$.",
        "Subtract 6 from both sides: $-2x \\ge -6$. Divide both sides by $-2$. Dividing by a negative number reverses the sign, so $x \\le 3$.",
        "Check with two inputs. At $x = 3$ the root is $\\sqrt{0} = 0$, which works. At $x = 5$ it is $\\sqrt{-4}$, which is not a real number.",
        "For $f$, the square $(x + 1)^2$ is 0 or more. Times $-3$ it is 0 or less. Adding 4 makes every output 4 or less.",
        "The output 4 is reached at $x = -1$, where the square is 0. So the range is $y \\le 4$.",
      ],
      answer:
        "The domain of $g$ is $x \\le 3$. The range of $f$ is $y \\le 4$.",
    },
    methodTitle: "Look for what is never negative",
    methodText: [
      "To check a domain, try the boundary number and one number on each side of it. The rule should work on one side and fail on the other.",
      "To check a range, put in the input that makes the square or absolute value 0. Then put in one other input. The second output shows whether the range goes up or down from the first.",
      "If a question gives the range and asks for the rule, run the same steps backward. The end number must match, and the number in front must have the right sign.",
    ],
    formal:
      "The domain of a rule, when none is stated, is the set of real numbers for which every step gives a real number. For even $n$, $\\sqrt[n]{u}$ is real exactly when $u \\ge 0$, because an even power of a real number is never negative. As $x$ takes every real value, $(x - h)^2$ and $|x - h|$ take every value from 0 up. So $a(x - h)^2 + k$ takes $k$ and every value on one side of $k$.",
    pitfalls: [
      "Leaving out the boundary of a root's domain. The root of 0 is 0, so that input works.",
      "Forgetting to reverse the inequality sign when dividing by a negative number.",
      "Giving the range as all real numbers because any input works. That is the domain.",
    ],
    parentGuide:
      "Ask your learner why $\\sqrt{x - 5}$ accepts 5 and 9 but not 1. Then ask for the smallest number that $(x - 5)^2 + 2$ can give.",
  },
]);

export const ruleDomainRangeFacetMappings: FacetMapping[] = [
  "function-domain-range.core",
  "function-domain-range.HSF.IF.B.5",
].map((facetId) => ({
  templateId: "rule-domain-range",
  facetId,
  extent: "partial" as const,
}));
