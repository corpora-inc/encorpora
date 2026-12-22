import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

export const graphFromTableMethods: Record<string, ProblemMethod> = {
  "graph-from-table": {
    goal: "Choose the graph that shows the same numbers as a table.",
    intuition:
      "A table lists groups and tells how many are in each one. A graph shows the same numbers as a picture. In a picture graph, each symbol, or small picture, stands for 1. In a bar graph, a bar goes up to its number.",
    method: [
      "Read one row of the table. Remember the group and its number.",
      "Find that group in each graph. Count its symbols, or see how high its bar goes. Leave out a graph that does not match.",
      "Check every other group the same way. The right graph matches them all.",
    ],
    watch:
      "Read the name of each group. A graph can have the right numbers in the wrong places.",
  },
  "scaled-graph-from-table": {
    goal: "Choose the graph with a scale that shows the same data as a table or another graph.",
    intuition:
      "When the numbers are large, one symbol can stand for several things. The key tells how many. If each symbol stands for 4, then 3 symbols show 12, and half a symbol shows 2. On a bar graph, the numbers up the side are the scale. They can go up by 2, 4, 5 or 10.",
    senses: { scale: "scale-axis" },
    method: [
      "Read the key of a picture graph, or see what the scale of a bar graph goes up by.",
      "Take one group from the data. Work out how many symbols it needs, or where its bar should stop.",
      "Leave out each graph that does not match. Then check all the other groups.",
    ],
    watch:
      "Count by the key, not by ones. Half a symbol is half of the key, and a bar can stop halfway between two lines.",
  },
};

export const graphFromTablePrinciples: Record<string, string> = {
  "graph-from-table":
    "A table and a graph show the same data when every group has the same number in both. If a table says 4 cats and 7 dogs, the cat row has 4 symbols and the dog row has 7.",
  "scaled-graph-from-table":
    "With a key of 4, the number for 3 and a half symbols is $3 \\times 4 + 2 = 14$. In general, a row with $n$ whole symbols and a key of $k$ shows $n \\times k$, and half a symbol adds half of $k$. A bar shows the number on the scale level with its top.",
};

export const graphFromTableLessons: Lesson[] = [
  chainLesson({
    id: "graph-from-table-lesson",
    title: "From a table to a graph",
    summary:
      "A table and a graph can show the same numbers. In a picture graph you count symbols. In a bar graph you see how high each bar goes.",
    templateIds: ["graph-from-table"],
    objectives: [
      "Match a table to a picture graph where each symbol stands for 1.",
      "Match a table to a bar graph that goes up by 1.",
    ],
    openingTitle: "The same numbers, drawn",
    opening: [
      "Some students name their favorite pet. 4 say cat, 6 say dog and 2 say fish. A table lists these numbers in rows.",
      "To make a picture graph, draw 1 symbol for each student. The cat row gets 4 symbols. The dog row gets 6, and the fish row gets 2.",
      "To make a bar graph, draw a bar for each pet. The cat bar goes up to 4, the dog bar to 6 and the fish bar to 2.",
      "All three show the same thing. Nothing changes but the way it looks.",
    ],
    example: {
      prompt:
        "A table shows 4 cats, 6 dogs and 2 fish. One bar graph has bars at 4, 2 and 6. Another has bars at 4, 6 and 2. The bars are for cat, dog and fish, in that order. Which graph matches?",
      steps: [
        "Start with cat. Both graphs show 4, so check the next group.",
        "The table says 6 dogs. The first graph shows 2 for dog, so it does not match.",
        "The second graph shows 6 for dog and 2 for fish. Every group matches.",
      ],
      answer: "The graph with bars at 4, 6 and 2",
    },
    methodTitle: "Check one group at a time",
    method: [
      "Pick a group in the table and read its number.",
      "Find the same group in the graph. Count the symbols, or look across from the top of the bar to the numbers.",
      "Do this for every group. One group that does not match makes the graph wrong.",
    ],
    formalTitle: "When a graph shows a table",
    formal: [
      "A graph shows the data in a table when each group in the graph has the same number as in the table.",
    ],
    pitfalls: [
      "Stopping after one group matches.",
      "Mixing up two groups, such as giving the dogs' number to the fish.",
    ],
    parentGuide:
      "Sort the spoons, forks and knives from a drawer. Write the counts in a table, then draw one square for each piece to make a graph.",
  }),
  chainLesson({
    id: "scaled-graph-from-table-lesson",
    title: "From data to a graph with a scale",
    summary:
      "In a graph with a scale, one symbol or one step stands for more than 1. Read the key or the scale first. Then check each group.",
    senses: { scale: "scale-axis" },
    templateIds: ["scaled-graph-from-table"],
    objectives: [
      "Work out how many symbols a number needs when each symbol stands for 2, 4, 5 or 10.",
      "Match a table or a picture graph to a bar graph with a scale.",
    ],
    openingTitle: "One symbol for many",
    opening: [
      "A park has 14 oak trees. Drawing 14 symbols takes a lot of room. So let each symbol stand for 4 trees. The note that says so is called the key.",
      "Count by 4s: 4, 8, 12. That is 3 symbols, and 2 trees are left. Half of 4 is 2, so draw half a symbol. The row has 3 and a half symbols.",
      "A bar graph has numbers up the side, called the scale. They may go up by 2, by 4, by 5 or by 10.",
      "If the scale goes up by 4, a bar for 14 stops halfway between 12 and 16.",
    ],
    example: {
      prompt:
        "A table says 20 oak trees and 25 pine trees. In a picture graph, each symbol stands for 10 trees. How many symbols does each row need?",
      steps: [
        "The key is 10, so count by 10s. 20 is 2 tens, so oak needs 2 symbols.",
        "25 is 2 tens and 5 more. Half of 10 is 5, so pine needs 2 symbols and half a symbol.",
        "A graph with 20 symbols for oak would be wrong. Here 20 symbols stand for 200 trees.",
      ],
      answer: "2 symbols for oak and 2 and a half symbols for pine",
    },
    methodTitle: "Key first, then each group",
    method: [
      "Read the key or the scale. Say what one symbol or one step is worth.",
      "For each group, divide its number by the key to find the symbols, or find where its bar should stop.",
      "Compare with the graph. Every group must match.",
    ],
    formalTitle: "Scale and data",
    formal: [
      "In a picture graph with key $k$, a number $N$ is shown by $N \\div k$ symbols. Half a symbol stands for half of $k$.",
      "In a bar graph, the top of a bar is level with its number on the scale. The spaces between the marks on the scale are all worth the same.",
    ],
    pitfalls: [
      "Counting each symbol as 1.",
      "Drawing a whole symbol where half is needed.",
      "Choosing a graph with the right symbols but a different key.",
    ],
    parentGuide:
      "Count the cars that pass in ten minutes, by color. Draw the counts with one symbol for every 2 cars, and decide together how to show an odd number.",
  }),
];

export const graphFromTableFacetMappings: FacetMapping[] = [
  {
    templateId: "graph-from-table",
    facetId: "picture-bar-graphs.2.MD.D.10",
    extent: "partial",
  },
  {
    templateId: "scaled-graph-from-table",
    facetId: "scaled-graphs.3.MD.B.3",
    extent: "partial",
  },
];
