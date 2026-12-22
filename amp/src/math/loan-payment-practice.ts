import { repayments } from "./money-scenes";
import { chainFamily, dollars, dollarsShort, numberSurface } from "./chain-kit";
import { defineAxis } from "./variation/axes";
import type { TemplateMetadata } from "./contracts";

export const loanPaymentTemplate: TemplateMetadata = {
  id: "loan-payment-split",
  title: "How a second loan payment splits",
  description:
    "Apply a monthly balance rule twice to find the interest or principal in payment two, or the balance after it.",
  version: 1,
  gradeBand: "9–12",
  skillId: "function-composition",
  difficultyOffset: 0.25,
};

const questions = {
  interest: "How much interest does the second payment cover?",
  principal: "How much does the second payment reduce the debt?",
  balance: "How much is owed just after the second payment?",
};

export const loanPayment = chainFamily({
  template: loanPaymentTemplate,
  axes: {
    target: defineAxis("target", ["interest", "principal", "balance"] as const),
  },
  model(r, { target }) {
    // Work in cents. Both starting balances are multiples of 200 cents,
    // so any half-percent step gives exact cents without rounding.
    const start = 20000 * r(10, 45);
    const halfPoints = r(1, 3);
    const rate = halfPoints / 2;
    const firstInterest = (start / 200) * halfPoints;
    const firstReduction = 1000 * r(10, 38);
    const payment = firstInterest + firstReduction;
    const next = start - firstReduction;
    const interest = (next / 200) * halfPoints;
    const principal = payment - interest;
    const balance = next - principal;
    return {
      target,
      start,
      rate,
      firstInterest,
      firstReduction,
      payment,
      next,
      interest,
      principal,
      balance,
    };
  },
  variant: (m) => m.target,
  render(m) {
    const {
      start,
      rate,
      firstInterest,
      firstReduction,
      payment,
      next,
      interest,
      principal,
      balance,
      target,
    } = m;
    const decimal = rate / 100;
    const exercise = numberSurface({
      prompt: `A loan starts at ${dollarsShort(start)} dollars. Each month, add ${rate}% interest to the unpaid balance, then pay ${dollarsShort(payment)} dollars. ${questions[target]}`,
      label: "Amount in dollars",
      answer: dollarsShort(m[target]),
      hint: `Find ${rate}% of ${dollarsShort(start)} dollars first. How much of the ${dollarsShort(payment)} dollars is left to reduce the debt? Use the reduced balance for month two.`,
      explanation: [
        `Percent means per hundred. The first month costs $${dollarsShort(start)} \\times ${decimal} = ${dollarsShort(firstInterest)}$ dollars in interest.`,
        `The payment covers interest first. That leaves $${dollarsShort(payment)} - ${dollarsShort(firstInterest)} = ${dollarsShort(firstReduction)}$ dollars to reduce the amount borrowed.`,
        `The next month starts with $${dollarsShort(start)} - ${dollarsShort(firstReduction)} = ${dollarsShort(next)}$ dollars owed.`,
        `Charge interest on this smaller amount. The second payment covers $${dollarsShort(next)} \\times ${decimal} = ${dollars(interest)}$ dollars in interest.`,
        ...(target === "interest"
          ? []
          : [
              `Less interest leaves more for the debt. The second payment reduces it by $${dollarsShort(payment)} - ${dollars(interest)} = ${dollars(principal)}$ dollars.`,
            ]),
        ...(target === "balance"
          ? [
              `Subtract that reduction. The new balance is $${dollarsShort(next)} - ${dollars(principal)} = ${dollars(balance)}$ dollars.`,
            ]
          : []),
      ],
    });
    return {
      ...exercise,
      walkthrough: repayments([
        [firstInterest, firstReduction, next],
        [interest, principal, balance],
      ]),
    };
  },
});
