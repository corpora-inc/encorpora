import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** A function value, said as a sentence about its story. */
export const functionValueMeaningContent = workContent([
  {
    id: "function-value-meaning",
    title: "What a function value means in a story",
    goal: "Choose the sentence that says what a function value means in its story.",
    summary:
      "A function takes a number in and gives a number out. In a story both numbers have a meaning. One may be a time and the other a height. A statement such as $h(3) = 12$ joins the two in one short line.",
    objectives: [
      "Tell the input from the output in a statement about a function.",
      "Say the statement as a sentence with the units of the story.",
    ],
    intuition:
      "Let $h$ give the height of a kite, in meters, $t$ minutes after it goes up. We write $h(3) = 12$ and say “$h$ of 3 is 12”. The 3 goes in, so it is a number of minutes. The 12 comes out, so it is a height in meters. Three minutes after it goes up, the kite is 12 meters high.",
    terms: ["function", "input", "output"],
    method: [
      "Find what the letter in parentheses stands for. The number in its place is the input, with that unit.",
      "Find what the function gives. The number after the equals sign is the output, with its own unit.",
      "Make one sentence: at this input, the amount is this output.",
    ],
    watch:
      "A single value is an amount, not a change. $h(3) = 12$ does not say that the height went up by 12.",
    principle:
      "The statement $f(a) = b$ says that the input $a$ has the output $b$. The point $(a, b)$ is on the graph of $f$. If the input counts years after a starting year, $a$ stands for the starting year plus $a$. The sign $\\approx$ means “is about equal to”.",
    example: {
      prompt:
        "The function $P$ models the number of deer in a forest, $t$ years after 2005. What does $P(8) \\approx 640$ mean?",
      steps: [
        "The letter $t$ counts years after 2005. The input 8 means 8 years after 2005, which is 2013.",
        "The function gives the number of deer. So the output is about 640 deer.",
        "Put both in one sentence. It is about one time and one amount.",
      ],
      answer: "In 2013, the number of deer was about 640.",
    },
    methodTitle: "In, out, sentence",
    methodText: [
      "Say the two parts aloud before you look at the choices: “when the input is this, the output is that”.",
      "Then rule out sentences that swap the two numbers, and sentences that talk about growing or changing.",
    ],
    formal:
      "A function gives each input exactly one output. The notation $f(a)$, read “$f$ of $a$”, names the output for the input $a$. It is not $f$ times $a$. A model can give an output that is only close to the real amount.",
    pitfalls: [
      "Giving the output the unit of the input.",
      "Reading one value as a rate, such as 12 meters each minute.",
      "Taking “8 years after 2005” as the year 2008.",
    ],
    parentGuide:
      "Pick a real example, such as the temperature outside at each hour. Write one line, such as $T(7) = 15$, and ask your learner to say it as a sentence.",
  },
]);

export const functionValueMeaningFacetMappings: FacetMapping[] = [
  "function-evaluation.HSF.IF.A.2",
  "function-evaluation.core",
].map((facetId) => ({
  templateId: "function-value-meaning",
  facetId,
  extent: "partial" as const,
}));
