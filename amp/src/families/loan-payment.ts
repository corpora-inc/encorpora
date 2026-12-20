import type { ContentFamily } from "./registry/types";
import { dispatch } from "../math/chain-kit";
import {
  loanPayment,
  loanPaymentTemplate,
} from "../math/loan-payment-practice";
import { chainLesson } from "../content/chain-lesson-kit";

const intuition =
  "A loan payment does two jobs. It pays interest, the charge for borrowing money. The rest reduces the principal, the amount borrowed that you still owe. As that amount falls, the same payment pays for less interest and clears more debt.";
const method = [
  "Divide the monthly percent by 100. Multiply by the amount owed to get the interest charge.",
  "Subtract that charge from the payment. Only the money left over reduces the debt.",
  "Subtract the reduction from the amount owed. Use the result as the starting amount for the next month.",
  "Repeat for month two. Choose the amount asked for, in dollars.",
];
const watch =
  "Charging interest on the original loan twice gives too much interest in month two. Use the amount owed after the first payment.";
const rule =
  "Let $x$ be the balance in dollars, $r$ the monthly rate as a decimal and $p$ the payment. With no fees or rounding, a month ends with $f(x) = x + rx - p$ dollars owed. Apply this rule twice to get $f(f(x))$ after two payments, provided neither payment exceeds the debt with interest.";

export const family = {
  id: "loan-payment",
  practice: {
    templates: [loanPaymentTemplate],
    generate: dispatch([loanPaymentTemplate], {
      "loan-payment-split": (seed) => loanPayment.generate(seed).problem,
    }),
    preserveAlgebra: true,
  },
  lessons: [
    chainLesson({
      id: "loan-payment-split",
      title: "Why more of the second payment goes toward the loan",
      summary: intuition,
      templateIds: ["loan-payment-split"],
      objectives: [
        "Separate interest from the amount of debt each payment clears.",
        "Use the balance after one payment to calculate the next interest charge.",
      ],
      openingTitle: "The charge follows the amount owed",
      opening: [
        "The balance is the amount you owe. A monthly rate of 1% means you pay 1 dollar for every 100 dollars you owe at the start of that month.",
        "If you owe 2000 dollars, the charge is 20 dollars. Reduce the debt to 1800 dollars and the next charge is 18 dollars. Those 2 dollars can go toward paying off the loan.",
      ],
      example: {
        prompt:
          "Borrow 2000 dollars. Each month, add 1% interest, then pay 220 dollars. How much debt does the second payment clear?",
        steps: [
          "Divide 1 by 100 to write 1% as 0.01. The first interest charge is $2000 \\times 0.01 = 20$ dollars.",
          "After paying interest, $220 - 20 = 200$ dollars goes toward the loan. That leaves $2000 - 200 = 1800$ dollars owed.",
          "The second charge uses the smaller balance. It costs $1800 \\times 0.01 = 18$ dollars.",
          "The second payment clears $220 - 18 = 202$ dollars of debt. That is 2 dollars more than the first payment cleared.",
        ],
        answer: "202 dollars",
      },
      methodTitle: "Carry the balance into the next month",
      method,
      formalTitle: "One rule applied twice",
      formal: [
        "A function is a rule that gives one output for each input. Write $f(x)$ for the result of applying a rule called $f$ to an input called $x$.",
        "Using the output of one function as the input of another is called composition. Here the two functions are the same monthly rule.",
        rule,
      ],
      pitfalls: [
        watch,
        "Subtracting the whole payment from the starting balance skips the interest charge.",
      ],
      parentGuide:
        "Ask why the debt falls by 202 dollars in month two even though the payment stays at 220 dollars.",
    }),
  ],
  methods: {
    "loan-payment-split": {
      goal: "Find the interest, the reduction in debt or the remaining balance for the second monthly payment.",
      intuition,
      method,
      watch,
      terms: ["principal"],
    },
  },
  principles: { "loan-payment-split": rule },
  facetMappings: [
    {
      templateId: "loan-payment-split",
      facetId: "function-composition.core",
      extent: "partial",
    },
  ],
  archetypeLinks: { "loan-payment-split": ["function.composition"] },
} satisfies ContentFamily;
