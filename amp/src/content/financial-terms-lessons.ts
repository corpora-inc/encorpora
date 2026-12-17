import type { FacetMapping } from "./coverage";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const senses = {
  balance: "balance-account",
  interest: "interest",
  loan: "loan",
};

export const financialTermsMethods: Record<string, ProblemMethod> = {
  "financial-terms-classify": {
    goal: "Tell a debit card from a credit card, and name a student loan, work study, savings or a grant.",
    senses,
    intuition:
      "A debit card spends money already in an account. A credit card borrows money that is repaid later, and interest can grow if the balance is not paid. A grant is money for college that is not repaid. A student loan is repaid with interest. Work study is pay from a job. Savings is money set aside from pay.",
    terms: ["debit-card", "credit-card", "interest", "loan", "balance-account"],
    method: [
      "For a card, ask whether the money is already in the account or borrowed.",
      "Interest on an unpaid balance, or a bill paid later, means a credit card.",
      "For college money, ask whether it is repaid, earned at a job, set aside, or given.",
    ],
    watch:
      "A debit card does not charge interest. A grant is not repaid. Savings is not a loan from the government.",
  },
};

export const financialTermsPrinciples: Record<string, string> = {
  "financial-terms-classify":
    "A debit card pays from money already in an account, so the person can spend only that amount. A credit card is a loan: the balance that is not paid in full can be charged interest. A grant is given and is not repaid. A student loan is repaid with interest. Work study is wages from a job arranged for a student. Savings is money the person sets aside.",
};

export const financialTermsLessons: Lesson[] = [
  {
    id: "financial-terms-classify-lesson",
    title: "Debit cards, credit cards and money for college",
    summary:
      "A debit card spends money you already have. A credit card borrows money you repay, and interest can grow on an unpaid balance. A grant is given and is not repaid. A student loan is repaid with interest. Work study is pay from a job. Savings is money you set aside.",
    senses,
    templateIds: ["financial-terms-classify"],
    objectives: [
      "Mark a statement as a debit card or a credit card.",
      "Name a student loan, work study, savings or a grant.",
    ],
    sections: [
      {
        stage: "intuition",
        title: "Whose money is it?",
        paragraphs: [
          "A debit card takes money out of your own account. If the account does not have enough, the purchase does not go through. Nothing is borrowed, so the card does not charge interest.",
          "A credit card lets you buy now and pay later. The unpaid part is a loan. Interest is extra money charged for borrowing, and it can grow on a balance that is not paid in full.",
          "Money for college has different rules. A grant is given, often because a family has little income, and it is not repaid. A student loan must be repaid, and interest can be added. Work study is pay from a part-time job the college arranges. Savings is money you set aside from pay you already earned.",
        ],
      },
      {
        stage: "method",
        title: "Sort the statement",
        paragraphs: [
          "Read one statement. Ask whether the money is already in an account or borrowed. Borrowed money that is repaid later, or interest on an unpaid balance, is a credit card. Money taken from the account right away is a debit card.",
          "For college money, ask four questions. Must it be repaid with interest? Then it is a student loan. Is it pay from a job? Then it is work study. Was it set aside from pay? Then it is savings. Was it given, with nothing to repay? Then it is a grant.",
        ],
      },
      {
        stage: "formal",
        title: "The rule",
        paragraphs: [
          "A debit card spends only the money in the account. A credit card is a loan, and interest can be charged on the unpaid balance. A grant is not repaid. A student loan is repaid with interest. Work study is earned. Savings is set aside by the person.",
        ],
      },
    ],
    workedExample: {
      prompt:
        "The money comes straight out of a checking account. You borrow the bank's money and repay it later. Interest may be charged if the balance is not paid in full. You can spend only what is in your account. Which rows are a debit card?",
      steps: [
        "Money that comes straight out of a checking account is already yours. That is a debit card.",
        "Borrowing the bank's money and repaying it later is a credit card.",
        "Interest on a balance that is not paid in full is a cost of borrowing. That is a credit card.",
        "Spending only what is in the account means nothing is borrowed. That is a debit card.",
      ],
      answer: "Debit card, credit card, credit card, debit card",
    },
    pitfalls: [
      "Calling every card a credit card. A debit card spends money you already have.",
      "Calling a loan a grant. A grant is not repaid. A loan is.",
      "Calling savings a student loan. Savings is your own money, set aside.",
    ],
    parentGuide:
      "Ask which money is already yours, which is borrowed, and which is a gift. Interest is the extra cost of borrowing.",
  },
];

export const financialTermsFacetMappings: FacetMapping[] = [
  {
    templateId: "financial-terms-classify",
    facetId: "financial-literacy-middle.core",
    extent: "partial",
  },
];
