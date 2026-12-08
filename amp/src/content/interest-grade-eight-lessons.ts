import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const id = "interest-compare-years-grade-8";

export const interestGrade8Methods: Record<string, ProblemMethod> = {
  [id]: {
    senses: {
      balance: "balance-account",
      difference: "difference-subtract",
      "more than": "more-than",
    },
    noLink: ["whole"],
    goal: "Find how much more a compound-interest account earns or holds than a simple-interest account at the same rate.",
    intuition:
      "Interest is extra money an account pays you. The principal is the money you first put in. Simple interest uses only that first amount, so each year adds the same dollars. Compound interest uses the whole balance, so earlier interest earns interest too.",
    terms: ["principal", "simple-interest", "compound-interest"],
    method: [
      "Simple interest is the rate times the principal times the number of years. Add it to the principal for the balance.",
      "If the prompt gives $A = P(1 + r)^t$, multiply the principal by 1 plus the rate once for each year, then round once to the nearest cent.",
      "If interest is rounded each year, add that year's interest before you start the next year.",
      "The balance gap and the interest gap are the same number, because both accounts started with the same principal.",
    ],
    watch:
      "A rate of 1.5% is 0.015, not 0.15. In year 1 the two accounts match. Do not stop after one year when the question asks for several years.",
  },
};

export const interestGrade8Principles: Record<string, string> = {
  [id]:
    "Let $P$ be the principal and $r$ the yearly rate as a decimal. Simple interest gives the balance $P(1 + rt)$. Compound interest gives $P(1 + r)^t$ before rounding to the nearest cent. At the same rate the two agree after one year, and later the compound account is ahead by the interest earned on earlier interest.",
};

export const interestGrade8Lessons: Lesson[] = [
  {
    id: "interest-grade-eight-lesson",
    title: "Simple and compound interest",
    summary:
      "Simple interest adds the same amount every year. Compound interest adds a little more each year because it pays on the whole balance.",
    senses: {
      balance: "balance-account",
      difference: "difference-subtract",
    },
    noLink: ["whole"],
    templateIds: [id],
    objectives: [
      "Find simple interest with $I = Prt$.",
      "Find a compound balance with $A = P(1 + r)^t$, rounded once to the cent.",
      "Subtract to find how much more compound interest earns or holds.",
    ],
    sections: [
      {
        stage: "intuition",
        title: "The same rate, two accounts",
        paragraphs: [
          "Interest is extra money an account pays you for keeping your money there. The principal is the amount you first put in. The balance is how much the account holds now.",
          "Simple interest looks only at the principal. Each year adds the same dollars. Compound interest looks at the whole balance, so the dollars added grow.",
        ],
      },
    ],
    workedExample: {
      prompt:
        "Two accounts each start with 800 dollars and earn 2.5% a year. Account S pays simple interest. Account C's balance after 3 years is $A = P(1 + r)^3$, rounded to the nearest cent. How much more interest does Account C earn?",
      steps: [
        "2.5% is 0.025. Account S earns 800 × 0.025 = 20 dollars a year. After 3 years that is 60 dollars, and the balance is 860 dollars.",
        "Account C multiplies by 1.025 three times: 800 × 1.025 = 820, then 840.5, then 861.5125. Rounded to the nearest cent, the balance is 861.51 dollars.",
        "Account C's interest is 861.51 − 800 = 61.51 dollars. The gap is 61.51 − 60 = 1.51 dollars.",
      ],
      answer: "1.51 dollars",
    },
    closingSections: [
      {
        stage: "method",
        title: "Compute both, then subtract",
        paragraphs: [
          "Write the percent as a decimal. 1.5% is 0.015 and 2.5% is 0.025.",
          "Simple interest is principal times rate times years. Compound interest is the principal times (1 + rate) once per year, rounded once at the end when the formula says so.",
          "Subtract the simple result from the compound result. The difference in the balances equals the difference in the interest.",
        ],
      },
      {
        stage: "formal",
        title: "The two formulas",
        paragraphs: [
          "Simple balance: $P(1 + rt)$. Compound balance before rounding: $P(1 + r)^t$. Here $t$ counts the years and $r$ is the yearly rate as a decimal.",
          "After one year the two balances match. Later, the compound account is ahead by the interest earned on earlier interest.",
        ],
      },
    ],
    pitfalls: [
      "Do not use one year when the question asks for several years.",
      "Do not move the decimal in the rate. 1.5% is 0.015, not 0.0015.",
    ],
    parentGuide:
      "Have the learner compute one year for both accounts first. Those amounts match. Then show why later years do not.",
  },
];
