import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const senses = { "more than": "more-than", difference: "difference-subtract" };

export const comparingStoryMethods: Record<string, ProblemMethod> = {
  "comparing-story-20": {
    goal: "Read a story that compares two groups. Find how many more or fewer, or find one of the groups.",
    intuition:
      "Line up two groups, one from each side by side. Some in the larger group have no partner. Those extra ones are how many more the larger group has. The same number tells how many fewer the smaller group has.",
    senses,
    method: [
      "Decide which group is larger and which is smaller. The words more and fewer tell you.",
      "To find how many more or fewer, take the smaller number away from the larger number.",
      "To find the larger group, add. To find the smaller group, take away.",
    ],
    watch:
      "The word fewer does not always mean take away. Think about which group you are looking for: the larger one or the smaller one.",
  },
  "comparing-story-100": {
    goal: "Read a story that compares two groups of up to 100. Find how many more or fewer, or find one of the groups.",
    intuition:
      "A comparing story has three numbers: the larger group, the smaller group, and how far apart they are. The smaller group and the extra ones together make the larger group. Two of the numbers are in the story. You find the third.",
    senses,
    method: [
      "Name the larger group and the smaller group. Read the whole sentence with more or fewer to decide.",
      "Larger group missing: add the smaller group and the extra ones. Smaller group missing: subtract the extra ones from the larger group.",
      "How many more or fewer missing: subtract the smaller group from the larger group. Work with tens and ones.",
    ],
    watch:
      "Do not choose the operation from the word more or fewer alone. If Ava has 12 fewer than Ben, then Ben has 12 more than Ava.",
  },
};

export const comparingStoryPrinciples: Record<string, string> = {
  "comparing-story-20":
    "Say one group has 9 and the other has 6. The larger group has 3 more, and the smaller group has 3 fewer. All three numbers fit together: $6 + 3 = 9$, $9 - 3 = 6$ and $9 - 6 = 3$.",
  "comparing-story-100":
    "The smaller amount plus the difference equals the larger amount. With 35 and 52, the difference is 17: $35 + 17 = 52$, $52 - 17 = 35$ and $52 - 35 = 17$. Any two of the three numbers give the third.",
};

export const comparingStoryLessons: Lesson[] = [
  chainLesson({
    id: "comparing-story-20-lesson",
    title: "How many more, how many fewer",
    summary:
      "Some stories tell about two groups. One group has more, and one has fewer. Match them up to see how many are extra.",
    senses,
    templateIds: ["comparing-story-20"],
    objectives: [
      "Find how many more or how many fewer one group has.",
      "Find a group when you know the other group and how many more or fewer.",
    ],
    openingTitle: "Match them up",
    opening: [
      "Ava has 8 shells. Ben has 5 shells. Put each of Ben's shells next to one of Ava's.",
      "5 of Ava's shells have a partner. 3 do not. So Ava has 3 more shells than Ben.",
      "Turn it around. Ben has 3 fewer shells than Ava. It is the same 3.",
      "The word more goes with the larger group. The word fewer goes with the smaller group.",
    ],
    example: {
      prompt:
        "Ben has 5 shells. Ava has 3 more shells than Ben. How many shells does Ava have?",
      steps: [
        "Ava has more, so Ava has the larger group.",
        "We want the larger group. It has 3 more than 5, so add.",
        "5 + 3 = 8. Ava has 8 shells.",
        "Check: 8 is 3 more than 5.",
        "The story can say it the other way: Ben has 3 fewer shells than Ava. Ava still has the larger group, so you still add.",
      ],
      answer: "8 shells",
    },
    methodTitle: "Larger or smaller?",
    method: [
      "Ask which group is larger. Then ask what the story wants you to find.",
      "Add to find the larger group. Take away to find the smaller group.",
      "To find how many more or fewer, take the smaller number away from the larger number.",
    ],
    formalTitle: "Three numbers that fit together",
    formal: [
      "The answer to a take-away is called the difference. It tells how far apart two numbers are.",
      "The smaller number plus the difference makes the larger number: 5 + 3 = 8. So 8 − 5 = 3 and 8 − 3 = 5.",
    ],
    pitfalls: [
      "Adding both groups when the story asks how many more.",
      "Taking away just because you see the word fewer.",
    ],
    parentGuide:
      "Make two rows of coins, one longer than the other. Ask how many more are in the long row, and how many fewer are in the short row.",
  }),
  chainLesson({
    id: "comparing-story-100-lesson",
    title: "Comparing stories with larger numbers",
    summary:
      "A comparing story has a larger group, a smaller group, and how many more or fewer. If you know two of these numbers, you can find the third.",
    senses,
    templateIds: ["comparing-story-100"],
    objectives: [
      "Decide which group in a story is larger.",
      "Add or subtract within 100 to find a group or how far apart two groups are.",
    ],
    openingTitle: "Two bars side by side",
    opening: [
      "Draw a long bar for the larger group and a short bar for the smaller group. Line them up on the left.",
      "The long bar sticks out past the short bar. The part that sticks out is how many more.",
      "Say the short bar is 34 and the part that sticks out is 28. The long bar is both together: 34 + 28 = 62.",
      "Say the long bar is 62 and the short bar is 34. The part that sticks out is 62 − 34 = 28.",
    ],
    example: {
      prompt:
        "Maya has 62 cards. Maya has 28 more cards than Liam. How many cards does Liam have?",
      steps: [
        "Maya has more, so Maya has the larger group. We want Liam's smaller group.",
        "Liam has 28 less than 62, so subtract: 62 − 28.",
        "Take away 20 to get 42. Then take away 8 to get 34.",
        "Liam has 34 cards. Check: 34 + 28 = 62.",
      ],
      answer: "34 cards",
    },
    methodTitle: "Draw it, then decide",
    method: [
      "Draw two bars, one longer. Write the names beside them.",
      "Write the numbers you know on the bars. Put a question mark on the one you want.",
      "Add to find the long bar. Subtract to find the short bar or the part that sticks out.",
    ],
    formalTitle: "Smaller plus difference makes larger",
    formal: [
      "The difference is the answer when you subtract one number from another. Here it is how many more the larger group has.",
      "Smaller number + difference = larger number. Each subtraction undoes this addition.",
    ],
    pitfalls: [
      "Adding because the story says more. Look at which group you need.",
      "Reading the names in the wrong order. Liam has fewer when Maya has more.",
    ],
    parentGuide:
      "Compare the page counts of two books. Say the same fact two ways, once with more and once with fewer.",
  }),
];

export const comparingStoryFacetMappings: FacetMapping[] = [
  {
    templateId: "comparing-story-20",
    facetId: "addition-stories.1.OA.A.1",
    extent: "partial",
  },
  {
    templateId: "comparing-story-100",
    facetId: "two-step-stories.2.OA.A.1",
    extent: "partial",
  },
];
