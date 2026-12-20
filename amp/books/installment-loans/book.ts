import type { MathBook, BookBlock } from "../../src/publishing/schema.js";

function prompt(
  id: string,
  prompt: string,
  size: "medium" | "large" = "large",
): BookBlock {
  return {
    kind: "task",
    id,
    prompt,
    response: { kind: "lines", size },
  };
}
function key(
  taskId: string,
  answer: string,
  reasoning: string,
  check?: string,
): BookBlock {
  return { kind: "solution", taskId, answer, reasoning, check };
}
export const installmentLoans: MathBook = {
  title: "Installment loans",
  version: "1.0.0",
  id: "installment-loans",
  audience: "Financial Algebra · Percentages and decimal arithmetic",
  description:
    "A chapter about interest and principal in a fixed-payment loan.",
  subtitle: "Where does each payment go?",
  pages: [
    {
      id: "split",
      kind: "opening",
      eyebrow: "Financial Algebra    ·    Installment loans",
      title: "Where did the $100 go?",
      subtitle:
        "You owe $4,000. You pay $100 at the end of the month. Why do you still owe $3,940?",
      blocks: [
        {
          kind: "text",
          text: "The unpaid amount you borrowed is the principal. Interest is the charge for borrowing it. In this model, the lender charges 1% of the starting principal each month, with no fees. Your payment covers interest first. Only the rest reduces principal.",
        },
        {
          kind: "diagram",
          diagram: {
            kind: "strips",
            id: "two-balances",
            wholeLabel: "$100 payment",
            rows: [
              {
                label:
                  "On $4,000     ·     $40 interest   +   $60 toward principal",
                parts: 10,
                shaded: 4,
              },
              {
                label:
                  "On $2,000     ·     $20 interest   +   $80 toward principal",
                parts: 10,
                shaded: 2,
              },
            ],
            alt: "Two $100 bars, each divided into ten $10 parts. Interest takes four parts on a $4,000 balance but only two parts on a $2,000 balance.",
            caption:
              "Each section represents $10. Stripes show interest. The unstriped part pays down the loan.",
          },
        },
        {
          kind: "text",
          text: "At $4,000 the interest is 0.01 × $4,000 = $40. That leaves $60 of the payment for principal. Subtracting $60 from $4,000 gives the new balance of $3,940.",
        },
        {
          kind: "callout",
          tone: "predict",
          title: "Halve the balance",
          text: "Compare the two bars. Why does halving the balance increase the amount paid toward principal by $20 instead of doubling it?",
        },
      ],
    },
    {
      id: "next",
      kind: "lesson",
      eyebrow: "Financial Algebra    ·    Following the balance",
      title: "The next month starts at $3,940",
      blocks: [
        {
          kind: "worked",
          title: "Payment 2",
          prompt: "The payment stays at $100. What will the new balance be?",
          steps: [
            "Interest on the new starting balance is 0.01 × $3,940 = $39.40.",
            "The payment reduces principal by $100 − $39.40 = $60.60.",
            "After the payment, the balance is $3,940 − $60.60 = $3,879.40.",
          ],
          conclusion:
            "The first payment cut principal by $60. That saved 1% of $60, or 60¢, in interest this month. That same 60¢ went toward principal.",
        },
        {
          kind: "callout",
          tone: "connect",
          title: "A second way to keep the books",
          text: "Add interest to the starting balance, then subtract the whole payment. Both methods give $3,940 + $39.40 − $100 = $3,879.40.",
        },
        prompt(
          "third",
          "Calculate the third month’s interest, principal reduction and ending balance. Round the interest to the nearest cent before subtracting.",
          "medium",
        ),
        prompt(
          "audit",
          "After two payments, $200 has left your account. How much went toward principal? How much went to interest? Use the two balances to check.",
          "medium",
        ),
      ],
    },
    {
      id: "reason",
      kind: "workshop",
      eyebrow: "Financial Algebra    ·    Investigate",
      title: "When does a balance shrink?",
      subtitle:
        "Use a monthly rate of 1% and no fees. All payments occur at the end of the month.",
      blocks: [
        prompt(
          "threshold",
          "A different loan starts at $8,000. Compare payments of $80 and $100. Find each ending balance and explain what makes one payment different.",
        ),
        prompt(
          "inverse",
          "Of one $100 payment, $73 reduced principal. What was the starting balance that month? Assume the interest was exact to the cent.",
        ),
        {
          kind: "callout",
          tone: "misconception",
          title: "Test a claim",
          text: "“If you pay $50 extra, next month’s interest will fall by $50.”",
        },
        prompt(
          "extra",
          "Use the original $4,000 loan. Compare first payments of $100 and $150. Both are allowed. Find next month’s interest in each case. Rewrite the claim accurately.",
        ),
      ],
    },
    {
      id: "apply",
      kind: "reflection",
      eyebrow: "Financial Algebra    ·    Independent check",
      title: "Can you audit a payment record?",
      subtitle:
        "A loan starts at $1,200. Each month the lender charges 1.5% of the starting balance. You pay $90 at month’s end. There are no fees.",
      blocks: [
        {
          kind: "worked",
          title: "A proposed payment record",
          prompt:
            "One entry uses the wrong starting amount. Find where the reasoning breaks.",
          steps: [
            "Month 1   ·   Interest $18.00. Principal paid $72.00. Ending balance $1,128.00.",
            "Month 2   ·   Interest $18.00. Principal paid $72.00. Ending balance $1,056.00.",
          ],
          conclusion:
            "The author says the interest stays the same because the rate stays the same.",
        },
        prompt(
          "repair",
          "Explain the error. Replace the incorrect row and use a different calculation to verify its ending balance.",
        ),
        prompt(
          "rule",
          "Write a rule for the ending balance in terms of the starting balance B. Use your rule to explain why the principal reduction changes from month to month. Assume another full $90 payment is due.",
        ),
      ],
    },
    {
      id: "plan",
      kind: "guide",
      eyebrow: "Teacher guide    ·    40 minutes",
      title: "Make the changing base visible",
      subtitle:
        "Look for students who can distinguish the rate, the dollar charge and the amount that actually retires debt.",
      blocks: [
        {
          kind: "callout",
          tone: "notice",
          title: "Before opening the chapter   ·   4 min",
          text: "Ask for 1% of $4,000 and 1% of $60. If students answer $400 or $6, have them divide each amount among 100 equal shares. Keep the $60 result for page 2.",
        },
        {
          kind: "worked",
          title: "Model the first payment    ·    Page 1    ·    8 min",
          prompt:
            "Give each pair ten counters worth $10 each. Label two spaces Interest and Principal.",
          steps: [
            "Ask students to allocate the $100 payment on a $4,000 balance. Four counters pay interest. Six reduce the balance.",
            "Switch to $2,000. Ask which counters move and why. Two move from interest to principal. The payment stays at ten counters.",
            "For the opening question, listen for this distinction. Interest halves because the balance halves. Principal paid is what remains of a fixed payment, so it rises from $60 to $80.",
          ],
          conclusion:
            "Ask students to point to the $40 and the $60 before using either number in a subtraction.",
        },
        {
          kind: "callout",
          tone: "predict",
          title: "Follow the change    ·    Page 2    ·    8 min",
          text: "Have pairs predict the second month’s interest before calculating. If they repeat $40, ask which amount is borrowed for the second month. Connect the $60 drop in debt to the 60¢ drop in interest.",
        },
        {
          kind: "text",
          text: "Pages 3–4   ·   Allow 10 minutes for partners to test the three cases, then 10 minutes for independent work. Collect page 4 before discussing the rule.",
        },
      ],
    },
    {
      id: "support",
      kind: "guide",
      eyebrow: "Teacher guide    ·    Differentiation and assessment",
      title: "What counts as evidence?",
      blocks: [
        {
          kind: "callout",
          tone: "notice",
          title: "Support   ·   Separate the two subtractions",
          text: "Draw five columns named Start, Interest, Payment, Principal paid and End. Write $100 above Payment. Ask “What is left of the payment?” before asking “What is left of the debt?” Draw an arrow from End to Start in the next row.",
        },
        {
          kind: "worked",
          title: "Independent check    ·    Page 4",
          prompt:
            "Award one point for each piece of reasoning shown. Accept equivalent equations, words or annotated tables.",
          steps: [
            "Identifies $1,128 as the second month’s base and explains why the rate alone cannot determine the interest.",
            "Finds $16.92 interest and $73.08 toward principal.",
            "Obtains $1,054.92 and verifies it independently, for instance by adding interest before subtracting $90.",
            "Gives a valid rule and uses the smaller balance to explain why a larger share of the payment goes toward principal.",
          ],
          conclusion:
            "If the rule is correct but the explanation is missing, ask which term changes when B falls by $100. Interest falls by $1.50.",
        },
        {
          kind: "callout",
          tone: "connect",
          title: "Extend   ·   Work backward",
          text: "A month ends with $925 after a $90 payment at 1.5%. Find the opening balance. Undo payment first, then interest. ($925 + $90) ÷ 1.015 = $1,000. Ask why reversing those steps changes the answer.",
        },
        {
          kind: "text",
          text: "Model boundary   ·   The rule assumes fixed monthly rates, full payments and no fees. A final payoff can be smaller than a regular payment. Daily interest and other repayment terms require a different model.",
        },
      ],
    },
    {
      id: "key-a",
      kind: "solutions",
      eyebrow: "Teacher guide    ·    Worked answers",
      title: "Following the balance    ·    Pages 2–3",
      blocks: [
        key(
          "third",
          "$38.79 interest, $61.21 toward principal, $3,818.19 left.",
          "One percent of $3,879.40 is $38.794. Round to $38.79. Subtract that from $100, then subtract the remaining $61.21 from $3,879.40.",
          "The two parts must total $100. Interest is slightly lower than the second month’s $39.40.",
        ),
        key(
          "audit",
          "$120.60 toward principal and $79.40 in interest.",
          "Debt fell from $4,000 to $3,879.40. That difference is $120.60. Subtract it from the $200 paid to get $79.40.",
          "Adding the interest charges also gives $40 + $39.40 = $79.40.",
        ),
        key(
          "threshold",
          "$8,000 after paying $80. $7,980 after paying $100.",
          "Interest is $80 in both cases. The first payment exactly covers interest. The second covers the same interest and reduces the debt by $20.",
          "A positive payment can leave the amount owed unchanged.",
        ),
        key(
          "inverse",
          "$2,700 at the start of the month.",
          "The interest was $100 − $73 = $27. This is 1% of the balance, so 100 equal parts total 100 × $27 = $2,700.",
          "The ending balance is $2,627. The question asks for the starting balance.",
        ),
      ],
    },
    {
      id: "key-b",
      kind: "solutions",
      eyebrow: "Teacher guide    ·    Worked answers",
      title: "Checking a claim    ·    Pages 3–4",
      blocks: [
        key(
          "extra",
          "The extra $50 reduces next month’s interest by 50¢.",
          "The first month’s interest is $40 either way. A $100 payment leaves $3,940. A $150 payment leaves $3,890. The next interest charges are $39.40 and $38.90.",
          "The extra payment cuts the balance by $50 and the next interest charge by 1% of $50.",
        ),
        key(
          "repair",
          "Month 2   ·   Interest $16.92. Principal paid $73.08. Ending balance $1,054.92.",
          "The second row reuses the original $1,200 balance. Use $1,128 instead. Multiply by 0.015 to get $16.92. Subtract $16.92 from $90 and then subtract $73.08 from $1,128.",
          "$1,128 + $16.92 − $90 = $1,054.92.",
        ),
        key(
          "rule",
          "Ending balance = B + 0.015B − 90 = 1.015B − 90.",
          "The amount paid toward principal is 90 − 0.015B. When B falls, 0.015B falls too. The payment stays fixed, leaving more for principal.",
          "For balances that produce fractions of a cent, round 0.015B to cents before subtracting. A rule with that rounding step is also valid.",
        ),
        {
          kind: "callout",
          tone: "connect",
          title: "Return to the first question",
          text: "Ask a student to replace the original $100 with a payment that reduces the $4,000 loan by exactly $100. It takes $140 because $40 covers the first month’s interest.",
        },
      ],
    },
  ],
};
