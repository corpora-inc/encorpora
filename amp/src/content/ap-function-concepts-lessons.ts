import type { FacetMapping } from "./coverage";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";
import { chainLesson } from "./chain-lesson-kit";

/**
 * Methods, principles and lessons for the function-concepts family: whether
 * a graphed function has an inverse, with the evidence named.
 */

export const apFunctionConceptsMethods: Record<string, ProblemMethod> = {
  "invertible-from-graph": {
    goal: "From a graph with five marked points, decide whether the function has an inverse function, and choose the evidence and the rule.",
    intuition:
      "A function is a rule that gives exactly one output for each input. On a graph, the input is how far left or right a point is, and the output is its height. An inverse function is the rule run backward: it takes each output back to the input it came from. That works only when no height is reached from two different inputs. If the height 2 comes from both $x=-3$ and $x=1$, the backward rule cannot choose between them.",
    terms: ["function", "input", "output", "inverse-function"],
    method: [
      "Read the coordinates of each marked point from the grid.",
      "Look for two points of the graph at the same height. A horizontal line, a level line, through one point shows every other point at that height.",
      "If two points share a height, name them. Two inputs give one output, so the function has no inverse function.",
      "If the graph only rises or only falls, no height repeats, so the function has an inverse function.",
    ],
    watch:
      "Compare outputs, not inputs. Every function gives each input one output. An inverse function needs each output to come from only one input.",
  },
};

export const apFunctionConceptsPrinciples: Record<string, string> = {
  "invertible-from-graph":
    "A function $f$ has an inverse function exactly when it is one-to-one: $f(a)=f(b)$ only when $a=b$. On a graph, this means no horizontal line meets the graph more than once. A graph that only rises or only falls is one-to-one. Two points at one height show that a function is not.",
};

export const apFunctionConceptsLessons: Lesson[] = [
  chainLesson({
    id: "invertible-from-graph-lesson",
    title: "When a graphed function has an inverse",
    summary:
      "A function is a rule that gives one output for each input. Its inverse function runs the rule backward, from each output to the input it came from. That is possible only when every output comes from one input. On a graph, look for two points at the same height. If there are two, name them. If the graph only rises or only falls, there are none.",
    templateIds: ["invertible-from-graph"],
    objectives: [
      "Decide from a graph whether a function has an inverse function.",
      "Give the evidence: two named points with the same output, or that no two points of the graph share an output.",
    ],
    openingTitle: "Running a rule backward",
    opening: [
      "A function is a rule that gives exactly one output for each input. Think of a rule that doubles: the input 3 gives the output 6, and the input 5 gives 10. To run it backward, halve: 6 goes back to 3, and 10 goes back to 5. The backward rule is called the inverse function.",
      "Now think of a rule that squares. The inputs 3 and $-3$ both give the output 9. Run backward, 9 would have to go to 3 and to $-3$ at once. A function gives only one output, so the squaring rule has no inverse function.",
      "On a graph, the input of a point is its $x$-coordinate, how far left or right it is. The output is its $y$-coordinate, its height. Two points at the same height are two inputs with one output.",
      "So the test is about heights. If any height is reached twice, the function has no inverse function. If the graph only rises, or only falls, each height is reached once and the function has an inverse function.",
    ],
    example: {
      prompt:
        "The graph of $f$ for $-4\\le x\\le 4$ rises from $A(-4, 1)$ to $B(-2, 4)$, falls through $C(0, 2)$ to $D(2, 1)$, then rises to $E(4, 5)$. Does $f$ have an inverse function?",
      steps: [
        "Read the heights of the marked points: 1, 4, 2, 1 and 5.",
        "$A$ and $D$ are both at height 1: $f(-4)=1$ and $f(2)=1$. Two different inputs give the same output.",
        "An inverse function would have to send 1 back to both $-4$ and 2. It cannot, so $f$ has no inverse function.",
        "Check the reason: the rule is that each output must come from only one input, and the output 1 comes from two.",
      ],
      answer:
        "$f$ does not have an inverse function, because $A$ and $D$ have the same output",
    },
    methodTitle: "Compare heights, then name the points",
    method: [
      "Read the coordinates of the marked points from the grid.",
      "Look for two points of the graph at the same height. Slide a level line up the graph to check every height.",
      "If two points share a height, name them: the function has no inverse function. If none do, say that no two points of the graph have the same output.",
    ],
    formalTitle: "One-to-one functions",
    formal: [
      "A function $f$ is called one-to-one when $f(a)=f(b)$ only for $a=b$: different inputs always give different outputs.",
      "A function has an inverse function exactly when it is one-to-one. The inverse function, written $f^{-1}$, sends each output $f(a)$ back to $a$.",
      "A graph that only rises or only falls on its whole domain, its set of inputs, is one-to-one. The horizontal line test says the same thing: no level line meets the graph more than once.",
    ],
    pitfalls: [
      "Checking inputs instead of outputs. Each input has one output for every function; that is not the test for an inverse.",
      "Saying only that the graph fails the horizontal line test. Name the two points, or the output they share.",
      "Thinking a curved graph cannot have an inverse. A curve that never turns back or runs level reaches each height once.",
    ],
    parentGuide:
      "Ask your learner to point to two places on the graph at the same height, or to explain why there are none.",
  }),
];

export const apFunctionConceptsFacetMappings: FacetMapping[] = [
  {
    templateId: "invertible-from-graph",
    facetId: "inverse-functions.core",
    extent: "partial",
  },
];
