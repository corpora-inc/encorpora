import { ledger } from "./discrete-visual";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { random, shuffle, type Random } from "./distribution-practice";
import { assemble } from "./distribution-practice";
import { checkSeed, options, type Wrong } from "./remaining-gap-practice";
import { multiPartProblem, type Slot } from "./multi-part-support";
import { chooseAxes, defineAxis } from "./variation/axes";

/**
 * Sort statements about payment cards, and name a kind of money for college.
 * Card rows are a match table (multi-part-choice-v1). The college-money
 * question is one choice among four kinds, the surface a client gets from
 * version 2. Version 1 reprints the card table only.
 */
export const financialTermsTemplate: TemplateMetadata = {
  id: "financial-terms-classify",
  version: 2,
  reprintsFrom: 1,
  requiredResponseCapability: "multi-part-choice-v1",
  requiredResponseCapabilities: ["single-choice-v1"],
  title: "Sort money words",
  skillId: "financial-literacy-middle",
  gradeBand: "6–8",
  difficultyOffset: 0.2,
  glossarySenses: {
    balance: "balance-account",
    interest: "interest",
    loan: "loan",
  },
  description:
    "Mark each statement as a debit card or a credit card, and choose whether money for college is a student loan, work study, savings or a grant.",
};

const taskAxis = defineAxis("task", ["cards", "aid"] as const, {
  legacy: "cards",
  silentLegacy: true,
  since: 2,
  weights: [2, 1],
});

type CardKind = "Debit card" | "Credit card";
const COLUMNS = ["Debit card", "Credit card"] as const;

/** Original statements. Both columns appear in every draw of four. */
const CARD_BANK: readonly { text: string; kind: CardKind }[] = [
  {
    text: "The money comes straight out of a checking account.",
    kind: "Debit card",
  },
  {
    text: "You can spend only what is in your account.",
    kind: "Debit card",
  },
  {
    text: "The bank takes the purchase out of the account right away.",
    kind: "Debit card",
  },
  {
    text: "The purchase is declined when the account does not have enough.",
    kind: "Debit card",
  },
  {
    text: "The card spends money the person already has.",
    kind: "Debit card",
  },
  {
    text: "You borrow the bank's money and repay it later.",
    kind: "Credit card",
  },
  {
    text: "Interest may be charged if the balance is not paid in full.",
    kind: "Credit card",
  },
  {
    text: "Each purchase is a loan that is paid back on a later bill.",
    kind: "Credit card",
  },
  {
    text: "Paying the bill on time can build a credit history.",
    kind: "Credit card",
  },
  {
    text: "The bank may add interest to a balance that is left unpaid.",
    kind: "Credit card",
  },
];

const whyCard = (kind: CardKind) =>
  kind === "Debit card"
    ? "A debit card spends money that is already in an account. Nothing is borrowed."
    : "A credit card borrows money that must be repaid. Interest can grow on an unpaid balance.";

function take<T>(r: Random, items: readonly T[], n: number): T[] {
  const bag = [...items];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(bag.splice(r(0, bag.length - 1), 1)[0]!);
  return out;
}

function cardProblem(seed: string): GeneratedProblem {
  const r = random(financialTermsTemplate.id, seed);
  const debits = CARD_BANK.filter((row) => row.kind === "Debit card");
  const credits = CARD_BANK.filter((row) => row.kind === "Credit card");
  const nDebit = r(1, 3);
  const rows = shuffle(r, [
    ...take(r, debits, nDebit),
    ...take(r, credits, 4 - nDebit),
  ]);
  const slots: Slot[] = rows.map((row, i) => ({
    id: `r${i + 1}`,
    label: row.text,
    correct: row.kind,
    fixed: COLUMNS,
  }));
  const lead = rows[0]!;
  const problem = multiPartProblem(financialTermsTemplate, seed, r, {
    prompt:
      "Each row describes one way to pay. Mark whether it describes a debit card or a credit card.",
    layout: "table",
    label: "Debit card or credit card",
    rowHeader: "Statement",
    slots,
    hint: `Start with this row: "${lead.text}" Ask whether that spends money already in an account, or money that is borrowed and repaid later.`,
    explanation: rows.map(
      (row) =>
        `"${row.text}" ${whyCard(row.kind)} It describes a ${row.kind.toLowerCase()}.`,
    ),
  });
  problem.walkthrough = ledger(
    "Follow the money",
    "Row",
    ["Source", "Card"],
    rows.map(({ kind }, i) => [
      String(i + 1),
      kind === "Debit card" ? "Account" : "Loan",
      kind,
    ]),
    [
      "Match each statement to its row. Decide whether the money is already in the account or borrowed.",
      "Debit spends account funds. Credit creates a debt to repay.",
    ],
  );
  return problem;
}

type AidKind = "Student loan" | "Work study" | "Savings" | "Grant";
const AID_KINDS: readonly AidKind[] = [
  "Student loan",
  "Work study",
  "Savings",
  "Grant",
];

const AID_WHY: Record<AidKind, string> = {
  "Student loan":
    "Money for college that must be repaid, with interest on the unpaid part, is a student loan.",
  "Work study":
    "Pay from a part-time job the college arranges is work study. It is earned, not borrowed.",
  Savings:
    "Money a person sets aside from pay they already earned is savings. Nobody has to be repaid.",
  Grant:
    "Money given for college because of financial need, which is not repaid, is a grant.",
};

/** Original situations, three for each kind. */
const AID: readonly { kind: AidKind; prompt: string }[] = [
  {
    kind: "Student loan",
    prompt:
      "A state program gives Nora money for college tuition. She must repay that money later, and interest is added on any part she has not repaid.",
  },
  {
    kind: "Student loan",
    prompt:
      "The government pays part of Marcus's college costs. After he finishes school, he has to pay back the full amount plus interest.",
  },
  {
    kind: "Student loan",
    prompt:
      "Hana receives federal money for her first year of college. Monthly payments, with interest, start six months after she graduates.",
  },
  {
    kind: "Work study",
    prompt:
      "The college arranges a part-time job for Mateo. The pay from that job helps him cover college costs.",
  },
  {
    kind: "Work study",
    prompt:
      "Through her financial aid, Aisha works ten hours a week in the campus library. Her paychecks go toward books and fees.",
  },
  {
    kind: "Work study",
    prompt:
      "Leo's aid package includes an hourly job in the college dining hall. He earns the money as he works during the school year.",
  },
  {
    kind: "Savings",
    prompt:
      "Priya sets aside money from her paycheck each month so she can pay for college next year.",
  },
  {
    kind: "Savings",
    prompt:
      "For four years, Sam puts part of his summer earnings into a bank account to use for college.",
  },
  {
    kind: "Savings",
    prompt:
      "Grace's family deposits some of their own money into an account every month so she can pay for college later.",
  },
  {
    kind: "Grant",
    prompt:
      "A program gives Omar money for college because his family has little income. He does not repay it, and no interest is charged.",
  },
  {
    kind: "Grant",
    prompt:
      "The government gives Ella money for college because her family's income is low. She never has to pay it back.",
  },
  {
    kind: "Grant",
    prompt:
      "Jonah's college gives him money based on his family's financial need. Nothing has to be paid back.",
  },
];

const aidSlip = (correct: AidKind, picked: AidKind): string => {
  if (picked === "Student loan")
    return "A student loan must be repaid, and interest can be added. That is not what this money does.";
  if (picked === "Work study")
    return "Work study is pay from a job the college arranges. This money is not pay from a job.";
  if (picked === "Savings")
    return "Savings is money set aside from what a person already has. This money is not that.";
  if (picked === "Grant" && correct === "Student loan")
    return "A grant does not have to be repaid. This money must be repaid, and interest can be added.";
  return "A grant is given and is not repaid. This money is a different kind.";
};

function aidProblem(seed: string): GeneratedProblem {
  checkSeed(seed);
  const r = random(financialTermsTemplate.id, seed);
  const pick = AID[r(0, AID.length - 1)]!;
  const item = {
    kind: pick.kind,
    prompt: `${pick.prompt} Which kind of money is this?`,
    why: AID_WHY[pick.kind],
  };
  const wrong: Wrong[] = AID_KINDS.filter((kind) => kind !== item.kind).map(
    (kind) => ({ label: kind, feedback: aidSlip(item.kind, kind) }),
  );
  const built = assemble(financialTermsTemplate, seed, r, {
    walkthrough: ledger(
      "Sources of college funds",
      "Source",
      ["Repay?", "Kind"],
      [
        ["Borrowing", "Yes", "Student loan"],
        ["Job", "No", "Work study"],
        ["Set aside", "No", "Savings"],
        ["Award", "No", "Grant"],
      ],
      [
        "A loan must be repaid. For the other three, ask where the funds came from.",
        item.why,
      ],
    ),
    prompt: item.prompt,
    answer: "",
    hint: "Decide whether the money is repaid with interest, earned from a job, set aside from pay, or given with nothing to repay.",
    explanation: [
      item.why,
      `The other kinds do not fit. ${AID_KINDS.filter(
        (kind) => kind !== item.kind,
      )
        .map((kind) => aidSlip(item.kind, kind))
        .join(" ")}`,
      `This money is ${item.kind === "Work study" || item.kind === "Savings" ? item.kind.toLowerCase() : `a ${item.kind.toLowerCase()}`}.`,
    ],
    choices: options(item.kind, wrong),
  });
  return {
    ...built,
    variant: { id: "aid", axes: { task: "aid" } },
  };
}

export function generateFinancialTerms(
  templateId: string,
  seed: string,
): GeneratedProblem {
  if (templateId !== financialTermsTemplate.id)
    throw new Error(`Unknown template ${templateId}`);
  checkSeed(seed);
  const task = chooseAxes(templateId, seed, { task: taskAxis }).task;
  return task === "aid" ? aidProblem(seed) : cardProblem(seed);
}

export const financialTermsTemplates = [financialTermsTemplate] as const;

/** The card column for a bank statement, for the acceptance check. */
export const cardKindOf = (text: string): CardKind | undefined =>
  CARD_BANK.find((row) => row.text === text)?.kind;
