import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** The parts of a two-letter total equation, read in their story. */
export const totalEquationMeaningContent = workContent([
  {
    id: "total-equation-meaning",
    title: "What the parts of a total equation mean",
    goal: "Say what a number, a letter or a product in a total equation stands for in its story.",
    summary:
      "An equation can add two amounts to make a total. Each part of it has its own meaning in the story. One number tells what a single thing is worth. A product tells what all the things of one kind are worth together.",
    objectives: [
      "Tell the number in front of a letter from the product of the two.",
      "Use the units to check what each part stands for.",
    ],
    intuition:
      "A shop sells $x$ pens and $y$ books. Pens cost 2 dollars and books cost 9 dollars, and the sales are 130 dollars. That is $2x + 9y = 130$. One pen brings in 2 dollars. So $x$ pens bring in $2x$ dollars, which means 2 times $x$. In the same way, $9y$ is the money from all the books. The two amounts add up to the total, 130.",
    terms: ["coefficient", "variable"],
    method: [
      "Read what each letter counts or measures.",
      "Look at the number multiplied by the letter. It goes with one unit of what the letter counts.",
      "A number times its letter is the amount for all of them.",
      "Check the units. Every term must have the same unit as the total.",
    ],
    watch:
      "Do not mix up $2$ and $2x$. The number alone is for one thing. The product is for all of them.",
    principle:
      "In $ax + by = c$, where $x$ and $y$ count two kinds of things, $a$ is the amount for one thing of the first kind. The product $ax$ is the amount for all of them. When $y = 0$, the whole total comes from the first kind, so $a = c \\div x$. In $y - mx = c$, the number $c$ is how much $y$ is more than $mx$.",
    example: {
      prompt:
        "A florist sells $x$ roses and $y$ lilies. The equation $3x + 5y = 210$ gives the total sales, in dollars. What does $5y$ stand for?",
      steps: [
        "The letter $y$ counts the lilies.",
        "One lily adds 5 to the total. So 5 is the price of one lily, in dollars.",
        "The product $5y$ is 5 dollars for each of the $y$ lilies. It is the money from all of them.",
        "Check the units: $3x$, $5y$ and 210 are all in dollars.",
      ],
      answer: "The sales, in dollars, from all the lilies",
    },
    methodTitle: "Letter, number, product",
    methodText: [
      "Start with the letters, because the story says what they mean. Then ask what one more of that thing does to the total.",
      "On a graph of the equation, the line meets each axis where one of the letters is 0. There the total comes from one kind only. Divide the total by the number there to find what one of that kind is worth.",
    ],
    formal:
      "The number multiplied by a letter is called its coefficient. In $ax + by = c$, raising $x$ by 1 and keeping $y$ the same raises the total by $a$. So $a$ is measured in units of the total for each unit of $x$. The product $ax$ then has the same unit as the total.",
    pitfalls: [
      "Saying that $5y$ is the number of lilies. The number of lilies is $y$.",
      "Reading the total as a part of only one of the kinds.",
      "Giving the meaning of the other term.",
    ],
    parentGuide:
      "On a shopping receipt, find two things bought more than once. Write the total as an equation, and ask what each number and each product means.",
  },
]);

export const totalEquationMeaningFacetMappings: FacetMapping[] = [
  "linear-equation-modeling.HSA.CED.A.2",
  "linear-equation-modeling.core",
].map((facetId) => ({
  templateId: "total-equation-meaning",
  facetId,
  extent: "partial" as const,
}));
