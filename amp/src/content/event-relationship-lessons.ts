import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** Independent, mutually exclusive, or one event inside the other. */
export const eventRelationshipContent = workContent([
  {
    id: "event-relationship",
    title: "How two events are related",
    goal: "Tell independent, mutually exclusive and nested events apart, and say what each means for $P(A \\text{ and } B)$.",
    summary:
      "An event is something that may happen, such as rolling an even number. Two events can be related in different ways. They may never happen together. One may happen only when the other does. Or one may tell you nothing about the other. Each relationship gives a different probability that both happen.",
    senses: { event: "event", events: "event" },
    noLink: ["even", "odd", "multiple", "number", "outside", "product"],
    objectives: [
      "Decide from the outcomes whether two events are independent, mutually exclusive, one inside the other or none of these.",
      "Find $P(A \\text{ and } B)$, or its possible values, from the relationship.",
    ],
    intuition:
      "Roll a number cube, with faces 1 to 6. Rolling less than 3 and rolling more than 4 cannot both happen. Events like these are called mutually exclusive. Rolling a 6 and rolling an even number are different: every 6 is even, so the first event is inside the second. Now take rolling an even number and rolling less than 3. Half of all rolls are even. Of the rolls less than 3, which are 1 and 2, half are even too. Knowing one event happened does not change the chance of the other. Events like these are called independent.",
    terms: ["event", "outcome", "independent-events", "mutually-exclusive"],
    method: [
      "List the outcomes of each event. An outcome is one possible result, such as rolling a 4.",
      "Look for shared outcomes. If there are none, the events are mutually exclusive and $P(A \\text{ and } B) = 0$.",
      "If every outcome of one event is in the other, it is inside. Then $P(A \\text{ and } B)$ is the probability of the inside event.",
      "Otherwise compare $P(A \\text{ and } B)$ with $P(A) \\cdot P(B)$. If they are equal, the events are independent. If not, none of the three descriptions fits.",
    ],
    watch:
      "Mutually exclusive does not mean independent. If two possible events cannot happen together, then one happening tells you the other did not. That is a strong effect.",
    principle:
      "$A$ and $B$ are mutually exclusive when $P(A \\text{ and } B) = 0$. They are independent when $P(A \\text{ and } B) = P(A) \\cdot P(B)$. If every outcome of $B$ is in $A$, then $P(A \\text{ and } B) = P(B)$. In every case, $0 \\le P(A \\text{ and } B) \\le P(A)$ and $P(A \\text{ and } B) \\le P(B)$.",
    example: {
      prompt:
        "Cards are numbered 1 to 12. One is drawn at random. Event $A$ is an even number. Event $B$ is a multiple of 3. How are $A$ and $B$ related, and what is $P(A \\text{ and } B)$?",
      steps: [
        "$A$ has 6 outcomes: 2, 4, 6, 8, 10 and 12. $B$ has 4 outcomes: 3, 6, 9 and 12.",
        "Both lists contain 6 and 12, so the events can happen together. They are not mutually exclusive.",
        "The number 2 is only in $A$, and 3 is only in $B$. So neither event is inside the other.",
        "$P(A \\text{ and } B) = \\frac{2}{12} = \\frac{1}{6}$. Also $P(A) \\cdot P(B) = \\frac{6}{12} \\cdot \\frac{4}{12} = \\frac{1}{2} \\cdot \\frac{1}{3} = \\frac{1}{6}$.",
        "The two numbers are equal, so the events are independent.",
      ],
      answer: "Independent, with $P(A \\text{ and } B) = \\frac{1}{6}$",
    },
    methodTitle: "Lists first, then probabilities",
    methodText: [
      "Two circles can show the lists. Mutually exclusive events are circles that do not touch. An event inside another is a small circle within a large one. Independent events with positive probabilities always overlap.",
      "A picture cannot prove that events are independent. For that, check the numbers: $P(A \\text{ and } B)$ must equal $P(A) \\cdot P(B)$.",
      "In words, look for phrases. “Cannot both happen” means mutually exclusive. “Only when” means one inside the other. “Does not change the chance” means independent.",
    ],
    formal:
      "Let $P(B) > 0$. The probability of $A$ given $B$ is $P(A \\mid B) = \\frac{P(A \\text{ and } B)}{P(B)}$. Independence says this equals $P(A)$, which gives the product rule. For mutually exclusive events it is 0. When $B$ is inside $A$ it is 1. So events with probabilities strictly between 0 and 1 fit at most one of the three descriptions.",
    pitfalls: [
      "Calling events independent because they share no outcomes.",
      "Multiplying $P(A)$ and $P(B)$ without checking that the events are independent.",
      "Deciding that overlapping events are independent. Overlap alone does not settle it.",
    ],
    parentGuide:
      "Use a deck of cards. Ask your learner how “a heart” is related to “a spade”, to “a red card” and to “an ace”. The three answers are all different.",
  },
]);

export const eventRelationshipFacetMappings: FacetMapping[] = [
  "independent-events.core",
  "independent-events.HSS.CP.A.2",
].map((facetId) => ({
  templateId: "event-relationship",
  facetId,
  extent: "partial" as const,
}));
